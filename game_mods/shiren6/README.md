# Shiren the Wanderer 6 Plus (Android APK) — QoL Mod

Patches for *Shiren the Wanderer: The Mystery Dungeon of Serpentcoil Island Plus* (`com.spikechunsoft.shirenthewanderer6plus.ww`, Unity IL2CPP v31, ARM64).

## Features

1. **3x Gold (Gitan) Earn** — Inline patch in `UserState::AddGitan` (`.bsf::plm` @ `0x031F0528`, replacing the redundant duplicate static-init block at `0x031F0578..0x031F0587`) multiplying positive Gitan deltas (`w20 > 0`) by **3x** while leaving spending (`w20 <= 0`) untouched.
2. **3x Backpack Size (72 Slots)** — Patches `F7.Scripts.Dungeon.ItemBag..ctor` (`0x033D151C`: `mov w1, #72`), hooks `ItemBag::uoe` (`0x033D1514` → `0x031F0588`) so loaded saves automatically expand to **72 slots**, and patches `ccz::tny` (`0x032AA1C8`: `mov w1, #72`) so dungeon bag-size rules never shrink your backpack.
3. **Dialog Fast-Forward on X + Instant A Advance** — Rebinds `MessageBoxSysText.TextSkip` (`0x8b`) from `buttonSouth` to `buttonNorth` (`Button_X` on Virtual Pad / Switch / handhelds) across all 5 gamepad tables (`0x02EB6390`, `0x02F52330`, `0x02FD9C74`, `0x03061598`, `0x031705B0`), unlocks `TextSkip` in all dialogs (`0x038BCEF0` → `0x038BCF54`), and lets `A` skip text typing (`0x038BCEC8` → `0x038BCF54`).
4. **4KB-Aligned & APK Signature Scheme v2 Signed** — Repacked with `game_mods/common/apk_v2_sign.py`.

## Building

```bash
cd game_mods/shiren6
./build.sh
# Or customize:
python3 patch_shiren6_apk.py --gold-mult 3 --bag-size 72
```

Output: `release/Shiren6Plus_mod<VERSION>.apk`.

## Installing on Android

Uninstall the existing Shiren 6 app first (back up your save if needed), then install `release/Shiren6Plus_mod<VERSION>.apk`.

## Changelog

- **1.1** — Added dialog fast-forward on X (`buttonNorth`, unlocked for all dialogs) + instant A text-typing skip; fixed `ccz::tny` (`0x032AA1C8`) so dungeon bag-size rules never shrink the 72-slot backpack.
- **1.0** — Initial release: 3x Gold (Gitan) earn + 3x Backpack size (72 slots, auto-upgrading saves).
