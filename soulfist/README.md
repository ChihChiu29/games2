# SOUL FIST — 1990 Game Boy *Double Dragon* × Soulslike

A 2.5D belt-scrolling beat-'em-up × Soulslike rendered in the exact **1990 Game Boy *Double Dragon* 4-shade mint-teal palette** (`#071820`, `#336856`, `#88C170`, `#E1F8D0`), with procedural 8×8/16×16 tile maps, two attack buttons (`J` Punch + `I` Kick), 6 combo-triggered farmable Skill Slots, Block & Parry, BotW-style breakable 10-weapon bag, Soul Shrines (Bonfires), Boss-safe death rules, and farmable Elites & Boss Rematches.

## Controls (`WASD + IJKL`)
- **`WASD`** (or Arrows): 2.5D Movement
- **`J`**: Punch / Weapon Swing / Grab-Knee-Throw / Interact with Shrine or Drop
- **`I`**: Kick / Heavy Sweep / Flying Jump Kick
- **`K`**: Jump
- **`L`**: Block / Tap-to-Parry (0 dmg, 0 durability loss, heavy enemy Stun/Poise break!)
- **`Q` / `E`** (or `U` / `O`): Cycle 10-slot BotW Weapon Bag
- **6 Farmable Combo Skill Slots (Zero Quick-Use Key!):**
  - Punch-branch: `←→ + J`, `↓↑ + J`, `↓→ + J`
  - Kick-branch: `←→ + I`, `↓↑ + I`, `↓→ + I`

## Build
```bash
./build.sh         # Builds DOSBox-Pure release/soulfist_<VERSION>.zip + native Linux SDL2
./build.sh dos     # Builds iPad/DOSBox-Pure .zip only
./build.sh linux   # Builds native Linux SDL2 test binary (build_tmp/soulfist_linux)
```

## Changelog
- **v0.2:** Task 1 [S0] fixes — made `ST_KICK2` reachable via `kick_step` combo tracking, removed infinite `dur == 1` weapon-block exploit (weapons now break on final blocked hit), implemented player Poise passive regeneration and guard-break stagger (`GUARD BREAK!`), and added a Pause Menu (`ESC` in gameplay -> Resume / Return to Title).
- **v0.1:** Initial playable vertical slice — 1990 GB *Double Dragon* 4-shade mint-teal palette & chunky bottom HUD, seeded procedural 8×8/16×16 tile map generator, 2-button (`J` Punch + `I` Kick) combat + Block/Parry + 6 combo-triggered Skill Slots, 4 areas with 2 Soul Shrines each, Shrine Level-Up/Warp/Bag/Skills/Boss Rematch menu, 24 modular enemy archetypes + 4 multi-phase Bosses, BotW 10-weapon bag, randomized Unique Artifacts, Soul Lantern death rule (Boss deaths keep Souls), and 4-target `src/` architecture (DOS + Linux SDL2 + Android CMake + Headless).
