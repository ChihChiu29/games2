# DoomType — DOOM / Quake Pixel-Art Typing Survivor

A browser-based **HTML5 Canvas + JavaScript** pixel-art center-defense typing survivor set in a **DOOM / Quake** demon-slaying arena, with heated non-stop word-stream typing, DOOM MP3 music, Web Audio SFX, and ComfyUI-compatible pixel-art sprites.

> **Earlier Concept Archive:** The DOS 80×50 color-ASCII Naruto/Itachi typing survivor (v0.1.0–v0.2.2, archived at git commit `"last ascii"`) lives in [`../typevivors/`](../typevivors/README.md) (**"Naruto ASCII idea"**).

---

## Core Design & Requirements

### 1. Pixel-Art Visuals (HTML5 Canvas)
- Full **24-bit RGBA pixel-art** sprites, projectiles, muzzle flashes, explosions, burning/plasma effects, recharging shield rings, medkits, and crisp HUD rendered on HTML5 Canvas (`imageSmoothingEnabled = false` for razor-sharp pixels) at 60 FPS.
- Sprites (Slayer, DOOM/Quake demons, weapons, projectiles, medkits, effects) support **ComfyUI-generated** transparent PNGs in `web/assets/sprites/` (ComfyUI server: `http://192.168.1.245:8188`), with crisp built-in procedural pixel-art fallbacks so the game runs out of the box.

### 2. DOOM / Quake Theme & Arsenal
- Stationary Slayer anchored at the center of a hellish arena, defending against waves of iconic DOOM/Quake enemies (Imps, Pinkies, Shielded Troopers, Cacodemons, Revenants, Mancubi, Cyberdemons, Shamblers, etc.).
- **All weapons are DOOM / Quake guns**, each with distinct firing profiles (`X` projectiles, spread angle `Y`, speed `Z`, special effects) and **1–3 word phrases** scaled by weapon power:
  - **1-Word Light/Fast Guns:** e.g., Pistol, Combat Shotgun, Nailgun, Machinegun.
  - **2-Word Heavy/Tactical Guns:** e.g., Super Shotgun (wide high-pellet burst), Plasma Rifle (**bonus damage vs. enemy shields**), Chaingun (rapid stream), Grenade Launcher (explosive AoE), Flamer (applies **burning DoT**), Railgun (high-speed piercing beam).
  - **3-Word Devastators / Superweapons:** e.g., Rocket Launcher (massive explosive splash + knockback), BFG 9000 (screen-shredding plasma orb + arc tendrils), Thunderbolt (heavy shield-melting chain lightning).
- **Large Arsenal Capacity:** Player can hold **10+ weapons** simultaneously to counter varied enemy types (Plasma vs. shields, Explosives vs. clusters, Railgun vs. armored heavies).

### 3. Heated Non-Stop Stream Typing Mechanic (No Enter Needed!)
- **Non-stop typing stream:** The player types **space-separated words continuously** without hitting `Enter` after every weapon.
- **Automatic Evaluation Trigger:** A check runs automatically whenever:
  - There is a **pause in typing** (e.g., `~0.50s` idle threshold), **OR**
  - The typing line reaches a **length/word-count threshold** (e.g., `>= 4` words or `>= 36` chars).
- **Word-Stream Matching Rules (scanning from the beginning of the buffer):**
  - **(a) Single-word gun:** Immediately triggers the gun and consumes that word.
  - **(b) Multi-word gun (order-independent!):** If the buffer contains all words of a 2-word or 3-word gun (**ignoring word order!**), triggers that gun and consumes those matched words.
  - **(c) Unmatched junk word:** If a word does **not** match any word of any owned gun, removes/discards it automatically (self-healing typos!).
  - **(d) Partial match:** If a word matches *part* of an owned multi-word gun, keeps it in the buffer so the player can finish the phrase on the next burst.

### 4. Manual Level-Up Trigger & Upgrades
- **Blinking Indicator (No Forced Interruption):** Reaching enough XP does **not** interrupt typing. A **blinking `LEVEL UP!` indicator** appears on screen, and the player opens the upgrade screen whenever ready with a dedicated key (e.g., `Tab` or `Enter`).
- **Two Upgrade Categories:**
  1. **New DOOM/Quake Guns with Randomized Modifiers:** Mutated attributes (more pellets, wider/narrower spread angle, faster projectile speed/fire rate, bonus splash, longer burn, higher shield-break) + rolled 1–3 word phrase.
  2. **Player Attribute Upgrades:** Global boosts such as **All Gun Damage +X%**, **Crit Chance +X%**, **+Extra Projectiles/Ammo Fired**, **Shield Capacity / Recharge Rate**, **Max HP**, etc.

### 5. Recharging Shield & Medkit Drops
- **Recharging Energy Shield:** Absorbs incoming hits above HP and slowly regenerates over time (upgradeable on Level-Up).
- **Medkit Drops:** Killing enemies has a small chance to drop **HP recovery Medkits** that restore health.

### 6. Escalating Enemy Quality Over Raw Spam
- Spawn pace stays roughly steady so the player always has tactical time to choose the right gun/synergy.
- Over time, **stronger and more specialized enemies** enter the mix (shielded troopers weak to Plasma, armored heavies needing Railgun/Rockets, fast flankers, mini-bosses, and bosses).

### 7. DOOM Music & Web Audio SFX
- Source tracks from `http://192.168.1.245:3000/`:
  - `DOOM chatgpt.mp3`
  - `DOOM qwen1.mp3`
  - `DOOM qwen2.mp3`
- Selected loopable segments played via HTML5 / Web Audio API alongside punchy synthesized gunshot, plasma, explosion, shield-hit, medkit, and keystroke SFX.

---

## Project Layout

```text
typing_games/
├── typevivors/            # Archived DOS 80×50 ASCII "Naruto ASCII idea" (v0.2.2)
└── doomtype/              # Current HTML5 Canvas + JS DOOM/Quake pixel-art edition
    ├── VERSION
    ├── README.md
    ├── .gitignore
    ├── build.sh           # Packages portable web .zip into release/
    ├── scripts/serve.sh   # Starts LAN-accessible HTTP server (0.0.0.0:8080)
    ├── web/               # index.html, js/, assets/sprites/, assets/music/, assets/sfx/
    └── release/           # Final portable .zip bundles
```

## Quick Start (LAN Server)

```bash
./scripts/serve.sh        # listens on 0.0.0.0:8080 (prints local + LAN URLs)
./scripts/serve.sh 9000   # optional custom port
```

---

## Changelog

- **0.3.2** — Added universal floating-text de-overlap in `spawnFloat()` so `RELOAD` and medkit/`FULL HP` labels never collide.
- **0.3.1** — Staggered simultaneous `RELOAD` floating labels to prevent overlap and ignored Space key cleanly in WPM/SFX tracking.
- **0.3.0** — **Auto-Fire + Typing Reload:** Loaded guns now auto-fire survivor-style on their own cadences while spaceless typing reloads empty/low magazines (with live `ammo/max` gauges, blinking `EMPTY!` alerts, `DSSGCOCK` reload SFX, `Extended Mag` / `Rapid Cycle` modifiers, and `Auto-Loader` upgrade).
- **0.2.0** — Switched to **spaceless continuous typing** (no spaces needed!), replaced hardcoded word list with **9,275 real English words** from Hunspell `en_US.dic` (`web/assets/dictionary.txt`), and randomized **all** gun words (including starters) on every new run.
- **0.1.5** — Added `scripts/serve.sh` LAN-accessible launcher (`0.0.0.0:8080`).

- **0.1.1** — Added 11 authentic DOOM II WAV gun/game SFX extracted from `UZDoomPB4/UZDoom64/DOOM2.WAD` (`pistol`, `shotgun`, `ssg`, `plasma`, `rocket`, `boom`, `bfg`, `flame`, `rail`, `medkit`, `hurt`), and fixed all 11 defects from Round 1 independent QA (3 distinct stat cards when full at 12 guns, `dirty` flag preventing 60Hz re-evaluation on kept partials, clipped + auto-scrolling typing bar chips, modal click-zone isolation, persistent Level-Up draft preventing `Esc`+`Tab` reroll exploit, Thunderbolt beam + chain-lightning arcs, completed multi-word GREEN chip highlight, clean `TypingStream.clear()`, full-HP medkit shield overflow/label, safe `audio.js` fallback, and `rollUniquePhrase` fallback collision guard).
- **0.1.0** — Initial HTML5 Canvas + JS DOOM/Quake pixel-art build with 10 ComfyUI-generated sprites, 13 DOOM/Quake weapons, heated non-stop word-stream typing engine, manual blinking `[TAB]` Level-Up, recharging shield, medkit drops, and 3 DOOM MP3 music tracks.
