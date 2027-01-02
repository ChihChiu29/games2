# HARMA (PC v2026.11.25) Configurable Mod (`version.dll`)

Version is tracked in `VERSION` (currently `1.3`).

Drop-in `version.dll` proxy + `harma_mod.ini` for **HARMA** (Unity 6 IL2CPP v39 x86_64, `GameAssembly.dll` PE timestamp `0x6B041AE7`). Leaves `GameAssembly.dll` untouched on disk and verifies every function prologue byte before hooking.

## Changelog
- **1.0:** Initial `version.dll` + `harma_mod.ini` release:
  1. **5x Gold** (`BattleSystem.PlayerSystem.Player::SetGold` @ `0x01668E00`: multiplies positive gold deltas only, clamped to `INT32_MAX`; spending untouched)
  2. **3x EXP** (`BattleSystem.PlayerSystem.Player::AddExpInternal` @ `0x01666510`: multiplies positive EXP gains, clamped to `INT32_MAX`)
  3. **+1 Extra Card Draw per Turn** (`PlayerCombatant::GetStartingDrawCount` @ `0x0165D500` & `GetTurnStartExtraDrawCount` @ `0x0165D9E0`; player only)
  4. **+2 Max Hand Size** (`PlayerCombatant::GetMaxHandSize` @ `0x0165CF30`; player only)
  5. **5 Starting Consumable/Potion Slots** (`InventorySystem.Inventory::ApplyOpenConsumableItemSlotCount` @ `0x01041A30`)
  6. **Flat-Price Alchemist Card Mutations** (`AlchemistSpecialOfferState::GetCardMorphSuccessCount` @ `0x00F03DD0`, `GetCardReversionSuccessCount` @ `0x00F03E00`, `GetCardTransmutationSuccessCount` @ `0x00F03E30` → `xor eax, eax; ret`)
  7. **Optional Shop & Alchemist Discount** (`RiftLevelDifficultyRuntimeState::ApplyShopAndAlchemistGoldRequirement` @ `0x009138B0`, default `0%`, configurable in `harma_mod.ini`)
  8. **Disable First-Time Battle Tutorials** (`HelpSystem.BattleHelpManager::EnqueueFirstTimeHelpRoutine` @ `0x010521C0` → `ret`)
- **1.1:** Independent audit fixes:
  - **Starting consumable slots now apply on fresh normal runs:** Hooked `InventorySystem.Inventory::.ctor` (`0x010448E0`) to call `ApplyOpenConsumableItemSlotCount` with `starting_consumable_slots` (previously only Rift slot-limit modifiers and save loads called `ApplyOpenConsumableItemSlotCount`).
  - **Hardened `DllMain` & hooking engine:** Guarded `fclose(g_log)` on `DLL_PROCESS_DETACH` with `reserved == NULL`, used atomic 8-byte `InterlockedExchange64` for hook jumps, and fixed `GetFileVersionInfoByHandle` 64-bit parameter widths.
- **1.2:** Added **3x Altar of Moon Rest Site uses** (`altar_moon_uses = 3` via `AltarOfMoonHandler::FinalizeSelectionButtonsForUpgrade` @ `0x00EF5EF0` & `DeactivateSelectionButtonsRoutine` @ `0x00EF5970`, any mix of Card Upgrade & Heal, Leave always available) and **Unlimited Card Removal at Altar of Sun** (`unlimited_card_removal = 1` via `AltarOfSunHandler::FinalizeSelectionButtonsForRemoval` @ `0x00EA8100`).
- **1.3:** Reset `g_last_moon_handler` / `g_moon_uses` on final Altar of Moon use to prevent heap-address reuse from reducing a subsequent Altar of Moon to 1 use.

## Installation & Usage
1. Copy `release/version.dll` and `release/harma_mod.ini` into your `HARMA.v2026.11.25/` folder (next to `HARMA.exe`).
2. Edit `harma_mod.ini` anytime before launching the game.
3. Launch `HARMA.exe` and check `harma_mod.log` to verify all hooks attached (`[OK]`).
4. To uninstall, delete `version.dll` (and optionally `harma_mod.ini` / `harma_mod.log`).

## Building
```bash
./build.sh
```
