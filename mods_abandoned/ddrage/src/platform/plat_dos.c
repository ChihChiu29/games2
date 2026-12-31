#include "ddrage.h"
#include "music_data.h"
#include <string.h>
#include <dpmi.h>
#include <go32.h>
#include <pc.h>
#include <sys/movedata.h>

/* ==================== VGA Mode 13h ==================== */
void plat_vga_init(void) {
    __dpmi_regs r;
    memset(&r, 0, sizeof(r));
    r.x.ax = 0x0013; /* 320x200 256-color */
    __dpmi_int(0x10, &r);
}

void plat_vga_upload_palette(const uint8_t pal[256][3]) {
    outportb(0x3C8, 0);
    for (int i = 0; i < 256; i++) {
        outportb(0x3C9, pal[i][0] >> 2);
        outportb(0x3C9, pal[i][1] >> 2);
        outportb(0x3C9, pal[i][2] >> 2);
    }
}

void plat_vga_flip(void) {
    while (inportb(0x3DA) & 0x08) {}
    while (!(inportb(0x3DA) & 0x08)) {}
    dosmemput(g_fb, SCREEN_W * SCREEN_H, 0xA0000);
}

void plat_vga_shutdown(void) {
    __dpmi_regs r;
    memset(&r, 0, sizeof(r));
    r.x.ax = 0x0003; /* Text mode 80x25 */
    __dpmi_int(0x10, &r);
}

/* ==================== INT 9h Keyboard + Gameport ==================== */
static volatile uint8_t g_keys[128];
static volatile uint8_t g_ext_prefix = 0;
static _go32_dpmi_seginfo g_old_kbd, g_new_kbd;
static int g_kbd_installed = 0;

static void kbd_isr(void) {
    uint8_t sc = inportb(0x60);
    if (sc == 0xE0) {
        g_ext_prefix = 1;
    } else {
        uint8_t code = sc & 0x7F;
        uint8_t pressed = (sc & 0x80) ? 0 : 1;
        /* Ignore AT/NumLock fake shift sequences (0xE0 0x2A / 0xE0 0x36) */
        if (!(g_ext_prefix && (code == 0x2A || code == 0x36))) {
            g_keys[code] = pressed;
        }
        g_ext_prefix = 0;
    }
    outportb(0x20, 0x20);
}
static void kbd_isr_end(void) {}

void input_init(void) {
    input_buf_reset();
    memset((void *)g_keys, 0, sizeof(g_keys));
    _go32_dpmi_lock_data((void *)g_keys, sizeof(g_keys));
    _go32_dpmi_lock_data((void *)&g_ext_prefix, sizeof(g_ext_prefix));
    _go32_dpmi_lock_code((void *)kbd_isr, (unsigned long)kbd_isr_end - (unsigned long)kbd_isr);
    _go32_dpmi_get_protected_mode_interrupt_vector(0x09, &g_old_kbd);
    g_new_kbd.pm_offset = (unsigned long)kbd_isr;
    g_new_kbd.pm_selector = _go32_my_cs();
    _go32_dpmi_allocate_iret_wrapper(&g_new_kbd);
    _go32_dpmi_set_protected_mode_interrupt_vector(0x09, &g_new_kbd);
    g_kbd_installed = 1;
}

void input_shutdown(void) {
    if (g_kbd_installed) {
        _go32_dpmi_set_protected_mode_interrupt_vector(0x09, &g_old_kbd);
        _go32_dpmi_free_iret_wrapper(&g_new_kbd);
        g_kbd_installed = 0;
    }
}

uint16_t input_poll(void) {
    uint16_t m = 0;
    if (g_keys[0x1E] || g_keys[0x4B]) m |= IN_LEFT;
    if (g_keys[0x20] || g_keys[0x4D]) m |= IN_RIGHT;
    if (g_keys[0x11] || g_keys[0x48]) m |= IN_UP;
    if (g_keys[0x1F] || g_keys[0x50]) m |= IN_DOWN;
    if (g_keys[0x24] || g_keys[0x2C]) m |= IN_ATK;
    if (g_keys[0x25] || g_keys[0x2D] || g_keys[0x39]) m |= IN_JMP;
    if (g_keys[0x26] || g_keys[0x2E]) m |= IN_STAR;
    if (g_keys[0x17]) m |= IN_QSPEC;
    if (g_keys[0x1C]) m |= IN_START;
    if (g_keys[0x01]) m |= IN_ESC;

    uint8_t jb = inportb(0x201);
    if (jb != 0x00 && jb != 0xFF && (jb & 0xF0) != 0xF0 && (jb & 0xF0) != 0x00) {
        if (!(jb & 0x10)) m |= IN_ATK;
        if (!(jb & 0x20)) m |= IN_JMP;
        if (!(jb & 0x40)) m |= IN_STAR;
        if (!(jb & 0x80)) m |= IN_START;
    }
    return m;
}

/* ==================== AdLib / OPL2 FM Synth ==================== */
static void opl_write(uint8_t reg, uint8_t val) {
    outportb(0x388, reg);
    for (int i = 0; i < 6; i++) inportb(0x388);
    outportb(0x389, val);
    for (int i = 0; i < 35; i++) inportb(0x388);
}

static const uint8_t CH_MOD[9] = {0x00, 0x01, 0x02, 0x08, 0x09, 0x0A, 0x10, 0x11, 0x12};
static const uint8_t CH_CAR[9] = {0x03, 0x04, 0x05, 0x0B, 0x0C, 0x0D, 0x13, 0x14, 0x15};
static const uint16_t NOTE_FNUM[12] = {
    0x157, 0x16B, 0x181, 0x198, 0x1B0, 0x1CA, 0x1E5, 0x202, 0x220, 0x241, 0x263, 0x287
};

static int g_bgm_tick = 0;
static int g_last_mode = 0;
static int g_sfx_timer[3] = {0, 0, 0};
static int g_sfx_rr = 0;

static void opl_setup_voice(int ch, uint8_t m20, uint8_t c20, uint8_t m40, uint8_t c40,
                            uint8_t m60, uint8_t c60, uint8_t m80, uint8_t c80, uint8_t fb) {
    uint8_t m = CH_MOD[ch], c = CH_CAR[ch];
    opl_write(0x20 + m, m20); opl_write(0x20 + c, c20);
    opl_write(0x40 + m, m40); opl_write(0x40 + c, c40);
    opl_write(0x60 + m, m60); opl_write(0x60 + c, c60);
    opl_write(0x80 + m, m80); opl_write(0x80 + c, c80);
    opl_write(0xC0 + ch, fb);
}

static void opl_note(int ch, uint16_t fnum, int block, int on) {
    opl_write(0xA0 + ch, fnum & 0xFF);
    opl_write(0xB0 + ch, (uint8_t)((on ? 0x20 : 0) | ((block & 7) << 2) | ((fnum >> 8) & 3)));
}

void sound_init(void) {
    for (int r = 1; r <= 0xF5; r++) opl_write((uint8_t)r, 0);
    opl_write(0x01, 0x20);
    opl_setup_voice(0, 0x21, 0x21, 0x14, 0x06, 0xF4, 0xF4, 0x24, 0x26, 0x08);
    opl_setup_voice(1, 0x22, 0x21, 0x18, 0x0A, 0xF2, 0xF2, 0x35, 0x36, 0x06);
    opl_setup_voice(2, 0x01, 0x02, 0x24, 0x14, 0xF6, 0xF6, 0x48, 0x48, 0x04);
    opl_setup_voice(3, 0x01, 0x01, 0x06, 0x08, 0xF9, 0xF9, 0x1F, 0x1F, 0x0E);
    for (int s = 4; s <= 6; s++) {
        opl_setup_voice(s, 0x01, 0x01, 0x08, 0x02, 0xF8, 0xF8, 0x0F, 0x0F, 0x0E);
    }
}

void sound_shutdown(void) {
    for (int ch = 0; ch < 9; ch++) opl_note(ch, 0, 0, 0);
}

static int alloc_sfx_slot(void) {
    for (int k = 0; k < 3; k++) {
        int idx = (g_sfx_rr + k) % 3;
        if (g_sfx_timer[idx] <= 0) {
            g_sfx_rr = (idx + 1) % 3;
            return idx;
        }
    }
    int idx = g_sfx_rr;
    g_sfx_rr = (g_sfx_rr + 1) % 3;
    return idx;
}

void sound_play(SfxId id) {
    int slot = alloc_sfx_slot();
    int ch = 4 + slot;
    opl_note(ch, 0, 0, 0);
    switch (id) {
        case SFX_PUNCH:   opl_setup_voice(ch, 0x01,0x01,0x04,0x02,0xFA,0xFA,0x1F,0x1F,0x0E); opl_note(ch, 0x180, 2, 1); g_sfx_timer[slot] = 6; break;
        case SFX_HEAVY:   opl_setup_voice(ch, 0x01,0x01,0x00,0x00,0xF8,0xF8,0x1A,0x1A,0x0E); opl_note(ch, 0x140, 1, 1); g_sfx_timer[slot] = 10; break;
        case SFX_WHOOSH:  opl_setup_voice(ch, 0x03,0x01,0x10,0x08,0xD8,0xD8,0x2F,0x2F,0x0C); opl_note(ch, 0x240, 4, 1); g_sfx_timer[slot] = 5; break;
        case SFX_SPECIAL: opl_setup_voice(ch, 0x22,0x21,0x06,0x00,0xF4,0xF4,0x28,0x28,0x0A); opl_note(ch, 0x260, 5, 1); g_sfx_timer[slot] = 14; break;
        case SFX_WAVE:    opl_setup_voice(ch, 0x24,0x21,0x0A,0x02,0xE5,0xE5,0x26,0x26,0x0C); opl_note(ch, 0x200, 4, 1); g_sfx_timer[slot] = 12; break;
        case SFX_STAR:    opl_setup_voice(ch, 0x21,0x22,0x02,0x00,0xF2,0xF2,0x14,0x14,0x0E); opl_note(ch, 0x280, 6, 1); g_sfx_timer[slot] = 22; break;
        case SFX_PICKUP:  opl_setup_voice(ch, 0x01,0x01,0x18,0x04,0xF6,0xF6,0x28,0x28,0x04); opl_note(ch, 0x263, 5, 1); g_sfx_timer[slot] = 8; break;
        case SFX_PERK:    opl_setup_voice(ch, 0x21,0x22,0x10,0x02,0xF4,0xF4,0x25,0x25,0x06); opl_note(ch, 0x287, 5, 1); g_sfx_timer[slot] = 18; break;
        case SFX_CRATE:
        case SFX_EXPLODE: opl_setup_voice(ch, 0x07,0x01,0x00,0x00,0xF5,0xF5,0x16,0x16,0x0E); opl_note(ch, 0x120, 1, 1); g_sfx_timer[slot] = 14; break;
        case SFX_HURT:    opl_setup_voice(ch, 0x01,0x01,0x04,0x02,0xF7,0xF7,0x2A,0x2A,0x0C); opl_note(ch, 0x16B, 2, 1); g_sfx_timer[slot] = 9; break;
        case SFX_BOSS:    opl_setup_voice(ch, 0x21,0x21,0x04,0x00,0xF3,0xF3,0x14,0x14,0x0A); opl_note(ch, 0x157, 3, 1); g_sfx_timer[slot] = 24; break;
    }
}

void sound_tick(int mode) {
    for (int s = 0; s < 3; s++) {
        if (g_sfx_timer[s] > 0) {
            g_sfx_timer[s]--;
            if (g_sfx_timer[s] == 0) opl_note(4 + s, 0, 0, 0);
        }
    }
    if (mode <= 0) {
        for (int ch = 0; ch < 4; ch++) opl_note(ch, 0, 0, 0);
        g_last_mode = 0;
        return;
    }
    if (mode != g_last_mode) { g_bgm_tick = 0; g_last_mode = mode; }
    int tempo = (mode == 2) ? 7 : 9;
    if ((g_bgm_tick % tempo) == 0) {
        int step = (g_bgm_tick / tempo) & 63;
        const int8_t *bass = (mode == 2) ? BOSS_BASS : STAGE_BASS;
        const int8_t *lead = (mode == 2) ? BOSS_LEAD : STAGE_LEAD;
        const uint8_t *drum = (mode == 2) ? BOSS_DRUM : STAGE_DRUM;

        int8_t bn = bass[step];
        opl_note(0, 0, 0, 0);
        if (bn >= 0) opl_note(0, NOTE_FNUM[bn % 12], 2 + bn / 12, 1);

        int8_t ln = lead[step];
        opl_note(1, 0, 0, 0);
        if (ln >= 0) opl_note(1, NOTE_FNUM[ln % 12], 3 + ln / 12, 1);

        int8_t an = STAGE_ARP[step];
        opl_note(2, 0, 0, 0);
        opl_note(2, NOTE_FNUM[an % 12], 4 + an / 12, 1);

        uint8_t dr = drum[step & 15];
        opl_note(3, 0, 0, 0);
        if (dr == 1) {
            opl_setup_voice(3, 0x01,0x01,0x08,0x04,0xFA,0xFA,0x1F,0x1F,0x0C);
            opl_note(3, 0x130, 1, 1);
        } else if (dr == 2) {
            opl_setup_voice(3, 0x07,0x03,0x02,0x06,0xFA,0xFA,0x2F,0x2F,0x0E);
            opl_note(3, 0x220, 4, 1);
        } else if (dr == 3) {
            opl_setup_voice(3, 0x0F,0x07,0x12,0x14,0xFA,0xFA,0x4F,0x4F,0x0E);
            opl_note(3, 0x280, 6, 1);
        }
    }
    g_bgm_tick++;
}

/* ==================== DOS Main Loop ==================== */
int main(void) {
    Game g;
    vga_init();
    game_init(&g);
    input_init();
    sound_init();

    uint16_t prev = 0;
    while (1) {
        uint16_t inp = input_poll();
        if (inp & IN_ESC) break;
        game_update(&g, inp, prev);
        game_render(&g);
        vga_flip();
        prev = inp;
    }

    sound_shutdown();
    input_shutdown();
    vga_shutdown();
    return 0;
}
