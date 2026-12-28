#ifndef SOULFIST_H
#define SOULFIST_H

#include <stdint.h>
#include <stdbool.h>

#define SOULFIST_VERSION "0.54"

#define SCREEN_W    320
#define SCREEN_H    200
#define PLAY_H      168   /* Playfield y = 0..167 */
#define HUD_Y       168   /* Classic 1990 GB Double Dragon chunky black BOTTOM HUD (y = 168..199) */
#define HUD_H       32

/* 2.5D belt-scrolling street bounds (bright #E1F8D0 flat street!) */
#define ROAD_TOP    114
#define ROAD_BOTTOM 163
#define SHRINE_Y    138   /* Middle of the playable street lane */
#define SHRINE_CLEAR_RADIUS 140.0f /* Enemies may chase inside, blocking bonfire until cleared */
#define AREA_LEN    1600  /* 100 columns of 16px tiles per area */
#define TILE_SZ     16
#define MAP_COLS    (AREA_LEN / TILE_SZ) /* 100 */

/* Exact 4-shade 1990 GB Double Dragon Mint-Teal Palette indices */
enum {
    SH_TRANSP = 0,
    SH_INK    = 1, /* #071820 (7, 24, 32)   — outlines, deep shadow, HUD bg */
    SH_TEAL   = 2, /* #336856 (51, 104, 86) — mid-dark shading */
    SH_MINT   = 3, /* #88C170 (136,193,112) — soft mint midtone */
    SH_PALE   = 4, /* #E1F8D0 (225,248,208) — bright flat street & highlights */
};

/* Input bitmask (WASD + IJKL, 2 attack buttons, NO quick-use shortcut!) */
#define IN_LEFT     (1 << 0)
#define IN_RIGHT    (1 << 1)
#define IN_UP       (1 << 2)
#define IN_DOWN     (1 << 3)
#define IN_PUNCH    (1 << 4) /* J: Arm attack / Weapon / Grab-Knee-Throw / Interact */
#define IN_KICK     (1 << 5) /* K: Leg attack / Sweep / Jump Kick */
#define IN_JMP      (1 << 6) /* L / Space: Jump */
#define IN_WPN_PREV (1 << 8) /* Q / U: Prev weapon in 10-slot bag */
#define IN_WPN_NEXT (1 << 9) /* E / O: Next weapon in 10-slot bag */
#define IN_START    (1 << 10)/* Enter: Confirm / Start */
#define IN_ESC      (1 << 11)/* Esc: Pause / Back / Quit */
#define IN_MENU     (1 << 12)/* Tab / M: In-game Equipment & Skills Screen */

/* 6 Combo-Triggered Directional Skill Slots (3 Punch J + 3 Kick K) */
typedef enum {
    SLOT_P_FWD = 0,  /* <- -> + J  or  -> -> + J */
    SLOT_P_UP,       /* dn -> up + J */
    SLOT_P_CHI,      /* dn -> fwd + J */
    SLOT_K_FWD,      /* <- -> + K  or  -> -> + K */
    SLOT_K_UP,       /* dn -> up + K */
    SLOT_K_GND,      /* dn -> fwd + K */
    SKILL_SLOTS = 6
} SkillSlot;

/* Per-game persistent elemental / behavioral modifiers for weapons & skills */
typedef enum {
    MOD_NONE = 0,
    MOD_BLAZING,     /* Burn DOT + KO burst */
    MOD_THUNDER,     /* Chain stun lightning */
    MOD_VENOM,       /* Poison +20% vuln */
    MOD_VAMPIRIC,    /* Lifesteal on hit */
    MOD_HEAVY,       /* +60% poise/stun damage */
    MOD_SWIFT,       /* Faster recovery / +1 hit */
    MOD_GIANT,       /* +40% reach / shockwave */
    MOD_CURSED,      /* +50% damage, -15% durability */
    MOD_COUNT
} ModId;

/* Weapon Classes (10 BotW/DS1-style breakable weapon templates, 10-slot bag!) */
typedef enum {
    WPN_NONE = 0,
    WPN_DAO,         /* Balanced curved blade */
    WPN_KATANA,      /* Fast high-crit katana */
    WPN_STAFF,       /* Long reach iron staff, high guard */
    WPN_HALBERD,     /* Huge reach polearm, heavy poise break */
    WPN_WHIP,        /* Very long chain whip lash */
    WPN_CLAWS,       /* Rapid multi-hit demon claws */
    WPN_HAMMER,      /* Crushing war hammer, massive stun */
    WPN_SAI,         /* Fast parry-bonus twin sai */
    WPN_BOMB,        /* Throwable explosive gourd */
    WPN_SHIELD,      /* Heavy iron buckler, armored bash */
    WPN_ODACHI,      /* Great warblade — 5-pose showcase weapon */
    WPN_CLASS_COUNT
} WeaponClass;

typedef enum {
    WZ_BEHIND = 0,
    WZ_FRONT  = 1
} WpnZOrder;

typedef enum {
    WPOSE_HOLD = 0,
    WPOSE_WINDUP,
    WPOSE_STRIKE_H,
    WPOSE_STRIKE_V,
    WPOSE_FOLLOW,
    WPOSE_COUNT
} WpnPose;

typedef enum {
    HIT_WEIGHT_LIGHT = 0,
    HIT_WEIGHT_MEDIUM,
    HIT_WEIGHT_HEAVY,
    HIT_WEIGHT_LAUNCH,
    HIT_WEIGHT_KNOCKDOWN
} HitWeight;

typedef enum {
    SWING_SLASH_H = 0,
    SWING_SLASH_V,
    SWING_THRUST,
    SWING_SPIN_360,
    SWING_WHIP_LASH,
    SWING_SLAM_AOE,
    SWING_BASH,
    SWING_THROW
} SwingShape;

typedef struct {
    uint8_t startup;
    uint8_t active;
    uint8_t recovery;
    uint8_t cancel_at;
    uint8_t swing_shape;
    uint8_t hit_weight;
    int8_t  lunge_vx;
    uint8_t reach_x;
    uint8_t depth_y;
    uint8_t min_x;
    uint8_t dmg_pct;
    uint8_t poise_dmg;
} AttackStep;

typedef struct {
    uint8_t wclass;  /* WeaponClass */
    uint8_t mod;     /* ModId (persistent per-seed!) */
    uint8_t dur;     /* Current durability (BotW-style, cannot repair!) */
    uint8_t max_dur;
    uint8_t tier;    /* 1..3 area tier */
} WeaponItem;

/* Skill Templates (farmed from enemies/elites/bosses, slotted into 6 combo slots) */
typedef enum {
    SK_NONE = 0,
    /* Punch-branch skills */
    SK_IRON_BLITZ,     /* Armored forward rush punch */
    SK_DRAGON_UPPER,   /* Rising anti-air uppercut */
    SK_CHI_WAVE,       /* Piercing crescent chi wave */
    SK_PALM_BLAST,     /* Close-range explosive shock palm */
    SK_SHADOW_DASH,    /* Phase-through backstab rush */
    SK_METEOR_FIST,    /* Rising then slamming dive fist */
    /* Kick-branch skills */
    SK_TORNADO_KICK,   /* Spinning forward dash kick */
    SK_HURRICANE_UP,   /* Rising multi-hit hurricane kick */
    SK_EARTH_STOMP,    /* Ground shockwave stun stomp */
    SK_LOTUS_SWEEP,    /* 360-degree knockdown sweep */
    SK_CRESCENT_AXE,   /* Overhead guard-crushing axe kick */
    SK_GALE_SLIDE,     /* Low sliding trip kick */
    SK_COUNT
} SkillId;

typedef struct {
    uint8_t id;      /* SkillId */
    uint8_t mod;     /* ModId */
    uint8_t level;   /* 1..3 */
} SkillItem;

/* Unique Hand-Crafted Artifacts (randomized locations per New Game!) */
#define MAX_ARTIFACTS 12
typedef enum {
    ART_MIRROR_PARRY = 0, /* Clean parries fire a chi shockwave */
    ART_BLOOD_JADE,       /* Throws heal 15% HP */
    ART_FRAGILE_MIGHT,    /* Weapon's final durability hit deals 3x explosion */
    ART_PHANTOM_SASH,     /* Every 4th hit triggers a shadow echo strike */
    ART_IRON_LOTUS,       /* +25% max poise & faster guard recovery */
    ART_SOUL_LANTERN,     /* +35% Souls gained from all enemies */
    ART_THUNDER_BELL,     /* Jump kicks call down a stun bolt */
    ART_ASHEN_HEART,      /* Survive fatal blow once per Shrine rest with 1 HP */
    ART_GHOST_STEP,       /* Longer invuln on jump & parry */
    ART_DEMON_CESTUS,     /* Bare-handed punches deal +40% damage */
    ART_SWIFT_SANDALS,    /* +22% movement speed */
    ART_CHI_VESSEL,       /* +45% Chi recovery rate */
    ART_COUNT = 12
} ArtifactId;

/* Areas & Shrines (Bonfires) */
#define NUM_AREAS 4
#define SHRIN_PER_AREA 2

typedef enum {
    AREA_SLUMS = 0,   /* Ashen Slums */
    AREA_BAMBOO,      /* Weeping Bamboo Road */
    AREA_CRYPT,       /* Sunken Crypts */
    AREA_CITADEL      /* Obsidian Citadel */
} AreaId;

/* Modular Enemy Behavior Primitives (data-driven engine scaling to 80+ enemies!) */
typedef enum {
    AI_BRAWLER = 0,   /* Close-range combo attacker */
    AI_POKER,         /* Long-range poke & retreat */
    AI_CHARGER,       /* Telegraphed forward shoulder/spear rush */
    AI_JUMPER,        /* Leaping dive-kick / ground slam */
    AI_THROWER,       /* Mid-range projectile / bomb lobber */
    AI_GUARD,         /* Shield/guard stance, counters light hits */
    AI_ASSASSIN,      /* Fast flanker, quick backstep & lunge */
    AI_BOSS_MULTI     /* Multi-phase boss with 3+ signature moves */
} AiStyle;

typedef struct {
    const char *name;
    uint8_t chassis;    /* 0=lean, 1=bulky, 2=robed, 3=armored, 4=giant */
    uint8_t headgear;   /* 0=none, 1=bandana, 2=strawhat, 3=helm, 4=hood, 5=crown */
    uint8_t wclass;     /* WeaponClass wielded & droppable! */
    uint8_t ai;         /* AiStyle */
    uint8_t drop_skill; /* SkillId droppable by this enemy */
    int hp;
    int poise;
    int dmg;
    int souls;
    float speed;
} EnemyDef;

typedef enum {
    ST_IDLE = 0,
    ST_WALK,
    ST_PUNCH1,
    ST_PUNCH2,
    ST_PUNCH3,
    ST_KICK1,
    ST_KICK2,
    ST_JUMP,
    ST_AIR_PUNCH,
    ST_AIR_KICK,
    ST_GRAB,
    ST_SKILL,
    ST_WINDUP,
    ST_CHARGE,
    ST_SLAM,
    ST_STUNNED,       /* Poise-broken / parried — open for massive riposte! */
    ST_HURT,
    ST_KNOCKDOWN,
    ST_DEAD
} ActionState;

typedef struct {
    int active;
    int is_player;
    int is_boss;
    int elite;
    int def_idx;        /* index into ENEMY_DEFS[] */
    float x, y, z;
    float vx, vy, vz;
    int facing;         /* +1 right, -1 left */
    int hp, max_hp;
    int poise, max_poise;
    int chi, max_chi;
    ActionState state;
    int state_timer;
    int anim_timer;
    int invuln;
    int hurt_flash;     /* >0 right after taking a hit: drives impact jitter & spark */
    int hit_done;
    uint16_t swing_hit_mask; /* per-swing multi-frame hit mask */
    uint8_t  hurt_pose;      /* 0=none, 1=HURT_HI (head snap), 2=HURT_LO (gut hunch) */
    uint8_t  hitstop_shake;  /* >0: vibrates ±2px & inverse silhouette during hitstop */
    uint8_t  juggle_count;   /* air-juggle counter (capped at 2) */
    uint8_t  bounced;        /* 1 after first ground bounce on knockdown */
    uint8_t  armor_flash;    /* >0: hyper-armor clank flash */
    uint8_t  wpn_swap_timer; /* >0: draw-glint + floating swap tag */
    int combo_step;
    int kick_step;
    int combo_window;
    int grab_target;
    int grab_knees;
    int thrown;
    int ai_cd;
    int next_atk;
    int boss_phase;     /* 1 or 2 (enraged at <=50% HP) */
    int boss_cycle;
    int burn_timer;
    int shock_timer;
    int venom_timer;
    int spawn_timer;    /* GB slow blink-in */
    SkillItem active_skill;
    WeaponItem held_wpn;/* for enemies: their exact droppable weapon! */
} Fighter;

typedef enum {
    DROP_WEAPON = 0,
    DROP_SKILL,
    DROP_ARTIFACT
} DropKind;

typedef struct {
    int active;
    DropKind kind;
    WeaponItem wpn;
    SkillItem skill;
    int art_id;
    float x, y, z, vz;
    int spawn_timer;
} WorldDrop;

typedef struct {
    int active;
    int owner_player;
    int kind;       /* 0=chi_wave, 1=bomb, 2=dagger/dart, 3=shockwave */
    uint8_t mod;
    uint16_t hit_mask; /* per-enemy hit bitmask so piercing projectiles hit each target once! */
    float x, y, z, vx, vz;
    int dmg, poise_dmg, life;
} Projectile;

typedef struct {
    int active;
    float x, y, z, vx, vy, vz;
    uint8_t col;
    int life, size;
} Particle;

typedef struct {
    int active;
    float x, y;
    int life;
    uint8_t col;
    char text[22];
} FloatText;

typedef enum {
    GS_TITLE = 0,
    GS_FILE_SELECT,
    GS_INTRO,
    GS_PLAYING,
    GS_CHAR_MENU,
    GS_SHRINE_MENU,
    GS_OVERWORLD,
    GS_PAUSE,
    GS_VICTORY,
    GS_GAME_OVER
} GameScreen;

#define MAX_BAG_WPNS 10
#define MAX_ENEMIES  16
#define MAX_DROPS    20
#define MAX_PROJS    16
#define MAX_PARTS    80
#define MAX_FTEXT    16
#define NUM_SAVE_SLOTS 3

typedef struct {
    int used;
    int area;
    int level;
    int souls;
    int ng_plus;
} SaveSlotInfo;

typedef struct {
    GameScreen screen;
    uint32_t world_seed;
    uint32_t rng;
    int ng_plus;
    int area;           /* 0..NUM_AREAS-1 */
    int in_boss_fight;  /* 1 = dying here NEVER drops Souls! */
    int boss_rematch;   /* 1 = fighting boss via Shrine Rematch */
    float cam_x;
    int lock_x;
    int frame;
    int hitstop;
    int shake;
    int test_arena;         /* 1 = /test.html dedicated combat feel sandbox */
    int test_wave;
    int test_respawn_timer;

    /* GB 4-step LCD fade transitions */
    int fade_level;
    int fade_timer;
    int fade_dir;
    int fade_action;    /* 1=new_game, 2=warp_area, 3=respawn_shrine */
    int pending_area;
    int pending_shrine;
    int lcd_invert;

    /* Player Soulslike progression */
    int level;
    int souls;
    int attr_vig;       /* Vigor (HP) */
    int attr_str;       /* Strength (Punch/Weapon) */
    int attr_agi;       /* Agility (Kick/Speed) */
    int attr_grd;       /* Guard (Poise/Parry) */
    int attr_spi;       /* Spirit (Skills/Chi) */
    int ashen_used;     /* Ashen Heart 1/rest trigger */

    /* Soul Lantern (classic bloodstain outside boss rooms) */
    int lantern_active;
    int lantern_dropped_this_death;
    int lantern_area;
    float lantern_x, lantern_y;
    int lantern_souls;

    /* Persistent world state */
    uint8_t shrine_found[NUM_AREAS][SHRIN_PER_AREA];
    uint8_t boss_defeated[NUM_AREAS];
    uint8_t art_collected[ART_COUNT];
    int area_art_id[NUM_AREAS];     /* randomized unique Artifact per area! */
    float area_art_x[NUM_AREAS];
    uint8_t area_mod_table[NUM_AREAS][4]; /* persistent per-seed mods per area! */
    int last_shrine_area;
    int last_shrine_idx;

    /* 10-slot BotW Weapon Bag + 6 Combo Skill Slots + Unlocked Skill Library */
    WeaponItem bag[MAX_BAG_WPNS];
    int bag_count;
    int eq_wpn;         /* -1 = bare-handed, 0..bag_count-1 = equipped */
    SkillItem skills[SKILL_SLOTS];
    uint8_t skill_owned[SK_COUNT];
    uint8_t skill_mod[SK_COUNT];
    uint8_t skill_lvl[SK_COUNT];

    /* Shrine / Character / File Select / Intro UI state */
    int menu_tab;       /* Shrine: 0=Upgrade/Rest, 1=Teleport, 2=Boss(shrine 1 only); Char: 0=Weapons, 1=Skills, 2=Relics */
    int menu_cursor;
    int menu_confirm;   /* 2-tap confirm state or skill-picker active */
    int char_pick_cursor;/* Selected skill index while equipping a skill slot */
    int active_shrine_idx;/* 0 or 1: which Bonfire was opened (Boss Rematch only at Shrine 1!) */
    int file_erase_mode;/* NES Zelda-style PLAY vs ERASE mode on File Select */
    int intro_scene;    /* 0..3 story cutscene panels before Area 1 */
    int intro_timer;
    int theme_idx;      /* Customizable 4-color theme palette index (0..THEME_COUNT-1) */
    char menu_msg[36];  /* In-modal feedback message */
    int menu_msg_timer;
    int has_save;       /* 1 if any valid save slot exists on disk */
    int save_slot;      /* Active save slot 0..NUM_SAVE_SLOTS-1 */
    SaveSlotInfo slot_info[NUM_SAVE_SLOTS];

    /* Procedural tilemap columns for current area (100 columns x 8 chunk types) */
    uint8_t map_chunk[MAP_COLS];
    float shrine_x[SHRIN_PER_AREA];

    /* Banners & combo */
    char banner_text[44];
    int banner_timer;
    int combo_hits;
    int combo_timer;

    Fighter player;
    Fighter enemies[MAX_ENEMIES];
    WorldDrop drops[MAX_DROPS];
    Projectile projs[MAX_PROJS];
    Particle parts[MAX_PARTS];
    FloatText ftexts[MAX_FTEXT];
} Game;

/* core/fb.c + platform video hooks */
extern uint8_t g_fb[SCREEN_W * SCREEN_H];
extern uint8_t g_active_pal[256][3];
void plat_vga_init(void);
void plat_vga_upload_palette(const uint8_t pal[256][3]);
void plat_vga_flip(void);
void plat_vga_shutdown(void);

#define THEME_COUNT 7
#define THEME_16C_DEMO 6
enum {
    PAL_BANK_UI    = 0,
    PAL_BANK_BG    = 1,
    PAL_BANK_HERO  = 2,
    PAL_BANK_ENEMY = 3,
    PAL_BANK_BOSS  = 4,
    PAL_BANK_FIRE  = 5,
    PAL_BANK_COUNT = 6
};

void fb_init(void);
void fb_set_theme(int theme_idx);
int  fb_get_theme(void);
const char *fb_get_theme_name(int theme_idx);
int  fb_is_16color(void);
void fb_set_16c_active(int active);
void fb_set_pal_bank(int bank);
void fb_set_gb_fade(int fade_level, int invert);
void fb_shutdown(void);
void fb_flip(void);
void fb_clear(uint8_t col);
void fb_px(int x, int y, uint8_t col);
void fb_rect(int x, int y, int w, int h, uint8_t col);
void fb_rect_outline(int x, int y, int w, int h, uint8_t fill, uint8_t border);
void fb_box(int x, int y, int w, int h, uint8_t bg);
void fb_text(int x, int y, const char *s, uint8_t col);
void fb_text_outline(int x, int y, const char *s, uint8_t col, uint8_t outline);
void fb_text_2x(int x, int y, const char *s, uint8_t col);
void fb_text_center(int y, const char *s, uint8_t col);
void fb_blit_sprite(int x, int y, const uint8_t *px, int w, int h, int flip_x, int flash, const uint8_t *remap);

/* core/input_buf.c + platform input hooks */
void input_buf_reset(void);
void input_init(void);
void input_shutdown(void);
uint16_t input_poll(void);
void input_record_frame(uint16_t cur, uint16_t prev);
int  input_detect_combo(int is_kick, int *out_dir); /* returns -1 or SkillSlot 0..5 */
#ifdef HEADLESS_TEST
void input_set_virtual(uint16_t mask);
void fb_save_ppm(const char *path);
#endif

/* platform sound hooks */
typedef enum {
    SFX_PUNCH = 0, SFX_KICK, SFX_HEAVY, SFX_PARRY, SFX_BLOCK,
    SFX_SKILL, SFX_WAVE, SFX_SHRINE, SFX_PICKUP, SFX_HURT, SFX_LEVELUP, SFX_BOSS
} SfxId;
void sound_init(void);
void sound_shutdown(void);
void sound_play(SfxId id);
void sound_tick(int mode); /* 0=off, 1=explore, 2=boss */

/* core/data.c */
extern const char *AREA_NAMES[NUM_AREAS];
extern const char *WPN_NAMES[WPN_CLASS_COUNT];
extern const char *MOD_NAMES[MOD_COUNT];
extern const char *SKILL_NAMES[SK_COUNT];
extern const char *ART_NAMES[ART_COUNT];
extern const char *ART_DESCS[ART_COUNT];
extern const int WPN_BASE_DMG[WPN_CLASS_COUNT];
extern const int WPN_BASE_DUR[WPN_CLASS_COUNT];
extern const AttackStep ODACHI_STEPS[3];
extern const EnemyDef ENEMY_DEFS[];
extern const int ENEMY_DEF_COUNT;
extern const EnemyDef BOSS_DEFS[NUM_AREAS];

/* core/tilemap.c */
void tilemap_generate_area(Game *g, int area_idx);
void tilemap_draw(const Game *g);

/* core/sprites.c */
void draw_shrine(const Game *g, float wx, int discovered);
void draw_lantern(const Game *g);
void draw_drop(const Game *g, const WorldDrop *d);
void draw_fighter(const Game *g, const Fighter *f);
void draw_projectile(const Game *g, const Projectile *pr);
void draw_bottom_hud(const Game *g);
void draw_title_screen(const Game *g);
void draw_file_select_screen(const Game *g);
void draw_intro_screen(const Game *g);
void draw_char_menu(const Game *g);
void draw_shrine_menu(const Game *g);
void draw_overworld_screen(const Game *g);
void draw_pause_menu(const Game *g);
void draw_victory_screen(const Game *g);
void draw_game_over_screen(const Game *g);

/* core/save.c */
void save_set_path(const char *path);
const char *save_get_path(void);
void save_set_active_slot(int slot);
int  save_get_active_slot(void);
void save_get_slot_info(int slot, SaveSlotInfo *out);
void save_refresh_slots(Game *g);
int  save_delete_slot(int slot);
int  game_has_save(void);
int  game_save(const Game *g);
int  game_load(Game *g);

/* core/game.c */
void game_init(Game *g);
void game_start_test_arena(Game *g);
void game_new_world(Game *g, uint32_t seed);
int  game_continue(Game *g);
int  game_shrine_blocked(const Game *g, int shrine_idx);
int  game_get_branch_skills(const Game *g, int is_kick, uint8_t out_ids[8]);
void game_update(Game *g, uint16_t inp, uint16_t prev_inp);
void game_render(const Game *g);

#endif /* SOULFIST_H */
