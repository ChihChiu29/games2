# SOUL FIST — Finalized Design & Architecture (`you_ideas_next.md`)

> **High-Concept:** A **1990 Game Boy Monochrome 2.5D Belt-Scrolling Beat-'Em-Up × Soulslike** — *Double Dragon GB* combat (2.5D street depth, Punch + Kick + Grab/Throw + 6 directional combo Skill Slots) set in a **Dark Wuxia / Cursed Martial Arts** world with an Overworld map, Bonfires (Soul Shrines), seeded persistent procedural areas, BotW-style breakable weapon farming, randomized unique Artifacts, 100+ unique-pattern enemies, and farmable multi-phase Bosses.

---

## 1. Visual & Audio Direction (1990 Game Boy *Double Dragon* Fidelity)
- **Exact 4-Shade Cool Mint-Teal Palette** (sampled from 1990 GB *Double Dragon*):
  - **Shade 0 (Deep Ink):** `#071820` `(7, 24, 32)` — bold sprite outlines, deep shadows, bottom HUD background.
  - **Shade 1 (Slate Teal):** `#336856` `(51, 104, 86)` — mid-dark architecture, pillar shadows, shading.
  - **Shade 2 (Soft Mint):** `#88C170` `(136, 193, 112)` — dithered walls, midtones, foliage/stone.
  - **Shade 3 (Pale Cream-Mint):** `#E1F8D0` `(225, 248, 208)` — **bright flat street**, highlights, HUD text/pips.
- **Screen Layout (`320×200` VGA Mode 13h / scaled cleanly on SDL2):**
  - **Playfield (`y = 0..168`):** Dense 8×8 / 16×16 GB tiled background + tiled perspective sidewalk + bright flat `#E1F8D0` 2.5D fighting lane so dark-outlined sprites pop effortlessly.
  - **Chunky Black Bottom HUD (`y = 168..200`):** Classic GB *Double Dragon* style — `1P`, vertical tick-mark HP & Poise pips, current Souls count, equipped Weapon + durability bar, Level, and active Bonfire/Area indicator.
- **Retro Low-FPS Animation & GB LCD Transitions:**
  - Deliberate **4–8 FPS chunky keyframe animations** with crisp hitstop & white/invert flashes.
  - Authentic **4-step GB LCD fade-in / fade-out** on boot, Bonfire warp, Overworld travel, area transitions, and boss intros; progressive **GB blink-in / blink-out** on enemy spawns & KOs.

---

## 2. Combat System (`WASD + IJKL`, Classic *Double Dragon* Feel — NO Quick-Use Key!)
- **Movement (`WASD` / Arrows / D-Pad):** Full 2.5D belt-scrolling X + Y movement.
- **Two Dedicated Attack Buttons (`J` = Punch / Arms, `I` = Kick / Legs):**
  - **`J` (Punch / Arm):** Fast jab combo, weapon swing, item pickup, clinch knees, and directional bowling-pin throws (`J + Left/Right` during grab).
  - **`I` (Kick / Leg):** Heavy kick combo, low sweep / launcher, guard-breaker, and flying jump kick in mid-air.
- **`K` (Jump):** Jump over ground shockwaves & hazards; `J` mid-air = Dive Punch / Weapon Drop; `I` mid-air = Classic Flying Jump Kick.
- **`L` (Block / Tap-to-Parry):**
  - Hold `L` to **Block** (bare-handed = ~40% dmg reduction; equipped weapon = ~65–85% dmg reduction depending on weapon class, costs 1 durability on block).
  - Tap `L` right before impact to **Parry** (**0 damage, 0 weapon durability lost, heavy Stun/Poise damage** that staggers enemies/bosses open for a riposte or throw!).
- **Weapon Switching:** `Q` / `E` (or `U` / `O`) cycles through your **10-slot Weapon Bag** (also manageable at any Shrine).
- **6 Farmable Directional Skill Slots (Combo-Triggered ONLY — Zero Quick-Use Key!):**
  - **Punch-Branch (`J`):**
    1. `← → + J` (or `→ → + J`) — *Forward Arm Skill*
    2. `↓ ↑ + J` — *Rising Arm Skill*
    3. `↓ → + J` (or `↓ ← + J`) — *Chi / Projectile Arm Skill*
  - **Kick-Branch (`I`):**
    4. `← → + I` (or `→ → + I`) — *Forward Leg Skill*
    5. `↓ ↑ + I` — *Rising Leg Skill*
    6. `↓ → + I` (or `↓ ← + I`) — *Ground / Shockwave Leg Skill*
  - Zero HP cost on skills — paced cleanly by Chi/Stamina recovery (upgradable via Bonfire attributes).

---

## 3. Soulslike World, Bonfires, Death & Boss Rematch Loop
- **Overworld Map (8 Interconnected Areas / Biomes):**
  1. *Ashen Slums* (Starter dojo town & ruined alleys)
  2. *Weeping Bamboo Road* (Outlaw camps & misty shrines)
  3. *Sunken Crypts* (Tomb pillars & Jiangshi catacombs)
  4. *Ironworks Bridge* (Elevated steel trusses & furnaces)
  5. *Venom Apothecary District* (Alchemist alleys & acid vats)
  6. *Bellflower Pagoda* (Multi-tier timber halls & shinobi)
  7. *Crimson Harbor Docks* (Warehouses, cranes & heavy brutes)
  8. *Obsidian Citadel* (Final cursed sect stronghold)
- **Seeded Persistent Procedural Generation (Per New Game / NG+):**
  - Every New Game (or NG+) generates a deterministic world from `world_seed`:
    - Modular **8×8 / 16×16 GB tile-chunk procedural maps** for every area (hand-crafted landmark chunks like Shrines, Bridges, Gates, and Boss Arenas connected by procedural street/courtyard chunks).
    - **Pre-generated enemy rosters per zone**, **pre-rolled weapon & skill modifiers** tied to enemy types/areas, and **randomized hiding spots for all Unique Artifacts**.
  - Because all randomness is locked at world creation, **farming specific Shrines/Areas has real strategic purpose** throughout the playthrough — and NG+ reshuffles everything with higher scaling!
- **Multiple Soul Shrines (Bonfires) per Area:**
  - Resting at a Shrine: restores HP, respawns area enemies & **Elites** (for farming!), lets you **Level Up Attributes** with Souls, manage your **10-Weapon Bag / 6 Skill Slots / Equipped Artifacts**, **Warp** to any discovered Shrine or the **Overworld Map**, or trigger **`[REMATCH BOSS]`** once an area's boss has been defeated.
- **Death Penalty:**
  - **Normal areas:** Classic Souls — drops a **Soul Lantern** at your death spot (1 chance to reclaim before dying again).
  - **Boss fights:** Dying to a Boss **NEVER drops your Souls** — you respawn safely at the pre-boss Shrine with 100% of your Souls intact so you can practice, level up, or go farm a better weapon/skill!
- **Bonfire Attribute Leveling (using farmed Souls):**
  - **Vigor** (Max HP pips)
  - **Strength** (Punch, Weapon & Throw damage)
  - **Agility** (Kick damage, move speed, jump height)
  - **Guard** (Poise/Stun resistance, Parry window, Block mitigation)
  - **Spirit** (Skill damage & Chi recovery speed)

---

## 4. Loot, Farming & Build Depth
- **BotW-Style 10-Slot Weapon Inventory:**
  - Enemies drop the exact weapons they wield (Dao, Katana, Iron Staff, Halberd, Chain Whip, Demon Claws, War Hammer, Twin Sai, Bomb Gourd, Heavy Shield, etc.) with **per-game persistent random modifiers** (*Blazing*, *Venomous*, *Thunder*, *Heavy Poise*, *Vampiric*, *Swift*, *Giant Reach*, *Cursed +50% DMG*).
  - Weapons have **finite durability** and **cannot be repaired** — breaking weapons keeps farming routes meaningful and encourages carrying a diverse 10-weapon toolkit!
- **Farmable Skills (Templated + Per-Game Modifiers):**
  - Dropped by Elites, Bosses, and rare enemies; equipped into your **6 Directional Skill Slots** (3 Arm `J` + 3 Leg `I`).
  - Each skill template rolls persistent per-game elemental/behavioral modifiers (*Multi-Hit*, *Chain-Zap*, *Burning Trail*, *Frost Slow*, *Echo Strike*, *Vacuum Pull*, *Wide Shockwave*).
- **Unique Artifacts (Fixed Hand-Crafted Pool, Randomized World Locations):**
  - ~20–24 memorable, non-random unique relics hidden in chests, secret rooms, and boss vaults (e.g., *Mirror of Iron Parry* — parries launch a chi shockwave; *Blood Jade Ring* — throws heal 15% HP; *Phantom Sash* — every 4th hit spawns a shadow clone; *Talisman of Fragile Might* — weapon last-hit deals 4× crit explosion!).
  - Locations are randomized per New Game seed (built-in Item Randomizer!).

---

## 5. 100+ Unique-Pattern Enemies & Formidable Multi-Phase Bosses
- **100+ Enemy Roster (10 Factions × 10+ Unique Archetypes):**
  - **Modular GB Visuals:** ~12 base silhouettes + modular head/armor/weapon overlays so every enemy is readable in 4-shade monochrome.
  - **Data-Driven Attack Pattern Engine:** Each of the 100+ enemies has a unique combination of movement behavior, telegraph, attack primitive (lunge, grab, dive-kick, boomerang, bomb lob, shield-bash, counter-stance, teleport-backstab, spinning lariat, spear-thrust, ground-wave, poison-cloud, turret, summoner), and drop table.
- **8+ Unique Formidable Bosses (All Farmable via Shrine Rematch!):**
  - Each area culminates in a distinct multi-phase Boss (unique bespoke GB sprite, 3–4 telegraphed signature moves, **50% HP Phase 2 Enrage**, dedicated bottom/top Boss HP + Poise bar, guaranteed rare Boss Weapon & Boss Skill drops).

---

## 6. Technical Architecture (4 Targets Under `soulfist/src/`)
Reuses our proven multi-platform C99 layout from day 1:
```text
soulfist/
  VERSION
  README.md
  me_ideas_next.md
  you_ideas_next.md
  build.sh                    # dos (iPad DOSBox Pure .zip), linux (SDL2), windows, android
  src/
    core/                     # 100% portable C99 (game, worldgen, tilemap, combat, enemies, items, save)
    platform/                 # plat_dos.c, plat_sdl.c (Linux/Windows/Android), plat_headless.c
    android/                  # Gradle + NDK CMakeLists.txt
```
- **Persistent Save File (`SOULFIST.SAV`):** Compact binary save storing `world_seed`, player attributes/Souls, discovered Shrines, defeated Bosses, 10-slot weapon bag, 6 equipped skills, collected Artifacts, and active Soul Lantern position.

---

## 7. Phased Implementation Roadmap
1. **Milestone 1 (Core Vertical Slice):** 1990 GB mint-teal palette + bottom HUD + 8×8 tile **Procedural Map Generator** + 2-button *Double Dragon* combat (`J` Punch, `I` Kick, `K` Jump, `L` Block/Parry, Grab/Throw) + 6 directional Skill Slots + persistent save.
2. **Milestone 2 (Soulslike World & Farming Loop):** Overworld map + multiple Soul Shrines per area + fast-travel + Souls/Attribute leveling + Soul Lantern death penalty (Boss-safe!) + BotW 10-weapon bag & durability + Skill farming + randomized Unique Artifacts.
3. **Milestone 3 (100+ Enemy Roster & 8 Unique Bosses):** Modular GB enemy renderer + 100+ unique attack-pattern table across 10 factions + 8 multi-phase farmable Bosses with Shrine Rematch.
4. **Milestone 4 (All 4 Build Targets & Polish):** DOSBox-Pure `.zip` (iPad), Native Linux & Windows SDL2, Native Android `.apk` with touch overlay, 4-ch GB audio, and independent verification across all targets.
