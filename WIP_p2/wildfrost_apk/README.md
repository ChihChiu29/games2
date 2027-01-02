# Wildfrost Android Mod (`v1.2.4`)

ARM64 (`lib/arm64-v8a/libil2cpp.so`, IL2CPP v31) gameplay mod for **Wildfrost v1.2.4** (`Wildfrost-v1.2.4-unlocked-apkvision.apk`).

## Features
1. **5x Blings (Gold)** — Multiplies positive Bling gains by `5x` (int32-clamped; spending untouched).
2. **+1 Hand Size / Draw** — Draws `7` cards per Redraw Bell instead of `6` (stacks with charms/bells).
3. **+1 Charm Slot per Card** — Raises the charm limit per charmable card by `+1` (`3 -> 4`; preserves `0`-slot uncharmable cards, crowns, and tokens).
4. **+1 Companion Limit** — Raises the active companion limit in your deck from `3` to `4` on new runs.

## Security Pre-Check
- Audited `AndroidManifest.xml`, `classes.dex`, `libAPKVISION.so`, and `libstub.so` before patching.
- Clean permissions (`INTERNET`, `ACCESS_NETWORK_STATE`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_DATA_SYNC`, `WAKE_LOCK`, `CHECK_LICENSE`); no spyware/malware, no `DexClassLoader`, zero socket/shell imports in native wrappers.
- `com.pairip.SignatureCheck.verifyIntegrity` in `classes.dex` already begins with `return-void`, so `classes.dex` and `libstub.so` are kept 100% untouched.

## Binary Patch Map (`lib/arm64-v8a/libil2cpp.so`)
- **Code Cave:** `CommandBattleWin::Run` @ `0x00F66B58` (`ret` at `0x00F66B58`, cave `0x00F66B5C..0x00F66B9F`, 68 bytes used of 260 available; 0 external branches into cave).
- **5x Blings:** `Character::GainGold` @ `0x00F55DE4` (`mov w20, w1` -> branch to `0x00F66B5C`).
- **+1 Hand Size:** `Events::GetHandSize` @ `0x00E9004C` (`mov w0, w19` -> `add w0, w19, #1`).
- **+1 Charm Slot:** `CardUpgradeData::CheckSlots` @ `0x00E6BF04` (`cmp w20, w19` -> branch to `0x00F66B8C`, only on `type == 1` Charm path, guarded `w19 > 0`).
- **+1 Companion Limit:** `PlayerData::.ctor` @ `0x00E32064` (`mov w8, #3` -> `mov w8, #4`).

## Build
```bash
./build.sh
```
Outputs `release/Wildfrost_v1.2.4_mod<VERSION>.apk` (zipaligned and v1/v2/v3 signed).

## Changelog
- **1.0** — Initial release: 5x Blings, +1 Hand Size, +1 Charm Slot per card, +1 Companion Limit (ARM64).
