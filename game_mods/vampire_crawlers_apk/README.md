# Vampire Crawlers (Android APK v1.7.1) Mod

Version is tracked in `VERSION` (currently `1.3`).

Patches `classes.dex` (re-sign signature check fix) and `lib/arm64-v8a/libil2cpp.so` (Unity IL2CPP v31, ARM64-only), keeps the original non-malicious ApkVision loader (`libstub.so`) untouched, repacks with streaming low-RAM I/O, aligns with `zipalign -p -f 4`, and signs with `apksigner` (v2/v3).

## Features
1. **Re-sign Startup Fix (Original Loader Preserved):** `classes.dex @ 0x002B90A4` (`com.pairip.SignatureCheck.verifyIntegrity`) bypasses the hardcoded ApkVision cert hash check (`if-nez v0, +0x12` → `goto +0x12; nop`) so the re-signed APK launches cleanly; `libstub.so` is kept 100% untouched.
2. **5x Gold / Coins:** `PlayerModel::AddCoins` (`0x0636D47C`, positive gains only, clamped to the game's native `0x7FF89EC0` cap).
3. **1x XP Gain (Vanilla):** `PlayerModel::AddXp` is left unpatched by default (configurable via `--xp-mult`).
4. **+2 Extra Card Draw & +2 Max Hand Size:** `PlayerStats::GetStartingDealCount` (`0x06254B84`) and `PlayerModel::TryGetCurrentMaxHandSize` (`0x0636DAB8`).
5. **Disable / Skip Tutorials:** `ProgressionSaveLoadManager::get_IsTutorialComplete` (`0x061F1AF4`), `ProgressionData::get_IsTutorialComplete` (`0x06586124`), `ProgressionData::get_IsWildCardTutorialComplete` (`0x0658612C`), and the inlined Wild Card tutorial check in `DestructibleCard::OnDestructibleBumped` (`0x062C7B48`) return `true`.

## Changelog
- **1.0:** Initial Android APK release (Remove ApkVision ads/redirects, 5x Coins, 3x XP, +1 Card Draw & Max Hand Size, Disable Tutorials).
- **1.1:** Independent audit fix: patched the inlined Wild Card tutorial check in `DestructibleCard::OnDestructibleBumped` (`0x062C7B48`: `ldrb w8, [x0, #0x61]` → `mov w8, #1`) so the Wild Card tutorial is also skipped on fresh saves.
- **1.2:** Fixed immediate crash on launch caused by `com.pairip.SignatureCheck.verifyIntegrity` checking the hardcoded ApkVision signing certificate hash (`pUso1WdZQcHTnWk3tPjkxplm3t5Besonhb2NyEDI0dg=`) against our re-signed APK; patched `verifyIntegrity` in `classes.dex` (`0x002B90A4`: `if-nez v0, +0x12` → `goto +0x12; nop`) and restored `libstub.so` to original untouched bytes.
- **1.3:** Rebalanced defaults: restored XP gain to 1x (vanilla) and increased extra card draw & max hand size from +1 to +2.

## Security Pre-Check
- Audited `AndroidManifest.xml`, `classes*.dex`, `libAPKVISION.so`, `libgpdeku.so`, and `libstub.so`: clean permissions (`INTERNET`, `ACCESS_NETWORK_STATE`, `FOREGROUND_SERVICE`, `CHECK_LICENSE`), no spyware/malware or third-party ad SDKs. The original ApkVision loader (`libstub.so`) is kept untouched per user preference to focus strictly on game modding.

## Output
- `release/VampireCrawlers_v1.7.1_mod1.3.apk`

## Rebuild with Custom Values
```bash
./build.sh --coin-mult 5 --xp-mult 1 --extra-draw 2
```
