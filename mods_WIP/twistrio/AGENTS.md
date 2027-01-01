# Twistrio (`mods_WIP/twistrio`)

## Top-Level Principles (Mandatory)

### 1. No "Officeware" (The Box-Count & Silhouette Test)
- **Never ship form/dashboard layouts reskinned as paper.** Stacking rectangular cards, horizontal status-bar strips (`Sensor Ready` + `ZERO`), right-aligned pill badges, disabled grey "Coming Soon" boxes, or generic app footers is **officeware**, even if you add masking tape or folder tabs.
- **Physical Toybox First:** The home screen must be **one cohesive physical toy on a craft mat** (e.g., a giant spinning brass-pinned paper wheel that physically turns as you tilt/twist the phone) with die-cut non-rectangular silhouettes — not a vertical list of boxes.
- **True Style #1 Papercraft Craft (Zero Black Outlines):** Study [style_1_papercraft.jpg](file:///home/chih/Workspace/git/games2/mods_WIP/twistrio/demo/art/style_1_papercraft.jpg) before drawing anything.
  - **NEVER** draw thick black comic/vector borders (`#25211e` strokes) around paper shapes — real cut construction paper has **no black outline**.
  - **NEVER** draw raw flat `Phaser.Graphics` primitives for hero art — bake crisp **2x-DPR Canvas2D textures** via `createPaperTexture()` in `src/core/paper_kit.js`.
  - **Palette discipline:** Stick strictly to `PAPER_PALETTE` (warm cream cardstock `#f2ebd9`, kraft cardboard `#c39b6d`, matte teal `#55a59f`/`#428c86`, coral `#dc5747`, mustard `#e9ba4b`, peach `#e29969`, dark warm ink `#3a2a1d`, metallic brass `#d9aa42`/`#fff2b2`).
  - **Depth & material:** Separate every layer with **matte fibrous paper grain (`applyPaperGrain`) + soft directional drop shadows (`shadowColor: rgba(48,32,16,0.22–0.32)`, `shadowBlur: 6–14`, `shadowOffsetY: 3–8`) + subtle 1px top-left paper-thickness highlight**.
  - **Signature motifs:** Corrugated flute cardboard inner edges, arched folded coral paper ribbons, layered rolling teal paper hills with grass tufts, and **3D radial-gradient metallic brass split-pin brads** (`drawBrassBradCtx` / `createBrassPinSprite`) at every rotating pivot.
  - **Visual gate:** Before shipping any new microgame or UI screen, capture a real Moto G Play 2024 screenshot and compare it side-by-side against [style_1_papercraft.jpg](file:///home/chih/Workspace/git/games2/mods_WIP/twistrio/demo/art/style_1_papercraft.jpg).

### 2. No Duplication (One Source of Truth)
- Never duplicate state, timers, lifecycle teardown, palettes, math helpers, or UI blocks across modules:
  - `RunController` owns run state, lives, tempo, score, and deck shuffling.
  - `SensorInput` owns gyro/accel normalization, `wrapDeltaDeg`, adaptive smoothing (`step(dt)`), recentering, and ratchet haptic ticks.
  - `MicrogameRunnerScene` owns microgame lifecycle, `_finalize()`, and ratchet teardown on shutdown.
  - `PaperKit` owns `PAPER_PALETTE` and high-craft Canvas2D papercraft texture generators (corrugated flute backdrop, folded ribbon banner, layered paper shapes, brass brads, rolling hills, fuse timer).
  - `PackRegistry` owns pack discovery and DLC unlock checks (`EntitlementStore`).
  - `package.json` / `VERSION` owns the app version string (injected at build time via Vite `define`).

## Platform & Controls
- **Android-Only Controls:** No PC keyboard/mouse-wheel gameplay fallbacks. All gameplay reads exclusively from `SensorInput` (native Android `TwistrioNative` bridge or mobile Web `DeviceOrientation`/`DeviceMotion`).
- **Keep Game Root Clean:** Do not place `index.html` at the project root; Vite web entry lives under `src/web/index.html`.
