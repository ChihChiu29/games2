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
- **v1.0** — Initial release: enabled hidden **Samurai Shodown V Special** in Slot 0 (`BOOT.BIN`/`EBOOT.BIN`), built POD4 (`CDBC` + `CLZW` + `CHuffman`) extractor/repacker, and patched **SamSho II** with Fisher-Yates opponent randomization, flattened 8-level CPU difficulty curve, Endless Survival (hold `D` on character confirm), and 203 keyboard-friendly simplified special/super move sequences.
