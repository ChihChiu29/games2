# DoomType — Implementation Plan (v0.1.0)

Full build plan for **DoomType**, an HTML5 Canvas + JS pixel-art DOOM/Quake center-defense typing survivor with heated non-stop word-stream typing, ComfyUI pixel-art sprites, and DOOM MP3 music.

---

## Phase 1 — ComfyUI Pixel-Art Sprite Pipeline
- Connect to `http://192.168.1.245:8188` (`pony_new\waiIllustriousSDXL_v160.safetensors`) via a reusable generator script (`tools/gen_sprites.py`).
- Generate crisp top-down/front retro pixel-art sprites on a uniform key background, flood-fill remove background with PIL/NumPy, crop/center, and pixel-downscale to crisp indexed-feel RGBA PNGs in `web/assets/sprites/`:
  - `slayer.png` (32×32) — Doom Slayer in green Praetor armor
  - `imp.png` (32×32) — DOOM Imp
  - `pinky.png` (32×32) — DOOM Pinky Demon
  - `shield_trooper.png` (32×32) — Energy-Shielded Trooper
  - `cacodemon.png` (32×32) — DOOM Cacodemon
  - `revenant.png` (32×32) — DOOM Revenant
  - `mancubus.png` (40×40) — DOOM Mancubus
  - `shambler.png` (44×44) — Quake Shambler (mini-boss)
  - `cyberdemon.png` (48×48) — DOOM Cyberdemon (boss)
  - `medkit.png` (24×24) — Classic DOOM Medkit
- Inspect a composite sprite-sheet preview to confirm clean cutouts and visual clarity.

## Phase 2 — Heated Non-Stop Word-Stream Typing Engine (`web/js/typing.js`)
- Continuous space-separated word stream (no `Enter` required to fire).
- Auto-triggers evaluation when:
  - Typing pauses for `500ms`, **OR**
  - Completed word count reaches `>= 4` words, **OR**
  - Buffer length reaches `>= 38` characters.
- Evaluation algorithm (left-to-right scan from the start of the buffer):
  - **(a)** 1-word gun match → trigger gun, consume word.
  - **(b)** Multi-word (2- or 3-word) gun match (**order-independent**) → trigger gun, consume all matched words.
  - **(c)** Word matches no word in any owned gun → discard/remove automatically.
  - **(d)** Word is a partial match for an owned multi-word gun → keep in buffer for the next burst.
- Verified by automated Node unit tests (`tests/test_typing.mjs`).

## Phase 3 — DOOM / Quake Arsenal & Level-Up Upgrades (`web/js/weapons.js`)
- 13 iconic DOOM/Quake weapons across 3 word-count power tiers (player can hold up to **12 guns**):
  - **1-Word:** Pistol, Combat Shotgun, Quake Nailgun, Machinegun.
  - **2-Word:** Super Shotgun, Plasma Rifle (`2.5×` vs shields), Chaingun, Grenade Launcher (explosive AoE), Flame Belcher (burning DoT), Quake Railgun (piercing, ignores armor).
  - **3-Word:** Rocket Launcher (massive AoE + knockback), Quake Thunderbolt (`3×` vs shields + chain lightning), BFG 9000 (colossal plasma orb + arc tendrils).
- Randomized gun modifiers on draft (`+Pellets`, `Wide/Tight Spread`, `+Speed`, `+Damage`, `+Splash`, `+Burn`, `+Shield Break`) + unique rolled 1–3 word triggers.
- Global player attribute upgrades (`+12% All Gun DMG`, `+6% Crit`, `+1 Extra Ammo/Shot`, `+25 Max Shield & Recharge`, `+25 Max HP & Heal`).

## Phase 4 — Simulation, Escalating Enemy Tiers, Shield & Medkits (`web/js/game.js`)
- Stationary Slayer anchored at arena center.
- Steady spawn cadence (~1.3–1.8s) with escalating enemy quality over time:
  - Early: Imps, Pinkies
  - Mid: Shielded Troopers (energy shield bar), Cacodemons, Revenants
  - Late: Mancubi (armored), Quake Shambler (mini-boss), Cyberdemon (boss)
- Recharging Energy Shield (absorbs hits before HP, regenerates after 3.5s delay).
- Medkit drops (~12% on kill, auto-homing/collected after short pop-in to heal `+22 HP`).
- Manual Level-Up: XP queues pending level-ups with a **blinking `[TAB] LEVEL UP!`** indicator (never interrupts typing!); pressing `Tab` opens the 3-card draft modal.

## Phase 5 — Pixel-Art Canvas Renderer & DOOM Audio (`web/js/render.js`, `web/js/audio.js`, `web/index.html`)
- `1280×720` crisp pixel-art Canvas (`imageSmoothingEnabled = false`):
  - Arena (`860×580`), Arsenal & Stats Sidebar (`420px`), Heated Non-Stop Typing Stream Bar (`140px`) with color-coded word chips and pause-timer bar.
- DOOM MP3 music player (`doom_chatgpt.mp3`, `doom_qwen1.mp3`, `doom_qwen2.mp3`, jumping into high-energy loopable sections with mute/track controls) + Web Audio synthesized SFX.

## Phase 6 — Build Script, Independent QA Self-Testing Loop & GitHub Push
- `build.sh` packages `web/` into `release/doomtype_<VERSION>_web.zip`.
- Run independent QA subagent loop (per `AGENTS.md`) until **NO ISSUES FOUND**.
- Commit & push to GitHub after each version bump.
