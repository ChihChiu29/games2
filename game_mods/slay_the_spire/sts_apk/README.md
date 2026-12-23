# Slay the Spire (Android APK v2.6.1) Mod

Version is tracked in `VERSION` (currently `1.14`).

## Changelog
- **1.1:** 3x Gold (`AbstractPlayer::gainGold` @ `0x27248D0`).
- **1.2:** Added **5 starting potion slots** (`AbstractPlayer::<init>` @ `0x271F230`) and **6 cards drawn per turn** (`AbstractPlayer::initializeClass` @ `0x2720088`).
- **1.3:** Upgraded to **5x Gold**, added **Unlimited Flat-Price Card Removal at Shop** (`ShopScreen::purgeCard` @ VA `0x02B56C60` & `ShopScreen::updatePurge` @ VA `0x02B57214`), and **3x Rest/Smith per Rest Site**.
- **1.4:** Disabled **all 11 FTUE tutorial tips** in `TipTracker::refresh()` (`and w2, w0, #1` → `mov w2, #1` for `NO_FTUE`, `COMBAT_TIP`, `BLOCK_TIP`, `POWER_TIP`, `M_POWER_TIP`, `ENERGY_USE_TIP`, `SHUFFLE_TIP`, `POTION_TIP`, `CARD_REWARD_TIP`, `INTENT_TIP`, `RELIC_TIP`; leaves `NEOW_SKIP` & `NEOW_INTRO` intact; works on both fresh installs and existing saves).
- **1.5:** Enabled early **Proceed** at rest sites after use 1/2.
- **1.6:** Prevented touchscreen `ConfirmButton` / `ProceedButton` overlap at rest sites.
- **1.7:** Deep audit fixes:
  - **Restored early `Proceed` exit at campfires WITH zero touchscreen `ConfirmButton` overlap:** Hooked `CampfireUI::update` epilogue (`0x02A0BC88` → `helper_campfire_ui_update_tail`) to hide `ProceedButton` (`ProceedButton::hideInstantly`, `room.phase = INCOMPLETE`) whenever `touchOption != null` (`ConfirmButton` active) or during the 0.5s option fade-out (`!CampfireUI.hidden && somethingSelected`), while automatically restoring `room.phase = COMPLETE` whenever the campfire is open and idle after Use #1/#2 (including after canceling Smith).
  - **Eliminated Coffee Dripper + ≤2 upgradable cards campfire softlock & stale `SmithOption` state:** `helper_campfire_complete` refreshes `SmithOption` (`usable = false`, `SmithOption::updateUsability(false)`) when `masterDeck.getUpgradableCards()` becomes empty, and finishes the campfire immediately (`room.phase = COMPLETE`, no reopen) if zero buttons in `CampfireUI.buttons` remain usable.
  - **Shop Card Removal empty-deck guard & flat 75g reset:** Hooked `ShopScreen::updatePurge` (`0x02B57214` → `helper_shop_purge_done`) to set `purgeAvailable = (CardGroup::getGroupWithoutBottledCards(masterDeck.getPurgeableCards()).size() > 0)` so the slot cleanly flips to **SOLD OUT** once no removable cards remain, and set `ShopScreen::purgeCard` (`0x02B56C60`) to `mov w9, #75` so even pre-mod saves reset to 75g base cost.
  - **Stripped unpatched 32-bit `lib/armeabi-v7a/libSpire_ANDROID.so` (~50 MB):** Guarantees only the patched 64-bit `arm64-v8a` library can ever be loaded and reduces APK size by ~50 MB.
- **1.8:** Second independent audit fixes:
  - **CRITICAL — Relocated code cave out of live `nativePs4_GetLeaderboard` (`0x03AE1B10`) into dead `jsmn_parse` (`0x03AE41B0..0x03AE47FC`):** Sickhead's Android BRUTE port calls `nativePs4_GetLeaderboard` via `.rela.plt[21769]` (`PLT @ 0x03C64610`) from `ConsoleIntegration` whenever **Leaderboards** or **Daily Climb** is opened (even offline). Moving all cave helpers into `jsmn_parse` (verified 0 `.rela.plt`, 0 `.rela.dyn`, 0 raw pointer, and 0 branch references anywhere in the ELF) leaves `nativePs4_GetLeaderboard` 100% untouched.
  - **Fixed Smith cancel `< 0.49s` race & premature fire audio cutoff:** Marked upgraded `CampfireSmithEffect` instances (`openedScreen = 2` at `0x02BCF524`) so cancelled `CampfireSmithEffect` instances can never deduct a campfire use or reopen `CampfireUI` mid-action (`0x02BCF2BC`), and `RestRoom::cutFireSound()` only runs when all campfire uses are spent.
  - **Pre-mod save `purgeCost` reset & initial 0-card `SOLD OUT` on Shop entry:** Hooked `ShopScreen::init` (`0x02B5493C` & `0x02B54ABC`) so pre-mod mid-run saves clamp `purgeCost <= 75` before their first shop removal (and before discount relics), and entering a shop with 0 removable cards immediately displays `SOLD OUT`.
  - **Formal ELF `.bss` bounds (`+0x90`) & `classes3.dex` cleanup:** Extended `PT_LOAD[4].p_memsz` and `.bss` `sh_size` to `0x03F5F410` so `0x03F5F400..0x03F5F407` lies formally inside `p_memsz`, and stripped all 47 dead ApkVision LGL Mod Menu `Lcom/android/support/*` classes from `classes3.dex` via `d8`.
- **1.9:** Third independent audit fixes:
  - **`Dream Catcher` deferred campfire reopen & bidirectional `SmithOption` refresh:** Defers `CampfireUI::reopen()` while `Dream Catcher`'s `CardRewardScreen` is open (`AbstractDungeon::isScreenUp` @ `0x03E891C8`) and re-evaluates `SmithOption` bidirectionally (`false <-> true`, checking `ModHelper::isModEnabled("Midas")` and `AbstractRelic::canUseCampfireOption` for `Fusion Hammer`, plus `O(1)` `masterDeck._size` tracking for `FastCardObtainEffect`) so drafting an upgradable card when entering a campfire with 0 upgradable cards immediately enables `SmithOption` on Uses #2/#3.
  - **Preserved campfire crackling audio on Rest #1/#2:** Hooked `CampfireSleepEffect::$Ctor` (`0x02BCCEDC` → `helper_sleep_cut_fire`) so `RestRoom::cutFireSound()` only runs on the final campfire use (`uses_left <= 1`), matching Smith #1/#2.
  - **Tutorial suppression persists across `Settings -> Reset Tutorials`:** Hooked `TipTracker::reset()` epilogue (`0x02894364`) to tail-call `TipTracker::refresh()` (`0x02892950`).
- **1.10:** Shifted `TopPanel.floorX` offset (`0x02BA5068`: `310.0f` → `446.0f`, `+136px`) so 7 potion slots (5 starting + 2 from Potion Belt) no longer overlap the floor/stair icon, ascension indicator, or daily mods.
- **1.11:** Added **Ascension Climb** mode (`"Ascension 0 to 20, nonstop."`) + unlocked all 4 characters (`UnlockTracker::isCharacterLocked` → `false`, card/relic unlocks intact) and all Play modes (Daily Climb & Custom Mode) via dead-function cave `stb_vorbis_decode_frame_pushdata` (`0x03AD0F20..0x03AD17EC`) + `.bss` `0x03F5F420..0x03F5F47F`:
  - Adds **Ascension Climb** as a 4th Play menu panel (`P_LOOP` + red background).
  - Always starts at **Ascension 0** with two toggleable checkboxes **ON by default** on Character Select (**Diverse (All Cards)** and **Colorless Cards**).
  - Beating Act 3 loops to Act 1 keeping deck & relics with **no Endless Blights** and increments **Ascension +1** (`A0 → A20`), ending in Victory at A20 (with full Save & Continue support).
- **1.12:** Independent ARM64 audit fixes in Ascension Climb cave: fixed `stp/ldp x9, x10` (`H_endless_or_climb_w8`), `str/ldr d11, [sp, #0x10]` & `ldr w8, [x23]; scvtf s9, w8` (`H_play_panels_finish`), and `str/ldr x2, [sp, #0x20]` (`H_get_dungeon_exordium`).
- **1.13:** Added Diverse orb slot grant (`player->masterMaxOrbs = 1` when Diverse is checked and `masterMaxOrbs == 0`) in `H_get_dungeon_exordium` so non-Defect characters can channel Defect orbs during Ascension Climb, matching PC v1.17 and Switch v1.13.
- **1.14:** Fixed Act 3 Boss Continue/Proceed button doing nothing during Ascension Climb (A0–A19): hooked `AbstractRoom::update` (`0x02A0499C` & `0x02A04E38` → `H_room_endless_x26`, scoped strictly to `TheBeyond`) so beating Act 3 Boss drops boss rewards and opens `COMBAT_REWARD`, and hooked `ProceedButton::update` (`0x02B790AC` → `H_proceed_beyond_branch`) to route directly to `goToTreasureRoom()` (`0x02B791E4`) even when `screen != COMBAT_REWARD` (unsticking existing post-Boss-3 saves too!).

## Built APK
- `release/SlayTheSpire_v2.6.1_mod1.14.apk` (5x Gold, 5 starting potion slots with shifted `floorX` for 7-potion Potion Belt layout, 6 cards/turn, unlimited flat-price shop card removal, 3x Rest/Smith at campfires with early Proceed & softlock protection, all FTUE tutorials disabled, all 4 characters & Play modes unlocked, and Ascension Climb A0→A20 mode; 4KB/16KB-aligned & APK v1/v2/v3 signed)

## Rebuild with Custom Values
```bash
./build.sh --mult 5 --potions 5 --draw 6 --campfire-uses 3
```

## Installing on Android
Uninstall any existing StS app signed with a different key first (back up your save if needed), then install `release/SlayTheSpire_v2.6.1_mod1.14.apk`.
