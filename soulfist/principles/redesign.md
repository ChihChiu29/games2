# SOUL FIST — Architecture & Design Principles (`principles/redesign.md`)

> **Status:** Active Canonical Architecture (v0.68+). Replaces the legacy breakable 16-weapon bag and shared-family stick model.
> **Core Thesis:** **Character-Driven × Permanent Signature Weapon × O(100) Farmable Per-Family Skills × 16-Color Semantic Indexed Palette.**

---

## 1. Core Pillars

### 1.1 Playable Character Roster (Permanent Signature Weapons)
- Instead of one hero swapping 16 breakable weapons, players choose from a roster of **iconic playable characters** (`O(8–10)` fighters).
- Each character carries **one permanent, unbreakable signature weapon** (or martial-arts style) that defines their silhouette, stance, and combat identity.
- Every character belongs to one of the **6 Weapon Families**:
  - `FAM_UNARMED` — Fist/Kick/Flame martial artists (e.g., **KAI** *Street Fighter Ryu*-inspired karateka; **KURO** *Iori Yagami / 八神庵*-inspired feral crimson-flame claw fighter)
  - `FAM_1H_BLADE` — Swordsmen (e.g., **SHION** *Ukyo Tachibana / 橘右京*-inspired pale iaido ronin; **ALDRIC** armored longsword knight)
  - `FAM_2H_HEAVY` — Heavy two-handed bruisers (e.g., **GORR** war-hammer colossus)
  - `FAM_POLEARM` — Acrobatic long-reach fighters (e.g., **JIN** iron-bo temple monk)
  - `FAM_FLEXIBLE` — Spacing & trap specialists (e.g., **VERA** chain-whip rogue)
  - `FAM_SHIELD` — Armored vanguard brawlers (e.g., **BROM** iron-bulwark crusader)
- **Distinct Character Physics:** Each character has their own physical stats — walk speed (`vx`/`vy`), jump height (`jump_vz`), gravity, HP, base poise, and weight. Slow juggernauts feel heavy and unflinching; acrobats leap high for air-only skill combos; iaido duelists dash fast with low poise.

### 1.2 O(100) Farmable Per-Family Skills (The Main Progression Loop)
- **Skill Scrolls** are the primary rare farmable drop from enemies, Elites, and Bosses.
- Skills belong to a **Weapon Family** (starting at **10 distinct skills per family = 60 skills**, designed to scale cleanly to **O(100)**).
- **6 Equippable Motion Skill Slots:**
  - Punch / Weapon Light branch (`J`): **`ffJ`** (`→→+J`), **`duJ`** (`↓↑+J`), **`dfJ`** (`↓→+J`)
  - Heavy / Signature branch (`K`): **`ffK`** (`→→+K`), **`duK`** (`↓↑+K`), **`dfK`** (`↓→+K`)
- **Ground vs `AIR_ONLY` Skills:**
  - Skills are tagged **`GROUND`**, **`AIR_ONLY`**, or **`BOTH`**.
  - An **`AIR_ONLY`** skill uses the exact same motion input (`ffJ`/`duJ`/`dfJ`/`ffK`/`duK`/`dfK`) while airborne (`z > 0`), enabling iconic aerial techniques (e.g., Shion's falling swallow-arc slash, Jin's pole-vault meteor dive, Kai's diving hurricane kick).
- **Weapon Tempering & Relics (Replacing Disposable Weapons):**
  - Characters temper/infuse their permanent weapon at Bonfires (Blaze, Volt, Bleed, Poise-Breaker runes) and equip passive **Relics** — zero weapon-breaking inventory churn.

### 1.3 Character-Specific Hand-Crafted Animations (No Shared Generic Stick)
- **Rule:** Every `(Character, Move)` or `(Character, Skill)` pair owns its **own hand-authored baked sprite animation**.
- If two characters share a Weapon Family (e.g., **KAI** and **KURO** both in `FAM_UNARMED`; **SHION** and **ALDRIC** both in `FAM_1H_BLADE`), both can equip the exact same farmed family Skill Scrolls — **but each character executes the skill with their own bespoke animation, posture, weapon silhouette, and feel**:
  - *Example (`FAM_UNARMED` — `SK_U_FLAME_RUSH`):* KAI executes a disciplined blazing shoulder-and-palm barrage; KURO hunches low and shreds forward with wild violet-crimson claw arcs.
  - *Example (`FAM_1H_BLADE` — `SK_B_SWALLOW_ARC` `AIR_ONLY`):* SHION snaps an inverted curving crescent flash mid-air; ALDRIC drops a heavy broadsword somersault cleave.
- **Simpler Engine Data:** Because each animation is unique to one `(Character, Skill)`, we no longer need fragile global `WeaponModProfile` percentage sliders trying to fake weight differences across shared sprites. Each animation's keyframes directly author its exact `base_frames`, `phase`, `step_vx`/`step_vz`, `hitstop`, `hyper_armor`, `hitbox`, and `anchor_x`.

---

## 2. Unified Skill / Move Engine & 4-Phase Frame Anatomy

Every combat action — Basic `J` (`R1` combo), `K` (`R2` heavy), `L+J`/`L+K` (`Air`), `I` (`L2` Signature Art), and all 6 Motion Skill slots — runs through **one unified `MoveDef` runner**:

| Phase | Role | Gameplay Rule |
|---|---|---|
| **`PHASE_STARTUP`** | Windup / Telegraph | Readable silhouette coil. Interrupted by enemy hits unless `hyper_armor > 0`. |
| **`PHASE_ACTIVE`** | Impact / Hitbox Live | Hitbox active (`hitbox {x,y,w,h}`). On hit, triggers `hitstop` freeze + screen shake + victim recoil. |
| **`PHASE_LOCK`** | Forced Follow-Through | Uncancellable weight commitment (prevents instant spam). |
| **`PHASE_CANCEL`** | Combo / Skill Window | Cancellable into next combo step, jump, or motion skill. |

### 2.1 Feel-First Differentiation (320×200 Reality Check)
- Steps 1–2 of `J` (`R1`) are crisp *Double Dragon* hitstun setup.
- Every skill in a family must pass the **Zero-Duplicate Rule**: distinct in at least 2 of `{Context (Ground/Air), Hit Outcome (Stun/Launch/Knockdown/Pull/Guard-Break/Multi-Hit), Trajectory/Reach, Risk/Armor/Chi Cost}`.
- **Bold Player-Facing Verbs (No Timid Skills — v0.77 Lesson):**
  - **Audit from the player's chair, never from stat tables.** A player doesn't care about `20 dmg` vs `24 dmg` — they ask *"what combat problem does this button solve that no other button solves?"*
  - **Avoid the "step forward 1 inch & poke" trap.** On a `320px` screen (fighter width `~28px`), timid `30–40px` dashes/slides/rushes blur together with `J→J→J`. Exaggerate spatial scale so every verb is unmistakable:
    - **Blink / Teleport (`Phantom Step`):** `100–150px` instant snap *behind* the enemy + a tangible payoff (`2× Backstab Crit + Stun`), not a tiny `39px` shuffle.
    - **Rush-Grab (`Dusk Moon`):** `90–100px` armored sprint that **ignores `GUARD`** and only explodes on real grab confirm.
    - **Low Under-Slide (`Gale Slide`):** `110px+` slide that ducks swings/fireballs, **passes through enemies**, and drops them flat in place (`SWEPT!`) instead of generic knockback.
    - **Ranged Zoner (`Dark Crescent`):** Full-screen (`260–300px`) reach + OTG ground hit, not a short projectile that dies mid-screen.
    - **Anti-Projectile / Guard-Break (`Shatter Palm`):** **Reflect** enemy fireballs back at `2.5×` damage & inflict long dizzy stagger (`90f+`) instead of merely deleting projectiles.
    - **360° Crowd Clear (`Earth Stomp`):** True symmetric wide radius (`100–120px` X, `dy <= 44–48` full street depth) + OTG, so it never feels like a weaker single-target launcher.
    - **Air Combos (`Oni Blaze → Sky Rend → Meteor Heel`):** Explicitly wire **peak air-cancel** + **magnet juggle** + **supersonic crater dive** so air skills chain into a real 3-step loop.
    - **Rush Flurry (`Iron Blitz`):** Never ship a "paid `J→J→J`." Give it a unique loop role (e.g., hyper 6-hit rush that **refunds Chi on hit**, ends in `STUN`, and skill-cancels).

### 2.2 Unified Poise Gauge & Enemy Reaction Tiers
- Both Player and Enemies use a **Unified Poise Gauge** (regens after `120f` without taking poise damage).
- **Normal Mobs:** Light attacks flinch/stun cleanly (*Double Dragon* rhythm); finishers/skills launch or knock down.
- **Elites:** Resist light flinch while poise > 0 (`CLANK!` armor feedback); poise break opens a `60f` `ST_STUNNED` riposte window.
- **Bosses:** High poise bar; poise break opens a `50f` stun window; air juggles capped at 2 hits before knockdown.

---

## 3. 16-Color Semantic Indexed Palette Contract

All new animations use a **16-color indexed sprite format** (`0` = transparent, `1..15` = semantic color roles) inside our 256-color indexed framebuffer (`g_fb`, `PAL_BANK_*` 16-slot banks).

| Idx | Char | Semantic Role | Default 16-Color (Kai) | 4-Color GB Collapse |
|---:|:---:|---|---|---|
| `0` | `.` | Transparent | Transparent | `0` |
| `1` | `K` | Ink Outline / Deep Black | `#0C0A14` | `1` (`SH_INK`) |
| `2` | `D` | Outfit Primary Dark | `#1B3568` | `2` (`SH_TEAL`) |
| `3` | `B` | Outfit Primary Mid | `#2E64C8` | `2` (`SH_TEAL`) |
| `4` | `L` | Outfit Primary Light | `#6AA4F0` | `3` (`SH_MINT`) |
| `5` | `S` | Skin Shadow | `#B86B4B` | `2` (`SH_TEAL`) |
| `6` | `s` | Skin Mid / Lit | `#F2B482` | `3` (`SH_MINT`) |
| `7` | `H` | Hair / Boots / Dark Trim | `#241C2E` | `1` (`SH_INK`) |
| `8` | `W` | Weapon / Steel Dark | `#4A5668` | `2` (`SH_TEAL`) |
| `9` | `M` | Weapon / Steel Mid | `#9CB0C8` | `3` (`SH_MINT`) |
| `10` | `P` | Weapon Glint / Pure White | `#F8F4E8` | `4` (`SH_PALE`) |
| `11` | `R` | Accent Crimson Dark | `#9E1C2C` | `2` (`SH_TEAL`) |
| `12` | `r` | Accent Crimson Bright | `#E83B3B` | `3` (`SH_MINT`) |
| `13` | `O` | Leather / Wood / Belt | `#7A4828` | `2` (`SH_TEAL`) |
| `14` | `G` | Gold / VFX Outer Glow | `#F0A830` | `3` (`SH_MINT`) |
| `15` | `Y` | VFX Bright Core / Spark | `#FFF6A8` | `4` (`SH_PALE`) |

- **Per-Character Palette Swaps:** Each character defines their own 15-entry RGB palette (e.g., Kuro maps `G/Y` to violet-crimson flames `#B830E8`/`#F8B8FF` and `D/B/L` to dark charcoal coat; Shion maps `D/B/L` to pale ice-white haori `#8FA8C8`/`#D8E8F8`/`#F6FAFF`).
- **Lossless Color Reduction:** Switching to 8-color NES or 4-color GB simply swaps the 15-entry palette lookup table in `fb.c` — **zero sprite re-authoring required**.
- **Scale & Grounding Contract (`docs/pose_design.md`):** Standard grounded height `40 px` (`46 px` overhead / `48 px` towering juggernauts like Gorr), grounded feet on `y = h-4..h-1`, and explicit `anchor_x` (character foot center X) on every keyframe so ground shadows stay rock-solid.
