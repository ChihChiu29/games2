# Magicraft (Android APK v1.2.45) Mod

Version is tracked in `VERSION` (currently `1.0`).

Patches verified unencrypted ARM64 functions in `lib/arm64-v8a/libil2cpp.so` (Unity IL2CPP, ARM64), keeps all original DEX/libs untouched, repacks with streaming low-RAM I/O, aligns with `zipalign -p -f 4`, and signs with `apksigner`.

## Features
1. **5x Gold / Coins:** `ChangeCoin` (`0x074349BC`, positive gains only, int32-clamped; spending untouched).
2. **5x Magic Crystals:** `ChangeMagicCrystal` (`0x07434FA8`, positive gains only, int32-clamped; meta-progression currency).
3. **2x Keys:** `ChangeKey` (`0x07434BD4`, positive gains only, int32-clamped).
4. **+30% Wand Max MP & +30% MP Recovery:** `WandMpTransaction::get_MaxMp` (`0x06DB5D38`, `* 1.30f`) and `ChangeMPCurrent` (`0x07435C28`, `+30%` on positive MP recovery; negative spell costs untouched).
5. **+10% Move Speed:** `GetCurrentMoveSpeed` (`0x071364AC`, `* 1.10f`).

## Changelog
- **1.0:** Initial balanced+moderate Android APK release (5x Gold, 5x Magic Crystals, 2x Keys, +30% Wand Max MP & MP Recovery, +10% Move Speed).

## Security Pre-Check
- Audited `AndroidManifest.xml`, `classes*.dex`, and native `.so` libraries: no ApkVision malware (`libAPKVISION.so` has zero socket/shell imports; no Pairip `SignatureCheck`). Source APK is the official CN Bilibili release (`com.bilibili.mfgy`) bundling Bilibili SDK, TapTap SDK, Bugly, MSA OAID, and Tencent TP (`libtprt.so`, `libthemis.so`), which request broad CN SDK permissions (Location, Phone State, Storage, Read Logs) — deny unnecessary runtime permissions in Android if prompted.

## Output
- `release/Magicraft_v1.2.45_mod1.0.apk`

## Rebuild with Custom Values
```bash
./build.sh --coin-mult 5 --crystal-mult 5 --key-mult 2 --mp-pct 30 --speed-pct 10
```
