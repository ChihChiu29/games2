# Slay the Spire 2 (Android APK v0.111.0 + Shell v0.1.15) Mod

Version is tracked in `VERSION` (currently `1.8`).

## Changelog
- **1.1:** 3x Gold (`Hook.ModifyGoldGained` relocated to `0x94FAC0`).
- **1.2:** Added **5 starting potion slots** (`Player.CreateForNewRun`) and **6 cards drawn per turn** (`CombatManager.<SetupPlayerTurn>d__102.MoveNext`).
- **1.3:** Migrated to Mono.Cecil IL patcher (`tools/Sts2Patcher/`) + official `zipalign` & `apksigner` (v1/v2/v3); upgraded to **5x Gold**, added **unlimited flat-price Card Removal at Shop** (`MerchantCardRemovalEntry` + `NMerchantCardRemoval`), and added **3 uses per Rest Site (any mix of Rest / Smith)** (`RestSiteSynchronizer`).
- **1.4:** Upgraded Android shell app to official open-source **Sts2MobileLauncher v0.1.15** + **sts2-android-compat v0.8.1** (completely removing ApkVision's `libAPKVISION.so` and `AVConfig.json` wrapper), added **Ascension Climb** mode (`"Ascension 0 to 10, nonstop."`) via `Sts2ClimbMod.dll`, and unlocked **all 5 characters & Daily/Custom modes** from the start (leaving card/relic/epoch unlocks untouched).
- **1.5:** Independent audit fixes for Ascension Climb:
  - Repositioned all 4 `NSingleplayerSubmenu` buttons horizontally (`[-720,-390]`, `[-350,-20]`, `[+20,+350]`, `[+390,+720]`) so `AscensionClimbButton` never overlaps `CustomRunButton`.
  - Passed `DuplicateFlags` without `Signals` (`14`) when duplicating `_customButton` so tapping `AscensionClimbButton` never triggers `OpenCustomScreen`.
  - Delegated loop Act room generation to `RunManager.GenerateRooms()` so **Ascension 10 (`DoubleBoss`)** assigns the second Act 3 boss and Acts 2/3 receive `SharedAncients`.
- **1.8:** Independent audit fix: stopped setting `RunState._currentActIndex = -1` during `TryAdvanceAscensionClimb` and patched `RunManager.<EnterNextAct>` to jump directly to `EnterAct(0, true)` instead, preventing `ArgumentOutOfRangeException` (`Acts[-1]`) if `NMapBg.OnVisibilityChanged()` or TopBar Boss Icon reads `State.Act` during `FadeOut()` / `ClearScreens()`.
- **1.7:** Fixed two Ascension Climb Act-loop bugs found via full `sts2.dll` decompilation audit:
  - Reset `ActChangeSynchronizer._lastTransitioningActIndex = -1` on Act 3 → Act 1 loop so beating A1+ Act 1 Boss is not rejected and softlocked by `actIndex (0) <= _lastTransitioningActIndex (2)`.
  - Cleared `RunState._mapPointHistory` on Act 3 → Act 1 loop so `CurrentMapPointHistoryEntry` / 3x Rest Site / room history track the new A+1 acts instead of the stale previous Act 3 Boss entry.
- **1.6:** Independent audit IL fix in `Sts2Patcher`: mutated trailing `ret` instructions in-place to `ldarg.0` + appended `call`/`ret` in `InsertBeforeAllRets` so `leave`/`Finally.HandlerEnd` targets in `NCharacterSelectScreen.OnSubmenuOpened` and `SelectCharacter` land cleanly on our postfix hooks (instead of skipping them inside a `finally` block).

## Features (v1.6)
- **Clean Official Shell (`Sts2MobileLauncher v0.1.15` + `sts2-android-compat v0.8.1`):** Replaces the old `v0.1.9` ApkVision-wrapped shell with the latest official open-source launcher & compatibility pack; bundles the patched `assets/payload/SlayTheSpire2.zip` natively via `PayloadManager`.
- **Ascension Climb (`"Ascension 0 to 10, nonstop."`):**
  - 4th button on the Singleplayer Play menu (`NSingleplayerSubmenu`).
  - Always starts at **Ascension 0** (hides and locks `NAscensionPanel` to 0).
  - Two default-ON toggleable checkboxes on Character Select: **Diverse (All Cards)** and **Colorless Cards** (applied to both card rewards and merchant card pools).
  - Beating Act 3 on A0–A9 loops back to Act 1 with freshly generated Acts, keeping your deck & relics, incrementing **Ascension +1** (`A0 -> A10`, applying A4 `TightBelt` / A5 `AscendersBane` on threshold crossing), updating the top bar Ascension indicator, and ending in normal Victory after beating A10 (`DoubleBoss`), with Save & Continue persistence (`ascension_climb_state.json`).
- **All Characters & Play Modes Unlocked:** Ironclad, Silent, Regent, Necrobinder, Defect, Random, Daily Climb, and Custom Mode unlocked from the start (card/relic/epoch unlocks untouched).
- **5x Gold** (`Hook.ModifyGoldGained`)
- **5 Starting Potion Slots** (`Player.CreateForNewRun`, vanilla 3)
- **6 Cards Drawn Per Turn** (`CombatManager.<SetupPlayerTurn>d__102.MoveNext`, vanilla 5)
- **Unlimited Flat-Price Card Removal at Shop** (`MerchantCardRemovalEntry` + `NMerchantCardRemoval`)
- **3 Uses Per Rest Site (Rest / Smith Mix)** (`RestSiteSynchronizer`)

## Built APK
- `release/SlayTheSpire2_v0.111.0_mod1.8.apk` (Shell `v0.1.15` + Compat `v0.8.1` + all v1.8 gameplay mods; `zipalign -p -f 4` & `apksigner` v1+v2+v3 signed)

## Rebuild with Custom Values
```bash
./build.sh --mult 5 --potions 5 --draw 6 --campfire-uses 3
```

## Installing on Android
Uninstall the existing StS2 app first (back up your save if needed), then install `release/SlayTheSpire2_v0.111.0_mod1.3.apk`.
