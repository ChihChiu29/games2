# SOUL FIST — Final 16-Weapon Roster Design (`design/weapons.md`)

> **Authoritative Architecture Reference:** Every weapon below MUST be implemented strictly following [`docs/weapon_design.md`](../docs/weapon_design.md) and [`design/poses.md`](poses.md):
> - **Canonical 14-Pose & Socket Contract:** [`design/poses.md`](poses.md) §1–§4 & §8 (`draw_hero_with_weapon()`, `POSE_DEFS[14]`, 4 `WeaponCarryMode`s: `CARRY_LEAD_SWING`, `CARRY_BACK_TUCK`, `CARRY_TRAIL`, `CARRY_BRACE`). **No pose-based weapon hiding (`visible = 0` is retired)** — weapon rendering is skipped ONLY when `wclass == WPN_NONE` or `f->wpn_in_flight == 1`.
> - **5-Pose Weapon Sprites & `WeaponSpriteMeta`:** [`docs/weapon_design.md`](../docs/weapon_design.md) §2.1a & §2.2 (`WPOSE_HOLD`, `WPOSE_WINDUP`, `WPOSE_STRIKE_H`, `WPOSE_STRIKE_V`, `WPOSE_FOLLOW` with explicit `grip_x, grip_y, tip_x, tip_y`, `trail_wpose`, and `WPN_FLAG_*` — no runtime pixel rotation; `WPOSE_STRIKE_H` MUST be horizontal for prone `POSE_DOWN` floor clamp).
> - **High-Contrast 4-Shade Motion Smears:** [`docs/weapon_design.md`](../docs/weapon_design.md) §2.3 (`SH_INK` outer + `SH_PALE` inner gleam + `SH_TEAL`/`SH_MINT` wake, crisp on all 256-color NES-era palette banks).
> - **Data-Driven `WeaponDef` & Sweeping Hitboxes:** [`docs/weapon_design.md`](../docs/weapon_design.md) §3 & §3.1 (`AttackStep`, `swing_hit_mask` per swing, never 1-frame hit checks).
> - **Combat Feel, Controls & Chi Economy:** [`docs/weapon_design.md`](../docs/weapon_design.md) §3.2 & §4.1 (`J` = `R1` Light Combo, `K` = `R2` Heavy/Signature, `I` = `L2` Weapon Art costing `45–65 Chi`, `L` = Jump, `L+K` = Jump Kick (`POSE_AIR_KICK` + `CARRY_BACK_TUCK`), slow passive Chi regen `1 Chi / 18–24f`, `+3..+6 Chi` on melee `R1`/`R2` hit). Motion Skills (`18–35 Chi`) live in [`design/skills.md`](skills.md).
> - **Mod VFX, Durability Shatter & Audio:** [`docs/weapon_design.md`](../docs/weapon_design.md) §5 & §6 (`dur == 1` gets `+1` HitWeight + 6–8 bouncing shards; layered Whoosh + Impact SFX).

---

## 1. Implementation Playbook (Step-by-Step for `flash` / `flash_lite` Subagents)

To implement or migrate any weapon `#N` from this document into code without guesswork:
1. **Prerequisite:** [`design/poses.md`](poses.md) (`POSE_DEFS[14]`, `WeaponSpriteMeta`, `draw_hero_with_weapon()`) must be implemented first.
2. **Enum, Struct & `soulfist.h` Migration Checklist (`src/core/soulfist.h`, `src/core/data.c`, `src/core/sound.c`):**
   - **Input Bit:** Define `#define IN_ART (1 << 7)` (`I` key) in `soulfist.h` and wire it in `plat_sdl.c` and `plat_dos.c`.
   - **Fighter & State Fields:** Add `ST_PUNCH4`, `ST_WEAPON_ART` to `ActionState`; add `uint8_t wpn_in_flight;` and `uint8_t poise_aura_timer;` to `Fighter`.
   - **`AttackStep` Expansion:** Add `uint8_t multi_hits, armor_frames, sfx_swing, sfx_hit, pose_startup, pose_active, pose_recovery, carry_mode, pkey_flags, behavior;` (`WpnBehId` enum for bespoke mechanics: `WBEH_NONE`, `WBEH_PERSEVERANCE`, `WBEH_GUARD_BREAK`, `WBEH_GUARD_PIERCE_BACKSTEP`, `WBEH_RIPOSTE_2X`, `WBEH_WHIP_YANK`, `WBEH_BOOMERANG`, `WBEH_ORBIT_RINGS`, `WBEH_BOMB_LOB`, `WBEH_BOMB_ROLL`, `WBEH_TRIPLE_BOMB`, `WBEH_VAULT_SLAM`, `WBEH_EARTHSHAKER`, `WBEH_SHIELD_CRASH`, `WBEH_WARCRY_ROAR`). **Overflow Armor Rule:** When `armor_frames > active`, overflow frames begin on the tail of `startup` (`startup - (armor_frames - active)`).
   - **`WeaponClass` Migration Map (12 → 16 classes):** Rename `WPN_DAO → WPN_LONGSWORD`, `WPN_STAFF → WPN_IRON_BO`, `WPN_HAMMER → WPN_WAR_HAMMER`, `WPN_BOMB → WPN_GOURD`, drop `WPN_SAI` (migrate any `ENEMY_DEFS`/`BOSS_DEFS` references to `WPN_ESTOC` or `WPN_CLAWS`), add `WPN_CLAYMORE`, `WPN_ESTOC`, `WPN_TWINBLADE`, `WPN_GREAT_AXE`, `WPN_CHAKRAM`, and update `ENEMY_DEFS`/`BOSS_DEFS`/`save.c` to use enum symbols rather than raw integers.
   - **Audio (`SfxId`):** Map weapon whoosh/impact SFX to existing `SfxId` (`SFX_KICK`, `SFX_HEAVY`, `SFX_WAVE`, `SFX_SKILL`, `SFX_HIT`) or add the new `SFX_WHOOSH_*`/`SFX_HIT_*` IDs to `SfxId` + `sound.c` synthesizer.
3. **5-Pose Sprites (`scripts/pack_assets.py` / `src/core/sprites.c`):** Author 5 poses (`HOLD`, `WINDUP`, `STRIKE_H`, `STRIKE_V`, `FOLLOW`) with 1px `SH_INK` outline and record `(grip_x, grip_y, tip_x, tip_y)`, `trail_wpose`, and `flags` (`WPN_FLAG_FRONT_CARRY` / `WPN_FLAG_WRIST_GEAR`) in `WEAPON_SPR_META[wclass]`.
4. **Pose & Combat Execution (`src/core/game.c`):**
   - Route all hero rendering through `draw_hero_with_weapon()` (zero per-weapon pose hacks; `R1`/`R2`/`L2` map to `PoseKey` sequences via `§2.1` and `design/poses.md §6`).
   - `J` executes `r1_steps[step]`; `K` executes `r2_step` (cancellable from `R1` at `cancel_at`); `I` checks `f->chi >= def->l2_chi_cost`, deducts Chi, spawns `def->l2_name` callout, and executes `l2_art`.
   - Reset `f->swing_hit_mask = 0` at step start; sweep hitbox every `active` frame.
   - Openers apply `32–36f` hitstun + `0.25–0.32f` reel; finishers/R2/L2 apply their listed `HitWeight`. `ST_STUNNED` triggers ONLY via `poise <= 0` or breaking `guard_active == 1`.
   - Slow passive Chi regen (`1 Chi / 20f`) + award `+3..+6 Chi` per landed `R1`/`R2` hit (never on `L2` itself).
5. **Index Sync:** Run `python3 soulfist/scripts/gen_indexes.py` so `data/weapons_index.json` and `/test_weapon.html` update automatically.

---

## 2. Master 16-Weapon Matrix (Zero Duplicates, 16 Distinct Classes)

| # | Weapon *(DS Archetype)* | Area Intro | `J` (`R1` Light) | `K` (`R2` Heavy) | `I` (`L2` Weapon Art) | Chi | DMG | DUR | Walk |
|---|---|---|---|---|---|---|---|---|---|
| 0 | **FISTS** *(Caestus)* | Starter | 1-2-Uppercut (+5 Chi, Clinch) | Martial Kick Shove | **PERSEVERANCE** | 45 | 0 | ∞ | 1.04× |
| 1 | **LONGSWORD** *(Straight Sword)* | Area 0 | 3-hit balanced slashes | Stepping Piercing Thrust | **SQUARE OFF** | 50 | 12 | 20 | 1.00× |
| 2 | **KATANA** *(Uchigatana)* | Area 1 | Fast 3-hit diagonal cuts | Overhead draw-chop | **UNSHEATHE** | 55 | 13 | 15 | 1.04× |
| 3 | **ODACHI** *(Great Katana)* | Area 1 | Weighty sweet-spot slashes | Heaven Cleave knockdown | **DRAGON SEVER** | 60 | 16 | 18 | 1.00× |
| 4 | **CLAYMORE** *(Greatsword)* | Area 2 | Wide armored 2-hit sweeps | Heavy skewer thrust | **LION'S CLAW** | 60 | 17 | 16 | 0.94× |
| 5 | **ESTOC** *(Rapier)* | Area 1 | 4-hit rapid narrow pokes | Backstep + Guard-Pierce Lunge | **REPEATING THRUST** | 50 | 10 | 18 | 1.04× |
| 6 | **CLAWS** *(Demon Claws)* | Area 1 | 4-step twin-hit flurry | `2.0×` Stunned Riposte X-Rend | **FERAL FLURRY** | 45 | 11 | 16 | 1.06× |
| 7 | **TWINBLADE** *(Twinblade)* | Area 2 | Flowing double-end spin cuts | Advancing corkscrew thrust | **WHIRLWIND TORNADO** | 55 | 12 | 17 | 1.02× |
| 8 | **IRON BO** *(Staff)* | Area 0 | Long poke → vault smack | 360° Whirlwind crowd knockback | **VAULTING SLAM** | 50 | 10 | 24 | 1.00× |
| 9 | **HALBERD** *(Glaive)* | Area 2 | Long `54px` sweet-spot pokes | Delayed wide sweeping cleave | **PHANTOM GLAIVE** | 55 | 15 | 16 | 0.96× |
| 10 | **GREAT AXE** *(Executioner)* | Area 3 | Heavy vertical chops | Hook-cleave guard-crack | **WARCRY GUILLOTINE** | 65 | 19 | 13 | 0.92× |
| 11 | **WAR HAMMER** *(Great Club)* | Area 0 | Armored golf-swing | Seismic AoE Pancake Slam | **EARTHSHAKER** | 65 | 18 | 12 | 0.90× |
| 12 | **IRON BUCKLER** *(Greatshield)* | Area 0 | Fast armored bash | Shield Charge knockdown | **SHIELD CRASH** | 55 | 9 | 26 | 0.96× |
| 13 | **CHAIN WHIP** *(Notched Whip)* | Area 0 | `64px` crack + **Yank** inward | Overhead snap-down (`68px`) | **CHAIN STORM** | 55 | 11 | 15 | 1.00× |
| 14 | **CHAKRAM** *(Returning Blade)* | Area 2 | Close curved slashes | **Boomerang Throw** (hits 2×) | **ORBITING RINGS** | 55 | 12 | 16 | 1.04× |
| 15 | **FIRE GOURD** *(Pyro Bomb)* | Area 0 | `110px` parabolic blast lob | Short-fuse floor roll bomb | **CHAOS FIRESTORM** | 60 | 28 | 6 | 1.00× |

### 2.1 `WeaponSpriteMeta` & Canonical Pose Mapping (All 16 Weapons — See [`design/poses.md`](poses.md))

Every weapon uses the exact 14 body poses in [`design/poses.md`](poses.md) with zero custom body sprites:

| # | `WeaponClass` Enum | `WeaponSpriteMeta.flags` | `trail_wpose` | `wpn_in_flight` | `R1` Combo Poses (`CARRY_LEAD_SWING`) | `R2` Pose Sequence | `L2` Pose Sequence |
|---:|---|---|---|---|---|---|---|
| 0 | `WPN_NONE` | `0` | — | Skipped (`NONE`) | P1 `COIL→LUNGE` · P2 `RECOVER→LUNGE` · P3 `COIL→RISE` | `COIL→POSE_KICK→RECOVER` | `COIL→LUNGE→RECOVER` |
| 1 | `WPN_LONGSWORD` | `FRONT_CARRY` | `WPOSE_WINDUP` | No | P1 `COIL→LUNGE` · P2 `RECOVER→LUNGE(+2)` · P3 `COIL→SLAM` | `COIL→LUNGE→RECOVER` | `COIL→RISE→RECOVER` |
| 2 | `WPN_KATANA` | `0` (`BEHIND` idle) | `WPOSE_WINDUP` | No | P1 `COIL→LUNGE` · P2 `RECOVER→LUNGE(+2)` · P3 `COIL→RISE` | `COIL→SLAM→RECOVER` | `COIL→DASH→LUNGE→RECOVER` |
| 3 | `WPN_ODACHI` | `0` (`BEHIND` idle) | `WPOSE_WINDUP` | No | P1 `COIL→LUNGE` · P2 `RECOVER→RISE` · P3 `COIL→SLAM` | `COIL→SLAM→RECOVER` | `COIL→RISE→SLAM→RECOVER` |
| 4 | `WPN_CLAYMORE` | `0` (`BEHIND` idle) | `WPOSE_FOLLOW` | No | P1 `COIL→LUNGE` · P2 `RECOVER→SLAM` | `COIL→LUNGE→RECOVER` | `COIL→RISE→SLAM→RECOVER` |
| 5 | `WPN_ESTOC` | `FRONT_CARRY` | `WPOSE_WINDUP` | No | P1 `COIL→LUNGE` · P2 `RECOVER→LUNGE(+2)` · P3 `COIL→LUNGE` · P4 `LUNGE→RISE` | `COIL→LUNGE→RECOVER` | `COIL→LUNGE→RISE→RECOVER` |
| 6 | `WPN_CLAWS` | `WRIST_GEAR` | `WPOSE_WINDUP` | No | P1 `COIL→LUNGE` · P2 `RECOVER→LUNGE(+2)` · P3 `COIL→LUNGE` · P4 `COIL→RISE` | `COIL→SLAM→RECOVER` | `COIL→LUNGE→RISE→RECOVER` |
| 7 | `WPN_TWINBLADE` | `0` (`BEHIND` idle) | `WPOSE_WINDUP` | No | P1 `COIL→LUNGE` · P2 `RECOVER→LUNGE(+2)` · P3 `COIL→SPIN(FLIP_4F)` | `COIL→LUNGE→RECOVER` | `COIL→SPIN(FLIP_4F)→RECOVER` |
| 8 | `WPN_IRON_BO` | `0` (`BEHIND` idle) | `WPOSE_WINDUP` | No | P1 `COIL→LUNGE` · P2 `COIL→SLAM` · P3 `RECOVER→LUNGE` | `COIL→SPIN(FLIP_4F)→RECOVER` | `COIL→RISE→SLAM→RECOVER` |
| 9 | `WPN_HALBERD` | `0` (`BEHIND` idle) | `WPOSE_FOLLOW` | No | P1 `COIL→LUNGE` · P2 `COIL→SLAM` | `COIL→LUNGE→RECOVER` | `COIL→SPIN(FLIP_4F)→SLAM→RECOVER` |
| 10 | `WPN_GREAT_AXE` | `0` (`BEHIND` idle) | `WPOSE_FOLLOW` | No | P1 `COIL→SLAM` · P2 `RECOVER→SLAM(+2)` | `COIL→LUNGE→RECOVER` | `COIL→SLAM→RECOVER` |
| 11 | `WPN_WAR_HAMMER` | `0` (`BEHIND` idle) | `WPOSE_FOLLOW` | No | P1 `COIL→LUNGE` · P2 `COIL→SLAM` | `COIL→SLAM→RECOVER` | `COIL→SLAM→RECOVER` |
| 12 | `WPN_SHIELD` | `WRIST_GEAR` | `WPOSE_WINDUP` | No | P1 `COIL→LUNGE(BRACE)` · P2 `RECOVER→SLAM(BRACE)` | `COIL→DASH(BRACE)→RECOVER` | `COIL→DASH(BRACE)→LUNGE(BRACE)→RECOVER` |
| 13 | `WPN_WHIP` | `FRONT_CARRY` | `WPOSE_WINDUP` | No | P1 `COIL→LUNGE` · P2 `RECOVER→LUNGE(+2)` | `COIL→SLAM→RECOVER` | `COIL→SPIN(FLIP_4F)→RECOVER` |
| 14 | `WPN_CHAKRAM` | `FRONT_CARRY` | `WPOSE_WINDUP` | **Yes** (`R2` & `L+J`) | P1 `COIL→LUNGE` · P2 `RECOVER→LUNGE(+2)` | `COIL→LUNGE(in_flight=1)→RECOVER` | `COIL→SPIN(FLIP_4F)→RECOVER` |
| 15 | `WPN_GOURD` | `FRONT_CARRY` | `WPOSE_FOLLOW` | **Yes** (post-release) | P1 `COIL→LUNGE(in_flight=1)→RECOVER` | `COIL→SWEEP(in_flight=1)→RECOVER` | `COIL→RISE(in_flight=1)→RECOVER` |

---

## 3. Detailed Per-Weapon Specifications (All 16 Classes)

*(Format key: `S/A/R/C` = Startup / Active / Recovery / Cancel_at frames; `HitWeight` per `docs/weapon_design.md` §3; `reach/dy` in pixels; `lunge` in 0.25px/f units; `dmg%/poise` = % base dmg / poise dmg. Default `L+J` Air Attack contract unless overridden: `depth_y=16, dmg=90%, poise=16, hitstop=4f, SWING_SLASH_H, POSE_LUNGE`.)*

---

### 0. FISTS — Unarmed Martial Arts *(Caestus Baseline)*
- **Role:** Fast *Double Dragon* brawler baseline; highest Chi generation (`+5 Chi`/hit), unrestricted Clinch Grab on fresh enemies, zero durability loss.
- **Stats:** `base_dmg=0` (hero STR + `ART_DEMON_CESTUS`), `base_dur=∞`, `combo_len=3`, `walk=1.04×`, `l2_chi_cost=45`.
- **`J` (`R1` Light):**
  - P1 Snap Jab: `3/3/7/3` | `SWING_THRUST` | `LIGHT` | `23/15` | `lunge:+1` | `90%/10` | `hitstop:4f`.
  - P2 Cross Hook: `3/3/8/3` | `SWING_SLASH_H` | `LIGHT` | `24/16` | `lunge:+2` | `100%/14` | `hitstop:4f`.
  - P3 Rising Uppercut: `5/4/11/0` | `SWING_SLASH_V` | `LAUNCH` | `26/16` | `lunge:+2` | `145%/24` | `hitstop:7f` (`vz=3.2f`).
- **`K` (`R2` Heavy):** Martial Kick Shove (`4/4/9/0`, `reach:28`, `HEAVY`, shoves foe back; uses `POSE_KICK`).
- **`I` (`L2` — `PERSEVERANCE`, `45 Chi`):** `4/6/8/0` | Grants `90f` Iron Poise Aura (hyper-armor + 40% damage reduction) + immediate `34px` radial stagger burst (`poise:30`, `shake:5`).
- **`L+J` Air:** Hammer Fist (`3/6/6`, `24px`, `MEDIUM`).
- **Sockets/Visuals/Audio:** `wclass == WPN_NONE` (native hero sprites; `POSE_KICK` for unarmed `R2`, `POSE_AIR_KICK` for `L+K`). 3-line jab streaks; `SH_PALE` pulsing body outline during Perseverance. `SFX_WHOOSH_LIGHT` + `SFX_HIT_FLESH`.

---

### 1. LONGSWORD — Straight Sword *(All-Rounder)*
- **Role:** Classic *Dark Souls* dependable blade with balanced speed, clean horizontal crowd slashes, and a stepping thrust `R2`.
- **Stats:** `base_dmg=12`, `base_dur=20`, `combo_len=3`, `walk=1.00×`, `l2_chi_cost=50`.
- **`J` (`R1` Light):**
  - P1 Right-to-Left Slash: `4/4/8/4` | `SWING_SLASH_H` | `MEDIUM` | `32/16` | `lunge:+2` | `95%/14` | `hitstop:4f`.
  - P2 Backhand Slash: `4/4/9/4` | `SWING_SLASH_H` | `MEDIUM` | `34/16` | `lunge:+2` | `105%/16` | `hitstop:4f`.
  - P3 Diagonal Finisher: `6/4/12/0` | `SWING_SLASH_V` | `KNOCKDOWN` | `36/18` | `lunge:+3` | `140%/26` | `hitstop:7f`.
- **`K` (`R2` Heavy — Stepping Thrust):** `6/4/11/0` | `SWING_THRUST` | `HEAVY` | `42/14` | `lunge:+4` | `135%/26` | `hitstop:5f` | Long narrow lunge poke.
- **`I` (`L2` — `SQUARE OFF`, `50 Chi`):** `6/5/12/0` | `SWING_SLASH_V` | `LAUNCH` | `44/16` | `lunge:+5` | `175%/65` | `hitstop:7f`, `shake:6` | **Instant Guard-Break** vs `AI_GUARD` + launches foe.
- **`L+J` Air:** Midair Slash (`4/5/7`, `34px`, `MEDIUM`).
- **Sockets/Visuals/Audio:** Standard 5-pose sword (`grip` at pommel). `IDLE (10,15)` `WZ_FRONT`, `WALK (9,23)` `WZ_FRONT`, `WINDUP` `WZ_BEHIND`, `STRIKE` `WZ_FRONT` (§2.1a). Clean crescent smear + thrust needle on R2. `SFX_WHOOSH_BLADE` + `SFX_HIT_SLASH`.

---

### 2. KATANA — Uchigatana *(Fast Iaido Blade)*
- **Role:** Faster, nimbler curved sword (`1.04×` walk) built around rapid diagonal cuts and the iconic **Unsheathe** Iaido flash-cut.
- **Stats:** `base_dmg=13`, `base_dur=15`, `combo_len=3`, `walk=1.04×`, `l2_chi_cost=55`.
- **`J` (`R1` Light):**
  - P1 Quick Diagonal Cut: `3/3/7/3` | `SWING_SLASH_H` | `LIGHT` | `34/15` | `lunge:+2` | `90%/12` | `hitstop:4f`.
  - P2 Reverse Cut: `3/3/7/3` | `SWING_SLASH_H` | `LIGHT` | `34/16` | `lunge:+2` | `100%/14` | `hitstop:4f`.
  - P3 Crossing Slash: `5/4/11/0` | `SWING_SLASH_H` | `KNOCKDOWN` | `38/16` | `lunge:+3` | `135%/22` | `hitstop:7f`.
- **`K` (`R2` Heavy — Overhead Draw-Chop):** `6/4/11/0` | `SWING_SLASH_V` | `HEAVY` | `38/16` | `lunge:+3` | `135%/28` | `hitstop:5f` | `25%` crit (`1.5×`).
- **`I` (`L2` — `UNSHEATHE`, `55 Chi`):** `8/3/13/0` | `SWING_THRUST` | `KNOCKDOWN` | `58/16` | `lunge:+7` | `190%/40` | `hitstop:8f`, `shake:6` | Brief crouch glint (`WZ_BEHIND`) → razor-thin `58px` `SH_PALE`/`SH_INK` horizontal flash-cut (`1.6×` crit).
- **`L+J` Air:** Swallow Cut (`3/5/7`, `34px`, `LIGHT`).
- **Sockets/Visuals/Audio:** 5-pose slim curved blade; low hip-draw `WPOSE_WINDUP` (`WZ_BEHIND` + `SH_PALE` glint). `SFX_WHOOSH_BLADE` + high-pitched `SFX_HIT_SLASH`.

---

### 3. ODACHI — Great Katana *(Verified Playtest Benchmark: Sweet-Spot Blade)*
- **Role:** Long-reach (`44–52px`) weighty warblade rewarding tip spacing (**Sweet-Spot `dx >= 28px`** = `1.30×` dmg + `+2f` hitstop + `"SWEET!"`).
- **Stats:** `base_dmg=16`, `base_dur=18`, `combo_len=3`, `walk=1.00×`, `l2_chi_cost=60`.
- **`J` (`R1` Light — *Playtest-Verified `ODACHI_STEPS`*):**
  - P1 Horizontal Draw Slash: `5/4/9/4` | `SWING_SLASH_H` | `MEDIUM` | `44/16` (`min_x:28`) | `lunge:+2` | `95%/16` | `hitstop:4f` (`6f` sweet).
  - P2 Rising Reverse Slash: `5/4/10/4` | `SWING_SLASH_H` | `MEDIUM` | `46/18` (`min_x:28`) | `lunge:+3` | `110%/22` | `hitstop:4f` (`6f` sweet).
  - P3 Sweeping Cleave: `8/5/14/0` | `SWING_SLASH_V` | `KNOCKDOWN` | `52/20` (`min_x:28`) | `lunge:+4` | `150%/32` | `hitstop:7f` (`9f` sweet).
- **`K` (`R2` Heavy — Heaven Cleave):** `9/5/14/0` | `SWING_SLASH_V` | `KNOCKDOWN` | `52/18` (`min_x:28`) | `lunge:+4` | `160%/38` | `hitstop:7f` | Direct access to heavy overhead slam.
- **`I` (`L2` — `DRAGON SEVER`, `60 Chi`):** `8/6/14/0` | `SWING_SLASH_V` | `KNOCKDOWN` | `64/20` | `lunge:+4`, `vz=3.2f` | `200%/48` | `hitstop:8f`, `shake:7` | Short hop → 2-hit crashing downward crescent wave.
- **`L+J` Air:** Falling Crescent (`4/5/8`, `42px`, `MEDIUM`).
- **Sockets/Visuals/Audio:** Reference implementation via `draw_hero_with_weapon()` across all 14 canonical poses (`flags=0`, `trail_wpose=WPOSE_WINDUP`). `SFX_WHOOSH_BLADE` + `SFX_HIT_SLASH`.

---

### 4. CLAYMORE — Greatsword *(Poise-Trading Heavy Sword)*
- **Role:** Heavy European broad-blade (`0.94×` walk) built to **trade through light hits** with hyper-armor on sweeps and pancake bosses with **Lion's Claw**.
- **Stats:** `base_dmg=17`, `base_dur=16`, `combo_len=2`, `walk=0.94×`, `l2_chi_cost=60`.
- **`J` (`R1` Light):**
  - P1 Wide Armored Sweep: `7/5/11/5` | `SWING_SLASH_H` | `HEAVY` | `44/20` | `lunge:+2` | `110%/28` | `armor:3` | `hitstop:5f`.
  - P2 Return Cleave: `8/5/14/0` | `SWING_SLASH_V` | `KNOCKDOWN` | `46/20` | `lunge:+3` | `145%/36` | `armor:4` | `hitstop:7f`.
- **`K` (`R2` Heavy — Heavy Skewer Thrust):** `8/5/13/0` | `SWING_THRUST` | `HEAVY` | `50/14` | `lunge:+5` | `155%/38` | `hitstop:6f` | Huge forward reach + shove.
- **`I` (`L2` — `LION'S CLAW`, `60 Chi`):** `9/6/16/0` | `SWING_SLAM_AOE` | `KNOCKDOWN` | `48/22` | `lunge:+6`, `vz=4.0f` | `215%/60` | `armor:12` | `hitstop:8f`, `shake:8` | Armored front-flip somersault slamming blade into ground!
- **`L+J` Air:** Plunging Greatsword (`5/6/10`, `38px`, `HEAVY`).
- **Sockets/Visuals/Audio:** Broad flat-edged sword rested on shoulder in `IDLE` (`WZ_BEHIND`), carried low two-handed in `WALK` (`WZ_FRONT`). Thick 2px `SH_INK` smear. `SFX_WHOOSH_HEAVY` + `SFX_HIT_SLASH`.

---

### 5. ESTOC — Rapier *(Counter-Thrust & Guard-Piercing Fencer)*
- **Role:** Precision linear duelist (`1.04×` walk). Narrow Y-lane (`11–12px`) balanced by ultra-fast 4-hit pokes and **shield-piercing** lunges that ignore `AI_GUARD`.
- **Stats:** `base_dmg=10`, `base_dur=18`, `combo_len=4`, `walk=1.04×`, `l2_chi_cost=50`.
- **`J` (`R1` Light):**
  - P1–P3 Rapid Pokes: `2/3/5/2`, `2/3/5/2`, `3/3/6/3` | `SWING_THRUST` | `LIGHT` | `36/11` | `lunge:+1` | `85%/90%/100%`, `poise:10/12/14` | `hitstop:3f`.
  - P4 Deep Skewer: `5/4/10/0` | `SWING_THRUST` | `HEAVY` | `42/12` | `lunge:+3` | `140%/22` | `hitstop:6f`.
- **`K` (`R2` Heavy — Feint Backstep Lunge):** `5/4/10/0` | `SWING_THRUST` | `HEAVY` | `46/12` | steps back `-2` on startup then lunges `+6` | `130%/30` | **Ignores `AI_GUARD` front-block** (`"PIERCE!"`).
- **`I` (`L2` — `REPEATING THRUST`, `50 Chi`):** `4/12/11/0` | `SWING_THRUST` | `LAUNCH` | `44/14` | `lunge:+3` | `4 × 55%` (`multi_hits=4`), `poise:44` | `hitstop:3f/7f` | 4 lightning needle-pokes ending in an upward launch.
- **`L+J` Air:** Diagonal Needle (`3/5/6`, `36px`, `LIGHT`).
- **Sockets/Visuals/Audio:** Thin foil held forward-angled in `IDLE`/`WALK` (`WZ_FRONT`); 3-line parallel speed-needle thrust VFX. `SFX_WHOOSH_LIGHT` + crisp `SFX_HIT_SLASH`.

---

### 6. CLAWS — Demon Claws *(Close-Range Rapid Flurry & Riposte)*
- **Role:** Fastest weapon (`1.06×` walk), shortest reach (`22–26px`), **twin-hit** per swing (`multi_hits=2`), `2.0×` Riposte execution on `ST_STUNNED`.
- **Stats:** `base_dmg=11`, `base_dur=16`, `combo_len=4`, `walk=1.06×`, `l2_chi_cost=45`.
- **`J` (`R1` Light):**
  - P1–P3 Twin Rakes: `2/3/5/2`, `2/3/5/2`, `3/4/6/3` | `SWING_SLASH_H` | `LIGHT` | `22/22/24`, `dy:15` | `lunge:+1` | `55%/60%/65% × 2`, `poise:8×2` | `hitstop:3f`.
  - P4 Cross Shred: `5/4/11/0` | `SWING_SLASH_V` | `KNOCKDOWN` | `26/18` | `lunge:+3` | `145%/24` | `hitstop:7f`.
- **`K` (`R2` Heavy — X-Rend Riposte):** `5/4/10/0` | `SWING_SLASH_V` | `HEAVY` | `28/16` | `lunge:+3` | `130%/26` | Deals **`2.0×` `"RIPOSTE!"`** on `ST_STUNNED` foes (`+2f` hitstop).
- **`I` (`L2` — `FERAL FLURRY`, `45 Chi`):** `4/10/10/0` | `SWING_SLASH_V` | `KNOCKDOWN` | `30/18` | `lunge:+3` | `5 × 40%` (`multi_hits=5`, `poise:36`) | Close-range advancing 5-hit X-shred flurry (`2.0×` `"RIPOSTE!"` bonus on `ST_STUNNED` foes; leaves phase-through cross-up exclusively to `SK_SHADOW_DASH`).
- **`L+J` Air:** Diving Rake (`2/6/5`, `24px`, `multi_hits=2`).
- **Sockets/Visuals/Audio:** Wrist-mounted claws (`grip = wrist cuff`, `flags = WPN_FLAG_WRIST_GEAR` → `WZ_FRONT` on `POSE_IDLE` & `POSE_COIL`; `trail_wpose = WPOSE_WINDUP`); 3-claw diagonal tear smears. `SFX_WHOOSH_LIGHT` + double `SFX_HIT_SLASH`.

---

### 7. TWINBLADE — Double-Ended Poleblade *(Momentum Vortex)*
- **Role:** Flowing martial poleblade spinning blades on both ends for relentless multi-hit pressure and a stationary 360° lifting tornado.
- **Stats:** `base_dmg=12`, `base_dur=17`, `combo_len=3`, `walk=1.02×`, `l2_chi_cost=55`.
- **`J` (`R1` Light):**
  - P1 Twin Spin Cut: `4/4/7/4` | `SWING_SLASH_H` | `LIGHT` | `34/18` | `lunge:+1` | `55% × 2`, `poise:9×2` | `hitstop:3f`.
  - P2 Reverse Figure-8: `4/5/8/4` | `SWING_SLASH_H` | `MEDIUM` | `36/18` | `lunge:+2` | `60% × 2`, `poise:10×2` | `hitstop:4f`.
  - P3 Rising Helicopter: `6/5/11/0` | `SWING_SPIN_360` | `LAUNCH` | `38/20` | `lunge:+1` | `135%/26` | `hitstop:6f`.
- **`K` (`R2` Heavy — Corkscrew Thrust):** `6/5/11/0` | `SWING_THRUST` | `HEAVY` | `44/16` | `lunge:+5` | `75% × 2`, `poise:28` | Drilling forward lunge.
- **`I` (`L2` — `WHIRLWIND TORNADO`, `55 Chi`):** `6/14/12/0` | `SWING_SPIN_360` | `LAUNCH` | `44/24` (360°) | `lunge:0` | `4 × 50%`, `poise:48` | `shake:6` | Pulls nearby foes inward on ticks 1–3, launches all on tick 4!
- **`L+J` Air:** Aerial Spin (`3/6/6`, `34px`, `SWING_SPIN_360`).
- **Sockets/Visuals/Audio:** Center-gripped double blade (`grip_x = w/2`); figure-8 `SH_INK`/`SH_PALE` oval ribbons on R1/L2. `SFX_WHOOSH_BLADE` + `SFX_HIT_SLASH`.

---

### 8. IRON BO — Staff *(Durable 360° Crowd-Control Polearm)*
- **Role:** High-durability (`24`) crowd-control stick. Keeps enemies at mid-range, clears encirclements with `R2`, and leaps over packs with **Vaulting Slam**.
- **Stats:** `base_dmg=10`, `base_dur=24`, `combo_len=3`, `walk=1.00×`, `l2_chi_cost=50`.
- **`J` (`R1` Light):**
  - P1 Long Thrust Poke: `4/4/8/3` | `SWING_THRUST` | `MEDIUM` | `44/14` | `lunge:+2` | `95%/14` | `hitstop:4f`.
  - P2 High-Low Smack: `5/4/9/4` | `SWING_SLASH_V` | `MEDIUM` | `46/16` | `lunge:+2` | `110%/20` | `hitstop:5f`.
  - P3 Sweeping Knockback: `6/5/11/0` | `SWING_SLASH_H` | `KNOCKDOWN` | `46/18` | `lunge:+2` | `135%/26` | `hitstop:6f`.
- **`K` (`R2` Heavy — 360° Whirlwind Sweep):** `6/6/12/0` | `SWING_SPIN_360` | `KNOCKDOWN` | `44/22` (both sides) | `lunge:0` | `130%/28` | `hitstop:6f` | Instant flank-clearer.
- **`I` (`L2` — `VAULTING SLAM`, `50 Chi`):** `5/10/12/0` | `SWING_SLAM_AOE` | `KNOCKDOWN` | `46/22` | pole-vaults `vz=5.0f, vx=+3.2f` over foes → slams down | `180%/44` | `shake:7`.
- **`L+J` Air:** Spinning Bo (`4/6/7`, `38px`, `SWING_SPIN_360`).
- **Sockets/Visuals/Audio:** Center-gripped shaft (`grip_x = w/2`); `WZ_BEHIND` on `IDLE`/windup, `WZ_FRONT` on `WALK`/active. `SFX_WHOOSH_POLE` + `SFX_HIT_POLE`.

---

### 9. HALBERD — Glaive *(Long-Range Tip-Spacing Polearm)*
- **Role:** Longest rigid melee reach (`54px`) with **Tip Sweet-Spot (`dx >= 28px`, `1.35×` dmg)** and an armored lane-dragging impale (`Charge Forth`).
- **Stats:** `base_dmg=15`, `base_dur=16`, `combo_len=2`, `walk=0.96×`, `l2_chi_cost=55`.
- **`J` (`R1` Light):**
  - P1 Long Tip Poke: `6/4/10/4` | `SWING_THRUST` | `MEDIUM` | `54/14` (`min_x:28`) | `lunge:+2` | `105%/20` | `hitstop:4f` (`6f` sweet).
  - P2 Overhead Glaive Chop: `7/5/12/0` | `SWING_SLASH_V` | `KNOCKDOWN` | `56/16` (`min_x:28`) | `lunge:+3` | `145%/32` | `hitstop:7f`.
- **`K` (`R2` Heavy — Delayed Wide Sweep):** `8/5/13/0` | `SWING_SLASH_H` | `HEAVY` | `54/22` (`min_x:28`) | `lunge:+2` | `145%/34` | Wide Y-lane crowd cleave.
- **`I` (`L2` — `PHANTOM GLAIVE`, `55 Chi`):** `6/10/14/0` | `SWING_SPIN_360` | `KNOCKDOWN` | `58/20` (`min_x:28` sweet-spot) | `lunge:+3` | `95%` spinning low-sweep + `135%` overhead tip-cleave (`poise:54`) | `hitstop:5f/8f`, `shake:7` | Polearm tip-spacing 2-hit finisher (distinct from Iron Buckler's armored `SHIELD CRASH`).
- **`L+J` Air:** Reaching Thrust (`4/5/8`, `48px`, `MEDIUM`).
- **Sockets/Visuals/Audio:** Long shaft (`grip` at lower 1/3); `WZ_BEHIND` on `IDLE`/windup, `WZ_FRONT` on `WALK`/active. `SFX_WHOOSH_POLE` + metallic sweet-spot ring.

---

### 10. GREAT AXE — Executioner *(Raw Chop & Stagger Guillotine)*
- **Role:** Highest raw single-hit burst (`base_dmg=19`, `0.92×` walk) built for brutal vertical chops and a roar-into-guillotine boss execution.
- **Stats:** `base_dmg=19`, `base_dur=13`, `combo_len=2`, `walk=0.92×`, `l2_chi_cost=65`.
- **`J` (`R1` Light):**
  - P1 Heavy Chop: `8/5/12/6` | `SWING_SLASH_V` | `HEAVY` | `36/16` | `lunge:+2` | `115%/32` | `armor:3` | `hitstop:6f`.
  - P2 Crushing Split: `10/5/15/0` | `SWING_SLASH_V` | `KNOCKDOWN` | `40/18` | `lunge:+3` | `155%/44` | `armor:4` | `hitstop:7f`.
- **`K` (`R2` Heavy — Hook-Cleave):** `8/5/13/0` | `SWING_SLASH_H` | `HEAVY` | `42/18` | `lunge:+3` | `145%/40` | Hooks & cracks guard (`guard_active = 0`, deep grounded `HURT_LO` stagger).
- **`I` (`L2` — `WARCRY GUILLOTINE`, `65 Chi`):** `10/6/16/0` | `SWING_SLAM_AOE` | `KNOCKDOWN` | `46/22` | `armor:10`, emits `54px` stagger roar on frame 4 → massive overhead guillotine | `240%/70` | `hitstop:9f`, `shake:9`.
- **`L+J` Air:** Execution Drop (`5/6/11`, `36px`, `HEAVY`).
- **Sockets/Visuals/Audio:** Massive crescent axe-head rested on shoulder (`IDLE` `WZ_BEHIND`), low two-hand grip (`WALK` `WZ_FRONT`). `SFX_WHOOSH_HEAVY` + `SFX_HIT_SLASH`+`CRUSH`.

---

### 11. WAR HAMMER — Great Club *(Earth-Shattering Poise Crusher)*
- **Role:** Slowest (`0.90×` walk), heaviest AoE poise-shredder. Dominates armored Elites and Bosses with `Seismic Slam` and twin-fissure `Earthshaker`.
- **Stats:** `base_dmg=18`, `base_dur=12`, `combo_len=2`, `walk=0.90×`, `l2_chi_cost=65`.
- **`J` (`R1` Light):**
  - P1 Armored Golf Swing: `9/5/14/7` | `SWING_SLASH_H` | `HEAVY` | `34/18` | `lunge:+3` | `115%/38` | `armor:4` | `hitstop:6f`, `shake:5`.
  - P2 Follow-Through Smash: `11/6/16/0` | `SWING_SLASH_V` | `KNOCKDOWN` | `38/20` | `lunge:+3` | `150%/48` | `armor:5` | `hitstop:7f`, `shake:7`.
- **`K` (`R2` Heavy — Seismic Pancake Slam):** `12/6/18/0` | `SWING_SLAM_AOE` | `KNOCKDOWN` | `46/24` (AoE ring) | `lunge:+4` | `165%/54` | `armor:5` | `hitstop:7f`, `shake:8`.
- **`I` (`L2` — `EARTHSHAKER`, `65 Chi`):** `11/6/16/0` | `SWING_SLAM_AOE` | `LAUNCH` | spawns twin ground shockwave fissures (`±120px` left & right) + `48px` center blast | `210%/65` | `armor:10`, `shake:9`.
- **`L+J` Air:** Meteor Drop (`6/6/12`, `vz=-5.0f`, mini AoE).
- **Sockets/Visuals/Audio:** Heavy iron maul over shoulder (`IDLE` `WZ_BEHIND`), low carry (`WALK` `WZ_FRONT`), expanding `fb_rect_outline` dust ring. `SFX_WHOOSH_HEAVY` + `SFX_HIT_CRUSH`.

---

### 12. IRON BUCKLER — Greatshield Ram *(Armored Juggernaut)*
- **Role:** Highest durability (`26`), longest active **super-armor** (`armor:5..14`). Replaces legacy passive block with an aggressive battering ram that bulldozes packs and shatters `AI_GUARD`.
- **Stats:** `base_dmg=9`, `base_dur=26`, `combo_len=2`, `walk=0.96×`, `l2_chi_cost=55`.
- **`J` (`R1` Light):**
  - P1 Armored Bash: `5/5/10/4` | `SWING_BASH` | `HEAVY` | `26/16` | `lunge:+3` | `100%/34` | `armor:5` | `hitstop:5f` | Instant `AI_GUARD` break (`"CRUSH!"`).
  - P2 Heavy Rim Slam: `7/5/12/0` | `SWING_BASH` | `KNOCKDOWN` | `30/18` | `lunge:+4` | `135%/44` | `armor:6` | `hitstop:7f`.
- **`K` (`R2` Heavy — Shield Charge):** `7/6/13/0` | `SWING_BASH` | `KNOCKDOWN` | `34/18` | `lunge:+6` | `140%/46` | `armor:7` | Bowls through enemies (`"BASH!"`).
- **`I` (`L2` — `SHIELD CRASH`, `55 Chi`):** `5/16/12/0` | `SWING_BASH` | `KNOCKDOWN` | `34/20` | `armor:16`, full-lane `+4.8f` bulldozer sprint pushing every hit enemy into the wall! | `3 × 55%`, `poise:60` | `shake:7`.
- **`L+J` Air:** Shield Drop (`4/6/8`, `armor:3`).
- **Sockets/Visuals/Audio:** Center-gripped (`w/2, h/2`) on lead forearm (`flags = WPN_FLAG_WRIST_GEAR` → `WZ_FRONT` on `POSE_IDLE`, `POSE_COIL`, `POSE_WALK`, `POSE_HURT`; `trail_wpose = WPOSE_WINDUP`); `SH_PALE` rim glint during armor frames. `SFX_WHOOSH_HEAVY` + `SFX_HIT_CLANK`.

---

### 13. CHAIN WHIP — Notched Whip *(Long-Range Displacement & Pull)*
- **Role:** Longest melee reach (`64–68px`) and the only weapon that **yanks enemies inward** (`R1`), breaking thrower/poker spacing.
- **Stats:** `base_dmg=11`, `base_dur=15`, `combo_len=2`, `walk=1.00×`, `l2_chi_cost=55`.
- **`J` (`R1` Light):**
  - P1 Horizontal Crack & Yank: `6/4/11/5` | `SWING_WHIP_LASH` | `MEDIUM` | `64/15` | `lunge:0` | `95%/18` | **Pulls** non-boss targets inward (`vx = -facing * 1.8f`)!
  - P2 Reverse Snap: `7/4/12/0` | `SWING_WHIP_LASH` | `HEAVY` | `66/16` | `lunge:0` | `125%/26` | Staggers pulled foes.
- **`K` (`R2` Heavy — Overhead Snap-Down):** `8/5/14/0` | `SWING_SLASH_V` | `KNOCKDOWN` | `68/18` | `lunge:+1` | `150%/34` | Hard ground-bounce slam on airborne/stunned foes.
- **`I` (`L2` — `CHAIN STORM`, `55 Chi`):** `6/14/12/0` | `SWING_SPIN_360` | `HEAVY` | `62/24` (360°) | `lunge:0` | `3 × 55%`, `poise:48` | Multi-lash chain storm around hero that pulls surrounding foes inward (`ST_STUNNED` triggers via standard `poise <= 0`).
- **`L+J` Air:** Diagonal Lash (`5/5/8`, `56px`, `MEDIUM`).
- **Sockets/Visuals/Audio:** Coiled handle (`flags = WPN_FLAG_FRONT_CARRY`, `trail_wpose = WPOSE_WINDUP`); procedural 10-segment iron chain drawn from `POSE_DEFS[pose].carry[carry]` (`world_hx, world_hy` in `draw_hero_with_weapon()`) to `reach_x` + 5×5 `SH_PALE`/`SH_INK` tip crack pop. `SFX_WHIP_CRACK` + `SFX_HIT_SNAP`.

---

### 14. CHAKRAM — Returning Blade *(Mid-Range Boomerang Hybrid)*
- **Role:** Unique melee + returning-projectile hybrid (`1.04×` walk). `R1` fights close; `R2` throws a **boomerang ring** that slices enemies on the way out AND on the return trip!
- **Stats:** `base_dmg=12`, `base_dur=16`, `combo_len=2`, `walk=1.04×`, `l2_chi_cost=55`.
- **`J` (`R1` Light):**
  - P1 Curved Arc Slash: `3/3/7/3` | `SWING_SLASH_H` | `LIGHT` | `28/16` | `lunge:+1` | `95%/12` | `hitstop:4f`.
  - P2 Spinning Backhand: `4/4/9/0` | `SWING_SLASH_H` | `MEDIUM` | `32/16` | `lunge:+2` | `115%/18` | `hitstop:5f`.
- **`K` (`R2` Heavy — Boomerang Throw):** `5/4/11/0` | `SWING_THROW` | `MEDIUM` | `95px` horizontal boomerang (`vx=+5.0f` decelerating to `-5.0f` back to hero) | `85%` out + `85%` return, `poise:18×2` | Pierces lane twice!
- **`I` (`L2` — `ORBITING RINGS`, `55 Chi`):** `5/5/10/0` | Spawns 2 spinning chakrams orbiting hero at `36px` radius for `120f` (dealing `65%` dmg + `16` poise per pass, destroying enemy projectiles!).
- **`L+J` Air:** Downward Chakram Toss (`4/4/8`, `70px` diagonal return).
- **Sockets/Visuals/Audio:** Ring gripped on inner rim (`flags = WPN_FLAG_FRONT_CARRY`, `trail_wpose = WPOSE_WINDUP`); sets `f->wpn_in_flight = 1` on `R2`/`L+J` release and clears it on boomerang catch or recovery end. `SFX_WHOOSH_BLADE` + humming spin SFX.

---

### 15. FIRE GOURD — Pyro Bomb *(Ranged Explosive Specialist)*
- **Role:** Pure explosive tactical weapon (`base_dur=6`). Clears dense packs, breaks enemy formations from across the screen, and carpets lanes with **Chaos Firestorm**.
- **Stats:** `base_dmg=28`, `base_dur=6`, `combo_len=1`, `walk=1.00×`, `l2_chi_cost=60`.
- **`J` (`R1` Light — Parabolic Lob):** `6/3/12/0` | `SWING_THROW` | `KNOCKDOWN` | `110px` arc (`vx=3.4f, vz=3.0f`, projectile `grav=0.24f`), `42×22px` blast | `100%/40` | `hitstop:6f`, `shake:7` | Explodes on hit or 1st bounce.
- **`K` (`R2` Heavy — Short-Fuse Roll):** `5/3/10/0` | `SWING_THROW` | `KNOCKDOWN` | rolls along floor (`vx=2.6f, z=0`) for `28f` or enemy contact → `48×24px` blast (`115%/46`) | Catches advancing rushers/chargers.
- **`I` (`L2` — `CHAOS FIRESTORM`, `60 Chi`):** `5/8/12/0` | Backhops `vx=-2.6f, vz=3.2f` (`invuln:8`) while lobbing **3 staggered Fire Gourds** (`55px`, `85px`, `115px` arcs) carpeting the lane in explosions (`3 × 85%`, `shake:9`)! Consumes only `1` durability.
- **`L+J` Air:** Air Bomb Drop (`4/3/8`, steep `vx=2.2f, vz=0.8f`).
- **Sockets/Visuals/Audio:** Held in lead hand (`grip=w/2, h/2+1`, `flags = WPN_FLAG_FRONT_CARRY`, `trail_wpose = WPOSE_FOLLOW`); sets `f->wpn_in_flight = 1` on release frame until recovery ends; live sparkling 1px `SH_PALE`/`SH_INK` fuse pixel at `tip`; 3-frame expanding blast + 10 spark flecks. `SFX_WHOOSH_LIGHT` + `SFX_HEAVY`.
