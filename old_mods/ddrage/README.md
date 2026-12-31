# DDRAGE — Double Dragon × Streets of Rage 4 (DOS Roguelike Demake)

A standalone 32-bit DOS beat 'em up demake combining **Double Dragon** stages, enemies, and moveset with **Streets of Rage 4** roguelike perks and elemental stacking — rendered in a crisp **Game Boy Color (GBC) pixel-art style** on VGA Mode 13h (`320×200`, 256 colors) with native AdLib/OPL2 FM synth audio, packaged for **DOSBox-Pure**.

## Controls (WASD + IJKL, Arrows & DOSBox-Pure Gamepad)

- **Move:** `WASD` (or Arrow Keys / D-Pad)
- **Attack (`J`):** `J` (or `Z` / Gamepad Button 1) — 4-hit combo, Back Elbow (hold opposite direction + Attack), pickup items/weapons, smash Bonus TVs
- **Jump (`K`):** `K` (or `X` / `Space` / Gamepad Button 2) — press Attack mid-air for Jump Kick
- **Quick Free Special (`I`):** `I` — instant zero-HP-cost special (`A`/`D + I` = Dragon Blitz, `S + I` = Dragon Chi Wave, neutral/`W + I` = Rising Dragon Uppercut)
- **Star Move (`L`):** `L` (or `C` / Gamepad Button 3) — invincible Dragon Spirit screen-clear
- **Classic Directional Specials (Zero HP Cost!):**
  - **`A D + J`**, **`D D + J`**, or **`A A + J`** (or `← → + J`): **Dragon Blitz** (armored forward rush!)
  - **`S W + J`** (or `↓ ↑ + J`): **Rising Dragon Uppercut** (invincible anti-air launcher!)
  - **`S D + J`** or **`S A + J`** (or `↓ → + J` / `↓ ← + J`): **Dragon Chi Wave** (piercing elemental energy wave!)

## Features (v0.1)

- **GBC-Style VGA Mode 13h Renderer:** 4-tone saturated GBC ramps, 1px ink outlines, parallax evening City Slums & *Dojo 87* Garage, Z-sorted 2.5D depth, hitstop, screen shake, and GBC double-bordered HUD/dialogs.
- **Choose-1-of-3 Bonus TV Roguelike Loop:** Free starter 3-TV set on Stage 1, score-driven upgrades (scaling from 4,000 pts), boss-clear bonus perk carryover, 15% crate surprise TVs, and 33% elite bounty TVs.
- **12 Stacking Perks (Fire + Electric + Toxic stack together!):** *Fire Blitz*, *Electric Wave* (chain lightning!), *Toxic Strikes*, *Raw Power*, *Vampiric Hits*, *Turbo Feet*, *Shadow Echo*, *Iron Skin*, *Golden Weapons*, *Dynamite Pockets*, *Combo Fury*, and *Star Master*.
- **Stage 1 Multi-Wave Alley & Boss Abobo:** 4 waves with randomized Williams / Roper / Linda spawns, **Elite Promotions** (golden aura + super armor + guaranteed Chaos Weapon), breakable crates & explosive oil barrels, 40+ hit combo Star rewards, and endless escalating stage loops.

## Source Layout (All 4 Targets Under `src/`)

- `src/core/` — 100% platform-independent C99 game core (`ddrage.h`, `game.c`, `sprites.c`, `fb.c`, `input_buf.c`, `music_data.h`, `assets_data.{c,h}`).
- `src/platform/` — thin OS/hardware backends:
  - `plat_dos.c` — DJGPP Mode 13h + INT 9h + OPL2 FM synth (builds DOSBox-Pure `.zip` for iPad/PC).
  - `plat_sdl.c` — Unified SDL2 backend for **Linux, Windows, and Native Android** (60 Hz fixed step, crisp nearest-neighbor scaling, 4-channel Game Boy Pulse/Triangle/Noise PCM synth, keyboard + gamepad + touch controls).
  - `plat_headless.c` — Headless backend for automated ASan/UBSan test suites.
- `src/android/` — Native Android NDK `CMakeLists.txt` linking `../core/*.c` + `../platform/plat_sdl.c`.

## Build

```bash
./build.sh         # Builds DOSBox-Pure release/ddrage_<VERSION>.zip (iPad/DOS)
./build.sh linux   # Builds native Linux SDL2 test binary (build_tmp/ddrage_linux)
./build.sh all     # Builds both DOS .zip and native Linux SDL2 binary
```

Output: `release/ddrage_<VERSION>.zip` (drop directly into DOSBox-Pure; `DOSBOX.BAT` auto-launches `DDRAGE.EXE` + `CWSDPMI.EXE`).

## Changelog

- **v1.4:** Multi-platform architecture refactor under `src/` — split 100% portable C99 core into `src/core/`, isolated thin platform backends into `src/platform/` (`plat_dos.c`, unified `plat_sdl.c` with 60 Hz pacing + 4-channel Game Boy PCM synth + touch/gamepad support for Linux/Windows/Android, and `plat_headless.c`), added `src/android/CMakeLists.txt`, and updated `build.sh` (`dos`, `linux`, `all`).
- **v1.3:** Cleaned up residual Zone 1 upper-sky dither pixels (`yy < 30`) so the unified 4-shade GB dithered sky is 100% seamless across the Zone 1 → Zone 2 boundary in DOSBox Pure Unleashed.
- **v1.2:** Unified the continuous 4-shade GB dithered sky across all 5 zones (`0..1600px`) to eliminate the vertical sky seam between Zone 1 (`DOJO`) and Zone 2 (`Construction`).
- **v1.1:** Authentic Game Boy (DMG-01) monochrome overhaul & 5-zone map — converted the entire game to 4-shade Game Boy monochrome (DMG-01 green on Stage 1, GB Pocket sage on Stage 2, GB Light olive on Stage 3+), added 4-step GB LCD fade-out/fade-in screen transitions + LCD invert impact flashes + slow GB blink-in/blink-out spawn & KO animations; fixed knocked-down/corpse sprites to full 1:1 standing body length (`36–48px` wide); built a full 1600px non-repeating 5-zone GB *Double Dragon* map (`DOJO` & Parked Car → Broken Fence & Crane → Elevated Bridge & `ARCADE` → Warehouse & `DOCK 4` → Twin Iron-Gate Boss Arena with flickering pillar torches).
- **v1.0:** Full critic-hardened release — fixed Williams/Linda purple-clothing cutouts & unified all 6 props to crisp 1px-black-outlined GBC pixel art; built seamless 640px GBC stage backdrop (`DOJO` once on Stage 1 + varied brick/neon `CLUB` loop) with wider walkable street (`ROAD_TOP = 144..196`) and real lying-flat knockdown/corpse poses; fixed weapon hand anchors, Linda's whip lash, Star Move Dragon Spirit shockwave VFX, centered overlays, and clear `J:ATK K:JMP / I:SPEC L:STAR` HUD hints; implemented `ST_GRAB` (clinch → 2 knees → bowling-pin throw), special cooldown pacing, Laser piercing beam, Whip extended lash, and `W + J` weapon throws; overhauled enemy AI with attack-slot throttling, flanking, startup telegraphs, Roper guard, Linda retreat, and a 3-move Boss Abobo + dedicated Boss HP bar; added live Bonus TV perk preview banners and rebalanced `ELEC`/`SHADOW ECHO`/`GOLDEN WPN`; added 3 distinct stage themes (*City Slums*, *Neon Alley*, *Ind. Docks*) and a 64-step 4-channel OPL2 soundtrack + Boss theme + 3 rotating SFX channels.
- **v0.6:** True Game Boy Color (GBC) *Double Dragon* visual overhaul — replaced GBA-style shaded art with authentic chunky 8-bit GBC *Double Dragon* sprites, title screen, Billy portrait, and *City Slums / DOJO* tile background (NEAREST-sampled to a crisp 96-color GBC palette); replaced rectangle projectiles and weapon swings with 1:1 pixel-art 2-frame crescent **Dragon Chi Wave**, burning **Dynamite**, curved melee slash arc, and 7 distinct weapon sprites visibly held in Billy's hand and swung on attack.
- **v0.5:** Fixed UBSan negative-index UB in `vga_blit_sprite()` when sprites clip the top-left screen edge (`y + sy == 0 && x < 0`), and added `'*'` glyph to `FONT_5X5` so the top-right `J:A K:J I:S L:*` HUD hint renders cleanly.
- **v0.4:** Complete pixel-art visual overhaul + `WASD + IJKL` controls — replaced all placeholder shapes with real packed 256-color GBC/GBA *Double Dragon* pixel art (Title screen, scrolling *City Slums / DOJO 87* stage background, 8-pose Billy Lee sprite sheet, Williams/Roper/Linda/Abobo sprite sheets, wooden crate, red oil drum, CRT Bonus TV, food/star/weapon sprites, and Billy HUD portrait) via `tools/pack_assets.py`; switched primary controls to `WASD + IJKL` (`J` Attack, `K` Jump, `I` Quick Special, `L` Star Move).
- **v0.3:** Fixed directional special facing (`← → + A`, `→ ← + A`, `↓ → + A`, `↓ ← + A`, `↓ ↑ + A`) so `p->facing` always locks to the final input direction even when direction + Attack are pressed on the exact same frame or buffered out of attack recovery.
- **v0.2:** Hardening pass from independent audit — fixed ZIP case collision (`DDRAGE.EXE` only), ignored AT/NumLock `0xE0 0x2A`/`0x36` fake shift in INT 9h ISR so arrow keys never trigger Star Moves, guarded gameport `0x201` against `0x00` phantom buttons, routed `PERK_ELEC_WAVE` chain-lightning kills through `kill_enemy()`, clamped player X during `ST_HURT`/`ST_KNOCKDOWN`, and added `(`, `)`, `%` bitmap font glyphs.
- **v0.1:** Initial playable DOSBox-Pure vertical slice — GBC-style VGA Mode 13h engine, INT 9h multi-key + gamepad input, 3 free directional specials (`←→/→→+A`, `↓↑+A`, `↓→+A`), OPL2 FM synth SFX & chiptune groove, 12 stacking roguelike perks, Choose-1-of-3 Bonus TVs, Chaos Weapons, and Stage 1 (*City Slums* + Boss Abobo).
