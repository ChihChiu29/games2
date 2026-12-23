# Bloodborne (Lantern Engine / shadPS4 v1.09) QoL Mod (HP Regen + 2x Blood Echoes + +100 Discovery)

Version is tracked in `VERSION` (currently `1.4`).

Patches Bloodborne's decrypted `eboot.bin` (CUSA03173 v1.09) with:
- **Natural HP Regen:** ~2% Max HP / sec (at 60fps; ~1%/sec at 30fps) while alive (`hp > 0 && hp < maxHp`) via `ChrIns::Update` → `SprjChrDataModule::Update` (`0x18CA33F` → `0x01B2FF0`, gated to the local `PlayerIns*`).
- **2x Blood Echoes:** Doubles the `soulRate` float in `PlayerIns::AddSoul` (`0x18FC66B` → `0x01B30C0`, `applyRate == true` path only) so enemy & boss kills give **2x Blood Echoes** (stacks multiplicatively with Moon Runes; spending, Coldblood items, and bloodstain recovery are untouched).
- **+100 Discovery:** Adds `+1.0f` (`+100` Discovery, equivalent to a permanent Tier 3 Eye Rune) to both the ItemLot drop roller (`0x158191B` → `0x01B30E0`) and the Status screen Discovery display (`0x1581A1B` → `0x01B3110`), stacking with Arcane, Eye Runes, and Milkweed Rune.

## Changelog
- **1.0:** Initial Natural HP Regen (~2% Max HP / sec @ 60fps) via code cave at `0x130F2B0`; moved `patch_bloodborne_eboot.py` outside `release/` and added `VERSION` + `build.sh` outputting `release/eboot.bin`.
- **1.1:** Added **2x Blood Echoes** and **+100 Discovery** (ItemLot + Status UI).
- **1.2:** Moved all 4 caves from `0x130F2B0` (which had 6 `LEA` references) to `0x01B2FF0..0x01B313F` (576-byte truly zero-reference function) and switched counter comparison to unsigned `jb`.
- **1.3:** Fixed critical HP Regen hook bug (`0x1A66B10` was `DLRuntimeClassImpl::DeleteObject`, never called per frame!) by moving Hook 1 to `ChrIns::Update` → `SprjChrDataModule::Update` (`0x18CA33F`, gated by `r14 == WorldChrMan->PlayerIns`), moved `.bss` counter strictly inside `PH[1]` `p_memsz` at `0x53E5B3C` (`.got.plt`→`.bss` 16B alignment gap), and switched Hook 4 (`0x1581A1B`) to frameless `jmp`.
- **1.4:** Kept 20-frame `.bss` counter ticking steadily while alive (before `hp < maxHp` check so phase never freezes at full HP), and hardened `patch_bloodborne_eboot.py` to verify cave bytes on `"Already patched!"` and reject partially-patched binaries before creating `.bak`.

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
