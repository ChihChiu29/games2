#include "soulfist.h"
#include <string.h>
#include <stdio.h>

uint8_t g_fb[SCREEN_W * SCREEN_H];
uint8_t g_active_pal[256][3];

/* Customizable 4-Color Indexed Game Theme Palettes (ZERO sprite duplication!).
 * Every sprite, tile, HUD, and menu uses indices 1..4 (SH_INK..SH_PALE).
 * Add or tweak any theme here by editing its 4 RGB entries! */
typedef struct {
    const char *name;
    uint8_t col[4][3]; /* [0]=SH_INK, [1]=SH_TEAL, [2]=SH_MINT, [3]=SH_PALE */
} ThemePalette;

static const ThemePalette THEMES[THEME_COUNT] = {
    { "GB CLASSIC",   { {  7,  24,  32}, { 51, 104,  86}, {136, 193, 112}, {225, 248, 208} } },
    { "GB POCKET",    { { 16,  16,  16}, { 84,  88,  84}, {164, 170, 162}, {238, 242, 232} } },
    { "AMBER CRT",    { { 26,  12,   8}, {110,  52,  24}, {200, 120,  40}, {252, 224, 160} } },
    { "BLOOD MOON",   { { 20,   8,  16}, { 92,  24,  40}, {184,  64,  72}, {248, 208, 200} } },
    { "CYBER INDIGO", { {  8,  12,  36}, { 40,  56, 120}, {104, 136, 208}, {216, 236, 255} } },
    { "TOXIC JADE",   { {  4,  20,  12}, { 20,  84,  48}, { 72, 168,  88}, {200, 248, 184} } },
    { "16C DEMO S1",  { { 16,  16,  30}, { 56,  68, 108}, {128, 152, 200}, {248, 240, 216} } },
};

/* Rich NES/arcade-era 256-color indexed palette banks (zero sprite duplication!) */
static const uint8_t PAL16_BANKS[PAL_BANK_COUNT][4][3] = {
    /* PAL_BANK_UI: midnight navy, cobalt slate, sky blue, warm ivory */
    { { 12,  12,  28}, { 44,  64, 128}, {116, 164, 232}, {252, 244, 212} },
    /* PAL_BANK_BG: dusk ink, brick red, warm tan, sunlit concrete */
    { { 16,  12,  24}, {132,  60,  52}, {176, 144, 112}, {236, 224, 196} },
    /* PAL_BANK_HERO: crisp ink, vibrant blue gi, warm NES skin, cream highlight */
    { { 12,   8,  20}, { 36,  92, 216}, {228, 152, 108}, {252, 236, 200} },
    /* PAL_BANK_ENEMY: deep ink, crimson-brown armor, olive steel, pale bone */
    { { 16,  12,  20}, {108,  48,  56}, {148, 156, 104}, {232, 220, 192} },
    /* PAL_BANK_BOSS: deep ink, royal crimson, blazing orange, bright gold */
    { { 24,   8,  12}, {168,  28,  36}, {236, 112,  32}, {252, 232, 152} },
    /* PAL_BANK_FIRE: deep ember, orange-red, bright gold, blazing white-gold */
    { { 28,  12,   8}, {212,  68,  20}, {248, 176,  32}, {255, 248, 188} },
};

/* 16-Color Semantic Indexed Palette for Playable Characters (indices 1..15)
 * Collapses cleanly to 4-color GB shades via SEM16_TO_GB4[] when 4-color mode is active! */
static const uint8_t PAL16_HERO_SEMANTIC[15][3] = {
    { 12,  10,  20 }, /* 1: K Outline */
    { 26,  52, 104 }, /* 2: D Outfit Dark */
    { 46, 100, 200 }, /* 3: B Outfit Mid */
    {106, 164, 240 }, /* 4: L Outfit Light */
    {184, 107,  75 }, /* 5: S Skin Shadow */
    {242, 180, 130 }, /* 6: s Skin Lit */
    { 32,  26,  40 }, /* 7: H Hair/Boots */
    { 72,  84, 104 }, /* 8: W Steel Dark */
    {156, 176, 200 }, /* 9: M Steel Mid */
    {248, 244, 232 }, /* 10: P Glint/White */
    {158,  28,  44 }, /* 11: R Crimson Dark */
    {232,  59,  59 }, /* 12: r Crimson Bright */
    {122,  72,  40 }, /* 13: O Leather/Wood */
    {240, 168,  48 }, /* 14: G Gold/VFX Outer */
    {255, 246, 168 }, /* 15: Y VFX Core */
};

static const uint8_t SEM16_TO_GB4[15] = {
    0, 1, 1, 2, 1, 2, 0, 1, 2, 3, 1, 2, 1, 2, 3
};

static int g_cur_theme = THEME_16C_DEMO;
static int g_cur_fade = 0;
static int g_cur_invert = 0;
static int g_16c_active = 0;
static int g_pal_bank = 0;

static void upload_palette(void) {
    memset(g_active_pal, 0, sizeof(g_active_pal));
    const ThemePalette *tp = &THEMES[g_cur_theme];
    for (int s = 0; s < 4; s++) {
        int sh = g_cur_invert ? (3 - s) : s;
        sh += g_cur_fade;
        if (sh > 3) sh = 3;
        if (sh < 0) sh = 0;
        g_active_pal[1 + s][0] = tp->col[sh][0];
        g_active_pal[1 + s][1] = tp->col[sh][1];
        g_active_pal[1 + s][2] = tp->col[sh][2];
    }
    /* Collapse semantic indices 5..15 cleanly into 4-color GB theme shades */
    for (int i = 4; i < 15; i++) {
        int sh = SEM16_TO_GB4[i];
        if (g_cur_invert) sh = 3 - sh;
        sh += g_cur_fade;
        if (sh > 3) sh = 3;
        if (sh < 0) sh = 0;
        g_active_pal[1 + i][0] = tp->col[sh][0];
        g_active_pal[1 + i][1] = tp->col[sh][1];
        g_active_pal[1 + i][2] = tp->col[sh][2];
    }
    if (g_16c_active) {
        for (int b = 0; b < PAL_BANK_COUNT; b++) {
            int base = b * 16;
            for (int s = 0; s < 4; s++) {
                int sh = g_cur_invert ? (3 - s) : s;
                sh += g_cur_fade;
                if (sh > 3) sh = 3;
                if (sh < 0) sh = 0;
                g_active_pal[base + 1 + s][0] = PAL16_BANKS[b][sh][0];
                g_active_pal[base + 1 + s][1] = PAL16_BANKS[b][sh][1];
                g_active_pal[base + 1 + s][2] = PAL16_BANKS[b][sh][2];
            }
            for (int i = 4; i < 15; i++) {
                g_active_pal[base + 1 + i][0] = PAL16_HERO_SEMANTIC[i][0];
                g_active_pal[base + 1 + i][1] = PAL16_HERO_SEMANTIC[i][1];
                g_active_pal[base + 1 + i][2] = PAL16_HERO_SEMANTIC[i][2];
            }
        }
    }
    plat_vga_upload_palette(g_active_pal);
}

int fb_is_16color(void) { return g_16c_active; }

void fb_set_16c_active(int active) {
    int a = active ? 1 : 0;
    if (a != g_16c_active) {
        g_16c_active = a;
        if (!g_16c_active) g_pal_bank = 0;
        upload_palette();
    }
}

void fb_set_pal_bank(int bank) {
    if (bank < 0 || bank >= PAL_BANK_COUNT) bank = 0;
    g_pal_bank = bank;
}

static inline uint8_t fb_map_col(uint8_t col) {
    if (!g_16c_active || col == SH_TRANSP || col > 4) return col;
    return (uint8_t)((g_pal_bank << 4) | col);
}

void fb_set_theme(int theme_idx) {
    int idx = ((theme_idx % THEME_COUNT) + THEME_COUNT) % THEME_COUNT;
    if (idx != g_cur_theme) {
        g_cur_theme = idx;
        upload_palette();
    }
}

int fb_get_theme(void) {
    return g_cur_theme;
}

const char *fb_get_theme_name(int theme_idx) {
    int idx = ((theme_idx % THEME_COUNT) + THEME_COUNT) % THEME_COUNT;
    return THEMES[idx].name;
}

void fb_init(void) {
    plat_vga_init();
    g_cur_fade = 0;
    g_cur_invert = 0;
    upload_palette();
    memset(g_fb, SH_INK, sizeof(g_fb));
}

void fb_set_gb_fade(int fade_level, int invert) {
    if (fade_level < 0) fade_level = 0;
    if (fade_level > 3) fade_level = 3;
    if (fade_level != g_cur_fade || invert != g_cur_invert) {
        g_cur_fade = fade_level;
        g_cur_invert = invert;
        upload_palette();
    }
}

void fb_shutdown(void) { plat_vga_shutdown(); }
void fb_flip(void) { plat_vga_flip(); }
void fb_clear(uint8_t col) { memset(g_fb, fb_map_col(col), sizeof(g_fb)); }

void fb_px(int x, int y, uint8_t col) {
    if (col == SH_TRANSP) return;
    if ((unsigned)x < SCREEN_W && (unsigned)y < SCREEN_H) {
        g_fb[y * SCREEN_W + x] = fb_map_col(col);
    }
}

void fb_rect(int x, int y, int w, int h, uint8_t col) {
    if (col == SH_TRANSP || w <= 0 || h <= 0) return;
    int x0 = x < 0 ? 0 : x;
    int y0 = y < 0 ? 0 : y;
    int x1 = (x + w) > SCREEN_W ? SCREEN_W : (x + w);
    int y1 = (y + h) > SCREEN_H ? SCREEN_H : (y + h);
    if (x0 >= x1 || y0 >= y1) return;
    int span = x1 - x0;
    uint8_t mc = fb_map_col(col);
    for (int yy = y0; yy < y1; yy++) {
        memset(&g_fb[yy * SCREEN_W + x0], mc, span);
    }
}

void fb_rect_outline(int x, int y, int w, int h, uint8_t fill, uint8_t border) {
    if (w <= 0 || h <= 0) return;
    if (fill == SH_TRANSP) {
        fb_rect(x, y, w, 1, border);
        if (h > 1) fb_rect(x, y + h - 1, w, 1, border);
        if (h > 2) {
            fb_rect(x, y + 1, 1, h - 2, border);
            if (w > 1) fb_rect(x + w - 1, y + 1, 1, h - 2, border);
        }
        return;
    }
    fb_rect(x, y, w, h, border);
    if (w > 2 && h > 2) fb_rect(x + 1, y + 1, w - 2, h - 2, fill);
}

void fb_box(int x, int y, int w, int h, uint8_t bg) {
    fb_rect(x, y, w, h, SH_INK);
    if (w > 2 && h > 2) fb_rect(x + 1, y + 1, w - 2, h - 2, SH_PALE);
    if (w > 4 && h > 4) fb_rect(x + 2, y + 2, w - 4, h - 4, SH_INK);
    if (w > 6 && h > 6) fb_rect(x + 3, y + 3, w - 6, h - 6, bg);
}

static const uint8_t FONT_5X5[][5] = {
    {0,0,0,0,0}, {4,4,4,0,4}, {0,4,14,4,0}, {0,0,14,0,0}, {0,0,0,0,4}, {1,2,4,8,16},
    {14,17,17,17,14}, {4,12,4,4,14}, {14,1,14,16,31}, {30,1,14,1,30}, {17,17,31,1,1},
    {31,16,30,1,30}, {14,16,30,17,14}, {31,1,2,4,4}, {14,17,14,17,14}, {14,17,15,1,14},
    {0,4,0,4,0},
    {14,17,31,17,17}, {30,17,30,17,30}, {14,17,16,17,14}, {30,17,17,17,30}, {31,16,30,16,31},
    {31,16,30,16,16}, {14,16,19,17,14}, {17,17,31,17,17}, {14,4,4,4,14}, {7,2,2,18,12},
    {17,18,28,18,17}, {16,16,16,16,31}, {17,27,21,17,17}, {17,25,21,19,17}, {14,17,17,17,14},
    {30,17,30,16,16}, {14,17,21,18,13}, {30,17,30,18,17}, {15,16,14,1,30}, {31,4,4,4,4},
    {17,17,17,17,14}, {17,17,17,10,4}, {17,17,21,27,17}, {17,10,4,10,17}, {17,10,4,4,4},
    {31,2,4,8,31}, {2,4,8,4,2}, {8,4,2,4,8}, {2,4,4,4,2}, {8,4,4,4,8}, {25,26,4,11,19},
    {0,21,14,21,0}, {12,8,8,8,12}, {6,2,2,2,6}, {14,1,6,0,4}, {4,10,17,0,0}, {12,18,12,18,13}, {0,31,0,31,0}, {0,0,0,4,8}
};

static int glyph_idx(char c) {
    if (c >= 'a' && c <= 'z') c = (char)(c - 'a' + 'A');
    if (c == ' ') return 0;
    if (c == '!') return 1;
    if (c == '+') return 2;
    if (c == '-') return 3;
    if (c == '.') return 4;
    if (c == '/') return 5;
    if (c >= '0' && c <= '9') return 6 + (c - '0');
    if (c == ':') return 16;
    if (c >= 'A' && c <= 'Z') return 17 + (c - 'A');
    if (c == '<') return 43;
    if (c == '>') return 44;
    if (c == '(') return 45;
    if (c == ')') return 46;
    if (c == '%') return 47;
    if (c == '*') return 48;
    if (c == '[') return 49;
    if (c == ']') return 50;
    if (c == '?') return 51;
    if (c == '^') return 52;
    if (c == '&') return 53;
    if (c == '=') return 54;
    if (c == ',') return 55;
    return 0;
}

void fb_text(int x, int y, const char *s, uint8_t col) {
    int cx = x;
    for (; *s; s++) {
        int idx = glyph_idx(*s);
        for (int row = 0; row < 5; row++) {
            uint8_t bits = FONT_5X5[idx][row];
            for (int bit = 0; bit < 5; bit++) {
                if (bits & (16 >> bit)) fb_px(cx + bit, y + row, col);
            }
        }
        cx += 6;
    }
}

void fb_text_outline(int x, int y, const char *s, uint8_t col, uint8_t outline) {
    fb_text(x - 1, y, s, outline);
    fb_text(x + 1, y, s, outline);
    fb_text(x, y - 1, s, outline);
    fb_text(x, y + 1, s, outline);
    fb_text(x, y, s, col);
}

void fb_text_2x(int x, int y, const char *s, uint8_t col) {
    int cx = x;
    for (; *s; s++) {
        int idx = glyph_idx(*s);
        for (int row = 0; row < 5; row++) {
            uint8_t bits = FONT_5X5[idx][row];
            for (int bit = 0; bit < 5; bit++) {
                if (bits & (16 >> bit)) {
                    fb_rect(cx + bit * 2, y + row * 2, 2, 2, col);
                }
            }
        }
        cx += 12;
    }
}

void fb_blit_sprite(int x, int y, const uint8_t *px, int w, int h, int flip_x, int flash, const uint8_t *remap) {
    int y0 = y < 0 ? -y : 0;
    int y1 = (y + h > SCREEN_H) ? (SCREEN_H - y) : h;
    int x0 = x < 0 ? -x : 0;
    int x1 = (x + w > SCREEN_W) ? (SCREEN_W - x) : w;
    if (x0 >= x1 || y0 >= y1) return;
    for (int sy = y0; sy < y1; sy++) {
        uint8_t *dst = &g_fb[(y + sy) * SCREEN_W];
        const uint8_t *src = &px[sy * w];
        for (int sx = x0; sx < x1; sx++) {
            uint8_t c = flip_x ? src[(w - 1) - sx] : src[sx];
            if (c == SH_TRANSP) continue;
            if (flash == 2) {
                /* Impact Inverse Silhouette: crisp SH_INK outline, solid SH_PALE body! */
                if (c != SH_INK) c = SH_PALE;
            } else if (flash == 1) {
                /* High-contrast GB strobe: keep SH_INK outline intact so flashing sprites pop on SH_PALE street! */
                if (c == SH_TEAL) c = SH_PALE;
                else if (c == SH_MINT) c = SH_INK;
                else if (c == SH_PALE) c = SH_TEAL;
            } else if (remap && c <= 4) c = remap[c];
            dst[x + sx] = fb_map_col(c);
        }
    }
}

void fb_text_center(int y, const char *s, uint8_t col) {
    int len = 0;
    while (s[len]) len++;
    fb_text((SCREEN_W - len * 6) / 2, y, s, col);
}

#ifdef HEADLESS_TEST
void fb_save_ppm(const char *path) {
    FILE *f = fopen(path, "wb");
    if (!f) return;
    fprintf(f, "P6\n%d %d\n255\n", SCREEN_W, SCREEN_H);
    for (int i = 0; i < SCREEN_W * SCREEN_H; i++) {
        uint8_t c = g_fb[i];
        fwrite(g_active_pal[c], 1, 3, f);
    }
    fclose(f);
}
#endif
