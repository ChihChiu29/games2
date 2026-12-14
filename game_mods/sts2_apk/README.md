# Slay the Spire 2 (Android APK v0.111.0) Mod

Version is tracked in `VERSION` (currently `1.3`).

## Changelog
- **1.1:** 3x Gold (`Hook.ModifyGoldGained` relocated to `0x94FAC0`).
- **1.2:** Added **5 starting potion slots** (`Player.CreateForNewRun`) and **6 cards drawn per turn** (`CombatManager.<SetupPlayerTurn>d__102.MoveNext`).
- **1.3:** Migrated to Mono.Cecil IL patcher (`tools/Sts2Patcher/`) + official `zipalign` & `apksigner` (v1/v2/v3); upgraded to **5x Gold**, added **unlimited flat-price Card Removal at Shop** (`MerchantCardRemovalEntry` + `NMerchantCardRemoval`), and added **3 uses per Rest Site (any mix of Rest / Smith)** (`RestSiteSynchronizer`).

## Features (v1.3)
- **5x Gold** (`Hook.ModifyGoldGained`)
- **5 Starting Potion Slots** (`Player.CreateForNewRun`, vanilla 3)
- **6 Cards Drawn Per Turn** (`CombatManager.<SetupPlayerTurn>d__102.MoveNext`, vanilla 5)
- **Unlimited Flat-Price Card Removal at Shop** (`MerchantCardRemovalEntry.CalcCost` removes `+PriceIncrease * CardShopRemovalsUsed`; `ModHasRemovableCards` / `ModAfterRemovalUsed` keep removal stocked until 0 non-Eternal removable cards remain in deck, and mark it `SOLD OUT` immediately if none exist on shop entry or after the last removable card is removed)
- **3 Uses Per Rest Site (Rest / Smith Mix)** (`RestSiteSynchronizer.ModShouldDisableRemainingRestSiteOptions` keeps `HEAL` and `SMITH` available for up to 3 total uses per rest site in any mix; other options like `DIG` end the rest site as in vanilla unless `MiniatureTent` is held)

## Built APK
- `release/SlayTheSpire2_v0.111.0_mod1.3.apk` (5x Gold, 5 starting potion slots, 6 cards/turn, unlimited flat shop removal, 3x rest/smith; `zipalign -p -f 4` & `apksigner` v1+v2+v3 signed)

## Rebuild with Custom Values
```bash
./build.sh --mult 5 --potions 5 --draw 6 --campfire-uses 3
```

## Installing on Android
Uninstall the existing StS2 app first (back up your save if needed), then install `release/SlayTheSpire2_v0.111.0_mod1.3.apk`.
