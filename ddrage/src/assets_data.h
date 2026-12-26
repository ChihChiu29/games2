#ifndef DDRAGE_ASSETS_DATA_H
#define DDRAGE_ASSETS_DATA_H

#include <stdint.h>

#define BG_STAGE1_W 1600
#define BG_STAGE1_H 172

typedef enum {
    SPR_BILLY_IDLE = 0,
    SPR_BILLY_WALK = 1,
    SPR_BILLY_PUNCH = 2,
    SPR_BILLY_KICK = 3,
    SPR_BILLY_JUMPKICK = 4,
    SPR_BILLY_BLITZ = 5,
    SPR_BILLY_UPPERCUT = 6,
    SPR_BILLY_HURT = 7,
    SPR_WILLIAMS_IDLE = 8,
    SPR_WILLIAMS_ATK = 9,
    SPR_ROPER_IDLE = 10,
    SPR_ROPER_ATK = 11,
    SPR_LINDA_IDLE = 12,
    SPR_LINDA_ATK = 13,
    SPR_ABOBO_IDLE = 14,
    SPR_ABOBO_ATK = 15,
    SPR_BILLY_PORTRAIT = 16,
    SPR_BILLY_DOWN = 17,
    SPR_WILLIAMS_DOWN = 18,
    SPR_ROPER_DOWN = 19,
    SPR_LINDA_DOWN = 20,
    SPR_ABOBO_DOWN = 21,
    SPR_WAVE_0 = 22,
    SPR_WAVE_1 = 23,
    SPR_SLASH_ARC = 24,
    SPR_WPN_BAT = 25,
    SPR_WPN_PIPE = 26,
    SPR_WPN_WHIP = 27,
    SPR_WPN_KATANA = 28,
    SPR_WPN_HALBERD = 29,
    SPR_WPN_LASER = 30,
    SPR_PROP_CRATE = 31,
    SPR_PROP_BARREL = 32,
    SPR_PROP_TV = 33,
    SPR_PROP_CHICKEN = 34,
    SPR_PROP_APPLE = 35,
    SPR_PROP_STAR = 36,
    SPR_WPN_DYNAMITE = 37,
    SPR_COUNT = 38
} SpriteId;

typedef struct {
    int w;
    int h;
    const uint8_t *px;
} SpriteDef;

extern const uint8_t ASSET_PAL_RGB[256][3];
extern const uint8_t ASSET_TITLE_PX[320 * 200];
extern const uint8_t ASSET_BG_STAGE1_PX[BG_STAGE1_W * BG_STAGE1_H];
extern const SpriteDef ASSET_SPRITES[SPR_COUNT];

#endif /* DDRAGE_ASSETS_DATA_H */
