# SOUL FIST — Architecture & Design Principles (`principles/redesign.md`)

> **Status:** Active Canonical Architecture (v0.80+). Replaces breakable weapons, shared farmable family scrolls, `fdfJ`, and 2-button (`J`/`K`) equip-skill menus.
> **Core Thesis:** **Archetype-First Roster × Fixed Character Movesets × Single-Button `J` Arcade Motions (`dfJ`/`duJ`/`ffJ` + `dfdfJ`/`duduJ` Ults) × Unlimited `Lv.1 → ∞` Skill Growth + Soul Attributes + Diablo Relics × 16-Color Indexed Sprites.**

---

## 1. Core Pillars

### 1.1 Playable Character Roster (Archetype-First Permanent Identity)
- **Archetype / Role First (Core Principle):** Before designing a single skill, define each character's unmistakable **combat role & place in the roster** so every fighter plays a different game:
  - **KUROGAMI (黑神)** (`CHAR_KURO`) — ***Damage & Combo Assassin*** (*Iori Yagami*-inspired): explosive burst, aggressive forward rushdown, bullet-time combo extension, screen-nuke super.
  - **SHION (紫苑)** (`CHAR_SHION`) — ***Long-Range Iai Cleaver & Zoner*** (*Ukyo Tachibana*-inspired): full-screen horizontal draw reach, flame-swallow arcs, phase-through afterimage cuts, resheath-detonation super.
  - **KAI (凯)** (`CHAR_KAI`) — ***All-Rounder Bruiser & Poise Breaker*** (*Ryu*-inspired): rock-solid fundamentals, fireball/anti-air/hurricane versatility, guard-shattering pressure, beam-cannon super.
- **Distinct Character Physics:** Each character owns their own walk speed, jump height, gravity, HP, base poise, and weight.

### 1.2 Single-Button `J` Controls & Condensed Chi Ults (No `fdfJ`)
- **Sacred Muscle Memory (Zero Equip-Skill Menu):** Every character has a **fixed, permanent moveset** displayed on a single **Character & Skill Sheet** — no skill-scroll farming, no slot-swapping menus.
- **No `fdfJ` in 2.5D Belt-Scrollers:** `→↓→+J` drags characters downward off their Z-lane and is **removed globally from all characters**.
- **Inputs (`J` Attack + Jump `L`/`Space` + D-Pad):**
  - **`J → J → J`:** 3-hit basic combo (`Air + J` default aerial strike).
  - **3 Core CHI Skills (normal slowly-regenerating CHI):**
    - `dfJ` (`↓→+J`) — Projectile / long-range horizontal strike
    - `duJ` (`↓↑+J`) — Rising anti-air / vertical arc
    - `ffJ` (`→→+J`) — Forward rush / dash / spinning advance
  - **Condensed Chi Ults (1–2 per fighter, `~30f` generous input buffer):**
    - `dfdfJ` (`↓→↓→+J`, **Ult 1**) and optional `duduJ` (`↓↑↓↑+J`, **Ult 2**).
    - Fueled strictly by **Condensed Chi** (Super Gauge) accumulated *only* by landing hits or taking damage.
    - Cast with a classic **KOF/arcade super-freeze (screen darken + brief time pause)**.
  - **Optional Air Skills (`Air + dfJ / duJ / ffJ`):** Included *only* when it genuinely serves the character's archetype (never filler).

### 1.3 Unlimited Progression (Shining Soul II × Diablo — 20+ Area Endless Grinding)
1. **Unlimited Soul-Style Base Attributes:** Spend XP/Souls at Bonfires on **`VIT`** (HP/Poise), **`STR`** (Melee/Guard Break), **`AGI`** (Move/Attack Speed/Crit), and **`CHI`** (Chi Cap/Skill Power). Leaving `VIT = 1` enables true glass-cannon (`脆皮`) builds.
2. **Unlimited Linear Per-Skill Upgrades (`Lv.1 → ∞` — Option A):**
   - Each fixed skill has **ONE unlimited upgrade bar** that scales its **hand-reviewed, bespoke signature wild axis** (never 5 messy sub-bars per skill; never generic `+3% dmg` filler).
   - **Per-Character Review Gate:** Every character's skill upgrade foci MUST be explicitly reviewed and approved before implementation (e.g., Kurogami's *Dark Crescent* wild wave trajectories, *Oni Blaze* horizontal sweep + raw damage + flame color shift, *Phantom Gale* bullet-time slowdown + backstab crit; Shion's *横斩* slash length up to full-screen `320px`).
   - **Scaling Visuals Rule:** **Never stretch character sprites.** Keep fighters crisp 1:1 pixel art and scale separate **16-color VFX layers** (slash-arc beams, flame waves, concentric shockwave rings, flame heat color shifts) matched 1:1 to hitbox growth.
3. **Diablo-Style Relic & Charm Loot (4 Invisible Accessory Slots: `Wraps`, `Belt`, `Talisman`, `Ring`):**
   - Rolls Attributes, Move Speed, **`+1~+3 to [Specific Skill]`**, and **Legendary rule-breakers** (build twists like extra echo cuts or spread-shot reflects) without breaking character sprites.

### 1.4 Character-Specific Hand-Crafted Animations (Zero Fake/Crappy Art)
- **Rule:** Every `(Character, Move)` pair owns its **own hand-authored 16-color sprite animation** baked from 4×2 `#00FF00` sprite sheets.
- Because each fighter only needs **~5–7 bespoke moves** instead of `O(100)` shared scrolls, every single move gets higher animation polish and zero filler duplication.
- **Never Settle / Wait for Quota:** **NEVER** use fake, procedural-programmer, or crappy art (no raw Canvas shapes pretending to be sprites/VFX, no recycled frames faking missing animations, no stitched mismatched maps). If image quota is exhausted, **wait for quota** (schedule a timer and work on code/design in the meantime) — never ship shitty art. See [art_style.md](art_style.md) §0.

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

---

## Boss & Elite Design Principles (First Principles — No Hardcoded Tuning)

### Boss Principles
1. **Identity & Memory ("The 1-Sentence Test"):**
   - A boss is memorable when a player can describe them a week later in **one vivid sentence** covering both *who they are* and *how you beat them*.
   - A boss must **belong to its stage** — its silhouette, sound, and moves grow out of the area's theme and architecture. If you could swap its sprite with another boss and the fight feels identical, redesign it.
2. **Fun ("Active Dialogue, Never Passive Waiting"):**
   - Fun comes from making meaningful decisions every couple of seconds — not standing in a corner waiting out invulnerable animations.
   - **Turn Defense Into Offense:** Always give players *active* ways to answer boss attacks (jumping a wave into an air combo, blinking behind a slam, deflecting a projectile back, baiting a charge into a hazard) — not just "walk away until it's safe."
   - **Risk–Reward Tempo:** Let bold players steal extra hits at real risk, and pay off clean reads with unmistakably juicy punish openings.
3. **Fair Challenge ("Every Hit Must Feel Like My Fault"):**
   - **Learnability:** Every dangerous attack has a distinct, consistent cue (pose + sound + space) so a skilled player can theoretically clear the fight without taking a hit, even under-leveled.
   - **Respect the Boss (Anti-Cheese):** Player grinding should feel powerful (faster clears, wilder skills), never erase the boss in 2 seconds or stunlock them into a helpless dummy.
   - **Respect the Player:** Zero undodgeable screen-wide taxes, zero instant unseen hits, zero deceptive hitboxes that contradict the art.
4. **Escalation ("Teach → Test → Twist"):**
   - Every boss fight should tell a 3-beat story: **Teach** the core moves cleanly → **Test** them in tighter combinations → **Twist** the fight mid-way with a visible shift in weapon, arena, or rules (a climax, not just a longer HP bar).
5. **Roster Joy:**
   - Every playable archetype (combo assassin, long-range zoner, heavy bruiser) must have a distinct, valid, fun way to win — never design a boss that only one playstyle enjoys.

### Boss Debugging Principles (Diagnose the Feeling First)
When playtesting a boss feels off, trace the feeling to its root cause before touching numbers:
- **"I felt cheated"** → Telegraph was unclear/too late, or the hitbox lied about the visual art.
- **"I felt bored"** → Too much waiting/invulnerability, or the only answer was passive dodging.
- **"It felt like a sponge"** → Fight lasted too long without a new twist, tempo shift, or payoff.
- **"I just mashed and won"** → Boss lacked threat gravity or allowed mindless stunlock/burst skipping.
- **"I forgot it 5 minutes later"** → Missing a signature visual or interactive hook.

### Elite Principles (How Elites Differ From Mobs & Bosses)
1. **Sharp Skill-Check, Not a Mini-Boss Drag:** Mobs are combo fuel; Bosses are multi-act set-pieces; Elites are **fast, high-tension skill checks** that snap the player out of autopilot.
2. **One Unforgettable Twist:** Give an Elite **one sharp, memorable rule** rather than a sprawling boss moveset.
3. **Crowd Chemistry:** Unlike solo Bosses, Elites share the screen with minions — great Elites **interact with the crowd** (buffing, shielding, hurling, or accidentally smashing their own squad).
4. **Reward the Hunt:** Defeating an Elite should feel like an exciting payoff (loot/progression burst), making players eager to fight them rather than annoyed to see them.
