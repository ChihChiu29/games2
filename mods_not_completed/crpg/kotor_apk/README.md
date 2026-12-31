# Star Wars: KOTOR Android Mod (`v1.0.43`)

ARM64 (`lib/arm64-v8a/libKOTOR.so`) gameplay & QoL mod for **Star Wars: Knights of the Old Republic v1.0.43** (`star-wars-kotor-mod-1.0.43_apkvision.apk`).

## Features
1. **10x Credits (Player Only)** — `CSWSCreature::AddGold` (`0x003FE0B0`), multiplies positive player-party credit gains by `10x` (clamped to `999,999,999`; spending untouched).
2. **2x XP Gain** — `CSWSCreatureStats::AddExperience` (`0x0043A8DC`), doubles XP gained while respecting KOTOR's native Level 20 cap.
3. **+2 Skill Points per Level-Up** — `CSWCLevelUpStats::AddSkillPointsPerLevel` (`0x0025F030`), grants `+2` extra skill points on every level-up (levels 2–20).
4. **+25% Max Force Points (Player Party Only)** — `CSWSCreature::GetMaxForcePoints` (`0x003E5744`), increases Jedi Max Force Points by `+25%` (`+w0/4`) for player party members (`[x19, #0xe4c] != 0`; enemies unaffected).

## Security Pre-Check
- Clean Aspyr/Firebase permissions; zero `pairip`/`SignatureCheck`; zero native anti-tamper packer (`libAPKVISION.so`/`libstub.so`/`.avje` not present).
- `classes*.dex` and bundled `.obb` files are kept 100% untouched.

## Build
```bash
./build.sh
```
Outputs `release/StarWarsKOTOR_v1.0.43_mod<VERSION>.apk`.

## Changelog
- **1.0** — Initial release: 10x Credits (player only), 2x XP, +2 Skill Points/Level-Up, +25% Max Force Points (player party only).
