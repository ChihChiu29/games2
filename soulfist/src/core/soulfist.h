#ifndef SOULFIST_H
#define SOULFIST_H

#include <stdint.h>
#include <stdbool.h>

#define SOULFIST_VERSION "0.112"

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
#define IN_ART      (1 << 7) /* I / L2: Weapon Art */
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

/* Weapon Classes (16 finalized classes: Fists + 15 breakable weapon classes) */
typedef enum {
    WPN_NONE = 0,
    WPN_LONGSWORD,   /* Straight Sword */
    WPN_KATANA,      /* Uchigatana */
    WPN_ODACHI,      /* Great Katana */
    WPN_CLAYMORE,    /* Greatsword */
    WPN_ESTOC,       /* Rapier */
    WPN_CLAWS,       /* Demon Claws */
    WPN_TWINBLADE,   /* Double-ended Poleblade */
    WPN_IRON_BO,     /* Iron Bo Staff */
    WPN_HALBERD,     /* Glaive */
    WPN_GREAT_AXE,   /* Executioner */
    WPN_WAR_HAMMER,  /* Great Club */
    WPN_SHIELD,      /* Iron Buckler */
    WPN_WHIP,        /* Chain Whip */
    WPN_CHAKRAM,     /* Returning Blade */
    WPN_GOURD,       /* Fire Gourd Bomb */
    WPN_CLASS_COUNT
} WeaponClass;

typedef enum {
    WBEH_NONE = 0,
    WBEH_PERSEVERANCE,          /* Fists L2: 90f Iron Poise Aura + radial stagger burst */
    WBEH_GUARD_BREAK,           /* Breaks AI_GUARD & stuns/launches */
    WBEH_GUARD_PIERCE_BACKSTEP, /* Estoc R2: backstep on startup, ignores AI_GUARD */
    WBEH_RIPOSTE_2X,            /* Claws R2/L2: 2.0x damage on ST_STUNNED */
    WBEH_WHIP_YANK,             /* Whip R1/L2: pulls non-boss foes inward */
    WBEH_BOOMERANG,             /* Chakram R2/L+J: returning boomerang projectile */
    WBEH_ORBIT_RINGS,           /* Chakram L2: spawns 120f orbiting rings */
    WBEH_BOMB_LOB,              /* Fire Gourd R1/L+J: parabolic blast lob */
    WBEH_BOMB_ROLL,             /* Fire Gourd R2: short-fuse floor roll */
    WBEH_TRIPLE_BOMB,           /* Fire Gourd L2: backhop + 3 staggered Fire Gourds */
    WBEH_VAULT_SLAM,            /* Iron Bo L2: pole-vault over foes -> slam AoE */
    WBEH_EARTHSHAKER,           /* War Hammer L2: center blast + twin fissures */
    WBEH_SHIELD_CRASH,          /* Iron Buckler L2: full-lane bulldozer sprint */
    WBEH_WARCRY_ROAR,           /* Great Axe L2: stagger roar on f4 -> guillotine */
    WBEH_UNSHEATHE,             /* Katana L2: 1.6x crit + crouch glint -> razor cut */
    WBEH_CRIT_25,               /* Katana R2: 25% crit (1.5x) */
    WBEH_DRAGON_SEVER,          /* Odachi L2: short hop -> 2-hit downward crescent */
    WBEH_LIONS_CLAW,            /* Claymore L2: armored front-flip somersault slam */
    WBEH_WHIRLWIND_PULL,        /* Twinblade L2: pulls inward ticks 1-3, launches tick 4 */
    WBEH_PHANTOM_GLAIVE         /* Halberd L2: 2-hit spin sweep + overhead tip cleave */
} WpnBehId;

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
    POSE_IDLE = 0, POSE_WALK, POSE_HURT, POSE_DOWN, POSE_KICK, POSE_AIR_KICK,
    POSE_COIL, POSE_DASH, POSE_LUNGE, POSE_RISE, POSE_SLAM, POSE_SPIN, POSE_SWEEP, POSE_RECOVER,
    POSE_COUNT /* 14 exact 1-to-1 sprites */
} BodyPoseId;

typedef enum {
    CARRY_LEAD_SWING = 0,
    CARRY_BACK_TUCK,
    CARRY_TRAIL,
    CARRY_BRACE,
    CARRY_COUNT
} WeaponCarryMode;

enum {
    PKEY_FLIP_4F        = 1 << 0, /* Toggle flip_visual every 4f (+ Z-orbit on POSE_SPIN LEAD_SWING) */
    PKEY_ADVANCE_ON_HIT = 1 << 1, /* Immediately advance to next PoseKey on melee hit confirm */
    PKEY_USE_HIT_DUR    = 1 << 2  /* Use alt_duration if skill landed a hit, else duration (whiff) */
};

typedef struct {
    int8_t  hx, hy;    /* Grip anchor in fighter sprite space (facing == +1) */
    uint8_t z_order;   /* WZ_BEHIND (0) or WZ_FRONT (1) */
    uint8_t wpose;     /* Default WpnPose (CARRY_TRAIL overrides with wpn_meta->trail_wpose) */
} PoseSocket;

typedef struct {
    uint8_t    body_sid;               /* SPR_HERO_* sprite ID */
    PoseSocket carry[CARRY_COUNT];     /* Indexed by WeaponCarryMode */
} PoseDef;

typedef struct {
    uint8_t pose;         /* BodyPoseId */
    uint8_t carry;        /* WeaponCarryMode */
    uint8_t duration;     /* Frames to hold (0 = hold while z > 0, hard safety cap 60f; skips immediately if z <= 0) */
    uint8_t alt_duration; /* Alternate duration when PKEY_USE_HIT_DUR is set and skill hit */
    uint8_t flags;        /* PKEY_* bitmask (hitboxes remain strictly driven by SkillDef/AttackStep) */
} PoseKey;

enum {
    WPN_FLAG_FRONT_CARRY = 1 << 0, /* Override POSE_IDLE LEAD_SWING to WZ_FRONT */
    WPN_FLAG_WRIST_GEAR  = 1 << 1  /* Override POSE_IDLE + POSE_COIL LEAD_SWING to WZ_FRONT */
};

typedef struct {
    uint8_t pose_sid[WPOSE_COUNT]; /* Sprite ID for each WpnPose (0..4) */
    int8_t  grip_x[WPOSE_COUNT];   /* Grip anchor X in weapon sprite space */
    int8_t  grip_y[WPOSE_COUNT];   /* Grip anchor Y in weapon sprite space */
    int8_t  tip_x[WPOSE_COUNT];    /* Tip VFX anchor X in weapon sprite space */
    int8_t  tip_y[WPOSE_COUNT];    /* Tip VFX anchor Y in weapon sprite space */
    uint8_t trail_wpose;           /* WPOSE_WINDUP or WPOSE_FOLLOW for CARRY_TRAIL */
    uint8_t flags;                 /* WPN_FLAG_* bitmask */
} WeaponSpriteMeta;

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
    uint8_t multi_hits;    /* 1 = normal; 2 = twin-hit; 4 = Estoc/Twinblade L2; 5 = Claws L2 */
    uint8_t armor_frames;  /* >0 = super-armor frames (overflow starts on tail of startup) */
    uint8_t sfx_swing;     /* SfxId for swing whoosh */
    uint8_t sfx_hit;       /* SfxId for impact */
    uint8_t pose_startup;  /* BodyPoseId during startup */
    uint8_t pose_active;   /* BodyPoseId during active */
    uint8_t pose_recovery; /* BodyPoseId during recovery */
    uint8_t carry_mode;    /* WeaponCarryMode */
    uint8_t pkey_flags;    /* PKEY_* bitmask */
    uint8_t behavior;      /* WpnBehId */
} AttackStep;

typedef struct {
    WeaponClass wclass;
    const char *name;
    uint8_t     base_dmg;
    uint8_t     base_dur;
    uint8_t     combo_len;       /* R1 (J) chain length: 1..4 */
    float       walk_speed_mult; /* Subtle weight feel: Hammer 0.90x, Claws 1.06x */
    AttackStep  r1_steps[4];     /* J (R1): Light combo chain */
    AttackStep  r2_step;         /* K (R2): Heavy / signature attack */
    AttackStep  l2_art;          /* I (L2): Built-in Weapon Art */
    uint8_t     l2_chi_cost;     /* Chi cost for Weapon Art (45..65) */
    const char *l2_name;         /* Floating callout name for Weapon Art */
    AttackStep  air_step;        /* L + J: Air weapon attack */
} WeaponDef;

typedef struct {
    uint8_t wclass;  /* WeaponClass */
    uint8_t mod;     /* ModId (persistent per-seed!) */
    uint8_t dur;     /* Current durability (BotW-style, cannot repair!) */
    uint8_t max_dur;
    uint8_t tier;    /* 1..3 area tier */
} WeaponItem;

/* Skill Templates (12 permanent hero motion arts, slotted into 6 combo slots) */
typedef enum {
    SK_NONE = 0,
    SK_SHADOW_DASH,  /* 1: SLOT_P_FWD — invuln pass-through & rear cross-up */
    SK_IRON_BLITZ,   /* 2: SLOT_P_FWD — short armored shoulder check */
    SK_DRAGON_UPPER, /* 3: SLOT_P_UP  — invuln-startup anti-air launcher */
    SK_METEOR_DROP,  /* 4: SLOT_P_UP  — steep hop -> straight-down stomp AoE */
    SK_CHI_WAVE,     /* 5: SLOT_P_CHI — fast lane-piercing crescent wave */
    SK_SHATTER_PALM, /* 6: SLOT_P_CHI — shock-cone deleting enemy projectiles */
    SK_GALE_SLIDE,   /* 7: SLOT_K_FWD — evade_high low slide & trip */
    SK_VAULT_KICK,   /* 8: SLOT_K_FWD — hit-confirm springboard back-vault */
    SK_CRESCENT_AXE, /* 9: SLOT_K_UP  — heavy overhead guard & poise crusher */
    SK_HURRICANE_UP, /* 10: SLOT_K_UP — steerable 360° 3-tick rising shredder */
    SK_LOTUS_SWEEP,  /* 11: SLOT_K_GND — instant 360° radial low knockdown */
    SK_EARTH_STOMP,  /* 12: SLOT_K_GND — delayed ground-only seismic launch ring */
    SK_COUNT = 13
} SkillId;

typedef enum {
    SK_BEH_PHASE_DASH = 0,  /* SK_SHADOW_DASH: invuln pass-through + conditional rear flip */
    SK_BEH_ARMOR_CHECK,     /* SK_IRON_BLITZ: short armored shoulder check, stops on contact */
    SK_BEH_RISING_LAUNCH,   /* SK_DRAGON_UPPER: invuln-startup vertical anti-air launcher */
    SK_BEH_STEEP_DROP,      /* SK_METEOR_DROP: vertical hop -> straight-down dive -> landing AoE */
    SK_BEH_PROJECTILE,      /* SK_CHI_WAVE: spawns piercing crescent at hero lead-hand offset */
    SK_BEH_SHOCK_CONE,      /* SK_SHATTER_PALM: mid-range cone that deletes enemy projectiles */
    SK_BEH_LOW_SLIDE,       /* SK_GALE_SLIDE: evade_high=1 low slide + ankle trip */
    SK_BEH_VAULT_KICK,      /* SK_VAULT_KICK: lunge -> back-vault on hit / punishable fall on whiff */
    SK_BEH_OVERHEAD_BREAK,  /* SK_CRESCENT_AXE: hop + high-poise overhead guard crusher */
    SK_BEH_SPIN_RISE,       /* SK_HURRICANE_UP: steerable 360° 3-tick rising shredder */
    SK_BEH_RADIAL_SWEEP,    /* SK_LOTUS_SWEEP: instant stationary 360° low knockdown */
    SK_BEH_SEISMIC_RING     /* SK_EARTH_STOMP: delayed stationary ground-only launch ring */
} SkillBehavior;

typedef struct {
    uint8_t id;             /* SkillId */
    const char *name;       /* HUD short name (<= 11 chars) */
    uint8_t slot;           /* SkillSlot (0..5) */
    uint8_t behavior;       /* SkillBehavior */
    uint8_t chi_cost;       /* Tiered 18..35 */
    uint8_t active_start;   /* 1-indexed frame active hitbox opens (0 = triggered on z<=0 landing) */
    uint8_t active_end;     /* 1-indexed frame active hitbox closes (or landing active duration) */
    uint8_t hit_interval;   /* 0 = single hit; >0 = reset swing_hit_mask every N frames */
    uint8_t invuln_start;   /* 1-indexed frame true invuln begins (0 = none / hit-conditional) */
    uint8_t invuln_frames;  /* True invuln duration */
    uint8_t armor_start;    /* 1-indexed frame hyper-armor (50% chip) begins */
    uint8_t armor_frames;   /* Hyper-armor duration (0xFF = until z <= 0 landing) */
    uint8_t evade_high;     /* 1 = immune to projectiles, ST_PUNCH1, ST_CHARGE while active */
    uint8_t hit_weight;     /* HitWeight */
    uint8_t reach_x;        /* Horizontal reach or 360° radius */
    uint8_t depth_y;        /* Z-lane depth tolerance */
    uint8_t dmg_pct;        /* % of base hero skill power (per tick for multi-hit) */
    uint8_t poise_dmg;      /* Poise damage (per tick for multi-hit) */
    uint8_t hitstop;        /* Hitstop frames */
    uint8_t shake;          /* Screen shake magnitude */
    uint8_t sfx_exec;       /* Execution SFX ID */
    uint8_t key_count;      /* 3..5 PoseKeys */
    PoseKey keys[5];        /* Exact body pose + weapon carry timeline from design/poses.md */
} SkillDef;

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
    ST_PUNCH4,
    ST_KICK1,
    ST_KICK2,
    ST_WEAPON_ART,
    ST_JUMP,
    ST_AIR_ATK,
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
    uint8_t  wpn_in_flight;  /* 1 while thrown boomerang/gourd is in flight */
    uint8_t  poise_aura_timer;  /* >0: Fists L2 Perseverance poise aura */
    uint8_t  orbit_rings_timer; /* >0: Chakram L2 orbiting rings */
    uint8_t  guard_active;      /* 1 when AI_GUARD enemy is actively guarding */
    uint8_t  atk_hit_seq;       /* Sub-hit sequence index for multi_hits steps */
    uint8_t  flip_visual;    /* 1 = render-only horizontal mirror (360-deg spins) */
    uint8_t  sk_key_idx;     /* Active PoseKey index in SKILL_DEFS[active_skill.id].keys */
    uint8_t  sk_key_timer;   /* Frames elapsed in current PoseKey */
    uint8_t  sk_elapsed;     /* 1-indexed total frames elapsed in active skill */
    uint8_t  sk_hit_landed;  /* 1 once skill hits an enemy */
    uint8_t  sk_hit_closed;  /* 1 once PKEY_ADVANCE_ON_HIT closes hitbox & rush armor */
    uint8_t  sk_landed;      /* 1 once z <= 0 landing occurs during duration==0 key */
    uint8_t  sk_land_timer;  /* Frames elapsed since landing (for active_start == 0) */
    uint8_t  sk_active_start;/* Runtime active_start (shifted by MOD_SWIFT) */
    uint8_t  sk_active_end;  /* Runtime active_end (shifted by MOD_SWIFT) */
    uint8_t  sk_invuln_start;/* Runtime invuln_start (shifted by MOD_SWIFT) */
    uint8_t  sk_armor_start; /* Runtime armor_start (shifted by MOD_SWIFT) */
    uint8_t  evade_high;     /* 1 = immune to projectiles, ST_PUNCH1, ST_CHARGE */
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
    int test_arena;         /* 0=normal, 1=1v1 duel, 2=weapon arena, 3=enemy arena */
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
    SFX_SKILL, SFX_WAVE, SFX_SHRINE, SFX_PICKUP, SFX_HURT, SFX_LEVELUP, SFX_BOSS,
    SFX_WHOOSH_LIGHT, SFX_WHOOSH_BLADE, SFX_WHOOSH_POLE, SFX_WHOOSH_HEAVY, SFX_WHIP_CRACK,
    SFX_HIT_FLESH, SFX_HIT_SLASH, SFX_HIT_POLE, SFX_HIT_CRUSH, SFX_HIT_SNAP, SFX_HIT_CLANK,
    SFX_WPN_BREAK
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
extern const WeaponDef WEAPON_DEFS[WPN_CLASS_COUNT];
const AttackStep *weapon_get_step(WeaponClass wc, ActionState st);
void weapon_effective_timings(const AttackStep *st, uint8_t mod, int *out_s, int *out_a, int *out_r);
extern const EnemyDef ENEMY_DEFS[];
extern const int ENEMY_DEF_COUNT;
extern const EnemyDef BOSS_DEFS[NUM_AREAS];
extern const PoseDef POSE_DEFS[POSE_COUNT];
extern const WeaponSpriteMeta WEAPON_SPR_META[WPN_CLASS_COUNT];
extern const SkillDef SKILL_DEFS[SK_COUNT];

/* core/tilemap.c */
void tilemap_generate_area(Game *g, int area_idx);
void tilemap_draw(const Game *g);

/* core/sprites.c */
void draw_hero_with_weapon(const Fighter *f, WeaponClass wclass,
                           int draw_x, int draw_y,
                           BodyPoseId pose, WeaponCarryMode carry,
                           int8_t hy_nudge, uint8_t flip_visual,
                           int flash, const uint8_t *remap);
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
void game_start_test_weapon_arena(Game *g);
void game_start_test_enemy_arena(Game *g);
void game_test_set_weapon(Game *g, int wpn_id);
void game_test_spawn_enemy(Game *g, int enemy_id);
void game_new_world(Game *g, uint32_t seed);
int  game_continue(Game *g);
int  game_shrine_blocked(const Game *g, int shrine_idx);
int  game_get_branch_skills(const Game *g, int is_kick, uint8_t out_ids[8]);
void game_update(Game *g, uint16_t inp, uint16_t prev_inp);
void game_render(const Game *g);

#endif /* SOULFIST_H */
