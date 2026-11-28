# Demon's Souls (PS5 Remake / KytyPS5) Natural HP Regen Patch

Version is tracked in `VERSION` (currently `1.0`).

Hooks `DemonsSoul::ChrInsMan::_UpdateChr_ByListsPre` (`0x34DA9E`) in Demon's Souls PS5's decrypted `eboot.bin` to naturally regenerate **~2% Max HP / sec** (at 60fps; ~1%/sec at 30fps) while alive (`hp > 0 && hp < maxHp`).

## Changelog
- **1.0:** Initial Natural HP Regen (~2% Max HP / sec @ 60fps) via code cave at `0x216300`; moved `patch_demonsouls_eboot.py` outside `release/` and added `VERSION` + `build.sh` outputting `release/eboot.bin`.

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
