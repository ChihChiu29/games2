# Next Round Ideas (`me_ideas_next.md`)

Reference style: Original 1990 Game Boy *Double Dragon* (`https://www.honestgamers.com/imgc/400/1377974602/images/assets/16/D/4465/1.jpg.webp`)

---

## Soulslike Pivot Vision (Top-Level Direction)

### 1. Core Soulslike World & Progression Loop
- **Overworld Map with Multiple Areas:** Select between interconnected areas (each with its own biome, enemy roster, farmable drops, and boss).
- **Multiple Bonfires per Area:** Discovering a bonfire unlocks fast-travel to any other discovered bonfire or back to the Overworld selector; resting heals, resets area enemies (for farming!), and opens level-up / equipment management.
- **Persistent Seeded World per New Game / NG+:** Each area's map layout, enemy placements, weapon/skill modifiers, and artifact locations are generated **once per New Game (or NG+) seed** — deterministic and persistent throughout the playthrough so farming specific bonfires/areas has real strategic purpose! (Can also blend hand-crafted landmark rooms with procedural connectors.)
- **Targeted Enemy Farming & BotW-Style Weapon Inventory:**
  - Enemies are pre-generated per area/zone and can **drop the exact weapons they wield**, with persistent per-game random modifiers.
  - Player can carry up to **10 weapons**; weapons have **Zelda: BotW-style durability** (cannot be repaired — breaking a great weapon pushes you to adapt or farm its home area again!).
- **Farmable Key-Combo Skills:** Enemies also drop **skills** triggered by directional/button combinations; like weapons, skills are based on templates with **persistent per-game random modifiers** (decided at world generation).
- **Unique Artifacts (Fixed Pool, Randomized World Locations):** Powerful, hand-designed unique artifacts granting game-changing passives & cool side effects — not randomly generated, but their **hiding spots across the world are randomized per New Game** (like a built-in *Dark Souls* / *Zelda* item randomizer!).
- **Block & Parry Combat:** Player can block/parry either **bare-handed** or **with a weapon** — different damage reduction depending on weapon/hand, and a well-timed **Parry** deals heavy **Stun/Poise damage** to enemies (opening them up for ripostes/throws!).
- **Souls & Bonfire Attribute Leveling:** Defeating enemies awards **Souls**; spend Souls at any bonfire to level up player attributes (e.g., Vigor/HP, Strength, Dexterity/Speed, Poise/Guard, Spirit/Skill Power).

### 2. Theme & Presentation Ideas
- **Theme Evaluation:** Is *Double Dragon* still the best fit for this Soulslike × Beat-'Em-Up × Artifact/Skill-Farming structure, or would **Castlevania / Dark Gothic / Sword & Sorcery / Urban Occult** fit even better?
- **Authentic Retro Low-FPS Animations + Fade In/Out:** Lean into genuine 1990 Game Boy animation feel — deliberate low-FPS keyframe animations (e.g., 4–8 FPS chunky poses with crisp hitstop) paired with 4-step GB fade-in / fade-out transitions (bonfire warps, boss intros, enemy spawns/KOs, area entries).

---

## Previous Ideas (Foundation & Systems)

## 1. Authentic 1990 GB *Double Dragon* Color & Art Style
- **Exact 4-shade cool mint-teal palette sampled from reference:**
  - Shade 0 (Ink): `#071820` `(7, 24, 32)`
  - Shade 1 (Slate Teal): `#336856` `(51, 104, 86)`
  - Shade 2 (Soft Mint): `#88C170` `(136, 193, 112)`
  - Shade 3 (Pale Cream-Mint): `#E1F8D0` `(225, 248, 208)`
- **Visual design hallmarks from the reference:**
  - Bright pale-mint flat street (`#E1F8D0`) so dark-outlined sprites pop with maximum readability.
  - Dense 8×8 tile architecture (cylindrical pillars with highlights, slatted shutters, stipple-dithered walls, tiled perspective sidewalk, stacked crates/barrels/boulders).
  - Chunky black **bottom HUD** (`1P`, vertical tick-mark HP pips, bold retro score, life/head icons).
  - High-contrast 3-shade + transparent sprites with bold ink outlines.

## 2. Procedural Map Generator
- Generate every stage layout procedurally from a seeded **modular 8×8 / 16×16 GB tile & set-piece grammar** (instead of static pre-baked images).
- Compose each stage from varied, theme-coherent architectural chunks (storefronts, pillars, slatted windows, alley doorways, chain-link fences, construction scaffolding, elevated bridges, warehouse shutters, stacked barrels/boulders, boss gate courtyards) plus procedural destructible props and elevation/landmark cues.
- Guarantees every run feels fresh AND makes the binary tiny (tile atlas is only a few KB instead of 275 KB raw bitmaps!).

## 3. 100+ Enemy Types with Unique Attack Patterns
- Goal: 100+ distinct enemies, each with a genuinely recognizable attack pattern (not just HP/color reskins).
- **Feasible architecture:** Data-driven **Enemy Archetype & Behavior Engine**:
  - ~12–16 distinct visual base chassis + modular head/gear/weapon/tint overlays (hats, bandanas, mohawks, coats, shields, jetpacks, chains, claws, bombs, rifles, etc.) so 100+ enemies look visually distinct even in 4-shade GB!
  - Composable **Attack Pattern Script Table** (telegraph style + movement primitive + hitbox/projectile/AoE/counter/summon/hazard + follow-up behavior + unique stat/speed profile) so every single entry in the 100+ enemy roster has a distinct, authored combat signature!

## 4. Level-Up (by Score) System
- Score directly fuels player **XP / Level** (e.g., `LV 1 -> LV 2 -> LV 3 ...`, shown in HUD!).
- Each level-up triggers a crisp GB fanfare + `"LEVEL UP!"` banner, permanently boosting core stats (Max HP, Base Attack, Crit/Knockback, Chi recovery) and optionally unlocking higher-tier skill slots or passive choices.

## 5. Skill Farming (Replacing Fixed Directional Specials)
- Instead of hardcoding `↓ ↑ + A` / `← → + A` / `↓ → + A` to the exact same 3 moves every run, **skills are farmed/dropped during the run** (from elites, chests/TVs, bosses, or level-up shrines) and equipped into your **Active Skill Slots** (e.g., Slot 1 = `← → + J` / `I`, Slot 2 = `↓ ↑ + J`, Slot 3 = `↓ → + J`, Slot 4 = Star `L`).
- **Random Elements / Modifiers on Skills:** Each dropped skill rolls random elemental/behavioral affixes (e.g. *Flaming*, *Chain-Lightning*, *Venom*, *Frost-Slow*, *Vampiric*, *Multi-Hit*, *Echo*, *Giant AoE*, *Homing*) so every run builds a totally different moveset!

## 6. Unique Formidable Bosses
- Replace the single Abobo boss with a roster of **unique, multi-phase bosses** (e.g. *Abobo the Juggernaut*, *Burnov the Pyro*, *Chin Taimei the Twin-Stick Master*, *Willy the Machine-Gunner*, *Shadow Twin Jimmy*, *Mecha-Bolo*, etc.).
- Each boss has their own sprite, arena entrance, 3–4 telegraphed signature attacks, a Phase 2 enrage shift at 50% HP, and guaranteed high-tier Skill Drops on defeat.
