# Planescape: Torment: Enhanced Edition Android Mod (`v3.1.3.1`)

ARM64 (`lib/arm64-v8a/libBaldursGate.so`) gameplay & QoL mod for **Planescape: Torment: Enhanced Edition v3.1.3.1** (`Planescape-Torment-Enhanced-Edition-v3.1.3.1-full-apkvision.apk`).

## Features
1. **10x Copper (Gold) Gain** — `CInfGame::AddPartyGold` (`0x00871484`), positive party gains only, int32-clamped; spending & quest deductions untouched.
2. **2x XP Gain** — `CInfGame::AddPartyXP` (`0x00887DC4`), doubles all party XP awards (kills + quests).
3. **Remove XP Cap** — `CRuleTables::GetXPCap` (`0x0082EE94`), returns `-1` (`0xFFFFFFFF` = uncapped).
4. **10x Carry Weight (Max Encumbrance)** — `CGameSprite::GetMaxEncumbrance` (`0x009EE710`), multiplies max carry weight by `10x`.
*(Note: Spell scribing in PST EE is already 100% guaranteed in vanilla `CGameEffectLearnSpell::ApplyEffect`, so no patch is needed for it.)*

## Security Pre-Check
- Standard Beamdog permissions; zero `pairip`/`SignatureCheck` in `classes*.dex`; zero socket/exec/shell imports in `libstub.so`.
- `classes*.dex`, `libstub.so`, and bundled `.obb` are kept 100% untouched.

## Build
```bash
./build.sh
```
Outputs `release/PlanescapeTormentEE_v3.1.3.1_mod<VERSION>.apk`.

## Changelog
- **1.0** — Initial release: 10x Copper, 2x XP, Remove XP Cap, 10x Carry Weight (ARM64).
