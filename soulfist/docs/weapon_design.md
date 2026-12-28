# SOUL FIST — Weapon System & Combat Feel (`weapon_design.md`)

> **Target Engine:** `soulfist` (C99, 320×200 @ 60 FPS, **256-color NES-era palette banks** via `THEME_16C_DEMO` — 6 per-layer banks `UI`, `BG`, `HERO`, `ENEMY`, `BOSS`, `FIRE` — with 4-shade `SH_INK`/`SH_TEAL`/`SH_MINT`/`SH_PALE` per-sprite contrast & crisp 1px `SH_INK` outlines).
> **Goal:** Replace the legacy "static glued icon + generic slash" weapon presentation with a cohesive, data-driven weapon architecture where every weapon **attaches seamlessly across every sprite the wielder uses**, **animates through distinct 3-phase swings**, **drives unique hitboxes & authentic *Double Dragon* 手感 (hitstop, recoil, audio, trails)**, and **telegraphs modifiers and durability directly in the world**.

---

## 1. Diagnosis: Why Weapons Currently Feel Disconnected

1. **Single-pose sticker rendering:** Every weapon has one ~16×13 diagonal sprite (`SPR_WPN_*`) blitted at a static `(hand_x, hand_y)`. During `ST_PUNCH1..3`, the sprite teleports forward 9px without rotating, cocking back, or sweeping through an arc.
2. **Decoupled VFX:** `SPR_SLASH_ARC` is pasted at a fixed offset (`sx + 22`) unrelated to weapon length, swing direction, or animation frame.
3. **1-frame instant hit check:** `player_melee_hit()` fires on a single frame (`state_timer <= hit_at`) rather than sweeping across an active window (`active_start..active_end`) with a per-swing `hit_mask`. Fast enemies or slight spacing shifts feel whiffed even when the visual arc clearly overlaps them.
4. **Homogeneous combo structure:** Most weapons share identical `P1 → P2 → P3` timings and barely differ in hitstop, pushback, Z-depth width, or cancel windows.
5. **Silent modifiers & sudden breakage:** Elemental/behavioral mods (`BLAZE`, `VOLT`, `VENOM`, `CURSED`, etc.) have zero in-hand visual presence, and weapons snap from "fine" to `"WPN BROKE!"` with no low-durability warning or dramatic shatter payoff.
6. **Legacy `WPN_SHIELD` identity:** Block/Parry was permanently removed (`L` = Jump). `WPN_SHIELD` must be designed purely as an **Armored Ram / Bash Weapon** (active guard frames *only during the forward bash*), not a passive block item.

---

## 2. Core Visual Architecture: Seamless Character–Weapon Integration

To make weapons look genuinely *wielded* inside a 4-shade 320×200 pixel-art engine without exploding sprite count, separate **Body Pose**, **Hand Socket**, **Weapon Pose Frame**, and **Motion Smear**.

### 2.1 Per-Pose Hand Socket Table (`HandSocket`)
Every character sprite frame defines a **socket** `(x, y, z_order, angle_hint)` relative to the sprite origin (for `facing == +1`, automatically mirrored when `flip_x == 1`):

```c
typedef enum {
    WZ_BEHIND = 0,   /* Weapon drawn BEFORE fighter sprite (windup / backswing / sheathed) */
    WZ_FRONT  = 1    /* Weapon drawn AFTER fighter sprite (active strike / held forward) */
} WpnZOrder;

typedef enum {
    WPOSE_HOLD = 0,  /* Neutral carry: angled ~45° up-forward or resting on shoulder */
    WPOSE_WINDUP,    /* Cocked back behind shoulder/head (anticipation) */
    WPOSE_STRIKE_H,  /* Horizontal extension (thrust, jab, flat slash) */
    WPOSE_STRIKE_V,  /* Vertical/diagonal slam or overhead cleave */
    WPOSE_FOLLOW,    /* Extended low/across body after impact (follow-through) */
    WPOSE_COUNT
} WpnPose;

typedef struct {
    int8_t  hx, hy;      /* Grip anchor in fighter sprite space (facing +1) */
    uint8_t z_order;     /* WZ_BEHIND or WZ_FRONT */
    uint8_t wpose;       /* Default WpnPose for this body frame */
    uint8_t visible;     /* 0 on pure kicks (ST_KICK1/2, ST_AIR_KICK) & knockdown */
} HandSocket;
```

**Why `WZ_BEHIND` vs `WZ_FRONT` matters:**
- During **Windup (Anticipation)**, drawing the weapon *behind* the hero's shoulder/torso immediately creates 3D depth and makes the weapon appear to wrap around the body.
- On the **Active Frame**, snapping the weapon to `WZ_FRONT` at full forward extension creates instant visual punch and readability.
- During **Walk**, the weapon MUST follow the moving sprite's actual hand position (e.g. `SPR_HERO_WALK` drops the front fist 8px lower than `SPR_HERO_IDLE`, from `(10, 15)` to `(9, 23)`), switching to `WZ_FRONT` so the hilt stays visibly gripped in the forward-swinging hand instead of floating over the torso.

#### 2.1a Full-Sprite-Set Socket Contract (Mandatory)
A weapon is **never** designed for the standing (`IDLE`) sprite alone. Before shipping any weapon class, its grip pixel `(grip_x, grip_y)` and Z-layer MUST be verified against **every** sprite the wielder can enter:

| Character Sprite | Verified Socket `(hx, hy)` | Weapon Visibility / Layer Rule |
|---|---|---|
| `SPR_HERO_IDLE` | `(10, 15)` | `WPOSE_HOLD`, `WZ_BEHIND` (or `WZ_FRONT` for short blades) |
| `SPR_HERO_WALK` (also `ST_JUMP`) | `(9, 23)` | `WPOSE_HOLD`, **`WZ_FRONT`** — follows lowered swinging fist |
| `SPR_HERO_PUNCH` | `(17, 15)` | `WPOSE_STRIKE_H`, `WZ_FRONT` |
| `SPR_HERO_UPPERCUT` | `(11, 9)` | `WPOSE_STRIKE_V`, `WZ_FRONT` |
| `SPR_HERO_BLITZ` | `(17, 16)` | `WPOSE_STRIKE_H`, `WZ_FRONT` |
| `SPR_HERO_HURT` (`ST_HURT`/`ST_STUNNED`) | `(13, 18)` | `WPOSE_HOLD`, `WZ_FRONT` — reels with fighter |
| `SPR_HERO_KICK` / `SPR_HERO_JUMPKICK` | — | **Hidden** (`visible = 0`) |
| `SPR_HERO_DOWN` | — | **Hidden** (`visible = 0`) |
| Enemy `IDLE` / `WALK` / `WINDUP` / `ATK` / `HURT_HI` / `HURT_LO` | Per-sprite `get_hand_socket()` | Every enemy pose has an explicit pixel-measured `(hx, hy)` |

> **Rule:** Never hardcode a single `(hand_x, hand_y)` for `WPOSE_HOLD`. Always route through `get_hand_socket(body_sid, &hand_x, &hand_y)` measured directly from the packed sprite pixels in `assets_data.c`.

### 2.2 Multi-Pose Weapon Sprites (No Blobby Runtime Rotation)
Runtime pixel rotation destroys crisp 1px `SH_INK` outlines at 16–28px resolution. Instead, each weapon class authors **4–5 crisp pixel poses** (or procedurally composes shaft + head in `pack_assets.py` with clean 1px `SH_INK` outline):

| Pose | Visual Silhouette | Used During |
|---|---|---|
| `WPOSE_HOLD` | Diagonal ready stance (heavy weapons rest on shoulder; daggers/claws low-guard) | `ST_IDLE`, `ST_WALK`, `ST_JUMP` |
| `WPOSE_WINDUP` | Pulled back behind torso/overhead; bright `SH_PALE` edge glint on final windup frame | Attack Startup frames |
| `WPOSE_STRIKE_H` | Fully horizontal, stretched +2–4px longer for arcade smear readability | Horizontal slashes, thrusts, jabs |
| `WPOSE_STRIKE_V` | High-to-low vertical or steep diagonal extension | Overhead slams, uppercuts, finishers |
| `WPOSE_FOLLOW` | Angled downward/across front hip (weight settled) | Recovery frames |

Every weapon pose sprite stores its own explicit **grip pixel** `(grip_x, grip_y)` and **tip pixel** `(tip_x, tip_y)` in `WeaponSpriteMeta`:
- `grip` locks cleanly onto `fighter.hand_socket(hx, hy)` (0px drift).
- `tip` spawns **elemental particles**, **motion smears**, and **impact sparks** at the exact blade/head contact point rather than a hardcoded `sx + 20`.

### 2.3 Two-Tone GB Motion Smears & Arcs (4-Shade Readability)
On the bright `#E1F8D0` (`SH_PALE`) street, white-only arcs disappear. Every weapon swing arc MUST use **high-contrast dark-core, pale-edge** layering:
- **Outer leading edge:** 1–2px `SH_INK` (`#071820`) — razor-sharp silhouette against the bright street.
- **Inner blade gleam:** 1px `SH_PALE` (`#E1F8D0`) sandwiched *inside* `SH_INK` so it reads as metallic shine.
- **Trailing wake (2–3 frames after active):** Dithered `SH_TEAL` (`#336856`) fading to `SH_MINT` (`#88C170`) pixels that shrink over 3 frames.
- **Arc geometry per swing type:**
  - *Horizontal slash (Dao, Katana, Halberd):* Sweeping crescent polygon/band from `sx + facing * 6` to `sx + facing * reach`, height 8–14px, tapering at the trailing end.
  - *Vertical slam (Hammer, Finisher):* 90° quarter-circle overhead arc from `(sx - facing*6, sy - 42)` down to `(sx + facing*reach, sy - 4)`, followed by a ground dust ring (`fb_rect_outline` expanding over 6 frames).
  - *Thrust / Stab (Staff P1, Sai, Halberd P1):* 3-line parallel speed-needle taper (`SH_INK` center + `SH_TEAL` flanks) extending 6px past the weapon tip.
  - *Whip Lash:* Catmull/sine 10-segment chain that whips from coiled behind back → straight razor line with `SH_PALE`/`SH_INK` sonic crack pop at the tip → slack sinusoidal recoil.

---

## 3. Data-Driven Weapon Definition (`WeaponDef`)

Stop scattering `if (wc == WPN_HAMMER) ... else if (wc == WPN_WHIP) ...` across `game.c` and `sprites.c`. Every weapon class is defined by a single const table `WEAPON_DEFS[WPN_CLASS_COUNT]`:

```c
typedef enum {
    HIT_WEIGHT_LIGHT = 0,  /* Fast jab/slash: 3f hitstop, tiny recoil, keeps foe in combo range */
    HIT_WEIGHT_MEDIUM,     /* Crisp slash/thrust: 4f hitstop, medium pushback, strong reel */
    HIT_WEIGHT_HEAVY,      /* Crushing blow: 6f hitstop, screen shake 4, doubles foe over / shoves */
    HIT_WEIGHT_LAUNCH,     /* Uppercut/slam: 6f hitstop, launches foe airborne (vz > 0) */
    HIT_WEIGHT_KNOCKDOWN   /* Finisher: 7f hitstop, full tumble + ground bounce */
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
    uint8_t   startup;      /* Frames before hitbox activates (WPOSE_WINDUP) */
    uint8_t   active;       /* Frames hitbox sweeps (WPOSE_STRIKE_*) */
    uint8_t   recovery;     /* Frames after active (WPOSE_FOLLOW) */
    uint8_t   cancel_at;    /* Recovery frame where next combo step or jump can cancel */
    uint8_t   swing_shape;  /* SwingShape (drives both smear VFX and hitbox shape) */
    uint8_t   hit_weight;   /* HitWeight (drives hitstop, shake, enemy reaction tier) */
    int8_t    lunge_vx;     /* Forward step impulse (in 0.25px/f units) during startup->active */
    uint8_t   reach_x;      /* Forward reach in px */
    uint8_t   depth_y;      /* Z-lane (Y) tolerance in px (typically 12..22) */
    uint8_t   min_x;        /* Sweet-spot start (0 = none; e.g. Halberd = 26px) */
    uint8_t   dmg_pct;      /* % of weapon base dmg (e.g., 85, 100, 145) */
    uint8_t   poise_dmg;    /* Base poise damage */
    uint8_t   multi_hits;   /* 1 = normal; 2 = rapid twin-hit (Claws/Sai) */
    uint8_t   armor_frames; /* >0 = super-armor frames during active (Shield/Hammer) */
    uint8_t   sfx_swing;    /* Whoosh SFX ID (light/sharp/heavy/whip) */
    uint8_t   sfx_hit;      /* Impact SFX ID (flesh/blade/crunch/clang) */
} AttackStep;

typedef struct {
    WeaponClass wclass;
    const char *name;
    uint8_t     base_dmg;
    uint8_t     base_dur;
    uint8_t     combo_len;       /* R1 (J) chain length: 1..4 */
    float       walk_speed_mult; /* Subtle weight feel: Hammer 0.90x, Claws 1.06x, most 1.0x */
    AttackStep  r1_steps[4];     /* J (R1): Light combo chain */
    AttackStep  r2_step;         /* K (R2): Signature heavy / utility attack (cross-cancellable from R1!) */
    AttackStep  l2_art;          /* I (L2): Built-in Weapon Art (heavy Chi cost: 45..65 Chi) */
    uint8_t     l2_chi_cost;     /* Chi cost for I Weapon Art (45..65) */
    const char *l2_name;         /* Floating callout name for Weapon Art */
    AttackStep  air_step;        /* L + J: Air weapon attack (L + K remains Flying Jump Kick) */
} WeaponDef;
```

### 3.1 Multi-Frame Sweeping Hitboxes (`hit_mask`)
Each attack step resets `p->swing_hit_mask = 0` on startup. During every frame of `active` (`timer` between `recovery + active` and `recovery`):
- Check all enemies not yet in `p->swing_hit_mask` against `(dx in [-8, reach_x], |dy| <= depth_y, z overlap)`.
- On hit: set `p->swing_hit_mask |= (1u << enemy_idx)`, apply damage/hitstop/reaction.
- **Why this transforms 手感:** A sweeping Katana, Odachi, or Halberd physically *catches* an enemy walking into the blade or staggered mid-sweep, and multi-enemy cleaves feel stagger-sequenced (front enemy hits on frame 1 of active, back enemy hits 1 frame later) without ever double-hitting the same target.

### 3.2 Proven *Double Dragon* Combat Feel & Input Contract (Playtest-Verified)
Every weapon and martial-arts attack MUST obey these playtest-proven tactile rules:
- **Chunky Hitstop & Combo-Locking Hitstun:**
  - Hitstop: `4f` light/medium, `5f` heavy/kick, `7f` finisher/KO (`4f`/`6f` on player hurt).
  - Openers (`P1`/`P2`) deal `32–36f` hitstun with tiny `0.25–0.32f` reel pushback so 3-hit combos connect cleanly without pushing foes out of range; only finishers (`P3`), Kicks (`K`), and Heavy weapons shove/launch.
- **Clinch Grab Coexistence:** Armed melee attacks take priority over clinch grabs on fresh enemies; clinch grab engages **only** on reeling/dizzy foes (`ST_HURT`/`ST_STUNNED`) or when bare-handed (`WPN_NONE`).
- **Classic Jump Kick (`L` + `K`):** Grounded jump arc `vz=4.6f`, `vx=±1.45f`; Jump Kick connects cleanly against grounded enemies up to `z <= 28` with `32px` forward reach.
- **Generous Arcade Motion Input Buffer (`input_buf.c`):** Keep a `28f` directional history allowing up to `18f` between double-tap forward (`→→+J` / `←←+J`) taps and `12f` from the 2nd tap to `J`/`K` (with wide `↓↑` and `↓→` windows) so motion skills register reliably on keyboard and gamepad.
- **Verified Reference Benchmark (`WPN_ODACHI`):** `ODACHI_STEPS[3]` (`P1: 5/4/9`, `P2: 5/4/10`, `P3: 8/5/14`; reach `44/46/52px`; sweet-spot `dx >= 28px`; 5 hand-socketed poses with `WZ_BEHIND`/`WZ_FRONT` transitions across `IDLE`, `WALK`, `PUNCH`, `UPPERCUT`, `BLITZ`, `HURT`; cross-cancel into `K` kick; 4-shade motion smears; diegetic mod tip VFX; swap draw-glint) is the approved gold standard for migrating all remaining weapon classes.

---

## 4. Complete 12-Class Weapon Roster Specification

> **Zero-Duplicate Rule (Weapons & Skills):** Quality over quantity. Every weapon class and every combo skill MUST occupy a distinct mechanical, visual, and tactile niche (reach, cadence, hitbox shape, and signature payoff). **If two weapons or two skills feel similar in play, remove one of them**—never pad the roster with redundant stat-tweaked variants.

Every weapon must have an unmistakable **silhouette**, **rhythm**, **signature mechanic**, and **tactile identity**.

| Class | Combo Len | Cadence (S/A/R per step) | Reach (px) | Signature Mechanic & Visual Feel |
|---|---|---|---|---|
| **0. FISTS** (Unarmed) | 3 | P1: `3/3/7`<br>P2: `3/3/8`<br>P3: `5/4/11` | `23 / 24 / 26` | Snappy Double Dragon 1-2-Uppercut. Generates `+3 Chi` per hit. P3 launches (`HIT_WEIGHT_LAUNCH`) with vertical fist streak. Highest mobility (`1.04×`). |
| **1. DAO** (Curved Saber) | 3 | P1: `4/4/8`<br>P2: `4/4/9`<br>P3: `6/5/12` | `32 / 34 / 38` | Reliable workhorse blade. Wide horizontal crescent slash → reverse backhand → stepping downward cleave (`KNOCKDOWN`). Clean `1.0×` rhythm. |
| **2. KATANA** | 3 | P1: `3/3/7`<br>P2: `3/3/7`<br>P3: `7/4/13` | `34 / 34 / 44` | Razor precision. P1/P2 fast diagonal cuts; P3 **Iaido Draw-Dash** (brief crouch glint `WZ_BEHIND`, then 12px horizontal flash-cut `SH_PALE` line, `30%` crit `1.55×`, delayed bloodless spark pop). |
| **3. STAFF** (Iron Bo) | 3 | P1: `4/4/8`<br>P2: `5/4/9`<br>P3: `6/6/12` | `44 / 46 / 44 (360°)` | Space-control polearm. P1 long thrust poke (keeps foes at mid-range) → P2 overhead smack → P3 **360° Whirlwind Spin** (`SWING_SPIN_360`, hits both sides, knocks back crowd). |
| **4. HALBERD** | 3 | P1: `6/4/10`<br>P2: `7/5/11`<br>P3: `9/5/14` | `52 / 54 / 56` | Tip-spacing king. **Sweet-Spot** at `dx >= 26px` deals `1.35×` damage + extra `2f` hitstop + `"SWEET!"` metallic ring. P1 thrust → P2 wide sweep → P3 heavy overhead cleave. |
| **5. WHIP** (Chain Lash) | 2 | P1: `6/4/11`<br>P2: `8/5/14` | `64 / 68` | Mid-to-long crowd control. P1 horizontal crack yanks non-boss enemies inward (`-facing * 1.6f`) into kick/grab range + sonic tip pop. P2 **Overhead Snap-Down** slams airborne/stunned targets (`KNOCKDOWN`). |
| **6. CLAWS** (Demon Claws) | 4 | P1: `2/3/5`<br>P2: `2/3/5`<br>P3: `3/4/6`<br>P4: `5/4/11` | `22 / 22 / 24 / 26` | Relentless shredder. Each step lands **twin rapid rakes** (`multi_hits=2`, 2f apart) with 3-claw diagonal tear marks (`SH_INK`/`SH_TEAL`). Low per-hit pushback locks light foes in a 7-hit flurry ending in a cross-slash knockdown. |
| **7. HAMMER** (War Hammer) | 2 | P1: `9/5/14`<br>P2: `12/6/18` | `34 / 46 (AoE)` | Earth-shattering weight (`0.90×` walk). P1 horizontal golf-swing (`HEAVY`, massive poise break, 6f hitstop, `armor_frames=4`). P2 **Seismic Slam** (`SWING_SLAM_AOE`, 46×24px shockwave ring, launches/flattens all nearby foes, `shake=8`, 7f hitstop). |
| **8. SAI** (Twin Sai) | 4 | P1: `2/3/6`<br>P2: `2/3/6`<br>P3: `3/3/7`<br>P4: `5/4/10` | `24 / 24 / 26 / 28` | Precision executioner. Rapid alternating thrusts + `2.2×` **Riposte** multiplier on `ST_STUNNED` enemies (with bright cross-flash + `"RIPOSTE!"` + extra 3f hitstop). Fastest cancel windows (`cancel_at=3`). |
| **9. BOMB** (Fire Gourd) | 1 | P1: `6/3/12` | Throw (`110px` arc) | Tactical explosive. Windup cocks gourd behind head with sparking fuse; active tosses parabolic projectile (`vx=3.4, vz=3.0`) that explodes on contact or ground bounce in a 42×22px blast (`KNOCKDOWN`, `shake=7`). |
| **10. SHIELD** (Iron Buckler) | 2 | P1: `5/5/10`<br>P2: `7/6/13` | `26 / 32` | **Aggressive Battering Ram** (replaces legacy block role). P1 **Armored Bash** (`armor_frames=5`, forward lunge, huge poise damage `32`, shoves & breaks enemy guards). P2 **Shield Charge Slam** (`armor_frames=6`, bowls through enemies with `KNOCKDOWN` + `"BASH!"`). |
| **11. ODACHI** *(Verified Benchmark)* | 3 | P1: `5/4/9`<br>P2: `5/4/10`<br>P3: `8/5/14` | `44 / 46 / 52` | **Great Katana Showcase.** Weighty *Double Dragon* cadence: P1 horizontal draw slash → P2 rising reverse slash → P3 overhead Heaven Cleave (`KNOCKDOWN`). Tip sweet-spot (`dx >= 28px`) deals bonus impact; full 5-pose `get_hand_socket()` integration across all standing/moving/hurt sprites + `WZ_BEHIND`/`WZ_FRONT` layering. |

### 4.1 Armed `J` (`R1`) / `K` (`R2`) / `I` (`L2` Weapon Art) & Chi Economy
- **Unarmed (`WPN_NONE` / `FISTS`):** Preserves classic *Double Dragon* controls (`J` = Punch 1-2-Uppercut, `K` = Kick Shove / Roundhouse Sweep, `L + K` = Flying Jump Kick, `I` = *Perseverance* poise aura).
- **Armed:**
  - **`J` (`R1` Light Attack):** 1–4 hit weapon combo chain (`r1_steps[]`), combo-locking hitstun on openers.
  - **`K` (`R2` Heavy / Signature Attack):** Weapon's unique heavy or utility move (`r2_step`), **cross-cancellable** out of `R1` (`J → K` or `J → J → K`) at `cancel_at`.
  - **`I` (`L2` Weapon Art):** Weapon's built-in *Dark Souls* signature art (`l2_art`), costing **`45–65 Chi`**.
  - **`L + K`:** Remains universal **Flying Jump Kick** (weapon hidden `visible = 0`) so aerial crowd control always feels crisp.
- **Slow Chi Economy (Earned Resource):** Passive Chi regen is intentionally slow (`1 Chi` every `18–24f`, boosted slightly by `SPI` / `ART_CHI_VESSEL`). Players primarily build Chi by landing melee `R1`/`R2` hits (`+3..+6 Chi`, highest on bare fists), making `I` Weapon Arts and Martial Skills genuine high-stakes spenders rather than spammable buttons.

---

## 5. Visual Modifiers, Durability & Lifecycle Polish

### 5.1 Diegetic Modifier Telegraphing (In-Hand + On-Swing)
Players must recognize a weapon's modifier **on the character**, not only by reading the bottom HUD text:
- **`MOD_BLAZING`:** Rising 1–2px `SH_PALE`/`SH_INK` ember pixels from `tip` every 8 frames; swing smear leaves lingering burning sparks; hit triggers flame burst.
- **`MOD_THUNDER`:** Crackling 3px zig-zag `SH_PALE` spark flickers along the blade every 10 frames; hit draws a crisp jagged 2-segment lightning bolt to the chained target.
- **`MOD_VENOM`:** Dripping 1px `SH_TEAL` droplets falling from `tip` to ground; hit leaves toxic bubbles.
- **`MOD_VAMPIRIC`:** Dark `SH_INK` aura motes drifting *inward* toward the hero on hit (visualizing HP drain).
- **`MOD_HEAVY`:** Thicker 2px `SH_INK` outer swing smear + `+1f` extra hitstop + heavier screen shake (`+2`).
- **`MOD_SWIFT`:** `-1f` startup & `-2f` recovery on all steps + double trailing ghost-arc (`SH_MINT`).
- **`MOD_GIANT`:** Weapon drawn with extended reach smear (`1.35×` arc) + shockwave ring at tip.
- **`MOD_CURSED`:** Inverted-polarity flicker (`SH_INK` core with `SH_PALE` outline) every 6 frames; dark cross-burst on hit.

### 5.2 Durability Telegraphing & Shatter Payoff
- **High (`> 3` hits left):** Normal rendering.
- **Low (`<= 3` hits left):** Subtle 1px `SH_PALE` crack/glint blink on the weapon every 12 frames + HUD durability pips blink.
- **Final Hit (`dur == 1`):** Weapon pulses steadily; **always grants `+1` HitWeight tier** (guaranteed stagger/knockdown) so the break feels heroic, not punishing! (And `3×` explosion with `ART_FRAGILE_MIGHT`.)
- **On Break (`dur → 0`):**
  1. `6f` hitstop + `SFX_WPN_BREAK` (metallic snap + crunch).
  2. Spawn 6–8 spinning 2×2 `SH_INK`/`SH_PALE` blade-shard particles bursting from `tip` with gravity and 1 ground bounce.
  3. Automatically fall back to next bag weapon or Fists on recovery end with zero stuck frames.

### 5.3 Seamless Pickup, Swap & Ground Drops
- **Ground Drop Readability:** Dropped weapons bob 1px on the street with a crisp `SH_INK` shadow beneath them and a 1-frame `SH_PALE` glint sweep every 40 frames so they stand out on the `#E1F8D0` road.
- **Weapon Swap (`Q` / `E`):** Plays a crisp 4-frame draw-glint (`SH_PALE` diagonal flash at `hand_socket`) + soft `SFX_EQUIP` click + 24-frame tiny floating weapon tag above the hero (`"VOLT KATANA"`) so the player never has to take their eyes off the fight to check the bottom HUD.
- **Swap-Cancel:** Players can swap weapons during `ST_IDLE`, `ST_WALK`, or the recovery tail of any attack without freezing movement.

---

## 6. Audio Design for Weapon 手感

Weapon audio must layer **Swing Whoosh** (played on `active` frame 0) + **Material Impact** (played on hit):

| Category | Swing Whoosh | Impact Sound |
|---|---|---|
| Fists / Claws | Fast dry snap (`SFX_WHOOSH_LIGHT`) | Meaty arcade thwack (`SFX_HIT_FLESH`) |
| Dao / Katana / Sai | High-pitched air slice (`SFX_WHOOSH_BLADE`) | Crisp metallic cut (`SFX_HIT_SLASH`) |
| Staff / Halberd | Mid-low wind sweep (`SFX_WHOOSH_POLE`) | Hollow crack / sweet-spot ring (`SFX_HIT_POLE`) |
| Hammer / Shield | Deep heavy whoosh (`SFX_WHOOSH_HEAVY`) | Bass crunch + thud (`SFX_HIT_CRUSH`) |
| Whip | Rising snap crack (`SFX_WHIP_CRACK`) | Sharp lash pop (`SFX_HIT_SNAP`) |
| Armor / Poise Clank | *(same)* | Metallic dull clang (`SFX_HIT_CLANK`) |

---

## 7. Implementation Checklist (Phased)

1. **Phase 1 — Data & Hitbox Engine:** Add `WeaponDef`, `AttackStep`, `WEAPON_DEFS[]`, multi-frame `active` window, and `swing_hit_mask` in `soulfist.h` / `data.c` / `game.c`.
2. **Phase 2 — Hand Sockets & Multi-Pose Sprites:** Add `HandSocket` table for all fighter sprites + `WPOSE_HOLD/WINDUP/STRIKE_H/STRIKE_V/FOLLOW` weapon poses + `(grip_x, grip_y, tip_x, tip_y)` metadata in `pack_assets.py` and `sprites.c`.
3. **Phase 3 — Smears, Mod VFX & Shatter:** Implement high-contrast 4-shade swing smears, `WZ_BEHIND/WZ_FRONT` layering, diegetic mod particles, low-durability blink, and shard-burst break VFX.
4. **Phase 4 — Audio & Swap Polish:** Differentiate swing/impact SFX channels and add draw-glint + floating swap tag.
