# Shiren the Wanderer 6 Plus (Android APK) — QoL Mod

Patches for *Shiren the Wanderer: The Mystery Dungeon of Serpentcoil Island Plus* (`com.spikechunsoft.shirenthewanderer6plus.ww`, Unity IL2CPP v31, ARM64).

## Features

1. **3x Gold (Gitan) Earn** — Inline patch in `UserState::AddGitan` (`.bsf::plm` @ `0x031F0528`, replacing the redundant duplicate static-init block at `0x031F0578..0x031F0587`) multiplying positive Gitan deltas (`w20 > 0`) by **3x** while leaving spending (`w20 <= 0`) untouched.
2. **3x Backpack Size (72 Slots)** — Patches `F7.Scripts.Dungeon.ItemBag..ctor` (`0x033D151C`: `mov w1, #72`), hooks `ItemBag::uoe` (`0x033D1514` → `0x031F0588`) so loaded saves automatically expand to **72 slots**, and patches `ccz::tny` (`0x032AA1C8`: `mov w1, #72`) so dungeon bag-size rules never shrink your backpack.
3. **Dialog & Cutscene Fast-Forward on Hold X + Instant A Advance** — Rebinds both `MessageBoxSysText.TextSkip` (`0x8b`, system popups) and `Event.Event_Message_Next` (`0x94` Slot 2, all NPC/town/story dialogues) to `buttonNorth` (`Button_X`) in Hold mode (`#3`) across all 5 gamepad tables, unlocks `TextSkip` in all dialogs (`0x038BCEF0` → `0x038BCF54`), lets `A` skip text typing (`0x038BCEC8` → `0x038BCF54`), and hooks all 23 `ActScriptSystem` `Time.get_deltaTime()` call sites through a 5x fast-forward helper (`0x038BCEF4`) so holding **X** speeds up scripted cutscenes/event animations 5x while leaving normal gameplay untouched.
4. **ApkVision Removal (`libstub.so`)** — Stubs (`ret`) the 9 ApkVision native entrypoints in `lib/arm64-v8a/libstub.so` (`apkvision/sVMbOPAtE.krjUyALI`, `apkvision/YnLbgyrEk.vPoUAvVoP`, and the `androidx/loader/app/services/*` update-checker/dialog handlers at `0x5DFD4`, `0x5F378`, `0x5F8F8`, `0x5FACC`, `0x5FCA0`, `0x67004`, `0x6A9DC`, `0x75670`, `0x76844`) to eliminate the ApkVision title/banner and update popup while keeping `UnityPlayerGameActivity` intact.
5. **4KB-Aligned & APK Signature Scheme v2 Signed** — Repacked with `game_mods/common/apk_v2_sign.py`.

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

- **1.5** — Removed ApkVision title/banner overlay and update-check popup dialog by stubbing all 9 ApkVision native entrypoints in `lib/arm64-v8a/libstub.so`.
- **1.4** — Added 5x cutscene/event animation fast-forward while holding X (`ActScriptSystem` `Time.get_deltaTime()` hooked across all 23 cutscene call sites via helper at `0x038BCEF4`); normal in-dungeon gameplay speed is completely untouched.
- **1.3** — Switched `MessageBoxSysText.TextSkip` (`0x8b`) and `Event.Event_Message_Next` (`0x94` Slot 2) trigger mode from `#1` (On-Press) to `#3` (Hold) across all 5 gamepad tables so holding X down continuously fast-forwards through entire conversations without repeated presses.
- **1.2** — Rebound `Event.Event_Message_Next` (`0x94` hold-slot) to `buttonNorth` (X) across all 5 gamepad tables so holding on-screen/gamepad X fast-forwards all NPC, town, and story/event dialogs (not just system popups).
- **1.1** — Added dialog fast-forward on X (`buttonNorth`, unlocked for all dialogs) + instant A text-typing skip; fixed `ccz::tny` (`0x032AA1C8`) so dungeon bag-size rules never shrink the 72-slot backpack.
- **1.0** — Initial release: 3x Gold (Gitan) earn + 3x Backpack size (72 slots, auto-upgrading saves).
