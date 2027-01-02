# Capcom Beat 'Em Up Bundle (Nintendo Switch, v1.0.1) — Chaos & Roguelike Mod

Patches the Capcom Beat 'Em Up Bundle Switch v1.0.1 SuperXCI (`010094E00B52E000`) with a per-game **Chaos & Roguelike Engine** covering **all 7 arcade beat 'em ups**, and packages it into a ready-to-run portable Windows Yuzu bundle (`release/YuzuCapcom_mod<VERSION>.zip`).

## Features (Active Automatically Across All 7 Games)

1. **Final Fight (`ffight`):**
   - **Turbo Overdrive:** Permanent Action Speed Up (`0xFF8590`).
   - **Bonus Crit Shock Damage:** Every time any of the 5 enemy slots takes a hit, triggers bonus shock damage (-6 HP, clamped cleanly at ≥1 so kills never glitch).
   - **Vampiric Regen + Second Wind:** +1 HP every 2.5s; dropping below 25% HP triggers Second Wind (+36 HP burst + brief invincibility, 20s cooldown).
2. **The King of Dragons (`kod`):**
   - **Accelerated RPG Scaling:** Every 20s, permanently upgrades **Character Level** (up to Lv 24), **Weapon Level** (up to Lv 8), and boosts **Attack & Defense** (+4 each, up to 99).
   - **Vampiric Regen + Second Wind:** +1 HP every 2.5s + emergency invincibility & heal.
3. **Captain Commando (`captcomm`):**
   - **Turbo Commando:** Permanent Action Speed Up (`0xFFA9C1`).
   - **Chaos Weapon Roulette:** Every 15s, cycles firearm/weapon type across **Hand Gun**, **Machine Gun**, **Missile**, and **Shock Beam** (`0xFFEE63`).
   - **Vampiric Regen + Second Wind.**
4. **Knights of the Round (`knights`):**
   - **Accelerated Knight Evolution:** Every 20s, levels up your knight (Lv 1 → Lv 16 golden armor & greatsword evolution, `0xFFAC4E`).
   - **Vampiric Regen + Second Wind.**
5. **Warriors of Fate (`wof`):**
   - **Endless Boss Showdown:** Keeps boss timer topped up (`0xFF81DE = 0x63`) so boss fights never time out.
   - **Vampiric Regen + Second Wind.**
6. **Armored Warriors (`armwar`):**
   - **CHAOS MECH SHUFFLER:** Every 18s mid-brawl, randomly swaps your **Main Arm** (Machine Gun / Drill / Spark / Claw), **Sub-Weapon** (Vulcan / Missile / Guided / Laser), AND **Legs** (Robot / Tank / Power Bug / Turbo Jet), plus refills **Combination Fuel** (`0xFF1E93 = 0x99`)!
   - **Vampiric Regen + Second Wind.**
7. **Battle Circuit (`batcir`):**
   - **Progressive Roguelike Upgrade Unlocker:** Every 20s, unlocks the next coin upgrade & special move bit (`0x01 → 0x02 → 0x04 → 0x08 → 0x10 → 0x20 → 0x80` in `0xFF833C`/`0xFF833D`) over the course of the run!
   - **Vampiric Regen + Second Wind.**

## Technical Details (v1.0.1 `main` NSO)

- **BuildID:** `fde56d0d80cf091dabd40ada01080fc4`
- **Code Cave:** `.text` slack @ `0x0055C798` (`< .rodata` @ `0x0055D000`)
- **Static State:** Extended `.bss` (+`0x200` bytes) @ `0x058E6000`
- **Hook:** `0x001E74` (`bl #0x8860` → `bl cave_capcom_tick`)
- **M68k RAM Mapping:** `*(uint64_t*)0x007E2A68` is the direct flat M68k address-space pointer; byte at M68k address `A` is accessed at `base[A ^ 1]` (verified across all 7 games in Capcom's native switch table at `0x001B9C..0x001E6C`).

## Build

```bash
./build.sh
```

Output: `release/YuzuCapcom_mod<VERSION>.zip`

## Changelog

- **v1.0:** Initial release — patched v1.0.1 SuperXCI with per-game Chaos & Roguelike Engine across all 7 Capcom beat 'em ups, packed into portable `release/YuzuCapcom_mod1.0.zip`.
