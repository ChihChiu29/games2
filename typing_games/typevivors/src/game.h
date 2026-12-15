#ifndef GAME_H
#define GAME_H

#include "platform.h"

/* Arena viewport inside the 80x50 screen:
 * Left side: x = 0..51 (52 cols, inner playable 1..50 -> 50 tiles wide)
 *            y = 0..45 (46 rows, inner playable 1..44 -> 44 tiles tall)
 * Right sidebar: x = 52..79 (28 cols), y = 0..45
 * Bottom typing bar + buffer strip: x = 0..79, y = 46..49 (4 rows)
 */
#define ARENA_X      1
#define ARENA_Y      1
#define ARENA_W      50
#define ARENA_H      44
#define SIDEBAR_X    52
#define SIDEBAR_W    28
#define TYPING_Y     46

#define MAX_BUFFERS       10
#define MAX_BUFFER_LEN    56
#define MAX_OWNED_JUTSU   20
#define MAX_ENEMIES       120
#define MAX_PROJECTILES   160
#define MAX_CLONES        12
#define MAX_GEMS          140
#define MAX_FX            96
#define MAX_FLOATS        24
#define MAX_DRAFT_CHOICES 3

typedef enum {
    STATE_TITLE = 0,
    STATE_PLAYING,
    STATE_LEVELUP,
    STATE_GAMEOVER
} GameState;

typedef enum {
    ELEM_PHYSICAL = 0,
    ELEM_FIRE,
    ELEM_WIND,
    ELEM_LIGHTNING,
    ELEM_WATER,
    ELEM_EARTH,
    ELEM_ICE
} Element;

typedef enum {
    ARCH_CHARGE = 0,     /* Typing adds charges; auto-fires while charges > 0 */
    ARCH_OVERDRIVE,      /* Typing activates fast/strong buff for X seconds */
    ARCH_STACKING,       /* Typing builds stacks -> stronger/wider/longer effect */
    ARCH_NUKE,           /* Long phrase -> massive instant impact */
    ARCH_UTILITY         /* Instant utility / mobility / summon / skill */
} JutsuArchetype;

typedef enum {
    JUTSU_ITACHI_CROW = 0,
    JUTSU_ITACHI_FIREBALL,
    JUTSU_ITACHI_AMATERASU,
    /* Discoverable subweapons */
    JUTSU_GALE_PALM,
    JUTSU_WATER_DRAGON,
    JUTSU_CHIDORI_STREAM,
    JUTSU_EIGHT_GATES,
    JUTSU_RASENGAN,
    JUTSU_EARTH_SPIKE,
    JUTSU_ICE_MIRRORS,
    JUTSU_PHOENIX_FLOWER,
    JUTSU_SHADOW_CLONE,
    JUTSU_FLYING_RAIJIN,
    JUTSU_EXPLOSIVE_TAG,
    JUTSU_CHAKRA_PULSE,
    JUTSU_KIRIN,
    JUTSU_SHINRA_TENSEI,
    JUTSU_GREAT_VORTEX,
    JUTSU_TSUKUYOMI,
    JUTSU_SUSANOO,
    JUTSU_KIND_COUNT
} JutsuKind;

typedef struct {
    JutsuKind kind;
    char name[24];
    char affix[12];
    char effect[56];
    Element element;
    JutsuArchetype arch;
    bool is_character_skill;

    int level;
    char trigger[MAX_BUFFER_LEN]; /* Fixed for the whole run once rolled */

    /* Runtime state */
    int charges;
    int max_charges;
    float buff_timer;
    float buff_duration;
    int stacks;
    int max_stacks;
    float cooldown;
    float max_cooldown;
    float fire_timer;

    /* Rolled / leveled stats */
    float damage;
    float range;
} OwnedJutsu;

typedef enum {
    DRAFT_NEW_JUTSU = 0,
    DRAFT_UPGRADE_JUTSU,
    DRAFT_ADD_BUFFER,
    DRAFT_HEAL_MAXHP
} DraftType;

typedef struct {
    DraftType type;
    OwnedJutsu jutsu;     /* For DRAFT_NEW_JUTSU */
    int owned_index;      /* For DRAFT_UPGRADE_JUTSU */
    char title[64];
    char desc[96];
} DraftChoice;

typedef struct {
    bool active;
    float x, y;
    float vx, vy;
    float hp, max_hp;
    float speed;
    float contact_dmg;
    char glyph;
    uint8_t color;
    int xp_value;
    bool is_boss;

    /* Elemental status timers */
    float fire_t;
    float water_t;
    float wind_t;
    float lightning_t;
    float earth_t;
    float ice_t;          /* Slows / freezes */
    float amaterasu_t;    /* Black flame: high DoT + spreads */
    float hit_flash_t;
} Enemy;

typedef struct {
    bool active;
    float x, y;
    float vx, vy;
    float dmg;
    float life;
    int pierce;
    Element elem;
    char glyph;
    uint8_t color;
    bool is_amaterasu;
    bool is_tag;          /* Stationary explosive tag */
    bool is_raijin;       /* Flying Raijin kunai marker */
    int hit_ids[8];       /* Enemies already pierced by this projectile */
    int hit_count;
} Projectile;

typedef struct {
    bool active;
    float x, y;
    float life;
    float fire_timer;
    bool is_decoy;        /* Crow decoy vs Shadow Clone */
    char glyph;
    uint8_t color;
} AllyUnit;

typedef struct {
    bool active;
    float x, y;
    int value;
} XpGem;

typedef struct {
    bool active;
    float x, y;
    float life;
    char glyph;
    uint8_t color;
} VisualFx;

typedef struct {
    bool active;
    float x, y;
    float life;
    char text[18];
    uint8_t color;
} FloatText;

typedef struct {
    GameState state;
    uint32_t rng;
    float elapsed;
    int kills;
    int wave;
    int reactions_triggered;
    int jutsus_cast;

    /* Player (Itachi Uchiha) */
    float px, py;
    float face_x, face_y;
    float hp, max_hp;
    float move_speed;
    float invuln_t;
    int level;
    int xp, xp_next;

    /* Click-to-move target */
    bool has_move_target;
    float target_x, target_y;

    /* Main weapon: Shuriken Mastery */
    float shuriken_timer;
    float shuriken_dmg;
    int shuriken_count;

    /* Typing buffers (1..0, index 0 = key '1', ..., index 9 = key '0') */
    int unlocked_buffers;
    int active_buffer;
    char buffers[MAX_BUFFERS][MAX_BUFFER_LEN];
    int buffer_len[MAX_BUFFERS];
    float feedback_t;
    char feedback_msg[64];
    uint8_t feedback_col;

    /* Owned skills & subweapons */
    int owned_count;
    OwnedJutsu owned[MAX_OWNED_JUTSU];
    int sidebar_scroll;

    /* Level-up draft */
    DraftChoice draft[MAX_DRAFT_CHOICES];
    int draft_count;
    float levelup_lock_t;

    /* World entities */
    float spawn_timer;
    Enemy enemies[MAX_ENEMIES];
    Projectile projs[MAX_PROJECTILES];
    AllyUnit allies[MAX_CLONES];
    XpGem gems[MAX_GEMS];
    VisualFx fx[MAX_FX];
    FloatText floats[MAX_FLOATS];

    /* Visual flash */
    float screen_flash_t;
    uint8_t screen_flash_col;
} Game;

/* RNG helper */
uint32_t game_rand(Game *g);
float    game_randf(Game *g);

/* World lifecycle */
void game_init(Game *g, uint32_t seed);
void game_start_run(Game *g);
void game_update(Game *g, float dt);

/* Renderer */
void game_render(const Game *g);

/* Element display helpers */
uint8_t     elem_color(Element e);
const char *elem_short(Element e);
const char *arch_short(JutsuArchetype a);

#endif
