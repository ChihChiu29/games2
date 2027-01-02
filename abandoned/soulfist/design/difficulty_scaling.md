# SOUL FIST — Levels 1–5 Difficulty, Spawn, Tier & Handicap Blueprint (`design/difficulty_scaling.md`)

> **Core Philosophy:** True Soulslike tension + crisp arcade beat-'em-up feel. Early stages **handicap** enemies (longer windups, slower recovery, stricter simultaneous-attacker caps, longer poise-break windows) and steadily peel those training wheels off from **Level 1 → Level 5** while shifting wave composition from T1 fodder to T3 heavies and T4 Elites. Reaching every Bonfire must feel like a hard-won exhale.

---

## 1. Enemy Tier Taxonomy (Baseline `1.00×` = Level 1)

| Tier | Role | Threat Pts | Base HP | Base Poise | Base ATK | Base Souls | Archetypes (Existing + Planned) |
|---|---|---:|---:|---:|---:|---:|---|
| **T1 — Skirmisher** | Fast flanker / chip / ambush | `1` | `145–165` | `55–70` | `18–20` | `40` | `ENEMY_SHINOBI`, `EN_VEND_MIMIC`, `EN_KASA_PUNK` |
| **T2 — Specialist** | Space denial / ranged / gimmick | `2` | `190–215` | `80–95` | `22–26` | `65` | `EN_NEON_BRUISER`, `EN_RAMEN_PYRO`, `EN_PIGEON_SAGE`, `EN_CABLE_GRAPPLE`, `EN_ARCADE_PUNK`, `EN_TURBO_BIKER` |
| **T3 — Heavy / Wall** | Shield / super-armor / heavy props | `3` | `250–290` | `185–210` | `25–32` | `100` | `ENEMY_BULWARK`, `EN_DUMPSTER_HULK`, `EN_SEWER_SNAPPER` |
| **T4 — Elite** | Mini-boss, Phase-2 enrage, shockwaves | `6` | `780–850` | `480–540` | `42–46` | `300` | `ELITE_IRON_GIRDER`, `ELITE_ONI`, + Stage 2–5 Elites |
| **T5 — Stage Boss** | Multi-phase arena boss, `% Max HP` slam floor | `12` | `1800` | `840` | `52` | `800` | `BOSS_KAZUCHI` (L1), `BOSS_KUROGANE` (L2), + Stage 3–5 Bosses |

---

## 2. Stage-by-Stage Enemy Handicap & Scaling Matrix (Levels 1–5)

| Parameter | **Level 1** *(Slums)* | **Level 2** *(Subway)* | **Level 3** *(Docks)* | **Level 4** *(Temple)* | **Level 5** *(Foundry)* |
|---|---:|---:|---:|---:|---:|
| **Expected Player Lv (Enter → Clear)** | `Lv.1 → 4` | `Lv.5 → 8` | `Lv.9 → 12` | `Lv.13 → 17` | `Lv.17 → 21` |
| **Stat Mult: HP** | `1.00×` | `1.30×` | `1.68×` | `2.15×` | `2.75×` |
| **Stat Mult: ATK** | `1.00×` | `1.18×` | `1.38×` | `1.60×` | `1.85×` |
| **Stat Mult: Poise** | `1.00×` | `1.15×` | `1.32×` | `1.52×` | `1.75×` |
| **Soul Yield Mult** | `1.00×` | `1.35×` | `1.80×` | `2.40×` | `3.20×` |
| **Windup Telegraph Handicap** | **`+25%`** (`1.25×`) | **`+12%`** (`1.12×`) | **`0%`** (`1.00×`) | **`-5%`** (`0.95×`) | **`-10%`** (`0.90×`) |
| **Post-Attack Recovery** *(mob / elite / boss)* | `34f / 32f / 30f` | `28f / 26f / 24f` | `24f / 22f / 20f` | `20f / 18f / 17f` | `16f / 15f / 14f` |
| **Attacker Token Cap** *(Melee + Ranged)* | **`1M + 1R`** *(2M on W3–W5)* | **`2M + 1R`** | **`2M + 2R`** | **`3M + 2R`** | **`3M + 2R`** *(synced)* |
| **Max Simultaneous Alive** | `3–4` | `4–5` | `5` | `5–6` | `6` |
| **Poise-Broken Vulnerable Window** *(mob / elite)* | `120f / 90f` | `105f / 80f` | `95f / 74f` | `85f / 68f` | `75f / 62f` |
| **Poise Regen Delay after Break** | `150f` | `130f` | `115f` | `100f` | `85f` |
| **AI Behavior Unlocks** | Pincer flanks, pitfall jumps | Shield-wall + ranged sync | Hazard baiting | Staggered **Dual-Elites**; Elite Phase-2 follow-up | Zero-fodder waves; **3-Phase Boss** (`66%`/`33%`) |
| **Boss `% Max HP` Heavy Slam Floor** | `26%` | `28%` | `30%` | `32%` | `35%` |
| **Flasks / Ramen Drop Mult** | `2 Flasks` / `1.0×` (`10%`) | `2 Flasks` / `0.8×` (`8%`) | `3 Flasks` / `0.7×` (`7%`) | `3 Flasks` / `0.6×` (`6%`) | `3 Flasks` / `0.5×` (`5%`) |

---

## 3. Detailed Level-by-Level Spawn & Bonfire Breakdown

### Level 1 — Ashen Slums & Pagoda Ascent (`28` Enemies · `3` Bonfires)
* **Composition:** `12× T1 (43%)` · `8× T2 (29%)` · `5× T3 (18%)` · `2× T4 Elite (7%)` · `1× Boss`
* **Bonfires:** `BF1 Entry` → **15 enemies (W1–W3)** → `BF2 Freight Deck` → **12 enemies + 2 Elites (W4–W5)** → `BF3 Sanctum Gate` → **Boss**.
* **Total Stage Souls:** `~2,900`.

| Wave | Zone | Initial Spawn | Reinforcements *(at ≤1 alive)* | Tier Count | Cap (Alive / Atk) | Gimmick / Handicap Note |
|---|---|---|---|---|---:|---|
| **W1** | Alley | `1× T1 Mimic`, `1× T2 Bruiser`, `1× T1 Shinobi` | `1× T1 Shinobi` | `3 T1, 1 T2` (4) | `3 / 1M+1R` | Warmup: mimic ambush + poise |
| **W2** | Stairs (UP) | `1× T1 Shinobi`, `1× T2 Pyro`, `1× T2 Bruiser` | `1× T1 Shinobi`, `1× T3 Bulwark` | `2 T1, 2 T2, 1 T3` (5) | `3 / 1M+1R` | Sloped stairs + first frontal shield wall |
| **W3** | Rooftop & Ramp | `1× T3 Hulk`, `1× T2 Bruiser`, `1× T1 Shinobi` | `1× T2 Pyro`, `1× T1 Shinobi`, `1× T3 Bulwark` | `2 T1, 2 T2, 2 T3` (6) | `4 / 2M+1R` | Heavy double-T3 attrition test before BF2 |
| — | **BONFIRE #2** | *Freight Deck* | *Refills 2 Flasks; resting respawns W1–W3* | — | — | **Relief #1** (after 15 enemies on 2 Flasks) |
| **W4** | Freight Deck | `1× T4 Iron Girder`, `1× T3 Bulwark`, `1× T1 Mimic` | `1× T2 Bruiser`, `2× T1 Shinobi` | `3 T1, 1 T2, 1 T3, 1 T4` (6) | `4 / 2M+1R` | First Elite + shield bodyguard |
| **W5** | Skybridge | `1× T4 Oni`, `1× T2 Pyro`, `1× T1 Shinobi` | `1× T3 Hulk`, `1× T2 Bruiser`, `1× T1 Shinobi` | `2 T1, 2 T2, 1 T3, 1 T4` (6) | `4 / 2M+1R` | Narrow Z-lane + Chasm Pitfall ring-out |
| — | **BONFIRE #3** | *Sanctum Gate* | *Checkpoint + Flask refill* | — | — | **Relief #2** (before Boss) |
| **W6** | Pagoda Sanctum | `1× T5 Boss Kazuchi` | — | `1 T5` (1) | `1 / Boss` | Reflectable Thunder Orbs, 50% Phase-2 |

### Level 2 — Kurokawa Underground Subway (`35` Enemies · `3` Bonfires)
* **Composition:** `12× T1 (34%)` · `11× T2 (31%)` · `8× T3 (23%)` · `3× T4 Elite (9%)` · `1× Boss`
* **Bonfires:** `BF1 Concourse` → **22 enemies + 1 Elite (W1–W4)** → `BF2 Coupling Car` → **12 enemies + 2 Elites (W5–W6)** → `BF3 Depot Gate` → **Boss**.
* **Total Stage Souls:** `~5,200`.

| Wave | Zone | Initial Spawn | Reinforcements *(at ≤2 alive)* | Tier Count | Cap (Alive / Atk) | Gimmick / Twist |
|---|---|---|---|---|---:|---|
| **W1** | Ticket Concourse | `1× T3 Bulwark`, `1× T2 Bruiser`, `1× T1 Mimic` | `1× T2 Pyro`, `1× T1 Shinobi` | `2 T1, 2 T2, 1 T3` (5) | `4 / 2M+1R` | Shield + ranged crossfire |
| **W2** | Escalator (DOWN) | `1× T3 Hulk`, `1× T2 Bruiser`, `1× T1 Shinobi` | `1× T3 Bulwark`, `1× T2 Pyro`, `1× T1 Shinobi` | `2 T1, 2 T2, 2 T3` (6) | `4 / 2M+1R` | Downhill knockback rolls |
| **W3** | Platform Ambush | `1× T4 Elite`, `1× T3 Bulwark`, `1× T1 Shinobi` | `1× T3 Hulk`, `1× T2 Turbo-Biker`, `1× T1 Shinobi` | `2 T1, 1 T2, 2 T3, 1 T4` (6) | `4 / 2M+1R` | Early-stage Elite check |
| **W4** | Train Roof Car 1 | `1× T2 Grappler`, `1× T2 Bruiser`, `1× T1 Shinobi` | `1× T3 Bulwark`, `1× T1 Shinobi` | `2 T1, 2 T2, 1 T3` (5) | `4 / 2M+1R` | Narrow car + duck/jump tunnel signs |
| — | **BONFIRE #2** | *Coupling Car* | *Relief after 22 enemies* | — | — | **Relief #1** |
| **W5** | Train Roof Car 2 | `1× T4 Elite`, `1× T2 Pyro`, `1× T1 Shinobi` | `1× T3 Hulk`, `1× T2 Grappler`, `1× T1 Shinobi` | `2 T1, 2 T2, 1 T3, 1 T4` (6) | `5 / 2M+1R` | Jumpable car-gap chasm + Elite |
| **W6** | Depot Yard | `1× T4 Elite`, `1× T3 Bulwark`, `1× T2 Bruiser` | `1× T2 Pyro`, `2× T1 Shinobi` | `2 T1, 2 T2, 1 T3, 1 T4` (6) | `5 / 2M+1R` | Full pincer spawn left + right |
| — | **BONFIRE #3** | *Depot Gate* | *Checkpoint + Flask refill* | — | — | **Relief #2** |
| **W7** | Depot Turntable | `1× T5 Boss Shogun Kurogane` | — | `1 T5` (1) | `1 / Boss` | 3-hit Odachi cadence + Phase-2 shockwaves |

### Level 3 — Sunken Crimson Docks (`41` Enemies · `3` Bonfires)
* **Composition:** `12× T1 (29%)` · `13× T2 (32%)` · `11× T3 (27%)` · `4× T4 Elite (10%)` · `1× Boss`
* **Bonfires:** `BF1 Pier` → **19 enemies + 2 Elites (W1–W3, incl. Cargo Lift)** → `BF2 Upper Gantry` → **21 enemies + 2 Elites (W4–W6)** → `BF3 Drydock Gate` → **Boss**.
* **Total Stage Souls:** `~8,500` *(Player unlocks 3rd Soul Flask)*.

| Wave | Zone | Initial Spawn | Reinforcements *(at ≤2 alive)* | Tier Count | Cap (Alive / Atk) | Gimmick / Twist |
|---|---|---|---|---|---:|---|
| **W1** | Foggy Pier | `2× T3`, `1× T2`, `1× T1` | `1× T2`, `1× T1` | `2 T1, 2 T2, 2 T3` (6) | `4 / 2M+2R` | Water pitfalls on pier edges |
| **W2** | Container Alley | `1× T4 Elite`, `1× T3`, `1× T2` | `1× T2`, `2× T1` | `2 T1, 2 T2, 1 T3, 1 T4` (6) | `5 / 2M+2R` | Tight container chokepoint |
| **W3** | **Cargo Lift (UP)** | Sub-wave A: `2× T1, 1× T2` | Sub-wave B: `2× T3, 1× T2` → C: `1× T4 Elite` | `2 T1, 2 T2, 2 T3, 1 T4` (7) | `5 / 2M+2R` | Vertical lift + breakable edge rails |
| — | **BONFIRE #2** | *Upper Gantry* | *Relief after Lift gauntlet* | — | — | **Relief #1** |
| **W4** | Crane Deck | `2× T3`, `2× T2` | `1× T2`, `2× T1` | `2 T1, 3 T2, 2 T3` (7) | `5 / 2M+2R` | Telegraphed swinging crane hits both sides |
| **W5** | Ironclad Hull | `1× T4 Elite`, `1× T3`, `1× T2`, `1× T1` | `1× T3`, `1× T2`, `1× T1` | `2 T1, 2 T2, 2 T3, 1 T4` (7) | `5 / 2M+2R` | Heavy double-T3 + Elite armor pressure |
| **W6** | Drydock Spillway | `1× T4 Elite`, `2× T3`, `1× T2` | `1× T2`, `2× T1` | `2 T1, 2 T2, 2 T3, 1 T4` (7) | `5 / 2M+2R` | Pre-boss gatekeeper squad |
| — | **BONFIRE #3** | *Drydock Gate* | *Checkpoint + Flask refill* | — | — | **Relief #2** |
| **W7** | Drydock Sanctum | `1× T5 Harbor Warden Boss` | — | `1 T5` (1) | `1 / Boss` | Anchor chain sweep + water-geyser runes |

### Level 4 — Snowbound Temple Precipice (`46` Enemies · `3` Bonfires)
* **Composition:** `10× T1 (22%)` · `15× T2 (33%)` · `14× T3 (30%)` · `6× T4 Elite (13%)` · `1× Boss`
* **Bonfires:** `BF1 Mountain Gate` → **20 enemies + 2 Elites (W1–W3)** → `BF2 Pagoda Base` → **25 enemies + 4 Elites incl. First Dual-Elite (W4–W6)** → `BF3 Moonlit Gate` → **Boss**.
* **Total Stage Souls:** `~14,000`.

| Wave | Zone | Initial Spawn | Reinforcements *(at ≤2 alive)* | Tier Count | Cap (Alive / Atk) | Gimmick / Twist |
|---|---|---|---|---|---:|---|
| **W1** | Lantern Steps (UP) | `2× T3`, `1× T2`, `1× T1` | `1× T2`, `1× T1` | `2 T1, 2 T2, 2 T3` (6) | `5 / 3M+2R` | Steep ascent + ranged high ground |
| **W2** | Shrine Courtyard | `1× T4 Elite`, `1× T3`, `1× T2`, `1× T1` | `1× T3`, `1× T2`, `1× T1` | `2 T1, 2 T2, 2 T3, 1 T4` (7) | `5 / 3M+2R` | Elite gains Phase-2 follow-up chain |
| **W3** | Canyon Bridge | `1× T4 Elite`, `2× T2`, `1× T1` | `1× T3`, `1× T2`, `1× T1` | `2 T1, 3 T2, 1 T3, 1 T4` (7) | `5 / 3M+2R` | Narrow chasm bridge + wind push |
| — | **BONFIRE #2** | *Pagoda Base* | *Relief after 20 enemies* | — | — | **Relief #1** |
| **W4** | **Pagoda Lift (UP)** | Sub-wave A: `2× T2, 2× T1` | Sub-wave B: `2× T3, 1× T2` → C: `1× T4 Elite` | `2 T1, 3 T2, 2 T3, 1 T4` (8) | `5 / 3M+2R` | Vertical spiral lift gauntlet |
| **W5** | **Frozen Cloister** | `1× T4 Elite A`, `2× T3`, `1× T2` | *At Elite A 50% HP:* `1× T4 Elite B`, `1× T3`, `1× T2`, `1× T1` | `1 T1, 2 T2, 3 T3, 2 T4` (8) | `6 / 3M+2R` | **First Dual-Elite encounter** (staggered) |
| **W6** | Snowdrift Gauntlet | `1× T4 Elite`, `2× T3`, `2× T2` | `2× T3`, `1× T2`, `1× T1` | `1 T1, 3 T2, 4 T3, 1 T4` (9) | `6 / 3M+2R` | 4-Heavy endurance push to BF3 |
| — | **BONFIRE #3** | *Moonlit Gate* | *Checkpoint + Flask refill* | — | — | **Relief #2** |
| **W7** | Moonlit Shrine | `1× T5 Frost Tengu Boss` | — | `1 T5` (1) | `1 / Boss` | Aerial dive-feints + ice pillars |

### Level 5 — Molten Foundry Core (`52` Enemies · `3` Bonfires)
* **Composition:** `8× T1 (15%)` · `16× T2 (31%)` · `18× T3 (35%)` · `9× T4 Elite (17%)` · `1× Boss`
* **Bonfires:** `BF1 Entry` → **24 enemies + 3 Elites (W1–W3)** → `BF2 Furnace Core` → **27 enemies + 6 Elites (W4–W6, three Dual-Elite waves)** → `BF3 Demon Gate` → **3-Phase Boss**.
* **Total Stage Souls:** `~22,500`.

| Wave | Zone | Initial Spawn | Reinforcements *(at ≤2 alive)* | Tier Count | Cap (Alive / Atk) | Gimmick / Twist |
|---|---|---|---|---|---:|---|
| **W1** | Slag Catwalks | `1× T4 Elite`, `1× T3`, `1× T2`, `1× T1` | `1× T3`, `1× T2`, `1× T1` | `2 T1, 2 T2, 2 T3, 1 T4` (7) | `5 / 3M+2R` | Timed steam vents + open magma edges |
| **W2** | Smelter Floor | `1× T4 Elite`, `1× T3`, `2× T2` | `1× T3`, `1× T2`, `2× T1` | `2 T1, 3 T2, 2 T3, 1 T4` (8) | `6 / 3M+2R` | Ranged crossfire + shield frontline |
| **W3** | **Furnace Lift (DOWN)** | Sub-wave A: `2× T2, 2× T1` | Sub-wave B: `3× T3, 1× T2` → C: `1× T4 Elite` | `2 T1, 3 T2, 3 T3, 1 T4` (9) | `6 / 3M+2R` | Descending lift into molten core |
| — | **BONFIRE #2** | *Furnace Core* | *Relief after 24 enemies + 3 Elites* | — | — | **Relief #1** |
| **W4** | Molten Slag Ramp | `1× T4 Elite A`, `2× T3`, `2× T2` | `1× T4 Elite B`, `1× T3`, `1× T2`, `1× T1` | `1 T1, 3 T2, 3 T3, 2 T4` (9) | `6 / 3M+2R` | Sloped ramp + staggered Dual-Elite |
| **W5** | Crucible Foundry | `1× T4 Elite A`, `2× T3`, `2× T2` | `1× T4 Elite B`, `1× T3`, `1× T2`, `1× T1` | `1 T1, 3 T2, 3 T3, 2 T4` (9) | `6 / 3M+2R` | Telegraphed lava grates + Dual-Elite |
| **W6** | **Demon Gate Stand** | `1× T4 Elite A`, `3× T3`, `1× T2` | `1× T4 Elite B`, `2× T3`, `1× T2` | `0 T1, 2 T2, 5 T3, 2 T4` (9) | `6 / 3M+2R` | **Zero fodder**: pure T2–T4 mastery wall |
| — | **BONFIRE #3** | *Demon Forge Gate* | *Checkpoint + Flask refill* | — | — | **Relief #2** |
| **W7** | Demon Forge Throne | `1× T5 Forge Overlord Boss` | — | `1 T5` (1) | `1 / Boss` | **3-Phase Boss** (`66%`/`33%` gates) + lava vents |

---

## 4. Beyond Level 5 (`Area 6–20+` & NG+ Ashen Bell)
* Stages `6+` extrapolate from Level 5 (`HP × 1.26`, `ATK × 1.16`, `Poise × 1.12`, `Souls × 1.32` per stage) while keeping Level 5's crisp `-10%` windup, `3M+2R` attacker tokens, and Dual-Elite / 3-Phase Boss mechanics.
* **Anti-Cheese Fairness Floor:** Bosses always clamp burst at Phase Gates (`50%` in L1–L4, `66%`/`33%` in L5+) and enforce the `% Max HP` heavy slam floor (`26% → 35%`), while unlimited Soul leveling keeps mob combos feeling fast and powerful.
