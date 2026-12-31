#ifndef DDRAGE_H
#define DDRAGE_H

#include <stdint.h>
#include <stdbool.h>

#define SCREEN_W 320
#define SCREEN_H 200
#define HUD_H    28

/* Playable 2.5D road Y bounds (screen Y where feet stand) */
#define ROAD_TOP    144
#define ROAD_BOTTOM 196
#define STAGE_LEN   1600

/* GBC-inspired curated VGA palette indices */
enum {
    COL_TRANSP    = 0,
    COL_BLACK     = 1,   /* GBC crisp ink outline (#0c0c14) */
    COL_WHITE     = 2,   /* Pure bright highlight (#f8f8f0) */
    COL_CREAM     = 3,   /* Warm GBC cream (#f0e0b0) */

    /* Skin ramp (4-tone GBC) */
    COL_SKIN_HI   = 4,
    COL_SKIN_MID  = 5,
    COL_SKIN_SHD  = 6,
    COL_SKIN_DRK  = 7,

    /* Billy Cobalt Blue ramp */
    COL_BLUE_HI   = 8,
    COL_BLUE_MID  = 9,
    COL_BLUE_SHD  = 10,
    COL_BLUE_DRK  = 11,

    /* Crimson Red (Gloves, Linda, Fire, HP) */
    COL_RED_HI    = 12,
    COL_RED_MID   = 13,
    COL_RED_SHD   = 14,
    COL_RED_DRK   = 15,

    /* Emerald / Toxic Green (Roper, Toxic, HP) */
    COL_GRN_HI    = 16,
    COL_GRN_MID   = 17,
    COL_GRN_SHD   = 18,
    COL_GRN_DRK   = 19,

    /* Purple / Violet (Williams, Shadow) */
    COL_PURP_HI   = 20,
    COL_PURP_MID  = 21,
    COL_PURP_SHD  = 22,
    COL_PURP_DRK  = 23,

    /* Gold / Yellow (Stars, Elites, Electric, Hair) */
    COL_GOLD_HI   = 24,
    COL_GOLD_MID  = 25,
    COL_GOLD_SHD  = 26,
    COL_GOLD_DRK  = 27,

    /* Electric Cyan (Wave, Electric VFX, TV screen) */
    COL_CYAN_HI   = 28,
    COL_CYAN_MID  = 29,
    COL_CYAN_SHD  = 30,
    COL_CYAN_DRK  = 31,

    /* Brick / Wood / Brown (City Slums, Crates, Abobo) */
    COL_BRWN_HI   = 32,
    COL_BRWN_MID  = 33,
    COL_BRWN_SHD  = 34,
    COL_BRWN_DRK  = 35,

    /* Steel / Asphalt Gray */
    COL_GRAY_HI   = 36,
    COL_GRAY_MID  = 37,
    COL_GRAY_SHD  = 38,
    COL_GRAY_DRK  = 39,

    /* Evening Sky / City Silhouette */
    COL_SKY_TOP   = 40,
    COL_SKY_MID   = 41,
    COL_SKY_HORZ  = 42,
    COL_SKY_BLDG  = 43,

    /* Orange / Flame */
    COL_ORG_HI    = 44,
    COL_ORG_MID   = 45,
    COL_ORG_SHD   = 46,
    COL_MAGENTA   = 47,
};

/* Input bitmask */
#define IN_LEFT   (1 << 0)
#define IN_RIGHT  (1 << 1)
#define IN_UP     (1 << 2)
#define IN_DOWN   (1 << 3)
#define IN_ATK    (1 << 4)
#define IN_JMP    (1 << 5)
#define IN_STAR   (1 << 6)
#define IN_START  (1 << 7)
#define IN_ESC    (1 << 8)
#define IN_QSPEC  (1 << 9)

typedef enum {
    SPEC_NONE = 0,
    SPEC_BLITZ,      /* <- -> + A  or  -> -> + A  or  <- <- + A */
    SPEC_UPPERCUT,   /* down -> up + A */
    SPEC_WAVE,       /* down -> fwd + A */
} SpecialType;

typedef enum {
    PERK_FIRE_BLITZ = 0,
    PERK_ELEC_WAVE,
    PERK_TOXIC_STRIKE,
    PERK_RAW_POWER,
    PERK_VAMPIRIC,
    PERK_TURBO_FEET,
    PERK_SHADOW_ECHO,
    PERK_IRON_SKIN,
    PERK_GOLDEN_WPN,
    PERK_DYNAMITE_PKT,
    PERK_COMBO_FURY,
    PERK_STAR_MASTER,
    PERK_COUNT
} PerkId;

typedef enum {
    WPN_NONE = 0,
    WPN_BAT,
    WPN_PIPE,
    WPN_WHIP,
    WPN_KATANA,
    WPN_HALBERD,
    WPN_LASER,
    WPN_DYNAMITE,
    WPN_COUNT
} WeaponId;

typedef enum {
    EN_WILLIAMS = 0,
    EN_ROPER,
    EN_LINDA,
    EN_ABOBO,
    EN_COUNT
} EnemyKind;

typedef enum {
    ST_IDLE = 0,
    ST_WALK,
    ST_ATK1,
    ST_ATK2,
    ST_ATK3,
    ST_ATK4,
    ST_ELBOW,
    ST_JUMP,
    ST_JUMPKICK,
    ST_BLITZ,
    ST_UPPERCUT,
    ST_WAVE,
    ST_STAR,
    ST_GRAB,
    ST_WINDUP,
    ST_CHARGE,
    ST_SLAM,
    ST_HURT,
    ST_KNOCKDOWN,
    ST_DEAD
} ActionState;

typedef struct {
    int active;
    int is_player;
    EnemyKind kind;
    int elite;          /* 1 = golden/crimson aura + super armor */
    float x, y, z;      /* world x, road y, height z (>= 0) */
    float vx, vy, vz;
    int facing;         /* +1 right, -1 left */
    int hp, max_hp;
    ActionState state;
    int state_timer;
    int anim_timer;
    int invuln;
    int hit_done;       /* already landed hit on current attack */
    int combo_step;
    int combo_window;
    int burn_timer;
    int shock_timer;
    int toxic_timer;
    WeaponId weapon;
    int wpn_dur;
    int ai_cd;
    int grab_target;    /* enemy index grabbed by player, or -1 */
    int grab_knees;
    int special_cd;     /* cooldown frames before next free special (0 = ready) */
    int thrown;         /* 1 = flying from player throw (bowling-pin collisions!) */
    int next_atk;       /* ActionState queued after ST_WINDUP telegraph */
    int block_timer;    /* Roper guard frames */
    int boss_cycle;     /* Abobo 3-move pattern counter */
    int echo_timer;     /* Delayed Shadow Echo strike timer */
    int echo_dmg;
    int echo_dir;
    int spawn_timer;    /* GB slow appear blink-in timer */
} Fighter;

typedef enum {
    PK_NONE = 0,
    PK_FOOD_APPLE,
    PK_FOOD_CHICKEN,
    PK_STAR,
    PK_WEAPON,
    PK_BONUS_TV
} PickupKind;

typedef struct {
    int active;
    PickupKind kind;
    int sub_id;         /* WeaponId or PerkId */
    int tv_group;       /* >0 if part of a choose-1-of-3 TV set */
    float x, y, z;
    float vx, vz;
    int timer;
    int spawn_timer;    /* GB slow appear blink-in timer */
    int despawn_timer;  /* GB slow disappear blink-out timer */
} Pickup;

typedef struct {
    int active;
    int is_barrel;
    float x, y;
    int hp;
} Crate;

#define PROJ_WAVE     0
#define PROJ_DYNAMITE 1
#define PROJ_LASER    2
#define PROJ_WEAPON   3

typedef struct {
    int active;
    int owner_player;   /* 1=player, 0=enemy */
    int proj_kind;      /* PROJ_WAVE / PROJ_DYNAMITE / PROJ_LASER / PROJ_WEAPON */
    WeaponId wpn_kind;  /* for PROJ_WEAPON */
    int elem_mask;      /* bit0=fire, bit1=elec, bit2=toxic */
    float x, y, z;
    float vx, vz;
    int dmg;
    int life;
} Projectile;

typedef struct {
    int active;
    float x, y, z;
    float vx, vy, vz;
    uint8_t col;
    int life;
    int size;
} Particle;

typedef struct {
    int active;
    float x, y;
    int life;
    uint8_t col;
    char text[16];
} FloatText;

typedef enum {
    GS_TITLE = 0,
    GS_PLAYING,
    GS_STAGE_CLEAR,
    GS_GAME_OVER
} GameScreen;

#define MAX_ENEMIES 16
#define MAX_PICKUPS 24
#define MAX_CRATES  16
#define MAX_PROJS   16
#define MAX_PARTS   96
#define MAX_FTEXT   16

typedef struct {
    GameScreen screen;
    int stage;          /* 1..N (loops with escalating chaos) */
    int wave;
    int wave_spawned;
    int lock_x;         /* camera lock X during wave, or -1 */
    float cam_x;
    int score;
    int next_perk_score;
    int perk_score_step;
    int pending_perks;
    int active_tv_group;
    int tv_cooldown;
    int stars;
    int combo_hits;
    int combo_timer;
    int combo_star_given;
    int hitstop;
    int shake;
    int go_timer;
    int banner_timer;
    char banner_text[40];
    int frame;
    int crate_tvs_stage;
    uint32_t rng;

    /* Authentic Game Boy 4-step LCD fade-in / fade-out transition state */
    int fade_level;     /* 0=normal, 1..2=fading, 3=full bright GB LCD */
    int fade_timer;
    int fade_dir;       /* +1 fading out, -1 fading in, 0 idle */
    int fade_action;    /* 1=start_run, 2=next_stage */
    int lcd_invert;     /* brief GB LCD invert flash frames */

    int perks[PERK_COUNT];

    Fighter player;
    Fighter enemies[MAX_ENEMIES];
    Pickup  pickups[MAX_PICKUPS];
    Crate   crates[MAX_CRATES];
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

void vga_init(void);
void vga_set_stage_palette(int stage);
void vga_set_gb_fade(int fade_level, int invert);
void vga_shutdown(void);
void vga_flip(void);
void vga_clear(uint8_t col);
void vga_px(int x, int y, uint8_t col);
void vga_rect(int x, int y, int w, int h, uint8_t col);
void vga_rect_outline(int x, int y, int w, int h, uint8_t fill, uint8_t border);
void vga_gbc_box(int x, int y, int w, int h, uint8_t bg);
void vga_text(int x, int y, const char *s, uint8_t col);
void vga_text_shadow(int x, int y, const char *s, uint8_t col, uint8_t shd);
void vga_blit_opaque(int x, int y, const uint8_t *px, int w, int h);
void vga_blit_sprite(int x, int y, const uint8_t *px, int w, int h, int flip_x, uint8_t tint_col);
void vga_blit_sprite_outline(int x, int y, const uint8_t *px, int w, int h, int flip_x, uint8_t outline_col);
#ifdef HEADLESS_TEST
void vga_save_ppm(const char *path);
#endif

/* core/input_buf.c + platform input hooks */
void input_buf_reset(void);
void input_init(void);
void input_shutdown(void);
uint16_t input_poll(void);
void input_record_frame(uint16_t cur, uint16_t prev, int facing);
SpecialType input_detect_special(int facing, int *out_dir);
#ifdef HEADLESS_TEST
void input_set_virtual(uint16_t mask);
#endif

/* sound.c */
typedef enum {
    SFX_PUNCH = 0,
    SFX_HEAVY,
    SFX_WHOOSH,
    SFX_SPECIAL,
    SFX_WAVE,
    SFX_STAR,
    SFX_PICKUP,
    SFX_PERK,
    SFX_CRATE,
    SFX_EXPLODE,
    SFX_HURT,
    SFX_BOSS
} SfxId;
void sound_init(void);
void sound_shutdown(void);
void sound_play(SfxId id);
void sound_tick(int mode); /* 0=off, 1=stage theme, 2=boss theme */

/* sprites.c */
void draw_stage_bg(const Game *g);
void draw_crate(const Game *g, const Crate *c);
void draw_pickup(const Game *g, const Pickup *p);
void draw_fighter(const Game *g, const Fighter *f);
void draw_projectile(const Game *g, const Projectile *pr);
void draw_hud(const Game *g);
void draw_title_screen(const Game *g);
void draw_overlay_screen(const Game *g);

/* game.c */
extern const char *PERK_NAMES[PERK_COUNT];
extern const char *PERK_SHORT[PERK_COUNT];
extern const char *PERK_DESC[PERK_COUNT];
extern const char *WPN_NAMES[WPN_COUNT];
void game_init(Game *g);
void game_start_run(Game *g);
void game_update(Game *g, uint16_t inp, uint16_t prev_inp);
void game_render(const Game *g);

#endif /* DDRAGE_H */
