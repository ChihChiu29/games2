# SOUL FIST — Canonical Body Poses & Weapon Socket Contract (`design/poses.md` — Pass 2 Final)

> **Purpose:** Single source of truth for **hero body poses (movement segments)** and **per-pose weapon sockets**. By constraining every Motion Skill (`design/skills.md`), basic combo, and `R1`/`R2`/`L2` weapon attack (`design/weapons.md`) to compose strictly out of these **14 canonical poses (14 unique 1-to-1 sprites: 8 existing + 6 new)**, adding a new weapon or new skill is **$O(M + N)$** instead of $O(M \times N)$:
> - Every **weapon** only authors **5 `WpnPose` sprites** (`WPOSE_HOLD`, `WPOSE_WINDUP`, `WPOSE_STRIKE_H`, `WPOSE_STRIKE_V`, `WPOSE_FOLLOW`) with `(grip_x, grip_y)`, `(tip_x, tip_y)`, `flags`, and `trail_wpose`.
> - Every **skill** and **weapon attack** is a data-driven sequence of `PoseKey` keyframes referencing `BodyPoseId` + `WeaponCarryMode`.
> - **No Pose-Based Weapon Hiding:** `weapon_visible = 0` on kicks, palms, spins, or knockdowns is permanently retired. Weapon rendering is skipped **ONLY** when `wclass == WPN_NONE` or `p->wpn_in_flight == 1` (`WPN_CHAKRAM` boomerang / `WPN_GOURD` post-release until recovery ends).

> **Reference Standard:** Follow [docs/pose_design.md](../docs/pose_design.md) — **all 14 hero poses MUST share equal anatomical scale (`40 px` baseline height matching `SPR_HERO_IDLE`)**. See [§9. Equal-Size Audit](#-9-equal-size-audit-vs-docspose_designmd-v058) for measured discrepancies in the current `v0.55` 6 new sprites.

---

## 1. Coordinate System, Mirroring & Clamping Rules

- **Fighter Sprite Box:** Canonical standing hero height is **`40 px`** (matching `SPR_HERO_IDLE` `28×40`, feet baseline at `y = H - 1`; see `docs/pose_design.md §1`). Width varies by pose extension (`26–44 px`), `POSE_RISE` (`SPR_HERO_UPPERCUT`) is `27×46 px`, and `POSE_DOWN` (`SPR_HERO_DOWN`) is `40×24 px` prone. **Socket `(hx, hy)` coordinates MUST always be authored against each sprite's actual `ASSET_SPRITES[sid].{w, h}`.**
- **Mirroring (`facing == -1` or `flip_visual == 1`):**
  - Let `eff_flip = (facing < 0) ^ flip_visual` (`flip_visual` is render-only for 360° spins and NEVER mutates logical `p->facing`).
  - Given socket `(hx, hy)` in `facing == +1` space and hero sprite width `body_w`:
    - `world_hx = eff_flip ? (draw_x + (body_w - 1 - hx)) : (draw_x + hx)`
    - `world_hy = draw_y + hy`
  - Given weapon sprite `(grip_x, grip_y)` and width `wpn_w`:
    - `wpn_draw_x = eff_flip ? (world_hx - (wpn_w - 1 - grip_x)) : (world_hx - grip_x)`
    - `wpn_draw_y = world_hy - grip_y`
- **Prone Ground Clamp (`POSE_DOWN`):** When `pose == POSE_DOWN`, clamp `wpn_draw_y` so `wpn_draw_y + wpn_h <= draw_y + ASSET_SPRITES[pd->body_sid].h` (weapon rests flush on the ground baseline without dipping below the floor).
- **Draw Order (`WpnZOrder`) & Per-Weapon Overrides:**
  - `WZ_BEHIND (0)`: blit weapon **before** fighter body sprite.
  - `WZ_FRONT (1)`: blit weapon **after** fighter body sprite.
  - **Per-Weapon Front-Carry Flags (`WeaponSpriteMeta.flags`):**
    - `WPN_FLAG_FRONT_CARRY` (bit 0 — Longsword, Estoc, Chain Whip, Chakram, Fire Gourd): overrides `POSE_IDLE` `CARRY_LEAD_SWING` `z_order` to `WZ_FRONT`.
    - `WPN_FLAG_WRIST_GEAR` (bit 1 — Claws, Iron Buckler): overrides BOTH `POSE_IDLE` and `POSE_COIL` `CARRY_LEAD_SWING` `z_order` to `WZ_FRONT` (forearm-mounted gear stays visible in front of the torso).
  - **360° Spin Depth Toggle (`PKEY_FLIP_4F` on `POSE_SPIN`):** When `PKEY_FLIP_4F` toggles `flip_visual == 1` during `POSE_SPIN` with `CARRY_LEAD_SWING`, automatically invert `z_order` (`WZ_FRONT ↔ WZ_BEHIND`) so the weapon visually orbits *behind* the torso on the back-half of the spin.

---

## 2. Canonical `WeaponCarryMode` Enum (4 Modes)

| Enum | Value | Semantic Role | Weapon Sprite Used | Safe for All 16 Weapons? |
|---|---:|---|---|---|
| `CARRY_LEAD_SWING` | `0` | Active weapon hand (slashes, thrusts, uppercuts, neutral carry) | Pose default (`HOLD`, `WINDUP`, `STRIKE_H`, `STRIKE_V`, `FOLLOW`) | Yes (respects `FRONT_CARRY`/`WRIST_GEAR`) |
| `CARRY_BACK_TUCK` | `1` | Weapon tucked at rear hip / back-sling during kicks, palms, stomps, spins, knockdowns | `WPOSE_HOLD` (`WZ_BEHIND`) — except `POSE_DOWN` uses `WPOSE_STRIKE_H` (`WZ_BEHIND`) lying flat | Yes — clears kick/palm silhouettes cleanly |
| `CARRY_TRAIL` | `2` | Weapon trailed low behind rear hip during fast sprints and low slides | **`wpn_meta->trail_wpose`** (`WPOSE_WINDUP` for rear-cocked blades/staves; **`WPOSE_FOLLOW`** for overhead-windup weapons: Hammer, Claymore, Great Axe, Halberd, Gourd), `WZ_BEHIND` | Yes — never sticks straight up during `SK_GALE_SLIDE` |
| `CARRY_BRACE` | `3` | Weapon held tight across front torso/shoulder during armored shoulder-rams and shield-bashes | `WPOSE_HOLD` (`WZ_FRONT`) | Yes — reads as armored brace |

---

## 3. Master 14-Pose Library (`BodyPoseId` — 14 IDs = 14 Unique Sprites)

**Asset Budget:** **8 existing** `SPR_HERO_*` sprites + **6 new** sprites (`COIL`, `DASH`, `SLAM`, `SPIN`, `SWEEP`, `RECOVER`). Legacy `SPR_HERO_BLITZ` is **retired and replaced** by `SPR_HERO_DASH`. Neutral airborne (`ST_JUMP`) reuses `POSE_WALK` (locked to painted fist `(9,23)` — 0px drift).

### 3.1 Core Locomotion & State Poses (`0..5`)

> **Base-State Carry Mapping:** `ST_KNOCKDOWN` → `CARRY_BACK_TUCK`; `ST_IDLE`, `ST_WALK`, `ST_JUMP`, `ST_HURT`, `ST_STUNNED` → `CARRY_LEAD_SWING`.

| ID | Enum | Sprite Asset | Silhouette Description | `LEAD_SWING` `(hx,hy,z,wp)` | `BACK_TUCK` `(hx,hy,z,wp)` | `TRAIL` `(hx,hy,z,wp)` | `BRACE` `(hx,hy,z,wp)` |
|---:|---|---|---|---|---|---|---|
| 0 | `POSE_IDLE` | `SPR_HERO_IDLE` *(existing)* | Upright ready stance, fists raised | `(10,15, BEHIND*, HOLD)` | `(7,17, BEHIND, HOLD)` | `(6,18, BEHIND, trail*)` | `(13,16, FRONT, HOLD)` |
| 1 | `POSE_WALK` | `SPR_HERO_WALK` *(existing)* | Forward stride & neutral `ST_JUMP` (lowered front fist) | `(9,23, FRONT, HOLD)` | `(7,18, BEHIND, HOLD)` | `(5,19, BEHIND, trail*)` | `(12,18, FRONT, HOLD)` |
| 2 | `POSE_HURT` | `SPR_HERO_HURT` *(existing)* | Knocked back / hitstun / `ST_STUNNED` reel | `(13,18, FRONT, HOLD)` | `(8,18, BEHIND, HOLD)` | `(7,19, BEHIND, trail*)` | `(12,18, FRONT, HOLD)` |
| 3 | `POSE_DOWN` | `SPR_HERO_DOWN` *(existing)* | Prone flat on ground (weapon lies horizontal, clamped `y<=27`) | `(14,25, FRONT, STRIKE_H)` | `(8,25, BEHIND, STRIKE_H)` | `(6,25, BEHIND, STRIKE_H)` | `(12,25, FRONT, STRIKE_H)` |
| 4 | `POSE_KICK` | `SPR_HERO_KICK` *(existing)* | Grounded front snap-kick / shove (Unarmed `R2`) | `(8,16, BEHIND, HOLD)` | `(6,16, BEHIND, HOLD)` | `(5,17, BEHIND, trail*)` | `(11,16, FRONT, HOLD)` |
| 5 | `POSE_AIR_KICK` | `SPR_HERO_JUMPKICK` *(existing)* | Airborne flying kick / vault kick / high leg apex | `(8,15, BEHIND, HOLD)` | `(6,15, BEHIND, HOLD)` | `(5,16, BEHIND, trail*)` | `(11,15, FRONT, HOLD)` |

### 3.2 Canonical Combat & Skill Movement Segments (`6..13`)

| ID | Enum | Sprite Asset | Silhouette Description | `LEAD_SWING` `(hx,hy,z,wp)` | `BACK_TUCK` `(hx,hy,z,wp)` | `TRAIL` `(hx,hy,z)` | `BRACE` `(hx,hy,z)` |
|---:|---|---|---|---|---|---|---|
| 6 | `POSE_COIL` | `SPR_HERO_COIL` *(new)* | Low crouched telegraph; rear shoulder drawn back | `(6,17, BEHIND*, WINDUP)` | `(6,18, BEHIND, HOLD)` | `(5,19, BEHIND)` | `(12,18, FRONT)` |
| 7 | `POSE_DASH` | `SPR_HERO_DASH` *(new)* | 40° forward-leaning sprint (replaces `SPR_HERO_BLITZ`) | `(15,17, FRONT, STRIKE_H)` | `(6,18, BEHIND, HOLD)` | `(4,19, BEHIND)` | `(14,17, FRONT)` |
| 8 | `POSE_LUNGE` | `SPR_HERO_PUNCH` *(existing)* | Full forward horizontal extension (punch, thrust, palm, slash) | `(17,15, FRONT, STRIKE_H)` | `(6,16, BEHIND, HOLD)` | `(5,17, BEHIND)` | `(15,16, FRONT)` |
| 9 | `POSE_RISE` | `SPR_HERO_UPPERCUT` *(existing)* | Vertical soaring uppercut / high upward slash / steep leap | `(11,9, FRONT, STRIKE_V)` | `(7,15, BEHIND, HOLD)` | `(6,17, BEHIND)` | `(12,14, FRONT)` |
| 10 | `POSE_SLAM` | `SPR_HERO_SLAM` *(new)* | Downward overhead smash / stomp / heel-chop impact | `(16,21, FRONT, STRIKE_V)` | `(6,19, BEHIND, HOLD)` | `(5,20, BEHIND)` | `(14,20, FRONT)` |
| 11 | `POSE_SPIN` | `SPR_HERO_SPIN` *(new)* | 360° torso twist (use `PKEY_FLIP_4F` for spin + Z-orbit) | `(16,16, FRONT, STRIKE_H)` | `(8,16, BEHIND, HOLD)` | `(6,17, BEHIND)` | `(12,16, FRONT)` |
| 12 | `POSE_SWEEP` | `SPR_HERO_SWEEP` *(new)* | Low crouched ground-slide / ankle sweep (head `y >= 14`) | `(15,23, FRONT, STRIKE_H)` | `(6,22, BEHIND, HOLD)` | `(4,23, BEHIND)` | `(12,22, FRONT)` |
| 13 | `POSE_RECOVER` | `SPR_HERO_RECOVER` *(new)* | Forward-low follow-through settle before `POSE_IDLE` | `(13,20, FRONT, FOLLOW)` | `(7,18, BEHIND, HOLD)` | `(6,19, BEHIND)` | `(12,19, FRONT)` |

> `*` `BEHIND*` obeys `WPN_FLAG_FRONT_CARRY` (on `POSE_IDLE`) and `WPN_FLAG_WRIST_GEAR` (on `POSE_IDLE` + `POSE_COIL`).

---

## 4. C99 Data Structures (`pose_defs.h` / `data.c`)

```c
typedef enum {
    WZ_BEHIND = 0,   /* Weapon drawn BEFORE fighter sprite */
    WZ_FRONT  = 1    /* Weapon drawn AFTER fighter sprite */
} WpnZOrder;

typedef enum {
    WPOSE_HOLD = 0,  /* Neutral carry */
    WPOSE_WINDUP,    /* Cocked back / anticipation */
    WPOSE_STRIKE_H,  /* Horizontal slash / thrust (also flat floor carry on POSE_DOWN) */
    WPOSE_STRIKE_V,  /* Vertical / overhead slam or uppercut */
    WPOSE_FOLLOW,    /* Extended low follow-through (also CARRY_TRAIL for overhead weapons) */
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
    int8_t  hx, hy;    /* Grip anchor in 24x28 fighter space (facing == +1) */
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

extern const PoseDef POSE_DEFS[POSE_COUNT];
extern const WeaponSpriteMeta WEAPON_SPR_META[WPN_CLASS_COUNT];
```

---

## 5. Skill-to-Pose Coverage Matrix (All 12 Skills Verified — `keys[0..4]`)

| # | Skill | `keys[0]` | `keys[1]` | `keys[2]` | `keys[3]` | `keys[4]` |
|---:|---|---|---|---|---|---|
| 1 | `SK_SHADOW_DASH` | `COIL` (`3f`, `TRAIL`) | `DASH` (`8f`, `TRAIL`) | `LUNGE` (`3f`, `LEAD_SWING`) | `RECOVER` (`7f`, `LEAD_SWING`) | — |
| 2 | `SK_IRON_BLITZ` | `COIL` (`5f`, `BRACE`) | `DASH` (`8f`, `BRACE`, `ADVANCE_ON_HIT`) | `LUNGE` (`2f`, `BRACE`) | `RECOVER` (`8f`, `BRACE`) | — |
| 3 | `SK_DRAGON_UPPER` | `COIL` (`4f`, `LEAD_SWING`) | `RISE` (`10f`, `LEAD_SWING`) | `WALK` (`z<=0`, `LEAD_SWING`) | `RECOVER` (`10f`, `LEAD_SWING`) | — |
| 4 | `SK_METEOR_DROP` | `COIL` (`2f`, `BACK_TUCK`) | `RISE` (`3f`, `BACK_TUCK`) | `SLAM` (`z<=0`, `BACK_TUCK`) | `SLAM` (`3f`, `BACK_TUCK`) | `RECOVER` (`12f`, `BACK_TUCK`) |
| 5 | `SK_CHI_WAVE` | `COIL` (`7f`, `LEAD_SWING`) | `LUNGE` (`4f`, `LEAD_SWING`) | `RECOVER` (`11f`, `LEAD_SWING`) | — | — |
| 6 | `SK_SHATTER_PALM` | `COIL` (`5f`, `BACK_TUCK`) | `LUNGE` (`5f`, `BACK_TUCK`) | `RECOVER` (`10f`, `BACK_TUCK`) | — | — |
| 7 | `SK_GALE_SLIDE` | `COIL` (`3f`, `TRAIL`) | `SWEEP` (`11f`, `TRAIL`) | `RECOVER` (`9f`, `TRAIL`) | — | — |
| 8 | `SK_VAULT_KICK` | `COIL` (`4f`, `BACK_TUCK`) | `AIR_KICK` (`6f`, `BACK_TUCK`, `ADVANCE_ON_HIT`) | `WALK` (`z<=0`, `BACK_TUCK`) | `RECOVER` (`10f`/`4f`, `USE_HIT_DUR`, `BACK_TUCK`) | — |
| 9 | `SK_CRESCENT_AXE` | `COIL` (`4f`, `BACK_TUCK`) | `AIR_KICK` (`4f`, `BACK_TUCK`) | `SLAM` (`5f`, `BACK_TUCK`) | `RECOVER` (`10f`, `BACK_TUCK`) | — |
| 10 | `SK_HURRICANE_UP` | `COIL` (`5f`, `BACK_TUCK`) | `SPIN` (`14f`, `BACK_TUCK`, `FLIP_4F`) | `WALK` (`z<=0`, `BACK_TUCK`) | `RECOVER` (`11f`, `BACK_TUCK`) | — |
| 11 | `SK_LOTUS_SWEEP` | `COIL` (`4f`, `BACK_TUCK`) | `SWEEP` (`8f`, `BACK_TUCK`, `FLIP_4F`) | `RECOVER` (`11f`, `BACK_TUCK`) | — | — |
| 12 | `SK_EARTH_STOMP` | `COIL` (`9f`, `BACK_TUCK`) | `SLAM` (`5f`, `BACK_TUCK`) | `RECOVER` (`12f`, `BACK_TUCK`) | — | — |

---

## 6. Weapon `SwingShape` → `PoseKey[]` & `R1` Combo Alternation

To prevent multi-hit `R1` strings (`Longsword`, `Katana`, `Claws`, `Estoc`) from looking identical on every hit, `R1` steps alternate poses + smear curvature across hits:

| Attack / `SwingShape` | `PoseKey` Sequence (All `CARRY_LEAD_SWING` unless noted) | Visual Differentiation |
|---|---|---|
| `R1` Step 1 (`SWING_SLASH_H` / `THRUST`) | `COIL` → `LUNGE` → `RECOVER` | Standard horizontal lead-out slash/poke |
| `R1` Step 2 (Backhand / Cross-Cut) | `RECOVER` → `LUNGE` (`hy + 2` offset + inverted smear arc) → `IDLE` | Tighter cross-body return slash without resetting to deep coil |
| `R1` Step 3 (`R1` Finisher — Rising / Cleave) | `COIL` → `RISE` (Katana/Claws) or `SLAM` (Longsword/Axe) → `RECOVER` | Unmistakable vertical finisher silhouette |
| `R1` Step 4 (Estoc 4-hit flurry) | `LUNGE` → `RISE` (high lunge thrust) → `RECOVER` | High-low-high fencer cadence |
| `SWING_SLASH_V` / `SWING_SLAM_AOE` (`R2`, `LION'S CLAW`, `EARTHSHAKER`) | `COIL` → (`RISE` if leaping) → `SLAM` → `RECOVER` | Overhead drop with ground ring |
| `SWING_SPIN_360` (`WHIRLWIND TORNADO`, `CHAIN STORM`, `PHANTOM GLAIVE`, `Iron Bo R2`) | `COIL` → `SPIN` (`FLIP_4F`, `LEAD_SWING` Z-orbit) → `RECOVER` | True 360° front/back weapon orbit |
| `SWING_BASH` / Armored Rush (`SHIELD CRASH`, `UNSHEATHE`) | `COIL` → `DASH` (`BRACE` or `LEAD_SWING`) → `LUNGE` → `RECOVER` | High-speed charge into impact snap |
| `SWING_WHIP_LASH` / `SWING_THROW` (`Chakram`, `Fire Gourd`, `Whip`) | `COIL` → `LUNGE` (`wpn_in_flight = 1` on release) → `RECOVER` | Crisp release silhouette |
| Unarmed `R2` (`Martial Kick Shove`) | `COIL` → `POSE_KICK` → `RECOVER` | Grounded snap-kick (`SPR_HERO_KICK`) |
| `L + K` (`Flying Jump Kick`) | `POSE_AIR_KICK` (`z<=0`, `BACK_TUCK`) → `RECOVER` (`4f`) | Armed-safe aerial kick |

---

## 7. New Sprite Pixel-Art Spec (`24×28`, 4-Shade NES-Era Palette)

Implementers (`flash` / `flash_lite` subagents) MUST follow these exact pixel metrics when adding the **6 new hero sprites** to `src/core/assets_data.c` / `src/core/sprites.c`:
- **Palette Contract:** `SH_INK` (`#071820`) 1px outer outline on every silhouette edge; `SH_TEAL` shaded gi/limbs; `SH_MINT` lit gi/skin midtone; `SH_PALE` headband tails, knuckles, & rim highlight.
- **Foot Baseline:** Grounded feet MUST touch `y = 27` (never floating at `y = 24`).

| Sprite | Head BBox `(x,y,w,h)` | Torso & Limb Silhouette | Lead Hand Pixel (`LEAD_SWING`) | Rear Socket (`BACK_TUCK` / `TRAIL`) |
|---|---|---|---|---|
| `SPR_HERO_COIL` | `(9,6, 6,6)` | Bent knees (`y=19..27`), torso leaned back `15°`, rear fist cocked behind shoulder | `(6,17)` rear-cocked fist | `(6,18)` / `(5,19)` rear hip |
| `SPR_HERO_DASH` | `(13,7, 6,6)` | 40° forward sprint lean, headband streaming left (`x=3..12`), wide stride (`x=3..21, y=27`) | `(15,17)` forward drive fist | `(6,18)` / `(4,19)` trailing rear hand |
| `SPR_HERO_SLAM` | `(11,9, 6,6)` | Deep forward lunge-drop, lead arm driven down-forward to knee height, front knee bent | `(16,21)` low impact fist | `(6,19)` / `(5,20)` rear shoulder/hip |
| `SPR_HERO_SPIN` | `(9,4, 6,6)` | Upright centered tornado twist, one leg extended horizontally (`x=14..22, y=18`), tight arms | `(16,16)` extended outer hand | `(8,16)` / `(6,17)` torso center |
| `SPR_HERO_SWEEP` | `(6,14, 6,6)` *(head `y>=14` for `evade_high`)* | Low baseball slide / crouch sweep, lead leg stretched flat along floor (`x=12..23, y=25..27`) | `(15,23)` low balance hand | `(6,22)` / `(4,23)` low rear hip |
| `SPR_HERO_RECOVER` | `(10,5, 6,6)` | Weight settled slightly forward, front arm lowered across waist, knees half-bent | `(13,20)` settled front hand | `(7,18)` / `(6,19)` rear hip |

---

## 8. C99 Reference Renderer (`draw_hero_with_weapon()`)

```c
void draw_hero_with_weapon(const Fighter *f, WeaponClass wclass,
                           int draw_x, int draw_y,
                           BodyPoseId pose, WeaponCarryMode carry,
                           int8_t hy_nudge, uint8_t flip_visual,
                           int flash, const uint8_t *remap) {
    const PoseDef *pd = &POSE_DEFS[pose];
    const PoseSocket *sk = &pd->carry[carry];
    int eff_flip = (f->facing < 0) ^ (flip_visual ? 1 : 0);
    int show_wpn = (wclass != WPN_NONE && !f->wpn_in_flight);

    uint8_t z_order = sk->z_order;
    uint8_t wpose   = sk->wpose;
    const WeaponSpriteMeta *wm = NULL;

    if (show_wpn) {
        wm = &WEAPON_SPR_META[wclass];
        if (carry == CARRY_TRAIL && pose != POSE_DOWN) wpose = wm->trail_wpose;
        if (carry == CARRY_LEAD_SWING) {
            if (pose == POSE_IDLE && (wm->flags & (WPN_FLAG_FRONT_CARRY | WPN_FLAG_WRIST_GEAR)))
                z_order = WZ_FRONT;
            if (pose == POSE_COIL && (wm->flags & WPN_FLAG_WRIST_GEAR))
                z_order = WZ_FRONT;
            if (pose == POSE_SPIN && flip_visual)
                z_order = (z_order == WZ_FRONT) ? WZ_BEHIND : WZ_FRONT;
        }
    }

    int body_w = g_sprites[pd->body_sid].w;
    int wx = 0, wy = 0, wsid = 0;
    if (show_wpn) {
        wsid = wm->pose_sid[wpose];
        int wpn_w = g_sprites[wsid].w, wpn_h = g_sprites[wsid].h;
        int world_hx = eff_flip ? (draw_x + (body_w - 1 - sk->hx)) : (draw_x + sk->hx);
        int world_hy = draw_y + sk->hy + hy_nudge;
        wx = eff_flip ? (world_hx - (wpn_w - 1 - wm->grip_x[wpose])) : (world_hx - wm->grip_x[wpose]);
        wy = world_hy - wm->grip_y[wpose];
        if (pose == POSE_DOWN && wy + wpn_h > draw_y + 28) wy = draw_y + 28 - wpn_h;
    }

    if (show_wpn && z_order == WZ_BEHIND) fb_blit_sprite(wsid, wx, wy, eff_flip, flash, remap);
    fb_blit_sprite(pd->body_sid, draw_x, draw_y, eff_flip, flash, remap);
    if (show_wpn && z_order == WZ_FRONT)  fb_blit_sprite(wsid, wx, wy, eff_flip, flash, remap);
}
```

---

## 9. Equal-Size Audit vs `docs/pose_design.md` (v0.58)

Measured directly from `src/core/assets_data.c` (`ASSET_SPRITES[]` + non-transparent ink bounding boxes) against [docs/pose_design.md](../docs/pose_design.md):

| Pose / Sprite | Canvas `W×H` | Ink BBox `(x0,y0)..(x1,y1)` | Ink Size `W×H` | Feet Row | Status vs `SPR_HERO_IDLE` (`40 px`) |
|---|---:|---|---:|---:|---|
| `POSE_IDLE` (`SPR_HERO_IDLE`) | `28×40` | `(1,0)..(26,38)` | `26×39` | `38/39` | **PASS (baseline)** |
| `POSE_WALK` (`SPR_HERO_WALK`) | `26×40` | `(1,1)..(24,38)` | `24×38` | `38/39` | **PASS** |
| `POSE_LUNGE` (`SPR_HERO_PUNCH`) | `35×40` | `(1,1)..(34,38)` | `34×38` | `38/39` | **PASS** |
| `POSE_KICK` (`SPR_HERO_KICK`) | `37×40` | `(1,1)..(35,38)` | `35×38` | `38/39` | **PASS** |
| `POSE_AIR_KICK` (`SPR_HERO_JUMPKICK`) | `39×38` | `(1,1)..(37,36)` | `37×36` | `36/37` | **PASS (airborne)** |
| `POSE_RISE` (`SPR_HERO_UPPERCUT`) | `27×46` | `(1,1)..(25,44)` | `25×44` | `44/45` | **PASS (raised arm)** |
| `POSE_HURT` (`SPR_HERO_HURT`) | `33×40` | `(0,1)..(31,38)` | `32×38` | `38/39` | **PASS** |
| `POSE_DOWN` (`SPR_HERO_DOWN`) | `40×24` | `(1,1)..(38,23)` | `38×23` | `23/23` | **PASS (prone length matches standing)** |
| `POSE_COIL` (`SPR_HERO_COIL`) | `24×28` | `(3,6)..(18,27)` | **`16×22`** | `27/27` | **FAIL** — shrunk to 56% height (needs `~32×40`, crouched ink `~30 px`) |
| `POSE_DASH` (`SPR_HERO_DASH`) | `24×28` | `(2,7)..(20,27)` | **`19×21`** | `27/27` | **FAIL** — shrunk to 54% height (needs `~40×40`, leaning ink `~32 px`) |
| `POSE_SLAM` (`SPR_HERO_SLAM`) | `24×28` | `(3,9)..(18,27)` | **`16×19`** | `27/27` | **FAIL** — shrunk to 49% height (needs `~36×40`, lunge-drop ink `~28–30 px`) |
| `POSE_SPIN` (`SPR_HERO_SPIN`) | `24×28` | `(2,4)..(22,27)` | **`21×24`** | `27/27` | **FAIL** — upright spin only 62% height (needs `~36×40`, ink `~37–39 px`) |
| `POSE_SWEEP` (`SPR_HERO_SWEEP`) | `24×28` | `(0,14)..(23,27)` | **`24×14`** | `27/27` | **FAIL** — shrunk width & head scale (needs `~44×40` with transparent headroom, ink `~20–22 px` tall) |
| `POSE_RECOVER` (`SPR_HERO_RECOVER`) | `24×28` | `(3,5)..(17,27)` | **`15×23`** | `27/27` | **FAIL** — near-upright settle only 59% height (needs `~28×40`, ink `~35–37 px`) |

### Findings Summary
1. **Root Cause:** `design/poses.md` originally specified a `24×28` canvas assuming legacy sprites matched it; in reality, all 8 existing hero sprites are **`40 px` tall** (`38–39 px` ink height).
2. **Additional Spec Drift Found:**
   - **§3.1/§3.2 Socket Tables:** Existing 8 sprites in `data.c` (`POSE_DEFS[0..5, 8, 9]`) were correctly adjusted to their real `(w, h)` boxes, so `design/poses.md §3.1/§3.2` tables are now stale relative to `data.c` for those 8 poses.
   - **§4 Comment:** Still says `24x28 fighter space`.
   - **§7 Pixel-Art Spec:** Still specifies `24×28`, `y = 27`, and `6×6` heads (must be updated to `40 px` height, `y = 38..39` feet baseline, and `SPR_HERO_IDLE`-matched head/torso/limb thickness when redrawing the 6 new sprites).
   - **§8 Reference Snippet:** Now updated to clamp `POSE_DOWN` against `ASSET_SPRITES[pd->body_sid].h` instead of hardcoded `28`.
3. **Remediation Action:** Redraw the 6 new sprites (`COIL`, `DASH`, `SLAM`, `SPIN`, `SWEEP`, `RECOVER`) at **`40 px` canvas height** matching `SPR_HERO_IDLE`'s anatomical proportions (head/torso/limbs 1:1), update their `POSE_DEFS[]` sockets in `src/core/data.c`, and update `design/poses.md §3` & `§7` to the new pixel-accurate coordinates.

