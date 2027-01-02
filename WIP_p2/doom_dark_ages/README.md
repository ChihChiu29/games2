# DOOM: The Dark Ages — HP & Ammo Regen Mod (`version.dll` proxy)

Version is tracked in `VERSION` (currently `1.1`).

A lightweight, **100% Denuvo-safe** (zero code patching) `version.dll` proxy that adds configurable passive **HP regen**, **Ammo regen** (across all carried ammo pools), and optional **Armor regen**.

## Changelog
- **1.0:** Initial release — `version.dll` proxy with configurable HP regen, Ammo regen, optional Armor regen, and damage-delay option (`doom_regen.ini`), targeting `DOOMTheDarkAges.exe` (PE timestamp `0x6913CFBA`).
- **1.1:** Fixed ammo pools with `useWeaponsClipMax` / `999` placeholder `maxCount` (e.g. 8-round guns) being inflated to 999; skip `hideHUDAmmoCount` pools; added one-time HP/Armor/Ammo diagnostic logging to `doom_regen.log`.

## Installation
1. Copy `release/version.dll` and `release/doom_regen.ini` into your **DOOM: The Dark Ages** game folder (right next to `DOOMTheDarkAges.exe`).
2. Edit `doom_regen.ini` anytime before launching to tune rates.
3. Launch the game. Check `doom_regen.log` in the game folder to verify `[DOOM Dark Ages Regen v1.0]` loaded and attached to `idPlayer`.
4. To uninstall, simply delete `version.dll` (and `doom_regen.ini` / `doom_regen.log`).

## Verified Offsets (`DOOMTheDarkAges.exe`, timestamp `0x6913CFBA`)
Extracted directly from idTech 8 `classTypeInfo_t` and `.link` disassembly:
- `idGameSystemLocal` singleton: `base + 0x09F5CB20` (vtable `0x0315CB30`)
  - `+0x0048`: `idMapInstance* mapInstance` (vtable `0x03164968`)
  - `+0x1CB8`: `idMapInstanceLocal* mapInstances[15]`
- `idMapInstanceLocal + 0x1A58`: `idPlayer* players[0]` (vtable `0x03469708`)
- `idPlayer + 0x2C450`: `idPlayerHealth` (vtable `0x03469210`)
  - `+0x01C`: `float maxHealth`, `+0x03C`: `float curHealth`
  - `+0x0C4`: `float maxArmor`, `+0x0E4`: `float curArmor`
- `idPlayer + 0x017E8`: `idInventoryCollection` (`idList<idManagedClassPtr<idInventoryItem>>`)
  - `idManagedClassPtr` (`0x20` B) `+0x08`: `idInventoryItem*`
  - `idAmmoItem` (vtable `0x034E7A50`): `+0x058` `idDeclInventory* decl`, `+0x060` `int count`, `+0x140` `int extraCapacity`
  - `idDeclInventory + 0x254`: `int maxCount`

## Building
```bash
./build.sh
```
