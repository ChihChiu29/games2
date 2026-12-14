# Pirates Outlaws (Android APK v4.13) Mod

Version is tracked in `VERSION` (currently `1.3`).

Applies the same gameplay patches as `pirates_outlaws_switch` to `lib/arm64-v8a/libil2cpp.so` (Unity IL2CPP v31), aligns with `zipalign -p -f 4`, and signs with `apksigner` (v1 + v2 + v3).

## Changelog
- **1.0:** Initial Android APK release matching the Switch mod:
  1. **3x In-Run Coins** (gains only; shop/tavern/reroll spending untouched)
  2. **+1 Card Draw per turn** (cap raised from 6 → 7)
  3. **Always-On "Skip" button** on reward screens
  4. **+2 Relic Slots** (vanilla 5 → 7, native UI maximum)
  5. **No Sailing AP Drain** (0 AP cost when moving between map nodes)
- **1.1:** Added **Disable Tutorial** — skips the forced launch tutorial battle (`0x0055B3BC` → `nop`, marking tutorial finished) and silences all 7 in-game tutorial popup methods (`ret`).
- **1.2:** Shifted the Reward screen **Skip** button down by `110` UI units (`y -= 110.0f`, idempotent via `z = 1.0f` sentinel in `Transform.localPosition`) so it no longer overlaps the coin counter.
- **1.3:** Removed ApkVision startup website redirect/toast (`apkvision/YnLbgyrEk.vPoUAvVoP(Context)V` @ `0x00090684` → `ret`) and floating promo banner (`apkvision/sVMbOPAtE.krjUyALI(Activity)V` @ `0x0008f4b0` → `ret`) in `lib/arm64-v8a/libstub.so`.

## Output
- `release/PiratesOutlaws_v4.13_mod1.3.apk`

## Rebuild
```bash
./build.sh --mult 3
```
