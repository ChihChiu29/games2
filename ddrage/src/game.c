#include "ddrage.h"
#include <string.h>
#include <stdio.h>
#include <math.h>

const char *PERK_NAMES[PERK_COUNT] = {
    "FIRE BLITZ", "ELECTRIC WAVE", "TOXIC STRIKES", "RAW POWER +25%",
    "VAMPIRIC HITS", "TURBO FEET", "SHADOW ECHO", "IRON SKIN",
    "GOLDEN WEAPONS", "DYNAMITE PKT", "COMBO FURY", "STAR MASTER"
};

const char *PERK_SHORT[PERK_COUNT] = {
    "FIRE", "ELEC", "TOXIC", "PWR+",
    "VAMP", "TURBO", "ECHO", "ARMOR",
    "GOLDW", "DYNMT", "FURY", "STAR+"
};

const char *PERK_DESC[PERK_COUNT] = {
    "FIRE: BURN + EXPLODE ON KO",
    "ELEC: CHAIN ZAP ON HEAVY/SPEC",
    "TOXIC: POISON +20% DMG TAKEN",
    "POWER: +25% ALL DAMAGE",
    "VAMP: HEAL HP ON EVERY HIT",
    "TURBO: FASTER MOVE SPEED",
    "ECHO: DELAYED PHANTOM STRIKE",
    "ARMOR: +20 MAX HP / -20% DMG",
    "GOLDW: UNBREAKABLE HALBERD",
    "DYNMT: FREE BOMB EVERY 15 HIT",
    "FURY: +3% DMG PER COMBO HIT",
    "STAR+: +1 STAR + 25-HIT STAR"
};

const char *WPN_NAMES[WPN_COUNT] = {
    "NONE", "BAT", "PIPE", "WHIP", "KATANA", "HALBRD", "LASER", "DYNMT"
};

static uint32_t rng_next(Game *g) {
    uint32_t x = g->rng ? g->rng : 0x9E3779B9u;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    g->rng = x;
    return x;
}

static void show_banner(Game *g, const char *msg) {
    snprintf(g->banner_text, sizeof(g->banner_text), "%s", msg);
    g->banner_timer = 110;
}

static void spawn_particle(Game *g, float x, float y, float z, float vx, float vy, float vz, uint8_t col, int life, int size) {
    for (int i = 0; i < MAX_PARTS; i++) {
        if (!g->parts[i].active) {
            g->parts[i].active = 1;
            g->parts[i].x = x; g->parts[i].y = y; g->parts[i].z = z;
            g->parts[i].vx = vx; g->parts[i].vy = vy; g->parts[i].vz = vz;
            g->parts[i].col = col; g->parts[i].life = life; g->parts[i].size = size;
            return;
        }
    }
}

static void spawn_burst(Game *g, float x, float y, float z, uint8_t col, int n) {
    for (int i = 0; i < n; i++) {
        float vx = ((int)(rng_next(g) % 11) - 5) * 0.45f;
        float vy = ((int)(rng_next(g) % 7) - 3) * 0.25f;
        float vz = 1.0f + (rng_next(g) % 5) * 0.45f;
        spawn_particle(g, x, y, z, vx, vy, vz, col, 14 + (rng_next(g) % 12), 2 + (rng_next(g) & 1));
    }
}

static void spawn_ftext(Game *g, float x, float y, const char *txt, uint8_t col) {
    for (int i = 0; i < MAX_FTEXT; i++) {
        if (!g->ftexts[i].active) {
            g->ftexts[i].active = 1;
            g->ftexts[i].x = x; g->ftexts[i].y = y;
            g->ftexts[i].life = 32;
            g->ftexts[i].col = col;
            snprintf(g->ftexts[i].text, sizeof(g->ftexts[i].text), "%s", txt);
            return;
        }
    }
}

static void spawn_pickup(Game *g, PickupKind kind, int sub_id, int tv_group, float x, float y, float z) {
    if (y < ROAD_TOP + 6) y = ROAD_TOP + 6;
    if (y > ROAD_BOTTOM - 6) y = ROAD_BOTTOM - 6;
    for (int i = 0; i < MAX_PICKUPS; i++) {
        if (!g->pickups[i].active) {
            g->pickups[i].active = 1;
            g->pickups[i].kind = kind;
            g->pickups[i].sub_id = sub_id;
            g->pickups[i].tv_group = tv_group;
            g->pickups[i].x = x; g->pickups[i].y = y; g->pickups[i].z = z;
            g->pickups[i].vx = 0; g->pickups[i].vz = 2.8f;
            g->pickups[i].timer = 0;
            g->pickups[i].spawn_timer = 20;
            g->pickups[i].despawn_timer = 0;
            return;
        }
    }
}

static void spawn_3_tvs(Game *g) {
    int grp = ++g->active_tv_group;
    /* Pick 3 distinct perks */
    int picks[3] = {0, 1, 2};
    for (int k = 0; k < 3; k++) {
        int cand = (int)(rng_next(g) % PERK_COUNT);
        for (int tries = 0; tries < 20; tries++) {
            int dup = 0;
            for (int j = 0; j < k; j++) if (picks[j] == cand) dup = 1;
            if (!dup) break;
            cand = (cand + 1) % PERK_COUNT;
        }
        picks[k] = cand;
    }
    /* Center horizontally inside current camera view */
    float cx = g->cam_x + SCREEN_W * 0.5f;
    float cy = (ROAD_TOP + ROAD_BOTTOM) * 0.5f;
    float offsets[3] = { -68.0f, 0.0f, 68.0f };
    for (int k = 0; k < 3; k++) {
        spawn_pickup(g, PK_BONUS_TV, picks[k], grp, cx + offsets[k], cy, 40.0f);
    }
    show_banner(g, "SMASH 1 OF 3 TVS FOR PERK!");
    sound_play(SFX_PERK);
}

static void spawn_enemy(Game *g, EnemyKind kind, float x, float y, int elite) {
    for (int i = 0; i < MAX_ENEMIES; i++) {
        if (!g->enemies[i].active) {
            Fighter *e = &g->enemies[i];
            memset(e, 0, sizeof(*e));
            e->active = 1;
            e->is_player = 0;
            e->kind = kind;
            e->elite = elite;
            e->x = x; e->y = y; e->z = 0;
            e->facing = (x > g->player.x) ? -1 : 1;
            int base_hp = (kind == EN_WILLIAMS) ? 42 :
                          (kind == EN_ROPER)    ? 58 :
                          (kind == EN_LINDA)    ? 38 : 180;
            /* Escalate HP per stage loop */
            float scale = 1.0f + (g->stage - 1) * 0.25f;
            if (elite) scale *= 1.45f;
            e->max_hp = (int)(base_hp * scale);
            e->hp = e->max_hp;
            e->grab_target = -1;
            e->ai_cd = 20 + (int)(rng_next(g) % 30);
            e->spawn_timer = 24;
            if (kind == EN_LINDA) { e->weapon = WPN_WHIP; e->wpn_dur = 99; }
            return;
        }
    }
}

static void spawn_crate(Game *g, float x, float y, int is_barrel) {
    for (int i = 0; i < MAX_CRATES; i++) {
        if (!g->crates[i].active) {
            g->crates[i].active = 1;
            g->crates[i].is_barrel = is_barrel;
            g->crates[i].x = x; g->crates[i].y = y;
            g->crates[i].hp = 1;
            return;
        }
    }
}

static void spawn_proj(Game *g, int owner_p, int proj_kind, WeaponId wpn_kind, int elem_mask,
                       float x, float y, float z, float vx, int dmg) {
    for (int i = 0; i < MAX_PROJS; i++) {
        if (!g->projs[i].active) {
            g->projs[i].active = 1;
            g->projs[i].owner_player = owner_p;
            g->projs[i].proj_kind = proj_kind;
            g->projs[i].wpn_kind = wpn_kind;
            g->projs[i].elem_mask = elem_mask;
            g->projs[i].x = x; g->projs[i].y = y; g->projs[i].z = z;
            g->projs[i].vx = vx;
            g->projs[i].vz = (proj_kind == PROJ_DYNAMITE) ? 3.2f : 0.0f;
            g->projs[i].dmg = dmg;
            g->projs[i].life = (proj_kind == PROJ_DYNAMITE) ? 55 :
                               (proj_kind == PROJ_LASER)    ? 36 :
                               (proj_kind == PROJ_WEAPON)   ? 42 : 48;
            return;
        }
    }
}

static void setup_stage(Game *g, int stage_num) {
    g->stage = stage_num;
    g->wave = 0;
    g->wave_spawned = 0;
    g->lock_x = -1;
    g->cam_x = 0;
    g->go_timer = 0;
    g->crate_tvs_stage = 0;
    g->active_tv_group = 0;
    g->tv_cooldown = 0;
    memset(g->enemies, 0, sizeof(g->enemies));
    memset(g->pickups, 0, sizeof(g->pickups));
    memset(g->crates, 0, sizeof(g->crates));
    memset(g->projs, 0, sizeof(g->projs));
    memset(g->parts, 0, sizeof(g->parts));
    memset(g->ftexts, 0, sizeof(g->ftexts));

    g->player.x = 56.0f;
    g->player.y = 172.0f;
    g->player.z = 0.0f;
    g->player.vx = g->player.vy = g->player.vz = 0.0f;
    g->player.facing = 1;
    g->player.state = ST_IDLE;
    g->player.state_timer = 0;
    g->player.grab_target = -1;
    g->player.hp = g->player.max_hp;

    /* Distinct prop layouts & themes per stage! */
    int theme = (stage_num - 1) % 3;
    vga_set_stage_palette(stage_num);
    if (theme == 0) {
        /* Stage 1: City Slums */
        spawn_crate(g, 210, 158, 0);
        spawn_crate(g, 380, 184, 1);
        spawn_crate(g, 610, 160, 0);
        spawn_crate(g, 820, 182, 1);
        spawn_crate(g, 1080, 158, 0);
        spawn_crate(g, 1290, 186, 1);
    } else if (theme == 1) {
        /* Stage 2: Neon Alley — explosive barrel pairs & ambush crates */
        spawn_crate(g, 185, 166, 1);
        spawn_crate(g, 330, 154, 0);
        spawn_crate(g, 520, 188, 1);
        spawn_crate(g, 740, 162, 1);
        spawn_crate(g, 990, 180, 0);
        spawn_crate(g, 1210, 156, 1);
        spawn_crate(g, 1340, 186, 1);
    } else {
        /* Stage 3+: Industrial Docks — heavy steel drum gauntlets */
        spawn_crate(g, 170, 182, 1);
        spawn_crate(g, 290, 152, 1);
        spawn_crate(g, 560, 174, 0);
        spawn_crate(g, 760, 188, 1);
        spawn_crate(g, 960, 154, 1);
        spawn_crate(g, 1180, 184, 0);
        spawn_crate(g, 1350, 164, 1);
    }

    /* Free starter 3-TV perk on Stage 1 (or carryover boss perk on Stage 2+) */
    if (stage_num == 1) {
        g->pending_perks = 1;
        g->tv_cooldown = 40;
    } else if (g->pending_perks > 0) {
        g->tv_cooldown = 40;
    }

    static const char *STAGE_TITLES[3] = { "CITY SLUMS", "NEON ALLEY", "IND. DOCKS" };
    char b[40];
    snprintf(b, sizeof(b), "STAGE %d: %s", stage_num, STAGE_TITLES[theme]);
    show_banner(g, b);
}

void game_init(Game *g) {
    memset(g, 0, sizeof(*g));
    g->screen = GS_TITLE;
    g->rng = 0x1337C0DEu;
    g->fade_level = 3;
    g->fade_dir = -1;
    g->fade_timer = 6;
    vga_set_stage_palette(1);
    vga_set_gb_fade(3, 0);
}

void game_start_run(Game *g) {
    uint32_t seed = g->rng ^ (uint32_t)(g->frame * 2654435761u);
    memset(g, 0, sizeof(*g));
    g->rng = seed ? seed : 0xCAFEBABEu;
    g->screen = GS_PLAYING;
    g->score = 0;
    g->perk_score_step = 4000;
    g->next_perk_score = 4000;
    g->stars = 2;

    Fighter *p = &g->player;
    p->active = 1;
    p->is_player = 1;
    p->max_hp = 120;
    p->hp = 120;
    p->facing = 1;
    p->grab_target = -1;

    setup_stage(g, 1);
}

static int active_enemy_count(const Game *g) {
    int c = 0;
    for (int i = 0; i < MAX_ENEMIES; i++) {
        if (g->enemies[i].active && g->enemies[i].state != ST_DEAD) c++;
    }
    return c;
}

static int active_tv_count(const Game *g) {
    int c = 0;
    for (int i = 0; i < MAX_PICKUPS; i++) {
        if (g->pickups[i].active && g->pickups[i].kind == PK_BONUS_TV && g->pickups[i].tv_group > 0) c++;
    }
    return c;
}

static void add_score(Game *g, int pts) {
    g->score += pts;
    while (g->score >= g->next_perk_score) {
        g->pending_perks++;
        g->perk_score_step += 1500;
        g->next_perk_score += g->perk_score_step;
    }
}

static void apply_perk(Game *g, PerkId pid) {
    if (pid < 0 || pid >= PERK_COUNT) return;
    g->perks[pid]++;
    if (pid == PERK_STAR_MASTER) g->stars += 1;
    if (pid == PERK_IRON_SKIN) { g->player.max_hp += 20; g->player.hp += 20; }
    if (pid == PERK_GOLDEN_WPN) {
        if (g->player.weapon != WPN_LASER) {
            g->player.weapon = WPN_HALBERD;
        }
        g->player.wpn_dur = 999;
    }
    char b[40];
    snprintf(b, sizeof(b), "PERK: %s!", PERK_NAMES[pid]);
    show_banner(g, b);
    sound_play(SFX_PERK);
}

static void kill_enemy(Game *g, int eidx, int dir) {
    Fighter *e = &g->enemies[eidx];
    e->hp = 0;
    e->state = ST_DEAD;
    e->state_timer = 48;
    if (e->kind == EN_ABOBO) g->lcd_invert = 4;
    e->vx = dir * 2.8f;
    e->vz = 3.2f;
    int pts = (e->kind == EN_ABOBO) ? 2500 : (e->elite ? 900 : 350);
    add_score(g, pts);
    if (e->burn_timer > 0) {
        spawn_burst(g, e->x, e->y, 12, COL_ORG_MID, 14);
        sound_play(SFX_EXPLODE);
    }
    if (e->elite) {
        int wpn = 1 + (int)(rng_next(g) % (WPN_COUNT - 1));
        spawn_pickup(g, PK_WEAPON, wpn, 0, e->x - 10, e->y, 10.0f);
        if ((rng_next(g) % 3) == 0 && active_tv_count(g) == 0) {
            int pid = (int)(rng_next(g) % PERK_COUNT);
            spawn_pickup(g, PK_BONUS_TV, pid, 0, e->x + 12, e->y, 16.0f);
        }
    } else if (e->kind == EN_ABOBO) {
        g->pending_perks++;
        spawn_pickup(g, PK_FOOD_CHICKEN, 0, 0, e->x, e->y, 12.0f);
    } else {
        uint32_t r = rng_next(g) % 100;
        if (r < 12) spawn_pickup(g, PK_FOOD_APPLE, 0, 0, e->x, e->y, 8.0f);
        else if (r < 22) spawn_pickup(g, PK_WEAPON, 1 + (int)(rng_next(g) % (WPN_COUNT - 1)), 0, e->x, e->y, 8.0f);
    }
}

static void damage_enemy(Game *g, int eidx, int base_dmg, int knock, int dir, int elem_mask) {
    Fighter *e = &g->enemies[eidx];
    if (!e->active || e->state == ST_DEAD) return;

    /* Apply roguelike damage multipliers */
    float mult = 1.0f + g->perks[PERK_RAW_POWER] * 0.25f;
    if (g->perks[PERK_COMBO_FURY] > 0) mult += g->combo_hits * 0.03f * g->perks[PERK_COMBO_FURY];
    if (e->toxic_timer > 0) mult += 0.20f;
    int dmg = (int)(base_dmg * mult);
    if (dmg < 1) dmg = 1;

    /* Roper guard stance: halves light non-knockdown damage; broken by knockdowns/specials! */
    if (e->block_timer > 0 && !knock) {
        dmg = dmg / 2;
        if (dmg < 1) dmg = 1;
        spawn_ftext(g, e->x - 10, e->y - 40, "GUARD!", COL_CYAN_HI);
    } else if (e->block_timer > 0 && knock) {
        e->block_timer = 0;
        spawn_ftext(g, e->x - 12, e->y - 40, "BREAK!", COL_GOLD_HI);
    }

    e->hp -= dmg;

    /* Combo & 40-hit Star reward */
    g->combo_hits++;
    g->combo_timer = 110;
    int star_thresh = (g->perks[PERK_STAR_MASTER] > 0) ? 25 : 40;
    if (g->combo_hits >= star_thresh && !g->combo_star_given) {
        g->combo_star_given = 1;
        spawn_pickup(g, PK_STAR, 0, 0, g->player.x + g->player.facing * 18, g->player.y, 16.0f);
        show_banner(g, "COMBO STAR REWARD!");
    }

    /* Shadow Echo perk: schedules a real delayed phantom strike on ALL combos! */
    if (g->perks[PERK_SHADOW_ECHO] > 0 && e->hp > 0 && e->echo_timer <= 0) {
        e->echo_timer = 10;
        e->echo_dmg = 4 + 3 * g->perks[PERK_SHADOW_ECHO];
        e->echo_dir = dir;
    }

    /* Vampiric Hits perk */
    if (g->perks[PERK_VAMPIRIC] > 0 && g->player.hp < g->player.max_hp) {
        g->player.hp += g->perks[PERK_VAMPIRIC];
        if (g->player.hp > g->player.max_hp) g->player.hp = g->player.max_hp;
    }

    /* Dynamite Pockets perk: every 15th combo hit drops a lit dynamite! */
    if (g->perks[PERK_DYNAMITE_PKT] > 0 && (g->combo_hits % 15) == 0) {
        spawn_proj(g, 1, PROJ_DYNAMITE, WPN_DYNAMITE, 1, e->x, e->y, 12.0f, dir * 1.4f, 34);
    }

    /* Elemental stacking (Fire + Electric + Toxic all stack!) */
    if ((elem_mask & 1) || g->perks[PERK_FIRE_BLITZ] > 0) {
        e->burn_timer = 120;
        spawn_burst(g, e->x, e->y, e->z + 16, COL_ORG_MID, 5);
    }
    /* Electric Wave perk: procs on finishers/knockdowns/specials/waves (not every light jab!) */
    int elec_trigger = (elem_mask & 2) ||
                       (g->perks[PERK_ELEC_WAVE] > 0 &&
                        (knock || g->player.state == ST_BLITZ || g->player.state == ST_UPPERCUT ||
                         g->player.state == ST_WAVE || g->player.state == ST_STAR));
    if (elec_trigger) {
        e->shock_timer = 60;
        spawn_burst(g, e->x, e->y, e->z + 16, COL_CYAN_HI, 5);
        /* Chain lightning to a nearby enemy! */
        for (int j = 0; j < MAX_ENEMIES; j++) {
            if (j != eidx && g->enemies[j].active && g->enemies[j].state != ST_DEAD) {
                float dx = g->enemies[j].x - e->x;
                float dy = g->enemies[j].y - e->y;
                if (dx * dx + dy * dy < 75.0f * 75.0f) {
                    g->enemies[j].hp -= 4 + 3 * g->perks[PERK_ELEC_WAVE];
                    g->enemies[j].shock_timer = 35;
                    spawn_burst(g, g->enemies[j].x, g->enemies[j].y, 16, COL_CYAN_HI, 4);
                    if (g->enemies[j].hp <= 0) {
                        kill_enemy(g, j, (dx >= 0) ? 1 : -1);
                    }
                    break;
                }
            }
        }
    }
    if ((elem_mask & 4) || g->perks[PERK_TOXIC_STRIKE] > 0) {
        e->toxic_timer = 150;
        spawn_burst(g, e->x, e->y, e->z + 16, COL_GRN_HI, 4);
    }

    /* Hitspark + floating damage number */
    char dbuf[12];
    snprintf(dbuf, sizeof(dbuf), "%d", dmg);
    spawn_ftext(g, e->x - 4, e->y - e->z - 32, dbuf, knock ? COL_GOLD_HI : COL_WHITE);
    spawn_burst(g, e->x, e->y, e->z + 18, knock ? COL_GOLD_HI : COL_WHITE, knock ? 8 : 5);
    sound_play(knock ? SFX_HEAVY : SFX_PUNCH);
    g->hitstop = knock ? 4 : 2;
    if (knock) g->shake = 5;

    if (e->hp <= 0) {
        kill_enemy(g, eidx, dir);
    } else if (!e->elite && e->kind != EN_ABOBO) {
        if (knock) {
            e->state = ST_KNOCKDOWN;
            e->state_timer = 44;
            e->vx = dir * 2.6f;
            e->vz = 3.4f;
        } else {
            e->state = ST_HURT;
            e->state_timer = 14;
            e->vx = dir * 0.9f;
        }
    } else if (e->kind == EN_ABOBO && knock && dmg >= 22 && e->state != ST_SLAM && e->state != ST_CHARGE) {
        /* Heavy specials / throws / dynamite briefly stagger Boss Abobo! */
        e->state = ST_HURT;
        e->state_timer = 10;
        e->vx = dir * 0.6f;
    }
}

static void damage_player(Game *g, int dmg, int dir, int knock) {
    Fighter *p = &g->player;
    if (p->invuln > 0 || p->state == ST_STAR || p->state == ST_UPPERCUT || p->state == ST_DEAD) return;
    if (g->perks[PERK_IRON_SKIN] > 0) {
        dmg = (dmg * 8) / 10;
        if (dmg < 1) dmg = 1;
    }
    p->hp -= dmg;
    p->grab_target = -1;
    g->combo_hits = 0;
    g->combo_star_given = 0;
    spawn_burst(g, p->x, p->y, p->z + 18, COL_RED_HI, 7);
    sound_play(SFX_HURT);
    g->shake = 5;
    if (p->hp <= 0) {
        p->hp = 0;
        p->state = ST_DEAD;
        g->screen = GS_GAME_OVER;
    } else if (knock) {
        p->state = ST_KNOCKDOWN;
        p->state_timer = 36;
        p->invuln = 60;
        p->vx = dir * 2.2f;
        p->vz = 2.8f;
    } else {
        p->state = ST_HURT;
        p->state_timer = 14;
        p->invuln = 28;
        p->vx = dir * 0.8f;
    }
}

static void player_attack_hits(Game *g, float reach, float y_tol, int dmg, int knock, int elem_mask) {
    Fighter *p = &g->player;
    /* 1. Hit Bonus TVs! */
    for (int i = 0; i < MAX_PICKUPS; i++) {
        Pickup *pk = &g->pickups[i];
        if (!pk->active || pk->kind != PK_BONUS_TV || pk->despawn_timer > 0) continue;
        float dx = (pk->x - p->x) * p->facing;
        float dy = fabsf(pk->y - p->y);
        if (dx >= -10.0f && dx <= reach + 12.0f && dy <= y_tol + 8.0f) {
            int grp = pk->tv_group;
            int pid = pk->sub_id;
            pk->active = 0;
            spawn_burst(g, pk->x, pk->y, 12, COL_CYAN_HI, 14);
            if (grp > 0) {
                /* Blink out the other 2 TVs in the 3-TV set with GB disappear animation! */
                for (int j = 0; j < MAX_PICKUPS; j++) {
                    if (g->pickups[j].active && g->pickups[j].kind == PK_BONUS_TV && g->pickups[j].tv_group == grp) {
                        g->pickups[j].tv_group = 0;
                        g->pickups[j].despawn_timer = 18;
                    }
                }
                if (g->pending_perks > 0) g->pending_perks--;
                g->tv_cooldown = 45;
            }
            apply_perk(g, (PerkId)pid);
            return;
        }
    }

    /* 2. Hit Crates / Barrels! */
    for (int i = 0; i < MAX_CRATES; i++) {
        Crate *c = &g->crates[i];
        if (!c->active) continue;
        float dx = (c->x - p->x) * p->facing;
        float dy = fabsf(c->y - p->y);
        if (dx >= -8.0f && dx <= reach + 10.0f && dy <= y_tol + 6.0f) {
            c->active = 0;
            sound_play(c->is_barrel ? SFX_EXPLODE : SFX_CRATE);
            spawn_burst(g, c->x, c->y, 10, c->is_barrel ? COL_ORG_MID : COL_BRWN_HI, 12);
            if (c->is_barrel) {
                /* Oil barrel explosion damages nearby enemies! */
                g->shake = 8;
                for (int e = 0; e < MAX_ENEMIES; e++) {
                    if (g->enemies[e].active && g->enemies[e].state != ST_DEAD) {
                        float ex = g->enemies[e].x - c->x, ey = g->enemies[e].y - c->y;
                        if (ex * ex + ey * ey < 64.0f * 64.0f) {
                            damage_enemy(g, e, 28, 1, (ex >= 0) ? 1 : -1, 1);
                        }
                    }
                }
            }
            /* Crate loot: 15% surprise Bonus TV (max 2/stage), else food/weapon/star */
            uint32_t r = rng_next(g) % 100;
            if (r < 15 && g->crate_tvs_stage < 2 && active_tv_count(g) == 0) {
                g->crate_tvs_stage++;
                spawn_pickup(g, PK_BONUS_TV, (int)(rng_next(g) % PERK_COUNT), 0, c->x, c->y, 12.0f);
            } else if (r < 45) {
                spawn_pickup(g, PK_FOOD_CHICKEN, 0, 0, c->x, c->y, 8.0f);
            } else if (r < 90) {
                spawn_pickup(g, PK_WEAPON, 1 + (int)(rng_next(g) % (WPN_COUNT - 1)), 0, c->x, c->y, 8.0f);
            } else {
                spawn_pickup(g, PK_STAR, 0, 0, c->x, c->y, 10.0f);
            }
        }
    }

    /* 3. Hit Enemies! */
    int hit_any = 0;
    for (int i = 0; i < MAX_ENEMIES; i++) {
        Fighter *e = &g->enemies[i];
        if (!e->active || e->state == ST_DEAD || e->state == ST_KNOCKDOWN) continue;
        float dx = (e->x - p->x) * p->facing;
        float dy = fabsf(e->y - p->y);
        if (dx >= -10.0f && dx <= reach && dy <= y_tol) {
            damage_enemy(g, i, dmg, knock, p->facing, elem_mask);
            hit_any = 1;
        }
    }
    if (hit_any && p->weapon != WPN_NONE && g->perks[PERK_GOLDEN_WPN] == 0) {
        p->wpn_dur--;
        if (p->wpn_dur <= 0) p->weapon = WPN_NONE;
    }
}

static void spawn_wave(Game *g, int w) {
    float rx = g->cam_x + SCREEN_W + 18.0f;
    float lx = g->cam_x - 18.0f;
    if (lx < 8.0f) lx = 8.0f;
    int elite_pct = 12 + (g->stage - 1) * 12;
    if (elite_pct > 65) elite_pct = 65;

    if (w == 0) {
        /* Wave 1: Classic DD alley brawl */
        spawn_enemy(g, EN_WILLIAMS, rx, 160, 0);
        spawn_enemy(g, EN_WILLIAMS, rx + 24, 184, ((int)(rng_next(g) % 100) < elite_pct));
        spawn_enemy(g, EN_LINDA,    rx + 46, 172, 0);
    } else if (w == 1) {
        /* Wave 2: Randomized ambush from both sides */
        for (int k = 0; k < 4; k++) {
            EnemyKind ek = (EnemyKind)(rng_next(g) % 3);
            float sx = (k == 2) ? lx : (rx + k * 18.0f);
            spawn_enemy(g, ek, sx, ROAD_TOP + 6 + (k * 10), ((int)(rng_next(g) % 100) < elite_pct));
        }
    } else if (w == 2) {
        /* Wave 3: Heavy street crew + guaranteed Elite */
        spawn_enemy(g, EN_ROPER, rx, 162, 1);
        for (int k = 0; k < 4; k++) {
            EnemyKind ek = (EnemyKind)(rng_next(g) % 3);
            float sx = (k & 1) ? lx : (rx + 20.0f + k * 14.0f);
            spawn_enemy(g, ek, sx, ROAD_TOP + 6 + (k * 10), ((int)(rng_next(g) % 100) < elite_pct));
        }
    } else {
        /* Wave 4: BOSS ABOBO + minions! */
        spawn_enemy(g, EN_ABOBO, rx + 16, 174, 0);
        spawn_enemy(g, EN_WILLIAMS, lx, 160, 0);
        spawn_enemy(g, EN_LINDA, rx + 42, 188, ((int)(rng_next(g) % 100) < elite_pct));
        show_banner(g, "BOSS: ABOBO!");
        sound_play(SFX_BOSS);
    }
}

static void update_player(Game *g, uint16_t inp, uint16_t prev) {
    Fighter *p = &g->player;
    uint16_t tap = (uint16_t)(inp & ~prev);
    input_record_frame(inp, prev, p->facing);

    if (p->invuln > 0) p->invuln--;
    if (p->combo_window > 0) p->combo_window--;
    if (p->state_timer > 0) p->state_timer--;
    if (p->special_cd > 0) p->special_cd--;

    /* Airborne physics */
    if (p->z > 0.0f || p->vz != 0.0f) {
        p->z += p->vz;
        p->vz -= 0.32f;
        p->x += p->vx;
        if (p->z <= 0.0f) {
            p->z = 0.0f; p->vz = 0.0f; p->vx = 0.0f;
            if (p->state == ST_JUMP || p->state == ST_JUMPKICK || p->state == ST_UPPERCUT) {
                p->state = ST_IDLE;
                p->state_timer = 0;
            }
        }
    }

    /* Handle active states */
    if (p->state == ST_HURT || p->state == ST_KNOCKDOWN) {
        p->x += p->vx; p->vx *= 0.85f;
        if (p->state_timer <= 0 && p->z <= 0.0f) p->state = ST_IDLE;
        goto clamp_player;
    }

    if (p->state == ST_BLITZ) {
        p->x += p->facing * 4.4f;
        if ((g->frame % 3) == 0) {
            spawn_particle(g, p->x - p->facing * 8, p->y, 14, -p->facing * 0.6f, 0, 0.5f,
                           g->perks[PERK_FIRE_BLITZ] ? COL_ORG_MID : COL_BLUE_HI, 10, 3);
        }
        if ((p->state_timer % 5) == 0) {
            player_attack_hits(g, 28.0f, 18.0f, 16, (p->state_timer <= 6), g->perks[PERK_FIRE_BLITZ] ? 1 : 0);
        }
        if (p->state_timer <= 0) p->state = ST_IDLE;
        goto clamp_player;
    }

    if (p->state == ST_UPPERCUT) {
        if ((p->state_timer % 4) == 0) {
            spawn_particle(g, p->x, p->y, p->z + 20, 0, 0, 1.0f, COL_CYAN_HI, 10, 3);
            player_attack_hits(g, 30.0f, 20.0f, 18, 1, (g->perks[PERK_ELEC_WAVE] ? 2 : 0) | (g->perks[PERK_FIRE_BLITZ] ? 1 : 0));
        }
        if (p->state_timer <= 0 && p->z <= 0.0f) p->state = ST_IDLE;
        goto clamp_player;
    }

    if (p->state == ST_WAVE) {
        if (!p->hit_done && p->state_timer <= 10) {
            p->hit_done = 1;
            int em = (g->perks[PERK_FIRE_BLITZ] ? 1 : 0) | (g->perks[PERK_ELEC_WAVE] ? 2 : 0) | (g->perks[PERK_TOXIC_STRIKE] ? 4 : 0);
            spawn_proj(g, 1, PROJ_WAVE, WPN_NONE, em, p->x + p->facing * 16, p->y, 8.0f, p->facing * 4.8f, 22);
            sound_play(SFX_WAVE);
        }
        if (p->state_timer <= 0) p->state = ST_IDLE;
        goto clamp_player;
    }

    /* Clinch / Grab state: 2 knees + directional bowling-pin throw! */
    if (p->state == ST_GRAB) {
        int gi = p->grab_target;
        if (gi < 0 || gi >= MAX_ENEMIES || !g->enemies[gi].active ||
            g->enemies[gi].state == ST_DEAD || p->state_timer <= 0) {
            if (gi >= 0 && gi < MAX_ENEMIES && g->enemies[gi].active && g->enemies[gi].state == ST_HURT) {
                g->enemies[gi].state = ST_IDLE;
                g->enemies[gi].state_timer = 0;
            }
            p->grab_target = -1;
            p->state = ST_IDLE;
            goto clamp_player;
        }
        Fighter *ge = &g->enemies[gi];
        ge->x = p->x + p->facing * 14.0f;
        ge->y = p->y;
        ge->facing = -p->facing;
        ge->state = ST_HURT;
        ge->state_timer = 12;

        if (tap & IN_JMP) {
            /* Jump-cancel out of grab */
            ge->state = ST_IDLE;
            ge->state_timer = 0;
            p->grab_target = -1;
            p->state = ST_JUMP;
            p->vz = 5.2f;
            sound_play(SFX_WHOOSH);
            goto clamp_player;
        }
        if (tap & IN_ATK) {
            int want_throw = (p->grab_knees >= 2) || ((inp & (IN_LEFT | IN_RIGHT)) != 0);
            if (want_throw) {
                int tdir = (inp & IN_LEFT) ? -1 : ((inp & IN_RIGHT) ? 1 : p->facing);
                p->facing = tdir;
                ge->thrown = 1;
                ge->vx = tdir * 5.8f;
                ge->vz = 3.2f;
                damage_enemy(g, gi, 24, 1, tdir, 0);
                /* Ensure throw velocity & bowling-pin flag stay crisp even on lethal throw! */
                if (ge->active && (ge->state == ST_KNOCKDOWN || ge->state == ST_DEAD)) {
                    ge->vx = tdir * 5.8f;
                    ge->vz = 3.2f;
                    ge->thrown = 1;
                }
                spawn_ftext(g, p->x - 10, p->y - 44, "THROW!", COL_GOLD_HI);
                sound_play(SFX_HEAVY);
                p->grab_target = -1;
                p->state = ST_ATK4;
                p->state_timer = 12;
                p->hit_done = 1;
            } else {
                p->grab_knees++;
                p->state_timer = 70;
                damage_enemy(g, gi, 12, 0, p->facing, 0);
                spawn_ftext(g, p->x - 8, p->y - 44, "KNEE!", COL_CYAN_HI);
                if (!ge->active || ge->state == ST_DEAD) {
                    p->grab_target = -1;
                    p->state = ST_IDLE;
                }
            }
        }
        goto clamp_player;
    }

    if (p->state == ST_STAR) {
        if (!p->hit_done && p->state_timer <= 20) {
            p->hit_done = 1;
            g->shake = 14;
            int em = 1 | 2 | (g->perks[PERK_TOXIC_STRIKE] ? 4 : 0);
            for (int i = 0; i < MAX_ENEMIES; i++) {
                if (g->enemies[i].active && g->enemies[i].state != ST_DEAD) {
                    float sx = g->enemies[i].x - g->cam_x;
                    if (sx >= -20 && sx <= SCREEN_W + 20) {
                        damage_enemy(g, i, 55, 1, (g->enemies[i].x >= p->x) ? 1 : -1, em);
                    }
                }
            }
            spawn_burst(g, p->x, p->y, 18, COL_GOLD_HI, 28);
            spawn_burst(g, p->x, p->y, 18, COL_CYAN_HI, 18);
        }
        if (p->state_timer <= 0) p->state = ST_IDLE;
        goto clamp_player;
    }

    if (p->state == ST_JUMPKICK) {
        if (!p->hit_done) {
            player_attack_hits(g, 28.0f, 16.0f, 14, 1, 0);
            p->hit_done = 1;
        }
        goto clamp_player;
    }

    if (p->state == ST_ATK1 || p->state == ST_ATK2 || p->state == ST_ATK3 || p->state == ST_ATK4 || p->state == ST_ELBOW) {
        if (!p->hit_done && p->state_timer <= 6) {
            p->hit_done = 1;
            if (p->weapon == WPN_LASER && (p->state == ST_ATK1 || p->state == ST_ATK2)) {
                /* Distinct Laser Weapon: fires a fast piercing beam across the screen! */
                int em = 2 | (g->perks[PERK_FIRE_BLITZ] ? 1 : 0);
                spawn_proj(g, 1, PROJ_LASER, WPN_LASER, em, p->x + p->facing * 16, p->y, 18.0f, p->facing * 7.5f, 28);
                sound_play(SFX_WAVE);
                if (g->perks[PERK_GOLDEN_WPN] == 0) {
                    p->wpn_dur--;
                    if (p->wpn_dur <= 0) p->weapon = WPN_NONE;
                }
            } else {
                int wbonus = (p->weapon == WPN_BAT || p->weapon == WPN_PIPE) ? 8 :
                             (p->weapon == WPN_WHIP) ? 10 :
                             (p->weapon == WPN_KATANA) ? 14 :
                             (p->weapon == WPN_HALBERD) ? 18 :
                             (p->weapon == WPN_LASER) ? 22 : 0;
                float reach = (p->weapon == WPN_WHIP) ? 52.0f :
                              (p->weapon == WPN_HALBERD) ? 44.0f :
                              (p->weapon != WPN_NONE ? 36.0f : 26.0f);
                int dmg = (p->state == ST_ATK4 || p->state == ST_ELBOW) ? (18 + wbonus) : (10 + wbonus);
                int knock = (p->state == ST_ATK4 || p->state == ST_ELBOW);
                player_attack_hits(g, reach, 15.0f, dmg, knock, 0);
            }
        }
        if (p->state_timer <= 0) p->state = ST_IDLE;
        goto clamp_player;
    }

    /* Star Move (L / C) — invincible screen clear! */
    if ((tap & IN_STAR) && g->stars > 0 && p->z <= 0.0f) {
        g->stars--;
        p->state = ST_STAR;
        p->state_timer = 32;
        p->invuln = 42;
        p->hit_done = 0;
        show_banner(g, "DRAGON SPIRIT STAR!");
        g->lcd_invert = 4;
        sound_play(SFX_STAR);
        goto clamp_player;
    }

    /* Quick Free Special (I key in WASD+IJKL) — zero HP cost, paced by special_cd! */
    if ((tap & IN_QSPEC) && p->z <= 0.0f && p->special_cd <= 0) {
        if ((inp & IN_RIGHT) && !(inp & IN_LEFT)) p->facing = 1;
        else if ((inp & IN_LEFT) && !(inp & IN_RIGHT)) p->facing = -1;
        p->special_cd = 38;
        if (inp & IN_DOWN) {
            p->state = ST_WAVE;
            p->state_timer = 16;
            p->hit_done = 0;
            spawn_ftext(g, p->x - 12, p->y - 46, "WAVE!", COL_GRN_HI);
        } else if ((inp & (IN_LEFT | IN_RIGHT)) && !(inp & IN_UP)) {
            p->state = ST_BLITZ;
            p->state_timer = 22;
            p->invuln = 12;
            sound_play(SFX_SPECIAL);
            spawn_ftext(g, p->x - 14, p->y - 46, "BLITZ!", COL_ORG_HI);
        } else {
            p->state = ST_UPPERCUT;
            p->state_timer = 24;
            p->vz = 5.4f;
            p->vx = p->facing * 1.2f;
            p->invuln = 20;
            sound_play(SFX_SPECIAL);
            spawn_ftext(g, p->x - 16, p->y - 48, "DRAGON UP!", COL_CYAN_HI);
        }
        goto clamp_player;
    }

    /* Jump / Jump Kick */
    if (p->z > 0.0f) {
        if (tap & IN_ATK) {
            p->state = ST_JUMPKICK;
            p->hit_done = 0;
            sound_play(SFX_WHOOSH);
        }
        goto clamp_player;
    }

    /* Ground Attack — check FREE Directional Specials first! */
    if (tap & IN_ATK) {
        /* 1. Try picking up non-TV item at feet first */
        for (int i = 0; i < MAX_PICKUPS; i++) {
            Pickup *pk = &g->pickups[i];
            if (!pk->active || pk->kind == PK_BONUS_TV || pk->z > 6.0f) continue;
            if (fabsf(pk->x - p->x) < 20.0f && fabsf(pk->y - p->y) < 14.0f) {
                if (pk->kind == PK_FOOD_APPLE) {
                    p->hp = (p->hp + 25 > p->max_hp) ? p->max_hp : p->hp + 25;
                    spawn_ftext(g, p->x, p->y - 30, "+25 HP", COL_GRN_HI);
                } else if (pk->kind == PK_FOOD_CHICKEN) {
                    p->hp = p->max_hp;
                    spawn_ftext(g, p->x, p->y - 30, "FULL HP", COL_GRN_HI);
                } else if (pk->kind == PK_STAR) {
                    g->stars++;
                    spawn_ftext(g, p->x, p->y - 30, "+1 STAR", COL_GOLD_HI);
                } else if (pk->kind == PK_WEAPON) {
                    p->weapon = (WeaponId)pk->sub_id;
                    p->wpn_dur = (g->perks[PERK_GOLDEN_WPN] > 0) ? 999 : 12;
                    char wmsg[24];
                    snprintf(wmsg, sizeof(wmsg), "GOT %s!", WPN_NAMES[p->weapon]);
                    spawn_ftext(g, p->x - 12, p->y - 44, wmsg, COL_CYAN_HI);
                }
                pk->active = 0;
                sound_play(SFX_PICKUP);
                goto clamp_player;
            }
        }

        /* 2. Throwing Dynamite if held */
        if (p->weapon == WPN_DYNAMITE) {
            spawn_proj(g, 1, PROJ_DYNAMITE, WPN_DYNAMITE, 1, p->x + p->facing * 12, p->y, 14.0f, p->facing * 3.0f, 40);
            if (g->perks[PERK_GOLDEN_WPN] == 0) p->weapon = WPN_NONE;
            sound_play(SFX_WHOOSH);
            goto clamp_player;
        }

        /* 3. Detect FREE directional specials (paced by special_cd)! */
        int sp_dir = 0;
        SpecialType sp = (p->special_cd <= 0) ? input_detect_special(p->facing, &sp_dir) : SPEC_NONE;
        if (sp != SPEC_NONE) {
            if ((inp & IN_RIGHT) && !(inp & IN_LEFT)) p->facing = 1;
            else if ((inp & IN_LEFT) && !(inp & IN_RIGHT)) p->facing = -1;
            else if (sp_dir != 0) p->facing = sp_dir;
            p->special_cd = 38;
        }
        if (sp == SPEC_UPPERCUT) {
            p->state = ST_UPPERCUT;
            p->state_timer = 24;
            p->vz = 5.4f;
            p->vx = p->facing * 1.2f;
            p->invuln = 20;
            sound_play(SFX_SPECIAL);
            spawn_ftext(g, p->x - 16, p->y - 36, "DRAGON UP!", COL_CYAN_HI);
            goto clamp_player;
        } else if (sp == SPEC_BLITZ) {
            p->state = ST_BLITZ;
            p->state_timer = 22;
            p->invuln = 12;
            sound_play(SFX_SPECIAL);
            spawn_ftext(g, p->x - 14, p->y - 36, "BLITZ!", COL_ORG_HI);
            goto clamp_player;
        } else if (sp == SPEC_WAVE) {
            p->state = ST_WAVE;
            p->state_timer = 16;
            p->hit_done = 0;
            spawn_ftext(g, p->x - 12, p->y - 36, "WAVE!", COL_GRN_HI);
            goto clamp_player;
        }

        /* 3b. Throw held melee weapon with W + J (Up + Attack)! */
        if (p->weapon != WPN_NONE && (inp & IN_UP)) {
            int wbonus = (p->weapon == WPN_KATANA || p->weapon == WPN_HALBERD) ? 14 : 8;
            spawn_proj(g, 1, PROJ_WEAPON, p->weapon, 0, p->x + p->facing * 14, p->y, 18.0f, p->facing * 5.6f, 26 + wbonus);
            spawn_ftext(g, p->x - 10, p->y - 44, "THROW!", COL_GOLD_HI);
            sound_play(SFX_WHOOSH);
            if (g->perks[PERK_GOLDEN_WPN] == 0) p->weapon = WPN_NONE;
            p->state = ST_ATK1;
            p->state_timer = 10;
            p->hit_done = 1;
            goto clamp_player;
        }

        /* 4. Classic DD 4-hit combo (or Back Elbow if pressing opposite of facing!) */
        if (((inp & IN_LEFT) && p->facing == 1) || ((inp & IN_RIGHT) && p->facing == -1)) {
            p->facing = -p->facing;
            p->state = ST_ELBOW;
            p->state_timer = 13;
            p->hit_done = 0;
            sound_play(SFX_WHOOSH);
            goto clamp_player;
        }
        int step = (p->combo_window > 0) ? ((p->combo_step + 1) % 4) : 0;
        p->combo_step = step;
        p->combo_window = 26;
        p->state = (ActionState)(ST_ATK1 + step);
        p->state_timer = (step == 3) ? 14 : 10;
        p->hit_done = 0;
        sound_play(SFX_WHOOSH);
        goto clamp_player;
    }

    /* Jump */
    if (tap & IN_JMP) {
        p->state = ST_JUMP;
        p->vz = 5.2f;
        p->vx = (inp & IN_RIGHT) ? 2.0f : ((inp & IN_LEFT) ? -2.0f : 0.0f);
        sound_play(SFX_WHOOSH);
        goto clamp_player;
    }

    /* Walking */
    float spd = 2.1f + g->perks[PERK_TURBO_FEET] * 0.45f;
    float mx = 0.0f, my = 0.0f;
    if (inp & IN_LEFT)  { mx = -spd; p->facing = -1; }
    if (inp & IN_RIGHT) { mx =  spd; p->facing =  1; }
    if (inp & IN_UP)    { my = -spd * 0.65f; }
    if (inp & IN_DOWN)  { my =  spd * 0.65f; }
    if (mx != 0.0f || my != 0.0f) {
        p->x += mx; p->y += my;
        p->state = ST_WALK;
        p->anim_timer++;
        /* Auto-clinch grab when walking directly into a standing non-boss/non-elite enemy! */
        for (int i = 0; i < MAX_ENEMIES; i++) {
            Fighter *e = &g->enemies[i];
            if (!e->active || e->kind == EN_ABOBO || e->elite) continue;
            if (e->state != ST_IDLE && e->state != ST_WALK) continue;
            if (e->z > 0.0f) continue;
            if (fabsf(e->x - p->x) < 13.0f && fabsf(e->y - p->y) < 9.0f) {
                p->state = ST_GRAB;
                p->grab_target = i;
                p->grab_knees = 0;
                p->state_timer = 90;
                p->facing = (e->x >= p->x) ? 1 : -1;
                e->state = ST_HURT;
                e->state_timer = 14;
                spawn_ftext(g, p->x - 8, p->y - 44, "GRAB!", COL_GOLD_HI);
                break;
            }
        }
    } else {
        p->state = ST_IDLE;
    }

clamp_player:
    if (p->y < ROAD_TOP) p->y = ROAD_TOP;
    if (p->y > ROAD_BOTTOM) p->y = ROAD_BOTTOM;
    float min_x = g->cam_x + 12.0f;
    float max_x = (g->lock_x >= 0) ? (g->cam_x + SCREEN_W - 12.0f) : (STAGE_LEN - 16.0f);
    if (p->x < min_x) p->x = min_x;
    if (p->x > max_x) p->x = max_x;
}

static void update_enemies(Game *g) {
    Fighter *p = &g->player;

    /* Count concurrent active attackers for fair beat-'em-up attack-slot throttling */
    int active_attackers = 0;
    int max_attackers = (g->wave == 0) ? 1 : 2;
    for (int i = 0; i < MAX_ENEMIES; i++) {
        Fighter *e = &g->enemies[i];
        if (!e->active) continue;
        if (e->state == ST_WINDUP || e->state == ST_ATK1 || e->state == ST_CHARGE || e->state == ST_SLAM) {
            active_attackers++;
        }
    }

    for (int i = 0; i < MAX_ENEMIES; i++) {
        Fighter *e = &g->enemies[i];
        if (!e->active) continue;

        /* Elemental DOT ticks */
        if (e->state != ST_DEAD) {
            if (e->burn_timer > 0) {
                e->burn_timer--;
                if ((e->burn_timer % 25) == 0) {
                    e->hp -= 3 + g->perks[PERK_FIRE_BLITZ];
                    spawn_particle(g, e->x, e->y, 18, 0, 0, 1.2f, COL_ORG_MID, 10, 2);
                    if (e->hp <= 0) { e->hp = 1; damage_enemy(g, i, 2, 1, 1, 1); continue; }
                }
            }
            if (e->shock_timer > 0) e->shock_timer--;
            if (e->toxic_timer > 0) {
                e->toxic_timer--;
                if ((e->toxic_timer % 30) == 0) {
                    e->hp -= 2 + g->perks[PERK_TOXIC_STRIKE];
                    spawn_particle(g, e->x, e->y, 16, 0, 0, 0.9f, COL_GRN_HI, 10, 2);
                    if (e->hp <= 0) { e->hp = 1; damage_enemy(g, i, 2, 0, 1, 4); continue; }
                }
            }
            /* Delayed Shadow Echo phantom strike! */
            if (e->echo_timer > 0) {
                e->echo_timer--;
                if (e->echo_timer == 0) {
                    e->hp -= e->echo_dmg;
                    spawn_burst(g, e->x, e->y, e->z + 18, COL_PURP_HI, 7);
                    spawn_ftext(g, e->x - 10, e->y - 42, "ECHO!", COL_PURP_HI);
                    sound_play(SFX_PUNCH);
                    if (e->hp <= 0) {
                        kill_enemy(g, i, e->echo_dir);
                        continue;
                    }
                }
            }
        }

        if (e->state_timer > 0) e->state_timer--;
        if (e->ai_cd > 0) e->ai_cd--;
        if (e->block_timer > 0) e->block_timer--;
        if (e->spawn_timer > 0) e->spawn_timer--;

        if (e->z > 0.0f || e->vz != 0.0f) {
            e->z += e->vz;
            e->vz -= 0.30f;
            e->x += e->vx;
            if (e->z <= 0.0f) {
                e->z = 0.0f; e->vz = 0.0f; e->vx *= 0.3f;
                /* Boss Abobo Ground Slam impact on landing (jumpable shockwave!) */
                if (e->state == ST_SLAM && !e->hit_done) {
                    e->hit_done = 1;
                    g->shake = 12;
                    sound_play(SFX_EXPLODE);
                    spawn_burst(g, e->x, e->y, 4, COL_GOLD_HI, 18);
                    spawn_burst(g, e->x, e->y, 4, COL_ORG_MID, 14);
                    float sdx = p->x - e->x, sdy = p->y - e->y;
                    if (sdx * sdx + sdy * sdy < 62.0f * 62.0f && p->z < 10.0f) {
                        damage_player(g, 20, (sdx >= 0) ? 1 : -1, 1);
                    }
                    e->state_timer = 14;
                }
            }
        }

        /* Bowling-pin collision while enemy is flying from player throw (even on lethal throw!) */
        if (e->thrown && (e->state == ST_KNOCKDOWN || e->state == ST_DEAD) && fabsf(e->vx) > 1.2f) {
            for (int o = 0; o < MAX_ENEMIES; o++) {
                if (o == i) continue;
                Fighter *oe = &g->enemies[o];
                if (!oe->active || oe->state == ST_DEAD || oe->state == ST_KNOCKDOWN) continue;
                if (fabsf(oe->x - e->x) < 18.0f && fabsf(oe->y - e->y) < 14.0f) {
                    damage_enemy(g, o, 18, 1, (e->vx >= 0) ? 1 : -1, 0);
                    spawn_ftext(g, oe->x - 12, oe->y - 42, "STRIKE!", COL_GOLD_HI);
                }
            }
        }

        if (e->state == ST_DEAD) {
            e->x += e->vx; e->vx *= 0.85f;
            if (e->z <= 0.0f && fabsf(e->vx) <= 1.2f) e->thrown = 0;
            if (e->state_timer <= 0) e->active = 0;
            continue;
        }
        if (e->state == ST_HURT || e->state == ST_KNOCKDOWN) {
            e->x += e->vx; e->vx *= 0.85f;
            if (e->state_timer <= 0 && e->z <= 0.0f) {
                e->state = ST_IDLE;
                e->thrown = 0;
            }
            continue;
        }

        /* Visible Startup Telegraph Windup -> executes queued move! */
        if (e->state == ST_WINDUP) {
            if (e->state_timer <= 0) {
                e->hit_done = 0;
                if (e->next_atk == ST_CHARGE) {
                    e->state = ST_CHARGE;
                    e->state_timer = 24;
                    sound_play(SFX_BOSS);
                } else if (e->next_atk == ST_SLAM) {
                    e->state = ST_SLAM;
                    e->state_timer = 40;
                    e->vz = 5.4f;
                    e->vx = e->facing * 1.8f;
                    sound_play(SFX_WHOOSH);
                } else {
                    e->state = ST_ATK1;
                    e->state_timer = 16;
                    sound_play(SFX_WHOOSH);
                }
            }
            continue;
        }

        /* Boss Abobo Shoulder Charge */
        if (e->state == ST_CHARGE) {
            e->x += e->facing * 4.2f;
            if ((g->frame % 3) == 0) {
                spawn_particle(g, e->x - e->facing * 10, e->y, 14, -e->facing * 0.5f, 0, 0.5f, COL_ORG_MID, 10, 3);
            }
            if (!e->hit_done && fabsf(p->x - e->x) < 26.0f && fabsf(p->y - e->y) < 14.0f && p->z < 16.0f) {
                e->hit_done = 1;
                damage_player(g, 18, e->facing, 1);
            }
            float min_x = g->cam_x + 12.0f, max_x = g->cam_x + SCREEN_W - 12.0f;
            if (e->x < min_x) e->x = min_x;
            if (e->x > max_x) e->x = max_x;
            if (e->state_timer <= 0) {
                e->state = ST_IDLE;
                e->ai_cd = 42;
            }
            continue;
        }

        /* Boss Abobo Jumping Ground Slam recovery */
        if (e->state == ST_SLAM) {
            if (e->z <= 0.0f && e->state_timer <= 0) {
                e->state = ST_IDLE;
                e->ai_cd = 48;
            }
            continue;
        }

        if (e->state == ST_ATK1) {
            if (!e->hit_done && e->state_timer <= 8) {
                e->hit_done = 1;
                float dx = (p->x - e->x) * e->facing;
                float dy = fabsf(p->y - e->y);
                float reach = (e->kind == EN_LINDA) ? 38.0f : (e->kind == EN_ABOBO ? 34.0f : 24.0f);
                if (dx >= -6.0f && dx <= reach && dy <= 14.0f && p->z < 12.0f) {
                    int edmg = (e->kind == EN_ABOBO) ? 20 : (e->kind == EN_ROPER ? 13 : (e->elite ? 14 : 9));
                    damage_player(g, edmg, e->facing, (e->kind == EN_ABOBO || e->elite));
                }
            }
            if (e->state_timer <= 0) {
                e->state = ST_IDLE;
                e->ai_cd = (e->kind == EN_LINDA) ? 42 : (30 + (int)(rng_next(g) % 26));
                if (e->kind == EN_ROPER && (rng_next(g) % 100) < 40) {
                    e->block_timer = 26;
                }
            }
            continue;
        }

        /* Distinct Enemy Roles + Flanking + Attack-Slot Throttling! */
        float dx = p->x - e->x;
        float dy = p->y - e->y;
        e->facing = (dx >= 0) ? 1 : -1;

        if (e->kind == EN_ABOBO) {
            /* 3-Move Boss Abobo Pattern: Heavy Smash / Telegraphed Charge / Jumping Ground Slam */
            if (e->ai_cd <= 0 && active_attackers < max_attackers) {
                int move = e->boss_cycle % 3;
                if (move == 1 && fabsf(dx) >= 42.0f && fabsf(dx) <= 145.0f && fabsf(dy) <= 14.0f) {
                    e->boss_cycle++;
                    e->state = ST_WINDUP;
                    e->next_atk = ST_CHARGE;
                    e->state_timer = 22;
                    active_attackers++;
                    spawn_ftext(g, e->x - 16, e->y - 54, "CHARGE!", COL_RED_HI);
                    continue;
                } else if (move == 2 && fabsf(dx) <= 95.0f && fabsf(dy) <= 24.0f) {
                    e->boss_cycle++;
                    e->state = ST_WINDUP;
                    e->next_atk = ST_SLAM;
                    e->state_timer = 20;
                    active_attackers++;
                    spawn_ftext(g, e->x - 12, e->y - 54, "SLAM!", COL_GOLD_HI);
                    continue;
                } else if (fabsf(dx) <= 32.0f && fabsf(dy) <= 12.0f) {
                    e->boss_cycle++;
                    e->state = ST_WINDUP;
                    e->next_atk = ST_ATK1;
                    e->state_timer = 18;
                    active_attackers++;
                    continue;
                }
            }
            float spd = 1.0f;
            if (fabsf(dx) > 26.0f) e->x += (dx > 0 ? spd : -spd);
            if (fabsf(dy) > 4.0f)  e->y += (dy > 0 ? spd * 0.6f : -spd * 0.6f);
            e->state = ST_WALK;
            e->anim_timer++;
        } else {
            float atk_range = (e->kind == EN_LINDA) ? 36.0f : 23.0f;
            if (fabsf(dx) <= atk_range && fabsf(dy) <= 10.0f && e->ai_cd <= 0 && active_attackers < max_attackers) {
                e->state = ST_WINDUP;
                e->next_atk = ST_ATK1;
                e->state_timer = (e->kind == EN_ROPER) ? 18 : 14;
                e->block_timer = 0;
                active_attackers++;
            } else if (e->kind == EN_LINDA && e->ai_cd > 12 && fabsf(dx) < 30.0f) {
                /* Linda pokes & retreats while on cooldown! */
                e->x += (dx > 0 ? -1.25f : 1.25f);
                e->state = ST_WALK;
                e->anim_timer++;
            } else {
                /* Flank Billy from alternating left/right sides; circle at 54px if attack slots are full */
                int flank_side = (i & 1) ? 1 : -1;
                float want_dist = (active_attackers >= max_attackers || e->ai_cd > 0) ? 54.0f : (atk_range - 3.0f);
                float tx = p->x + flank_side * want_dist;
                float ty = p->y + ((i % 3) - 1) * 5.0f;
                float tdx = tx - e->x;
                float tdy = ty - e->y;
                float spd = (e->kind == EN_LINDA) ? 1.40f : (e->kind == EN_ROPER ? 1.05f : 1.30f);
                if (e->elite) spd *= 1.12f;
                if (fabsf(tdx) > 4.0f) e->x += (tdx > 0 ? spd : -spd);
                if (fabsf(tdy) > 3.0f) e->y += (tdy > 0 ? spd * 0.6f : -spd * 0.6f);
                e->state = ST_WALK;
                e->anim_timer++;
            }
        }
        if (e->y < ROAD_TOP) e->y = ROAD_TOP;
        if (e->y > ROAD_BOTTOM) e->y = ROAD_BOTTOM;
    }
}

void game_update(Game *g, uint16_t inp, uint16_t prev_inp) {
    uint16_t tap = (uint16_t)(inp & ~prev_inp);
    g->frame++;

    /* Step authentic 4-level Game Boy LCD fade-in / fade-out transitions */
    if (g->lcd_invert > 0) g->lcd_invert--;
    if (g->fade_dir != 0) {
        if (--g->fade_timer <= 0) {
            g->fade_timer = 5;
            g->fade_level += g->fade_dir;
            if (g->fade_dir > 0 && g->fade_level >= 3) {
                g->fade_level = 3;
                int act = g->fade_action;
                g->fade_action = 0;
                if (act == 1) {
                    game_start_run(g);
                } else if (act == 2) {
                    g->screen = GS_PLAYING;
                    setup_stage(g, g->stage + 1);
                }
                g->fade_level = 3;
                g->fade_dir = -1;
                g->fade_timer = 5;
            } else if (g->fade_dir < 0 && g->fade_level <= 0) {
                g->fade_level = 0;
                g->fade_dir = 0;
            }
        }
        vga_set_gb_fade(g->fade_level, g->lcd_invert > 0);
        if (g->fade_dir > 0) {
            sound_tick(0);
            return;
        }
    } else {
        vga_set_gb_fade(0, g->lcd_invert > 0);
    }

    if (g->screen == GS_TITLE) {
        sound_tick(0);
        if ((tap & (IN_START | IN_ATK | IN_JMP | IN_QSPEC)) && g->fade_dir == 0) {
            g->fade_dir = 1;
            g->fade_timer = 4;
            g->fade_action = 1;
        }
        return;
    }
    if (g->screen == GS_STAGE_CLEAR) {
        sound_tick(0);
        if ((tap & (IN_START | IN_ATK | IN_JMP)) && g->fade_dir == 0) {
            g->fade_dir = 1;
            g->fade_timer = 4;
            g->fade_action = 2;
        }
        return;
    }
    if (g->screen == GS_GAME_OVER) {
        sound_tick(0);
        if ((tap & (IN_START | IN_ATK | IN_JMP)) && g->fade_dir == 0) {
            g->fade_dir = 1;
            g->fade_timer = 4;
            g->fade_action = 1;
        }
        return;
    }

    int boss_active = 0;
    for (int i = 0; i < MAX_ENEMIES; i++) {
        if (g->enemies[i].active && g->enemies[i].kind == EN_ABOBO && g->enemies[i].state != ST_DEAD) {
            boss_active = 1;
            break;
        }
    }
    sound_tick(boss_active ? 2 : 1);
    if (g->banner_timer > 0) g->banner_timer--;
    if (g->go_timer > 0) g->go_timer--;
    if (g->shake > 0) g->shake--;
    if (g->tv_cooldown > 0) g->tv_cooldown--;
    if (g->combo_timer > 0) {
        g->combo_timer--;
        if (g->combo_timer == 0) { g->combo_hits = 0; g->combo_star_given = 0; }
    }
    if (g->hitstop > 0) { g->hitstop--; return; }

    update_player(g, inp, prev_inp);
    update_enemies(g);

    /* Camera scroll & wave lock triggers */
    static const int WAVE_X[4] = { 100, 460, 860, 1240 };
    if (g->lock_x < 0) {
        float target_cam = g->player.x - SCREEN_W * 0.38f;
        if (target_cam > g->cam_x) g->cam_x = target_cam;
        if (g->cam_x > STAGE_LEN - SCREEN_W) g->cam_x = STAGE_LEN - SCREEN_W;
        if (g->wave < 4 && (int)g->cam_x >= WAVE_X[g->wave]) {
            g->lock_x = WAVE_X[g->wave];
            g->cam_x = (float)g->lock_x;
            g->wave_spawned = 1;
            spawn_wave(g, g->wave);
        }
    } else if (g->wave_spawned && active_enemy_count(g) == 0) {
        g->lock_x = -1;
        g->wave_spawned = 0;
        g->wave++;
        if (g->wave >= 4) {
            g->screen = GS_STAGE_CLEAR;
            sound_play(SFX_PERK);
            return;
        }
        g->go_timer = 120;
    }

    /* Drop pending Choose-1-of-3 Bonus TVs when ready! */
    if (g->pending_perks > 0 && active_tv_count(g) == 0 && g->tv_cooldown <= 0 &&
        (g->go_timer > 0 || g->wave == 0)) {
        spawn_3_tvs(g);
    }

    /* Update Pickups (including GB slow appear/disappear blink timers!) */
    for (int i = 0; i < MAX_PICKUPS; i++) {
        Pickup *pk = &g->pickups[i];
        if (!pk->active) continue;
        if (pk->spawn_timer > 0) pk->spawn_timer--;
        if (pk->despawn_timer > 0) {
            pk->despawn_timer--;
            if (pk->despawn_timer == 0) { pk->active = 0; continue; }
        }
        if (pk->z > 0.0f || pk->vz != 0.0f) {
            pk->z += pk->vz; pk->vz -= 0.28f;
            if (pk->z <= 0.0f) { pk->z = 0.0f; pk->vz = 0.0f; }
        }
    }

    /* Update Projectiles */
    for (int i = 0; i < MAX_PROJS; i++) {
        Projectile *pr = &g->projs[i];
        if (!pr->active) continue;
        pr->x += pr->vx;
        if (pr->proj_kind == PROJ_DYNAMITE) {
            pr->z += pr->vz; pr->vz -= 0.25f;
            if (pr->z <= 0.0f) { pr->z = 0.0f; pr->vz = -pr->vz * 0.4f; pr->vx *= 0.6f; }
            pr->life--;
            if (pr->life <= 0) {
                pr->active = 0;
                sound_play(SFX_EXPLODE);
                g->shake = 9;
                spawn_burst(g, pr->x, pr->y, 10, COL_ORG_MID, 18);
                spawn_burst(g, pr->x, pr->y, 10, COL_GOLD_HI, 10);
                for (int e = 0; e < MAX_ENEMIES; e++) {
                    if (g->enemies[e].active && g->enemies[e].state != ST_DEAD) {
                        float dx = g->enemies[e].x - pr->x, dy = g->enemies[e].y - pr->y;
                        if (dx * dx + dy * dy < 58.0f * 58.0f) {
                            damage_enemy(g, e, pr->dmg, 1, (dx >= 0) ? 1 : -1, 1);
                        }
                    }
                }
            }
        } else if (pr->proj_kind == PROJ_WEAPON) {
            /* Thrown melee weapon: heavy knockdown on first target hit! */
            pr->life--;
            for (int e = 0; e < MAX_ENEMIES; e++) {
                Fighter *en = &g->enemies[e];
                if (!en->active || en->state == ST_DEAD || en->state == ST_KNOCKDOWN) continue;
                if (fabsf(en->x - pr->x) < 16.0f && fabsf(en->y - pr->y) < 14.0f) {
                    damage_enemy(g, e, pr->dmg, 1, (pr->vx >= 0) ? 1 : -1, pr->elem_mask);
                    pr->active = 0;
                    break;
                }
            }
            if (pr->life <= 0 || pr->x < g->cam_x - 20 || pr->x > g->cam_x + SCREEN_W + 20) pr->active = 0;
        } else {
            /* Piercing Dragon Chi Wave or Laser Beam */
            pr->life--;
            if ((pr->life % 2) == 0) {
                spawn_particle(g, pr->x, pr->y, pr->z + 10, 0, 0, 0.3f,
                               (pr->proj_kind == PROJ_LASER) ? COL_CYAN_HI :
                               ((pr->elem_mask & 1) ? COL_ORG_MID : COL_CYAN_HI), 8, 2);
            }
            /* Also allow Laser Beam to smash Bonus TVs! */
            if (pr->proj_kind == PROJ_LASER) {
                for (int t = 0; t < MAX_PICKUPS; t++) {
                    Pickup *pk = &g->pickups[t];
                    if (!pk->active || pk->kind != PK_BONUS_TV || pk->despawn_timer > 0) continue;
                    if (fabsf(pk->x - pr->x) < 18.0f && fabsf(pk->y - pr->y) < 16.0f) {
                        int grp = pk->tv_group;
                        int pid = pk->sub_id;
                        pk->active = 0;
                        spawn_burst(g, pk->x, pk->y, 12, COL_CYAN_HI, 14);
                        if (grp > 0) {
                            for (int j = 0; j < MAX_PICKUPS; j++) {
                                if (g->pickups[j].active && g->pickups[j].kind == PK_BONUS_TV && g->pickups[j].tv_group == grp) {
                                    g->pickups[j].tv_group = 0;
                                    g->pickups[j].despawn_timer = 18;
                                }
                            }
                            if (g->pending_perks > 0) g->pending_perks--;
                            g->tv_cooldown = 30;
                        }
                        apply_perk(g, (PerkId)pid);
                        break;
                    }
                }
            }
            for (int e = 0; e < MAX_ENEMIES; e++) {
                Fighter *en = &g->enemies[e];
                if (!en->active || en->state == ST_DEAD || en->state == ST_KNOCKDOWN) continue;
                if (fabsf(en->x - pr->x) < 16.0f && fabsf(en->y - pr->y) < 16.0f) {
                    damage_enemy(g, e, pr->dmg, 1, (pr->vx >= 0) ? 1 : -1, pr->elem_mask);
                }
            }
            if (pr->life <= 0 || pr->x < g->cam_x - 20 || pr->x > g->cam_x + SCREEN_W + 20) pr->active = 0;
        }
    }

    /* Update Particles & Floating Text */
    for (int i = 0; i < MAX_PARTS; i++) {
        Particle *pt = &g->parts[i];
        if (!pt->active) continue;
        pt->x += pt->vx; pt->y += pt->vy; pt->z += pt->vz; pt->vz -= 0.15f;
        if (pt->z < 0) pt->z = 0;
        if (--pt->life <= 0) pt->active = 0;
    }
    for (int i = 0; i < MAX_FTEXT; i++) {
        if (!g->ftexts[i].active) continue;
        g->ftexts[i].y -= 0.4f;
        if (--g->ftexts[i].life <= 0) g->ftexts[i].active = 0;
    }
}

/* Z-sorted 2.5D render list */
typedef struct { int type; int idx; float y; } DrawItem;

void game_render(const Game *g) {
    if (g->screen == GS_TITLE) {
        draw_title_screen(g);
        return;
    }

    draw_stage_bg(g);

    /* Gather & insertion-sort all drawable objects by Y */
    DrawItem items[1 + MAX_ENEMIES + MAX_CRATES + MAX_PICKUPS + MAX_PROJS];
    int n = 0;
    items[n++] = (DrawItem){0, 0, g->player.y};
    for (int i = 0; i < MAX_ENEMIES; i++) if (g->enemies[i].active) items[n++] = (DrawItem){1, i, g->enemies[i].y};
    for (int i = 0; i < MAX_CRATES; i++)  if (g->crates[i].active)  items[n++] = (DrawItem){2, i, g->crates[i].y};
    for (int i = 0; i < MAX_PICKUPS; i++) if (g->pickups[i].active) items[n++] = (DrawItem){3, i, g->pickups[i].y};
    for (int i = 0; i < MAX_PROJS; i++)   if (g->projs[i].active)   items[n++] = (DrawItem){4, i, g->projs[i].y};

    for (int i = 1; i < n; i++) {
        DrawItem key = items[i];
        int j = i - 1;
        while (j >= 0 && items[j].y > key.y) { items[j + 1] = items[j]; j--; }
        items[j + 1] = key;
    }

    for (int i = 0; i < n; i++) {
        switch (items[i].type) {
            case 0: draw_fighter(g, &g->player); break;
            case 1: draw_fighter(g, &g->enemies[items[i].idx]); break;
            case 2: draw_crate(g, &g->crates[items[i].idx]); break;
            case 3: draw_pickup(g, &g->pickups[items[i].idx]); break;
            case 4: draw_projectile(g, &g->projs[items[i].idx]); break;
        }
    }

    /* Particles */
    for (int i = 0; i < MAX_PARTS; i++) {
        const Particle *pt = &g->parts[i];
        if (!pt->active) continue;
        int sx = (int)(pt->x - g->cam_x);
        int sy = (int)(pt->y - pt->z);
        vga_rect(sx, sy, pt->size, pt->size, pt->col);
    }

    /* Floating damage/special texts */
    for (int i = 0; i < MAX_FTEXT; i++) {
        const FloatText *ft = &g->ftexts[i];
        if (!ft->active) continue;
        int sx = (int)(ft->x - g->cam_x);
        vga_text_shadow(sx, (int)ft->y, ft->text, ft->col, COL_BLACK);
    }

    draw_hud(g);
    if (g->screen == GS_STAGE_CLEAR || g->screen == GS_GAME_OVER) {
        draw_overlay_screen(g);
    }
}
