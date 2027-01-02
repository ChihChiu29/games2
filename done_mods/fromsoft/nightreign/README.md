# Elden Ring Nightreign QoL Mod

100% data-only (Arxan-safe, zero `.text` patches) `dinput8.dll` proxy mod for **Elden Ring Nightreign** (PC, Windows x64, `nightreign.exe` v1.3.0.0).

## Features
- **Natural HP & FP Regeneration** (`2%/sec` default, toggleable in-game with `F5` + beep cue)
- **2x Rune Drops** (scales both `NpcParam` enemy runes and `DefeatBossSoulParam` boss runes)
- **2x Enemy Item Drop Weights** (scales luck-enabled `ItemLotParam_enemy` slots)
- **1/2 Night's Tide Shrink Timer Speed** (`rain_speed_multiplier = 0.5` default = 2x longer before each circle shrinks; scales `GameSystemCommonParam + 0x1B4` and syncs live `PlayAreaManager`)
- **DLL Chaining** (`chain_dinput8_dll` in `nightreign_mod.ini` for Seamless Co-op / Mod Engine)

## Installation (Offline / EAC-Disabled)
1. Copy `release/dinput8.dll` and `release/nightreign_mod.ini` next to `nightreign.exe`.
2. Launch `nightreign.exe` offline with Easy Anti-Cheat disabled (e.g., direct launch with `steam_appid.txt` or via EAC-off launcher / Seamless Co-op).
3. Edit `nightreign_mod.ini` to customize rates; check `nightreign_mod.log` after launch to verify patching.

## Build
```bash
bash build.sh
```

## Verified RVAs (`nightreign.exe` v1.3.0.0)
- `WorldChrManImp`: `0x03C06D88` (`+0x174E8` `PlayerIns*`, `+0x1B8` `ModuleBag*`, `+0x00` `CSChrDataModule*` vtable `0x02C09AF8`)
- `CSChrDataModule`: `+0x140` hp, `+0x144` maxHp, `+0x14C` baseMaxHp, `+0x150` fp, `+0x154` maxFp, `+0x168/+0x16C/+0x174` rally floats
- `SoloParamRepositoryImp`: `0x03C20560` (253 tables, stride `0x48`, `+0x80` resCnt, `+0x88` `ParamResCap*[8]`)
  - `0x06` `NpcParam` (`+0x2C` `getSoul`)
  - `0x14` `ItemLotParam_enemy` (`+0x00/+0x20/+0x40/+0x50/+0x8A/+0x92`)
  - `0x92` `GameSystemCommonParam` (`+0x1B4` `float` playAreaTimeScale, default `96.0`)
  - `0xD6` `DefeatBossSoulParam` (`+0x04` `int32_t` getSoul)
- `PlayAreaManager`: `0x03C0AE38` (`+0x118` active timeScale, `+0x11C` base timeScale)

## Changelog
- **v1.2**: Added indefinite Day/Night & Night's Tide timer pause (`timer_start_paused = 1` default, `PAUSED_TIME_SCALE = 0.0001f` to avoid div-by-zero) with `F6` hotkey toggle and distinct beep cues (`330 Hz` paused / `1047 Hz` resumed).
- **v1.1**: QA hardening — fixed PARAM v5 `read_param_type()` inline-string handling when `OffsetParamType` (`fmt2d & 0x80`) is clear, added one-time `paramType` mismatch warning logs across all 4 tables + broader case-insensitive `BOSS`+`SOUL`/`RUNE` match for `DefeatBossSoulParam` (`0xD6`), and aligned `GameSystemCommonParam` sanity bounds with engine clamp `[1.0, 999.0]`.
- **v1.0**: Initial release — HP/FP regen (`F5` toggle), 2x enemy & boss Rune drops, 2x enemy drop weights, 0.5x Night's Tide shrink timer speed, and `dinput8.dll` chaining.
