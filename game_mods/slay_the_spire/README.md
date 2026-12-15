# Slay the Spire (PC / `desktop-1.0.jar`) Configurable Mod

Two separate version sequences:
- **Standalone Portable Zip (`VERSION`, currently `1.9`):** direct patch of `desktop-1.0.jar` packed into `release/StSv234p1.9.zip` (no loose `.jar` in `release/`).
- **ModTheSpire Mod (`mts_cheat_mod/VERSION`, currently `1.8`):** `@SpirePatch` mod packed into MTS zips (`release/StSv234p1.8_MTS.zip`, `release/StS_MTS_mods_only_v1.8.zip`, `release/StS_Android_Amethyst_v1.8.zip`).

## Standalone JAR Changelog (`VERSION`)
- **1.1:** Configurable `gold_multiplier` (`AbstractPlayer.gainGold`) + resizable window (`CardCrawlGame`, `DesktopLauncher`, `InputHelper`).
- **1.2:** Added configurable `starting_potion_slots` (default `5`) and `cards_per_turn` (default `6`) via `AbstractPlayer.initializeClass` (keeping all `1.1` changes), plus `VERSION` tracking and `release/desktop-<VERSION>.jar` output.
- **1.3:** Renamed config/log files from `sts_gold.ini`/`sts_gold.log` to `sts_cheat.ini`/`sts_cheat.log` (with fallback to `sts_gold.ini` if `sts_cheat.ini` is not present).
- **1.4:** Upgraded standalone `desktop-1.4.jar` (and packed `release/StSv234p1.4.zip` mirroring `StSv234p1.3.zip`) with **5x Gold** default, **Unlimited Flat-Price Card Removal at Shop** (`ShopScreen.purgeCard` + `ShopScreen.updatePurge`), **3x Rest/Smith per Rest Site** (`CampfireUI.<init>` + `CampfireSleepEffect.update` + `CampfireSmithEffect.update`, with working early Proceed), and **All 11 FTUE Tutorials Disabled** (`TipTracker.refresh`). All configurable in `sts_cheat.ini`.
- **1.5:** Fixed typo in `GoldMod.FTUE_KEYS`: `"BLOCK_TIP"` → `"BLOCK TIP"` (matching `TipTracker.BLOCK_TIP`'s actual string key with a space so the Block tutorial popup is also suppressed). Rebuilt `release/desktop-1.5.jar` and `release/StSv234p1.5.zip`.
- **1.6:** Deep audit fixes:
  - **Campfire `SmithOption` refresh & softlock guard:** Refreshes `SmithOption` (`usable = false`, `updateUsability(false)`) after upgrading the last upgradable card, and ends the campfire automatically if zero buttons remain usable (e.g. Coffee Dripper + 0 upgradable cards).
  - **Campfire `ProceedButton` overlap & fade-screen fix:** Hooked `CampfireUI.update()` (`onCampfireUpdate`) to hide `ProceedButton` (`phase = INCOMPLETE`) whenever a touchscreen option is selected (`touchOption != null`, preventing `ConfirmButton` overlap in Touchscreen Mode) or during the 0.5s option fade-out (`somethingSelected && !CampfireUI.hidden`, preventing `ProceedButton` from popping onto the sleep/smith black screen), while automatically restoring `phase = COMPLETE` whenever the campfire is idle/reopened (including after canceling Smith) so early Proceed always works.
  - **Shop Card Removal empty-deck guard:** Marks `purgeAvailable = false` (SOLD OUT) when zero removable non-bottled cards remain in `masterDeck`, and caps flat `purgeCost` at `75` even on pre-mod saves.
  - **Tutorial counter parity:** Also sets `TipTracker.energyUseCounter = 9` in `onTipTrackerRefresh()`.
- **1.7:** Second independent audit fixes:
  - **Fixed Smith cancel `< 0.49s` race & premature fire audio cutoff:** Tracked per-instance upgraded `CampfireSmithEffect` (`onCampfireSmithUpgraded` / `onCampfireSmithComplete`) so canceling Smith and clicking another campfire option within `< 0.49s` can never consume an extra use or reopen `CampfireUI` mid-action, and `RestRoom.cutFireSound()` only runs when all campfire uses are finished.
  - **Pre-mod save `purgeCost` reset & initial 0-card `SOLD OUT` on Shop entry:** Hooked `ShopScreen.init()` (`onShopInit`) so pre-mod mid-run saves with inflated `purgeCost > 75` clamp to `75` *before* their first shop removal (and before Courier / Membership Card / Smiling Mask discounts), and entering a shop with 0 removable cards immediately displays `SOLD OUT`.
  - **Extreme `< 1.333` (5:4) & `> 2.34` (32:9) startup resolution fix:** `GoldMod.onResize` restores `viewport.setWorldSize(Settings.WIDTH, Settings.HEIGHT)` and centers the camera before `viewport.update(width, height, false)`.
- **1.8:** Third independent audit fixes:
  - **Fixed controller cursor navigation on resized windows:** Redirected all 24 `Gdx.input.setCursorPosition(int, int)` caller classes through `GoldMod.setCursorPosition` so virtual hitbox coordinates inverse-project accurately through `FitViewport` to physical window pixels (`0px` round-trip drift with `fixMouse()`).
  - **Ascension 11+ `-1` potion slot parity:** `GoldMod.onInitPlayer` now applies Ascension 11's `-1` potion slot penalty (`5 -> 4` slots on A11+, matching Android and Switch).
  - **`Dream Catcher` deferred campfire reopen & bidirectional `SmithOption` refresh:** Defers `CampfireUI.reopen()` while `Dream Catcher`'s `CardRewardScreen` is open (preventing `PeekButton` overlap) and re-evaluates `SmithOption` bidirectionally (`false <-> true`, respecting `Fusion Hammer` / `Midas`) once the reward card is picked.
  - **Campfire Rest #1/#2 fire audio, `Reset Tutorials`, INI parser & overflow hardening, and `StSv234p1.8.zip` polish:** Kept campfire crackling audio alive across Rest #1/#2 (`CampfireSleepEffect.<init>`), hooked `TipTracker.reset()` so `Reset Tutorials` keeps FTUE popups suppressed, added per-line `try/catch` + inline `#`/`;` comment stripping in `GoldMod.init()`, clamped cumulative `player.gold` / `CardCrawlGame.goldGained` against `Integer.MAX_VALUE`, and updated `start.bat` (`cd /d "%~dp0"`, `-Xmx1G -Dsun.java2d.dpiaware=true`) and `config.json` in `StSv234p1.8.zip`.

- **1.9:** Fixed top-bar UI overlap when holding **7 potion slots** (5 starting + 2 from Potion Belt): patched `TopPanel.setPlayerName()` (`GoldMod.computeFloorX`) to shift `TopPanel.floorX` right dynamically based on `starting_potion_slots` (`310.0f` → `446.0f` at 5 slots, capped at `510.0f`), moving the stair/floor icon, floor counter, ascension indicator, and daily mods cleanly right of all potion slots.

## ModTheSpire Mod Changelog (`mts_cheat_mod/VERSION`)
- **1.4:** Added standalone ModTheSpire cheat mod (`mts_cheat_mod/` → `StSCheatMod.jar`) implementing all `sts_cheat.ini` + resizable window features via `@SpirePatch` so they work cleanly alongside character/expansion mods on clean `desktop-1.0.jar`.
- **1.5:** Made `StSCheatMod.jar` Android-safe (guarded `onResize`/`fixMouse` to Desktop-only and made `LwjglApplicationConfiguration` patch `optional = true` via reflection so it runs cleanly on **Slay the Amethyst** for Android). Packaged Android, full Windows, and mods-only zips.
- **1.6:** Fixed desktop free window resizing in `StSCheatMod.jar` by patching `DesktopLauncher.loadSettings` (`@SpirePostfixPatch`, `optional = true`) instead of `LwjglApplicationConfiguration.<init>`, which `DesktopLauncher.main` was overwriting with `config.resizable = false`.
- **1.7:** Fixed invisible loot items on resized desktop windows by patching `ScissorStack.calculateScissors` to project against `CardCrawlGame.viewport`'s fitted screen bounds (`screenX, screenY, screenWidth, screenHeight`) instead of full window dimensions. Repackaged `release/StSCheatMod-1.7.jar`, `release/StSv234p1.7_MTS.zip`, `release/StS_MTS_mods_only_v1.7.zip`, and `release/StS_Android_Amethyst_v1.7.zip`.
- **1.8:** Fixed top-bar UI overlap when holding **7 potion slots** (`TopPanel.setPlayerName` `@SpirePostfixPatch` → `GoldMod.onTopPanelSetPlayerName`), shifting `floorX`, `dailyModX`, `ascensionHb`, and `modHbs` right dynamically based on `starting_potion_slots`. Repackaged `release/StSCheatMod-1.8.jar`, `release/StSv234p1.8_MTS.zip`, `release/StS_MTS_mods_only_v1.8.zip`, and `release/StS_Android_Amethyst_v1.8.zip`.

## Settings (`sts_cheat.ini`)
- **`gold_multiplier = 5.0`** — multiplies all positive gold gains (Ectoplasm & negative amounts still behave normally).
- **`starting_potion_slots = 5`** — starting potion slots on new runs (vanilla = 3; A11+ = 4; max 12).
- **`cards_per_turn = 6`** — base cards drawn per turn (vanilla = 5; max 10).
- **`campfire_uses = 3`** — Rest/Smith uses per rest site (any mix; vanilla = 1).
- **`unlimited_flat_purge = true`** — unlimited card removal at Shop with flat base price (vanilla = false).
- **`disable_tutorial = true`** — disables all 11 FTUE tutorial popups (vanilla = false).

## Installation & Usage
1. Extract `release/StSv234p1.9.zip` and run `start.bat`.
   *(Or run `python patch_sts_jar.py "C:\path\to\desktop-1.0.jar"` to patch your existing jar in-place with an automatic `.bak` backup.)*
2. Edit `sts_cheat.ini` anytime before launching—no need to re-patch!
3. Check `sts_cheat.log` in the game folder to confirm `[StS Mod v1.9]` loaded your settings.

## Building
Update `VERSION` and run:
```bash
./build.sh
```
