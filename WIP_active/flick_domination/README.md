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
- **0.8.0** — Brutal war shooting effects (jagged white-hot muzzle blast cones, high-velocity shrapnel streaks, spiky detonation stars, persistent charred scorch craters on the felt, screen flash, `58–90ms` hitstop, violent camera shake, and wave-shaped distorted cannon/detonation SFX), parabolic shot altitude drop over distance (`alt(p) = initAlt * (1 - p²)` — ground infantry shoot over close short walls, while distant shots drop and hit short walls), impassable rivers (units bounce off banks and must cross via intact stone bridges), and AI simulated physical flicks with range-scaled Gaussian angle/power variance and visible flick swipe trails.
- **0.7.0** — Altitude & height physics (unit height `1.0`, terrain heights/elevations, `+22%` range per elevation unit / `+44%` on hill crest, short walls `0.75` cleared by ground infantry shots, tall walls `1.65` / trees `1.8` / hill ridges `2.0` blocking low shots unless fired from high ground), destructible terrain HP (short walls `6`, tall walls `8`, trees `5`, bridges `8`) with damage bars & breach explosions, and fierce shooting juice (camera shake, `40–55ms` hitstop, directional muzzle blast, blazing tracers, brass casing ejection, and booming low-end SFX).
- **0.6.1** — Upgraded MOVE & SHOOT action indicators: legible walnut-and-brass arrow (MOVE) + crosshair (SHOOT) icon badges above every active soldier (highlighting the selected mode and dimming spent actions) plus matching icons and remaining count/`✓` pips in the bottom `MOVE` | `SHOOT` bar so free-order actions read at a glance.
- **0.6.0** — Tactical AI opponent (`src/core/tactical_ai.js`) for the Warm Sand Tan squad: evaluates clear-shot line of sight (avoiding walls & friendly fire), prioritizes KOs, seeks high-ground hill crests, routes across stone bridges, and adds natural tabletop flick variance; includes brass `AI` / `2P` toggle button.
- **0.5.0** — Dynamic seeded procedural terrain generator (`generateBattleMap(seed, biome)`) with 5 Golden Style biomes (`River Crossing`, `Highlands`, `Forest Ambush`, `Stone Fortress`, `Open Plains`) rerolled on `↻` / `NEW BATTLE`, Hill high-ground (`+25%` shot range) & uphill range burn, Forest soft cover (`1.8×` shell range burn + `50%` knockback reduction), and live design doc at `docs/GAME_DESIGN.md`.
- **0.4.0** — True turn-based combat (`src/core/turn_rules.js`): alternating Green/Tan turns, 1 `MOVE` + 1 `SHOOT` per unit per turn with readiness dots above each active soldier, auto-mode switch & auto-turn advance, top-center brass Turn Plaque with `END` button, turn transition banner, and Victory overlay.
- **0.3.1** — Seamless wool-felt scaling (removed tile seam), responsive mobile camera zoom (~860 world units visible width) with accurate `worldView` minimap frame, and cleared north/south tree clusters from center spawn lanes.
- **0.3.0** — Large scrollable `1500x2400` tactical battlefield, interactive walnut-and-brass minimap, Golden Style terrain miniatures (Stone Walls, Terraced Hills, River + Stone Bridge, Tree Clusters) with movement/bounce/cover effects, unit selection, and `MOVE` / `SHOOT` flick modes with distinct recoil/muzzle/ballistic-shell animations.
- **0.2.0** — Golden Style (Vintage Board-Game Miniatures) locked in (`docs/art/golden_style.jpg`), top-down Olive Green & Warm Sand Tan plastic soldier war-discs + walnut-and-felt tray, ballistic anti-line-draw `FlickTracker`, circular disc physics & collisions, synthesized tabletop SFX + haptics.
- **0.1.0** — Initial project scaffold (Vite + React + Phaser 3 + Visual Layout Editor + Android WebView APK pipeline). Art direction TBD.
