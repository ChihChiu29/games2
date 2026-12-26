# DDRAGE — Double Dragon × Streets of Rage 4 (DOS Roguelike Demake)

## 1. Platform Verdict: DOS (DOSBox-Pure) vs. GBC

**DOS (32-bit DJGPP + VGA Mode 13h 320×200 256-color) is strongly recommended over GBC** — it is both easier to build cleanly and dramatically better suited to a chaotic roguelike beat 'em up:

| Aspect | DOS (DJGPP + VGA Mode 13h) | Game Boy Color (GBC) |
|---|---|---|
| **Crowd size & chaos** | 12+ simultaneous enemies + particles + weapons with **zero flicker** | Hardware limit of **10 sprites per scanline** (crowds & VFX flicker/vanish) |
| **Visuals & VFX** | 320×200, 256 colors, parallax streets, Fire/Electric/Toxic particles, hitsparks, 3-TV perk picker | 160×144, 4 colors/sprite, tight VRAM tile limits |
| **Audio** | Sound Blaster 16 PCM SFX + AdLib/OPL2 FM synth chiptunes | 4-channel Game Boy PSG |
| **Toolchain & Code** | Pure C99 (`i586-pc-msdosdjgpp-gcc` in `portlibs/djgpp/`), flat 32-bit RAM, zero bank-switching | Tight 8-bit Z80/SM83 + ROM bank-switching |
| **Distribution** | Single `.zip` dropped directly into **DOSBox-Pure** (`DOSBOX.BAT` auto-launch + native gamepad) | `.gbc` ROM |

*Note:* `CWSDPMI.EXE` is already in the repo (`old_mods/myq2/src/q2dos/CWSDPMI.EXE`); we just install the Linux DJGPP cross-compiler into `portlibs/djgpp/` (shared across DOS projects per `AGENTS.md`).

---

## 2. Game Design: Double Dragon World × SoR4 Roguelike Power

### A. Double Dragon Feel (Stages, Enemies, & Combat)
- **3 Playable Heroes:**
  - **Billy** (Balanced — *Hurricane Kick*, *Dragon Blitz*, *Dragon Spirit* Star Move)
  - **Jimmy** (Powerhouse — *Crushing Elbow*, *Rising Uppercut*, *Inferno Slam* Star Move)
  - **Marian** (Fast/Agile — *Flash Kick*, *Acrobatic Dash*, *Tempest Barrage* Star Move)
- **Visual Style — Authentic GBC Pixel-Art Aesthetic on DOS VGA Mode 13h:**
  - Crisp, chunky **Game Boy Color** pixel art (bold 1px black outlines, 4-tone saturated color ramps per sprite/tile, dithering, and vibrant Fire/Electric/Toxic elemental sparks) rendered at 60 FPS on 320×200 VGA with **zero scanline flicker**.
- **Core Combat (DD moveset + Free Arcade Motion Specials — NO HP cost!):**
  - 4-hit melee combo (`Jab → Jab → Cross → Uppercut`), **Back Elbow** (classic DD signature!), **Jump Kick**, **Grab → Knee ×2 → Throw** (thrown enemies bowl over crowds!).
  - **Free Directional Special Moves (zero health cost):**
    - **`← → + Attack` or `→ → + Attack` / `← ← + Attack`:** **Dragon Blitz** (armored forward rush!)
    - **`↓ ↑ + Attack`:** **Rising Hurricane** (invincible spinning uppercut launcher!)
    - **`↓ → + Attack` or `↓ ← + Attack`:** **Dragon Wave** (piercing chi shockwave!)
  - **Star Move:** Invincible screen-clearing super (earned via pickups or 40+ hit combos).
  - **Arcade Juice:** 3–5 frame hitstop on heavy hits, directional screen shake, color-coded hitsparks, floating combo counter, and knockback bounces.
- **6 Classic Double Dragon-Style Stages:**
  1. **City Slums & Garage** — brick alleys, shutter garage, dumpsters → Boss: **Abobo**
  2. **Industrial Factory & Elevator** — conveyor belts, girders, hazard pit → Boss: **Burnov**
  3. **Neon Chinatown Alley** — lanterns, rooftops, noodle stalls → Boss: **Chintai & Shadow Twins**
  4. **Harbor Docks & Cargo Ship** — crates, water edge, shipping containers → Boss: **Bolo & Linda Elite Duo**
  5. **Shadow Dojo & Trap Hall** — tatami, sliding doors, spike/spear walls → Boss: **Shadow Clone** (mirrors your moves!)
  6. **Willy's Fortress** — armored halls, explosive barrels → Final Boss: **Machine Gun Willy**
- **Classic DD Enemy Roster:**
  - **Williams** (brawler — punch/kick/knife/bat), **Roper** (heavy — throws crates/barrels), **Linda** (mid-range whip lash), **Ninja** (fast leaps + shuriken), **Abobo** (super-armor bruiser + ground slam), **Armored Guard** (shielded elite).

### B. SoR4 Roguelike Power & Chaos Loop
- **Choose-1-of-3 Bonus TV Drops:**
  - Free starter perk 1 second into Stage 1.
  - Score-driven upgrades (scaling `10,000 → 25,000` pts, `+2,500`/upgrade) drop at the next `"GO!"` beat (multi-upgrade chaining supported).
  - Boss-clear bonus perk carried into the next stage.
  - 12.5% crate surprise perk (max 2/stage) & 25% Elite Bounty perk drop!
- **Stacking Elemental & Power Perks (18+ Perks; Fire + Electric + Toxic stack!):**
  - **Elemental:** *Fire Blitz* (burn + knockdown explosion), *Electric Special* (chain lightning arcs), *Toxic Strikes* (venom DOT + armor shred), *Elemental Weapons* (imbues all held weapons).
  - **Offense:** *Raw Power* (+25% dmg), *Glass Cannon* (+75% dmg, -25% max HP), *Combo Fury* (+2% dmg per combo hit), *Shadow Echo* (afterimage repeats your heavy finisher), *Crit Elbow* (30% 2× crit on elbows/throws).
  - **Survival & Mobility:** *Blood Thirst* (vampiric lifesteal on hits, disables food heals), *Iron Skin* (-20% dmg taken), *Turbo Feet* (+25% move/attack speed), *Second Wind* (auto-shockwave once per stage at <20% HP).
  - **Chaos & Weapons:** *Golden Arsenal* (weapons never break + bonus dmg), *Dynamite Pockets* (every 15th hit drops a lit dynamite stick), *Star Collector* (+1 Star & faster combo star threshold).
- **Chaos Weapons Pool:** Baseball Bat, Steel Pipe, Whip, Knife, Dynamite, Katana, Golden Halberd, Laser Sword.
- **4-Phase Arcade Difficulty Arc (inspired by SoR4 v1.18):**
  - Ramping enemy wave counts, **Randomized Normal Enemies** per run, **Elite Promotions** (golden/crimson aura + super armor + guaranteed weapon + 25% perk drop), **Surprise Mini-Bosses** (Stages 3–6), and **40+ Hit Combo Star Drops**.

---

## 3. Technical Architecture (Clean C99 Engine)

```text
ddrage/
├── VERSION
├── build.sh             # Cross-compiles DDRAGE.EXE via DJGPP & packs release/ddrage_<VER>.zip
├── DESIGN.md
├── README.md
├── src/
│   ├── main.c           # Fixed 60Hz game loop, state machine (Title/Select/Play/Perk/Win/GameOver)
│   ├── vga.c / vga.h    # Mode 13h (320x200x8) double-buffered software renderer, palette, bitmap font
│   ├── input.c / input.h# Keyboard INT 9h multi-key handler + DOS joystick/gamepad (DOSBox-Pure)
│   ├── sound.c / sound.h# Sound Blaster 16 PCM SFX mixer + AdLib/OPL2 FM music synth
│   ├── sprites.c        # Procedural/embedded pixel-art sprite sheets & palette-swapped enemy variants
│   ├── combat.c         # 2.5D hitboxes, combos, grab/throw, green HP specials, hitstop, particles
│   ├── perks.c          # Roguelike perk registry, 3-TV picker, elemental stacking, synergy hooks
│   ├── stages.c         # 6 DD-style scrolling stages, wave triggers, crates, pits, bosses
│   └── ai.c             # Enemy AI state machines, randomizer, elite promotion, mini-bosses
└── release/
    └── ddrage_<VER>.zip # DOSBox-Pure ready zip (DDRAGE.EXE + CWSDPMI.EXE + DOSBOX.BAT)
```

---

## 4. Incremental Milestones

1. **v0.1 — Playable Vertical Slice:** VGA Mode 13h renderer, keyboard+gamepad input, SB16/OPL2 audio, Billy playable with full DD+SoR4 moveset, Stage 1 (*City Slums*) with Williams/Roper/Linda/Abobo, and DOSBox-Pure `.zip` verified in headless DOSBox-Pure.
2. **v0.2 — Full Roguelike Loop:** 3-TV perk picker, all 18+ stacking perks (including Fire/Electric/Toxic VFX), green recoverable HP specials, Star Moves, crate/elite drops, and 40-hit combo stars.
3. **v0.3 — Full 6-Stage Arcade Campaign:** All 6 DD stages & bosses, Billy/Jimmy/Marian roster, Chaos Weapons, Enemy Randomizer, Elite Promotions, and 4-Phase Difficulty Arc.
