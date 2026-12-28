#include "soulfist.h"
#include <string.h>
#include <stdio.h>
#include <math.h>

static uint32_t rng_next(Game *g) {
    uint32_t x = g->rng ? g->rng : 0x9E3779B9u;
    x ^= x << 13; x ^= x >> 17; x ^= x << 5;
    g->rng = x;
    return x;
}

static uint32_t hash_u32(uint32_t x) {
    x ^= x >> 16; x *= 0x7FEB352Du;
    x ^= x >> 15; x *= 0x846CA68Bu;
    x ^= x >> 16;
    return x;
}

static void show_banner(Game *g, const char *msg) {
    snprintf(g->banner_text, sizeof(g->banner_text), "%s", msg);
    g->banner_timer = 110;
}

static void spawn_part(Game *g, float x, float y, float z, float vx, float vy, float vz, uint8_t col, int life, int sz) {
    for (int i = 0; i < MAX_PARTS; i++) {
        if (!g->parts[i].active) {
            g->parts[i] = (Particle){ 1, x, y, z, vx, vy, vz, col, life, sz };
            return;
        }
    }
}

static void spawn_burst(Game *g, float x, float y, float z, uint8_t col, int count) {
    for (int i = 0; i < count; i++) {
        float vx = ((int)(rng_next(g) % 100) - 50) * 0.05f;
        float vy = ((int)(rng_next(g) % 100) - 50) * 0.02f;
        float vz = 0.8f + (rng_next(g) % 100) * 0.02f;
        spawn_part(g, x, y, z, vx, vy, vz, col, 12 + (int)(rng_next(g) % 12), 2);
    }
}

static void spawn_ftext(Game *g, float x, float y, const char *s, uint8_t col) {
    for (int i = 0; i < MAX_FTEXT; i++) {
        if (!g->ftexts[i].active) {
            g->ftexts[i].active = 1;
            g->ftexts[i].x = x; g->ftexts[i].y = y;
            g->ftexts[i].life = 36; g->ftexts[i].col = col;
            snprintf(g->ftexts[i].text, sizeof(g->ftexts[i].text), "%s", s);
            return;
        }
    }
}

static void recalc_player_stats(Game *g, int full_heal) {
    Fighter *p = &g->player;
    p->max_hp = 100 + g->attr_vig * 15;
    p->max_poise = 40 + g->attr_grd * 8 + (g->art_collected[ART_IRON_LOTUS] ? 15 : 0);
    p->max_chi = 100 + g->attr_spi * 12;
    if (full_heal || p->hp > p->max_hp) p->hp = p->max_hp;
    if (full_heal) { p->poise = p->max_poise; p->chi = p->max_chi; }
}

static WeaponItem make_seeded_weapon(const Game *g, int area, WeaponClass wc, int tier) {
    WeaponItem w;
    w.wclass = (uint8_t)wc;
    /* Deterministic per-world modifier bound to (area, weapon class) so farming has purpose! */
    w.mod = g->area_mod_table[area][(wc + area) & 3];
    int dur = WPN_BASE_DUR[wc] + tier * 2;
    if (w.mod == MOD_CURSED) dur = (dur * 85) / 100;
    if (dur < 3) dur = 3;
    w.dur = (uint8_t)dur;
    w.max_dur = (uint8_t)dur;
    w.tier = (uint8_t)tier;
    return w;
}

static void spawn_drop(Game *g, DropKind kind, float x, float y, WeaponItem wpn, SkillItem sk, int art_id) {
    for (int i = 0; i < MAX_DROPS; i++) {
        if (!g->drops[i].active) {
            WorldDrop *d = &g->drops[i];
            memset(d, 0, sizeof(*d));
            d->active = 1;
            d->kind = kind;
            d->wpn = wpn;
            d->skill = sk;
            d->art_id = art_id;
            d->x = x; d->y = y; d->z = 10.0f; d->vz = 2.6f;
            d->spawn_timer = 18;
            return;
        }
    }
}

static void spawn_proj(Game *g, int owner_p, int kind, uint8_t mod, float x, float y, float z, float vx, int dmg, int poise_dmg) {
    for (int i = 0; i < MAX_PROJS; i++) {
        if (!g->projs[i].active) {
            g->projs[i] = (Projectile){ 1, owner_p, kind, mod, 0, x, y, z, vx, (kind == 1) ? 3.2f : 0.0f, dmg, poise_dmg, 48 };
            return;
        }
    }
}

/* =========================================================================
 * Progressive Difficulty Curve (Area 0 Warmup -> Area 3 Endgame Gauntlet)
 * ========================================================================= */
static int diff_area(const Game *g) {
    return (g->area >= 0 && g->area < NUM_AREAS) ? g->area : 0;
}
static int diff_max_atks(const Game *g) {
    if (g->ng_plus > 0) return 3;
    static const int MAX_ATKS[NUM_AREAS] = { 1, 2, 2, 3 };
    return MAX_ATKS[diff_area(g)];
}
static int diff_ai_cd(const Game *g, int base_cd) {
    static const int CD_DELTA[NUM_AREAS] = { 14, 6, 0, -8 };
    int cd = base_cd + CD_DELTA[diff_area(g)] - g->ng_plus * 4;
    return (cd < 10) ? 10 : cd;
}
static int diff_windup(const Game *g, int base_w) {
    static const int W_DELTA[NUM_AREAS] = { 5, 2, 0, -3 };
    int w = base_w + W_DELTA[diff_area(g)] - g->ng_plus;
    return (w < 8) ? 8 : w;
}
static float diff_speed_mult(const Game *g) {
    static const float SPD_MULT[NUM_AREAS] = { 0.86f, 0.96f, 1.05f, 1.14f };
    return SPD_MULT[diff_area(g)] + g->ng_plus * 0.05f;
}

static void spawn_enemy_slot(Game *g, int def_idx, int is_boss, int elite, float x, float y) {
    for (int i = 0; i < MAX_ENEMIES; i++) {
        if (!g->enemies[i].active) {
            Fighter *e = &g->enemies[i];
            memset(e, 0, sizeof(*e));
            const EnemyDef *def = is_boss ? &BOSS_DEFS[g->area] : &ENEMY_DEFS[def_idx];
            e->active = 1;
            e->is_boss = is_boss;
            e->elite = elite;
            e->def_idx = def_idx;
            e->x = x; e->y = y; e->z = 0.0f;
            e->facing = -1;
            int a_idx = diff_area(g);
            float ng_mult = 1.0f + g->ng_plus * 0.35f;
            float el_mult = elite ? 1.45f : 1.0f;
            static const float AREA_HP_MULT[NUM_AREAS]    = { 0.72f, 0.95f, 1.18f, 1.40f };
            static const float BOSS_HP_MULT[NUM_AREAS]    = { 0.85f, 1.00f, 1.15f, 1.30f };
            static const float AREA_POISE_MULT[NUM_AREAS] = { 0.75f, 0.92f, 1.10f, 1.28f };
            float prog = (x - 380.0f) / 560.0f;
            if (prog < 0.0f) prog = 0.0f; else if (prog > 1.0f) prog = 1.0f;
            float stage_mult = is_boss ? 1.0f : (0.90f + prog * 0.22f);
            float hp_m = is_boss ? BOSS_HP_MULT[a_idx] : (AREA_HP_MULT[a_idx] * stage_mult);
            e->max_hp = (int)(def->hp * ng_mult * el_mult * hp_m);
            if (e->max_hp < 12) e->max_hp = 12;
            e->hp = e->max_hp;
            e->max_poise = (int)(def->poise * el_mult * AREA_POISE_MULT[a_idx] * stage_mult);
            if (e->max_poise < 12) e->max_poise = 12;
            e->poise = e->max_poise;
            e->grab_target = -1;
            e->ai_cd = diff_ai_cd(g, 20 + (i * 7) % 20);
            e->boss_phase = 1;
            e->spawn_timer = 20;
            if (def->wclass != WPN_NONE) {
                e->held_wpn = make_seeded_weapon(g, g->area, (WeaponClass)def->wclass, g->area + (elite ? 2 : 1));
            }
            return;
        }
    }
}

/* Populate persistent seeded enemies & area's randomized Unique Artifact */
static void load_area(Game *g, int area_idx, int shrine_idx, int start_boss_rematch) {
    g->area = area_idx;
    g->in_boss_fight = 0;
    g->boss_rematch = start_boss_rematch;
    g->lock_x = -1;
    g->ashen_used = 0;
    g->combo_hits = 0;
    g->combo_timer = 0;
    memset(g->enemies, 0, sizeof(g->enemies));
    memset(g->drops, 0, sizeof(g->drops));
    memset(g->projs, 0, sizeof(g->projs));
    memset(g->parts, 0, sizeof(g->parts));
    memset(g->ftexts, 0, sizeof(g->ftexts));

    tilemap_generate_area(g, area_idx);
    if (!start_boss_rematch) {
        g->shrine_found[area_idx][shrine_idx] = 1;
        g->last_shrine_area = area_idx;
        g->last_shrine_idx = shrine_idx;
    }

    Fighter *p = &g->player;
    p->x = start_boss_rematch ? 1310.0f : (g->shrine_x[shrine_idx] + 34.0f);
    p->y = (float)SHRINE_Y;
    p->z = 0.0f; p->vx = p->vy = p->vz = 0.0f;
    p->facing = 1;
    p->state = ST_IDLE; p->state_timer = 0; p->grab_target = -1;
    recalc_player_stats(g, 1);

    g->cam_x = p->x - 80.0f;
    if (g->cam_x < 0) g->cam_x = 0;
    if (g->cam_x > AREA_LEN - SCREEN_W) g->cam_x = AREA_LEN - SCREEN_W;

    if (start_boss_rematch) {
        g->in_boss_fight = 1;
        g->lock_x = 1280;
        g->cam_x = 1280.0f;
        spawn_enemy_slot(g, 0, 1, 0, 1520.0f, 140.0f);
        char b[44];
        snprintf(b, sizeof(b), "REMATCH: %s!", BOSS_DEFS[area_idx].name);
        show_banner(g, b);
        sound_play(SFX_BOSS);
        return;
    }

    /* Structured 3-Encounter Progression Curve per Area (cleanly spaced clear of Bonfires 0 & 1):
     * - Area 0 (Ashen Slums):  7 foes, 1 Elite  — starts with 2 simple melee brawlers, builds up to mixed squad + Elite!
     * - Area 1 (Bamboo Road):  8 foes, 2 Elites — agile opener -> Elite squad -> heavy Elite gatekeepers
     * - Area 2 (Sunken Crypt): 9 foes, 2 Elites — 3x3 escalating undead squads
     * - Area 3 (Obsidian Keep):10 foes, 3 Elites — relentless endgame gauntlet leading to Shadow Jimmy */
    uint32_t s = g->world_seed ^ ((uint32_t)(area_idx + 1) * 0x517CC1B7u);
    int base_def = area_idx * 6;
    static const float A0_XS[7]  = { 400, 446,  610, 654, 698,  846, 894 };
    static const float A1_XS[8]  = { 395, 438,  585, 628, 670,  825, 868, 910 };
    static const float A2_XS[9]  = { 390, 432, 474,  615, 656, 698,  830, 872, 914 };
    static const float A3_XS[10] = { 385, 426, 468,  595, 636, 678,  805, 846, 886, 926 };
    const float *xs = (area_idx == 0) ? A0_XS : (area_idx == 1) ? A1_XS : (area_idx == 2) ? A2_XS : A3_XS;
    int count = (area_idx == 0) ? 7 : (area_idx == 1) ? 8 : (area_idx == 2) ? 9 : 10;

    for (int k = 0; k < count; k++) {
        uint32_t h = hash_u32(s + (uint32_t)k * 31u);
        int sub = 0;
        int elite = 0;
        if (area_idx == 0) {
            if (k < 2)      { sub = k; }                       /* Encounter 1: Ash Thug + Dao Brigand ONLY */
            else if (k < 5) { sub = (int)(h % 5); }            /* Encounter 2: introduces Whip / Bomb / Bruiser */
            else            { sub = 3 + (int)(h % 3); elite = (k == 6); } /* Encounter 3: Heavy + 1 Elite */
        } else if (area_idx == 1) {
            if (k < 2)      { sub = (int)(h % 3); }
            else if (k < 5) { sub = (int)(h % 5); elite = (k == 4); }
            else            { sub = 2 + (int)(h % 4); elite = (k == 7); }
        } else if (area_idx == 2) {
            if (k < 3)      { sub = (int)(h % 4); }
            else if (k < 6) { sub = 1 + (int)(h % 5); elite = (k == 5); }
            else            { sub = 2 + (int)(h % 4); elite = (k == 8); }
        } else {
            if (k < 3)      { sub = (int)(h % 4); }
            else if (k < 6) { sub = 1 + (int)(h % 5); elite = (k == 5); }
            else            { sub = 2 + (int)(h % 4); elite = (k == 8 || k == 9); }
        }
        float ey = ROAD_TOP + 10.0f + (float)((hash_u32(s + (uint32_t)k * 97u) % 34));
        spawn_enemy_slot(g, base_def + sub, 0, elite, xs[k], ey);
    }

    /* Spawn the area's randomized Unique Artifact if not yet collected */
    int aid = g->area_art_id[area_idx];
    if (aid >= 0 && aid < ART_COUNT && !g->art_collected[aid]) {
        WeaponItem nw = {0}; SkillItem ns = {0};
        spawn_drop(g, DROP_ARTIFACT, g->area_art_x[area_idx], ROAD_TOP + 8.0f, nw, ns, aid);
    }

    show_banner(g, AREA_NAMES[area_idx]);
}

void game_init(Game *g) {
    memset(g, 0, sizeof(*g));
    g->screen = GS_TITLE;
    g->world_seed = 0x501F157u;
    g->rng = g->world_seed;
    g->save_slot = 0;
    g->theme_idx = fb_get_theme();
    save_set_active_slot(0);
    save_refresh_slots(g);
    g->menu_cursor = 0;
    g->fade_level = 3;
    g->fade_dir = -1;
    g->fade_timer = 5;
    fb_set_gb_fade(3, 0);
}

int game_continue(Game *g) {
    if (!game_load(g)) return 0;
    g->screen = GS_PLAYING;
    load_area(g, g->last_shrine_area, g->last_shrine_idx, 0);
    show_banner(g, "GAME LOADED!");
    return 1;
}

/* Fisher-Yates shuffle so all NUM_AREAS get strictly unique Artifacts (0% duplicates!) */
static void roll_unique_area_artifacts(Game *g) {
    int pool[ART_COUNT];
    int n_uncol = 0;
    for (int i = 0; i < ART_COUNT; i++) {
        if (!g->art_collected[i]) pool[n_uncol++] = i;
    }
    int n_total = n_uncol;
    for (int i = 0; i < ART_COUNT; i++) {
        if (g->art_collected[i]) pool[n_total++] = i;
    }
    /* Shuffle uncollected first so NG+ prioritizes remaining relics */
    for (int i = n_uncol - 1; i > 0; i--) {
        int j = (int)(hash_u32(g->world_seed ^ ((uint32_t)(i + 1) * 0x9E3779B9u)) % (uint32_t)(i + 1));
        int tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }
    for (int i = n_total - 1; i > n_uncol; i--) {
        int span = i - n_uncol + 1;
        int j = n_uncol + (int)(hash_u32(g->world_seed ^ ((uint32_t)(i + 17) * 0x85EBCA6Bu)) % (uint32_t)span);
        int tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }
    for (int a = 0; a < NUM_AREAS; a++) {
        g->area_art_id[a] = pool[a];
        g->area_art_x[a] = 620.0f + (float)(hash_u32(g->world_seed + (uint32_t)a * 71u) % 420);
    }
}

void game_new_world(Game *g, uint32_t seed) {
    int slot = g->save_slot;
    int theme = g->theme_idx;
    if (slot < 0 || slot >= NUM_SAVE_SLOTS) slot = save_get_active_slot();
    memset(g, 0, sizeof(*g));
    g->save_slot = slot;
    g->theme_idx = (theme >= 0 && theme < THEME_COUNT) ? theme : 0;
    fb_set_theme(g->theme_idx);
    save_set_active_slot(slot);
    g->world_seed = seed ? seed : 0x501F157u;
    g->rng = g->world_seed;
    g->screen = GS_PLAYING;
    g->level = 1;
    g->attr_vig = 1; g->attr_str = 1; g->attr_agi = 1; g->attr_grd = 1; g->attr_spi = 1;
    g->player.active = 1;
    g->player.is_player = 1;
    g->player.grab_target = -1;
    g->eq_wpn = -1;

    /* Pre-roll persistent per-world modifiers per area + unique randomized Artifact locations */
    for (int a = 0; a < NUM_AREAS; a++) {
        for (int m = 0; m < 4; m++) {
            g->area_mod_table[a][m] = (uint8_t)(1 + (hash_u32(g->world_seed + a * 17u + m * 53u) % (MOD_COUNT - 1)));
        }
    }
    roll_unique_area_artifacts(g);

    /* Starter Skill Kit: 1 Punch-branch & 1 Kick-branch starter skill (stored in library & equipped!) */
    g->skills[SLOT_P_FWD] = (SkillItem){ SK_IRON_BLITZ,   g->area_mod_table[0][0], 1 };
    g->skills[SLOT_K_UP]  = (SkillItem){ SK_HURRICANE_UP, g->area_mod_table[0][1], 1 };
    g->skill_owned[SK_IRON_BLITZ]   = 1; g->skill_mod[SK_IRON_BLITZ]   = g->area_mod_table[0][0]; g->skill_lvl[SK_IRON_BLITZ]   = 1;
    g->skill_owned[SK_HURRICANE_UP] = 1; g->skill_mod[SK_HURRICANE_UP] = g->area_mod_table[0][1]; g->skill_lvl[SK_HURRICANE_UP] = 1;
    /* Start bare-handed so martial arts fists & feet lead combat and weapon drops feel rare! */
    g->bag_count = 0;
    g->eq_wpn = -1;

    load_area(g, AREA_SLUMS, 0, 0);
    game_save(g);
    save_refresh_slots(g);
}

static void spawn_test_wave(Game *g) {
    memset(g->enemies, 0, sizeof(g->enemies));
    if (g->test_arena == 2) {
        /* Weapon arena: 1 respawning training foe (IRON BRUISER) to test R1/R2/L2 */
        int idx = (ENEMY_DEF_COUNT > 3) ? 3 : 0;
        spawn_enemy_slot(g, idx, 0, 0, 210.0f, 140.0f);
        g->enemies[0].spawn_timer = 10;
        return;
    }
    if (g->test_arena == 3) {
        /* Enemy arena: spawn first 5 enemies dynamically, staggered so all are visible */
        static const float xs[5] = { 132.0f, 174.0f, 216.0f, 258.0f, 296.0f };
        static const float ys[5] = { 126.0f, 152.0f, 134.0f, 158.0f, 128.0f };
        int count = ENEMY_DEF_COUNT < 5 ? ENEMY_DEF_COUNT : 5;
        for (int i = 0; i < count && i < MAX_ENEMIES; i++) {
            spawn_enemy_slot(g, i, i, 0, xs[i], ys[i]);
            g->enemies[i].spawn_timer = 10 + i * 4;
        }
        return;
    }
    /* Default (test_arena == 1): 1 showcase IRON RONIN (ENEMY_DEFS index 24) for 1v1 duel */
    int ronin_idx = ENEMY_DEF_COUNT - 1;
    int make_elite = (g->test_wave >= 2);
    spawn_enemy_slot(g, ronin_idx, 0, make_elite, 220.0f, 140.0f);
    g->enemies[0].spawn_timer = 10;
}

static void init_test_arena_common(Game *g, int mode) {
    game_init(g);
    g->test_arena = mode;
    g->test_wave = 1;
    g->test_respawn_timer = 0;
    g->theme_idx = THEME_16C_DEMO;
    fb_set_theme(g->theme_idx);
    g->area = AREA_SLUMS;
    g->screen = GS_PLAYING;
    g->fade_dir = 0;
    g->fade_level = 0;
    g->cam_x = 0.0f;
    g->lock_x = 0;
    g->in_boss_fight = 0;
    tilemap_generate_area(g, AREA_SLUMS);

    /* Equip starter motion skills so F-F-J (Iron Blitz) and D-U-K (Hurricane) work! */
    g->skills[SLOT_P_FWD] = (SkillItem){ SK_IRON_BLITZ,   MOD_NONE, 1 };
    g->skills[SLOT_K_UP]  = (SkillItem){ SK_HURRICANE_UP, MOD_NONE, 1 };
    g->skill_owned[SK_IRON_BLITZ]   = 1;
    g->skill_owned[SK_HURRICANE_UP] = 1;

    g->player.active = 1;
    g->player.is_player = 1;
    g->player.grab_target = -1;
    g->player.x = (mode == 3) ? 56.0f : 84.0f;
    g->player.y = 140.0f;
    g->player.z = 0.0f;
    g->player.facing = 1;
    g->player.state = ST_IDLE;
    recalc_player_stats(g, 1);
    g->player.chi = g->player.max_chi;
}

void game_test_set_weapon(Game *g, int wpn_id) {
    if (!g) return;
    if (wpn_id < 0 || wpn_id >= WPN_CLASS_COUNT) wpn_id = WPN_NONE;
    g->player.wpn_in_flight = 0;
    if (wpn_id == WPN_NONE) {
        g->eq_wpn = -1;
        g->bag_count = 0;
    } else {
        g->bag[0] = (WeaponItem){ (uint8_t)wpn_id, MOD_NONE, 99, 99, 2 };
        g->bag_count = 1;
        g->eq_wpn = 0;
    }
    g->player.wpn_swap_timer = 26;
    g->player.chi = g->player.max_chi;
    recalc_player_stats(g, 0);
    sound_play(SFX_PICKUP);
    char sb[40];
    snprintf(sb, sizeof(sb), "%s", WPN_NAMES[wpn_id]);
    spawn_ftext(g, g->player.x - 14, g->player.y - 46, sb, SH_PALE);
    snprintf(sb, sizeof(sb), "WEAPON: %s (J/K/I)", WPN_NAMES[wpn_id]);
    show_banner(g, sb);
}

void game_test_spawn_enemy(Game *g, int enemy_id) {
    if (!g) return;
    memset(g->enemies, 0, sizeof(g->enemies));
    g->test_respawn_timer = 0;
    if (enemy_id < 0) {
        spawn_test_wave(g);
        show_banner(g, "ENEMY ARENA: ALL 5 ENEMIES");
        sound_play(SFX_SHRINE);
        return;
    }
    if (enemy_id >= ENEMY_DEF_COUNT) enemy_id = 0;
    spawn_enemy_slot(g, enemy_id, 0, 0, 210.0f, 140.0f);
    g->enemies[0].spawn_timer = 10;
    char sb[48];
    snprintf(sb, sizeof(sb), "ENEMY: %s", ENEMY_DEFS[enemy_id].name);
    show_banner(g, sb);
    sound_play(SFX_SHRINE);
}

void game_start_test_arena(Game *g) {
    init_test_arena_common(g, 1);
    /* Equip Showcase Weapon: ODACHI (+ VOLT ODACHI & BLAZE ODACHI in bag; Q/E cycles to FISTS too) */
    g->bag_count = 3;
    g->bag[0] = (WeaponItem){ WPN_ODACHI, MOD_NONE,    99, 99, 2 };
    g->bag[1] = (WeaponItem){ WPN_ODACHI, MOD_THUNDER, 99, 99, 2 };
    g->bag[2] = (WeaponItem){ WPN_ODACHI, MOD_BLAZING, 99, 99, 2 };
    g->eq_wpn = 0;
    spawn_test_wave(g);
    show_banner(g, "TEST ARENA: 1V1 ODACHI VS IRON RONIN");
}

void game_start_test_weapon_arena(Game *g) {
    init_test_arena_common(g, 2);
    g->bag_count = 1;
    g->bag[0] = (WeaponItem){ WPN_LONGSWORD, MOD_NONE, 99, 99, 2 };
    g->eq_wpn = 0;
    spawn_test_wave(g);
    show_banner(g, "WEAPON ARENA: Q/E OR CLICK TO SWAP");
}

void game_start_test_enemy_arena(Game *g) {
    init_test_arena_common(g, 3);
    g->bag_count = 2;
    g->bag[0] = (WeaponItem){ WPN_ODACHI, MOD_NONE,    99, 99, 2 };
    g->bag[1] = (WeaponItem){ WPN_LONGSWORD, MOD_NONE, 99, 99, 2 };
    g->eq_wpn = 0;
    spawn_test_wave(g);
    show_banner(g, "ENEMY ARENA: FIRST 5 ENEMIES");
}

static int add_weapon_to_bag(Game *g, WeaponItem w) {
    if (g->bag_count < MAX_BAG_WPNS) {
        g->bag[g->bag_count] = w;
        if (g->eq_wpn < 0) g->eq_wpn = g->bag_count;
        g->bag_count++;
        return 1;
    } else if (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count) {
        g->bag[g->eq_wpn] = w;
        return 1;
    }
    return 0; /* Bag full while bare-handed: do NOT delete drop! */
}

static int skill_target_slot(SkillId id) {
    if (id > SK_NONE && id < SK_COUNT) return (int)SKILL_DEFS[id].slot;
    return SLOT_K_GND;
}

static void kill_enemy(Game *g, int idx, int dir) {
    Fighter *e = &g->enemies[idx];
    const EnemyDef *def = e->is_boss ? &BOSS_DEFS[g->area] : &ENEMY_DEFS[e->def_idx];
    e->hp = 0;
    e->state = ST_DEAD;
    e->state_timer = 48;
    e->vx = dir * 2.8f;
    e->vz = 3.0f;

    int souls = def->souls + (e->elite ? def->souls / 2 : 0);
    if (g->art_collected[ART_SOUL_LANTERN]) souls = (souls * 135) / 100;
    g->souls += souls;

    /* Rare weapon drops: bare hands & feet are primary; weapons are prized finds! */
    int wdrop_pct = e->is_boss ? 75 : (e->elite ? 25 : 7);
    if (e->held_wpn.wclass != WPN_NONE && (int)(rng_next(g) % 100) < wdrop_pct) {
        SkillItem ns = {0};
        spawn_drop(g, DROP_WEAPON, e->x - 8, e->y, e->held_wpn, ns, 0);
    }
    /* Skill Scrolls are ultra-rare prized drops! */
    int sdrop_pct = e->is_boss ? 25 : (e->elite ? 8 : 2);
    if (def->drop_skill != SK_NONE && (int)(rng_next(g) % 100) < sdrop_pct) {
        WeaponItem nw = {0};
        SkillItem sk = { def->drop_skill, g->area_mod_table[g->area][(idx + g->area) & 3], (uint8_t)(g->area + 1) };
        spawn_drop(g, DROP_SKILL, e->x + 10, e->y, nw, sk, 0);
    }

    if (e->burn_timer > 0) {
        /* MOD_BLAZING KO Burst: clear timer first to prevent recursion, then route kills via kill_enemy()! */
        e->burn_timer = 0;
        spawn_burst(g, e->x, e->y, 14, SH_PALE, 14);
        spawn_ftext(g, e->x - 16, e->y - 48, "INFERNO!", SH_PALE);
        for (int o = 0; o < MAX_ENEMIES; o++) {
            if (o == idx) continue;
            Fighter *oe = &g->enemies[o];
            if (!oe->active || oe->state == ST_DEAD) continue;
            float ox = oe->x - e->x, oy = oe->y - e->y;
            if (ox * ox + oy * oy <= 54.0f * 54.0f) {
                oe->hp -= 14;
                oe->poise -= 12;
                if (oe->hp <= 0) {
                    kill_enemy(g, o, (ox >= 0 ? 1 : -1));
                }
            }
        }
    }

    if (e->is_boss) {
        int was_rematch = g->boss_rematch;
        g->boss_defeated[g->area] = 1;
        g->in_boss_fight = 0;
        g->boss_rematch = 0; /* Clear rematch flag so player is never stranded! */
        g->lock_x = -1;
        g->lcd_invert = 4;
        g->has_save = game_save(g);
        if (was_rematch) {
            show_banner(g, "REMATCH WON! LOOT DROPPED!");
        } else if (g->area == NUM_AREAS - 1) {
            show_banner(g, "FINAL BOSS FALLS! WALK RIGHT ->");
        } else {
            show_banner(g, "BOSS VANQUISHED! EXIT RIGHT ->");
        }
        sound_play(SFX_LEVELUP);
    }
}

static void damage_enemy(Game *g, int idx, int base_dmg, int poise_dmg, int knock, int dir, uint8_t mod) {
    Fighter *e = &g->enemies[idx];
    if (!e->active || e->state == ST_DEAD) return;
    const EnemyDef *def = e->is_boss ? &BOSS_DEFS[g->area] : &ENEMY_DEFS[e->def_idx];

    int dmg = base_dmg;
    if (e->state == ST_STUNNED) dmg = (dmg * 165) / 100; /* Riposte bonus on stunned foes! */
    if (e->venom_timer > 0) dmg = (dmg * 120) / 100;
    if (mod == MOD_CURSED) dmg = (dmg * 150) / 100;
    if (mod == MOD_HEAVY) poise_dmg = (poise_dmg * 160) / 100;
    if (dmg < 1) dmg = 1;

    e->hp -= dmg;
    e->poise -= poise_dmg;
    g->combo_hits++;
    g->combo_timer = 100;

    /* Artifact: Phantom Sash — every 4th hit triggers shadow echo! */
    if (g->art_collected[ART_PHANTOM_SASH] && (g->combo_hits % 4) == 0 && e->hp > 0) {
        e->hp -= 8 + g->attr_str * 2;
        spawn_ftext(g, e->x - 10, e->y - 44, "ECHO!", SH_INK);
    }
    if (mod == MOD_BLAZING) e->burn_timer = 110;
    if (mod == MOD_VENOM)   e->venom_timer = 130;
    if (mod == MOD_THUNDER) {
        e->shock_timer = 45;
        e->poise -= 12;
        /* Chain lightning arcs to nearest other active enemy within 76px! */
        int best = -1;
        float best_d2 = 76.0f * 76.0f;
        for (int o = 0; o < MAX_ENEMIES; o++) {
            if (o == idx) continue;
            Fighter *oe = &g->enemies[o];
            if (!oe->active || oe->state == ST_DEAD) continue;
            float ox = oe->x - e->x, oy = oe->y - e->y;
            float d2 = ox * ox + oy * oy;
            if (d2 < best_d2) { best_d2 = d2; best = o; }
        }
        if (best >= 0) {
            Fighter *oe = &g->enemies[best];
            oe->hp -= 10;
            oe->poise -= 18;
            oe->shock_timer = 36;
            spawn_ftext(g, oe->x - 10, oe->y - 44, "ZAP!", SH_PALE);
            spawn_burst(g, oe->x, oe->y, 14, SH_PALE, 6);
            if (oe->hp <= 0) kill_enemy(g, best, (oe->x >= e->x) ? 1 : -1);
            else if (oe->poise <= 0) { oe->poise = oe->max_poise; oe->state = ST_STUNNED; oe->state_timer = 50; }
        }
    }
    if (mod == MOD_VAMPIRIC && g->player.hp < g->player.max_hp) {
        g->player.hp += 3;
        if (g->player.hp > g->player.max_hp) g->player.hp = g->player.max_hp;
    }

    char dbuf[14];
    snprintf(dbuf, sizeof(dbuf), "%d", dmg);
    spawn_ftext(g, e->x - 4, e->y - e->z - 34, dbuf, SH_INK);

    /* Hyper-Armor Clank check (mid-Charge or mid-Slam when not poise-broken!) */
    int has_armor = (!e->is_player && (e->state == ST_CHARGE || e->state == ST_SLAM) && e->poise > 0 && e->hp > 0);
    if (has_armor) {
        e->armor_flash = 5;
        e->hitstop_shake = 2;
        g->hitstop = 2;
        sound_play(SFX_BLOCK);
        spawn_burst(g, e->x - dir * 6, e->y, e->z + 18, SH_PALE, 5);
        spawn_ftext(g, e->x - 14, e->y - 46, "ARMOR!", SH_PALE);
        return;
    }

    spawn_burst(g, e->x - dir * 6, e->y, e->z + 18, SH_INK, knock ? 10 : 6);
    sound_play(knock ? SFX_HEAVY : SFX_PUNCH);
    g->hitstop = knock ? 7 : (poise_dmg >= 20 ? 5 : 4);
    if (knock) g->shake = 5;
    else if (poise_dmg >= 20) g->shake = 3;

    /* Every hit drives unmistakable Double Dragon hitstop vibration & inverse silhouette flash! */
    e->hitstop_shake = (uint8_t)(g->hitstop + 2);
    e->hurt_flash = knock ? 14 : 11;
    e->hurt_pose = (poise_dmg >= 20 || knock) ? 2 : 1; /* 1=HURT_HI head-snap, 2=HURT_LO gut-hunch */
    if (!e->is_boss || (e->state != ST_CHARGE && e->state != ST_SLAM)) {
        e->facing = -dir;
    }

    if (e->hp <= 0) {
        kill_enemy(g, idx, dir);
    } else if (e->state == ST_KNOCKDOWN && e->z > 4.0f && e->juggle_count < 2) {
        /* Crisp Air-Juggle (capped at 2 air hits to prevent infinite loops) */
        e->juggle_count++;
        e->vz = 2.6f;
        e->vx = dir * 1.4f;
        e->state_timer = 34;
        g->hitstop = 4;
        e->hitstop_shake = 6;
        spawn_ftext(g, e->x - 14, e->y - e->z - 46, "JUGGLE!", SH_PALE);
    } else if (e->poise <= 0) {
        /* POISE BREAK -> full dizzy stun in doubled-over HURT_LO pose! */
        e->poise = e->max_poise;
        e->state = ST_STUNNED;
        e->hurt_pose = 2;
        e->state_timer = e->is_boss ? 55 : 65;
        e->vx = dir * (e->is_boss ? 1.0f : 1.6f);
        if (e->ai_cd < 32) e->ai_cd = 32;
        g->hitstop = 7;
        e->hitstop_shake = 8;
        g->shake = 5;
        spawn_ftext(g, e->x - 14, e->y - 44, "STUNNED!", SH_INK);
        sound_play(SFX_PARRY);
    } else if (e->state == ST_STUNNED) {
        /* Rock stunned enemies slightly on every follow-up blow without ending stun early */
        e->vx = dir * 0.55f;
        e->hurt_pose = 2;
    } else {
        /* Double Dragon-style hitstun scaled by enemy resistance (poise, elite, boss):
         * Light/medium hits lock mobs in combo range with crisp reel; heavy kicks shove; finishers launch+bounce. */
        if (!e->is_boss && !e->elite) {
            int tough = (def->poise >= 55);
            if (knock) {
                e->state = ST_KNOCKDOWN;
                e->state_timer = tough ? 40 : 44;
                e->vx = dir * (tough ? 2.3f : 2.6f);
                e->vz = tough ? 2.9f : 3.2f;
                e->bounced = 0;
                e->juggle_count = 0;
                if (e->ai_cd < 36) e->ai_cd = 36;
            } else {
                int heavy = (poise_dmg >= 24);
                e->state = ST_HURT;
                e->state_timer = tough ? (heavy ? 30 : 24) : (heavy ? 36 : 32);
                e->vx = dir * (heavy ? (tough ? 1.6f : 2.2f) : (tough ? 0.25f : 0.32f));
                if (e->ai_cd < (tough ? 26 : 32)) e->ai_cd = tough ? 26 : 32;
            }
        } else if (e->elite) {
            int heavy = (knock || poise_dmg >= 20);
            if (knock && e->poise <= e->max_poise / 2) {
                e->state = ST_KNOCKDOWN; e->state_timer = 36;
                e->vx = dir * 2.0f; e->vz = 2.5f;
                e->bounced = 0; e->juggle_count = 0;
                if (e->ai_cd < 24) e->ai_cd = 24;
            } else {
                e->state = ST_HURT;
                e->state_timer = heavy ? 22 : 14;
                e->vx = dir * (heavy ? 1.3f : 0.35f);
                if (e->ai_cd < 18) e->ai_cd = 18;
            }
        } else {
            /* Boss: highest resistance — brief flinch on neutral hits, stronger stagger on heavy hits */
            int heavy = (knock || poise_dmg >= 24);
            if (heavy && e->state != ST_CHARGE && e->state != ST_SLAM) {
                e->state = ST_HURT;
                e->state_timer = 15;
                e->vx = dir * 0.85f;
                if (e->ai_cd < 16) e->ai_cd = 16;
            } else if (e->state == ST_IDLE || e->state == ST_WALK || e->state == ST_HURT) {
                e->state = ST_HURT;
                e->state_timer = 8;
                e->vx = dir * 0.25f;
                if (e->ai_cd < 12) e->ai_cd = 12;
            }
        }
    }
}

static int player_has_skill_armor(const Fighter *p) {
    if (p->state != ST_SKILL || p->sk_hit_closed) return 0;
    if (p->active_skill.id == SK_NONE || p->active_skill.id >= SK_COUNT) return 0;
    const SkillDef *def = &SKILL_DEFS[p->active_skill.id];
    if (def->armor_frames == 0 || p->sk_armor_start == 0) return 0;
    if (def->armor_frames == 0xFF) {
        return (p->sk_elapsed >= p->sk_armor_start && !p->sk_landed);
    }
    return (p->sk_elapsed >= p->sk_armor_start &&
            p->sk_elapsed < p->sk_armor_start + def->armor_frames);
}

/* Overflow Armor Rule: when armor_frames > active, overflow starts on tail of startup */
static int player_has_attack_armor(const Game *g) {
    const Fighter *p = &g->player;
    if (p->poise_aura_timer > 0) return 1;
    WeaponClass wc = (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count)
                     ? (WeaponClass)g->bag[g->eq_wpn].wclass : WPN_NONE;
    const AttackStep *st = weapon_get_step(wc, p->state);
    if (!st || st->armor_frames == 0) return 0;
    uint8_t wmod = (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count) ? g->bag[g->eq_wpn].mod : MOD_NONE;
    int s = 0, a = 0, r = 0;
    weapon_effective_timings(st, wmod, &s, &a, &r);
    int total = s + a + r;
    int elapsed = total - p->state_timer;
    int overflow = (st->armor_frames > a) ? ((int)st->armor_frames - a) : 0;
    int armor_start = (s > overflow) ? (s - overflow) : 0;
    int armor_end = armor_start + (int)st->armor_frames;
    return (elapsed >= armor_start && elapsed < armor_end);
}

static void damage_player(Game *g, int dmg, int poise_dmg, int dir, int knock, int attacker_idx) {
    (void)poise_dmg;
    Fighter *p = &g->player;
    if (p->invuln > 0 || p->state == ST_DEAD) return;

    /* SK_GALE_SLIDE (evade_high=1): immune to ST_PUNCH1, ST_CHARGE, and projectiles; still hit by ST_SLAM */
    if (p->evade_high && attacker_idx >= 0 && attacker_idx < MAX_ENEMIES) {
        ActionState ast = g->enemies[attacker_idx].state;
        if (ast == ST_PUNCH1 || ast == ST_CHARGE) return;
    }

    /* Scale incoming enemy damage along the progression curve (gentler Area 0 -> lethal Area 3 & NG+). */
    {
        static const float AREA_DMG_MULT[NUM_AREAS] = { 0.72f, 0.92f, 1.12f, 1.30f };
        float ng_dmg = 1.0f + g->ng_plus * 0.25f;
        dmg = (int)(dmg * AREA_DMG_MULT[diff_area(g)] * ng_dmg);
        if (dmg < 1) dmg = 1;
    }

    /* Hyper-armor: Perseverance (40% dmg reduction) or skill/weapon armor (50% chip dmg) */
    if (p->poise_aura_timer > 0 || player_has_skill_armor(p) || player_has_attack_armor(g)) {
        int chip = (p->poise_aura_timer > 0) ? ((dmg * 60) / 100) : (dmg / 2);
        if (chip < 1) chip = 1;
        p->hp -= chip;
        if (p->hp <= 0 && g->art_collected[ART_ASHEN_HEART] && !g->ashen_used) {
            g->ashen_used = 1;
            p->hp = 1;
            p->invuln = 45;
            spawn_ftext(g, p->x - 14, p->y - 44, "ASHEN HEART!", SH_INK);
        }
        if (p->hp > 0) {
            p->armor_flash = 5;
            p->hurt_flash = 6;
            sound_play(SFX_HIT_CLANK);
            spawn_burst(g, p->x, p->y, p->z + 18, SH_PALE, 5);
            spawn_ftext(g, p->x - 14, p->y - 46, "ARMOR!", SH_PALE);
            return;
        }
        p->hurt_flash = 10;
        p->grab_target = -1;
        p->flip_visual = 0;
        p->evade_high = 0;
        p->wpn_in_flight = 0;
        g->combo_hits = 0;
        sound_play(SFX_HURT);
        g->hitstop = 6;
        g->shake = 5;
    } else {
        p->hp -= dmg;
        p->hurt_flash = 10;
        p->grab_target = -1;
        p->flip_visual = 0;
        p->evade_high = 0;
        p->wpn_in_flight = 0;
        g->combo_hits = 0;
        sound_play(SFX_HURT);
        g->hitstop = knock ? 6 : 4;
        g->shake = 5;

        /* Artifact: Ashen Heart survives 1 fatal blow per Shrine rest */
        if (p->hp <= 0 && g->art_collected[ART_ASHEN_HEART] && !g->ashen_used) {
            g->ashen_used = 1;
            p->hp = 1;
            p->invuln = 45;
            spawn_ftext(g, p->x - 14, p->y - 44, "ASHEN HEART!", SH_INK);
            return;
        }
    }

    if (p->hp <= 0) {
        if (g->test_arena) {
            /* In /test.html sandbox, auto-revive so combat testing is never interrupted */
            p->hp = p->max_hp;
            p->invuln = 60;
            p->state = ST_IDLE;
            spawn_ftext(g, p->x - 16, p->y - 44, "REVIVED!", SH_PALE);
            sound_play(SFX_SHRINE);
            return;
        }
        p->hp = 0;
        p->state = ST_DEAD;
        g->lantern_dropped_this_death = 0;
        /* DEATH PENALTY: Boss deaths NEVER drop Souls! Normal deaths leave a Soul Lantern. */
        if (!g->in_boss_fight && g->souls > 0) {
            g->lantern_active = 1;
            g->lantern_dropped_this_death = 1;
            g->lantern_area = g->area;
            g->lantern_x = p->x;
            g->lantern_y = p->y;
            g->lantern_souls = g->souls;
            g->souls = 0;
        }
        g->screen = GS_GAME_OVER;
        g->has_save = game_save(g);
    } else if (knock) {
        p->state = ST_KNOCKDOWN; p->state_timer = 32; p->invuln = 55;
        p->vx = dir * 2.2f; p->vz = 2.6f;
    } else {
        p->state = ST_HURT; p->state_timer = 12; p->invuln = 24;
        p->vx = dir * 0.8f;
    }
}

static void break_equipped_weapon(Game *g, float tip_x, float tip_y, int final_blast) {
    if (g->eq_wpn < 0 || g->eq_wpn >= g->bag_count) return;
    Fighter *p = &g->player;
    spawn_ftext(g, p->x - 14, p->y - 44, final_blast ? "3X BREAK!" : "WPN BROKE!", SH_INK);
    sound_play(SFX_WPN_BREAK);
    g->hitstop = 6;
    for (int i = 0; i < 7; i++) {
        float vx = ((int)(rng_next(g) % 100) - 50) * 0.06f;
        float vy = ((int)(rng_next(g) % 100) - 50) * 0.02f;
        float vz = 1.4f + (rng_next(g) % 100) * 0.02f;
        spawn_part(g, tip_x, tip_y, p->z + 16.0f, vx, vy, vz, (i & 1) ? SH_INK : SH_PALE, 18 + (i % 6), 2);
    }
    for (int k = g->eq_wpn; k + 1 < g->bag_count; k++) g->bag[k] = g->bag[k + 1];
    g->bag_count--;
    g->eq_wpn = (g->bag_count > 0) ? 0 : -1;
}

static void award_melee_chi(Fighter *p, WeaponClass wc, ActionState st) {
    if (st == ST_WEAPON_ART) return;
    int gain = 4;
    if (wc == WPN_NONE) gain = 5;
    else if (wc == WPN_CLAYMORE || wc == WPN_GREAT_AXE || wc == WPN_WAR_HAMMER) gain = (st == ST_KICK1) ? 6 : 5;
    else if (wc == WPN_LONGSWORD || wc == WPN_ODACHI || wc == WPN_TWINBLADE || wc == WPN_IRON_BO || wc == WPN_HALBERD || wc == WPN_SHIELD) gain = (st == ST_KICK1) ? 4 : 3;
    else if (wc == WPN_GOURD) gain = 0;
    else gain = (st == ST_KICK1) ? 5 : 4;
    if (gain > 0 && p->chi < p->max_chi) {
        p->chi += gain;
        if (p->chi > p->max_chi) p->chi = p->max_chi;
    }
}

static void start_weapon_attack(Game *g, WeaponClass wc, ActionState st_state) {
    Fighter *p = &g->player;
    const AttackStep *st = weapon_get_step(wc, st_state);
    uint8_t wmod = (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count) ? g->bag[g->eq_wpn].mod : MOD_NONE;
    int s = 0, a = 0, r = 0;
    weapon_effective_timings(st, wmod, &s, &a, &r);
    p->state = st_state;
    p->state_timer = s + a + r;
    p->hit_done = 0;
    p->swing_hit_mask = 0;
    p->atk_hit_seq = 0;
    p->flip_visual = 0;
    p->wpn_in_flight = 0;
}

static int player_melee_hit(Game *g, float reach, int dmg, int poise_dmg, int knock, uint8_t mod, int use_wpn) {
    Fighter *p = &g->player;
    int hit_any = 0;
    int final_blast = 0;
    WeaponClass wc = (use_wpn && g->eq_wpn >= 0 && g->eq_wpn < g->bag_count)
                     ? (WeaponClass)g->bag[g->eq_wpn].wclass : WPN_NONE;

    if (wc != WPN_NONE) {
        WeaponItem *w = &g->bag[g->eq_wpn];
        dmg += WPN_BASE_DMG[w->wclass] + w->tier * 2;
        if (mod == MOD_NONE && w->mod != MOD_NONE) mod = w->mod;
        if (w->mod == MOD_GIANT) reach *= 1.35f;
        if (w->dur == 1 && g->art_collected[ART_FRAGILE_MIGHT]) {
            dmg *= 3; knock = 1; final_blast = 1;
        }
    } else if (use_wpn && g->art_collected[ART_DEMON_CESTUS]) {
        dmg = (dmg * 140) / 100;
    }

    for (int i = 0; i < MAX_ENEMIES; i++) {
        Fighter *e = &g->enemies[i];
        if (!e->active || e->state == ST_DEAD || e->state == ST_KNOCKDOWN) continue;
        float dx = (e->x - p->x) * p->facing;
        float dy = fabsf(e->y - p->y);
        if (dx >= -10.0f && dx <= reach && dy <= 16.0f) {
            damage_enemy(g, i, dmg, poise_dmg, knock, p->facing, mod);
            hit_any = 1;
        }
    }

    if (hit_any && use_wpn && g->eq_wpn >= 0 && g->eq_wpn < g->bag_count && !g->test_arena) {
        WeaponItem *w = &g->bag[g->eq_wpn];
        if (w->dur > 0) w->dur--;
        if (w->dur == 0) {
            break_equipped_weapon(g, p->x + p->facing * 16.0f, p->y, final_blast);
        }
    }
    return hit_any;
}

/* Radial 360-degree melee hit helper */
static void player_radial_hit(Game *g, float rx, float ry, int dmg, int poise_dmg, int knock, uint8_t mod) {
    Fighter *p = &g->player;
    for (int i = 0; i < MAX_ENEMIES; i++) {
        Fighter *e = &g->enemies[i];
        if (!e->active || e->state == ST_DEAD || e->state == ST_KNOCKDOWN) continue;
        if (fabsf(e->x - p->x) <= rx && fabsf(e->y - p->y) <= ry) {
            int dir = (e->x >= p->x) ? 1 : -1;
            damage_enemy(g, i, dmg, poise_dmg, knock, dir, mod);
        }
    }
}

static void clamp_fighter_lock_14(const Game *g, Fighter *f) {
    float min_x = (g->lock_x >= 0) ? ((float)g->lock_x + 14.0f) : 14.0f;
    float max_x = (g->lock_x >= 0) ? ((float)(g->lock_x + SCREEN_W - 14)) : (float)(AREA_LEN - 14);
    if (f->x < min_x) f->x = min_x;
    if (f->x > max_x) f->x = max_x;
}

static int skill_key_duration(const SkillDef *def, const SkillItem *sk, int key_idx, int hit_landed) {
    const PoseKey *pk = &def->keys[key_idx];
    if (pk->duration == 0) return 0;
    uint8_t base_dur = ((pk->flags & PKEY_USE_HIT_DUR) && hit_landed) ? pk->alt_duration : pk->duration;
    int is_recovery = (key_idx == (int)def->key_count - 1);
    int is_startup = 0;
    int cutoff = (def->active_start > 0) ? (int)def->active_start : (int)def->armor_start;
    int cum = 0;
    for (int k = 0; k <= key_idx; k++) {
        cum += def->keys[k].duration;
    }
    if (cum < cutoff) is_startup = 1;
    if (sk->mod == MOD_SWIFT && (is_startup || is_recovery)) {
        int d = ((int)base_dur * 3) / 4;
        if (d < 2) d = 2;
        return d;
    }
    return (int)base_dur;
}

static int skill_hit_sweep(Game *g, const SkillDef *def, const SkillItem *sk,
                           int is_radial, int ground_only, int dmg, int poise,
                           int knock, int hitstop, int shake, uint16_t *out_new_mask) {
    Fighter *p = &g->player;
    float rmult = (sk->mod == MOD_GIANT) ? 1.35f : 1.0f;
    float reach = (float)def->reach_x * rmult;
    float depth = (float)def->depth_y;
    uint8_t eff_mod = (sk->mod == MOD_CURSED) ? MOD_NONE : sk->mod;
    int hit_cnt = 0;
    uint16_t new_mask = 0;

    for (int i = 0; i < MAX_ENEMIES; i++) {
        Fighter *e = &g->enemies[i];
        if (!e->active || e->state == ST_DEAD) continue;
        if (p->swing_hit_mask & (1u << i)) continue;
        if (e->state == ST_KNOCKDOWN && (e->z <= 4.0f || e->juggle_count >= 2)) continue;
        if (ground_only && e->z > 4.0f) continue;

        float dy = fabsf(e->y - p->y);
        if (dy > depth) continue;
        if (is_radial) {
            if (fabsf(e->x - p->x) > reach) continue;
        } else {
            float dx = (e->x - p->x) * p->facing;
            if (dx < -10.0f || dx > reach) continue;
        }

        int dir = is_radial ? ((e->x >= p->x) ? 1 : -1) : p->facing;
        p->swing_hit_mask |= (uint16_t)(1u << i);
        new_mask |= (uint16_t)(1u << i);
        damage_enemy(g, i, dmg, poise, knock, dir, eff_mod);

        if (e->active && e->state != ST_DEAD) {
            if (def->hit_weight == HIT_WEIGHT_LIGHT && !e->is_boss && !e->elite && e->state == ST_HURT) {
                e->state_timer = 18;
                e->vx = 0.0f;
            } else if (def->hit_weight == HIT_WEIGHT_HEAVY && e->state == ST_HURT) {
                e->hurt_pose = 2;
            } else if (def->hit_weight == HIT_WEIGHT_LAUNCH && e->state == ST_KNOCKDOWN && e->juggle_count == 0) {
                e->vz = 4.2f;
                e->vx = dir * 0.8f;
            }
        }

        if (hitstop > 0) {
            g->hitstop = hitstop;
            e->hitstop_shake = (uint8_t)(hitstop + 2);
        }
        if (shake > 0 && g->shake < shake) g->shake = shake;
        hit_cnt++;
    }
    if (out_new_mask) *out_new_mask = new_mask;
    return hit_cnt;
}

static void launch_skill(Game *g, SkillItem sk) {
    Fighter *p = &g->player;
    if (sk.id == SK_NONE || sk.id >= SK_COUNT) return;
    const SkillDef *def = &SKILL_DEFS[sk.id];

    int cost = (int)def->chi_cost;
    if (sk.mod == MOD_CURSED) cost += 8;
    if (sk.level >= 3) {
        cost -= 4;
        if (cost < 14) cost = 14;
    }
    if (p->chi < cost) {
        spawn_ftext(g, p->x - 12, p->y - 42, "LOW CHI!", SH_INK);
        return;
    }

    p->chi -= cost;
    p->active_skill = sk;
    p->state = ST_SKILL;
    p->state_timer = 0;
    p->hit_done = 0;
    p->swing_hit_mask = 0;
    p->flip_visual = 0;
    p->sk_key_idx = 0;
    p->sk_key_timer = 0;
    p->sk_elapsed = 0;
    p->sk_hit_landed = 0;
    p->sk_hit_closed = 0;
    p->sk_landed = 0;
    p->sk_land_timer = 0;
    p->evade_high = 0;

    int orig_startup = 0, swift_startup = 0, cum = 0;
    int cutoff = (def->active_start > 0) ? (int)def->active_start : (int)def->armor_start;
    for (int k = 0; k < (int)def->key_count; k++) {
        uint8_t d = def->keys[k].duration;
        if (d == 0 || cum + d >= cutoff) break;
        orig_startup += d;
        if (sk.mod == MOD_SWIFT) {
            int sd = ((int)d * 3) / 4;
            if (sd < 2) sd = 2;
            swift_startup += sd;
        } else {
            swift_startup += d;
        }
        cum += d;
    }
    int startup_delta = orig_startup - swift_startup;

    p->sk_active_start = (def->active_start > 0)
        ? (uint8_t)((def->active_start > startup_delta) ? (def->active_start - startup_delta) : 1)
        : 0;
    p->sk_active_end = (def->active_start > 0)
        ? (uint8_t)((def->active_end > startup_delta) ? (def->active_end - startup_delta) : 1)
        : def->active_end;
    p->sk_armor_start = (def->armor_start > 0)
        ? (uint8_t)((def->armor_start > startup_delta) ? (def->armor_start - startup_delta) : 1)
        : 0;
    p->sk_invuln_start = (def->invuln_start > 1 && def->invuln_start > startup_delta)
        ? (uint8_t)(def->invuln_start - startup_delta)
        : def->invuln_start;

    sound_play(SFX_SKILL);
    spawn_ftext(g, p->x - 18, p->y - 46, SKILL_NAMES[sk.id], SH_INK);
}

static void update_player(Game *g, uint16_t inp, uint16_t prev) {
    Fighter *p = &g->player;
    uint16_t tap = (uint16_t)(inp & ~prev);
    input_record_frame(inp, prev);

    if (p->invuln > 0) p->invuln--;
    if (p->hurt_flash > 0) p->hurt_flash--;
    if (p->armor_flash > 0) p->armor_flash--;
    if (p->wpn_swap_timer > 0) p->wpn_swap_timer--;
    if (p->poise_aura_timer > 0) p->poise_aura_timer--;
    if (p->combo_window > 0) p->combo_window--;
    if (p->state_timer > 0) p->state_timer--;

    /* Slow Passive Chi Regen (1 Chi / 20f, slightly faster with SPI & ART_CHI_VESSEL) */
    int chi_interval = 20 - (g->attr_spi / 2) - (g->art_collected[ART_CHI_VESSEL] ? 5 : 0);
    if (chi_interval < 8) chi_interval = 8;
    if ((g->frame % chi_interval) == 0 && p->chi < p->max_chi) {
        p->chi += 1;
        if (p->chi > p->max_chi) p->chi = p->max_chi;
    }
    if ((g->frame % 4) == 0 && p->poise < p->max_poise) {
        p->poise += 1 + (g->art_collected[ART_IRON_LOTUS] ? 1 : 0);
        if (p->poise > p->max_poise) p->poise = p->max_poise;
    }

    /* Chakram L2 Orbiting Rings active update: deflects enemy projectiles + slices nearby enemies */
    if (p->orbit_rings_timer > 0) {
        p->orbit_rings_timer--;
        for (int pi = 0; pi < MAX_PROJS; pi++) {
            Projectile *pr = &g->projs[pi];
            if (!pr->active || pr->owner_player) continue;
            if (fabsf(pr->x - p->x) <= 40.0f && fabsf(pr->y - p->y) <= 20.0f) {
                spawn_burst(g, pr->x, pr->y, pr->z, SH_PALE, 6);
                spawn_ftext(g, pr->x - 10, pr->y - 28, "DEFLECT!", SH_PALE);
                pr->active = 0;
            }
        }
        if ((p->orbit_rings_timer % 15) == 0) {
            int rdmg = ((9 + g->attr_str * 3 + WPN_BASE_DMG[WPN_CHAKRAM]) * 65) / 100;
            player_radial_hit(g, 40.0f, 20.0f, rdmg, 16, 0, MOD_NONE);
        }
    }

    /* Safety clear for Chakram wpn_in_flight if no boomerang is active outside throw recovery */
    if (p->wpn_in_flight) {
        WeaponClass cur_wc = (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count)
                             ? (WeaponClass)g->bag[g->eq_wpn].wclass : WPN_NONE;
        if (cur_wc == WPN_CHAKRAM && p->state != ST_KICK1 && p->state != ST_AIR_ATK) {
            int has_boom = 0;
            for (int pi = 0; pi < MAX_PROJS; pi++) {
                if (g->projs[pi].active && g->projs[pi].owner_player && g->projs[pi].kind == 4) {
                    has_boom = 1; break;
                }
            }
            if (!has_boom) p->wpn_in_flight = 0;
        }
    }

    /* Cycle weapon bag with Q/E (in weapon test arena, cycle ALL WPN_CLASS_COUNT weapons dynamically) */
    if (g->test_arena == 2 && ((tap & IN_WPN_NEXT) || (tap & IN_WPN_PREV))) {
        int cur = (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count) ? (int)g->bag[g->eq_wpn].wclass : 0;
        int next = (tap & IN_WPN_NEXT)
                   ? (cur + 1) % WPN_CLASS_COUNT
                   : (cur - 1 + WPN_CLASS_COUNT) % WPN_CLASS_COUNT;
        game_test_set_weapon(g, next);
    } else if ((tap & IN_WPN_NEXT) && g->bag_count > 0) {
        g->eq_wpn = (g->eq_wpn + 1 >= g->bag_count) ? -1 : (g->eq_wpn + 1);
        p->wpn_swap_timer = 26;
        sound_play(SFX_PICKUP);
        if (g->eq_wpn >= 0) {
            char sb[22];
            if (g->bag[g->eq_wpn].mod != MOD_NONE)
                snprintf(sb, sizeof(sb), "%s %s", MOD_NAMES[g->bag[g->eq_wpn].mod], WPN_NAMES[g->bag[g->eq_wpn].wclass]);
            else
                snprintf(sb, sizeof(sb), "%s", WPN_NAMES[g->bag[g->eq_wpn].wclass]);
            spawn_ftext(g, p->x - 14, p->y - 46, sb, SH_PALE);
        } else {
            spawn_ftext(g, p->x - 10, p->y - 46, "FISTS", SH_PALE);
        }
    } else if ((tap & IN_WPN_PREV) && g->bag_count > 0) {
        g->eq_wpn = (g->eq_wpn < 0) ? (g->bag_count - 1) : (g->eq_wpn - 1);
        p->wpn_swap_timer = 26;
        sound_play(SFX_PICKUP);
        if (g->eq_wpn >= 0) {
            char sb[22];
            if (g->bag[g->eq_wpn].mod != MOD_NONE)
                snprintf(sb, sizeof(sb), "%s %s", MOD_NAMES[g->bag[g->eq_wpn].mod], WPN_NAMES[g->bag[g->eq_wpn].wclass]);
            else
                snprintf(sb, sizeof(sb), "%s", WPN_NAMES[g->bag[g->eq_wpn].wclass]);
            spawn_ftext(g, p->x - 14, p->y - 46, sb, SH_PALE);
        } else {
            spawn_ftext(g, p->x - 10, p->y - 46, "FISTS", SH_PALE);
        }
    }

    /* Auto-discover Soul Shrines (including pre-boss Shrine 1) when walking past them! */
    if (!g->in_boss_fight) {
        for (int s = 0; s < SHRIN_PER_AREA; s++) {
            if (!g->shrine_found[g->area][s] && fabsf(p->x - g->shrine_x[s]) < 42.0f) {
                g->shrine_found[g->area][s] = 1;
                g->last_shrine_area = g->area;
                g->last_shrine_idx = s;
                g->has_save = game_save(g);
                show_banner(g, "SHRINE DISCOVERED!");
                sound_play(SFX_SHRINE);
            }
        }
    }

    /* Reclaim Soul Lantern on walk-over! */
    if (g->lantern_active && g->lantern_area == g->area &&
        fabsf(p->x - g->lantern_x) < 18.0f && fabsf(p->y - g->lantern_y) < 16.0f) {
        g->souls += g->lantern_souls;
        g->lantern_active = 0;
        show_banner(g, "SOULS RECLAIMED!");
        sound_play(SFX_SHRINE);
    }

    /* Jump / Gravity */
    if (p->z > 0.0f || p->vz != 0.0f) {
        p->z += p->vz; p->vz -= 0.30f; p->x += p->vx;
        if (p->z <= 0.0f) {
            p->z = 0.0f; p->vz = 0.0f; p->vx = 0.0f;
            if (p->state == ST_JUMP || p->state == ST_AIR_ATK || p->state == ST_AIR_KICK) {
                p->state = ST_IDLE;
                p->flip_visual = 0;
            }
        }
    }

    if (p->state == ST_HURT || p->state == ST_KNOCKDOWN || p->state == ST_STUNNED) {
        p->x += p->vx; p->vx *= 0.85f;
        if (p->state_timer <= 0 && p->z <= 0.0f) p->state = ST_IDLE;
        goto clamp_p;
    }

    /* Active Motion Skill execution (12 skills driven by SKILL_DEFS[] + PoseKey[5] timelines) */
    if (p->state == ST_SKILL) {
        SkillItem sk = p->active_skill;
        if (sk.id == SK_NONE || sk.id >= SK_COUNT) {
            p->state = ST_IDLE; p->flip_visual = 0; p->evade_high = 0;
            goto clamp_p;
        }
        const SkillDef *def = &SKILL_DEFS[sk.id];
        if (p->sk_key_idx < def->key_count) {
            const PoseKey *curk = &def->keys[p->sk_key_idx];
            if (curk->duration == 0) {
                if ((p->z <= 0.0f && p->vz <= 0.0f) || p->sk_key_timer >= 60) {
                    p->sk_landed = 1;
                    p->sk_land_timer = 0;
                    p->sk_key_idx++;
                    p->sk_key_timer = 0;
                }
            } else {
                int kdur = skill_key_duration(def, &sk, p->sk_key_idx, p->sk_hit_landed);
                if (p->sk_key_timer >= kdur) {
                    p->sk_key_idx++;
                    p->sk_key_timer = 0;
                }
            }
        }
        if (p->sk_key_idx >= def->key_count) {
            p->state = ST_IDLE; p->flip_visual = 0; p->evade_high = 0;
            goto clamp_p;
        }

        /* Level 3 +2f cancel advantage on hit (allows non-skill actions out of recovery tail) */
        if (p->sk_key_idx == def->key_count - 1 && sk.level >= 3 && p->sk_hit_landed) {
            int kdur = skill_key_duration(def, &sk, p->sk_key_idx, p->sk_hit_landed);
            if (kdur - (int)p->sk_key_timer <= 2 &&
                ((inp & (IN_LEFT | IN_RIGHT | IN_UP | IN_DOWN)) || (tap & (IN_JMP | IN_PUNCH | IN_KICK)))) {
                p->state = ST_IDLE; p->flip_visual = 0; p->evade_high = 0;
                if (tap & IN_JMP) {
                    p->state = ST_JUMP;
                    p->vz = 4.6f + g->attr_agi * 0.08f;
                    p->vx = (inp & IN_RIGHT) ? 1.45f : ((inp & IN_LEFT) ? -1.45f : 0.0f);
                } else if (tap & IN_PUNCH) {
                    WeaponClass cur_wc = (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count)
                                         ? (WeaponClass)g->bag[g->eq_wpn].wclass : WPN_NONE;
                    p->combo_step = 0; p->kick_step = 1; p->combo_window = 28;
                    start_weapon_attack(g, cur_wc, ST_PUNCH1);
                    sound_play((SfxId)WEAPON_DEFS[cur_wc].r1_steps[0].sfx_swing);
                } else if (tap & IN_KICK) {
                    WeaponClass cur_wc = (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count)
                                         ? (WeaponClass)g->bag[g->eq_wpn].wclass : WPN_NONE;
                    p->kick_step = 0; p->combo_step = 2; p->combo_window = 30;
                    start_weapon_attack(g, cur_wc, ST_KICK1);
                    sound_play((SfxId)WEAPON_DEFS[cur_wc].r2_step.sfx_swing);
                }
                goto clamp_p;
            }
        }

        p->sk_elapsed++;
        if (p->sk_invuln_start > 0 && p->sk_elapsed == p->sk_invuln_start && def->invuln_frames > 0) {
            p->invuln = def->invuln_frames;
        }

        const PoseKey *key = &def->keys[p->sk_key_idx];
        p->flip_visual = (key->flags & PKEY_FLIP_4F) ? (uint8_t)((p->sk_key_timer / 4) & 1) : 0;
        p->evade_high = (def->evade_high && !p->sk_hit_closed &&
                         p->sk_elapsed >= p->sk_active_start && p->sk_elapsed <= p->sk_active_end) ? 1 : 0;

        int tick_frame = 0;
        if (def->hit_interval > 0 && !p->sk_hit_closed &&
            p->sk_elapsed >= p->sk_active_start && p->sk_elapsed <= p->sk_active_end) {
            if (((p->sk_elapsed - p->sk_active_start) % def->hit_interval) == 0) {
                p->swing_hit_mask = 0;
                tick_frame = 1;
            }
        }

        int active_now = 0;
        if (!p->sk_hit_closed) {
            if (def->active_start == 0) {
                active_now = (p->sk_landed && p->sk_land_timer < p->sk_active_end);
            } else {
                active_now = (p->sk_elapsed >= p->sk_active_start && p->sk_elapsed <= p->sk_active_end);
            }
        }

        int base_pwr = 20 + g->attr_spi * 3;
        int lvl_pct = (sk.level <= 1) ? 100 : (sk.level == 2 ? 115 : 130);
        int sdmg = (base_pwr * (int)def->dmg_pct * lvl_pct) / 10000;
        if (sk.mod == MOD_CURSED) sdmg = (sdmg * 135) / 100;
        if (sdmg < 1) sdmg = 1;
        int spoise = ((int)def->poise_dmg * lvl_pct) / 100;
        if (spoise < 1) spoise = 1;
        float rmult = (sk.mod == MOD_GIANT) ? 1.35f : 1.0f;
        int advanced = 0;

        switch ((SkillBehavior)def->behavior) {
            case SK_BEH_PHASE_DASH:
                if (p->sk_key_idx == 1) {
                    float old_x = p->x;
                    p->x += p->facing * 5.5f;
                    clamp_fighter_lock_14(g, p);
                    for (int i = 0; i < MAX_ENEMIES; i++) {
                        Fighter *e = &g->enemies[i];
                        if (!e->active || e->state == ST_DEAD) continue;
                        if (fabsf(e->y - p->y) <= 24.0f &&
                            (e->x - old_x) * p->facing >= -4.0f &&
                            (p->x - e->x) * p->facing > 0.0f) {
                            p->hit_done |= 1;
                        }
                    }
                    if ((p->sk_key_timer & 1) == 0) {
                        spawn_part(g, old_x, p->y, p->z + 14.0f, -p->facing * 0.4f, 0.0f, 0.1f, SH_TEAL, 8, 3);
                    }
                }
                if (p->sk_elapsed == p->sk_active_start) {
                    sound_play((SfxId)def->sfx_exec);
                    if (p->hit_done & 1) {
                        p->facing *= -1;
                        p->hit_done |= 2;
                    }
                }
                if (active_now) {
                    if (skill_hit_sweep(g, def, &sk, 0, 0, sdmg, spoise, 0, def->hitstop, def->shake, NULL) > 0) {
                        p->sk_hit_landed = 1;
                    }
                }
                if (p->sk_elapsed == p->sk_active_end && p->sk_hit_landed && !(p->hit_done & 2)) {
                    p->facing *= -1;
                    p->hit_done |= 2;
                }
                break;

            case SK_BEH_ARMOR_CHECK:
                if (p->sk_key_idx == 1 && !p->sk_hit_closed) {
                    p->x += p->facing * 3.2f;
                }
                if (p->sk_elapsed == p->sk_active_start) sound_play(SFX_KICK);
                if (active_now) {
                    uint16_t hitm = 0;
                    if (skill_hit_sweep(g, def, &sk, 0, 0, sdmg, spoise, 0, def->hitstop, def->shake, &hitm) > 0) {
                        p->sk_hit_landed = 1;
                        p->vx = 0.0f;
                        for (int i = 0; i < MAX_ENEMIES; i++) {
                            if (!(hitm & (1u << i))) continue;
                            Fighter *e = &g->enemies[i];
                            if (e->active && e->state != ST_DEAD) {
                                e->x += p->facing * 12.0f;
                                e->vx = p->facing * 2.0f;
                                clamp_fighter_lock_14(g, e);
                            }
                        }
                        sound_play((SfxId)def->sfx_exec);
                        spawn_burst(g, p->x + p->facing * 14, p->y, 16, SH_PALE, 10);
                        if (key->flags & PKEY_ADVANCE_ON_HIT) {
                            p->sk_hit_closed = 1;
                            p->sk_key_idx++;
                            p->sk_key_timer = 0;
                            advanced = 1;
                        }
                    }
                }
                break;

            case SK_BEH_RISING_LAUNCH:
                if (p->sk_elapsed == p->sk_active_start) {
                    p->vx = p->facing * 1.1f;
                    p->vz = 5.1f;
                    sound_play((SfxId)def->sfx_exec);
                }
                if (active_now) {
                    if (skill_hit_sweep(g, def, &sk, 0, 0, sdmg, spoise, 1, def->hitstop, def->shake, NULL) > 0) {
                        p->sk_hit_landed = 1;
                    }
                }
                break;

            case SK_BEH_STEEP_DROP:
                if (p->sk_key_idx == 1 && p->sk_key_timer == 0) {
                    p->vx = p->facing * 0.8f;
                    p->vz = 5.4f;
                } else if (p->sk_key_idx == 2 && p->sk_key_timer == 0) {
                    p->vx = 0.0f;
                    p->vz = -6.5f;
                }
                if (active_now) {
                    if (p->sk_land_timer == 0) {
                        g->shake = def->shake;
                        sound_play((SfxId)def->sfx_exec);
                        spawn_burst(g, p->x, p->y, 4, SH_INK, 14);
                        spawn_ftext(g, p->x - 16, p->y - 44, "METEOR!", SH_PALE);
                    }
                    if (skill_hit_sweep(g, def, &sk, 1, 0, sdmg, spoise, 1, def->hitstop, def->shake, NULL) > 0) {
                        p->sk_hit_landed = 1;
                    }
                    p->sk_land_timer++;
                }
                break;

            case SK_BEH_PROJECTILE:
                if (p->sk_elapsed == p->sk_active_start) {
                    p->x -= p->facing * 0.4f;
                    uint8_t eff_mod = (sk.mod == MOD_CURSED) ? MOD_NONE : sk.mod;
                    spawn_proj(g, 1, 0, eff_mod, p->x + p->facing * 12.0f, p->y, 12.0f, p->facing * 4.6f, sdmg, spoise);
                    for (int pi = MAX_PROJS - 1; pi >= 0; pi--) {
                        if (g->projs[pi].active && g->projs[pi].owner_player && g->projs[pi].kind == 0 && g->projs[pi].life == 48) {
                            g->projs[pi].life = 36;
                            break;
                        }
                    }
                    sound_play((SfxId)def->sfx_exec);
                }
                break;

            case SK_BEH_SHOCK_CONE:
                if (p->sk_elapsed == p->sk_active_start) {
                    p->x += p->facing * 0.6f;
                    sound_play((SfxId)def->sfx_exec);
                    spawn_burst(g, p->x + p->facing * 16, p->y, 14, SH_PALE, 12);
                    spawn_ftext(g, p->x - 14, p->y - 44, "SHATTER!", SH_PALE);
                }
                if (active_now) {
                    float cone_x = (float)def->reach_x * rmult;
                    float cone_y = (float)def->depth_y;
                    for (int pi = 0; pi < MAX_PROJS; pi++) {
                        Projectile *pr = &g->projs[pi];
                        if (!pr->active || pr->owner_player) continue;
                        float pdx = (pr->x - p->x) * p->facing;
                        if (pdx >= -8.0f && pdx <= cone_x && fabsf(pr->y - p->y) <= cone_y) {
                            spawn_burst(g, pr->x, pr->y, pr->z, SH_PALE, 8);
                            spawn_ftext(g, pr->x - 10, pr->y - 28, "BREAK!", SH_PALE);
                            pr->active = 0;
                        }
                    }
                    uint16_t hitm = 0;
                    if (skill_hit_sweep(g, def, &sk, 0, 0, sdmg, spoise, 0, def->hitstop, def->shake, &hitm) > 0) {
                        p->sk_hit_landed = 1;
                        for (int i = 0; i < MAX_ENEMIES; i++) {
                            if (!(hitm & (1u << i))) continue;
                            Fighter *e = &g->enemies[i];
                            if (e->active && e->state != ST_DEAD) {
                                e->x += p->facing * 14.0f;
                                e->vx = p->facing * 2.0f;
                                e->hurt_pose = 2;
                                clamp_fighter_lock_14(g, e);
                            }
                        }
                    }
                }
                break;

            case SK_BEH_LOW_SLIDE:
                if (p->sk_elapsed == p->sk_active_start) sound_play((SfxId)def->sfx_exec);
                if (active_now) {
                    float span = (float)(p->sk_active_end - p->sk_active_start);
                    float t = (span > 0.0f) ? ((float)(p->sk_elapsed - p->sk_active_start) / span) : 0.0f;
                    p->x += p->facing * (4.4f - 3.0f * t);
                    if (skill_hit_sweep(g, def, &sk, 0, 0, sdmg, spoise, 1, def->hitstop, def->shake, NULL) > 0) {
                        p->sk_hit_landed = 1;
                    }
                }
                break;

            case SK_BEH_VAULT_KICK:
                if (p->sk_elapsed == p->sk_active_start) {
                    p->vx = p->facing * 2.6f;
                    p->vz = 1.8f;
                    sound_play((SfxId)def->sfx_exec);
                }
                if (active_now) {
                    uint16_t hitm = 0;
                    if (skill_hit_sweep(g, def, &sk, 0, 0, sdmg, spoise, 0, def->hitstop, def->shake, &hitm) > 0) {
                        p->sk_hit_landed = 1;
                        p->invuln = def->invuln_frames;
                        p->vx = -p->facing * 3.5f;
                        p->vz = 2.8f;
                        for (int i = 0; i < MAX_ENEMIES; i++) {
                            if (!(hitm & (1u << i))) continue;
                            Fighter *e = &g->enemies[i];
                            if (e->active && e->state != ST_DEAD) {
                                e->x += p->facing * 8.0f;
                                clamp_fighter_lock_14(g, e);
                            }
                        }
                        clamp_fighter_lock_14(g, p);
                        spawn_burst(g, p->x + p->facing * 12, p->y, p->z + 12, SH_PALE, 6);
                        if (key->flags & PKEY_ADVANCE_ON_HIT) {
                            p->sk_hit_closed = 1;
                            p->sk_key_idx++;
                            p->sk_key_timer = 0;
                            advanced = 1;
                        }
                    }
                }
                if (p->sk_key_idx == 2) clamp_fighter_lock_14(g, p);
                break;

            case SK_BEH_OVERHEAD_BREAK:
                if (p->sk_elapsed == 1) {
                    p->vx = p->facing * 1.4f;
                    p->vz = 2.4f;
                }
                if (p->sk_elapsed == p->sk_active_start) {
                    p->z = 0.0f; p->vz = 0.0f; p->vx = 0.0f;
                    sound_play((SfxId)def->sfx_exec);
                    spawn_burst(g, p->x + p->facing * 18, p->y, 2, SH_PALE, 10);
                }
                if (active_now) {
                    if (skill_hit_sweep(g, def, &sk, 0, 0, sdmg, spoise, 0, def->hitstop, def->shake, NULL) > 0) {
                        p->sk_hit_landed = 1;
                    }
                }
                break;

            case SK_BEH_SPIN_RISE:
                if (p->sk_key_idx == 1 && p->sk_key_timer == 0) {
                    p->vz = 4.6f;
                    p->vx = 0.0f;
                }
                if (p->sk_key_idx == 1) {
                    if (inp & IN_RIGHT) p->x += 0.7f;
                    else if (inp & IN_LEFT) p->x -= 0.7f;
                    if (inp & IN_DOWN) p->y += 0.35f;
                    else if (inp & IN_UP) p->y -= 0.35f;
                }
                if (active_now) {
                    int tick = (def->hit_interval > 0) ? ((p->sk_elapsed - p->sk_active_start) / def->hit_interval) : 0;
                    if (tick_frame) sound_play((SfxId)def->sfx_exec);
                    int is_fin = (tick >= 2);
                    uint16_t hitm = 0;
                    if (skill_hit_sweep(g, def, &sk, 1, 0, sdmg, spoise, is_fin ? 1 : 0,
                                        is_fin ? 6 : def->hitstop, is_fin ? 6 : def->shake, &hitm) > 0) {
                        p->sk_hit_landed = 1;
                        if (!is_fin) {
                            for (int i = 0; i < MAX_ENEMIES; i++) {
                                if (!(hitm & (1u << i))) continue;
                                Fighter *e = &g->enemies[i];
                                if (e->active && e->state == ST_HURT) {
                                    e->vx = ((p->x >= e->x) ? 1.0f : -1.0f) * 0.25f;
                                }
                            }
                        }
                    }
                }
                break;

            case SK_BEH_RADIAL_SWEEP:
                if (p->sk_elapsed == p->sk_active_start) {
                    sound_play((SfxId)def->sfx_exec);
                    spawn_burst(g, p->x, p->y, 2, SH_PALE, 12);
                }
                if (active_now) {
                    if (skill_hit_sweep(g, def, &sk, 1, 0, sdmg, spoise, 1, def->hitstop, def->shake, NULL) > 0) {
                        p->sk_hit_landed = 1;
                    }
                }
                break;

            case SK_BEH_SEISMIC_RING:
                if (p->sk_elapsed == p->sk_active_start) {
                    sound_play((SfxId)def->sfx_exec);
                    g->shake = def->shake;
                    spawn_burst(g, p->x, p->y, 2, SH_INK, 14);
                }
                if (active_now) {
                    if (skill_hit_sweep(g, def, &sk, 1, 1, sdmg, spoise, 1, def->hitstop, def->shake, NULL) > 0) {
                        p->sk_hit_landed = 1;
                    }
                }
                break;
        }

        if (advanced) p->sk_key_timer = 1;
        else p->sk_key_timer++;
        goto clamp_p;
    }

    /* Clinch / Grab: 2 knees + directional bowling-pin throw, or K/L to escape! */
    if (p->state == ST_GRAB) {
        int gi = p->grab_target;
        if (gi < 0 || gi >= MAX_ENEMIES || !g->enemies[gi].active || g->enemies[gi].state == ST_DEAD || p->state_timer <= 0) {
            p->grab_target = -1; p->state = ST_IDLE; goto clamp_p;
        }
        if (tap & IN_JMP) {
            p->grab_target = -1; p->state = ST_JUMP;
            p->vz = 4.6f; p->vx = -p->facing * 2.2f; p->invuln = 12;
            goto clamp_p;
        }
        Fighter *ge = &g->enemies[gi];
        ge->x = p->x + p->facing * 14.0f; ge->y = p->y; ge->facing = -p->facing;
        ge->state = ST_HURT; ge->state_timer = 12;
        if (tap & (IN_PUNCH | IN_KICK)) {
            if (p->grab_knees >= 2 || (inp & (IN_LEFT | IN_RIGHT))) {
                int tdir = (inp & IN_LEFT) ? -1 : ((inp & IN_RIGHT) ? 1 : p->facing);
                p->facing = tdir;
                damage_enemy(g, gi, 22 + g->attr_str * 3, 40, 1, tdir, MOD_NONE);
                if (ge->active && (ge->state == ST_KNOCKDOWN || ge->state == ST_DEAD)) {
                    ge->vx = tdir * 5.8f; ge->vz = 3.2f; ge->thrown = 1;
                }
                if (g->art_collected[ART_BLOOD_JADE]) {
                    p->hp += (p->max_hp * 15) / 100;
                    if (p->hp > p->max_hp) p->hp = p->max_hp;
                }
                spawn_ftext(g, p->x - 10, p->y - 44, "THROW!", SH_INK);
                p->grab_target = -1; p->state = ST_PUNCH3; p->state_timer = 10; p->hit_done = 1;
            } else {
                p->grab_knees++; p->state_timer = 65;
                damage_enemy(g, gi, 11 + g->attr_str * 2, 12, 0, p->facing, MOD_NONE);
                spawn_ftext(g, p->x - 8, p->y - 42, "KNEE!", SH_INK);
                if (!ge->active || ge->state == ST_DEAD) { p->grab_target = -1; p->state = ST_IDLE; }
            }
        }
        goto clamp_p;
    }

    /* Unified Data-Driven Weapon & Martial Arts Attack Execution:
     * - J (R1): ST_PUNCH1..4 -> r1_steps[0..combo_len-1]
     * - K (R2): ST_KICK1     -> r2_step (or POSE_KICK for Fists)
     * - I (L2): ST_WEAPON_ART-> l2_art (45..65 Chi)
     * - L+J:    ST_AIR_ATK   -> air_step */
    {
        WeaponClass wc = (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count)
                         ? (WeaponClass)g->bag[g->eq_wpn].wclass : WPN_NONE;
        const AttackStep *st = weapon_get_step(wc, p->state);
        if (st && (p->state == ST_PUNCH1 || p->state == ST_PUNCH2 || p->state == ST_PUNCH3 ||
                   p->state == ST_PUNCH4 || p->state == ST_KICK1 || p->state == ST_WEAPON_ART ||
                   p->state == ST_AIR_ATK)) {
            uint8_t wmod = (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count) ? g->bag[g->eq_wpn].mod : MOD_NONE;
            int s = 0, a = 0, r = 0;
            weapon_effective_timings(st, wmod, &s, &a, &r);
            int total = s + a + r;
            int elapsed = total - p->state_timer;
            if (elapsed < 0) elapsed = 0;

            /* Startup bespoke behaviors */
            if (st->behavior == WBEH_GUARD_PIERCE_BACKSTEP && elapsed < s) {
                p->x -= p->facing * 0.9f;
            } else if (st->behavior == WBEH_DRAGON_SEVER && elapsed == 1) {
                p->vz = 3.2f; p->vx = p->facing * 1.0f;
            } else if (st->behavior == WBEH_LIONS_CLAW && elapsed == 1) {
                p->vz = 4.0f; p->vx = p->facing * 1.5f;
            } else if (st->behavior == WBEH_VAULT_SLAM && elapsed == 1) {
                p->vz = 5.0f; p->vx = p->facing * 3.2f;
            } else if (st->behavior == WBEH_WARCRY_ROAR && elapsed == 4) {
                sound_play(SFX_BOSS);
                g->shake = 4;
                spawn_burst(g, p->x, p->y, 16, SH_PALE, 10);
                spawn_ftext(g, p->x - 14, p->y - 46, "WARCRY!", SH_PALE);
                player_radial_hit(g, 54.0f, 22.0f, 4, 22, 0, MOD_NONE);
            } else if (st->behavior == WBEH_UNSHEATHE && elapsed == (s > 2 ? s - 2 : 1)) {
                spawn_burst(g, p->x - p->facing * 6, p->y, 16, SH_PALE, 4);
            }

            /* Forward lunge during late startup -> active */
            if (st->behavior == WBEH_SHIELD_CRASH && elapsed >= s && elapsed < s + a) {
                p->x += p->facing * 4.8f;
            } else if (st->lunge_vx != 0 && elapsed >= s - 1 && elapsed < s + a) {
                float mult = (st->behavior == WBEH_GUARD_PIERCE_BACKSTEP) ? 0.45f : 0.25f;
                p->x += p->facing * ((float)st->lunge_vx * mult);
            }

            /* Active window: multi-hit sweeps, projectiles, and bespoke weapon arts */
            if (elapsed >= s && elapsed < s + a) {
                int mh = (st->multi_hits > 0) ? (int)st->multi_hits : 1;
                int sub = ((elapsed - s) * mh) / (a > 0 ? a : 1);
                if (sub >= mh) sub = mh - 1;
                if ((uint8_t)(sub + 1) > p->atk_hit_seq) {
                    p->atk_hit_seq = (uint8_t)(sub + 1);
                    p->swing_hit_mask = 0;
                    sound_play((SfxId)st->sfx_swing);
                }

                WeaponItem *ow = (wc != WPN_NONE && g->eq_wpn >= 0 && g->eq_wpn < g->bag_count)
                                 ? &g->bag[g->eq_wpn] : NULL;
                int base_d = (wc == WPN_NONE)
                    ? (((9 + g->attr_str * 3) * (g->art_collected[ART_DEMON_CESTUS] ? 140 : 100)) / 100)
                    : (9 + g->attr_str * 3 + WPN_BASE_DMG[wc] + (ow ? ow->tier * 2 : 0));
                int step_dmg = (base_d * (int)st->dmg_pct) / 100;
                if (st->behavior == WBEH_PHANTOM_GLAIVE) {
                    step_dmg = (base_d * (sub == 0 ? 95 : 135)) / 100;
                }
                int final_blast = (ow && ow->dur == 1 && g->art_collected[ART_FRAGILE_MIGHT]);
                if (final_blast) step_dmg *= 3;

                if (elapsed == s && st->behavior == WBEH_PERSEVERANCE) {
                    p->poise_aura_timer = 90;
                    g->shake = 5;
                    spawn_burst(g, p->x, p->y, 14, SH_PALE, 10);
                    spawn_ftext(g, p->x - 16, p->y - 46, "IRON POISE!", SH_PALE);
                } else if (elapsed == s && st->behavior == WBEH_ORBIT_RINGS) {
                    p->orbit_rings_timer = 120;
                    spawn_burst(g, p->x, p->y, 14, SH_PALE, 8);
                } else if (elapsed == s && st->behavior == WBEH_EARTHSHAKER) {
                    int fdmg = (step_dmg * 70) / 100;
                    g->shake = 9;
                    spawn_proj(g, 1, 3, wmod, p->x + 14, p->y, 0.0f,  3.8f, fdmg, 40);
                    spawn_proj(g, 1, 3, wmod, p->x - 14, p->y, 0.0f, -3.8f, fdmg, 40);
                }

                if (elapsed == s && (st->behavior == WBEH_BOOMERANG || st->behavior == WBEH_BOMB_LOB ||
                                     st->behavior == WBEH_BOMB_ROLL || st->behavior == WBEH_TRIPLE_BOMB)) {
                    p->wpn_in_flight = 1;
                    p->hit_done = 1;
                    if (st->behavior == WBEH_BOOMERANG) {
                        spawn_proj(g, 1, 4, wmod, p->x + p->facing * 12, p->y,
                                   p->z + 12.0f, p->facing * 5.0f, step_dmg, st->poise_dmg);
                        for (int pi = MAX_PROJS - 1; pi >= 0; pi--) {
                            if (g->projs[pi].active && g->projs[pi].owner_player && g->projs[pi].kind == 4) {
                                g->projs[pi].vz = (p->state == ST_AIR_ATK) ? -0.6f : 0.0f;
                                g->projs[pi].life = 38;
                                break;
                            }
                        }
                    } else if (st->behavior == WBEH_BOMB_ROLL) {
                        spawn_proj(g, 1, 5, wmod, p->x + p->facing * 12, p->y,
                                   0.0f, p->facing * 2.6f, step_dmg, st->poise_dmg);
                        for (int pi = MAX_PROJS - 1; pi >= 0; pi--) {
                            if (g->projs[pi].active && g->projs[pi].owner_player && g->projs[pi].kind == 5) {
                                g->projs[pi].life = 28;
                                break;
                            }
                        }
                    } else if (st->behavior == WBEH_TRIPLE_BOMB) {
                        static const float vx_tbl[3] = { 2.2f, 3.0f, 3.8f };
                        static const float vz_tbl[3] = { 2.6f, 3.0f, 3.4f };
                        p->vx = -p->facing * 2.6f; p->vz = 3.2f; p->invuln = 8;
                        g->shake = 9;
                        for (int b = 0; b < 3; b++) {
                            spawn_proj(g, 1, 1, wmod, p->x + p->facing * 12, p->y,
                                       14.0f, p->facing * vx_tbl[b], step_dmg, st->poise_dmg);
                            for (int pi = MAX_PROJS - 1; pi >= 0; pi--) {
                                if (g->projs[pi].active && g->projs[pi].owner_player && g->projs[pi].kind == 1) {
                                    g->projs[pi].vz = vz_tbl[b];
                                    break;
                                }
                            }
                        }
                    } else {
                        /* WBEH_BOMB_LOB */
                        float bvx = p->facing * ((p->state == ST_AIR_ATK) ? 2.2f : 3.4f);
                        float bvz = (p->state == ST_AIR_ATK) ? 0.8f : 3.0f;
                        spawn_proj(g, 1, 1, wmod, p->x + p->facing * 12, p->y,
                                   p->z + 14.0f, bvx, step_dmg, st->poise_dmg);
                        for (int pi = MAX_PROJS - 1; pi >= 0; pi--) {
                            if (g->projs[pi].active && g->projs[pi].owner_player && g->projs[pi].kind == 1) {
                                g->projs[pi].vz = bvz;
                                break;
                            }
                        }
                    }
                    if (ow && ow->dur > 0 && !g->test_arena) {
                        ow->dur--;
                        if (ow->dur == 0) break_equipped_weapon(g, p->x + p->facing * 14.0f, p->y, final_blast);
                    }
                } else if (st->swing_shape != SWING_THROW && st->behavior != WBEH_ORBIT_RINGS) {
                    float reach = (float)st->reach_x * ((wmod == MOD_GIANT) ? 1.35f : 1.0f);
                    int is_radial = (st->swing_shape == SWING_SPIN_360 || st->swing_shape == SWING_SLAM_AOE);
                    uint8_t eff_hw = (mh > 1 && sub < mh - 1) ? HIT_WEIGHT_LIGHT : st->hit_weight;
                    if (ow && ow->dur == 1 && eff_hw < HIT_WEIGHT_KNOCKDOWN) eff_hw++;
                    int knock = (eff_hw >= HIT_WEIGHT_LAUNCH || final_blast);
                    int hit_now = 0;

                    for (int i = 0; i < MAX_ENEMIES; i++) {
                        Fighter *e = &g->enemies[i];
                        if (!e->active || e->state == ST_DEAD || e->invuln > 0) continue;
                        if (p->swing_hit_mask & (1u << i)) continue;
                        if (e->state == ST_KNOCKDOWN && (e->z <= 4.0f || e->juggle_count >= 2)) continue;
                        float dx = (e->x - p->x) * p->facing;
                        float dy = fabsf(e->y - p->y);
                        if (dy > (float)st->depth_y) continue;
                        if (is_radial) {
                            if (fabsf(e->x - p->x) > reach) continue;
                        } else {
                            if (dx < -8.0f || dx > reach) continue;
                        }

                        int edmg = step_dmg;
                        int epoise = (int)st->poise_dmg;
                        int eknock = knock;
                        int dir = is_radial ? ((e->x >= p->x) ? 1 : -1) : p->facing;
                        int sweet = (!is_radial && st->min_x > 0 && dx >= (float)st->min_x);
                        if (sweet) {
                            int smult = (wc == WPN_HALBERD) ? 135 : 130;
                            edmg = (edmg * smult) / 100;
                            spawn_ftext(g, e->x - 10, e->y - e->z - 48, "SWEET!", SH_PALE);
                            spawn_burst(g, e->x - p->facing * 4, e->y, e->z + 20, SH_PALE, 6);
                        }
                        if (st->behavior == WBEH_RIPOSTE_2X && e->state == ST_STUNNED) {
                            edmg *= 2;
                            spawn_ftext(g, e->x - 14, e->y - e->z - 48, "RIPOSTE!", SH_PALE);
                        } else if (st->behavior == WBEH_CRIT_25 && (rng_next(g) % 100) < 25) {
                            edmg = (edmg * 150) / 100;
                            spawn_ftext(g, e->x - 10, e->y - e->z - 48, "CRIT!", SH_PALE);
                        } else if (st->behavior == WBEH_UNSHEATHE) {
                            edmg = (edmg * 160) / 100;
                        }

                        /* AI_GUARD front-block handling */
                        int front_guard = (e->guard_active && ((p->x - e->x) * e->facing >= -4.0f));
                        if (front_guard && st->behavior == WBEH_GUARD_BREAK) {
                            e->guard_active = 0;
                            epoise += 60;
                            spawn_ftext(g, e->x - 16, e->y - e->z - 48,
                                        (wc == WPN_SHIELD) ? "CRUSH!" : "GUARD BRK!", SH_PALE);
                        } else if (front_guard && st->behavior == WBEH_GUARD_PIERCE_BACKSTEP) {
                            spawn_ftext(g, e->x - 12, e->y - e->z - 48, "PIERCE!", SH_PALE);
                        } else if (front_guard) {
                            edmg = (edmg / 4 > 1) ? (edmg / 4) : 1;
                            eknock = 0;
                            e->poise -= epoise;
                            e->hurt_flash = 6;
                            sound_play(SFX_HIT_CLANK);
                            spawn_burst(g, e->x + e->facing * 8, e->y, e->z + 18, SH_PALE, 5);
                            if (e->poise <= 0) {
                                e->guard_active = 0;
                                e->poise = e->max_poise;
                                e->state = ST_STUNNED;
                                e->state_timer = 60;
                                e->hurt_pose = 2;
                                spawn_ftext(g, e->x - 14, e->y - 46, "CRUSH!", SH_PALE);
                            } else {
                                e->hp -= edmg;
                                spawn_ftext(g, e->x - 12, e->y - 44, "GUARD!", SH_MINT);
                                if (e->hp <= 0) kill_enemy(g, i, dir);
                            }
                            p->swing_hit_mask |= (uint16_t)(1u << i);
                            hit_now = 1;
                            continue;
                        }

                        p->swing_hit_mask |= (uint16_t)(1u << i);
                        damage_enemy(g, i, edmg, epoise, eknock, dir, wmod);
                        sound_play((SfxId)st->sfx_hit);

                        if (eff_hw == HIT_WEIGHT_LAUNCH && e->active && e->state == ST_KNOCKDOWN && e->juggle_count == 0) {
                            e->vz = (wc == WPN_NONE) ? 3.2f : 3.8f;
                        }
                        if (sweet && g->hitstop < 8) g->hitstop += 2;
                        if (st->behavior == WBEH_RIPOSTE_2X && e->state == ST_STUNNED && g->hitstop < 8) g->hitstop += 2;
                        if (st->behavior == WBEH_UNSHEATHE) { g->hitstop = 8; if (g->shake < 6) g->shake = 6; }

                        if (e->active && e->state != ST_DEAD && !e->is_boss) {
                            if (st->behavior == WBEH_WHIP_YANK) {
                                e->vx = is_radial ? (((p->x >= e->x) ? 1.0f : -1.0f) * 1.8f) : (-p->facing * 1.8f);
                                spawn_ftext(g, e->x - 10, e->y - 44, "YANK!", SH_PALE);
                            } else if (st->behavior == WBEH_WHIRLWIND_PULL && sub < mh - 1) {
                                e->vx = ((p->x >= e->x) ? 1.0f : -1.0f) * 0.9f;
                            } else if (st->behavior == WBEH_SHIELD_CRASH) {
                                e->x = p->x + p->facing * 18.0f;
                                clamp_fighter_lock_14(g, e);
                            }
                        }

                        if (p->state == (ActionState)(ST_PUNCH1 + WEAPON_DEFS[wc].combo_len - 1) &&
                            g->art_collected[ART_MIRROR_PARRY]) {
                            spawn_proj(g, 1, 0, MOD_THUNDER, p->x + p->facing * 12, p->y, 12.0f,
                                       p->facing * 5.0f, 18 + g->attr_spi * 2, 22);
                            sound_play(SFX_WAVE);
                        }
                        hit_now = 1;
                    }
                    if (st->swing_shape == SWING_SLAM_AOE && elapsed == s + a - 1) {
                        spawn_burst(g, p->x + p->facing * 24, p->y, 2, SH_TEAL, 8);
                        if (g->shake < 6) g->shake = 6;
                    }
                    if (hit_now && !p->hit_done) {
                        p->hit_done = 1;
                        award_melee_chi(p, wc, p->state);
                        if (ow && ow->dur > 0 && !g->test_arena) {
                            ow->dur--;
                            if (ow->dur == 0) {
                                break_equipped_weapon(g, p->x + p->facing * (float)st->reach_x, p->y, final_blast);
                            }
                        }
                    }
                }
            }

            /* Recovery / Cross-cancel window */
            if (p->state >= ST_PUNCH1 && p->state <= ST_PUNCH4 && st->cancel_at > 0 && p->state_timer <= st->cancel_at) {
                if (tap & IN_ART) {
                    const WeaponDef *wdef = &WEAPON_DEFS[wc];
                    if (p->chi >= wdef->l2_chi_cost) {
                        p->chi -= wdef->l2_chi_cost;
                        spawn_ftext(g, p->x - 18, p->y - 46, wdef->l2_name, SH_PALE);
                        start_weapon_attack(g, wc, ST_WEAPON_ART);
                    } else {
                        spawn_ftext(g, p->x - 12, p->y - 42, "LOW CHI!", SH_INK);
                    }
                    goto clamp_p;
                }
                if (p->hit_done && (tap & (IN_PUNCH | IN_KICK))) {
                    int sdir = 0;
                    int slot = input_detect_combo((tap & IN_KICK) != 0, &sdir);
                    if (slot >= 0 && g->skills[slot].id != SK_NONE) {
                        if ((inp & IN_RIGHT) && !(inp & IN_LEFT)) p->facing = 1;
                        else if ((inp & IN_LEFT) && !(inp & IN_RIGHT)) p->facing = -1;
                        else if (sdir != 0) p->facing = sdir;
                        launch_skill(g, g->skills[slot]);
                        goto clamp_p;
                    }
                }
                if (tap & IN_KICK) {
                    p->kick_step = 0; p->combo_step = 2; p->combo_window = 30;
                    start_weapon_attack(g, wc, ST_KICK1);
                    sound_play((SfxId)WEAPON_DEFS[wc].r2_step.sfx_swing);
                    goto clamp_p;
                } else if ((tap & IN_PUNCH) && WEAPON_DEFS[wc].combo_len > 1) {
                    int cur = (int)(p->state - ST_PUNCH1);
                    int nstep = (cur + 1) % WEAPON_DEFS[wc].combo_len;
                    p->combo_step = nstep; p->combo_window = 28;
                    start_weapon_attack(g, wc, (ActionState)(ST_PUNCH1 + nstep));
                    sound_play((SfxId)WEAPON_DEFS[wc].r1_steps[nstep].sfx_swing);
                    goto clamp_p;
                }
            }
            if (p->state_timer <= 0) {
                if (wc == WPN_GOURD) p->wpn_in_flight = 0;
                p->state = ST_IDLE;
                p->flip_visual = 0;
            }
            goto clamp_p;
        }
    }

    /* Mid-air attacks: L + K = Flying Jump Kick, L + J = Weapon Air Attack */
    if (p->z > 0.0f) {
        if ((tap & IN_KICK) && p->state == ST_JUMP) {
            p->state = ST_AIR_KICK; p->hit_done = 0; sound_play(SFX_KICK);
        } else if ((tap & IN_PUNCH) && p->state == ST_JUMP) {
            WeaponClass wc = (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count)
                             ? (WeaponClass)g->bag[g->eq_wpn].wclass : WPN_NONE;
            start_weapon_attack(g, wc, ST_AIR_ATK);
            sound_play((SfxId)WEAPON_DEFS[wc].air_step.sfx_swing);
        }
        if (p->state == ST_AIR_KICK && !p->hit_done && p->z <= 28.0f) {
            if (player_melee_hit(g, 32.0f, 16 + g->attr_agi * 2, 24, 1,
                                 g->art_collected[ART_THUNDER_BELL] ? MOD_THUNDER : MOD_NONE, 0)) {
                p->hit_done = 1;
            }
        }
        goto clamp_p;
    }

    /* I (L2 Weapon Art — 45..65 Chi) */
    if (tap & IN_ART) {
        WeaponClass wc = (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count)
                         ? (WeaponClass)g->bag[g->eq_wpn].wclass : WPN_NONE;
        const WeaponDef *wdef = &WEAPON_DEFS[wc];
        if (p->chi < wdef->l2_chi_cost) {
            spawn_ftext(g, p->x - 12, p->y - 42, "LOW CHI!", SH_INK);
        } else {
            p->chi -= wdef->l2_chi_cost;
            spawn_ftext(g, p->x - 18, p->y - 46, wdef->l2_name, SH_PALE);
            start_weapon_attack(g, wc, ST_WEAPON_ART);
        }
        goto clamp_p;
    }

    /* J (R1 Light Attack / Interact Shrine / Pickup Drop / Punch-Branch Combo Skills!) */
    if (tap & IN_PUNCH) {
        /* 1. Interact with Soul Bonfire (middle of lane at SHRINE_Y) */
        if (!g->in_boss_fight) {
            for (int s = 0; s < SHRIN_PER_AREA; s++) {
                if (fabsf(p->x - g->shrine_x[s]) < 34.0f && fabsf(p->y - (float)SHRINE_Y) < 22.0f) {
                    if (game_shrine_blocked(g, s)) continue;
                    g->shrine_found[g->area][s] = 1;
                    g->last_shrine_area = g->area;
                    g->last_shrine_idx = s;
                    g->active_shrine_idx = s;
                    g->screen = GS_SHRINE_MENU;
                    g->menu_tab = 0; g->menu_cursor = 0;
                    g->menu_confirm = 0; g->menu_msg_timer = 0;
                    g->has_save = game_save(g);
                    sound_play(SFX_SHRINE);
                    show_banner(g, "BONFIRE OPENED! (REST TO HEAL)");
                    goto clamp_p;
                }
            }
        }
        /* 2. Pickup World Drops (Weapons / Skill Scrolls / Unique Artifacts) */
        for (int i = 0; i < MAX_DROPS; i++) {
            WorldDrop *d = &g->drops[i];
            if (!d->active || d->z > 6.0f) continue;
            if (fabsf(p->x - d->x) < 22.0f && fabsf(p->y - d->y) < 16.0f) {
                if (d->kind == DROP_WEAPON) {
                    if (!add_weapon_to_bag(g, d->wpn)) {
                        show_banner(g, "BAG FULL! EQUIP TO SWAP");
                        sound_play(SFX_BLOCK);
                        goto clamp_p;
                    }
                    char b[40]; snprintf(b, sizeof(b), "GOT %s %s!", MOD_NAMES[d->wpn.mod], WPN_NAMES[d->wpn.wclass]);
                    show_banner(g, b);
                } else if (d->kind == DROP_SKILL) {
                    SkillId sid = (SkillId)d->skill.id;
                    if (sid > SK_NONE && sid < SK_COUNT) {
                        g->skill_owned[sid] = 1;
                        g->skill_mod[sid]   = d->skill.mod;
                        g->skill_lvl[sid]   = d->skill.level;
                        int sl = skill_target_slot(sid);
                        if (g->skills[sl].id == SK_NONE) {
                            g->skills[sl] = d->skill;
                        }
                    }
                    char b[42]; snprintf(b, sizeof(b), "GOT %s! (TAB:EQUIP)", SKILL_NAMES[d->skill.id]);
                    show_banner(g, b);
                } else if (d->kind == DROP_ARTIFACT) {
                    g->art_collected[d->art_id] = 1;
                    recalc_player_stats(g, 0);
                    g->has_save = game_save(g);
                    char b[44]; snprintf(b, sizeof(b), "RELIC: %s!", ART_NAMES[d->art_id]);
                    show_banner(g, b);
                }
                d->active = 0;
                sound_play(SFX_PICKUP);
                goto clamp_p;
            }
        }
        /* 3. Check 3 Punch-Branch Combo Skill Slots! */
        int sdir = 0;
        int slot = input_detect_combo(0, &sdir);
        if (slot >= 0 && g->skills[slot].id != SK_NONE) {
            if ((inp & IN_RIGHT) && !(inp & IN_LEFT)) p->facing = 1;
            else if ((inp & IN_LEFT) && !(inp & IN_RIGHT)) p->facing = -1;
            else if (sdir != 0) p->facing = sdir;
            launch_skill(g, g->skills[slot]);
            goto clamp_p;
        }
        /* 4. Data-driven R1 Combo Dispatch */
        WeaponClass wc = (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count)
                         ? (WeaponClass)g->bag[g->eq_wpn].wclass : WPN_NONE;
        int max_steps = (int)WEAPON_DEFS[wc].combo_len;
        if (max_steps < 1) max_steps = 1;
        int step = (p->combo_window > 0 && max_steps > 1) ? ((p->combo_step + 1) % max_steps) : 0;
        p->combo_step = step; p->kick_step = 1; p->combo_window = 28;
        start_weapon_attack(g, wc, (ActionState)(ST_PUNCH1 + step));
        sound_play((SfxId)WEAPON_DEFS[wc].r1_steps[step].sfx_swing);
        goto clamp_p;
    }

    /* K (R2 Heavy / Signature Attack & 3 Kick-Branch Combo Skill Slots!) */
    if (tap & IN_KICK) {
        int sdir = 0;
        int slot = input_detect_combo(1, &sdir);
        if (slot >= 0 && g->skills[slot].id != SK_NONE) {
            if ((inp & IN_RIGHT) && !(inp & IN_LEFT)) p->facing = 1;
            else if ((inp & IN_LEFT) && !(inp & IN_RIGHT)) p->facing = -1;
            else if (sdir != 0) p->facing = sdir;
            launch_skill(g, g->skills[slot]);
            goto clamp_p;
        }
        WeaponClass wc = (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count)
                         ? (WeaponClass)g->bag[g->eq_wpn].wclass : WPN_NONE;
        p->kick_step = 0; p->combo_step = 2; p->combo_window = 30;
        start_weapon_attack(g, wc, ST_KICK1);
        sound_play((SfxId)WEAPON_DEFS[wc].r2_step.sfx_swing);
        goto clamp_p;
    }

    /* L / Space (Jump — classic Double Dragon arc!) */
    if (tap & IN_JMP) {
        p->state = ST_JUMP;
        p->vz = 4.6f + g->attr_agi * 0.08f;
        p->vx = (inp & IN_RIGHT) ? 1.45f : ((inp & IN_LEFT) ? -1.45f : 0.0f);
        goto clamp_p;
    }

    /* 2.5D Walking (scaled by weapon walk_speed_mult!) + Intentional Clinch Grab */
    WeaponClass walk_wc = (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count)
                          ? (WeaponClass)g->bag[g->eq_wpn].wclass : WPN_NONE;
    float spd = (1.08f + g->attr_agi * 0.03f + (g->art_collected[ART_SWIFT_SANDALS] ? 0.24f : 0.0f))
                * WEAPON_DEFS[walk_wc].walk_speed_mult;
    float mx = 0.0f, my = 0.0f;
    if (inp & IN_LEFT)  { mx = -spd; p->facing = -1; }
    if (inp & IN_RIGHT) { mx =  spd; p->facing =  1; }
    if (inp & IN_UP)    my = -spd * 0.58f;
    if (inp & IN_DOWN)  my =  spd * 0.58f;
    if (mx != 0.0f || my != 0.0f) {
        p->x += mx; p->y += my;
        p->state = ST_WALK; p->anim_timer++;
        int bare_handed = (g->eq_wpn < 0 || g->eq_wpn >= g->bag_count);
        for (int i = 0; i < MAX_ENEMIES; i++) {
            Fighter *e = &g->enemies[i];
            if (!e->active || e->is_boss || e->elite) continue;
            int can_grab = (e->state == ST_HURT || e->state == ST_STUNNED) ||
                           (bare_handed && (e->state == ST_IDLE || e->state == ST_WALK));
            if (!can_grab) continue;
            if (fabsf(e->x - p->x) < 12.0f && fabsf(e->y - p->y) < 9.0f) {
                p->state = ST_GRAB; p->grab_target = i; p->grab_knees = 0; p->state_timer = 80;
                p->facing = (e->x >= p->x) ? 1 : -1;
                spawn_ftext(g, p->x - 8, p->y - 42, "GRAB!", SH_INK);
                break;
            }
        }
    } else {
        p->state = ST_IDLE;
    }

clamp_p:
    if (p->y < ROAD_TOP) p->y = ROAD_TOP;
    if (p->y > ROAD_BOTTOM) p->y = ROAD_BOTTOM;
    float min_x = (g->lock_x >= 0) ? (float)g->lock_x + 12.0f : 12.0f;
    float max_x = (g->lock_x >= 0) ? (float)(g->lock_x + SCREEN_W - 12) : (float)(AREA_LEN - 16);
    if (p->x < min_x) p->x = min_x;
    if (p->x > max_x) p->x = max_x;
}

static void update_enemies(Game *g) {
    Fighter *p = &g->player;
    int active_atks = 0;
    for (int i = 0; i < MAX_ENEMIES; i++) {
        Fighter *e = &g->enemies[i];
        if (!e->active) continue;
        if (e->state == ST_WINDUP || e->state == ST_PUNCH1 || e->state == ST_CHARGE || e->state == ST_SLAM) active_atks++;
    }

    for (int i = 0; i < MAX_ENEMIES; i++) {
        Fighter *e = &g->enemies[i];
        if (!e->active) continue;
        const EnemyDef *def = e->is_boss ? &BOSS_DEFS[g->area] : &ENEMY_DEFS[e->def_idx];

        if (e->spawn_timer > 0) e->spawn_timer--;
        if (e->invuln > 0) e->invuln--;
        if (e->state_timer > 0) e->state_timer--;
        if (e->hurt_flash > 0) e->hurt_flash--;
        if (e->hitstop_shake > 0) e->hitstop_shake--;
        if (e->armor_flash > 0) e->armor_flash--;
        if (e->ai_cd > 0) e->ai_cd--;
        if (e->burn_timer > 0) {
            e->burn_timer--;
            if ((e->burn_timer % 28) == 0 && e->state != ST_DEAD) {
                e->hp -= 4;
                if (e->hp <= 0) { kill_enemy(g, i, 1); continue; }
            }
        }
        if (e->venom_timer > 0) e->venom_timer--;
        if (e->shock_timer > 0) e->shock_timer--;

        if (e->z > 0.0f || e->vz != 0.0f) {
            float prev_vz = e->vz;
            e->z += e->vz; e->vz -= 0.30f; e->x += e->vx;
            if (e->z <= 0.0f) {
                e->z = 0.0f;
                /* 1 Crisp Ground Bounce on Knockdown landing (per enemy_design.md!) */
                if (e->state == ST_KNOCKDOWN && !e->bounced && prev_vz < -1.8f) {
                    e->bounced = 1;
                    e->vz = 1.65f;
                    e->vx *= 0.55f;
                    spawn_burst(g, e->x, e->y, 2, SH_TEAL, 4);
                    sound_play(SFX_KICK);
                    continue;
                }
                e->vz = 0.0f; e->vx *= 0.3f;
                if (e->state == ST_SLAM && !e->hit_done) {
                    e->hit_done = 1; g->shake = 10; sound_play(SFX_HEAVY);
                    spawn_burst(g, e->x, e->y, 4, SH_INK, 14);
                    float dx = p->x - e->x, dy = p->y - e->y;
                    if (dx * dx + dy * dy < 60.0f * 60.0f && p->z < 10.0f) {
                        damage_player(g, def->dmg + 4, 30, (dx >= 0) ? 1 : -1, 1, i);
                    }
                    /* Area 0 Boss Phase 2: Seismic Leap Slam fires twin ground shockwaves! */
                    if (e->is_boss && g->area == AREA_SLUMS && e->boss_phase == 2) {
                        spawn_proj(g, 0, 3, MOD_HEAVY, e->x + 12, e->y, 0.0f,  3.6f, def->dmg, 24);
                        spawn_proj(g, 0, 3, MOD_HEAVY, e->x - 12, e->y, 0.0f, -3.6f, def->dmg, 24);
                    }
                    e->state_timer = 14;
                }
            }
        }

        /* Bowling-pin throw collisions (works even on lethal throws!) */
        if (e->thrown && (e->state == ST_KNOCKDOWN || e->state == ST_DEAD) && fabsf(e->vx) > 1.2f) {
            for (int o = 0; o < MAX_ENEMIES; o++) {
                if (o == i) continue;
                Fighter *oe = &g->enemies[o];
                if (!oe->active || oe->state == ST_DEAD || oe->state == ST_KNOCKDOWN) continue;
                if (fabsf(oe->x - e->x) < 18.0f && fabsf(oe->y - e->y) < 14.0f) {
                    damage_enemy(g, o, 18, 25, 1, (e->vx >= 0) ? 1 : -1, MOD_NONE);
                    spawn_ftext(g, oe->x - 10, oe->y - 42, "STRIKE!", SH_INK);
                }
            }
        }

        if (e->state == ST_DEAD) {
            e->x += e->vx; e->vx *= 0.85f;
            if (e->state_timer <= 0) e->active = 0;
            continue;
        }
        if (e->state == ST_HURT || e->state == ST_KNOCKDOWN || e->state == ST_STUNNED) {
            e->guard_active = 0;
            e->x += e->vx; e->vx *= 0.85f;
            if (e->state_timer <= 0 && e->z <= 0.0f) {
                if (e->state == ST_KNOCKDOWN) {
                    e->invuln = 14;
                    if (e->ai_cd < 16) e->ai_cd = 16;
                }
                e->state = ST_IDLE;
                e->thrown = 0;
                e->bounced = 0;
                e->juggle_count = 0;
                e->hurt_pose = 0;
            }
            continue;
        }

        /* Boss Phase 2 Enrage at <= 50% HP! */
        if (e->is_boss && e->boss_phase == 1 && e->hp * 2 <= e->max_hp) {
            e->boss_phase = 2;
            g->lcd_invert = 3;
            show_banner(g, "BOSS ENRAGED! PHASE 2!");
            sound_play(SFX_BOSS);
        }

        if (e->state == ST_WINDUP) {
            e->guard_active = 0;
            /* Lock facing direction in the final 6 frames of windup so player can jump/sidestep! */
            if (e->state_timer > 6) {
                e->facing = (p->x >= e->x) ? 1 : -1;
            }
            if (e->state_timer <= 0) {
                e->hit_done = 0;
                if (e->next_atk == ST_CHARGE) {
                    e->state = ST_CHARGE;
                    e->state_timer = (def->ai == AI_ASSASSIN) ? 16 : 22;
                } else if (e->next_atk == ST_SLAM) {
                    e->state = ST_SLAM; e->state_timer = 38; e->vz = 5.2f; e->vx = e->facing * 1.8f;
                } else if (e->next_atk == ST_SKILL) {
                    e->state = ST_SKILL; e->state_timer = 20;
                } else {
                    e->state = ST_PUNCH1; e->state_timer = 16;
                }
            }
            continue;
        }
        if (e->state == ST_SKILL) {
            /* Signature Boss Special Attacks (unique per Area Boss + Phase 2 upgrades!) */
            if (!e->hit_done && e->state_timer <= 12) {
                e->hit_done = 1;
                if (g->area == AREA_BAMBOO) {
                    /* MASTER CHIN: Crescent Chi Wave (twin waves in Phase 2!) */
                    spawn_proj(g, 0, 0, MOD_NONE, e->x + e->facing * 14, e->y, 12.0f, e->facing * 4.2f, def->dmg, 20);
                    if (e->boss_phase == 2) {
                        spawn_proj(g, 0, 0, MOD_THUNDER, e->x + e->facing * 6, e->y - 10, 12.0f, e->facing * 3.4f, def->dmg, 18);
                    }
                    sound_play(SFX_WAVE);
                } else if (g->area == AREA_CRYPT) {
                    /* LORD JIANGSHI: Twin Crypt Shockwaves (+ Bomb in Phase 2!) */
                    g->shake = 6;
                    spawn_proj(g, 0, 3, MOD_VENOM, e->x + 12, e->y, 0.0f,  3.5f, def->dmg, 24);
                    spawn_proj(g, 0, 3, MOD_VENOM, e->x - 12, e->y, 0.0f, -3.5f, def->dmg, 24);
                    if (e->boss_phase == 2) {
                        spawn_proj(g, 0, 1, MOD_BLAZING, e->x + e->facing * 12, e->y, 14.0f, e->facing * 3.2f, def->dmg, 22);
                    }
                    sound_play(SFX_HEAVY);
                } else {
                    /* SHADOW JIMMY (and fallback): Piercing Shadow Chi Wave (+ double wave in Phase 2!) */
                    spawn_proj(g, 0, 0, MOD_CURSED, e->x + e->facing * 14, e->y, 12.0f, e->facing * 4.8f, def->dmg, 22);
                    if (e->boss_phase == 2) {
                        spawn_proj(g, 0, 0, MOD_BLAZING, e->x + e->facing * 14, e->y + 8, 12.0f, e->facing * 3.8f, def->dmg, 18);
                    }
                    sound_play(SFX_WAVE);
                }
            }
            if (e->state_timer <= 0) {
                if (e->is_boss && g->area == AREA_CITADEL && e->boss_phase == 2 && (e->boss_cycle & 1)) {
                    /* Shadow Jimmy P2 chains Chi Wave directly into Shadow Blitz! */
                    e->state = ST_CHARGE; e->state_timer = 18; e->hit_done = 0;
                } else {
                    e->state = ST_IDLE; e->ai_cd = (e->boss_phase == 2) ? 22 : 34;
                }
            }
            continue;
        }
        if (e->state == ST_CHARGE) {
            float cspd = (def->ai == AI_ASSASSIN) ? 3.5f :
                         (e->is_boss && g->area == AREA_CITADEL) ? (e->boss_phase == 2 ? 4.0f : 3.4f) :
                         (e->boss_phase == 2 ? 3.6f : 3.0f);
            e->x += e->facing * cspd;
            if (g->lock_x >= 0) {
                if (e->x < g->lock_x + 14.0f) e->x = g->lock_x + 14.0f;
                if (e->x > g->lock_x + SCREEN_W - 14.0f) e->x = g->lock_x + SCREEN_W - 14.0f;
            }
            if (!e->hit_done && fabsf(p->x - e->x) < 24.0f && fabsf(p->y - e->y) < 14.0f && p->z < 14.0f) {
                e->hit_done = 1;
                damage_player(g, def->dmg, 24, e->facing, 1, i);
            }
            if (e->state_timer <= 0) { e->state = ST_IDLE; e->ai_cd = diff_ai_cd(g, (def->ai == AI_ASSASSIN) ? 26 : 36); }
            continue;
        }
        if (e->state == ST_SLAM) {
            if (e->z <= 0.0f && e->state_timer <= 0) { e->state = ST_IDLE; e->ai_cd = diff_ai_cd(g, (e->boss_phase == 2) ? 28 : 40); }
            continue;
        }
        if (e->state == ST_PUNCH1) {
            if (!e->hit_done && e->state_timer <= 8) {
                e->hit_done = 1;
                if (def->ai == AI_THROWER) {
                    spawn_proj(g, 0, 1, MOD_NONE, e->x + e->facing * 10, e->y, 14.0f, e->facing * 3.0f, def->dmg, 20);
                } else {
                    float dx = (p->x - e->x) * e->facing;
                    float reach = (def->ai == AI_POKER) ? 44.0f :
                                  (def->wclass == WPN_ODACHI) ? 38.0f :
                                  (def->wclass == WPN_WHIP || def->wclass == WPN_HALBERD || def->wclass == WPN_IRON_BO) ? 42.0f : 28.0f;
                    if (dx >= -6.0f && dx <= reach && fabsf(p->y - e->y) <= 14.0f && p->z < 12.0f) {
                        damage_player(g, def->dmg, 16, e->facing, (e->is_boss || e->elite), i);
                    }
                }
            }
            if (e->state_timer <= 0) {
                /* AI_POKER retreats cleanly after poking! */
                if (!e->is_boss && def->ai == AI_POKER) {
                    e->vx = -e->facing * 3.0f;
                    e->z = 2.0f; e->vz = 1.4f;
                }
                e->state = ST_IDLE;
                e->ai_cd = diff_ai_cd(g, (e->boss_phase == 2) ? 22 : 38);
            }
            continue;
        }

        /* Wake up enemies encounter-by-encounter (185px aggro radius so encounters don't clump into 5v1!) */
        float dx = p->x - e->x, dy = p->y - e->y;
        float adx = fabsf(dx), ady = fabsf(dy);
        if (adx > 185.0f && !e->is_boss) continue;
        e->facing = (dx >= 0) ? 1 : -1;

        if (e->ai_cd <= 0 && active_atks < diff_max_atks(g)) {
            if (e->is_boss) {
                int mv = e->boss_cycle % 3;
                int wtime = diff_windup(g, (e->boss_phase == 2) ? 13 : 17);
                if (g->area == AREA_SLUMS) {
                    /* IRON OX ABOBO: Close Heavy Punch, Bull Charge (no deadzone!), Seismic Slam */
                    if (mv == 1 && adx > 34.0f && ady <= 18.0f) {
                        e->boss_cycle++; e->state = ST_WINDUP; e->next_atk = ST_CHARGE; e->state_timer = wtime; active_atks++; continue;
                    } else if (mv == 2 && adx <= 110.0f) {
                        e->boss_cycle++; e->state = ST_WINDUP; e->next_atk = ST_SLAM; e->state_timer = wtime; active_atks++; continue;
                    } else if (adx <= 42.0f && ady <= 16.0f) {
                        e->boss_cycle++; e->state = ST_WINDUP; e->next_atk = ST_PUNCH1; e->state_timer = wtime; active_atks++; continue;
                    } else if (adx <= 110.0f && ady <= 18.0f) {
                        e->boss_cycle++; e->state = ST_WINDUP; e->next_atk = ST_CHARGE; e->state_timer = wtime; active_atks++; continue;
                    }
                } else if (g->area == AREA_BAMBOO) {
                    /* MASTER CHIN: Long Staff Sweep, Crescent Chi Wave, Agile Leap Slam */
                    if (mv == 1 && adx <= 170.0f && ady <= 18.0f) {
                        e->boss_cycle++; e->state = ST_WINDUP; e->next_atk = ST_SKILL; e->state_timer = wtime; active_atks++; continue;
                    } else if (mv == 2 && adx <= 105.0f) {
                        e->boss_cycle++; e->state = ST_WINDUP; e->next_atk = ST_SLAM; e->state_timer = wtime; active_atks++; continue;
                    } else if (adx <= 48.0f && ady <= 16.0f) {
                        e->boss_cycle++; e->state = ST_WINDUP; e->next_atk = ST_PUNCH1; e->state_timer = wtime; active_atks++; continue;
                    } else if (adx <= 160.0f && ady <= 18.0f) {
                        e->boss_cycle++; e->state = ST_WINDUP; e->next_atk = ST_SKILL; e->state_timer = wtime; active_atks++; continue;
                    }
                } else if (g->area == AREA_CRYPT) {
                    /* LORD JIANGSHI: Halberd Cleave, Crypt Charge, Twin Shockwave Slam */
                    if (mv == 1 && adx > 34.0f && adx <= 120.0f && ady <= 18.0f) {
                        e->boss_cycle++; e->state = ST_WINDUP; e->next_atk = ST_CHARGE; e->state_timer = wtime; active_atks++; continue;
                    } else if (mv == 2 && adx <= 150.0f && ady <= 20.0f) {
                        e->boss_cycle++; e->state = ST_WINDUP; e->next_atk = ST_SKILL; e->state_timer = wtime; active_atks++; continue;
                    } else if (adx <= 48.0f && ady <= 16.0f) {
                        e->boss_cycle++; e->state = ST_WINDUP; e->next_atk = ST_PUNCH1; e->state_timer = wtime; active_atks++; continue;
                    } else if (adx <= 150.0f && ady <= 20.0f) {
                        e->boss_cycle++; e->state = ST_WINDUP; e->next_atk = ST_SKILL; e->state_timer = wtime; active_atks++; continue;
                    }
                } else {
                    /* SHADOW JIMMY: Katana Slash, Shadow Blitz Rush, Chi Wave Barrage */
                    if (mv == 1 && adx > 30.0f && ady <= 18.0f) {
                        e->boss_cycle++; e->state = ST_WINDUP; e->next_atk = ST_CHARGE; e->state_timer = wtime - 2; active_atks++; continue;
                    } else if (mv == 2 && adx <= 180.0f && ady <= 18.0f) {
                        e->boss_cycle++; e->state = ST_WINDUP; e->next_atk = ST_SKILL; e->state_timer = wtime - 2; active_atks++; continue;
                    } else if (adx <= 44.0f && ady <= 16.0f) {
                        e->boss_cycle++; e->state = ST_WINDUP; e->next_atk = ST_PUNCH1; e->state_timer = wtime - 2; active_atks++; continue;
                    } else if (adx <= 140.0f && ady <= 18.0f) {
                        e->boss_cycle++; e->state = ST_WINDUP; e->next_atk = ST_CHARGE; e->state_timer = wtime - 2; active_atks++; continue;
                    }
                }
            } else if (def->ai == AI_THROWER && adx < 130.0f && ady <= 14.0f) {
                e->state = ST_WINDUP; e->next_atk = ST_PUNCH1; e->state_timer = diff_windup(g, 18); active_atks++; continue;
            } else if (def->ai == AI_POKER && adx <= 44.0f && ady <= 13.0f) {
                e->state = ST_WINDUP; e->next_atk = ST_PUNCH1; e->state_timer = diff_windup(g, 14); active_atks++; continue;
            } else if (def->ai == AI_GUARD && adx <= 36.0f && ady <= 14.0f) {
                e->state = ST_WINDUP; e->next_atk = ST_PUNCH1; e->state_timer = diff_windup(g, 16); active_atks++; continue;
            } else if (def->ai == AI_ASSASSIN && ady <= 14.0f) {
                if (adx < 34.0f && (e->boss_cycle++ & 1) == 0) {
                    /* Quick evasive backstep! */
                    e->vx = -e->facing * 3.6f; e->z = 3.0f; e->vz = 1.6f;
                    e->ai_cd = diff_ai_cd(g, 16); continue;
                } else if (adx >= 34.0f && adx < 105.0f) {
                    e->state = ST_WINDUP; e->next_atk = ST_CHARGE; e->state_timer = diff_windup(g, 12); active_atks++; continue;
                } else if (adx <= 34.0f) {
                    e->state = ST_WINDUP; e->next_atk = ST_PUNCH1; e->state_timer = diff_windup(g, 11); active_atks++; continue;
                }
            } else if (def->ai == AI_CHARGER && adx > 42.0f && adx < 125.0f && ady <= 12.0f) {
                e->state = ST_WINDUP; e->next_atk = ST_CHARGE; e->state_timer = diff_windup(g, 20); active_atks++; continue;
            } else if (def->ai == AI_JUMPER && adx < 85.0f && ady <= 16.0f) {
                e->state = ST_WINDUP; e->next_atk = ST_SLAM; e->state_timer = diff_windup(g, 18); active_atks++; continue;
            } else if (def->wclass == WPN_ODACHI && adx <= 38.0f && ady <= 12.0f) {
                e->state = ST_WINDUP; e->next_atk = ST_PUNCH1; e->state_timer = diff_windup(g, 18); active_atks++; continue;
            } else if (adx <= 28.0f && ady <= 11.0f) {
                e->state = ST_WINDUP; e->next_atk = ST_PUNCH1; e->state_timer = diff_windup(g, 16); active_atks++; continue;
            }
        }

        float spd = def->speed * diff_speed_mult(g) * (e->boss_phase == 2 ? 1.25f : 1.0f);
        if (e->shock_timer > 0) spd *= 0.5f; /* MOD_THUNDER shock slows enemy! */
        /* Double Dragon spacing: approach player's nearest side (never walk through player in 1v1!) */
        int near_side = (e->x >= p->x) ? 1 : -1;
        int flank = (i == 0) ? near_side : ((i & 1) ? -near_side : near_side);
        float dist = (def->ai == AI_THROWER) ? 95.0f :
                     (def->ai == AI_POKER) ? 40.0f :
                     (def->wclass == WPN_ODACHI) ? 34.0f :
                     (def->ai == AI_ASSASSIN) ? 48.0f : 24.0f;
        float tx = p->x + flank * dist;
        int moved = 0;
        if (fabsf(tx - e->x) > 6.0f) { e->x += (tx > e->x) ? spd : -spd; moved = 1; }
        if (fabsf(dy) > 5.0f) { e->y += (dy > 0) ? spd * 0.60f : -spd * 0.60f; moved = 1; }

        /* Soft Separation Force: keep living enemies from stacking pixel-on-pixel */
        for (int o = 0; o < MAX_ENEMIES; o++) {
            if (o == i) continue;
            Fighter *oe = &g->enemies[o];
            if (!oe->active || oe->state == ST_DEAD) continue;
            float sx = e->x - oe->x;
            float sy = e->y - oe->y;
            if (fabsf(sx) < 22.0f && fabsf(sy) < 11.0f) {
                e->x += (sx >= 0.0f) ? 0.35f : -0.35f;
                e->y += (sy >= 0.0f) ? 0.25f : -0.25f;
            }
        }
        if (e->y < ROAD_TOP) e->y = ROAD_TOP;
        if (e->y > ROAD_BOTTOM) e->y = ROAD_BOTTOM;
        if (g->lock_x >= 0) {
            if (e->x < g->lock_x + 14.0f) e->x = g->lock_x + 14.0f;
            if (e->x > g->lock_x + SCREEN_W - 14.0f) e->x = g->lock_x + SCREEN_W - 14.0f;
        }
        if (moved) { e->state = ST_WALK; e->anim_timer++; }
        else       { e->state = ST_IDLE; }
        e->guard_active = (def->ai == AI_GUARD && (e->state == ST_IDLE || e->state == ST_WALK)) ? 1 : 0;
    }
}

static void start_ng_plus(Game *g) {
    g->ng_plus++;
    g->world_seed = hash_u32(g->world_seed ^ (uint32_t)(g->ng_plus * 2654435761u + g->frame));
    if (!g->world_seed) g->world_seed = 0x501F157u;
    g->rng = g->world_seed;
    memset(g->shrine_found, 0, sizeof(g->shrine_found));
    memset(g->boss_defeated, 0, sizeof(g->boss_defeated));
    g->lantern_active = 0;
    for (int a = 0; a < NUM_AREAS; a++) {
        for (int m = 0; m < 4; m++) {
            g->area_mod_table[a][m] = (uint8_t)(1 + (hash_u32(g->world_seed + (uint32_t)a * 17u + (uint32_t)m * 53u) % (MOD_COUNT - 1)));
        }
    }
    roll_unique_area_artifacts(g);
    g->screen = GS_PLAYING;
    load_area(g, AREA_SLUMS, 0, 0);
    g->has_save = game_save(g);
    char b[44];
    snprintf(b, sizeof(b), "NEW GAME+ %d BEGINS!", g->ng_plus);
    show_banner(g, b);
    sound_play(SFX_LEVELUP);
}

/* Helper: collect discovered (area, shrine) pairs for gated Shrine Warp */
static int build_warp_list(const Game *g, int out_area[NUM_AREAS * SHRIN_PER_AREA], int out_shrine[NUM_AREAS * SHRIN_PER_AREA]) {
    int n = 0;
    for (int a = 0; a < NUM_AREAS; a++) {
        for (int s = 0; s < SHRIN_PER_AREA; s++) {
            if (g->shrine_found[a][s]) {
                out_area[n] = a;
                out_shrine[n] = s;
                n++;
            }
        }
    }
    return n;
}

int game_get_branch_skills(const Game *g, int is_kick, uint8_t out_ids[8]) {
    int n = 0;
    out_ids[n++] = SK_NONE; /* Option 0: (UNEQUIP / EMPTY) */
    for (int id = 1; id < SK_COUNT; id++) {
        int sk_kick = (SKILL_DEFS[id].slot >= 3);
        if (g->skill_owned[id] && sk_kick == (is_kick != 0)) {
            out_ids[n++] = (uint8_t)id;
        }
    }
    return n;
}

void game_update(Game *g, uint16_t inp, uint16_t prev_inp) {
    uint16_t tap = (uint16_t)(inp & ~prev_inp);
    g->frame++;

    if (g->lcd_invert > 0) g->lcd_invert--;
    if (g->fade_dir != 0) {
        if (--g->fade_timer <= 0) {
            g->fade_timer = 4;
            g->fade_level += g->fade_dir;
            if (g->fade_dir > 0 && g->fade_level >= 3) {
                g->fade_level = 3;
                int act = g->fade_action; g->fade_action = 0;
                if (act == 1) game_new_world(g, g->world_seed ^ (uint32_t)(g->frame * 2654435761u));
                else if (act == 2) { g->screen = GS_PLAYING; load_area(g, g->pending_area, g->pending_shrine, 0); g->has_save = game_save(g); }
                else if (act == 3) { g->screen = GS_PLAYING; load_area(g, g->last_shrine_area, g->last_shrine_idx, 0); }
                else if (act == 4) { if (!game_continue(g)) game_new_world(g, g->world_seed ^ (uint32_t)(g->frame * 2654435761u)); }
                else if (act == 5) { start_ng_plus(g); }
                else if (act == 6) { g->screen = GS_INTRO; g->intro_scene = 0; g->intro_timer = 0; }
                else if (act == 7) { save_refresh_slots(g); g->screen = GS_FILE_SELECT; g->menu_cursor = g->save_slot; g->file_erase_mode = 0; g->menu_msg_timer = 0; }
                g->fade_level = 3; g->fade_dir = -1; g->fade_timer = 4;
            } else if (g->fade_dir < 0 && g->fade_level <= 0) {
                g->fade_level = 0; g->fade_dir = 0;
            }
        }
        fb_set_gb_fade(g->fade_level, g->lcd_invert > 0);
        if (g->fade_dir > 0) { sound_tick(0); return; }
    } else {
        fb_set_gb_fade(0, g->lcd_invert > 0);
    }

    /* 1. Classic NES-Era Attract Title Screen (ZERO save-table officeware!) */
    if (g->screen == GS_TITLE) {
        sound_tick(0);
        if (tap & (IN_LEFT | IN_WPN_PREV)) {
            g->theme_idx = (g->theme_idx + THEME_COUNT - 1) % THEME_COUNT;
            fb_set_theme(g->theme_idx);
            sound_play(SFX_PICKUP);
        } else if (tap & (IN_RIGHT | IN_WPN_NEXT)) {
            g->theme_idx = (g->theme_idx + 1) % THEME_COUNT;
            fb_set_theme(g->theme_idx);
            sound_play(SFX_PICKUP);
        }
        if ((tap & (IN_START | IN_PUNCH)) && g->fade_dir == 0) {
            sound_play(SFX_SHRINE);
            g->fade_dir = 1; g->fade_timer = 3; g->fade_action = 7; /* -> GS_FILE_SELECT */
        }
        return;
    }

    /* 2. Classic NES Zelda-Style 3-File Select Screen (PLAY / ERASE) */
    if (g->screen == GS_FILE_SELECT) {
        sound_tick(0);
        if (g->menu_msg_timer > 0) g->menu_msg_timer--;
        int rows = NUM_SAVE_SLOTS + 1; /* 0..2 = Files 1..3, 3 = ERASE MODE toggle */
        if (tap & IN_DOWN) { g->menu_cursor = (g->menu_cursor + 1) % rows; g->menu_msg_timer = 0; }
        if (tap & IN_UP)   { g->menu_cursor = (g->menu_cursor + rows - 1) % rows; g->menu_msg_timer = 0; }
        if ((tap & (IN_START | IN_PUNCH)) && g->fade_dir == 0) {
            if (g->menu_cursor == NUM_SAVE_SLOTS) {
                g->file_erase_mode = !g->file_erase_mode;
                sound_play(SFX_BLOCK);
            } else {
                int sl = g->menu_cursor;
                if (g->file_erase_mode) {
                    if (g->slot_info[sl].used) {
                        save_delete_slot(sl);
                        save_refresh_slots(g);
                        g->file_erase_mode = 0;
                        snprintf(g->menu_msg, sizeof(g->menu_msg), "FILE %d ERASED!", sl + 1);
                        g->menu_msg_timer = 65;
                        sound_play(SFX_HEAVY);
                    } else {
                        sound_play(SFX_BLOCK);
                    }
                } else {
                    g->save_slot = sl;
                    save_set_active_slot(sl);
                    g->fade_dir = 1; g->fade_timer = 3;
                    /* New Game plays 4-scene Story Intro + Flashing City Map -> Area 1! */
                    g->fade_action = g->slot_info[sl].used ? 4 : 6;
                    sound_play(SFX_SHRINE);
                }
            }
        } else if (tap & IN_ESC) {
            if (g->file_erase_mode) {
                g->file_erase_mode = 0;
                sound_play(SFX_BLOCK);
            } else {
                g->screen = GS_TITLE;
                g->menu_cursor = 0;
            }
        }
        return;
    }

    /* 3. Multi-Scene NES-Style Story Intro Cutscene + Flashing City Map -> Area 1 */
    if (g->screen == GS_INTRO) {
        sound_tick(1);
        g->intro_timer++;
        if (tap & IN_ESC) {
            if (g->fade_dir == 0) { g->fade_dir = 1; g->fade_timer = 3; g->fade_action = 1; }
            return;
        }
        int btn = (tap & (IN_PUNCH | IN_START)) != 0;
        int auto_lim = (g->intro_scene < 3) ? 360 : 480;
        if (btn && g->intro_scene < 3 && g->intro_timer < 155) {
            /* First tap finishes the NES typewriter text; second tap advances */
            g->intro_timer = 160;
            return;
        }
        if ((btn || g->intro_timer >= auto_lim) && g->fade_dir == 0) {
            if (g->intro_scene < 3) {
                g->intro_scene++;
                g->intro_timer = 0;
                sound_play(SFX_PICKUP);
            } else {
                g->fade_dir = 1; g->fade_timer = 3; g->fade_action = 1; /* -> Area 1! */
            }
        }
        return;
    }

    if (g->screen == GS_GAME_OVER) {
        sound_tick(0);
        if ((tap & (IN_START | IN_PUNCH)) && g->fade_dir == 0) {
            g->fade_dir = 1; g->fade_timer = 3; g->fade_action = 3;
        } else if (tap & IN_ESC) {
            save_refresh_slots(g);
            g->menu_cursor = 0;
            g->menu_confirm = 0;
            g->screen = GS_TITLE;
        }
        return;
    }
    if (g->screen == GS_PAUSE) {
        sound_tick(0);
        if (tap & IN_DOWN) g->menu_cursor = (g->menu_cursor + 1) % 4;
        if (tap & IN_UP)   g->menu_cursor = (g->menu_cursor + 3) % 4;
        if (tap & IN_ESC) { g->screen = GS_PLAYING; return; }
        if (tap & (IN_LEFT | IN_RIGHT) && g->menu_cursor == 2) {
            g->theme_idx = (g->theme_idx + ((tap & IN_RIGHT) ? 1 : (THEME_COUNT - 1))) % THEME_COUNT;
            fb_set_theme(g->theme_idx);
            sound_play(SFX_PICKUP);
            return;
        }
        if (tap & (IN_PUNCH | IN_START)) {
            if (g->menu_cursor == 0) {
                g->screen = GS_PLAYING;
            } else if (g->menu_cursor == 1) {
                g->screen = GS_CHAR_MENU;
                g->menu_tab = 0; g->menu_cursor = 0; g->menu_confirm = 0; g->menu_msg_timer = 0;
            } else if (g->menu_cursor == 2) {
                g->theme_idx = (g->theme_idx + 1) % THEME_COUNT;
                fb_set_theme(g->theme_idx);
                sound_play(SFX_PICKUP);
            } else {
                game_save(g);
                save_refresh_slots(g);
                g->menu_cursor = 0;
                g->menu_confirm = 0;
                g->screen = GS_TITLE;
            }
        }
        return;
    }
    if (g->screen == GS_VICTORY) {
        sound_tick(0);
        if (tap & (IN_UP | IN_DOWN)) g->menu_cursor = 1 - g->menu_cursor;
        if ((tap & (IN_PUNCH | IN_START)) && g->fade_dir == 0) {
            if (g->menu_cursor == 0) {
                g->fade_dir = 1; g->fade_timer = 3; g->fade_action = 5;
            } else {
                game_save(g);
                save_refresh_slots(g);
                g->menu_cursor = 0;
                g->menu_confirm = 0;
                g->screen = GS_TITLE;
            }
        } else if (tap & IN_ESC) {
            game_save(g);
            save_refresh_slots(g);
            g->menu_cursor = 0;
            g->menu_confirm = 0;
            g->screen = GS_TITLE;
        }
        return;
    }
    if (g->screen == GS_OVERWORLD) {
        sound_tick(0);
        if (tap & (IN_RIGHT | IN_DOWN)) g->menu_cursor = (g->menu_cursor + 1) % NUM_AREAS;
        if (tap & (IN_LEFT | IN_UP))    g->menu_cursor = (g->menu_cursor + NUM_AREAS - 1) % NUM_AREAS;
        if ((tap & (IN_PUNCH | IN_START)) && g->fade_dir == 0) {
            int a = g->menu_cursor;
            if (g->shrine_found[a][0] || g->shrine_found[a][1]) {
                g->pending_area = a;
                g->pending_shrine = g->shrine_found[a][0] ? 0 : 1;
                g->fade_dir = 1; g->fade_timer = 3; g->fade_action = 2;
            } else {
                sound_play(SFX_BLOCK);
            }
        }
        if (tap & IN_ESC) {
            g->screen = GS_SHRINE_MENU;
            g->menu_tab = 1;
            g->menu_cursor = 0;
        }
        return;
    }
    if (g->screen == GS_PLAYING && (tap & IN_MENU)) {
        g->screen = GS_CHAR_MENU;
        g->menu_tab = 0; g->menu_cursor = 0; g->menu_confirm = 0; g->menu_msg_timer = 0;
        sound_play(SFX_PICKUP);
        return;
    }
    if (g->screen == GS_PLAYING && (tap & IN_ESC)) {
        g->screen = GS_PAUSE;
        g->menu_cursor = 0;
        return;
    }

    /* 4. In-Game Equipment, Skills & Relics Loadout Screen (TAB / M / Pause) */
    if (g->screen == GS_CHAR_MENU) {
        sound_tick(0);
        if (g->menu_msg_timer > 0) g->menu_msg_timer--;
        /* Interactive Skill-Equip Picker inside Tab 1 (SKILLS)! */
        if (g->menu_tab == 1 && g->menu_confirm) {
            uint8_t choices[8];
            int cn = game_get_branch_skills(g, g->menu_cursor >= 3, choices);
            if (g->char_pick_cursor >= cn) g->char_pick_cursor = 0;
            if (tap & IN_DOWN) g->char_pick_cursor = (g->char_pick_cursor + 1) % cn;
            if (tap & IN_UP)   g->char_pick_cursor = (g->char_pick_cursor + cn - 1) % cn;
            if (tap & (IN_PUNCH | IN_START)) {
                uint8_t picked = choices[g->char_pick_cursor];
                if (picked == SK_NONE) {
                    g->skills[g->menu_cursor] = (SkillItem){ SK_NONE, MOD_NONE, 0 };
                    snprintf(g->menu_msg, sizeof(g->menu_msg), "SLOT CLEARED!");
                } else {
                    g->skills[g->menu_cursor] = (SkillItem){ picked, g->skill_mod[picked], g->skill_lvl[picked] ? g->skill_lvl[picked] : 1 };
                    snprintf(g->menu_msg, sizeof(g->menu_msg), "EQUIPPED %s!", SKILL_NAMES[picked]);
                }
                g->menu_confirm = 0;
                g->menu_msg_timer = 55;
                g->has_save = game_save(g);
                sound_play(SFX_PICKUP);
            } else if (tap & (IN_ESC | IN_MENU)) {
                g->menu_confirm = 0;
                sound_play(SFX_BLOCK);
            }
            return;
        }

        if (tap & IN_RIGHT) { g->menu_tab = (g->menu_tab + 1) % 3; g->menu_cursor = 0; g->menu_confirm = 0; g->menu_msg_timer = 0; }
        if (tap & IN_LEFT)  { g->menu_tab = (g->menu_tab + 2) % 3; g->menu_cursor = 0; g->menu_confirm = 0; g->menu_msg_timer = 0; }
        int max_c = (g->menu_tab == 0) ? (g->bag_count ? g->bag_count : 1) :
                    (g->menu_tab == 1) ? SKILL_SLOTS : ART_COUNT;
        if (g->menu_cursor >= max_c) g->menu_cursor = 0;
        if (tap & IN_DOWN) { g->menu_cursor = (g->menu_cursor + 1) % max_c; }
        if (tap & IN_UP)   { g->menu_cursor = (g->menu_cursor + max_c - 1) % max_c; }
        if (tap & (IN_PUNCH | IN_START)) {
            if (g->menu_tab == 0 && g->menu_cursor < g->bag_count) {
                g->eq_wpn = (g->eq_wpn == g->menu_cursor) ? -1 : g->menu_cursor;
                g->has_save = game_save(g);
                sound_play(SFX_PICKUP);
            } else if (g->menu_tab == 1 && g->menu_cursor < SKILL_SLOTS) {
                /* Open owned skill picker for this Punch or Kick combo slot! */
                g->menu_confirm = 1;
                g->char_pick_cursor = 0;
                uint8_t choices[8];
                int cn = game_get_branch_skills(g, g->menu_cursor >= 3, choices);
                for (int i = 0; i < cn; i++) {
                    if (choices[i] == g->skills[g->menu_cursor].id) { g->char_pick_cursor = i; break; }
                }
                sound_play(SFX_PICKUP);
            }
        }
        if ((tap & IN_KICK) && g->menu_tab == 0 && g->bag_count > 0 && g->menu_cursor < g->bag_count) {
            int di = g->menu_cursor;
            for (int k = di; k + 1 < g->bag_count; k++) g->bag[k] = g->bag[k + 1];
            g->bag_count--;
            if (g->eq_wpn == di) g->eq_wpn = -1;
            else if (g->eq_wpn > di) g->eq_wpn--;
            if (g->menu_cursor >= g->bag_count && g->menu_cursor > 0) g->menu_cursor--;
            g->has_save = game_save(g);
            sound_play(SFX_BLOCK);
        }
        if (tap & (IN_ESC | IN_MENU)) {
            g->has_save = game_save(g);
            g->screen = GS_PLAYING;
        }
        return;
    }

    /* 5. Focused Bonfire Menu: ONLY Rest/Upgrade, Teleport, and Boss Rematch (Shrine 1 after Boss KO ONLY!) */
    if (g->screen == GS_SHRINE_MENU) {
        sound_tick(0);
        if (g->menu_msg_timer > 0) g->menu_msg_timer--;
        int can_rematch = (g->active_shrine_idx == 1 && g->boss_defeated[g->area]);
        int tab_cnt = can_rematch ? 3 : 2;
        if (g->menu_tab >= tab_cnt) g->menu_tab = 0;
        if (tap & IN_RIGHT) { g->menu_tab = (g->menu_tab + 1) % tab_cnt; g->menu_cursor = 0; g->menu_msg_timer = 0; }
        if (tap & IN_LEFT)  { g->menu_tab = (g->menu_tab + tab_cnt - 1) % tab_cnt; g->menu_cursor = 0; g->menu_msg_timer = 0; }
        int wa[NUM_AREAS * SHRIN_PER_AREA], ws[NUM_AREAS * SHRIN_PER_AREA];
        int warp_n = build_warp_list(g, wa, ws);
        int max_c = (g->menu_tab == 0) ? 6 :
                    (g->menu_tab == 1) ? (warp_n + 1) : 1;
        if (g->menu_cursor >= max_c) g->menu_cursor = 0;
        if (tap & IN_DOWN) { g->menu_cursor = (g->menu_cursor + 1) % max_c; }
        if (tap & IN_UP)   { g->menu_cursor = (g->menu_cursor + max_c - 1) % max_c; }
        if (tap & (IN_PUNCH | IN_START)) {
            if (g->menu_tab == 0) {
                if (g->menu_cursor == 5) {
                    g->has_save = game_save(g);
                    g->screen = GS_PLAYING;
                    load_area(g, g->area, g->last_shrine_idx, 0);
                    show_banner(g, "AREA ENEMIES RESPAWNED!");
                    sound_play(SFX_SHRINE);
                    return;
                }
                int cost = 100 + g->level * 65;
                if (g->souls >= cost) {
                    g->souls -= cost; g->level++;
                    if (g->menu_cursor == 0) g->attr_vig++;
                    else if (g->menu_cursor == 1) g->attr_str++;
                    else if (g->menu_cursor == 2) g->attr_agi++;
                    else if (g->menu_cursor == 3) g->attr_grd++;
                    else g->attr_spi++;
                    g->ashen_used = 0;
                    recalc_player_stats(g, 1);
                    g->has_save = game_save(g);
                    snprintf(g->menu_msg, sizeof(g->menu_msg), "LEVELED UP TO LV%02d!", g->level);
                    g->menu_msg_timer = 50;
                    sound_play(SFX_LEVELUP);
                } else {
                    snprintf(g->menu_msg, sizeof(g->menu_msg), "NEED %d MORE SOULS!", cost - g->souls);
                    g->menu_msg_timer = 50;
                    sound_play(SFX_BLOCK);
                }
            } else if (g->menu_tab == 1) {
                if (g->menu_cursor < warp_n) {
                    g->pending_area = wa[g->menu_cursor];
                    g->pending_shrine = ws[g->menu_cursor];
                    g->fade_dir = 1; g->fade_timer = 3; g->fade_action = 2;
                } else {
                    g->screen = GS_OVERWORLD;
                    g->menu_cursor = g->area;
                }
            } else if (g->menu_tab == 2 && can_rematch) {
                g->screen = GS_PLAYING;
                load_area(g, g->area, 1, 1);
            }
        }
        if (tap & IN_ESC) {
            g->has_save = game_save(g);
            g->screen = GS_PLAYING;
        }
        return;
    }

    sound_tick(g->in_boss_fight ? 2 : 1);
    if (g->banner_timer > 0) g->banner_timer--;
    if (g->shake > 0) g->shake--;
    if (g->combo_timer > 0 && --g->combo_timer == 0) g->combo_hits = 0;
    if (g->hitstop > 0) {
        /* Attacker & world freeze solid while struck victims vibrate & flash inverse silhouette! */
        g->hitstop--;
        for (int i = 0; i < MAX_ENEMIES; i++) {
            if (g->enemies[i].active) {
                if (g->enemies[i].hitstop_shake > 0) g->enemies[i].hitstop_shake--;
                if (g->enemies[i].armor_flash > 0) g->enemies[i].armor_flash--;
            }
        }
        return;
    }

    update_player(g, inp, prev_inp);
    update_enemies(g);

    /* Test Arena endless wave respawn & weapon-arena fast Chi regen */
    if (g->test_arena == 2 && g->player.chi < g->player.max_chi && (g->frame % 4) == 0) {
        g->player.chi++;
    }
    if (g->test_arena) {
        int alive = 0;
        for (int i = 0; i < MAX_ENEMIES; i++) {
            if (g->enemies[i].active && g->enemies[i].state != ST_DEAD) alive++;
        }
        if (alive == 0) {
            if (g->test_respawn_timer == 0) {
                g->test_respawn_timer = (g->test_arena == 2) ? 25 : 45;
                show_banner(g, g->test_arena == 2 ? "DUMMY DEFEATED! RESPAWNING..." :
                               g->test_arena == 3 ? "ALL DEFEATED! RESPAWNING..." :
                               "WAVE CLEARED! NEXT RONIN...");
            } else if (--g->test_respawn_timer == 0) {
                g->test_wave++;
                g->player.hp = g->player.max_hp;
                g->player.chi = g->player.max_chi;
                spawn_test_wave(g);
                char wb[48];
                if (g->test_arena == 2)
                    snprintf(wb, sizeof(wb), "WEAPON TEST: %s", WPN_NAMES[(g->eq_wpn >= 0 && g->eq_wpn < g->bag_count) ? g->bag[g->eq_wpn].wclass : 0]);
                else if (g->test_arena == 3)
                    snprintf(wb, sizeof(wb), "ENEMY WAVE %d: FIRST 5", g->test_wave);
                else
                    snprintf(wb, sizeof(wb), "TEST WAVE %d: IRON RONIN!", g->test_wave);
                show_banner(g, wb);
                sound_play(SFX_SHRINE);
            }
        }
    }

    /* Camera scroll & Boss Arena entry trigger (x >= 1310) */
    if (g->lock_x < 0) {
        float target = g->player.x - 110.0f;
        if (target < 0) target = 0;
        if (target > AREA_LEN - SCREEN_W) target = AREA_LEN - SCREEN_W;
        g->cam_x += (target - g->cam_x) * 0.25f;
        if (!g->boss_defeated[g->area] && !g->in_boss_fight && g->player.x >= 1310.0f) {
            /* Clear any stray normal enemies so Boss Arena is a pure 1v1 duel! */
            memset(g->enemies, 0, sizeof(g->enemies));
            g->in_boss_fight = 1;
            g->lock_x = 1280;
            g->cam_x = 1280.0f;
            spawn_enemy_slot(g, 0, 1, 0, 1520.0f, 140.0f);
            char b[44]; snprintf(b, sizeof(b), "BOSS: %s!", BOSS_DEFS[g->area].name);
            show_banner(g, b);
            sound_play(SFX_BOSS);
        }
        /* Area Exit Gate after Boss Defeat (never during a Shrine Boss Rematch!) */
        if (g->boss_defeated[g->area] && !g->in_boss_fight && !g->boss_rematch && g->player.x >= AREA_LEN - 26.0f && g->fade_dir == 0) {
            if (g->area + 1 < NUM_AREAS) {
                g->pending_area = g->area + 1;
                g->pending_shrine = 0;
                g->fade_dir = 1; g->fade_timer = 3; g->fade_action = 2;
            } else {
                g->screen = GS_VICTORY;
                g->menu_cursor = 0;
                sound_play(SFX_LEVELUP);
            }
        }
    }

    /* Update Drops, Projectiles, Particles, Floating Text */
    for (int i = 0; i < MAX_DROPS; i++) {
        WorldDrop *d = &g->drops[i];
        if (!d->active) continue;
        if (d->spawn_timer > 0) d->spawn_timer--;
        if (d->z > 0.0f || d->vz != 0.0f) {
            d->z += d->vz; d->vz -= 0.28f;
            if (d->z <= 0.0f) { d->z = 0.0f; d->vz = 0.0f; }
        }
    }
    for (int i = 0; i < MAX_PROJS; i++) {
        Projectile *pr = &g->projs[i];
        if (!pr->active) continue;
        pr->x += pr->vx; pr->life--;
        if (pr->kind == 1) {
            pr->z += pr->vz; pr->vz -= 0.24f;
            if (pr->z <= 0.0f) { pr->z = 0.0f; if (pr->owner_player) pr->life = 0; else { pr->vz = -pr->vz * 0.4f; pr->vx *= 0.6f; } }
        } else if (pr->kind == 4) {
            /* Chakram boomerang: outbound deceleration -> apex hit_mask reset -> return to player */
            if (pr->life == 19) {
                pr->hit_mask = 0;
            }
            if (pr->life > 19) {
                pr->vx *= 0.88f;
                if (pr->z > 4.0f) pr->z += pr->vz;
            } else {
                float dx = g->player.x - pr->x;
                float dy = g->player.y - pr->y;
                float d = sqrtf(dx * dx + dy * dy);
                if (d < 14.0f || pr->life <= 1) {
                    pr->active = 0;
                    g->player.wpn_in_flight = 0;
                    continue;
                }
                pr->vx = (dx / d) * 5.0f;
                pr->y += (dy / d) * 2.0f;
                pr->z += (g->player.z + 12.0f - pr->z) * 0.25f;
            }
        }
        if (pr->owner_player) {
            int bomb_hit = 0;
            int is_bomb = (pr->kind == 1 || pr->kind == 5);
            float proj_dy = (pr->kind == 0) ? 14.0f : 16.0f;
            int hits_so_far = 0;
            if (pr->kind == 0) {
                for (int b = 0; b < MAX_ENEMIES; b++) {
                    if (pr->hit_mask & (1u << b)) hits_so_far++;
                }
            }
            for (int e = 0; e < MAX_ENEMIES; e++) {
                Fighter *en = &g->enemies[e];
                if (!en->active || en->state == ST_DEAD || en->state == ST_KNOCKDOWN) continue;
                if (!is_bomb && (pr->hit_mask & (1u << e))) continue;
                if (pr->kind == 0 && hits_so_far >= 3) break;
                if (fabsf(en->x - pr->x) < 16.0f && fabsf(en->y - pr->y) < proj_dy) {
                    if (is_bomb) {
                        bomb_hit = 1;
                        break;
                    }
                    pr->hit_mask |= (uint16_t)(1u << e);
                    hits_so_far++;
                    damage_enemy(g, e, pr->dmg, pr->poise_dmg, (pr->kind != 4), (pr->vx >= 0) ? 1 : -1, pr->mod);
                    if (pr->kind == 4) sound_play(SFX_HIT_SLASH);
                    if (pr->kind == 0 && hits_so_far >= 3) {
                        pr->active = 0;
                        break;
                    }
                }
            }
            if (is_bomb && (bomb_hit || pr->life <= 0)) {
                /* Fire Gourd AoE Explosion: 42x22 (lob) or 48x24 (roll) blast radius */
                float rx = (pr->kind == 5) ? 48.0f : 42.0f;
                float ry = (pr->kind == 5) ? 24.0f : 22.0f;
                g->shake = 7;
                sound_play(SFX_HEAVY);
                spawn_burst(g, pr->x, pr->y, 10, SH_PALE, 14);
                spawn_ftext(g, pr->x - 14, pr->y - 36, "BOOM!", SH_PALE);
                for (int e = 0; e < MAX_ENEMIES; e++) {
                    Fighter *en = &g->enemies[e];
                    if (!en->active || en->state == ST_DEAD) continue;
                    if (fabsf(en->x - pr->x) <= rx && fabsf(en->y - pr->y) <= ry) {
                        int bdir = (en->x >= pr->x) ? 1 : -1;
                        damage_enemy(g, e, pr->dmg, pr->poise_dmg, 1, bdir, pr->mod);
                    }
                }
                pr->active = 0;
            }
        } else {
            int evade_proj = (g->player.evade_high && pr->kind != 3);
            int hit_p = !evade_proj && (fabsf(g->player.x - pr->x) < 14.0f && fabsf(g->player.y - pr->y) < 14.0f && g->player.z < 12.0f);
            if (pr->kind == 1 && (hit_p || pr->life <= 0)) {
                /* Enemy Bomb AoE Explosion on hit OR fuse expiry! */
                g->shake = 6;
                sound_play(SFX_HEAVY);
                spawn_burst(g, pr->x, pr->y, 10, SH_PALE, 12);
                spawn_ftext(g, pr->x - 14, pr->y - 36, "BOOM!", SH_PALE);
                if (!evade_proj && fabsf(g->player.x - pr->x) <= 44.0f && fabsf(g->player.y - pr->y) <= 22.0f && g->player.z < 16.0f) {
                    damage_player(g, pr->dmg, pr->poise_dmg, (g->player.x >= pr->x) ? 1 : -1, 1, -1);
                }
                pr->active = 0;
            } else if (hit_p) {
                damage_player(g, pr->dmg, pr->poise_dmg, (pr->vx >= 0) ? 1 : -1, 1, -1);
                pr->active = 0;
            }
        }
        if (pr->life <= 0 || pr->x < g->cam_x - 24 || pr->x > g->cam_x + SCREEN_W + 24) {
            if (pr->owner_player && pr->kind == 4) g->player.wpn_in_flight = 0;
            pr->active = 0;
        }
    }
    for (int i = 0; i < MAX_PARTS; i++) {
        Particle *pt = &g->parts[i];
        if (!pt->active) continue;
        pt->x += pt->vx; pt->y += pt->vy; pt->z += pt->vz; pt->vz -= 0.15f;
        if (pt->z < 0) pt->z = 0;
        if (--pt->life <= 0) pt->active = 0;
    }
    for (int i = 0; i < MAX_FTEXT; i++) {
        if (!g->ftexts[i].active) continue;
        g->ftexts[i].y -= 0.35f;
        if (--g->ftexts[i].life <= 0) g->ftexts[i].active = 0;
    }
}

typedef struct { int type; int idx; float y; } DrawItem;

/* Returns 1 if any live non-boss enemy is inside the bonfire's clearing shadow zone. */
int game_shrine_blocked(const Game *g, int shrine_idx) {
    if (shrine_idx < 0 || shrine_idx >= SHRIN_PER_AREA) return 0;
    float sx = g->shrine_x[shrine_idx];
    for (int i = 0; i < MAX_ENEMIES; i++) {
        const Fighter *e = &g->enemies[i];
        if (!e->active || e->is_boss || e->state == ST_DEAD) continue;
        if (fabsf(e->x - sx) <= SHRINE_CLEAR_RADIUS) return 1;
    }
    return 0;
}

void game_render(const Game *g) {
    /* Activate rich NES-era 256-color palette banks across all screens & areas */
    int want_16c = (g->theme_idx == THEME_16C_DEMO);
    fb_set_16c_active(want_16c);
    fb_set_pal_bank(PAL_BANK_UI);

    if (g->screen == GS_TITLE)       { draw_title_screen(g); return; }
    if (g->screen == GS_FILE_SELECT) { draw_file_select_screen(g); return; }
    if (g->screen == GS_INTRO)       { draw_intro_screen(g); return; }
    if (g->screen == GS_OVERWORLD)   { draw_overworld_screen(g); return; }
    if (g->screen == GS_VICTORY)     { draw_victory_screen(g); return; }

    fb_set_pal_bank(PAL_BANK_BG);
    tilemap_draw(g);
    fb_set_pal_bank(PAL_BANK_UI);
    /* Glowing Area Exit Gate indicator after Boss Defeat (hidden on Rematch) */
    if (g->boss_defeated[g->area] && !g->in_boss_fight && !g->boss_rematch) {
        int gx = (int)((AREA_LEN - 36) - g->cam_x);
        if (gx > -48 && gx < SCREEN_W + 48 && ((g->frame / 12) & 1) == 0) {
            const char *lbl = (g->area + 1 < NUM_AREAS) ? "NEXT AREA >" : "VICTORY >";
            int bx = gx - 34;
            if (bx > SCREEN_W - 76) bx = SCREEN_W - 76;
            fb_rect_outline(bx, 72, 72, 13, SH_INK, SH_PALE);
            fb_text(bx + 4, 76, lbl, SH_PALE);
        }
    }
    fb_set_pal_bank(PAL_BANK_FIRE);
    draw_lantern(g);

    DrawItem items[1 + SHRIN_PER_AREA + MAX_ENEMIES + MAX_DROPS + MAX_PROJS];
    int n = 0;
    items[n++] = (DrawItem){0, 0, g->player.y};
    for (int s = 0; s < SHRIN_PER_AREA; s++) items[n++] = (DrawItem){4, s, (float)SHRINE_Y};
    for (int i = 0; i < MAX_ENEMIES; i++) if (g->enemies[i].active) items[n++] = (DrawItem){1, i, g->enemies[i].y};
    for (int i = 0; i < MAX_DROPS; i++)   if (g->drops[i].active)   items[n++] = (DrawItem){2, i, g->drops[i].y};
    for (int i = 0; i < MAX_PROJS; i++)   if (g->projs[i].active)   items[n++] = (DrawItem){3, i, g->projs[i].y};

    for (int i = 1; i < n; i++) {
        DrawItem key = items[i];
        int j = i - 1;
        while (j >= 0 && items[j].y > key.y) { items[j + 1] = items[j]; j--; }
        items[j + 1] = key;
    }
    for (int i = 0; i < n; i++) {
        if (items[i].type == 0) {
            fb_set_pal_bank(PAL_BANK_HERO);
            draw_fighter(g, &g->player);
        } else if (items[i].type == 1) {
            fb_set_pal_bank(g->enemies[items[i].idx].is_boss ? PAL_BANK_BOSS : PAL_BANK_ENEMY);
            draw_fighter(g, &g->enemies[items[i].idx]);
        } else if (items[i].type == 2) {
            fb_set_pal_bank(PAL_BANK_FIRE);
            draw_drop(g, &g->drops[items[i].idx]);
        } else if (items[i].type == 3) {
            fb_set_pal_bank(PAL_BANK_FIRE);
            draw_projectile(g, &g->projs[items[i].idx]);
        } else {
            fb_set_pal_bank(PAL_BANK_FIRE);
            draw_shrine(g, g->shrine_x[items[i].idx], g->shrine_found[g->area][items[i].idx]);
        }
    }
    fb_set_pal_bank(PAL_BANK_FIRE);
    for (int i = 0; i < MAX_PARTS; i++) {
        const Particle *pt = &g->parts[i];
        if (!pt->active) continue;
        fb_rect((int)(pt->x - g->cam_x), (int)(pt->y - pt->z), pt->size, pt->size, pt->col);
    }
    fb_set_pal_bank(PAL_BANK_UI);
    for (int i = 0; i < MAX_FTEXT; i++) {
        const FloatText *ft = &g->ftexts[i];
        if (!ft->active) continue;
        fb_text_outline((int)(ft->x - g->cam_x), (int)ft->y, ft->text, SH_PALE, SH_INK);
    }

    draw_bottom_hud(g);
    if (g->screen == GS_SHRINE_MENU) draw_shrine_menu(g);
    else if (g->screen == GS_CHAR_MENU) draw_char_menu(g);
    else if (g->screen == GS_PAUSE) draw_pause_menu(g);
    else if (g->screen == GS_GAME_OVER) draw_game_over_screen(g);
}
