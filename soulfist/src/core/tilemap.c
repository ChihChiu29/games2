#include "soulfist.h"

/* Seeded Procedural 1990 Game Boy Double Dragon Tile Map Generator!
 * Styled directly after the 1990 GB Double Dragon reference:
 *  - Bright flat #E1F8D0 street (y = 114..167) for 100% silhouette clarity!
 *  - Perspective checkerboard/angled sidewalk (y = 100..113)
 *  - 4 genuinely distinct biomes with rich 1990 GB pixel-art architecture:
 *    Area 0 (Ashen Slums):    Skyline, rounded stippled boulders, brick shutters,
 *                             scalloped striped awning, cylindrical pillars, double doors, barrels
 *    Area 1 (Bamboo Road):    Misty mountains, segmented bamboo groves & leaves, torii arches,
 *                             wooden pagoda eaves, mossy boulders, timber plank walk
 *    Area 2 (Sunken Crypts):  Gothic stone vaults, hanging iron chains, skull alcoves,
 *                             cracked ashlar masonry, bone piles, portcullis gates
 *    Area 3 (Obsidian Keep):  Battlemented fortress walls, gothic lancet windows,
 *                             fluted obsidian columns, flickering wall braziers, spiked arches
 */
enum {
    CHK_WALL_PILLAR = 0,
    CHK_DOORWAY,
    CHK_SHUTTER_WIN,
    CHK_BOULDERS,
    CHK_ALLEY_SKY,
    CHK_BARREL_STACK,
    CHK_SHRINE_ARCH,
    CHK_BOSS_GATE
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
    g->shrine_x[1] = 1160.0f;

    for (int c = 0; c < MAP_COLS; c++) {
        if (c == 5 || c == 72) {
            g->map_chunk[c] = CHK_SHRINE_ARCH;
        } else if (c >= 84) {
            g->map_chunk[c] = (c % 3 == 0) ? CHK_BOSS_GATE : CHK_WALL_PILLAR;
        } else if (c < 4 && area_idx == AREA_SLUMS) {
            /* Iconic GB Double Dragon opening: skyline + stacked boulders! */
            g->map_chunk[c] = (c < 2) ? CHK_ALLEY_SKY : CHK_BOULDERS;
        } else {
            uint32_t r = hash_u32(s + (uint32_t)c * 2654435761u) % 100;
            if (area_idx == AREA_SLUMS) {
                if (r < 20)      g->map_chunk[c] = CHK_BOULDERS;
                else if (r < 42) g->map_chunk[c] = CHK_DOORWAY;
                else if (r < 64) g->map_chunk[c] = CHK_SHUTTER_WIN;
                else if (r < 78) g->map_chunk[c] = CHK_ALLEY_SKY;
                else if (r < 90) g->map_chunk[c] = CHK_BARREL_STACK;
                else             g->map_chunk[c] = CHK_WALL_PILLAR;
            } else if (area_idx == AREA_BAMBOO) {
                if (r < 38)      g->map_chunk[c] = CHK_ALLEY_SKY;
                else if (r < 60) g->map_chunk[c] = CHK_BOULDERS;
                else if (r < 80) g->map_chunk[c] = CHK_WALL_PILLAR;
                else             g->map_chunk[c] = CHK_DOORWAY;
            } else if (area_idx == AREA_CRYPT) {
                if (r < 34)      g->map_chunk[c] = CHK_WALL_PILLAR;
                else if (r < 60) g->map_chunk[c] = CHK_DOORWAY;
                else if (r < 82) g->map_chunk[c] = CHK_BOULDERS;
                else             g->map_chunk[c] = CHK_BARREL_STACK;
            } else {
                if (r < 36)      g->map_chunk[c] = CHK_SHUTTER_WIN;
                else if (r < 62) g->map_chunk[c] = CHK_WALL_PILLAR;
                else if (r < 84) g->map_chunk[c] = CHK_DOORWAY;
                else             g->map_chunk[c] = CHK_ALLEY_SKY;
            }
        }
    }
}

/* Cylindrical 1990 GB pillar with crisp vertical specular highlight */
static void draw_gb_pillar(int x, int y0, int y1) {
    fb_rect(x, y0, 12, y1 - y0, SH_INK);
    fb_rect(x + 1, y0, 2, y1 - y0, SH_TEAL);
    fb_rect(x + 3, y0, 2, y1 - y0, SH_MINT);
    fb_rect(x + 5, y0, 4, y1 - y0, SH_PALE);
    fb_rect(x + 9, y0, 2, y1 - y0, SH_TEAL);
    /* Capital & base plinth */
    fb_rect(x - 1, y0, 14, 3, SH_INK);
    fb_rect(x, y0 + 1, 12, 1, SH_PALE);
    fb_rect(x - 1, y1 - 4, 14, 4, SH_INK);
    fb_rect(x, y1 - 3, 12, 2, SH_PALE);
}

/* Authentic 1990 GB Double Dragon stippled concrete wall panel */
static void draw_stipple_wall(int x, int y, int w, int h) {
    fb_rect(x, y, w, h, SH_MINT);
    fb_rect(x, y, w, 2, SH_INK);
    fb_rect(x, y + 2, w, 2, SH_TEAL);
    fb_rect(x, y + h - 3, w, 3, SH_TEAL);
    for (int yy = y + 5; yy < y + h - 3; yy += 3) {
        for (int xx = x + ((yy & 1) ? 2 : 0); xx < x + w; xx += 5) {
            fb_px(xx, yy, SH_TEAL);
        }
    }
}

/* Rounded organic 1990 GB Double Dragon boulder / sandbag (exact reference left!) */
static void draw_gb_boulder(int x, int y, int w, int h) {
    /* Rounded ink silhouette */
    fb_rect(x + 2, y, w - 4, h, SH_INK);
    fb_rect(x + 1, y + 1, w - 2, h - 2, SH_INK);
    fb_rect(x, y + 2, w, h - 4, SH_INK);
    /* Mint body */
    fb_rect(x + 2, y + 1, w - 4, h - 2, SH_MINT);
    fb_rect(x + 1, y + 2, w - 2, h - 4, SH_MINT);
    /* Upper-left Pale specular crescent */
    fb_rect(x + 3, y + 2, w - 7, 3, SH_PALE);
    fb_rect(x + 2, y + 3, 3, 4, SH_PALE);
    /* Lower Teal shadow band + authentic stipple dots */
    fb_rect(x + 2, y + h - 4, w - 4, 3, SH_TEAL);
    for (int xx = x + 3; xx < x + w - 3; xx += 3) {
        fb_px(xx, y + h - 5, SH_TEAL);
        fb_px(xx + 1, y + h - 6, SH_TEAL);
    }
}

/* ================= AREA 0: ASHEN SLUMS (EXACT 1990 GB DOUBLE DRAGON!) ================= */
static void draw_slums_col(int sx, int col, uint8_t kind) {
    if (kind == CHK_ALLEY_SKY || kind == CHK_BOULDERS) {
        /* Deep Teal sky + Ink skyscrapers with Mint window strips (exact reference left!) */
        fb_rect(sx, 0, 16, 100, SH_TEAL);
        fb_rect(sx, 34, 16, 66, SH_INK);
        int bh = 32 + ((col * 23) & 31);
        fb_rect(sx + 1, 100 - bh, 14, bh, SH_INK);
        fb_rect(sx + 2, 100 - bh, 1, bh, SH_TEAL);
        for (int wy = 100 - bh + 4; wy < 94; wy += 4) {
            fb_rect(sx + 4, wy, 4, 2, SH_MINT);
            fb_rect(sx + 10, wy, 3, 2, SH_MINT);
        }
        if (kind == CHK_BOULDERS) {
            /* Iconic stacked rounded boulders/sacks in foreground! */
            draw_gb_boulder(sx - 1, 50, 18, 17);
            draw_gb_boulder(sx - 1, 66, 18, 17);
            draw_gb_boulder(sx - 1, 82, 18, 18);
        }
        return;
    }

    /* Upstairs Brick Facade (y = 0..26) */
    fb_rect(sx, 0, 16, 26, SH_INK);
    if (kind == CHK_SHUTTER_WIN || kind == CHK_DOORWAY || kind == CHK_BOSS_GATE) {
        /* Framed slatted upstairs shutter window (exact reference top!) */
        fb_rect_outline(sx + 1, 1, 14, 23, SH_MINT, SH_INK);
        fb_rect_outline(sx + 3, 3, 10, 19, SH_INK, SH_TEAL);
        for (int wy = 5; wy < 21; wy += 3) fb_rect(sx + 4, wy, 8, 1, SH_MINT);
    } else {
        /* Crisp staggered GB brick courses */
        for (int by = 1; by < 25; by += 5) {
            int st = ((by / 5) & 1) ? 4 : 0;
            fb_rect(sx + 1, by, 14, 4, SH_TEAL);
            fb_rect(sx + 2, by, 5, 1, SH_MINT);
            fb_rect(sx + 9, by, 5, 1, SH_MINT);
            fb_rect(sx + 6 + st, by, 1, 4, SH_INK);
        }
    }

    /* Iconic 1990 GB Scalloped Striped Awning (y = 26..38)! */
    fb_rect(sx, 26, 16, 12, SH_INK);
    for (int s = 0; s < 2; s++) {
        int ax = sx + s * 8;
        fb_rect(ax + 1, 27, 6, 9, SH_PALE);
        fb_rect(ax + 4, 27, 3, 9, SH_MINT);
        fb_rect(ax + 6, 28, 1, 8, SH_TEAL);
        fb_rect(ax + 1, 35, 6, 2, SH_TEAL);
    }

    /* Ground-Floor Architecture (y = 38..100) */
    if (kind == CHK_WALL_PILLAR) {
        draw_stipple_wall(sx, 38, 16, 62);
        if ((col & 1) == 0) draw_gb_pillar(sx + 2, 38, 100);
    } else if (kind == CHK_DOORWAY) {
        /* Recessed bevelled Double Doors (exact reference center-right!) */
        fb_rect(sx, 38, 16, 62, SH_INK);
        fb_rect(sx, 40, 16, 5, SH_MINT);
        fb_rect(sx, 40, 16, 2, SH_PALE);
        fb_rect_outline(sx + 1, 47, 14, 53, SH_TEAL, SH_MINT);
        fb_rect(sx + 3, 49, 10, 49, SH_INK);
        fb_rect(sx + 4, 51, 3, 45, SH_TEAL);
        fb_rect(sx + 9, 51, 3, 45, SH_TEAL);
        fb_px(sx + 11, 74, SH_PALE); /* door handle glint */
    } else if (kind == CHK_SHUTTER_WIN) {
        draw_stipple_wall(sx, 38, 16, 62);
        fb_rect_outline(sx + 1, 46, 14, 30, SH_INK, SH_PALE);
        for (int sy = 49; sy < 74; sy += 3) fb_rect(sx + 3, sy, 10, 1, SH_MINT);
    } else if (kind == CHK_BARREL_STACK) {
        draw_stipple_wall(sx, 38, 16, 62);
        /* Stacked ribbed steel drums (exact reference far right!) */
        for (int b = 0; b < 2; b++) {
            int by = 60 + b * 20;
            fb_rect_outline(sx + 1, by, 14, 20, SH_MINT, SH_INK);
            fb_rect(sx + 2, by + 1, 4, 18, SH_PALE);
            fb_rect(sx + 11, by + 1, 3, 18, SH_TEAL);
            fb_rect(sx + 1, by + 6, 14, 2, SH_INK);
            fb_rect(sx + 1, by + 13, 14, 2, SH_INK);
        }
    } else if (kind == CHK_SHRINE_ARCH) {
        fb_rect(sx, 38, 16, 62, SH_INK);
        draw_gb_pillar(sx + 2, 38, 100);
    } else if (kind == CHK_BOSS_GATE) {
        fb_rect(sx, 38, 16, 62, SH_INK);
        fb_rect(sx + 2, 42, 4, 58, SH_MINT);
        fb_rect(sx + 3, 42, 2, 58, SH_PALE);
        fb_rect(sx + 10, 42, 4, 58, SH_MINT);
        fb_rect(sx + 11, 42, 2, 58, SH_PALE);
        fb_rect(sx, 56, 16, 4, SH_TEAL);
        fb_rect(sx, 82, 16, 4, SH_TEAL);
    }
}

/* ================= AREA 1: WEEPING BAMBOO ROAD ================= */
static void draw_bamboo_col(int sx, int col, uint8_t kind) {
    /* Misty dithered GB sky & mountain ridge (y = 0..100) */
    fb_rect(sx, 0, 16, 26, SH_PALE);
    for (int yy = 26; yy < 34; yy++) {
        for (int xx = sx; xx < sx + 16; xx++) {
            fb_px(xx, yy, ((xx + yy) & 1) ? SH_MINT : SH_PALE);
        }
    }
    fb_rect(sx, 34, 16, 66, SH_TEAL);
    /* Distant mountain peaks */
    int peak = 38 + ((col * 11) % 24);
    fb_rect(sx, peak, 16, 100 - peak, SH_INK);
    fb_rect(sx, peak, 16, 2, SH_MINT);

    if (kind == CHK_ALLEY_SKY || kind == CHK_WALL_PILLAR) {
        /* Segmented Bamboo Stalks with diagonal pixel leaf clusters! */
        for (int st = 0; st < 2; st++) {
            int bx = sx + 2 + st * 8 + ((col + st) & 1);
            fb_rect(bx, 0, 5, 100, SH_INK);
            fb_rect(bx + 1, 0, 2, 100, SH_MINT);
            fb_rect(bx + 1, 0, 1, 100, SH_PALE);
            for (int ny = 8 + st * 6; ny < 98; ny += 14) {
                fb_rect(bx - 1, ny, 7, 2, SH_INK);
                fb_px(bx + 1, ny + 1, SH_PALE);
                /* Diagonal bamboo leaves */
                if (((ny + col) & 7) < 4) {
                    fb_rect(bx + 4, ny - 3, 5, 2, SH_MINT);
                    fb_rect(bx + 6, ny - 5, 4, 2, SH_PALE);
                }
            }
        }
    } else if (kind == CHK_BOULDERS) {
        draw_gb_boulder(sx - 1, 64, 18, 18);
        draw_gb_boulder(sx - 1, 82, 18, 18);
    } else if (kind == CHK_DOORWAY || kind == CHK_SHRINE_ARCH) {
        /* Traditional Wooden Torii Gate (tapered timber post + curved kasagi lintels!) */
        fb_rect(sx, 16, 16, 7, SH_INK);
        fb_rect(sx, 18, 16, 3, SH_PALE);
        fb_rect(sx, 28, 16, 5, SH_INK);
        fb_rect(sx, 29, 16, 2, SH_MINT);
        /* Dark lacquered wooden Torii post */
        fb_rect(sx + 4, 23, 8, 77, SH_INK);
        fb_rect(sx + 5, 23, 3, 77, SH_TEAL);
        fb_rect(sx + 8, 23, 2, 77, SH_MINT);
        fb_rect(sx + 3, 94, 10, 6, SH_INK);
        fb_rect(sx + 4, 95, 8, 3, SH_TEAL);
    } else {
        /* Wooden garden fence & paper lantern */
        fb_rect(sx, 58, 16, 42, SH_INK);
        fb_rect(sx + 1, 60, 6, 40, SH_TEAL);
        fb_rect(sx + 2, 60, 2, 40, SH_MINT);
        fb_rect(sx + 9, 60, 6, 40, SH_TEAL);
        fb_rect(sx + 10, 60, 2, 40, SH_MINT);
        fb_rect(sx, 68, 16, 3, SH_PALE);
        fb_rect(sx, 86, 16, 3, SH_PALE);
    }
}

/* ================= AREA 2: SUNKEN CRYPTS ================= */
static void draw_crypt_col(int sx, int col, uint8_t kind) {
    /* Deep subterranean dark vault */
    fb_rect(sx, 0, 16, 100, SH_INK);
    /* Cracked ashlar ceiling vault (y = 0..22) */
    for (int by = 0; by < 22; by += 7) {
        fb_rect(sx + 1, by + 1, 14, 5, SH_TEAL);
        fb_rect(sx + 2, by + 1, 6, 1, SH_MINT);
        fb_rect(sx + ((by & 1) ? 9 : 4), by, 1, 7, SH_INK);
    }
    fb_rect(sx, 22, 16, 3, SH_MINT);

    if (kind == CHK_WALL_PILLAR) {
        /* Massive cracked stone blocks + hanging iron chain */
        for (int by = 26; by < 100; by += 12) {
            fb_rect_outline(sx, by, 16, 12, SH_TEAL, SH_INK);
            fb_rect(sx + 1, by + 1, 13, 2, SH_MINT);
        }
        if ((col & 1) == 0) {
            /* Hanging pixel iron chain */
            for (int cy = 24; cy < 82; cy += 6) {
                fb_rect_outline(sx + 6, cy, 4, 5, SH_INK, SH_PALE);
            }
        }
    } else if (kind == CHK_DOORWAY || kind == CHK_BOSS_GATE) {
        /* Gothic Crypt Archway + Iron Bars */
        fb_rect(sx + 1, 30, 14, 70, SH_TEAL);
        fb_rect(sx + 3, 34, 10, 66, SH_INK);
        fb_rect(sx + 5, 34, 2, 66, SH_MINT);
        fb_rect(sx + 9, 34, 2, 66, SH_MINT);
        fb_rect(sx + 2, 54, 12, 3, SH_PALE);
    } else if (kind == CHK_BOULDERS) {
        /* Skull niche alcove + stacked crypt stones */
        fb_rect_outline(sx + 2, 32, 12, 20, SH_INK, SH_MINT);
        /* Pixel skull inside alcove */
        fb_rect(sx + 5, 36, 6, 6, SH_PALE);
        fb_px(sx + 6, 38, SH_INK); fb_px(sx + 9, 38, SH_INK);
        fb_rect(sx + 6, 43, 4, 2, SH_MINT);
        draw_gb_boulder(sx - 1, 66, 18, 17);
        draw_gb_boulder(sx - 1, 82, 18, 18);
    } else {
        draw_gb_pillar(sx + 2, 25, 100);
    }
}

/* ================= AREA 3: OBSIDIAN CITADEL ================= */
static void draw_citadel_col(int sx, int col, uint8_t kind, int frame) {
    /* Stormy twilight sky + castle battlements (y = 0..22) */
    fb_rect(sx, 0, 16, 22, SH_TEAL);
    if ((col & 1) == 0) {
        fb_rect_outline(sx, 6, 16, 16, SH_INK, SH_MINT);
        fb_rect(sx + 2, 8, 12, 3, SH_PALE);
    } else {
        fb_rect(sx, 14, 16, 8, SH_INK);
        fb_rect(sx, 14, 16, 2, SH_MINT);
    }
    /* Heavy obsidian cornice */
    fb_rect(sx, 22, 16, 6, SH_INK);
    fb_rect(sx, 24, 16, 2, SH_PALE);

    /* Main Citadel Wall (y = 28..100) */
    fb_rect(sx, 28, 16, 72, SH_INK);
    if (kind == CHK_SHUTTER_WIN) {
        /* Tall Gothic Lancet Window with Pale moonlight! */
        fb_rect_outline(sx + 2, 34, 12, 48, SH_PALE, SH_MINT);
        fb_rect(sx + 7, 34, 2, 48, SH_INK);
        fb_rect(sx + 2, 52, 12, 2, SH_INK);
        fb_rect(sx + 2, 68, 12, 2, SH_INK);
        fb_rect(sx, 84, 16, 16, SH_TEAL);
    } else if (kind == CHK_WALL_PILLAR || kind == CHK_SHRINE_ARCH) {
        draw_gb_pillar(sx + 2, 28, 100);
    } else if (kind == CHK_DOORWAY || kind == CHK_BOSS_GATE) {
        /* Spiked Wrought-Iron Portcullis Arch */
        fb_rect_outline(sx + 1, 32, 14, 68, SH_INK, SH_PALE);
        for (int gx = sx + 3; gx <= sx + 11; gx += 4) fb_rect(gx, 34, 2, 66, SH_MINT);
        fb_rect(sx + 1, 56, 14, 3, SH_PALE);
        fb_rect(sx + 1, 80, 14, 3, SH_PALE);
    } else {
        /* Dark stone masonry + flickering wall brazier! */
        for (int by = 28; by < 100; by += 12) {
            fb_rect_outline(sx, by, 16, 12, SH_TEAL, SH_INK);
        }
        int fl = ((frame / 8) & 1);
        fb_rect(sx + 5, 58, 6, 4, SH_MINT);
        fb_rect(sx + 6 - fl, 52 - fl, 4 + fl * 2, 6 + fl, SH_PALE);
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
        int sx = off_x + i * TILE_SZ;
        uint8_t kind = g->map_chunk[col];
        if (g->area == AREA_SLUMS)       draw_slums_col(sx, col, kind);
        else if (g->area == AREA_BAMBOO) draw_bamboo_col(sx, col, kind);
        else if (g->area == AREA_CRYPT)  draw_crypt_col(sx, col, kind);
        else                             draw_citadel_col(sx, col, kind, g->frame);
    }

    /* Distinct Biome Sidewalks / Curbs (y = 100..113)! */
    if (g->area == AREA_SLUMS) {
        /* Area 0: Exact 1990 GB Double Dragon checkerboard perspective sidewalk */
        fb_rect(0, 100, SCREEN_W, 14, SH_PALE);
        fb_rect(0, 100, SCREEN_W, 2, SH_INK);
        fb_rect(0, 106, SCREEN_W, 1, SH_TEAL);
        fb_rect(0, 112, SCREEN_W, 2, SH_INK);
        for (int tx = -(cam & 31); tx < SCREEN_W + 32; tx += 16) {
            int tile_id = (tx + cam) / 16;
            if (tile_id & 1) fb_rect(tx, 102, 16, 4, SH_MINT);
            else             fb_rect(tx, 107, 16, 5, SH_MINT);
            for (int k = 0; k < 12; k++) fb_px(tx - k / 2, 101 + k, SH_INK);
        }
    } else if (g->area == AREA_BAMBOO) {
        /* Area 1: Garden stepping stones & mossy timber border */
        fb_rect(0, 100, SCREEN_W, 14, SH_MINT);
        fb_rect(0, 100, SCREEN_W, 2, SH_INK);
        fb_rect(0, 111, SCREEN_W, 3, SH_TEAL);
        fb_rect(0, 113, SCREEN_W, 1, SH_INK);
        for (int tx = -(cam % 24); tx < SCREEN_W + 24; tx += 24) {
            fb_rect_outline(tx + 2, 103, 18, 7, SH_PALE, SH_INK);
            fb_rect(tx + 4, 107, 14, 2, SH_MINT);
        }
    } else if (g->area == AREA_CRYPT) {
        /* Area 2: Cracked dungeon flagstone curb with iron drainage grates */
        fb_rect(0, 100, SCREEN_W, 14, SH_TEAL);
        fb_rect(0, 100, SCREEN_W, 2, SH_INK);
        fb_rect(0, 112, SCREEN_W, 2, SH_INK);
        for (int tx = -(cam % 32); tx < SCREEN_W + 32; tx += 32) {
            fb_rect_outline(tx, 102, 20, 10, SH_MINT, SH_INK);
            fb_rect(tx + 2, 103, 16, 2, SH_PALE);
            fb_rect(tx + 9, 105, 1, 5, SH_INK); /* stone crack */
            /* Iron grate */
            fb_rect_outline(tx + 20, 102, 12, 10, SH_INK, SH_TEAL);
            fb_rect(tx + 23, 103, 2, 8, SH_MINT);
            fb_rect(tx + 27, 103, 2, 8, SH_MINT);
        }
    } else {
        /* Area 3: Royal obsidian & pale inlaid palace border */
        fb_rect(0, 100, SCREEN_W, 14, SH_INK);
        fb_rect(0, 102, SCREEN_W, 10, SH_TEAL);
        fb_rect(0, 112, SCREEN_W, 2, SH_INK);
        for (int tx = -(cam & 15); tx < SCREEN_W + 16; tx += 16) {
            fb_rect_outline(tx + 2, 103, 12, 8, SH_PALE, SH_INK);
            fb_rect(tx + 5, 105, 6, 4, SH_INK);
            fb_rect(tx + 7, 106, 2, 2, SH_MINT);
        }
    }

    /* BRIGHT FLAT #E1F8D0 STREET (y = 114..167) — 100% silhouette pop for combat! */
    fb_rect(0, 114, SCREEN_W, PLAY_H - 114, SH_PALE);
    fb_rect(0, 114, SCREEN_W, 2, SH_MINT);
}
