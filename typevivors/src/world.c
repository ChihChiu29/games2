#include "game.h"
#include "jutsu.h"
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>

uint32_t game_rand(Game *g)
{
    uint32_t x = g->rng;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    g->rng = x;
    return x;
}

float game_randf(Game *g)
{
    return (float)(game_rand(g) & 0xFFFF) / 65536.0f;
}

uint8_t elem_color(Element e)
{
    switch (e) {
        case ELEM_FIRE:      return COL_LIGHT_RED;
        case ELEM_WIND:      return COL_LIGHT_GREEN;
        case ELEM_LIGHTNING: return COL_YELLOW;
        case ELEM_WATER:     return COL_LIGHT_BLUE;
        case ELEM_EARTH:     return COL_BROWN;
        case ELEM_ICE:       return COL_LIGHT_CYAN;
        default:             return COL_WHITE;
    }
}

const char *elem_short(Element e)
{
    switch (e) {
        case ELEM_FIRE:      return "FIRE";
        case ELEM_WIND:      return "WIND";
        case ELEM_LIGHTNING: return "VOLT";
        case ELEM_WATER:     return "WATR";
        case ELEM_EARTH:     return "ERTH";
        case ELEM_ICE:       return "ICE";
        default:             return "PHYS";
    }
}

const char *arch_short(JutsuArchetype a)
{
    switch (a) {
        case ARCH_CHARGE:    return "CHRG";
        case ARCH_OVERDRIVE: return "BUFF";
        case ARCH_STACKING:  return "STCK";
        case ARCH_NUKE:      return "NUKE";
        default:             return "SKIL";
    }
}

static void set_feedback(Game *g, const char *msg, uint8_t col)
{
    snprintf(g->feedback_msg, sizeof(g->feedback_msg), "%s", msg);
    g->feedback_col = col;
    g->feedback_t = 1.6f;
}

static void spawn_fx(Game *g, float x, float y, char ch, uint8_t col, float life)
{
    int i;
    for (i = 0; i < MAX_FX; i++) {
        if (!g->fx[i].active) {
            g->fx[i].active = true;
            g->fx[i].x = x;
            g->fx[i].y = y;
            g->fx[i].glyph = ch;
            g->fx[i].color = col;
            g->fx[i].life = life;
            return;
        }
    }
}

static void spawn_burst(Game *g, float x, float y, float radius, char ch, uint8_t col, int count)
{
    int i;
    for (i = 0; i < count; i++) {
        float ang = game_randf(g) * 6.283185f;
        float r = game_randf(g) * radius;
        spawn_fx(g, x + cosf(ang) * r, y + sinf(ang) * r * 0.75f, ch, col, 0.25f + game_randf(g) * 0.25f);
    }
}

static void spawn_float(Game *g, float x, float y, const char *text, uint8_t col)
{
    char tmp[18];
    int i;
    snprintf(tmp, sizeof(tmp), "%s", text);
    for (i = 0; i < MAX_FLOATS; i++) {
        if (!g->floats[i].active) {
            g->floats[i].active = true;
            g->floats[i].x = x;
            g->floats[i].y = y;
            memcpy(g->floats[i].text, tmp, sizeof(g->floats[i].text));
            g->floats[i].color = col;
            g->floats[i].life = 1.1f;
            return;
        }
    }
}

static void grant_xp(Game *g, int amount)
{
    int i;
    bool bonus = false;
    for (i = 0; i < g->owned_count; i++) {
        if (g->owned[i].kind == JUTSU_CHAKRA_PULSE && g->owned[i].buff_timer > 0.0f) {
            bonus = true;
            break;
        }
    }
    if (bonus) amount = (amount * 5) / 4;
    g->xp += amount;
    if (g->xp >= g->xp_next && g->state == STATE_PLAYING) {
        g->xp -= g->xp_next;
        g->level++;
        g->xp_next = 18 + g->level * 15;
        jutsu_build_draft(g);
        g->state = STATE_LEVELUP;
    }
}

static void spawn_xp(Game *g, float x, float y, int val)
{
    /* Automatic XP grant on kill so player can focus on typing & kiting */
    spawn_fx(g, x, y, '+', COL_LIGHT_GREEN, 0.30f);
    grant_xp(g, val);
}

static void spawn_proj(Game *g, float x, float y, float vx, float vy,
                       float dmg, float life, int pierce, Element elem,
                       char glyph, uint8_t col)
{
    int i;
    for (i = 0; i < MAX_PROJECTILES; i++) {
        if (!g->projs[i].active) {
            memset(&g->projs[i], 0, sizeof(g->projs[i]));
            g->projs[i].active = true;
            g->projs[i].x = x;
            g->projs[i].y = y;
            g->projs[i].vx = vx;
            g->projs[i].vy = vy;
            g->projs[i].dmg = dmg;
            g->projs[i].life = life;
            g->projs[i].pierce = pierce;
            g->projs[i].elem = elem;
            g->projs[i].glyph = glyph;
            g->projs[i].color = col;
            return;
        }
    }
}

static int find_nearest_enemy(const Game *g, float x, float y, float max_dist)
{
    int best = -1;
    float best_d2 = max_dist * max_dist;
    int i;
    for (i = 0; i < MAX_ENEMIES; i++) {
        if (!g->enemies[i].active) continue;
        float dx = g->enemies[i].x - x;
        float dy = g->enemies[i].y - y;
        float d2 = dx * dx + dy * dy;
        if (d2 < best_d2) {
            best_d2 = d2;
            best = i;
        }
    }
    return best;
}

static void damage_enemy(Game *g, int idx, float dmg, Element elem, bool allow_reaction);

static void clamp_to_arena(float *x, float *y)
{
    if (*x < 1.0f) *x = 1.0f;
    if (*x > (float)(ARENA_W - 2)) *x = (float)(ARENA_W - 2);
    if (*y < 1.0f) *y = 1.0f;
    if (*y > (float)(ARENA_H - 2)) *y = (float)(ARENA_H - 2);
}

static void aoe_damage(Game *g, float cx, float cy, float radius, float dmg, Element elem, bool allow_reaction, int skip_idx)
{
    float r2 = radius * radius;
    int i;
    for (i = 0; i < MAX_ENEMIES; i++) {
        if (i == skip_idx || !g->enemies[i].active) continue;
        float dx = g->enemies[i].x - cx;
        float dy = g->enemies[i].y - cy;
        if (dx * dx + dy * dy <= r2) {
            damage_enemy(g, i, dmg, elem, allow_reaction);
        }
    }
}

static void damage_enemy(Game *g, int idx, float dmg, Element elem, bool allow_reaction)
{
    Enemy *e = &g->enemies[idx];
    if (!e->active) return;

    e->hp -= dmg;
    e->hit_flash_t = 0.12f;

    /* Nature Transformation Elemental Reactions */
    if (allow_reaction) {
        if ((elem == ELEM_WIND && e->fire_t > 0.0f) || (elem == ELEM_FIRE && e->wind_t > 0.0f)) {
            /* FIRESTORM! */
            e->fire_t = 0.0f;
            e->wind_t = 0.0f;
            g->reactions_triggered++;
            spawn_burst(g, e->x, e->y, 5.5f, '*', COL_LIGHT_RED, 16);
            spawn_float(g, e->x, e->y - 1.0f, "FIRESTORM!", COL_LIGHT_RED);
            aoe_damage(g, e->x, e->y, 6.0f, dmg * 1.4f + 16.0f, ELEM_FIRE, false, idx);
            e->hp -= (dmg * 1.4f + 16.0f);
        } else if ((elem == ELEM_LIGHTNING && e->water_t > 0.0f) || (elem == ELEM_WATER && e->lightning_t > 0.0f)) {
            /* ELECTRO-CONDUCT! Chain lightning to up to 4 nearby enemies */
            e->water_t = 0.0f;
            e->lightning_t = 0.0f;
            g->reactions_triggered++;
            spawn_burst(g, e->x, e->y, 4.0f, 'z', COL_YELLOW, 12);
            spawn_float(g, e->x, e->y - 1.0f, "CONDUCT!", COL_YELLOW);
            int hits = 0, j;
            for (j = 0; j < MAX_ENEMIES && hits < 4; j++) {
                if (j == idx || !g->enemies[j].active) continue;
                float dx = g->enemies[j].x - e->x;
                float dy = g->enemies[j].y - e->y;
                if (dx * dx + dy * dy <= 9.0f * 9.0f) {
                    spawn_fx(g, g->enemies[j].x, g->enemies[j].y, 'Z', COL_YELLOW, 0.3f);
                    damage_enemy(g, j, dmg * 1.25f + 14.0f, ELEM_LIGHTNING, false);
                    hits++;
                }
            }
        } else if ((elem == ELEM_WIND && e->water_t > 0.0f) || (elem == ELEM_WATER && e->wind_t > 0.0f)) {
            /* FREEZE! */
            e->water_t = 0.0f;
            e->wind_t = 0.0f;
            e->ice_t = 4.0f;
            g->reactions_triggered++;
            spawn_burst(g, e->x, e->y, 2.5f, '*', COL_LIGHT_CYAN, 8);
            spawn_float(g, e->x, e->y - 1.0f, "FREEZE!", COL_LIGHT_CYAN);
        } else if ((elem == ELEM_EARTH || elem == ELEM_PHYSICAL) && e->ice_t > 0.0f) {
            /* SHATTER! */
            e->ice_t = 0.0f;
            g->reactions_triggered++;
            spawn_burst(g, e->x, e->y, 5.0f, '/', COL_LIGHT_CYAN, 16);
            spawn_float(g, e->x, e->y - 1.0f, "SHATTER!", COL_LIGHT_CYAN);
            e->hp -= (dmg * 1.6f + 22.0f);
            aoe_damage(g, e->x, e->y, 5.0f, dmg * 1.1f + 14.0f, ELEM_PHYSICAL, false, idx);
        } else if ((elem == ELEM_EARTH && e->fire_t > 0.0f) || (elem == ELEM_FIRE && e->earth_t > 0.0f)) {
            /* LAVA / MAGMA! */
            e->earth_t = 0.0f;
            e->fire_t = 4.0f;
            g->reactions_triggered++;
            spawn_burst(g, e->x, e->y, 4.5f, '#', COL_LIGHT_RED, 14);
            spawn_float(g, e->x, e->y - 1.0f, "LAVA!", COL_LIGHT_RED);
            e->hp -= (dmg * 1.3f + 18.0f);
            aoe_damage(g, e->x, e->y, 4.8f, dmg * 1.3f + 18.0f, ELEM_FIRE, false, idx);
        }
    }

    /* Apply elemental status */
    switch (elem) {
        case ELEM_FIRE:      if (e->fire_t < 3.5f) e->fire_t = 3.5f; break;
        case ELEM_WATER:     if (e->water_t < 4.5f) e->water_t = 4.5f; break;
        case ELEM_WIND:      if (e->wind_t < 3.5f) e->wind_t = 3.5f; break;
        case ELEM_LIGHTNING: if (e->lightning_t < 3.5f) e->lightning_t = 3.5f; break;
        case ELEM_EARTH:     if (e->earth_t < 4.0f) e->earth_t = 4.0f; break;
        case ELEM_ICE:       if (e->ice_t < 3.5f) e->ice_t = 3.5f; break;
        default: break;
    }

    if (e->hp <= 0.0f && e->active) {
        e->active = false;
        g->kills++;
        spawn_fx(g, e->x, e->y, '%', e->color, 0.25f);
        spawn_xp(g, e->x, e->y, e->xp_value);
    }
}

static void fire_directed_proj(Game *g, float ox, float oy, float speed, float dmg,
                               float life, int pierce, Element elem, char glyph, uint8_t col,
                               float spread_rad)
{
    int target = find_nearest_enemy(g, ox, oy, 36.0f);
    float dx = g->face_x;
    float dy = g->face_y;
    if (target >= 0) {
        dx = g->enemies[target].x - ox;
        dy = g->enemies[target].y - oy;
    }
    float len = sqrtf(dx * dx + dy * dy);
    if (len < 0.01f) { dx = 1.0f; dy = 0.0f; }
    else { dx /= len; dy /= len; }

    if (spread_rad != 0.0f) {
        float c = cosf(spread_rad), s = sinf(spread_rad);
        float ndx = dx * c - dy * s;
        float ndy = dx * s + dy * c;
        dx = ndx; dy = ndy;
    }

    spawn_proj(g, ox, oy, dx * speed, dy * speed, dmg, life, pierce, elem, glyph, col);
}

static void spawn_ally(Game *g, float x, float y, bool is_decoy, float life)
{
    int i;
    clamp_to_arena(&x, &y);
    for (i = 0; i < MAX_CLONES; i++) {
        if (!g->allies[i].active) {
            g->allies[i].active = true;
            g->allies[i].x = x;
            g->allies[i].y = y;
            g->allies[i].life = life;
            g->allies[i].fire_timer = 0.4f;
            g->allies[i].is_decoy = is_decoy;
            g->allies[i].glyph = is_decoy ? '%' : '@';
            g->allies[i].color = is_decoy ? COL_DARK_GRAY : COL_LIGHT_CYAN;
            return;
        }
    }
}

static void activate_jutsu(Game *g, OwnedJutsu *j)
{
    g->jutsus_cast++;

    /* 1. Archetype state updates */
    if (j->kind == JUTSU_ITACHI_CROW) {
        if (j->charges < j->max_charges) {
            j->charges++;
            spawn_burst(g, g->px, g->py, 2.5f, 'v', COL_LIGHT_MAGENTA, 8);
            spawn_float(g, g->px, g->py - 1.5f, "CROW +1!", COL_LIGHT_MAGENTA);
        } else {
            spawn_float(g, g->px, g->py - 1.5f, "CROW MAX!", COL_LIGHT_MAGENTA);
        }
        return;
    }

    if (j->arch == ARCH_CHARGE) {
        int add = 3 + j->level;
        j->charges += add;
        if (j->charges > j->max_charges) j->charges = j->max_charges;
        j->fire_timer = 0.0f; /* Fire immediately! */
        spawn_float(g, g->px, g->py - 1.5f, j->name, elem_color(j->element));
        return;
    }

    if (j->arch == ARCH_OVERDRIVE) {
        j->buff_timer = j->buff_duration;
        j->fire_timer = 0.0f;
        spawn_burst(g, g->px, g->py, 3.5f, '*', elem_color(j->element), 10);
        spawn_float(g, g->px, g->py - 1.5f, j->name, elem_color(j->element));
        return;
    }

    if (j->arch == ARCH_STACKING) {
        if (j->stacks < j->max_stacks) j->stacks++;
        int s = j->stacks;
        if (j->kind == JUTSU_RASENGAN) {
            int k;
            for (k = 0; k < s; k++) {
                float ang = (6.283185f * (float)k) / (float)s;
                spawn_proj(g, g->px, g->py, cosf(ang) * 14.0f, sinf(ang) * 11.0f,
                           j->damage * (1.0f + 0.25f * (float)s), 1.2f, 4,
                           ELEM_WIND, 'o', COL_LIGHT_CYAN);
            }
            spawn_float(g, g->px, g->py - 1.5f, "RASENGAN!", COL_LIGHT_CYAN);
        } else if (j->kind == JUTSU_EARTH_SPIKE) {
            int k;
            for (k = 0; k < s + 1; k++) {
                int t = find_nearest_enemy(g, g->px + (game_randf(g) - 0.5f) * 16.0f,
                                           g->py + (game_randf(g) - 0.5f) * 14.0f, j->range + 8.0f);
                if (t >= 0) {
                    float ex = g->enemies[t].x, ey = g->enemies[t].y;
                    spawn_burst(g, ex, ey, 2.5f + 0.3f * (float)s, '^', COL_BROWN, 8);
                    aoe_damage(g, ex, ey, 3.0f + 0.4f * (float)s, j->damage * (1.0f + 0.2f * (float)s), ELEM_EARTH, true, -1);
                }
            }
            spawn_float(g, g->px, g->py - 1.5f, "EARTH SPIKE!", COL_BROWN);
        }
        return;
    }

    /* 2. Utility skills (Itachi's Fireball & Amaterasu) & Nukes */
    if (j->kind == JUTSU_ITACHI_FIREBALL) {
        fire_directed_proj(g, g->px, g->py, 22.0f, j->damage, 1.4f, 6, ELEM_FIRE, 'O', COL_LIGHT_RED, 0.0f);
        fire_directed_proj(g, g->px, g->py, 20.0f, j->damage * 0.6f, 1.1f, 3, ELEM_FIRE, '*', COL_YELLOW, 0.18f);
        fire_directed_proj(g, g->px, g->py, 20.0f, j->damage * 0.6f, 1.1f, 3, ELEM_FIRE, '*', COL_YELLOW, -0.18f);
        spawn_float(g, g->px, g->py - 1.5f, "KATON!", COL_LIGHT_RED);
        j->cooldown = j->max_cooldown;
    } else if (j->kind == JUTSU_ITACHI_AMATERASU) {
        int t = find_nearest_enemy(g, g->px, g->py, 60.0f);
        if (t >= 0) {
            float tx = g->enemies[t].x, ty = g->enemies[t].y;
            int i;
            for (i = 0; i < MAX_ENEMIES; i++) {
                if (!g->enemies[i].active) continue;
                float dx = g->enemies[i].x - tx;
                float dy = g->enemies[i].y - ty;
                if (dx * dx + dy * dy <= 5.5f * 5.5f) {
                    g->enemies[i].amaterasu_t = 6.0f + (float)j->level;
                    damage_enemy(g, i, j->damage, ELEM_FIRE, true);
                }
            }
            spawn_burst(g, tx, ty, 5.0f, '#', COL_LIGHT_MAGENTA, 16);
            spawn_float(g, tx, ty - 1.5f, "AMATERASU!", COL_LIGHT_MAGENTA);
            j->cooldown = j->max_cooldown;
        } else {
            spawn_float(g, g->px, g->py - 1.5f, "NO TARGET!", COL_DARK_GRAY);
        }
    } else if (j->kind == JUTSU_KIRIN) {
        g->screen_flash_t = 0.22f;
        g->screen_flash_col = COL_YELLOW;
        int i;
        for (i = 0; i < MAX_ENEMIES; i++) {
            if (!g->enemies[i].active) continue;
            spawn_fx(g, g->enemies[i].x, g->enemies[i].y, '!', COL_YELLOW, 0.45f);
            damage_enemy(g, i, j->damage, ELEM_LIGHTNING, true);
        }
        spawn_float(g, g->px, g->py - 2.0f, "KIRIN!!", COL_YELLOW);
    } else if (j->kind == JUTSU_SHINRA_TENSEI) {
        g->screen_flash_t = 0.22f;
        g->screen_flash_col = COL_WHITE;
        int i;
        for (i = 0; i < MAX_ENEMIES; i++) {
            if (!g->enemies[i].active) continue;
            float dx = g->enemies[i].x - g->px;
            float dy = g->enemies[i].y - g->py;
            float d = sqrtf(dx * dx + dy * dy);
            if (d < j->range) {
                if (d < 0.1f) { dx = 1.0f; dy = 0.0f; d = 1.0f; }
                g->enemies[i].x += (dx / d) * 11.0f;
                g->enemies[i].y += (dy / d) * 9.0f;
                clamp_to_arena(&g->enemies[i].x, &g->enemies[i].y);
                damage_enemy(g, i, j->damage, ELEM_PHYSICAL, true);
            }
        }
        spawn_burst(g, g->px, g->py, 10.0f, 'O', COL_WHITE, 24);
        spawn_float(g, g->px, g->py - 2.0f, "SHINRA TENSEI!", COL_WHITE);
    } else if (j->kind == JUTSU_GREAT_VORTEX) {
        g->screen_flash_t = 0.18f;
        g->screen_flash_col = COL_LIGHT_BLUE;
        spawn_burst(g, g->px, g->py, 14.0f, '~', COL_LIGHT_BLUE, 28);
        aoe_damage(g, g->px, g->py, j->range, j->damage, ELEM_WATER, true, -1);
        spawn_float(g, g->px, g->py - 2.0f, "GREAT VORTEX!", COL_LIGHT_BLUE);
    } else if (j->kind == JUTSU_TSUKUYOMI) {
        g->screen_flash_t = 0.25f;
        g->screen_flash_col = COL_RED;
        int i;
        for (i = 0; i < MAX_ENEMIES; i++) {
            if (!g->enemies[i].active) continue;
            g->enemies[i].ice_t = 4.5f;
            damage_enemy(g, i, j->damage, ELEM_ICE, false);
        }
        spawn_float(g, g->px, g->py - 2.0f, "TSUKUYOMI!!", COL_LIGHT_RED);
    }
}

static void update_owned_jutsus(Game *g, float dt)
{
    int i;
    for (i = 0; i < g->owned_count; i++) {
        OwnedJutsu *j = &g->owned[i];
        if (j->cooldown > 0.0f) {
            j->cooldown -= dt;
            if (j->cooldown < 0.0f) j->cooldown = 0.0f;
        }
        if (j->buff_timer > 0.0f) {
            j->buff_timer -= dt;
            if (j->buff_timer < 0.0f) j->buff_timer = 0.0f;
        }
        if (j->fire_timer > 0.0f) {
            j->fire_timer -= dt;
        }

        /* Auto-firing charge subweapons */
        if (j->arch == ARCH_CHARGE && j->charges > 0 && j->fire_timer <= 0.0f) {
            if (j->kind == JUTSU_GALE_PALM) {
                fire_directed_proj(g, g->px, g->py, 26.0f, j->damage, 1.0f, 3, ELEM_WIND, ')', COL_LIGHT_GREEN, 0.0f);
                j->charges--;
                j->fire_timer = 0.45f;
            } else if (j->kind == JUTSU_WATER_DRAGON) {
                fire_directed_proj(g, g->px, g->py, 18.0f, j->damage, 1.3f, 5, ELEM_WATER, '~', COL_LIGHT_BLUE, 0.0f);
                j->charges--;
                j->fire_timer = 0.65f;
            } else if (j->kind == JUTSU_ICE_MIRRORS) {
                fire_directed_proj(g, g->px, g->py, 28.0f, j->damage, 1.0f, 1, ELEM_ICE, '*', COL_LIGHT_CYAN, -0.1f);
                fire_directed_proj(g, g->px, g->py, 28.0f, j->damage, 1.0f, 1, ELEM_ICE, '*', COL_LIGHT_CYAN,  0.1f);
                j->charges--;
                j->fire_timer = 0.50f;
            } else if (j->kind == JUTSU_SHADOW_CLONE) {
                spawn_ally(g, g->px + (game_randf(g) - 0.5f) * 4.0f,
                           g->py + (game_randf(g) - 0.5f) * 4.0f, false, 10.0f + (float)j->level * 2.0f);
                j->charges--;
                j->fire_timer = 1.2f;
            } else if (j->kind == JUTSU_FLYING_RAIJIN) {
                int t = find_nearest_enemy(g, g->px, g->py, 28.0f);
                if (t >= 0) {
                    float tx = g->enemies[t].x, ty = g->enemies[t].y;
                    spawn_fx(g, g->px, g->py, '+', COL_YELLOW, 0.4f);
                    g->px = tx;
                    g->py = ty;
                    clamp_to_arena(&g->px, &g->py);
                    g->invuln_t = 0.65f;
                    spawn_burst(g, tx, ty, 4.0f, 'z', COL_YELLOW, 12);
                    aoe_damage(g, tx, ty, 5.0f, j->damage, ELEM_LIGHTNING, true, -1);
                    j->charges--;
                    j->fire_timer = 0.9f;
                }
            } else if (j->kind == JUTSU_EXPLOSIVE_TAG) {
                int p;
                for (p = 0; p < MAX_PROJECTILES; p++) {
                    if (!g->projs[p].active) {
                        memset(&g->projs[p], 0, sizeof(g->projs[p]));
                        g->projs[p].active = true;
                        g->projs[p].x = g->px;
                        g->projs[p].y = g->py;
                        g->projs[p].dmg = j->damage;
                        g->projs[p].life = 12.0f;
                        g->projs[p].elem = ELEM_FIRE;
                        g->projs[p].glyph = 'x';
                        g->projs[p].color = COL_LIGHT_RED;
                        g->projs[p].is_tag = true;
                        break;
                    }
                }
                j->charges--;
                j->fire_timer = 0.85f;
            }
        }

        /* Active Overdrive subweapons */
        if (j->arch == ARCH_OVERDRIVE && j->buff_timer > 0.0f && j->fire_timer <= 0.0f) {
            if (j->kind == JUTSU_CHIDORI_STREAM) {
                spawn_burst(g, g->px, g->py, j->range * 0.65f, 'z', COL_YELLOW, 8);
                aoe_damage(g, g->px, g->py, j->range, j->damage, ELEM_LIGHTNING, true, -1);
                j->fire_timer = 0.55f;
            } else if (j->kind == JUTSU_PHOENIX_FLOWER) {
                float ang = game_randf(g) * 6.283185f;
                spawn_proj(g, g->px, g->py, cosf(ang) * 20.0f, sinf(ang) * 16.0f,
                           j->damage, 0.95f, 1, ELEM_FIRE, '*', COL_LIGHT_RED);
                j->fire_timer = 0.16f;
            } else if (j->kind == JUTSU_CHAKRA_PULSE) {
                g->hp += 1.5f;
                if (g->hp > g->max_hp) g->hp = g->max_hp;
                spawn_burst(g, g->px, g->py, 4.0f, '+', COL_LIGHT_GREEN, 6);
                aoe_damage(g, g->px, g->py, 6.0f, j->damage, ELEM_PHYSICAL, true, -1);
                j->fire_timer = 0.9f;
            }
        }
    }
}

static void submit_active_buffer(Game *g)
{
    char *buf = g->buffers[g->active_buffer];
    int len = g->buffer_len[g->active_buffer];
    /* Trim accidental trailing spaces before matching */
    while (len > 0 && buf[len - 1] == ' ') {
        buf[--len] = '\0';
        g->buffer_len[g->active_buffer] = len;
    }
    if (len <= 0) return;

    int i;
    for (i = 0; i < g->owned_count; i++) {
        if (strcmp(buf, g->owned[i].trigger) == 0) {
            if (g->owned[i].cooldown > 0.0f) {
                char msg[64];
                snprintf(msg, sizeof(msg), "%s cooling down (%.1fs) - buffer cleared",
                         g->owned[i].name, g->owned[i].cooldown);
                set_feedback(g, msg, COL_YELLOW);
                buf[0] = '\0';
                g->buffer_len[g->active_buffer] = 0;
                return;
            }
            activate_jutsu(g, &g->owned[i]);
            /* Clear active buffer on successful trigger */
            buf[0] = '\0';
            g->buffer_len[g->active_buffer] = 0;
            {
                char msg[64];
                snprintf(msg, sizeof(msg), "Cast %s!", g->owned[i].name);
                set_feedback(g, msg, elem_color(g->owned[i].element));
            }
            return;
        }
    }

    /* Mistyped / no match -> nothing fires, and Enter ALWAYS clears the active buffer */
    buf[0] = '\0';
    g->buffer_len[g->active_buffer] = 0;
    set_feedback(g, "No matching jutsu! (Buffer cleared)", COL_LIGHT_RED);
}

static void spawn_enemy(Game *g)
{
    int i;
    for (i = 0; i < MAX_ENEMIES; i++) {
        if (!g->enemies[i].active) {
            Enemy *e = &g->enemies[i];
            memset(e, 0, sizeof(*e));
            e->active = true;

            /* Spawn along arena edge */
            int side = (int)(game_rand(g) % 4);
            if (side == 0)      { e->x = game_randf(g) * (float)(ARENA_W - 2) + 1.0f; e->y = 1.0f; }
            else if (side == 1) { e->x = game_randf(g) * (float)(ARENA_W - 2) + 1.0f; e->y = (float)(ARENA_H - 2); }
            else if (side == 2) { e->x = 1.0f; e->y = game_randf(g) * (float)(ARENA_H - 2) + 1.0f; }
            else                { e->x = (float)(ARENA_W - 2); e->y = game_randf(g) * (float)(ARENA_H - 2) + 1.0f; }

            float scale = 1.0f + g->elapsed / 75.0f;
            float spd_scale = 1.0f + (float)(g->wave - 1) * 0.08f;
            if (spd_scale > 1.75f) spd_scale = 1.75f;
            int roll = (int)(game_rand(g) % 100);

            if (g->wave >= 3 && roll < 8) {
                /* Jonin / Akatsuki Elite */
                e->glyph = 'J';
                e->color = COL_LIGHT_MAGENTA;
                e->max_hp = 65.0f * scale;
                e->speed = 3.3f * spd_scale;
                e->contact_dmg = 14.0f;
                e->xp_value = 18;
                e->is_boss = true;
            } else if (roll < 35) {
                /* Sound Ninja (fast) */
                e->glyph = 's';
                e->color = COL_YELLOW;
                e->max_hp = 18.0f * scale;
                e->speed = 4.0f * spd_scale;
                e->contact_dmg = 7.0f;
                e->xp_value = 6;
            } else if (roll < 60) {
                /* Puppet (tanky) */
                e->glyph = 'p';
                e->color = COL_BROWN;
                e->max_hp = 38.0f * scale;
                e->speed = 2.3f * spd_scale;
                e->contact_dmg = 11.0f;
                e->xp_value = 9;
            } else {
                /* Rogue Genin */
                e->glyph = 'g';
                e->color = COL_LIGHT_GRAY;
                e->max_hp = 22.0f * scale;
                e->speed = 2.9f * spd_scale;
                e->contact_dmg = 8.0f;
                e->xp_value = 5;
            }
            e->hp = e->max_hp;
            return;
        }
    }
}

void game_init(Game *g, uint32_t seed)
{
    memset(g, 0, sizeof(*g));
    g->rng = seed ? seed : 0x51A7BEEFU;
    g->state = STATE_TITLE;
}

void game_start_run(Game *g)
{
    uint32_t keep_rng = g->rng;
    memset(g, 0, sizeof(*g));
    g->rng = keep_rng;
    g->state = STATE_PLAYING;

    g->px = (float)ARENA_W * 0.5f;
    g->py = (float)ARENA_H * 0.5f;
    g->face_x = 1.0f;
    g->face_y = 0.0f;
    g->max_hp = 100.0f;
    g->hp = g->max_hp;
    g->move_speed = 13.0f;
    g->level = 1;
    g->xp = 0;
    g->xp_next = 18;
    g->wave = 1;

    g->shuriken_dmg = 15.0f;
    g->shuriken_count = 1;
    g->shuriken_timer = 0.25f;

    /* Start with 1 typing buffer (key '1'); unlock up to 10 via level-up */
    g->unlocked_buffers = 1;
    g->active_buffer = 0;

    jutsu_init_itachi(g);
    /* Spawn 3 initial enemies right away so action starts immediately */
    spawn_enemy(g);
    spawn_enemy(g);
    spawn_enemy(g);
    set_feedback(g, "Type 'crow', 'fireball', or 'amaterasu' + Enter!", COL_LIGHT_CYAN);
}

static bool has_eight_gates(const Game *g)
{
    int i;
    for (i = 0; i < g->owned_count; i++) {
        if (g->owned[i].kind == JUTSU_EIGHT_GATES && g->owned[i].buff_timer > 0.0f) return true;
    }
    return false;
}

static bool has_chakra_pulse(const Game *g)
{
    int i;
    for (i = 0; i < g->owned_count; i++) {
        if (g->owned[i].kind == JUTSU_CHAKRA_PULSE && g->owned[i].buff_timer > 0.0f) return true;
    }
    return false;
}

void game_update(Game *g, float dt)
{
    int k;
    MouseState m = platform_mouse();

    if (g->state == STATE_TITLE) {
        while ((k = platform_pop_key()) != KEY_NONE) {
            if (k == KEY_ENTER || k == ' ') {
                game_start_run(g);
                return;
            } else if (k == KEY_ESC) {
                platform_shutdown();
                exit(0);
            }
        }
        if (m.left_clicked) {
            game_start_run(g);
        }
        return;
    }

    if (g->state == STATE_GAMEOVER) {
        while ((k = platform_pop_key()) != KEY_NONE) {
            if (k == KEY_ENTER || k == 'r') {
                game_start_run(g);
                return;
            } else if (k == KEY_ESC || k == 'q') {
                platform_shutdown();
                exit(0);
            }
        }
        if (m.left_clicked) {
            game_start_run(g);
        }
        return;
    }

    if (g->state == STATE_LEVELUP) {
        while ((k = platform_pop_key()) != KEY_NONE) {
            if (k >= '1' && k <= '3') {
                int idx = k - '1';
                if (idx < g->draft_count) {
                    jutsu_apply_draft(g, idx);
                    return;
                }
            }
        }
        if (m.left_clicked && m.x >= 11 && m.x <= 68) {
            /* Click on choice box rows 14..19, 21..26, 28..33 */
            int idx = -1;
            if (m.y >= 14 && m.y <= 19) idx = 0;
            else if (m.y >= 21 && m.y <= 26) idx = 1;
            else if (m.y >= 28 && m.y <= 33) idx = 2;
            if (idx >= 0 && idx < g->draft_count) {
                jutsu_apply_draft(g, idx);
            }
        }
        return;
    }

    /* === STATE_PLAYING === */
    g->elapsed += dt;
    g->wave = 1 + (int)(g->elapsed / 25.0f);
    if (g->invuln_t > 0.0f) g->invuln_t -= dt;
    if (g->feedback_t > 0.0f) g->feedback_t -= dt;
    if (g->screen_flash_t > 0.0f) g->screen_flash_t -= dt;

    /* 1. Process typing keystrokes & buffer switching (1..0) */
    while ((k = platform_pop_key()) != KEY_NONE) {
        if (k >= '0' && k <= '9') {
            int slot = (k == '0') ? 9 : (k - '1');
            if (slot < g->unlocked_buffers) {
                g->active_buffer = slot;
            } else {
                char msg[48];
                snprintf(msg, sizeof(msg), "Slot %c locked! Unlock via Level Up", (char)k);
                set_feedback(g, msg, COL_DARK_GRAY);
            }
        } else if (k == KEY_ENTER) {
            submit_active_buffer(g);
        } else if (k == KEY_BACKSPACE) {
            int len = g->buffer_len[g->active_buffer];
            if (len > 0) {
                g->buffer_len[g->active_buffer] = len - 1;
                g->buffers[g->active_buffer][len - 1] = '\0';
            }
        } else if (k == KEY_ESC) {
            g->buffer_len[g->active_buffer] = 0;
            g->buffers[g->active_buffer][0] = '\0';
        } else if ((k >= 'a' && k <= 'z') || k == ' ') {
            int len = g->buffer_len[g->active_buffer];
            if (k == ' ' && (len == 0 || g->buffers[g->active_buffer][len - 1] == ' ')) {
                continue;
            }
            if (len < MAX_BUFFER_LEN - 1) {
                g->buffers[g->active_buffer][len] = (char)k;
                g->buffers[g->active_buffer][len + 1] = '\0';
                g->buffer_len[g->active_buffer] = len + 1;
            }
        }
    }

    /* 2. Mouse click-to-move / hold-to-steer (or click buffer tabs on row 47) */
    if (m.left_clicked || m.left_down) {
        if (m.x >= ARENA_X && m.x < ARENA_X + ARENA_W &&
            m.y >= ARENA_Y && m.y < ARENA_Y + ARENA_H) {
            g->has_move_target = true;
            g->target_x = (float)(m.x - ARENA_X);
            g->target_y = (float)(m.y - ARENA_Y);
        } else if (m.left_clicked && m.y == TYPING_Y + 1 && m.x >= 10 && m.x < 60) {
            int slot = (m.x - 10) / 5;
            if (slot >= 0 && slot < g->unlocked_buffers) {
                g->active_buffer = slot;
            }
        }
    }

    /* 3. Movement: Arrow keys override click-to-move */
    float mx = 0.0f, my = 0.0f;
    if (platform_arrow_up())    my -= 1.0f;
    if (platform_arrow_down())  my += 1.0f;
    if (platform_arrow_left())  mx -= 1.0f;
    if (platform_arrow_right()) mx += 1.0f;

    float spd = g->move_speed * (has_eight_gates(g) ? 1.55f : 1.0f);

    if (mx != 0.0f || my != 0.0f) {
        g->has_move_target = false;
        float len = sqrtf(mx * mx + my * my);
        mx /= len; my /= len;
        g->px += mx * spd * dt;
        g->py += my * spd * 0.85f * dt;
        g->face_x = mx;
        g->face_y = my;
    } else if (g->has_move_target) {
        float dx = g->target_x - g->px;
        float dy = g->target_y - g->py;
        float d = sqrtf(dx * dx + dy * dy);
        if (d < 0.6f) {
            g->has_move_target = false;
        } else {
            dx /= d; dy /= d;
            g->px += dx * spd * dt;
            g->py += dy * spd * 0.85f * dt;
            g->face_x = dx;
            g->face_y = dy;
        }
    }

    if (g->px < 1.0f) g->px = 1.0f;
    if (g->px > (float)(ARENA_W - 2)) g->px = (float)(ARENA_W - 2);
    if (g->py < 1.0f) g->py = 1.0f;
    if (g->py > (float)(ARENA_H - 2)) g->py = (float)(ARENA_H - 2);

    /* 4. Auto-attacking Main Weapon: Itachi's Shuriken Mastery */
    g->shuriken_timer -= dt * (has_eight_gates(g) ? 2.0f : 1.0f);
    if (g->shuriken_timer <= 0.0f) {
        int s;
        for (s = 0; s < g->shuriken_count; s++) {
            float spread = ((float)s - 0.5f * (float)(g->shuriken_count - 1)) * 0.18f;
            fire_directed_proj(g, g->px, g->py, 26.0f, g->shuriken_dmg, 1.1f, 1,
                               ELEM_PHYSICAL, '*', COL_WHITE, spread);
        }
        g->shuriken_timer = 0.68f;
    }

    /* 5. Update owned subweapons/skills */
    update_owned_jutsus(g, dt);
    if (g->state != STATE_PLAYING) return;

    /* 6. Spawn enemy waves (gentler initial pace, ramps up per wave) */
    g->spawn_timer -= dt;
    if (g->spawn_timer <= 0.0f) {
        int count = 1 + g->wave / 3;
        int c;
        for (c = 0; c < count; c++) spawn_enemy(g);
        float interval = 1.45f - (float)(g->wave - 1) * 0.10f;
        if (interval < 0.45f) interval = 0.45f;
        g->spawn_timer = interval;
    }

    /* 7. Update Allies (Crow Decoys & Shadow Clones) */
    int i;
    for (i = 0; i < MAX_CLONES; i++) {
        AllyUnit *a = &g->allies[i];
        if (!a->active) continue;
        a->life -= dt;
        if (a->life <= 0.0f) {
            spawn_burst(g, a->x, a->y, 2.0f, '*', a->color, 5);
            a->active = false;
            continue;
        }
        if (!a->is_decoy) {
            /* Shadow clone loosely follows player and throws kunai */
            float dx = g->px - a->x;
            float dy = g->py - a->y;
            float d = sqrtf(dx * dx + dy * dy);
            if (d > 5.0f) {
                a->x += (dx / d) * 8.0f * dt;
                a->y += (dy / d) * 7.0f * dt;
            }
            a->fire_timer -= dt;
            if (a->fire_timer <= 0.0f) {
                fire_directed_proj(g, a->x, a->y, 24.0f, 10.0f, 0.9f, 1,
                                   ELEM_PHYSICAL, '-', COL_LIGHT_CYAN, 0.0f);
                a->fire_timer = 0.9f;
            }
        }
    }

    /* 8. Update Projectiles */
    for (i = 0; i < MAX_PROJECTILES; i++) {
        Projectile *p = &g->projs[i];
        if (!p->active) continue;
        p->life -= dt;
        if (p->life <= 0.0f) { p->active = false; continue; }

        p->x += p->vx * dt;
        p->y += p->vy * dt;
        if (p->x < 0.0f || p->x >= (float)ARENA_W || p->y < 0.0f || p->y >= (float)ARENA_H) {
            p->active = false;
            continue;
        }

        int j;
        for (j = 0; j < MAX_ENEMIES; j++) {
            Enemy *e = &g->enemies[j];
            if (!e->active) continue;
            float dx = e->x - p->x;
            float dy = e->y - p->y;
            float hit_r = p->is_tag ? 2.4f : 1.35f;
            if (dx * dx + dy * dy <= hit_r * hit_r) {
                if (p->is_tag) {
                    spawn_burst(g, p->x, p->y, 4.5f, '*', COL_LIGHT_RED, 14);
                    aoe_damage(g, p->x, p->y, 4.8f, p->dmg, ELEM_FIRE, true, -1);
                    p->active = false;
                    break;
                } else {
                    damage_enemy(g, j, p->dmg, p->elem, true);
                    p->pierce--;
                    if (p->pierce <= 0) {
                        p->active = false;
                        break;
                    }
                }
            }
        }
    }
    if (g->state != STATE_PLAYING) return;

    /* 9. Update Enemies (movement, elemental DoT, Amaterasu spread, player contact) */
    for (i = 0; i < MAX_ENEMIES; i++) {
        Enemy *e = &g->enemies[i];
        if (!e->active) continue;

        if (e->hit_flash_t > 0.0f) e->hit_flash_t -= dt;
        if (e->fire_t > 0.0f) {
            e->fire_t -= dt;
            e->hp -= 5.0f * dt;
        }
        if (e->amaterasu_t > 0.0f) {
            e->amaterasu_t -= dt;
            e->hp -= 16.0f * dt;
            /* Spread Black Flames to adjacent enemies! */
            int j;
            for (j = 0; j < MAX_ENEMIES; j++) {
                if (j == i || !g->enemies[j].active || g->enemies[j].amaterasu_t > 0.5f) continue;
                float dx = g->enemies[j].x - e->x;
                float dy = g->enemies[j].y - e->y;
                if (dx * dx + dy * dy <= 3.2f * 3.2f) {
                    g->enemies[j].amaterasu_t = e->amaterasu_t * 0.85f;
                    if (g->enemies[j].fire_t < 3.5f) g->enemies[j].fire_t = 3.5f;
                    spawn_fx(g, g->enemies[j].x, g->enemies[j].y, '#', COL_LIGHT_MAGENTA, 0.25f);
                }
            }
        }
        if (e->water_t > 0.0f) e->water_t -= dt;
        if (e->wind_t > 0.0f) e->wind_t -= dt;
        if (e->lightning_t > 0.0f) e->lightning_t -= dt;
        if (e->earth_t > 0.0f) e->earth_t -= dt;
        if (e->ice_t > 0.0f) e->ice_t -= dt;

        if (e->hp <= 0.0f) {
            e->active = false;
            g->kills++;
            spawn_xp(g, e->x, e->y, e->xp_value);
            if (g->state != STATE_PLAYING) return;
            continue;
        }

        /* Move toward nearest active decoy or player */
        float tx = g->px, ty = g->py;
        int a;
        for (a = 0; a < MAX_CLONES; a++) {
            if (g->allies[a].active) {
                float adx = g->allies[a].x - e->x;
                float ady = g->allies[a].y - e->y;
                if (adx * adx + ady * ady < 14.0f * 14.0f) {
                    tx = g->allies[a].x;
                    ty = g->allies[a].y;
                    break;
                }
            }
        }

        float spd_mult = (e->ice_t > 0.0f) ? 0.15f : 1.0f;
        float dx = tx - e->x;
        float dy = ty - e->y;
        float d = sqrtf(dx * dx + dy * dy);
        if (d > 0.1f) {
            e->x += (dx / d) * e->speed * spd_mult * dt;
            e->y += (dy / d) * e->speed * 0.85f * spd_mult * dt;
        }

        /* Contact damage with player (auto-triggers banked Crow Substitution Shield!) */
        float pdx = g->px - e->x;
        float pdy = g->py - e->y;
        if (pdx * pdx + pdy * pdy < 1.15f * 1.15f && g->invuln_t <= 0.0f) {
            /* Check for banked Crow Substitution charge */
            OwnedJutsu *crow = NULL;
            int ci;
            for (ci = 0; ci < g->owned_count; ci++) {
                if (g->owned[ci].kind == JUTSU_ITACHI_CROW && g->owned[ci].charges > 0) {
                    crow = &g->owned[ci];
                    break;
                }
            }
            if (crow) {
                crow->charges--;
                spawn_ally(g, g->px, g->py, true, 4.0f);
                spawn_burst(g, g->px, g->py, 3.5f, 'v', COL_LIGHT_MAGENTA, 12);
                aoe_damage(g, g->px, g->py, 5.5f, crow->damage, ELEM_PHYSICAL, true, -1);

                /* Pick safest open tile away from enemies */
                float nx = g->px, ny = g->py;
                float best_score = -1.0f;
                int tries;
                for (tries = 0; tries < 14; tries++) {
                    float cx = 3.0f + game_randf(g) * (float)(ARENA_W - 6);
                    float cy = 3.0f + game_randf(g) * (float)(ARENA_H - 6);
                    int ne = find_nearest_enemy(g, cx, cy, 60.0f);
                    float score = 60.0f;
                    if (ne >= 0) {
                        float edx = g->enemies[ne].x - cx;
                        float edy = g->enemies[ne].y - cy;
                        score = sqrtf(edx * edx + edy * edy);
                    }
                    if (score > best_score) { best_score = score; nx = cx; ny = cy; }
                }
                g->px = nx;
                g->py = ny;
                clamp_to_arena(&g->px, &g->py);
                g->invuln_t = 0.85f;
                g->has_move_target = false;
                g->screen_flash_t = 0.14f;
                g->screen_flash_col = COL_LIGHT_MAGENTA;
                spawn_burst(g, g->px, g->py, 2.5f, 'v', COL_LIGHT_MAGENTA, 8);
                spawn_float(g, g->px, g->py - 1.5f, "CROW SUB!", COL_LIGHT_MAGENTA);
                set_feedback(g, "Crow Substitution saved you!", COL_LIGHT_MAGENTA);
                if (g->state != STATE_PLAYING) return;
                continue;
            }

            g->hp -= e->contact_dmg;
            g->invuln_t = 0.55f;
            g->screen_flash_t = 0.12f;
            g->screen_flash_col = COL_RED;
            if (g->hp <= 0.0f) {
                g->hp = 0.0f;
                g->state = STATE_GAMEOVER;
                return;
            }
        }
    }

    /* 10. Update XP Gems */
    float magnet = has_chakra_pulse(g) ? 16.0f : 8.5f;
    for (i = 0; i < MAX_GEMS; i++) {
        XpGem *gm = &g->gems[i];
        if (!gm->active) continue;
        float dx = g->px - gm->x;
        float dy = g->py - gm->y;
        float d = sqrtf(dx * dx + dy * dy);
        if (d < magnet && d > 0.1f) {
            gm->x += (dx / d) * 18.0f * dt;
            gm->y += (dy / d) * 16.0f * dt;
        }
        if (d < 1.4f) {
            g->xp += gm->value;
            gm->active = false;
            if (g->xp >= g->xp_next) {
                g->xp -= g->xp_next;
                g->level++;
                g->xp_next = 18 + g->level * 15;
                jutsu_build_draft(g);
                g->state = STATE_LEVELUP;
                return;
            }
        }
    }

    /* 11. Update FX & Floating Combat Text */
    for (i = 0; i < MAX_FX; i++) {
        if (g->fx[i].active) {
            g->fx[i].life -= dt;
            if (g->fx[i].life <= 0.0f) g->fx[i].active = false;
        }
    }
    for (i = 0; i < MAX_FLOATS; i++) {
        if (g->floats[i].active) {
            g->floats[i].life -= dt;
            g->floats[i].y -= 2.2f * dt;
            if (g->floats[i].life <= 0.0f) g->floats[i].active = false;
        }
    }
}
