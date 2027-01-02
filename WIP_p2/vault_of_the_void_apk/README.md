# Vault of the Void (Android APK v2.6.55) Mod

Version is tracked in `VERSION` (currently `1.1`).

Patches `lib/arm64-v8a/libyoyo.so` (GameMaker Studio 2 YYC, ARM64), repacks with streaming low-RAM I/O, aligns with `zipalign -p -f 4`, and signs with `apksigner`.

## Features
1. **5x Souls Gain:** `gml_Script_Souls_Increase` (`0x02067134` & `0x0206718C`) calls `helper_souls_mult` (multiplies positive `REAL`/`INT32`/`INT64` soul gains by 5x using the engine's native `YYRValue::operator+=`).
2. **+1 Extra Card Draw per Turn:** `gml_Script_GameState_PlayerUpkeep` (`0x01BBDB00`) raises the start-of-turn hand refill target from `5.0` to `6.0`.
3. **+1 Max Energy Cap (5 → 6):** `obj_battle_ini_Create_0` (`0x0216C510`) raises `energy_max` from `5.0` to `6.0` (bank more purged/carryover energy; turn energy refill left vanilla).
4. **Free / Non-Consumed Potion Brews:** `gml_Script_Potion_Brew_Consume` (`0x0205F114`) skips deleting the brewed potion from `PLAYERRUN.potions` and clearing `PLAYERRUN.potion_brew`, so brewed potions trigger every battle without being consumed.

## Changelog
- **1.0:** Initial Android APK release (5x Souls, +1 Card Draw/turn, +1 Max Energy & +1 Energy/turn, Free/Non-Consumed Potion Brews).
- **1.1:** Rebalanced Energy: removed free `+1 Energy per turn` hook in `GameState_PlayerUpkeep` (`0x01BBA010`), keeping only `+1 Max Energy` cap (`5 → 6`).

## Security Pre-Check
- Audited `AndroidManifest.xml`, `classes*.dex`, `libPDALIFE.so`, and `assets/apkvision.config`: clean permissions (`INTERNET`, `ACCESS_NETWORK_STATE`, `BLUETOOTH`/`BLUETOOTH_CONNECT` for controllers), zero socket/shell imports in `libPDALIFE.so`, no spyware/malware, and no Pairip `SignatureCheck`. Original loader kept untouched.

## Output
- `release/VaultOfTheVoid_v2.6.55_mod1.1.apk`

## Rebuild
```bash
./build.sh --souls-mult 5
```
