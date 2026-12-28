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
    /* Spawn 1 showcase IRON RONIN (ENEMY_DEFS index 24) for 1v1 duel */
    int ronin_idx = ENEMY_DEF_COUNT - 1;
    int make_elite = (g->test_wave >= 2);
    spawn_enemy_slot(g, ronin_idx, 0, make_elite, 220.0f, 140.0f);
    g->enemies[0].spawn_timer = 10;
}

void game_start_test_arena(Game *g) {
    game_init(g);
    g->test_arena = 1;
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

    /* Equip Showcase Weapon: ODACHI (+ VOLT ODACHI & BLAZE ODACHI in bag; Q/E cycles to FISTS too) */
    g->bag_count = 3;
    g->bag[0] = (WeaponItem){ WPN_ODACHI, MOD_NONE,    99, 99, 2 };
    g->bag[1] = (WeaponItem){ WPN_ODACHI, MOD_THUNDER, 99, 99, 2 };
    g->bag[2] = (WeaponItem){ WPN_ODACHI, MOD_BLAZING, 99, 99, 2 };
    g->eq_wpn = 0;

    /* Equip starter motion skills so F-F-J (Iron Blitz) and D-U-K (Hurricane) work in /test.html! */
    g->skills[SLOT_P_FWD] = (SkillItem){ SK_IRON_BLITZ,   MOD_NONE, 1 };
    g->skills[SLOT_K_UP]  = (SkillItem){ SK_HURRICANE_UP, MOD_NONE, 1 };
    g->skill_owned[SK_IRON_BLITZ]   = 1;
    g->skill_owned[SK_HURRICANE_UP] = 1;

    g->player.active = 1;
    g->player.is_player = 1;
    g->player.grab_target = -1;
    g->player.x = 84.0f;
    g->player.y = 140.0f;
    g->player.z = 0.0f;
    g->player.facing = 1;
    g->player.state = ST_IDLE;
    recalc_player_stats(g, 1);

    spawn_test_wave(g);
    show_banner(g, "TEST ARENA: 1V1 ODACHI VS IRON RONIN");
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
    switch (id) {
        case SK_IRON_BLITZ: case SK_SHADOW_DASH: return SLOT_P_FWD;
        case SK_DRAGON_UPPER: case SK_METEOR_FIST: return SLOT_P_UP;
        case SK_CHI_WAVE: case SK_PALM_BLAST: return SLOT_P_CHI;
        case SK_TORNADO_KICK: case SK_GALE_SLIDE: return SLOT_K_FWD;
        case SK_HURRICANE_UP: case SK_CRESCENT_AXE: return SLOT_K_UP;
        default: return SLOT_K_GND;
    }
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
    /* Drop enemy's farmable Skill Scroll! */
    int sdrop_pct = e->is_boss ? 100 : (e->elite ? 55 : 14);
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

static void damage_player(Game *g, int dmg, int poise_dmg, int dir, int knock, int attacker_idx) {
    (void)poise_dmg;
    (void)attacker_idx;
    Fighter *p = &g->player;
    if (p->invuln > 0 || p->state == ST_DEAD) return;

    /* Block/Parry removed — hits apply directly.
     * Scale incoming enemy damage along the progression curve (gentler Area 0 -> lethal Area 3 & NG+). */
    {
        static const float AREA_DMG_MULT[NUM_AREAS] = { 0.72f, 0.92f, 1.12f, 1.30f };
        float ng_dmg = 1.0f + g->ng_plus * 0.25f;
        dmg = (int)(dmg * AREA_DMG_MULT[diff_area(g)] * ng_dmg);
        if (dmg < 1) dmg = 1;
    }

    p->hp -= dmg;
    p->hurt_flash = 10;
    p->grab_target = -1;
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
        if (w->wclass == WPN_WHIP) reach = 64.0f;
        else if (w->wclass == WPN_HALBERD) reach = 50.0f;
        else if (w->wclass == WPN_STAFF) reach = 44.0f;
        else if (w->wclass == WPN_KATANA) reach = 32.0f;
        else if (w->wclass == WPN_DAO) reach = 30.0f;
        else if (w->wclass == WPN_HAMMER) reach = 32.0f;
        else if (w->wclass == WPN_CLAWS) reach = 22.0f;
        else if (w->wclass == WPN_SAI) reach = 24.0f;
        else if (w->wclass == WPN_SHIELD) reach = 26.0f;

        if (w->wclass == WPN_HAMMER)  poise_dmg += 26;
        if (w->wclass == WPN_HALBERD) poise_dmg += 18;
        if (w->wclass == WPN_SHIELD)  poise_dmg += 24;
        if (w->wclass == WPN_STAFF)   poise_dmg += 14;
        if (w->wclass == WPN_KATANA && (rng_next(g) % 100) < 30) {
            dmg = (dmg * 155) / 100;
            spawn_ftext(g, p->x + p->facing * 12, p->y - 48, "CRIT!", SH_PALE);
        }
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
            int edmg = dmg;
            /* WPN_HALBERD sweet-spot polearm tip bonus! */
            if (wc == WPN_HALBERD && dx >= 26.0f) {
                edmg = (edmg * 135) / 100;
                spawn_ftext(g, e->x - 10, e->y - 46, "SWEET!", SH_PALE);
            }
            /* WPN_SAI lethal 2.2x riposte bonus on stunned/parried foes! */
            if (wc == WPN_SAI && e->state == ST_STUNNED) {
                edmg = (edmg * 220) / 100;
                spawn_ftext(g, e->x - 14, e->y - 48, "RIPOSTE!", SH_PALE);
            }
            damage_enemy(g, i, edmg, poise_dmg, knock, p->facing, mod);
            /* WPN_WHIP cracks and yanks enemy slightly toward mid-range! */
            if (wc == WPN_WHIP && e->active && e->state != ST_DEAD && !e->is_boss) {
                e->vx = -p->facing * 1.4f;
                spawn_ftext(g, e->x - 10, e->y - 44, "SNAP!", SH_PALE);
            }
            hit_any = 1;
        }
    }

    /* BotW Weapon Durability loss on hit (cannot be repaired!) */
    if (hit_any && use_wpn && g->eq_wpn >= 0 && g->eq_wpn < g->bag_count) {
        WeaponItem *w = &g->bag[g->eq_wpn];
        if (w->dur > 0) w->dur--;
        if (w->dur == 0) {
            spawn_ftext(g, p->x - 14, p->y - 44, final_blast ? "3X BREAK!" : "WPN BROKE!", SH_INK);
            sound_play(SFX_HEAVY);
            for (int k = g->eq_wpn; k + 1 < g->bag_count; k++) g->bag[k] = g->bag[k + 1];
            g->bag_count--;
            g->eq_wpn = (g->bag_count > 0) ? 0 : -1;
        }
    }
    return hit_any;
}

/* Radial 360-degree melee hit helper (for SK_PALM_BLAST, SK_LOTUS_SWEEP, SK_METEOR_FIST, SK_TORNADO_KICK) */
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

static void launch_skill(Game *g, SkillItem sk) {
    Fighter *p = &g->player;
    int cost = 28;
    if (p->chi < cost) {
        spawn_ftext(g, p->x - 12, p->y - 42, "LOW CHI!", SH_INK);
        return;
    }
    p->chi -= cost;
    p->active_skill = sk;
    p->state = ST_SKILL;
    p->hit_done = 0;
    p->state_timer = (sk.mod == MOD_SWIFT) ? 16 : 22;
    p->invuln = (sk.id == SK_SHADOW_DASH || sk.id == SK_IRON_BLITZ) ? 18 :
                (sk.id == SK_GALE_SLIDE) ? 12 : 10;
    if (sk.id == SK_DRAGON_UPPER || sk.id == SK_HURRICANE_UP) {
        p->vz = 5.4f;
        p->vx = p->facing * 1.4f;
    } else if (sk.id == SK_METEOR_FIST) {
        p->vz = 5.4f;
        p->vx = p->facing * 1.8f;
        p->state_timer = (sk.mod == MOD_SWIFT) ? 24 : 30;
    } else if (sk.id == SK_CRESCENT_AXE) {
        p->vz = 3.2f;
        p->vx = p->facing * 1.2f;
    }
    sound_play(SFX_SKILL);
    spawn_ftext(g, p->x - 18, p->y - 46, SKILL_NAMES[sk.id], SH_INK);
}

static void update_player(Game *g, uint16_t inp, uint16_t prev) {
    Fighter *p = &g->player;
    uint16_t tap = (uint16_t)(inp & ~prev);
    input_record_frame(inp, prev);

    if (p->invuln > 0) p->invuln--;
    if (p->hurt_flash > 0) p->hurt_flash--;
    if (p->wpn_swap_timer > 0) p->wpn_swap_timer--;
    if (p->combo_window > 0) p->combo_window--;
    if (p->state_timer > 0) p->state_timer--;

    /* Chi & Poise passive regeneration */
    int chi_regen = 1 + (g->attr_spi / 2) + (g->art_collected[ART_CHI_VESSEL] ? 1 : 0);
    if ((g->frame % 3) == 0 && p->chi < p->max_chi) {
        p->chi += chi_regen;
        if (p->chi > p->max_chi) p->chi = p->max_chi;
    }
    if ((g->frame % 4) == 0 && p->poise < p->max_poise) {
        p->poise += 1 + (g->art_collected[ART_IRON_LOTUS] ? 1 : 0);
        if (p->poise > p->max_poise) p->poise = p->max_poise;
    }

    /* Cycle 10-slot weapon bag with Q/E (with crisp draw-glint + floating swap tag!) */
    if ((tap & IN_WPN_NEXT) && g->bag_count > 0) {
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
            if (p->state == ST_JUMP || p->state == ST_AIR_PUNCH || p->state == ST_AIR_KICK) {
                p->state = ST_IDLE;
            }
        }
    }

    if (p->state == ST_HURT || p->state == ST_KNOCKDOWN || p->state == ST_STUNNED) {
        p->x += p->vx; p->vx *= 0.85f;
        if (p->state_timer <= 0 && p->z <= 0.0f) p->state = ST_IDLE;
        goto clamp_p;
    }

    /* Active Farmed Skill execution (all 12 skills with distinct mechanics + MOD_GIANT reach!) */
    if (p->state == ST_SKILL) {
        SkillItem sk = p->active_skill;
        int sdmg = 18 + g->attr_spi * 3 + sk.level * 4;
        float rmult = (sk.mod == MOD_GIANT) ? 1.35f : 1.0f;

        if (sk.id == SK_IRON_BLITZ) {
            p->x += p->facing * 4.2f;
            if ((p->state_timer % 5) == 0) player_melee_hit(g, 30.0f * rmult, sdmg / 2 + 2, 18, (p->state_timer <= 6), sk.mod, 0);
        } else if (sk.id == SK_SHADOW_DASH) {
            p->x += p->facing * 6.0f;
            if (!p->hit_done && p->state_timer <= 12) {
                p->hit_done = 1;
                player_radial_hit(g, 32.0f * rmult, 18.0f, (sdmg * 135) / 100, 22, 1, sk.mod);
            }
            if (p->state_timer <= 0) p->facing = -p->facing;
        } else if (sk.id == SK_GALE_SLIDE) {
            p->x += p->facing * 5.2f;
            if (!p->hit_done && p->state_timer <= 14) {
                p->hit_done = 1;
                player_melee_hit(g, 34.0f * rmult, sdmg, 20, 1, sk.mod, 0);
            }
        } else if (sk.id == SK_TORNADO_KICK) {
            p->x += p->facing * 3.4f;
            if ((p->state_timer % 5) == 0) player_radial_hit(g, 32.0f * rmult, 18.0f, sdmg / 2, 16, (p->state_timer <= 6), sk.mod);
        } else if (sk.id == SK_HURRICANE_UP) {
            if ((p->state_timer % 4) == 0) player_radial_hit(g, 34.0f * rmult, 20.0f, sdmg / 2, 16, (p->state_timer <= 5), sk.mod);
        } else if (sk.id == SK_DRAGON_UPPER) {
            if ((p->state_timer % 5) == 0) player_melee_hit(g, 30.0f * rmult, sdmg / 2 + 5, 24, 1, sk.mod, 0);
        } else if (sk.id == SK_METEOR_FIST) {
            if (p->z > 0.0f && p->vz <= 0.0f && p->vz > -5.5f) {
                p->vz = -6.5f;
                p->vx = p->facing * 2.2f;
            }
            if (!p->hit_done && p->z <= 0.0f && p->state_timer < 22) {
                p->hit_done = 1;
                g->shake = 9;
                sound_play(SFX_HEAVY);
                spawn_burst(g, p->x, p->y, 4, SH_INK, 14);
                spawn_ftext(g, p->x - 16, p->y - 44, "METEOR!", SH_PALE);
                player_radial_hit(g, 56.0f * rmult, 26.0f, sdmg + 8, 36, 1, sk.mod);
                p->state_timer = 4;
            }
        } else if (sk.id == SK_CHI_WAVE) {
            if (!p->hit_done && p->state_timer <= 12) {
                p->hit_done = 1;
                int wdmg = (sk.mod == MOD_GIANT) ? (sdmg + 6) : sdmg;
                spawn_proj(g, 1, 0, sk.mod, p->x + p->facing * 14, p->y, 12.0f, p->facing * 4.8f, wdmg, 20);
                if (sk.mod == MOD_SWIFT) {
                    spawn_proj(g, 1, 0, sk.mod, p->x + p->facing * 4, p->y, 12.0f, p->facing * 5.6f, wdmg / 2, 12);
                }
                sound_play(SFX_WAVE);
            }
        } else if (sk.id == SK_PALM_BLAST) {
            if (!p->hit_done && p->state_timer <= 12) {
                p->hit_done = 1;
                g->shake = 7;
                sound_play(SFX_HEAVY);
                spawn_burst(g, p->x + p->facing * 12, p->y, 14, SH_PALE, 14);
                spawn_ftext(g, p->x - 14, p->y - 44, "BLAST!", SH_PALE);
                player_radial_hit(g, 46.0f * rmult, 24.0f, sdmg + 6, 30, 1, sk.mod);
            }
        } else if (sk.id == SK_LOTUS_SWEEP) {
            if (!p->hit_done && p->state_timer <= 12) {
                p->hit_done = 1;
                sound_play(SFX_KICK);
                player_radial_hit(g, 42.0f * rmult, 22.0f, sdmg, 24, 1, sk.mod);
            }
        } else if (sk.id == SK_CRESCENT_AXE) {
            if (!p->hit_done && p->state_timer <= 10) {
                p->hit_done = 1;
                g->shake = 6;
                sound_play(SFX_HEAVY);
                player_melee_hit(g, 36.0f * rmult, sdmg + 8, 65, 1, sk.mod, 0);
            }
        } else if (sk.id == SK_EARTH_STOMP) {
            if (!p->hit_done && p->state_timer <= 10) {
                p->hit_done = 1;
                g->shake = 8;
                int edmg = (sk.mod == MOD_GIANT) ? (sdmg + 6) : sdmg;
                spawn_proj(g, 1, 3, sk.mod, p->x + 12, p->y, 0.0f,  3.6f, edmg, 32);
                spawn_proj(g, 1, 3, sk.mod, p->x - 12, p->y, 0.0f, -3.6f, edmg, 32);
                sound_play(SFX_HEAVY);
            }
        }
        if (p->state_timer <= 0 && p->z <= 0.0f) p->state = ST_IDLE;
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

    /* Active Melee States:
     * - Punch (J) / Equipped Weapon: EACH weapon class has unique timing, lunge, range & hit pattern!
     * - Kick  (K): deliberate, heavy, long-reach guard-breaker (16f thrust shove -> 22f wide roundhouse sweep)! */
    if (p->state == ST_PUNCH1 || p->state == ST_PUNCH2 || p->state == ST_PUNCH3) {
        WeaponClass wc = (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count)
                         ? (WeaponClass)g->bag[g->eq_wpn].wclass : WPN_NONE;

        /* Showcase Weapon: WPN_ODACHI — Data-Driven 3-Phase Multi-Frame Sweeping Hitbox + Cross-Cancel! */
        if (wc == WPN_ODACHI && g->eq_wpn >= 0 && g->eq_wpn < g->bag_count) {
            int sidx = (int)(p->state - ST_PUNCH1);
            if (sidx < 0) sidx = 0; else if (sidx > 2) sidx = 2;
            const AttackStep *st = &ODACHI_STEPS[sidx];
            int total = st->startup + st->active + st->recovery;
            int elapsed = total - p->state_timer;

            /* Forward lunge during late startup -> active */
            if (elapsed >= st->startup - 1 && elapsed < st->startup + st->active) {
                p->x += p->facing * (st->lunge_vx * 0.25f);
            }
            /* Multi-frame active sweep window with per-swing hit_mask (catches enemies across the arc!) */
            if (elapsed >= st->startup && elapsed < st->startup + st->active) {
                WeaponItem *ow = &g->bag[g->eq_wpn];
                int base_d = ((9 + g->attr_str * 3 + WPN_BASE_DMG[WPN_ODACHI] + ow->tier * 2) * st->dmg_pct) / 100;
                float reach = (float)st->reach_x * ((ow->mod == MOD_GIANT) ? 1.35f : 1.0f);
                int knock = (st->hit_weight >= HIT_WEIGHT_LAUNCH);
                int hit_now = 0;

                for (int i = 0; i < MAX_ENEMIES; i++) {
                    Fighter *e = &g->enemies[i];
                    if (!e->active || e->state == ST_DEAD || e->invuln > 0) continue;
                    if (p->swing_hit_mask & (1u << i)) continue;
                    /* Allow air-juggle on airborne knockdown foes, skip flat ground foes */
                    if (e->state == ST_KNOCKDOWN && (e->z <= 4.0f || e->juggle_count >= 2)) continue;
                    float dx = (e->x - p->x) * p->facing;
                    float dy = fabsf(e->y - p->y);
                    if (dx >= -8.0f && dx <= reach && dy <= (float)st->depth_y) {
                        int edmg = base_d;
                        int sweet = (st->min_x > 0 && dx >= (float)st->min_x);
                        if (sweet) {
                            edmg = (edmg * 135) / 100;
                            spawn_ftext(g, e->x - 10, e->y - e->z - 48, "SWEET!", SH_PALE);
                            spawn_burst(g, e->x - p->facing * 4, e->y, e->z + 20, SH_PALE, 6);
                        }
                        p->swing_hit_mask |= (uint16_t)(1u << i);
                        damage_enemy(g, i, edmg, st->poise_dmg, knock, p->facing, ow->mod);
                        if (sweet && g->hitstop < 7) g->hitstop++;
                        hit_now = 1;
                    }
                }
                /* Overhead P3 ground dust ring on final active frame */
                if (sidx == 2 && elapsed == st->startup + st->active - 1) {
                    spawn_burst(g, p->x + p->facing * 32, p->y, 2, SH_TEAL, 8);
                    if (g->shake < 4) g->shake = 4;
                }
                if (hit_now && !p->hit_done) {
                    p->hit_done = 1;
                    if (ow->dur > 0 && !g->test_arena) {
                        ow->dur--;
                        if (ow->dur == 0) {
                            spawn_ftext(g, p->x - 14, p->y - 44, "WPN BROKE!", SH_INK);
                            sound_play(SFX_HEAVY);
                            for (int k = g->eq_wpn; k + 1 < g->bag_count; k++) g->bag[k] = g->bag[k + 1];
                            g->bag_count--;
                            g->eq_wpn = (g->bag_count > 0) ? 0 : -1;
                        }
                    }
                }
            }
            /* Cross-cancel during recovery tail into next Odachi slash or K1 Kick Shove! */
            if (st->cancel_at > 0 && p->state_timer <= st->cancel_at) {
                if (tap & IN_KICK) {
                    p->kick_step = 0; p->combo_step = 2; p->combo_window = 30;
                    p->state = ST_KICK1; p->state_timer = 16; p->hit_done = 0;
                    sound_play(SFX_KICK);
                    goto clamp_p;
                } else if (tap & IN_PUNCH) {
                    int nstep = (sidx + 1) % 3;
                    const AttackStep *nst = &ODACHI_STEPS[nstep];
                    p->combo_step = nstep; p->combo_window = 28;
                    p->state = (ActionState)(ST_PUNCH1 + nstep);
                    p->state_timer = nst->startup + nst->active + nst->recovery;
                    p->hit_done = 0; p->swing_hit_mask = 0;
                    sound_play(nstep == 2 ? SFX_HEAVY : SFX_PUNCH);
                    goto clamp_p;
                }
            }
            if (p->state_timer <= 0) p->state = ST_IDLE;
            goto clamp_p;
        }

        /* Per-weapon movement lunges & armored bash frames */
        if (wc == WPN_KATANA && p->state == ST_PUNCH3 && p->state_timer >= 4 && p->state_timer <= 9) {
            p->x += p->facing * 1.6f; /* Iaido draw-cut dash! */
        } else if (wc == WPN_SHIELD && p->state_timer >= 5 && p->state_timer <= 10) {
            p->x += p->facing * 1.4f; /* Armored shield bash lunge! */
            if (p->invuln < 2) p->invuln = 2;
        } else if (wc == WPN_DAO && p->state == ST_PUNCH3 && p->state_timer >= 6 && p->state_timer <= 9) {
            p->x += p->facing * 0.8f;
        }

        int hit_at = (wc == WPN_HAMMER) ? ((p->state == ST_PUNCH2) ? 10 : 8) :
                     (wc == WPN_HALBERD) ? 8 :
                     (wc == WPN_WHIP) ? 6 :
                     (wc == WPN_STAFF) ? 7 :
                     (wc == WPN_CLAWS) ? 4 :
                     (p->state == ST_PUNCH3 ? 7 : 5);

        /* WPN_CLAWS: rapid twin-hit flurry (hits once at hit_at, and a 2nd rake 2 frames later!) */
        if (wc == WPN_CLAWS && p->hit_done == 1 && p->state_timer == hit_at - 2) {
            p->hit_done = 2;
            player_melee_hit(g, 22.0f, 7 + g->attr_str * 2, 7, (p->state == ST_PUNCH3), MOD_NONE, 1);
            sound_play(SFX_PUNCH);
        }

        if (!p->hit_done && p->state_timer <= hit_at) {
            p->hit_done = 1;
            int is_fin = (p->state == ST_PUNCH3);
            int dmg = (9 + g->attr_str * 3) + (is_fin ? 5 : 0);
            int poise = (p->state == ST_PUNCH1) ? 8 : (p->state == ST_PUNCH2 ? 10 : 18);

            if (wc == WPN_HAMMER && p->state == ST_PUNCH2) {
                /* War Hammer Hit 2: Seismic Ground Slam AoE shockwave (44x22px)! */
                WeaponItem *hw = &g->bag[g->eq_wpn];
                int hdmg = dmg + WPN_BASE_DMG[WPN_HAMMER] + hw->tier * 2 + 8;
                g->shake = 7;
                sound_play(SFX_HEAVY);
                spawn_burst(g, p->x + p->facing * 18, p->y, 4, SH_INK, 12);
                spawn_ftext(g, p->x - 14, p->y - 44, "SMASH!", SH_PALE);
                player_radial_hit(g, 44.0f, 22.0f, hdmg, 50, 1, hw->mod);
                if (hw->dur > 0 && --hw->dur == 0) {
                    spawn_ftext(g, p->x - 14, p->y - 52, "WPN BROKE!", SH_INK);
                    for (int k = g->eq_wpn; k + 1 < g->bag_count; k++) g->bag[k] = g->bag[k + 1];
                    g->bag_count--; g->eq_wpn = (g->bag_count > 0) ? 0 : -1;
                }
            } else if (wc == WPN_STAFF && p->state == ST_PUNCH3) {
                /* Bo Staff Hit 3: 360-degree crowd-control whirlwind spin! */
                WeaponItem *sw = &g->bag[g->eq_wpn];
                int sdmg = dmg + WPN_BASE_DMG[WPN_STAFF] + sw->tier * 2;
                sound_play(SFX_HEAVY);
                player_radial_hit(g, 42.0f, 20.0f, sdmg, 30, 1, sw->mod);
                if (sw->dur > 0 && --sw->dur == 0) {
                    spawn_ftext(g, p->x - 14, p->y - 44, "WPN BROKE!", SH_INK);
                    for (int k = g->eq_wpn; k + 1 < g->bag_count; k++) g->bag[k] = g->bag[k + 1];
                    g->bag_count--; g->eq_wpn = (g->bag_count > 0) ? 0 : -1;
                }
            } else if (wc == WPN_SHIELD) {
                /* Iron Buckler: Armored Shield Bash with high poise stun & shove! */
                int hit = player_melee_hit(g, 26.0f, dmg, 36, 0, MOD_NONE, 1);
                if (hit) { g->shake = 4; spawn_ftext(g, p->x + p->facing * 10, p->y - 44, "BASH!", SH_PALE); }
            } else {
                int hit = player_melee_hit(g, 23.0f, dmg, poise, is_fin || (wc == WPN_WHIP), MOD_NONE, 1);
                if (hit && wc == WPN_NONE && p->chi < p->max_chi) {
                    p->chi += 3;
                    if (p->chi > p->max_chi) p->chi = p->max_chi;
                }
                if (is_fin && g->art_collected[ART_MIRROR_PARRY]) {
                    spawn_proj(g, 1, 0, MOD_THUNDER, p->x + p->facing * 12, p->y, 12.0f, p->facing * 5.0f, 18 + g->attr_spi * 2, 22);
                    sound_play(SFX_WAVE);
                }
            }
        }
        if (p->state_timer <= 0) p->state = ST_IDLE;
        goto clamp_p;
    }
    if (p->state == ST_KICK1 || p->state == ST_KICK2) {
        /* Deliberate step-in lunge during strike frames */
        if (p->state == ST_KICK1 && p->state_timer >= 9 && p->state_timer <= 12) p->x += p->facing * 0.6f;
        if (p->state == ST_KICK2 && p->state_timer >= 11 && p->state_timer <= 15) p->x += p->facing * 0.7f;
        int hit_at = (p->state == ST_KICK2) ? 11 : 9;
        if (!p->hit_done && p->state_timer <= hit_at) {
            p->hit_done = 1;
            if (p->state == ST_KICK1) {
                /* Front Thrust Kick: long 36px reach, 28 poise (breaks AI_GUARD & shoves enemies back!) */
                player_melee_hit(g, 36.0f, 14 + g->attr_agi * 3, 28, 0, MOD_NONE, 0);
            } else {
                /* Roundhouse Sweep: wide 38px reach & 22px lane cleave, 40 poise, heavy knockdown! */
                int hit_any = 0;
                int kdmg = 21 + g->attr_agi * 3;
                for (int i = 0; i < MAX_ENEMIES; i++) {
                    Fighter *e = &g->enemies[i];
                    if (!e->active || e->state == ST_DEAD || e->state == ST_KNOCKDOWN) continue;
                    float dx = (e->x - p->x) * p->facing;
                    float dy = fabsf(e->y - p->y);
                    if (dx >= -12.0f && dx <= 38.0f && dy <= 22.0f) {
                        damage_enemy(g, i, kdmg, 40, 1, p->facing, MOD_NONE);
                        hit_any = 1;
                    }
                }
                if (hit_any) { g->shake = 4; sound_play(SFX_HEAVY); }
            }
        }
        if (p->state_timer <= 0) p->state = ST_IDLE;
        goto clamp_p;
    }

    /* Mid-air attacks: real active hit window when descending within vertical reach (z <= 24)! */
    if (p->z > 0.0f) {
        if ((tap & IN_KICK) && p->state == ST_JUMP) {
            p->state = ST_AIR_KICK; p->hit_done = 0; sound_play(SFX_KICK);
        } else if ((tap & IN_PUNCH) && p->state == ST_JUMP) {
            p->state = ST_AIR_PUNCH; p->hit_done = 0; sound_play(SFX_PUNCH);
        }
        if ((p->state == ST_AIR_KICK || p->state == ST_AIR_PUNCH) && !p->hit_done && p->z <= 28.0f) {
            if (player_melee_hit(g, 32.0f, 16 + g->attr_agi * 2, 24, 1,
                                 g->art_collected[ART_THUNDER_BELL] ? MOD_THUNDER : MOD_NONE,
                                 p->state == ST_AIR_PUNCH)) {
                p->hit_done = 1;
            }
        }
        goto clamp_p;
    }

    /* Block/Parry removed — L is now Jump! */

    /* J (Punch / Interact Shrine / Pickup Drop / Punch-Branch Combo Skills!) */
    if (tap & IN_PUNCH) {
        /* 1. Interact with Soul Bonfire (middle of lane at SHRINE_Y) */
        if (!g->in_boss_fight) {
            for (int s = 0; s < SHRIN_PER_AREA; s++) {
                if (fabsf(p->x - g->shrine_x[s]) < 34.0f && fabsf(p->y - (float)SHRINE_Y) < 22.0f) {
                    if (game_shrine_blocked(g, s)) {
                        sound_play(SFX_BLOCK);
                        show_banner(g, "CLEAR ENEMIES NEAR FIRE!");
                        goto clamp_p;
                    }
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
        /* 3. Throw Bomb Gourd if equipped (honors ART_FRAGILE_MIGHT on final durability!) */
        if (g->eq_wpn >= 0 && g->bag[g->eq_wpn].wclass == WPN_BOMB) {
            int bdmg = 36;
            if (g->bag[g->eq_wpn].dur == 1 && g->art_collected[ART_FRAGILE_MIGHT]) {
                bdmg *= 3;
                spawn_ftext(g, p->x - 16, p->y - 46, "3X BLAST!", SH_PALE);
            }
            spawn_proj(g, 1, 1, g->bag[g->eq_wpn].mod, p->x + p->facing * 12, p->y, 14.0f, p->facing * 3.2f, bdmg, 40);
            if (--g->bag[g->eq_wpn].dur == 0) {
                for (int k = g->eq_wpn; k + 1 < g->bag_count; k++) g->bag[k] = g->bag[k + 1];
                g->bag_count--; g->eq_wpn = (g->bag_count > 0) ? 0 : -1;
            }
            p->state = ST_PUNCH1;
            p->state_timer = 14;
            p->hit_done = 1;
            sound_play(SFX_SKILL);
            goto clamp_p;
        }
        /* 4. Check 3 Punch-Branch Combo Skill Slots! */
        int sdir = 0;
        int slot = input_detect_combo(0, &sdir);
        if (slot >= 0 && g->skills[slot].id != SK_NONE) {
            if ((inp & IN_RIGHT) && !(inp & IN_LEFT)) p->facing = 1;
            else if ((inp & IN_LEFT) && !(inp & IN_RIGHT)) p->facing = -1;
            else if (sdir != 0) p->facing = sdir;
            launch_skill(g, g->skills[slot]);
            goto clamp_p;
        }
        /* 5. Weapon-Distinct Attack Dispatch (every weapon class has its own combo length & tempo!) */
        WeaponClass wc = (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count)
                         ? (WeaponClass)g->bag[g->eq_wpn].wclass : WPN_NONE;
        int max_steps = (wc == WPN_WHIP || wc == WPN_SHIELD) ? 1 : ((wc == WPN_HAMMER) ? 2 : 3);
        int step = (p->combo_window > 0 && max_steps > 1) ? ((p->combo_step + 1) % max_steps) : 0;
        p->combo_step = step; p->kick_step = 1; p->combo_window = (wc == WPN_HAMMER) ? 32 : 24;
        p->state = (ActionState)(ST_PUNCH1 + step);
        int fast_bonus = (g->eq_wpn >= 0 && g->eq_wpn < g->bag_count && g->bag[g->eq_wpn].mod == MOD_SWIFT) ? 2 : 0;
        int base_t = 7;
        switch (wc) {
            case WPN_CLAWS:   base_t = (step == 2) ? 9  : 5; break;
            case WPN_SAI:     base_t = (step == 2) ? 9  : 6; break;
            case WPN_KATANA:  base_t = (step == 0) ? 6  : ((step == 1) ? 7 : 11); break;
            case WPN_DAO:     base_t = (step == 0) ? 8  : ((step == 1) ? 9 : 13); break;
            case WPN_STAFF:   base_t = (step == 0) ? 11 : ((step == 1) ? 12 : 16); break;
            case WPN_HALBERD: base_t = (step == 0) ? 13 : ((step == 1) ? 15 : 19); break;
            case WPN_WHIP:    base_t = 12; break;
            case WPN_HAMMER:  base_t = (step == 0) ? 18 : 24; break;
            case WPN_SHIELD:  base_t = 12; break;
            case WPN_ODACHI: {
                const AttackStep *ost = &ODACHI_STEPS[step < 3 ? step : 2];
                base_t = ost->startup + ost->active + ost->recovery;
                break;
            }
            default:          base_t = (step == 0) ? 7  : ((step == 1) ? 8 : 13); break;
        }
        p->state_timer = (base_t - fast_bonus > 5) ? (base_t - fast_bonus) : 5;
        p->hit_done = 0;
        p->swing_hit_mask = 0;
        sound_play((wc == WPN_HAMMER || wc == WPN_HALBERD || (wc == WPN_ODACHI && step == 2)) ? SFX_HEAVY : SFX_PUNCH);
        goto clamp_p;
    }

    /* K (Kick / Heavy Leg Attack & 3 Kick-Branch Combo Skill Slots!) */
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
        int step = (p->combo_window > 0 && p->kick_step == 0) ? 1 : 0;
        p->kick_step = step; p->combo_step = 2; p->combo_window = 30;
        p->state = step ? ST_KICK2 : ST_KICK1;
        p->state_timer = step ? 22 : 16;
        p->hit_done = 0;
        sound_play(SFX_KICK);
        goto clamp_p;
    }

    /* L / Space (Jump — classic Double Dragon arc!) */
    if (tap & IN_JMP) {
        p->state = ST_JUMP;
        p->vz = 4.6f + g->attr_agi * 0.08f;
        p->vx = (inp & IN_RIGHT) ? 1.45f : ((inp & IN_LEFT) ? -1.45f : 0.0f);
        goto clamp_p;
    }

    /* 2.5D Walking (grounded Double Dragon pace!) + Intentional Clinch Grab (on reeling/dizzy or bare-handed) */
    float spd = 1.08f + g->attr_agi * 0.03f + (g->art_collected[ART_SWIFT_SANDALS] ? 0.24f : 0.0f);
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
                                  (def->wclass == WPN_WHIP || def->wclass == WPN_HALBERD || def->wclass == WPN_STAFF) ? 42.0f : 28.0f;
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
    int lo = is_kick ? SK_TORNADO_KICK : SK_IRON_BLITZ;
    int hi = is_kick ? SK_GALE_SLIDE   : SK_METEOR_FIST;
    for (int id = lo; id <= hi; id++) {
        if (g->skill_owned[id]) out_ids[n++] = (uint8_t)id;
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

    /* /test.html Combat Arena endless wave respawn */
    if (g->test_arena) {
        int alive = 0;
        for (int i = 0; i < MAX_ENEMIES; i++) {
            if (g->enemies[i].active && g->enemies[i].state != ST_DEAD) alive++;
        }
        if (alive == 0) {
            if (g->test_respawn_timer == 0) {
                g->test_respawn_timer = 45;
                show_banner(g, "WAVE CLEARED! NEXT RONIN...");
            } else if (--g->test_respawn_timer == 0) {
                g->test_wave++;
                g->player.hp = g->player.max_hp;
                spawn_test_wave(g);
                char wb[40];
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
            pr->z += pr->vz; pr->vz -= 0.25f;
            if (pr->z <= 0.0f) { pr->z = 0.0f; pr->vz = -pr->vz * 0.4f; pr->vx *= 0.6f; }
        }
        if (pr->owner_player) {
            int bomb_hit = 0;
            for (int e = 0; e < MAX_ENEMIES; e++) {
                Fighter *en = &g->enemies[e];
                if (!en->active || en->state == ST_DEAD || en->state == ST_KNOCKDOWN) continue;
                if (pr->kind != 1 && (pr->hit_mask & (1u << e))) continue;
                if (fabsf(en->x - pr->x) < 16.0f && fabsf(en->y - pr->y) < 16.0f) {
                    if (pr->kind == 1) {
                        bomb_hit = 1;
                        break;
                    }
                    pr->hit_mask |= (uint16_t)(1u << e);
                    damage_enemy(g, e, pr->dmg, pr->poise_dmg, 1, (pr->vx >= 0) ? 1 : -1, pr->mod);
                }
            }
            if (pr->kind == 1 && (bomb_hit || pr->life <= 0)) {
                /* WPN_BOMB AoE Explosion: damages ALL enemies within 52x26px blast radius! */
                g->shake = 7;
                sound_play(SFX_HEAVY);
                spawn_burst(g, pr->x, pr->y, 10, SH_PALE, 14);
                spawn_ftext(g, pr->x - 14, pr->y - 36, "BOOM!", SH_PALE);
                for (int e = 0; e < MAX_ENEMIES; e++) {
                    Fighter *en = &g->enemies[e];
                    if (!en->active || en->state == ST_DEAD) continue;
                    if (fabsf(en->x - pr->x) <= 52.0f && fabsf(en->y - pr->y) <= 26.0f) {
                        int bdir = (en->x >= pr->x) ? 1 : -1;
                        damage_enemy(g, e, pr->dmg, pr->poise_dmg, 1, bdir, pr->mod);
                    }
                }
                pr->active = 0;
            }
        } else {
            int hit_p = (fabsf(g->player.x - pr->x) < 14.0f && fabsf(g->player.y - pr->y) < 14.0f && g->player.z < 12.0f);
            if (pr->kind == 1 && (hit_p || pr->life <= 0)) {
                /* Enemy Bomb AoE Explosion on hit OR fuse expiry! */
                g->shake = 6;
                sound_play(SFX_HEAVY);
                spawn_burst(g, pr->x, pr->y, 10, SH_PALE, 12);
                spawn_ftext(g, pr->x - 14, pr->y - 36, "BOOM!", SH_PALE);
                if (fabsf(g->player.x - pr->x) <= 44.0f && fabsf(g->player.y - pr->y) <= 22.0f && g->player.z < 16.0f) {
                    damage_player(g, pr->dmg, pr->poise_dmg, (g->player.x >= pr->x) ? 1 : -1, 1, -1);
                }
                pr->active = 0;
            } else if (hit_p) {
                damage_player(g, pr->dmg, pr->poise_dmg, (pr->vx >= 0) ? 1 : -1, 1, -1);
                pr->active = 0;
            }
        }
        if (pr->life <= 0 || pr->x < g->cam_x - 24 || pr->x > g->cam_x + SCREEN_W + 24) pr->active = 0;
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
