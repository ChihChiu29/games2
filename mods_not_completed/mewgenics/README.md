# Mewgenics Mod (`v2026.09.08` — PC & Android JIT Launcher)

x86-64 PE binary mod for **Mewgenics (`Mewgenics.exe`)**. Because the Android launcher (`Mewgenics-v0.3.7-apkvision.apk`, `ch.plum.mewgenics`) imports `Mewgenics.exe` + `resources.gpak` and executes `Mewgenics.exe` directly via its built-in Cranelift x86-64 JIT, this modded `Mewgenics.exe` works on **both Android and PC** without touching the 5.13 GB `resources.gpak`.

## Features
1. **5x Coins (Player Only)** — Multiplies positive coin gains in combat (`Character::GainCoins`, player party `[rcx+0xc94] != 0`) and post-battle rewards by `5x` (spending untouched; respects native adventure coin cap).
2. **3x Food Gained** — Multiplies positive food gains from post-battle rewards and map/world events by `3x`.
3. **+2 Level-Up Rerolls** — Grants `+2` extra rerolls on every level-up (`LevelUpScreen`, stacks with passives/trinkets and enables the Reroll button).
4. **+2 Mana Gained (Player Cats Only)** — Adds `+2` bonus mana whenever a player cat (`[rdi+0xc94] != 0`) gains positive mana (`Character::GainMana`, clamped to max mana; enemies unaffected).

## Android Usage
1. Extract `Mewgenics.exe` from `release/Mewgenics_v2026.09.08_mod<VERSION>.zip`.
2. Replace `Mewgenics.exe` in your PC Mewgenics game folder (next to the unmodified `resources.gpak`).
3. Import that folder in the **Mewgenics Android launcher** (`Mewgenics-v0.3.7-apkvision.apk`).

## Android APK Security Pre-Check (`Mewgenics-v0.3.7-apkvision.apk`)
- Clean permissions (`VIBRATE`, `INTERNET` only); no spyware/malware or `DexClassLoader`.
- `libmain.so` + `libSDL3.so` (`ch.plum.mewgenics` v0.3.7) is a native x86-64 JIT launcher.
- `classes2.dex` / `classes3.dex` contain ApkVision's standard self-promo/update-check dialog (`AV-PORT-136069`).

## Binary Patch Map (`Mewgenics.exe`)
- **Code Cave:** `.text` tail padding @ RVA `0x00E3E690` (file offset `0x00E3DA90`, 144 bytes used of 368 available); `.text` `VirtualSize` bumped from `0x00E3D684` to `0x00E3D800` (`= SizeOfRawData`) so all PE/JIT loaders map the cave from disk.
- **5x Coins (Combat):** `Character::GainCoins` @ `0x00114E63` (player path only).
- **5x Coins + 3x Food (Post-Battle):** Battle reward screen @ `0x003B9223`.
- **3x Food (World Events):** Map event food @ `0x0092C73F`.
- **+2 Level-Up Rerolls:** `LevelUpScreen` @ `0x0037AB6D`.
- **+2 Mana Gained (Player Cats):** `Character::GainMana` @ `0x0011443F`.

## Build
```bash
./build.sh
```
Outputs `release/Mewgenics_v2026.09.08_mod<VERSION>.zip` (containing `Mewgenics.exe`).

## Changelog
- **1.0** — Initial release: 5x Coins (player only), 3x Food gained, +2 Level-Up Rerolls, +2 Mana gained (player cats only).
