# Dead Cells (PC) — No-Timer Unlocks Mod

In-place HashLink v4 bytecode (`HLBOOT.DAT`) mod for **Dead Cells (PC `v2026.06.19`)**, patching both DirectX (`deadcells.exe`) and OpenGL (`deadcells_gl.exe`) executables without touching the 2.07 GB `res.pak` or disabling Steam achievements.

## Features
1. **Passage Timed Doors Always Open (`en.inter.zdoor.ChallengeZDoor.checkChallengeCondition`)** — All between-biome timed reward doors (2:00, 8:00, 15:00, etc.) always succeed and permanently open regardless of elapsed run time, granting all Cells, Gold, Gear, Blueprints, `timedDoorChallSucceeded` stat increments, and the `EXPLO_FIRST_TIMEDDOOR` achievement. Kill-streak (`PerfectKills`) doors remain untouched.
2. **In-Biome Timed Doors Always Open (`en.inter.door.TimedDoor`)** — Never condemn/lock on timer expiration, always display open lights/glow, and always open on approach.
3. **In-Biome Timed Items Never Expire (`en.inter.TimedItem`)** — Always stay available, focusable, activatable, and tracked on the minimap.
4. **Lighthouse / Servants Speedrun Blueprint Always Drops (`en.AmazonManager.checkSanicAchievement`)** — Always sets `shouldDropSanicBlueprint = true` upon defeating all Servants regardless of climb duration.
5. **Zero Side Effects** — Because `tool.GameData.gameTimeS` itself is NOT frozen, active skill cooldowns (`HeroActiveSkillsManager`), elevators (`MultiFloorElevator`), traps (`CarnivorousPlant`), 5BC Malaise (`Hero.updateInfection`), and Daily Challenge (`ScoringMode`) continue to work normally.

## Installation
1. Extract `deadcells.exe` and `deadcells_gl.exe` from `release/DeadCells_v2026.06.19_mod<VERSION>.zip`.
2. Back up your original `deadcells.exe` and `deadcells_gl.exe` in your Dead Cells game directory.
3. Copy the modded `deadcells.exe` and `deadcells_gl.exe` into your Dead Cells game directory (next to `res.pak` and `libhl.dll`).
4. Launch Dead Cells normally (DirectX or OpenGL).

## Technical Patch Map
Both `deadcells.exe` and `deadcells_gl.exe` embed uncompressed HashLink v4 bytecode (`HLB\x04`) as PE resource `type=10, name=HLBOOT.DAT`. Each patch replaces a single conditional jump opcode and second register operand in-place (exact same byte length, zero instruction count shift, zero PE layout shift, 16 sites total per executable):

| Class.Method | Patch | Effect |
|---|---|---|
| `en.inter.zdoor.ChallengeZDoor.checkChallengeCondition` | `JNotGte r17, r18` → `JEq r17, r17` | Passage timed doors always succeed (`permaOpen` + achievement) |
| `en.AmazonManager.checkSanicAchievement` | `JSLte r3, r14` → `JEq r3, r3` | Always sets `shouldDropSanicBlueprint = true` |
| `en.inter.door.TimedDoor.onActivate` | `JNotGte r10, r6` → `JEq r10, r10` | Never shows "too late" lockout message |
| `en.inter.door.TimedDoor.postUpdate` | `JNotLt r11, r7` → `JNotEq r11, r11` | Always renders open door glow |
| `en.inter.door.TimedDoor.updateDoorLights` | `JNotLt r7, r2` → `JNotEq r7, r7` | Always renders open door lights |
| `en.inter.door.TimedDoor.fixedUpdate` (x2) | `JNotGte r9, r16` → `JEq r9, r9`; `JSGt r16, r22` → `JEq r16, r16` | Never condemns door; always opens on approach |
| `en.inter.TimedItem.updateRender` (x3) | `JSGt r6, r11` → `JEq r6, r6` | Always renders item as available |
| `en.inter.TimedItem.minimapTracking` | `JSGt r4, r9` → `JEq r4, r4` | Always tracks item on minimap |
| `en.inter.TimedItem.onFocus` | `JSGt r6, r11` → `JEq r6, r6` | Always focusable |
| `en.inter.TimedItem.onActivate` | `JSGt r6, r11` → `JEq r6, r6` | Always activatable |
| `en.inter.TimedItem.postUpdate` | `JSGt r6, r12` → `JEq r6, r6` | Always updates as available |
| `en.inter.TimedItem.fixedUpdate` (x2) | `JSGt r13, r17` → `JEq r13, r13`; `JNotGte r17, r26` → `JEq r17, r17` | Never misses/locks item |

## Build
```bash
./build.sh
```
Outputs `release/DeadCells_v2026.06.19_mod<VERSION>.zip`.

## Changelog
- **1.1** — Documentation fix (corrected patch site count in README from 15 to 16) and clean release packaging.
- **1.0** — Initial release: removes timer lockouts on Passage Timed Doors (`ChallengeZDoor`), in-biome `TimedDoor`s, `TimedItem`s, and the Lighthouse/Servants speedrun blueprint (`checkSanicAchievement`) for both `deadcells.exe` and `deadcells_gl.exe`.
