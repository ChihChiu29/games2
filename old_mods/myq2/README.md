# MyQ2 (Quake II for DOSBox-Pure)

Quake II (`Q2DOS`) compiled for 32-bit DOS via DJGPP with:
- **Single Player + SP Randomizer:** Full Single Player campaign (`baseq2/gamex86.dxe`) with toggleable **SP Randomizer** (`Game -> sp randomizer`, default ON): shuffles weapons/armor/powerups (never touching keys/quest items), shuffles regular Strogg enemies within matching size & flight tiers, and rolls a per-level twist (Vampire, Low Gravity, Bonus Starting Weapon, Overcharged 125 Max HP, or Standard Randomized).
- **Random Bot DM Arena:** Built right into the Main Menu (`BOT DM` / `[R]` or `Multiplayer -> Random Bot DM`) using **ACE Bot** (`ace/gamex86.dxe`) strictly on the **8 official id Software DM maps (`q2dm1`–`q2dm8`)** with pre-built **ACE Bot `.nod` pathway files** (`ace/nav/q2dm1.nod`–`q2dm8.nod`) so bots actively navigate corridors, stairs, platforms, water, and pickups.
- **Randomization each Bot DM match:**
  - Random map selection from `q2dm1`–`q2dm8` (auto-rotates to a new official map on match end)
  - Random bot count (`3–6` or fixed `2–8`) with randomized names & skins
  - **Item Shuffle:** Randomizes weapon, armor, and powerup pickups on each match
  - **Random Mutators:** Classic Arena, Low Gravity, Heavy Loadout, Rail & Rockets, Vampire (`+15 HP/Frag`), Armor Surge
- **Slow HP & Ammo Regen:** Enabled by default in both Random Bot DM and Classic mode (`myq2_hpregen 1`, `myq2_ammoregen 1`; configurable `off` / `slow` / `medium` in UI or console)
- **Accurate 3D Aiming** + pre-configured **WASD + Mouse Freelook** (`autoexec.cfg`)

## DOSBox-Pure Usage
1. Load `release/quake2dospure_<VERSION>.zip` directly in **DOSBox-Pure** (recommend 64 MB RAM & Pentium/Max CPU speed, Direct Mouse mode).
2. `DOSBOX.BAT` auto-launches `Q2.EXE`.
3. From the Main Menu:
   - Press **`R`** (or go to **Multiplayer -> Random Bot DM**) to configure & launch a Random Bot DM match.
   - Or choose **Game** for Classic Quake II Single Player!
   - Press **`R`** in-game anytime to open the Random Bot DM menu and re-roll a new match.

## Building
```bash
chmod +x build.sh
./build.sh
```
Requires retail `pak0.pak` and `pak1.pak` (and optional `pak2.pak`) in `original_paks/`.

## Changelog
- **v1.10** — Fixed invisible bots bug by bundling official Quake II 3.20 `baseq2/players/` models, VWep weapon models, skins, and voices (`male`, `female`, `cyborg`) into the release ZIP; added **Bot Difficulty (`bot skill`)** selector (`easy`, `normal`, `hard`, `nightmare`, backed by `myq2_botskill`) in the Random Bot DM menu scaling bot aim accuracy, target lead prediction, trigger rate, turn speed, and combat strafing.
- **v1.9** — Fixed `MYQ2 RANDOM BOT DM` menu subtitle coordinate double-offset (now uses 320x240-relative `M_Print` coordinates so it aligns cleanly below the banner at both 320x200 and 640x480) and shortened Random DM & Game menu status bar strings so they never clip at 320px width.
- **v1.8** — Moved `myq2/` back to repo root; removed Zombie Survival mode completely so MyQ2 focuses cleanly on **Bot DM Arena** + **Single Player**; added prebuilt **ACE Bot `.nod` pathway files** (`ace/nav/q2dm1.nod`–`q2dm8.nod`, using official ACE Bot `q2dm1.nod` + BSP-generated navigable graphs for `q2dm2`–`q2dm8`) and resilient item-node relinking; added **Single Player Randomizer** (`Game -> sp randomizer`, `myq2_sp_random 1`) shuffling non-key weapons/armor/powerups, tier-matched Strogg enemies, and per-level twists.
- **v1.7** — Bound `MWHEELUP`/`MWHEELDOWN` to `weapnext`/`weapprev` in `autoexec.cfg` so mouse wheel immediately switches weapons instead of only scrolling the inventory icon bar.
- **v1.6** — Removed community maps (now strictly uses the 8 well-lit official id Software DM maps `q2dm1`–`q2dm8`); fixed Zombie Survival enemies sitting idle after spawn (now immediately sprint toward the player after `walkmonster_start_go` finishes and continuously track player position); thinned weapon spawns by ~55% and added **dynamic random weapon/armor/powerup respawns** so the same pad spawns a different random weapon next time!
- **v1.5** — Fixed boot sequence so `Q2.EXE` launches straight into the Main Menu over the live `d1` demo background (removed `+exec` from `DOSBOX.BAT`, auto-exec `autoexec.cfg` + `d1` + `menu_main` in `Qcommon_Init`); redesigned `BOT DM` and `ZOMBIE` Main Menu buttons by cloning `pak0.pak`'s exact dark metallic pill plaque + left bolt hole + engraved serif bevel; visually verified with live in-game DOSBox-X screenshot!
- **v1.4** — Integrated **BOT DM** and **ZOMBIE** directly into the native Quake II Main Menu with matching palette `.pcx` button graphics (arrow-key + Enter navigation); added 7 verified open-terrain/courtyard/fortress/colosseum/crypt maps (`arena1`, `bridge`, `coloss`, `courtyard2`, `fortress`, `ruins2`, `crypt`) as Zombie Survival's default arena pool; added `EXIT` to `DOSBOX.BAT` so DOSBox Pure exits cleanly when quitting the game.
- **v1.3** — Zombie Survival polish & balance: added **Difficulty** (`Normal` / `Hard` / `Nightmare`) in the UI, rebalanced RPG upgrades (capped Vampiric Rounds at 25%, tuned Quad Surge to 8s/+4s, Arsenal upgrades grant +10% dmg if already owned), auto-reopen upgrade menu if dismissed, fixed CTF tech powerups spawning when `ctf=0`, fixed `%` display in centerprints; verified full 3-round + upgrade + lifesteal playthrough live in DOSBox-X.
- **v1.2** — Added **Zombie / Wave Survival (Roguelite)** mode (`[Z]` on Main Menu or `Multiplayer -> Zombie Survival`): picks a random compact arena (11 tight maps), escalating Strogg waves + Boss every 5th round, anti-stuck AI watchdog, built-in **Heal per Damage** (5% base, stackable), and 3-card Roguelite RPG upgrades between rounds (`[`/`]`+Enter or `F1`/`F2`/`F3`).
- **v1.1** — Fixed `ctf` defaulting to `1` in `ace/gamex86.dxe` (Random Bot DM now launches cleanly in Free-For-All Deathmatch with bots fighting everyone, verified in DOSBox-X).
- **v1.0** — Initial Q2DOS + ACE Bot build for DOSBox-Pure: Random Bot DM UI menu, 18-map pool (8 official + 10 verified stock-texture community classics), item shuffle, 6 random match mutators, slow HP & ammo regen, Classic SP/DM preserved.
