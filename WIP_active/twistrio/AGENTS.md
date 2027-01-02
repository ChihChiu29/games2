# Cato & Fatty (`mods_WIP/twistrio`)

## 1. Visual Craft & No "Officeware"
- **Toybox, Not Dashboard:** No stacked rectangular cards, status bars, pill badges, or generic form layouts. Every screen is a cohesive physical craft-mat toy with die-cut silhouettes and brass split-pin pivots.
- **Minimal On-Screen Text:** Keep text to the absolute minimum — never add redundant subtitles, filler captions, or explanatory blurbs under self-explanatory icons/buttons (e.g., `STORY` and `CONFIG` need no sub-labels). Let silhouettes, icons, and 1–2 word labels speak.
- **100% Style #1 Papercraft ([style_1_papercraft.jpg](file:///home/chih/Workspace/git/games2/mods_WIP/twistrio/demo/art/style_1_papercraft.jpg)):**
  - **Zero black outlines** and **zero code-drawn props** (no `createPaperTexture()`, Canvas2D shapes, `Phaser.Graphics`, SVG, or Python geometry for characters, props, items, or gesture icons). Reserve Canvas2D / `Phaser.Graphics` strictly for dynamic runtime VFX/chrome (liquid streams, cut guides, sunbeams, progress arcs, backdrop, brass pins).
  - **Generate bespoke layered PNGs** with rich construction-paper detail (fibrous layers, stitching, scallops, soft internal depth — never bare geometric outlines) on solid chroma-key (`#2B5B84` warm/kraft; `#9B2B5B` teal/mint). Audit alpha on split kraft (`#c39b6d`) / charcoal (`#2b221d`) before wiring.
  - **Palette:** Stick to `PAPER_PALETTE` (cream `#f2ebd9`, kraft `#c39b6d`, teal `#55a59f`/`#428c86`, coral `#dc5747`, mustard `#e9ba4b`, peach `#e29969`, warm ink `#3a2a1d`, brass `#d9aa42`).
  - **Visual Gate:** Verify new screens/microgames on a real Moto G Play 2024 screenshot against `style_1_papercraft.jpg`.

## 2. One Source of Truth (No Duplication)
- `RunController` — run state, lives, `level` (+1 every 4 rounds), score, deck shuffle.
- `SensorInput` — gyro/accel normalization, smoothing, recentering, ratchet haptics.
- `MicrogameRunnerScene` — microgame lifecycle, `_finalize()`, teardown.
- `PaperKit` — `PAPER_PALETTE` and runtime papercraft chrome/VFX helpers.
- `PackRegistry` / `EntitlementStore` — pack discovery and unlocks.
- `VERSION` / `package.json` — single app version source (Vite `define`).

## 3. Microgame Rules
- **Immediate Action:** Open in an urgent/unstable state — staying still must never win.
- **Simple Game-State Win Conditions:** Win/lose must be a direct check on **game-world objects/state** (e.g., tea level at timeout, targets cleared, object position) — **never** coupled to raw phone/input state (tilt angle, `!pouring`, pointer-up) or arbitrary magic hold delays. If the runner lacks a needed lifecycle hook (e.g., `evaluateTimeout()`), extend `MicrogameRunnerScene` instead of working around it inside a microgame.
- **Randomized Setups:** Randomize initial tilt, positions, weights, or layouts within solvable bounds — never scripted.
- **Per-Game Difficulty:** Implement `getDifficulty(level)` (Level 1–2 → `tier: 1`, 3–5 → `tier: 2`, 6+ → `tier: 3`). No blind global speed multipliers.
- **On-Success Micro-Animation:** Always play a brief celebratory animation on win (`onOutcome(true)` before `CLEAR!`).

## 4. Platform
- **Android-Only Controls:** Read exclusively from `SensorInput` (no PC keyboard/mouse-wheel fallbacks).
- **Clean Root:** Keep web entry at `src/web/index.html` (never at project root).
- **Always Deploy to Moto G:** On every change, always run `./build.sh`, install `release/twistrio_v<VERSION>.apk` via `/home/chih/Android/Sdk/platform-tools/adb install -r`, and restart `com.twistrio.app/.MainActivity` on the connected Moto G device before reporting done.
- **Act First on Clear Defects:** When the user points out an obvious visual/UX issue or asks a rhetorical check ("X isn't papercraft, is it?"), fix it directly and deploy — never stall to ask "want me to go ahead?". Only ask when there is a genuine design fork.
