# TetriStriKe (TSk) — Phased Implementation Plan

## 1. Target Platforms & Tech Stack

### Goal: Android-First + Free PC Build
- **Core Engine & Renderer:** **HTML5 Canvas 2D + Vanilla ES Modules (JavaScript)** (zero heavy runtime bloat, 60fps on mid-range Android devices, instant iteration).
- **Android Delivery (Primary):** Thin, single-Activity **Android WebView APK** shell built with the local Android SDK (`/home/chih/Android/Sdk` via `aapt2`, `javac`, `d8`, `zipalign`, `apksigner`—no slow Gradle overhead), with:
  - Immersive fullscreen portrait lock, custom `ic_launcher` / `ic_launcher_round` mipmap icons, hardware-accelerated Canvas, multi-touch virtual controls, and `singleTask` lifecycle guard.
- **PC Delivery (Almost Free):** The exact same `src/` web bundle runs directly in any desktop browser (or packaged in a lightweight `release/` `.zip`) with automatic `WASD` + `J/K/L` keyboard controls and responsive landscape bezel framing.

### Architecture Principles (Strict Ownership)
- **Pure Simulation vs. Presentation Split:**
  - `src/sim/` contains 100% deterministic game state, grid math, flood-fill splitting, rotation collision resolution, AI, weapons, XP, and boss logic—**zero DOM/Canvas imports**. Runs headlessly in Node.js for fast automated unit & soak tests.
  - `src/render/` renders the LCD grid, tile HP colors, aim-line telegraphs, floating damage texts, and diegetic HUD purely from a read-only state snapshot.
  - `src/input/` owns unified touch (multi-touch left stick + 3 right buttons) and keyboard input, emitting clean intent flags (`moveX, moveY, rotatePressed, captureHeld, skillPressed`).
  - `src/audio/` owns procedural Web Audio LCD SFX (toggleable mute, unlocked on first user gesture).
  - `src/data/` holds data-driven definitions for polyomino shapes, weapon archetypes, upgrades, active skills, waves, and boss templates.

### Planned Directory Layout
```text
mods_WIP/tetristrike/
├── VERSION
├── README.md
├── build.sh                     # Builds PC web bundle + signed Android APK into release/
├── docs/
│   ├── game_idea.md
│   ├── game_design.md
│   └── implementation_plan.md
├── src/
│   ├── index.html
│   ├── main.js                  # Game loop, fixed-timestep accumulator, input -> sim -> render
│   ├── data/
│   │   ├── shapes.js            # Tetrominoes & compound polyominoes
│   │   ├── weapons.js           # Autocannon, Scattershot, Railgun, Missile, Plasma
│   │   ├── upgrades.js          # Passives & Active Skills
│   │   └── bosses/
│   │       ├── patterns.js      # Composable bullet-hell primitives (Fan, Spiral, RailSweep...)
│   │       └── handcrafted.js   # Declarative ASCII-grid hand-crafted boss blueprints
│   ├── sim/
│   │   ├── world.js             # Single owner of simulation state & tick order
│   │   ├── grid.js              # Polyomino rotation, bounds kick, adjacency & flood-fill split
│   │   ├── capture.js           # Construction Zone, touch-to-capture, overhang shearing
│   │   ├── combat.js            # Projectiles, hit detection, self-shooting, floating dmg events
│   │   ├── ai.js                # Enemy wave spawner, arcade movement, enemy-enemy merging
│   │   ├── boss_gen.js          # Procedural BossBlueprint generator (archetypes, bridges, mounts)
│   │   ├── boss_runner.js       # Runs any BossBlueprint (procedural or hand-crafted) + phases
│   │   └── progression.js       # Energy gauge, universal-damage XP, level-up draft, skills
│   ├── render/
│   │   ├── lcd_renderer.js      # LCD matrix, HP color ramp, shooter notches, aim telegraphs
│   │   └── hud_renderer.js      # Diegetic LCD bezel HUD, 3-choice level-up cards, touch pads
│   ├── input/
│   │   └── input_manager.js     # Multi-touch mobile + PC keyboard unified controller
│   └── audio/
│       └── sfx.js               # Procedural Web Audio chiptune/LCD sound effects
├── android/                     # Thin WebView APK wrapper (Manifest, MainActivity.java, icons)
├── tests/
│   └── sim_tests.mjs            # Headless Node.js deterministic test suite
└── release/                     # Final versioned .apk and PC .zip outputs only
```

---

## 2. Phased Delivery Roadmap

### Phase 1 — Core Grid Engine & Playable Prototype (PC Browser)
**Goal:** Prove the core fun—moving, shooting, rotating enemies, welding them on, and splitting them into wrecks.
- Implement fixed-timestep simulation (`60 Hz`) and `28 × 44` LCD grid renderer.
- Implement Player 1×1 Core (WASD movement, auto-cannon, HP, Game Over).
- Implement tetromino enemy spawning, downward-hemisphere shooter angle generation (respecting open-direction cones), and basic arcade movement.
- Implement **Construction Zone** (radius 3), **Rotate** (90° CW + wall kick + enemy-enemy merge/HP-reinforce + enemy-player mutual HP clash), and **Capture** (touch-to-weld + overhang shearing).
- Implement **Connected-Component Splitting** (4-way flood fill → active sub-enemies vs. drifting/bouncing wrecks) and **Adjacent-Tile Suppression** (while allowing U-shape self-shooting).
- **Verification Gate:** Headless Node test suite (`tests/sim_tests.mjs`) verifying rotation math, HP clash, enemy merging, flood-fill splitting, and overhang shearing + manual playtest in browser.

### Phase 2 — Weapons, Energy, XP & Roguelike Level-Up Loop
**Goal:** Full roguelike progression and combat variety.
- Implement all 5 weapon archetypes (`Autocannon`, `Scattershot`, `Railgun` with telegraph line, `Seeker Missile`, `Plasma Orb`) + floating LCD damage numbers.
- Implement shared **Energy Gauge** (Rotate burst, Capture drain, Skill burst, recovery delay).
- Implement **Universal Damage XP** (including self-inflicted U-shape damage!) and escalating level curve.
- Implement **3-Choice Pause Level-Up Draft** with full Passive pool (Core-Outward Regen, Construction Range +1, Chrono-Construct slow-mo, Energy Regen/Max, Core Synergy, Reinforced Weld, Wreck Magnet, Damage+) and **Active Skills** (Skyward Lock, Weapon Overdrive, Shrapnel Purge, Pulse Brake).
- **Verification Gate:** Headless simulation tests for XP farming, regen priority order (Core never heals), skill replacement, and energy clamping + browser playtest verifying smooth 3-choice drafting.

### Phase 3 — Elites, Modular Bosses & Stage Loop
**Goal:** Complete end-to-end roguelike run with memorable, easily extensible boss fights.
- Implement **Elite** formations with rotation/capture immunity (and immunity removal on severed limbs).
- Implement the unified **`BossBlueprint` runner** (`boss_runner.js`) and composable **Bullet-Hell Pattern Primitives** (`data/bosses/patterns.js`: `FanVolley`, `SpiralStream`, `RailSweep`, `AimedBurst`, `MissileSalvo`) with dynamic degradation when turrets are severed.
- Implement **Procedural Boss Generator** (`boss_gen.js`: mirrored hull growth, intentional 1–2 tile structural bridges, core protection, armor tiering, and pattern assignment) alongside **Hand-Crafted ASCII Boss Templates** (`data/bosses/handcrafted.js`).
- Verify **Boss Limb Harvesting**—breaking a boss bridge detaches the wing, strips immunity, and converts boss turrets into harvestable high-tier player turrets.
- Add wave director, boss warning telegraph, stage scaling, and victory/restart loop.
- **Verification Gate:** Automated tests verifying procedural & hand-crafted blueprint compilation, dynamic pattern degradation on limb loss, boss limb harvesting, and multi-stage progression.

### Phase 4 — LCD Polish, Mobile Touch Controls & Audio
**Goal:** Make it feel like a crisp, tactile handheld game on both Android and PC.
- Polish LCD visuals: unlit dot-matrix grid, Green→Purple HP color ramp, shooter red borders + directional barrel ticks, Capture aim-vector previews, hit flashes, screen shake, and LCD ghosting trails.
- Implement multi-touch mobile controls (left thumbstick/drag + 3 ergonomic right-hand buttons with active press states and energy-depletion feedback) with zero UI overlap across aspect ratios.
- Add procedural Web Audio LCD SFX + title screen + concise in-world HUD.
- **Verification Gate:** Responsive viewport audit (9:16 portrait mobile + 16:9 desktop), verifying zero clipped/overlapping HUD elements and crisp 60fps performance.

### Phase 5 — Android APK Packaging, PC Bundle & Independent QA
**Goal:** Ship verified, installable Android `.apk` and PC `.zip` artifacts.
- Build thin Android WebView APK shell (`android/`) with custom generated launcher icons (`mipmap-mdpi` through `mipmap-xxxhdpi`), `singleTask` launch mode, and `build.sh` packaging pipeline.
- Verify APK with `zipalign -c 4` and `apksigner verify --verbose`.
- Package matching PC `.zip` bundle in `release/`.
- Run **Independent QA subagent** pass (headless browser / Playwright / `xvfb-run` screenshots, controls, edge cases, Director audit) → fix all findings, bump `VERSION`, and re-verify until **0 issues**.

---

## 3. Risks & Mitigations

| Risk | Mitigation |
| :--- | :--- |
| **Multi-touch conflict on mobile** (moving while holding Capture and tapping Rotate) | Track touch `identifier` per control region (`leftZone` vs. each right button) independently in `input_manager.js`. |
| **Rotation causing infinite overlap chains** | Resolve rotation collisions in a single deterministic pass per tick (Wall Kick → Enemy Merge → Player Clash → Flood-Fill Split). |
| **Performance drop during dense bullet hell on Android WebView** | Object-pool projectiles and floating damage texts; pre-render static unlit LCD grid background to an offscreen `<canvas>`. |
| **Unreadable Chaos during Capture** | Chrono-Construct slow-mo + crisp red shooter borders + aim-line previews inside the Construction Zone keep docking readable. |
