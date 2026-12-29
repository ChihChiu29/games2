# SOUL FIST — Skill-Driven Beat-'Em-Up Engine Principles (`principles/redesign.md`)

> **Core Thesis:** *Soul Fist* is a **Skill-Driven Beat-'Em-Up Engine** (inspired by *Double Dragon*, *Streets of Rage 4*, *Dead Cells*, and *Dark Souls*). Every combat action — `J` (`R1` combo), `K` (`R2` heavy), `L+J/K` (aerial), `I` (`L2` Weapon Art), `ffJ` Family Skills, and Universal Skills — runs through **one unified `Skill / Move` system**. Every animation sprite across all Weapon Families and Skills MUST obey the **`40 px` equal-scale contract** ([docs/pose_design.md](../docs/pose_design.md)).

---

## 1. Skill-Driven Workflow (One Unified Engine)

There is **no split** between "basic attack code" and "skill code." Basic attacks (`J`, `K`, `I`, `L+J`) are simply **multi-step Skill sequences** bound to a weapon.

### The Authoring Flow
1. **Define a `Skill / Move`** (e.g., `1H_SLASH_1`, `1H_REVERSE_CUT`, `1H_IAI_FLASH`, `2H_OVERHEAD_CLEAVE`, `UNI_EARTH_STOMP`).
2. **Assign its `WeaponFamily` scope:**
   - **Family-Scoped** (`FAM_UNARMED`, `FAM_1H_BLADE`, `FAM_2H_HEAVY`, `FAM_POLEARM`, `FAM_FLEXIBLE`, `FAM_SHIELD`): can only execute when holding a weapon of that Family.
   - **Universal** (`FAM_UNIVERSAL`): always usable regardless of weapon; triggers a **2-frame Chi Spirit-Sheathe** while executing clean `40 px` unarmed martial art frames, then restores the weapon on recovery.
   - **Passive** (`SKILL_PASSIVE`): pure stat/hook modifier (**0 animation frames**).
3. **Author baked `40 px` animation frames** for that `Skill / Move` in its assigned Family — **zero paper-doll weapon sockets** and **zero $M \times N$ art explosion** (adding a new Family Skill only ever costs 1–2 frames for that 1 Family; adding a Universal Skill costs 1–2 unarmed frames).

---

## 2. Multi-Step Attack Sequences (`ComboSeq`) & Weapon Variety

### 2.1 Basic Inputs Are Multi-Step Sequences
Every weapon input (`J` R1, `K` R2, `I` L2, `L+J` Air) can bind a **sequence of `SkillId`s** (1 to 4 steps), not just a single hardcoded swing:
- **`J` (`R1` Chain):** e.g., `[Step 1 → Step 2 → Step 3]` advancing on buffered press within the cancel window.
- **`K` (`R2` Heavy):** 1–2 step heavy sequence (e.g., charge/cleave → follow-up smash), cross-cancellable from `R1`.
- **`I` (`L2` Weapon Art):** 1–3 step signature burst (costs Chi).
- **`L+J` / `L+K` (Aerial):** Dedicated aerial `SkillId` (diagonal air slash, plunging cleave, dive-thrust).

### 2.2 Same-Family Weapons Can Use Different Movesets
Weapons in the same Family do **not** have to share identical `J`/`K`/`I` sequences — they can pick different `SkillId`s from their Family's move pool:
- *Example (`FAM_1H_BLADE`):*
  - **Longsword `R1`:** `[1H_SLASH_1 → 1H_SLASH_2 → 1H_OVERHEAD_KNOCKDOWN]`
  - **Katana `R1`:** `[1H_SLASH_1 → 1H_SLASH_2 → 1H_PIERCE_PUSHBACK]`
  - **Longsword `L2`:** `[1H_SQUARE_OFF]` vs **Katana `L2`:** `[1H_UNSHEATHE_ARC]`

### 2.3 Feel-First Differentiation Rule (320×200 Reality Check)
> **Rule:** Never invent fake micro-differences on paper (like `Y ±16 px` vs `Y ±20 px` between two horizontal slashes, or anti-air `Z` when enemies rarely jump). If a difference isn't unmistakably felt in 1 second of real gameplay, cut the bloat.

- **Combo Rhythm vs. Gameplay Identity:**
  - **Steps 1 & 2 of `R1`** exist as the fast *Double Dragon* stun setup — varying their sprites (`Slash 1` → `Slash 2`) is purely for crisp visual 1–2 rhythm, not fake tactical complexity.
  - **Real mechanical differentiation** lives on **Step 3 Finishers, `K` (`R2`), `L+J` (Air), `I` (`L2`), and `ffJ`** across the **3 axes players actually feel**:
    1. **Hit Outcome:** Stun-lock in place vs. **Launch** (juggle) vs. **Knockdown / Send Flying** vs. **Pass-Through** (*Iai Flash* behind enemy) vs. **360° Surround Clear** (hits behind your back).
    2. **Reach (`X`) & Crowd Coverage:** Short close-up vs. long safe poke vs. wide sweeping cleave catching 2–3 clustered mobs.
    3. **Timing, Weight & Movement:** Snappy jab vs. slow heavy windup + chunky hitstop + forward lunge vs. planted cleave.

---

## 3. Non-Uniform Animation Pacing (How Beat-'Em-Up Engines Create Weight)

> **Rule:** **NEVER use a single global `speed_scale` multiplier.** Scaling an entire animation uniformly makes heavy weapons feel like slow-motion underwater swings instead of weighty impacts.

Following proven beat-'em-up & action engines (*Streets of Rage 4*, *Dead Cells*, *Street Fighter*, *Dark Souls*), every `Skill / Move` is authored as keyframes tagged with **4 distinct timing phases** plus **Hitstop**:

| Phase | Tag | Role in Game Feel | Heavy Weapon (*War Hammer*) | Fast Weapon (*Katana*) |
|---|---|---|---|---|
| **1. Startup (Windup)** | `PHASE_STARTUP` | Anticipation & enemy-readable telegraph before hitbox spawns | **Slowed down** (`140–160%`) — builds tension & weight | **Shortened** (`75–85%`) — instant snap |
| **2. Active (Snap)** | `PHASE_ACTIVE` | Live hitbox window — **explosively fast** even on heavy weapons | **Sped up / tight** (`75–90%`, `2–4f`) — violent release! | **Crisp** (`90–100%`, `2–3f`) |
| **3. Forced Lock** | `PHASE_LOCK` | Uncancellable post-impact follow-through (commitment risk) | **Long** (`130–150%`) — punishes whiffing | **Short** (`70–85%`) |
| **4. Cancel Window** | `PHASE_CANCEL` | Tail frames where player can cancel into next combo step, jump, or skill | **Late / narrow** | **Early / generous** (fluid flow-state) |
| **+ Hitstop** | `hitstop_f` | Micro-freeze on both attacker & target upon contact (`2–10f`) | **Heavy (`6–9f`)** — sells crushing mass | **Crisp (`2–4f`)** — keeps pace rapid |

### How Weapons Modify a Shared Move (C99 Engine Model)
Each `MoveFrame` in a `Skill` stores:
- `sprite_id` (`40 px` baked frame)
- `base_frames` (default duration at 60 FPS)
- `phase` (`PHASE_STARTUP`, `PHASE_ACTIVE`, `PHASE_LOCK`, `PHASE_CANCEL`)
- `step_vx`, `step_vz` (per-frame root motion curve — how far the hero steps/lunges/plunges during *that specific frame*)

Each concrete **Weapon** applies a **`WeaponModProfile`** on top of its bound Skills:
- **Non-Uniform Phase Pacing:** `startup_pct`, `active_pct`, `lock_pct`, `cancel_pct` (so *first half slows down, second half snaps fast* automatically!).
- **Path / Root Motion Scaling:** `step_vx_pct`, `step_vz_pct` (e.g., *Katana* glides further forward; *Great Axe* plants feet on startup and lunges hard on active snap).
- **Reach & Visuals:** `reach_x_bonus`, `arc_vfx_scale`, `palette_remap` (blade/trail tint).
- **Combat Output:** `dmg_scale`, `poise_dmg_scale`, `hitstop_bonus`, `durability`, elemental/status tag.

```c
/* Conceptual per-weapon modifier applied to any Skill/Move at runtime */
typedef struct {
    uint8_t  startup_pct;   /* 100 = 1.0x; 145 = slower windup (Hammer); 80 = snappier (Katana) */
    uint8_t  active_pct;    /* 100 = 1.0x; 80 = explosive fast snap! */
    uint8_t  lock_pct;      /* Forced uncancellable recovery scaling */
    uint8_t  cancel_pct;    /* Cancellable tail window scaling */
    uint8_t  step_vx_pct;   /* Horizontal root-motion multiplier (lunge/glide distance) */
    int8_t   hitstop_add;   /* Extra hit-freeze frames on contact */
    int8_t   reach_add;     /* Extra hitbox reach_x (+ matching slash-arc VFX size) */
    uint8_t  dmg_pct;
    uint8_t  poise_pct;
} WeaponModProfile;
```

---

## 4. Three-Layer Player Skill Loadout

1. **Universal Skills (Always Available — Spirit-Sheathe):**
   - Mobility, evades, barehand martial arts, Chi blasts (*Shadow Dash*, *Gale Slide*, *Earth Stomp*, *Hurricane Kick*, *Chi Wave*, *Shatter Palm*).
   - Never locked out when a weapon breaks.
2. **Weapon-Family Skills (Equipable Per-Family on Motion Inputs like `ffJ`, `duJ`, `dfJ`):**
   - Each Weapon Family has its own motion-skill slots — e.g., *1H Blade* `ffJ` = **Iai Flash** (low crouch → lightning forward sprint with blade at side → instant stun-slice), *2H Heavy* `ffJ` = **Shoulder Cleave**, *Unarmed* `ffJ` = **Iron Blitz**.
   - Gives strong incentive to hunt, collect, and preserve specific weapon families.
3. **Passive Skills (0 Art Cost, Build Synergies):**
   - Family passives (*Bloodletter*: HP drain on Claws; *Quick Draw*: faster 1H Blade startup; *Crushing Blows*: +poise damage on 2H Heavy) + Universal passives (*Iron Body*: +active poise; *Chi Flow*: +Chi gain on hit).

---

## 5. Unified Poise Gauge (Enemy Reactions & Player Interruption)

One unified **Poise Gauge** governs both **Player** and **Enemy** interruption (no ad-hoc tier spaghetti):

- **Every fighter** has `poise / max_poise` (regenerates after ~2.5s without taking poise damage).
- **Every `Skill / Move` frame** can grant **`active_hyper_armor`** (temporary poise bonus active *only* during committed attack frames).
- **On Hit Resolution:**
  1. `defender.poise -= attack.poise_dmg`.
  2. If `defender.poise > 0` AND defender has active poise (Elite/Boss base poise OR Player/Enemy `active_hyper_armor` during `R2`/`L2`/armored skill): **no interruption** — defender powers through, takes HP damage + white flash.
  3. If `defender.poise <= 0`: **POISE BREAK!** → interrupts animation immediately into the attack's `ReactionClass` (`REACT_FLINCH`, `REACT_STAGGER`, `REACT_LAUNCH`, `REACT_KNOCKDOWN`, or `REACT_STUN` kneel window for Elites/Bosses), then refills `poise = max_poise` after recovery.
- **Resulting Feel:**
  - *Normal mobs* (`max_poise = 20–30`): `R1` breaks them on hit 1–2 (*Double Dragon* stun).
  - *Elites* (`max_poise = 60` + attack hyper-armor): light pokes won't stop their telegraphed swings; `R2`/`L2`/*Iai Flash* breaks them.
  - *Bosses* (`max_poise = 140+`): never randomly flinch; sustained heavy/skill pressure triggers a dramatic **Poise Break** punish window.
  - *Player* (`base_poise = 0` in neutral/`R1`, high `active_hyper_armor` during `2H Heavy R2` / `L2`): 1 mob jab won't interrupt a Great Axe cleave, but **multiple simultaneous hits or an Elite heavy blow WILL break your poise and interrupt you**.

---

## 6. Execution Plan (Vertical Slice First)

1. **Phase 1 — Vertical Slice (`test_weapon.html` + `test_enemy.html`):**
   - Implement the unified `Skill/Move` runner (`PHASE_STARTUP` → `PHASE_ACTIVE` → `PHASE_LOCK` → `PHASE_CANCEL` + `WeaponModProfile` + per-frame root motion + unified Poise Gauge).
   - Author **2 Weapon Families** at full `40 px` scale:
     - **`FAM_1H_BLADE`:** *Longsword* & *Katana* (distinct `R1` sequences, distinct `WeaponModProfile` pacing/glide, `AIR_ATK`, unique `L2`, plus *Iai Flash* `ffJ`).
     - **`FAM_2H_HEAVY`:** *Claymore* & *War Hammer* (slowed-down windup + explosive active snap + heavy hitstop + hyper-armor trades, `AIR_ATK`, unique `L2`).
   - Wire Spirit-Sheathe Chi flash for 2 Universal Skills + 2 Passive Skills.
2. **Phase 2 — Scale Out:**
   - Expand remaining Weapon Families (*Unarmed/Claws*, *Polearm/Thrust*, *Flexible/Ranged*, *Shield*), full per-family `ffJ` skills, and full Passive roster once Phase 1 feel is verified.
