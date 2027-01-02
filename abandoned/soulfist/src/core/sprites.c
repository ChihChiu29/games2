#include "soulfist.h"
#include "assets_data.h"
#include <stdio.h>
#include <string.h>
#include <math.h>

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

static SpriteId wpn_sprite_id(WeaponClass wc) {
    if ((unsigned)wc >= WPN_CLASS_COUNT || wc == WPN_NONE) return SPR_WPN_DAO;
    return (SpriteId)WEAPON_SPR_META[wc].pose_sid[WPOSE_HOLD];
}

/* Pixel-verified Hand Socket lookup for EVERY character sprite pose (facing == +1, relative to sx, draw_y).
 * Guarantees weapons lock to the character's fist on IDLE, WALK, JUMP, PUNCH, HURT, and enemy poses! */
static void get_hand_socket(SpriteId sid, int *out_x, int *out_y) {
    switch (sid) {
        case SPR_HERO_IDLE:     *out_x = 10; *out_y = 15; break;
        case SPR_HERO_WALK:     *out_x =  9; *out_y = 23; break;
        case SPR_HERO_PUNCH:    *out_x = 17; *out_y = 15; break;
        case SPR_HERO_UPPERCUT: *out_x = 11; *out_y =  9; break;
        case SPR_HERO_BLITZ:    *out_x = 17; *out_y = 16; break;
        case SPR_HERO_HURT:     *out_x = 13; *out_y = 18; break;
        case SPR_RONIN_IDLE:    *out_x = 11; *out_y = 16; break;
        case SPR_RONIN_WALK:    *out_x = 11; *out_y = 16; break;
        case SPR_RONIN_WINDUP:  *out_x = -6; *out_y = 15; break;
        case SPR_RONIN_ATK:     *out_x = 15; *out_y = 15; break;
        case SPR_RONIN_HURT_HI: *out_x =  7; *out_y = 16; break;
        case SPR_RONIN_HURT_LO: *out_x = 10; *out_y = 20; break;
        case SPR_WILLIAMS_IDLE: *out_x =  7; *out_y = 19; break;
        case SPR_WILLIAMS_ATK:  *out_x = 15; *out_y = 16; break;
        case SPR_ROPER_IDLE:    *out_x =  8; *out_y = 20; break;
        case SPR_ROPER_ATK:     *out_x = 16; *out_y = 17; break;
        case SPR_LINDA_IDLE:    *out_x =  6; *out_y = 18; break;
        case SPR_LINDA_ATK:     *out_x = 14; *out_y = 16; break;
        case SPR_ABOBO_IDLE:    *out_x = 11; *out_y = 23; break;
        case SPR_ABOBO_ATK:     *out_x = 14; *out_y = 14; break;
        default:                *out_x =  8; *out_y = 18; break;
    }
}

/* Render enemy weapon layered before (want_front=0) or after (want_front=1) enemy sprite */
static void draw_enemy_weapon(const Game *g, const Fighter *f, WeaponClass wc,
                              SpriteId body_sid, int sx, int draw_y, int flip_x, int want_front) {
    if ((unsigned)wc >= WPN_CLASS_COUNT || wc == WPN_NONE) return;
    const WeaponSpriteMeta *wm = &WEAPON_SPR_META[wc];
    WpnPose wpose = WPOSE_HOLD;
    int zord = 1;
    int windup_glint = 0;

    if (wc == WPN_ODACHI) {
        if (f->state == ST_WINDUP) {
            wpose = WPOSE_WINDUP; zord = 0;
            if (f->state_timer <= 4) windup_glint = 1;
        } else if (f->state == ST_PUNCH1 || f->state == ST_CHARGE || f->state == ST_SLAM) {
            wpose = WPOSE_STRIKE_H; zord = 1;
        } else {
            wpose = WPOSE_HOLD;
            zord = (body_sid == SPR_RONIN_HURT_HI || body_sid == SPR_RONIN_HURT_LO) ? 1 : 0;
        }
    } else {
        if (f->state == ST_WINDUP) {
            zord = (wm->flags & WPN_FLAG_WRIST_GEAR) ? 1 : 0;
            if (f->state_timer <= 4) windup_glint = 1;
        }
    }
    if (zord != want_front) return;

    int hand_x = 8, hand_y = 18;
    if (wc == WPN_ODACHI && wpose == WPOSE_WINDUP) { hand_x = -6; hand_y = 15; }
    else if (wc == WPN_ODACHI && wpose == WPOSE_STRIKE_H) { hand_x = 15; hand_y = 15; }
    else get_hand_socket(body_sid, &hand_x, &hand_y);

    SpriteId wsid = (SpriteId)wm->pose_sid[wpose];
    const SpriteDef *wsp = &ASSET_SPRITES[wsid];
    int gx = wm->grip_x[wpose];
    int gy = wm->grip_y[wpose];
    int wx = flip_x ? (sx - hand_x - (wsp->w - 1 - gx)) : (sx + hand_x - gx);
    int wy = draw_y + hand_y - gy;
    fb_blit_sprite(wx, wy, wsp->px, wsp->w, wsp->h, flip_x, windup_glint ? 2 : 0, NULL);

    uint8_t mod = f->held_wpn.mod;
    if (mod == MOD_THUNDER && ((g->frame / 3) & 1)) {
        int tx = flip_x ? (wx + (wsp->w - 1 - wm->tip_x[wpose])) : (wx + wm->tip_x[wpose]);
        int ty = wy + wm->tip_y[wpose];
        fb_rect(tx - 2, ty - 2, 2, 1, SH_PALE);
        fb_rect(tx, ty - 1, 2, 1, SH_INK);
    } else if (mod == MOD_BLAZING && ((g->frame / 4) & 1)) {
        int tx = flip_x ? (wx + (wsp->w - 1 - wm->tip_x[wpose])) : (wx + wm->tip_x[wpose]);
        int ty = wy + wm->tip_y[wpose] - ((g->frame / 2) % 4);
        fb_rect(tx, ty, 2, 2, SH_PALE);
    }
}

/* Draw high-contrast 4-shade motion smears, diegetic mod VFX, swap glint, poise aura, and orbiting rings */
static void draw_hero_weapon_vfx(const Game *g, const Fighter *f, WeaponClass wc,
                                 int draw_x, int draw_y, int sx, int sy,
                                 BodyPoseId pose, WeaponCarryMode carry,
                                 int8_t hy_nudge, uint8_t flip_visual,
                                 const AttackStep *st, int elapsed, int s, int a) {
    const PoseDef *pd = &POSE_DEFS[pose];
    const PoseSocket *sk = &pd->carry[carry];
    int eff_flip = (f->facing < 0) ^ (flip_visual ? 1 : 0);
    int body_w = ASSET_SPRITES[pd->body_sid].w;
    int world_hx = eff_flip ? (draw_x + (body_w - 1 - sk->hx)) : (draw_x + sk->hx);
    int world_hy = draw_y + sk->hy + hy_nudge;

    if (f->poise_aura_timer > 0 && ((g->frame / 2) & 1)) {
        fb_rect(sx - 15, sy - 34, 2, 30, SH_PALE);
        fb_rect(sx + 13, sy - 34, 2, 30, SH_PALE);
        fb_rect(sx - 13, sy - 36, 26, 2, SH_MINT);
    }

    if (f->orbit_rings_timer > 0) {
        const SpriteDef *csp = &ASSET_SPRITES[SPR_WPN_CHAKRAM];
        for (int r = 0; r < 2; r++) {
            float ang = (float)g->frame * 0.28f + (r ? 3.14159f : 0.0f);
            int rx = sx + (int)(cosf(ang) * 34.0f) - csp->w / 2;
            int ry = sy - 16 + (int)(sinf(ang) * 10.0f) - csp->h / 2;
            fb_blit_sprite(rx, ry, csp->px, csp->w, csp->h, (g->frame & 2) != 0, (g->frame & 1), NULL);
        }
    }

    if (wc != WPN_NONE && !f->wpn_in_flight) {
        const WeaponSpriteMeta *wm = &WEAPON_SPR_META[wc];
        uint8_t wpose = sk->wpose;
        if (carry == CARRY_TRAIL && pose != POSE_DOWN) wpose = wm->trail_wpose;
        SpriteId wsid = (SpriteId)wm->pose_sid[wpose];
        const SpriteDef *wsp = &ASSET_SPRITES[wsid];
        int wx = eff_flip ? (world_hx - (wsp->w - 1 - wm->grip_x[wpose])) : (world_hx - wm->grip_x[wpose]);
        int wy = world_hy - wm->grip_y[wpose];
        int tx = eff_flip ? (wx + (wsp->w - 1 - wm->tip_x[wpose])) : (wx + wm->tip_x[wpose]);
        int ty = wy + wm->tip_y[wpose];

        if (f->wpn_swap_timer >= 20) {
            fb_rect(world_hx - 5, world_hy, 11, 1, SH_PALE);
            fb_rect(world_hx, world_hy - 5, 1, 11, SH_PALE);
        }

        if (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count) {
            const WeaponItem *wi = &g->bag[g->eq_wpn];
            uint8_t mod = wi->mod;
            if (mod == MOD_THUNDER && ((g->frame / 3) & 1)) {
                fb_rect(tx - 2, ty - 2, 2, 1, SH_PALE);
                fb_rect(tx, ty - 1, 2, 1, SH_INK);
                fb_rect(tx + 1, ty, 2, 1, SH_PALE);
            } else if (mod == MOD_BLAZING && ((g->frame / 4) & 1)) {
                int fy = ty - ((g->frame / 2) % 5);
                fb_rect(tx - 1, fy, 3, 2, SH_INK);
                fb_rect(tx, fy, 1, 1, SH_PALE);
            } else if (mod == MOD_VENOM && ((g->frame / 5) & 1)) {
                int vy = ty + ((g->frame / 2) % 5);
                fb_rect(tx, vy, 1, 2, SH_TEAL);
            }
            if (wi->dur == 1 && ((g->frame / 2) & 1)) {
                fb_rect(tx - 1, ty - 1, 3, 3, SH_PALE);
            } else if (wi->dur <= 3 && ((g->frame % 12) < 2)) {
                fb_rect(tx - 1, ty, 2, 2, SH_PALE);
            }
        }
    }

    if (!st) return;
    int in_active = (elapsed >= s && elapsed < s + a);
    int fading = (elapsed >= s + a && elapsed < s + a + 2);
    if (!in_active && !fading) return;

    int flip_x = (f->facing < 0);
    int reach = (int)st->reach_x;
    if (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count && g->bag[g->eq_wpn].mod == MOD_GIANT) {
        reach = (reach * 135) / 100;
    }

    if (st->swing_shape == SWING_WHIP_LASH) {
        int segs = 10;
        int span = reach - 14;
        if (span < 10) span = 10;
        for (int seg = 0; seg < segs; seg++) {
            int lx = world_hx + f->facing * ((seg * span) / segs);
            int ly = world_hy + (((seg + g->frame) & 1) ? -1 : 1);
            fb_rect(lx, ly, (span / segs) + 1, 2, (seg & 1) ? SH_INK : SH_TEAL);
        }
        int tipx = sx + f->facing * (reach - 2);
        fb_rect(tipx - 2, world_hy - 2, 5, 5, SH_INK);
        fb_rect(tipx - 1, world_hy - 1, 3, 3, SH_PALE);
    } else if (st->swing_shape == SWING_SLAM_AOE) {
        int ax = sx + f->facing * 18;
        if (!fading) {
            fb_rect_outline(ax - reach / 2, sy - 5, reach, 9, SH_TRANSP, SH_INK);
            fb_rect_outline(ax - reach / 3, sy - 3, (reach * 2) / 3, 5, SH_TRANSP, SH_PALE);
            fb_rect(ax - 2, sy - 32, 4, 24, SH_INK);
            fb_rect(ax - 1, sy - 30, 2, 20, SH_PALE);
        } else {
            fb_rect_outline(ax - reach / 2 - 4, sy - 4, reach + 8, 7, SH_TRANSP, SH_TEAL);
        }
    } else if (st->swing_shape == SWING_SPIN_360) {
        int rad = reach;
        if (!fading) {
            fb_rect(sx - rad, sy - 19, rad * 2, 3, SH_INK);
            fb_rect(sx - rad + 4, sy - 18, rad * 2 - 8, 1, SH_PALE);
            fb_rect(sx - rad + 2, sy - 15, rad * 2 - 4, 2, SH_TEAL);
        } else {
            fb_rect(sx - rad + 6, sy - 17, rad * 2 - 12, 2, SH_MINT);
        }
    } else if (st->swing_shape == SWING_THRUST) {
        int len = reach - 6;
        if (len < 16) len = 16;
        int sx0 = flip_x ? (sx - reach) : (sx + 6);
        int sy0 = (st->behavior == WBEH_UNSHEATHE) ? (sy - 19) : (sy - 18 + hy_nudge);
        if (!fading) {
            fb_rect(sx0, sy0 - 2, len - 4, 1, SH_TEAL);
            fb_rect(sx0, sy0, len, 2, SH_INK);
            fb_rect(sx0 + (flip_x ? 2 : 4), sy0, len - 6, 1, SH_PALE);
            fb_rect(sx0, sy0 + 3, len - 4, 1, SH_TEAL);
        } else {
            fb_rect(sx0 + (flip_x ? 6 : 0), sy0, len - 8, 1, SH_MINT);
        }
    } else if (st->swing_shape == SWING_SLASH_V) {
        int ax = sx + f->facing * (reach > 24 ? 24 : 16);
        if (!fading) {
            fb_rect(ax - 3, sy - 38, 6, 30, SH_INK);
            fb_rect(ax - 1, sy - 36, 2, 26, SH_PALE);
            fb_rect(ax - f->facing * 5, sy - 34, 4, 24, SH_TEAL);
            if (st->hit_weight >= HIT_WEIGHT_KNOCKDOWN) {
                fb_rect_outline(ax - 16, sy - 4, 32, 7, SH_TRANSP, SH_INK);
                fb_rect_outline(ax - 10, sy - 2, 20, 3, SH_TRANSP, SH_TEAL);
            }
        } else {
            fb_rect(ax - f->facing * 2, sy - 30, 3, 22, SH_TEAL);
            fb_rect(ax - f->facing * 5, sy - 26, 2, 16, SH_MINT);
        }
    } else if (st->swing_shape == SWING_BASH) {
        int bx = sx + f->facing * 16;
        if (!fading) {
            fb_rect(bx - 1, sy - 26, 3, 18, SH_INK);
            fb_rect(bx + f->facing * 2, sy - 24, 2, 14, SH_PALE);
            fb_rect(bx + f->facing * 4, sy - 22, 2, 12, SH_TEAL);
        } else {
            fb_rect(bx + f->facing * 3, sy - 20, 2, 10, SH_MINT);
        }
    } else {
        /* SWING_SLASH_H */
        int len = reach - 4;
        if (len < 16) len = 16;
        int sx0 = flip_x ? (sx - len - 4) : (sx + 6);
        int sy0 = (hy_nudge > 0) ? (sy - 24) : (sy - 20);
        if (!fading) {
            fb_rect(sx0, sy0, len, 2, SH_INK);
            fb_rect(sx0 + 2, sy0 + 2, len - 4, 2, SH_PALE);
            fb_rect(sx0 + 1, sy0 + 4, len - 2, 2, SH_INK);
            fb_rect(sx0 + (flip_x ? 6 : 0), sy0 + 6, len - 8, 2, SH_TEAL);
        } else {
            fb_rect(sx0 + (flip_x ? 8 : 0), sy0 + 1, len - 10, 2, SH_TEAL);
            fb_rect(sx0 + (flip_x ? 12 : 0), sy0 + 4, len - 14, 1, SH_MINT);
        }
    }
}

void draw_shrine(const Game *g, float wx, int discovered) {
    int sx = (int)(wx - g->cam_x);
    if (sx < -36 || sx > SCREEN_W + 36) return;
    int sy = SHRINE_Y; /* Freestanding Soul Bonfire right in the middle of the street lane! */

    /* Enemies nearby darken/extinguish the bonfire (no shaded zone, no interaction prompt) */
    int blocked = 0;
    for (int s = 0; s < SHRIN_PER_AREA; s++) {
        if (fabsf(g->shrine_x[s] - wx) < 4.0f) { blocked = game_shrine_blocked(g, s); break; }
    }

    /* Grounded octagonal stone hearth ring (darkened when enemies are near!) */
    fb_rect_outline(sx - 20, sy - 4, 40, 10, blocked ? SH_TEAL : SH_MINT, SH_INK);
    fb_rect_outline(sx - 15, sy - 2, 30, 6, blocked ? SH_INK : SH_TEAL, SH_INK);
    if (!blocked) fb_rect(sx - 10, sy, 20, 2, SH_PALE);
    fb_rect(sx - 18, sy - 2, 2, 2, blocked ? SH_TEAL : SH_PALE);
    fb_rect(sx + 16, sy - 2, 2, 2, blocked ? SH_TEAL : SH_PALE);
    fb_rect(sx - 18, sy + 2, 2, 2, SH_TEAL);
    fb_rect(sx + 16, sy + 2, 2, 2, SH_TEAL);

    const SpriteDef *base = &ASSET_SPRITES[SPR_SHRINE_BASE];
    draw_shadow(sx, sy + 2, 13);
    /* Darken brazier when enemies are nearby using a dark-ash remap */
    static const uint8_t DARK_REMAP[5] = { 0, SH_INK, SH_INK, SH_TEAL, SH_TEAL };
    fb_blit_sprite(sx - base->w / 2, sy - base->h + 2, base->px, base->w, base->h, 0, 0, blocked ? DARK_REMAP : NULL);

    /* Coiled Soul Sword rising out of the bonfire brazier */
    fb_rect(sx - 2, sy - base->h - 15, 4, 16, SH_INK);
    fb_rect(sx - 1, sy - base->h - 14, 2, 14, blocked ? SH_TEAL : SH_PALE);
    fb_rect(sx - 5, sy - base->h - 11, 10, 4, SH_INK);
    fb_rect(sx - 4, sy - base->h - 10, 8, 2, blocked ? SH_TEAL : SH_MINT);

    /* Flame & embers only burn when safe (darkened/extinguished when enemies are nearby!) */
    if (!blocked) {
        if (discovered) {
            const SpriteDef *fl = &ASSET_SPRITES[((g->frame / 8) & 1) ? SPR_SHRINE_FLAME1 : SPR_SHRINE_FLAME0];
            fb_blit_sprite(sx - fl->w / 2, sy - base->h - fl->h + 4, fl->px, fl->w, fl->h, 0, 0, NULL);
            for (int e = 0; e < 3; e++) {
                int t = (g->frame + e * 11) % 28;
                int ex = sx + ((e == 0) ? -5 : (e == 1 ? 4 : 0)) + (((t / 6) & 1) ? 1 : -1);
                int ey = sy - base->h - 8 - t;
                if (ey > 8) fb_rect(ex, ey, 2, 2, (t < 14) ? SH_INK : SH_TEAL);
            }
        } else if (((g->frame / 14) & 1) == 0) {
            fb_rect_outline(sx - 3, sy - base->h - 3, 6, 5, SH_PALE, SH_INK);
        }
    }

    /* Interaction prompt & landmark tag hidden when darkened so bonfire feels non-existent in combat */
    if (!blocked) {
        float dist = g->player.x - wx;
        if (dist < 0) dist = -dist;
        float dy = g->player.y - (float)SHRINE_Y;
        if (dy < 0) dy = -dy;
        if (!g->in_boss_fight && dist < 34.0f && dy < 22.0f) {
            const char *msg = discovered ? "J:REST BONFIRE" : "J:LIGHT BONFIRE";
            int lw = (int)strlen(msg) * 6;
            int bx = sx - lw / 2 - 4;
            if (bx < 2) bx = 2;
            if (bx + lw + 8 > SCREEN_W - 2) bx = SCREEN_W - 2 - (lw + 8);
            fb_rect_outline(bx, sy - 46, lw + 8, 11, SH_INK, SH_PALE);
            fb_text(bx + 4, sy - 43, msg, SH_PALE);
        } else if (!g->in_boss_fight && dist < 160.0f) {
            const char *tag = discovered ? "BONFIRE" : "UNLIT FIRE";
            int lw = (int)strlen(tag) * 6;
            int bx = sx - lw / 2 - 3;
            if (bx >= 2 && bx + lw + 6 <= SCREEN_W - 2) {
                fb_rect_outline(bx, sy - 45, lw + 6, 9, SH_INK, SH_MINT);
                fb_text(bx + 3, sy - 43, tag, SH_PALE);
            }
        }
    }
}

void draw_lantern(const Game *g) {
    if (!g->lantern_active || g->lantern_area != g->area) return;
    int sx = (int)(g->lantern_x - g->cam_x);
    int sy = (int)g->lantern_y;
    if (sx < -20 || sx > SCREEN_W + 20) return;
    int bob = ((g->frame / 12) & 1) ? -2 : 0;
    const SpriteDef *sp = &ASSET_SPRITES[SPR_LANTERN];
    draw_shadow(sx, sy, 7);
    fb_blit_sprite(sx - sp->w / 2, sy - sp->h - 4 + bob, sp->px, sp->w, sp->h, 0, 0, NULL);
    fb_text_outline(sx - 14, sy - sp->h - 13 + bob, "SOULS", SH_PALE, SH_INK);
}

void draw_drop(const Game *g, const WorldDrop *d) {
    if (!d->active) return;
    if (d->spawn_timer > 0 && !gb_blink_vis(d->spawn_timer, g->frame, 1)) return;
    int sx = (int)(d->x - g->cam_x);
    int sy = (int)(d->y - d->z);
    if (sx < -32 || sx > SCREEN_W + 32) return;
    int bob = ((g->frame / 12) & 1) ? -1 : 0;
    draw_shadow(sx, (int)d->y, 7);

    SpriteId sid = SPR_DROP_SCROLL;
    if (d->kind == DROP_WEAPON)        sid = wpn_sprite_id((WeaponClass)d->wpn.wclass);
    else if (d->kind == DROP_SKILL)    sid = SPR_DROP_SCROLL;
    else if (d->kind == DROP_ARTIFACT) sid = SPR_DROP_RELIC;

    const SpriteDef *sp = &ASSET_SPRITES[sid];
    fb_blit_sprite(sx - sp->w / 2, sy - sp->h + 1 + bob, sp->px, sp->w, sp->h, 0, 0, NULL);

    if (g->player.x > d->x - 28 && g->player.x < d->x + 28 && g->player.y > d->y - 20 && g->player.y < d->y + 20) {
        char buf[30];
        if (d->kind == DROP_WEAPON) {
            snprintf(buf, sizeof(buf), "J:%s %s", MOD_NAMES[d->wpn.mod], WPN_NAMES[d->wpn.wclass]);
        } else if (d->kind == DROP_SKILL) {
            snprintf(buf, sizeof(buf), "J:%s", SKILL_NAMES[d->skill.id]);
        } else {
            snprintf(buf, sizeof(buf), "J:%s", ART_NAMES[d->art_id]);
        }
        int len = (int)strlen(buf);
        int bx = sx - (len * 6) / 2;
        if (bx < 4) bx = 4;
        if (bx + len * 6 > SCREEN_W - 4) bx = SCREEN_W - 4 - len * 6;
        fb_rect_outline(bx - 3, sy - sp->h - 14, len * 6 + 6, 10, SH_INK, SH_PALE);
        fb_text(bx, sy - sp->h - 11, buf, SH_PALE);
    }
}

/* Shade remaps for distinct enemy classes, elites, and bosses in 4-shade GB palette
 * High-contrast dark remaps ensure Elites & Bosses POP cleanly against the #E1F8D0 street! */
static const uint8_t REMAP_NORMAL[5] = { 0, SH_INK, SH_TEAL, SH_MINT, SH_PALE };
static const uint8_t REMAP_DARK[5]   = { 0, SH_INK, SH_INK,  SH_TEAL, SH_MINT };
static const uint8_t REMAP_ELITE[5]  = { 0, SH_INK, SH_INK,  SH_MINT, SH_PALE };
static const uint8_t REMAP_BOSS[5]   = { 0, SH_INK, SH_INK,  SH_TEAL, SH_PALE };

static int hero_base_pose(const Fighter *f, BodyPoseId *out_pose, WeaponCarryMode *out_carry) {
    switch (f->state) {
        case ST_IDLE:
            *out_pose = POSE_IDLE; *out_carry = CARRY_LEAD_SWING; return 1;
        case ST_WALK:
            *out_pose = ((f->anim_timer / 10) & 1) ? POSE_WALK : POSE_IDLE;
            *out_carry = CARRY_LEAD_SWING;
            return 1;
        case ST_JUMP:
            *out_pose = POSE_WALK; *out_carry = CARRY_LEAD_SWING; return 1;
        case ST_HURT:
        case ST_STUNNED:
            *out_pose = POSE_HURT; *out_carry = CARRY_LEAD_SWING; return 1;
        case ST_KNOCKDOWN:
        case ST_DEAD:
            *out_pose = POSE_DOWN; *out_carry = CARRY_BACK_TUCK; return 1;
        case ST_KICK2:
            *out_pose = POSE_KICK; *out_carry = CARRY_BACK_TUCK; return 1;
        case ST_AIR_KICK:
            *out_pose = POSE_AIR_KICK; *out_carry = CARRY_BACK_TUCK; return 1;
        default:
            return 0;
    }
}

void draw_hero_with_weapon(const Fighter *f, WeaponClass wclass,
                           int draw_x, int draw_y,
                           BodyPoseId pose, WeaponCarryMode carry,
                           int8_t hy_nudge, uint8_t flip_visual,
                           int flash, const uint8_t *remap) {
    if ((unsigned)pose >= POSE_COUNT) pose = POSE_IDLE;
    if ((unsigned)carry >= CARRY_COUNT) carry = CARRY_LEAD_SWING;
    if ((unsigned)wclass >= WPN_CLASS_COUNT) wclass = WPN_NONE;

    const PoseDef *pd = &POSE_DEFS[pose];
    const PoseSocket *sk = &pd->carry[carry];
    int eff_flip = (f->facing < 0) ^ (flip_visual ? 1 : 0);
    int show_wpn = (wclass != WPN_NONE && !f->wpn_in_flight);

    uint8_t z_order = sk->z_order;
    uint8_t wpose   = sk->wpose;
    const WeaponSpriteMeta *wm = NULL;

    if (show_wpn) {
        wm = &WEAPON_SPR_META[wclass];
        if (carry == CARRY_TRAIL && pose != POSE_DOWN) wpose = wm->trail_wpose;
        if (carry == CARRY_LEAD_SWING) {
            if (pose == POSE_IDLE && (wm->flags & (WPN_FLAG_FRONT_CARRY | WPN_FLAG_WRIST_GEAR)))
                z_order = WZ_FRONT;
            if (pose == POSE_COIL && (wm->flags & WPN_FLAG_WRIST_GEAR))
                z_order = WZ_FRONT;
            if (pose == POSE_SPIN && flip_visual)
                z_order = (z_order == WZ_FRONT) ? WZ_BEHIND : WZ_FRONT;
        }
    }

    int body_w = ASSET_SPRITES[pd->body_sid].w;
    int body_h = ASSET_SPRITES[pd->body_sid].h;
    int wx = 0, wy = 0, wsid = 0;
    if (show_wpn) {
        wsid = wm->pose_sid[wpose];
        int wpn_w = ASSET_SPRITES[wsid].w, wpn_h = ASSET_SPRITES[wsid].h;
        int world_hx = eff_flip ? (draw_x + (body_w - 1 - sk->hx)) : (draw_x + sk->hx);
        int world_hy = draw_y + sk->hy + hy_nudge;
        wx = eff_flip ? (world_hx - (wpn_w - 1 - wm->grip_x[wpose])) : (world_hx - wm->grip_x[wpose]);
        wy = world_hy - wm->grip_y[wpose];
        if (pose == POSE_DOWN && wy + wpn_h > draw_y + body_h) wy = draw_y + body_h - wpn_h;
    }

    if (show_wpn && z_order == WZ_BEHIND) {
        const SpriteDef *wsp = &ASSET_SPRITES[wsid];
        fb_blit_sprite(wx, wy, wsp->px, wsp->w, wsp->h, eff_flip, flash, remap);
    }
    {
        const SpriteDef *bsp = &ASSET_SPRITES[pd->body_sid];
        fb_blit_sprite(draw_x, draw_y, bsp->px, bsp->w, bsp->h, eff_flip, flash, remap);
    }
    if (show_wpn && z_order == WZ_FRONT) {
        const SpriteDef *wsp = &ASSET_SPRITES[wsid];
        fb_blit_sprite(wx, wy, wsp->px, wsp->w, wsp->h, eff_flip, flash, remap);
    }
}

void draw_fighter(const Game *g, const Fighter *f) {
    if (!f->active) return;
    if (f->spawn_timer > 0 && !gb_blink_vis(f->spawn_timer, g->frame, 1)) return;
    if (f->state == ST_DEAD && f->state_timer <= 32 && !gb_blink_vis(f->state_timer, g->frame, 0)) return;
    if (f->invuln > 0 && ((g->frame / 2) & 1) && f->state != ST_SKILL) return;

    int sx = (int)(f->x - g->cam_x);
    int sy = (int)(f->y - f->z);
    if (sx < -52 || sx > SCREEN_W + 52) return;

    const EnemyDef *def = f->is_player ? NULL : (f->is_boss ? &BOSS_DEFS[g->area] : &ENEMY_DEFS[f->def_idx]);
    int flip_x = (f->facing < 0);
    /* Crisp Impact Inverse Silhouette (flash=2) on fresh hitstop/armor clank; NO hurt-blink on ST_WINDUP! */
    int flash = 0;
    if (f->hitstop_shake >= 4 || f->armor_flash >= 3) {
        flash = 2;
    } else if ((f->hurt_flash > 0 || f->state == ST_HURT) && (g->frame & 1)) {
        flash = 1;
    }
    const uint8_t *remap = NULL;

    SpriteId sid = SPR_HERO_IDLE;
    BodyPoseId base_pose = POSE_IDLE;
    WeaponCarryMode base_carry = CARRY_LEAD_SWING;
    int8_t hy_nudge = 0;
    uint8_t flip_vis = f->flip_visual;
    int use_pose_renderer = 0;
    const AttackStep *atk_step = NULL;
    int atk_elapsed = 0, atk_s = 0, atk_a = 0;

    WeaponClass wc = WPN_NONE;
    if (f->is_player) {
        if (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count) wc = (WeaponClass)g->bag[g->eq_wpn].wclass;
    } else if (f->state != ST_KNOCKDOWN && f->state != ST_DEAD) {
        wc = (WeaponClass)f->held_wpn.wclass;
    }

    if (f->is_player) {
        if (f->state == ST_SKILL && f->active_skill.id > SK_NONE && f->active_skill.id < SK_COUNT) {
            const SkillDef *sdef = &SKILL_DEFS[f->active_skill.id];
            int kidx = (int)f->sk_key_idx;
            if (kidx >= (int)sdef->key_count) kidx = (sdef->key_count > 0) ? (int)sdef->key_count - 1 : 0;
            const PoseKey *pkey = &sdef->keys[kidx];
            base_pose = (BodyPoseId)pkey->pose;
            base_carry = (WeaponCarryMode)pkey->carry;
            use_pose_renderer = 1;
            sid = (SpriteId)POSE_DEFS[base_pose].body_sid;
        } else {
            atk_step = weapon_get_step(wc, f->state);
            if (atk_step) {
                uint8_t wmod = (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count) ? g->bag[g->eq_wpn].mod : MOD_NONE;
                int atk_r = 0;
                weapon_effective_timings(atk_step, wmod, &atk_s, &atk_a, &atk_r);
                int total = atk_s + atk_a + atk_r;
                atk_elapsed = total - f->state_timer;
                if (atk_elapsed < 0) atk_elapsed = 0;
                if (atk_elapsed < atk_s) {
                    base_pose = (BodyPoseId)atk_step->pose_startup;
                    if (atk_step->behavior == WBEH_DRAGON_SEVER && atk_elapsed >= atk_s / 2) {
                        base_pose = POSE_RISE;
                    }
                } else if (atk_elapsed < atk_s + atk_a) {
                    base_pose = (BodyPoseId)atk_step->pose_active;
                    if (atk_elapsed >= atk_s + atk_a / 2) {
                        if (atk_step->behavior == WBEH_PHANTOM_GLAIVE) base_pose = POSE_SLAM;
                        else if (f->state == ST_WEAPON_ART && (wc == WPN_ESTOC || wc == WPN_CLAWS)) base_pose = POSE_RISE;
                        else if (atk_step->behavior == WBEH_SHIELD_CRASH) base_pose = POSE_LUNGE;
                    }
                } else {
                    base_pose = (BodyPoseId)atk_step->pose_recovery;
                }
                base_carry = (WeaponCarryMode)atk_step->carry_mode;
                if (f->state == ST_PUNCH2) hy_nudge = 2;
                if ((atk_step->pkey_flags & PKEY_FLIP_4F) &&
                    (base_pose == POSE_SPIN || atk_step->behavior == WBEH_LIONS_CLAW)) {
                    int ft = (atk_elapsed >= atk_s) ? (atk_elapsed - atk_s) : atk_elapsed;
                    flip_vis = (uint8_t)((ft / 4) & 1);
                }
                use_pose_renderer = 1;
                sid = (SpriteId)POSE_DEFS[base_pose].body_sid;
            } else {
                use_pose_renderer = hero_base_pose(f, &base_pose, &base_carry);
                if (use_pose_renderer) {
                    sid = (SpriteId)POSE_DEFS[base_pose].body_sid;
                }
            }
        }
        if (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count && g->bag[g->eq_wpn].mod == MOD_CURSED && (g->frame % 6) == 0) {
            flash = 2;
        }
    } else {
        int ch = def->chassis;
        int attacking = (f->state == ST_PUNCH1 || f->state == ST_CHARGE || f->state == ST_SLAM || f->state == ST_WINDUP);
        int down = (f->state == ST_KNOCKDOWN || f->state == ST_DEAD);
        if (f->is_boss && g->area == AREA_CITADEL) {
            /* Final Boss SHADOW JIMMY: dark martial-arts twin of the Hero! */
            sid = down ? SPR_HERO_DOWN : ((f->state == ST_HURT || f->state == ST_STUNNED) ? SPR_HERO_HURT : (f->state == ST_CHARGE ? SPR_HERO_BLITZ : (f->state == ST_SLAM ? SPR_HERO_UPPERCUT : (attacking ? SPR_HERO_KICK : SPR_HERO_IDLE))));
        } else if (f->is_boss && g->area == AREA_BAMBOO) {
            /* Area 1 Boss MASTER CHIN: lean male martial arts master (not female Linda!) */
            sid = down ? SPR_WILLIAMS_DOWN : (attacking ? SPR_WILLIAMS_ATK : SPR_WILLIAMS_IDLE);
        } else if (ch == 5) {
            /* Showcase Enemy IRON RONIN: Full 7-Pose Silhouette Set per enemy_design.md! */
            if (down) sid = SPR_RONIN_DOWN;
            else if (f->state == ST_STUNNED) sid = SPR_RONIN_HURT_LO;
            else if (f->state == ST_HURT) sid = (f->hurt_pose == 2) ? SPR_RONIN_HURT_LO : SPR_RONIN_HURT_HI;
            else if (f->state == ST_WINDUP) sid = SPR_RONIN_WINDUP;
            else if (f->state == ST_PUNCH1 || f->state == ST_CHARGE || f->state == ST_SLAM) sid = SPR_RONIN_ATK;
            else if (f->state == ST_WALK) sid = (((f->anim_timer / 9) & 1) ? SPR_RONIN_WALK : SPR_RONIN_IDLE);
            else sid = SPR_RONIN_IDLE;
        } else if (ch == 4) {
            sid = down ? SPR_ABOBO_DOWN : (attacking ? SPR_ABOBO_ATK : SPR_ABOBO_IDLE);
        } else if (ch == 2) {
            sid = down ? SPR_LINDA_DOWN : (attacking ? SPR_LINDA_ATK : SPR_LINDA_IDLE);
        } else if (ch == 1 || ch == 3) {
            sid = down ? SPR_ROPER_DOWN : (attacking ? SPR_ROPER_ATK : SPR_ROPER_IDLE);
        } else {
            sid = down ? SPR_WILLIAMS_DOWN : (attacking ? SPR_WILLIAMS_ATK : SPR_WILLIAMS_IDLE);
        }
        if (f->is_boss) remap = (f->boss_phase == 2 && ((g->frame / 4) & 1)) ? REMAP_ELITE : REMAP_BOSS;
        else if (f->elite) remap = REMAP_ELITE;
        else if (ch == 3) remap = REMAP_DARK;
        else remap = REMAP_NORMAL;
    }

    const SpriteDef *sp = &ASSET_SPRITES[sid];
    int is_down = (f->state == ST_KNOCKDOWN || f->state == ST_DEAD);
    draw_shadow(sx, (int)f->y, is_down ? (sp->w / 2 - 2) : (sp->w / 3 + 2));

    int bob = (!is_down && f->state == ST_WALK && ((f->anim_timer / 10) & 1)) ? -1 : 0;
    /* Double Dragon hitstun recoil: victim vibrates ±2px during hitstop, snaps back, hunches while stunned! */
    int recoil_x = 0, hunch_y = 0;
    if (!is_down) {
        if (f->hitstop_shake > 0 && f->armor_flash == 0) {
            recoil_x += ((g->frame & 1) ? -2 : 2) - f->facing * 2;
            hunch_y = (f->hurt_pose == 2) ? 3 : 1;
        } else if (f->hurt_flash > 3 && f->armor_flash == 0) {
            recoil_x += ((g->frame & 1) ? -2 : 2) - f->facing * 3;
            hunch_y = (f->hurt_pose == 2) ? 3 : 2;
        } else if (f->state == ST_HURT) {
            recoil_x -= f->facing * 2;
            hunch_y = (f->hurt_pose == 2) ? 3 : 1;
        } else if (f->state == ST_STUNNED) {
            recoil_x += ((g->frame / 5) & 1) ? -2 : 2;
            hunch_y = 2;
        }
    }
    int draw_x = sx - sp->w / 2 + recoil_x;
    int draw_y = sy - sp->h + 2 + bob + hunch_y;

    if (use_pose_renderer) {
        draw_hero_with_weapon(f, wc, draw_x, draw_y, base_pose, base_carry, hy_nudge, flip_vis, flash, remap);
        if (!is_down) {
            draw_hero_weapon_vfx(g, f, wc, draw_x, draw_y, sx + recoil_x, sy,
                                 base_pose, base_carry, hy_nudge, flip_vis,
                                 atk_step, atk_elapsed, atk_s, atk_a);
        }
    } else {
        /* Enemy rendering with back/front weapon socket layering */
        if (!is_down) draw_enemy_weapon(g, f, wc, sid, sx + recoil_x, draw_y, flip_x, 0);

        fb_blit_sprite(draw_x, draw_y, sp->px, sp->w, sp->h, flip_x, flash, remap);

        if (!f->is_player && !is_down && def->headgear >= 2) {
            SpriteId hid = SPR_HAT_STRAW;
            if (def->headgear == 2)      hid = SPR_HAT_STRAW;
            else if (def->headgear == 3) hid = SPR_HAT_HELM;
            else if (def->headgear == 4) hid = SPR_HAT_HOOD;
            else if (def->headgear == 5) hid = SPR_HAT_CROWN;
            const SpriteDef *hsp = &ASSET_SPRITES[hid];
            int hx_off = 0, hy_off = -1;
            if (sid == SPR_ABOBO_ATK)      { hy_off = 9; }
            else if (sid == SPR_ABOBO_IDLE){ hy_off = 1; }
            else if (sid == SPR_LINDA_ATK) { hy_off = 5; hx_off = flip_x ? 4 : -4; }
            else if (sid == SPR_ROPER_ATK) { hy_off = 2; hx_off = flip_x ? -2 : 2; }
            else if (sid == SPR_HERO_KICK || sid == SPR_HERO_BLITZ) { hy_off = 2; }
            else if (sid == SPR_HERO_UPPERCUT) { hy_off = 8; }
            else if (sid == SPR_RONIN_WINDUP) { hx_off = flip_x ? 3 : -3; hy_off = 1; }
            else if (sid == SPR_RONIN_HURT_HI) { hx_off = flip_x ? 4 : -4; hy_off = 0; }
            else if (sid == SPR_RONIN_HURT_LO) { hx_off = flip_x ? -2 : 2; hy_off = 4; }
            fb_blit_sprite(sx + recoil_x + hx_off - hsp->w / 2, draw_y + hy_off, hsp->px, hsp->w, hsp->h, flip_x, flash, NULL);
        }

        if (!is_down) draw_enemy_weapon(g, f, wc, sid, sx + recoil_x, draw_y, flip_x, 1);
        if (!f->is_player && !is_down && f->guard_active) {
            int gx = sx + f->facing * 10;
            fb_rect(gx, draw_y + 10, 2, 14, SH_PALE);
        }
    }

    /* Distinct visual motion trails for Heavy Kicks & Skills on pale street! */
    if (!is_down) {
        if (f->is_player && f->state == ST_KICK2 && f->state_timer >= 7 && f->state_timer <= 14) {
            /* Wide sweeping roundhouse crescent arc */
            int kx = flip_x ? (sx - 36) : (sx + 14);
            fb_rect(kx, sy - 22, 22, 2, SH_INK);
            fb_rect(kx + (flip_x ? -2 : 4), sy - 19, 20, 3, SH_TEAL);
            fb_rect(kx + (flip_x ? 2 : 0), sy - 15, 18, 2, SH_INK);
        } else if (f->is_player && f->state == ST_SKILL && f->active_skill.id > SK_NONE && f->active_skill.id < SK_COUNT) {
            SkillId skid = (SkillId)f->active_skill.id;
            if (skid == SK_SHADOW_DASH && f->sk_key_idx == 1) {
                /* 3 trailing speedlines */
                for (int sl = 0; sl < 3; sl++) {
                    int lx = sx - f->facing * (12 + sl * 7);
                    int ly = sy - 20 + sl * 5;
                    fb_rect(lx - 4, ly, 8, 2, (sl == 0) ? SH_PALE : SH_TEAL);
                }
            } else if (skid == SK_DRAGON_UPPER && f->sk_key_idx == 1) {
                int ux = sx + f->facing * 14;
                fb_rect(ux, draw_y, 2, 16, SH_PALE);
                fb_rect(ux + f->facing * 2, draw_y + 4, 2, 12, SH_INK);
            } else if (skid == SK_METEOR_DROP) {
                if (f->sk_key_idx == 2) {
                    fb_rect(sx - 6, draw_y - 12, 2, 12, SH_PALE);
                    fb_rect(sx + 5, draw_y - 10, 2, 10, SH_TEAL);
                } else if (f->sk_landed && f->sk_land_timer < 4) {
                    fb_rect_outline(sx - 28, sy - 5, 56, 8, SH_TRANSP, SH_INK);
                    fb_rect_outline(sx - 18, sy - 3, 36, 4, SH_TRANSP, SH_PALE);
                }
            } else if (skid == SK_SHATTER_PALM && f->sk_elapsed >= f->sk_active_start && f->sk_elapsed <= f->sk_active_end) {
                int fx0 = flip_x ? (sx - 44) : (sx + 10);
                fb_rect(fx0, sy - 24, 34, 2, SH_PALE);
                fb_rect(fx0 + (flip_x ? -6 : 4), sy - 18, 38, 3, SH_INK);
                fb_rect(fx0, sy - 12, 34, 2, SH_PALE);
            } else if (skid == SK_HURRICANE_UP && f->sk_key_idx == 1) {
                fb_rect_outline(sx - 20, sy - 20, 40, 6, SH_TRANSP, SH_PALE);
                fb_rect_outline(sx - 16, sy - 12, 32, 4, SH_TRANSP, SH_TEAL);
            } else if (skid == SK_LOTUS_SWEEP && f->sk_elapsed >= f->sk_active_start && f->sk_elapsed <= f->sk_active_end) {
                fb_rect_outline(sx - 34, sy - 4, 68, 8, SH_TRANSP, SH_PALE);
                fb_rect_outline(sx - 24, sy - 2, 48, 4, SH_TRANSP, SH_INK);
            } else if (skid == SK_EARTH_STOMP && f->sk_elapsed >= f->sk_active_start && f->sk_elapsed <= f->sk_active_end) {
                fb_rect_outline(sx - 40, sy - 5, 80, 10, SH_TRANSP, SH_INK);
                fb_rect_outline(sx - 26, sy - 3, 52, 6, SH_TRANSP, SH_PALE);
            }
        }
    }

    /* Crisp arcade impact starburst on fresh hit! */
    if (!is_down && f->hurt_flash > 5) {
        int ix = sx + f->facing * 3;
        int iy = sy - sp->h / 2 - 2;
        fb_rect(ix - 5, iy - 1, 11, 3, SH_INK);
        fb_rect(ix - 1, iy - 5, 3, 11, SH_INK);
        fb_rect(ix - 4, iy, 9, 1, SH_PALE);
        fb_rect(ix, iy - 4, 1, 9, SH_PALE);
        fb_rect(ix - 2, iy - 2, 5, 5, SH_PALE);
    }

    /* Stunned / Poise-Broken orbiting stars + label above head */
    if (!is_down && f->state == ST_STUNNED) {
        for (int k = 0; k < 3; k++) {
            int ph = (g->frame / 3 + k * 4) % 12;
            static const int ox_tbl[12] = { -10, -7, -2, 3, 8, 10, 8, 3, -2, -7, -10, -11 };
            static const int oy_tbl[12] = { 0, -2, -3, -2, 0, 1, 2, 3, 2, 1, 0, -1 };
            int stx = sx + ox_tbl[ph];
            int sty = draw_y - 6 + oy_tbl[ph];
            fb_rect(stx - 1, sty - 1, 3, 3, SH_INK);
            fb_rect(stx, sty, 1, 1, SH_PALE);
        }
        int ox = ((g->frame / 6) & 1) ? 2 : -2;
        fb_text_outline(sx - 14 + ox, draw_y - 16, "*STUN*", SH_PALE, SH_INK);
    }

    /* Readable Overhead Telegraph Cue (! normal / !! heavy-charge) during ST_WINDUP */
    if (!f->is_player && !is_down && f->state == ST_WINDUP) {
        int heavy_tel = (f->next_atk == ST_CHARGE || f->next_atk == ST_SLAM || f->next_atk == ST_SKILL);
        const char *cue = heavy_tel ? "!!" : "!";
        int cx = sx - (heavy_tel ? 5 : 2);
        int cy = draw_y - 16 - ((g->frame / 2) & 1);
        fb_text_outline(cx, cy, cue, SH_PALE, SH_INK);
    }

    /* Enemy mini HP bar + Diegetic 2px Poise Underline Bar above head */
    if (!f->is_player && !f->is_boss && !is_down && (f->elite || f->hp < f->max_hp || f->poise < f->max_poise)) {
        int bw = 22;
        int bx = sx - bw / 2;
        int by = draw_y - 10;
        int fill = (f->hp * (bw - 2)) / (f->max_hp > 0 ? f->max_hp : 1);
        fb_rect_outline(bx, by, bw, 5, SH_TEAL, SH_INK);
        if (fill > 0) fb_rect(bx + 1, by + 1, fill, 3, SH_PALE);
        /* 2px Poise underline (blinks SH_PALE when < 30% poise -> almost stunned!) */
        if (f->max_poise > 0) {
            int pfill = (f->poise * (bw - 2)) / f->max_poise;
            int low_p = (f->poise * 100 <= f->max_poise * 30);
            uint8_t pcol = (low_p && ((g->frame / 3) & 1)) ? SH_PALE : SH_MINT;
            fb_rect(bx, by + 5, bw, 3, SH_INK);
            if (pfill > 0) fb_rect(bx + 1, by + 6, pfill, 1, pcol);
        }
    }
}

void draw_projectile(const Game *g, const Projectile *pr) {
    if (!pr->active) return;
    int sx = (int)(pr->x - g->cam_x);
    int sy = (int)(pr->y - pr->z);
    if (sx < -28 || sx > SCREEN_W + 28) return;
    int flip_x = (pr->vx < 0);

    if (pr->kind == 1 || pr->kind == 5) {
        const SpriteDef *sp = &ASSET_SPRITES[SPR_WPN_BOMB];
        draw_shadow(sx, (int)pr->y, 5);
        fb_blit_sprite(sx - sp->w / 2, sy - sp->h + 2, sp->px, sp->w, sp->h, flip_x, (g->frame & 2), NULL);
        fb_px(sx + (flip_x ? -2 : 2), sy - sp->h, (g->frame & 1) ? SH_PALE : SH_INK);
    } else if (pr->kind == 4) {
        const SpriteDef *sp = &ASSET_SPRITES[SPR_WPN_CHAKRAM];
        draw_shadow(sx, (int)pr->y, 5);
        fb_blit_sprite(sx - sp->w / 2, sy - sp->h + 2, sp->px, sp->w, sp->h, (g->frame & 2) != 0, (g->frame & 1), NULL);
    } else if (pr->kind == 3) {
        const SpriteDef *sp = &ASSET_SPRITES[SPR_SHOCKWAVE];
        fb_blit_sprite(sx - sp->w / 2, sy - sp->h + 2, sp->px, sp->w, sp->h, flip_x, 0, NULL);
    } else {
        const SpriteDef *sp = &ASSET_SPRITES[((g->frame / 4) & 1) ? SPR_WAVE_1 : SPR_WAVE_0];
        fb_blit_sprite(sx - sp->w / 2, sy - sp->h + 2, sp->px, sp->w, sp->h, flip_x, 0, NULL);
    }
}

/* EXACT 1990 Game Boy Double Dragon Chunky Black BOTTOM HUD (y = 168..199)! */
/* =========================================================================
 * 1990 Game Boy Arcade/RPG Pixel-Art UI Primitives (ZERO officeware UI!)
 * ========================================================================= */

/* Chunky segmented 1990 GB arcade pip-gauge (replaces flat office progress bars) */
static void gb_pip_gauge(int x, int y, int pips, int filled, int h, uint8_t col_on, uint8_t col_off) {
    if (filled < 0) filled = 0;
    if (filled > pips) filled = pips;
    for (int i = 0; i < pips; i++) {
        int px = x + i * 4;
        fb_rect(px, y, 3, h, (i < filled) ? col_on : col_off);
        if (i < filled && h >= 4) fb_px(px + 2, y + h - 1, SH_TEAL);
    }
}

/* Swallowtail arcade ribbon banner */
static void gb_ribbon(int x, int y, int w, int h, uint8_t bg, uint8_t border) {
    fb_rect(x + 2, y + 2, w, h, SH_INK);
    fb_rect_outline(x, y, w, h, bg, border);
    /* Left & right notched ribbon tails */
    fb_rect(x - 3, y + 2, 3, h - 4, border);
    fb_px(x - 3, y + h / 2, SH_INK);
    fb_rect(x + w, y + 2, 3, h - 4, border);
    fb_px(x + w + 2, y + h / 2, SH_INK);
}

/* 7x8 flickering pixel bonfire flame icon */
static void gb_icon_flame(int x, int y, int frame, int lit) {
    int f = (frame / 8) & 1;
    if (!lit) {
        fb_rect(x + 1, y + 5, 5, 2, SH_TEAL);
        fb_rect(x + 2, y + 3, 3, 2, SH_TEAL);
        return;
    }
    fb_px(x + 3 + (f ? 0 : -1), y, SH_PALE);
    fb_rect(x + 2, y + 1, 3, 2, SH_MINT);
    fb_rect(x + 1, y + 3, 5, 3, SH_PALE);
    fb_rect(x + 2, y + 4, 3, 2, SH_MINT);
    fb_rect(x + 1, y + 6, 5, 2, SH_TEAL);
    fb_px(x + 3, y + 5, SH_PALE);
}

/* 7x7 pixel skull emblem */
static void gb_icon_skull(int x, int y, uint8_t col) {
    fb_rect(x + 1, y,     5, 1, col);
    fb_rect(x,     y + 1, 7, 3, col);
    fb_px(x + 1,   y + 2, SH_INK);
    fb_px(x + 5,   y + 2, SH_INK);
    fb_rect(x + 1, y + 4, 5, 2, col);
    fb_px(x + 2,   y + 5, SH_INK);
    fb_px(x + 4,   y + 5, SH_INK);
}

/* 7x7 pixel relic diamond gem (replaces ASCII [X]/[ ]) */
static void gb_icon_diamond(int x, int y, int collected) {
    uint8_t c = collected ? SH_PALE : SH_TEAL;
    fb_px(x + 3, y, c);
    fb_rect(x + 2, y + 1, 3, 1, c);
    fb_rect(x + 1, y + 2, 5, 2, c);
    fb_rect(x + 2, y + 4, 3, 1, c);
    fb_px(x + 3, y + 5, c);
    if (!collected) fb_rect(x + 2, y + 2, 3, 2, SH_INK);
    else fb_px(x + 2, y + 2, SH_MINT);
}

/* 9x9 tactile arcade keycap medallion */
static void gb_keycap(int x, int y, char ch, int hi) {
    fb_rect(x, y, 9, 9, SH_INK);
    fb_rect(x + 1, y + 1, 7, 7, hi ? SH_PALE : SH_MINT);
    fb_rect(x + 1, y + 7, 7, 1, SH_TEAL);
    char s[2] = { ch, '\0' };
    fb_text(x + 2, y + 1, s, SH_INK);
}

/* 5x5 crisp pixel directional arrow (0=Right, 1=Up, 2=Down, 3=Left) */
static void gb_arrow_px(int x, int y, int dir, uint8_t col) {
    if (dir == 0) { /* Right -> */
        fb_rect(x, y + 2, 4, 1, col);
        fb_px(x + 2, y + 1, col); fb_px(x + 2, y + 3, col);
        fb_px(x + 3, y + 2, col);
    } else if (dir == 1) { /* Up ^ */
        fb_rect(x + 2, y, 1, 5, col);
        fb_px(x + 1, y + 1, col); fb_px(x + 3, y + 1, col);
    } else if (dir == 2) { /* Down v */
        fb_rect(x + 2, y, 1, 5, col);
        fb_px(x + 1, y + 3, col); fb_px(x + 3, y + 3, col);
    } else { /* Left <- */
        fb_rect(x + 1, y + 2, 4, 1, col);
        fb_px(x + 2, y + 1, col); fb_px(x + 2, y + 3, col);
    }
}

/* 1990 Game Boy RPG/Arcade Ornate Panel (corner rivets + inner bevel + drop shadow!) */
static void gb_panel(int x, int y, int w, int h, uint8_t bg) {
    fb_rect(x + 2, y + 2, w, h, SH_INK);
    fb_rect(x, y, w, h, SH_INK);
    if (w > 2 && h > 2) fb_rect(x + 1, y + 1, w - 2, h - 2, SH_PALE);
    if (w > 4 && h > 4) fb_rect(x + 2, y + 2, w - 4, h - 4, SH_TEAL);
    if (w > 6 && h > 6) fb_rect(x + 3, y + 3, w - 6, h - 6, SH_INK);
    if (w > 8 && h > 8) fb_rect(x + 4, y + 4, w - 8, h - 8, bg);
    fb_rect(x + 1, y + 1, 3, 3, SH_PALE); fb_px(x + 2, y + 2, SH_INK);
    fb_rect(x + w - 4, y + 1, 3, 3, SH_PALE); fb_px(x + w - 3, y + 2, SH_INK);
    fb_rect(x + 1, y + h - 4, 3, 3, SH_PALE); fb_px(x + 2, y + h - 3, SH_INK);
    fb_rect(x + w - 4, y + h - 4, 3, 3, SH_PALE); fb_px(x + w - 3, y + h - 3, SH_INK);
}

/* Animated 1990 GB Pixel-Art Arrow Cursor */
static void gb_cursor(int x, int y, int frame) {
    int ox = ((frame / 10) & 1) ? 1 : 0;
    fb_rect(x + ox,     y,     2, 5, SH_PALE);
    fb_rect(x + ox + 2, y + 1, 2, 3, SH_PALE);
    fb_px(  x + ox + 4, y + 2,       SH_PALE);
}

static int gb_scroll_start(int cursor, int total, int vis) {
    int start = 0;
    if (cursor >= vis) start = cursor - vis + 1;
    if (start + vis > total) start = total - vis;
    return start < 0 ? 0 : start;
}

static void gb_menu_header(const char *title, int frame) {
    gb_panel(14, 8, SCREEN_W - 28, 154, SH_INK);
    gb_icon_flame(24, 15, frame, 1);
    gb_icon_flame(SCREEN_W - 31, 15, frame + 4, 1);
    fb_text_center(16, title, SH_PALE);
}

/* Chunky 7x7 1990 NES/GB Pixel Icons for Icon-Driven Arcade/RPG Menus */
static void gb_icon_heart(int x, int y, uint8_t col) {
    fb_rect(x + 1, y, 2, 1, col); fb_rect(x + 4, y, 2, 1, col);
    fb_rect(x, y + 1, 7, 2, col);
    fb_rect(x + 1, y + 3, 5, 1, col);
    fb_rect(x + 2, y + 4, 3, 1, col);
    fb_px(x + 3, y + 5, col);
}

static void gb_icon_fist(int x, int y, uint8_t col) {
    fb_rect(x + 1, y, 5, 2, col);
    fb_rect(x, y + 2, 6, 3, col);
    fb_px(x + 2, y + 1, SH_INK); fb_px(x + 4, y + 1, SH_INK);
    fb_rect(x + 1, y + 5, 4, 2, col);
}

static void gb_icon_boot(int x, int y, uint8_t col) {
    fb_rect(x + 1, y, 3, 4, col);
    fb_rect(x + 1, y + 4, 6, 2, col);
    fb_px(x + 6, y + 5, col);
}

static void gb_icon_shield(int x, int y, uint8_t col) {
    fb_rect(x, y, 7, 3, col);
    fb_rect(x + 1, y + 3, 5, 2, col);
    fb_rect(x + 2, y + 5, 3, 1, col);
    fb_px(x + 3, y + 6, col);
    fb_px(x + 3, y + 2, SH_INK);
}

static void gb_icon_star(int x, int y, uint8_t col) {
    fb_px(x + 3, y, col);
    fb_rect(x + 2, y + 1, 3, 1, col);
    fb_rect(x, y + 2, 7, 2, col);
    fb_rect(x + 2, y + 4, 3, 1, col);
    fb_px(x + 1, y + 5, col); fb_px(x + 5, y + 5, col);
}

static void gb_icon_sword(int x, int y, uint8_t col) {
    fb_px(x + 6, y, col); fb_rect(x + 4, y + 1, 2, 2, col);
    fb_rect(x + 2, y + 3, 2, 2, col);
    fb_rect(x, y + 3, 2, 1, col); fb_rect(x + 2, y + 5, 2, 1, col);
    fb_px(x, y + 6, col);
}

static void gb_icon_scroll(int x, int y, uint8_t col) {
    fb_rect(x, y, 7, 2, col);
    fb_rect(x + 1, y + 2, 5, 3, col);
    fb_rect(x, y + 5, 7, 2, col);
    fb_rect(x + 2, y + 3, 3, 1, SH_INK);
}

static void gb_icon_warp(int x, int y, uint8_t col) {
    fb_rect(x + 1, y, 5, 1, col); fb_rect(x + 1, y + 6, 5, 1, col);
    fb_rect(x, y + 1, 1, 5, col); fb_rect(x + 6, y + 1, 1, 5, col);
    fb_rect(x + 2, y + 2, 3, 3, col); fb_px(x + 3, y + 3, SH_INK);
}

static void gb_icon_play(int x, int y, uint8_t col) {
    fb_rect(x + 1, y, 2, 7, col);
    fb_rect(x + 3, y + 1, 2, 5, col);
    fb_rect(x + 5, y + 2, 1, 3, col);
    fb_px(x + 6, y + 3, col);
}

static void gb_icon_palette(int x, int y) {
    fb_rect(x, y, 3, 3, SH_PALE);
    fb_rect(x + 4, y, 3, 3, SH_MINT);
    fb_rect(x, y + 4, 3, 3, SH_TEAL);
    fb_rect(x + 4, y + 4, 3, 3, SH_INK);
    fb_rect_outline(x + 4, y + 4, 3, 3, SH_INK, SH_PALE);
}

static void gb_icon_exit(int x, int y, uint8_t col) {
    fb_rect(x, y, 4, 7, col);
    fb_rect(x + 1, y + 1, 2, 5, SH_INK);
    fb_rect(x + 3, y + 3, 4, 1, col);
    fb_px(x + 5, y + 2, col); fb_px(x + 5, y + 4, col);
}

static void gb_menu_tabs_icons(const char *const *labels, const int *icons, int tab_cnt, int active_tab) {
    gb_arrow_px(40, 27, 3, SH_PALE);
    gb_arrow_px(SCREEN_W - 45, 27, 0, SH_PALE);
    int step_x = (tab_cnt == 3) ? 72 : 102;
    int start_x = (tab_cnt == 3) ? 54 : 74;
    for (int t = 0; t < tab_cnt; t++) {
        int sx = start_x + t * step_x;
        int act = (t == active_tab);
        uint8_t fg = act ? SH_INK : SH_MINT;
        if (act) fb_rect(sx - 2, 24, 66, 11, SH_PALE);
        else fb_rect_outline(sx - 2, 25, 66, 9, SH_INK, SH_TEAL);
        int ic = icons[t];
        int ix = sx + 2, iy = 26;
        if (ic == 0) gb_icon_sword(ix, iy, fg);
        else if (ic == 1) gb_icon_scroll(ix, iy, fg);
        else if (ic == 2) {
            if (act) {
                fb_px(ix + 2, iy, SH_INK);
                fb_rect(ix + 1, iy + 1, 3, 1, SH_INK);
                fb_rect(ix, iy + 2, 5, 2, SH_INK);
                fb_rect(ix + 1, iy + 4, 3, 1, SH_INK);
                fb_px(ix + 2, iy + 5, SH_INK);
                fb_px(ix + 2, iy + 2, SH_PALE);
            } else {
                gb_icon_diamond(ix, iy, 1);
            }
        }
        else if (ic == 3) gb_icon_flame(ix, iy - 1, 0, 1);
        else if (ic == 4) gb_icon_warp(ix, iy, fg);
        else gb_icon_skull(ix, iy, fg);
        fb_text(sx + 12, 27, labels[t], fg);
    }
    fb_rect(22, 37, SCREEN_W - 44, 1, SH_TEAL);
}

static void gb_format_mod_name(char *buf, size_t n, int mod, const char *base_name) {
    if (mod != MOD_NONE && mod < MOD_COUNT) {
        snprintf(buf, n, "%s %s", MOD_NAMES[mod], base_name);
    } else {
        snprintf(buf, n, "%s", base_name);
    }
}

static const int CITY_MAP_X[NUM_AREAS] = { 62, 134, 206, 274 };
static const int CITY_MAP_Y[NUM_AREAS] = { 66,  72,  48,  76 };

static void intro_blit_panel(int idx, int dx, int dy, int timer) {
    /* Blit 296x124 4-shade indexed cinema panel with NES 12-frame iris/curtain reveal */
    if (idx < 0 || idx >= ASSET_INTRO_COUNT) return;
    const uint8_t *src = ASSET_INTRO_PX[idx];
    int open_h = (timer < 12) ? ((timer + 1) * (ASSET_INTRO_H / 2)) / 12 : (ASSET_INTRO_H / 2);
    int y_top = (ASSET_INTRO_H / 2) - open_h;
    int y_bot = (ASSET_INTRO_H / 2) + open_h;
    if (y_top < 0) y_top = 0;
    if (y_bot > ASSET_INTRO_H) y_bot = ASSET_INTRO_H;
    for (int y = y_top; y < y_bot; y++) {
        memcpy(&g_fb[(dy + y) * SCREEN_W + dx], &src[y * ASSET_INTRO_W], ASSET_INTRO_W);
    }
}

/* Shared pixel-art City Overview Map panel used by BOTH Intro Scene 3 and GS_OVERWORLD! */
static void draw_city_map_panel(int sel_area, const int unlocked[NUM_AREAS], const int cleared[NUM_AREAS],
                                int frame, int timer, uint8_t bezel_col) {
    const int px = 12, py = 10;
    fb_rect_outline(px - 2, py - 2, ASSET_INTRO_W + 4, ASSET_INTRO_H + 4, SH_INK, bezel_col);
    fb_rect_outline(px - 1, py - 1, ASSET_INTRO_W + 2, ASSET_INTRO_H + 2, SH_INK, SH_TEAL);
    intro_blit_panel(3, px, py, timer);
    if (timer < 12) return;

    int flash = ((frame / 8) & 1) == 0;
    for (int a = 0; a < NUM_AREAS; a++) {
        int x0 = CITY_MAP_X[a], y0 = CITY_MAP_Y[a];
        char num[4];
        snprintf(num, sizeof(num), "%d", a + 1);
        if (a == sel_area) {
            /* Flashing NES corner target brackets around selected district */
            uint8_t rcol = flash ? SH_PALE : SH_MINT;
            int pad = flash ? 14 : 12;
            fb_rect(x0 - pad,     y0 - pad,     7, 2, rcol);
            fb_rect(x0 - pad,     y0 - pad,     2, 7, rcol);
            fb_rect(x0 + pad - 6, y0 - pad,     7, 2, rcol);
            fb_rect(x0 + pad - 1, y0 - pad,     2, 7, rcol);
            fb_rect(x0 - pad,     y0 + pad - 1, 7, 2, rcol);
            fb_rect(x0 - pad,     y0 + pad - 6, 2, 7, rcol);
            fb_rect(x0 + pad - 6, y0 + pad - 1, 7, 2, rcol);
            fb_rect(x0 + pad - 1, y0 + pad - 6, 2, 7, rcol);
            /* Flashing inverted center badge */
            fb_rect_outline(x0 - 7, y0 - 7, 15, 15, flash ? SH_PALE : SH_INK, SH_INK);
            fb_rect_outline(x0 - 6, y0 - 6, 13, 13, flash ? SH_PALE : SH_INK, flash ? SH_INK : SH_PALE);
            fb_text(x0 - 3, y0 - 3, num, flash ? SH_INK : SH_PALE);
            /* Bouncing downward NES pointer arrow with full SH_INK silhouette outline */
            int bob = (frame / 10) & 1;
            int ay = y0 - pad - 10 + bob * 2;
            fb_rect(x0 - 5, ay,     11, 2, SH_INK);
            fb_rect(x0 - 4, ay + 2,  9, 2, SH_INK);
            fb_rect(x0 - 3, ay + 4,  7, 2, SH_INK);
            fb_rect(x0 - 2, ay + 6,  5, 2, SH_INK);
            fb_rect(x0 - 1, ay + 8,  3, 1, SH_INK);
            fb_px(x0, ay + 9, SH_INK);
            fb_rect(x0 - 3, ay + 1,  7, 2, SH_PALE);
            fb_rect(x0 - 2, ay + 3,  5, 2, SH_PALE);
            fb_rect(x0 - 1, ay + 5,  3, 2, SH_PALE);
            fb_px(x0, ay + 7, SH_PALE);
        } else {
            int unl = unlocked ? unlocked[a] : 1;
            fb_rect_outline(x0 - 6, y0 - 6, 13, 13, SH_INK, unl ? SH_MINT : SH_TEAL);
            fb_text(x0 - 3, y0 - 3, num, unl ? SH_PALE : SH_TEAL);
        }
        if (cleared && cleared[a]) {
            /* Crown / cleared badge perched cleanly at top-right of pin */
            int cx = x0 + 5, cy = y0 - 11;
            fb_rect(cx, cy, 7, 5, SH_INK);
            fb_rect(cx + 1, cy + 1, 5, 3, SH_PALE);
            fb_px(cx + 2, cy + 1, SH_INK);
            fb_px(cx + 4, cy + 1, SH_INK);
        }
    }
}

void draw_bottom_hud(const Game *g) {
    fb_rect(0, HUD_Y, SCREEN_W, HUD_H, SH_INK);
    fb_rect(0, HUD_Y, SCREEN_W, 1, SH_TEAL);

    /* Chunky 2x "1P" emblem just like the 1990 GB Double Dragon reference screenshot! */
    fb_text_2x(6, HUD_Y + 4, "1P", SH_PALE);

    /* Crisp vertical HP pips (SH_PALE body + SH_MINT right shadow edge!) */
    int max_pips = 16;
    int filled = (g->player.hp * max_pips + g->player.max_hp - 1) / (g->player.max_hp > 0 ? g->player.max_hp : 1);
    if (g->player.hp <= 0) filled = 0;
    if (filled > max_pips) filled = max_pips;
    for (int i = 0; i < max_pips; i++) {
        int px = 34 + i * 5;
        fb_rect(px, HUD_Y + 4, 3, 9, (i < filled) ? SH_PALE : SH_TEAL);
        if (i < filled) fb_rect(px + 2, HUD_Y + 4, 1, 9, SH_MINT);
    }

    /* Souls & Level right below HP pips */
    char buf[44];
    snprintf(buf, sizeof(buf), "LV%02d SOULS:%05d", g->level, g->souls);
    fb_text(6, HUD_Y + 18, buf, SH_PALE);

    /* Crisp 4-shade Hero Face Portrait (matching GB Double Dragon HUD icons!) */
    const SpriteDef *port = &ASSET_SPRITES[SPR_HERO_PORTRAIT];
    fb_rect_outline(118, HUD_Y + 4, port->w + 2, port->h + 2, SH_INK, SH_MINT);
    fb_blit_sprite(119, HUD_Y + 5, port->px, port->w, port->h, 0, 0, NULL);

    /* Segmented 1990 GB Pip Gauges for CHI & POI (zero flat office bars!) */
    int chi_pips = (g->player.chi * 13 + g->player.max_chi - 1) / (g->player.max_chi > 0 ? g->player.max_chi : 1);
    if (g->player.chi <= 0) chi_pips = 0;
    fb_text(144, HUD_Y + 3, "CHI", SH_MINT);
    gb_pip_gauge(165, HUD_Y + 4, 13, chi_pips, 4, SH_PALE, SH_TEAL);

    int poi_pips = (g->player.poise * 13 + g->player.max_poise - 1) / (g->player.max_poise > 0 ? g->player.max_poise : 1);
    if (g->player.poise <= 0) poi_pips = 0;
    fb_text(144, HUD_Y + 11, "POI", SH_MINT);
    gb_pip_gauge(165, HUD_Y + 12, 13, poi_pips, 4, SH_MINT, SH_TEAL);

    if (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count) {
        static const char *MOD_TAG[MOD_COUNT] = { "", "BL", "VL", "VN", "VP", "HV", "SW", "GT", "CR" };
        const WeaponItem *w = &g->bag[g->eq_wpn];
        if (w->mod != MOD_NONE && w->mod < MOD_COUNT) {
            snprintf(buf, sizeof(buf), "%s %s %2d", MOD_TAG[w->mod], WPN_NAMES[w->wclass], w->dur);
        } else {
            snprintf(buf, sizeof(buf), "%s %2d", WPN_NAMES[w->wclass], w->dur);
        }
        uint8_t wcol = (w->dur <= 3 && ((g->frame / 6) & 1)) ? SH_MINT : SH_PALE;
        fb_text(144, HUD_Y + 20, buf, wcol);
    } else {
        fb_text(144, HUD_Y + 20, "BARE FISTS", SH_MINT);
    }

    /* Right: Area name & Controls */
    fb_text(234, HUD_Y + 5, AREA_NAMES[g->area], SH_PALE);
    fb_text(234, HUD_Y + 14, "J:R1 K:R2 I:L2", SH_MINT);
    fb_text(234, HUD_Y + 22, "L:JUMP TAB:GR", SH_MINT);

    /* Top Boss HP + Poise Arcade Gauge with Skull Crest during Boss Fight */
    for (int i = 0; i < MAX_ENEMIES; i++) {
        const Fighter *be = &g->enemies[i];
        if (be->active && be->is_boss && be->state != ST_DEAD) {
            gb_ribbon(44, 2, 232, 22, SH_INK, SH_PALE);
            gb_icon_skull(50, 9, SH_PALE);
            fb_text(60, 7, BOSS_DEFS[g->area].name, SH_PALE);
            int bpips = 26;
            int bh = (be->hp * bpips + be->max_hp - 1) / (be->max_hp > 0 ? be->max_hp : 1);
            if (be->hp <= 0) bh = 0;
            gb_pip_gauge(162, 6, bpips, bh, 6, SH_PALE, SH_TEAL);
            int bpo = (be->poise * bpips + be->max_poise - 1) / (be->max_poise > 0 ? be->max_poise : 1);
            if (be->poise <= 0) bpo = 0;
            gb_pip_gauge(162, 15, bpips, bpo, 3, SH_MINT, SH_TEAL);
            break;
        }
    }

    /* Top arcade ribbon banner (hidden when Shrine modal is open; 3px clear gap below Boss Gauge!) */
    int banner_by = g->in_boss_fight ? 27 : 6;
    if (g->banner_timer > 0 && g->screen == GS_PLAYING) {
        int len = (int)strlen(g->banner_text);
        int bw = len * 6 + 14;
        if (bw > SCREEN_W - 14) bw = SCREEN_W - 14;
        int bx = (SCREEN_W - bw) / 2;
        gb_ribbon(bx, banner_by, bw, 14, SH_INK, SH_PALE);
        fb_text(bx + 7, banner_by + 4, g->banner_text, SH_PALE);
    }

    /* Top-right live Combo Counter badge (shifts cleanly below banner so it NEVER overlaps!) */
    if (g->screen == GS_PLAYING && g->combo_hits >= 2) {
        char cbuf[16];
        snprintf(cbuf, sizeof(cbuf), "%2d HIT!", g->combo_hits);
        int cy = (g->banner_timer > 0) ? (banner_by + 18) : banner_by;
        gb_ribbon(260, cy, 52, 12, SH_INK, SH_PALE);
        fb_text(266, cy + 3, cbuf, SH_PALE);
    }
}

void draw_title_screen(const Game *g) {
    /* Pure Classic NES/GB Attract Title Screen — FULL ARTWORK, ZERO officeware save tables! */
    memcpy(g_fb, ASSET_TITLE_PX, SCREEN_W * SCREEN_H);

    /* Bold classic NES title emblem directly over upper dark sky band (no heavy dialog box!) */
    fb_rect(0, 8, SCREEN_W, 34, SH_INK);
    fb_rect(0, 8, SCREEN_W, 2, SH_MINT);
    fb_rect(0, 40, SCREEN_W, 2, SH_MINT);
    gb_icon_flame(22, 18, g->frame, 1);
    gb_icon_flame(SCREEN_W - 29, 18, g->frame + 4, 1);
    fb_text_2x(108, 16, "SOUL FIST", SH_TEAL);
    fb_text_2x(106, 14, "SOUL FIST", SH_PALE);
    fb_text_center(32, "1990 DOUBLE DRAGON X SOULSLIKE", SH_MINT);

    /* Classic NES flashing "PUSH START BUTTON" directly over lower dark band */
    fb_rect(0, 158, SCREEN_W, 42, SH_INK);
    fb_rect(0, 158, SCREEN_W, 1, SH_TEAL);
    if (((g->frame / 18) & 1) == 0) {
        fb_text_center(166, "PUSH START BUTTON", SH_PALE);
    }
    char tbuf[48];
    snprintf(tbuf, sizeof(tbuf), "< THEME: %s >   V" SOULFIST_VERSION, fb_get_theme_name(g->theme_idx));
    fb_text_center(181, tbuf, SH_MINT);
    fb_text_center(191, "A/D:PALETTE   ENTER/J:START   ESC:QUIT", SH_TEAL);
}

void draw_file_select_screen(const Game *g) {
    /* Classic NES Legend-of-Zelda Style Full-Screen File Select (PLAY / ERASE) */
    fb_clear(SH_INK);
    fb_rect(10, 8, SCREEN_W - 20, 2, SH_PALE);
    fb_rect(10, 26, SCREEN_W - 20, 2, SH_PALE);
    gb_icon_flame(22, 14, g->frame, 1);
    gb_icon_flame(SCREEN_W - 29, 14, g->frame + 4, 1);
    fb_text_center(15, g->file_erase_mode ? "- ERASE WHICH FILE? -" : "- SELECT YOUR FIGHTER -", SH_PALE);

    static const char *SHORT_AREA[NUM_AREAS] = { "SLUMS", "BAMBOO", "CRYPTS", "KEEP" };
    const SpriteDef *hero = &ASSET_SPRITES[SPR_HERO_PORTRAIT];
    for (int i = 0; i < NUM_SAVE_SLOTS; i++) {
        int ry = 38 + i * 36;
        int sel = (g->menu_cursor == i);
        const SaveSlotInfo *si = &g->slot_info[i];
        if (sel) {
            fb_rect_outline(22, ry, SCREEN_W - 44, 30, SH_TEAL, SH_PALE);
            gb_cursor(28, ry + 12, g->frame);
        } else {
            fb_rect_outline(22, ry, SCREEN_W - 44, 30, SH_INK, SH_TEAL);
        }
        if (si->used) {
            fb_blit_sprite(40, ry + 6, hero->px, hero->w, hero->h, 0, 0, NULL);
            char top[40], bot[40];
            if (si->ng_plus > 0) {
                snprintf(top, sizeof(top), "FILE %d   NG+%d  LV%02d", i + 1, si->ng_plus, si->level);
            } else {
                snprintf(top, sizeof(top), "FILE %d   LEVEL %02d", i + 1, si->level);
            }
            snprintf(bot, sizeof(bot), "%-6s   SOULS:%05d", SHORT_AREA[si->area], si->souls);
            fb_text(68, ry + 6, top, SH_PALE);
            fb_text(68, ry + 18, bot, sel ? SH_PALE : SH_MINT);
        } else {
            gb_icon_flame(46, ry + 11, g->frame, 0);
            char line[36];
            snprintf(line, sizeof(line), "FILE %d   - NEW GAME -", i + 1);
            fb_text(68, ry + 12, line, sel ? SH_PALE : SH_MINT);
        }
    }

    /* Classic NES 4th row: ERASE FILE mode toggle */
    int esel = (g->menu_cursor == NUM_SAVE_SLOTS);
    fb_rect_outline(76, 152, SCREEN_W - 152, 16, esel ? SH_TEAL : SH_INK, esel ? SH_PALE : SH_TEAL);
    if (esel) gb_cursor(84, 157, g->frame);
    fb_text_center(157, g->file_erase_mode ? "CANCEL ERASE MODE" : "ERASE SAVE FILE", esel ? SH_PALE : SH_MINT);

    if (g->menu_msg_timer > 0) {
        fb_text_center(176, g->menu_msg, SH_PALE);
    } else {
        fb_text_center(176, "W/S:MOVE   J/ENTER:OK   ESC:TITLE", SH_MINT);
    }
}

static void intro_type_center(int y, const char *s, int max_chars, uint8_t col) {
    char buf[64];
    int len = (int)strlen(s);
    if (max_chars <= 0) return;
    if (max_chars < len) len = max_chars;
    if (len >= (int)sizeof(buf)) len = (int)sizeof(buf) - 1;
    memcpy(buf, s, (size_t)len);
    buf[len] = '\0';
    int full_w = (int)strlen(s) * 6;
    int x0 = (SCREEN_W - full_w) / 2;
    fb_text(x0, y, buf, col);
}

void draw_intro_screen(const Game *g) {
    /* 4-Scene NES-Era Pixel-Art Cinema Story Intro + Shared Pixel-Art City Map! */
    fb_clear(SH_INK);
    int sc = g->intro_scene;
    if (sc < 0) sc = 0;
    if (sc >= ASSET_INTRO_COUNT) sc = ASSET_INTRO_COUNT - 1;

    const int px = 12, py = 10;
    uint8_t frame_col = SH_PALE;
    if (sc == 2 && (g->intro_timer % 96) < 2) frame_col = SH_MINT;

    if (sc < 3) {
        /* Crisp double-line NES cinema bezel around the 296x124 pixel-art panel */
        fb_rect_outline(px - 2, py - 2, ASSET_INTRO_W + 4, ASSET_INTRO_H + 4, SH_INK, frame_col);
        fb_rect_outline(px - 1, py - 1, ASSET_INTRO_W + 2, ASSET_INTRO_H + 2, SH_INK, SH_TEAL);
        intro_blit_panel(sc, px, py, g->intro_timer);

        /* Subtle animated NES cinema accents over the pixel art (never obscuring it) */
        if (sc == 0 && g->intro_timer >= 12) {
            for (int i = 0; i < 4; i++) {
                int sx = px + 46 + ((i * 7 + (g->frame / 6)) % 18);
                int sy = py + 76 - ((g->frame + i * 11) % 30);
                fb_px(sx, sy, (i & 1) ? SH_PALE : SH_MINT);
            }
        } else if (sc == 1 && g->intro_timer >= 12) {
            for (int i = 0; i < 6; i++) {
                int sx = px + 18 + ((i * 53 + (g->frame / 3)) % (ASSET_INTRO_W - 36));
                int sy = py + 110 - ((g->frame + i * 19) % 98);
                fb_px(sx, sy, SH_PALE);
            }
        }

        static const char *LINE1[3] = {
            "THE IRON SYNDICATE SEIZED THE CITY.",
            "ONE MARTIAL ARTIST REFUSES TO KNEEL.",
            "FOUR DISTRICTS. FOUR CRIME LORDS."
        };
        static const char *LINE2[3] = {
            "CRIME GANGS RULE EVERY STREET...",
            "FISTS, FEET, AND SOUL AGAINST ALL!",
            "DEFEAT THEM ALL TO FREE THE CITY!"
        };
        int chars = (g->intro_timer > 10) ? ((g->intro_timer - 10) / 2) : 0;
        int len1 = (int)strlen(LINE1[sc]);
        intro_type_center(146, LINE1[sc], chars, SH_PALE);
        if (chars > len1 + 4) {
            intro_type_center(160, LINE2[sc], chars - len1 - 4, SH_MINT);
        }
        fb_text_center(186, "J:NEXT   ESC:SKIP", SH_TEAL);
    } else {
        /* Scene 3: Shared Pixel-Art City Overview Map with Area 1 Flashing! */
        fb_text_center(1, "CITY DISTRICTS - MISSION START", SH_PALE);
        static const int INTRO_UNL[NUM_AREAS] = { 1, 1, 1, 1 };
        draw_city_map_panel(0, INTRO_UNL, NULL, g->frame, g->intro_timer, frame_col);
        fb_text_center(144, "FIRST TARGET: AREA 1 - ASHEN SLUMS", SH_PALE);
        fb_text_center(159, "PRESS J OR ENTER TO BEGIN!", (((g->frame / 10) & 1) == 0) ? SH_PALE : SH_MINT);
        fb_text_center(186, "ESC:SKIP", SH_TEAL);
    }

    for (int p = 0; p < 4; p++) {
        fb_rect(144 + p * 9, 176, 5, 3, (p == sc) ? SH_PALE : SH_TEAL);
    }
}

void draw_char_menu(const Game *g) {
    /* Icon-Driven In-Game Equipment, Skills & Relics Loadout Screen (TAB / M / Pause)! */
    static const char *CTABS[3] = { "WEAPON BAG", "COMBO SKILLS", "RELIQUARY" };
    static const char *CSHORT[3] = { "GEAR", "SKILLS", "RELICS" };
    static const int CICONS[3] = { 0, 1, 2 };
    gb_menu_header(CTABS[g->menu_tab], g->frame);
    gb_menu_tabs_icons(CSHORT, CICONS, 3, g->menu_tab);

    char buf[48];
    if (g->menu_tab == 0) {
        /* 5x2 Visual Cartridge Weapon Grid (actual weapon sprites + tiny dur bar + E badge!) */
        for (int i = 0; i < MAX_BAG_WPNS; i++) {
            int col = i % 5, row = i / 5;
            int tx = 24 + col * 36;
            int ty = 46 + row * 40;
            int sel = (g->menu_cursor == i && i < g->bag_count) || (g->bag_count == 0 && i == 0);
            int has = (i < g->bag_count);
            fb_rect_outline(tx, ty, 33, 36, sel ? SH_TEAL : SH_INK, sel ? SH_PALE : (has ? SH_MINT : SH_TEAL));
            if (has) {
                const WeaponItem *w = &g->bag[i];
                const SpriteDef *wsp = &ASSET_SPRITES[wpn_sprite_id((WeaponClass)w->wclass)];
                fb_blit_sprite(tx + 16 - wsp->w / 2, ty + 14 - wsp->h / 2, wsp->px, wsp->w, wsp->h, 0, 0, NULL);
                int dp = (w->dur * 7 + w->max_dur - 1) / (w->max_dur > 0 ? w->max_dur : 1);
                gb_pip_gauge(tx + 3, ty + 29, 7, dp, 3, sel ? SH_PALE : SH_MINT, SH_INK);
                if (g->eq_wpn == i) {
                    fb_rect(tx + 23, ty + 2, 8, 8, SH_PALE);
                    fb_text(tx + 24, ty + 3, "E", SH_INK);
                }
            } else {
                fb_px(tx + 16, ty + 17, SH_TEAL);
            }
            if (sel && ((g->frame / 10) & 1)) {
                fb_rect_outline(tx - 1, ty - 1, 35, 38, SH_TRANSP, SH_PALE);
            }
        }
        snprintf(buf, sizeof(buf), "%d/10", g->bag_count);
        fb_text(26, 129, buf, SH_MINT);

        /* Right Showcase Pedestal with Icon-Tagged Stats */
        fb_rect_outline(208, 44, 88, 92, SH_INK, SH_MINT);
        if (g->bag_count == 0) {
            gb_icon_fist(248, 58, SH_PALE);
            fb_text(219, 72, "BARE HANDS", SH_PALE);
            fb_text(221, 86, "FARM RARE", SH_MINT);
            fb_text(225, 96, "WEAPONS!", SH_MINT);
        } else if (g->menu_cursor < g->bag_count) {
            const WeaponItem *sw = &g->bag[g->menu_cursor];
            const SpriteDef *wsp = &ASSET_SPRITES[wpn_sprite_id((WeaponClass)sw->wclass)];
            fb_rect_outline(218, 50, 68, 30, SH_TEAL, SH_PALE);
            fb_blit_sprite(252 - wsp->w / 2, 65 - wsp->h / 2, wsp->px, wsp->w, wsp->h, 0, 0, NULL);
            gb_format_mod_name(buf, sizeof(buf), sw->mod, WPN_NAMES[sw->wclass]);
            fb_text(213, 84, buf, SH_PALE);
            int dpips = (sw->dur * 10 + sw->max_dur - 1) / (sw->max_dur > 0 ? sw->max_dur : 1);
            gb_pip_gauge(214, 95, 10, dpips, 4, SH_PALE, SH_TEAL);
            gb_icon_sword(214, 104, SH_PALE);
            snprintf(buf, sizeof(buf), "+%d", WPN_BASE_DMG[sw->wclass] + sw->tier * 2);
            fb_text(224, 105, buf, SH_PALE);
            snprintf(buf, sizeof(buf), "D:%d/%d", sw->dur, sw->max_dur);
            fb_text(250, 105, buf, SH_MINT);
            snprintf(buf, sizeof(buf), "T%d%s", sw->tier, (g->eq_wpn == g->menu_cursor) ? " EQUIPPED" : "");
            fb_text(214, 119, buf, SH_PALE);
        }
        fb_text_center(146, "J:EQUIP  K:DROP  A/D:PAGE", SH_MINT);
    } else if (g->menu_tab == 1) {
        /* 6 Combo Skill Slots + Interactive Owned-Skill Picker! */
        for (int i = 0; i < 6; i++) {
            int ry = 43 + i * 14;
            int sel = (g->menu_cursor == i);
            const SkillItem *sk = &g->skills[i];
            fb_rect_outline(24, ry, 272, 12, sel ? SH_TEAL : SH_INK, sel ? SH_PALE : SH_TEAL);
            if (sel && !g->menu_confirm) gb_cursor(27, ry + 3, g->frame);
            int pat = i % 3;
            if (pat == 0) { gb_arrow_px(36, ry + 3, 0, SH_PALE); gb_arrow_px(43, ry + 3, 0, SH_PALE); }
            else if (pat == 1) { gb_arrow_px(36, ry + 3, 2, SH_PALE); gb_arrow_px(43, ry + 3, 1, SH_PALE); }
            else { gb_arrow_px(36, ry + 3, 2, SH_PALE); gb_arrow_px(43, ry + 3, 0, SH_PALE); }
            gb_keycap(52, ry + 1, (i < 3) ? 'J' : 'K', sel);
            if (sk->id != SK_NONE) {
                gb_format_mod_name(buf, sizeof(buf), sk->mod, SKILL_NAMES[sk->id]);
                fb_text(66, ry + 3, buf, sel ? SH_PALE : SH_MINT);
            } else {
                fb_text(66, ry + 3, "EMPTY SCROLL SLOT", SH_TEAL);
            }
        }
        /* Interactive Owned-Skill Picker Overlay when J pressed on a slot! */
        if (g->menu_confirm) {
            uint8_t choices[8];
            int cn = game_get_branch_skills(g, g->menu_cursor >= 3, choices);
            gb_panel(54, 42, SCREEN_W - 108, 96, SH_INK);
            fb_text_center(49, (g->menu_cursor < 3) ? "EQUIP PUNCH SKILL" : "EQUIP KICK SKILL", SH_PALE);
            int vis = 5;
            int st = gb_scroll_start(g->char_pick_cursor, cn, vis);
            for (int r = 0; r < vis && (st + r) < cn; r++) {
                int ci = st + r;
                int py = 61 + r * 12;
                int psel = (g->char_pick_cursor == ci);
                if (psel) {
                    fb_rect(62, py - 1, SCREEN_W - 124, 10, SH_TEAL);
                    gb_cursor(65, py + 1, g->frame);
                }
                uint8_t sid = choices[ci];
                if (sid == SK_NONE) {
                    fb_text(74, py + 1, "(UNEQUIP / EMPTY)", psel ? SH_PALE : SH_MINT);
                } else {
                    gb_format_mod_name(buf, sizeof(buf), g->skill_mod[sid], SKILL_NAMES[sid]);
                    fb_text(74, py + 1, buf, psel ? SH_PALE : SH_MINT);
                }
            }
            fb_text_center(125, "W/S:PICK  J:EQUIP  ESC:BACK", SH_MINT);
        } else if (g->menu_msg_timer > 0) {
            fb_text_center(132, g->menu_msg, SH_PALE);
        }
        fb_text_center(146, "W/S:SLOT  J:EQUIP SKILL  A/D:PAGE", SH_MINT);
    } else {
        /* 4x3 Visual Relic Shrine Grid with glowing relic sprites! */
        int col_cnt = 0;
        for (int i = 0; i < ART_COUNT; i++) if (g->art_collected[i]) col_cnt++;
        const SpriteDef *rsp = &ASSET_SPRITES[SPR_DROP_RELIC];
        for (int idx = 0; idx < ART_COUNT; idx++) {
            int col = idx % 4, row = idx / 4;
            int tx = 24 + col * 44;
            int ty = 43 + row * 26;
            int sel = (g->menu_cursor == idx);
            int own = g->art_collected[idx];
            fb_rect_outline(tx, ty, 40, 23, sel ? SH_TEAL : SH_INK, sel ? SH_PALE : (own ? SH_MINT : SH_TEAL));
            if (own) {
                fb_blit_sprite(tx + 20 - rsp->w / 2, ty + 11 - rsp->h / 2, rsp->px, rsp->w, rsp->h, 0, 0, NULL);
            } else {
                fb_text(tx + 14, ty + 9, "??", SH_TEAL);
            }
            if (sel && ((g->frame / 10) & 1)) fb_rect_outline(tx - 1, ty - 1, 42, 25, SH_TRANSP, SH_PALE);
        }

        fb_rect_outline(204, 43, 92, 74, SH_INK, SH_MINT);
        snprintf(buf, sizeof(buf), "%d/%d FOUND", col_cnt, ART_COUNT);
        fb_text(216, 49, buf, SH_MINT);
        if (g->art_collected[g->menu_cursor]) {
            fb_rect_outline(230, 59, 40, 30, SH_TEAL, SH_PALE);
            fb_blit_sprite(250 - rsp->w / 2, 74 - rsp->h / 2, rsp->px, rsp->w, rsp->h, 0, 0, NULL);
            fb_text(229, 98, "OWNED!", SH_PALE);
        } else {
            fb_rect_outline(230, 59, 40, 30, SH_INK, SH_TEAL);
            fb_text(244, 71, "??", SH_TEAL);
            fb_text(228, 98, "HIDDEN", SH_TEAL);
        }
        fb_rect_outline(24, 121, 272, 18, SH_INK, SH_TEAL);
        if (g->art_collected[g->menu_cursor]) {
            fb_text(30, 127, ART_NAMES[g->menu_cursor], SH_PALE);
            fb_text(136, 127, ART_DESCS[g->menu_cursor], SH_MINT);
        } else {
            fb_text(30, 127, "EXPLORE AREAS TO UNCOVER THIS RELIC!", SH_MINT);
        }
        fb_text_center(146, "W/S:BROWSE  A/D:PAGE  TAB/ESC:EXIT", SH_MINT);
    }
}

void draw_shrine_menu(const Game *g) {
    /* Focused Bonfire: ONLY Rest/Upgrade, Teleport, and Boss Rematch (Shrine 1 after Boss KO ONLY!) */
    int can_rematch = (g->active_shrine_idx == 1 && g->boss_defeated[g->area]);
    int tab_cnt = can_rematch ? 3 : 2;
    static const char *TABS[3] = { "SOUL ALTAR", "BONFIRE WARP", "BOSS REMATCH" };
    static const char *SHORT_T[3] = { "ALTAR", "WARP", "BOSS" };
    static const int SICONS[3] = { 3, 4, 5 };
    gb_menu_header(TABS[g->menu_tab < tab_cnt ? g->menu_tab : 0], g->frame);
    gb_menu_tabs_icons(SHORT_T, SICONS, tab_cnt, g->menu_tab);

    char buf[48];
    int cost = 100 + g->level * 65;
    if (g->menu_tab == 0) {
        const SpriteDef *port = &ASSET_SPRITES[SPR_HERO_PORTRAIT];
        fb_rect_outline(24, 43, port->w + 6, port->h + 6, SH_TEAL, SH_PALE);
        fb_blit_sprite(27, 46, port->px, port->w, port->h, 0, 0, NULL);
        snprintf(buf, sizeof(buf), "LV%02d", g->level);
        fb_text(25, 74, buf, SH_PALE);
        const SpriteDef *lan = &ASSET_SPRITES[SPR_LANTERN];
        fb_blit_sprite(28, 86, lan->px, lan->w, lan->h, 0, 0, NULL);
        snprintf(buf, sizeof(buf), "%d", g->souls);
        fb_text(22, 102, buf, SH_PALE);
        snprintf(buf, sizeof(buf), "/%d", cost);
        fb_text(22, 111, buf, (g->souls >= cost) ? SH_MINT : SH_TEAL);

        const char *anames[5] = { "VIG", "STR", "AGI", "GRD", "SPI" };
        int avals[5] = { g->attr_vig, g->attr_str, g->attr_agi, g->attr_grd, g->attr_spi };
        int cur_s[5] = {
            100 + g->attr_vig * 15,
            9 + g->attr_str * 3,
            14 + g->attr_agi * 3,
            40 + g->attr_grd * 8 + (g->art_collected[ART_IRON_LOTUS] ? 15 : 0),
            100 + g->attr_spi * 12
        };
        int nxt_s[5] = { cur_s[0] + 15, cur_s[1] + 3, cur_s[2] + 3, cur_s[3] + 8, cur_s[4] + 12 };
        const char *slbl[5] = { "HP ", "ARM", "LEG", "POI", "CHI" };
        for (int i = 0; i < 5; i++) {
            int ry = 44 + i * 13;
            int sel = (g->menu_cursor == i);
            if (sel) {
                fb_rect(64, ry - 1, 232, 10, SH_TEAL);
                gb_cursor(66, ry + 1, g->frame);
            }
            uint8_t ic = sel ? SH_PALE : SH_MINT;
            if (i == 0) gb_icon_heart(74, ry + 1, ic);
            else if (i == 1) gb_icon_fist(74, ry + 1, ic);
            else if (i == 2) gb_icon_boot(74, ry + 1, ic);
            else if (i == 3) gb_icon_shield(74, ry + 1, ic);
            else gb_icon_star(74, ry + 1, ic);
            snprintf(buf, sizeof(buf), "%s %2d", anames[i], avals[i]);
            fb_text(84, ry + 1, buf, ic);
            gb_pip_gauge(126, ry + 2, 10, avals[i] > 10 ? 10 : avals[i], 5, sel ? SH_PALE : SH_MINT, SH_INK);
            snprintf(buf, sizeof(buf), "%s %3d>%3d", slbl[i], cur_s[i], nxt_s[i]);
            fb_text(172, ry + 1, buf, ic);
        }
        int rsel = (g->menu_cursor == 5);
        fb_rect_outline(64, 112, 232, 14, rsel ? SH_TEAL : SH_INK, rsel ? SH_PALE : SH_MINT);
        if (rsel) gb_cursor(68, 117, g->frame);
        gb_icon_flame(76, 115, g->frame, 1);
        fb_text(88, 116, "REST & RESPAWN AREA (HEAL)", rsel ? SH_PALE : SH_MINT);
        if (g->menu_msg_timer > 0) {
            fb_text(64, 130, g->menu_msg, SH_PALE);
        }
        fb_text_center(146, "W/S:SEL  J:OK  A/D:PAGE  ESC:EXIT", SH_MINT);
    } else if (g->menu_tab == 1) {
        int wa[NUM_AREAS * SHRIN_PER_AREA], ws[NUM_AREAS * SHRIN_PER_AREA];
        int warp_n = 0;
        for (int a = 0; a < NUM_AREAS; a++) {
            for (int s = 0; s < SHRIN_PER_AREA; s++) {
                if (g->shrine_found[a][s]) { wa[warp_n] = a; ws[warp_n] = s; warp_n++; }
            }
        }
        int total = warp_n + 1;
        int vis = 5;
        int start = gb_scroll_start(g->menu_cursor, total, vis);
        for (int row = 0; row < vis && (start + row) < total; row++) {
            int idx = start + row;
            int ry = 46 + row * 17;
            int sel = (g->menu_cursor == idx);
            fb_rect_outline(26, ry, 256, 14, sel ? SH_TEAL : SH_INK, sel ? SH_PALE : SH_TEAL);
            if (sel) gb_cursor(30, ry + 4, g->frame);
            if (idx < warp_n) {
                gb_icon_flame(38, ry + 3, g->frame + row * 3, 1);
                snprintf(buf, sizeof(buf), "%-14s BONFIRE %d", AREA_NAMES[wa[idx]], ws[idx] + 1);
                fb_text(50, ry + 4, buf, sel ? SH_PALE : SH_MINT);
                if (g->boss_defeated[wa[idx]]) gb_icon_skull(268, ry + 3, SH_PALE);
            } else {
                gb_icon_diamond(38, ry + 4, 1);
                fb_text(50, ry + 4, "OPEN OVERWORLD JOURNEY MAP", sel ? SH_PALE : SH_MINT);
            }
        }
        if (start > 0) gb_arrow_px(288, 48, 1, SH_PALE);
        if (start + vis < total) gb_arrow_px(288, 120, 2, SH_PALE);
        fb_text_center(146, "W/S:SEL  J:WARP  A/D:PAGE  ESC:EXIT", SH_MINT);
    } else {
        /* Boss Rematch Challenge Pedestal (ONLY shown at Shrine 1 after Boss KO!) */
        const EnemyDef *bdef = &BOSS_DEFS[g->area];
        SpriteId bsid = (g->area == 0) ? SPR_ABOBO_IDLE :
                        (g->area == 1) ? SPR_WILLIAMS_IDLE :
                        (g->area == 2) ? SPR_ROPER_IDLE : SPR_HERO_BLITZ;
        const SpriteDef *bsp = &ASSET_SPRITES[bsid];
        fb_rect_outline(26, 46, 72, 76, SH_TEAL, SH_PALE);
        fb_blit_sprite(62 - bsp->w / 2, 114 - bsp->h, bsp->px, bsp->w, bsp->h, 0, 0, REMAP_BOSS);

        gb_icon_skull(108, 50, SH_PALE);
        fb_text(119, 50, bdef->name, SH_PALE);
        snprintf(buf, sizeof(buf), "BOUNTY: %d SOULS", bdef->souls);
        fb_text(108, 64, buf, SH_MINT);
        fb_rect_outline(108, 82, 184, 18, SH_TEAL, SH_PALE);
        gb_cursor(113, 88, g->frame);
        fb_text(122, 88, "J: REMATCH BOSS (LOOT!)", SH_PALE);
        fb_text(108, 108, "BOSS DEATHS KEEP SOULS SAFE!", SH_MINT);
        fb_text_center(146, "A/D:PAGE   ESC:EXIT", SH_MINT);
    }
}

void draw_overworld_screen(const Game *g) {
    /* Reuses the exact same pixel-art City Overview Map panel as Intro Scene 3! */
    fb_clear(SH_INK);
    fb_text_center(1, "WORLD JOURNEY MAP", SH_PALE);

    int unlocked[NUM_AREAS];
    int cleared[NUM_AREAS];
    for (int a = 0; a < NUM_AREAS; a++) {
        unlocked[a] = (g->shrine_found[a][0] || g->shrine_found[a][1]) ? 1 : 0;
        cleared[a] = g->boss_defeated[a] ? 1 : 0;
    }

    int sa = g->menu_cursor;
    if (sa < 0 || sa >= NUM_AREAS) sa = 0;
    draw_city_map_panel(sa, unlocked, cleared, g->frame, 180, SH_PALE);

    /* Bottom Region Plaque for Selected Area */
    int sunlock = unlocked[sa];
    int sfound = (g->shrine_found[sa][0] ? 1 : 0) + (g->shrine_found[sa][1] ? 1 : 0);
    fb_rect_outline(12, 140, SCREEN_W - 24, 34, SH_TEAL, SH_PALE);
    char buf[48];
    snprintf(buf, sizeof(buf), "AREA %d: %s", sa + 1, AREA_NAMES[sa]);
    fb_text(22, 147, buf, SH_PALE);
    const char *st = cleared[sa] ? "BOSS VANQUISHED" : (sunlock ? "PATH OPEN" : "LOCKED");
    snprintf(buf, sizeof(buf), "BONFIRES:%d/2   %s", sfound, st);
    fb_text(22, 160, buf, sunlock ? SH_PALE : SH_MINT);

    fb_text_center(183, "A/D:AREA   J:TRAVEL   ESC:BACK", SH_MINT);
}

void draw_victory_screen(const Game *g) {
    fb_clear(SH_INK);
    gb_panel(14, 10, SCREEN_W - 28, SCREEN_H - 20, SH_TEAL);
    gb_panel(30, 18, SCREEN_W - 60, 38, SH_INK);
    gb_icon_flame(44, 30, g->frame, 1);
    gb_icon_flame(SCREEN_W - 51, 30, g->frame + 4, 1);
    fb_text_2x(113, 29, "VICTORY!", SH_PALE);

    char buf[48];
    int arts = 0;
    for (int i = 0; i < ART_COUNT; i++) if (g->art_collected[i]) arts++;
    gb_panel(30, 62, SCREEN_W - 60, 56, SH_INK);
    const SpriteDef *hsp = &ASSET_SPRITES[SPR_HERO_IDLE];
    fb_blit_sprite(44, 110 - hsp->h, hsp->px, hsp->w, hsp->h, 0, 0, NULL);
    snprintf(buf, sizeof(buf), "CYCLE: NG+%d   LV:%02d", g->ng_plus, g->level);
    fb_text(86, 72, buf, SH_PALE);
    snprintf(buf, sizeof(buf), "SOULS: %05d", g->souls);
    fb_text(86, 86, buf, SH_MINT);
    snprintf(buf, sizeof(buf), "RELICS: %d/%d", arts, ART_COUNT);
    fb_text(86, 100, buf, SH_PALE);

    gb_panel(48, 126, SCREEN_W - 96, 46, SH_INK);
    fb_rect_outline(56, 134, SCREEN_W - 112, 13, (g->menu_cursor == 0) ? SH_TEAL : SH_INK, (g->menu_cursor == 0) ? SH_PALE : SH_TEAL);
    fb_rect_outline(56, 151, SCREEN_W - 112, 13, (g->menu_cursor == 1) ? SH_TEAL : SH_INK, (g->menu_cursor == 1) ? SH_PALE : SH_TEAL);
    gb_cursor(60, (g->menu_cursor == 0) ? 138 : 155, g->frame);
    snprintf(buf, sizeof(buf), "BEGIN NG+%d (KEEP GEAR)", g->ng_plus + 1);
    fb_text(70, 138, buf, g->menu_cursor == 0 ? SH_PALE : SH_MINT);
    fb_text(70, 155, "SAVE & QUIT TO TITLE", g->menu_cursor == 1 ? SH_PALE : SH_MINT);
}

void draw_pause_menu(const Game *g) {
    gb_panel(44, 28, SCREEN_W - 88, 114, SH_INK);
    gb_icon_flame(58, 37, g->frame, 1);
    gb_icon_flame(SCREEN_W - 65, 37, g->frame + 4, 1);
    fb_text_center(38, "PAUSED", SH_PALE);

    const SpriteDef *port = &ASSET_SPRITES[SPR_HERO_PORTRAIT];
    fb_rect_outline(56, 56, port->w + 4, port->h + 4, SH_TEAL, SH_PALE);
    fb_blit_sprite(58, 58, port->px, port->w, port->h, 0, 0, NULL);

    char tlbl[32];
    snprintf(tlbl, sizeof(tlbl), "THEME: %s", fb_get_theme_name(g->theme_idx));
    const char *opts[4] = { "RESUME FIGHT", "GEAR & SKILLS (TAB)", tlbl, "SAVE & QUIT" };
    for (int i = 0; i < 4; i++) {
        int ry = 54 + i * 20;
        int sel = (g->menu_cursor == i);
        uint8_t fg = sel ? SH_PALE : SH_MINT;
        fb_rect_outline(86, ry, 178, 16, sel ? SH_TEAL : SH_INK, sel ? SH_PALE : SH_TEAL);
        if (sel) gb_cursor(90, ry + 5, g->frame);
        if (i == 0) gb_icon_play(99, ry + 4, fg);
        else if (i == 1) gb_icon_sword(99, ry + 4, fg);
        else if (i == 2) gb_icon_palette(99, ry + 4);
        else gb_icon_exit(99, ry + 4, fg);
        fb_text(110, ry + 5, opts[i], fg);
    }
}

void draw_game_over_screen(const Game *g) {
    gb_panel(32, 36, SCREEN_W - 64, 92, SH_INK);
    fb_text_2x(106, 48, "YOU DIED", SH_PALE);

    /* Visual Soul Lantern sprite (or Skull Crest on Boss Fight) */
    if (g->lantern_dropped_this_death) {
        const SpriteDef *lan = &ASSET_SPRITES[SPR_LANTERN];
        fb_blit_sprite(SCREEN_W / 2 - lan->w / 2, 70, lan->px, lan->w, lan->h, 0, 0, NULL);
    } else {
        gb_icon_skull(SCREEN_W / 2 - 3, 74, SH_MINT);
    }
    const char *sub = g->in_boss_fight ? "SOULS KEPT SAFE (BOSS FIGHT)!" :
                      (g->lantern_dropped_this_death ? "SOUL LANTERN LEFT BEHIND!" : "NO SOULS LOST!");
    fb_text_center(90, sub, SH_MINT);
    fb_text_center(108, "PRESS J OR ENTER TO RISE", SH_PALE);
}
