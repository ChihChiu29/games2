# Samurai Shodown Anthology (PSP) Mod

Mod for **Samurai Shodown Anthology (PSP)** (`samurai_shodown.iso`), starting with **Samurai Shodown II** + unlocking hidden **Samurai Shodown V Special** on the disc.

## Features (v1.0)
- **Samurai Shodown V Special (`sho5s`) Enabled:** Replaces Slot 0 (`SAMURAI SHODOWN I`) with the hidden **`SAMURAI SHODOWN VS`** (`gid = 11`, `sho5s`) already present on the UMD (`SHOROM.POD` + `SSBS/SHO5S.POD`). Menu slots are now: **SSV Special, SS II, SS III, SS IV, SS V, SS VI**.
- **Samurai Shodown II (`roms\sho2\sho2.ppr`) Full Mod:**
  - **True Randomized Opponents:** Replaced the 8 preset order tables (`0x13f96`) with an in-ROM 68000 Fisher-Yates shuffle across all 15 playable fighters (`0..9, 11..15`), picking 12 unique random opponents every run (followed by Mizuki & Kuroko).
  - **Flat-ish CPU Difficulty Curve:** Flattened all 8 selectable Difficulty Levels (`0x2fe938..0x2feb77`) so Match 1 starts right around your selected difficulty (no passive Stage 1–2 AI) and stays fair through the end (no sudden drop to `0` frame-1 input reading on Normal).
  - **Endless Survival Mode:** Hold the **D** button when confirming your character to activate Endless Survival (sets flag `-$71fd(a5)`). After beating Mizuki, the match counter resets and deals a brand-new shuffled 12-fighter roster endlessly at your chosen flat-ish difficulty.
  - **Keyboard-Friendly Simplified Special Moves (All 18 Characters):** Simplified 203 special/super/weapon-breaking command sequences in-place (`0x6c9ea`):
    - Quarter-circles (`↓ ↘ →` / `↓ ↙ ←`) → `↓ →` / `↓ ←` (both keyboard and arcade stick diagonals work!)
    - Dragon Punches (`→ ↓ ↘`) → `→ ↓ →`
    - Half-circles (`← ↙ ↓ ↘ →`) → `← ↓ →`
    - Super / Weapon-Breaking pretzels → diagonal-free cardinal sequences (e.g., `→ ↓ ← → + A`, `← ↓ ← ↓ + BC`)
    - Slightly widened tight timing windows (`+4f`, min `14f` on non-charge steps).

## Building
```bash
chmod +x build.sh
./build.sh
```
Requires retail `original/samurai_shodown.iso`, `7z`, `mkisofs`, and `python3` (with `capstone`).

## Changelog
- **v1.7** — Unified **SS II–V & V Special default controls** and fixed **SamSho IV Stage 1–2 passive AI**:
  - **Unified Controls (`BOOT.BIN` `0x1364e0..0x136540`):** Extended the `J / K / L` = Light / Mid / Heavy Slash and `U / I / O` = Kick & Special/Macro layout to **SamSho III & IV** as well (via PC-relative branch to the shared helper at `0x136524` using existing relocated `jal`/`j` slots): `L (Circle)` = Heavy Slash (`C`), `U (L)` = `B+C` / `B+C+D`, `I (Triangle)` = Kick (`D`), `O (R)` = Rage (`A+B+C`).
  - **SamSho IV Active Early AI (`sho4.ppr`):** Raised `sho4`'s difficulty table floor (`0x4ac720`) above the `d4 <= 4` dead-zone in table 8/9 (`0x4ac840`/`0x4acb40`) where action probability was `0` (Level 4 Normal now `8..11` from Stage 1), and flattened `sho4`'s two stage-indexed AI idle/cooldown timer tables at `0x30f98` and `0x31060` so Stage 1 & 2 opponents fight actively from Match 1.
- **v1.6** — Fixed **Samurai Shodown V Special music & SFX** and updated **SSV / SSV Special default controls**:
  - **SSV Special Audio Fix (`0x199820` in `BOOT.BIN`):** Patched `CSoundEmulator`'s audio-prefix string for `gid=11` (`"sho5s"` → `"sho5"`) so SSV Special loads all 53 `sho5_bgm_*.at3` tracks from `SHOMUSIC.POD` and all 1,380 `sho5_sfx_*.vag` sound effects from `PSPSOUND.POD` without affecting `roms\sho5s\sho5s.ppr` or `save\sho5s\sho5s_lvl0.ngs`.
  - **SSV & SSV Special Default Controls (`0x136518`/`0x1364f8`):** Swapped `Circle (L)` and `R (O)` macros so **`J / K / L` (Square / Cross / Circle) = Light / Mid / Heavy Slash (`A` / `B` / `A+B`)** and **`U / I / O` (L / Triangle / R) = Kick (`C`) / Special (`D`) / Rage Explosion (`A+B+C`)** (also moved III/IV macro 1 to `Circle` and shared `A+B+C` to `R`).
- **v1.5** — Static 68000 audit bugfixes across `sho3`, `sho4`, `sho5`, and `sho5s` (`tools/patch_sho345.py`):
  - Fixed **`sho5s` Arcade completion Line-F crash**: moved survival hook from `0x10ef0` to `0x10ef4` so `0x10eee: bra.b $10ef4` lands on a valid instruction boundary instead of mid-`jmp`.
  - Fixed **`sho4` Survival Mode crash**: Survival branch in `cave_opp` now jumps to `setup_pick` so `a3` is saved/loaded (`tbl_va`) and restored cleanly on exit (also preserved `a1` in `sho5`).
  - Fixed **Wave-2+ Endless Survival persistence** in all 4 games: `sho3` uses bit 15 of `$47c(a5)` as a Wave-2+ marker (reset automatically on new run), and `sho4`/`sho5`/`sho5s` wrap stage to `1` instead of `0`.
- **v1.4** — Expanded the full mod suite to **Samurai Shodown III (`sho3.ppr`), IV (`sho4.ppr`), V (`sho5.ppr`), and V Special (`sho5s.ppr`)** (added POD4 DBC codecs 5/6/7 `CRLEDecompress` to `pod4_tool.py` and 68000 patchers in `tools/patch_sho345.py`):
  - **Live Randomized Opponents:** Replaced fixed per-character pools (`sho4`, `sho5`) and seeded all 4 games' PRNGs with Neo Geo's live 60Hz VBlank counter (`$10fd0f.l`) + salt so every run faces a fresh random roster (never touching player Slash vs. Bust choice!).
  - **Flat-ish CPU Difficulty Curve (Levels 1–8):** Flattened CPU difficulty tables in `sho3` (`0x0ff718`), `sho4` (`0x4ac720`), `sho5` (`0x7d8f88`), and `sho5s` (`0x7d8f88`) so Match 1 starts engaging right around your chosen Difficulty setting (Level 4 Normal: `6..9` out of `0..15`) without sudden end-game SNK cheese.
  - **Endless Survival Mode:** Hold **D (`Triangle` / `I`)** when confirming your character into Match 1 in any of II, III, IV, V, or V Special to play endlessly through shuffled waves at your chosen flat-ish difficulty.
  - **Skip Neo Geo BIOS Loading Animation:** Disabled the Neo Geo BIOS `MAX 330 MEGA` eyecatcher (`0x114 -> 0x02`) across **all five** games (II, III, IV, V, and V Special).
- **v1.3** — Verified live in PPSSPP 2.0.2! Fixed **Slot 1 (SSV Special) menu, CoreMenu & loading-screen icons** by disabling the RAM-embedded `.ui` overrides registered at `0x1424bc..0x1425b4` in `BOOT.BIN` (`data\psp\MainMenu.ui`, `CoreMenu.ui`, `loadingui.ui` -> `.xx`) so the engine loads our patched `COMMON.POD` UIs (emerald/blue-tinted `SS5_logo.tga` + `logos_small.tga` + Yoshitora art); fixed **Slot 1 (`sho5s`) Arcade Mode crash** by keeping `save\sho5s\sho5s_lvl0.ngs` intact (avoiding the pre-`beginFrame` GE display-list overflow), wiring `sho5s` (`gid=11`) in all Neo Geo tile-cache/package/frame/ROM jump tables (`0x19829c`, `0x198314`, `0x198478`, `0x199af8`, `0x19b7cc`), and redirecting `sho_events.cpp` (`0x136d34`) from `"No support for your game"` to `sho5`'s handler (`0x136f80`); skipped **SamSho II's Neo Geo BIOS `MAX 330 MEGA` loading animation** (`sho2.ppr` header byte `0x114: 0x00 -> 0x02`).
- **v1.2** — Fixed **Circle (`L`) = A+B Heavy Slash** in SamSho II (patched the second copy of the base control initializer at `0x136690`/`0x1366a8` in `BOOT.BIN`); fixed **SamSho II opponent RNG** when booting from `sho2_lvl0.ngs` savestate by mixing Neo Geo's live 60Hz VBlank counter (`$10fd0f`) into the Fisher-Yates shuffle; wired **`sho5s` (`gid=11`)** across all 3 `switch(game_id)` jump tables (`0x1a02d4`, `0x1a04b4`, `0x1a1d1c`) + `CoreMenu.ui` (`0x131658`, `char_ss5_start.tga`) and disabled the incompatible 557 KB `sho5s_lvl0.ngs` savestate so **Samurai Shodown V Special** cold-boots cleanly!
- **v1.1** — Updated Slot 1 (*Samurai Shodown V Special*) Main Menu icon in `COMMON.POD` (`MainMenu.ui`) to a gold-tinted `SS5_logo.tga`; patched default PSP button mappings in `BOOT.BIN`/`EBOOT.BIN` across SamSho II–V & V Special so `L/Triangle/Square/Cross` (`U/I/J/K`) are the 4 main Neo Geo buttons (`C/D/A/B`: Light Kick, Mid Kick, Light Slash, Mid Slash in II; Heavy Slash, Kick, Light Slash, Mid Slash in III–V) and `R/Circle` (`O/L`) are the 2 combo/special macro buttons (`C+D` Heavy Kick / `A+B` Heavy Slash in II; game macros 1 & 2 in III–V/VS).
- **v1.0** — Initial release: enabled hidden **Samurai Shodown V Special** in Slot 0 (`BOOT.BIN`/`EBOOT.BIN`), built POD4 (`CDBC` + `CLZW` + `CHuffman`) extractor/repacker, and patched **SamSho II** with Fisher-Yates opponent randomization, flattened 8-level CPU difficulty curve, Endless Survival (hold `D` on character confirm), and 203 keyboard-friendly simplified special/super move sequences.
