# TetriStriKe (TSk)

An LCD-styled vertical bullet-hell roguelike where you build your ship live in combat—rotating incoming Tetris-block enemies to aim their guns upward and welding them onto your core.

## Controls
- **PC:** `WASD` / Arrow Keys to move · `J` / `E` to Rotate (90° CW) · Hold `K` / `Space` to Capture · `L` / `Q` for Active Skill · `P` / `Esc` to Pause
- **Mobile:** Left touch drag/stick to move · 3 right-hand buttons (`ROT`, `CAP`, `SKL`)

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
- **0.1.2** — Added LAN dev server (`script/start_dev.sh`, port `47291`), latched discrete `ROT`/`SKL` taps so sub-frame mobile taps never drop, and short-circuited `stepWorld` when a rotation clash destroys the Core.
- **0.1.1** — Phase 1 QA fixes: collision-free mobile portrait button layout, top-right LCD Pause button, deferred same-tick multi-bullet flood-fill splitting, movement overlap mutual HP clash, disconnected overhang wreck splitting, rotation `immune` guard, and inline LCD SVG favicon.
- **0.1.0** — Phase 1: Core LCD grid simulation, Player Core, tetromino enemy spawner, Construction Zone, Rotate (90° CW + wall kick + enemy merge + mutual HP clash), Touch-to-Capture with overhang shearing, connected-component wreck splitting, adjacent-tile suppression + U-shape self-shooting, and LCD Canvas renderer.
