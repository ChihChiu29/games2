#include "ddrage.h"
#include "assets_data.h"
#include <string.h>
#include <stdio.h>

#ifdef __DJGPP__
#include <dpmi.h>
#include <go32.h>
#include <pc.h>
#include <sys/movedata.h>
#endif

uint8_t g_fb[SCREEN_W * SCREEN_H];
static uint8_t g_active_pal[256][3];
static uint8_t g_base_shade[256]; /* 0..3 Game Boy DMG-01 shade per palette index */
static int g_cur_stage = 1;
static int g_cur_fade = 0;
static int g_cur_invert = 0;

/* Authentic 4-shade monochrome Game Boy palettes (DMG-01, GB Pocket, GB Light) */
static const uint8_t GB_PALETTES[3][4][3] = {
    /* Stage 1 (Classic DMG-01 Pea-Soup Green) */
    { { 15,  56,  15}, { 48,  98,  48}, {139, 172,  15}, {155, 188,  15} },
    /* Stage 2 (Game Boy Pocket Crisp Sage Monochrome) */
    { { 16,  28,  18}, { 56,  76,  54}, {134, 152, 118}, {188, 202, 162} },
    /* Stage 3+ (Game Boy Light Warm Olive Monochrome) */
    { { 20,  36,  10}, { 64,  88,  26}, {148, 168,  44}, {184, 200,  72} },
};

static void vga_upload_gb_palette(void) {
    int theme = (g_cur_stage > 0) ? ((g_cur_stage - 1) % 3) : 0;
    int fade = g_cur_fade;
    if (fade < 0) fade = 0;
    if (fade > 3) fade = 3;

    for (int i = 0; i < 256; i++) {
        int sh = g_base_shade[i];
        if (g_cur_invert) sh = 3 - sh;
        sh += fade;
        if (sh > 3) sh = 3;
        g_active_pal[i][0] = GB_PALETTES[theme][sh][0];
        g_active_pal[i][1] = GB_PALETTES[theme][sh][1];
        g_active_pal[i][2] = GB_PALETTES[theme][sh][2];
    }
#ifdef __DJGPP__
    outportb(0x3C8, 0);
    for (int i = 0; i < 256; i++) {
        outportb(0x3C9, g_active_pal[i][0] >> 2);
        outportb(0x3C9, g_active_pal[i][1] >> 2);
        outportb(0x3C9, g_active_pal[i][2] >> 2);
    }
#endif
}

static void init_gb_shades(void) {
    for (int i = 0; i < 256; i++) {
        int r = ASSET_PAL_RGB[i][0];
        int g = ASSET_PAL_RGB[i][1];
        int b = ASSET_PAL_RGB[i][2];
        int lum = (299 * r + 587 * g + 114 * b) / 1000;
        if (i == COL_BLACK || lum < 52)       g_base_shade[i] = 0;
        else if (lum < 122)                   g_base_shade[i] = 1;
        else if (lum < 192)                   g_base_shade[i] = 2;
        else                                  g_base_shade[i] = 3;
    }
    /* Ensure key UI/HUD contrast indices stay crystal clear in 4-shade GB */
    g_base_shade[COL_BLACK]    = 0;
    g_base_shade[COL_WHITE]    = 3;
    g_base_shade[COL_CREAM]    = 3;
    g_base_shade[COL_GOLD_HI]  = 3;
    g_base_shade[COL_CYAN_HI]  = 3;
    g_base_shade[COL_GRN_HI]   = 2;
    g_base_shade[COL_RED_HI]   = 2;
    g_base_shade[COL_BLUE_DRK] = 0;
    g_base_shade[COL_RED_DRK]  = 1;
    g_base_shade[COL_PURP_DRK] = 0;
    g_base_shade[COL_GRAY_DRK] = 1;
}

void vga_set_stage_palette(int stage) {
    g_cur_stage = (stage > 0) ? stage : 1;
    vga_upload_gb_palette();
}

void vga_set_gb_fade(int fade_level, int invert) {
    if (fade_level < 0) fade_level = 0;
    if (fade_level > 3) fade_level = 3;
    if (fade_level != g_cur_fade || invert != g_cur_invert) {
        g_cur_fade = fade_level;
        g_cur_invert = invert;
        vga_upload_gb_palette();
    }
}

/* Compact 5x5 uppercase + digit bitmap font (crisp GBC HUD style) */
static const uint8_t FONT_5X5[][5] = {
    /* ' ' */ {0,0,0,0,0},
    /* '!' */ {4,4,4,0,4},
    /* '+' */ {0,4,14,4,0},
    /* '-' */ {0,0,14,0,0},
    /* '.' */ {0,0,0,0,4},
    /* '/' */ {1,2,4,8,16},
    /* '0' */ {14,17,17,17,14},
    /* '1' */ {4,12,4,4,14},
    /* '2' */ {14,1,14,16,31},
    /* '3' */ {30,1,14,1,30},
    /* '4' */ {17,17,31,1,1},
    /* '5' */ {31,16,30,1,30},
    /* '6' */ {14,16,30,17,14},
    /* '7' */ {31,1,2,4,4},
    /* '8' */ {14,17,14,17,14},
    /* '9' */ {14,17,15,1,14},
    /* ':' */ {0,4,0,4,0},
    /* 'A' */ {14,17,31,17,17},
    /* 'B' */ {30,17,30,17,30},
    /* 'C' */ {14,17,16,17,14},
    /* 'D' */ {30,17,17,17,30},
    /* 'E' */ {31,16,30,16,31},
    /* 'F' */ {31,16,30,16,16},
    /* 'G' */ {14,16,19,17,14},
    /* 'H' */ {17,17,31,17,17},
    /* 'I' */ {14,4,4,4,14},
    /* 'J' */ {7,2,2,18,12},
    /* 'K' */ {17,18,28,18,17},
    /* 'L' */ {16,16,16,16,31},
    /* 'M' */ {17,27,21,17,17},
    /* 'N' */ {17,25,21,19,17},
    /* 'O' */ {14,17,17,17,14},
    /* 'P' */ {30,17,30,16,16},
    /* 'Q' */ {14,17,21,18,13},
    /* 'R' */ {30,17,30,18,17},
    /* 'S' */ {15,16,14,1,30},
    /* 'T' */ {31,4,4,4,4},
    /* 'U' */ {17,17,17,17,14},
    /* 'V' */ {17,17,17,10,4},
    /* 'W' */ {17,17,21,27,17},
    /* 'X' */ {17,10,4,10,17},
    /* 'Y' */ {17,10,4,4,4},
    /* 'Z' */ {31,2,4,8,31},
    /* '<' */ {2,4,8,4,2},
    /* '>' */ {8,4,2,4,8},
    /* '(' */ {2,4,4,4,2},
    /* ')' */ {8,4,4,4,8},
    /* '%' */ {25,26,4,11,19},
    /* '*' */ {0,21,14,21,0},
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
    return 0;
}

void vga_init(void) {
#ifdef __DJGPP__
    __dpmi_regs r;
    memset(&r, 0, sizeof(r));
    r.x.ax = 0x0013; /* VGA Mode 13h: 320x200 256-color */
    __dpmi_int(0x10, &r);
#endif
    init_gb_shades();
    g_cur_fade = 0;
    g_cur_invert = 0;
    vga_set_stage_palette(1);
    memset(g_fb, COL_BLACK, sizeof(g_fb));
}

void vga_shutdown(void) {
#ifdef __DJGPP__
    __dpmi_regs r;
    memset(&r, 0, sizeof(r));
    r.x.ax = 0x0003; /* Text mode 80x25 */
    __dpmi_int(0x10, &r);
#endif
}

void vga_flip(void) {
#ifdef __DJGPP__
    /* Wait for VGA vertical retrace (smooth 60-70Hz, zero tearing) */
    while (inportb(0x3DA) & 0x08) {}
    while (!(inportb(0x3DA) & 0x08)) {}
    dosmemput(g_fb, SCREEN_W * SCREEN_H, 0xA0000);
#endif
}

void vga_clear(uint8_t col) {
    memset(g_fb, col, sizeof(g_fb));
}

void vga_px(int x, int y, uint8_t col) {
    if (col == COL_TRANSP) return;
    if ((unsigned)x < SCREEN_W && (unsigned)y < SCREEN_H) {
        g_fb[y * SCREEN_W + x] = col;
    }
}

void vga_rect(int x, int y, int w, int h, uint8_t col) {
    if (col == COL_TRANSP || w <= 0 || h <= 0) return;
    int x0 = x < 0 ? 0 : x;
    int y0 = y < 0 ? 0 : y;
    int x1 = (x + w) > SCREEN_W ? SCREEN_W : (x + w);
    int y1 = (y + h) > SCREEN_H ? SCREEN_H : (y + h);
    if (x0 >= x1 || y0 >= y1) return;
    int span = x1 - x0;
    for (int yy = y0; yy < y1; yy++) {
        memset(&g_fb[yy * SCREEN_W + x0], col, span);
    }
}

void vga_rect_outline(int x, int y, int w, int h, uint8_t fill, uint8_t border) {
    vga_rect(x, y, w, h, border);
    if (w > 2 && h > 2) {
        vga_rect(x + 1, y + 1, w - 2, h - 2, fill);
    }
}

/* Classic GBC double-lined dialog / HUD box */
void vga_gbc_box(int x, int y, int w, int h, uint8_t bg) {
    vga_rect(x, y, w, h, COL_BLACK);
    if (w > 2 && h > 2) vga_rect(x + 1, y + 1, w - 2, h - 2, COL_CREAM);
    if (w > 4 && h > 4) vga_rect(x + 2, y + 2, w - 4, h - 4, COL_BLACK);
    if (w > 6 && h > 6) vga_rect(x + 3, y + 3, w - 6, h - 6, bg);
}

void vga_text(int x, int y, const char *s, uint8_t col) {
    int cx = x;
    for (; *s; s++) {
        int idx = glyph_idx(*s);
        for (int row = 0; row < 5; row++) {
            uint8_t bits = FONT_5X5[idx][row];
            for (int bit = 0; bit < 5; bit++) {
                if (bits & (16 >> bit)) {
                    vga_px(cx + bit, y + row, col);
                }
            }
        }
        cx += 6;
    }
}

void vga_text_shadow(int x, int y, const char *s, uint8_t col, uint8_t shd) {
    vga_text(x + 1, y + 1, s, shd);
    vga_text(x, y, s, col);
}

void vga_blit_opaque(int x, int y, const uint8_t *px, int w, int h) {
    int y0 = y < 0 ? -y : 0;
    int y1 = (y + h > SCREEN_H) ? (SCREEN_H - y) : h;
    int x0 = x < 0 ? -x : 0;
    int x1 = (x + w > SCREEN_W) ? (SCREEN_W - x) : w;
    if (x0 >= x1 || y0 >= y1) return;
    int span = x1 - x0;
    for (int sy = y0; sy < y1; sy++) {
        memcpy(&g_fb[(y + sy) * SCREEN_W + (x + x0)], &px[sy * w + x0], span);
    }
}

void vga_blit_sprite(int x, int y, const uint8_t *px, int w, int h, int flip_x, uint8_t tint_col) {
    int y0 = y < 0 ? -y : 0;
    int y1 = (y + h > SCREEN_H) ? (SCREEN_H - y) : h;
    int x0 = x < 0 ? -x : 0;
    int x1 = (x + w > SCREEN_W) ? (SCREEN_W - x) : w;
    if (x0 >= x1 || y0 >= y1) return;
    for (int sy = y0; sy < y1; sy++) {
        uint8_t *dst = &g_fb[(y + sy) * SCREEN_W];
        const uint8_t *src = &px[sy * w];
        if (!flip_x) {
            for (int sx = x0; sx < x1; sx++) {
                uint8_t c = src[sx];
                if (c != COL_TRANSP) dst[x + sx] = tint_col ? tint_col : c;
            }
        } else {
            for (int sx = x0; sx < x1; sx++) {
                uint8_t c = src[(w - 1) - sx];
                if (c != COL_TRANSP) dst[x + sx] = tint_col ? tint_col : c;
            }
        }
    }
}

void vga_blit_sprite_outline(int x, int y, const uint8_t *px, int w, int h, int flip_x, uint8_t outline_col) {
    vga_blit_sprite(x - 1, y, px, w, h, flip_x, outline_col);
    vga_blit_sprite(x + 1, y, px, w, h, flip_x, outline_col);
    vga_blit_sprite(x, y - 1, px, w, h, flip_x, outline_col);
    vga_blit_sprite(x, y + 1, px, w, h, flip_x, outline_col);
}

#ifdef HEADLESS_TEST
void vga_save_ppm(const char *path) {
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
