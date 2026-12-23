# Samurai Shodown Anthology (PSP) Mod

Mod for **Samurai Shodown Anthology (PSP)** (`samurai_shodown.iso`), starting with **Samurai Shodown II** + unlocking hidden **Samurai Shodown V Special** on the disc.

## Features (v1.0)
- **Samurai Shodown V Special (`sho5s`) Enabled:** Replaces Slot 0 (`SAMURAI SHODOWN I`) with the hidden **`SAMURAI SHODOWN VS`** (`gid = 11`, `sho5s`) already present on the UMD (`SHOROM.POD` + `SSBS/SHO5S.POD`). Menu slots are now: **SSV Special, SS II, SS III, SS IV, SS V, SS VI**.
- **Samurai Shodown II (`roms\sho2\sho2.ppr`) Full Mod:**
  - **True Randomized Opponents:** Replaced the 8 preset order tables (`0x13f96`) with an in-ROM 68000 Fisher-Yates shuffle across all 15 playable fighters (`0..9, 11..15`), picking 12 unique random opponents every run (followed by Mizuki & Kuroko).
  - **Flat-ish CPU Difficulty Curve:** Flattened all 8 selectable Difficulty Levels (`0x2fe938..0x2feb77`) so Match 1 starts right around your selected difficulty (no passive Stage 1–2 AI) and stays fair through the end (no sudden drop to `0` frame-1 input reading on Normal).
  - **Endless Survival Mode:** Hold the **D** button when confirming your character to activate Endless Survival (sets flag `-$71fd(a5)`). After beating Mizuki, the match counter resets and deals a brand-new shuffled 12-fighter roster endlessly at your chosen flat-ish difficulty.
  - **Keyboard-Friendly Simplified Special Moves (All 18 Characters):** Simplified 203 special/super/weapon-breaking command sequences in-place (`0x6c9ea`):
    - Quarter-circles (`↓ ↘ →` / `↓ ↙ ←`) → `↓ →` / `↓ ←` (both keyboard and arcade stick diagonals work!)
    - Dragon Punches (`→ ↓ ↘`) → `→ ↓ →`
    - Half-circles (`← ↙ ↓ ↘ →`) → `← ↓ →`
    - Super / Weapon-Breaking pretzels → diagonal-free cardinal sequences (e.g., `→ ↓ ← → + A`, `← ↓ ← ↓ + BC`)
    - Slightly widened tight timing windows (`+4f`, min `14f` on non-charge steps).

## Building
```bash
chmod +x build.sh
./build.sh
```
Requires retail `original/samurai_shodown.iso`, `7z`, `mkisofs`, and `python3` (with `capstone`).

## Changelog
- **v1.3** — Verified live in PPSSPP 2.0.2! Fixed **Slot 1 (SSV Special) menu, CoreMenu & loading-screen icons** by disabling the RAM-embedded `.ui` overrides registered at `0x1424bc..0x1425b4` in `BOOT.BIN` (`data\psp\MainMenu.ui`, `CoreMenu.ui`, `loadingui.ui` -> `.xx`) so the engine loads our patched `COMMON.POD` UIs (emerald/blue-tinted `SS5_logo.tga` + `logos_small.tga` + Yoshitora art); fixed **Slot 1 (`sho5s`) Arcade Mode crash** by keeping `save\sho5s\sho5s_lvl0.ngs` intact (avoiding the pre-`beginFrame` GE display-list overflow), wiring `sho5s` (`gid=11`) in all Neo Geo tile-cache/package/frame/ROM jump tables (`0x19829c`, `0x198314`, `0x198478`, `0x199af8`, `0x19b7cc`), and redirecting `sho_events.cpp` (`0x136d34`) from `"No support for your game"` to `sho5`'s handler (`0x136f80`); skipped **SamSho II's Neo Geo BIOS `MAX 330 MEGA` loading animation** (`sho2.ppr` header byte `0x114: 0x00 -> 0x02`).
- **v1.2** — Fixed **Circle (`L`) = A+B Heavy Slash** in SamSho II (patched the second copy of the base control initializer at `0x136690`/`0x1366a8` in `BOOT.BIN`); fixed **SamSho II opponent RNG** when booting from `sho2_lvl0.ngs` savestate by mixing Neo Geo's live 60Hz VBlank counter (`$10fd0f`) into the Fisher-Yates shuffle; wired **`sho5s` (`gid=11`)** across all 3 `switch(game_id)` jump tables (`0x1a02d4`, `0x1a04b4`, `0x1a1d1c`) + `CoreMenu.ui` (`0x131658`, `char_ss5_start.tga`) and disabled the incompatible 557 KB `sho5s_lvl0.ngs` savestate so **Samurai Shodown V Special** cold-boots cleanly!
- **v1.1** — Updated Slot 1 (*Samurai Shodown V Special*) Main Menu icon in `COMMON.POD` (`MainMenu.ui`) to a gold-tinted `SS5_logo.tga`; patched default PSP button mappings in `BOOT.BIN`/`EBOOT.BIN` across SamSho II–V & V Special so `L/Triangle/Square/Cross` (`U/I/J/K`) are the 4 main Neo Geo buttons (`C/D/A/B`: Light Kick, Mid Kick, Light Slash, Mid Slash in II; Heavy Slash, Kick, Light Slash, Mid Slash in III–V) and `R/Circle` (`O/L`) are the 2 combo/special macro buttons (`C+D` Heavy Kick / `A+B` Heavy Slash in II; game macros 1 & 2 in III–V/VS).
- **v1.0** — Initial release: enabled hidden **Samurai Shodown V Special** in Slot 0 (`BOOT.BIN`/`EBOOT.BIN`), built POD4 (`CDBC` + `CLZW` + `CHuffman`) extractor/repacker, and patched **SamSho II** with Fisher-Yates opponent randomization, flattened 8-level CPU difficulty curve, Endless Survival (hold `D` on character confirm), and 203 keyboard-friendly simplified special/super move sequences.
