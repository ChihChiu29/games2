# Slay the Spire (PC / `desktop-1.0.jar`) Configurable Mod

Two separate version sequences:
- **Standalone Portable Zips (`VERSION`, currently `1.22`):** direct patch of `desktop-1.0.jar` packed into two series (no loose `.jar` in `release/`):
  - **`release/StSv234p1.22.zip`** — Windows/Linux x86_64 only (`jre/` + `start.bat`).
  - **`release/StSv234D1.22.zip`** — **Dual Windows + Native Apple Silicon ARM64 macOS** (ZERO Rosetta 2: single `desktop-1.22.jar` for both OSes, Windows `jre/` + `start.bat`, and macOS `jre-mac/` Azul Zulu 8 `aarch64` + double-clickable `start.command` + `start.sh`).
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
- **1.10:** Added macOS support to the portable zip (`release/StSv234p1.10.zip`): bundled Adoptium Temurin 8 macOS x64 JRE under `jre-mac/` (preserving macOS bundle code signature & Unix executable permissions) and `start.sh` mirroring `start.bat` (auto-clears Gatekeeper quarantine, checks Rosetta 2 on Apple Silicon including M-series and MacBook Neo ARM64, and runs x86_64 Java 8 to match Slay the Spire's x86_64 `.dylib` native libraries).
- **1.11:** Fixed Unix permissions (`0755` for directories, `0644` for regular files) on entries repacked from the Windows reference zip and `start.bat` so `unzip` on macOS/Linux extracts readable, writable directories and files cleanly.
- **1.12:** Split into two portable series:
  - **`StSv234p1.12.zip` (`p` series):** restored to clean Windows/Linux x86_64 only (`jre/` + `start.bat`).
  - **`StSv234D1.12.zip` (`D` series):** **100% native Apple Silicon ARM64 macOS (no Rosetta 2)** — bundles Azul Zulu 8 `aarch64` JRE (`jre-mac/`) + `start.sh` and patches `desktop-1.12.jar` with native `arm64` macOS libraries (`libgdx`, `libgdx-freetype`, `liblwjgl`, `openal`, `libjinput-osx`, `libjnidispatch`), pure-Java `Matrix4.class` (from libGDX 1.12.1), and clean offline Steam fallback (removed x86_64-only `libsteamworks4j.dylib`).
- **1.13:** Added double-clickable `start.command` (`0755`) alongside `start.sh` in `StSv234D1.13.zip` so macOS users can launch directly from Finder without opening Terminal first.
- **1.14:** Made `StSv234D1.14.zip` truly **Dual-platform** (Windows + native Apple Silicon ARM64 macOS) by keeping Windows `jre/`, `_Redist/`, and `start.bat` alongside macOS `jre-mac/`, `start.command`, and `start.sh`, all sharing one cross-platform `desktop-1.14.jar`.
- **1.15:** Added new **"Ascension Climb"** game mode on the Play mode select screen (4th panel alongside Standard / Daily Climb / Custom):
  - Always starts at **Ascension 0** (Ascension selector locked off).
  - Adds two character-select checkboxes, **both ON by default** (deselectable): **Diverse (All Cards)** (also grants 1 Orb slot on non-Defect characters) and **Colorless Cards**.
  - Beating Act 3 loops back to Act 1 keeping your deck & relics with **no Endless Blights** and increments **Ascension +1** (`A0 → A1 → … → A20`), winning after beating **Ascension 20** (including the A20 double boss). Full Save & Continue support via `AbstractPlayer.customMods`.
- **1.16:** Audit fixes for Ascension Climb: updated `LocalVariableTypeTable` alongside `LocalVariableTable` in `_prepend_code`/`_append_before_final_return` (fixing `ClassFormatError` on `CardCrawlGame.getDungeon`), prevented `AscensionClimb` state leakage into Daily/Custom runs, and replaced `CharacterSelectScreen.updateAscensionToggle()` call cleanly so vanilla Ascension hitboxes never overlap the `Diverse`/`Colorless Cards` checkboxes.
- **1.17:** Shortened Ascension Climb panel description to `"Ascension 0 to 20, nonstop."` and unlocked all 4 characters (`UnlockTracker.isCharacterLocked` → `false`, leaving card/relic unlocks intact) and all Play modes (Daily Climb & Custom Mode unlocked on the Play menu from the start).
- **1.18:** Fixed macOS ARM64 `SIGSEGV` crash at `libgdx.dylib` `gdx2d_set_blend+0x0` in `StSv234D`: libGDX 1.12.1 changed `Gdx2DPixmap.setBlend`/`setScale` JNI signatures from `(I)V` to per-pixmap `(JI)V`. Added a 1.9.5-API-compatible `Gdx2DPixmap` bridge (`src/mac_compat/.../Gdx2DPixmap.java`) calling 1.12.1's `(JI)V` natives and updated Windows/Linux `gdx`/`gdx-freetype` natives in `StSv234D1.18.zip` to 1.12.1 as well so both Windows and macOS ARM64 share the exact same JNI ABI.
- **1.19:** Fixed macOS ARM64 `UnsatisfiedLinkError: SteamUtilsNative.createCallback` at `CardCrawlGame.create()` line 290 in `StSv234D`: added an offline-safe `SteamUtils` wrapper (`src/mac_compat/com/codedisaster/steamworks/SteamUtils.java`) that guards all `SteamUtilsNative` calls (constructor, `dispose`, `isSteamRunningOnSteamDeck`, `showFloatingGamepadTextInput`, etc.) behind `SteamAPI.isSteamRunning()`, leaving Windows Steam behavior untouched while allowing macOS ARM64 to reach the main menu cleanly without `libsteamworks4j.dylib`.
- **1.20:** Fixed macOS Retina (2x HiDPI) camera offset on startup (`GoldMod.onResize`): vanilla `CardCrawlGame.create()` initializes `camera.position` to `(Gdx.graphics.getWidth()/2, Gdx.graphics.getHeight()/2)` (`2x` on Retina) instead of `(Settings.WIDTH/2, Settings.HEIGHT/2)`. `GoldMod.onResize` now always centers `camera.position` at `(Settings.WIDTH/2, Settings.HEIGHT/2)` and calls `vp.update(width, height, true)`.
- **1.21:** Moved Ascension Climb header and Diverse / Colorless Cards checkboxes on Character Select to the open **middle-right** (`x = W - 320 * scale`, `y = 700 / 610 / 520 * scale`, matching Switch v1.15) and fixed the checkbox texture to full `64x64` (`1.25x` scale) so labels never overlap bottom UI or get cropped.
- **1.22:** Fixed Act 3 Boss Continue/Proceed button doing nothing during Ascension Climb (A0–A19): patched `AbstractRoom.update()` (`GoldMod.isEndlessOrClimbBeyond()`, scoped strictly to `TheBeyond`) so beating Act 3 Boss drops boss rewards and opens `COMBAT_REWARD`, allowing Proceed to enter the Boss Relic Chest and loop to Act 1 at `A+1`.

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
1. Extract the zip for your platform:
   - **Windows / Linux x86 only (`StSv234p1.17.zip`):** extract and run `start.bat`.
   - **Dual Windows + macOS Apple Silicon / MacBook Neo (`StSv234D1.17.zip` — native ARM64, no Rosetta 2):**
     - On **Windows:** run `start.bat`.
     - On **macOS (Apple Silicon):** double-click `start.command` in Finder (Right-click → Open on first run if prompted by Gatekeeper), or run `./start.sh` in Terminal.
   *(Or run `python patch_sts_jar.py "C:\path\to\desktop-1.0.jar"` to patch your existing jar in-place with an automatic `.bak` backup.)*
2. Edit `sts_cheat.ini` anytime before launching—no need to re-patch!
3. Check `sts_cheat.log` in the game folder to confirm `[StS Mod v1.17]` loaded your settings.

## Building
Update `VERSION` and run:
```bash
./build.sh
```
