# TetriStriKe (TSk) — Game Design Document

> **High Concept:** An LCD-styled vertical bullet-hell roguelike where you build your ship *live* in combat—rotating incoming Tetris-block enemies to aim their guns upward and welding them onto your core.

---

## 1. Core Loop & Pillars

### Core Gameplay Loop
1. **Survive & Weave:** Pilot your ship on a large retro LCD grid while your Core and attached turrets auto-fire.
2. **Rotate & Harvest:** Bring enemy polyominoes (or broken boss limbs) into your **Construction Zone**, tap **Rotate** to orient their fixed-angle guns upward, and hold **Capture** to weld them onto your ship.
3. **Pack & Adapt:** Your Construction Zone acts as a hard ship-size cap—every tile slot competes for space, forcing real Tetris packing decisions.
4. **Level Up & Draft:** Dealing damage to *any* tile generates XP. Leveling up pauses the game for a 3-choice roguelike upgrade (passives or a replaceable Active Skill).
5. **Boss Hunt:** Defeat algorithmically generated bullet-hell Bosses by dismantling their armor, stealing their fallen weapon limbs, and destroying their Boss Core—then advance to the next stage.

### Design Pillars
- **Every Enemy Is Loot:** Enemies aren't just targets; they are live ship modules flying at you backwards.
- **Deterministic Spatial Rules:** Grid-snapped topology, exact connected-component splitting, and predictable collision math—no fuzzy guesswork.
- **Diegetic LCD Clarity:** Communicate HP, firing vectors, immunity, and energy directly on the LCD grid with minimal text and zero generic "officeware" UI.

---

## 2. Controls & Input Ergonomics

Designed **mobile-first (portrait 9:16)** with zero-friction **PC keyboard** support.

| Action | Android (Touch) | PC (Keyboard) | Energy Cost |
| :--- | :--- | :--- | :--- |
| **Move Ship** | Left-hand virtual thumbstick / relative drag zone | `WASD` or Arrow Keys | None |
| **Rotate** | Right Button 1 — Tap to rotate all rotatable enemies/wrecks inside Construction Zone **90° CW** | `J` or `E` | Burst per tap (+ optional slow-mo drain if upgrade owned) |
| **Capture** | Right Button 2 — Hold to enable **Touch-to-Capture** inside Construction Zone | `K` or `Space` | Continuous drain/sec while held |
| **Active Skill** | Right Button 3 — Trigger equipped Active Skill | `L` or `Q` | High burst cost |
| **Pause** | Top-corner LCD icon | `Esc` / `P` | None |

> **Why single-direction Rotate?** Three quick taps = 90° CCW, keeping right-thumb controls to 3 clean buttons (Rotate, Capture, Skill) so players never fumble during bullet hell.

---

## 3. Battlefield & Coordinate System

- **LCD Grid:** Portrait arena of **28 × 44 cells** (configurable; fits 9:16 mobile screens cleanly with a compact LCD bezel HUD at top/bottom, and centers cleanly on PC widescreen with side-bezel status).
- **Ship & Enemy Coordinates:** Entities live on integer grid cells `(gx, gy)` with smooth sub-cell visual interpolation for motion so collisions, rotations, and welding remain 100% deterministic.
- **Projectiles:** Move in continuous floating-point space `(x, y)` with velocity `(vx, vy)` rendered as crisp LCD pixels/streaks, enabling smooth angled bullet-hell patterns while preserving grid-exact tile hit detection.

---

## 4. Player Ship, Core & Construction Zone

### The Core
- Player begins each run as a single **1×1 Core** tile.
- **Fixed Max HP:** The Core **never** regenerates or gains HP from regen upgrades.
- **Game Over:** Core HP ≤ 0 ends the run immediately.
- **Core Auto-Cannon:** Periodically fires a reliable aimed shot at the nearest enemy so the player is never helpless if all attached modules are lost.

### Construction Zone (Anti-Bloat Cap)
- A circular/Chebyshev radius around the Core, starting at **3 grid cells** (expandable via level-ups).
- **Hard Ship-Size Cap:** Only tiles that land *inside* the Construction Zone can weld onto the player ship. This prevents infinite bullet-sponge growth and turns ship-building into a tight Tetris layout puzzle.
- **Visual Telegraph:** Holding **Capture** lights up the LCD perimeter of the Construction Zone and renders faint aim-vector rays from every shooter tile inside the zone so players can see exact firing angles *before* welding.

### Touch-to-Capture & Welding
- While **Capture** is held (and Energy > 0), any rotatable/capturable enemy or wreck that becomes **orthogonally adjacent** to any player ship tile welds onto the player ship.
- **Zone Boundary Clipping:** All tiles of the captured piece that fall within the Construction Zone weld onto the ship; any overhanging tiles outside the zone cleanly shear off as drifting **Wrecks**.
- **Firing Angle Inheritance:** Attached shooter tiles retain the exact firing angle they had at the moment of capture.
- **Adjacent-Tile Suppression:** A shooter tile **never** fires along a ray immediately blocked by an orthogonally adjacent tile of its own ship.
- **Self-Shooting (Intentional Feature):** A shooter tile *can* shoot across an open gap into another tile of its own ship (e.g., left arm of a U-shaped ship shooting the right arm). Because XP is awarded for *all* tile damage, combining a U-shape with Tile Regen enables high-risk **"Pain-Engine" XP-farming builds**.

---

## 5. Enemies, Topology & Destruction

### Spawning & Generation
- Enemies spawn from the top of the LCD field as tetrominoes (`I, O, T, S, Z, J, L`) and, in later waves, compound polyominoes (5–8 tiles).
- **Uniform Tile HP:** A single HP value is rolled at spawn (scaled by wave) and applied to every tile of that enemy.
- **Shooter Tile Selection:** One or more tiles are designated as **Shooter Tiles**.
  - At spawn, each shooter's angle is chosen within the **lower 180° downward hemisphere**, restricted to open directions away from its own adjacent tiles (with a small angular safety margin—e.g., a 2×2 corner has 270° open, clamped to ~235° so shots visually clear neighboring edges).
  - Each shooter rolls a **Weapon Type** and **Damage** value.
- **Movement AI:** Any enemy with ≥1 shooter tile behaves like a classic arcade shooter ship (Galaga / Alien Defender)—descending, strafing horizontally to track the player, and firing downward.

### Connected-Component Splitting
When a tile's HP reaches `0`, it is destroyed with an LCD burst and we run a **4-way orthogonal flood-fill** on its parent ship/enemy:
1. **Player Ship Split:** Any player tiles disconnected from the **Core** detach immediately and become **Wrecks**.
2. **Enemy Split:**
   - Every disconnected piece that still contains **≥1 Shooter Tile** becomes an independent active enemy.
   - Every disconnected piece with **0 Shooter Tiles** becomes a **Wreck**.

### Wreck Physics
- Receives an impulse drifting **away from the last destroyed tile's explosion** that caused it to separate.
- Drifts and bounces off arena walls until it either:
  1. Welds onto an enemy (reinforcing/extending it),
  2. Welds onto the player (if Capture is active), or
  3. Self-destructs after its decay timer expires (signaled by rapid LCD blinking).

### Enemy-on-Enemy Merging
- When two active enemies (or an enemy and a wreck) make orthogonal contact, they **merge** into a single unified enemy entity, retaining all shooter tiles and their respective angles.

---

## 6. Rotation & Deterministic Collision Rules

Pressing **Rotate** rotates every eligible (non-Boss, non-Elite) enemy and wreck whose center or tiles fall inside the Construction Zone by **90° clockwise** around its own geometric pivot. All shooter angles on rotated pieces also rotate by **+90° CW**.

When a rotation causes cells to overlap, resolve deterministically in this order:
1. **Arena Wall Kick:** If rotated tiles extend outside the grid bounds, shift the piece inward by the minimum `(dx, dy)` needed to stay in bounds.
2. **Enemy overlaps Enemy:** The two enemies **merge** into one entity. For any cell occupied by both, their HP **stacks/reinforces** (`hp = hpA + hpB`, updating the tile's LCD color tier toward Purple!). If either overlapping tile was a shooter, the merged tile keeps the higher-DPS shooter.
3. **Enemy overlaps Player Ship:** **Mutual HP Clash** (ramming attack). For every overlapping cell:
   - `playerHP_new = playerHP - enemyHP`
   - `enemyHP_new = enemyHP - playerHP`
   - Only the surviving tile (`> 0`) remains in that cell; if both reach `≤ 0`, both are destroyed.
   - Damage dealt during a clash awards XP normally and triggers connected-component splits if any bridge tile breaks.

---

## 7. Elites & Bosses

### Elites
- Stronger multi-tile formations with higher HP tiers and upgraded weapons.
- **Rotation & Capture Immune** (marked with heavy double-bevel LCD corner brackets).
- Only their **severed pieces** (broken off via combat) lose immunity and become rotatable/capturable.

### Bosses (Modular & Hybrid: Procedural + Hand-Crafted)
- Encountered at the end of each stage (e.g., every 60–90 seconds or after N waves).
- **Unified `BossBlueprint` Contract:** Both procedurally generated bosses and hand-crafted bosses compile into the exact same runtime data structure:
  - `tiles`: list of `{ dx, dy, role: 'core' | 'armor' | 'bridge' | 'turret', hp, weaponId, baseAngle, patternGroup }`
  - `phases`: HP-threshold or timer-driven phase list (e.g., Phase 1 at 100%, Enrage Phase 2 at ≤50% Core HP) referencing reusable **Pattern Primitives**
  - `movementProfile`: strafe/hover/dive behavior script
  - This guarantees adding a new hand-crafted boss (e.g., via an ASCII grid template) or a new bullet-hell pattern never requires engine rewrites.

#### Procedural Boss Generation Pipeline (4 Steps)
1. **Archetype & Mirrored Hull Growth:**
   - Pick a silhouette archetype (`Carrier`, `Twin-Pincer`, `Dreadnought`, `Ring-Fortress`) scaled by Stage `S`.
   - Generate the left half of the hull on a local grid (e.g., `11 × 7` to `17 × 11`) by stamping a central spine + 2–4 polyomino wing pods connected via **intentional 1–2 tile structural bridges** (gives players surgical weak points to slice off limbs).
   - Mirror across the vertical axis for a crisp, readable warship silhouette (with optional slight asymmetry on higher stages).
2. **Core Placement & Armor Tiering:**
   - Place **1–3 Boss Core tiles** deep inside the central spine (protected by at least 1–2 front armor layers).
   - Assign HP tiers by role: **Front Shield / Core Shell** (high HP, blue→purple), **Wing Pods** (medium-high HP), **Structural Bridges** (medium HP—rewarding precision sniping).
3. **Turret Mount Selection:**
   - Select exposed perimeter tiles on wings, shoulders, and nose as **Turret Tiles** (symmetrical pairs share a `patternGroup` ID so they fire in choreographed sync).
   - Compute each turret's valid open firing cone away from adjacent boss tiles.
4. **Bullet-Hell Choreography (Composable Pattern Primitives):**
   - Assign reusable pattern modules to each `patternGroup` so the boss plays like a designed bullet-hell encounter rather than random noise:
     - `FanVolley(count, spreadDeg, cadence)` — synchronized sweeping arcs from wing pairs.
     - `SpiralStream(arms, angularVel, cadence)` — rotating LCD bullet curtains from center/wing pods.
     - `RailSweep(telegraphMs, sweepDeg)` — telegraphed laser beams that force lateral dodging.
     - `AimedBurst(shots, intervalMs)` — tracks player position to break safe spots.
     - `MissileSalvo(count)` — homing pressure from rear pods.
   - **Dynamic Degradation:** Patterns execute *only* from living turrets still attached to the boss. Sniping off the left wing immediately opens a real gap in that side's bullet curtain!

#### Hand-Crafted Bosses
- Stored as declarative entries in `src/data/bosses/` using readable ASCII grids (`C` = Core, `#` = Armor, `B` = Bridge, `1`/`2`/`3` = Turret Groups) paired with phase pattern lists.
- Stage rotation can mix curated milestone bosses (e.g., Stage 1, 3, 5) with procedural bosses on endless/interleaved stages.

#### Boss Limb Harvesting
- The Boss itself is immune to Rotation and Direct Capture—**but** every non-core tile can be damaged and severed.
- When a structural bridge breaks and a boss wing/pod detaches:
  1. The severed piece immediately **loses boss immunity** and enters normal connected-component rules.
  2. Any boss turret on the severed piece converts cleanly into a high-tier standalone weapon (retaining its weapon archetype + boosted boss damage/RoF) so the player can rotate and weld an actual **Boss Turret** onto their ship.

---

## 8. Weapons & Combat Feedback

Each shooter tile rolls one of the following data-driven weapon archetypes:

| Weapon | Cadence | Projectile Behavior | Role |
| :--- | :--- | :--- | :--- |
| **Autocannon** | Fast | Crisp single LCD bolts, steady DPS | Bread-and-butter suppressive fire |
| **Scattershot** | Medium | 3-bolt cone spread, short-to-mid range | Shreds clusters & harvests wrecks |
| **Railgun** | Slow | Brief LCD telegraph line → instant piercing beam | Surgical sniping of bridge tiles / Boss Cores |
| **Seeker Missile** | Slow | Homing projectile with small impact burst | Tracks agile enemies & curves around shields |
| **Plasma Orb** *(Elite/Boss)* | Slow | Large, high-HP-damage glowing orb | Bullet-hell zoning; massive payoff if harvested |

- **Floating Damage Text:** Every hit spawns a brief, crisp pixel-font damage number at impact (white/cyan for normal, amber for self-hit, bright red/gold for Boss Core hits).

---

## 9. Energy, XP & Roguelike Progression

### Energy Gauge
- Single shared bar displayed cleanly along the LCD bezel.
- **Consumers:** Rotate (tap burst), Capture (continuous hold drain), Active Skill (large burst).
- **Recovery:** Recharges smoothly after a short delay when not actively draining.

### XP & Level-Up Draft
- **Universal Damage XP:** Player gains XP proportional to damage dealt to **any** tile on the battlefield (enemies, bosses, wrecks, and player's own tiles).
- **XP Curve:** Smooth escalating curve (`xpNeeded(L) = floor(40 * L^1.45)`), tuned so the player levels 2–3 times before Boss 1.
- **3-Choice Pause Draft:** Reaching a level pauses gameplay and presents **3 LCD Module Cards** (icon-first, concise stat delta, zero clutter).

### Upgrade Pool

#### Passives (Stackable)
| Upgrade | Effect |
| :--- | :--- |
| **Core-Outward Regen** | Slowly regenerates HP of damaged player tiles, prioritizing tiles closest to the Core outward. *(Never heals the Core.)* |
| **Expand Construction Grid** | Increases Construction Zone radius by `+1` grid cell (more ship slots + wider capture reach). |
| **Chrono-Construct** | Holding Rotate or Capture slows world time (e.g., `0.45x` → `0.30x`), making precision docking in bullet hell tactical. |
| **Capacitor Overclock** | Increases Energy recovery speed and/or max Energy capacity. |
| **Core Synergy** | Tiles orthogonally adjacent to the Core gain `+25%` fire rate & damage. |
| **Reinforced Weld** | Newly captured tiles gain `+25%` bonus HP on attachment. |
| **Wreck Magnet** | Gently pulls nearby drifting wrecks toward your Construction Zone. |
| **High-Voltage Rounds** | Global `+15%` weapon damage across all player turrets. |

#### Active Skills (1 Equipped Slot — Choosing a New Skill Replaces Current)
| Skill | Energy | Effect |
| :--- | :--- | :--- |
| **Skyward Lock** | High | For `X` sec, forces *all* player bullets to redirect straight upward—or lock onto the Boss Core if a Boss is active. |
| **Weapon Overdrive** | High | Boosts fire rate of all player turrets by `+150%` for `X` sec. |
| **Shrapnel Purge** | Medium | Detonates/ejects your outermost ring of tiles outward as high-damage explosive projectiles (emergency dodge + clears bad attachments). |
| **Pulse Brake** | Medium | Freezes enemy bullets and slows enemies inside a wide radius for `X` sec. |

---

## 10. Visual Presentation & Audio (LCD Identity)

### Retro-Modern LCD Aesthetic
- Styled after a high-contrast backlit LCD handheld (inspired by classic Brick Game / Game Boy Pocket, upgraded with crisp modern color accents):
  - Subtle **unlit LCD cell matrix** visible across the entire playfield so grid alignment is effortlessly readable.
  - Crisp pixel-bevel tile rendering with subtle drop-shadow / LCD ghosting trails on fast bullets.
  - **No generic UI:** HUD counters (Core HP, Energy bar, XP bar, Wave/Boss bar) use segmented LCD bars and custom pixel iconography—no plain web boxes or OS emojis.

### Color Coding (Zero-Text Readability)
- **Tile HP Spectrum:** Smooth discrete steps from **Green** (low HP) → **Teal** → **Blue** → **Purple** (very high HP).
- **Player Core:** Bright **Electric Gold / Cyan** with an animated inner core cross.
- **Boss Core:** Pulsing **White-Crimson** reactor glyph.
- **Shooter Tiles:** Crisp **Red outer border** + directional barrel tick pointing along the exact firing vector.
- **Elite / Boss Immunity:** Double-notched dark metallic corner brackets until broken off.

### Procedural Chiptune / LCD Audio
- Lightweight Web Audio API synthesizer (zero external audio asset bloat):
  - Crisp square/triangle blips for autocannon, noise bursts for tile breaks, metallic *clunk-chirp* for 90° rotation, magnetic *snap* for welding, descending alarm for low Core HP, and punchy bass pulse during Boss encounters.
