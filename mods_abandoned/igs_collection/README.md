# IGS Classic Arcade Collection (Nintendo Switch) — Chaos & Roguelike Mod

Merges Base (`0100BA001821A000`, v0) + Patched Update v131072 (`0100BA001821A800`) into a single trimmed SuperXCI (rights_id stripped, all CNMT/NCA/ExeFS/NSO0 hashes rebuilt) and packages it into a ready-to-run portable Windows **Eden** bundle (`release/EdenIGS<VERSION>.zip`).

## Features (Active Automatically Per Game)

- **Knights of Valour 2: Nine Dragons (`kov2p`) — Deep Roguelike Chaos Overhaul:**
  - **Live Enemy Randomizer:** On every launch (hardware-seeded via `cntpct_el0`), randomizes all **2,401** normal enemy spawns across every stage's `ff 05` wave scripts in live `PGM68KROM` across the 16-enemy normal roster (all bosses & scripted events remain 100% untouched — zero softlocks!).
  - **Boosted & Randomized Native Ground Drops:** Fills **75%** of empty enemy drop slots in each stage's native drop bag (`0x8165D6`, preserving all scripted drops) with a 32-item pool of **Four Sacred Beasts buffs** (*Blue Dragon, White Tiger, Red Sparrow, Black Beast*), **Sunzi/WuZi Books of War**, **Taoist Fire/Wind/Commoner Scrolls**, **Formation Books**, **Iron Gun / Fire Bomb / Iron Lily**, **Boss Summon Commands** (*Lu Bu, Cao Cao, Xiahou Dun, Xu Zhu, Gan Ning, Zhou Tai, Meng Huo, Wooden-Man*), **Cure Herb**, and **8 Healing Foods** (`0x81..0x88`). Killed enemies pop loot right onto the ground so **you see it and choose what to pick up** — zero silent Slot 1 overwriting!
  - **100% Native Chi & Super Moves:** Leaves `0xD09286` (Chi/Power bar) completely untouched so Chi accumulation, Burst, and Super moves work identically to vanilla arcade.
  - **Gentle Vampiric Regen:** +1 HP every 3s while alive (`0xD0906D`).
- **Oriental Legend (`orlegend`) & Oriental Legend Spooky (`oldsplus`):**
  - **Qi / Super Engine (`orlegend`):** Continuously refills Qi/Super meter (`0x81BF4D`, `0x81BF75`).
  - **Chaos Relic Box:** Every 15s (or when empty), rolls a random legendary relic (**Lightning Storm**, **Big Building**, **Mirror**, **Magic Summons**, **Enemy Halt**, **Lightning Halberd**, **Freezing Axe**, **Firerain/Lightning Sword**, **Magic Buddha**) into Slot 1 with Qty 3.
  - **Vampiric Regen:** Gentle +1 HP regen every 2.5s.
- **Knights of Valour Super Heroes (`kovsh`):**
  - **Vampiric Regen:** Gentle +1 HP regen every 2s for P1 (`0x8114C5`) & P2 (`0x81166B`).
- **Martial Masters (`martmast`):**
  - **Hyper Super Meter:** Auto-charges Super/Power stocks every 3s (`0x80DA99`/`0x80DAA1`).

## Technical Details (Update v131072 `main` NSO)

- **BuildID:** `b46bb6a877d1bce8e30c61803588a68ee8acdd76`
- **Code Cave:** `.text` slack @ `0x005B0530` (1,736 / 2,768 bytes; `< .rodata` @ `0x005B1000`)
- **Static State:** Extended `.bss` (+`0x200` bytes) @ `0x00F3D000`
- **Hooks:**
  - `IGS::emu_LoadRom` @ `0x02BD84` → `b cave_load_v1`
  - `IGS::emu_CoreLoop` @ `0x02BD9C` → `b cave_loop_v1`
  - `IGS_V2::emu_LoadRom` @ `0x02BE9C` → `b cave_load_v2`
  - `IGS_V2::emu_CoreLoop` @ `0x02BEB4` → `b cave_loop_v2`

## Build

```bash
./build.sh
```

Output: `release/EdenIGS<VERSION>.zip`

## Changelog

- **v1.3:** Fixed **KoV2 Stage 1 stuck ledge-jumpers** — enemies spawning on ledges (`Z != 0`, e.g. `Z = -30`) or using custom choreographed entry actions (`(1, 6)`, `(1, 8)`, `(1, 2)`, etc.) are now preserved untouched so they never get stuck outside the playable area; only ground-level walk-in spawns (`Z == 0` with original `(0, 0)` or `(1, 0)` entry actions — **1,168 spawns** across all stages, with 16/16 pool enemies verified non-null for both `FindAction(0, 0)` and `FindAction(1, 0)`) are randomized, while **all 2,401** normal spawns still receive 75% randomized ground drops (`release/EdenIGS1.3.zip`).
- **v1.2:** Fixed **KoV2 Stage 1 no-spawn bug** — `ff 05` stage spawns pass enemy-specific entry actions (`+2..+3` and `+10..+11`, e.g. `(1, 6)`) to `FindAction` (`0x1147D8`), which trapped when swapped to another enemy without that action; replaced `0x004260AA` with `0x0042EE0C` so all 16 pool enemies have verified non-null `FindAction(1, 0)`, reset both entry actions to `(1, 0)` on randomized spawns, and also inject 75% randomized ground drops into `ff 05` spawn structs (`pptr[+0xB]`) in addition to the `0x8165D6` stage drop bag (`release/EdenIGS1.2.zip`).
- **v1.1:** Deep **Knights of Valour 2: Nine Dragons (`kov2p`)** overhaul — added live **Enemy Randomizer** (randomizes all 2,401 normal enemy spawns in `PGM68KROM`, preserving bosses), replaced silent Slot 1 overwriting with **75% Boosted & Randomized Native Ground Drops** (`0x8165D6` stage drop bag — 32 weapons/scrolls/boss-summons/Sacred-Beasts/foods popped onto the ground so players choose what to pick up), fixed **Chi / Super moves** (removed `0xD09287` overwrite), and switched portable release bundle from Yuzu to **Eden** (`release/EdenIGS1.1.zip`).
- **v1.0:** Initial release — merged Base + Patched Update v131072 SuperXCI with per-game Chaos & Roguelike Engine, packed into portable `release/YuzuIGS_mod1.0.zip`.
