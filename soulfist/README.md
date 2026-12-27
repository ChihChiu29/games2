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
- **v0.11:** Task 6 [S1] combat feel fixes — preserved `ST_STUNNED` riposte window on normal enemies during light hits; tightened `input_detect_combo()` to same-direction double-tap (`-> -> + J/I`, `<- <- + J/I`) so turning around never misfires forward skills; upgraded `WPN_BOMB` to a true `52x26px` AoE explosion (`BOOM!`) hitting all nearby enemies; added Jump (`K`) and Block (`L`) instant escape out of `ST_GRAB`.
- **v0.10:** Fixed `SK_SHADOW_DASH` double-flip bug (`state_timer <= 0` so facing flips cleanly once at the end of the phase-through dash).
- **v0.9:** Task 5 [S1] distinct skills, modifiers & interactive Skills tab — gave all 12 skills distinct mechanics (`SK_METEOR_FIST` rise+dive AoE slam, `SK_LOTUS_SWEEP` 360° knockdown, `SK_PALM_BLAST` radial explosive blast, `SK_CRESCENT_AXE` 65-poise guard-crush, `SK_SHADOW_DASH` high-speed phase-through backstab + facing flip, `SK_GALE_SLIDE` rapid trip, `SK_TORNADO_KICK`/`SK_HURRICANE_UP` 360° spins); wired all 8 modifiers (`MOD_BLAZING` KO Inferno burst, `MOD_THUNDER` chain lightning + slow, `MOD_SWIFT` faster weapon recovery & twin Chi Wave, `MOD_GIANT` +35% reach on skills); made Shrine Tab 3 (`SKIL`) interactive with clear combo labels and `J:CLEAR`.
- **v0.8:** Task 4 [S1] enemy AI & unique multi-phase Bosses — implemented `AI_POKER` (long-range poke + retreat hop), `AI_GUARD` (block stance + counter-attack on light hits, breakable via heavy/poise/knockdown), and `AI_ASSASSIN` (evasive backstep + fast shadow lunge); gave all 4 Bosses distinct move pools, projectiles/hazards, and Phase 2 patterns (`IRON OX ABOBO` twin slam shockwaves, `MASTER CHIN` single/twin Chi Waves, `LORD JIANGSHI` guard stance + twin shockwaves/bomb, `SHADOW JIMMY` double Chi Wave chained into Shadow Blitz), eliminating the `34 < |dx| <= 45` deadzone.
- **v0.7:** Task 3 [S1] visual/art polish — added `'='` glyph to bitmap font; removed Title sky seam & leftover bottom border lines in `pack_assets.py`; gave all 4 Bosses distinct chassis sprites (`ABOBO`, `LINDA`, `ROPER`, `HERO` shadow twin) and high-contrast remaps (zero washout on pale street); anchored modular headgear per-sprite/pose; gave all 4 biomes distinct sidewalks & authentic wooden Bamboo Torii pillars; added Player Poise (`POI`) bar to bottom HUD and Boss Poise bar under Boss HP bar; offset Shrine spawn (`+34px`) so flame doesn't sit on Hero's head.
- **v0.6:** Task 2 [S0] bag/loot/relics fixes — added 6-row scroll window to Shrine Tab 2 (`BAG`) so all 10 weapon slots + cursor are always visible; prevented full-bag bare-handed pickup from deleting dropped weapons (displays `"BAG FULL! EQUIP TO SWAP"` and preserves drop); replaced independent artifact rolls with Fisher-Yates shuffle (`0%` duplicate seeds across areas, prioritizing uncollected relics in NG+); added Shrine Tab 4 (`RELC`) displaying collected Artifacts & `ART_DESCS[]`.
- **v0.5:** Task 1 [S0] progression & NG+ loop — gated Shrine Warp strictly to discovered Shrines (`shrine_found[a][s]`) including pre-boss Shrine 1 (`x=1160`), added auto-discovery on walking past Shrine 1, wired `GS_OVERWORLD` from Shrine Warp tab with full gated input handler, added Area Exit Gate after Boss defeat to advance to next area, and added `GS_VICTORY` screen + `NG+` cycle loop after defeating `SHADOW JIMMY`.
- **v0.4:** Art & Biome Overhaul (Tasks 5 & 6 prioritized) — replaced ALL placeholder rectangles with 46 authentic 1990 Game Boy 4-shade mint-teal pixel-art sprites (`assets_data.c` via `tools/pack_assets.py`: Hero 9 poses + HUD portrait, Williams/Roper/Linda/Abobo enemy & boss classes + modular headgear overlays, all 10 weapons, Soul Shrine brazier + 2-frame flame, Lantern, Scroll, Relic, 2-frame Chi Wave, Slash Arc, Shockwave, and 320×200 Title art), authentic 1990 GB *Double Dragon* bottom HUD (`2x 1P`, vertical HP pips, face portrait), outlined floating combat text, and 4 truly distinct procedural GB biomes (*Ashen Slums*, *Weeping Bamboo Road*, *Sunken Crypts*, *Obsidian Citadel*).
- **v0.3:** Task 2 [S0] persistent binary save/load (`SOULFIST.SAV` with FNV-1a checksum & defensive validation) — saves `world_seed`, `ng_plus`, level/attributes/Souls, discovered Shrines, defeated Bosses, 10-weapon bag, 6 skills, collected Artifacts, and Soul Lantern; auto-saves on Shrine rest/level-up/equip, Boss kill, Artifact pickup, Death, and Pause -> `SAVE & QUIT TO TITLE`; added Title Screen `CONTINUE` / `NEW GAME` selector.
- **v0.2:** Task 1 [S0] fixes — made `ST_KICK2` reachable via `kick_step` combo tracking, removed infinite `dur == 1` weapon-block exploit (weapons now break on final blocked hit), implemented player Poise passive regeneration and guard-break stagger (`GUARD BREAK!`), and added a Pause Menu (`ESC` in gameplay -> Resume / Return to Title).
- **v0.1:** Initial playable vertical slice — 1990 GB *Double Dragon* 4-shade mint-teal palette & chunky bottom HUD, seeded procedural 8×8/16×16 tile map generator, 2-button (`J` Punch + `I` Kick) combat + Block/Parry + 6 combo-triggered Skill Slots, 4 areas with 2 Soul Shrines each, Shrine Level-Up/Warp/Bag/Skills/Boss Rematch menu, 24 modular enemy archetypes + 4 multi-phase Bosses, BotW 10-weapon bag, randomized Unique Artifacts, Soul Lantern death rule (Boss deaths keep Souls), and 4-target `src/` architecture (DOS + Linux SDL2 + Android CMake + Headless).
