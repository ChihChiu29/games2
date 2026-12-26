#include "ddrage.h"
#include <string.h>

#ifdef __DJGPP__
#include <dpmi.h>
#include <go32.h>
#include <pc.h>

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
#endif

#ifdef HEADLESS_TEST
static uint16_t g_virt_inp = 0;
void input_set_virtual(uint16_t mask) { g_virt_inp = mask; }
#endif

/* 18-frame directional history ring buffer for classic arcade special motions */
#define HIST_LEN 18
typedef struct {
    uint8_t dir;       /* IN_LEFT | IN_RIGHT | IN_UP | IN_DOWN */
    uint8_t tap;       /* freshly pressed direction this frame */
} DirSample;

static DirSample g_hist[HIST_LEN];
static int g_hist_pos = 0;

void input_init(void) {
    memset(g_hist, 0, sizeof(g_hist));
    g_hist_pos = 0;
#ifdef __DJGPP__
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
#endif
}

void input_shutdown(void) {
#ifdef __DJGPP__
    if (g_kbd_installed) {
        _go32_dpmi_set_protected_mode_interrupt_vector(0x09, &g_old_kbd);
        _go32_dpmi_free_iret_wrapper(&g_new_kbd);
        g_kbd_installed = 0;
    }
#endif
}

uint16_t input_poll(void) {
#ifdef HEADLESS_TEST
    return g_virt_inp;
#elif defined(__DJGPP__)
    uint16_t m = 0;
    /* Primary: WASD (0x11/1E/1F/20) + Arrow keys fallback (0x48/4B/50/4D) */
    if (g_keys[0x1E] || g_keys[0x4B]) m |= IN_LEFT;
    if (g_keys[0x20] || g_keys[0x4D]) m |= IN_RIGHT;
    if (g_keys[0x11] || g_keys[0x48]) m |= IN_UP;
    if (g_keys[0x1F] || g_keys[0x50]) m |= IN_DOWN;
    /* Primary IJKL cluster:
     *   J (0x24) = Attack (also Z 0x2C)
     *   K (0x25) = Jump (also X 0x2D, Space 0x39)
     *   L (0x26) = Star Move (also C 0x2E)
     *   I (0x17) = Quick Free Special (Blitz / Wave / Uppercut)
     */
    if (g_keys[0x24] || g_keys[0x2C]) m |= IN_ATK;
    if (g_keys[0x25] || g_keys[0x2D] || g_keys[0x39]) m |= IN_JMP;
    if (g_keys[0x26] || g_keys[0x2E]) m |= IN_STAR;
    if (g_keys[0x17]) m |= IN_QSPEC;
    /* Start / Confirm: Enter (0x1C) */
    if (g_keys[0x1C]) m |= IN_START;
    /* Exit: Esc (0x01) */
    if (g_keys[0x01]) m |= IN_ESC;

    /* Gameport buttons (DOSBox-Pure maps gamepad buttons 1-4 to port 0x201 bits 4..7, active low) */
    uint8_t jb = inportb(0x201);
    if (jb != 0x00 && jb != 0xFF && (jb & 0xF0) != 0xF0 && (jb & 0xF0) != 0x00) {
        if (!(jb & 0x10)) m |= IN_ATK;
        if (!(jb & 0x20)) m |= IN_JMP;
        if (!(jb & 0x40)) m |= IN_STAR;
        if (!(jb & 0x80)) m |= IN_START;
    }
    return m;
#else
    return 0;
#endif
}

void input_record_frame(uint16_t cur, uint16_t prev, int facing) {
    (void)facing;
    uint8_t d = (uint8_t)(cur & (IN_LEFT | IN_RIGHT | IN_UP | IN_DOWN));
    uint8_t p = (uint8_t)(prev & (IN_LEFT | IN_RIGHT | IN_UP | IN_DOWN));
    g_hist[g_hist_pos].dir = d;
    g_hist[g_hist_pos].tap = (uint8_t)(d & ~p);
    g_hist_pos = (g_hist_pos + 1) % HIST_LEN;
}

/*
 * Check the last HIST_LEN frames for:
 *  1. Down -> Up + Attack             => SPEC_UPPERCUT
 *  2. Left->Right / Right->Left /
 *     Right->Right / Left->Left + Atk => SPEC_BLITZ
 *  3. Down -> Left/Right + Attack     => SPEC_WAVE
 */
SpecialType input_detect_special(int facing, int *out_dir) {
    (void)facing;
    /* Walk chronologically from oldest (0) to newest (HIST_LEN-1).
     * Tightened windows (12f motion, 6-7f final tap) prevent normal spacing from misfiring! */
    int saw_down_up = -1;
    int saw_down_wave = -1;
    int saw_up_after_down = 0;
    int saw_horiz_after_down = 0;
    int wave_dir = 0;
    int last_horiz_tap = 0;
    int last_horiz_frame = -100;
    int blitz_ready = 0;
    int blitz_dir = 0;

    for (int i = 0; i < HIST_LEN; i++) {
        int idx = (g_hist_pos + i) % HIST_LEN;
        uint8_t dir = g_hist[idx].dir;
        uint8_t tap = g_hist[idx].tap;

        /* 1. Track Down -> Up (Down within last 12f, Up tap within last 6f) */
        if (i >= HIST_LEN - 12 && (dir & IN_DOWN)) {
            saw_down_up = i;
        } else if (saw_down_up >= 0 && i >= HIST_LEN - 6) {
            if ((tap & IN_UP) || ((dir & IN_UP) && i >= HIST_LEN - 3)) {
                saw_up_after_down = 1;
            }
        }

        /* 2. Track Down -> Left/Right (Down within last 10f, fresh horiz tap within last 6f) */
        if (i >= HIST_LEN - 10 && (dir & IN_DOWN) && !(dir & (IN_LEFT | IN_RIGHT))) {
            saw_down_wave = i;
        } else if (saw_down_wave >= 0 && i >= HIST_LEN - 6) {
            if ((tap & IN_RIGHT) && !(tap & IN_LEFT)) {
                saw_horiz_after_down = 1;
                wave_dir = 1;
            } else if ((tap & IN_LEFT) && !(tap & IN_RIGHT)) {
                saw_horiz_after_down = 1;
                wave_dir = -1;
            }
        }

        /* 3. Track <- ->, -> <-, -> ->, <- <- (two taps <= 11f apart, 2nd tap within last 7f) */
        if (i >= HIST_LEN - 12) {
            if ((tap & IN_LEFT) && !(tap & IN_RIGHT)) {
                if ((last_horiz_tap == IN_LEFT || last_horiz_tap == IN_RIGHT) &&
                    (i - last_horiz_frame) <= 11 && i >= HIST_LEN - 7) {
                    blitz_ready = 1;
                    blitz_dir = -1;
                }
                last_horiz_tap = IN_LEFT;
                last_horiz_frame = i;
            } else if ((tap & IN_RIGHT) && !(tap & IN_LEFT)) {
                if ((last_horiz_tap == IN_LEFT || last_horiz_tap == IN_RIGHT) &&
                    (i - last_horiz_frame) <= 11 && i >= HIST_LEN - 7) {
                    blitz_ready = 1;
                    blitz_dir = 1;
                }
                last_horiz_tap = IN_RIGHT;
                last_horiz_frame = i;
            }
        }
    }

    if (saw_up_after_down) {
        memset(g_hist, 0, sizeof(g_hist));
        if (out_dir) *out_dir = 0;
        return SPEC_UPPERCUT;
    }
    if (blitz_ready) {
        memset(g_hist, 0, sizeof(g_hist));
        if (out_dir) *out_dir = blitz_dir;
        return SPEC_BLITZ;
    }
    if (saw_horiz_after_down) {
        memset(g_hist, 0, sizeof(g_hist));
        if (out_dir) *out_dir = wave_dir;
        return SPEC_WAVE;
    }
    if (out_dir) *out_dir = 0;
    return SPEC_NONE;
}
