# Flick Domination

Grand strategy conquest (Risk-style territory control) combined with turn-based tactical battles powered by flick physics.

## Stack
- **Web / UI:** React 18 + Vite 5 (`src/web/index.html`)
- **Tactical Battle Engine:** Phaser 3 (`src/runtime/phaser_host.js`)
- **Visual Layout Editor:** `portlibs/react-layout-editor` (`src/config/layout.json`, toggle via `?edit=1` or `Alt+E`)
- **Android Packaging:** Thin WebView shell (`src/android/`, built via `./build.sh` into `release/flick_domination_v<VERSION>.apk`)

## Commands
- Start LAN dev server: `./script/start_dev.sh` (port `48219`)
- Run unit tests: `npm test`
- Build web bundle: `npm run build`
- Build signed Android APK: `./build.sh`

## Changelog
- **0.2.0** — Golden Style (Vintage Board-Game Miniatures) locked in (`docs/art/golden_style.jpg`), top-down Olive Green & Warm Sand Tan plastic soldier war-discs + walnut-and-felt tray, ballistic anti-line-draw `FlickTracker`, circular disc physics & collisions, synthesized tabletop SFX + haptics.
- **0.1.0** — Initial project scaffold (Vite + React + Phaser 3 + Visual Layout Editor + Android WebView APK pipeline). Art direction TBD.
