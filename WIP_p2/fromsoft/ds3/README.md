# Dark Souls III (PC) QoL Mod (HP Regen + 2x Soul Drops + Drop Rate Boost)

Version is tracked in `VERSION` (currently `1.6`).

Drop-in Windows x64 proxy DLL (`dinput8.dll`) built against verified `DarkSoulsIII.exe` (v1.15.0) offsets. 100% data-only (zero `.text` code patches, Arxan-safe).

## Features
- **Natural HP Regeneration (~2% Max HP / sec)** while alive (`hp > 0 && hp < maxHp`). Press **F5** in-game to toggle on/off.
- **2x Soul Drops (`soul_multiplier = 2.0`):** Scales `NPC_PARAM_ST::getSoul` (`+0x28`) in RAM via `SoloParamRepository` (`0x4782838`), doubling enemy & boss soul drops (stacks with Covetous Silver Serpent Ring / Shield of Want / Symbol of Avarice; spending & bloodstains untouched).
- **Drop Rate Boost (`drop_rate_multiplier = 2.0`, ~+100 Item Discovery):** Scales luck-enabled `ITEMLOT_PARAM_ST::LotItemBasePoint01..08` (`+0x40`) and `cumulateLotPoint01..08` (`+0x50`, gated by `EnableLuck01..08` at `+0x92`) in RAM, doubling random enemy drop weights while leaving guaranteed/quest/chest drops untouched (stacks with Luck, Gold Serpent Ring, Crystal Sage's Rapier, Symbol of Avarice, and Rusted Coins).
- Configurable via `ds3_regen.ini`; logs to `ds3_regen.log`.

## Changelog
- **1.0:** Initial Natural HP Regen via `WorldChrMan` (`0x4768E78`).
- **1.1:** Added configurable **2x Soul Drops** (`NPC_PARAM_ST::getSoul`) and **2x Drop Rate / +100 Discovery equivalent** (`ITEMLOT_PARAM_ST` luck-enabled slots) via `SoloParamRepository` (`0x4782838`), 100% data-only & Arxan-safe.
- **1.2:** Added safe byte-by-byte `read_param_type()` (supports both fixed and `OffsetParamType` headers).
- **1.3:** Fixed two critical DS3 `PARAM` bugs: restored exact engine `PARAM` row-offset switch from `0x3B1F92` (DS3 `fmt2d=0x04/0x05` with `fmt2e=0` uses 32-bit row headers, not 64-bit!) and fixed `LotItemCategory` check (`0xFFFFFFFF` = None in DS3; `0` = Weapon!). Added `VirtualProtect` fallback for read-only param heap pages.
- **1.4:** Hardened after full binary audit: exact `ParamType` parser from `0x140E164E5` (handles 32-bit `ver=5` string offsets); atomic `InterlockedCompareExchange` HP updates; `baseMaxHp` (`+0xE0`) validation so Irithyll Dungeon Jailer HP drain never disables regen; `uint16_t` `LotItemBasePoint` + `cumulateLotPoint` (`+0x50`) scaling + `LotItemNum` (`+0x8A`) check; ModEngine `\dll` relative-path & self-chain guards; fractional `dt` regen + `50ms` foreground-gated `F5`; loader-lock-safe `DllMain` and all 6 `dinput8.dll` exports.
- **1.5:** Round-2 concurrency & edge-case hardening: pinned module (`GET_MODULE_HANDLE_EX_FLAG_PIN`) + `DllCanUnloadNow -> S_FALSE` + deferred INI loading out of `DllMain`; vtable & owner verification right before CAS (closes `ClearAllChr` `0x1408D35ED` freed-`DLHeap` window); `NaN`/locale/typo-safe `.ini` parser (eliminates LLVM `cmpnltpd` `NaN` corruption); deduplicated shared `PARAM` `data_off` rows + `pdata`-keyed ABA tracking + pity-only (`base_pt==0 && cum_pt>0`) & `item_id >= 0` support; `MEM_PRIVATE`-restricted fallback writes.
- **1.6:** Fixed critical v1.5 HP-regen regression caught by Round-3 independent audit: `PlayerIns + 0x1F90` (`mod_bag`) is a plain 0x200-byte pointer array with no vtable (`0x283ED48` was `ChrIns`'s vtable). Replaced the bogus `mod_bag` vtable check with `PlayerIns` vtable verification (`0x2846A38`, `.?AVPlayerIns@NS_SPRJ@@`) plus `player_ins + 0x1F90 == mod_bag` re-check in `ds3_dm_still_live_fast()`, and tightened trailing-garbage rejection in `parse_bool_ini()`.

## Installation
1. Copy `release/dinput8.dll` and `release/ds3_regen.ini` into your Dark Souls III `Game/` folder (next to `DarkSoulsIII.exe`).
2. **Play in Offline Mode** to avoid online softbans when using mods.
3. To uninstall, delete `dinput8.dll` (and `ds3_regen.ini` / `ds3_regen.log`).

## Building
```bash
./build.sh
```
*(You do not need `DarkSoulsIII.exe` present to rebuild.)*
