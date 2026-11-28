# Bloodborne (Lantern Engine / shadPS4 v1.09) Natural HP Regen Patch

Version is tracked in `VERSION` (currently `1.0`).

Hooks `CSChrUpdatePostFragment::Execute` (`0x1A66B10`) in Bloodborne's decrypted `eboot.bin` to naturally regenerate **~2% Max HP / sec** (at 60fps; ~1%/sec at 30fps) while alive (`hp > 0 && hp < maxHp`).

## Changelog
- **1.0:** Initial Natural HP Regen (~2% Max HP / sec @ 60fps) via code cave at `0x130F2B0`; moved `patch_bloodborne_eboot.py` outside `release/` and added `VERSION` + `build.sh` outputting `release/eboot.bin`.

## Installation
- Copy `release/eboot.bin` over your decrypted Bloodborne `eboot.bin` (back up your original first!).
- Or run the patcher script directly on your own `eboot.bin`:
```bash
python3 patch_bloodborne_eboot.py "/path/to/Bloodborne/eboot.bin"
```
- Automatically creates `eboot.bin.bak` before patching. To revert:
```bash
python3 patch_bloodborne_eboot.py --restore "/path/to/Bloodborne/eboot.bin"
```

## Building
```bash
./build.sh
```
