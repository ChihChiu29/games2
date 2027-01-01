# TetriStriKe (TSk)

An LCD-styled vertical bullet-hell roguelike where you build your ship live in combat—rotating incoming Tetris-block enemies to aim their guns upward and welding them onto your core.

## Controls
- **PC:** `WASD` / Arrow Keys to move · `Space` / `J` / `E` to Rotate magnetized pieces (90° CW) · `K` / `L` / `Q` for Active Skill · `M` Mute SFX · `P` / `Esc` Pause
- **Mobile:** Left touch drag/stick to move · 2 right-hand retro buttons (`ROT`, `SKL`)
- **Magnetic Construction Zone:** Any non-immune enemy entering your zone stops shooting, gets magnetically pulled toward your Core, and welds on contact with all captured turrets automatically aiming outward!

## Docs
- [Game Design Document](docs/game_design.md)
- [Implementation Plan](docs/implementation_plan.md)
- [Original Concept Notes](docs/game_idea.md)

## Running Locally (PC Browser & Mobile LAN)
```bash
./script/start_dev.sh
# Default port 47291 (LAN-accessible on 0.0.0.0); override with: ./script/start_dev.sh 48123
```

## Running Headless Simulation Tests
```bash
node tests/sim_tests.mjs
```

## Changelog
- **0.4.0** — Core feel overhaul: captured turrets automatically re-aim outward away from Core (rotation is now purely for Tetris shape fitting); Construction Zone magnetically pulls non-immune enemies/wrecks toward Core with dotted LCD tractor beams and jams their guns whenever any tile enters the zone; added nostalgic 1-bit retro WebAudio chiptune SFX (`src/audio/sfx.js`, `M` to mute).
- **0.3.0** — Authentic retro Tetris Brick-Game LCD aesthetic (sage-olive LCD glass, full unlit Brick-Game matrix, double-framed dark ink bricks + 残影), maximized desktop web screen with integrated single LCD side panel (removed duplicate key reminders & desktop touch buttons), slower early-wave pacing, dropped energy gauge in favor of Skill Cooldown, and dropped capture key so any orthogonal touch inside the Construction Zone welds automatically.
- **0.2.0** — True discrete LCD display: all entities & diagonal bullets step strictly on integer LCD grid cells with 14 Hz LCD refresh and 残影 (liquid-crystal ghosting trails); fixed capture-escape bug (Capture now runs before overlap clash and BFS-verifies Core connectivity before welding).
- **0.1.2** — Added LAN dev server (`script/start_dev.sh`, port `47291`), latched discrete `ROT`/`SKL` taps so sub-frame mobile taps never drop, and short-circuited `stepWorld` when a rotation clash destroys the Core.
- **0.1.1** — Phase 1 QA fixes: collision-free mobile portrait button layout, top-right LCD Pause button, deferred same-tick multi-bullet flood-fill splitting, movement overlap mutual HP clash, disconnected overhang wreck splitting, rotation `immune` guard, and inline LCD SVG favicon.
- **0.1.0** — Phase 1: Core LCD grid simulation, Player Core, tetromino enemy spawner, Construction Zone, Rotate (90° CW + wall kick + enemy merge + mutual HP clash), Touch-to-Capture with overhang shearing, connected-component wreck splitting, adjacent-tile suppression + U-shape self-shooting, and LCD Canvas renderer.
