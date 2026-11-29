# Dark Souls III (PC) QoL Mod (HP Regen + 2x Soul Drops + Drop Rate Boost)

Version is tracked in `VERSION` (currently `1.1`).

Drop-in Windows x64 proxy DLL (`dinput8.dll`) built against verified `DarkSoulsIII.exe` (v1.15.0) offsets. 100% data-only (zero `.text` code patches, Arxan-safe).

## Features
- **Natural HP Regeneration (~2% Max HP / sec)** while alive (`hp > 0 && hp < maxHp`). Press **F5** in-game to toggle on/off.
- **2x Soul Drops (`soul_multiplier = 2.0`):** Scales `NPC_PARAM_ST::getSoul` (`+0x28`) in RAM via `SoloParamRepository` (`0x4782838`), doubling enemy & boss soul drops (stacks with Covetous Silver Serpent Ring / Shield of Want / Symbol of Avarice; spending & bloodstains untouched).
- **Drop Rate Boost (`drop_rate_multiplier = 2.0`, ~+100 Item Discovery):** Scales luck-enabled `ITEMLOT_PARAM_ST::LotItemBasePoint01..08` (`+0x40`, gated by `EnableLuck01..08` at `+0x92`) in RAM, doubling random enemy drop weights while leaving guaranteed/quest/chest drops untouched (stacks with Luck, Gold Serpent Ring, Crystal Sage's Rapier, Symbol of Avarice, and Rusted Coins).
- Configurable via `ds3_regen.ini`; logs to `ds3_regen.log`.

## Changelog
- **1.0:** Initial Natural HP Regen via `WorldChrMan` (`0x4768E78`).
- **1.1:** Added configurable **2x Soul Drops** (`NPC_PARAM_ST::getSoul`) and **2x Drop Rate / +100 Discovery equivalent** (`ITEMLOT_PARAM_ST` luck-enabled slots) via `SoloParamRepository` (`0x4782838`), 100% data-only & Arxan-safe.

## Installation
1. Copy `release/dinput8.dll` and `release/ds3_regen.ini` into your Dark Souls III `Game/` folder (next to `DarkSoulsIII.exe`).
2. **Play in Offline Mode** to avoid online softbans when using mods.
3. To uninstall, delete `dinput8.dll` (and `ds3_regen.ini` / `ds3_regen.log`).

## Building
```bash
./build.sh
```
*(You do not need `DarkSoulsIII.exe` present to rebuild.)*
