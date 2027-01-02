# Elden Ring (PC) QoL Mod (HP & FP Regen + 2x Rune Drops + Drop Rate Boost)

Version is tracked in `VERSION` (currently `1.4`).

Drop-in Windows x64 proxy DLL (`dinput8.dll`) built against verified `eldenring.exe` (1.12+ / Shadow of the Erdtree) offsets. 100% data-only (zero `.text` code patches, Arxan-safe).

## Features
- **Natural HP & FP Regeneration (~2% Max HP & FP / sec)** while alive (`hp > 0`). Press **F5** in-game to toggle on/off.
- **2x Rune Drops (`rune_multiplier = 2.0`):** Scales `NPC_PARAM_ST::getSoul` (`+0x2C`) in RAM via `SoloParamRepository` (`0x03D81EE8`), doubling enemy & boss Rune drops (stacks with Gold Scarab / Gold-Pickled Fowl Foot; spending & rune recovery untouched).
- **Drop Rate Boost (`drop_rate_multiplier = 2.0`, ~+100 Discovery):** Scales luck-enabled `ITEMLOT_PARAM_ST::lotItemBasePoint01..08` (`+0x40`, gated by `enableLuck01..08` at `+0x92`) in RAM, doubling random enemy drop weights while leaving guaranteed/boss/chest/map drops untouched (stacks with Arcane, Silver Scarab, and Silver-Pickled Fowl Foot).
- Configurable via `elden_ring_mod.ini`; logs to `elden_ring_mod.log`.

## Changelog
- **1.0:** Initial release with Natural HP & FP Regen (`WorldChrMan` `0x03D65F88` → `+0x1E508`), 2x Rune Drops (`NPC_PARAM_ST::getSoul`), and 2x Drop Rate (`ITEMLOT_PARAM_ST` luck-enabled slots) via `SoloParamRepository` (`0x03D81EE8`).
- **1.1:** Fixed page-boundary `is_readable(saddr, 63)` bug in `read_param_type()` (switched to safe byte-by-byte C-string reader) and added `lotItemCategory != 0` guard for `ITEMLOT_PARAM_ST`.
- **1.2:** Restored instruction-exact `PARAM` row-offset switch from `0x00D28780` (handling `ver == 2..5` and `fmt2e & 2` identically to `eldenring.exe`), added `res_cnt` multi-cap iteration, and added `VirtualProtect` fallback for read-only param heap pages.
- **1.3:** Hardened after full binary audit: atomic `InterlockedCompareExchange` HP/FP updates + `CSChrDataModule` vtable/owner validation + Malenia rally clamp (`+0x160`); restricted item-lot scaling to `ItemLotParam_enemy` (`0x14`, leaving `ItemLotParam_map` `0x15` untouched) and scaled `cumulateLotPoint` (`+0x50`) alongside `lotItemBasePoint` (`+0x40`); exact `FD4ParamResCap` `paramType` switch (`0x0267CF77`); float32-safe `50,000,000` Rune clamp; fractional `dt` regen accumulators + `50ms` foreground-gated `F5` master toggle; loader-lock-safe `DllMain`, `INIT_ONCE` + self-chain guard, and all 6 `dinput8.dll` exports.
- **1.4:** Round-2 concurrency & edge-case hardening: pinned module (`GET_MODULE_HANDLE_EX_FLAG_PIN`) + `DllCanUnloadNow -> S_FALSE` + deferred INI loading out of `DllMain`; zero-syscall `dm_still_live_fast()` re-check right before CAS + atomic CAS Malenia rally clamping; deduplicated shared `PARAM` `data_off` rows + `pdata`-keyed cap tracking (immune to `unregisterParamResCap` slot shifts and unchanged-probe ABA) + pity-only (`base_pt==0 && cum_pt>0`) slot scaling; `MEM_PRIVATE`-restricted fallback writes and `NaN`/typo-safe `.ini` parsing.

## Installation
1. Copy `release/dinput8.dll` and `release/elden_ring_mod.ini` into your Elden Ring `Game/` folder (next to `eldenring.exe`).
2. **Launch Offline with Easy Anti-Cheat (EAC) disabled** (e.g., via Toggle Anti-Cheat / offline launcher / Mod Engine 2). Never use mods online.
3. To uninstall, delete `dinput8.dll` (and `elden_ring_mod.ini` / `elden_ring_mod.log`).

## Building
```bash
./build.sh
```
*(You do not need `eldenring.exe` present to rebuild.)*
