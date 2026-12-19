# Monster Train (Android APK v2.3.9) Mod

Version is tracked in `VERSION` (currently `1.2`).

Patches `lib/arm64-v8a/libil2cpp.so` (Unity IL2CPP v31, ARM64), keeps the original non-malicious ApkVision loader (`libstub.so`) untouched (`SignatureCheck.verifyIntegrity` in `classes.dex` already returns immediately), repacks with streaming low-RAM I/O, aligns with `zipalign -p -f 4`, and signs with `apksigner`.

## Features
1. **5x Gold Gain:** `SaveManager::AdjustGold` (`0x019CD0C4`, positive gains only, int32-clamped; spending untouched).
2. **+1 Extra Card Draw per Turn & +1 Max Hand Size:** `SaveManager::GetStartOfTurnCards` (`0x019C2438`), `CardManager::GetMaxHandSize` (`0x0199D234`), and `BalanceData::GetMaxHandSize` (`0x018AB258`).
3. **3x Clan XP:** `BalanceData::GetClanXpFactor` (`0x018AB53C`, pure meta-progression unlock speedup with zero effect on combat difficulty).
4. **+2 Floor Capacity:** `SaveManager::GetCharacterCapacityPerFloor` (`0x019C23F8`) and `BalanceData::GetCharacterCapacityPerFloor` (`0x018AB504`) add `+2` pips of unit capacity per floor (5 → 7).

## Changelog
- **1.0:** Initial balanced Android APK release (3x Gold Gain, +1 Extra Card Draw & +1 Max Hand Size, 3x Clan XP).
- **1.1:** Added `+1 Floor Capacity` per floor (`SaveManager::GetCharacterCapacityPerFloor` & `BalanceData::GetCharacterCapacityPerFloor`).
- **1.2:** Increased Gold multiplier to `5x` and Floor Capacity bonus to `+2` per floor (5 → 7).

## Security Pre-Check
- Audited `AndroidManifest.xml`, `classes.dex`, `libAPKVISION.so`, and `libstub.so`: clean permissions (`INTERNET`, `ACCESS_NETWORK_STATE`, `FOREGROUND_SERVICE`, `CHECK_LICENSE`), no `DexClassLoader`, zero socket/shell imports in `libAPKVISION.so` and `libstub.so`, no spyware/malware. Original loader kept untouched.

## Output
- `release/MonsterTrain_v2.3.9_mod1.2.apk`

## Rebuild with Custom Values
```bash
./build.sh --gold-mult 5 --extra-draw 1 --xp-mult 3 --extra-capacity 2
```
