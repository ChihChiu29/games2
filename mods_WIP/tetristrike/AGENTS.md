# TetriStriKe (TSk) — Project Instructions

Follow root [`AGENTS.md`](../../AGENTS.md) and [`instructions/game_design.md`](../../instructions/game_design.md) alongside these project-specific rules. Design and roadmap live in [`docs/game_design.md`](docs/game_design.md) and [`docs/implementation_plan.md`](docs/implementation_plan.md).

## 1. No Officeware UI (Diegetic LCD Craft Only)
- **Craft a handheld LCD game, never a web app.** Never ship plain generic rectangular boxes, default system UI fonts, raw OS emojis, standard HTML progress bars, or SaaS-style modals/badges/tags.
- **Signature LCD motif everywhere:** HUD meters (Core HP, Energy, XP, Boss HP), 3-choice level-up cards, pause overlays, and touch controls must use authentic segmented LCD bars, pixel-bevel frames, notched cartridge silhouettes, and crisp custom iconography drawn on the LCD aesthetic.
- **Fewer words, more visual signal:** Communicate HP tiers (Green → Purple), shooter vectors (red frame + barrel notch + Capture aim rays), immunity (heavy corner brackets), and energy directly on the playfield. Keep labels to 1–3 words or icons.
- **Collision-free layout:** Primary controls and active HUD must never overlap, clip, or shift unexpectedly across mobile portrait (9:16) and desktop landscape viewports.

## 2. No Duplication (One Source of Truth, One Writer)
- **One owner per concern:**
  - `src/sim/` is the sole owner of game state, physics, collision math, XP/progression, and boss execution (zero DOM/Canvas imports).
  - `src/data/` is the sole source of truth for shapes, weapons, upgrades, and boss blueprints/patterns (procedural and hand-crafted bosses must compile to the same `BossBlueprint` contract).
  - `src/input/` is the sole owner of touch + keyboard input state.
  - `src/render/` reads state snapshots only—never mutates simulation state or duplicates gameplay math.
- **Same math for preview and execution:** Aim-line telegraphs, Construction Zone bounds, rotation previews, and HUD numbers must call the exact same simulation helpers used during execution—never maintain a second copy of the formula.
- **Delete, never leave parallel paths:** When refactoring or unifying any system, state flag, timer, or helper, delete the old implementation in the same change. No duplicated code, no shadow caches, and no band-aid delays/flags.

## 3. Verification & Build Discipline
- Keep `src/sim/` testable headlessly via Node.js (`tests/sim_tests.mjs`) on every milestone.
- Bump `VERSION` and update `README.md` on every release build; verify Android `.apk` (`zipalign -c 4`, `apksigner verify --verbose`, custom launcher icons) and run independent QA before calling a milestone done.
