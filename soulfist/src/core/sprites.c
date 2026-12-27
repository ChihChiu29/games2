#include "soulfist.h"
#include <stdio.h>
#include <string.h>

/* Classic GB progressive blink mask for spawn-in & KO disappear */
static int gb_blink_vis(int timer, int frame, int appearing) {
    if (appearing) {
        if (timer > 16) return ((frame & 3) == 0);
        if (timer > 8)  return ((frame & 1) == 0);
        return ((frame & 3) != 0);
    }
    if (timer > 16) return ((frame & 3) != 0);
    if (timer > 8)  return ((frame & 1) == 0);
    return ((frame & 3) == 0);
}

static void draw_shadow(int cx, int cy, int rx) {
    fb_rect(cx - rx + 2, cy - 1, (rx - 2) * 2, 1, SH_TEAL);
    fb_rect(cx - rx,     cy,     rx * 2,       2, SH_INK);
    fb_rect(cx - rx + 2, cy + 2, (rx - 2) * 2, 1, SH_TEAL);
}

/* Draw 1990 GB chunky outlined limb/block */
static void gb_part(int x, int y, int w, int h, uint8_t fill, uint8_t hi) {
    fb_rect_outline(x, y, w, h, fill, SH_INK);
    if (w > 3 && h > 3 && hi != SH_TRANSP) {
        fb_rect(x + 1, y + 1, w - 2, 1, hi);
    }
}

void draw_shrine(const Game *g, float wx, int discovered) {
    int sx = (int)(wx - g->cam_x);
    if (sx < -24 || sx > SCREEN_W + 24) return;
    int sy = ROAD_TOP + 2;
    draw_shadow(sx, sy + 2, 12);
    /* Stone Soul Brazier pedestal */
    gb_part(sx - 10, sy - 6, 20, 8, SH_MINT, SH_PALE);
    gb_part(sx - 7,  sy - 14, 14, 9, SH_TEAL, SH_MINT);
    gb_part(sx - 11, sy - 18, 22, 5, SH_MINT, SH_PALE);
    /* Flickering GB Shrine flame (low-FPS 5 FPS animation!) */
    int f = (g->frame / 10) & 1;
    if (discovered) {
        fb_rect_outline(sx - 5 - f, sy - 27 - f, 10 + f * 2, 10 + f, SH_PALE, SH_INK);
        fb_rect(sx - 3, sy - 24, 6, 6, SH_MINT);
        fb_rect(sx - 1, sy - 26 - f, 2, 4, SH_PALE);
        if (g->player.x > wx - 36 && g->player.x < wx + 36) {
            fb_rect_outline(sx - 34, sy - 40, 68, 10, SH_INK, SH_PALE);
            fb_text(sx - 30, sy - 37, "J:REST SHRINE", SH_PALE);
        }
    } else {
        fb_rect_outline(sx - 2, sy - 22, 4, 4, SH_TEAL, SH_INK);
        if (g->player.x > wx - 36 && g->player.x < wx + 36) {
            fb_rect_outline(sx - 32, sy - 38, 64, 10, SH_INK, SH_PALE);
            fb_text(sx - 28, sy - 35, "J:LIGHT FIRE", SH_PALE);
        }
    }
}

void draw_lantern(const Game *g) {
    if (!g->lantern_active || g->lantern_area != g->area) return;
    int sx = (int)(g->lantern_x - g->cam_x);
    int sy = (int)g->lantern_y;
    if (sx < -20 || sx > SCREEN_W + 20) return;
    int bob = ((g->frame / 12) & 1) ? -2 : 0;
    draw_shadow(sx, sy, 7);
    fb_rect_outline(sx - 5, sy - 16 + bob, 10, 12, SH_PALE, SH_INK);
    fb_rect(sx - 3, sy - 13 + bob, 6, 6, SH_MINT);
    fb_text(sx - 14, sy - 25 + bob, "SOULS", SH_INK);
}

void draw_drop(const Game *g, const WorldDrop *d) {
    if (!d->active) return;
    if (d->spawn_timer > 0 && !gb_blink_vis(d->spawn_timer, g->frame, 1)) return;
    int sx = (int)(d->x - g->cam_x);
    int sy = (int)(d->y - d->z);
    if (sx < -32 || sx > SCREEN_W + 32) return;
    int bob = ((g->frame / 12) & 1) ? -1 : 0;
    draw_shadow(sx, (int)d->y, 7);

    if (d->kind == DROP_WEAPON) {
        fb_rect_outline(sx - 9, sy - 7 + bob, 18, 6, SH_PALE, SH_INK);
        fb_rect(sx - 7, sy - 5 + bob, 10, 2, SH_TEAL);
    } else if (d->kind == DROP_SKILL) {
        /* Scroll icon */
        fb_rect_outline(sx - 7, sy - 12 + bob, 14, 11, SH_PALE, SH_INK);
        fb_rect(sx - 5, sy - 10 + bob, 10, 2, SH_TEAL);
        fb_rect(sx - 5, sy - 6 + bob, 8, 2, SH_MINT);
    } else if (d->kind == DROP_ARTIFACT) {
        /* Sacred Relic chest/amulet */
        fb_rect_outline(sx - 7, sy - 14 + bob, 14, 13, SH_MINT, SH_INK);
        fb_rect_outline(sx - 3, sy - 11 + bob, 6, 7, SH_PALE, SH_INK);
    }

    /* Show pickup label when Billy is near */
    if (g->player.x > d->x - 32 && g->player.x < d->x + 32 && g->player.y > d->y - 22 && g->player.y < d->y + 22) {
        char buf[28];
        if (d->kind == DROP_WEAPON) {
            snprintf(buf, sizeof(buf), "J:%s %s", MOD_NAMES[d->wpn.mod], WPN_NAMES[d->wpn.wclass]);
        } else if (d->kind == DROP_SKILL) {
            snprintf(buf, sizeof(buf), "J:%s", SKILL_NAMES[d->skill.id]);
        } else {
            snprintf(buf, sizeof(buf), "J:%s", ART_NAMES[d->art_id]);
        }
        int len = (int)strlen(buf);
        int bx = sx - (len * 6) / 2;
        if (bx < 2) bx = 2;
        if (bx + len * 6 > SCREEN_W - 2) bx = SCREEN_W - 2 - len * 6;
        fb_rect_outline(bx - 2, sy - 26, len * 6 + 4, 9, SH_INK, SH_PALE);
        fb_text(bx, sy - 24, buf, SH_PALE);
    }
}

/* Draw held weapon cleanly at fighter's hand */
static void draw_held_weapon(int hx, int hy, int dir, WeaponClass wc, int swinging) {
    if (wc == WPN_NONE) return;
    int len = (wc == WPN_HALBERD || wc == WPN_STAFF) ? 20 :
              (wc == WPN_WHIP) ? (swinging ? 34 : 12) :
              (wc == WPN_SHIELD) ? 8 : 14;
    if (wc == WPN_SHIELD) {
        gb_part(hx + (dir > 0 ? 0 : -8), hy - 6, 8, 14, SH_MINT, SH_PALE);
        return;
    }
    if (wc == WPN_BOMB) {
        fb_rect_outline(hx - 3, hy - 5, 7, 7, SH_TEAL, SH_INK);
        fb_px(hx + dir * 2, hy - 6, SH_PALE);
        return;
    }
    int wx = (dir > 0) ? hx : (hx - len);
    int wy = swinging ? (hy - 2) : (hy - 8);
    int wh = (wc == WPN_HAMMER) ? 6 : 4;
    fb_rect_outline(wx, wy, len, wh, SH_PALE, SH_INK);
    if (wc == WPN_HAMMER) {
        int headx = (dir > 0) ? (wx + len - 6) : wx;
        fb_rect_outline(headx, wy - 3, 7, 10, SH_TEAL, SH_INK);
    }
}

void draw_fighter(const Game *g, const Fighter *f) {
    if (!f->active) return;
    if (f->spawn_timer > 0 && !gb_blink_vis(f->spawn_timer, g->frame, 1)) return;
    if (f->state == ST_DEAD && f->state_timer <= 32 && !gb_blink_vis(f->state_timer, g->frame, 0)) return;
    if (f->invuln > 0 && ((g->frame / 2) & 1) && f->state != ST_PARRY_OK && f->state != ST_SKILL) return;

    int sx = (int)(f->x - g->cam_x);
    int sy = (int)(f->y - f->z);
    if (sx < -48 || sx > SCREEN_W + 48) return;

    const EnemyDef *def = f->is_player ? NULL : (f->is_boss ? &BOSS_DEFS[g->area] : &ENEMY_DEFS[f->def_idx]);
    int chassis = f->is_player ? 0 : def->chassis;
    int big = (chassis == 4);
    int h_extra = big ? 10 : (chassis == 1 || chassis == 3 ? 3 : 0);
    int w_extra = big ? 6  : (chassis == 1 || chassis == 3 ? 3 : 0);
    int dir = f->facing;

    /* Full-size lying-flat knockdown / corpse (same length as standing height!) */
    if (f->state == ST_KNOCKDOWN || f->state == ST_DEAD) {
        int kw = 34 + h_extra;
        int kh = 12 + (big ? 4 : 0);
        draw_shadow(sx, (int)f->y, kw / 2 - 2);
        gb_part(sx - kw / 2, sy - kh, kw - 10, kh, f->is_player ? SH_PALE : SH_MINT, SH_PALE);
        gb_part(sx + (dir > 0 ? (-kw / 2 - 2) : (kw / 2 - 8)), sy - kh - 1, 10, 10, SH_PALE, SH_PALE);
        fb_rect(sx - kw / 2 + 12, sy - kh + 2, 10, kh - 4, SH_TEAL); /* belt/gi */
        return;
    }

    draw_shadow(sx, (int)f->y, big ? 16 : 11);

    /* Deliberate low-FPS 6 FPS walk cycle (authentic 1990 GB Double Dragon!) */
    int walk_frame = (f->state == ST_WALK) ? ((f->anim_timer / 8) & 1) : 0;
    int step = walk_frame ? 3 : -2;

    uint8_t gi_col = f->is_player ? SH_PALE : (chassis == 3 ? SH_TEAL : (chassis == 2 ? SH_MINT : SH_PALE));
    uint8_t trim   = f->is_player ? SH_TEAL : (f->elite ? SH_PALE : SH_INK);
    if (f->state == ST_HURT && (g->frame & 1)) gi_col = SH_PALE;
    if (f->state == ST_WINDUP && ((g->frame / 2) & 1)) {
        /* Crisp 1990 GB telegraph blink! */
        fb_rect_outline(sx - 13 - w_extra / 2, sy - 38 - h_extra, 26 + w_extra, 38 + h_extra, SH_TRANSP, SH_INK);
    }

    /* Legs */
    int leg_h = 12 + h_extra / 2;
    if (f->state == ST_KICK1 || f->state == ST_KICK2 || f->state == ST_AIR_KICK) {
        gb_part(sx - 5, sy - leg_h, 6, leg_h, gi_col, SH_PALE);
        int kx = (dir > 0) ? (sx + 2) : (sx - 18);
        gb_part(kx, sy - 14, 16, 6, gi_col, SH_PALE);
    } else if (f->state == ST_JUMP || f->state == ST_AIR_PUNCH) {
        gb_part(sx - 6, sy - leg_h - 3, 6, 9, gi_col, SH_PALE);
        gb_part(sx + 1, sy - leg_h - 1, 6, 9, gi_col, SH_PALE);
    } else {
        gb_part(sx - 6 + step, sy - leg_h, 6, leg_h, gi_col, SH_PALE);
        gb_part(sx + 1 - step, sy - leg_h, 6, leg_h, gi_col, SH_PALE);
        fb_rect(sx - 6 + step, sy - 3, 6, 3, SH_INK);
        fb_rect(sx + 1 - step, sy - 3, 6, 3, SH_INK);
    }

    /* Torso (high-contrast 1990 GB Double Dragon silhouette) */
    int tw = 14 + w_extra;
    int th = 14 + h_extra / 2;
    int ty = sy - leg_h - th + 2;
    gb_part(sx - tw / 2, ty, tw, th, gi_col, SH_PALE);
    /* Vest/sash detail */
    fb_rect(sx - 3, ty + 2, 6, th - 4, trim);
    fb_rect(sx - tw / 2 + 1, ty + th - 3, tw - 2, 2, SH_INK);

    /* Head + Modular Headgear */
    int hw = 10 + (big ? 2 : 0);
    int hh = 10 + (big ? 2 : 0);
    int hy = ty - hh + 1;
    gb_part(sx - hw / 2, hy, hw, hh, SH_PALE, SH_PALE);
    fb_rect(sx - hw / 2 + 1, hy + 1, hw - 2, 3, SH_INK); /* hair */
    fb_px(sx + dir * 2, hy + 5, SH_INK);
    fb_px(sx + dir * 2, hy + 6, SH_INK);

    if (f->is_player) {
        /* Hero headband with fluttering tail */
        fb_rect(sx - hw / 2, hy + 3, hw, 2, SH_TEAL);
        fb_rect(sx - dir * (hw / 2 + 3), hy + 3 + walk_frame, 4, 2, SH_INK);
    } else {
        uint8_t hg = def->headgear;
        if (hg == 1) fb_rect(sx - hw / 2, hy + 3, hw, 2, SH_TEAL);
        else if (hg == 2) { /* Ronin Straw Hat! */
            fb_rect_outline(sx - hw, hy - 2, hw * 2, 4, SH_MINT, SH_INK);
            fb_rect(sx - hw / 2, hy - 4, hw, 2, SH_INK);
        } else if (hg == 3) { /* Armored Helm */
            fb_rect_outline(sx - hw / 2 - 1, hy - 1, hw + 2, 5, SH_TEAL, SH_INK);
        } else if (hg == 4) { /* Assassin Hood */
            fb_rect_outline(sx - hw / 2 - 1, hy - 1, hw + 2, 6, SH_INK, SH_INK);
        } else if (hg == 5) { /* Boss Crown */
            fb_rect_outline(sx - hw / 2, hy - 4, hw, 5, SH_PALE, SH_INK);
        }
    }

    /* Arms, Block/Parry Guard, Attacks & Held Weapon */
    int ay = ty + 3;
    WeaponClass wc = WPN_NONE;
    if (f->is_player && g->eq_wpn >= 0 && g->eq_wpn < g->bag_count) wc = (WeaponClass)g->bag[g->eq_wpn].wclass;
    else if (!f->is_player) wc = (WeaponClass)f->held_wpn.wclass;

    int punching = (f->state == ST_PUNCH1 || f->state == ST_PUNCH2 || f->state == ST_PUNCH3 ||
                    f->state == ST_AIR_PUNCH || f->state == ST_SKILL || f->state == ST_CHARGE || f->state == ST_SLAM);
    if (f->state == ST_BLOCK || f->state == ST_PARRY_OK) {
        /* Guard pose: arms crossed in front + crisp parry glint */
        gb_part(sx + (dir > 0 ? 4 : -10), ay - 2, 6, 12, SH_PALE, SH_PALE);
        if (f->parry_window > 0 || f->state == ST_PARRY_OK) {
            fb_rect_outline(sx + dir * 10 - 2, ay - 4, 5, 16, SH_PALE, SH_INK);
        }
        draw_held_weapon(sx + dir * 7, ay + 4, dir, wc, 0);
    } else if (punching) {
        int reach = (f->state == ST_SKILL || f->state == ST_CHARGE) ? 16 : 12;
        int fx = (dir > 0) ? (sx + 4) : (sx - 4 - reach);
        gb_part(fx, ay, reach, 5, SH_PALE, SH_PALE);
        draw_held_weapon(dir > 0 ? (sx + 4 + reach - 2) : (sx - 4 - reach + 2), ay + 2, dir, wc, 1);
    } else {
        gb_part(sx + (dir > 0 ? 4 : -9), ay + 1, 5, 8, SH_PALE, SH_PALE);
        draw_held_weapon(sx + dir * 7, ay + 3, dir, wc, 0);
    }

    /* Stunned / Poise-Broken stars above head! */
    if (f->state == ST_STUNNED) {
        int ox = ((g->frame / 6) & 1) ? 4 : -4;
        fb_text(sx - 12 + ox, hy - 9, "*STUN*", SH_INK);
    }

    /* Enemy mini HP + Poise bar above head */
    if (!f->is_player && !f->is_boss && (f->elite || f->hp < f->max_hp)) {
        int bw = 20;
        int bx = sx - bw / 2;
        int by = hy - 7;
        int fill = (f->hp * (bw - 2)) / (f->max_hp > 0 ? f->max_hp : 1);
        fb_rect_outline(bx, by, bw, 4, SH_PALE, SH_INK);
        if (fill > 0) fb_rect(bx + 1, by + 1, fill, 2, SH_INK);
    }
}

void draw_projectile(const Game *g, const Projectile *pr) {
    if (!pr->active) return;
    int sx = (int)(pr->x - g->cam_x);
    int sy = (int)(pr->y - pr->z);
    if (sx < -24 || sx > SCREEN_W + 24) return;
    if (pr->kind == 1) {
        draw_shadow(sx, (int)pr->y, 5);
        fb_rect_outline(sx - 4, sy - 6, 8, 7, SH_TEAL, SH_INK);
        fb_px(sx + 3, sy - 7, (g->frame & 2) ? SH_PALE : SH_INK);
    } else if (pr->kind == 3) {
        /* Ground shockwave crest */
        fb_rect_outline(sx - 8, sy - 10, 16, 10, SH_MINT, SH_INK);
        fb_rect(sx - 5, sy - 8, 10, 4, SH_PALE);
    } else {
        /* Crescent Chi Wave! */
        int dir = (pr->vx >= 0) ? 1 : -1;
        fb_rect_outline(sx - 4, sy - 16, 8, 16, SH_PALE, SH_INK);
        fb_rect(sx - 4 - dir * 3, sy - 14, 4, 12, SH_MINT);
        fb_rect(sx - 2, sy - 12, 4, 8, SH_PALE);
    }
}

/* EXACT 1990 Game Boy Double Dragon Chunky Black BOTTOM HUD (y = 168..199)! */
void draw_bottom_hud(const Game *g) {
    fb_rect(0, HUD_Y, SCREEN_W, HUD_H, SH_INK);
    fb_rect(0, HUD_Y, SCREEN_W, 1, SH_TEAL);

    /* Left: Big "1P" + Vertical Tick-Mark HP Pips (just like the reference screenshot!) */
    fb_text(6, HUD_Y + 5, "1P", SH_PALE);
    int max_pips = 16;
    int filled = (g->player.hp * max_pips + g->player.max_hp - 1) / (g->player.max_hp > 0 ? g->player.max_hp : 1);
    if (g->player.hp <= 0) filled = 0;
    if (filled > max_pips) filled = max_pips;
    for (int i = 0; i < max_pips; i++) {
        int px = 24 + i * 5;
        fb_rect(px, HUD_Y + 4, 3, 9, (i < filled) ? SH_PALE : SH_TEAL);
        if (i < filled) fb_rect(px + 2, HUD_Y + 4, 1, 9, SH_MINT);
    }

    /* Souls & Level right below HP pips */
    char buf[40];
    snprintf(buf, sizeof(buf), "LV%02d  SOULS:%05d", g->level, g->souls);
    fb_text(6, HUD_Y + 17, buf, SH_PALE);

    /* Chi / Stamina mini-bar */
    int chi_w = 50;
    int chi_f = (g->player.chi * (chi_w - 2)) / (g->player.max_chi > 0 ? g->player.max_chi : 1);
    fb_text(112, HUD_Y + 5, "CHI", SH_MINT);
    fb_rect_outline(132, HUD_Y + 5, chi_w, 6, SH_INK, SH_MINT);
    if (chi_f > 0) fb_rect(133, HUD_Y + 6, chi_f, 4, SH_PALE);

    /* Equipped Weapon + BotW Durability bar */
    if (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count) {
        const WeaponItem *w = &g->bag[g->eq_wpn];
        snprintf(buf, sizeof(buf), "%s %s %d/%d", MOD_NAMES[w->mod], WPN_NAMES[w->wclass], w->dur, w->max_dur);
        fb_text(112, HUD_Y + 17, buf, SH_PALE);
    } else {
        fb_text(112, HUD_Y + 17, "WPN:BARE FISTS", SH_MINT);
    }

    /* Right: Area name & Control reminder */
    fb_text(230, HUD_Y + 5, AREA_NAMES[g->area], SH_PALE);
    fb_text(230, HUD_Y + 14, "J:PNCH I:KICK", SH_MINT);
    fb_text(230, HUD_Y + 22, "K:JMP  L:BLCK", SH_MINT);

    /* Top Boss HP + Poise Bar during Boss Fight */
    for (int i = 0; i < MAX_ENEMIES; i++) {
        const Fighter *be = &g->enemies[i];
        if (be->active && be->is_boss && be->state != ST_DEAD) {
            fb_box(50, 4, 220, 18, SH_INK);
            fb_text(58, 9, BOSS_DEFS[g->area].name, SH_PALE);
            int bw = 114;
            int bf = (be->hp * (bw - 2)) / (be->max_hp > 0 ? be->max_hp : 1);
            fb_rect_outline(148, 8, bw, 8, SH_TEAL, SH_PALE);
            if (bf > 0) fb_rect(149, 9, bf, 6, SH_PALE);
            break;
        }
    }

    /* Top toast banner */
    if (g->banner_timer > 0) {
        int len = (int)strlen(g->banner_text);
        int bw = len * 6 + 14;
        if (bw > SCREEN_W - 8) bw = SCREEN_W - 8;
        int bx = (SCREEN_W - bw) / 2;
        int by = g->in_boss_fight ? 25 : 6;
        fb_box(bx, by, bw, 15, SH_INK);
        fb_text(bx + 7, by + 5, g->banner_text, SH_PALE);
    }
}

void draw_title_screen(const Game *g) {
    fb_clear(SH_INK);
    fb_box(10, 8, SCREEN_W - 20, SCREEN_H - 16, SH_TEAL);
    fb_box(28, 20, SCREEN_W - 56, 46, SH_INK);
    fb_text_center(29, "SOUL FIST", SH_PALE);
    fb_text_center(41, "GB DOUBLE DRAGON X SOULSLIKE", SH_MINT);
    fb_text_center(52, "V0.1  SEEDED WORLD EDITION", SH_PALE);

    fb_box(24, 74, SCREEN_W - 48, 76, SH_INK);
    fb_text(36, 82,  "WASD:MOVE   J:PUNCH   I:KICK", SH_PALE);
    fb_text(36, 92,  "K:JUMP      L:BLOCK / PARRY!", SH_PALE);
    fb_text(36, 102, "Q/E:SWAP WEAPON (10-SLOT BAG)", SH_MINT);
    fb_text(36, 114, "6 COMBO SKILL SLOTS (NO SHORTCUT):", SH_PALE);
    fb_text(36, 124, "<>+J  DN+UP+J  DN+FWD+J  (ARM)", SH_MINT);
    fb_text(36, 134, "<>+I  DN+UP+I  DN+FWD+I  (LEG)", SH_MINT);

    if (((g->frame / 18) & 1) == 0) {
        fb_text_center(162, "PRESS J OR ENTER TO BEGIN!", SH_PALE);
    }
}

void draw_shrine_menu(const Game *g) {
    fb_box(20, 12, SCREEN_W - 40, 146, SH_INK);
    fb_text_center(19, "-- SOUL SHRINE --", SH_PALE);
    static const char *TABS[5] = { "LEVEL", "WARP", "BAG", "SKILLS", "BOSS" };
    for (int t = 0; t < 5; t++) {
        int tx = 30 + t * 52;
        if (t == g->menu_tab) fb_rect(tx - 2, 29, 46, 9, SH_PALE);
        fb_text(tx, 31, TABS[t], (t == g->menu_tab) ? SH_INK : SH_MINT);
    }
    fb_rect(26, 40, SCREEN_W - 52, 1, SH_MINT);

    char buf[48];
    int cost = 100 + g->level * 65;
    if (g->menu_tab == 0) {
        snprintf(buf, sizeof(buf), "SOULS:%d   COST:%d", g->souls, cost);
        fb_text(34, 46, buf, SH_PALE);
        const char *anames[5] = { "VIGOR (HP)", "STRENGTH (ARM)", "AGILITY (LEG)", "GUARD (PARRY)", "SPIRIT (CHI)" };
        int avals[5] = { g->attr_vig, g->attr_str, g->attr_agi, g->attr_grd, g->attr_spi };
        for (int i = 0; i < 5; i++) {
            snprintf(buf, sizeof(buf), "%c %-15s : %2d", (g->menu_cursor == i) ? '>' : ' ', anames[i], avals[i]);
            fb_text(34, 60 + i * 13, buf, (g->menu_cursor == i) ? SH_PALE : SH_MINT);
        }
        fb_text(34, 134, "J:LEVEL UP   A/D:TAB   ESC:EXIT", SH_MINT);
    } else if (g->menu_tab == 1) {
        fb_text(34, 46, "WARP TO OVERWORLD / AREA:", SH_PALE);
        for (int a = 0; a < NUM_AREAS; a++) {
            snprintf(buf, sizeof(buf), "%c %s %s", (g->menu_cursor == a) ? '>' : ' ',
                     AREA_NAMES[a], g->boss_defeated[a] ? "[CLEAR]" : "");
            fb_text(34, 62 + a * 14, buf, (g->menu_cursor == a) ? SH_PALE : SH_MINT);
        }
        fb_text(34, 134, "J:WARP HERE   A/D:TAB   ESC:EXIT", SH_MINT);
    } else if (g->menu_tab == 2) {
        snprintf(buf, sizeof(buf), "10-WEAPON BAG (%d/10)  J:EQUIP", g->bag_count);
        fb_text(34, 46, buf, SH_PALE);
        for (int i = 0; i < g->bag_count && i < 6; i++) {
            const WeaponItem *w = &g->bag[i];
            snprintf(buf, sizeof(buf), "%c %s %s (%d/%d)%s",
                     (g->menu_cursor == i) ? '>' : ' ', MOD_NAMES[w->mod], WPN_NAMES[w->wclass],
                     w->dur, w->max_dur, (g->eq_wpn == i) ? "*" : "");
            fb_text(34, 58 + i * 12, buf, (g->menu_cursor == i) ? SH_PALE : SH_MINT);
        }
        if (g->bag_count == 0) fb_text(34, 66, "(FARM ENEMIES FOR WEAPONS!)", SH_MINT);
    } else if (g->menu_tab == 3) {
        fb_text(34, 46, "6 COMBO SKILL SLOTS:", SH_PALE);
        static const char *SN[6] = { "<>+J:", "DU+J:", "DF+J:", "<>+I:", "DU+I:", "DF+I:" };
        for (int i = 0; i < 6; i++) {
            snprintf(buf, sizeof(buf), "%s %s %s", SN[i], MOD_NAMES[g->skills[i].mod], SKILL_NAMES[g->skills[i].id]);
            fb_text(34, 58 + i * 12, buf, (g->skills[i].id != SK_NONE) ? SH_PALE : SH_TEAL);
        }
    } else {
        snprintf(buf, sizeof(buf), "AREA BOSS: %s", BOSS_DEFS[g->area].name);
        fb_text(34, 52, buf, SH_PALE);
        if (g->boss_defeated[g->area]) {
            fb_text(34, 72, "> J: REMATCH BOSS (FARM LOOT!)", SH_PALE);
            fb_text(34, 88, "BOSS DEATHS NEVER DROP SOULS!", SH_MINT);
        } else {
            fb_text(34, 72, "DEFEAT AREA BOSS FIRST TO", SH_MINT);
            fb_text(34, 84, "UNLOCK SHRINE REMATCH!", SH_MINT);
        }
    }
}

void draw_overworld_screen(const Game *g) {
    fb_clear(SH_INK);
    fb_box(16, 12, SCREEN_W - 32, SCREEN_H - 24, SH_TEAL);
    fb_text_center(22, "-- OVERWORLD MAP --", SH_PALE);
    for (int a = 0; a < NUM_AREAS; a++) {
        char buf[44];
        snprintf(buf, sizeof(buf), "%c %d. %-14s %s",
                 (g->menu_cursor == a) ? '>' : ' ', a + 1, AREA_NAMES[a],
                 g->boss_defeated[a] ? "[BOSS KO]" : "[ACTIVE]");
        fb_box(34, 42 + a * 28, SCREEN_W - 68, 22, (g->menu_cursor == a) ? SH_INK : SH_TEAL);
        fb_text(44, 50 + a * 28, buf, SH_PALE);
    }
    fb_text_center(166, "W/S:SELECT   J:TRAVEL", SH_PALE);
}

void draw_pause_menu(const Game *g) {
    fb_box(76, 48, SCREEN_W - 152, 68, SH_INK);
    fb_text_center(58, "-- PAUSED --", SH_PALE);
    fb_text(98, 76, g->menu_cursor == 0 ? "> RESUME" : "  RESUME", g->menu_cursor == 0 ? SH_PALE : SH_MINT);
    fb_text(98, 90, g->menu_cursor == 1 ? "> RETURN TO TITLE" : "  RETURN TO TITLE", g->menu_cursor == 1 ? SH_PALE : SH_MINT);
}

void draw_game_over_screen(const Game *g) {
    (void)g;
    fb_box(42, 48, SCREEN_W - 84, 70, SH_INK);
    fb_text_center(62, "YOU DIED", SH_PALE);
    fb_text_center(80, g->in_boss_fight ? "SOULS KEPT SAFE (BOSS FIGHT)!" : "SOUL LANTERN LEFT BEHIND!", SH_MINT);
    fb_text_center(98, "PRESS J OR ENTER TO RISE", SH_PALE);
}
