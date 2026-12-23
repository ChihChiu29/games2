# Slay the Amethyst (StS 1 ModTheSpire Android Launcher v2.0.2) + Ascension Climb & QoL Mod

Version is tracked in `VERSION` (currently `1.3`).

Bundles the clean official open-source **[SlayTheAmethyst v2.0.2](https://github.com/ModinMobileSTS/SlayTheAmethystModded/releases/tag/v2.0.2)** Android ModTheSpire launcher (`io.stamethyst`) with:
1. Clean vanilla `desktop-1.0.jar` (`assets/bundled/desktop-1.0.jar`) — auto-imported on first launch so you don't have to hunt for it on your phone, while remaining 100% compatible with `StsDesktopJarPatcher`, `ModTheSpire`, `BaseMod`, `StSLib`, and Steam Workshop mods.
2. **`AscensionClimbQoL.jar`** (`assets/bundled/AscensionClimbQoL.jar`) — our full StS 1 PC v1.17 feature set cleanly converted into a genuine standalone **ModTheSpire** mod (`@SpirePatch`, zero BaseMod dependency), auto-installed into `mods_library/` and enabled on first launch (toggleable on/off in the launcher's Mods menu, and stackable with Downfall / Packmaster / Workshop mods!).

## Changelog
- **1.3:** Fixed Act 3 Boss Continue/Proceed button doing nothing during Ascension Climb (A0–A19): added `AbstractRoomEndlessPatch` on `AbstractRoom.update()` (scoped strictly to `TheBeyond`) so beating Act 3 Boss drops boss rewards and opens `COMBAT_REWARD`, allowing Proceed to enter the Boss Relic Chest and loop to Act 1 at `A+1`.
- **1.2:** Moved Ascension Climb header and Diverse / Colorless Cards checkboxes on Character Select to the open **middle-right** (`x = W - 320 * scale`, `y = 700 / 610 / 520 * scale`, `420×72` hitboxes) and fixed the checkbox texture to full `64×64` (`1.25x` scale) matching PC v1.21 and Switch v1.15.
- **1.1:** Independent audit fixes:
  - Recompute `ShopScreen.actualPurgeCost` (preserving Smiling Mask / Courier / Membership Card discounts) after clamping `ShopScreen.purgeCost = 75` in both `onShopInit` and `onShopPurgeCardPostfix` so 2nd+ removals in the same shop stay flat 75g instead of ramping to 100g.
  - Replaced hardcoded `FTUE_KEYS` strings with `TipTracker.*` constants, fixing `"BLOCK_TIP"` -> `TipTracker.BLOCK_TIP` (`"BLOCK TIP"`).
- **1.0:** Initial Slay the Amethyst v2.0.2 bundled APK release:
  - Converted all StS 1 PC v1.17 features into a standalone ModTheSpire mod (`AscensionClimbQoL.jar`):
    - **Ascension Climb** (`"Ascension 0 to 20, nonstop."`): 4th Play panel, A0 start, default-ON **Diverse (All Cards)** (with `masterMaxOrbs = 1` orb slot) and **Colorless Cards** checkboxes, Act 3 → Act 1 loop A0→A20 without Endless Blights, normal Victory at A20, Save & Continue support.
    - **All 4 characters & Play modes (Daily + Custom) unlocked** from the start (cards/relics untouched).
    - **5x Gold**, **5 starting potion slots** (with shifted `TopPanel.floorX` for 7-slot Potion Belt), **6 cards/turn**, **unlimited flat 75g Shop Card Removal**, **3x Rest/Smith per campfire**, and **all 11 FTUE tutorial tips disabled**.
  - Added `BundledPayloadBootstrap` (`classes4.dex`, hooked in `StsApplication.onCreate()`) to auto-install `desktop-1.0.jar` and `AscensionClimbQoL.jar` on first launch.

## Output
- `release/SlayTheAmethyst_v2.0.2_mod1.3.apk` (`zipalign -p -f 4` & `apksigner` v1+v2+v3 signed)

## Rebuild
```bash
./build.sh
```
