# Demon's Souls (PS5 Remake / KytyPS5) QoL Mod (HP/MP Regen + 2x Souls + +100 Item Discovery)

Version is tracked in `VERSION` (currently `1.8`).

Patches Demon's Souls PS5's decrypted `eboot.bin` with:
- **Natural HP Regen:** ~2% Max HP / sec (at 60fps; ~1%/sec at 30fps) while alive (`hp > 0 && hp < maxHp`) via `PlayerIns::Update` → `ChrIns::UpdateStamina` (`0x374EE6` → `0x0DC2C0`).
- **Natural MP Regen:** ~2% Max MP / sec (at 60fps; ~1%/sec at 30fps) while alive (`hp > 0 && mp < maxMp`).
- **2x Soul Drops:** Doubles `SpecialEffect::GetSoulRate()` (`0x3DDA40`, hooked at `0x37A8CB` → `0x0DC390` inside `PlayerIns::AddSoul`) so enemy & boss soul drops give **2x souls** (stacks with Ring of Avarice / Silver Bracelets; spending souls and bloodstain recovery are untouched).
- **+100 Item Discovery:** Adds `+1.0f` (`+100` Item Discovery) inside `CalcItemDiscoveryRate()` (`0x3018A0`, hooked at `0x301926` → `0x0DC3B0`), affecting both enemy drop rolls (`0x2970EA`/`0x2970F6`) and the Status screen **Item Discovery** display without altering the Luck stat.

## Changelog
- **1.0:** Initial Natural HP Regen via `_UpdateChr_ByListsPre` (`0x34DA9E`).
- **1.1:** Moved hook to `PlayerIns::Update` → `ChrIns::UpdateStamina` (`0x374EE6`, guaranteed per-frame player tick) and added **Natural MP Regen** via `ChrIns::SetMp` (`0x3259E0`, `MP` at `+0x71C`, `MaxMP` at `+0x720`).
- **1.2:** Replaced `0x33717A0` (live global) with `0x26DBFF0` (which was inside `PH[3]` / `PT_GNU_RELRO` read-only segment).
- **1.3:** Moved `.bss` frame counter to `0x278B650` (verified unreferenced `.data`→`.bss` alignment padding inside `PH[7]` writable RW segment, outside `PT_GNU_RELRO`).
- **1.4:** Moved code cave from `0x216300` (which was invoked via console callback `0x230BD1` on map change!) to `0x11A010`.
- **1.5:** Added **2x Soul Drops** (`0x37A8CB`, doubling `GetSoulRate()` via `vaddss xmm0, xmm0, xmm0`).
- **1.6:** Initial Item Discovery hook (incorrectly hooked `GetLuck` at `0x455450`).
- **1.7:** Fixed Item Discovery hook to target `CalcItemDiscoveryRate()` (`0x301926`, adding `+1.0f` from `.rodata` `0x237E124` for a clean `+100` Item Discovery without modifying Luck).
- **1.8:** Moved all 3 caves from `0x11A010` (which had a `TeamAI -> Blackbord` debug-menu conditional tail-jump `0x11A003: jne 0x11A010`) to `0x0DC2C0..0x0DC3BF` (560-byte function `0x0DC2C0..0x0DC4F0` verified to have 0 `call`/`jmp`/`Jcc`/`LEA`/`DT_RELA` refs across the entire binary), and hardened patcher cave-byte idempotency checks.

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
