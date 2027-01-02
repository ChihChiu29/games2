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
- **0.5.0** — Dynamic seeded procedural terrain generator (`generateBattleMap(seed, biome)`) with 5 Golden Style biomes (`River Crossing`, `Highlands`, `Forest Ambush`, `Stone Fortress`, `Open Plains`) rerolled on `↻` / `NEW BATTLE`, Hill high-ground (`+25%` shot range) & uphill range burn, Forest soft cover (`1.8×` shell range burn + `50%` knockback reduction), and live design doc at `docs/GAME_DESIGN.md`.
- **0.4.0** — True turn-based combat (`src/core/turn_rules.js`): alternating Green/Tan turns, 1 `MOVE` + 1 `SHOOT` per unit per turn with readiness dots above each active soldier, auto-mode switch & auto-turn advance, top-center brass Turn Plaque with `END` button, turn transition banner, and Victory overlay.
- **0.3.1** — Seamless wool-felt scaling (removed tile seam), responsive mobile camera zoom (~860 world units visible width) with accurate `worldView` minimap frame, and cleared north/south tree clusters from center spawn lanes.
- **0.3.0** — Large scrollable `1500x2400` tactical battlefield, interactive walnut-and-brass minimap, Golden Style terrain miniatures (Stone Walls, Terraced Hills, River + Stone Bridge, Tree Clusters) with movement/bounce/cover effects, unit selection, and `MOVE` / `SHOOT` flick modes with distinct recoil/muzzle/ballistic-shell animations.
- **0.2.0** — Golden Style (Vintage Board-Game Miniatures) locked in (`docs/art/golden_style.jpg`), top-down Olive Green & Warm Sand Tan plastic soldier war-discs + walnut-and-felt tray, ballistic anti-line-draw `FlickTracker`, circular disc physics & collisions, synthesized tabletop SFX + haptics.
- **0.1.0** — Initial project scaffold (Vite + React + Phaser 3 + Visual Layout Editor + Android WebView APK pipeline). Art direction TBD.
