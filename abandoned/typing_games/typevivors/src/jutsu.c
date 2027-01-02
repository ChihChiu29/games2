#include "jutsu.h"
#include <string.h>
#include <stdio.h>

typedef struct {
    JutsuKind kind;
    const char *name;
    const char *effect;
    Element element;
    JutsuArchetype arch;
    int word_tier;      /* 0=short, 1=medium, 2=phrase, 3=nuke sentence */
    float base_dmg;
    float base_range;
    int base_charges;
    float base_buff_dur;
    int max_stacks;
    float base_cd;
} JutsuDef;

static const JutsuDef JUTSU_DEFS[JUTSU_KIND_COUNT] = {
    /* Itachi's 3 fixed character skills (word length scales with power) */
    { JUTSU_ITACHI_CROW,     "Crow Shield",   "Shield: auto-repel + decoy on hit (stacks!)",  ELEM_PHYSICAL,  ARCH_CHARGE,    0,  22.0f,  9.0f, 10, 0.0f, 0, 0.0f },
    { JUTSU_ITACHI_FIREBALL, "Fireball",      "Piercing fireball + embers + knockback",       ELEM_FIRE,      ARCH_UTILITY,   1,  28.0f, 20.0f, 0, 0.0f, 0, 2.0f },
    { JUTSU_ITACHI_AMATERASU,"Amaterasu",     "Spreading Black Flames that jump on contact",  ELEM_FIRE,      ARCH_UTILITY,   1,  20.0f, 26.0f, 0, 0.0f, 0, 5.0f },

    /* Discoverable subweapons (power strictly scales with word/sentence tier 0..4) */
    { JUTSU_GALE_PALM,       "Gale Palm",     "Charge: piercing wind blades + knockback",     ELEM_WIND,      ARCH_CHARGE,    0,  16.0f, 22.0f, 5, 0.0f, 0, 0.0f },
    { JUTSU_WATER_DRAGON,    "Water Dragon",  "Charge: wide soaking wave + pushback",         ELEM_WATER,     ARCH_CHARGE,    1,  24.0f, 22.0f, 4, 0.0f, 0, 0.0f },
    { JUTSU_CHIDORI_STREAM,  "Chidori Arc",   "Buff: wide lightning aura around center",      ELEM_LIGHTNING, ARCH_OVERDRIVE, 1,  20.0f, 14.0f, 0, 6.5f, 0, 0.0f },
    { JUTSU_EIGHT_GATES,     "Eight Gates",   "Buff: 3x Shuriken rate + +50% dmg & push",     ELEM_PHYSICAL,  ARCH_OVERDRIVE, 2,   0.0f,  0.0f, 0, 7.0f, 0, 0.0f },
    { JUTSU_RASENGAN,        "Rasengan",      "Stack: radial spiraling wind orbs + push",     ELEM_WIND,      ARCH_STACKING,  1,  26.0f, 16.0f, 0, 0.0f, 6, 0.0f },
    { JUTSU_EARTH_SPIKE,     "Earth Spike",   "Stack: erupts stone pillars (triggers Shatter)",ELEM_EARTH,    ARCH_STACKING,  0,  24.0f, 20.0f, 0, 0.0f, 6, 0.0f },
    { JUTSU_ICE_MIRRORS,     "Ice Mirrors",   "Charge: twin crystal needles that FREEZE",     ELEM_ICE,       ARCH_CHARGE,    1,  16.0f, 22.0f, 6, 0.0f, 0, 0.0f },
    { JUTSU_PHOENIX_FLOWER,  "Phoenix Fire",  "Buff: rapid 360-degree mini fireball spray",   ELEM_FIRE,      ARCH_OVERDRIVE, 1,  15.0f, 20.0f, 0, 6.0f, 0, 0.0f },
    { JUTSU_SHADOW_CLONE,    "Shadow Clone",  "Charge: perimeter @ clones lure & fire kunai", ELEM_PHYSICAL,  ARCH_CHARGE,    1,  14.0f, 16.0f, 3, 0.0f, 0, 0.0f },
    { JUTSU_FLYING_RAIJIN,   "Flying Raijin", "Charge: flash-slash remote enemy clusters",    ELEM_LIGHTNING, ARCH_CHARGE,    2,  36.0f, 26.0f, 3, 0.0f, 0, 0.0f },
    { JUTSU_EXPLOSIVE_TAG,   "Paper Bomb",    "Charge: hurls fire-trap mines into swarms",    ELEM_FIRE,      ARCH_CHARGE,    0,  36.0f, 14.0f, 4, 0.0f, 0, 0.0f },
    { JUTSU_CHAKRA_PULSE,    "Chakra Pulse",  "Buff: heals HP, +25% XP & radial knockback",   ELEM_PHYSICAL,  ARCH_OVERDRIVE, 0,  14.0f, 12.0f, 0, 6.0f, 0, 0.0f },
    { JUTSU_GREAT_VORTEX,    "Great Vortex",  "NUKE: tidal flood soaking & pushing arena",    ELEM_WATER,     ARCH_NUKE,      2,  52.0f, 28.0f, 0, 0.0f, 0, 0.0f },
    { JUTSU_KIRIN,           "Kirin Storm",   "NUKE: heaven lightning hits EVERY enemy!",     ELEM_LIGHTNING, ARCH_NUKE,      3,  95.0f, 36.0f, 0, 0.0f, 0, 0.0f },
    { JUTSU_SHINRA_TENSEI,   "Almighty Push", "NUKE: blasts ALL foes to walls (Shatters!)",   ELEM_PHYSICAL,  ARCH_NUKE,      3,  80.0f, 36.0f, 0, 0.0f, 0, 0.0f },
    { JUTSU_TSUKUYOMI,       "Tsukuyomi",     "NUKE: freezes ALL foes in crimson illusion",   ELEM_ICE,       ARCH_NUKE,      3,  70.0f, 36.0f, 0, 0.0f, 0, 0.0f },
    { JUTSU_SUSANOO,         "Susanoo Purge", "FORBIDDEN: 140 DMG all + push +2 Crow Shd!",   ELEM_FIRE,      ARCH_NUKE,      4, 140.0f, 40.0f, 0, 0.0f, 0, 0.0f }
};

/* Strictly lowercase letters + spaces (no digits 0-9, since 1-0 switch buffers) */
static const char *WORDS_SHORT[] = {
    "gale", "mist", "volt", "fang", "seal", "kunai", "dash", "gust",
    "spark", "frost", "stone", "flame", "surge", "claw", "haze", "bolt",
    "wave", "ash", "wind", "mud", "ice", "tag", "spin", "cut",
    "veil", "leaf", "zen", "kai", "jin", "rin"
};
#define WORDS_SHORT_N (int)(sizeof(WORDS_SHORT) / sizeof(WORDS_SHORT[0]))

static const char *WORDS_MEDIUM[] = {
    "chidori", "rasengan", "katon", "futon", "raiton", "suiton", "doton",
    "hyoton", "shuriken", "bunshin", "kawarimi", "sharingan", "byakugan",
    "cyclone", "tempest", "blizzard", "thunder", "tsunami", "inferno",
    "phantom", "mirage", "eclipse", "vortex", "shatter", "crimson",
    "serpent", "dragon", "phoenix", "raijin", "chakra", "shinobi"
};
#define WORDS_MEDIUM_N (int)(sizeof(WORDS_MEDIUM) / sizeof(WORDS_MEDIUM[0]))

static const char *WORDS_PHRASE[] = {
    "water vortex", "hidden mist", "wild storm", "iron wall",
    "black flame", "frost mirror", "wind blade", "thunder fang",
    "shadow step", "lotus bloom", "crimson eye", "silver flash",
    "earth quake", "spirit surge", "dragon roar", "silent Fang"
};
#define WORDS_PHRASE_N (int)(sizeof(WORDS_PHRASE) / sizeof(WORDS_PHRASE[0]))

static const char *WORDS_NUKE[] = {
    "heavens roar with thunder",
    "know pain almighty push",
    "enter the crimson moon",
    "unleash the dragon storm",
    "shatter the endless night",
    "fall into eternal shadow",
    "let the sky burn bright",
    "seal of the nine tails",
    "wrath of the hidden leaf",
    "silent blade of eclipse"
};
#define WORDS_NUKE_N (int)(sizeof(WORDS_NUKE) / sizeof(WORDS_NUKE[0]))

static const char *WORDS_EPIC[] = {
    "awaken the crimson blade of susanoo",
    "pierce the heavens with eternal flame",
    "call down the wrath of the Uchiha clan",
    "break the sky and consume all shadows",
    "seal the world inside the crimson moon",
    "unleash the forbidden storm of lightning"
};
#define WORDS_EPIC_N (int)(sizeof(WORDS_EPIC) / sizeof(WORDS_EPIC[0]))

typedef struct {
    const char *name;
    float dmg_mult;
    float range_mult;
    int charge_bonus;
    int tier_delta; /* -1 easier word, +1 harder word for stronger stats */
} AffixDef;

static const AffixDef AFFIXES[] = {
    { "",        1.00f, 1.00f,  0,  0 },
    { "Swift",   0.95f, 1.00f,  1, -1 },
    { "Fierce",  1.35f, 1.00f,  0,  1 },
    { "Wide",    1.05f, 1.35f,  0,  0 },
    { "Twin",    1.15f, 1.10f,  2,  0 },
    { "Cursed",  1.60f, 1.20f,  1,  1 }
};
#define AFFIX_N (int)(sizeof(AFFIXES) / sizeof(AFFIXES[0]))

static bool trigger_in_use(const Game *g, const char *trig)
{
    int i;
    for (i = 0; i < g->owned_count; i++) {
        if (strcmp(g->owned[i].trigger, trig) == 0) return true;
    }
    for (i = 0; i < g->draft_count; i++) {
        if (g->draft[i].type == DRAFT_NEW_JUTSU &&
            strcmp(g->draft[i].jutsu.trigger, trig) == 0) {
            return true;
        }
    }
    return false;
}

static void pick_unique_trigger(Game *g, int tier, char *out, size_t out_sz)
{
    const char **pool;
    int count;
    int tries;

    if (tier < 0) tier = 0;
    if (tier > 4) tier = 4;

    if (tier == 0)      { pool = WORDS_SHORT;  count = WORDS_SHORT_N; }
    else if (tier == 1) { pool = WORDS_MEDIUM; count = WORDS_MEDIUM_N; }
    else if (tier == 2) { pool = WORDS_PHRASE; count = WORDS_PHRASE_N; }
    else if (tier == 3) { pool = WORDS_NUKE;   count = WORDS_NUKE_N; }
    else                { pool = WORDS_EPIC;   count = WORDS_EPIC_N; }

    for (tries = 0; tries < 40; tries++) {
        const char *cand = pool[game_rand(g) % (uint32_t)count];
        /* Lowercase copy */
        char tmp[MAX_BUFFER_LEN];
        size_t i = 0;
        while (cand[i] && i + 1 < sizeof(tmp)) {
            char c = cand[i];
            if (c >= 'A' && c <= 'Z') c = (char)(c - 'A' + 'a');
            tmp[i++] = c;
        }
        tmp[i] = '\0';
        if (!trigger_in_use(g, tmp)) {
            snprintf(out, out_sz, "%s", tmp);
            return;
        }
    }

    /* Deterministic fallback: combine two short words, guaranteed unique */
    int a, b;
    for (a = 0; a < WORDS_SHORT_N; a++) {
        for (b = 0; b < WORDS_SHORT_N; b++) {
            char tmp[MAX_BUFFER_LEN];
            snprintf(tmp, sizeof(tmp), "%s %s", WORDS_SHORT[a], WORDS_SHORT[b]);
            if (!trigger_in_use(g, tmp)) {
                snprintf(out, out_sz, "%s", tmp);
                return;
            }
        }
    }
    snprintf(out, out_sz, "jutsu %s", WORDS_SHORT[0]);
}

static void init_from_def(OwnedJutsu *j, const JutsuDef *d, bool is_char)
{
    memset(j, 0, sizeof(*j));
    j->kind = d->kind;
    snprintf(j->name, sizeof(j->name), "%s", d->name);
    snprintf(j->effect, sizeof(j->effect), "%s", d->effect);
    j->element = d->element;
    j->arch = d->arch;
    j->is_character_skill = is_char;
    j->level = 1;
    j->max_charges = d->base_charges;
    j->charges = (d->arch == ARCH_CHARGE) ? d->base_charges : 0;
    j->buff_duration = d->base_buff_dur;
    j->max_stacks = d->max_stacks;
    j->max_cooldown = d->base_cd;
    j->damage = d->base_dmg;
    j->range = d->base_range;
}

void jutsu_init_itachi(Game *g)
{
    g->owned_count = 0;

    /* Skill 1: Crow Substitution Shield (starts at 1 banked charge, up to 10+) */
    init_from_def(&g->owned[0], &JUTSU_DEFS[JUTSU_ITACHI_CROW], true);
    g->owned[0].charges = 1;
    snprintf(g->owned[0].trigger, sizeof(g->owned[0].trigger), "crow");

    /* Skill 2: Fireball Jutsu */
    init_from_def(&g->owned[1], &JUTSU_DEFS[JUTSU_ITACHI_FIREBALL], true);
    snprintf(g->owned[1].trigger, sizeof(g->owned[1].trigger), "fireball");

    /* Skill 3: Amaterasu */
    init_from_def(&g->owned[2], &JUTSU_DEFS[JUTSU_ITACHI_AMATERASU], true);
    snprintf(g->owned[2].trigger, sizeof(g->owned[2].trigger), "amaterasu");

    g->owned_count = 3;
}

static bool owns_kind(const Game *g, JutsuKind k)
{
    int i;
    for (i = 0; i < g->owned_count; i++) {
        if (g->owned[i].kind == k) return true;
    }
    return false;
}

bool jutsu_roll_random_subweapon(Game *g, OwnedJutsu *out)
{
    int first_sub = JUTSU_GALE_PALM;
    int sub_count = JUTSU_KIND_COUNT - first_sub;
    int pick = first_sub + (int)(game_rand(g) % (uint32_t)sub_count);
    /* Prefer unowned subweapon kinds 80% of the time for richer run variety */
    if ((game_rand(g) % 100) < 80) {
        int tries;
        for (tries = 0; tries < 12; tries++) {
            int cand = first_sub + (int)(game_rand(g) % (uint32_t)sub_count);
            if (!owns_kind(g, (JutsuKind)cand)) {
                pick = cand;
                break;
            }
        }
    }
    const JutsuDef *d = &JUTSU_DEFS[pick];
    const AffixDef *af = &AFFIXES[game_rand(g) % (uint32_t)AFFIX_N];

    init_from_def(out, d, false);
    if (af->name[0]) {
        snprintf(out->affix, sizeof(out->affix), "%s", af->name);
        snprintf(out->name, sizeof(out->name), "%s %s", af->name, d->name);
    }
    out->damage *= af->dmg_mult;
    out->range *= af->range_mult;
    if (out->arch == ARCH_CHARGE) {
        out->max_charges += af->charge_bonus;
        out->charges = out->max_charges;
    }

    int tier = d->word_tier + af->tier_delta;
    pick_unique_trigger(g, tier, out->trigger, sizeof(out->trigger));
    return true;
}

void jutsu_level_up(OwnedJutsu *j)
{
    j->level++;
    j->damage *= 1.25f;
    j->range *= 1.08f;
    if (j->arch == ARCH_CHARGE) {
        j->max_charges += 2;
        j->charges = j->max_charges;
    } else if (j->arch == ARCH_OVERDRIVE) {
        j->buff_duration += 1.2f;
    } else if (j->arch == ARCH_STACKING) {
        j->max_stacks += 2;
    } else if (j->arch == ARCH_UTILITY && j->max_cooldown > 1.2f) {
        j->max_cooldown *= 0.88f;
    }
}

void jutsu_build_draft(Game *g)
{
    g->draft_count = 0;

    /* Slot 0: Always offer a randomized new subweapon (if room) */
    if (g->owned_count < MAX_OWNED_JUTSU) {
        DraftChoice *c = &g->draft[g->draft_count++];
        OwnedJutsu rolled;
        memset(c, 0, sizeof(*c));
        c->type = DRAFT_NEW_JUTSU;
        jutsu_roll_random_subweapon(g, &rolled);
        c->jutsu = rolled;
        snprintf(c->title, sizeof(c->title), "NEW: %s [%s/%s]",
                 rolled.name, elem_short(rolled.element), arch_short(rolled.arch));
        snprintf(c->desc, sizeof(c->desc), "Trigger: \"%s\"", rolled.trigger);
    }

    /* Slot 1: Offer either +1 Typing Buffer (early/mid) or another new randomized jutsu */
    if (g->unlocked_buffers < MAX_BUFFERS &&
        (g->unlocked_buffers == 1 || (game_rand(g) % 100) < 38)) {
        DraftChoice *c = &g->draft[g->draft_count++];
        memset(c, 0, sizeof(*c));
        c->type = DRAFT_ADD_BUFFER;
        int next_key = (g->unlocked_buffers + 1) % 10;
        snprintf(c->title, sizeof(c->title), "+1 Typing Buffer (Key '%d')", next_key);
        snprintf(c->desc, sizeof(c->desc), "Pre-weave & swap between %d jutsu buffers!",
                 g->unlocked_buffers + 1);
    } else if (g->owned_count < MAX_OWNED_JUTSU) {
        DraftChoice *c = &g->draft[g->draft_count++];
        OwnedJutsu rolled;
        memset(c, 0, sizeof(*c));
        c->type = DRAFT_NEW_JUTSU;
        jutsu_roll_random_subweapon(g, &rolled);
        c->jutsu = rolled;
        snprintf(c->title, sizeof(c->title), "NEW: %s [%s/%s]",
                 rolled.name, elem_short(rolled.element), arch_short(rolled.arch));
        snprintf(c->desc, sizeof(c->desc), "Trigger: \"%s\"", rolled.trigger);
    }

    /* Slot 2: Level up an existing owned skill/subweapon, or heal/maxHP */
    if (g->owned_count > 0 && (game_rand(g) % 100) < 80) {
        int idx = (int)(game_rand(g) % (uint32_t)g->owned_count);
        OwnedJutsu snap = g->owned[idx];
        DraftChoice *c = &g->draft[g->draft_count++];
        memset(c, 0, sizeof(*c));
        c->type = DRAFT_UPGRADE_JUTSU;
        c->owned_index = idx;
        snprintf(c->title, sizeof(c->title), "LVL UP: %s (Lv.%d -> %d)",
                 snap.name, snap.level, snap.level + 1);
        snprintf(c->desc, sizeof(c->desc), "+25%% power, range & scaling");
    } else {
        DraftChoice *c = &g->draft[g->draft_count++];
        memset(c, 0, sizeof(*c));
        c->type = DRAFT_HEAL_MAXHP;
        snprintf(c->title, sizeof(c->title), "Chakra Recovery (+20 Max HP & Heal)");
        snprintf(c->desc, sizeof(c->desc), "Restores 50 HP and boosts Shuriken mastery");
    }
}

void jutsu_apply_draft(Game *g, int idx)
{
    if (idx < 0 || idx >= g->draft_count) return;
    DraftChoice *c = &g->draft[idx];

    if (c->type == DRAFT_NEW_JUTSU) {
        if (g->owned_count < MAX_OWNED_JUTSU) {
            g->owned[g->owned_count++] = c->jutsu;
        }
    } else if (c->type == DRAFT_UPGRADE_JUTSU) {
        if (c->owned_index >= 0 && c->owned_index < g->owned_count) {
            jutsu_level_up(&g->owned[c->owned_index]);
        }
    } else if (c->type == DRAFT_ADD_BUFFER) {
        if (g->unlocked_buffers < MAX_BUFFERS) {
            g->unlocked_buffers++;
        }
    } else if (c->type == DRAFT_HEAL_MAXHP) {
        g->max_hp += 20.0f;
        g->hp += 50.0f;
        if (g->hp > g->max_hp) g->hp = g->max_hp;
        g->shuriken_dmg += 3.0f;
    }

    /* Every 3 levels, Itachi's Shuriken Mastery gains +1 shuriken */
    g->shuriken_count = 1 + (g->level - 1) / 3;
    if (g->shuriken_count > 5) g->shuriken_count = 5;

    g->state = STATE_PLAYING;
}
