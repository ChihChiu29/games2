# Shiren the Wanderer 5 Plus (Nintendo Switch) — QoL Mod

ExeFS IPS32 patch for *Shiren the Wanderer: The Tower of Fortune and the Dice of Fate* (Nintendo Switch, Title ID `01001960101C6000`, JP v1.0.0, `main` NSO Build ID `49376F1A3073E2CB971E83F0C9DCC1898314F873`).

Matches the QoL improvements from the [NDS Shiren 5 mod](../shiren5/README.md), plus **forcing Always Day even in night-only / story night dungeons**.

## Features

1. **No Night Mode (ALL Dungeons, Including Night-Only Dungeons)**
   - **`InitFloorDayNight` (`0x091360`):** Disables the story/event night branch (`0x0913C0`), the night-only dungeon branch (`0x0913E0`), and the suspended-save night-demo branch (`0x091438`), and forces `0x0913E4` straight to Case 0 (`Always Day`, `is_night = 0`, daytime lighting, Sun/Moon HUD cleanly hidden). Every dungeon—including dungeons normally intended to be played at night—stays daytime.
   - **`UpdateDayNight` (`0x09A420`):** Forces floor mode `0` (`0x09A440: mov w13, wzr`) so daytime never ticks toward Dusk/Night. Existing saves saved mid-Night will naturally tick down to Dawn, switch back to Day, and remain Day permanently.

2. **3x Gold (Gitan) Earn**
   - **`DungeonCharacter::AddGitan` (`0x0FAB98`):** Hooks positive Gitan deltas (`w21 > 0`) via helper `0x08989C` to multiply earned Gitan by **3x** (floor pickups, selling items, Gitan bags). Spending (`w21 < 0`) is untouched.
   - **`SaveData::AddCarriedGitan` (`0x148C68`):** Hooks positive Gitan deltas (`w1 > 0`) via helper `0x0898B0` (**3x**). Bank withdrawals are untouched.

3. **3x Backpack Size (72 Slots / 9 Pages)**
   - Expands `ItemBag` from `24` slots (3 pages) to **`72` slots (9 pages)** (within `ItemMenu`'s native `80`-slot pagination).
   - Expands all 3 `new ItemBag` heap allocations (`0x07C7F4`, `0x07CEBC`, `0x07CEDC`) from `0xE8` → `0x328` (`0xE8 + 72 * 8`).
   - Updates `ItemBag::ItemBag` (`0x16A67C` / `0x16A680`) to point `ptr_array` to `this + 0xE8` with capacity `72`, keeping `this + 0xE0` intact.
   - Auto-upgrades existing 24-slot saves on load (`0x16D92C` → `0x0914B4`), bounds-checks equipped bracelet indices against `item_count` (`0x16DA00`, `0x16DA3C` → `0x0898C4`), and uses `0xFF` as the "no bracelet" serialize sentinel (`0x16DBC4`, `0x16DC00`).

4. **Instant Conversation, Cutscene & Opening Movie Skip**
   - **Opening Movie (`0x0785C0`, `0x078600`):** Removes the 500ms lock and 2-stage skip requirement so pressing any button immediately skips the opening movie.
   - **Conversation Fast-Forward (`0x089840` `IsMessageAdvance`):** Always enables hold-to-advance (`0x089898`, `0x08990C`) and expands the held-button mask (`0x089970` → `0x09143C`) to **L / R / X / B** (`0x0702`), rapidly skipping through any conversation while stopping cleanly at Yes/No choices.
   - **Cutscene / Opening Waits (`0x086890` `WaitFrames`):** Hooks `0x08689C` → `0x09146C` so holding **L**, **R**, or **X** (`0x0700`) outside dungeons (`scene_id != 1`) collapses scripted animation/opening waits to **1 frame** without interfering with dungeon L/R controls.

## Installation

### Eden / Yuzu / Sudachi / Ryujinx
1. Right-click *Shiren the Wanderer 5* in your emulator → **Open Mod Data Location** (typically `load/01001960101C6000/`).
2. Copy the `release/shiren5_qol_v<VERSION>/` folder into that directory so the path is:
   ```text
   load/01001960101C6000/shiren5_qol_v1.0/exefs/49376F1A3073E2CB971E83F0C9DCC1898314F873.ips
   ```
3. Enable `shiren5_qol_v1.0` in the game's Properties → Add-Ons / Mods list.

### Nintendo Switch (Atmosphère CFW)
Copy `release/atmosphere/` to the root of your SD card so the path is:
```text
sdmc:/atmosphere/exefs_patches/shiren5_qol/49376F1A3073E2CB971E83F0C9DCC1898314F873.ips
```

## Building

```bash
cd game_mods/shiren5_switch
./build.sh /path/to/main_uncompressed.bin
```

## Changelog

- **1.0** — Initial Switch ExeFS IPS32 release: No Night Mode (all dungeons including night-only), 3x Gold earn, 72-slot Backpack (auto-upgrading saves), and L/R/X/B conversation + cutscene + immediate opening skip.
