# Baldur's Gate: Enhanced Edition Android Mod (`v2.6.6.13`)

ARM64 (`lib/arm64-v8a/libBaldursGate.so`) gameplay & QoL mod for **Baldur's Gate: Enhanced Edition v2.6.6.13** (`Baldurs-Gate-v2.6.6.13-unlocked-apkvision.apk`).

## Features
1. **10x Gold Gain** — `CInfGame::AddPartyGold` (`0x00783430`), positive party gains only, int32-clamped; spending & quest deductions untouched.
2. **2x XP Gain** — `CInfGame::AddPartyXP` (`0x00797884`), doubles all party XP awards (kills + quests) and stacks with difficulty bonuses.
3. **Remove XP Cap** — `CRuleTables::GetXPCap` (`0x00743964`), returns `-1` (`0xFFFFFFFF` = uncapped).
4. **10x Carry Weight (Max Encumbrance)** — `CGameSprite::GetMaxEncumbrance` (`0x008E6DA4`), multiplies max carry weight by `10x`.
5. **100% Spell Scribing Success** — `CGameEffectLearnSpell::ApplyEffect` (`0x00683980`), removes random scroll-scribing failure.

## Security Pre-Check
- Standard Beamdog permissions; zero `pairip`/`SignatureCheck` in `classes*.dex`; zero socket/exec/shell imports in `libAPKVISION.so`.
- `classes*.dex`, `libAPKVISION.so`, and bundled `.obb` files are kept 100% untouched.

## Binary Patch Map (`lib/arm64-v8a/libBaldursGate.so`)
- **Code Cave:** `CLUACheats::CowKill` @ `0x006C9EA4` (`ret` at `+0`, cave `0x006C9EA8..0x006C9EE7`, 64 bytes used of 124; 0 external branches).
- `0x00783430`: `mov w19, w1` -> `b 0x006C9EA8` (10x gold cave).
- `0x00797884`: `mov w21, w1` -> `lsl w21, w1, #1` (2x XP).
- `0x00743964`: `mov w0, w19` -> `mov w0, #-1` (remove XP cap).
- `0x008E6DA4`: `add w0, w9, w8` -> `b 0x006C9ED8` (10x encumbrance cave).
- `0x00683980`: `b.gt #0x683a70` -> `nop` (100% spell scribing).

## Build
```bash
./build.sh
```
Outputs `release/BaldursGateEE_v2.6.6.13_mod<VERSION>.apk`.

## Changelog
- **1.0** — Initial release: 10x Gold, 2x XP, Remove XP Cap, 10x Carry Weight, 100% Spell Scribing (ARM64).
