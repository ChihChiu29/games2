#include "soulfist.h"
#include "assets_data.h"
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

static SpriteId wpn_sprite_id(WeaponClass wc) {
    switch (wc) {
        case WPN_DAO:     return SPR_WPN_DAO;
        case WPN_KATANA:  return SPR_WPN_KATANA;
        case WPN_STAFF:   return SPR_WPN_STAFF;
        case WPN_HALBERD: return SPR_WPN_HALBERD;
        case WPN_WHIP:    return SPR_WPN_WHIP;
        case WPN_CLAWS:   return SPR_WPN_CLAWS;
        case WPN_HAMMER:  return SPR_WPN_HAMMER;
        case WPN_SAI:     return SPR_WPN_SAI;
        case WPN_BOMB:    return SPR_WPN_BOMB;
        case WPN_SHIELD:  return SPR_WPN_SHIELD;
        default:          return SPR_WPN_DAO;
    }
}

void draw_shrine(const Game *g, float wx, int discovered) {
    int sx = (int)(wx - g->cam_x);
    if (sx < -36 || sx > SCREEN_W + 36) return;
    int sy = SHRINE_Y; /* Freestanding Soul Bonfire right in the middle of the street lane! */

    /* Grounded octagonal stone hearth ring on the #E1F8D0 street */
    fb_rect_outline(sx - 20, sy - 4, 40, 10, SH_MINT, SH_INK);
    fb_rect_outline(sx - 15, sy - 2, 30, 6, SH_TEAL, SH_INK);
    fb_rect(sx - 10, sy, 20, 2, SH_PALE);
    /* Corner stone rivets for crisp 1990 GB sanctuary feel */
    fb_rect(sx - 18, sy - 2, 2, 2, SH_PALE);
    fb_rect(sx + 16, sy - 2, 2, 2, SH_PALE);
    fb_rect(sx - 18, sy + 2, 2, 2, SH_TEAL);
    fb_rect(sx + 16, sy + 2, 2, 2, SH_TEAL);

    const SpriteDef *base = &ASSET_SPRITES[SPR_SHRINE_BASE];
    draw_shadow(sx, sy + 2, 13);
    fb_blit_sprite(sx - base->w / 2, sy - base->h + 2, base->px, base->w, base->h, 0, 0, NULL);

    /* Coiled Soul Sword rising out of the bonfire brazier (crisp dark outline for pale street contrast) */
    fb_rect(sx - 2, sy - base->h - 15, 4, 16, SH_INK);
    fb_rect(sx - 1, sy - base->h - 14, 2, 14, SH_PALE);
    fb_rect(sx - 5, sy - base->h - 11, 10, 4, SH_INK);
    fb_rect(sx - 4, sy - base->h - 10, 8, 2, SH_MINT);

    /* Flickering 5 FPS Game Boy Bonfire flame + rising pixel embers! */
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
        /* Unlit bonfire pulsing ember cue so players spot it immediately */
        fb_rect_outline(sx - 3, sy - base->h - 3, 6, 5, SH_PALE, SH_INK);
    }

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
        /* Distant landmark sign so Bonfires are never missed while scrolling! */
        const char *tag = discovered ? "BONFIRE" : "UNLIT FIRE";
        int lw = (int)strlen(tag) * 6;
        int bx = sx - lw / 2 - 3;
        if (bx >= 2 && bx + lw + 6 <= SCREEN_W - 2) {
            fb_rect_outline(bx, sy - 45, lw + 6, 9, SH_INK, SH_MINT);
            fb_text(bx + 3, sy - 43, tag, SH_PALE);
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

void draw_fighter(const Game *g, const Fighter *f) {
    if (!f->active) return;
    if (f->spawn_timer > 0 && !gb_blink_vis(f->spawn_timer, g->frame, 1)) return;
    if (f->state == ST_DEAD && f->state_timer <= 32 && !gb_blink_vis(f->state_timer, g->frame, 0)) return;
    if (f->invuln > 0 && ((g->frame / 2) & 1) && f->state != ST_PARRY_OK && f->state != ST_SKILL) return;

    int sx = (int)(f->x - g->cam_x);
    int sy = (int)(f->y - f->z);
    if (sx < -52 || sx > SCREEN_W + 52) return;

    const EnemyDef *def = f->is_player ? NULL : (f->is_boss ? &BOSS_DEFS[g->area] : &ENEMY_DEFS[f->def_idx]);
    int flip_x = (f->facing < 0);
    int flash = (f->state == ST_HURT && (g->frame & 1)) || (f->state == ST_WINDUP && ((g->frame / 2) & 1));
    const uint8_t *remap = NULL;

    SpriteId sid = SPR_HERO_IDLE;
    int draw_slash = 0;

    if (f->is_player) {
        switch (f->state) {
            case ST_WALK:      sid = (((f->anim_timer / 10) & 1) ? SPR_HERO_WALK : SPR_HERO_IDLE); break;
            case ST_PUNCH1:
            case ST_PUNCH2:    sid = SPR_HERO_PUNCH; break;
            case ST_PUNCH3:    sid = SPR_HERO_UPPERCUT; break;
            case ST_KICK1:
            case ST_KICK2:     sid = SPR_HERO_KICK; break;
            case ST_JUMP:      sid = SPR_HERO_WALK; break;
            case ST_AIR_PUNCH: sid = SPR_HERO_PUNCH; break;
            case ST_AIR_KICK:  sid = SPR_HERO_JUMPKICK; break;
            case ST_SKILL:
                if (f->active_skill.id == SK_DRAGON_UPPER || f->active_skill.id == SK_HURRICANE_UP ||
                    f->active_skill.id == SK_METEOR_FIST) sid = SPR_HERO_UPPERCUT;
                else if (f->active_skill.id == SK_TORNADO_KICK || f->active_skill.id == SK_LOTUS_SWEEP ||
                         f->active_skill.id == SK_GALE_SLIDE) sid = SPR_HERO_KICK;
                else sid = SPR_HERO_BLITZ;
                break;
            case ST_HURT:
            case ST_STUNNED:   sid = SPR_HERO_HURT; break;
            case ST_KNOCKDOWN:
            case ST_DEAD:      sid = SPR_HERO_DOWN; break;
            default:           sid = SPR_HERO_IDLE; break;
        }
        if (f->state == ST_PUNCH1 || f->state == ST_PUNCH2 || f->state == ST_PUNCH3 || f->state == ST_SKILL) {
            if (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count && g->bag[g->eq_wpn].wclass != WPN_BOMB) {
                draw_slash = 1;
            }
        }
    } else {
        int ch = def->chassis;
        int attacking = (f->state == ST_PUNCH1 || f->state == ST_CHARGE || f->state == ST_SLAM || f->state == ST_WINDUP);
        int down = (f->state == ST_KNOCKDOWN || f->state == ST_DEAD);
        if (f->is_boss && g->area == AREA_CITADEL) {
            /* Final Boss SHADOW JIMMY: dark martial-arts twin of the Hero! */
            sid = down ? SPR_HERO_DOWN : (f->state == ST_CHARGE ? SPR_HERO_BLITZ : (f->state == ST_SLAM ? SPR_HERO_UPPERCUT : (attacking ? SPR_HERO_KICK : SPR_HERO_IDLE)));
        } else if (f->is_boss && g->area == AREA_BAMBOO) {
            /* Area 1 Boss MASTER CHIN: lean male martial arts master (not female Linda!) */
            sid = down ? SPR_WILLIAMS_DOWN : (attacking ? SPR_WILLIAMS_ATK : SPR_WILLIAMS_IDLE);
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
    int draw_x = sx - sp->w / 2;
    int draw_y = sy - sp->h + 2 + bob;

    /* Crisp 1990 GB sprite blit! */
    fb_blit_sprite(draw_x, draw_y, sp->px, sp->w, sp->h, flip_x, flash, remap);

    /* Per-sprite/pose anchored Modular Headgear Overlay for standing enemies & bosses */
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
        fb_blit_sprite(sx + hx_off - hsp->w / 2, draw_y + hy_off, hsp->px, hsp->w, hsp->h, flip_x, flash, NULL);
    }

    /* Per-Pose Hand-Anchored Weapon Sprite + Slash Arc (hidden on pure kicks!) */
    WeaponClass wc = WPN_NONE;
    if (!is_down) {
        if (f->is_player && g->eq_wpn >= 0 && g->eq_wpn < g->bag_count) wc = (WeaponClass)g->bag[g->eq_wpn].wclass;
        else if (!f->is_player) wc = (WeaponClass)f->held_wpn.wclass;

        int is_kick_pose = (f->state == ST_KICK1 || f->state == ST_KICK2 || f->state == ST_AIR_KICK);
        if (wc != WPN_NONE && !is_kick_pose) {
            const SpriteDef *wsp = &ASSET_SPRITES[wpn_sprite_id(wc)];
            /* Exact hand/fist anchor relative to (sx, draw_y) for facing == +1 */
            int hand_x = 8, hand_y = sp->h / 2;
            switch (sid) {
                case SPR_HERO_IDLE:     hand_x = 8;  hand_y = 19; break;
                case SPR_HERO_WALK:     hand_x = 9;  hand_y = 18; break;
                case SPR_HERO_PUNCH:    hand_x = 17; hand_y = 15; break;
                case SPR_HERO_UPPERCUT: hand_x = 11; hand_y = 9;  break;
                case SPR_HERO_BLITZ:    hand_x = 17; hand_y = 16; break;
                case SPR_HERO_HURT:     hand_x = 5;  hand_y = 19; break;
                case SPR_WILLIAMS_IDLE: hand_x = 7;  hand_y = 19; break;
                case SPR_WILLIAMS_ATK:  hand_x = 15; hand_y = 16; break;
                case SPR_ROPER_IDLE:    hand_x = 8;  hand_y = 20; break;
                case SPR_ROPER_ATK:     hand_x = 16; hand_y = 17; break;
                case SPR_LINDA_IDLE:    hand_x = 6;  hand_y = 18; break;
                case SPR_LINDA_ATK:     hand_x = 14; hand_y = 16; break;
                case SPR_ABOBO_IDLE:    hand_x = 11; hand_y = 23; break;
                case SPR_ABOBO_ATK:     hand_x = 14; hand_y = 14; break;
                default: break;
            }
            if (f->state == ST_BLOCK || f->state == ST_PARRY_OK) {
                hand_x += 2; hand_y -= 2;
            }
            /* Exact handle/grip pixel inside weapon sprite (facing == +1) */
            int grip_x = 2, grip_y = wsp->h - 3;
            if (wc == WPN_SHIELD)     { grip_x = wsp->w / 2; grip_y = wsp->h / 2; }
            else if (wc == WPN_BOMB)  { grip_x = wsp->w / 2; grip_y = wsp->h / 2 + 1; }
            else if (wc == WPN_CLAWS) { grip_x = 3; grip_y = wsp->h - 3; }

            int wx = flip_x ? (sx - hand_x - (wsp->w - 1 - grip_x)) : (sx + hand_x - grip_x);
            int wy = draw_y + hand_y - grip_y;
            fb_blit_sprite(wx, wy, wsp->px, wsp->w, wsp->h, flip_x, 0, NULL);
        }
        if (draw_slash) {
            const SpriteDef *sl = &ASSET_SPRITES[SPR_SLASH_ARC];
            int slx = flip_x ? (sx - 22 - sl->w / 2) : (sx + 22 - sl->w / 2);
            fb_blit_sprite(slx, sy - sp->h / 2 - sl->h / 2 - 2, sl->px, sl->w, sl->h, flip_x, 0, NULL);
        }
        /* Distinct visual motion trails for Punch Uppercut vs Heavy Kicks on pale street! */
        if (f->is_player && f->state == ST_PUNCH3 && f->state_timer >= 4 && f->state_timer <= 9) {
            int ux = sx + f->facing * 14;
            fb_rect(ux, draw_y + 2, 2, 12, SH_INK);
            fb_rect(ux + f->facing * 2, draw_y + 5, 2, 8, SH_TEAL);
        } else if (f->is_player && f->state == ST_KICK1 && f->state_timer >= 6 && f->state_timer <= 11) {
            /* Long-reach thrust kick shock-streak */
            int kx = flip_x ? (sx - 32) : (sx + 16);
            fb_rect(kx, sy - 18, 16, 2, SH_INK);
            fb_rect(kx + (flip_x ? 4 : 0), sy - 15, 12, 2, SH_TEAL);
        } else if (f->is_player && f->state == ST_KICK2 && f->state_timer >= 7 && f->state_timer <= 14) {
            /* Wide sweeping roundhouse crescent arc */
            int kx = flip_x ? (sx - 36) : (sx + 14);
            fb_rect(kx, sy - 22, 22, 2, SH_INK);
            fb_rect(kx + (flip_x ? -2 : 4), sy - 19, 20, 3, SH_TEAL);
            fb_rect(kx + (flip_x ? 2 : 0), sy - 15, 18, 2, SH_INK);
        }
    }

    /* Block / Parry Guard Indicator:
     * - Bare-handed shows forearm guard brace; weapon/shield guard uses the shifted weapon sprite itself!
     * - Active parry window draws a high-contrast SH_INK + SH_TEAL corner glint that POPS on the #E1F8D0 street! */
    if (!is_down && (f->state == ST_BLOCK || f->state == ST_PARRY_OK)) {
        int gx = sx + f->facing * 11;
        int gy = sy - sp->h / 2 - 7;
        if (wc == WPN_NONE) {
            fb_rect_outline(gx - 2, gy, 5, 14, SH_MINT, SH_INK);
        }
        if (f->parry_window > 0 || f->state == ST_PARRY_OK) {
            fb_rect_outline(gx - 6, gy - 3, 13, 20, SH_TRANSP, SH_INK);
            fb_rect(gx - 5, gy - 2, 2, 2, SH_TEAL);
            fb_rect(gx + 4, gy - 2, 2, 2, SH_TEAL);
            fb_rect(gx - 5, gy + 14, 2, 2, SH_TEAL);
            fb_rect(gx + 4, gy + 14, 2, 2, SH_TEAL);
        }
    }

    /* Stunned / Poise-Broken indicator above head */
    if (f->state == ST_STUNNED) {
        int ox = ((g->frame / 6) & 1) ? 4 : -4;
        fb_text_outline(sx - 14 + ox, draw_y - 9, "*STUN*", SH_PALE, SH_INK);
    }

    /* Enemy mini HP bar above head (crisp SH_PALE fill on SH_TEAL bg inside SH_INK frame!) */
    if (!f->is_player && !f->is_boss && !is_down && (f->elite || f->hp < f->max_hp)) {
        int bw = 22;
        int bx = sx - bw / 2;
        int by = draw_y - 8;
        int fill = (f->hp * (bw - 2)) / (f->max_hp > 0 ? f->max_hp : 1);
        fb_rect_outline(bx, by, bw, 5, SH_TEAL, SH_INK);
        if (fill > 0) fb_rect(bx + 1, by + 1, fill, 3, SH_PALE);
    }
}

void draw_projectile(const Game *g, const Projectile *pr) {
    if (!pr->active) return;
    int sx = (int)(pr->x - g->cam_x);
    int sy = (int)(pr->y - pr->z);
    if (sx < -28 || sx > SCREEN_W + 28) return;
    int flip_x = (pr->vx < 0);

    if (pr->kind == 1) {
        const SpriteDef *sp = &ASSET_SPRITES[SPR_WPN_BOMB];
        draw_shadow(sx, (int)pr->y, 5);
        fb_blit_sprite(sx - sp->w / 2, sy - sp->h + 2, sp->px, sp->w, sp->h, flip_x, (g->frame & 2), NULL);
    } else if (pr->kind == 3) {
        const SpriteDef *sp = &ASSET_SPRITES[SPR_SHOCKWAVE];
        fb_blit_sprite(sx - sp->w / 2, sy - sp->h + 2, sp->px, sp->w, sp->h, flip_x, 0, NULL);
    } else {
        const SpriteDef *sp = &ASSET_SPRITES[((g->frame / 4) & 1) ? SPR_WAVE_1 : SPR_WAVE_0];
        fb_blit_sprite(sx - sp->w / 2, sy - sp->h + 2, sp->px, sp->w, sp->h, flip_x, 0, NULL);
    }
}

/* EXACT 1990 Game Boy Double Dragon Chunky Black BOTTOM HUD (y = 168..199)! */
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

    /* Chi bar + Player Poise bar + Equipped Weapon & BotW Durability */
    int bar_w = 54;
    int chi_f = (g->player.chi * (bar_w - 2)) / (g->player.max_chi > 0 ? g->player.max_chi : 1);
    fb_text(144, HUD_Y + 3, "CHI", SH_MINT);
    fb_rect_outline(164, HUD_Y + 3, bar_w, 5, SH_INK, SH_MINT);
    if (chi_f > 0) fb_rect(165, HUD_Y + 4, chi_f, 3, SH_PALE);

    int poi_f = (g->player.poise * (bar_w - 2)) / (g->player.max_poise > 0 ? g->player.max_poise : 1);
    if (poi_f < 0) poi_f = 0;
    fb_text(144, HUD_Y + 11, "POI", SH_MINT);
    fb_rect_outline(164, HUD_Y + 11, bar_w, 5, SH_INK, SH_TEAL);
    if (poi_f > 0) fb_rect(165, HUD_Y + 12, poi_f, 3, SH_MINT);

    if (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count) {
        static const char *MOD_TAG[MOD_COUNT] = { "", "BL", "VL", "VN", "VP", "HV", "SW", "GT", "CR" };
        const WeaponItem *w = &g->bag[g->eq_wpn];
        if (w->mod != MOD_NONE && w->mod < MOD_COUNT) {
            snprintf(buf, sizeof(buf), "%s %s %2d", MOD_TAG[w->mod], WPN_NAMES[w->wclass], w->dur);
        } else {
            snprintf(buf, sizeof(buf), "%s %2d", WPN_NAMES[w->wclass], w->dur);
        }
        fb_text(144, HUD_Y + 20, buf, SH_PALE);
    } else {
        fb_text(144, HUD_Y + 20, "BARE FISTS", SH_MINT);
    }

    /* Right: Area name & Controls */
    fb_text(234, HUD_Y + 5, AREA_NAMES[g->area], SH_PALE);
    fb_text(234, HUD_Y + 14, "J:PNCH K:KICK", SH_MINT);
    fb_text(234, HUD_Y + 22, "I:JMP  L:BLCK", SH_MINT);

    /* Top Boss HP + Poise Bar during Boss Fight */
    for (int i = 0; i < MAX_ENEMIES; i++) {
        const Fighter *be = &g->enemies[i];
        if (be->active && be->is_boss && be->state != ST_DEAD) {
            fb_box(48, 3, 224, 21, SH_INK);
            fb_text(56, 8, BOSS_DEFS[g->area].name, SH_PALE);
            int bw = 114;
            int bf = (be->hp * (bw - 2)) / (be->max_hp > 0 ? be->max_hp : 1);
            fb_rect_outline(150, 7, bw, 7, SH_TEAL, SH_PALE);
            if (bf > 0) fb_rect(151, 8, bf, 5, SH_PALE);
            /* Boss Poise bar directly beneath HP bar */
            int bpf = (be->poise * (bw - 2)) / (be->max_poise > 0 ? be->max_poise : 1);
            if (bpf < 0) bpf = 0;
            fb_rect_outline(150, 15, bw, 5, SH_INK, SH_TEAL);
            if (bpf > 0) fb_rect(151, 16, bpf, 3, SH_MINT);
            break;
        }
    }

    /* Top toast banner (hidden when Shrine modal is open; 3px clear gap below Boss HP bar!) */
    int banner_by = g->in_boss_fight ? 27 : 6;
    if (g->banner_timer > 0 && g->screen == GS_PLAYING) {
        int len = (int)strlen(g->banner_text);
        int bw = len * 6 + 14;
        if (bw > SCREEN_W - 8) bw = SCREEN_W - 8;
        int bx = (SCREEN_W - bw) / 2;
        fb_box(bx, banner_by, bw, 15, SH_INK);
        fb_text(bx + 7, banner_by + 5, g->banner_text, SH_PALE);
    }

    /* Top-right live Combo Counter badge (shifts cleanly below banner so it NEVER overlaps!) */
    if (g->screen == GS_PLAYING && g->combo_hits >= 2) {
        char cbuf[16];
        snprintf(cbuf, sizeof(cbuf), "%2d HIT!", g->combo_hits);
        int cy = (g->banner_timer > 0) ? (banner_by + 18) : banner_by;
        fb_rect_outline(260, cy, 54, 11, SH_INK, SH_PALE);
        fb_text(266, cy + 3, cbuf, SH_PALE);
    }
}

/* 1990 Game Boy RPG/Arcade Ornate Panel (corner rivets + inner bevel + drop shadow!) */
static void gb_panel(int x, int y, int w, int h, uint8_t bg) {
    fb_rect(x + 2, y + 2, w, h, SH_INK); /* crisp drop shadow */
    fb_rect(x, y, w, h, SH_INK);
    if (w > 2 && h > 2) fb_rect(x + 1, y + 1, w - 2, h - 2, SH_PALE);
    if (w > 4 && h > 4) fb_rect(x + 2, y + 2, w - 4, h - 4, SH_TEAL);
    if (w > 6 && h > 6) fb_rect(x + 3, y + 3, w - 6, h - 6, SH_INK);
    if (w > 8 && h > 8) fb_rect(x + 4, y + 4, w - 8, h - 8, bg);
    /* Decorative corner rivets */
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

/* Chunky 1990 GB Arcade Bevelled Tab Button (zero flat office-software tabs!) */
static void gb_tab_btn(int x, int y, int w, const char *lbl, int active) {
    int ty = active ? (y - 2) : y;
    int h  = active ? 12 : 10;
    fb_rect(x, ty, w, h, SH_INK);
    if (active) {
        fb_rect(x + 1, ty + 1, w - 2, h - 1, SH_PALE);
        fb_rect(x + 1, ty + 1, w - 2, 1, SH_PALE);
        fb_rect(x + w - 2, ty + 1, 1, h - 1, SH_MINT);
        fb_text(x + 4, ty + 4, lbl, SH_INK);
    } else {
        fb_rect(x + 1, ty + 1, w - 2, h - 2, SH_TEAL);
        fb_rect(x + 2, ty + 2, w - 4, h - 4, SH_INK);
        fb_text(x + 4, ty + 3, lbl, SH_MINT);
    }
}

void draw_title_screen(const Game *g) {
    /* Dramatic 1990 Game Boy 4-shade mint-teal Title Artwork! */
    memcpy(g_fb, ASSET_TITLE_PX, SCREEN_W * SCREEN_H);

    /* Top title crest */
    gb_panel(26, 8, SCREEN_W - 52, 42, SH_INK);
    fb_text_2x(106, 16, "SOUL FIST", SH_PALE);
    fb_text_center(36, "V" SOULFIST_VERSION "  1990 GB DOUBLE DRAGON X SOULSLIKE", SH_MINT);

    /* 3 Save Slots panel (New Game / Continue / Delete!) */
    static const char *SHORT_AREA[NUM_AREAS] = { "SLUMS", "BAMBOO", "CRYPTS", "KEEP" };
    gb_panel(26, 126, SCREEN_W - 52, 68, SH_INK);
    fb_text_center(132, "SELECT SAVE SLOT", SH_PALE);
    for (int i = 0; i < NUM_SAVE_SLOTS; i++) {
        int ry = 144 + i * 12;
        int sel = (g->menu_cursor == i);
        if (sel) gb_cursor(34, ry, g->frame);
        char line[44];
        const SaveSlotInfo *si = &g->slot_info[i];
        if (si->used) {
            if (si->ng_plus > 0) {
                snprintf(line, sizeof(line), "SLOT %d: NG+%d LV%02d %-6s %04dS",
                         i + 1, si->ng_plus, si->level, SHORT_AREA[si->area], si->souls);
            } else {
                snprintf(line, sizeof(line), "SLOT %d: CONT LV%02d %-6s %04dS",
                         i + 1, si->level, SHORT_AREA[si->area], si->souls);
            }
        } else {
            snprintf(line, sizeof(line), "SLOT %d: --- NEW GAME ---", i + 1);
        }
        fb_text(44, ry, line, sel ? SH_PALE : (si->used ? SH_MINT : SH_TEAL));
    }
    if (g->menu_msg_timer > 0) {
        fb_text_center(182, g->menu_msg, SH_PALE);
    } else {
        fb_text_center(182, "W/S:SLOT  J:PLAY  K:DEL  ESC:QUIT", SH_MINT);
    }
}

void draw_shrine_menu(const Game *g) {
    gb_panel(16, 10, SCREEN_W - 32, 150, SH_INK);
    fb_text_center(18, "* SOUL BONFIRE *", SH_PALE);
    static const char *TABS[6] = { "LVL", "WARP", "BAG", "SKIL", "RELC", "BOSS" };
    for (int t = 0; t < 6; t++) {
        int tx = 24 + t * 45;
        gb_tab_btn(tx, 29, 42, TABS[t], t == g->menu_tab);
    }
    fb_rect(22, 39, SCREEN_W - 44, 2, SH_PALE);

    char buf[48];
    int cost = 100 + g->level * 65;
    if (g->menu_tab == 0) {
        snprintf(buf, sizeof(buf), "SOULS:%d   COST:%d", g->souls, cost);
        fb_text(30, 45, buf, SH_PALE);
        const char *anames[5] = { "VIG", "STR", "AGI", "GRD", "SPI" };
        int avals[5] = { g->attr_vig, g->attr_str, g->attr_agi, g->attr_grd, g->attr_spi };
        int cur_s[5] = {
            100 + g->attr_vig * 15,
            10 + g->attr_str * 3,
            13 + g->attr_agi * 3,
            40 + g->attr_grd * 8 + (g->art_collected[ART_IRON_LOTUS] ? 15 : 0),
            100 + g->attr_spi * 12
        };
        int nxt_s[5] = { cur_s[0] + 15, cur_s[1] + 3, cur_s[2] + 3, cur_s[3] + 8, cur_s[4] + 12 };
        const char *slbl[5] = { "HP ", "ARM", "LEG", "POI", "CHI" };
        for (int i = 0; i < 5; i++) {
            if (g->menu_cursor == i) gb_cursor(26, 56 + i * 11, g->frame);
            snprintf(buf, sizeof(buf), "%s %2d  %s:%3d>%3d", anames[i], avals[i], slbl[i], cur_s[i], nxt_s[i]);
            fb_text(35, 56 + i * 11, buf, (g->menu_cursor == i) ? SH_PALE : SH_MINT);
        }
        if (g->menu_cursor == 5) gb_cursor(26, 114, g->frame);
        fb_text(35, 114, "REST & RESPAWN AREA (HEAL)", (g->menu_cursor == 5) ? SH_PALE : SH_MINT);
        if (g->menu_msg_timer > 0) {
            fb_text(30, 128, g->menu_msg, SH_PALE);
        }
        fb_text(30, 140, "J:SELECT  A/D:TAB  ESC:EXIT", SH_MINT);
    } else if (g->menu_tab == 1) {
        fb_text(30, 46, "DISCOVERED BONFIRES:", SH_PALE);
        int wa[NUM_AREAS * SHRIN_PER_AREA], ws[NUM_AREAS * SHRIN_PER_AREA];
        int warp_n = 0;
        for (int a = 0; a < NUM_AREAS; a++) {
            for (int s = 0; s < SHRIN_PER_AREA; s++) {
                if (g->shrine_found[a][s]) { wa[warp_n] = a; ws[warp_n] = s; warp_n++; }
            }
        }
        int total = warp_n + 1;
        int vis = 5;
        int start = 0;
        if (g->menu_cursor >= vis) start = g->menu_cursor - vis + 1;
        if (start + vis > total) start = total - vis;
        if (start < 0) start = 0;
        for (int row = 0; row < vis && (start + row) < total; row++) {
            int idx = start + row;
            if (g->menu_cursor == idx) gb_cursor(28, 60 + row * 13, g->frame);
            if (idx < warp_n) {
                snprintf(buf, sizeof(buf), "%s S%d%s",
                         AREA_NAMES[wa[idx]], ws[idx] + 1,
                         g->boss_defeated[wa[idx]] ? " [OK]" : "");
            } else {
                snprintf(buf, sizeof(buf), "OVERWORLD MAP");
            }
            fb_text(38, 60 + row * 13, buf, (g->menu_cursor == idx) ? SH_PALE : SH_MINT);
        }
        if (start > 0) fb_text(284, 60, "^", SH_PALE);
        if (start + vis < total) fb_text(284, 112, "V", SH_PALE);
        fb_text(30, 140, "J:WARP HERE  A/D:TAB  ESC:EXIT", SH_MINT);
    } else if (g->menu_tab == 2) {
        snprintf(buf, sizeof(buf), "10-WEAPON BAG (%d/10)", g->bag_count);
        fb_text(30, 45, buf, SH_PALE);
        int vis = 5;
        int start = 0;
        if (g->menu_cursor >= vis) start = g->menu_cursor - vis + 1;
        if (start + vis > g->bag_count) start = g->bag_count - vis;
        if (start < 0) start = 0;
        for (int row = 0; row < vis && (start + row) < g->bag_count; row++) {
            int i = start + row;
            const WeaponItem *w = &g->bag[i];
            if (g->menu_cursor == i) gb_cursor(26, 56 + row * 12, g->frame);
            if (w->mod != MOD_NONE && w->mod < MOD_COUNT) {
                snprintf(buf, sizeof(buf), "%2d.%s %s (%d/%d)%s",
                         i + 1, MOD_NAMES[w->mod], WPN_NAMES[w->wclass],
                         w->dur, w->max_dur, (g->eq_wpn == i) ? "*" : "");
            } else {
                snprintf(buf, sizeof(buf), "%2d.%s (%d/%d)%s",
                         i + 1, WPN_NAMES[w->wclass],
                         w->dur, w->max_dur, (g->eq_wpn == i) ? "*" : "");
            }
            fb_text(35, 56 + row * 12, buf, (g->menu_cursor == i) ? SH_PALE : SH_MINT);
        }
        if (start > 0) fb_text(284, 56, "^", SH_PALE);
        if (start + vis < g->bag_count) fb_text(284, 104, "V", SH_PALE);
        if (g->bag_count == 0) {
            fb_text(34, 68, "(FARM ENEMIES FOR WEAPONS!)", SH_MINT);
        } else if (g->menu_cursor < g->bag_count) {
            const WeaponItem *sw = &g->bag[g->menu_cursor];
            fb_rect(26, 118, SCREEN_W - 52, 1, SH_TEAL);
            snprintf(buf, sizeof(buf), "ATK:+%d  BLK:%d%%  TIER:%d",
                     WPN_BASE_DMG[sw->wclass] + sw->tier * 2,
                     WPN_BLOCK_PCT[sw->wclass], sw->tier);
            fb_text(30, 124, buf, SH_PALE);
        }
        fb_text(26, 140, "J:EQUIP/UNEQ  K:DROP  ESC:EXIT", SH_MINT);
    } else if (g->menu_tab == 3) {
        fb_text(30, 45, "6 COMBO SKILL SLOTS:", SH_PALE);
        static const char *SN[6] = { ">>+J", "S+W+J", "S+D+J", ">>+K", "S+W+K", "S+D+K" };
        for (int i = 0; i < 6; i++) {
            const SkillItem *sk = &g->skills[i];
            if (g->menu_cursor == i) gb_cursor(26, 56 + i * 11, g->frame);
            if (sk->id != SK_NONE) {
                if (sk->mod != MOD_NONE && sk->mod < MOD_COUNT) {
                    snprintf(buf, sizeof(buf), "%-5s %s %s", SN[i], MOD_NAMES[sk->mod], SKILL_NAMES[sk->id]);
                } else {
                    snprintf(buf, sizeof(buf), "%-5s %s", SN[i], SKILL_NAMES[sk->id]);
                }
            } else {
                snprintf(buf, sizeof(buf), "%-5s (EMPTY)", SN[i]);
            }
            fb_text(35, 56 + i * 11, buf, (g->menu_cursor == i) ? SH_PALE : ((sk->id != SK_NONE) ? SH_MINT : SH_TEAL));
        }
        if (g->menu_msg_timer > 0) {
            fb_text(30, 126, g->menu_msg, SH_PALE);
        }
        fb_text(30, 140, "W/S:SEL  J:CLEAR(2X)  A/D:TAB", SH_MINT);
    } else if (g->menu_tab == 4) {
        int col_cnt = 0;
        for (int i = 0; i < ART_COUNT; i++) if (g->art_collected[i]) col_cnt++;
        snprintf(buf, sizeof(buf), "RELICS COLLECTED (%d/%d):", col_cnt, ART_COUNT);
        fb_text(30, 46, buf, SH_PALE);
        int vis = 5;
        int start = 0;
        if (g->menu_cursor >= vis) start = g->menu_cursor - vis + 1;
        if (start + vis > ART_COUNT) start = ART_COUNT - vis;
        if (start < 0) start = 0;
        for (int row = 0; row < vis && (start + row) < ART_COUNT; row++) {
            int idx = start + row;
            if (g->menu_cursor == idx) gb_cursor(28, 58 + row * 12, g->frame);
            snprintf(buf, sizeof(buf), "[%c] %s",
                     g->art_collected[idx] ? 'X' : ' ',
                     g->art_collected[idx] ? ART_NAMES[idx] : "???");
            fb_text(38, 58 + row * 12, buf, (g->menu_cursor == idx) ? SH_PALE : (g->art_collected[idx] ? SH_MINT : SH_TEAL));
        }
        if (start > 0) fb_text(284, 58, "^", SH_PALE);
        if (start + vis < ART_COUNT) fb_text(284, 106, "V", SH_PALE);
        fb_rect(26, 120, SCREEN_W - 52, 1, SH_TEAL);
        if (g->art_collected[g->menu_cursor]) {
            fb_text(28, 126, ART_DESCS[g->menu_cursor], SH_PALE);
        } else {
            fb_text(28, 126, "EXPLORE AREAS TO FIND THIS RELIC!", SH_MINT);
        }
        fb_text(30, 140, "W/S:BROWSE   A/D:TAB   ESC:EXIT", SH_MINT);
    } else {
        snprintf(buf, sizeof(buf), "AREA BOSS: %s", BOSS_DEFS[g->area].name);
        fb_text(30, 52, buf, SH_PALE);
        if (g->boss_defeated[g->area]) {
            gb_cursor(28, 74, g->frame);
            fb_text(38, 74, "J: REMATCH BOSS (FARM LOOT!)", SH_PALE);
            fb_text(30, 92, "BOSS DEATHS NEVER DROP SOULS!", SH_MINT);
        } else {
            fb_text(30, 74, "DEFEAT AREA BOSS FIRST TO", SH_MINT);
            fb_text(30, 86, "UNLOCK BONFIRE REMATCH!", SH_MINT);
        }
        fb_text(30, 140, "A/D:TAB   ESC:EXIT", SH_MINT);
    }
}

void draw_overworld_screen(const Game *g) {
    fb_clear(SH_INK);
    gb_panel(14, 10, SCREEN_W - 28, SCREEN_H - 20, SH_TEAL);
    fb_text_center(20, "* OVERWORLD MAP *", SH_PALE);
    for (int a = 0; a < NUM_AREAS; a++) {
        int unlocked = (g->shrine_found[a][0] || g->shrine_found[a][1]);
        const char *tag = g->boss_defeated[a] ? "[CLEAR]" : (unlocked ? "[OPEN]" : "[LOCKED]");
        char buf[44];
        snprintf(buf, sizeof(buf), "%d. %-13s %s", a + 1, AREA_NAMES[a], tag);
        int py = 40 + a * 28;
        fb_box(28, py, SCREEN_W - 56, 22, (g->menu_cursor == a) ? SH_INK : SH_TEAL);
        if (g->menu_cursor == a) gb_cursor(36, py + 8, g->frame);
        fb_text(46, py + 8, buf, unlocked ? SH_PALE : SH_MINT);
    }
    fb_text_center(166, "W/S:SELECT  J:TRAVEL  ESC:BACK", SH_PALE);
}

void draw_victory_screen(const Game *g) {
    fb_clear(SH_INK);
    gb_panel(16, 14, SCREEN_W - 32, SCREEN_H - 28, SH_TEAL);
    gb_panel(34, 24, SCREEN_W - 68, 36, SH_INK);
    fb_text_2x(113, 37, "VICTORY!", SH_PALE);
    char buf[48];
    int arts = 0;
    for (int i = 0; i < ART_COUNT; i++) if (g->art_collected[i]) arts++;
    gb_panel(34, 68, SCREEN_W - 68, 52, SH_INK);
    snprintf(buf, sizeof(buf), "CYCLE: NG+%d   LEVEL: %02d", g->ng_plus, g->level);
    fb_text_center(78, buf, SH_PALE);
    snprintf(buf, sizeof(buf), "SOULS: %05d  RELICS: %d/%d", g->souls, arts, ART_COUNT);
    fb_text_center(92, buf, SH_MINT);
    fb_text_center(106, "SHADOW JIMMY VANQUISHED!", SH_PALE);

    gb_panel(58, 128, SCREEN_W - 116, 42, SH_INK);
    gb_cursor(68, (g->menu_cursor == 0) ? 139 : 153, g->frame);
    snprintf(buf, sizeof(buf), "BEGIN NG+%d (KEEP GEAR)", g->ng_plus + 1);
    fb_text(78, 139, buf, g->menu_cursor == 0 ? SH_PALE : SH_MINT);
    fb_text(78, 153, "SAVE & QUIT TO TITLE", g->menu_cursor == 1 ? SH_PALE : SH_MINT);
}

void draw_pause_menu(const Game *g) {
    gb_panel(62, 46, SCREEN_W - 124, 70, SH_INK);
    fb_text_center(58, "* PAUSED *", SH_PALE);
    gb_cursor(78, (g->menu_cursor == 0) ? 76 : 90, g->frame);
    fb_text(88, 76, "RESUME", g->menu_cursor == 0 ? SH_PALE : SH_MINT);
    fb_text(88, 90, "SAVE & QUIT TO TITLE", g->menu_cursor == 1 ? SH_PALE : SH_MINT);
}

void draw_game_over_screen(const Game *g) {
    gb_panel(40, 46, SCREEN_W - 80, 74, SH_INK);
    fb_text_center(60, "YOU DIED", SH_PALE);
    const char *sub = g->in_boss_fight ? "SOULS KEPT SAFE (BOSS FIGHT)!" :
                      (g->lantern_dropped_this_death ? "SOUL LANTERN LEFT BEHIND!" : "NO SOULS LOST!");
    fb_text_center(78, sub, SH_MINT);
    fb_text_center(98, "PRESS J OR ENTER TO RISE", SH_PALE);
}
