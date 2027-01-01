# Twistrio

An original Android-first **Tactile Papercraft / Split-Pin Toybox** gyroscopic microgame anthology built with **React + Vite + Phaser 3**.

## Quick Start (LAN Dev Server for Android)
```bash
./script/start_dev.sh
```
Serves on `0.0.0.0:43827` over auto-generated local **HTTPS** (required by Android Chrome for `DeviceOrientation` / `DeviceMotion` sensors) with `Cache-Control: no-store` edit-and-refresh HMR.

## Verification & APK Build
```bash
npm test
./build.sh
```
Outputs signed, zipaligned Android APK to `release/twistrio_v<VERSION>.apk`.

## Changelog
- **v0.1.4** — Extracted reusable Style #1 papercraft & microgame building blocks for scaling up future microgames:
  - `paper_kit.js`: Added `PAPER_SHADOWS`, `withPaperShadow`, `drawPaperCutout`, `createPaperPlankTexture`, `createPivotedPaperSprite`, `drawRadialProgressArc`, and `spawnPaperConfetti`.
  - `microgame_helpers.js`: Added headless, unit-tested `createHoldZone` and `createTiltTrack` mechanic controllers.
  - `phaser_host.js`: Exposed shared `sdk.juice` (`pop`, `confetti`, `shake`).
  - `App.jsx` & microgames: Moved home medallion icons to data-driven `iconShapes` on each microgame module; refactored `Don't Wake!` and `Crack It!` onto the shared primitives.
- **v0.1.3** — Complete visual & sensor overhaul to match Style #1 (`demo/art/style_1_papercraft.jpg`):
  - **Boxless Home Screen:** Deleted all stacked officeware cards/status bars; replaced with one giant 60fps spinning tri-color papercraft gear wheel, arched folded coral ribbon, brass `PLAY` medallion, and die-cut toy medallions over Phaser's rolling teal paper hills.
  - **True Style #1 Papercraft Rendering:** Upgraded `PaperKit`, `Don't Wake!`, and `Crack It!` to 2x-DPR Canvas2D matte paper textures with organic fiber grain, soft directional `shadowBlur`, corrugated flute cardboard inner edges, arched folded ribbon banner, layered sleeping calico cat, and 3D metallic brass brads (zero black comic outlines).
  - **Silky-Smooth Moto G Sensors:** Added native 1-pole gravity LPF (`alpha=0.16`) + haptic-rumble suppression in `MainActivity.java` and frame-rate-independent `SensorInput.step(dt)` exponential smoothing; removed artificial seesaw wobble in `Don't Wake!` and tuned `Crack It!` hold to `0.25s`.
  - **Clean Root:** Removed `docs/art_concepts/index.html` and moved Vite's entry into `src/web/index.html`.
- **v0.1.2** — Enforced Top-Level Principles (`No Officeware` & `No Duplication`) in `AGENTS.md` and across the app: replaced SaaS-style Pack Shelf cards with a physical brass-pinned Twist Wheel, die-cut tabbed cardboard toybox folders, masking-tape strips, rubber stamps, and perforated paper ticket stubs; eliminated duplicated completion/timeout logic in `MicrogameRunnerScene`, shared `wrapDeltaDeg` between `SensorInput` and `crack_it`, injected version from `package.json`, and extracted shared `preparePlay` / `PaperLivesRow` helpers.
- **v0.1.1** — Added thin native Android WebView APK (`src/android/`, `build.sh`) with `TwistrioNative` accelerometer+gyro/geomag sensor bridge, haptic ticks, and Tactile Papercraft launcher icons (`ic_launcher` + `ic_launcher_round`). Fixed QA issues: reset ratchet haptics on early microgame exit (`×`), lowered microgame prompt banner to clear top-right `◎` button, and paused Pack Shelf gauge polling during active gameplay.
- **v0.1.0** — Phase 1 shell app: React papercraft shell UI, persistent Phaser 3 runtime, `SensorInput` (Android native bridge + mobile Web Gyro/Accel + ratchet haptics), `PaperKit` procedural papercraft renderer, `PackRegistry`, `RunController`, and 2 playable twist microgames (`DON'T WAKE!`, `CRACK IT!`).
