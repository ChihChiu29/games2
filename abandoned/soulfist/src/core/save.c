#include "soulfist.h"
#include <stdio.h>
#include <string.h>

#define SAVE_MAGIC   0x31565346u /* "FSV1" */
#define SAVE_VERSION 2u

typedef struct {
    uint32_t world_seed;
    int32_t  ng_plus;
    int32_t  level;
    int32_t  souls;
    int32_t  attr_vig;
    int32_t  attr_str;
    int32_t  attr_agi;
    int32_t  attr_grd;
    int32_t  attr_spi;
    int32_t  last_shrine_area;
    int32_t  last_shrine_idx;
    int32_t  lantern_active;
    int32_t  lantern_area;
    int32_t  lantern_souls;
    float    lantern_x;
    float    lantern_y;
    uint8_t  shrine_found[NUM_AREAS][SHRIN_PER_AREA];
    uint8_t  boss_defeated[NUM_AREAS];
    uint8_t  art_collected[ART_COUNT];
    int32_t  area_art_id[NUM_AREAS];
    float    area_art_x[NUM_AREAS];
    uint8_t  area_mod_table[NUM_AREAS][4];
    WeaponItem bag[MAX_BAG_WPNS];
    int32_t  bag_count;
    int32_t  eq_wpn;
    SkillItem skills[SKILL_SLOTS];
    uint8_t  skill_owned[SK_COUNT];
    uint8_t  skill_mod[SK_COUNT];
    uint8_t  skill_lvl[SK_COUNT];
    int32_t  theme_idx;
} SavePayload;

typedef struct {
    uint32_t    magic;
    uint32_t    version;
    uint32_t    checksum;
    SavePayload data;
} SaveFile;

static char g_save_path[256] = "";
static int  g_active_slot = 0;

static void build_slot_path(int slot, char *out, size_t out_sz) {
    if (slot < 0 || slot >= NUM_SAVE_SLOTS) slot = 0;
    if (g_save_path[0]) {
        if (slot == 0) snprintf(out, out_sz, "%s", g_save_path);
        else snprintf(out, out_sz, "%s.%d", g_save_path, slot + 1);
    } else {
        /* 8.3 DOS-safe filenames: SOULSF1.SAV, SOULSF2.SAV, SOULSF3.SAV */
        snprintf(out, out_sz, "SOULSF%d.SAV", slot + 1);
    }
}

void save_set_path(const char *path) {
    if (!path || !path[0]) {
        g_save_path[0] = '\0';
        return;
    }
    snprintf(g_save_path, sizeof(g_save_path), "%s", path);
}

const char *save_get_path(void) {
    static char cur_path[272];
    build_slot_path(g_active_slot, cur_path, sizeof(cur_path));
    return cur_path;
}

void save_set_active_slot(int slot) {
    if (slot < 0) slot = 0;
    if (slot >= NUM_SAVE_SLOTS) slot = NUM_SAVE_SLOTS - 1;
    g_active_slot = slot;
}

int save_get_active_slot(void) {
    return g_active_slot;
}

static uint32_t fnv1a_32(const void *ptr, size_t len) {
    const uint8_t *p = (const uint8_t *)ptr;
    uint32_t h = 2166136261u;
    for (size_t i = 0; i < len; i++) {
        h ^= p[i];
        h *= 16777619u;
    }
    return h;
}

static int read_valid_save_path(const char *path, SaveFile *sf) {
    FILE *fp = fopen(path, "rb");
    if (!fp) return 0;
    size_t n = fread(sf, sizeof(*sf), 1, fp);
    fclose(fp);
    if (n != 1) return 0;
    if (sf->magic != SAVE_MAGIC || sf->version != SAVE_VERSION) return 0;
    if (sf->checksum != fnv1a_32(&sf->data, sizeof(sf->data))) return 0;
    return 1;
}

static int read_valid_save_slot(int slot, SaveFile *sf) {
    char path[272];
    build_slot_path(slot, path, sizeof(path));
    if (read_valid_save_path(path, sf)) return 1;
    /* Legacy fallback for slot 0 if user had an older SOULFIST.SAV */
    if (slot == 0 && !g_save_path[0]) {
        return read_valid_save_path("SOULFIST.SAV", sf);
    }
    return 0;
}

void save_get_slot_info(int slot, SaveSlotInfo *out) {
    if (!out) return;
    memset(out, 0, sizeof(*out));
    SaveFile sf;
    if (!read_valid_save_slot(slot, &sf)) return;
    out->used    = 1;
    out->area    = (sf.data.last_shrine_area >= 0 && sf.data.last_shrine_area < NUM_AREAS) ? sf.data.last_shrine_area : 0;
    out->level   = (sf.data.level >= 1) ? sf.data.level : 1;
    out->souls   = (sf.data.souls >= 0) ? sf.data.souls : 0;
    out->ng_plus = (sf.data.ng_plus >= 0) ? sf.data.ng_plus : 0;
}

void save_refresh_slots(Game *g) {
    int any = 0;
    for (int i = 0; i < NUM_SAVE_SLOTS; i++) {
        save_get_slot_info(i, &g->slot_info[i]);
        if (g->slot_info[i].used) any = 1;
    }
    g->has_save = any;
}

int save_delete_slot(int slot) {
    char path[272];
    build_slot_path(slot, path, sizeof(path));
    int ok = (remove(path) == 0);
    if (slot == 0 && !g_save_path[0]) {
        if (remove("SOULFIST.SAV") == 0) ok = 1;
    }
    return ok;
}

int game_has_save(void) {
    SaveFile sf;
    for (int i = 0; i < NUM_SAVE_SLOTS; i++) {
        if (read_valid_save_slot(i, &sf)) return 1;
    }
    return 0;
}

int game_save(const Game *g) {
    SaveFile sf;
    memset(&sf, 0, sizeof(sf));
    sf.magic   = SAVE_MAGIC;
    sf.version = SAVE_VERSION;

    SavePayload *d = &sf.data;
    d->world_seed       = g->world_seed;
    d->ng_plus          = g->ng_plus;
    d->level            = g->level;
    d->souls            = g->souls;
    d->attr_vig         = g->attr_vig;
    d->attr_str         = g->attr_str;
    d->attr_agi         = g->attr_agi;
    d->attr_grd         = g->attr_grd;
    d->attr_spi         = g->attr_spi;
    d->last_shrine_area = g->last_shrine_area;
    d->last_shrine_idx  = g->last_shrine_idx;
    d->lantern_active   = g->lantern_active;
    d->lantern_area     = g->lantern_area;
    d->lantern_souls    = g->lantern_souls;
    d->lantern_x        = g->lantern_x;
    d->lantern_y        = g->lantern_y;
    memcpy(d->shrine_found,   g->shrine_found,   sizeof(d->shrine_found));
    memcpy(d->boss_defeated,  g->boss_defeated,  sizeof(d->boss_defeated));
    memcpy(d->art_collected,  g->art_collected,  sizeof(d->art_collected));
    for (int a = 0; a < NUM_AREAS; a++) {
        d->area_art_id[a] = g->area_art_id[a];
        d->area_art_x[a]  = g->area_art_x[a];
    }
    memcpy(d->area_mod_table, g->area_mod_table, sizeof(d->area_mod_table));
    memcpy(d->bag,            g->bag,            sizeof(d->bag));
    d->bag_count = g->bag_count;
    d->eq_wpn    = g->eq_wpn;
    memcpy(d->skills,         g->skills,         sizeof(d->skills));
    memcpy(d->skill_owned,    g->skill_owned,    sizeof(d->skill_owned));
    memcpy(d->skill_mod,      g->skill_mod,      sizeof(d->skill_mod));
    memcpy(d->skill_lvl,      g->skill_lvl,      sizeof(d->skill_lvl));
    d->theme_idx = g->theme_idx;

    sf.checksum = fnv1a_32(&sf.data, sizeof(sf.data));

    char path[272];
    build_slot_path(g->save_slot, path, sizeof(path));
    FILE *fp = fopen(path, "wb");
    if (!fp) return 0;
    size_t n = fwrite(&sf, sizeof(sf), 1, fp);
    fclose(fp);
    return (n == 1) ? 1 : 0;
}

int game_load(Game *g) {
    int slot = g->save_slot;
    if (slot < 0 || slot >= NUM_SAVE_SLOTS) slot = g_active_slot;
    SaveFile sf;
    if (!read_valid_save_slot(slot, &sf)) return 0;

    const SavePayload *d = &sf.data;
    memset(g, 0, sizeof(*g));
    g->save_slot = slot;
    save_set_active_slot(slot);

    g->world_seed = d->world_seed ? d->world_seed : 0x501F157u;
    g->ng_plus    = (d->ng_plus >= 0) ? d->ng_plus : 0;
    g->level      = (d->level >= 1) ? d->level : 1;
    g->souls      = (d->souls >= 0) ? d->souls : 0;
    g->attr_vig   = (d->attr_vig >= 1) ? d->attr_vig : 1;
    g->attr_str   = (d->attr_str >= 1) ? d->attr_str : 1;
    g->attr_agi   = (d->attr_agi >= 1) ? d->attr_agi : 1;
    g->attr_grd   = (d->attr_grd >= 1) ? d->attr_grd : 1;
    g->attr_spi   = (d->attr_spi >= 1) ? d->attr_spi : 1;

    g->last_shrine_area = (d->last_shrine_area >= 0 && d->last_shrine_area < NUM_AREAS) ? d->last_shrine_area : 0;
    g->last_shrine_idx  = (d->last_shrine_idx >= 0 && d->last_shrine_idx < SHRIN_PER_AREA) ? d->last_shrine_idx : 0;

    g->lantern_active = d->lantern_active ? 1 : 0;
    g->lantern_area   = (d->lantern_area >= 0 && d->lantern_area < NUM_AREAS) ? d->lantern_area : 0;
    g->lantern_souls  = (d->lantern_souls >= 0) ? d->lantern_souls : 0;
    g->lantern_x      = (d->lantern_x >= 12.0f && d->lantern_x <= (float)(AREA_LEN - 16)) ? d->lantern_x : 122.0f;
    g->lantern_y      = (d->lantern_y >= (float)ROAD_TOP && d->lantern_y <= (float)ROAD_BOTTOM) ? d->lantern_y : 142.0f;

    memcpy(g->shrine_found,  d->shrine_found,  sizeof(g->shrine_found));
    memcpy(g->boss_defeated, d->boss_defeated, sizeof(g->boss_defeated));
    memcpy(g->art_collected, d->art_collected, sizeof(g->art_collected));
    for (int a = 0; a < NUM_AREAS; a++) {
        g->area_art_id[a] = (d->area_art_id[a] >= 0 && d->area_art_id[a] < ART_COUNT) ? d->area_art_id[a] : 0;
        g->area_art_x[a]  = (d->area_art_x[a] >= 100.0f && d->area_art_x[a] <= AREA_LEN - 100.0f) ? d->area_art_x[a] : 640.0f;
        for (int m = 0; m < 4; m++) {
            g->area_mod_table[a][m] = (d->area_mod_table[a][m] < MOD_COUNT) ? d->area_mod_table[a][m] : MOD_NONE;
        }
    }

    g->bag_count = d->bag_count;
    if (g->bag_count < 0) g->bag_count = 0;
    if (g->bag_count > MAX_BAG_WPNS) g->bag_count = MAX_BAG_WPNS;
    for (int i = 0; i < g->bag_count; i++) {
        WeaponItem w = d->bag[i];
        if (w.wclass >= WPN_CLASS_COUNT) w.wclass = WPN_LONGSWORD;
        if (w.mod >= MOD_COUNT) w.mod = MOD_NONE;
        if (w.max_dur == 0) w.max_dur = 1;
        if (w.dur > w.max_dur) w.dur = w.max_dur;
        if (w.dur == 0) w.dur = 1;
        g->bag[i] = w;
    }
    g->eq_wpn = (d->eq_wpn >= -1 && d->eq_wpn < g->bag_count) ? d->eq_wpn : (g->bag_count > 0 ? 0 : -1);

    for (int i = 0; i < SKILL_SLOTS; i++) {
        SkillItem sk = d->skills[i];
        if (sk.id >= SK_COUNT) sk.id = SK_NONE;
        if (sk.mod >= MOD_COUNT) sk.mod = MOD_NONE;
        if (sk.level == 0 && sk.id != SK_NONE) sk.level = 1;
        g->skills[i] = sk;
    }
    for (int i = 1; i < SK_COUNT; i++) {
        g->skill_owned[i] = d->skill_owned[i] ? 1 : 0;
        g->skill_mod[i]   = (d->skill_mod[i] < MOD_COUNT) ? d->skill_mod[i] : MOD_NONE;
        g->skill_lvl[i]   = (d->skill_lvl[i] >= 1 && d->skill_lvl[i] <= 3) ? d->skill_lvl[i] : (g->skill_owned[i] ? 1 : 0);
    }
    /* Ensure any equipped skills are marked owned in library */
    for (int i = 0; i < SKILL_SLOTS; i++) {
        if (g->skills[i].id != SK_NONE && g->skills[i].id < SK_COUNT) {
            g->skill_owned[g->skills[i].id] = 1;
            g->skill_mod[g->skills[i].id]   = g->skills[i].mod;
            g->skill_lvl[g->skills[i].id]   = g->skills[i].level;
        }
    }
    g->theme_idx = (d->theme_idx >= 0 && d->theme_idx < THEME_COUNT) ? d->theme_idx : 0;
    fb_set_theme(g->theme_idx);

    g->player.active = 1;
    g->player.is_player = 1;
    g->player.grab_target = -1;
    g->rng = g->world_seed ^ (uint32_t)(g->souls + g->level * 37 + 1);
    g->has_save = 1;
    return 1;
}
