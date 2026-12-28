# SOUL FIST — Final Weapon Roster Design (`design/weapons.md`)

> **Design Basis:** Built strictly from [docs/weapon_design.md](../docs/weapon_design.md) — **Zero-Duplicate Rule**, Full-Sprite-Set Hand-Socket Contract (`get_hand_socket()`), 5-pose `WZ_BEHIND`/`WZ_FRONT` layering, multi-frame sweeping hitboxes (`swing_hit_mask`), *Double Dragon* hitstop/hitstun cadence, and 256-color NES-era palette banks (`THEME_16C_DEMO`).

---

## 1. Roster Size & Zero-Duplicate Audit: **8 Weapons Total**

Following the **Zero-Duplicate Rule**, the legacy 12-weapon list is pruned to **8 strictly orthogonal weapons** (**1 Unarmed Baseline + 7 Breakable Weapon Classes**):

| Cut Legacy Weapon | Reason Removed (Zero-Duplicate Rule) |
|---|---|
| `DAO` | Shorter, blander curved sword redundant with `ODACHI`. |
| `KATANA` | Overlaps `ODACHI` (curved Japanese slashing blade); Iaido crispness is folded into `ODACHI`. |
| `HALBERD` | Overlaps `STAFF` (long polearm thrust) and `ODACHI` (tip sweet-spot spacing). |
| `SAI` | Overlaps `CLAWS` (4-step ultra-fast short-range flurry); its `ST_STUNNED` riposte bonus is folded into `CLAWS`. |

### Roster Matrix (Zero Mechanical Overlap)

| # | Weapon | Role / Signature Niche | Combo | Reach (px) | Walk Mult | Base DMG | Base DUR |
|---|---|---|---|---|---|---|---|
| 0 | **FISTS** *(Unarmed)* | Snappy 1-2-Uppercut, Chi builder (`+3/hit`), free Clinch Grab | 3 | `23 / 24 / 26` | `1.04×` | `0` (STR) | `∞` |
| 1 | **CLAWS** *(Demon Claws)* | Ultra-fast 4-step twin-hit flurry + `2.0×` Stunned Riposte | 4 | `22 / 22 / 24 / 26` | `1.06×` | `11` | `16` |
| 2 | **ODACHI** *(Great Katana)* | Playtest benchmark: weighty sweet-spot blade (`dx >= 28px`) | 3 | `44 / 46 / 52` | `1.00×` | `16` | `18` |
| 3 | **STAFF** *(Iron Bo)* | Long poke + **360° Whirlwind Spin** crowd-control polearm | 3 | `44 / 46 / 44 (360°)` | `1.00×` | `10` | `22` |
| 4 | **WHIP** *(Chain Lash)* | Longest melee reach (`68px`); `P1` **yanks** foes inward | 2 | `64 / 68` | `1.00×` | `11` | `15` |
| 5 | **HAMMER** *(War Hammer)* | Slow armored poise-breaker + **Seismic AoE Slam** | 2 | `34 / 46 (AoE)` | `0.90×` | `18` | `11` |
| 6 | **SHIELD** *(Iron Buckler)* | **Armored Battering Ram** (`armor_frames` on bash & charge) | 2 | `26 / 32` | `0.96×` | `9` | `26` |
| 7 | **BOMB** *(Fire Gourd)* | Single-throw **Parabolic Ranged Explosive** (`42×22px` blast) | 1 | `110` (arc) | `1.00×` | `28` | `5` |

### Shared Universal Rules (Apply to All 8 Weapons)
- **Combo-Locking Openers:** Non-finisher hits apply `32–36f` hitstun on normal foes with tiny `0.25–0.32f` reel pushback so full strings connect cleanly.
- **Hitstop:** `4f` light/med, `5f` heavy/kick, `7f` finisher/break/KO (`+1f` with `MOD_HEAVY`, `+2f` on sweet-spot/riposte).
- **Clinch Grab Coexistence:** Armed attacks take priority over clinch grabs on fresh foes; clinch triggers only on `ST_HURT`/`ST_STUNNED` or when unarmed (`FISTS`).
- **Kick Cross-Cancel:** `P1`/`P2` can cancel at `cancel_at` directly into `K` (Kick shove/sweep) with weapon hidden (`visible = 0`).
- **Final-Hit Payoff:** At `dur == 1`, any weapon gains `+1` HitWeight tier (guaranteed knockdown/stagger) and shatters into 6–8 bouncing 2×2 `SH_INK`/`SH_PALE` shards with `6f` hitstop.

---

## 2. Detailed Per-Weapon Design List

---

### 0. FISTS — Unarmed Martial Arts *(Default Baseline)*
- **Identity & Role:** Classic *Double Dragon* street-brawler baseline. Always available when the bag is empty or cycled to unarmed; rewards close-in aggression with `+3 Chi` per landed hit and unrestricted Clinch Grabs on fresh enemies.
- **Core Stats:** `base_dmg = 0` (scales purely from hero STR + `ART_DEMON_CESTUS` `+40%`), `base_dur = ∞`, `combo_len = 3`, `walk_speed_mult = 1.04×`.
- **Combo Frame Data:**
  1. **P1 — Snap Jab:** `S:3 / A:3 / R:7` (`cancel_at: 3`) | `SWING_THRUST` | `HIT_WEIGHT_LIGHT` | `reach: 23`, `depth_y: 15` | `lunge: +1` | `dmg: 90%`, `poise: 10` | `hitstop: 4f` | `+3 Chi`.
  2. **P2 — Cross Hook:** `S:3 / A:3 / R:8` (`cancel_at: 3`) | `SWING_SLASH_H` | `HIT_WEIGHT_LIGHT` | `reach: 24`, `depth_y: 16` | `lunge: +2` | `dmg: 100%`, `poise: 14` | `hitstop: 4f` | `+3 Chi`.
  3. **P3 — Rising Uppercut:** `S:5 / A:4 / R:11` (`cancel_at: 0`) | `SWING_SLASH_V` | `HIT_WEIGHT_LAUNCH` | `reach: 26`, `depth_y: 16` | `lunge: +2` | `dmg: 145%`, `poise: 24` | `hitstop: 7f` | Launches airborne (`vz = 3.2f`) for 1-hit air juggle.
- **Air Attack (`L + J`):** *Air Hammer Fist* — `S:3 / A:6 / R:6`, `reach: 24`, `HIT_WEIGHT_MEDIUM`, knocks airborne foes down cleanly.
- **Sprite & Socket Spec:** Uses native hero body poses (`SPR_HERO_IDLE`, `WALK`, `PUNCH`, `UPPERCUT`, `HURT`) with no weapon overlay (`visible = 0`).
- **Visual Smear & Audio:** Crisp 3-line speed-needle jab streak (`SH_INK`/`SH_PALE`) on P1/P2; vertical rising fist arc on P3. Audio: `SFX_WHOOSH_LIGHT` + `SFX_HIT_FLESH`.

---

### 1. CLAWS — Demon Claws *(Close-Range Rapid Flurry & Riposte)*
- **Identity & Role:** Relentless close-quarters shredder. Lowest reach in the armed roster, compensated by fastest walk speed (`1.06×`), a **4-step twin-hit flurry** (`multi_hits = 2`, 2f apart), and a **2.0× Riposte execution bonus** against `ST_STUNNED` enemies.
- **Core Stats:** `base_dmg = 11`, `base_dur = 16`, `combo_len = 4`, `walk_speed_mult = 1.06×`.
- **Combo Frame Data:**
  1. **P1 — Twin Slash Left:** `S:2 / A:3 / R:5` (`cancel_at: 2`) | `SWING_SLASH_H` | `HIT_WEIGHT_LIGHT` | `reach: 22`, `depth_y: 15` | `lunge: +1` | `dmg: 55% × 2` (`multi_hits=2`), `poise: 8 × 2` | `hitstop: 3f`.
  2. **P2 — Twin Slash Right:** `S:2 / A:3 / R:5` (`cancel_at: 2`) | `SWING_SLASH_H` | `HIT_WEIGHT_LIGHT` | `reach: 22`, `depth_y: 15` | `lunge: +1` | `dmg: 60% × 2` (`multi_hits=2`), `poise: 8 × 2` | `hitstop: 3f`.
  3. **P3 — Cross Rip:** `S:3 / A:4 / R:6` (`cancel_at: 3`) | `SWING_SLASH_H` | `HIT_WEIGHT_MEDIUM` | `reach: 24`, `depth_y: 16` | `lunge: +2` | `dmg: 65% × 2` (`multi_hits=2`), `poise: 10 × 2` | `hitstop: 4f`.
  4. **P4 — X-Rend Finisher:** `S:5 / A:4 / R:11` (`cancel_at: 0`) | `SWING_SLASH_V` | `HIT_WEIGHT_KNOCKDOWN` | `reach: 26`, `depth_y: 18` | `lunge: +3` | `dmg: 155%`, `poise: 26` | `hitstop: 7f` | Deals **`2.0×` `"RIPOSTE!"`** if target is `ST_STUNNED` (`+2f` hitstop, cross-flash).
- **Air Attack (`L + J`):** *Diving Rake* — `S:2 / A:6 / R:5`, `reach: 24`, `multi_hits=2`, shreds airborne foes.
- **Sprite & Socket Spec:** Mounted directly over the fist (`grip = wrist cuff`) via `get_hand_socket()` on `IDLE (10,15)` (`WZ_FRONT`), `WALK (9,23)` (`WZ_FRONT`), `PUNCH (17,15)` (`WZ_FRONT`), `UPPERCUT (11,9)` (`WZ_FRONT`), `HURT (13,18)` (`WZ_FRONT`); hidden on `KICK`/`DOWN`.
- **Visual Smear & Audio:** 3 parallel diagonal claw-tear lines (`SH_INK` outer + `SH_PALE` gleam) forming an `X` on P4. Audio: `SFX_WHOOSH_LIGHT` + rapid double `SFX_HIT_SLASH`.

---

### 2. ODACHI — Great Katana *(Verified Playtest Benchmark: Sweet-Spot Blade)*
- **Identity & Role:** Long-reach curved warblade with deliberate, weighty *Double Dragon* swordsmanship. Rewards spacing via a **Tip Sweet-Spot (`dx >= 28px`)** dealing `1.30×` damage + `+2f` hitstop + `"SWEET!"` callout.
- **Core Stats:** `base_dmg = 16`, `base_dur = 18`, `combo_len = 3`, `walk_speed_mult = 1.00×`.
- **Combo Frame Data *(Playtest-Verified `ODACHI_STEPS`)*:**
  1. **P1 — Horizontal Draw Slash:** `S:5 / A:4 / R:9` (`cancel_at: 4`) | `SWING_SLASH_H` | `HIT_WEIGHT_MEDIUM` | `reach: 44`, `min_x: 28`, `depth_y: 16` | `lunge: +2` | `dmg: 95%`, `poise: 16` | `hitstop: 4f` (`6f` sweet-spot).
  2. **P2 — Rising Reverse Slash:** `S:5 / A:4 / R:10` (`cancel_at: 4`) | `SWING_SLASH_H` | `HIT_WEIGHT_MEDIUM` | `reach: 46`, `min_x: 28`, `depth_y: 18` | `lunge: +3` | `dmg: 110%`, `poise: 22` | `hitstop: 4f` (`6f` sweet-spot).
  3. **P3 — Overhead Heaven Cleave:** `S:8 / A:5 / R:14` (`cancel_at: 0`) | `SWING_SLASH_V` | `HIT_WEIGHT_KNOCKDOWN` | `reach: 52`, `min_x: 28`, `depth_y: 20` | `lunge: +4` | `dmg: 150%`, `poise: 32` | `hitstop: 7f` (`9f` sweet-spot).
- **Air Attack (`L + J`):** *Falling Crescent Cut* — `S:4 / A:5 / R:8`, `reach: 42`, `HIT_WEIGHT_MEDIUM`.
- **Sprite & Socket Spec:** Full 5-pose set (`SPR_ODACHI_HOLD/WINDUP/STRIKE_H/STRIKE_V/FOLLOW`) anchored to `get_hand_socket()`:
  - `IDLE (10,15)` → `WPOSE_HOLD`, `WZ_BEHIND` (rested over shoulder).
  - `WALK (9,23)` & `HURT (13,18)` → `WPOSE_HOLD`, **`WZ_FRONT`** (gripped in lowered moving hand).
  - Startup → `WPOSE_WINDUP`, `WZ_BEHIND` (cocked behind back with 1f `SH_PALE` edge glint).
  - Active/Recovery → `WPOSE_STRIKE_H`/`V` → `WPOSE_FOLLOW`, `WZ_FRONT`.
  - Hidden on `KICK`/`DOWN`.
- **Visual Smear & Audio:** High-contrast crescent smear (`SH_INK` outer + `SH_PALE` core + `SH_TEAL` wake) on P1/P2; full 90° overhead cleave arc on P3; diegetic mod particles at exact `tip` pixel. Audio: `SFX_WHOOSH_BLADE` + `SFX_HIT_SLASH`.

---

### 3. STAFF — Iron Bo *(360° Crowd-Control Polearm)*
- **Identity & Role:** Durable space-control polearm built for fighting outnumbered. Keeps enemies at bay with a long straight poke, then clears both sides simultaneously with a **360° Whirlwind Spin** finisher.
- **Core Stats:** `base_dmg = 10`, `base_dur = 22`, `combo_len = 3`, `walk_speed_mult = 1.00×`.
- **Combo Frame Data:**
  1. **P1 — Long Thrust Poke:** `S:4 / A:4 / R:8` (`cancel_at: 3`) | `SWING_THRUST` | `HIT_WEIGHT_MEDIUM` | `reach: 44`, `depth_y: 14` | `lunge: +2` | `dmg: 95%`, `poise: 14` | `hitstop: 4f`.
  2. **P2 — Overhead Vault Smack:** `S:5 / A:4 / R:9` (`cancel_at: 4`) | `SWING_SLASH_V` | `HIT_WEIGHT_MEDIUM` | `reach: 46`, `depth_y: 16` | `lunge: +2` | `dmg: 110%`, `poise: 20` | `hitstop: 5f`.
  3. **P3 — 360° Whirlwind Spin:** `S:6 / A:6 / R:12` (`cancel_at: 0`) | `SWING_SPIN_360` | `HIT_WEIGHT_KNOCKDOWN` | `reach: 44` (**both left & right**), `depth_y: 22` | `lunge: 0` | `dmg: 135%`, `poise: 28` | `hitstop: 6f` | Knocks flankers away in both directions.
- **Air Attack (`L + J`):** *Helicopter Spin* — `S:4 / A:6 / R:7`, `SWING_SPIN_360`, `reach: 38`, clears surrounding air/ground foes.
- **Sprite & Socket Spec:** 5 poses (`HOLD`, `WINDUP`, `STRIKE_H`, `STRIKE_V`, `FOLLOW`), grip centered at shaft midpoint (`grip_x = w/2`) so the staff extends symmetrically behind/in front of the body; `WZ_BEHIND` on `IDLE`/windup, `WZ_FRONT` on `WALK`/`HURT`/active.
- **Visual Smear & Audio:** 3-line parallel thrust needle on P1; twin horizontal spinning oval bands (`SH_INK`/`SH_PALE`/`SH_TEAL`) wrapping front and back of the hero on P3. Audio: `SFX_WHOOSH_POLE` + `SFX_HIT_POLE`.

---

### 4. WHIP — Chain Lash *(Long-Range Displacement & Enemy Yank)*
- **Identity & Role:** Tactical mid-to-long-range crowd manipulator. The only weapon that **pulls enemies toward you** (`P1` Yank) to break thrower/poker spacing and set up kicks, clinches, or weapon swaps, followed by an overhead snap-down slam.
- **Core Stats:** `base_dmg = 11`, `base_dur = 15`, `combo_len = 2`, `walk_speed_mult = 1.00×`.
- **Combo Frame Data:**
  1. **P1 — Horizontal Crack & Yank:** `S:6 / A:4 / R:11` (`cancel_at: 5`) | `SWING_WHIP_LASH` | `HIT_WEIGHT_MEDIUM` | `reach: 64`, `depth_y: 15` | `lunge: 0` | `dmg: 95%`, `poise: 18` | `hitstop: 4f` | **Yanks** non-boss targets inward (`vx = -facing * 1.8f`) into close range!
  2. **P2 — Overhead Snap-Down:** `S:8 / A:5 / R:14` (`cancel_at: 0`) | `SWING_SLASH_V` | `HIT_WEIGHT_KNOCKDOWN` | `reach: 68`, `depth_y: 18` | `lunge: +1` | `dmg: 145%`, `poise: 30` | `hitstop: 6f` | Slams airborne/juggled or stunned foes straight into a hard ground bounce.
- **Air Attack (`L + J`):** *Diagonal Lash* — `S:5 / A:5 / R:8`, `reach: 56`, catches grounded foes from safe height.
- **Sprite & Socket Spec:** Coiled handle in `WPOSE_HOLD`/`WALK`/`HURT` (`WZ_FRONT`), cocked coil behind shoulder in `WPOSE_WINDUP` (`WZ_BEHIND`), procedurally rendered 10-segment catmull/sine chain extending from `get_hand_socket()` to `reach_x` during `active` with a bright `SH_PALE`/`SH_INK` sonic crack pop at the tip.
- **Visual Smear & Audio:** Segmented iron chain (`SH_INK`/`SH_TEAL` alternating links) + 5×5 tip crack starburst; slack sinusoidal recoil during recovery. Audio: `SFX_WHIP_CRACK` + `SFX_HIT_SNAP`.

---

### 5. HAMMER — War Hammer *(Slow Armored Poise-Crusher & Seismic AoE)*
- **Identity & Role:** Maximum impact weight (`0.90×` walk speed, lowest melee durability `11`). Trades speed for **Hyper-Armor** on startup/active, massive poise destruction against Elites/Bosses, and an earth-shattering **Seismic AoE Slam**.
- **Core Stats:** `base_dmg = 18`, `base_dur = 11`, `combo_len = 2`, `walk_speed_mult = 0.90×`.
- **Combo Frame Data:**
  1. **P1 — Armored Golf Swing:** `S:9 / A:5 / R:14` (`cancel_at: 7`) | `SWING_SLASH_H` | `HIT_WEIGHT_HEAVY` | `reach: 34`, `depth_y: 18` | `lunge: +3` | `dmg: 115%`, `poise: 38` | `armor_frames: 4` | `hitstop: 6f`, `shake: 5` | Doubles foes over (`POSE_HURT_LO`) and shatters `AI_GUARD`.
  2. **P2 — Seismic Crater Slam:** `S:12 / A:6 / R:18` (`cancel_at: 0`) | `SWING_SLAM_AOE` | `HIT_WEIGHT_KNOCKDOWN` | `reach: 46` (radial AoE from impact point), `depth_y: 24` | `lunge: +4` | `dmg: 165%`, `poise: 52` | `armor_frames: 5` | `hitstop: 7f`, `shake: 8` | Flattens all foes in impact ring.
- **Air Attack (`L + J`):** *Meteor Drop* — `S:6 / A:6 / R:12`, accelerates fall (`vz = -5.0f`), triggers mini shockwave on landing.
- **Sprite & Socket Spec:** Heavy iron maul rested over shoulder on `IDLE` (`WZ_BEHIND`), carried low two-handed on `WALK`/`HURT` (`WZ_FRONT`), raised high overhead on `WPOSE_WINDUP` (`WZ_BEHIND` + glint), slammed to street level on `WPOSE_STRIKE_V` (`WZ_FRONT`).
- **Visual Smear & Audio:** Thick 2px `SH_INK` outer smear + expanding street dust ring (`fb_rect_outline` over 6f) + flying rock chips on P2. Audio: `SFX_WHOOSH_HEAVY` + `SFX_HIT_CRUSH`.

---

### 6. SHIELD — Iron Buckler *(Aggressive Armored Battering Ram)*
- **Identity & Role:** Because passive Block/Parry was permanently removed (`L` = Jump), the Iron Buckler is redesigned as a **high-durability (`26`) aggressive ramming weapon**. Grants the longest **active super-armor** (`armor_frames = 5/6`) to bulldoze through enemy swings and crack `AI_GUARD` stances.
- **Core Stats:** `base_dmg = 9`, `base_dur = 26`, `combo_len = 2`, `walk_speed_mult = 0.96×`.
- **Combo Frame Data:**
  1. **P1 — Armored Guard Bash:** `S:5 / A:5 / R:10` (`cancel_at: 4`) | `SWING_BASH` | `HIT_WEIGHT_HEAVY` | `reach: 26`, `depth_y: 16` | `lunge: +3` | `dmg: 100%`, `poise: 34` | `armor_frames: 5` | `hitstop: 5f`, `shake: 4` | Instant guard-break vs `AI_GUARD` (`"CRUSH!"`).
  2. **P2 — Shield Charge Slam:** `S:7 / A:6 / R:13` (`cancel_at: 0`) | `SWING_BASH` | `HIT_WEIGHT_KNOCKDOWN` | `reach: 32`, `depth_y: 18` | `lunge: +5` | `dmg: 135%`, `poise: 44` | `armor_frames: 6` | `hitstop: 7f`, `shake: 6` | Bowls through multiple enemies (`"BASH!"`).
- **Air Attack (`L + J`):** *Shield Drop* — `S:4 / A:6 / R:8`, `armor_frames: 3`, knocks down foes beneath hero.
- **Sprite & Socket Spec:** Grip centered (`grip = w/2, h/2`) via `get_hand_socket()` on `IDLE`/`WALK`/`HURT` (`WZ_FRONT`, worn on lead forearm); pulled slightly back on `WPOSE_WINDUP`, thrust flat forward with bright `SH_PALE` metallic rim flash during `armor_frames`.
- **Visual Smear & Audio:** Vertical shock-wall lines (`SH_INK`/`SH_PALE`) ahead of the buckler face during lunge. Audio: `SFX_WHOOSH_HEAVY` + metallic `SFX_HIT_CLANK` / `SFX_HIT_CRUSH`.

---

### 7. BOMB — Fire Gourd *(Single-Use Parabolic Ranged Explosive)*
- **Identity & Role:** Tactical ranged area-denial and crowd opener. The only pure thrown weapon; consumes 1 durability per toss (`base_dur = 5`), clears clustered enemies or snipes backline `AI_THROWER`s from across the lane.
- **Core Stats:** `base_dmg = 28`, `base_dur = 5`, `combo_len = 1`, `walk_speed_mult = 1.00×`.
- **Combo Frame Data:**
  1. **P1 — Lob Fire Gourd:** `S:6 / A:3 / R:12` (`cancel_at: 0`) | `SWING_THROW` | `HIT_WEIGHT_KNOCKDOWN` | `reach: 110` (parabolic `vx = 3.4f, vz = 3.0f`, gravity `0.24f`) | `blast: 42×22px` | `dmg: 100%`, `poise: 40` | `hitstop: 6f`, `shake: 7` | Explodes on enemy contact or 1st ground bounce.
- **Air Attack (`L + J`):** *Downward Bomb Toss* — `S:4 / A:3 / R:8`, steeper arc (`vx = 2.6f, vz = 1.0f`) for bombing enemies directly below.
- **Sprite & Socket Spec:** Held in lead hand (`grip = w/2, h/2+1`) via `get_hand_socket()` on `IDLE`/`WALK`/`HURT` (`WZ_FRONT`) with a live 1px sparkling `SH_PALE`/`SH_INK` fuse pixel at `tip`; cocked behind head on `WPOSE_WINDUP` (`WZ_BEHIND`), released on `active` frame 0.
- **Visual Smear & Audio:** Spinning gourd projectile with trailing ember dots; 3-frame expanding radial blast (`SH_PALE` core → `SH_INK` smoke ring → 10 flying spark flecks). Audio: `SFX_WHOOSH_LIGHT` + `SFX_HEAVY` explosion.
