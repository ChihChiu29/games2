# Flick Domination — Live Game Design Document

> **Living Document:** Update this file whenever core rules, mechanics, biomes, unit types, or grand-strategy systems are decided or tuned.

---

## 1. High-Level Concept
**Flick Domination** fuses **Risk-style grand strategy** (conquering territories on a vintage parchment world map with molded plastic armies) with **turn-based tactical flick battles** (physical disc-flicking skirmishes on a walnut-and-felt wargame tray).

- **Target Platform:** Mobile-first Android portrait (`com.flickdomination.app`) + LAN web dev (`48219`).
- **Core Pillar:** Tactile, physical skill — every move and shot is a genuine ballistic finger flick, never a slow drag-and-aim trajectory line.

---

## 2. Visual Identity — Golden Style
- **Canonical Reference:** [docs/art/golden_style.jpg](art/golden_style.jpg)
- **Theme:** *Vintage Board-Game Miniatures* (classic *Risk* / *Axis & Allies*).
- **Materials & Palette:**
  - Satin-matte injection-molded plastic miniatures (Olive Green `#4B5D32` vs. Warm Sand Tan `#C2A26E`) on circular war-discs with molded rim bevels.
  - Deep walnut wooden tray frame, warm moss-olive wool felt battlefield, slate-blue painted tabletop river, weathered stone bridges & barricades, terraced olive contour hills, flocked dark-green tree clusters.
  - HUD chrome: walnut-and-aged-brass plaques, crimson-amber accents for `SHOOT`, zero generic modern/flat "officeware" UI.

---

## 3. Controls & Anti-Cheat Ballistic Flick Input
Owned by `src/core/flick_input.js` (`FlickTracker`):
- **Context-Smart Touch on Large Maps:**
  - **Tap** an active-team soldier to select it.
  - **Quick Flick** starting on/near the selected soldier to `MOVE` or `SHOOT`.
  - **Drag** empty felt (or tap/drag the top-left **Minimap**) to pan the camera.
- **Anti-Line-Draw Safeguards:**
  - No aiming preview line or pullback slingshot.
  - `maxDurationMs: 280` — holding or dragging slowly auto-expires with a `FLICK — DON’T DRAG` cue.
  - `minDistancePx: 24`, `minSpeedPxPerSec: 360`, `minStraightness: 0.78` (chord / path length) — rejects curved scribbles and sluggish drags.
  - Launch speed is computed from the final `70ms` velocity window so quick wrist snaps feel crisp and responsive on mobile glass.

---

## 4. Turn-Based Tactical Combat Rules
Owned by `src/core/turn_rules.js`:
- **Alternating Turns:** Olive Green (`T1`) → Warm Sand Tan (`T1`) → Olive Green (`T2`) → …
- **Per-Unit Action Budget (Infantry):**
  - **1 `MOVE` flick** + **1 `SHOOT` flick** per unit per turn (order is free: move-then-shoot or shoot-then-move).
  - Visual action badges above each active soldier: walnut-and-brass tray with **olive arrow token (`MOVE`)** and **crimson-amber crosshair token (`SHOOT`)** (highlighted on the active mode, dimmed when spent), mirrored by matching icons + count/`✓` pips on the bottom `MOVE` | `SHOOT` bar.
  - Auto-switches mode to the unit's remaining action after each flick settles; auto-advances to the next actionable teammate or next turn once all actions are spent.
  - Manual **`END`** button in the top Turn Plaque lets players end a turn early without wasting moves/shots.
- **Action Modes & Feedback:**
  - **`MOVE`:** Launches the plastic war-disc across the felt (disc pop tween + felt dust puff + plastic clack collisions).
  - **`SHOOT`:** Soldier stays planted with recoil kick + muzzle flash + gunpowder smoke, firing a fast glowing brass shell in the flick direction/speed (1 HP damage + knockback on hit; 3 HP per infantryman).
- **Victory Condition:** Eliminate all opposing soldiers on the board.

---

## 5. Procedural Terrain & Biomes
Owned by `src/core/terrain_map.js` (`generateBattleMap(seed, biome)`):
- **Dynamic Generation:** Battlefields (`1500 × 2400`) are generated at battle start from a deterministic `(seed, biome)` pair in <5ms using modular Golden Style sprites + procedural river ribbons.
- **Fairness Guarantees:**
  - North & south spawn lanes are kept strictly clear of walls, rivers, and dense trees.
  - Non-overlap spacing checks prevent stacked props.
  - Every river map places 1–2 stone bridges aligned to the river curve.
- **Biomes:**
  1. **River Crossing (`river_crossing`):** Winding mid-board river, 1–2 stone bridges, flank hills, barricade walls, and tree clusters.
  2. **Highlands (`highlands`):** Multiple terraced contour hills, rocky choke walls, sparse forest, no river.
  3. **Forest Ambush (`forest_ambush`):** Dense flocked tree clusters, narrow creek with bridge, low stone cover.
  4. **Fortress (`fortress`):** Layered stone barricade lines, corner hills, light brush.
  5. **Plains (`plains`):** Fast open felt lanes with light tactical cover.

---

## 6. Altitude, Destructible Terrain & Brutal War Effects

- **Ballistic Altitude Drop (`src/core/terrain_map.js`):**
  - Every unit has standing height (`infantry = 1.0`); `initialAltitude = max(0, groundElevation) + unitHeight` (`1.0` on flat felt, `3.0` on a terraced hill crest).
  - **Altitude Drops Over Distance:** As a shell travels `0 → maxRange`, gravity pulls it down parabolically: `currentAltitude = initialAltitude * (1 - (traveled / maxRange)²)`.
  - **Short Wall Cutoff:** Ground infantry (`1.0`) shoot cleanly over a **short wall (`0.75`)** when close (`< ~50%` max range), but from a distance (`>= 50%` max range) the shell has dropped below `0.75` and slams into the wall.
  - **Altitude Range Bonus:** `+22%` max shot range per unit of ground elevation (`+44%` from a hill crest at `2.0`).
- **Impassable Rivers:** Units cannot wade into rivers — discs bounce cleanly off riverbanks with a water spray and must cross via intact **Stone Bridges** (shells still fly over water). Collapsing a bridge throws any unit on it back onto the nearest bank.
- **Destructible Terrain:** Walls, tree clusters, and stone bridges carry structural HP and show a compact brass-framed damage bar once hit; direct impacts, blast splash (`82px`), and high-speed rams chip HP until the terrain crumbles with a rubble/splinter explosion.
- **Brutal Shooting Feel:** Jagged white-hot/crimson muzzle blast cones, heavy black gunsmoke, incandescent tracers shedding smoke & embers, high-velocity shrapnel streaks, spiky detonation stars, **persistent charred scorch craters** burned onto the felt, camera flash + violent shake, `58–90ms` hitstop, and wave-shaped distorted cannon/detonation WebAudio SFX.
- **AI Simulated Flicks (`src/core/tactical_ai.js`):** The Tan AI simulates physical thumb flicks with range-scaled bell-curve angle & power variance (`simulateAiShootFlick`) and displays a quick flick swipe streak on the board so it plays like a fallible human opponent.

| Terrain | Height / Elevation | Health | Movement Physics | Shooting Physics |
|---|---|---|---|---|
| **Wool Felt** | `0.0` | — | `1.0×` baseline friction | Normal range & knockback |
| **Stone Bridge** | `0.15` | `8 HP` | `0.85×` fast crossing corridor over river (until collapsed) | Takes blast splash damage; collapses into impassable river at `0 HP` |
| **Short Stone Wall** | `0.75` | `6 HP` | Solid hard bounce (`0.72`); heavy rams chip HP | **Cleared by close ground shots (`alt > 0.75`)**; blocks distant shots after altitude drops |
| **Tall Stone Wall** | `1.65` | `8 HP` | Solid hard bounce (`0.72`) | **Blocks low shots (`1.0 < 1.65`)** with ricochet & `1` structural damage; high-ground shots (`3.0`) fire over |
| **Forest (Trees)** | `1.8` | `5 HP` | `2.6×` heavy drag; canopy fades to `55%` when occupied | Intercepts low shots (`1.75×` range burn, `1` HP damage/shot, `50%` target knockback); high-ground shots clear treetops |
| **Terraced Hill** | `0.6 → 2.0` | — | `2.15×` drag + outward flank slope (`220`); flat crest (`2.0`) | **High Ground:** `+44%` range from crest; hill ridges above `currentAltitude` block shots with turf blast |
| **River** | `-0.2` | — | **Impassable** — discs bounce off banks with water spray (use Stone Bridge) | Shells fly cleanly over water (`1.0×`) |

---

## 7. Roadmap & Next Milestones
- [x] `v0.1.0` — Project scaffold (Vite + React + Phaser 3 + Android WebView APK).
- [x] `v0.2.0` — Golden Style lock-in, top-down plastic soldiers, anti-line-draw `FlickTracker`.
- [x] `v0.3.x` — Large `1500×2400` battlefield, interactive minimap, 4 Golden Style terrain types, `MOVE` / `SHOOT` modes.
- [x] `v0.4.0` — True turn-based combat (1 move + 1 shoot per unit per turn, Turn Plaque, Victory overlay).
- [x] `v0.5.0` — Dynamic seeded procedural terrain + 5 biomes + Hill/Forest shooting modifiers.
- [x] `v0.6.x` — Tactical AI Opponent (`src/core/tactical_ai.js`) + `AI` / `2P` toggle + upgraded walnut-and-brass `MOVE` / `SHOOT` icon badges.
- [x] `v0.7.0` — Altitude & height physics (unit & terrain heights, altitude-scaled range, short walls cleared by ground infantry, tall walls/hills/trees blocking low shots), destructible terrain HP with rubble explosions, and fierce shooting VFX/SFX/hitstop/camera shake.
- [x] `v0.8.0` — Brutal war shooting effects (jagged muzzle cones, shrapnel streaks, scorch craters, screen flash, distorted SFX), parabolic shot altitude drop over distance, impassable rivers, and AI simulated physical flicks.
- [ ] **Next — Additional Plastic Unit Types:** Tank (heavy mass, high HP, armored ram/cannon), Artillery (long-range lobbed shell, slow move), Scout (fast slide, 2 moves).
- [ ] **Next — Grand Strategy World Map:** Vintage parchment Risk-style territory map with molded plastic armies; attacking a territory launches a seeded tactical flick battle matching that territory's biome and army count.
