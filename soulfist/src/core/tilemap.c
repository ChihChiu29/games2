#include "soulfist.h"

/* Seeded Multi-Column Cohesive Procedural 1990 Game Boy Tile Map Generator!
 * Encodes (setpiece_type << 3) | (sub_col & 7) in g->map_chunk[col] so every
 * building, torii gate, crypt vault, and fortress bay spans 3-5 contiguous
 * columns (48px-80px wide) — ZERO 16px random barcode slivers!
 */
enum {
    SP_A = 0,          /* Primary landmark setpiece (Tenement / Bamboo Grove / Vault Arch / Lancet Hall) */
    SP_B,              /* Secondary architectural setpiece (Shopfront / Torii Gate / Ossuary / Banner Wall) */
    SP_C,              /* Open/varied setpiece (Alley+Boulders / Teahouse / Iron Cell / Portcullis) */
    SP_D,              /* Accent setpiece (Fence Yard / Garden Wall / Collapsed Vault / Battlement) */
    SP_SANCTUARY,      /* 3-col (48px) Soul Bonfire Courtyard */
    SP_BOSS_ARENA      /* Boss Courtyard & Twin Iron Gate */
};

#define MAKE_CELL(sp, sub) ((uint8_t)(((sp) << 3) | ((sub) & 7)))
#define CELL_SP(v)         (((v) >> 3) & 31)
#define CELL_SUB(v)        ((v) & 7)

static uint32_t hash_u32(uint32_t x) {
    x ^= x >> 16; x *= 0x7FEB352Du;
    x ^= x >> 15; x *= 0x846CA68Bu;
    x ^= x >> 16;
    return x;
}

static int setpiece_width(int area_idx, int sp) {
    if (sp == SP_SANCTUARY) return 3;
    if (area_idx == AREA_SLUMS)   return (sp == SP_A) ? 5 : 4;
    if (area_idx == AREA_BAMBOO)  return (sp == SP_C) ? 5 : 4;
    if (area_idx == AREA_CRYPT)   return (sp == SP_D) ? 3 : 4;
    return (sp == SP_A) ? 5 : 4;
}

void tilemap_generate_area(Game *g, int area_idx) {
    uint32_t s = g->world_seed ^ ((uint32_t)(area_idx + 1) * 0x9E3779B9u);
    g->shrine_x[0] = 88.0f;   /* Centered in cols 4..6 */
    g->shrine_x[1] = 1160.0f; /* Centered in cols 71..73 */

    /* Fill default background setpiece first */
    for (int c = 0; c < MAP_COLS; c++) g->map_chunk[c] = MAKE_CELL(SP_A, c & 3);

    /* Place opening iconic landmark (cols 0..3) */
    int open_sp = (area_idx == AREA_SLUMS) ? SP_C : SP_A;
    for (int i = 0; i < 4; i++) g->map_chunk[i] = MAKE_CELL(open_sp, i);

    /* Sanctuary 0 (cols 4..6) & Sanctuary 1 (cols 71..73) */
    for (int i = 0; i < 3; i++) {
        g->map_chunk[4 + i]  = MAKE_CELL(SP_SANCTUARY, i);
        g->map_chunk[71 + i] = MAKE_CELL(SP_SANCTUARY, i);
    }

    /* Pack cohesive multi-column setpieces across cols 7..70 (64 cols) and 74..79 (6 cols)
     * Guarantee ZERO 1-col or 2-col truncated slivers on any seed or area! */
    int ranges[2][2] = { { 7, 71 }, { 74, 80 } };
    int prev_sp = -1;
    for (int r = 0; r < 2; r++) {
        int c = ranges[r][0];
        int end = ranges[r][1];
        while (c < end) {
            int rem = end - c;
            int sp = (int)(hash_u32(s + (uint32_t)c * 2654435761u) % 4);
            if (sp == prev_sp) sp = (sp + 1) % 4;
            int w = setpiece_width(area_idx, sp);
            /* Ensure rem - w is either 0 or >= 3 (never leaves 1-col or 2-col slivers!) */
            if (rem == 3 || rem == 6) {
                sp = SP_D; w = 3;
            } else if (rem == 4 || rem == 7) {
                if (w != 4) { sp = (area_idx == AREA_SLUMS || area_idx == AREA_CITADEL) ? SP_B : SP_A; w = 4; }
            } else if (rem == 5) {
                if (w != 5) {
                    if (area_idx == AREA_SLUMS || area_idx == AREA_CITADEL) { sp = SP_A; w = 5; }
                    else if (area_idx == AREA_BAMBOO) { sp = SP_C; w = 5; }
                    else { sp = SP_A; w = 5; }
                }
            } else if (rem - w < 3 && rem != w) {
                w = 4;
                if (sp == SP_A && (area_idx == AREA_SLUMS || area_idx == AREA_CITADEL)) sp = SP_B;
                else if (sp == SP_C && area_idx == AREA_BAMBOO) sp = SP_A;
            }
            for (int i = 0; i < w; i++) g->map_chunk[c + i] = MAKE_CELL(sp, i);
            prev_sp = sp;
            c += w;
        }
    }

    /* Boss Arena Courtyard (cols 80..99 = 20 cols = 4 exact 5-col symmetric bays!) */
    for (int c = 80; c < MAP_COLS; c++) {
        g->map_chunk[c] = MAKE_CELL(SP_BOSS_ARENA, (c - 80) % 5);
    }
}

/* Cylindrical 1990 GB pillar with vertical specular highlight */
static void draw_gb_pillar(int x, int y0, int y1) {
    fb_rect(x, y0, 12, y1 - y0, SH_INK);
    fb_rect(x + 1, y0, 2, y1 - y0, SH_TEAL);
    fb_rect(x + 3, y0, 2, y1 - y0, SH_MINT);
    fb_rect(x + 5, y0, 4, y1 - y0, SH_PALE);
    fb_rect(x + 9, y0, 2, y1 - y0, SH_TEAL);
    fb_rect(x - 1, y0, 14, 3, SH_INK);
    fb_rect(x, y0 + 1, 12, 1, SH_PALE);
    fb_rect(x - 1, y1 - 4, 14, 4, SH_INK);
    fb_rect(x, y1 - 3, 12, 2, SH_PALE);
}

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

/* Strictly clipped 16px-wide rounded GB boulder/sandbag (zero 1px overflow!) */
static void draw_gb_boulder(int x, int y, int w, int h) {
    fb_rect(x + 2, y, w - 4, h, SH_INK);
    fb_rect(x + 1, y + 1, w - 2, h - 2, SH_INK);
    fb_rect(x, y + 2, w, h - 4, SH_INK);
    fb_rect(x + 2, y + 1, w - 4, h - 2, SH_MINT);
    fb_rect(x + 1, y + 2, w - 2, h - 4, SH_MINT);
    fb_rect(x + 3, y + 2, w - 7, 3, SH_PALE);
    fb_rect(x + 2, y + 3, 3, 4, SH_PALE);
    fb_rect(x + 2, y + h - 4, w - 4, 3, SH_TEAL);
    for (int xx = x + 3; xx < x + w - 3; xx += 3) {
        fb_px(xx, y + h - 5, SH_TEAL);
        fb_px(xx + 1, y + h - 6, SH_TEAL);
    }
}

static void draw_brick_upper(int sx, int has_window) {
    fb_rect(sx, 0, 16, 26, SH_INK);
    if (has_window) {
        fb_rect_outline(sx + 1, 2, 14, 22, SH_MINT, SH_INK);
        fb_rect_outline(sx + 3, 4, 10, 18, SH_INK, SH_TEAL);
        for (int wy = 6; wy < 20; wy += 3) fb_rect(sx + 4, wy, 8, 1, SH_MINT);
    } else {
        for (int by = 1; by < 25; by += 5) {
            int st = ((by / 5) & 1) ? 4 : 0;
            fb_rect(sx + 1, by, 14, 4, SH_TEAL);
            fb_rect(sx + 2, by, 5, 1, SH_MINT);
            fb_rect(sx + 9, by, 5, 1, SH_MINT);
            fb_rect(sx + 6 + st, by, 1, 4, SH_INK);
        }
    }
}

static void draw_awning_strip(int sx) {
    fb_rect(sx, 26, 16, 12, SH_INK);
    for (int s = 0; s < 2; s++) {
        int ax = sx + s * 8;
        fb_rect(ax + 1, 27, 6, 9, SH_PALE);
        fb_rect(ax + 4, 27, 3, 9, SH_MINT);
        fb_rect(ax + 6, 28, 1, 8, SH_TEAL);
        fb_rect(ax + 1, 35, 6, 2, SH_TEAL);
    }
}

/* ================= AREA 0: ASHEN SLUMS (COHESIVE 1990 GB DOUBLE DRAGON!) ================= */
static void draw_slums_col(int sx, int col, int sp, int sub) {
    if (sp == SP_C) {
        /* 4-col (64px) Open Alley Skyline + Clipped Boulder Pile! */
        fb_rect(sx, 0, 16, 100, SH_TEAL);
        int bh = (sub == 0) ? 58 : (sub == 1 ? 74 : (sub == 2 ? 46 : 64));
        fb_rect(sx + 1, 100 - bh, 14, bh, SH_INK);
        fb_rect(sx + 2, 100 - bh, 1, bh, SH_TEAL);
        for (int wy = 100 - bh + 5; wy < 92; wy += 5) {
            fb_rect(sx + 4, wy, 3, 2, SH_MINT);
            fb_rect(sx + 9, wy, 3, 2, SH_MINT);
        }
        /* Rounded stacked boulders on cols 0..2, open dark alley exit on col 3 */
        if (sub == 0 || sub == 1) {
            draw_gb_boulder(sx, 50, 16, 17);
            draw_gb_boulder(sx, 66, 16, 17);
            draw_gb_boulder(sx, 82, 16, 18);
        } else if (sub == 2) {
            draw_gb_boulder(sx, 66, 16, 17);
            draw_gb_boulder(sx, 82, 16, 18);
        }
        return;
    }

    if (sp == SP_D) {
        /* 4-col (64px) Industrial Chain-Link Fence Yard + Distant Warehouse */
        fb_rect(sx, 0, 16, 48, SH_TEAL);
        fb_rect(sx, 28, 16, 72, SH_INK);
        fb_rect(sx + 1, 32, 14, 24, SH_TEAL);
        fb_rect(sx + 3, 36, 10, 6, SH_MINT);
        /* Diamond chain-link fence (y=52..100), smashed gap on sub==2 */
        fb_rect(sx, 52, 16, 2, SH_PALE);
        if (sub != 2) {
            for (int fy = 54; fy < 100; fy++) {
                for (int fx = 0; fx < 16; fx++) {
                    if (((fx + fy) % 6 == 0) || ((fx - fy + 60) % 6 == 0)) fb_px(sx + fx, fy, SH_MINT);
                }
            }
        }
        if (sub == 0 || sub == 3) fb_rect(sx + 6, 50, 3, 50, SH_PALE);
        return;
    }

    /* Cohesive Multi-Column Building Facades (SP_A Tenement, SP_B Shopfront, SP_SANCTUARY, SP_BOSS_ARENA) */
    draw_brick_upper(sx, (sp == SP_A && (sub == 1 || sub == 3)) || (sp == SP_B && (sub == 1 || sub == 2)));
    draw_awning_strip(sx);

    if (sp == SP_A) {
        /* 5-col (80px) Double Dragon Tenement: Pillars on ends, Twin Bevelled Doors in center! */
        if (sub == 0 || sub == 4) {
            draw_stipple_wall(sx, 38, 16, 62);
            draw_gb_pillar(sx + 2, 38, 100);
        } else if (sub == 2 || sub == 3) {
            fb_rect(sx, 38, 16, 62, SH_INK);
            fb_rect(sx, 40, 16, 5, SH_MINT);
            fb_rect(sx, 40, 16, 2, SH_PALE);
            fb_rect_outline(sx + 1, 47, 14, 53, SH_TEAL, SH_MINT);
            fb_rect(sx + 3, 49, 10, 49, SH_INK);
            fb_rect(sx + 4, 51, 8, 45, SH_TEAL);
            fb_px(sx + (sub == 2 ? 11 : 4), 74, SH_PALE);
        } else {
            draw_stipple_wall(sx, 38, 16, 62);
            fb_rect_outline(sx + 2, 48, 12, 26, SH_INK, SH_PALE);
            for (int sy = 51; sy < 72; sy += 3) fb_rect(sx + 4, sy, 8, 1, SH_MINT);
        }
    } else if (sp == SP_B) {
        /* 4-col (64px) Street Shopfront with Sign + Shutters + Ribbed Barrels! */
        draw_stipple_wall(sx, 38, 16, 62);
        if (sub == 1 || sub == 2) {
            /* Shop sign marquee anchored to setpiece origin with tight uniform kerning ("DOJO" / "GYM!") */
            fb_rect(sx, 40, 16, 11, SH_INK);
            fb_rect(sx, 41, 16, 9, SH_PALE);
            fb_rect(sx, 42, 16, 7, SH_INK);
            int origin = col - sub;
            int is_dojo = (((origin / 3) + origin) & 1) == 0;
            if (is_dojo) fb_text((sub == 1) ? (sx + 4) : (sx + 1), 43, (sub == 1) ? "DO" : "JO", SH_PALE);
            else         fb_text((sub == 1) ? (sx + 4) : (sx + 1), 43, (sub == 1) ? "GY" : "M!", SH_PALE);
            /* Rolling shop shutter */
            fb_rect_outline(sx, 53, 16, 47, SH_TEAL, SH_INK);
            for (int sy = 56; sy < 98; sy += 4) {
                fb_rect(sx + 1, sy, 14, 1, SH_MINT);
                fb_rect(sx + 1, sy + 2, 14, 1, SH_INK);
            }
        } else if (sub == 3) {
            /* Stacked ribbed steel drums */
            for (int b = 0; b < 2; b++) {
                int by = 60 + b * 20;
                fb_rect_outline(sx + 1, by, 14, 20, SH_MINT, SH_INK);
                fb_rect(sx + 2, by + 1, 4, 18, SH_PALE);
                fb_rect(sx + 11, by + 1, 3, 18, SH_TEAL);
                fb_rect(sx + 1, by + 6, 14, 2, SH_INK);
                fb_rect(sx + 1, by + 13, 14, 2, SH_INK);
            }
        } else {
            draw_gb_pillar(sx + 2, 38, 100);
        }
    } else if (sp == SP_SANCTUARY) {
        fb_rect(sx, 38, 16, 62, SH_INK);
        if (sub == 0 || sub == 2) draw_gb_pillar(sx + 2, 38, 100);
    } else {
        /* Boss Arena Iron Gate Courtyard */
        fb_rect(sx, 38, 16, 62, SH_INK);
        if (sub == 0 || sub == 4) {
            draw_gb_pillar(sx + 2, 38, 100);
        } else {
            fb_rect(sx + 2, 42, 4, 58, SH_MINT);
            fb_rect(sx + 3, 42, 2, 58, SH_PALE);
            fb_rect(sx + 10, 42, 4, 58, SH_MINT);
            fb_rect(sx + 11, 42, 2, 58, SH_PALE);
            fb_rect(sx, 56, 16, 4, SH_TEAL);
            fb_rect(sx, 82, 16, 4, SH_TEAL);
        }
    }
}

/* ================= AREA 1: WEEPING BAMBOO ROAD (SMOOTH MOUNTAINS + TRUE TORII!) ================= */
static void draw_bamboo_col(int sx, int col, int sp, int sub) {
    /* Smooth misty dithered sky + sloped diagonal mountain silhouette (NO bar-graph blocks!) */
    fb_rect(sx, 0, 16, 22, SH_PALE);
    for (int yy = 22; yy < 30; yy++) {
        for (int xx = 0; xx < 16; xx++) {
            fb_px(sx + xx, yy, (((sx + xx) + yy) & 1) ? SH_MINT : SH_PALE);
        }
    }
    fb_rect(sx, 30, 16, 70, SH_TEAL);
    for (int xx = 0; xx < 16; xx++) {
        int wx = col * 16 + xx;
        /* Smooth triangle-wave mountain range */
        int p1 = (wx % 160);
        int h1 = (p1 < 80) ? (p1 / 3) : ((160 - p1) / 3);
        int p2 = ((wx + 64) % 112);
        int h2 = (p2 < 56) ? (p2 / 3) : ((112 - p2) / 3);
        int ridge = 62 - ((h1 > h2) ? h1 : h2);
        fb_rect(sx + xx, ridge, 1, 100 - ridge, SH_INK);
        fb_px(sx + xx, ridge, SH_MINT);
        fb_px(sx + xx, ridge + 1, SH_TEAL);
    }

    if (sp == SP_A) {
        /* 4-col (64px) Dense Bamboo Grove with Sweeping Leaf Canopy */
        int cnt = (sub & 1) ? 2 : 1;
        for (int st = 0; st < cnt; st++) {
            int bx = sx + 3 + st * 8;
            fb_rect(bx, 0, 5, 100, SH_INK);
            fb_rect(bx + 1, 0, 2, 100, SH_MINT);
            fb_rect(bx + 1, 0, 1, 100, SH_PALE);
            for (int ny = 10 + st * 7; ny < 98; ny += 14) {
                fb_rect(bx - 1, ny, 7, 2, SH_INK);
                fb_px(bx + 1, ny + 1, SH_PALE);
            }
        }
        /* Hanging bamboo leaves in upper canopy */
        fb_rect(sx + 1, 6 + (sub * 3), 12, 3, SH_MINT);
        fb_rect(sx + 3, 4 + (sub * 3), 8, 2, SH_PALE);
        fb_rect(sx + 2, 9 + (sub * 3), 10, 2, SH_INK);
    } else if (sp == SP_B) {
        /* True 4-col (64px) Japanese Two-Post Torii Gate! */
        int curve = (sub == 0 || sub == 3) ? -2 : 0;
        /* Overhanging curved kasagi roof lintel across all 4 columns */
        fb_rect(sx, 16 + curve, 16, 7, SH_INK);
        fb_rect(sx, 18 + curve, 16, 3, SH_PALE);
        fb_rect(sx, 21 + curve, 16, 2, SH_MINT);
        /* Lower nuki crossbeam */
        fb_rect(sx, 30, 16, 5, SH_INK);
        fb_rect(sx, 31, 16, 2, SH_MINT);
        /* Central plaque on cols 1..2 */
        if (sub == 1 || sub == 2) fb_rect(sx + (sub == 1 ? 10 : 0), 23, 6, 7, SH_INK);
        /* Tapered lacquered timber posts ONLY on cols 0 & 3! */
        if (sub == 0 || sub == 3) {
            int px = (sub == 0) ? (sx + 4) : (sx + 4);
            fb_rect(px, 23, 8, 77, SH_INK);
            fb_rect(px + 1, 23, 3, 77, SH_TEAL);
            fb_rect(px + 4, 23, 2, 77, SH_MINT);
            fb_rect(px - 1, 93, 10, 7, SH_INK);
            fb_rect(px, 94, 8, 4, SH_PALE);
        }
    } else if (sp == SP_C) {
        /* 5-col (80px) Traditional Wooden Teahouse with Tiled Roof & Shoji Lattice */
        int ry = (sub == 0 || sub == 4) ? 28 : 22;
        fb_rect(sx, ry, 16, 12, SH_INK);
        for (int ty = ry + 2; ty < ry + 10; ty += 3) fb_rect(sx, ty, 16, 1, SH_MINT);
        fb_rect(sx, ry + 10, 16, 2, SH_PALE);
        /* Timber walls + Shoji paper screen lattice */
        fb_rect(sx, 34, 16, 66, SH_TEAL);
        fb_rect(sx, 34, 16, 3, SH_INK);
        if (sub >= 1 && sub <= 3) {
            fb_rect_outline(sx + 1, 44, 14, 48, SH_PALE, SH_INK);
            for (int sy = 52; sy < 90; sy += 8) fb_rect(sx + 2, sy, 12, 1, SH_TEAL);
            fb_rect(sx + 7, 45, 2, 46, SH_INK);
        } else {
            fb_rect(sx + 5, 34, 6, 66, SH_INK);
            fb_rect(sx + 6, 34, 2, 66, SH_MINT);
        }
    } else if (sp == SP_D) {
        /* 4-col (64px) Plastered Feudal Garden Wall with Tiled Coping */
        fb_rect(sx, 54, 16, 46, SH_PALE);
        fb_rect(sx, 52, 16, 5, SH_INK);
        fb_rect(sx, 53, 16, 2, SH_MINT);
        fb_rect(sx, 86, 16, 14, SH_TEAL);
        fb_rect(sx, 86, 16, 2, SH_INK);
        if (sub == 0 || sub == 3) fb_rect(sx + 6, 57, 4, 43, SH_INK);
    } else if (sp == SP_SANCTUARY) {
        if (sub == 0 || sub == 2) {
            fb_rect(sx + 4, 24, 8, 76, SH_INK);
            fb_rect(sx + 5, 24, 3, 76, SH_MINT);
        }
    } else {
        /* Grand Bamboo Temple Boss Hall (tiled roof + shoji lattice bays + lacquered pillars!) */
        int ry = (sub == 0 || sub == 4) ? 20 : 16;
        fb_rect(sx, ry, 16, 12, SH_INK);
        for (int ty = ry + 2; ty < ry + 10; ty += 3) fb_rect(sx, ty, 16, 1, SH_MINT);
        fb_rect(sx, ry + 10, 16, 2, SH_PALE);
        fb_rect(sx, 28, 16, 72, SH_TEAL);
        fb_rect(sx, 28, 16, 3, SH_INK);
        if (sub == 0 || sub == 4) {
            fb_rect(sx + 2, 28, 12, 72, SH_INK);
            fb_rect(sx + 4, 28, 4, 72, SH_MINT);
            fb_rect(sx + 8, 28, 2, 72, SH_PALE);
            fb_rect(sx + 1, 93, 14, 7, SH_INK);
            fb_rect(sx + 2, 94, 12, 4, SH_PALE);
        } else {
            /* Glowing Shoji Temple Lattice Panels + Wood Wainscot */
            fb_rect_outline(sx + 1, 36, 14, 44, SH_PALE, SH_INK);
            for (int sy = 44; sy < 78; sy += 8) fb_rect(sx + 2, sy, 12, 1, SH_TEAL);
            fb_rect(sx + 7, 37, 2, 42, SH_INK);
            fb_rect_outline(sx, 80, 16, 20, SH_MINT, SH_INK);
            fb_rect(sx + 2, 84, 12, 12, SH_TEAL);
        }
    }
}

/* ================= AREA 2: SUNKEN CRYPTS (WIDE GOTHIC VAULTS + REAL CHAINS!) ================= */
static void draw_crypt_col(int sx, int col, int sp, int sub) {
    (void)col;
    fb_rect(sx, 0, 16, 100, SH_INK);
    /* Cracked ashlar ceiling masonry (y=0..20) */
    for (int by = 0; by < 20; by += 7) {
        fb_rect(sx + 1, by + 1, 14, 5, SH_TEAL);
        fb_rect(sx + 2, by + 1, 6, 1, SH_MINT);
        fb_rect(sx + ((by & 1) ? 9 : 4), by, 1, 7, SH_INK);
    }
    fb_rect(sx, 20, 16, 3, SH_MINT);

    if (sp == SP_A) {
        /* 4-col (64px) Wide Gothic Stone Archway! */
        if (sub == 0 || sub == 3) {
            for (int by = 23; by < 100; by += 11) {
                fb_rect_outline(sx, by, 16, 11, SH_TEAL, SH_INK);
                fb_rect(sx + 1, by + 1, 13, 2, SH_MINT);
            }
            draw_gb_pillar(sx + 2, 23, 100);
        } else {
            /* Curved gothic arch intrados */
            int ay = (sub == 1) ? 30 : 30;
            fb_rect(sx, 23, 16, ay - 23, SH_TEAL);
            fb_rect(sx, ay, 16, 3, SH_PALE);
            fb_rect(sx, ay + 3, 16, 2, SH_MINT);
            /* Deep dark crypt interior with faint distant stonework */
            fb_rect(sx + 2, 56, 12, 4, SH_TEAL);
            fb_rect(sx + 4, 78, 8, 4, SH_TEAL);
        }
    } else if (sp == SP_B) {
        /* 4-col (64px) Ossuary Wall with Crisp Skull Niches & Stone Sarcophagus */
        for (int by = 23; by < 100; by += 11) {
            fb_rect_outline(sx, by, 16, 11, SH_TEAL, SH_INK);
        }
        if (sub == 1 || sub == 2) {
            /* Arched skull niche */
            fb_rect(sx + 2, 30, 12, 18, SH_INK);
            fb_rect(sx + 3, 29, 10, 1, SH_MINT);
            /* Crisp pixel skull */
            fb_rect(sx + 5, 34, 6, 5, SH_PALE);
            fb_rect(sx + 4, 35, 8, 3, SH_PALE);
            fb_px(sx + 6, 36, SH_INK); fb_px(sx + 9, 36, SH_INK);
            fb_rect(sx + 6, 40, 4, 2, SH_MINT);
            fb_px(sx + 7, 40, SH_INK); fb_px(sx + 9, 40, SH_INK);
            /* Stone sarcophagus resting at base across cols 1..2 */
            fb_rect_outline(sx, 74, 16, 26, SH_MINT, SH_INK);
            fb_rect(sx, 72, 16, 4, SH_PALE);
            fb_rect(sx + 2, 80, 12, 14, SH_TEAL);
        }
    } else if (sp == SP_C) {
        /* 4-col (64px) Dungeon Iron Cell + Textured Dark Iron Chains (NOT white checkboxes!) */
        fb_rect(sx, 23, 16, 77, SH_INK);
        if (sub == 0 || sub == 3) {
            draw_gb_pillar(sx + 2, 23, 100);
        } else {
            /* Iron prison bars */
            fb_rect(sx + 3, 26, 2, 74, SH_TEAL);
            fb_px(sx + 3, 38, SH_MINT); fb_px(sx + 3, 66, SH_MINT);
            fb_rect(sx + 11, 26, 2, 74, SH_TEAL);
            fb_rect(sx, 48, 16, 3, SH_MINT);
            fb_rect(sx, 76, 16, 3, SH_MINT);
            /* Textured dark iron hanging chain on sub==1 */
            if (sub == 1) {
                for (int cy = 24; cy < 72; cy += 4) {
                    fb_rect(sx + 7, cy, 2, 3, (cy & 4) ? SH_MINT : SH_TEAL);
                    fb_px(sx + 8, cy + 1, SH_PALE);
                }
            }
        }
    } else if (sp == SP_D) {
        /* 3-col (48px) Cracked Masonry Wall */
        for (int by = 23; by < 100; by += 12) {
            fb_rect_outline(sx, by, 16, 12, SH_TEAL, SH_INK);
            fb_rect(sx + 1, by + 1, 13, 2, SH_MINT);
        }
        if (sub == 1) {
            fb_rect(sx + 7, 36, 2, 28, SH_INK);
            fb_rect(sx + 5, 48, 2, 16, SH_INK);
        }
    } else {
        fb_rect(sx, 23, 16, 77, SH_INK);
        if (sub == 0 || (sp == SP_SANCTUARY && sub == 2) || (sp == SP_BOSS_ARENA && sub == 4)) draw_gb_pillar(sx + 2, 23, 100);
        else {
            fb_rect(sx + 4, 28, 2, 72, SH_MINT);
            fb_rect(sx + 10, 28, 2, 72, SH_MINT);
            fb_rect(sx, 54, 16, 3, SH_PALE);
        }
    }
}

/* ================= AREA 3: OBSIDIAN CITADEL (FORTRESS BAYS + BANNERS + SCONCES!) ================= */
static void draw_citadel_col(int sx, int col, int sp, int sub, int frame) {
    /* Stormy sky + Castle Battlements (y=0..22) */
    fb_rect(sx, 0, 16, 22, SH_TEAL);
    if ((col & 1) == 0) {
        fb_rect_outline(sx, 6, 16, 16, SH_INK, SH_MINT);
        fb_rect(sx + 2, 8, 12, 3, SH_PALE);
    } else {
        fb_rect(sx, 14, 16, 8, SH_INK);
        fb_rect(sx, 14, 16, 2, SH_MINT);
    }
    fb_rect(sx, 22, 16, 6, SH_INK);
    fb_rect(sx, 24, 16, 2, SH_PALE);

    fb_rect(sx, 28, 16, 72, SH_INK);
    if (sp == SP_A) {
        /* 5-col (80px) Gothic Lancet Hall: Fluted Columns + Twin Pointed Windows */
        if (sub == 0 || sub == 4) {
            draw_gb_pillar(sx + 2, 28, 100);
        } else if (sub == 1 || sub == 3) {
            /* Pointed gothic lancet window */
            fb_rect(sx + 5, 34, 6, 4, SH_PALE);
            fb_rect_outline(sx + 2, 38, 12, 44, SH_PALE, SH_MINT);
            fb_rect(sx + 7, 36, 2, 46, SH_INK);
            fb_rect(sx + 2, 54, 12, 2, SH_INK);
            fb_rect(sx + 2, 68, 12, 2, SH_INK);
            fb_rect(sx, 84, 16, 16, SH_TEAL);
        } else {
            /* Center stone wall with ornate wrought-iron torch sconce! */
            for (int by = 28; by < 100; by += 12) fb_rect_outline(sx, by, 16, 12, SH_TEAL, SH_INK);
            int fl = ((frame / 8) & 1);
            fb_rect(sx + 6, 64, 4, 10, SH_INK);
            fb_rect(sx + 4, 60, 8, 4, SH_MINT);
            fb_rect(sx + 5, 59, 6, 2, SH_PALE);
            fb_rect(sx + 6 - fl, 52 - fl, 4 + fl * 2, 7 + fl, SH_PALE);
            fb_rect(sx + 7, 55, 2, 4, SH_MINT);
        }
    } else if (sp == SP_B) {
        /* 4-col (64px) Royal War Banner Wall */
        for (int by = 28; by < 100; by += 12) fb_rect_outline(sx, by, 16, 12, SH_TEAL, SH_INK);
        if (sub == 1 || sub == 2) {
            /* Hanging palace tapestry banner */
            fb_rect(sx, 34, 16, 52, SH_INK);
            fb_rect(sx + (sub == 1 ? 2 : 0), 36, 14, 46, SH_MINT);
            fb_rect(sx + (sub == 1 ? 4 : 0), 38, 12, 40, SH_TEAL);
            /* Crest emblem */
            fb_rect(sx + (sub == 1 ? 10 : 0), 48, 6, 12, SH_PALE);
            fb_rect(sx + (sub == 1 ? 12 : 0), 50, 4, 8, SH_INK);
            /* Tattered banner fringe */
            fb_rect(sx + 2, 82, 4, 6, SH_MINT);
            fb_rect(sx + 10, 82, 4, 8, SH_MINT);
        }
    } else if (sp == SP_C || sp == SP_BOSS_ARENA) {
        /* Spiked Wrought-Iron Portcullis Arch */
        if (sub == 0 || (sp == SP_C && sub == 3) || (sp == SP_BOSS_ARENA && sub == 4)) {
            draw_gb_pillar(sx + 2, 28, 100);
        } else {
            fb_rect_outline(sx + 1, 32, 14, 68, SH_INK, SH_PALE);
            for (int gx = sx + 3; gx <= sx + 11; gx += 4) fb_rect(gx, 34, 2, 66, SH_MINT);
            fb_rect(sx + 1, 56, 14, 3, SH_PALE);
            fb_rect(sx + 1, 80, 14, 3, SH_PALE);
        }
    } else {
        /* Battlemented Stone Buttress / Sanctuary */
        for (int by = 28; by < 100; by += 12) fb_rect_outline(sx, by, 16, 12, SH_TEAL, SH_INK);
        if (sub == 0 || sub == 2 || sub == 3) draw_gb_pillar(sx + 2, 28, 100);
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
        uint8_t cell = g->map_chunk[col];
        int sp = CELL_SP(cell);
        int sub = CELL_SUB(cell);
        if (g->area == AREA_SLUMS)       draw_slums_col(sx, col, sp, sub);
        else if (g->area == AREA_BAMBOO) draw_bamboo_col(sx, col, sp, sub);
        else if (g->area == AREA_CRYPT)  draw_crypt_col(sx, col, sp, sub);
        else                             draw_citadel_col(sx, col, sp, sub, g->frame);
    }

    /* Distinct Biome Sidewalks / Curbs (y = 100..113)! */
    if (g->area == AREA_SLUMS) {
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
        fb_rect(0, 100, SCREEN_W, 14, SH_MINT);
        fb_rect(0, 100, SCREEN_W, 2, SH_INK);
        fb_rect(0, 111, SCREEN_W, 3, SH_TEAL);
        fb_rect(0, 113, SCREEN_W, 1, SH_INK);
        for (int tx = -(cam % 24); tx < SCREEN_W + 24; tx += 24) {
            fb_rect_outline(tx + 2, 103, 18, 7, SH_PALE, SH_INK);
            fb_rect(tx + 4, 107, 14, 2, SH_MINT);
        }
    } else if (g->area == AREA_CRYPT) {
        fb_rect(0, 100, SCREEN_W, 14, SH_TEAL);
        fb_rect(0, 100, SCREEN_W, 2, SH_INK);
        fb_rect(0, 112, SCREEN_W, 2, SH_INK);
        for (int tx = -(cam % 32); tx < SCREEN_W + 32; tx += 32) {
            fb_rect_outline(tx, 102, 20, 10, SH_MINT, SH_INK);
            fb_rect(tx + 2, 103, 16, 2, SH_PALE);
            fb_rect(tx + 9, 105, 1, 5, SH_INK);
            fb_rect_outline(tx + 20, 102, 12, 10, SH_INK, SH_TEAL);
            fb_rect(tx + 23, 103, 2, 8, SH_MINT);
            fb_rect(tx + 27, 103, 2, 8, SH_MINT);
        }
    } else {
        /* Varied alternating obsidian & pale marble palace flagstones (32px rhythm!) */
        fb_rect(0, 100, SCREEN_W, 14, SH_INK);
        fb_rect(0, 102, SCREEN_W, 10, SH_TEAL);
        fb_rect(0, 112, SCREEN_W, 2, SH_INK);
        for (int tx = -(cam % 32); tx < SCREEN_W + 32; tx += 32) {
            fb_rect_outline(tx, 102, 18, 10, SH_MINT, SH_INK);
            fb_rect(tx + 2, 103, 14, 2, SH_PALE);
            fb_rect_outline(tx + 18, 102, 14, 10, SH_TEAL, SH_INK);
            fb_rect(tx + 20, 104, 10, 2, SH_MINT);
        }
    }

    /* BRIGHT FLAT #E1F8D0 STREET (y = 114..167) — 100% silhouette pop for combat! */
    fb_rect(0, 114, SCREEN_W, PLAY_H - 114, SH_PALE);
    fb_rect(0, 114, SCREEN_W, 2, SH_MINT);
}
