# SOUL FIST — Weapon & Skill Architecture Redesign (`principles/redesign.md`)

> **Core Principle:** **Weapons decide their own combat poses, weight, and rhythm** — never force weapons onto generic paper-doll sockets. Every sprite across all Weapon Families and Skills MUST obey the **`40 px` equal-scale contract** ([docs/pose_design.md](../docs/pose_design.md)).

---

## 1. Design Dependency Order

1. **Shared Combat Ruler (Unarmed Baseline):**
   - `40 px` standing hero height (`SPR_HERO_IDLE` proportions, ±1 px head/limb thickness).
   - Reference movement speed, jump arc, hitstop, *Double Dragon* stun timing, and Chi economy (`J`/`K` build Chi; `I` & Skills spend Chi).
2. **Weapon Families FIRST (Weapons Drive Core Combat & Poses):**
   - Players spend ~80% of combat on `J` (`R1`), `K` (`R2`), `L+J/K` (Aerial), and `I` (`L2` Weapon Art).
   - Group weapons into **5–6 Weapon Families**. Each Family owns its **baked `40 px` body+weapon animation set** (`IDLE`, `WALK`, `R1`, `R2`, `AIR_ATK`, `L2`, plus `1–2` Family-Skill poses).
3. **Skills SECOND (Gap-Fillers + Family Mastery + Passives):**
   - Designed strictly **around** Weapons so zero Skills duplicate `J`/`K`/`I` attacks.
   - Splits cleanly into **Universal Soul Fist Skills** (always usable via Spirit-Sheathe), **Weapon-Family Skills** (per-family `ffJ` / motion loadouts), and **Passive Skills** (zero art cost, high build incentive).
4. **Vertical Slice Before Scaling:**
   - Prove the `40 px` baked art, root motion, enemy reactions, and Spirit-Sheathe feel on **2 Weapon Families** (e.g., *1H Blade* + *2H Heavy*) + **2–3 Skills** in `test_weapon.html` before building out the full roster.

---

## 2. Weapon Family Architecture

### 2.1 Weapon Families (5–6 Total)
| Family | Example Weapons | Core Identity |
|---|---|---|
| **Unarmed / Fist** | Fists, Claws | Fast close-range *Double Dragon* brawler & combos |
| **1H Blade** | Longsword, Katana | Crisp slashes, fluid forward step, fast cancels, Iai draw |
| **2H Heavy** | Claymore, Odachi, Great Axe, War Hammer | Slow windup, deep cleave, hyper-armor trades, poise crush |
| **Polearm / Thrust** | Estoc, Iron Bo, Halberd, Twinblade | Long horizontal reach, precise spacing, pokes & sweeps |
| **Flexible / Ranged** | Chain Whip, Chakram, Fire Gourd | Mid-range crowd control, sweetspot spacing, thrown zoning |
| **Shield / Utility** *(or folded into 1H)* | Iron Buckler | Armored bash, knockdown shove, defensive counter |

### 2.2 Per-Weapon Differentiation Inside a Family
A Family owns the **baked `40 px` pose sprites**; each **individual weapon** owns its **MoveData** so two weapons in the same family feel unmistakably different:
- **Animation Speed / Frame Data:** `startup_f`, `active_f`, `recovery_f` (e.g., *War Hammer* swings slower and heavier than *Claymore* inside `2H Heavy`).
- **Root Motion (`step_vx`, `step_frames`):** How far the hero steps/lunges forward with each swing (e.g., *Katana* glides forward, *Estoc* lunges deep, *Great Axe* plants feet then steps hard on impact).
- **Aerial Attack (`L+J` / `L+K`):** Every Weapon Family includes a dedicated **`AIR_ATK`** pose (e.g., diagonal air slash for 1H Blade, plunging cleave for 2H Heavy, angled dive-thrust for Polearm). Individual weapons vary air speed, hitbox, and plunge velocity (`vz`).
- **Combat Output:** `dmg`, `poise_dmg`, `hitstop_f`, `knockback`, `reaction_class`, durability, and a **unique `I` (`L2`) Weapon Art**.

---

## 3. Three-Layer Skill System (Universal + Family + Passive)

### 3.1 Universal Soul Fist Skills (Always Usable — Spirit-Sheathe)
- Focus on **mobility, evade, barehand martial arts, and Chi utility** (*Shadow Dash*, *Gale Slide*, *Earth Stomp*, *Hurricane Kick*, *Chi Wave*, *Shatter Palm*).
- **Spirit-Sheathe Rule:** When triggered while holding a weapon, the weapon vanishes in a **2-frame Chi flash** so the hero runs the clean, full-scale `40 px` unarmed animation, then snaps back into hand on recovery.
- **Benefit:** Breakable weapons never lock out your permanent movement/martial toolkit, and art cost stays $O(1)$.

### 3.2 Weapon-Family Skills (Per-Family Motion Slots, e.g., `ffJ`)
- Players can equip **Weapon-Family Skills** onto motion slots (`ffJ`, `duJ`, `dfJ`) **per Weapon Family** (e.g., *1H Blade* `ffJ` = **Iai Flash**: lightning-speed forward sprint with Katana drawn low at the side → instant slice + stun; *2H Heavy* `ffJ` = **Shoulder Cleave**; *Unarmed* `ffJ` = **Iron Blitz**).
- **Art Cost Stays Bounded:** Each Weapon Family only needs **1–2 signature Family-Skill poses** baked at `40 px` (no $16 \times 12$ explosion).
- **Incentive to Collect Weapons:** Finding a Katana or Great Axe doesn't just change `J`/`K`/`I` — it activates that family's specialized `ffJ` technique and passive synergies.

### 3.3 Passive Skills (Zero Art Cost, High Build Depth)
- Permanent unlockable passives (slotted in Passive slots or active by family) that reward collecting specific weapon types:
  - *Weapon-Specific Passives:* e.g., **Bloodletter** (HP drain on Claws hits), **Quick Draw** (faster 1H Blade startup), **Crushing Blows** (+poise damage on 2H Heavy).
  - *Universal Passives:* e.g., **Iron Body** (boosts player hyper-armor tier during `R2`), **Chi Flow** (faster Chi gain on melee hits), **Featherstep** (lower jump/air recovery).

---

## 4. Enemy Reactions & Player Interruption (Poise & Hyper-Armor)

### 4.1 Enemy Reaction Matrix
Every weapon/skill hit specifies a **`ReactionClass`** (`REACT_FLINCH`, `REACT_STAGGER`, `REACT_LAUNCH`, `REACT_KNOCKDOWN`, `REACT_STUN`) plus **`poise_dmg`**:

| Enemy Tier | Poise / Armor Behavior | Reaction to Light (`R1`) | Reaction to Heavy (`R2` / `L2` / Stun Skill) |
|---|---|---|---|
| **Normal Mobs** | Low poise (`20–40`) | Immediate *Double Dragon* hit-stun/flinch (interrupts attacks) | Heavy stagger, launch, or knockdown |
| **Elites** | Medium poise (`50–80`) + active-frame hyper-armor on telegraphed attacks | Flinches in neutral; **does NOT interrupt** elite's telegraphed attack | Breaks poise → heavy stagger / stun / knockdown |
| **Bosses** | High poise gauge (`100+`) | Chip damage + hitstop only (no random flinching) | Fills stagger gauge → **Poise Break (Kneel/Stun punish window)** |

### 4.2 Player Interruption Rule (Hyper-Armor Tiers)
When the player is struck mid-animation, **`armor_level`** on the current attack frame decides whether the player continues or is interrupted:

| Tier | Value | Used By | Interrupted By |
|---|---:|---|---|
| `ARMOR_NONE` | `0` | Neutral, `R1` startup/recovery, light attacks | **Any** enemy hit → `ST_HURT` (or `ST_KNOCKDOWN` on heavy blows) |
| `ARMOR_LIGHT` | `1` | Medium `R2` active frames, armored rush skills (*Iron Blitz*) | Continues through normal mob light hits (takes HP damage + white flash); **interrupted** by Heavy / Elite / Boss blows |
| `ARMOR_HEAVY` | `2` | `2H Heavy` `R2` active frames, committed `L2` Weapon Arts | Powers through Normal & Elite hits (high-risk trade); **only interrupted** by Boss knockdowns/grabs or player poise break |
| `ARMOR_INVULN` | `3` | Evade / iframe windows (*Shadow Dash*, *Gale Slide* vs high attacks) | Immune to matching hitboxes during iframe window |

---

## 5. Implementation Roadmap

1. **Phase 1 — Vertical Slice (2 Families + 3 Skills):**
   - Build **1H Blade** (*Longsword*, *Katana*) + **2H Heavy** (*Claymore*, *War Hammer*) with baked `40 px` poses (`IDLE`, `WALK`, `R1`, `R2`, `AIR_ATK`, `L2`, plus `1H Blade` *Iai Flash* `ffJ`).
   - Implement `MoveData` (per-weapon speed + `step_vx` root motion), `armor_level` player hyper-armor, and the 3-tier Enemy Reaction Matrix.
   - Implement Spirit-Sheathe Chi flash for Universal Skills + Passive Skill slot hooks.
   - Playtest in `test_weapon.html` and `test_enemy.html`.
2. **Phase 2 — Full Roster Scale-Out:**
   - Expand to remaining Weapon Families (*Polearm/Thrust*, *Flexible/Ranged*, *Unarmed/Claws*, *Shield*), per-family `ffJ` skills, and full Passive roster.
