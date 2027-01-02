# SOUL FIST — Distinct Enemies, Fair Challenging Elites/Bosses & Diverse TMNT/SOR4 Maps (`design/enemies_and_maps.md`)

> **Core Philosophy:** **Quality Over Quantity — GO WILD & STAY FAIR.**
> - Every enemy archetype owns an **unmistakable combat problem** (zero reskin filler).
> - **Elites & Bosses stay genuinely tough even against high-level players** via fair, persistent, crystal-clear telegraphs + armored counter-windows (never unfair instant hits, never mindless stunlock pinatas).
> - **Maps are adventures, not flat left-to-right corridors:** inspired by *TMNT: Turtles in Time / Shredder's Revenge* and *Streets of Rage 4*, every area has its own visual theme, vertical/diagonal elevation changes, interactive set-pieces, and fair environmental hazards.

---

## Part 1: Distinct Enemy & Elite/Boss Roster

### 1.1 Standard Mobs (Radically Different Player Answers)
| ID | Name | Visual Silhouette | Behavior & Persistent Telegraph | Player Counter-Play |
|---|---|---|---|---|
| `EN_RONIN` | **Ash Ronin** | Crimson-armored street swordsman (`40px`) | Classic spacing + `18f` `!` windup slash + mid-range fireball when distant. | Bread-and-butter spacing, fireball clash (`Hadou`), combo starter. |
| `EN_SHINOBI` | **Blink Shinobi** | Charcoal ninja, glowing crimson eyes & scarf (`38px`) | Backflips away from ground mashers, throws spread kunai, then leaps high (`22f` `!` glint) into a fast **diagonal dive-kick**. | Punishes ground-spam! Destroyed by anti-airs (**Oni Blaze**, **Swallow Return**, **Rising Dragon**). |
| `EN_BULWARK` | **Iron Bulwark** | Heavy riot-armored brute with massive yellow-striped tower shield (`42px`) | **Blocks 100% of frontal basic hits (`CLANK!`)**. Telegraphs (`26f` orange spark) a **shield-bash charge** or **overhead shock-baton slam**. | Forces **behind-enemy blinks** (`Phantom Gale`), **unblockable grabs** (`Dusk Moon`), **phase-through cuts** (`Afterimage Step-Cut`), or **Guard-Break** (`Rising Dragon`). |

#### Area 1 Approved Batch 1 — 10 WILD "Ashen Slums & Rooftops" Mobs (`#4–#13`)
| ID | Name | Silhouette (`3.5-head GBA`) | Wild Gimmick & Counter-Play |
|---|---|---|---|
| `EN_VEND_MIMIC` | **Vending-Machine Mimic** | Disguised cyan street vending machine (`40px`) | Sprouts spider-legs & machine-guns exploding soda cans down the lane; punish while chute jams open. |
| `EN_NEON_BRUISER` | **Neon Sign-Swinger** | `44px` cyber-yakuza with ripped-off pink kanji neon sign | **`2.2×` weapon reach**; heavy slams leave live sparking electric puddles on wet asphalt. |
| `EN_DUMPSTER_HULK` | **Dumpster-Toss Hulk** | `44px` alley strongman carrying a full steel dumpster | Hurls rolling dumpster down the lane — jump over OR bat it back with a heavy skill into his own squad! |
| `EN_RAMEN_PYRO` | **Ramen-Cart Pyro** | Wild-eyed noodle-stall cook pushing a flaming wok cart | Roaring wok-flamethrower (`24f` gas hiss); backstab flips his boiling pot to scorch foes & drop healing ramen! |
| `EN_PIGEON_SAGE` | **Pigeon-Swarm Sage** | Tattered-coat rooftop eccentric ringed by glowing pigeons | Commands dive-bombing pigeon flocks (floor shadow reticle) + orbiting feather shield scattered by wide AoE. |
| `EN_SEWER_SNAPPER` | **Manhole Sewer-Snapper** | Rattling street manhole lid with glowing eyes peeking out | Armored vertical chomp ambush from underground, followed by `36f` belly-flop punish window. |
| `EN_TURBO_BIKER` | **Bōsōzoku Turbo-Biker** | Pompadour punk on flame-spitting street chopper (`52px` wide) | `30f` headlight-beam Z-lane telegraph; anti-air knocks him OFF the bike so the driverless chopper wrecks foes! |
| `EN_CABLE_GRAPPLE` | **Scaffolding Grappler** | Rooftop acrobat with motorized steel grappling hook | Fires horizontal tether to yank himself into a dropkick or drag you toward gaps; slash taut cable to snap & stun. |
| `EN_ARCADE_PUNK` | **CRT Arcade-Head Punk** | Delinquent wearing glowing CRT arcade helmet + joystick flails | Visor cycles RGB modes: **RED** armored rush, **BLUE** freeze pulse, **GREEN** ally heal until visor is cracked. |
| `EN_KASA_PUNK` | **Neon Kasa-Obake** | One-eyed hopping neon vinyl umbrella yokai in geta sandals | Deflects projectiles when closed, suction-tornado spin, and bounces down fire-escape stairs like a pinball! |

### 1.2 Challenging Elite Monsters (Tough vs. Leveled Players, Yet 100% Fair!)
**4-Pillar Anti-Cheese Fairness Contract (applies to ALL Elites & Bosses):**
1. **Persistent, Readable Telegraphs:** Every lethal attack has a fixed `28–44f` visual + ground-zone warning (red charge lane, golden slam ring, pulsing drop reticle). A skilled `Lv.1` player can dodge every hit; a reckless `Lv.40` glass-cannon still gets wrecked if they ignore the warning.
2. **True Super-Armor + Poise Break Loop:** While `poise > 0` (`420` Elite / `650` Boss), Elites & Bosses NEVER flinch, launch, or stagger like minions. Breaking their full Poise bar (or landing a Condensed Chi Ult) triggers a dramatic `POISE BREAK!!` punish stun (`64–72f`).
3. **Phase-Gate Burst Cap (Anti-1-Shot):** At phase thresholds (`50%` HP), Elites & Bosses clamp burst damage at the phase line, refresh Poise, and trigger a telegraphed **Armored Push-Roar** (zero cheap damage, resets neutral, unlocks Phase 2 attacks) — preventing over-leveled players from skipping the fight in 1 combo.
4. **Level-Resilient `% Max HP` Threat Floor:** Telegraphed heavy slams/charges deal `max(flatDmg, 26–32% of player Max HP)` so leveling `VIT` helps survive chip hits and mobs without ever letting players face-tank telegraphed Elite/Boss slams.
5. **Clear Punish Windows:** Every big Elite attack ends in a guaranteed `34–46f` exhausted recovery window where full combos deal bonus damage.

| ID | Name | Height | Persistent 3-Move Fair Pattern |
|---|---|---|---|
| `ELITE_ONI` | **Oni Juggernaut** *(Towering Crimson Horned Demon with Spiked Kanabo)* | `52px` | **1. Red-Lane Bull Charge (`32f` crouch + red floor stripe):** Unstoppable horizontal ram across the lane — *sidestep Z-lane or jump over!*<br>**2. Seismic Kanabo Slam (`36f` overhead golden glow + floor ring):** Slams club into pavement sending an expanding jumpable shockwave ring — *jump (`L`) over the ring, then punish his `42f` recovery!*<br>**3. Enraged Demon Roar (`<55%` HP / anti-stunlock):** Armored pushback roar that resets spacing fairly without cheap instant damage. |
| `BOSS_KUROGANE` | **Shogun Kurogane** *(Cursed Crimson Mech-Samurai Warlord)* | `54px` | **Phase 1:** Telegraphed **Crimson Iai Wave** (floor warning stripe), **1-2-3 Odachi Cadence** (fixed rhythm, punishable after hit 3), **Sky-Fall Plunge** (leaps off-screen → pulsing ground reticle → crater slam).<br>**Phase 2 (`<50%` HP):** Adds **Twin Cursed Flame Pillars** (`40f` ground rune telegraph before eruption) + armored poise refresh between phases. |

---

## Part 2: Diverse Themed Area Maps (TMNT × Streets of Rage 4 Inspiration)

### Core Map Variety Rule
**Never build a 1600px flat straight rectangle.** Every Area is composed of **3–5 connected Map Segments** (`320–480px` each) with distinct geometry, traversal direction, elevation, and set-piece mechanics:

| Segment Type | Traversal Direction | Gameplay Twist (TMNT / SOR4 Feel) |
|---|---|---|
| **`SEG_STREET`** | Left → Right (Flat) | Classic 2.5D belt with destructible props (crates, steel drums, food/chi drops) & alley spawn doors. |
| **`SEG_STAIRS_UP` / `SEG_STAIRS_DOWN`** | Diagonal **Up-Right** or **Down-Right** (`Y` lane climbs/descends!) | Like *SOR4 Chinatown / Chinatown Stairs* & *TMNT Technodrome*: lane `ROAD_TOP`/`ROAD_BOT` slopes smoothly upward or downward (`dy/dx = ±0.35`), changing aerial jump arcs and knockback rolls down the steps! |
| **`SEG_ELEVATOR` / `SEG_FREIGHT_LIFT`** | **Vertical Ascent / Descent** (Scrolling parallax walls!) | Iconic *TMNT / SOR4* set-piece! Locked `320px` moving platform rising past neon shafts/rafters while waves leap in from above — edge railings breakable for ring-out knockoffs! |
| **`SEG_BRIDGE_HAZARD`** | Left → Right with **Breakable Gaps / Moving Traffic / Swinging Cranes** | Narrower Z-lane (`30px`), pitfall/water gaps you can jump over or knock enemies into, plus telegraphed hazards (passing neon hover-train, swinging wrecking ball with red shadow warning). |
| **`SEG_ARENA_SANCTUM`** | Wide Boss / Elite Courtyard (`360px` wide, deep `ROAD_TOP..ROAD_BOT`) | Bonfire Shrine right before the gate + clear sightlines for reading Elite/Boss ground telegraphs. |

### Initial 5 Themed Areas (20+ Area Epic Roadmap Seed)
1. **Area 1 — Ashen Slums & Rooftop Ascent** *(Theme: Rain-slicked brick alleys → Neon fire-escape stairs UP → Rooftop Billboard Arena)*
   - Segments: `Slum Alley (Flat)` → `Fire-Escape Stairs (UP)` → `Neon Rooftop Bridge (Gap + Wind)` → `Dojo Rooftop Sanctum (Elite: Oni Juggernaut)`.
2. **Area 2 — Kurokawa Underground Subway** *(Theme: Tile station → Descending Escalator → Moving Train Roof!)*
   - Segments: `Ticket Concourse (Flat)` → `Escalator Descent (DOWN)` → `Speeding Train Cars (Roof Jumps + Tunnel Warning Signs!)` → `Depot Turntable (Boss: Shogun Kurogane)`.
3. **Area 3 — Sunken Crimson Docks** *(Theme: Harbor piers → Cargo Freight Lift → Stormy Ironclad Deck)*
   - Segments: `Foggy Pier (Water Pitfalls)` → `Crane Cargo Lift (VERTICAL UP)` → `Swinging Container Deck (Telegraphed Crane Hazard)` → `Drydock Sanctum`.
4. **Area 4 — Snowbound Temple Precipice** *(Theme: Stone mountain steps → Hanging Rope Bridge → Moonlit Pagoda)*
   - Segments: `Lantern Steps (UP)` → `Swaying Canyon Bridge (Narrow Z-lane)` → `Pagoda Spiral Lift (VERTICAL UP)` → `Moonlit Shrine Courtyard`.
5. **Area 5 — Molten Foundry Core** *(Theme: Slag catwalks → Descending Lava Elevator → Smelter Crucible)*
   - Segments: `Foundry Catwalk (Steam Vents)` → `Blast Furnace Lift (VERTICAL DOWN)` → `Molten Slag Ramp (DOWN)` → `Demon Forge Throne`.
