#include "soulfist.h"
#include "music_data.h"
#include <string.h>
#include <dpmi.h>
#include <go32.h>
#include <pc.h>
#include <sys/movedata.h>

void plat_vga_init(void) {
    __dpmi_regs r; memset(&r, 0, sizeof(r)); r.x.ax = 0x0013; __dpmi_int(0x10, &r);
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
    __dpmi_regs r; memset(&r, 0, sizeof(r)); r.x.ax = 0x0003; __dpmi_int(0x10, &r);
}

static volatile uint8_t g_keys[128];
static volatile uint8_t g_ext_prefix = 0;
static _go32_dpmi_seginfo g_old_kbd, g_new_kbd;
static int g_kbd_installed = 0;
static int g_joy_present = 0;
static int g_joy_cx = 0, g_joy_cy = 0;

static int joy_read_axes(int *ox, int *oy) {
    int x = 0, y = 0;
    outportb(0x201, 0);
    for (int i = 0; i < 4096; i++) {
        uint8_t s = inportb(0x201);
        int bx = (s & 1) != 0;
        int by = (s & 2) != 0;
        if (!bx && !by) { *ox = x; *oy = y; return 1; }
        if (bx) x++;
        if (by) y++;
    }
    return 0;
}

static void joy_init(void) {
    int x = 0, y = 0;
    if (joy_read_axes(&x, &y) && x > 4 && y > 4) {
        g_joy_present = 1;
        g_joy_cx = x;
        g_joy_cy = y;
    }
}

static void kbd_isr(void) {
    uint8_t sc = inportb(0x60);
    if (sc == 0xE0) { g_ext_prefix = 1; }
    else {
        uint8_t code = sc & 0x7F;
        uint8_t pressed = (sc & 0x80) ? 0 : 1;
        if (!(g_ext_prefix && (code == 0x2A || code == 0x36))) g_keys[code] = pressed;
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
    joy_init();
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
    if (g_keys[0x24] || g_keys[0x2C]) m |= IN_PUNCH; /* J / Z */
    if (g_keys[0x25] || g_keys[0x2D]) m |= IN_KICK;  /* K / X */
    if (g_keys[0x26] || g_keys[0x39]) m |= IN_JMP;   /* L / Space */
    if (g_keys[0x17])                 m |= IN_ART;   /* I: Weapon Art */
    if (g_keys[0x10] || g_keys[0x16]) m |= IN_WPN_PREV; /* Q / U */
    if (g_keys[0x12] || g_keys[0x18]) m |= IN_WPN_NEXT; /* E / O */
    if (g_keys[0x1C]) m |= IN_START;
    if (g_keys[0x01]) m |= IN_ESC;
    if (g_keys[0x0F] || g_keys[0x32]) m |= IN_MENU; /* Tab / M: Gear & Skills */
    if (g_joy_present) {
        int jx = 0, jy = 0;
        if (joy_read_axes(&jx, &jy)) {
            int dzx = g_joy_cx / 3; if (dzx < 8) dzx = 8;
            int dzy = g_joy_cy / 3; if (dzy < 8) dzy = 8;
            if (jx < g_joy_cx - dzx) m |= IN_LEFT;
            else if (jx > g_joy_cx + dzx) m |= IN_RIGHT;
            if (jy < g_joy_cy - dzy) m |= IN_UP;
            else if (jy > g_joy_cy + dzy) m |= IN_DOWN;
        }
        uint8_t btns = (uint8_t)~inportb(0x201);
        if (btns & 0x10) m |= IN_PUNCH;
        if (btns & 0x20) m |= IN_KICK;
        if (btns & 0x40) m |= IN_JMP;
    }
    return m;
}

static void opl_write(uint8_t reg, uint8_t val) {
    outportb(0x388, reg); for (int i = 0; i < 6; i++) inportb(0x388);
    outportb(0x389, val); for (int i = 0; i < 35; i++) inportb(0x388);
}
static const uint8_t CH_MOD[9] = {0x00,0x01,0x02,0x08,0x09,0x0A,0x10,0x11,0x12};
static const uint8_t CH_CAR[9] = {0x03,0x04,0x05,0x0B,0x0C,0x0D,0x13,0x14,0x15};
static const uint16_t NOTE_FNUM[12] = {0x157,0x16B,0x181,0x198,0x1B0,0x1CA,0x1E5,0x202,0x220,0x241,0x263,0x287};
static int g_bgm_tick = 0, g_last_mode = 0, g_sfx_timer[3] = {0,0,0}, g_sfx_rr = 0;

static void opl_setup(int ch, uint8_t m20, uint8_t c20, uint8_t m40, uint8_t c40,
                      uint8_t m60, uint8_t c60, uint8_t m80, uint8_t c80, uint8_t fb) {
    uint8_t m = CH_MOD[ch], c = CH_CAR[ch];
    opl_write(0x20+m, m20); opl_write(0x20+c, c20);
    opl_write(0x40+m, m40); opl_write(0x40+c, c40);
    opl_write(0x60+m, m60); opl_write(0x60+c, c60);
    opl_write(0x80+m, m80); opl_write(0x80+c, c80);
    opl_write(0xC0+ch, fb);
}
static void opl_note(int ch, uint16_t fnum, int block, int on) {
    opl_write(0xA0+ch, fnum & 0xFF);
    opl_write(0xB0+ch, (uint8_t)((on?0x20:0) | ((block&7)<<2) | ((fnum>>8)&3)));
}

void sound_init(void) {
    for (int r = 1; r <= 0xF5; r++) opl_write((uint8_t)r, 0);
    opl_write(0x01, 0x20);
    opl_setup(0, 0x21,0x21,0x14,0x06,0xF4,0xF4,0x24,0x26,0x08);
    opl_setup(1, 0x22,0x21,0x18,0x0A,0xF2,0xF2,0x35,0x36,0x06);
    opl_setup(2, 0x01,0x02,0x24,0x14,0xF6,0xF6,0x48,0x48,0x04);
    opl_setup(3, 0x01,0x01,0x06,0x08,0xF9,0xF9,0x1F,0x1F,0x0E);
    for (int s = 4; s <= 6; s++) opl_setup(s, 0x01,0x01,0x08,0x02,0xF8,0xF8,0x0F,0x0F,0x0E);
}
void sound_shutdown(void) { for (int c = 0; c < 9; c++) opl_note(c, 0, 0, 0); }

void sound_play(SfxId id) {
    int slot = g_sfx_rr;
    for (int k = 0; k < 3; k++) { int i = (g_sfx_rr + k) % 3; if (g_sfx_timer[i] <= 0) { slot = i; break; } }
    g_sfx_rr = (slot + 1) % 3;
    int ch = 4 + slot;
    opl_note(ch, 0, 0, 0);
    switch (id) {
        case SFX_PUNCH:   opl_note(ch, 0x180, 2, 1); g_sfx_timer[slot] = 6; break;
        case SFX_KICK:    opl_note(ch, 0x160, 2, 1); g_sfx_timer[slot] = 7; break;
        case SFX_HEAVY:   opl_note(ch, 0x130, 1, 1); g_sfx_timer[slot] = 10; break;
        case SFX_PARRY:   opl_note(ch, 0x287, 5, 1); g_sfx_timer[slot] = 12; break;
        case SFX_BLOCK:   opl_note(ch, 0x202, 3, 1); g_sfx_timer[slot] = 6; break;
        case SFX_SKILL:   opl_note(ch, 0x260, 5, 1); g_sfx_timer[slot] = 14; break;
        case SFX_WAVE:    opl_note(ch, 0x200, 4, 1); g_sfx_timer[slot] = 12; break;
        case SFX_SHRINE:  opl_note(ch, 0x263, 5, 1); g_sfx_timer[slot] = 18; break;
        case SFX_PICKUP:  opl_note(ch, 0x241, 5, 1); g_sfx_timer[slot] = 8; break;
        case SFX_HURT:    opl_note(ch, 0x16B, 2, 1); g_sfx_timer[slot] = 9; break;
        case SFX_LEVELUP: opl_note(ch, 0x287, 6, 1); g_sfx_timer[slot] = 20; break;
        case SFX_BOSS:    opl_note(ch, 0x157, 3, 1); g_sfx_timer[slot] = 22; break;
        case SFX_WHOOSH_LIGHT: opl_note(ch, 0x1E5, 3, 1); g_sfx_timer[slot] = 4; break;
        case SFX_WHOOSH_BLADE: opl_note(ch, 0x241, 4, 1); g_sfx_timer[slot] = 5; break;
        case SFX_WHOOSH_POLE:  opl_note(ch, 0x198, 3, 1); g_sfx_timer[slot] = 5; break;
        case SFX_WHOOSH_HEAVY: opl_note(ch, 0x157, 2, 1); g_sfx_timer[slot] = 7; break;
        case SFX_WHIP_CRACK:   opl_note(ch, 0x263, 5, 1); g_sfx_timer[slot] = 5; break;
        case SFX_HIT_FLESH:    opl_note(ch, 0x180, 2, 1); g_sfx_timer[slot] = 6; break;
        case SFX_HIT_SLASH:    opl_note(ch, 0x263, 4, 1); g_sfx_timer[slot] = 6; break;
        case SFX_HIT_POLE:     opl_note(ch, 0x1CA, 3, 1); g_sfx_timer[slot] = 7; break;
        case SFX_HIT_CRUSH:    opl_note(ch, 0x130, 1, 1); g_sfx_timer[slot] = 10; break;
        case SFX_HIT_SNAP:     opl_note(ch, 0x287, 5, 1); g_sfx_timer[slot] = 5; break;
        case SFX_HIT_CLANK:    opl_note(ch, 0x202, 4, 1); g_sfx_timer[slot] = 6; break;
        case SFX_WPN_BREAK:    opl_note(ch, 0x16B, 2, 1); g_sfx_timer[slot] = 12; break;
    }
}

void sound_tick(int mode) {
    for (int s = 0; s < 3; s++) {
        if (g_sfx_timer[s] > 0 && --g_sfx_timer[s] == 0) opl_note(4 + s, 0, 0, 0);
    }
    if (mode <= 0) { for (int c = 0; c < 4; c++) opl_note(c, 0, 0, 0); g_last_mode = 0; return; }
    if (mode != g_last_mode) { g_bgm_tick = 0; g_last_mode = mode; }
    int tempo = (mode == 2) ? 7 : 9;
    if ((g_bgm_tick % tempo) == 0) {
        int step = (g_bgm_tick / tempo) & 63;
        const int8_t *bass = (mode == 2) ? BOSS_BASS : EXPLORE_BASS;
        const int8_t *lead = (mode == 2) ? BOSS_LEAD : EXPLORE_LEAD;
        const uint8_t *drum = (mode == 2) ? BOSS_DRUM : EXPLORE_DRUM;
        int8_t bn = bass[step]; opl_note(0, 0, 0, 0);
        if (bn >= 0) opl_note(0, NOTE_FNUM[bn % 12], 2 + bn / 12, 1);
        int8_t ln = lead[step]; opl_note(1, 0, 0, 0);
        if (ln >= 0) opl_note(1, NOTE_FNUM[ln % 12], 3 + ln / 12, 1);
        const int8_t *arp = (mode == 2) ? BOSS_ARP : EXPLORE_ARP;
        int8_t an = arp[step]; opl_note(2, 0, 0, 0);
        opl_note(2, NOTE_FNUM[an % 12], 4 + an / 12, 1);
        uint8_t dr = drum[step & 15]; opl_note(3, 0, 0, 0);
        if (dr == 1) opl_note(3, 0x130, 1, 1);
        else if (dr == 2) opl_note(3, 0x220, 4, 1);
        else if (dr == 3) opl_note(3, 0x280, 6, 1);
    }
    g_bgm_tick++;
}

int main(void) {
    Game g;
    fb_init();
    game_init(&g);
    input_init();
    sound_init();
    uint16_t prev = 0;
    int pace_acc = 0; /* Bresenham 60/70 Hz pacing so DOS 70Hz VGA matches SDL2 60Hz! */
    while (1) {
        pace_acc += 60;
        if (pace_acc >= 70) {
            pace_acc -= 70;
            uint16_t inp = input_poll();
            if ((inp & IN_ESC) && !(prev & IN_ESC) && g.screen == GS_TITLE && !g.menu_confirm) break;
            game_update(&g, inp, prev);
            game_render(&g);
            prev = inp;
        }
        fb_flip();
    }
    sound_shutdown();
    input_shutdown();
    fb_shutdown();
    return 0;
}
