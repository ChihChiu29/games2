#include "game.h"
#include <stdio.h>
#include <string.h>
#include <math.h>

static void draw_box(int x, int y, int w, int h, uint8_t fg, uint8_t bg)
{
    int i, j;
    for (j = y; j < y + h; j++) {
        for (i = x; i < x + w; i++) {
            char ch = ' ';
            if (j == y || j == y + h - 1) ch = '-';
            if (i == x || i == x + w - 1) ch = '|';
            if ((i == x || i == x + w - 1) && (j == y || j == y + h - 1)) ch = '+';
            platform_put(i, j, ch, fg, bg);
        }
    }
}

static void draw_bar(int x, int y, int w, float frac, uint8_t fill_col, uint8_t empty_col)
{
    int filled = (int)(frac * (float)w + 0.5f);
    if (filled < 0) filled = 0;
    if (filled > w) filled = w;
    int i;
    for (i = 0; i < w; i++) {
        platform_put(x + i, y, (i < filled) ? '=' : '-', (i < filled) ? fill_col : empty_col, COL_BLACK);
    }
}

static void render_title(void)
{
    platform_clear(COL_LIGHT_GRAY, COL_BLACK);
    draw_box(3, 4, 74, 42, COL_RED, COL_BLACK);

    platform_puts(6,  7, " _____ __   __ ____  _____ __     __ ___ __     __ ___  ____  ____  ", COL_LIGHT_RED, COL_BLACK);
    platform_puts(6,  8, "|_   _|\\ \\ / /|  _ \\| ____|\\ \\   / /|_ _|\\ \\   / // _ \\|  _ \\/ ___| ", COL_LIGHT_RED, COL_BLACK);
    platform_puts(6,  9, "  | |   \\ V / | |_) |  _|   \\ \\ / /  | |  \\ \\ / /| | | | |_) \\___ \\ ", COL_YELLOW, COL_BLACK);
    platform_puts(6, 10, "  | |    | |  |  __/| |___   \\ V /   | |   \\ V / | |_| |  _ < ___) |", COL_YELLOW, COL_BLACK);
    platform_puts(6, 11, "  |_|    |_|  |_|   |_____|   \\_/   |___|   \\_/   \\___/|_| \\_\\____/ ", COL_WHITE, COL_BLACK);
    platform_puts(23, 13, "=== TYPEVIVORS: SHINOBI EDITION ===", COL_LIGHT_CYAN, COL_BLACK);

    platform_puts(12, 17, "STARTER SHINOBI: ITACHI UCHIHA (CENTER DEFENSE)", COL_LIGHT_RED, COL_BLACK);
    platform_puts(14, 19, "Main (Auto): Shuriken Mastery (*)", COL_WHITE, COL_BLACK);
    platform_puts(14, 20, "Skill 1:     Crow Shield        (\"crow\" - stacks!)", COL_LIGHT_CYAN, COL_BLACK);
    platform_puts(14, 21, "Skill 2:     Fireball Jutsu     (\"fireball\")", COL_LIGHT_RED, COL_BLACK);
    platform_puts(14, 22, "Skill 3:     Amaterasu          (\"amaterasu\")", COL_LIGHT_MAGENTA, COL_BLACK);

    platform_puts(12, 25, "CONTROLS (100% KEYBOARD TYPING):", COL_YELLOW, COL_BLACK);
    platform_puts(14, 27, "Type Letters + Enter     : Cast Jutsu (Enter always clears!)", COL_LIGHT_GRAY, COL_BLACK);
    platform_puts(14, 28, "Keys 1 - 0               : Swap Typing Buffers (pre-weave!)", COL_LIGHT_GRAY, COL_BLACK);
    platform_puts(14, 29, "Backspace / Esc          : Edit / Clear current buffer", COL_LIGHT_GRAY, COL_BLACK);
    platform_puts(14, 30, "Stronger Jutsus          : Longer phrases & epic sentences!", COL_LIGHT_CYAN, COL_BLACK);

    platform_puts(12, 33, "NATURE TRANSFORMATION REACTIONS:", COL_LIGHT_CYAN, COL_BLACK);
    platform_puts(14, 35, "Fire + Wind  -> FIRESTORM   |  Water + Volt  -> CONDUCT", COL_LIGHT_GREEN, COL_BLACK);
    platform_puts(14, 36, "Water + Wind -> FREEZE      |  Ice + Earth   -> SHATTER", COL_LIGHT_CYAN, COL_BLACK);
    platform_puts(14, 37, "Fire + Earth -> LAVA BLAST", COL_LIGHT_RED, COL_BLACK);

    platform_puts(20, 41, ">>> Press ENTER, SPACE, or CLICK to Start <<<", COL_YELLOW, COL_BLACK);
    platform_puts(30, 43, "(Press ESC to Quit)", COL_DARK_GRAY, COL_BLACK);
}

static void render_arena(const Game *g)
{
    uint8_t border_col = COL_DARK_GRAY;
    if (g->screen_flash_t > 0.0f) border_col = g->screen_flash_col;

    draw_box(0, 0, ARENA_W + 2, ARENA_H + 2, border_col, COL_BLACK);

    /* Subtle floor grid markers */
    int x, y;
    for (y = 3; y < ARENA_H; y += 6) {
        for (x = 4; x < ARENA_W; x += 8) {
            platform_put(ARENA_X + x, ARENA_Y + y, '.', COL_DARK_GRAY, COL_BLACK);
        }
    }

    int i;

    /* Allies (Shadow Clones & Crow Decoys) */
    for (i = 0; i < MAX_CLONES; i++) {
        if (!g->allies[i].active) continue;
        int ax = ARENA_X + (int)(g->allies[i].x + 0.5f);
        int ay = ARENA_Y + (int)(g->allies[i].y + 0.5f);
        if (ax < ARENA_X || ax >= ARENA_X + ARENA_W || ay < ARENA_Y || ay >= ARENA_Y + ARENA_H) continue;
        platform_put(ax, ay, g->allies[i].glyph, g->allies[i].color, COL_BLACK);
    }

    /* Enemies */
    for (i = 0; i < MAX_ENEMIES; i++) {
        const Enemy *e = &g->enemies[i];
        if (!e->active) continue;
        int ex = ARENA_X + (int)(e->x + 0.5f);
        int ey = ARENA_Y + (int)(e->y + 0.5f);
        if (ex < ARENA_X || ex >= ARENA_X + ARENA_W || ey < ARENA_Y || ey >= ARENA_Y + ARENA_H) continue;
        uint8_t fg = e->color;
        uint8_t bg = COL_BLACK;
        if (e->hit_flash_t > 0.0f) {
            fg = COL_WHITE;
        } else if (e->amaterasu_t > 0.0f) {
            fg = COL_LIGHT_MAGENTA;
            bg = COL_RED;
        } else if (e->ice_t > 0.0f) {
            fg = COL_BLACK;
            bg = COL_LIGHT_CYAN;
        } else if (e->fire_t > 0.0f) {
            fg = COL_LIGHT_RED;
        } else if (e->water_t > 0.0f) {
            fg = COL_LIGHT_BLUE;
        } else if (e->lightning_t > 0.0f) {
            fg = COL_YELLOW;
        }
        platform_put(ex, ey, e->glyph, fg, bg);
    }

    /* Projectiles */
    for (i = 0; i < MAX_PROJECTILES; i++) {
        if (!g->projs[i].active) continue;
        int px = ARENA_X + (int)(g->projs[i].x + 0.5f);
        int py = ARENA_Y + (int)(g->projs[i].y + 0.5f);
        if (px < ARENA_X || px >= ARENA_X + ARENA_W || py < ARENA_Y || py >= ARENA_Y + ARENA_H) continue;
        platform_put(px, py, g->projs[i].glyph, g->projs[i].color, COL_BLACK);
    }

    /* Visual FX */
    for (i = 0; i < MAX_FX; i++) {
        if (!g->fx[i].active) continue;
        int fx = ARENA_X + (int)(g->fx[i].x + 0.5f);
        int fy = ARENA_Y + (int)(g->fx[i].y + 0.5f);
        if (fx >= ARENA_X && fx < ARENA_X + ARENA_W && fy >= ARENA_Y && fy < ARENA_Y + ARENA_H) {
            platform_put(fx, fy, g->fx[i].glyph, g->fx[i].color, COL_BLACK);
        }
    }

    /* Player (@) - Itachi Uchiha (bright cyan/magenta shield aura when Crow Sub is banked!) */
    {
        int px = ARENA_X + (int)(g->px + 0.5f);
        int py = ARENA_Y + (int)(g->py + 0.5f);
        bool crow_shielded = false;
        for (i = 0; i < g->owned_count; i++) {
            if (g->owned[i].kind == JUTSU_ITACHI_CROW && g->owned[i].charges > 0) {
                crow_shielded = true;
                break;
            }
        }
        uint8_t pfg = COL_WHITE;
        uint8_t pbg = COL_RED;
        if (g->invuln_t > 0.0f) {
            pfg = COL_YELLOW;
            pbg = COL_MAGENTA;
        } else if (crow_shielded) {
            pfg = COL_BLACK;
            pbg = COL_LIGHT_CYAN;
        }
        platform_put(px, py, '@', pfg, pbg);
    }

    /* Floating combat / reaction text */
    for (i = 0; i < MAX_FLOATS; i++) {
        if (!g->floats[i].active) continue;
        int fx = ARENA_X + (int)(g->floats[i].x) - (int)strlen(g->floats[i].text) / 2;
        int fy = ARENA_Y + (int)(g->floats[i].y);
        if (fy >= ARENA_Y && fy < ARENA_Y + ARENA_H) {
            if (fx < ARENA_X) fx = ARENA_X;
            if (fx + (int)strlen(g->floats[i].text) >= ARENA_X + ARENA_W) {
                fx = ARENA_X + ARENA_W - (int)strlen(g->floats[i].text);
            }
            platform_puts(fx, fy, g->floats[i].text, g->floats[i].color, COL_BLACK);
        }
    }
}

static void render_sidebar(const Game *g)
{
    char line[40];
    int sx = SIDEBAR_X;
    int mins = (int)g->elapsed / 60;
    int secs = (int)g->elapsed % 60;

    platform_puts(sx, 0, " ITACHI UCHIHA ", COL_WHITE, COL_RED);
    snprintf(line, sizeof(line), " %02d:%02d W%d", mins, secs, g->wave);
    platform_puts(sx + 16, 0, line, COL_YELLOW, COL_BLACK);

    /* HP */
    snprintf(line, sizeof(line), "HP %3.0f/%3.0f", g->hp, g->max_hp);
    platform_puts(sx + 1, 2, line, COL_LIGHT_RED, COL_BLACK);
    draw_bar(sx + 13, 2, 14, g->hp / (g->max_hp > 0 ? g->max_hp : 1.0f), COL_LIGHT_RED, COL_DARK_GRAY);

    /* XP & Level */
    snprintf(line, sizeof(line), "LV %-2d  K:%-3d", g->level, g->kills);
    platform_puts(sx + 1, 3, line, COL_LIGHT_GREEN, COL_BLACK);
    draw_bar(sx + 13, 3, 14, (float)g->xp / (float)(g->xp_next > 0 ? g->xp_next : 1), COL_LIGHT_GREEN, COL_DARK_GRAY);

    snprintf(line, sizeof(line), "Shuriken: %dx  React: %d", g->shuriken_count, g->reactions_triggered);
    platform_puts(sx + 1, 4, line, COL_LIGHT_GRAY, COL_BLACK);

    platform_puts(sx, 5, "----------------------------", COL_DARK_GRAY, COL_BLACK);
    snprintf(line, sizeof(line), " JUTSU ARSENAL (%d/%d)", g->owned_count, MAX_OWNED_JUTSU);
    platform_puts(sx, 6, line, COL_LIGHT_CYAN, COL_BLACK);

    /* List owned jutsus with live prefix matching against active buffer */
    const char *active_txt = g->buffers[g->active_buffer];
    int active_len = g->buffer_len[g->active_buffer];

    /* Build display order: float exact & prefix matches to the top while typing! */
    int order[MAX_OWNED_JUTSU];
    int ocount = 0;
    int i;
    if (active_len > 0) {
        for (i = 0; i < g->owned_count; i++) {
            if (strncmp(g->owned[i].trigger, active_txt, (size_t)active_len) == 0) {
                order[ocount++] = i;
            }
        }
        for (i = 0; i < g->owned_count; i++) {
            if (strncmp(g->owned[i].trigger, active_txt, (size_t)active_len) != 0) {
                order[ocount++] = i;
            }
        }
    } else {
        for (i = 0; i < g->owned_count; i++) order[ocount++] = i;
    }

    int start_idx = (active_len > 0) ? 0 : g->sidebar_scroll;
    if (start_idx < 0) start_idx = 0;
    if (start_idx >= ocount) start_idx = 0;

    int row = 7;
    int oi;
    int shown = 0;
    for (oi = start_idx; oi < ocount; oi++) {
        const OwnedJutsu *j = &g->owned[order[oi]];
        uint8_t ecol = elem_color(j->element);
        int tlen = (int)strlen(j->trigger);
        int max_line = SIDEBAR_W - 3; /* 25 chars per line */
        int needed_rows = (tlen > max_line) ? 3 : 2;
        bool has_more_after = (oi + 1 < ocount);
        int max_row = has_more_after ? 44 : 45; /* Reserve row 45 for '+N more' if clipped */
        if (row + needed_rows - 1 > max_row) {
            break;
        }

        /* Status string */
        char st[12];
        if (j->kind == JUTSU_ITACHI_CROW) {
            snprintf(st, sizeof(st), "S:%d/%d", j->charges, j->max_charges);
        } else if (j->arch == ARCH_CHARGE) {
            snprintf(st, sizeof(st), "C:%d/%d", j->charges, j->max_charges);
        } else if (j->arch == ARCH_OVERDRIVE) {
            if (j->buff_timer > 0.0f) snprintf(st, sizeof(st), "%.1fs!", j->buff_timer);
            else snprintf(st, sizeof(st), "BUFF");
        } else if (j->arch == ARCH_STACKING) {
            snprintf(st, sizeof(st), "S:%d/%d", j->stacks, j->max_stacks);
        } else if (j->arch == ARCH_NUKE) {
            snprintf(st, sizeof(st), "NUKE");
        } else {
            if (j->cooldown > 0.0f) snprintf(st, sizeof(st), "%.1fs", j->cooldown);
            else snprintf(st, sizeof(st), "RDY");
        }

        /* Line 1: Name + Lv + Status */
        uint8_t name_col = ecol;
        if (j->kind == JUTSU_ITACHI_CROW && j->charges > 0) name_col = COL_LIGHT_CYAN;
        snprintf(line, sizeof(line), "%-15.15s L%d %6s", j->name, j->level, st);
        platform_puts(sx + 1, row, line, name_col, COL_BLACK);
        row++;

        /* Line 2 (and Line 3 if long sentence!): Trigger with live prefix highlight */
        bool prefix_match = (active_len > 0 && strncmp(j->trigger, active_txt, (size_t)active_len) == 0);
        bool exact_match  = (active_len > 0 && strcmp(j->trigger, active_txt) == 0);

        int c;
        platform_put(sx + 1, row, '>', exact_match ? COL_LIGHT_GREEN : (prefix_match ? COL_YELLOW : COL_DARK_GRAY), COL_BLACK);
        for (c = 0; c < tlen && c < max_line; c++) {
            uint8_t cfg = COL_LIGHT_GRAY;
            uint8_t cbg = COL_BLACK;
            if (exact_match) {
                cfg = COL_BLACK;
                cbg = COL_LIGHT_GREEN;
            } else if (prefix_match && c < active_len) {
                cfg = COL_YELLOW;
            }
            platform_put(sx + 3 + c, row, j->trigger[c], cfg, cbg);
        }
        row++;
        if (tlen > max_line) {
            for (c = max_line; c < tlen && (c - max_line) < max_line; c++) {
                uint8_t cfg = COL_LIGHT_GRAY;
                uint8_t cbg = COL_BLACK;
                if (exact_match) {
                    cfg = COL_BLACK;
                    cbg = COL_LIGHT_GREEN;
                } else if (prefix_match && c < active_len) {
                    cfg = COL_YELLOW;
                }
                platform_put(sx + 3 + (c - max_line), row, j->trigger[c], cfg, cbg);
            }
            row++;
        }
        shown++;
    }
    if (start_idx + shown < ocount) {
        int hidden = ocount - (start_idx + shown);
        snprintf(line, sizeof(line), "+%d more (Up/Dn or type)", hidden);
        platform_puts(sx + 1, 45, line, COL_DARK_GRAY, COL_BLACK);
    }
}

static void render_typing_bar(const Game *g)
{
    int x;
    for (x = 0; x < SCREEN_W; x++) {
        platform_put(x, TYPING_Y, '=', COL_DARK_GRAY, COL_BLACK);
    }

    if (g->feedback_t > 0.0f) {
        platform_puts(2, TYPING_Y, g->feedback_msg, g->feedback_col, COL_BLACK);
    }

    /* Row 47: Buffer slots [1] [2] ... [0] */
    platform_puts(1, TYPING_Y + 1, "BUFFERS:", COL_LIGHT_CYAN, COL_BLACK);
    int bx = 10;
    int i;
    for (i = 0; i < MAX_BUFFERS; i++) {
        char keych = (i == 9) ? '0' : (char)('1' + i);
        char tag[6];
        bool unlocked = (i < g->unlocked_buffers);
        bool active = (i == g->active_buffer);
        bool has_txt = (g->buffer_len[i] > 0);

        if (unlocked) {
            snprintf(tag, sizeof(tag), "[%c%c]", keych, has_txt ? '*' : ' ');
            uint8_t fg = active ? COL_BLACK : (has_txt ? COL_YELLOW : COL_LIGHT_GRAY);
            uint8_t bg = active ? COL_LIGHT_CYAN : COL_BLACK;
            platform_puts(bx, TYPING_Y + 1, tag, fg, bg);
        } else {
            snprintf(tag, sizeof(tag), "[%c-]", keych);
            platform_puts(bx, TYPING_Y + 1, tag, COL_DARK_GRAY, COL_BLACK);
        }
        bx += 5;
    }
    platform_puts(61, TYPING_Y + 1, "Center Defense!", COL_DARK_GRAY, COL_BLACK);

    /* Row 48: Active typing input (wide enough for 45+ char epic sentences) */
    char prompt_hdr[16];
    char akey = (g->active_buffer == 9) ? '0' : (char)('1' + g->active_buffer);
    snprintf(prompt_hdr, sizeof(prompt_hdr), " SEAL[%c] > ", akey);
    platform_puts(1, TYPING_Y + 2, prompt_hdr, COL_BLACK, COL_YELLOW);

    platform_put(12, TYPING_Y + 2, ' ', COL_WHITE, COL_BLUE);
    const char *txt = g->buffers[g->active_buffer];
    platform_puts(13, TYPING_Y + 2, txt, COL_WHITE, COL_BLUE);
    int cx = 13 + g->buffer_len[g->active_buffer];
    if (cx < 66) {
        platform_put(cx, TYPING_Y + 2, '_', COL_YELLOW, COL_BLUE);
        for (x = cx + 1; x < 66; x++) {
            platform_put(x, TYPING_Y + 2, ' ', COL_WHITE, COL_BLUE);
        }
    }
    platform_puts(67, TYPING_Y + 2, "Ent:Go/Clr", COL_LIGHT_GRAY, COL_BLACK);

    /* Row 49: Quick Elemental Reaction cheat-sheet */
    platform_puts(1, TYPING_Y + 3,
        "Fire+Wind:Storm | Watr+Volt:Conduct | Watr+Wind:Freeze | Ice+Erth:Shatter",
        COL_DARK_GRAY, COL_BLACK);
}

static void render_levelup(const Game *g)
{
    draw_box(8, 10, 64, 27, COL_YELLOW, COL_BLUE);
    platform_puts(24, 11, "=== LEVEL UP! CHOOSE UPGRADE ===", COL_YELLOW, COL_BLUE);
    platform_puts(20, 12, "(Press 1, 2, or 3  -  or Click a Card)", COL_LIGHT_CYAN, COL_BLUE);

    int i;
    for (i = 0; i < g->draft_count; i++) {
        int cy = 14 + i * 7;
        const DraftChoice *c = &g->draft[i];
        draw_box(11, cy, 58, 6, COL_WHITE, COL_BLACK);

        char hdr[56];
        snprintf(hdr, sizeof(hdr), "[%d] %.49s", i + 1, c->title);
        uint8_t tcol = (c->type == DRAFT_NEW_JUTSU) ? elem_color(c->jutsu.element) : COL_LIGHT_GREEN;
        platform_puts(13, cy + 1, hdr, tcol, COL_BLACK);

        char dline[54];
        snprintf(dline, sizeof(dline), "%.52s", c->desc);
        platform_puts(15, cy + 2, dline, COL_YELLOW, COL_BLACK);

        if (c->type == DRAFT_NEW_JUTSU) {
            char eline[54];
            snprintf(eline, sizeof(eline), "%.52s", c->jutsu.effect);
            platform_puts(15, cy + 3, eline, COL_LIGHT_CYAN, COL_BLACK);
            char stats[54];
            snprintf(stats, sizeof(stats), "DMG: %.0f  RNG: %.0f  Type: %s",
                     c->jutsu.damage, c->jutsu.range, arch_short(c->jutsu.arch));
            platform_puts(15, cy + 4, stats, COL_LIGHT_GRAY, COL_BLACK);
        } else if (c->type == DRAFT_UPGRADE_JUTSU &&
                   c->owned_index >= 0 && c->owned_index < g->owned_count) {
            char tline[54];
            snprintf(tline, sizeof(tline), "Trigger: \"%.41s\"", g->owned[c->owned_index].trigger);
            platform_puts(15, cy + 3, tline, COL_LIGHT_CYAN, COL_BLACK);
        }
    }
}

static void render_gameover(const Game *g)
{
    char line[64];
    draw_box(16, 14, 48, 20, COL_LIGHT_RED, COL_BLACK);
    platform_puts(31, 16, "=== DEFEATED ===", COL_LIGHT_RED, COL_BLACK);

    snprintf(line, sizeof(line), "Time Survived : %02d:%02d", (int)g->elapsed / 60, (int)g->elapsed % 60);
    platform_puts(24, 19, line, COL_WHITE, COL_BLACK);
    snprintf(line, sizeof(line), "Level Reached : %d  (Wave %d)", g->level, g->wave);
    platform_puts(24, 20, line, COL_LIGHT_GREEN, COL_BLACK);
    snprintf(line, sizeof(line), "Enemies Slain : %d", g->kills);
    platform_puts(24, 21, line, COL_YELLOW, COL_BLACK);
    snprintf(line, sizeof(line), "Jutsus Cast   : %d  (Owned: %d)", g->jutsus_cast, g->owned_count);
    platform_puts(24, 22, line, COL_LIGHT_CYAN, COL_BLACK);
    snprintf(line, sizeof(line), "Reactions     : %d", g->reactions_triggered);
    platform_puts(24, 23, line, COL_LIGHT_MAGENTA, COL_BLACK);

    platform_puts(22, 27, "Press ENTER / R / CLICK to Retry", COL_YELLOW, COL_BLACK);
    platform_puts(28, 29, "Press ESC / Q to Quit", COL_DARK_GRAY, COL_BLACK);
}

void game_render(const Game *g)
{
    if (g->state == STATE_TITLE) {
        render_title();
        platform_present();
        return;
    }

    platform_clear(COL_LIGHT_GRAY, COL_BLACK);
    render_arena(g);
    render_sidebar(g);
    render_typing_bar(g);

    if (g->state == STATE_LEVELUP) {
        render_levelup(g);
    } else if (g->state == STATE_GAMEOVER) {
        render_gameover(g);
    }

    platform_present();
}
