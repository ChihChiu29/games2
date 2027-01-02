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

### 2.1 Canonical Pose & Weapon Socket Contract (See [`design/poses.md`](../design/poses.md))
Every hero animation—locomotion, basic combos, `R1`/`R2`/`L2` weapon attacks, and all 12 Motion Skills—composes strictly out of the **14 canonical body poses** (`POSE_IDLE..POSE_RECOVER`) and **4 `WeaponCarryMode`s** (`CARRY_LEAD_SWING`, `CARRY_BACK_TUCK`, `CARRY_TRAIL`, `CARRY_BRACE`) defined in [`design/poses.md`](../design/poses.md).

- **No Pose-Based Weapon Hiding:** `visible = 0` on kicks, skills, or knockdowns is **permanently retired**. Weapon rendering is skipped **only** when `wclass == WPN_NONE` or `f->wpn_in_flight == 1` (`WPN_CHAKRAM` boomerang / `WPN_GOURD` throw).
- **Why `WZ_BEHIND` vs `WZ_FRONT` matters:**
  - During **Windup (`POSE_COIL`)**, drawing the weapon `WZ_BEHIND` wraps it behind the shoulder for 3D depth (except `WPN_FLAG_WRIST_GEAR` forearm gear like Claws/Buckler which stay `WZ_FRONT`).
  - On **Active (`POSE_LUNGE`, `POSE_RISE`, `POSE_SLAM`)**, snapping to `WZ_FRONT` delivers instant visual punch.
  - During **Walk / Jump (`POSE_WALK`)**, the socket drops 8px (`(10,15)` → `(9,23)`, `WZ_FRONT`) to stay locked to the lowered swinging fist.
  - During **360° Spins (`POSE_SPIN` + `PKEY_FLIP_4F`)**, `CARRY_LEAD_SWING` automatically toggles `WZ_FRONT ↔ WZ_BEHIND` so the weapon orbits around the hero.

#### 2.1a How `design/poses.md` Governs Weapon Authoring (Mandatory 5-Rule Contract)
A weapon is **never** designed for `POSE_IDLE` alone. Every weapon class in [`design/weapons.md`](../design/weapons.md) MUST populate `WeaponSpriteMeta` (`design/poses.md` §4) so it works across **all 14 body poses and all 12 Motion Skills** automatically:
1. **5 Crisp `WpnPose` Sprites:** Author `WPOSE_HOLD`, `WPOSE_WINDUP`, `WPOSE_STRIKE_H`, `WPOSE_STRIKE_V`, and `WPOSE_FOLLOW` with pixel-measured `(grip_x, grip_y)` and `(tip_x, tip_y)` (0px drift on every pose).
2. **`trail_wpose` Selection (`CARRY_TRAIL`):** Rear-angled blades/staves set `trail_wpose = WPOSE_WINDUP`; overhead-windup weapons (Claymore, Great Axe, War Hammer, Halberd, Fire Gourd) MUST set `trail_wpose = WPOSE_FOLLOW` so low slides (`SK_GALE_SLIDE`) never stick a hammer vertically out of the hero's hip.
3. **Front-Carry Flags (`WeaponSpriteMeta.flags`):** Set `WPN_FLAG_FRONT_CARRY` for front-held weapons (`Longsword`, `Estoc`, `Chain Whip`, `Chakram`, `Fire Gourd`) so `POSE_IDLE` renders `WZ_FRONT`; set `WPN_FLAG_WRIST_GEAR` for forearm gear (`Claws`, `Iron Buckler`) so both `POSE_IDLE` and `POSE_COIL` render `WZ_FRONT`.
4. **Horizontal Prone Safety (`POSE_DOWN`):** `WPOSE_STRIKE_H` MUST be genuinely horizontal so `POSE_DOWN` lies flat along the ground baseline (`y <= 27`, clamped by `draw_hero_with_weapon()`).
5. **Thrown-State Flag (`wpn_in_flight`):** Thrown weapons (`WPN_CHAKRAM`, `WPN_GOURD`) set `f->wpn_in_flight = 1` on release frame and clear it on return / recovery end.
- **Enemy Sprites:** Enemy `IDLE` / `WALK` / `WINDUP` / `ATK` / `HURT_HI` / `HURT_LO` continue using pixel-measured per-sprite `get_hand_socket(body_sid, &hx, &hy)` from `assets_data.c`.
- **No Custom Body Sprites Per Weapon:** Every weapon's `R1`, `R2`, and `L2` animations MUST map onto the `SwingShape → PoseKey[]` & `R1` combo-alternation table in [`design/poses.md` §6](../design/poses.md).

### 2.2 Multi-Pose Weapon Sprites (No Blobby Runtime Rotation)
Runtime pixel rotation destroys crisp 1px `SH_INK` outlines at 16–28px resolution. Instead, each weapon class authors **5 crisp pixel poses** (or procedurally composes shaft + head in `pack_assets.py` with clean 1px `SH_INK` outline):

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
  - *Horizontal slash (Longsword, Katana, Odachi, Halberd):* Sweeping crescent polygon/band from `sx + facing * 6` to `sx + facing * reach`, height 8–14px, tapering at the trailing end.
  - *Vertical slam (War Hammer, Great Axe, Finisher):* 90° quarter-circle overhead arc from `(sx - facing*6, sy - 42)` down to `(sx + facing*reach, sy - 4)`, followed by a ground dust ring (`fb_rect_outline` expanding over 6 frames).
  - *Thrust / Stab (Estoc, Longsword R2, Iron Bo R1 P1, Halberd R1 P1):* 3-line parallel speed-needle taper (`SH_INK` center + `SH_TEAL` flanks) extending 6px past the weapon tip.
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
    uint8_t   multi_hits;   /* 1 = normal; 2 = rapid twin-hit (Claws/Twinblade); 4 = Estoc L2 */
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
  - Openers (`R1` steps 1–2) deal `32–36f` hitstun with tiny `0.25–0.32f` reel pushback so combos connect cleanly without pushing foes out of range; only `R1` finishers, `R2` (`K` — Kick when unarmed, weapon heavy when armed), and Heavy weapons shove/launch.
- **Clinch Grab Coexistence:** Armed melee attacks take priority over clinch grabs on fresh enemies; clinch grab engages **only** on reeling/dizzy foes (`ST_HURT`/`ST_STUNNED`) or when bare-handed (`WPN_NONE`).
- **Classic Jump Kick (`L` + `K`):** Grounded jump arc `vz=4.6f`, `vx=±1.45f`; Jump Kick connects cleanly against grounded enemies up to `z <= 28` with `32px` forward reach.
- **Generous Arcade Motion Input Buffer (`input_buf.c`):** Keep a `28f` directional history allowing up to `18f` between double-tap forward (`→→+J` / `←←+J`) taps and `12f` from the 2nd tap to `J`/`K` (with wide `↓↑` and `↓→` windows) so motion skills register reliably on keyboard and gamepad.
- **Verified Reference Benchmark (`WPN_ODACHI`):** `ODACHI_STEPS[3]` (`R1` P1: `5/4/9`, P2: `5/4/10`, P3: `8/5/14`; reach `44/46/52px`; sweet-spot `dx >= 28px`; 5 hand-socketed poses with `WZ_BEHIND`/`WZ_FRONT` transitions across canonical poses `POSE_IDLE`, `POSE_WALK`, `POSE_LUNGE`, `POSE_RISE`, `POSE_DASH`, `POSE_HURT`; cross-cancel into `K` (`R2`); 4-shade motion smears; diegetic mod tip VFX; swap draw-glint) is the approved gold standard for migrating all remaining weapon classes.

---

## 4. Weapon Roster & Control Architecture (16 Classes — See [`design/weapons.md`](../design/weapons.md))

> **Zero-Duplicate Rule (Weapons & Skills):** Quality over quantity. Every weapon class and every combo skill MUST occupy a distinct mechanical, visual, and tactile niche (reach, cadence, hitbox shape, and signature payoff). **If two weapons or two skills feel similar in play, remove one of them**—never pad the roster with redundant stat-tweaked variants.
> **Single Source of Truth:** The complete 16-weapon Dark Souls `R1`/`R2`/`L2` roster (`FISTS`, `LONGSWORD`, `KATANA`, `ODACHI`, `CLAYMORE`, `ESTOC`, `CLAWS`, `TWINBLADE`, `IRON BO`, `HALBERD`, `GREAT AXE`, `WAR HAMMER`, `IRON BUCKLER`, `CHAIN WHIP`, `CHAKRAM`, `FIRE GOURD`)—including exact frame data, `WeaponSpriteMeta` flags/trail rules, and `PoseKey` mappings—lives in [`design/weapons.md`](../design/weapons.md).

### 4.1 Armed `J` (`R1`) / `K` (`R2`) / `I` (`L2` Weapon Art) & Chi Economy
- **Unarmed (`WPN_NONE` / `FISTS`):** Preserves classic *Double Dragon* controls (`J` = Punch 1-2-Uppercut, `K` = Grounded `POSE_KICK` Shove, `L + K` = Flying Jump Kick, `I` = *Perseverance* poise aura).
- **Armed:**
  - **`J` (`R1` Light Attack):** 1–4 hit weapon combo chain (`r1_steps[]`), combo-locking hitstun on openers, alternating body poses per [`design/poses.md` §6](../design/poses.md).
  - **`K` (`R2` Heavy / Signature Attack):** Weapon's unique heavy or utility move (`r2_step`), **cross-cancellable** out of `R1` (`J → K` or `J → J → K`) at `cancel_at`.
  - **`I` (`L2` Weapon Art):** Weapon's built-in *Dark Souls* signature art (`l2_art`), costing **`45–65 Chi`** (distinct from permanent `18–35 Chi` Motion Skills in [`design/skills.md`](../design/skills.md)).
  - **`L + K`:** Remains universal **Flying Jump Kick** (`POSE_AIR_KICK` + `CARRY_BACK_TUCK` — weapon stays visibly tucked behind back).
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
- **`MOD_SWIFT`:** `-1f` startup & `-2f` recovery on all steps (clamped to **`>= 2f` floor**) + double trailing ghost-arc (`SH_MINT`).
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
| Longsword / Katana / Odachi / Estoc / Twinblade / Chakram | High-pitched air slice (`SFX_WHOOSH_BLADE`) | Crisp metallic cut (`SFX_HIT_SLASH`) |
| Iron Bo / Halberd | Mid-low wind sweep (`SFX_WHOOSH_POLE`) | Hollow crack / sweet-spot ring (`SFX_HIT_POLE`) |
| Claymore / Great Axe / War Hammer / Iron Buckler | Deep heavy whoosh (`SFX_WHOOSH_HEAVY`) | Bass crunch + thud (`SFX_HIT_CRUSH`) |
| Chain Whip / Fire Gourd | Rising snap crack / toss (`SFX_WHIP_CRACK`) | Sharp lash pop / blast (`SFX_HIT_SNAP`) |
| Armor / Poise Clank | *(same)* | Metallic dull clang (`SFX_HIT_CLANK`) |

---

## 7. Implementation Checklist (Phased)

1. **Phase 1 — Data & Hitbox Engine:** Add `WeaponDef`, `AttackStep`, `WEAPON_DEFS[]`, multi-frame `active` window, and `swing_hit_mask` in `soulfist.h` / `data.c` / `game.c`.
2. **Phase 2 — Canonical Poses & Multi-Pose Weapon Sprites:** Implement `POSE_DEFS[14]`, `draw_hero_with_weapon()`, and `WeaponSpriteMeta` (`WPOSE_HOLD/WINDUP/STRIKE_H/STRIKE_V/FOLLOW` + `grip`/`tip`/`trail_wpose`/`flags`) per [`design/poses.md`](../design/poses.md) in `src/core/sprites.c` and `src/core/data.c`.
3. **Phase 3 — Smears, Mod VFX & Shatter:** Implement high-contrast 4-shade swing smears, `WZ_BEHIND/WZ_FRONT` layering, diegetic mod particles, low-durability blink, and shard-burst break VFX.
4. **Phase 4 — Audio & Swap Polish:** Differentiate swing/impact SFX channels and add draw-glint + floating swap tag.
