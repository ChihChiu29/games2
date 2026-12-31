#include "ddrage.h"
#include "assets_data.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Draw a crisp oval ground shadow */
static void draw_shadow(int cx, int cy, int rx) {
    vga_rect(cx - rx + 2, cy - 2, (rx - 2) * 2, 1, COL_BLACK);
    vga_rect(cx - rx,     cy - 1, rx * 2,       2, COL_BLACK);
    vga_rect(cx - rx + 2, cy + 1, (rx - 2) * 2, 1, COL_BLACK);
}

static SpriteId weapon_sprite_id(WeaponId w) {
    switch (w) {
        case WPN_BAT:      return SPR_WPN_BAT;
        case WPN_PIPE:     return SPR_WPN_PIPE;
        case WPN_WHIP:     return SPR_WPN_WHIP;
        case WPN_KATANA:   return SPR_WPN_KATANA;
        case WPN_HALBERD:  return SPR_WPN_HALBERD;
        case WPN_LASER:    return SPR_WPN_LASER;
        case WPN_DYNAMITE: return SPR_WPN_DYNAMITE;
        default:           return SPR_WPN_BAT;
    }
}

/* Blit a 1:1 GBC energy sprite with optional elemental color remap (Fire/Toxic/Electric) */
static void blit_energy_sprite(int x, int y, const SpriteDef *sp, int flip_x, int elem_mask) {
    int y0 = y < 0 ? -y : 0;
    int y1 = (y + sp->h > SCREEN_H) ? (SCREEN_H - y) : sp->h;
    int x0 = x < 0 ? -x : 0;
    int x1 = (x + sp->w > SCREEN_W) ? (SCREEN_W - x) : sp->w;
    if (x0 >= x1 || y0 >= y1) return;

    uint8_t hi = COL_CYAN_HI, mid = COL_CYAN_MID, shd = COL_CYAN_SHD;
    if (elem_mask & 1)      { hi = COL_GOLD_HI; mid = COL_ORG_MID; shd = COL_RED_MID; }
    else if (elem_mask & 4) { hi = COL_GRN_HI;  mid = COL_GRN_MID; shd = COL_GRN_SHD; }

    for (int sy = y0; sy < y1; sy++) {
        uint8_t *dst = &g_fb[(y + sy) * SCREEN_W];
        const uint8_t *src = &sp->px[sy * sp->w];
        for (int sx = x0; sx < x1; sx++) {
            uint8_t c = flip_x ? src[(sp->w - 1) - sx] : src[sx];
            if (c == COL_TRANSP) continue;
            if (c == COL_CYAN_HI) c = hi;
            else if (c == COL_CYAN_MID) c = mid;
            else if (c == COL_CYAN_SHD) c = shd;
            dst[x + sx] = c;
        }
    }
}

/* Draw full 1600px 5-Zone Game Boy Double Dragon Stage Map!
 * Stage 1: Zones 0->1->2->3->4 (DOJO -> Construction -> Bridge/Arcade -> Dock 4 -> Boss Gate)
 * Stage 2: Zones 2->3->1->0->4 (Bridge -> Dock -> Construction -> Alley -> Boss Gate)
 * Stage 3: Zones 3->1->2->0->4 (Dock -> Construction -> Bridge -> Alley -> Boss Gate) */
void draw_stage_bg(const Game *g) {
    static const uint8_t STAGE_ZONE_ORDER[3][5] = {
        {0, 1, 2, 3, 4},
        {2, 3, 1, 0, 4},
        {3, 1, 2, 0, 4}
    };
    int theme = (g->stage > 0) ? ((g->stage - 1) % 3) : 0;
    int cam = (int)g->cam_x;
    int sx_shake = (g->shake > 0) ? ((g->frame & 1) ? 2 : -2) : 0;
    int sy_shake = (g->shake > 0) ? ((g->frame & 2) ? 1 : -1) : 0;
    int world_x = cam + sx_shake;
    if (world_x < 0) world_x = 0;
    if (world_x > BG_STAGE1_W - SCREEN_W) world_x = BG_STAGE1_W - SCREEN_W;

    int z0 = world_x / 320;
    int off = world_x % 320;
    int z1 = (z0 + 1 < 5) ? (z0 + 1) : 4;
    int src_x0 = STAGE_ZONE_ORDER[theme][z0] * 320 + off;
    int first_part = 320 - off;
    int src_x1 = STAGE_ZONE_ORDER[theme][z1] * 320;

    for (int y = 0; y < BG_STAGE1_H; y++) {
        int dy = HUD_H + y + sy_shake;
        if (dy < HUD_H || dy >= SCREEN_H) continue;
        const uint8_t *src = &ASSET_BG_STAGE1_PX[y * BG_STAGE1_W];
        uint8_t *dst = &g_fb[dy * SCREEN_W];
        if (first_part >= SCREEN_W) {
            memcpy(dst, src + src_x0, SCREEN_W);
        } else {
            memcpy(dst, src + src_x0, first_part);
            memcpy(dst + first_part, src + src_x1, SCREEN_W - first_part);
        }
    }
    if (sy_shake > 0) {
        vga_rect(0, HUD_H, SCREEN_W, sy_shake, COL_WHITE);
    } else if (sy_shake < 0) {
        vga_rect(0, SCREEN_H + sy_shake, SCREEN_W, -sy_shake, COL_BLACK);
    }

    /* Animated Game Boy environmental details: blinking street lamp & Boss Gate pillar torches! */
    int blink = ((g->frame / 14) & 1);
    /* Zone 0 street lamp glow */
    if (!blink && (STAGE_ZONE_ORDER[theme][z0] == 0 || STAGE_ZONE_ORDER[theme][z1] == 0)) {
        int lx = 15 - (world_x % 320);
        if (STAGE_ZONE_ORDER[theme][z0] != 0) lx += 320;
        int ly = HUD_H + 50 + sy_shake;
        if (lx >= 4 && lx < SCREEN_W - 4 && ly >= HUD_H && ly + 2 <= SCREEN_H) {
            vga_rect(lx - 2, ly, 5, 2, COL_WHITE);
        }
    }
    /* Zone 4 Boss Arena flickering pillar torches (black-outlined so flames pop against bright GB sky!) */
    if (world_x >= 1160) {
        int gx[2] = { 1363 - world_x, 1517 - world_x };
        int ty = HUD_H + 17 + sy_shake;
        if (ty >= HUD_H && ty + 7 <= SCREEN_H) {
            for (int t = 0; t < 2; t++) {
                int tx = gx[t];
                if (tx < 4 || tx >= SCREEN_W - 4) continue;
                /* Dark brazier cup on pillar cap */
                vga_rect(tx - 3, ty + 5, 7, 2, COL_BLACK);
                /* Flickering outlined GB torch flame */
                if (blink) {
                    vga_rect(tx - 2, ty + 1, 5, 4, COL_BLACK);
                    vga_rect(tx - 1, ty + 2, 3, 3, COL_GRAY_DRK);
                    vga_px(tx, ty + 3, COL_WHITE);
                } else {
                    vga_rect(tx - 3, ty, 7, 5, COL_BLACK);
                    vga_rect(tx - 2, ty + 1, 5, 4, COL_WHITE);
                    vga_px(tx, ty + 2, COL_GRAY_DRK);
                }
            }
        }
    }
}

void draw_crate(const Game *g, const Crate *c) {
    int sx = (int)(c->x - g->cam_x);
    int sy = (int)c->y;
    if (sx < -32 || sx > SCREEN_W + 32) return;
    const SpriteDef *sp = &ASSET_SPRITES[c->is_barrel ? SPR_PROP_BARREL : SPR_PROP_CRATE];
    draw_shadow(sx, sy, sp->w / 2);
    vga_blit_sprite(sx - sp->w / 2, sy - sp->h + 2, sp->px, sp->w, sp->h, 0, 0);
}

/* Classic Game Boy progressive slow appear / slow disappear blink mask */
static int gb_blink_visible(int timer, int frame, int appearing) {
    /* For appearing: timer counts 24->0 (starts sparse, becomes solid).
     * For disappearing: timer counts 32->0 (starts solid, becomes sparse). */
    if (appearing) {
        if (timer > 16) return ((frame & 3) == 0);
        if (timer > 8)  return ((frame & 1) == 0);
        return ((frame & 3) != 0);
    } else {
        if (timer > 16) return ((frame & 3) != 0);
        if (timer > 8)  return ((frame & 1) == 0);
        return ((frame & 3) == 0);
    }
}

void draw_pickup(const Game *g, const Pickup *p) {
    if (p->spawn_timer > 0 && !gb_blink_visible(p->spawn_timer, g->frame, 1)) return;
    if (p->despawn_timer > 0 && !gb_blink_visible(p->despawn_timer, g->frame, 0)) return;
    int sx = (int)(p->x - g->cam_x);
    int sy = (int)(p->y - p->z);
    if (sx < -40 || sx > SCREEN_W + 40) return;

    draw_shadow(sx, (int)p->y, (p->kind == PK_BONUS_TV) ? 11 : 7);

    if (p->kind == PK_BONUS_TV) {
        const SpriteDef *sp = &ASSET_SPRITES[SPR_PROP_TV];
        int bob = ((g->frame / 10) & 1);
        int tx0 = sx - sp->w / 2;
        int ty0 = sy - sp->h + 2 - bob;
        uint8_t glow = ((g->frame / 6) & 1) ? COL_CYAN_HI : COL_GOLD_HI;
        if (p->sub_id == PERK_FIRE_BLITZ) glow = COL_ORG_MID;
        else if (p->sub_id == PERK_TOXIC_STRIKE) glow = COL_GRN_HI;
        else if (p->sub_id == PERK_VAMPIRIC) glow = COL_RED_HI;
        else if (p->sub_id == PERK_GOLDEN_WPN || p->sub_id == PERK_STAR_MASTER) glow = COL_GOLD_HI;
        if ((g->frame / 8) & 1) {
            vga_blit_sprite_outline(tx0, ty0, sp->px, sp->w, sp->h, 0, glow);
        }
        vga_blit_sprite(tx0, ty0, sp->px, sp->w, sp->h, 0, 0);

        const char *lbl = (p->sub_id >= 0 && p->sub_id < PERK_COUNT) ? PERK_SHORT[p->sub_id] : "PERK";
        int lw = 0; while (lbl[lw]) lw++;
        int lx = sx - (lw * 6) / 2;
        if (lx < 2) lx = 2;
        if (lx + lw * 6 > SCREEN_W - 2) lx = SCREEN_W - 2 - lw * 6;
        vga_rect_outline(lx - 2, ty0 - 11, lw * 6 + 3, 9, COL_BLACK, glow);
        vga_text(lx, ty0 - 9, lbl, COL_GOLD_HI);
    } else if (p->kind == PK_FOOD_APPLE) {
        const SpriteDef *sp = &ASSET_SPRITES[SPR_PROP_APPLE];
        vga_blit_sprite(sx - sp->w / 2, sy - sp->h + 1, sp->px, sp->w, sp->h, 0, 0);
    } else if (p->kind == PK_FOOD_CHICKEN) {
        const SpriteDef *sp = &ASSET_SPRITES[SPR_PROP_CHICKEN];
        vga_blit_sprite(sx - sp->w / 2, sy - sp->h + 1, sp->px, sp->w, sp->h, 0, 0);
    } else if (p->kind == PK_STAR) {
        const SpriteDef *sp = &ASSET_SPRITES[SPR_PROP_STAR];
        int bob = ((g->frame / 8) & 1);
        vga_blit_sprite(sx - sp->w / 2, sy - sp->h - bob, sp->px, sp->w, sp->h, 0, 0);
    } else if (p->kind == PK_WEAPON) {
        const SpriteDef *sp = &ASSET_SPRITES[weapon_sprite_id((WeaponId)p->sub_id)];
        int bob = ((g->frame / 12) & 1);
        vga_blit_sprite(sx - sp->w / 2, sy - sp->h + 1 - bob, sp->px, sp->w, sp->h, 0, 0);
    }
}

static SpriteId pick_fighter_sprite(const Fighter *f) {
    if (f->is_player) {
        switch (f->state) {
            case ST_WALK:
                return ((f->anim_timer / 7) & 1) ? SPR_BILLY_WALK : SPR_BILLY_IDLE;
            case ST_ATK1:
            case ST_ATK2:
            case ST_ELBOW:
            case ST_WAVE:
                return SPR_BILLY_PUNCH;
            case ST_ATK3:
            case ST_ATK4:
                return SPR_BILLY_KICK;
            case ST_JUMP:
            case ST_JUMPKICK:
                return SPR_BILLY_JUMPKICK;
            case ST_BLITZ:
                return SPR_BILLY_BLITZ;
            case ST_UPPERCUT:
            case ST_STAR:
                return SPR_BILLY_UPPERCUT;
            case ST_HURT:
                return SPR_BILLY_HURT;
            case ST_KNOCKDOWN:
            case ST_DEAD:
                return SPR_BILLY_DOWN;
            default:
                return SPR_BILLY_IDLE;
        }
    } else {
        if (f->state == ST_KNOCKDOWN || f->state == ST_DEAD) {
            if (f->kind == EN_WILLIAMS) return SPR_WILLIAMS_DOWN;
            if (f->kind == EN_ROPER)    return SPR_ROPER_DOWN;
            if (f->kind == EN_LINDA)    return SPR_LINDA_DOWN;
            return SPR_ABOBO_DOWN;
        }
        int atk = (f->state == ST_ATK1 || f->state == ST_ATK2 || f->state == ST_ATK3 ||
                   f->state == ST_ATK4 || f->state == ST_CHARGE || f->state == ST_SLAM);
        if (f->kind == EN_WILLIAMS) return atk ? SPR_WILLIAMS_ATK : SPR_WILLIAMS_IDLE;
        if (f->kind == EN_ROPER)    return atk ? SPR_ROPER_ATK    : SPR_ROPER_IDLE;
        if (f->kind == EN_LINDA)    return atk ? SPR_LINDA_ATK    : SPR_LINDA_IDLE;
        return atk ? SPR_ABOBO_ATK : SPR_ABOBO_IDLE;
    }
}

void draw_fighter(const Game *g, const Fighter *f) {
    if (!f->active) return;
    /* Classic Game Boy slow appear on spawn & slow disappear on KO! */
    if (f->spawn_timer > 0 && !gb_blink_visible(f->spawn_timer, g->frame, 1)) return;
    if (f->state == ST_DEAD && f->state_timer <= 32 && !gb_blink_visible(f->state_timer, g->frame, 0)) return;
    if (f->invuln > 0 && ((g->frame / 2) & 1) && f->state != ST_STAR && f->state != ST_BLITZ && f->state != ST_UPPERCUT) {
        return;
    }

    int sx = (int)(f->x - g->cam_x);
    int sy = (int)(f->y - f->z);
    if (sx < -64 || sx > SCREEN_W + 64) return;

    int big = (!f->is_player && f->kind == EN_ABOBO);
    int downed = (f->state == ST_KNOCKDOWN || f->state == ST_DEAD);
    SpriteId sid = pick_fighter_sprite(f);
    const SpriteDef *sp = &ASSET_SPRITES[sid];
    draw_shadow(sx, (int)f->y, downed ? (sp->w / 2 - 2) : (big ? 16 : 11));

    int flip_x = (f->facing < 0);
    int walk_bob = (!f->is_player && f->state == ST_WALK) ? (((f->anim_timer / 6) & 1) ? -2 : 0) : 0;
    int dx = sx - sp->w / 2;
    int dy = sy - sp->h + 2 + walk_bob;

    uint8_t tint = 0;
    if (f->state == ST_HURT && (g->frame & 1)) tint = COL_WHITE;
    else if (f->burn_timer > 0 && ((g->frame / 3) & 1)) tint = COL_ORG_MID;
    else if (f->shock_timer > 0 && ((g->frame / 2) & 1)) tint = COL_CYAN_HI;
    else if (f->toxic_timer > 0 && ((g->frame / 4) & 1)) tint = COL_GRN_HI;

    if (f->state == ST_WINDUP) {
        /* Crisp arcade telegraph flash outline before enemy strikes! */
        uint8_t wc = ((g->frame / 2) & 1) ? COL_RED_HI : COL_GOLD_HI;
        vga_blit_sprite_outline(dx, dy, sp->px, sp->w, sp->h, flip_x, wc);
    } else if (f->state == ST_CHARGE || f->state == ST_SLAM) {
        vga_blit_sprite_outline(dx, dy, sp->px, sp->w, sp->h, flip_x, (g->frame & 2) ? COL_RED_HI : COL_ORG_MID);
    } else if (f->block_timer > 0) {
        vga_blit_sprite_outline(dx, dy, sp->px, sp->w, sp->h, flip_x, COL_CYAN_HI);
    } else if (f->elite) {
        uint8_t ac = ((g->frame / 4) & 1) ? COL_GOLD_HI : COL_ORG_MID;
        vga_blit_sprite_outline(dx, dy, sp->px, sp->w, sp->h, flip_x, ac);
    } else if (f->state == ST_STAR) {
        vga_blit_sprite_outline(dx, dy, sp->px, sp->w, sp->h, flip_x, (g->frame & 2) ? COL_GOLD_HI : COL_CYAN_HI);
    } else if (f->state == ST_BLITZ) {
        uint8_t ac = (g->perks[PERK_FIRE_BLITZ] > 0) ? COL_ORG_MID : COL_CYAN_HI;
        vga_blit_sprite_outline(dx, dy, sp->px, sp->w, sp->h, flip_x, ac);
    } else if (f->state == ST_UPPERCUT) {
        vga_blit_sprite_outline(dx, dy, sp->px, sp->w, sp->h, flip_x, COL_CYAN_HI);
    }

    vga_blit_sprite(dx, dy, sp->px, sp->w, sp->h, flip_x, tint);

    /* Dramatic GBC Dragon Spirit Star Move shockwave & energy pillars! */
    if (f->is_player && f->state == ST_STAR) {
        int elapsed = 32 - f->state_timer;
        int cy = sy - 20;
        /* Brief impact flash bands across the playfield */
        if (f->state_timer >= 17 && f->state_timer <= 22 && (g->frame & 1)) {
            for (int fy = HUD_H + 4; fy < SCREEN_H; fy += 8) {
                vga_rect(0, fy, SCREEN_W, 2, (fy & 8) ? COL_GOLD_HI : COL_CYAN_HI);
            }
        }
        /* Rising twin golden-cyan dragon spirit pillars flanking Billy */
        int ph = 24 + elapsed * 3;
        if (ph > 120) ph = 120;
        uint8_t pc = (g->frame & 2) ? COL_GOLD_HI : COL_CYAN_HI;
        vga_rect_outline(sx - 20, sy - ph, 7, ph, pc, COL_BLACK);
        vga_rect(sx - 18, sy - ph + 2, 3, ph - 4, COL_WHITE);
        vga_rect_outline(sx + 13, sy - ph, 7, ph, pc, COL_BLACK);
        vga_rect(sx + 15, sy - ph + 2, 3, ph - 4, COL_WHITE);
        /* Expanding octagonal pixel-art shockwave ring */
        int rad = 14 + elapsed * 5;
        if (rad < 155) {
            uint8_t rc = (elapsed & 2) ? COL_GOLD_HI : COL_CYAN_HI;
            for (int a = 0; a < 32; a++) {
                /* 32-point integer octagon/circle approximation */
                static const int8_t COS32[32] = {
                    100,98,92,83,71,56,38,20,0,-20,-38,-56,-71,-83,-92,-98,
                    -100,-98,-92,-83,-71,-56,-38,-20,0,20,38,56,71,83,92,98
                };
                static const int8_t SIN32[32] = {
                    0,20,38,56,71,83,92,98,100,98,92,83,71,56,38,20,
                    0,-20,-38,-56,-71,-83,-92,-98,-100,-98,-92,-83,-71,-56,-38,-20
                };
                int rx = sx + (rad * COS32[a]) / 100;
                int ry = cy + (rad * SIN32[a]) / 160;
                if (ry >= HUD_H + 2 && ry < SCREEN_H - 2) {
                    vga_rect(rx - 1, ry - 1, 3, 3, COL_BLACK);
                    vga_px(rx, ry, (a & 1) ? COL_WHITE : rc);
                }
            }
        }
    }

    /* Visibly render held weapon cleanly at hand (never floating on kicks/specials!) */
    if (f->weapon != WPN_NONE && !downed) {
        int is_punch = (f->state == ST_ATK1 || f->state == ST_ATK2);
        int is_kick_or_spec = (f->state == ST_ATK3 || f->state == ST_ATK4 || f->state == ST_JUMP ||
                               f->state == ST_JUMPKICK || f->state == ST_BLITZ ||
                               f->state == ST_UPPERCUT || f->state == ST_WAVE || f->state == ST_STAR);
        if (f->weapon == WPN_WHIP && (f->state == ST_ATK1 || f->state == ST_ATK2 || f->state == ST_ATK3 || f->state == ST_ATK4)) {
            /* Extended purple whip lash + crack spark (for both Linda AND Billy!) */
            int wy = sy - 25;
            int len = f->is_player ? 38 : 28;
            int wx0 = (f->facing > 0) ? (sx + 6) : (sx - 6 - len);
            vga_rect(wx0, wy - 1, len, 3, COL_BLACK);
            vga_rect(wx0, wy, len, 1, COL_PURP_HI);
            int tipx = (f->facing > 0) ? (wx0 + len) : (wx0 - 2);
            vga_rect(tipx, wy - 2, 3, 5, COL_GOLD_HI);
            vga_px(tipx + 1, wy, COL_WHITE);
        } else if (!f->is_player && f->kind == EN_LINDA && f->weapon == WPN_WHIP) {
            const SpriteDef *wsp = &ASSET_SPRITES[SPR_WPN_WHIP];
            int hand_x = (f->facing > 0) ? (sx + 4) : (sx - 4 - wsp->w);
            vga_blit_sprite(hand_x, sy - 26 + walk_bob, wsp->px, wsp->w, wsp->h, flip_x, 0);
        } else if (!is_kick_or_spec) {
            const SpriteDef *wsp = &ASSET_SPRITES[weapon_sprite_id(f->weapon)];
            int hand_x = (f->facing > 0)
                ? (sx + (is_punch ? 13 : 4))
                : (sx - (is_punch ? 13 : 4) - wsp->w);
            int hand_y = sy - (is_punch ? 31 : 30) + walk_bob;
            vga_blit_sprite(hand_x, hand_y, wsp->px, wsp->w, wsp->h, flip_x, 0);

            if (is_punch && f->state_timer <= 7) {
                const SpriteDef *arc = &ASSET_SPRITES[SPR_SLASH_ARC];
                int ax = (f->facing > 0) ? (hand_x + wsp->w - 2) : (hand_x - arc->w + 2);
                int ay = sy - 33;
                int em = (f->weapon == WPN_HALBERD) ? 1 : (f->weapon == WPN_WHIP ? 4 : 0);
                if (f->is_player && g->perks[PERK_FIRE_BLITZ] > 0) em |= 1;
                blit_energy_sprite(ax, ay, arc, flip_x, em);
            }
        }
    }

    /* Enemy mini HP bar above head */
    if (!f->is_player && (f->kind == EN_ABOBO || f->elite || f->hp < f->max_hp)) {
        int bw = big ? 32 : 22;
        int bx = sx - bw / 2;
        int by = dy - 6;
        if (by < HUD_H + 2) by = HUD_H + 2;
        int fill = (f->hp * (bw - 2)) / (f->max_hp > 0 ? f->max_hp : 1);
        if (fill < 0) fill = 0;
        vga_rect_outline(bx, by, bw, 4, COL_RED_DRK, COL_BLACK);
        if (fill > 0) vga_rect(bx + 1, by + 1, fill, 2, f->elite ? COL_GOLD_HI : COL_RED_HI);
    }
}

void draw_projectile(const Game *g, const Projectile *pr) {
    int sx = (int)(pr->x - g->cam_x);
    int sy = (int)(pr->y - pr->z);
    if (sx < -28 || sx > SCREEN_W + 28) return;
    int flip_x = (pr->vx < 0);

    if (pr->proj_kind == PROJ_DYNAMITE) {
        draw_shadow(sx, (int)pr->y, 6);
        const SpriteDef *dsp = &ASSET_SPRITES[SPR_WPN_DYNAMITE];
        vga_blit_sprite(sx - dsp->w / 2, sy - dsp->h, dsp->px, dsp->w, dsp->h, (g->frame / 4) & 1, 0);
    } else if (pr->proj_kind == PROJ_LASER) {
        /* Piercing cyan/white Laser Beam! */
        vga_rect_outline(sx - 12, sy - 4, 24, 7, COL_CYAN_MID, COL_BLACK);
        vga_rect(sx - 10, sy - 2, 20, 3, COL_WHITE);
    } else if (pr->proj_kind == PROJ_WEAPON) {
        /* Spinning thrown weapon sprite! */
        draw_shadow(sx, (int)pr->y, 6);
        const SpriteDef *wsp = &ASSET_SPRITES[weapon_sprite_id(pr->wpn_kind)];
        vga_blit_sprite(sx - wsp->w / 2, sy - wsp->h / 2, wsp->px, wsp->w, wsp->h, (g->frame / 3) & 1, 0);
    } else {
        /* Real 2-frame animated GBC crescent Dragon Chi Wave! */
        const SpriteDef *wsp = &ASSET_SPRITES[((g->frame / 4) & 1) ? SPR_WAVE_1 : SPR_WAVE_0];
        blit_energy_sprite(sx - wsp->w / 2, sy - wsp->h - 4, wsp, flip_x, pr->elem_mask);
    }
}

void draw_hud(const Game *g) {
    vga_rect(0, 0, SCREEN_W, HUD_H, COL_BLACK);
    vga_rect(0, HUD_H - 2, SCREEN_W, 1, COL_CREAM);
    vga_rect(0, HUD_H - 1, SCREEN_W, 1, COL_BLACK);

    /* Left: Authentic GBC Billy portrait (22x22) in gold-cream frame */
    vga_rect_outline(2, 2, 24, 24, COL_BLACK, COL_CREAM);
    const SpriteDef *port = &ASSET_SPRITES[SPR_BILLY_PORTRAIT];
    vga_blit_opaque(3, 3, port->px, port->w, port->h);

    vga_text(29, 3, "BILLY", COL_GOLD_HI);
    /* Special Chi Cooldown mini-bar next to BILLY */
    int spw = 34;
    int sp_fill = ((38 - g->player.special_cd) * (spw - 2)) / 38;
    if (sp_fill < 0) sp_fill = 0;
    if (sp_fill > spw - 2) sp_fill = spw - 2;
    vga_rect_outline(71, 3, spw, 5, COL_BLUE_DRK, COL_GRAY_HI);
    if (sp_fill > 0) vga_rect(72, 4, sp_fill, 3, (g->player.special_cd == 0) ? COL_CYAN_HI : COL_BLUE_HI);
    int hpw = 76;
    int fill = (g->player.hp * (hpw - 2)) / (g->player.max_hp > 0 ? g->player.max_hp : 1);
    if (fill < 0) fill = 0;
    vga_rect_outline(29, 10, hpw, 7, COL_RED_DRK, COL_CREAM);
    if (fill > 0) {
        uint8_t hc = (g->player.hp * 4 < g->player.max_hp) ? COL_RED_HI : COL_GRN_HI;
        vga_rect(30, 11, fill, 5, hc);
        vga_rect(30, 11, fill, 1, COL_WHITE);
    }

    char sbuf[36];
    snprintf(sbuf, sizeof(sbuf), "STARS:%d", g->stars);
    vga_text(29, 19, sbuf, COL_GOLD_HI);

    int ex = 77;
    if (g->perks[PERK_FIRE_BLITZ] > 0)  { vga_rect_outline(ex, 18, 8, 7, COL_ORG_MID, COL_BLACK);  vga_text(ex + 1, 19, "F", COL_WHITE); ex += 9; }
    if (g->perks[PERK_ELEC_WAVE] > 0)   { vga_rect_outline(ex, 18, 8, 7, COL_CYAN_MID, COL_BLACK); vga_text(ex + 1, 19, "E", COL_WHITE); ex += 9; }
    if (g->perks[PERK_TOXIC_STRIKE] > 0){ vga_rect_outline(ex, 18, 8, 7, COL_GRN_MID, COL_BLACK);  vga_text(ex + 1, 19, "T", COL_WHITE); ex += 9; }

    snprintf(sbuf, sizeof(sbuf), "SCORE %06d", g->score);
    vga_text(112, 3, sbuf, COL_WHITE);
    snprintf(sbuf, sizeof(sbuf), "STAGE %d  W%d/4", g->stage, g->wave + 1);
    vga_text(112, 11, sbuf, COL_CYAN_HI);
    if (g->player.weapon != WPN_NONE) {
        snprintf(sbuf, sizeof(sbuf), "WPN:%s", WPN_NAMES[g->player.weapon]);
        vga_text(112, 19, sbuf, COL_CREAM);
    } else {
        int rem = g->next_perk_score - g->score;
        if (rem < 0) rem = 0;
        snprintf(sbuf, sizeof(sbuf), "PERK IN %d", rem);
        vga_text(112, 19, sbuf, COL_GOLD_MID);
    }

    if (g->combo_hits >= 2) {
        snprintf(sbuf, sizeof(sbuf), "%d HIT!", g->combo_hits);
        vga_gbc_box(224, 3, 92, 21, COL_RED_DRK);
        vga_text_shadow(234, 11, sbuf, COL_GOLD_HI, COL_BLACK);
    } else {
        int tot = 0;
        for (int i = 0; i < PERK_COUNT; i++) tot += g->perks[i];
        snprintf(sbuf, sizeof(sbuf), "PERKS:%d", tot);
        vga_text(222, 3, sbuf, COL_GOLD_HI);
        vga_text(222, 11, "J:ATK  K:JMP", COL_CREAM);
        vga_text(222, 19, "I:SPEC L:STAR", COL_GRAY_HI);
    }

    /* Dedicated HUD Boss HP Bar when Boss Abobo is active! */
    for (int i = 0; i < MAX_ENEMIES; i++) {
        const Fighter *be = &g->enemies[i];
        if (be->active && be->kind == EN_ABOBO && be->state != ST_DEAD) {
            int by = (g->banner_timer > 0) ? 52 : 31;
            vga_gbc_box(74, by, 172, 16, COL_BLACK);
            vga_text(80, by + 5, "ABOBO", COL_RED_HI);
            int bw = 122;
            int bfill = (be->hp * (bw - 2)) / (be->max_hp > 0 ? be->max_hp : 1);
            if (bfill < 0) bfill = 0;
            vga_rect_outline(116, by + 4, bw, 8, COL_RED_DRK, COL_GOLD_MID);
            if (bfill > 0) {
                vga_rect(117, by + 5, bfill, 6, COL_RED_HI);
                vga_rect(117, by + 5, bfill, 1, COL_GOLD_HI);
            }
            break;
        }
    }

    if (g->go_timer > 0 && ((g->frame / 10) & 1)) {
        vga_gbc_box(254, 40, 58, 20, COL_BLUE_DRK);
        vga_text_shadow(266, 47, "GO! >>", COL_GOLD_HI, COL_BLACK);
    }

    /* Live 1-line Bonus TV perk description preview when Billy walks near a TV! */
    int near_pid = -1;
    float best_d2 = 44.0f * 44.0f;
    for (int i = 0; i < MAX_PICKUPS; i++) {
        const Pickup *pk = &g->pickups[i];
        if (!pk->active || pk->kind != PK_BONUS_TV || pk->despawn_timer > 0) continue;
        float dx = pk->x - g->player.x;
        float dy = pk->y - g->player.y;
        float d2 = dx * dx + dy * dy;
        if (d2 < best_d2 && pk->sub_id >= 0 && pk->sub_id < PERK_COUNT) {
            best_d2 = d2;
            near_pid = pk->sub_id;
        }
    }
    if (near_pid >= 0) {
        const char *desc = PERK_DESC[near_pid];
        int len = 0; while (desc[len]) len++;
        int bw = len * 6 + 14;
        if (bw > SCREEN_W - 8) bw = SCREEN_W - 8;
        int bx = (SCREEN_W - bw) / 2;
        vga_gbc_box(bx, 31, bw, 15, COL_PURP_DRK);
        vga_text_shadow(bx + 7, 36, desc, COL_GOLD_HI, COL_BLACK);
    } else if (g->banner_timer > 0) {
        int len = 0; while (g->banner_text[len]) len++;
        int bw = len * 6 + 16;
        int bx = (SCREEN_W - bw) / 2;
        vga_gbc_box(bx, 34, bw, 16, COL_BLUE_DRK);
        vga_text_shadow(bx + 8, 39, g->banner_text, COL_GOLD_HI, COL_BLACK);
    }
}

void draw_title_screen(const Game *g) {
    vga_blit_opaque(0, 0, ASSET_TITLE_PX, SCREEN_W, SCREEN_H);
    /* Overlay controls cleanly inside the GBC gold dialog frame at the bottom */
    vga_text(14, 162, "WASD:MOVE  J:ATK  K:JMP  I:SPEC  L:STAR", COL_CREAM);
    vga_text(18, 172, "SPECIALS: A+D+J  S+W+J  S+D+J  OR  I", COL_CYAN_HI);
    if (((g->frame / 18) & 1) == 0) {
        vga_text_shadow(78, 184, "PRESS J OR ENTER TO FIGHT!", COL_GOLD_HI, COL_BLACK);
    }
}

static void vga_text_center(int y, const char *s, uint8_t col, uint8_t shd) {
    int len = 0;
    while (s[len]) len++;
    int x = (SCREEN_W - len * 6) / 2;
    vga_text_shadow(x, y, s, col, shd);
}

void draw_overlay_screen(const Game *g) {
    /* Subtle GBC horizontal scanline dim over playfield behind dialog */
    for (int y = HUD_H; y < SCREEN_H; y += 2) {
        vga_rect(0, y, SCREEN_W, 1, COL_BLACK);
    }
    vga_gbc_box(42, 62, SCREEN_W - 84, 74, COL_BLUE_DRK);
    char buf[40];
    if (g->screen == GS_STAGE_CLEAR) {
        vga_text_center(74, "STAGE CLEAR!", COL_GOLD_HI, COL_BLACK);
        snprintf(buf, sizeof(buf), "SCORE: %06d", g->score);
        vga_text_center(92, buf, COL_WHITE, COL_BLACK);
        vga_text_center(110, "PRESS J OR ENTER FOR NEXT!", COL_CYAN_HI, COL_BLACK);
    } else {
        vga_text_center(74, "GAME OVER", COL_RED_HI, COL_BLACK);
        snprintf(buf, sizeof(buf), "FINAL SCORE: %06d", g->score);
        vga_text_center(92, buf, COL_WHITE, COL_BLACK);
        vga_text_center(110, "PRESS J OR ENTER TO RETRY", COL_GOLD_HI, COL_BLACK);
    }
}
