# Slay the Spire 2 (Android Split-Mod APK: Official Launcher v0.1.15 + Standalone `AscensionClimbQoL.dll`)

Version is tracked in `VERSION` (currently `1.2`).

Unlike `game_mods/sts2_apk/` (which IL-patches `sts2.dll` directly), `sts2_split` keeps **100% untouched vanilla `sts2.dll` (v0.111.0)** inside `assets/payload/SlayTheSpire2.zip` (matching `sts2-android-compat v0.8.1` by exact SHA-256!) and packages our entire mod as a **standalone StS 2 Harmony mod** (`AscensionClimbQoL.dll` + `AscensionClimbQoL.json`) bundled in the APK.

On first launch, `BundledModBootstrap` (`classes21.dex`, hooked in `Sts2Application.onCreate()`) automatically:
1. Installs `AscensionClimbQoL.json` & `AscensionClimbQoL.dll` into `<filesDir>/mods/AscensionClimbQoL/`.
2. Enables `mod_settings.mods_enabled = true` in `<filesDir>/default/1/settings.save` (first install only — you can toggle the mod on/off anytime in the launcher's Mods menu, and stack it cleanly with other StS 2 mods!).

## Features (v1.0)
- **100% Vanilla `sts2.dll` (v0.111.0)** + clean official **Sts2MobileLauncher v0.1.15** + **sts2-android-compat v0.8.1** (zero ApkVision).
- **Standalone Harmony Mod (`AscensionClimbQoL.dll`):**
  - **Ascension Climb (`"Ascension 0 to 10, nonstop."`):** 4th Play button, A0 start, default-ON **Diverse (All Cards)** and **Colorless Cards** checkboxes, Act 3 → Act 1 loop A0→A10 (applying A4 `TightBelt` / A5 `AscendersBane` on threshold crossing), normal Victory after A10 (`DoubleBoss`), Save & Continue support.
  - **All 5 Characters & Play Modes (Daily + Custom) Unlocked** (cards/relics/epochs untouched).
  - **5x Gold**, **5 Starting Potion Slots**, **6 Cards Drawn Per Turn**, **Unlimited Flat-Price Shop Card Removal** (SOLD OUT when 0 removable cards remain), and **3x Rest Site Uses (Rest/Smith mix)**.

## Changelog
- **1.2:** Fixed three Ascension Climb Act-loop bugs found via full `sts2.dll` decompilation audit:
  - Reset `ActChangeSynchronizer._lastTransitioningActIndex = -1` on Act 3 → Act 1 loop (without this, `OnPlayerReady` rejected A1 Act 1 Boss Proceed because `actIndex (0) <= _lastTransitioningActIndex (2)` and permanently softlocked the run).
  - Cleared `RunState._mapPointHistory` on Act 3 → Act 1 loop so `CurrentMapPointHistoryEntry` and `GetHistoryEntryFor` track the new A+1 acts instead of returning the stale previous Act 3 Boss entry (which broke 3x Rest Site & room history recording in Act 1–2 of A1–A10).
  - Kept `RunState.CurrentActIndex` valid during `FadeOut()`/`ExitCurrentRooms()` by returning `RunManager.EnterAct(0)` directly from `EnterNextActLoopPatch.Prefix` instead of temporarily setting `_currentActIndex = -1`.
- **1.1:** Independent audit fixes:
  - Disambiguated `NSingleplayerSubmenu.OpenDailyScreen` Harmony patch overloads (`OpenDailyScreen(NButton)` & `OpenDailyScreen()`) plus explicit `NButton` arg types on `OpenCharacterSelect` / `OpenCustomScreen` so `Harmony.PatchAll` binds all 22 patch classes cleanly with zero `AmbiguousMatchException`.
  - Updated `BundledModBootstrap` to load & save `settings.save` through `ExtraSettingsRepository.loadSettingsJson()` / `saveSettingsJson()` so clean installs keep all 14 Android default graphics/display settings (`msaa: 0`, `vsync: "off"`, `fps_limit: 60`, etc.) while enabling `mod_settings.mods_enabled = true`.
  - Invoked `UpdateVisual()` in `ShopRemovalUsedPatch.Prefix` so merchant removal slot visuals always stay in sync.
- **1.0:** Initial split-mod StS 2 Android APK release (`release/SlayTheSpire2_v0.111.0_split1.0.apk`) with vanilla `sts2.dll`, standalone `AscensionClimbQoL.dll` Harmony mod, and `BundledModBootstrap` auto-installer.

## Output
- `release/SlayTheSpire2_v0.111.0_split1.2.apk` (`zipalign -p -f 4` & `apksigner` v1+v2+v3 signed)

## Rebuild
```bash
./build.sh
```
