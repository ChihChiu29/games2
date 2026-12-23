# Baldur's Gate II: Enhanced Edition Android Mod (`v2.6.6.13`)

ARM64 (`lib/arm64-v8a/libBaldursGate.so`) gameplay & QoL mod for **Baldur's Gate II: Enhanced Edition v2.6.6.13** (`Baldurs-Gate-II-v2.6.6.13-unlocked-apkvision.apk`).

## Features
1. **10x Gold Gain** — `CInfGame::AddPartyGold` (`0x00783430`), positive party gains only, int32-clamped; spending & quest deductions untouched.
2. **2x XP Gain** — `CInfGame::AddPartyXP` (`0x00797884`), doubles all party XP awards (kills + quests).
3. **Remove XP Cap** — `CRuleTables::GetXPCap` (`0x00743964`), returns `-1` (`0xFFFFFFFF` = uncapped).
4. **10x Carry Weight (Max Encumbrance)** — `CGameSprite::GetMaxEncumbrance` (`0x008E6DA4`), multiplies max carry weight by `10x`.
5. **100% Spell Scribing Success** — `CGameEffectLearnSpell::ApplyEffect` (`0x00683980`), removes random scroll-scribing failure.

## Security Pre-Check
- Standard Beamdog permissions; zero `pairip`/`SignatureCheck` in `classes*.dex`; zero socket/exec/shell imports in `libstub.so`.
- `classes*.dex`, `libstub.so`, and bundled `.obb` files are kept 100% untouched.

## Build
```bash
./build.sh
```
Outputs `release/BaldursGateIIEE_v2.6.6.13_mod<VERSION>.apk`.

## Changelog
- **1.0** — Initial release: 10x Gold, 2x XP, Remove XP Cap, 10x Carry Weight, 100% Spell Scribing (ARM64).
