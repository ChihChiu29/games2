# Demon's Souls (PS5 Remake / KytyPS5) Natural HP & MP Regen Patch

Version is tracked in `VERSION` (currently `1.4`).

Hooks `PlayerIns::Update` → `ChrIns::UpdateStamina` (`0x374EE6` → `0x325FF0`) in Demon's Souls PS5's decrypted `eboot.bin` to naturally regenerate both:
- **~2% Max HP / sec** (at 60fps; ~1%/sec at 30fps) while alive (`hp > 0 && hp < maxHp`)
- **~2% Max MP / sec** (at 60fps; ~1%/sec at 30fps) while alive (`hp > 0 && mp < maxMp`)

## Changelog
- **1.0:** Initial Natural HP Regen via `_UpdateChr_ByListsPre` (`0x34DA9E`).
- **1.1:** Moved hook to `PlayerIns::Update` → `ChrIns::UpdateStamina` (`0x374EE6`, guaranteed per-frame player tick) and added **Natural MP Regen** via `ChrIns::SetMp` (`0x3259E0`, `MP` at `+0x71C`, `MaxMP` at `+0x720`).
- **1.2:** Replaced `0x33717A0` (live global) with `0x26DBFF0` (which was inside `PH[3]` / `PT_GNU_RELRO` read-only segment).
- **1.3:** Moved `.bss` frame counter to `0x278B650` (verified unreferenced `.data`→`.bss` alignment padding inside `PH[7]` writable RW segment, outside `PT_GNU_RELRO`).
- **1.4:** Moved code cave from `0x216300` (which was invoked via console callback `0x230BD1` on map change!) to `0x11A010` (429-byte truly zero-reference function: 0 calls, 0 jmps, 0 LEAs, 0 pointer refs across the entire binary).

## Installation
- Copy `release/eboot.bin` over your decrypted Demon's Souls `eboot.bin` (back up your original first!).
- Or run the patcher script directly on your own `eboot.bin`:
```bash
python3 patch_demonsouls_eboot.py "/path/to/DemonsSouls/eboot.bin"
```
- Automatically creates `eboot.bin.bak` before patching. To revert:
```bash
python3 patch_demonsouls_eboot.py --restore "/path/to/DemonsSouls/eboot.bin"
```

## Building
```bash
./build.sh
```
