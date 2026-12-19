# Dawncaster (Android APK v1.19.004) Mod

Version is tracked in `VERSION` (currently `1.0`).

Patches `lib/arm64-v8a/libil2cpp.so` (Unity IL2CPP v31, ARM64), keeps the original non-malicious ApkVision loader (`libstub.so`) untouched (`SignatureCheck.verifyIntegrity` in `classes.dex` already returns immediately), repacks with streaming low-RAM I/O, aligns with `zipalign -p -f 4`, and signs with `apksigner`.

## Features
1. **5x Gold Gain:** `PlayerHandler::ChangeGold` (`0x01922CAC`, positive gains only, clamped to the game's native `9999` cap; negative spending is untouched).
2. **+1 Extra Card Draw per Turn & +1 Max Hand Size:** `CombatHandler::DrawPhase` (`0x017AE75C`) and `PlayerHandler::PlayerMaxHandsize` (`0x0191DA28`).

## Changelog
- **1.0:** Initial Android APK release (5x Gold Gain, +1 Extra Card Draw per turn & +1 Max Hand Size).

## Security Pre-Check
- Audited `AndroidManifest.xml`, `classes*.dex`, `libAPKVISION.so`, and `libstub.so`: no spyware/malware, zero socket/shell imports in `libAPKVISION.so`, `BOOT_COMPLETED` is standard AndroidX WorkManager, and `INSTALL_PACKAGES` is Play Asset Delivery's receiver guard. Original loader kept untouched.

## Output
- `release/Dawncaster_v1.19.004_mod1.0.apk`

## Rebuild
```bash
./build.sh --gold-mult 5 --extra-draw 1
```
