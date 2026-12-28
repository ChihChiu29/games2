# SOUL FIST — Hero Martial-Arts Skills Roster (`design/skills.md` — Pass 2 Final)

> **Architecture (Option A — Dual-Layer Combat):**
> - **`I` (`L2` Weapon Art, `45–65 Chi`):** Temporary, weapon-specific *Dark Souls* signature burst in [`design/weapons.md`](weapons.md). Lost when the weapon breaks.
> - **Motion Skills (`→→` / `↓↑` / `↓→` + `J`/`K`, `18–35 Chi`):** Permanent hero martial arts learned from ultra-rare enemy scrolls (`2%` normal / `8%` elite / `25%` boss). They fill tactical utility, evasion, anti-air, spacing, and projectile-defense niches at lower damage/poise than L2 Weapon Arts, and work **unarmed AND while holding any of the 16 weapons**.
> - **Pose & Armed Contract:** Every skill compiles strictly to a `PoseKey[5]` timeline referencing [`design/poses.md`](poses.md). Pose-based weapon hiding (`weapon_visible = 0`) is retired; equipped weapons always ride the keyframe's `WeaponCarryMode` (`CARRY_LEAD_SWING`, `CARRY_BACK_TUCK`, `CARRY_TRAIL`, `CARRY_BRACE`).
> - **Chi & Physics Baseline:** Slow passive Chi regen (`1 Chi / 18–24f`); melee `R1`/`R2` hits earn `+3..+6 Chi`. Aerial gravity `GRAV = 0.30 px/f²`. Entry cancel allowed from `ST_IDLE`, `ST_WALK`, and `R1`/`R2` hit-confirm `cancel_at`; skills cannot cancel into other skills. `ST_STUNNED` ONLY triggers via `poise <= 0` or breaking `guard_active == 1` (never bypasses `ResistTier`).

---

## 1. Implementation Playbook (For `flash` / `flash_lite` Subagents)

1. **Prerequisite:** [`design/poses.md`](poses.md) (`BodyPoseId`, `WeaponCarryMode`, `PoseKey`, `POSE_DEFS[14]`, and `draw_hero_with_weapon()`) must be implemented first.
2. **Enum & Table (`soulfist.h` / `data.c`):** Update `SkillId` enum to the 12 skills below (`SK_COUNT = 13` including `SK_NONE = 0`; rename `SK_PALM_BLAST` → `SK_SHATTER_PALM`, `SK_METEOR_FIST` → `SK_METEOR_DROP`, `SK_TORNADO_KICK` → `SK_VAULT_KICK`). Populate `const SkillDef SKILL_DEFS[SK_COUNT]` in `data.c`.
3. **Timeline Driver (`game.c`):** Store `f->sk_key_idx`, `f->sk_key_timer`, `f->sk_elapsed`, `f->sk_hit_landed`, `f->sk_hit_closed`, `f->sk_landed`, `f->sk_land_timer`, `f->sk_active_start`, `f->sk_active_end`, `f->sk_invuln_start`, `f->sk_armor_start`, and `f->flip_visual` on `Fighter` (`g->player`).
   - **On Skill Launch (`MOD_SWIFT` sync):** Compute `startup_delta = orig_startup - swift_startup` across startup keys (all keys before `active_start`). Set runtime `f->sk_active_start = def->active_start - startup_delta` (if `> 0`), `f->sk_active_end = def->active_end - startup_delta` (if `active_start > 0`), `f->sk_armor_start = (def->armor_start > startup_delta) ? (def->armor_start - startup_delta) : 1`, and `f->sk_invuln_start = (def->invuln_start > 1 && def->invuln_start > startup_delta) ? (def->invuln_start - startup_delta) : def->invuln_start`.
   - **Per-Frame Advance:** When `key->duration == 0`, hold while `f->z > 0` (hard safety cap `60f`) and advance immediately on the first frame `f->z <= 0` (setting `f->sk_landed = 1, f->sk_land_timer = 0`).
   - **Deterministic Spin:** `f->flip_visual = (key->flags & PKEY_FLIP_4F) ? ((f->sk_key_timer / 4) & 1) : 0;` (always reset `f->flip_visual = 0` on skill exit).
   - **Hit-Confirm Advance (`PKEY_ADVANCE_ON_HIT`):** On hit, immediately advance `f->sk_key_idx++`, reset `f->sk_key_timer = 0`, and set `f->sk_hit_closed = 1` (immediately closes active hitbox and rush hyper-armor so neither leaks into recovery/back-vault).
   - **Hit-Conditional Invuln (`SK_VAULT_KICK`):** When `def->invuln_start == 0 && def->invuln_frames > 0`, grant `f->invuln = def->invuln_frames` exclusively on hit confirm inside `SK_BEH_VAULT_KICK`.
   - **Landing Trigger (`active_start == 0`, `SK_METEOR_DROP`):** Landing hitbox is active while `f->sk_landed && f->sk_land_timer < def->active_end` (increment `sk_land_timer` each frame after landing). When `def->armor_frames == 0xFF`, hyper-armor is active while `f->sk_elapsed >= f->sk_armor_start && !f->sk_landed`.
4. **Hitbox & Physics Dispatch:** Use `SkillDef.behavior`, `!f->sk_hit_closed`, `f->sk_active_start..f->sk_active_end`, `swing_hit_mask` (reset every `hit_interval`), `evade_high`, and arena lock bounds `[lock_x + 14, lock_x + SCREEN_W - 14]`. Ignition always plays `SFX_SKILL`; execution plays `def->sfx_exec` (using existing `SfxId` enums in `soulfist.h`).
5. **Indexes:** Run `python3 soulfist/scripts/gen_indexes.py` to sync `data/skills_index.json` and verify `gcc -std=gnu99 -Wall -Wextra -fsyntax-only`.

---

## 2. Final C99 `SkillDef` Architecture

```c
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
```

---

## 3. Master 12-Skill Matrix (6 Slots × 2 Orthogonal Choices — Zero Duplicates)

| ID | Enum | Name | Slot (`Motion`) | Chi | Niche (Distinct from L2 Arts) | Drop Source (`AiStyle` / Boss) |
|---:|---|---|---|---:|---|---|
| 1 | `SK_SHADOW_DASH` | `SHADOW DASH` | `SLOT_P_FWD` (`→→+J`) | 22 | Phase-through sprint & rear cross-up (no knockdown) | `AI_ASSASSIN` / *Shadow Jimmy* |
| 2 | `SK_IRON_BLITZ` | `IRON BLITZ` | `SLOT_P_FWD` (`→→+J`) | 28 | Short armored single-hit shoulder check & shove | `AI_CHARGER` / *Iron Ox Abobo* |
| 3 | `SK_DRAGON_UPPER` | `DRAGON UP` | `SLOT_P_UP` (`↓↑+J`) | 26 | Fast invuln-startup anti-air & juggle launcher | `AI_GUARD` / *Master Chin* |
| 4 | `SK_METEOR_DROP` | `METEOR DROP` | `SLOT_P_UP` (`↓↑+J`) | 34 | Steep vertical hop → straight-down stomp-drop AoE | `AI_JUMPER` / *Iron Ox Abobo* |
| 5 | `SK_CHI_WAVE` | `CHI WAVE` | `SLOT_P_CHI` (`↓→+J`) | 20 | Fast lane-piercing mid/long-range energy crescent | `AI_THROWER` / *Master Chin* |
| 6 | `SK_SHATTER_PALM` | `SHATTER PLM` | `SLOT_P_CHI` (`↓→+J`) | 24 | Mid-range Chi shock-cone deleting enemy projectiles | `AI_GUARD` / `AI_THROWER` |
| 7 | `SK_GALE_SLIDE` | `GALE SLIDE` | `SLOT_K_FWD` (`→→+K`) | 18 | Low-profile duck-under slide (`evade_high=1`) & trip | `AI_ASSASSIN` / `AI_CHARGER` |
| 8 | `SK_VAULT_KICK` | `VAULT KICK` | `SLOT_K_FWD` (`→→+K`) | 22 | Hit-confirm springboard kick vaulting hero backward | `AI_POKER` / `AI_JUMPER` |
| 9 | `SK_CRESCENT_AXE` | `AXE KICK` | `SLOT_K_UP` (`↓↑+K`) | 28 | Sole heavy Guard & Poise Crusher (`72` poise) | `AI_GUARD` / *Lord Jiangshi* |
| 10 | `SK_HURRICANE_UP` | `HURRICANE` | `SLOT_K_UP` (`↓↑+K`) | 32 | Steerable 360° rising aerial shredder | `AI_JUMPER` / *Shadow Jimmy* |
| 11 | `SK_LOTUS_SWEEP` | `LOTUS SWEEP` | `SLOT_K_GND` (`↓→+K`) | 30 | Instant close-range 360° radial knockdown | `AI_POKER` / *Master Chin* |
| 12 | `SK_EARTH_STOMP` | `EARTH STOMP` | `SLOT_K_GND` (`↓→+K`) | 35 | Delayed stationary seismic pop-up launch ring | `AI_CHARGER` / *Lord Jiangshi* |

---

## 4. Exact Per-Skill Frame, Physics & `PoseKey[]` Specifications

### 1. `SK_SHADOW_DASH` (`SLOT_P_FWD`, `22 Chi`, `SK_BEH_PHASE_DASH`)
- **Timeline (`21f` total):**
  1. `{ POSE_COIL, CARRY_TRAIL, 3, 0, 0 }` (`f1..3` startup)
  2. `{ POSE_DASH, CARRY_TRAIL, 8, 0, 0 }` (`f4..11` sprint-invuln: `vx = 5.5 px/f`, ignores enemy body push, clamped to `[lock_x+14, lock_x+SCREEN_W-14]`)
  3. `{ POSE_LUNGE, CARRY_LEAD_SWING, 3, 0, 0 }` (`f12..14` exit-strike active)
  4. `{ POSE_RECOVER, CARRY_LEAD_SWING, 7, 0, 0 }` (`f15..21` recovery)
- **Combat:** `invuln = f4..11 (8f)`, `armor = 0`, `reach_x = 26, depth_y = 14`, `dmg = 45%`, `poise = 10`, `HIT_WEIGHT_LIGHT` (`18f` micro-stagger, `0` knockdown), `hitstop = 3f`, `shake = 2`. **Flip Rule:** flip `f->facing *= -1` on `f12` ONLY if hero crossed past an enemy's X coordinate or on hit (never flip into a wall on whiff).
- **VFX / SFX:** 3 cyan/indigo afterimages + speedlines (`SFX_SKILL` → `sfx_exec = SFX_KICK`).

### 2. `SK_IRON_BLITZ` (`SLOT_P_FWD`, `28 Chi`, `SK_BEH_ARMOR_CHECK`)
- **Timeline (`23f` max / `16..23f` on early hit):**
  1. `{ POSE_COIL, CARRY_BRACE, 5, 0, 0 }` (`f1..5` startup)
  2. `{ POSE_DASH, CARRY_BRACE, 8, 0, PKEY_ADVANCE_ON_HIT }` (`f6..13` active rush: `vx = 3.2 px/f`, stops `vx = 0` and advances to KF3 on hit)
  3. `{ POSE_LUNGE, CARRY_BRACE, 2, 0, 0 }` (`2f` impact snap)
  4. `{ POSE_RECOVER, CARRY_BRACE, 8, 0, 0 }` (`8f` recoil settle)
- **Combat:** `invuln = 0`, `armor = f6..13 (8f, 50% chip)`, `reach_x = 26, depth_y = 16`, `dmg = 115%`, `poise = 32`, `HIT_WEIGHT_HEAVY` (shoves foe `22px`, grounded `HURT_LO`), `hitstop = 6f`, `shake = 6`.
- **VFX / SFX:** White/amber shoulder impact flash + dust puff (`SFX_SKILL` → `SFX_HEAVY`).

### 3. `SK_DRAGON_UPPER` (`SLOT_P_UP`, `26 Chi`, `SK_BEH_RISING_LAUNCH`)
- **Timeline (`14f` + air fall + `10f` land):**
  1. `{ POSE_COIL, CARRY_LEAD_SWING, 4, 0, 0 }` (`f1..4` startup)
  2. `{ POSE_RISE, CARRY_LEAD_SWING, 10, 0, 0 }` (`f5..14` active launch: on `f5` set `vx = 1.1, vz = 5.1, GRAV = 0.30`)
  3. `{ POSE_WALK, CARRY_LEAD_SWING, 0, 0, 0 }` (airborne fall until `z <= 0`)
  4. `{ POSE_RECOVER, CARRY_LEAD_SWING, 10, 0, 0 }` (`10f` post-landing recovery)
- **Combat:** `invuln = f1..7 (7f)`, `armor = 0`, `reach_x = 28, depth_y = 16, vert = +36px`, `dmg = 125%`, `poise = 38`, `HIT_WEIGHT_LAUNCH` (respects `juggle_count < 2`), `hitstop = 6f`, `shake = 5`.
- **VFX / SFX:** Vertical gold/white rising streak (`SFX_SKILL` → `sfx_exec = SFX_HEAVY`).

### 4. `SK_METEOR_DROP` (`SLOT_P_UP`, `34 Chi`, `SK_BEH_STEEP_DROP`)
- **Timeline (`5f` rise + dive until `z<=0` + `3f` impact + `12f` land):**
  1. `{ POSE_COIL, CARRY_BACK_TUCK, 2, 0, 0 }` (`f1..2` spring coil)
  2. `{ POSE_RISE, CARRY_BACK_TUCK, 3, 0, 0 }` (`f3..5` steep rise: `vx = 0.8, vz = 5.4, GRAV = 0.30`)
  3. `{ POSE_SLAM, CARRY_BACK_TUCK, 0, 0, 0 }` (`f6..land` dive: `vx = 0, vz = -6.5` until `z <= 0`)
  4. `{ POSE_SLAM, CARRY_BACK_TUCK, 3, 0, 0 }` (`3f` landing impact active AoE)
  5. `{ POSE_RECOVER, CARRY_BACK_TUCK, 12, 0, 0 }` (`12f` post-landing recovery)
- **Combat:** `invuln = f1..4 (4f)`, `armor = f6..land (0xFF, 50% chip)`, `active_start = 0` (opens on `z <= 0` for `3f`), `reach_x = 34, depth_y = 18`, `dmg = 135%`, `poise = 36`, `HIT_WEIGHT_KNOCKDOWN`, `hitstop = 6f`, `shake = 7`.
- **VFX / SFX:** Vertical drop streak + compact jagged impact ring (`SFX_SKILL` → `SFX_HEAVY`).

### 5. `SK_CHI_WAVE` (`SLOT_P_CHI`, `20 Chi`, `SK_BEH_PROJECTILE`)
- **Timeline (`22f` total):**
  1. `{ POSE_COIL, CARRY_LEAD_SWING, 7, 0, 0 }` (`f1..7` startup)
  2. `{ POSE_LUNGE, CARRY_LEAD_SWING, 4, 0, 0 }` (`f8..11` release: spawns crescent on `f8` at `(f->x + f->facing*12, f->y)`, `vx_hero = -0.4`)
  3. `{ POSE_RECOVER, CARRY_LEAD_SWING, 11, 0, 0 }` (`f12..22` recovery)
- **Combat:** `active_start = 8, active_end = 8, reach_x = 0`, `invuln = 0`, `armor = 0`. Projectile: `speed = 4.6 px/f`, `life = 36f` (`~165px`), `depth_y = 14`, pierces up to `3` enemies. `dmg = 90%`, `poise = 20`, `HIT_WEIGHT_MEDIUM` (`34f` hitstun), `hitstop = 4f`, `shake = 3`.
- **VFX / SFX:** 4-shade crescent wave (`SH_INK` border + `SH_PALE` core; `SFX_SKILL` → `SFX_WAVE`).

### 6. `SK_SHATTER_PALM` (`SLOT_P_CHI`, `24 Chi`, `SK_BEH_SHOCK_CONE`)
- **Timeline (`20f` total):**
  1. `{ POSE_COIL, CARRY_BACK_TUCK, 5, 0, 0 }` (`f1..5` startup)
  2. `{ POSE_LUNGE, CARRY_BACK_TUCK, 5, 0, 0 }` (`f6..10` active shock-cone: `vx = 0.6` on `f6`; deletes overlapping enemy projectiles with spark burst)
  3. `{ POSE_RECOVER, CARRY_BACK_TUCK, 10, 0, 0 }` (`f11..20` recovery)
- **Combat:** `invuln = 0`, `armor = 0`, `reach_x = 54, depth_y = 20`, `dmg = 80%`, `poise = 28`, `HIT_WEIGHT_MEDIUM` (pushes foes back `24px`, grounded `HURT_LO`), `hitstop = 5f`, `shake = 4`.
- **VFX / SFX:** Expanding golden-white fan shockwave + projectile-shatter sparks (`SFX_SKILL` → `SFX_WAVE`).

### 7. `SK_GALE_SLIDE` (`SLOT_K_FWD`, `18 Chi`, `SK_BEH_LOW_SLIDE`)
- **Timeline (`23f` total):**
  1. `{ POSE_COIL, CARRY_TRAIL, 3, 0, 0 }` (`f1..3` startup)
  2. `{ POSE_SWEEP, CARRY_TRAIL, 11, 0, 0 }` (`f4..14` active slide: `vx = 4.4` tapering to `1.4 px/f`, `evade_high = 1` across `f4..14`)
  3. `{ POSE_RECOVER, CARRY_TRAIL, 9, 0, 0 }` (`f15..23` recovery)
- **Combat:** `invuln = 0`, `armor = 0`, `evade_high = 1` (immune to projectiles, `ST_PUNCH1`, `ST_CHARGE`; hit by `ST_SLAM` & ground waves), `reach_x = 30, depth_y = 14`, `dmg = 80%`, `poise = 22`, `HIT_WEIGHT_KNOCKDOWN`, `hitstop = 4f`, `shake = 3`.
- **VFX / SFX:** Ground skid dust plume + wind streaks (`SFX_SKILL` → `SFX_KICK`).

### 8. `SK_VAULT_KICK` (`SLOT_K_FWD`, `22 Chi`, `SK_BEH_VAULT_KICK`)
- **Timeline (branches on hit via `PKEY_ADVANCE_ON_HIT` + `PKEY_USE_HIT_DUR`):**
  1. `{ POSE_COIL, CARRY_BACK_TUCK, 4, 0, 0 }` (`f1..4` startup)
  2. `{ POSE_AIR_KICK, CARRY_BACK_TUCK, 6, 0, PKEY_ADVANCE_ON_HIT }` (`f5..10` forward lunge active: `vx = 2.6, vz = 1.8, GRAV = 0.30`)
  3. `{ POSE_WALK, CARRY_BACK_TUCK, 0, 0, 0 }` (**On Hit:** `vx = -3.5, vz = 2.8`, `6f` invuln, clamped to lock bounds; **On Whiff:** keep falling `z <= 0`, `0f` invuln)
  4. `{ POSE_RECOVER, CARRY_BACK_TUCK, 10, 4, PKEY_USE_HIT_DUR }` (`4f` land lag on hit / `10f` punishable land lag on whiff)
- **Combat:** `reach_x = 26, depth_y = 14`, `dmg = 85%`, `poise = 26`, `HIT_WEIGHT_MEDIUM` (pushes enemy `12px`), `hitstop = 4f`, `shake = 3`.
- **VFX / SFX:** Crisp white heel-spark burst on hit + air puff (`SFX_SKILL` → `SFX_KICK`).

### 9. `SK_CRESCENT_AXE` (`SLOT_K_UP`, `28 Chi`, `SK_BEH_OVERHEAD_BREAK`)
- **Timeline (`23f` total):**
  1. `{ POSE_COIL, CARRY_BACK_TUCK, 4, 0, 0 }` (`f1..4` hop takeoff: `vx = 1.4, vz = 2.4`)
  2. `{ POSE_AIR_KICK, CARRY_BACK_TUCK, 4, 0, 0 }` (`f5..8` high overhead leg apex)
  3. `{ POSE_SLAM, CARRY_BACK_TUCK, 5, 0, 0 }` (`f9..13` active heel-chop: snaps to `z = 0` on `f9`)
  4. `{ POSE_RECOVER, CARRY_BACK_TUCK, 10, 0, 0 }` (`f14..23` recovery)
- **Combat:** `invuln = 0`, `armor = f8..13 (6f, 50% chip)`, `reach_x = 32, depth_y = 16`, `dmg = 130%`, **`poise = 72`** (instant `guard_active` break), `HIT_WEIGHT_HEAVY` (deep grounded `HURT_LO` stagger), `hitstop = 7f`, `shake = 7`.
- **VFX / SFX:** Bright overhead crescent smear + ground crack spark (`SFX_SKILL` → `SFX_HEAVY`).

### 10. `SK_HURRICANE_UP` (`SLOT_K_UP`, `32 Chi`, `SK_BEH_SPIN_RISE`)
- **Timeline (`19f` + air fall + `11f` land):**
  1. `{ POSE_COIL, CARRY_BACK_TUCK, 5, 0, 0 }` (`f1..5` startup)
  2. `{ POSE_SPIN, CARRY_BACK_TUCK, 14, 0, PKEY_FLIP_4F }` (`f6..19` rising spin: `vz = 4.6, GRAV = 0.30`, steerable `±0.7 px/f` X, `±0.35 px/f` Y; `active_start = 7, active_end = 19, hit_interval = 5` → hits on `f7, f12, f17`)
  3. `{ POSE_WALK, CARRY_BACK_TUCK, 0, 0, 0 }` (airborne fall until `z <= 0`)
  4. `{ POSE_RECOVER, CARRY_BACK_TUCK, 11, 0, 0 }` (`11f` post-landing recovery)
- **Combat:** `invuln = f1..5 (5f)`, `armor = 0`, `reach_x = 34` (360°), `depth_y = 18`, `dmg = 40% × 3` (`120%`), `poise = 14 × 3` (`42`), ticks 1–2 pull inward (`vx = 0.25f`, `hitstop = 3f`, `shake = 3`), tick 3 `HIT_WEIGHT_KNOCKDOWN` (`hitstop = 6f`, `shake = 6`).
- **VFX / SFX:** Spiraling wind rings around rising hero (`SFX_SKILL` → `SFX_KICK` ×3).

### 11. `SK_LOTUS_SWEEP` (`SLOT_K_GND`, `30 Chi`, `SK_BEH_RADIAL_SWEEP`)
- **Timeline (`23f` total):**
  1. `{ POSE_COIL, CARRY_BACK_TUCK, 4, 0, 0 }` (`f1..4` startup)
  2. `{ POSE_SWEEP, CARRY_BACK_TUCK, 8, 0, PKEY_FLIP_4F }` (`f5..12` active stationary 360° low sweep)
  3. `{ POSE_RECOVER, CARRY_BACK_TUCK, 11, 0, 0 }` (`f13..23` recovery)
- **Combat:** `invuln = f1..6 (6f)`, `armor = 0`, `reach_x = 44` (360°), `depth_y = 20`, `dmg = 105%`, `poise = 36`, `HIT_WEIGHT_KNOCKDOWN`, `hitstop = 5f`, `shake = 5`.
- **VFX / SFX:** Low circular white/gold dust ring (`SFX_SKILL` → `SFX_KICK`).

### 12. `SK_EARTH_STOMP` (`SLOT_K_GND`, `35 Chi`, `SK_BEH_SEISMIC_RING`)
- **Timeline (`26f` total):**
  1. `{ POSE_COIL, CARRY_BACK_TUCK, 9, 0, 0 }` (`f1..9` startup knee-lift)
  2. `{ POSE_SLAM, CARRY_BACK_TUCK, 5, 0, 0 }` (`f10..14` active stomp impact)
  3. `{ POSE_RECOVER, CARRY_BACK_TUCK, 12, 0, 0 }` (`f15..26` recovery)
- **Combat:** `invuln = 0`, `armor = f6..11 (6f, 50% chip)`, `reach_x = 52` (360°, hits grounded `z <= 4` only), `depth_y = 22`, `dmg = 115%`, `poise = 44`, `HIT_WEIGHT_LAUNCH` (respects `juggle_count < 2`), `hitstop = 6f`, `shake = 7`.
- **VFX / SFX:** Concentric jagged earth-ring + upward pebble burst (`SFX_SKILL` → `SFX_HEAVY`).

---

## 5. Modifier (`ModId`) & Level (`1..3`) Clamping Contract
- **Levels `1 / 2 / 3`:** `100% / 115% / 130%` dmg & poise; Level 3 grants `-4 Chi` discount (after `MOD_CURSED`, floor `14 Chi`) and `+2f` cancel advantage on hit.
- **`MOD_SWIFT`:** `-25%` startup & recovery keyframe durations, clamped to **`>= 2f` floor** per keyframe (never shrinks `duration == 0` airborne keys).
- **`MOD_CURSED`:** `+35%` dmg, `+8 Chi` cost (applied before L3 `-4 Chi`).
