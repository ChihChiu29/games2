#include "soulfist.h"

const char *AREA_NAMES[NUM_AREAS] = {
    "ASHEN SLUMS",
    "BAMBOO ROAD",
    "SUNKEN CRYPT",
    "OBSIDIAN KEEP"
};

const char *WPN_NAMES[WPN_CLASS_COUNT] = {
    "FISTS", "DAO", "KATANA", "STAFF", "HALBRD",
    "WHIP", "CLAWS", "HAMMER", "SAI", "BOMB", "SHIELD", "ODACHI"
};

const char *MOD_NAMES[MOD_COUNT] = {
    "", "BLAZE", "VOLT", "VENOM", "VAMP", "HEAVY", "SWIFT", "GIANT", "CURSE"
};

const char *SKILL_NAMES[SK_COUNT] = {
    "NONE",
    "IRON BLITZ", "DRAGON UP", "CHI WAVE", "PALM BLAST", "SHADOW DASH", "METEOR FIST",
    "TORNADO KCK", "HURRICANE", "EARTH STOMP", "LOTUS SWEEP", "AXE KICK", "GALE SLIDE"
};

const char *ART_NAMES[ART_COUNT] = {
    "CHI MIRROR", "BLOOD JADE", "FRAGILE MIGHT", "PHANTOM SASH",
    "IRON LOTUS", "SOUL LANTERN", "THUNDER BELL", "ASHEN HEART",
    "GHOST STEP", "DEMON CESTUS", "SWIFT SANDAL", "CHI VESSEL"
};

const char *ART_DESCS[ART_COUNT] = {
    "FINISHERS FIRE CHI WAVE",
    "THROWS HEAL 15% MAX HP",
    "LAST WPN HIT = 3X BLAST",
    "EVERY 4TH HIT ECHO STRIKE",
    "+25% POISE + FAST REGEN",
    "+35% SOULS FROM ENEMIES",
    "JUMP KICKS CALL STUN BOLT",
    "SURVIVE KO ONCE PER REST",
    "LONGER JUMP + HURT IFRAME",
    "BARE FISTS +40% DAMAGE",
    "+22% MOVEMENT SPEED",
    "+45% CHI RECOVERY SPEED"
};

const int WPN_BASE_DMG[WPN_CLASS_COUNT] = {
    0, 10, 13, 9, 16, 11, 12, 18, 10, 28, 7, 16
};

const int WPN_BASE_DUR[WPN_CLASS_COUNT] = {
    0, 16, 12, 22, 14, 15, 14, 11, 18, 5, 26, 18
};

/* Showcase Weapon: ODACHI 3-step AttackStep frame data (weighty Double Dragon weapon cadence!) */
const AttackStep ODACHI_STEPS[3] = {
    /* P1: Horizontal Draw Slash (S:5 / A:4 / R:9) */
    { 5, 4,  9, 4, SWING_SLASH_H, HIT_WEIGHT_MEDIUM,    2, 44, 16, 28,  95, 16 },
    /* P2: Rising Reverse Slash (S:5 / A:4 / R:10) */
    { 5, 4, 10, 4, SWING_SLASH_H, HIT_WEIGHT_MEDIUM,    3, 46, 18, 28, 110, 22 },
    /* P3: Overhead Heaven Cleave (S:8 / A:5 / R:14) */
    { 8, 5, 14, 0, SWING_SLASH_V, HIT_WEIGHT_KNOCKDOWN, 4, 52, 20, 28, 150, 32 },
};

/* Data-driven Enemy Roster (24 distinct archetypes across 4 areas — authentic Double Dragon pacing!) */
const EnemyDef ENEMY_DEFS[] = {
    /* Area 0: Ashen Slums (indices 0..5) */
    { "ASH THUG",     0, 1, WPN_NONE,    AI_BRAWLER,  SK_IRON_BLITZ,   44,  30,  9,  60, 0.44f },
    { "DAO BRIGAND",  0, 1, WPN_DAO,     AI_BRAWLER,  SK_PALM_BLAST,   52,  35, 12,  80, 0.44f },
    { "CHAIN ROGUE",  2, 0, WPN_WHIP,    AI_POKER,    SK_LOTUS_SWEEP,  46,  28, 11,  85, 0.50f },
    { "IRON BRUISER", 1, 0, WPN_HAMMER,  AI_CHARGER,  SK_EARTH_STOMP,  74,  60, 16, 120, 0.38f },
    { "BOMB TOSSER",  0, 1, WPN_BOMB,    AI_THROWER,  SK_CHI_WAVE,     42,  24, 14,  90, 0.42f },
    { "BUCKLER GRD",  3, 3, WPN_SHIELD,  AI_GUARD,    SK_DRAGON_UPPER, 68,  55, 12, 115, 0.38f },

    /* Area 1: Bamboo Road (indices 6..11) */
    { "RONIN BLADE",  0, 2, WPN_KATANA,  AI_ASSASSIN, SK_SHADOW_DASH,  64,  40, 15, 130, 0.54f },
    { "STAFF MONK",   0, 2, WPN_STAFF,   AI_POKER,    SK_HURRICANE_UP, 70,  48, 13, 135, 0.48f },
    { "GALE KICKER",  0, 1, WPN_NONE,    AI_JUMPER,   SK_TORNADO_KICK, 58,  36, 14, 125, 0.54f },
    { "CLAW SHINOBI", 0, 4, WPN_CLAWS,   AI_ASSASSIN, SK_GALE_SLIDE,   56,  32, 16, 140, 0.56f },
    { "SPEAR BANDIT", 1, 2, WPN_HALBERD, AI_CHARGER,  SK_CRESCENT_AXE, 84,  65, 18, 160, 0.42f },
    { "SAI DUELIST",  0, 1, WPN_SAI,     AI_GUARD,    SK_DRAGON_UPPER, 66,  45, 15, 145, 0.50f },

    /* Area 2: Sunken Crypts (indices 12..17) */
    { "TOMB JIANGSHI",3, 3, WPN_CLAWS,   AI_JUMPER,   SK_METEOR_FIST,  82,  55, 17, 175, 0.44f },
    { "CRYPT GUARD",  3, 3, WPN_HALBERD, AI_GUARD,    SK_IRON_BLITZ,   98,  80, 19, 210, 0.38f },
    { "BONE LANCER",  0, 3, WPN_STAFF,   AI_CHARGER,  SK_TORNADO_KICK, 76,  50, 18, 185, 0.48f },
    { "VENOM ALCH",   0, 4, WPN_BOMB,    AI_THROWER,  SK_CHI_WAVE,     72,  40, 19, 190, 0.44f },
    { "GRAVE BRUTE",  4, 0, WPN_HAMMER,  AI_JUMPER,   SK_EARTH_STOMP, 120,  95, 22, 240, 0.36f },
    { "WRAITH WHIP",  2, 0, WPN_WHIP,    AI_POKER,    SK_LOTUS_SWEEP,  78,  45, 18, 195, 0.50f },

    /* Area 3: Obsidian Keep (indices 18..23) */
    { "SECT MASTER",  0, 2, WPN_KATANA,  AI_ASSASSIN, SK_SHADOW_DASH, 110,  75, 22, 260, 0.56f },
    { "DEMON MONK",   1, 1, WPN_STAFF,   AI_JUMPER,   SK_HURRICANE_UP,124,  85, 23, 280, 0.48f },
    { "OBSIDIAN KNT", 3, 3, WPN_SHIELD,  AI_GUARD,    SK_CRESCENT_AXE,138, 110, 24, 310, 0.40f },
    { "BLOOD REAPER", 0, 4, WPN_HALBERD, AI_CHARGER,  SK_METEOR_FIST, 118,  80, 25, 295, 0.50f },
    { "PYRO CULTIST", 1, 4, WPN_BOMB,    AI_THROWER,  SK_PALM_BLAST,  104,  65, 24, 275, 0.46f },
    { "IRON COLOSS",  4, 3, WPN_HAMMER,  AI_CHARGER,  SK_EARTH_STOMP, 155, 130, 27, 360, 0.36f },

    /* Showcase Enemy (index 24): IRON RONIN — 7-pose Double Dragon street duelist (chassis=5)! */
    { "IRON RONIN",   5, 2, WPN_ODACHI,  AI_BRAWLER,  SK_SHADOW_DASH,  82,  52, 14, 150, 0.44f },
};
const int ENEMY_DEF_COUNT = (int)(sizeof(ENEMY_DEFS) / sizeof(ENEMY_DEFS[0]));

/* 4 Unique Formidable Multi-Phase Bosses (1 per area, farmable via Shrine Rematch!) */
const EnemyDef BOSS_DEFS[NUM_AREAS] = {
    { "IRON OX ABOBO",  4, 0, WPN_HAMMER,  AI_BOSS_MULTI, SK_METEOR_FIST,  260, 120, 20,  650, 0.42f },
    { "MASTER CHIN",    0, 2, WPN_STAFF,   AI_BOSS_MULTI, SK_HURRICANE_UP, 340, 140, 24, 1100, 0.48f },
    { "LORD JIANGSHI",  3, 5, WPN_HALBERD, AI_BOSS_MULTI, SK_EARTH_STOMP,  440, 170, 28, 1750, 0.44f },
    { "SHADOW JIMMY",   0, 1, WPN_KATANA,  AI_BOSS_MULTI, SK_SHADOW_DASH,  560, 180, 32, 2800, 0.52f },
};
