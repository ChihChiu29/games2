#include "SDL.h"

#include <algorithm>
#include <cmath>
#include <csignal>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <ctime>
#include <vector>

#include <crt0.h>
#include <dos.h>
#include <dpmi.h>
#include <go32.h>
#include <pc.h>
#include <sys/farptr.h>
#include <sys/movedata.h>
#include <sys/nearptr.h>

// Lock all DJGPP code/data in physical memory so INT 09h ISR is always page-locked safely under -O2
int _crt0_startup_flags = _CRT0_FLAG_LOCK_MEMORY;

// ==================== Internal Structs ====================

struct SDL_Window {
    int w = 800;
    int h = 600;
};

struct SDL_Texture {
    int w = 0;
    int h = 0;
    Uint32 format = SDL_PIXELFORMAT_ABGR8888;
    std::vector<Uint32> pixels;   // ABGR8888: byte0=R, byte1=G, byte2=B, byte3=A
    std::vector<Uint16> pixels16; // RGB565 (opaque) when format == SDL_PIXELFORMAT_RGB565
    Uint8 modR = 255;
    Uint8 modG = 255;
    Uint8 modB = 255;
    Uint8 modA = 255;
    SDL_BlendMode blendMode = SDL_BLENDMODE_BLEND;
    bool hasAlpha = true;
};

struct SDL_Renderer {
    int outW = 800;
    int outH = 600;
    float scaleX = 1.0f;
    float scaleY = 1.0f;
    Uint8 drawR = 0;
    Uint8 drawG = 0;
    Uint8 drawB = 0;
    Uint8 drawA = 255;
    SDL_BlendMode drawBlend = SDL_BLENDMODE_BLEND;
    bool use16 = false;
    std::vector<Uint32> fb;   // XRGB8888: (R<<16)|(G<<8)|B (used when !use16)
    std::vector<Uint16> fb16; // RGB565 (used when use16 / g_vbeBpp == 16)
};

struct SDL_GameController {
    int dummy = 0;
};

struct SDL_Joystick {
    int dummy = 0;
};

// ==================== Global State ====================

static char g_lastError[128] = "";

static bool g_vbeActive = false;
static int g_vbeW = 800;
static int g_vbeH = 600;
static int g_vbeBpp = 32;
static int g_vbePitch = 3200;
static __dpmi_meminfo g_lfbMap{};
static int g_lfbSel = -1;
static std::vector<Uint8> g_rowTmp;

static bool g_mousePresent = false;
static int g_mouseX = 400;
static int g_mouseY = 300;
static int g_mouseButtons = 0;
static bool g_mouseMoved = false;
static SDL_Renderer* g_presentRenderer = nullptr;
static int g_drawnCursorX = 0;
static int g_drawnCursorY = 0;
static bool g_drawnCursorValid = false;

static SDL_Event g_evQueue[128];
static int g_evHead = 0;
static int g_evTail = 0;

static void pushEvent(const SDL_Event& ev) {
    // Coalesce consecutive mouse-motion events with the same button state so high-rate polling never overflows queue
    if (ev.type == SDL_MOUSEMOTION && g_evHead != g_evTail) {
        int prev = (g_evTail - 1) & 127;
        if (g_evQueue[prev].type == SDL_MOUSEMOTION &&
            g_evQueue[prev].motion.state == ev.motion.state) {
            g_evQueue[prev] = ev;
            return;
        }
    }
    int next = (g_evTail + 1) & 127;
    if (next != g_evHead) {
        g_evQueue[g_evTail] = ev;
        g_evTail = next;
    }
}

// ==================== VESA VBE 2.0 ====================

#pragma pack(push, 1)
struct VbeInfoBlock {
    char     signature[4];
    uint16_t version;
    uint32_t oemStringPtr;
    uint32_t capabilities;
    uint32_t videoModePtr;
    uint16_t totalMemory;
    uint8_t  reserved[492];
};

struct VbeModeInfo {
    uint16_t modeAttributes;
    uint8_t  winAAttributes;
    uint8_t  winBAttributes;
    uint16_t winGranularity;
    uint16_t winSize;
    uint16_t winASegment;
    uint16_t winBSegment;
    uint32_t winFuncPtr;
    uint16_t bytesPerScanLine;
    uint16_t xResolution;
    uint16_t yResolution;
    uint8_t  xCharSize;
    uint8_t  yCharSize;
    uint8_t  numberOfPlanes;
    uint8_t  bitsPerPixel;
    uint8_t  numberOfBanks;
    uint8_t  memoryModel;
    uint8_t  bankSize;
    uint8_t  numberOfImagePages;
    uint8_t  reserved1;
    uint8_t  redMaskSize;
    uint8_t  redFieldPosition;
    uint8_t  greenMaskSize;
    uint8_t  greenFieldPosition;
    uint8_t  blueMaskSize;
    uint8_t  blueFieldPosition;
    uint8_t  rsvdMaskSize;
    uint8_t  rsvdFieldPosition;
    uint8_t  directColorModeInfo;
    uint32_t physBasePtr;
    uint8_t  reserved2[212];
};
#pragma pack(pop)

static int scoreVbeMode(int w, int h, int bpp) {
    // Locked single-resolution 800x600 SVGA target (prefer native 16bpp RGB565 fast path: 937 KB FB).
    if (w == 800 && h == 600) {
        if (bpp == 16) return 1000;
        if (bpp == 32) return 950;
        if (bpp == 24) return 900;
    }
    // Emergency 640x480 fallback only if VBE BIOS lacks 800x600
    if (w == 640 && h == 480) {
        if (bpp == 16) return 600;
        if (bpp == 32) return 550;
        if (bpp == 24) return 500;
    }
    return 0;
}

static bool vbeInit() {
    if (g_vbeActive) return true;

    VbeInfoBlock info{};
    std::memcpy(info.signature, "VBE2", 4);
    dosmemput(&info, sizeof(info), __tb);

    __dpmi_regs r{};
    r.x.ax = 0x4F00;
    r.x.es = static_cast<uint16_t>(__tb >> 4);
    r.x.di = static_cast<uint16_t>(__tb & 0x0F);
    __dpmi_int(0x10, &r);
    if (r.x.ax != 0x004F) {
        std::snprintf(g_lastError, sizeof(g_lastError), "VBE 2.0 not supported");
        return false;
    }
    dosmemget(__tb, sizeof(info), &info);
    if (std::memcmp(info.signature, "VESA", 4) != 0) {
        std::snprintf(g_lastError, sizeof(g_lastError), "Invalid VESA signature");
        return false;
    }

    uint32_t modeListAddr = ((info.videoModePtr >> 16) << 4) + (info.videoModePtr & 0xFFFF);
    std::vector<uint16_t> modes;
    for (int i = 0; i < 256; ++i) {
        uint16_t m = 0;
        dosmemget(modeListAddr + static_cast<uint32_t>(i * 2), 2, &m);
        if (m == 0xFFFF) break;
        modes.push_back(m);
    }

    uint16_t bestMode = 0;
    int bestScore = 0;
    VbeModeInfo bestInfo{};

    for (uint16_t m : modes) {
        std::memset(&r, 0, sizeof(r));
        r.x.ax = 0x4F01;
        r.x.cx = m;
        r.x.es = static_cast<uint16_t>(__tb >> 4);
        r.x.di = static_cast<uint16_t>(__tb & 0x0F);
        __dpmi_int(0x10, &r);
        if (r.x.ax != 0x004F) continue;

        VbeModeInfo mi{};
        dosmemget(__tb, sizeof(mi), &mi);
        if ((mi.modeAttributes & 0x91) != 0x91) continue; // supported + color + LFB
        if (mi.physBasePtr == 0) continue;
        if (mi.memoryModel != 6) continue; // Direct Color
        if (mi.bitsPerPixel == 16 &&
            (mi.greenMaskSize != 6 || mi.redFieldPosition != 11 ||
             mi.greenFieldPosition != 5 || mi.blueFieldPosition != 0)) continue; // require RGB565 for 16bpp

        int sc = scoreVbeMode(mi.xResolution, mi.yResolution, mi.bitsPerPixel);
        if (sc > bestScore) {
            bestScore = sc;
            bestMode = m;
            bestInfo = mi;
        }
    }

    if (bestMode == 0) {
        std::snprintf(g_lastError, sizeof(g_lastError), "No suitable VBE LFB mode found");
        return false;
    }

    // Map physical LFB into protected mode (round up to 4 KB page boundary for DPMI 0.9 limit > 1 MB)
    uint32_t mapSize = static_cast<uint32_t>(bestInfo.bytesPerScanLine) * bestInfo.yResolution;
    if (mapSize < 65536u) mapSize = 65536u;
    mapSize = (mapSize + 0xFFFu) & ~0xFFFu;
    g_lfbMap.address = bestInfo.physBasePtr;
    g_lfbMap.size = mapSize;
    if (__dpmi_physical_address_mapping(&g_lfbMap) != 0) {
        std::snprintf(g_lastError, sizeof(g_lastError), "DPMI LFB mapping failed");
        return false;
    }
    g_lfbSel = __dpmi_allocate_ldt_descriptors(1);
    if (g_lfbSel < 0) {
        __dpmi_free_physical_address_mapping(&g_lfbMap);
        std::snprintf(g_lastError, sizeof(g_lastError), "LDT descriptor alloc failed");
        return false;
    }
    if (__dpmi_set_segment_base_address(g_lfbSel, g_lfbMap.address) != 0 ||
        __dpmi_set_segment_limit(g_lfbSel, g_lfbMap.size - 1) != 0) {
        __dpmi_free_ldt_descriptor(g_lfbSel);
        g_lfbSel = -1;
        __dpmi_free_physical_address_mapping(&g_lfbMap);
        std::snprintf(g_lastError, sizeof(g_lastError), "LDT segment setup failed");
        return false;
    }

    // Set VBE mode with LFB bit (0x4000)
    std::memset(&r, 0, sizeof(r));
    r.x.ax = 0x4F02;
    r.x.bx = static_cast<uint16_t>(bestMode | 0x4000);
    __dpmi_int(0x10, &r);
    if (r.x.ax != 0x004F) {
        __dpmi_free_ldt_descriptor(g_lfbSel);
        g_lfbSel = -1;
        __dpmi_free_physical_address_mapping(&g_lfbMap);
        std::snprintf(g_lastError, sizeof(g_lastError), "Failed to set VBE mode");
        return false;
    }

    g_vbeW = bestInfo.xResolution;
    g_vbeH = bestInfo.yResolution;
    g_vbeBpp = bestInfo.bitsPerPixel;
    g_vbePitch = bestInfo.bytesPerScanLine;
    g_rowTmp.resize(static_cast<size_t>(g_vbePitch));
    g_vbeActive = true;
    return true;
}

static void vbeShutdown() {
    if (!g_vbeActive) return;
    __dpmi_regs r{};
    r.x.ax = 0x0003; // Restore 80x25 text mode
    __dpmi_int(0x10, &r);
    if (g_lfbSel >= 0) {
        __dpmi_free_ldt_descriptor(g_lfbSel);
        g_lfbSel = -1;
    }
    __dpmi_free_physical_address_mapping(&g_lfbMap);
    g_vbeActive = false;
}

// ==================== INT 09h Keyboard ISR ====================

static volatile uint16_t g_scQueue[64];
static volatile int g_scHead = 0;
static volatile int g_scTail = 0;
static volatile uint8_t g_extPrefix = 0;
static volatile uint8_t g_e1Skip = 0;
static volatile uint8_t g_ctrlHeld = 0; // bit 0 = left, bit 1 = right
static volatile uint8_t g_altHeld = 0;  // bit 0 = left, bit 1 = right
static _go32_dpmi_seginfo g_oldKbd, g_newKbd;
static bool g_kbdInstalled = false;

static void kbdIsr() {
    uint8_t sc = inportb(0x60);
    if (g_e1Skip > 0) {
        --g_e1Skip;
        outportb(0x20, 0x20);
        return;
    }
    if (sc == 0xE1) {
        // Pause/Break prefix: skip the following 2 scancode bytes
        g_e1Skip = 2;
        g_extPrefix = 0;
        outportb(0x20, 0x20);
        return;
    }
    if (sc == 0xE0) {
        g_extPrefix = 1;
    } else {
        uint8_t code = sc & 0x7F;
        uint8_t pressed = (sc & 0x80) ? 0 : 1;
        uint8_t modBit = g_extPrefix ? 2u : 1u;
        if (code == 0x1D) {
            if (pressed) g_ctrlHeld |= modBit;
            else         g_ctrlHeld &= static_cast<uint8_t>(~modBit);
        } else if (code == 0x38) {
            if (pressed) g_altHeld |= modBit;
            else         g_altHeld &= static_cast<uint8_t>(~modBit);
        } else if (pressed && !(g_extPrefix && (code == 0x2A || code == 0x36))) {
            int next = (g_scTail + 1) & 63;
            if (next != g_scHead) {
                // Snapshot modifier state at press time: bit 7=ext, bit 8=ctrl, bit 9=alt
                uint16_t entry = static_cast<uint16_t>(code)
                    | (g_extPrefix ? 0x0080u : 0u)
                    | (g_ctrlHeld  ? 0x0100u : 0u)
                    | (g_altHeld   ? 0x0200u : 0u);
                g_scQueue[g_scTail] = entry;
                g_scTail = next;
            }
        }
        g_extPrefix = 0;
    }
    outportb(0x20, 0x20);
}

static void kbdInit() {
    if (g_kbdInstalled) return;
    g_scHead = g_scTail = 0;
    g_extPrefix = g_e1Skip = g_ctrlHeld = g_altHeld = 0;
    _go32_dpmi_get_protected_mode_interrupt_vector(0x09, &g_oldKbd);
    g_newKbd.pm_offset = (unsigned long)kbdIsr;
    g_newKbd.pm_selector = _go32_my_cs();
    _go32_dpmi_allocate_iret_wrapper(&g_newKbd);
    _go32_dpmi_set_protected_mode_interrupt_vector(0x09, &g_newKbd);
    g_kbdInstalled = true;
}

static void kbdShutdown() {
    if (!g_kbdInstalled) return;
    _go32_dpmi_set_protected_mode_interrupt_vector(0x09, &g_oldKbd);
    _go32_dpmi_free_iret_wrapper(&g_newKbd);
    g_kbdInstalled = false;
}

static void pollKeyboard() {
    while (g_scHead != g_scTail) {
        uint16_t raw = g_scQueue[g_scHead];
        g_scHead = (g_scHead + 1) & 63;
        uint8_t code = static_cast<uint8_t>(raw & 0x7Fu);
        bool ctrl = (raw & 0x0100u) != 0;
        bool alt  = (raw & 0x0200u) != 0;

        // Ctrl+Q or Alt+X quits cleanly
        if ((ctrl && code == 0x10) || (alt && code == 0x2D)) {
            SDL_Event ev{};
            ev.type = SDL_QUIT;
            pushEvent(ev);
            continue;
        }

        SDL_Keycode sym = 0;
        switch (code) {
            case 0x4B: case 0x1E: sym = SDLK_LEFT; break;      // Left / A
            case 0x4D: case 0x20: sym = SDLK_RIGHT; break;     // Right / D
            case 0x48: case 0x11: sym = SDLK_UP; break;        // Up / W
            case 0x50: case 0x1F: sym = SDLK_DOWN; break;      // Down / S
            case 0x1C:            sym = SDLK_RETURN; break;    // Enter
            case 0x39:            sym = SDLK_SPACE; break;     // Space
            case 0x0F:            sym = SDLK_TAB; break;       // Tab
            case 0x0E:            sym = SDLK_BACKSPACE; break; // Backspace
            case 0x01:            sym = SDLK_ESCAPE; break;    // Esc
            case 0x23:            sym = SDLK_h; break;         // H
            case 0x2E:            sym = SDLK_c; break;         // C
            case 0x32:            sym = SDLK_m; break;         // M
            default: break;
        }
        if (sym != 0) {
            SDL_Event ev{};
            ev.type = SDL_KEYDOWN;
            ev.key.repeat = 0;
            ev.key.keysym.sym = sym;
            pushEvent(ev);
        }
    }
}

// ==================== INT 33h Mouse ====================

static void mouseInit(int w, int h) {
    __dpmi_regs r{};
    r.x.ax = 0x0000;
    __dpmi_int(0x33, &r);
    if (r.x.ax == 0) {
        g_mousePresent = false;
        return;
    }
    g_mousePresent = true;
    // Set horizontal & vertical bounds
    std::memset(&r, 0, sizeof(r));
    r.x.ax = 0x0007;
    r.x.cx = 0;
    r.x.dx = static_cast<uint16_t>(w - 1);
    __dpmi_int(0x33, &r);

    std::memset(&r, 0, sizeof(r));
    r.x.ax = 0x0008;
    r.x.cx = 0;
    r.x.dx = static_cast<uint16_t>(h - 1);
    __dpmi_int(0x33, &r);

    // Equal 1:1 horizontal/vertical mickey ratio (8 mickeys per 8 px) for smooth 4:3 SVGA tracking
    std::memset(&r, 0, sizeof(r));
    r.x.ax = 0x000F;
    r.x.cx = 8;
    r.x.dx = 8;
    __dpmi_int(0x33, &r);

    // Disable jerky double-speed acceleration threshold
    std::memset(&r, 0, sizeof(r));
    r.x.ax = 0x0013;
    r.x.dx = 0x7FFF;
    __dpmi_int(0x33, &r);

    // Center cursor and hide DOS hardware pointer
    std::memset(&r, 0, sizeof(r));
    r.x.ax = 0x0004;
    r.x.cx = static_cast<uint16_t>(w / 2);
    r.x.dx = static_cast<uint16_t>(h / 2);
    __dpmi_int(0x33, &r);

    std::memset(&r, 0, sizeof(r));
    r.x.ax = 0x0002;
    __dpmi_int(0x33, &r);

    g_mouseX = w / 2;
    g_mouseY = h / 2;
    g_mouseButtons = 0;
    g_mouseMoved = true;
}

static void pollMouse() {
    if (!g_mousePresent) return;
    __dpmi_regs r{};
    r.x.ax = 0x0003;
    __dpmi_int(0x33, &r);
    int nx = std::clamp<int>(static_cast<int16_t>(r.x.cx), 0, g_vbeW - 1);
    int ny = std::clamp<int>(static_cast<int16_t>(r.x.dx), 0, g_vbeH - 1);
    int nb = r.x.bx & 0x07;

    if (nx != g_mouseX || ny != g_mouseY) {
        g_mouseX = nx;
        g_mouseY = ny;
        g_mouseMoved = true;
        SDL_Event ev{};
        ev.type = SDL_MOUSEMOTION;
        ev.motion.which = 0;
        ev.motion.state = (nb & 1) ? SDL_BUTTON_LMASK : 0;
        ev.motion.x = nx;
        ev.motion.y = ny;
        pushEvent(ev);
    }

    bool oldL = (g_mouseButtons & 1) != 0;
    bool newL = (nb & 1) != 0;
    if (newL != oldL) {
        SDL_Event ev{};
        ev.type = newL ? SDL_MOUSEBUTTONDOWN : SDL_MOUSEBUTTONUP;
        ev.button.which = 0;
        ev.button.button = SDL_BUTTON_LEFT;
        ev.button.x = nx;
        ev.button.y = ny;
        pushEvent(ev);
    }
    g_mouseButtons = nb;
}

// ==================== Lightweight Non-Blocking PC Speaker Beeper ====================

static struct PcSpeakerState {
    bool active = false;
    int count = 0;
    int idx = 0;
    uint16_t freqs[4] = {0, 0, 0, 0};
    uint16_t durs[4]  = {0, 0, 0, 0};
    uclock_t stepEndTick = 0;
} g_spk;

static void spkSetTone(uint16_t freqHz) {
    if (freqHz < 20u) {
        outportb(0x61, static_cast<uint8_t>(inportb(0x61) & ~0x03u));
        return;
    }
    uint32_t div = 1193180u / static_cast<uint32_t>(freqHz);
    if (div < 1u) div = 1u;
    if (div > 65535u) div = 65535u;
    outportb(0x43, 0xB6u);
    outportb(0x42, static_cast<uint8_t>(div & 0xFFu));
    outportb(0x42, static_cast<uint8_t>((div >> 8) & 0xFFu));
    outportb(0x61, static_cast<uint8_t>(inportb(0x61) | 0x03u));
}

void dosSpeakerStop(void) {
    outportb(0x61, static_cast<uint8_t>(inportb(0x61) & ~0x03u));
    g_spk.active = false;
    g_spk.count = 0;
    g_spk.idx = 0;
}

void dosSpeakerPlay(const uint16_t* freqsHz, const uint16_t* durationsMs, int count) {
    if (!freqsHz || !durationsMs || count <= 0) {
        dosSpeakerStop();
        return;
    }
    if (count > 4) count = 4;
    for (int i = 0; i < count; ++i) {
        g_spk.freqs[i] = freqsHz[i];
        g_spk.durs[i]  = durationsMs[i];
    }
    g_spk.count = count;
    g_spk.idx = 0;
    g_spk.active = true;
    spkSetTone(g_spk.freqs[0]);
    g_spk.stepEndTick = uclock() + static_cast<uclock_t>(
        (static_cast<uint64_t>(g_spk.durs[0]) * UCLOCKS_PER_SEC) / 1000u);
}

static inline void spkPump() {
    if (!g_spk.active) return; // Fast path: zero port I/O when silent
    uclock_t now = uclock();
    if (now < g_spk.stepEndTick) return;
    ++g_spk.idx;
    if (g_spk.idx >= g_spk.count) {
        dosSpeakerStop();
        return;
    }
    spkSetTone(g_spk.freqs[g_spk.idx]);
    g_spk.stepEndTick = now + static_cast<uclock_t>(
        (static_cast<uint64_t>(g_spk.durs[g_spk.idx]) * UCLOCKS_PER_SEC) / 1000u);
}

// ==================== Software Renderer Helpers ====================

static inline Uint32 blendPixel(Uint32 dstRgb, Uint8 sr, Uint8 sg, Uint8 sb, Uint8 sa) {
    if (sa == 0) return dstRgb;
    if (sa == 255) return (static_cast<Uint32>(sr) << 16) | (static_cast<Uint32>(sg) << 8) | sb;
    Uint32 dr = (dstRgb >> 16) & 0xFFu;
    Uint32 dg = (dstRgb >> 8) & 0xFFu;
    Uint32 db = dstRgb & 0xFFu;
    Uint32 inv = 255u - sa;
    Uint32 r = (sr * sa + dr * inv) >> 8;
    Uint32 g = (sg * sa + dg * inv) >> 8;
    Uint32 b = (sb * sa + db * inv) >> 8;
    return (r << 16) | (g << 8) | b;
}

static inline Uint16 packRgb565(Uint8 r, Uint8 g, Uint8 b) {
    return static_cast<Uint16>(((static_cast<Uint16>(r) >> 3) << 11) |
                               ((static_cast<Uint16>(g) >> 2) << 5) |
                               (static_cast<Uint16>(b) >> 3));
}

static inline Uint32 unpackRgb565ToXrgb(Uint16 p) {
    Uint32 r = ((p >> 11) & 0x1Fu);
    Uint32 g = ((p >> 5) & 0x3Fu);
    Uint32 b = (p & 0x1Fu);
    r = (r << 3) | (r >> 2);
    g = (g << 2) | (g >> 4);
    b = (b << 3) | (b >> 2);
    return (r << 16) | (g << 8) | b;
}

static inline Uint16 blendPixel16(Uint16 dst, Uint8 sr, Uint8 sg, Uint8 sb, Uint8 sa) {
    if (sa == 255) return packRgb565(sr, sg, sb);
    if (sa == 0) return dst;
    Uint32 dr = ((dst >> 11) & 0x1Fu) << 3;
    Uint32 dg = ((dst >> 5) & 0x3Fu) << 2;
    Uint32 db = (dst & 0x1Fu) << 3;
    Uint32 inv = 255u - sa;
    Uint8 r = static_cast<Uint8>((sr * sa + dr * inv) >> 8);
    Uint8 g = static_cast<Uint8>((sg * sa + dg * inv) >> 8);
    Uint8 b = static_cast<Uint8>((sb * sa + db * inv) >> 8);
    return packRgb565(r, g, b);
}

static void fillRectPhys(SDL_Renderer* r, int x0, int y0, int x1, int y1) {
    x0 = std::max(0, x0);
    y0 = std::max(0, y0);
    x1 = std::min(r->outW, x1);
    y1 = std::min(r->outH, y1);
    if (x0 >= x1 || y0 >= y1) return;

    Uint8 a = (r->drawBlend == SDL_BLENDMODE_BLEND) ? r->drawA : 255;
    if (a == 0) return;

    if (r->use16) {
        if (a == 255) {
            Uint16 col = packRgb565(r->drawR, r->drawG, r->drawB);
            for (int y = y0; y < y1; ++y) {
                Uint16* row = r->fb16.data() + static_cast<size_t>(y) * r->outW;
                for (int x = x0; x < x1; ++x) row[x] = col;
            }
        } else {
            for (int y = y0; y < y1; ++y) {
                Uint16* row = r->fb16.data() + static_cast<size_t>(y) * r->outW;
                for (int x = x0; x < x1; ++x) {
                    row[x] = blendPixel16(row[x], r->drawR, r->drawG, r->drawB, a);
                }
            }
        }
        return;
    }

    if (a == 255) {
        Uint32 col = (static_cast<Uint32>(r->drawR) << 16) |
                     (static_cast<Uint32>(r->drawG) << 8) |
                     static_cast<Uint32>(r->drawB);
        for (int y = y0; y < y1; ++y) {
            Uint32* row = r->fb.data() + static_cast<size_t>(y) * r->outW;
            for (int x = x0; x < x1; ++x) row[x] = col;
        }
    } else {
        for (int y = y0; y < y1; ++y) {
            Uint32* row = r->fb.data() + static_cast<size_t>(y) * r->outW;
            for (int x = x0; x < x1; ++x) {
                row[x] = blendPixel(row[x], r->drawR, r->drawG, r->drawB, a);
            }
        }
    }
}

// 22x28 clean vintage ivory & gold pointer + soft drop shadow
static constexpr int kCursorW = 22;
static constexpr int kCursorH = 28;
static const char* kCursorBitmap[kCursorH] = {
    "XX....................",
    "XWX...................",
    "XWWXS.................",
    "XWWGXS................",
    "XWWGGXS...............",
    "XWWGGGXS..............",
    "XWWGGGGXS.............",
    "XWWGGGGGXS............",
    "XWWGGGGGGXS...........",
    "XWWGGGGGGGXS..........",
    "XWWGGGGGGGGXS.........",
    "XWWGGGGGGGGGXS........",
    "XWWGGGGGGGGGGXS.......",
    "XWWGGGGGGGGGGGXS......",
    "XWWGGGGGGGGGGGDXS.....",
    "XWWGGGGGGGGGGGDDXS....",
    "XWWGGGGGGGGGGDDDDXS...",
    "XWWGGGGGGGGGGDDDDDXS..",
    "XWWGGGGGGGGXXXXXXXXS..",
    "XWWGGGXXGGDXSSSSSSSS..",
    "XWWGGX.XGGDXS.........",
    "XWWGX..XGGGDXS........",
    "XWWXS...XGGDXS........",
    "XWXS....XGGGDXS.......",
    "XXS......XGGDXS.......",
    "XS.......XGGDXS.......",
    "..........XDDXS.......",
    "...........XXS........"
};

static Uint32 g_cursorBackup[kCursorW * kCursorH];
static Uint16 g_cursorBackup16[kCursorW * kCursorH];

static void drawSoftCursor(SDL_Renderer* r, int mx, int my) {
    if (r->use16) {
        const Uint16 ink    = packRgb565(0x14, 0x0E, 0x08);
        const Uint16 ivory  = packRgb565(0xFF, 0xF6, 0xDC);
        const Uint16 gold   = packRgb565(0xF2, 0xCC, 0x64);
        const Uint16 bronze = packRgb565(0xB8, 0x88, 0x2C);
        for (int j = 0; j < kCursorH; ++j) {
            int py = my + j;
            if (py < 0 || py >= r->outH) continue;
            Uint16* row = r->fb16.data() + static_cast<size_t>(py) * r->outW;
            for (int i = 0; i < kCursorW; ++i) {
                int px = mx + i;
                if (px < 0 || px >= r->outW) continue;
                Uint16& dst = row[px];
                g_cursorBackup16[j * kCursorW + i] = dst;
                char c = kCursorBitmap[j][i];
                if (c == 'X')      dst = ink;
                else if (c == 'W') dst = ivory;
                else if (c == 'G') dst = gold;
                else if (c == 'D') dst = bronze;
                else if (c == 'S') dst = blendPixel16(dst, 0, 0, 0, 115);
            }
        }
        return;
    }
    for (int j = 0; j < kCursorH; ++j) {
        int py = my + j;
        if (py < 0 || py >= r->outH) continue;
        Uint32* row = r->fb.data() + static_cast<size_t>(py) * r->outW;
        for (int i = 0; i < kCursorW; ++i) {
            int px = mx + i;
            if (px < 0 || px >= r->outW) continue;
            Uint32& dst = row[px];
            g_cursorBackup[j * kCursorW + i] = dst;
            char c = kCursorBitmap[j][i];
            if (c == 'X')      dst = 0x00140E08u;
            else if (c == 'W') dst = 0x00FFF6DCu;
            else if (c == 'G') dst = 0x00F2CC64u;
            else if (c == 'D') dst = 0x00B8882Cu;
            else if (c == 'S') dst = blendPixel(dst, 0, 0, 0, 115);
        }
    }
}

static void restoreSoftCursor(SDL_Renderer* r, int mx, int my) {
    if (r->use16) {
        for (int j = 0; j < kCursorH; ++j) {
            int py = my + j;
            if (py < 0 || py >= r->outH) continue;
            Uint16* row = r->fb16.data() + static_cast<size_t>(py) * r->outW;
            for (int i = 0; i < kCursorW; ++i) {
                int px = mx + i;
                if (px < 0 || px >= r->outW) continue;
                row[px] = g_cursorBackup16[j * kCursorW + i];
            }
        }
        return;
    }
    for (int j = 0; j < kCursorH; ++j) {
        int py = my + j;
        if (py < 0 || py >= r->outH) continue;
        Uint32* row = r->fb.data() + static_cast<size_t>(py) * r->outW;
        for (int i = 0; i < kCursorW; ++i) {
            int px = mx + i;
            if (px < 0 || px >= r->outW) continue;
            row[px] = g_cursorBackup[j * kCursorW + i];
        }
    }
}

static void blitRectToLfb(SDL_Renderer* r, int x0, int y0, int x1, int y1) {
    if (!r || !g_vbeActive || g_lfbSel < 0) return;
    x0 = std::max(0, x0);
    y0 = std::max(0, y0);
    x1 = std::min(r->outW, x1);
    y1 = std::min(r->outH, y1);
    int w = x1 - x0;
    if (w <= 0 || y0 >= y1) return;

    if (g_vbeBpp == 16 && r->use16) {
        for (int y = y0; y < y1; ++y) {
            const Uint16* src = r->fb16.data() + static_cast<size_t>(y) * r->outW + x0;
            unsigned long dstOff = static_cast<unsigned long>(y) * g_vbePitch + static_cast<unsigned long>(x0) * 2u;
            _movedataw(_my_ds(), reinterpret_cast<unsigned long>(src), g_lfbSel, dstOff, static_cast<size_t>(w));
        }
    } else if (g_vbeBpp == 32) {
        for (int y = y0; y < y1; ++y) {
            const Uint32* src = r->fb.data() + static_cast<size_t>(y) * r->outW + x0;
            unsigned long dstOff = static_cast<unsigned long>(y) * g_vbePitch + static_cast<unsigned long>(x0) * 4u;
            _movedatal(_my_ds(), reinterpret_cast<unsigned long>(src), g_lfbSel, dstOff, static_cast<size_t>(w));
        }
    } else if (g_vbeBpp == 24) {
        for (int y = y0; y < y1; ++y) {
            const Uint32* src = r->fb.data() + static_cast<size_t>(y) * r->outW + x0;
            Uint8* dst = g_rowTmp.data();
            for (int x = 0; x < w; ++x) {
                Uint32 p = src[x];
                dst[0] = static_cast<Uint8>(p & 0xFFu);
                dst[1] = static_cast<Uint8>((p >> 8) & 0xFFu);
                dst[2] = static_cast<Uint8>((p >> 16) & 0xFFu);
                dst += 3;
            }
            unsigned long dstOff = static_cast<unsigned long>(y) * g_vbePitch + static_cast<unsigned long>(x0) * 3u;
            _movedatab(_my_ds(), reinterpret_cast<unsigned long>(g_rowTmp.data()), g_lfbSel, dstOff, static_cast<size_t>(w) * 3u);
        }
    } else if (g_vbeBpp == 16) {
        for (int y = y0; y < y1; ++y) {
            const Uint32* src = r->fb.data() + static_cast<size_t>(y) * r->outW + x0;
            Uint16* dst = reinterpret_cast<Uint16*>(g_rowTmp.data());
            for (int x = 0; x < w; ++x) {
                Uint32 p = src[x];
                Uint16 r5 = static_cast<Uint16>((p >> 19) & 0x1Fu);
                Uint16 g6 = static_cast<Uint16>((p >> 10) & 0x3Fu);
                Uint16 b5 = static_cast<Uint16>((p >> 3) & 0x1Fu);
                dst[x] = static_cast<Uint16>((r5 << 11) | (g6 << 5) | b5);
            }
            unsigned long dstOff = static_cast<unsigned long>(y) * g_vbePitch + static_cast<unsigned long>(x0) * 2u;
            _movedataw(_my_ds(), reinterpret_cast<unsigned long>(g_rowTmp.data()), g_lfbSel, dstOff, static_cast<size_t>(w));
        }
    }
}

static void updateLiveCursor() {
    if (!g_presentRenderer || !g_mousePresent || !g_mouseMoved || !g_vbeActive || g_lfbSel < 0) return;
    SDL_Renderer* r = g_presentRenderer;
    int newX = g_mouseX, newY = g_mouseY;
    if (!g_drawnCursorValid) {
        drawSoftCursor(r, newX, newY);
        blitRectToLfb(r, newX, newY, newX + kCursorW, newY + kCursorH);
        restoreSoftCursor(r, newX, newY);
        g_drawnCursorX = newX;
        g_drawnCursorY = newY;
        g_drawnCursorValid = true;
        return;
    }
    if (newX == g_drawnCursorX && newY == g_drawnCursorY) return;
    int oldX = g_drawnCursorX, oldY = g_drawnCursorY;
    if (std::abs(newX - oldX) < kCursorW && std::abs(newY - oldY) < kCursorH) {
        // Overlapping move: single atomic union-rect blit (zero flicker!)
        int ux0 = std::min(oldX, newX);
        int uy0 = std::min(oldY, newY);
        int ux1 = std::max(oldX, newX) + kCursorW;
        int uy1 = std::max(oldY, newY) + kCursorH;
        drawSoftCursor(r, newX, newY);
        blitRectToLfb(r, ux0, uy0, ux1, uy1);
        restoreSoftCursor(r, newX, newY);
    } else {
        // Disjoint move: restore old rect, then blit new cursor rect
        blitRectToLfb(r, oldX, oldY, oldX + kCursorW, oldY + kCursorH);
        drawSoftCursor(r, newX, newY);
        blitRectToLfb(r, newX, newY, newX + kCursorW, newY + kCursorH);
        restoreSoftCursor(r, newX, newY);
    }
    g_drawnCursorX = newX;
    g_drawnCursorY = newY;
}

// ==================== Public SDL2 Shim API ====================

static void dosCrashSignalHandler(int sig) {
    static volatile sig_atomic_t inHandler = 0;
    if (!inHandler) {
        inHandler = 1;
        SDL_Quit();
    }
    std::signal(sig, SIG_DFL);
    std::raise(sig);
}

int SDL_Init(Uint32 flags) {
    (void)flags;
    if (!vbeInit()) return -1;
    kbdInit();
    mouseInit(g_vbeW, g_vbeH);
    static bool atexitRegistered = false;
    if (!atexitRegistered) {
        std::atexit(SDL_Quit);
        std::signal(SIGABRT, dosCrashSignalHandler);
        std::signal(SIGFPE,  dosCrashSignalHandler);
        std::signal(SIGILL,  dosCrashSignalHandler);
        std::signal(SIGSEGV, dosCrashSignalHandler);
        atexitRegistered = true;
    }
    return 0;
}

void SDL_Quit(void) {
    g_presentRenderer = nullptr;
    g_drawnCursorValid = false;
    dosSpeakerStop();
    kbdShutdown();
    vbeShutdown();
}

const char* SDL_GetError(void) {
    return g_lastError;
}

SDL_bool SDL_SetHint(const char*, const char*) {
    return SDL_TRUE;
}

char* SDL_GetBasePath(void) {
    char* p = static_cast<char*>(std::malloc(3));
    if (p) std::strcpy(p, "./");
    return p;
}

char* SDL_GetPrefPath(const char*, const char*) {
    return SDL_GetBasePath();
}

void SDL_free(void* mem) {
    std::free(mem);
}

Uint64 SDL_GetPerformanceCounter(void) {
    return static_cast<Uint64>(uclock());
}

Uint64 SDL_GetPerformanceFrequency(void) {
    return static_cast<Uint64>(UCLOCKS_PER_SEC);
}

void SDL_Delay(Uint32 ms) {
    spkPump();
    pollMouse();
    updateLiveCursor();
    if (ms == 0) return;
    uclock_t target = uclock() + static_cast<uclock_t>((static_cast<uint64_t>(ms) * UCLOCKS_PER_SEC) / 1000u);
    while (uclock() < target) {
        spkPump();
        pollMouse();
        updateLiveCursor();
        __dpmi_yield();
    }
}

SDL_Window* SDL_CreateWindow(const char*, int, int, int, int, Uint32) {
    auto* win = new SDL_Window();
    win->w = g_vbeW;
    win->h = g_vbeH;
    return win;
}

void SDL_DestroyWindow(SDL_Window* window) {
    delete window;
}

void SDL_GetWindowSize(SDL_Window* window, int* w, int* h) {
    if (w) *w = window ? window->w : g_vbeW;
    if (h) *h = window ? window->h : g_vbeH;
}

void SDL_SetWindowIcon(SDL_Window*, SDL_Surface*) {}

SDL_Renderer* SDL_CreateRenderer(SDL_Window* window, int, Uint32) {
    auto* r = new SDL_Renderer();
    r->outW = window ? window->w : g_vbeW;
    r->outH = window ? window->h : g_vbeH;
    r->use16 = (g_vbeBpp == 16);
    if (r->use16) {
        r->fb16.assign(static_cast<size_t>(r->outW) * r->outH, 0);
    } else {
        r->fb.assign(static_cast<size_t>(r->outW) * r->outH, 0);
    }
    return r;
}

void SDL_DestroyRenderer(SDL_Renderer* renderer) {
    if (g_presentRenderer == renderer) {
        g_presentRenderer = nullptr;
        g_drawnCursorValid = false;
    }
    delete renderer;
}

int SDL_GetRendererOutputSize(SDL_Renderer* renderer, int* w, int* h) {
    if (w) *w = renderer ? renderer->outW : g_vbeW;
    if (h) *h = renderer ? renderer->outH : g_vbeH;
    return 0;
}

int SDL_SetRenderDrawBlendMode(SDL_Renderer* renderer, SDL_BlendMode blendMode) {
    if (renderer) renderer->drawBlend = blendMode;
    return 0;
}

int SDL_SetRenderDrawColor(SDL_Renderer* renderer, Uint8 r, Uint8 g, Uint8 b, Uint8 a) {
    if (renderer) {
        renderer->drawR = r;
        renderer->drawG = g;
        renderer->drawB = b;
        renderer->drawA = a;
    }
    return 0;
}

int SDL_RenderSetViewport(SDL_Renderer*, const SDL_Rect*) {
    return 0;
}

int SDL_RenderSetScale(SDL_Renderer* renderer, float scaleX, float scaleY) {
    if (renderer) {
        renderer->scaleX = scaleX;
        renderer->scaleY = scaleY;
    }
    return 0;
}

void SDL_RenderGetScale(SDL_Renderer* renderer, float* scaleX, float* scaleY) {
    if (scaleX) *scaleX = renderer ? renderer->scaleX : 1.0f;
    if (scaleY) *scaleY = renderer ? renderer->scaleY : 1.0f;
}

int SDL_RenderClear(SDL_Renderer* renderer) {
    if (!renderer) return -1;
    if (g_presentRenderer == renderer) g_drawnCursorValid = false;
    if (renderer->use16) {
        Uint16 col = packRgb565(renderer->drawR, renderer->drawG, renderer->drawB);
        std::fill(renderer->fb16.begin(), renderer->fb16.end(), col);
    } else {
        Uint32 col = (static_cast<Uint32>(renderer->drawR) << 16) |
                     (static_cast<Uint32>(renderer->drawG) << 8) |
                     static_cast<Uint32>(renderer->drawB);
        std::fill(renderer->fb.begin(), renderer->fb.end(), col);
    }
    return 0;
}

int SDL_RenderFillRect(SDL_Renderer* renderer, const SDL_Rect* rect) {
    if (!renderer) return -1;
    if (!rect) {
        fillRectPhys(renderer, 0, 0, renderer->outW, renderer->outH);
        return 0;
    }
    int x0 = static_cast<int>(std::floor(rect->x * renderer->scaleX));
    int y0 = static_cast<int>(std::floor(rect->y * renderer->scaleY));
    int x1 = static_cast<int>(std::ceil((rect->x + rect->w) * renderer->scaleX));
    int y1 = static_cast<int>(std::ceil((rect->y + rect->h) * renderer->scaleY));
    fillRectPhys(renderer, x0, y0, x1, y1);
    return 0;
}

int SDL_RenderDrawRect(SDL_Renderer* renderer, const SDL_Rect* rect) {
    if (!renderer || !rect) return -1;
    int x0 = static_cast<int>(std::floor(rect->x * renderer->scaleX));
    int y0 = static_cast<int>(std::floor(rect->y * renderer->scaleY));
    int x1 = static_cast<int>(std::ceil((rect->x + rect->w) * renderer->scaleX));
    int y1 = static_cast<int>(std::ceil((rect->y + rect->h) * renderer->scaleY));
    if (x1 <= x0 || y1 <= y0) return 0;
    fillRectPhys(renderer, x0, y0, x1, y0 + 1);
    fillRectPhys(renderer, x0, y1 - 1, x1, y1);
    fillRectPhys(renderer, x0, y0 + 1, x0 + 1, y1 - 1);
    fillRectPhys(renderer, x1 - 1, y0 + 1, x1, y1 - 1);
    return 0;
}

int SDL_RenderDrawPoint(SDL_Renderer* renderer, int x, int y) {
    if (!renderer) return -1;
    int px = static_cast<int>(std::floor(x * renderer->scaleX));
    int py = static_cast<int>(std::floor(y * renderer->scaleY));
    fillRectPhys(renderer, px, py, px + 1, py + 1);
    return 0;
}

int SDL_RenderDrawLine(SDL_Renderer* renderer, int x1, int y1, int x2, int y2) {
    if (!renderer) return -1;
    int px1 = static_cast<int>(std::floor(x1 * renderer->scaleX));
    int py1 = static_cast<int>(std::floor(y1 * renderer->scaleY));
    int px2 = static_cast<int>(std::floor(x2 * renderer->scaleX));
    int py2 = static_cast<int>(std::floor(y2 * renderer->scaleY));
    if (py1 == py2) {
        int a = std::min(px1, px2), b = std::max(px1, px2);
        fillRectPhys(renderer, a, py1, b + 1, py1 + 1);
        return 0;
    }
    if (px1 == px2) {
        int a = std::min(py1, py2), b = std::max(py1, py2);
        fillRectPhys(renderer, px1, a, px1 + 1, b + 1);
        return 0;
    }
    int dx = std::abs(px2 - px1), sx = (px1 < px2) ? 1 : -1;
    int dy = -std::abs(py2 - py1), sy = (py1 < py2) ? 1 : -1;
    int err = dx + dy;
    for (;;) {
        fillRectPhys(renderer, px1, py1, px1 + 1, py1 + 1);
        if (px1 == px2 && py1 == py2) break;
        int e2 = 2 * err;
        if (e2 >= dy) { err += dy; px1 += sx; }
        if (e2 <= dx) { err += dx; py1 += sy; }
    }
    return 0;
}

int SDL_RenderCopy(SDL_Renderer* renderer, SDL_Texture* tex, const SDL_Rect* srcrect, const SDL_Rect* dstrect) {
    if (!renderer || !tex || tex->w <= 0 || tex->h <= 0) return -1;

    int sx0 = srcrect ? srcrect->x : 0;
    int sy0 = srcrect ? srcrect->y : 0;
    int sw  = srcrect ? srcrect->w : tex->w;
    int sh  = srcrect ? srcrect->h : tex->h;
    if (sw <= 0 || sh <= 0) return 0;

    int dx0 = dstrect ? static_cast<int>(std::floor(dstrect->x * renderer->scaleX)) : 0;
    int dy0 = dstrect ? static_cast<int>(std::floor(dstrect->y * renderer->scaleY)) : 0;
    int dw  = dstrect ? static_cast<int>(std::ceil(dstrect->w * renderer->scaleX)) : renderer->outW;
    int dh  = dstrect ? static_cast<int>(std::ceil(dstrect->h * renderer->scaleY)) : renderer->outH;
    if (dw <= 0 || dh <= 0) return 0;

    int cx0 = std::max(0, dx0);
    int cy0 = std::max(0, dy0);
    int cx1 = std::min(renderer->outW, dx0 + dw);
    int cy1 = std::min(renderer->outH, dy0 + dh);
    if (cx0 >= cx1 || cy0 >= cy1) return 0;

    const int texW = tex->w;
    const int texH = tex->h;
    const Uint8 mR = tex->modR, mG = tex->modG, mB = tex->modB, mA = tex->modA;
    const bool modulated = (mR != 255 || mG != 255 || mB != 255);
    const bool doBlend = (tex->blendMode == SDL_BLENDMODE_BLEND) && (tex->hasAlpha || mA < 255);

    int32_t stepX = (sw << 16) / dw;
    int32_t stepY = (sh << 16) / dh;
    int32_t startU = (sx0 << 16) + (cx0 - dx0) * stepX;
    int32_t curV = (sy0 << 16) + (cy0 - dy0) * stepY;

    // Fast path for opaque RGB565 textures (e.g., 800x600 backgrounds & card art)
    if (tex->format == SDL_PIXELFORMAT_RGB565) {
        const Uint16* src16 = tex->pixels16.data();
        if (renderer->use16) {
            if (!modulated && sx0 == 0 && sy0 == 0 && sw == texW && sh == texH &&
                dx0 == 0 && dy0 == 0 && dw == renderer->outW && dh == renderer->outH &&
                texW == renderer->outW && texH == renderer->outH) {
                std::memcpy(renderer->fb16.data(), src16,
                            static_cast<size_t>(texW) * static_cast<size_t>(texH) * sizeof(Uint16));
                return 0;
            }
            for (int y = cy0; y < cy1; ++y) {
                int sy = std::clamp<int>(curV >> 16, 0, texH - 1);
                curV += stepY;
                const Uint16* srow = src16 + static_cast<size_t>(sy) * texW;
                Uint16* drow = renderer->fb16.data() + static_cast<size_t>(y) * renderer->outW;
                int32_t curU = startU;
                if (!modulated) {
                    for (int x = cx0; x < cx1; ++x) {
                        int sx = curU >> 16;
                        curU += stepX;
                        if (sx < 0) sx = 0;
                        else if (sx >= texW) sx = texW - 1;
                        drow[x] = srow[sx];
                    }
                } else {
                    for (int x = cx0; x < cx1; ++x) {
                        int sx = curU >> 16;
                        curU += stepX;
                        if (sx < 0) sx = 0;
                        else if (sx >= texW) sx = texW - 1;
                        Uint16 px = srow[sx];
                        Uint32 r5 = ((px >> 11) & 31u) * mR >> 8;
                        Uint32 g6 = ((px >> 5) & 63u) * mG >> 8;
                        Uint32 b5 = (px & 31u) * mB >> 8;
                        drow[x] = static_cast<Uint16>((r5 << 11) | (g6 << 5) | b5);
                    }
                }
            }
        } else {
            for (int y = cy0; y < cy1; ++y) {
                int sy = std::clamp<int>(curV >> 16, 0, texH - 1);
                curV += stepY;
                const Uint16* srow = src16 + static_cast<size_t>(sy) * texW;
                Uint32* drow = renderer->fb.data() + static_cast<size_t>(y) * renderer->outW;
                int32_t curU = startU;
                if (!modulated) {
                    for (int x = cx0; x < cx1; ++x) {
                        int sx = curU >> 16;
                        curU += stepX;
                        if (sx < 0) sx = 0;
                        else if (sx >= texW) sx = texW - 1;
                        drow[x] = unpackRgb565ToXrgb(srow[sx]);
                    }
                } else {
                    for (int x = cx0; x < cx1; ++x) {
                        int sx = curU >> 16;
                        curU += stepX;
                        if (sx < 0) sx = 0;
                        else if (sx >= texW) sx = texW - 1;
                        Uint32 c = unpackRgb565ToXrgb(srow[sx]);
                        Uint32 r = (((c >> 16) & 0xFFu) * mR) >> 8;
                        Uint32 g = (((c >> 8) & 0xFFu) * mG) >> 8;
                        Uint32 b = ((c & 0xFFu) * mB) >> 8;
                        drow[x] = 0xFF000000u | (r << 16) | (g << 8) | b;
                    }
                }
            }
        }
        return 0;
    }

    const Uint32* srcPixels = tex->pixels.data();
    if (renderer->use16) {
        for (int y = cy0; y < cy1; ++y) {
            int sy = std::clamp<int>(curV >> 16, 0, texH - 1);
            curV += stepY;
            const Uint32* srow = srcPixels + static_cast<size_t>(sy) * texW;
            Uint16* drow = renderer->fb16.data() + static_cast<size_t>(y) * renderer->outW;
            int32_t curU = startU;

            if (!doBlend && !modulated) {
                for (int x = cx0; x < cx1; ++x) {
                    int sx = curU >> 16;
                    curU += stepX;
                    if (sx < 0) sx = 0;
                    else if (sx >= texW) sx = texW - 1;
                    Uint32 p = srow[sx];
                    drow[x] = packRgb565(static_cast<Uint8>(p & 0xFFu),
                                         static_cast<Uint8>((p >> 8) & 0xFFu),
                                         static_cast<Uint8>((p >> 16) & 0xFFu));
                }
            } else {
                for (int x = cx0; x < cx1; ++x) {
                    int sx = curU >> 16;
                    curU += stepX;
                    if (sx < 0) sx = 0;
                    else if (sx >= texW) sx = texW - 1;
                    Uint32 p = srow[sx];
                    Uint8 a = 255;
                    if (doBlend) {
                        a = static_cast<Uint8>(p >> 24);
                        if (mA != 255) a = static_cast<Uint8>((a * mA) >> 8);
                        if (a == 0) continue;
                    }
                    Uint8 r = static_cast<Uint8>(p & 0xFFu);
                    Uint8 g = static_cast<Uint8>((p >> 8) & 0xFFu);
                    Uint8 b = static_cast<Uint8>((p >> 16) & 0xFFu);
                    if (modulated) {
                        r = static_cast<Uint8>((r * mR) >> 8);
                        g = static_cast<Uint8>((g * mG) >> 8);
                        b = static_cast<Uint8>((b * mB) >> 8);
                    }
                    drow[x] = (doBlend && a < 255) ? blendPixel16(drow[x], r, g, b, a) : packRgb565(r, g, b);
                }
            }
        }
        return 0;
    }

    for (int y = cy0; y < cy1; ++y) {
        int sy = std::clamp<int>(curV >> 16, 0, texH - 1);
        curV += stepY;
        const Uint32* srow = srcPixels + static_cast<size_t>(sy) * texW;
        Uint32* drow = renderer->fb.data() + static_cast<size_t>(y) * renderer->outW;
        int32_t curU = startU;

        if (!doBlend && !modulated) {
            for (int x = cx0; x < cx1; ++x) {
                int sx = curU >> 16;
                curU += stepX;
                if (sx < 0) sx = 0;
                else if (sx >= texW) sx = texW - 1;
                Uint32 p = srow[sx]; // ABGR8888: R in low byte
                drow[x] = ((p & 0xFFu) << 16) | (p & 0xFF00u) | ((p >> 16) & 0xFFu);
            }
        } else {
            for (int x = cx0; x < cx1; ++x) {
                int sx = curU >> 16;
                curU += stepX;
                if (sx < 0) sx = 0;
                else if (sx >= texW) sx = texW - 1;
                Uint32 p = srow[sx];
                Uint8 a = 255;
                if (doBlend) {
                    a = static_cast<Uint8>(p >> 24);
                    if (mA != 255) a = static_cast<Uint8>((a * mA) >> 8);
                    if (a == 0) continue;
                }
                Uint8 r = static_cast<Uint8>(p & 0xFFu);
                Uint8 g = static_cast<Uint8>((p >> 8) & 0xFFu);
                Uint8 b = static_cast<Uint8>((p >> 16) & 0xFFu);
                if (modulated) {
                    r = static_cast<Uint8>((r * mR) >> 8);
                    g = static_cast<Uint8>((g * mG) >> 8);
                    b = static_cast<Uint8>((b * mB) >> 8);
                }
                drow[x] = doBlend
                    ? blendPixel(drow[x], r, g, b, a)
                    : ((static_cast<Uint32>(r) << 16) | (static_cast<Uint32>(g) << 8) | b);
            }
        }
    }
    return 0;
}

void SDL_RenderPresent(SDL_Renderer* renderer) {
    if (!renderer || !g_vbeActive || g_lfbSel < 0) return;

    spkPump();
    pollMouse();

    bool drewCursor = g_mousePresent && g_mouseMoved;
    int cx = g_mouseX, cy = g_mouseY;
    if (drewCursor) drawSoftCursor(renderer, cx, cy);

    if (g_vbeBpp == 32) {
        if (g_vbePitch == renderer->outW * 4) {
            _movedatal(_my_ds(), reinterpret_cast<unsigned long>(renderer->fb.data()),
                       g_lfbSel, 0, static_cast<size_t>(renderer->outW) * renderer->outH);
        } else {
            for (int y = 0; y < renderer->outH; ++y) {
                _movedatal(_my_ds(),
                           reinterpret_cast<unsigned long>(renderer->fb.data() + static_cast<size_t>(y) * renderer->outW),
                           g_lfbSel, static_cast<unsigned long>(y) * g_vbePitch,
                           static_cast<size_t>(renderer->outW));
            }
        }
    } else if (g_vbeBpp == 24) {
        for (int y = 0; y < renderer->outH; ++y) {
            const Uint32* src = renderer->fb.data() + static_cast<size_t>(y) * renderer->outW;
            Uint8* dst = g_rowTmp.data();
            for (int x = 0; x < renderer->outW; ++x) {
                Uint32 p = src[x];
                dst[0] = static_cast<Uint8>(p & 0xFFu);
                dst[1] = static_cast<Uint8>((p >> 8) & 0xFFu);
                dst[2] = static_cast<Uint8>((p >> 16) & 0xFFu);
                dst += 3;
            }
            _movedatab(_my_ds(), reinterpret_cast<unsigned long>(g_rowTmp.data()),
                       g_lfbSel, static_cast<unsigned long>(y) * g_vbePitch,
                       static_cast<size_t>(renderer->outW) * 3);
        }
    } else if (g_vbeBpp == 16) {
        if (renderer->use16) {
            if (g_vbePitch == renderer->outW * 2) {
                size_t totalPixels = static_cast<size_t>(renderer->outW) * renderer->outH;
                if ((totalPixels & 1u) == 0u) {
                    _movedatal(_my_ds(), reinterpret_cast<unsigned long>(renderer->fb16.data()),
                               g_lfbSel, 0, totalPixels >> 1);
                } else {
                    _movedataw(_my_ds(), reinterpret_cast<unsigned long>(renderer->fb16.data()),
                               g_lfbSel, 0, totalPixels);
                }
            } else {
                for (int y = 0; y < renderer->outH; ++y) {
                    _movedataw(_my_ds(),
                               reinterpret_cast<unsigned long>(renderer->fb16.data() + static_cast<size_t>(y) * renderer->outW),
                               g_lfbSel, static_cast<unsigned long>(y) * g_vbePitch,
                               static_cast<size_t>(renderer->outW));
                }
            }
        } else {
            for (int y = 0; y < renderer->outH; ++y) {
                const Uint32* src = renderer->fb.data() + static_cast<size_t>(y) * renderer->outW;
                Uint16* dst = reinterpret_cast<Uint16*>(g_rowTmp.data());
                for (int x = 0; x < renderer->outW; ++x) {
                    Uint32 p = src[x];
                    Uint16 r5 = static_cast<Uint16>((p >> 19) & 0x1Fu);
                    Uint16 g6 = static_cast<Uint16>((p >> 10) & 0x3Fu);
                    Uint16 b5 = static_cast<Uint16>((p >> 3) & 0x1Fu);
                    dst[x] = static_cast<Uint16>((r5 << 11) | (g6 << 5) | b5);
                }
                _movedataw(_my_ds(), reinterpret_cast<unsigned long>(g_rowTmp.data()),
                           g_lfbSel, static_cast<unsigned long>(y) * g_vbePitch,
                           static_cast<size_t>(renderer->outW));
            }
        }
    }

    if (drewCursor) restoreSoftCursor(renderer, cx, cy);
    g_presentRenderer = renderer;
    g_drawnCursorX = cx;
    g_drawnCursorY = cy;
    g_drawnCursorValid = drewCursor;
}

int SDL_RenderReadPixels(SDL_Renderer* renderer, const SDL_Rect* rect, Uint32 format, void* pixels, int pitch) {
    (void)rect;
    (void)format;
    if (!renderer || !pixels) return -1;
    if (renderer->use16) {
        for (int y = 0; y < renderer->outH; ++y) {
            Uint32* dst = reinterpret_cast<Uint32*>(static_cast<Uint8*>(pixels) + y * pitch);
            const Uint16* src = renderer->fb16.data() + static_cast<size_t>(y) * renderer->outW;
            for (int x = 0; x < renderer->outW; ++x) {
                dst[x] = 0xFF000000u | unpackRgb565ToXrgb(src[x]);
            }
        }
        return 0;
    }
    for (int y = 0; y < renderer->outH; ++y) {
        Uint32* dst = reinterpret_cast<Uint32*>(static_cast<Uint8*>(pixels) + y * pitch);
        const Uint32* src = renderer->fb.data() + static_cast<size_t>(y) * renderer->outW;
        for (int x = 0; x < renderer->outW; ++x) {
            dst[x] = 0xFF000000u | src[x];
        }
    }
    return 0;
}

// ==================== Surfaces & Textures ====================

SDL_Surface* SDL_CreateRGBSurfaceWithFormat(Uint32, int width, int height, int, Uint32 format) {
    auto* s = new SDL_Surface();
    s->w = width;
    s->h = height;
    s->pitch = width * 4;
    s->format = format;
    s->pixels = std::calloc(static_cast<size_t>(width) * height, 4);
    s->ownsPixels = 1;
    return s;
}

SDL_Surface* SDL_CreateRGBSurfaceWithFormatFrom(void* pixels, int width, int height, int, int pitch, Uint32 format) {
    auto* s = new SDL_Surface();
    s->w = width;
    s->h = height;
    s->pitch = pitch;
    s->format = format;
    s->pixels = pixels;
    s->ownsPixels = 0;
    return s;
}

void SDL_FreeSurface(SDL_Surface* surface) {
    if (!surface) return;
    if (surface->ownsPixels) std::free(surface->pixels);
    delete surface;
}

int SDL_SaveBMP(SDL_Surface* surface, const char* file) {
    if (!surface || !surface->pixels || !file) return -1;
    FILE* fp = std::fopen(file, "wb");
    if (!fp) return -1;

    int w = surface->w, h = surface->h;
    int rowStride = (w * 3 + 3) & ~3;
    uint32_t imgSize = static_cast<uint32_t>(rowStride * h);
    uint32_t fileSize = 54u + imgSize;

    uint8_t hdr[54] = {0};
    hdr[0] = 'B'; hdr[1] = 'M';
    std::memcpy(hdr + 2, &fileSize, 4);
    uint32_t off = 54; std::memcpy(hdr + 10, &off, 4);
    uint32_t dib = 40; std::memcpy(hdr + 14, &dib, 4);
    std::memcpy(hdr + 18, &w, 4);
    std::memcpy(hdr + 22, &h, 4);
    uint16_t planes = 1; std::memcpy(hdr + 26, &planes, 2);
    uint16_t bpp = 24; std::memcpy(hdr + 28, &bpp, 2);
    std::memcpy(hdr + 34, &imgSize, 4);
    std::fwrite(hdr, 1, 54, fp);

    std::vector<uint8_t> row(static_cast<size_t>(rowStride), 0);
    for (int y = h - 1; y >= 0; --y) {
        const Uint32* src = reinterpret_cast<const Uint32*>(
            static_cast<const uint8_t*>(surface->pixels) + y * surface->pitch);
        for (int x = 0; x < w; ++x) {
            Uint32 p = src[x]; // ARGB8888
            row[x * 3 + 0] = static_cast<uint8_t>(p & 0xFFu);
            row[x * 3 + 1] = static_cast<uint8_t>((p >> 8) & 0xFFu);
            row[x * 3 + 2] = static_cast<uint8_t>((p >> 16) & 0xFFu);
        }
        std::fwrite(row.data(), 1, row.size(), fp);
    }
    std::fclose(fp);
    return 0;
}

SDL_Texture* SDL_CreateTexture(SDL_Renderer*, Uint32 format, int, int w, int h) {
    auto* t = new SDL_Texture();
    t->w = w;
    t->h = h;
    t->format = format;
    if (format == SDL_PIXELFORMAT_RGB565) {
        t->pixels16.assign(static_cast<size_t>(w) * h, 0);
        t->hasAlpha = false;
    } else {
        t->pixels.assign(static_cast<size_t>(w) * h, 0);
    }
    return t;
}

SDL_Texture* SDL_CreateTextureFromSurface(SDL_Renderer* renderer, SDL_Surface* surface) {
    if (!surface || !surface->pixels) return nullptr;
    SDL_Texture* t = SDL_CreateTexture(renderer, surface->format, SDL_TEXTUREACCESS_STATIC, surface->w, surface->h);
    if (!t) return nullptr;
    SDL_UpdateTexture(t, nullptr, surface->pixels, surface->pitch);
    return t;
}

void SDL_DestroyTexture(SDL_Texture* texture) {
    delete texture;
}

int SDL_UpdateTexture(SDL_Texture* texture, const SDL_Rect*, const void* pixels, int pitch) {
    if (!texture || !pixels) return -1;
    if (texture->format == SDL_PIXELFORMAT_RGB565) {
        for (int y = 0; y < texture->h; ++y) {
            const Uint16* src = reinterpret_cast<const Uint16*>(static_cast<const Uint8*>(pixels) + y * pitch);
            Uint16* dst = texture->pixels16.data() + static_cast<size_t>(y) * texture->w;
            std::memcpy(dst, src, static_cast<size_t>(texture->w) * 2u);
        }
        texture->hasAlpha = false;
        return 0;
    }
    bool anyAlpha = false;
    for (int y = 0; y < texture->h; ++y) {
        const Uint32* src = reinterpret_cast<const Uint32*>(static_cast<const Uint8*>(pixels) + y * pitch);
        Uint32* dst = texture->pixels.data() + static_cast<size_t>(y) * texture->w;
        for (int x = 0; x < texture->w; ++x) {
            Uint32 p = src[x];
            dst[x] = p;
            if ((p >> 24) != 255u) anyAlpha = true;
        }
    }
    texture->hasAlpha = anyAlpha;
    return 0;
}

int SDL_QueryTexture(SDL_Texture* texture, Uint32* format, int* access, int* w, int* h) {
    if (!texture) return -1;
    if (format) *format = texture->format;
    if (access) *access = SDL_TEXTUREACCESS_STATIC;
    if (w) *w = texture->w;
    if (h) *h = texture->h;
    return 0;
}

int SDL_SetTextureBlendMode(SDL_Texture* texture, SDL_BlendMode blendMode) {
    if (texture) texture->blendMode = blendMode;
    return 0;
}

int SDL_SetTextureColorMod(SDL_Texture* texture, Uint8 r, Uint8 g, Uint8 b) {
    if (texture) {
        texture->modR = r;
        texture->modG = g;
        texture->modB = b;
    }
    return 0;
}

int SDL_SetTextureAlphaMod(SDL_Texture* texture, Uint8 alpha) {
    if (texture) texture->modA = alpha;
    return 0;
}

// ==================== Events & Controllers ====================

int SDL_PollEvent(SDL_Event* event) {
    spkPump();
    pollKeyboard();
    pollMouse();
    if (g_evHead == g_evTail) return 0;
    if (event) *event = g_evQueue[g_evHead];
    g_evHead = (g_evHead + 1) & 127;
    return 1;
}

int SDL_NumJoysticks(void) { return 0; }
SDL_bool SDL_IsGameController(int) { return SDL_FALSE; }
SDL_GameController* SDL_GameControllerOpen(int) { return nullptr; }
void SDL_GameControllerClose(SDL_GameController*) {}
SDL_Joystick* SDL_GameControllerGetJoystick(SDL_GameController*) { return nullptr; }
SDL_JoystickID SDL_JoystickInstanceID(SDL_Joystick*) { return -1; }

// ==================== Audio (PC Speaker stub for SDL2 Audio API) ====================

SDL_AudioDeviceID SDL_OpenAudioDevice(const char*, int, const SDL_AudioSpec* desired, SDL_AudioSpec* obtained, int) {
    if (obtained && desired) *obtained = *desired;
    return 1;
}

void SDL_CloseAudioDevice(SDL_AudioDeviceID) {
    dosSpeakerStop();
}

void SDL_PauseAudioDevice(SDL_AudioDeviceID, int pause_on) {
    if (pause_on) dosSpeakerStop();
}

void SDL_LockAudioDevice(SDL_AudioDeviceID) {}
void SDL_UnlockAudioDevice(SDL_AudioDeviceID) {}
