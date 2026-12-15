# Typevivors

A DOS-based ASCII-tile survivor roguelite with a real-time typing twist. Built in C for MS-DOS (32-bit protected mode via DJGPP + CWSDPMI, packaged for DOSBox-Pure) with a Linux terminal build for rapid local iteration, following the project structure of [`soul2d`](../soul2d/).

## Core Requirements

1. **ASCII-Tile Survivor Arena**
   - Top-down survivor-style horde game rendered in crisp ASCII tiles.
   - The player character is the classic roguelike `@` on a tile grid, surrounded by waves of ASCII enemies, projectiles, pickups, and elemental effects.

2. **Movement, Auto-Attack & Upgrades**
   - `WASD` movement.
   - Main weapon fires automatically (Vampire Survivors style).
   - Level-up progression with subweapons and upgrades.
   - Setting/theme TBD (flexible—dark fantasy grimoire, cyberpunk mainframe, eldritch alchemy, etc.).

3. **Typing Mode Toggle for Subweapons**
   - All subweapons have a typing interaction triggered by entering Typing Mode with a dedicated key (e.g., `T` or `Enter`, and `Esc` to cancel/exit).
   - While outside Typing Mode, `WASD` moves freely; entering Typing Mode lets the player type words/phrases to power, reload, buff, or unleash subweapons and character skills.

4. **Diverse Typing-Driven Subweapon Mechanics**
   - **Charge-based:** Limited charges; typing a word/sentence adds charges.
   - **Overdrive / Haste:** Fires significantly faster (or harder) for `X` seconds after completing a prompt.
   - **Stacking / Scaling:** Typing builds stacks that increase power, projectile count, range/distance, or AoE.
   - **Ritual / Nuke:** Only fires after completing a long phrase/sentence, unleashing a massive screen-clearing or high-impact effect.

5. **Expanded Subweapon Roster (> 6 Slots)**
   - Because subweapons are activated/fueled via typing rather than passive slot saturation, the player is allowed to carry **more than 6 subweapons** (e.g., 8–12+ or uncapped/expandable).

6. **Elemental Reactions (No Weapon Fusion)**
   - Instead of Vampire Survivors–style weapon "fusing/evolution," subweapons synergize through **elemental reactions** (e.g., Freezing/Icing enemies + physical/lightning/impact = **Shatter**; Oil/Burn + Wind = **Firestorm**; Wet + Lightning = **Conduct**, etc.).

7. **Subweapon Leveling**
   - Subweapons can level up during a run (improving stats, charge cap, buff duration, elemental potency, or prompt efficiency).

8. **Fixed & Randomized Typing Prompts**
   - Some subweapons have **fixed** signature words/sentences (rewarding muscle memory and speed).
   - Other subweapons use **randomized** words/phrases from a themed word pool (testing adaptability and pure typing reflexes).

9. **Procedural / Randomized Weapons**
   - Weapons themselves can have randomized traits, affixes, or generated variants (e.g., element, trigger behavior, prompt length/style, or bonus modifier) to keep every run fresh.

10. **Character Archetypes with Main Weapon + Up to 3 Unique Typing Skills**
    - Each playable character starts with a **fixed main weapon** (auto-attacking).
    - Each character also has **up to 3 unique active skills** triggered via typing.

---

## Decided Core Mechanics (Design Lock-In)

- **Theme / Setting:** **Naruto / Shinobi Jutsu** — weaving jutsu by typing! Massive skill diversity (Substitution Jutsu, Shadow Clones, Flying Raijin teleports, Rasengan, Chidori, Amaterasu, Shinra Tensei, Summons, Eight Gates, etc.; custom music support planned later).
- **Display:** 80x50 VGA 16-color text mode (full foreground/background color, blink disabled for 16 bg colors), mirrored 1:1 in ANSI color for the Linux terminal dev build.
- **Real-Time Controls (No Slow-Mo, No Mode Switching):**
  - **Mouse click-to-move:** Click any tile in the arena to set a move destination so `@` runs there automatically while **both hands stay free to type** (DOS `INT 33h` mouse + Linux terminal SGR mouse tracking).
  - **Arrow keys (`↑ ↓ ← →`):** Direct movement at any time (overrides active click-to-move target).
  - **Main weapon:** Auto-attacks continuously (e.g., Shuriken / Kunai / Taijutsu).
  - **Always-ready Typing Bar:** Letters + Space type directly into the active typing buffer at any time (`Backspace` deletes, `Esc` clears current buffer).
  - **`Enter`:** Releases the active buffer. If it matches an owned jutsu/subweapon or character skill's trigger, it activates and clears the buffer; if mistyped/unmatched, nothing fires (visual feedback only).
- **Multi-Slot Typing Buffers (`1`–`0`) — Pre-Weaving / Buffering Jutsu:**
  - Players start with **1 typing buffer** and can unlock up to **10 buffers** (`1`–`0`) via run upgrades.
  - Pressing `1`–`0` saves the current partial text to the active buffer and switches to the chosen buffer, restoring whatever was previously typed there.
  - Enables pre-weaving long Forbidden/Nuke jutsu across waves or queueing 2-step Nature Transformation combos (`1` → `Enter` → `2` → `Enter`).
  - Trigger prompts contain only letters and spaces (no digits `0`–`9`) so buffer-switching keys never conflict with typing.
- **Per-Run Generated Weapon Triggers (Key Selling Point):**
  - When a jutsu/subweapon is generated/offered in a run, it rolls a **fixed trigger word or sentence** for that run.
  - Players draft jutsu based on *both* combat power/elemental synergy **and** how comfortable/fast the rolled trigger is to type.
  - No slot-number menuing is needed to fire—simply typing any owned jutsu's trigger and pressing `Enter` activates/fuels it, enabling huge arsenals (10–20+ active jutsus & skills).
- **Nature Transformation Reactions (No Weapon Fusion):**
  - **Fire (`Red`) + Wind (`Bright Green`) → Firestorm / Scorch:** Fans flames into a massive blazing AoE.
  - **Water (`Blue`) + Lightning (`Yellow`) → Electro-Conduct:** Chains lightning across soaked enemies.
  - **Water (`Blue`) + Wind (`Bright Green`) → Freeze (Ice):** Chills and freezes enemies in place.
  - **Ice (`Cyan`) + Earth/Impact (`Brown`/`White`) → Shatter:** Frozen enemies explode into ice shrapnel.
  - **Fire (`Red`) + Earth (`Brown`) → Lava / Magma:** Leaves a molten AoE burst on burning/earthen foes.
- **Utility & Mobility Jutsu Examples:**
  - **Substitution (`Kawarimi`):** Instantly swaps `@` to a safe tile, leaving a decoy log (`=`) that draws aggro.
  - **Shadow Clones (`Kage Bunshin`):** Spawns autonomous `@` clones that throw kunai and distract swarms.
  - **Flying Raijin (`Hiraishin`):** Marks tiles with kunai and blinks directly to them with a slash.
  - **Almighty Push (`Shinra Tensei`):** Long-incantation radial knockback nuke.

---

## Project Layout

```text
typevivors/
├── VERSION          # Current version (e.g. 0.1.0)
├── README.md        # Design requirements, architecture, and changelog
├── .gitignore
├── build.sh         # (Planned) DJGPP + CWSDPMI DOSBox-Pure .zip builder
├── build_linux.sh   # (Planned) Native Linux terminal dev builder
├── src/             # C source code (DOS VGA/text + Linux terminal backends)
├── data/            # Word lists, weapons, characters, enemies, reactions
└── release/         # Final DOSBox-Pure .zip bundles only
```

## Build & Target Platform

- **Primary Target — DOS (DOSBox-Pure):** Run `./build.sh` to compile `TYPEVIVR.EXE` via DJGPP (`i586-pc-msdosdjgpp-gcc`) and package `release/dos/typevivors_<VERSION>_dospure.zip` (`TYPEVIVR.EXE`, `CWSDPMI.EXE`, `DOSBOX.BAT`). DOS is the actual target platform (full `INT 33h` mouse, `INT 9` keyboard, VGA 80×50 color text, and future DOS music).
- **Optional Dev Target — Linux Terminal:** Run `./build_linux.sh` to build `release/linux/typevivors_<VERSION>_linux` (best-effort only for fast smoke testing over SSH; mouse/audio parity on Linux is not required).

---

## Changelog

- **0.2.2** — Independent QA fixes (all 6 reported defects): clipped projectile rendering inside arena bounds so projectiles never overwrite borders, added immediate state-change return after `submit_active_buffer()` to prevent trailing keystroke leaks into Level-Up, tracked per-projectile `hit_ids` so piercing projectiles cannot multi-hit the same enemy, prevented half-rendered wrapped triggers in the sidebar (with `+N more (Up/Dn or type)` indicator + Up/Down scrolling), moved `LVL UP` card trigger onto its own line so long Tier 4 triggers never truncate, and made `pick_unique_trigger()` fallback deterministically unique.
- **0.2.1** — Stress-test bug fixes: clamped Level-Up card text strictly inside the modal frame (preventing long Tier 4 upgrade strings from overflowing), capped typing bar input at 52 chars to never touch `Ent:Go/Clr`, aimed Stack-1 Rasengan toward the nearest enemy, made Shadow Clones orbit a defensive perimeter ring around center, added a 0.25s Level-Up input grace timer against accidental mis-picks, and made mid-frame Level-Up transitions atomic.
- **0.2.0** — **Major Pivot — Stationary Center Defense:** `@` is now anchored at the center of the arena for 100% pure keyboard typing! Reworked all skills for stationary play (`Crow Shield` auto-repels swarms & deploys an outward decoy, `Eight Gates` gives 3x Shuriken rate + +50% dmg, `Flying Raijin` flash-slashes remote clusters, `Paper Bomb` hurls mines outward, `Shadow Clone` forms a defensive ring, `Chakra Pulse` emits knockback waves), added strict 5-tier word/sentence length scaling (Tier 0 short words → Tier 4 epic forbidden sentences) + new `Susanoo Purge` forbidden nuke, and wrapped long sentences cleanly in the sidebar.
- **0.1.8** — Reworked `crow` (Crow Substitution) into a stackable auto-escape shield (starts with 1 charge, type `crow` to bank up to 10+ charges): while shielded, `@` glows cyan (`S:x/10` in sidebar), and taking a hit automatically consumes 1 charge to leave a decoy and blink to safety with zero damage.
- **0.1.7** — Playability tuning: `Enter` now ALWAYS clears the active typing buffer (even on mistypes), initial enemy speeds & spawn cadence slowed down significantly (ramping up smoothly by wave), and XP is now granted automatically on kill (no touching gems required; Chakra Pulse grants +25% bonus XP).
- **0.1.6** — Added DOS `INT 33h AX=0x0005` latched mouse-click detection (so fast clicks between frames are never missed), click-and-hold arena steering, and crisp 1-space blue padding before the typing cursor.
- **0.1.5** — Verified live in DOSBox-Pure Unleashed: fixed Title Screen banner/border alignment (`TYPEVIVORS` now fits cleanly inside the red frame in 80×50 VGA).
- **0.1.4** — Adversarial bug-hunt pass: clamped Almighty Push knockback, Flying Raijin blinks, and Shadow Clone spawns strictly inside the arena (with render bounds guards so entities can never draw onto the sidebar/border), fixed Shatter shrapnel re-freezing the shattered enemy, trimmed accidental trailing spaces on Enter, added X-bounds check on Level-Up card clicks, and made Amaterasu target up to 60 tiles (without wasting cooldown if no enemies exist).
- **0.1.3** — Snappier early-game pacing (3 immediate enemies on start, 18 XP for Lv.2, 8.5-tile base XP magnet) and Amaterasu flame spread now also applies Fire status for chain Wind/Earth reactions.
- **0.1.2** — Playtest polish: fixed Title banner (`TYPEVIVORS`), cleared buffer on cooldown hits to prevent text jamming, fixed DOS Crow Substitution default-mouse teleport bug, inlined DOS `INT 9` ISR push for safer DPMI locking, added background-only mouse hover highlight, distinct `o`/`+` XP gems, 1-line jutsu effect descriptions on Level-Up cards, smart prefix-match sorting in the sidebar, clickable buffer tabs, and full-frame Linux PTY write loop.
- **0.1.1** — Organize release outputs into per-platform subdirectories: `release/dos/` and `release/linux/`.
- **0.1.0** — First playable DOS + Linux build: 80×50 16-color ASCII arena, Arrow-key & mouse click-to-move, always-ready typing bar with `1`–`0` spell buffers, Itachi Uchiha starter kit (Shuriken Mastery + Crow Substitution, Fireball, Amaterasu), 16 randomized discoverable jutsus across Charge/Overdrive/Stacking/Nuke archetypes, 5 Nature Transformation elemental reactions, and level-up drafting.
