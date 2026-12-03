# Romance of the Three Kingdoms V PK (DOS) — Simplified Domestic + Random Map Mod

Custom binary mod of **San V PK (三国志5 威力加强版, DOS Chinese)** packaged as a ready-to-boot **DOSBox-Pure `.zip`**.

## Features
1. **Greatly Simplified, Officer-Driven Auto-内政 (Same for Player & AI)**
   - Keep **Politics (外交/计略/人事)** and **Battles** intact, while removing tedious monthly domestic clicking.
   - Assign **1–4 officers to Domestic Duty (`担当 → 内政`)** in a city, and every month each assigned officer automatically develops that city based on their attributes — **exact same rules for Player and AI**:
     - **政治 (Pol)** → Commerce (`商业`)
     - **智力 (Int)** → Flood Control (`治水`)
     - **魅力 (Cha)** → Farming (`开发`) and People's Loyalty (`民忠` when `< 92`)
     - **武力 (War)** → City Defense (`防御`)
   - **Controlled Monthly Randomness:** Each month, ~70% of the time an officer works on their attribute-determined specialty, and ~30% of the time they roll a different unmaxed domestic activity (plus random gain variance and a small Commerce/Farming trickle when focusing on Order/Flood/Defense).
   - **Unassigned Fallback:** Cities with 0 officers flagged for `内政担当` still automatically develop at **50% power** using their highest `(Int+Pol+Cha)` stationed officer so freshly conquered or AI cities never stall.
   - **Smarter AI Turn Economy:** AI's redundant old manual domestic command (`0x0e402`) is disabled so AI relies on the exact same monthly auto-内政 and spends its command points on diplomacy, schemes, recruitment, and battles.

2. **Random Assignment Map — Scenario 12 (`184年 1月 RANDOM MAP`)**
   - Unlocks the built-in 300-officer, 14-ruler Scenario 12 as the **12th scenario** in the New Game menu (leaving all 11 original scenarios 100% untouched).
   - Every time you start **Scenario 12**, an in-game BIOS-tick-seeded randomizer (`0040:006C`):
     - Shuffles all **47 cities** and assigns **14 distinct random capital cities** to the 14 rulers.
     - Deals **8 random historical officers** to each ruler (9 total including the ruler) from the full 300-officer pool, pre-assigned balanced duties (`2 内政`, `1 人事`, `1 外交`, `4 军事`), starting troops, and loyalty.
     - Scatters all **174 remaining officers** as Free (`在野`) across all 47 cities for searching/recruiting.
     - Randomizes starting Gold, Food, and city stats (clamped to `25%..75%` of each city's true max).

## Playing in DOSBox-Pure
1. Copy `release/san5_mod_<VERSION>.zip` directly into your RetroArch / DOSBox-Pure games folder (do **not** unzip).
2. Load the `.zip` with the **DOSBox-Pure** core and launch **`PLAY.BAT`**.
3. Pick **Scenario 12 (`184年 1月 RANDOM MAP`)** for a fresh randomized map every playthrough, or any of Scenarios 1–11 with Simplified Auto-内政 active.

## Technical Patch Map (`MAIN.EXE`)
- `0x0e402` (resident `seg 061b`): `ai_try_domestic_affairs` → `xor ax, ax; retf 4` (disables AI manual domestic spam).
- **Overlay 11** (`0x7e000` → relocated to `0xc9a00`, `DS:0x6850[11]` / `DS:0x6910[11]` updated):
  - `ovl11:0x0138` (`monthly_city_growth`) → `jmp monthly_auto_domestic` (`ovl11:0x4350`, 577B, 18 relocs).
- **Overlay 5** (`0x69e00` → relocated to `0xcf400`, `DS:0x6850[5]` / `DS:0x6910[5]` updated):
  - `ovl5:0x0338` (`get_scenario_title`) → `jmp get_scenario_title_ext` (adds Scenario 12 `"184年 1月 RANDOM MAP"`).
  - `ovl5:0x0618` (`scenario_select_menu`) → `jmp scenario_select_menu_12` (12 menu entries).
  - `ovl5:0x04a5` (`load_scenario` after `set_scenario_num`) → `push cs; call load_scenario_hook` (randomizes Scenario 12 in RAM before post-load initializers).

## Building & Verifying
```bash
cd game_mods/san5
./build.sh
```
Verification runs `src/verify_san5.py` against the final `MAIN.EXE` extracted from `release/san5_mod_<VERSION>.zip`, performing full static relocation/disassembly audits and concrete x86-16 execution of both code caves against real `SNDATA.S5` binary images.

## Changelog
- **1.0** — Initial DOSBox-Pure release: Simplified Officer-Driven Auto-内政 (with attribute specialization + 30% monthly randomness, identical for Player & AI) + unlocked Scenario 12 in-game Random Assignment Map (`184年 1月 RANDOM MAP`).
