# Slay the Spire (Nintendo Switch) Mod & SuperXCI Builder

Version is tracked in `VERSION` (currently `1.16`).

Merges Base (`010026300BA4A000` v0) + Patched Update (`010026300BA4A800` v524288) into a single standalone trimmed **SuperXCI**.

## Changelog
- **1.0:** Initial Switch SuperXCI release with **3x Gold**, **5 starting potion slots**, and **6 cards drawn per turn** patched into Update `main` NSO (`BuildID C7FF904FC4340565D3DCEA804576F5148282C3DC`), merged with Base v0 into a single `.xci`.
- **1.1:** Added **Disable Tutorial by default** by changing all 11 FTUE tutorial default flags in `TipTracker::refresh()` from `false` to `true` (`NEOW_SKIP` and `NEOW_INTRO` left untouched; re-enableable via Settings → Reset Tutorials).
- **1.2:** Upgraded to **5x Gold**, added **Unlimited Flat-Price Card Removal at Shop**, **3x Rest/Smith per Rest Site**, and upgraded all 11 `TipTracker::refresh()` FTUE patches to `and w2, w0, #1` → `mov w2, #1` so tutorials stay disabled on existing saves too.
- **1.3:** Fixed handheld touchscreen **ConfirmButton / ProceedButton overlap** at rest sites.
- **1.4:** Deep audit & edge-case hardening:
  - Fixed a potential run-ending rest-site softlock with **Coffee Dripper + ≤2 upgradable cards** and stale `SmithOption` highlight after upgrading the last upgradable card (`helper_campfire_complete` dynamically queries `masterDeck.getUpgradableCards()`, calls `SmithOption::updateUsability(false)` when empty, and only reopens `CampfireUI` if at least one campfire option remains usable).
  - Restored **early Proceed exit** after Use #1/#2 on all input modes while preventing `ProceedButton` overlap with handheld touchscreen `ConfirmButton` or black fade screens via `CampfireUI::update` epilogue hook (`0x00AF13DC` → `0x02C98390`).
  - Shop Card Removal now enforces a flat **75g** base cost (`mov w8, #75` at `0x00C29DBC`, resetting pre-mod saves too) and automatically flips to `SOLD OUT` once 0 non-bottled purgeable cards remain (`0x00C2A350` → `0x02C98420`).
  - Placed the campfire state (`0x0559EE00`) inside existing mapped `.bss` slack (`0x0559EC18..0x0559F000`) so NSO0 `bss_sz` stays untouched, and updated `EdenStS1.4.zip` (`qt-config.ini` recent-file path updated to `mod1.4.xci`).
- **1.5:** Second independent audit fixes:
  - **Fixed Smith cancel `< 0.49s` race & premature fire audio cutoff:** Marked upgraded `CampfireSmithEffect` instances (`openedScreen = 2` at `0x00C9EC34`) so cancelled `CampfireSmithEffect` instances can never deduct a campfire use or reopen `CampfireUI` mid-action (`0x00C9E944`), and `RestRoom::cutFireSound()` only runs when all campfire uses are spent.
  - **Pre-mod save `purgeCost` reset & initial 0-card `SOLD OUT` on Shop entry:** Hooked `ShopScreen::init` (`0x00C27DA4` & `0x00C27F58`) so pre-mod mid-run saves clamp `purgeCost <= 75` before their first shop removal (and before discount relics), and entering a shop with 0 removable cards immediately displays `SOLD OUT`.
  - **NSO0 `module_name` header cleanup:** Zeroed `module_name_offset` when placing `.text` at `0x100`.
- **1.6:** Third independent audit fixes:
  - **`Dream Catcher` deferred campfire reopen & bidirectional `SmithOption` refresh:** Defers `CampfireUI::reopen()` while `Dream Catcher`'s `CardRewardScreen` is open (`AbstractDungeon::isScreenUp` GOT `0x04BC4800`, preventing `PeekButton` / controller focus overlap) and re-evaluates `SmithOption` bidirectionally (`false <-> true`, checking `ModHelper::isModEnabled("Midas")` and `AbstractRelic::canUseCampfireOption` for `Fusion Hammer`, plus `O(1)` `masterDeck._size` tracking for `FastCardObtainEffect`) so drafting an upgradable card when entering a campfire with 0 upgradable cards immediately enables `SmithOption` on Uses #2/#3.
  - **Preserved campfire crackling audio on Rest #1/#2:** Hooked `CampfireSleepEffect::$Ctor` (`0x00C9C58C` → `helper_sleep_cut_fire`) so `RestRoom::cutFireSound()` only runs on the final campfire use (`uses_left <= 1`), matching Smith #1/#2.
  - **Tutorial suppression persists across `Settings -> Reset Tutorials`:** Hooked `TipTracker::reset()` epilogue (`0x0098B0E4`) to tail-call `TipTracker::refresh()` (`0x00989A20`).
  - **NSO0 `module_name_size` (`+0x2C`) zeroed:** Zeroed both `module_name_offset` (`+0x1C`) and `module_name_size` (`+0x2C`) in the rebuilt Update `main` NSO0 header.

- **1.7:** Fixed top-bar UI overlap when holding **7 potion slots** (5 starting + 2 from Potion Belt): shifted `TopPanel.floorX` offset in `TopPanel::setPlayerName` (`0x00C74CC4`) from `310.0f` to `446.0f` (`mov w8, #0x43df0000`, dynamically scaled for custom `--potions > 3`), moving the stair/floor icon, floor counter, ascension indicator, and daily mods cleanly to the right of all 7 potion slots.
- **1.8:** Added **Ascension Climb** mode + **All Characters & Play Modes Unlocked**:
  - **Ascension Climb** (`"Ascension 0 to 20, nonstop."`): 4th Play menu panel (`P_LOOP` + red panel) that always starts at **Ascension 0** with two default-ON checkboxes on Character Select (**Diverse (All Cards)** and **Colorless Cards**, toggleable via touch/mouse or Switch **L** / **R** shoulder buttons). Beating Act 3 loops back to Act 1 keeping deck & relics with **no Endless Blights** and increments **Ascension +1** (`A0 -> A20`), ending in Victory after beating A20 (with Save & Continue support).
  - **Unlock all 4 characters & Play modes from the start** (Ironclad, Silent, Defect, Watcher + Daily Climb & Custom Mode; card/relic unlocks untouched).
- **1.9:** Independent ARM64 audit fixes for Ascension Climb: fixed `ldr w8, [x23]` before `scvtf s8, w8` in Play Menu 4-panel positioning and fixed all 13 single-precision `fmov Sd, Sn` encodings (`0x1E204000`) in Character Select rendering.
- **1.10:** Fixed Character Select Ascension Climb UI overlap: hid vanilla `renderAscensionMode` (`isAscensionModeUnlocked = false`) while in Ascension Climb, moved the header (`y = 118 * scale`) and two checkboxes side-by-side along the bottom (`y = 70 * scale`, `x = W/2 ± 200 * scale`, shown after picking a character) matching PC v1.17, and fixed `OPTION_TOGGLE` / `OPTION_TOGGLE_ON` texture size from 64×64 to native 32×32.
- **1.11:** Moved the Ascension Climb header and checkboxes to the open **middle-right** of Character Select (`x = W - 280 * scale`, `y = 690 / 610 / 530 * scale` with generous 80px spacing) so they never get buried under bottom UI even with Switch **Large Text** enabled.
- **1.12:** Fixed cropped checkbox texture (`OPTION_TOGGLE` / `OPTION_TOGGLE_ON` are full 64×64 textures, restoring `origin=32`, `size=64×64`, `src=64×64`) and enlarged both the checkbox icon (`1.25x` scale) and option labels (`1.05x` font scale) at `x = W - 320 * scale`, `y = 700 / 610 / 520 * scale`.
- **1.13:** Fixed Diverse & Colorless Cards checkboxes being wiped out on run start: moved `AbstractPlayer::customMods` + `ModHelper::set_Mods` + `ModHelper::clearNulls` setup from `CharacterSelectScreen::updateButtons` into `CardCrawlGame::getDungeon` (`H_get_dungeon_exordium`, `floorNum <= 0`) so it executes *after* `CardCrawlGame::update()`'s `ModHelper::setModsFalse()` and `AbstractPlayer::<init>`'s `customMods = null` and right *before* `Exordium::$Ctor` builds the card pools; also grants 1 orb slot (`masterMaxOrbs = 1`) to non-Defect characters when Diverse is checked.
- **1.14:** Golden Master audit fix: registered all 5 cached `java.lang.String` `.bss` slots (`0x0559EE30..0x0559EE50`) with BDWGC via `GC_add_roots` (`0x02B5C690`) inside `H_alloc_str` so garbage collection can never reclaim cached UI/mod-ID strings mid-session.
- **1.15:** Second independent red-team audit fix: added `ModHelper::clearNulls()` (`0x00968BE0`) in `H_load_save_tail` when continuing an Ascension Climb save so the `null` entry appended by `ModHelper::setMods` for `"AscensionClimb"` is stripped cleanly (preventing TopPanel daily-mod icon/hitbox offset and potential `NullPointerException`).
- **1.16:** Fixed Act 3 Boss Continue/Proceed button doing nothing during Ascension Climb (A0–A19): hooked `AbstractRoom::update` (`0x00AEA9E4` & `0x00AEAEDC` → `H_room_endless_x26`, scoped strictly to `TheBeyond`) so beating Act 3 Boss drops boss rewards and opens `COMBAT_REWARD`, and hooked `ProceedButton::update` (`0x00C4AE1C` → `H_proceed_beyond_branch`) to route directly to `goToTreasureRoom()` (`0x00C4AF64`) even when `screen != COMBAT_REWARD` (unsticking existing post-Boss-3 saves too).

## Output
- `release/EdenStS1.16.zip` (portable Eden bundle containing `EdenStS/game/SlayTheSpire_Switch_v524288_mod1.16.xci`)

## Rebuild with Custom Values
```bash
./build.sh --mult 5 --potions 5 --draw 6 --campfire-uses 3
```
