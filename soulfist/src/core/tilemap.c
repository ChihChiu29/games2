#include "soulfist.h"

/* Seeded Procedural 1990 Game Boy Double Dragon Tile Map Generator!
 * Architectural chunks (0..7) drawn with dense 8x8/16x16 GB patterns matching the exact reference:
 *  - Bright flat #E1F8D0 road (y = 114..167) so dark-outlined sprites pop with 100% readability!
 *  - Perspective tiled sidewalk (y = 100..113)
 *  - High-contrast stipple-dithered walls, cylindrical pillars, slatted shutters, stacked crates/boulders!
 */
enum {
    CHK_WALL_PILLAR = 0, /* Stippled concrete wall + cylindrical highlighted pillar */
    CHK_DOORWAY,         /* Twin dark recessed doors flanked by pillars */
    CHK_SHUTTER_WIN,     /* Slatted GB shutters + brick trim */
    CHK_BOULDERS,        /* Stacked rounded boulders/sacks (iconic GB DD Mission 1!) */
    CHK_ALLEY_SKY,       /* Open dark skyline gap with distant GB skyscrapers */
    CHK_BARREL_STACK,    /* Stacked industrial barrels & crates against wall */
    CHK_SHRINE_ARCH,     /* Sacred Soul Shrine archway landmark */
    CHK_BOSS_GATE        /* Twin towering Iron Boss Arena gates */
};

static uint32_t hash_u32(uint32_t x) {
    x ^= x >> 16; x *= 0x7FEB352Du;
    x ^= x >> 15; x *= 0x846CA68Bu;
    x ^= x >> 16;
    return x;
}

void tilemap_generate_area(Game *g, int area_idx) {
    uint32_t s = g->world_seed ^ ((uint32_t)(area_idx + 1) * 0x9E3779B9u);
    g->shrine_x[0] = 88.0f;
    g->shrine_x[1] = 1160.0f; /* Pre-boss Shrine right before the Boss Arena! */

    for (int c = 0; c < MAP_COLS; c++) {
        if (c == 5 || c == 72) {
            g->map_chunk[c] = CHK_SHRINE_ARCH;
        } else if (c >= 86) {
            g->map_chunk[c] = (c % 3 == 0) ? CHK_BOSS_GATE : CHK_WALL_PILLAR;
        } else {
            uint32_t r = hash_u32(s + (uint32_t)c * 2654435761u) % 100;
            if (area_idx == AREA_SLUMS) {
                if (r < 22)      g->map_chunk[c] = CHK_BOULDERS;
                else if (r < 42) g->map_chunk[c] = CHK_DOORWAY;
                else if (r < 64) g->map_chunk[c] = CHK_SHUTTER_WIN;
                else if (r < 80) g->map_chunk[c] = CHK_ALLEY_SKY;
                else if (r < 92) g->map_chunk[c] = CHK_BARREL_STACK;
                else             g->map_chunk[c] = CHK_WALL_PILLAR;
            } else if (area_idx == AREA_BAMBOO) {
                if (r < 34)      g->map_chunk[c] = CHK_ALLEY_SKY;
                else if (r < 58) g->map_chunk[c] = CHK_BOULDERS;
                else if (r < 78) g->map_chunk[c] = CHK_WALL_PILLAR;
                else             g->map_chunk[c] = CHK_DOORWAY;
            } else if (area_idx == AREA_CRYPT) {
                if (r < 32)      g->map_chunk[c] = CHK_WALL_PILLAR;
                else if (r < 58) g->map_chunk[c] = CHK_DOORWAY;
                else if (r < 80) g->map_chunk[c] = CHK_BOULDERS;
                else             g->map_chunk[c] = CHK_BARREL_STACK;
            } else {
                if (r < 35)      g->map_chunk[c] = CHK_SHUTTER_WIN;
                else if (r < 60) g->map_chunk[c] = CHK_WALL_PILLAR;
                else if (r < 82) g->map_chunk[c] = CHK_DOORWAY;
                else             g->map_chunk[c] = CHK_ALLEY_SKY;
            }
        }
    }
}

/* Draw a classic 1990 GB cylindrical vertical pillar with specular highlight */
static void draw_gb_pillar(int x, int y0, int y1) {
    fb_rect(x, y0, 12, y1 - y0, SH_INK);
    fb_rect(x + 1, y0, 2, y1 - y0, SH_TEAL);
    fb_rect(x + 3, y0, 3, y1 - y0, SH_MINT);
    fb_rect(x + 6, y0, 3, y1 - y0, SH_PALE);
    fb_rect(x + 9, y0, 2, y1 - y0, SH_TEAL);
    /* Base cap */
    fb_rect(x - 1, y1 - 4, 14, 4, SH_INK);
    fb_rect(x, y1 - 3, 12, 2, SH_PALE);
}

/* Draw stippled concrete wall panel (exact 1990 GB Double Dragon texture!) */
static void draw_stipple_wall(int x, int y, int w, int h) {
    fb_rect(x, y, w, h, SH_MINT);
    fb_rect(x, y, w, 2, SH_INK);
    fb_rect(x, y + 2, w, 2, SH_TEAL);
    for (int yy = y + 4; yy < y + h; yy += 4) {
        for (int xx = x + ((yy & 4) ? 2 : 0); xx < x + w; xx += 6) {
            fb_px(xx, yy, SH_TEAL);
        }
    }
}

/* Draw a single 16px procedural tile column */
static void draw_chunk_col(int sx, int col, uint8_t kind, int area_idx) {
    /* Upper awning/cornice strip (y = 26..38) on indoor/building chunks */
    if (kind == CHK_ALLEY_SKY) {
        /* Deep dark GB sky + distant silhouetted skyscrapers (exact reference left side!) */
        fb_rect(sx, 0, 16, 100, SH_TEAL);
        fb_rect(sx, 36, 16, 64, SH_INK);
        int bh = 28 + ((col * 17) & 31);
        fb_rect(sx + 2, 100 - bh, 12, bh, SH_INK);
        for (int wy = 100 - bh + 4; wy < 96; wy += 5) {
            fb_rect(sx + 4, wy, 3, 2, SH_MINT);
            fb_rect(sx + 9, wy, 3, 2, SH_MINT);
        }
        /* Bamboo stalks in Area 1 */
        if (area_idx == AREA_BAMBOO) {
            fb_rect(sx + 6, 8, 4, 92, SH_MINT);
            fb_rect(sx + 7, 8, 1, 92, SH_PALE);
            for (int by = 16; by < 98; by += 14) fb_rect(sx + 5, by, 6, 2, SH_INK);
        }
        return;
    }

    /* Upper building facade (y = 0..38) */
    fb_rect(sx, 0, 16, 38, SH_INK);
    if (kind == CHK_SHUTTER_WIN || kind == CHK_DOORWAY || kind == CHK_BOSS_GATE) {
        /* Slatted GB upstairs window (y = 2..24) */
        fb_rect_outline(sx + 2, 2, 12, 22, SH_TEAL, SH_MINT);
        for (int wy = 5; wy < 22; wy += 4) fb_rect(sx + 4, wy, 8, 2, SH_INK);
    } else {
        /* Brick trim */
        for (int by = 2; by < 26; by += 6) {
            fb_rect(sx + 1, by, 14, 4, SH_TEAL);
            fb_px(sx + ((by & 6) ? 8 : 3), by + 1, SH_INK);
        }
    }
    /* Striped GB horizontal ledge/awning (y = 26..38) */
    fb_rect(sx, 26, 16, 12, SH_INK);
    fb_rect(sx + 1, 28, 6, 8, SH_PALE);
    fb_rect(sx + 3, 28, 3, 8, SH_MINT);
    fb_rect(sx + 9, 28, 6, 8, SH_PALE);
    fb_rect(sx + 11, 28, 3, 8, SH_MINT);

    /* Main ground-floor architecture (y = 38..100) */
    if (kind == CHK_WALL_PILLAR) {
        draw_stipple_wall(sx, 38, 16, 62);
        if ((col & 1) == 0) draw_gb_pillar(sx + 2, 38, 100);
    } else if (kind == CHK_DOORWAY) {
        fb_rect(sx, 38, 16, 62, SH_TEAL);
        fb_rect_outline(sx + 2, 46, 12, 54, SH_INK, SH_MINT);
        fb_rect(sx + 7, 46, 2, 54, SH_TEAL);
    } else if (kind == CHK_SHUTTER_WIN) {
        draw_stipple_wall(sx, 38, 16, 62);
        fb_rect_outline(sx + 2, 46, 12, 26, SH_INK, SH_PALE);
        for (int sy = 50; sy < 70; sy += 4) fb_rect(sx + 4, sy, 8, 2, SH_TEAL);
    } else if (kind == CHK_BOULDERS) {
        /* Iconic GB Double Dragon stacked boulders/sandbags (reference left!) */
        fb_rect(sx, 38, 16, 62, SH_INK);
        for (int row = 0; row < 3; row++) {
            int by = 48 + row * 17;
            fb_rect_outline(sx, by, 16, 17, SH_MINT, SH_INK);
            fb_rect(sx + 2, by + 2, 10, 4, SH_PALE);
            fb_rect(sx + 2, by + 13, 12, 2, SH_TEAL);
            fb_px(sx + 6, by + 8, SH_TEAL);
            fb_px(sx + 11, by + 9, SH_TEAL);
        }
    } else if (kind == CHK_BARREL_STACK) {
        draw_stipple_wall(sx, 38, 16, 62);
        fb_rect_outline(sx + 1, 66, 14, 34, SH_MINT, SH_INK);
        fb_rect(sx + 2, 74, 12, 2, SH_INK);
        fb_rect(sx + 2, 86, 12, 2, SH_INK);
        fb_rect(sx + 3, 68, 4, 28, SH_PALE);
    } else if (kind == CHK_SHRINE_ARCH) {
        fb_rect(sx, 38, 16, 62, SH_INK);
        draw_gb_pillar(sx + 2, 38, 100);
    } else if (kind == CHK_BOSS_GATE) {
        fb_rect(sx, 38, 16, 62, SH_INK);
        fb_rect(sx + 3, 42, 3, 58, SH_PALE);
        fb_rect(sx + 10, 42, 3, 58, SH_PALE);
        fb_rect(sx, 58, 16, 4, SH_TEAL);
        fb_rect(sx, 82, 16, 4, SH_TEAL);
    }
}

void tilemap_draw(const Game *g) {
    int cam = (int)g->cam_x + ((g->shake > 0) ? ((g->frame & 1) ? 2 : -2) : 0);
    if (cam < 0) cam = 0;
    if (cam > AREA_LEN - SCREEN_W) cam = AREA_LEN - SCREEN_W;

    int first_col = cam / TILE_SZ;
    int off_x = -(cam % TILE_SZ);

    for (int i = 0; i <= (SCREEN_W / TILE_SZ) + 1; i++) {
        int col = first_col + i;
        if (col >= MAP_COLS) break;
        draw_chunk_col(off_x + i * TILE_SZ, col, g->map_chunk[col], g->area);
    }

    /* Classic 1990 GB Double Dragon perspective tiled sidewalk (y = 100..113) */
    fb_rect(0, 100, SCREEN_W, 14, SH_PALE);
    fb_rect(0, 100, SCREEN_W, 2, SH_INK);
    fb_rect(0, 106, SCREEN_W, 1, SH_TEAL);
    fb_rect(0, 112, SCREEN_W, 2, SH_TEAL);
    for (int x = -(cam & 15); x < SCREEN_W + 16; x += 16) {
        /* Angled perspective sidewalk mortar lines */
        for (int k = 0; k < 12; k++) {
            fb_px(x - k / 2, 101 + k, SH_INK);
        }
    }

    /* BRIGHT FLAT #E1F8D0 STREET (y = 114..167) — maximum silhouette clarity for combat! */
    fb_rect(0, 114, SCREEN_W, PLAY_H - 114, SH_PALE);
    /* Subtle curb shadow band */
    fb_rect(0, 114, SCREEN_W, 2, SH_MINT);
}
