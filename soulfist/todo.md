# Soul Fist — Active Todo & Backlog (`todo.md`)

## Active — Game Flow Self-Reflection Overhaul (`v0.124+` — Critic Loop)
- [done@2026-12-31 16:22] **Task 1 (S0) — Fix Bonfire Wave-Respawn Softlock, Full State Reset & Arena/Chasm Geometry:**
  - Fix wave trigger (`p.x >= w.triggerX && p.x <= w.lockMaxX`) so resting at `bf_freight`/`bf_sanctum` never teleports the player back to `w1_alley`.
  - Fix `loadSegment(0, false)` / `RESET (R)` to reset checkpoint, litBonfires, stats, skills, souls, timers, and ult/combat state cleanly; initialize `player.souls = 0` in `createWorld`.
  - Widen `level1_map.json` arenas to `>= 320px` (no invisible walls or black void past `WORLD_W - W = 1735`) and widen Skybridge `walk_nodes` (`yTop: 118, yBot: 146`) for lane-dodging.
  - Fix chasm respawn side (entry-side landing) and non-jumpable projectile Z-check (`proj.y - (p.y - 16 - p.z)`).
- [done@2026-12-31 16:28] **Task 2 (S0) — Tactical Combat Rebalance (Chi Economy, Fair 2–3 Hit Damage, Perfect Dodge, Poise-Break Riposte & Flask Commitment):**
  - Lower `DODGE_CHI_COST` (`12→10`), raise melee hit Chi (`+2→+5`), tune passive Chi regen (`54f→36f`), add **Perfect Dodge** (`+18 Chi` refund + golden spark when i-framing an attack/projectile).
  - Tune enemy damage curve (~25–30% lower so Zone 1 = 3–4 hits, Elites/Boss = 2–3 hits, zero cheap 1-shots), Boss Kazuchi HP/Poise (`~2200 HP / 720 Poise`), and Flask (`+65 + 10*(VIT-1)` HP with grounded 16f drink commitment).
  - Add **`1.5×` Poise-Break Critical** damage + golden `CRIT!` feedback while `poise === 0`, plus slow out-of-combat partial poise regen (`+1/12f` after `240f`).
- [done@2026-12-31 16:33] **Task 3 (S0+S1) — Input/Motion Flow Fixes & Missing SFX:**
  - Resolve `→→` Sprint vs `→→+J` skill collision and make `detectMotion` pick the most recently completed motion (`14f` window) so `df` never hijacks `du` or plain `J`.
  - Tighten `VERT_MOVE_BUFFER` (`8f→4f`, no reversal double-penalty), add `dodge` (`8f`), `jump` (`6f`), and end-of-pause/dodge `J` buffers, and smooth dodge exit velocity.
  - Add missing `'guard'`, `'perfectDodge'`, `'waveClear'`, `'windup'`, and `'bonfireLit'` SFX in `sfx_engine.js`.
- [done@2026-12-31 16:36] **Task 4 (S0+S1) — Bonfire Shrine Honesty/Layout Fixes & Diegetic Tactical HUD/World Cues:**
  - Fix `drawBonfireShrine` toast/ULT overlap, label/pip overlap, broken `idleAnim`/`hurtFlash` preview, add subtle Shrine control cues & missing `FONT5X7` glyphs (`,`, `?`, `'`, `_`, `&`).
  - Fix `describeSkillDelta` to match `combat_engine.js` 1:1 (`0.16`/lv, `lv >= 3/6/10` weaves, `5.2` rush) and sync HUD `LV.` to real character level.
  - Add 10-Chi dodge tick + low-Chi dim on Chi bar, pixel `flask` icon, low-HP crimson vignette, distinct Bonfire brazier + coiled-sword silhouette, off-screen foe arrows, wave foe counter, bloodstain compass, arena barrier sparks, and non-blocking banner queue.
- [done@2026-12-31 16:40] **Task 5 (S1) — Real Game Macro Loop (Title/Hero-Lock, Save Slots, Boss Intro, Wave-Clear Beat & Victory Screen):**
  - Add canvas Title / Hero-Lock & multi-slot `localStorage` Save/Continue overlay (lock hero per save slot, disable mid-fight `Q` swap).
  - Collapse dev cheat/warp controls into a toggleable `[DEV TOOLS]` drawer.
  - Add Wave-Clear beat, Boss Kazuchi intro roar/lock beat, and Victory summary screen with Play Again / New Run (no `GO>>>` into right wall).

## Completed — Beat-'Em-Up 手感 (Combat Feel) Overhaul (`v0.105`)
- [x] **1. Arcade Web Audio SFX Engine (`tests/sfx_engine.js`):** Procedural retro arcade synth (`whiffLight`, `whiffHeavy`, `hitLight`, `hitHeavy`, `armorClank`, `poiseBreak`, `ko`, `bounce`, `dash`, `jump`, `playerHurt`, `ultFlash`, `levelUp`) + `M` mute toggle.
- [x] **2. Combo Cadence, Input Buffer & Turn-Around (`tests/combat_engine.js`):** Prevent `J` from self-canceling mid-swing; add `10f` input buffer firing cleanly on cancel frames; allow `A`/`D` turn-around between `J1→J2→J3`; keep `0f` skill-cancels on hit/active.
- [x] **3. Tactile Armor Feedback, Tiered Hitstop & Hit-Vibration (`tests/enemy_engine.js`, `tests/render_engine.js`):** Keep poised enemies 100% uninterruptible/immovable while adding `2f` micro-hitstop + visual-only `±1.5px` tremor + metallic contact spark + *CLANK* SFX; tier broken hitstop (`4f`/`7f`/`10f`) with `±2.5px` freeze-frame vibration and directional contact-point starbursts.
- [x] **4. Ground-Bounce, Wall-Bounce & Crowd Bowling (`tests/enemy_engine.js`, `tests/combat_engine.js`):** Launched poise-broken enemies bounce off the floor (juggleable), wall-bounce off arena edges, and bowl into other enemies behind them.
- [x] **5. Sprint (`→→`), Dash Strike & Quick Dodge (`Shift`/`L`) (`tests/combat_engine.js`, `tests/render_engine.js`):** Double-tap `→→`/`←←` sprint with dust puffs + lunging Dash Strike (`J` while sprinting); `Shift`/`L` snappy i-frame dodge/backstep with afterimages.
- [x] **6. Arena Integration & Fodder-vs-Elite Poise Tuning (`test_enemies.html`, `test_level1.html`):** Wire `sfx_engine.js?v=0.105`, SFX mute button, updated hints, and verify all mechanics via Node simulation.

## Active Backlog
- [x] **PRIORITY 1 — Coherent Continuous Level 1 Map (Option C Hybrid — Done v0.98):**
  - Replaced the 6 disconnected panels with **ONE seamless, edge-anchored `2055×236` continuous scrolling Level 1 panorama** (`data/level1_panels/level1_panorama.png`) + `0.25×` parallax far skyline (`skyline_far.png`) anchored strictly to `seg1_alley.png`'s exact palette, lighting, and perspective (`scripts/build_level1_panorama.py`).
  - Refactored `data/level1_map.json`, `tests/test_maps.html`, and `tests/test_level1.html` to a single continuous 2D scrolling world camera with piecewise-linear `walk_nodes` floor spline and zero segment teleports.
- [x] **PRIORITY 2 — Dedicated 4-Frame Run Cycles for KUROGAMI, SHION, and KAI (Done v0.98):**
  - Generated, visually audited, and baked crisp 4-frame chunky GBA run cycles (`assets_src/anims/{kuro,shion,kai}_run.json`) and wired them into `test_enemies.html`, `test_level1.html`, and `test_kuro_1v1.html`.
- [x] **PRIORITY 2.5 — Real 16-Color Pixel Art for Enemy Projectiles & Props (Done v0.98):**
  - Generated and baked `assets_src/en_props_projectiles_sheet.jpg` into `data/vfx_sprites.json` (`en_dumpster_0/1`, `en_soda_can`, `en_kunai`, `en_thunder_orb`, `en_tremor_wave`, `en_ramen_bowl`, `en_oil_flame`) and eliminated every raw `ctx.fillRect` projectile/pickup placeholder via `SoulfistEnemyEngine.drawProjectile` / `drawPickup`.
- [x] **Reusable Enemy Engine (`tests/enemy_engine.js`) & Strict Poise-Only Launch Rule (v0.97):**
  - Extracted single canonical `SoulfistEnemyEngine` shared by `test_enemies.html` and `test_level1.html` (`SPECS`, `createEnemy`, `applyHit`, `canDisplace`, `updateAll`, `drawEnemy`).
  - **Ironclad Poise Rule (ALL enemies, ALL moves):** NO move (`Oni Blaze`, `Swallow Return`, `Rising Dragon`, `J3`, `Hurricane Kick` pull) can ever knock up (`vz`), pull, or interrupt an enemy while `poise > 0`. When `poise` breaks to `0`, the Poise bar stays visibly empty/broken (`0`) for the entire stagger/juggle window and only refills after landing & recovering.
- [x] **Combat Feel & Poise Integrity Fixes (v0.94 — Wired in `test_enemies.html` & `test_level1.html`):**
  - **Strict Poise-Only Stagger:** NO enemy (mob, elite, or boss) is ever interrupted into `hurt`/stagger until `poise <= 0`.
  - **Complete 3-Phase Enemy Attacks:** Added dedicated `atk_recover` follow-through phase (`14–18f`) after `atk_active` so attacks like Dumpster Hulk toss/ram never cut off abruptly.
  - **Towering Formidable Bosses & Elites:** Scaled Bosses to `1.60×` (`~92px`, `1100–1200 HP`, `660–720 Poise`, `94–98px` reach, ground danger telegraphs, Phase-2 3-orb/double-shockwave patterns) and Elites to `1.32×` (`~72px`, `600 HP`, `450 Poise`, tremor shockwave).
- [x] **Enemy Roster & Combat Lab (`tests/test_enemies.html`, v0.93):**
  - Built dedicated interactive test arena for all 9 generated enemies (`EN_VEND_MIMIC`, `EN_NEON_BRUISER`, `EN_DUMPSTER_HULK`, `EN_RAMEN_PYRO`, `ENEMY_SHINOBI`, `ENEMY_BULWARK`, `ELITE_ONI`, `BOSS_KUROGANE`, `BOSS_KAZUCHI`) with 1v1 / `+ ADD` / `4× WILD SQUAD`, `ACTIVE / DUMMY / ATK LOOP` AI modes, `GOD MODE`, `HITBOXES`, and live 8-pose 2× sprite inspector strip.
- [x] **Weapon Reach & Visual Length (SHION `J` + Global Rule — Prototype Wired in `test_level1.html`):**
  - Made **SHION**'s normal `J` attacks (`J1`/`J2`/`J3` + `Air J`) visibly show a noticeably longer cyan katana slash reach (`+18px` hitbox + extended `slash_wide` pixel-art arc VFX).
  - **General rule:** Any weapon-wielding fighter/enemy (`SHION`, `EN_NEON_BRUISER`, `BOSS_KAZUCHI`) visibly & mechanically out-reaches barehand fighters (`KURO`, `KAI`).
- [x] **Entity Separation / Anti-Overlap Pushbox (Beat-'Em-Up Feel — Wired in `test_level1.html`):**
  - Added soft 2.5D `(x, y)` body separation between player ↔ enemies and enemy ↔ enemy so characters never stack on the same pixel, while dash-through/blink skills (`Dusk Moon`, `Step-Cut`, Ults) phase cleanly.
- [ ] **Enemy, Elite & Boss Roster Expansion (ELITE-FORWARD STRATEGY — ~100 Total):**
  - **User Directive (v0.94):** Elites & Bosses are dramatically more fun than cannon-fodder mobs — shift roster balance to **~20 distinct utility mobs (`7/20`), ~50 memorable Elites (`2/50`), and ~30 towering formidable Bosses (`2/30`)**!
  - **Current Done (11):** 7 Standard (`ENEMY_RONIN`, `ENEMY_SHINOBI`, `ENEMY_BULWARK`, `EN_VEND_MIMIC`, `EN_NEON_BRUISER`, `EN_DUMPSTER_HULK`, `EN_RAMEN_PYRO`), 2 Elites (`ELITE_ONI`, `ELITE_IRON_GIRDER`), 2 Bosses (`BOSS_KUROGANE`, `BOSS_KAZUCHI`).
  - **Workflow:** Prioritize generating **Stage-1 Elites** (e.g., 4–5 distinct high-poise Area-1 Elites) over additional cannon-fodder mobs once Priority 1 (Coherent Level 1 Map) and Priority 2 (3-Fighter Run Cycles) are complete.
  - [ ] **Batch 1 (Area 1: Ashen Slums — 10 WILD Standard Enemies #4–#13, 4/10 Generated & Baked):**
    - [x] `#4` `EN_VEND_MIMIC` — **Vending-Machine Mimic** (spider-leg alley disguise, explosive soda-can machine gun)
    - [x] `#5` `EN_NEON_BRUISER` — **Neon Sign-Swinger** (`2.2×` kanji neon sign reach + live sparking wet-street puddles)
    - [x] `#6` `EN_DUMPSTER_HULK` — **Dumpster-Toss Hulk** (hurls rolling alley dumpster you can jump over or bat back!)
    - [x] `#7` `EN_RAMEN_PYRO` — **Ramen-Cart Pyro** (flaming wok-burner pushcart; backstab flips pot to burn foes & drop healing ramen)
    - [ ] `#8` `EN_PIGEON_SAGE` — **Pigeon-Swarm Rooftop Sage** (dive-bombing cursed pigeon reticles + feather-vortex shield)
    - [ ] `#9` `EN_SEWER_SNAPPER` — **Manhole Sewer-Snapper** (rattling manhole lid ambush → armored vertical chomp + belly-flop punish)
    - [ ] `#10` `EN_TURBO_BIKER` — **Bōsōzoku Turbo-Biker** (headlight-beam Z-lane telegraph; anti-air dismounts him so empty bike wrecks squad!)
    - [ ] `#11` `EN_CABLE_GRAPPLE` — **Scaffolding Cable-Grappler** (horizontal grappling tether yank/dropkick; slash taut cable to snap & stun)
    - [ ] `#12` `EN_ARCADE_PUNK` — **CRT Arcade-Head Punk** (RGB monitor visor cycles RED rush / BLUE freeze / GREEN ally-heal until cracked)
    - [ ] `#13` `EN_KASA_PUNK` — **Neon Kasa-Obake** (vinyl umbrella urban yokai: projectile deflect, suction tornado spin, stair-bouncing pinball)
  - [x] **Boss #1 (Area 1: Moonlit Pagoda Rooftop — Generated, Baked & Playable in `test_level1.html`):**
    - [x] `BOSS_KAZUCHI` — **Kazuchi, The Neon Thunder-Drummer** (`58px` cyber-yakuza Raijin with 6-drum neon halo, twin mallets → Phase 2 Blackout Neon-Glaive, reflectable Thunder-Orbs, jumpable shockwave slam)

---

## Completed — Skills, Poses & Weapons Iterative Design Plan (v0.54–v0.55)

Workflow: Execute each step sequentially. After every step, launch an independent `critic` subagent to audit the result, apply all fixes, and verify before advancing.

- [x] **Step 1:** 1st pass on `design/skills.md` (Option A permanent Motion Skills that work while armed, zero-duplicate, distinct from `I` Weapon Arts)
  - [x] Critic review #1 & improvements applied (fixed 4 L2 overlaps, Shatter Palm vs Crescent Axe, ResistTier rule, 4 canonical `WeaponCarryMode` tags, Vault Kick/Shadow Dash/aerial physics, hitstop/shake, canonical drop sources)
- [x] **Step 2:** Design `design/poses.md` (canonical body poses / movement segments + weapon hand/tuck sockets capable of expressing all skills and combat actions)
  - [x] Critic review #2 & improvements applied (14 exact 1-to-1 sprites adding `POSE_KICK` & retiring `SPR_HERO_BLITZ`, `WPN_FLAG_FRONT_CARRY`/`WRIST_GEAR`, per-weapon `trail_wpose`, `POSE_DOWN` flat floor clamp, `wpn_in_flight`/`WPN_NONE` carve-out, `PKEY_ADVANCE_ON_HIT`/`USE_HIT_DUR`, `R1` combo alternation, and §7 pixel-art spec for 6 new sprites)
- [x] **Step 3:** 2nd iteration of `design/skills.md` and `design/poses.md` (tightly lock every skill timeline to exact pose IDs from `poses.md`, prune/merge any redundant poses or skills)
  - [x] Critic review #3 & improvements applied (fixed `MOD_SWIFT` runtime frame-window shift, `PKEY_ADVANCE_ON_HIT` `sk_hit_closed`, `SK_METEOR_DROP` `sk_landed`/`sk_land_timer`, `Fighter`/`fb_blit_sprite`/`WeaponSpriteMeta` C99 sync, `PKEY_FLIP_4F` deterministic reset, `POSE_DOWN` `CARRY_TRAIL` guard, 5-column `keys[0..4]` sync)
- [x] **Step 4:** Update `docs/skill_design.md` to reference `design/poses.md` (evaluate and trim any redundant/stale sections like `weapon_visible = 0` so there is one source of truth)
  - [x] Critic review #4 & improvements applied (cleaned all stale `SK_METEOR_FIST`/`SK_EARTH_STOMP`/`SFX_HIT_CRUSH`, aligned §3 12-role taxonomy, §4.1 frame ranges, §4.3 invuln/`evade_high`/armor budgets, §5.3 L3 clamping, and §6 single-source links)
- [x] **Step 5:** Update `docs/weapon_design.md` to connect with `design/poses.md` and specify how canonical poses & sockets govern weapon sprite authoring and `R1`/`R2`/`L2` animations
  - [x] Critic review #5 & improvements applied (added C99 `WpnZOrder`/`WpnPose` enums to `poses.md §4`, purged stale `BLITZ`/`Dao`/`Sai`/`Staff`/`visible=0` lines, aligned 16-weapon audio table & `MOD_SWIFT >= 2f` floor)
- [x] **Step 6:** Rework `design/weapons.md` so all 16 weapons map cleanly onto `design/poses.md` segments, weapon sprites, and sockets (ready for smaller-model implementation)
  - [x] Critic review #6 & improvements applied (added `AttackStep` pose/behavior fields & `soulfist.h` migration map, fixed Halberd L2→`PHANTOM GLAIVE` & Claws L2→`FERAL FLURRY` zero-duplicate cuts, fixed `WPN_WHIP` socket & Fists single `R2`, aligned all `R1` pose alternations & `L+J` defaults)
- [x] **Finalization (Design Phase):** Bump `VERSION` + `SOULFIST_VERSION` (`0.54`), update `README.md` changelog, verify links, commit & push.
- [x] **Impl 1 (Flash subagent):** Implement canonical poses (`design/poses.md` — 6 new hero sprites + `POSE_SOCKETS[]` + `PoseKey` renderer)
- [x] **Impl 2 (Flash subagent):** Implement 12 Motion Skills (`design/skills.md` — `SKILL_DEFS[]`, `PoseKey` timelines, armed carry modes, Chi/physics)
- [x] **Impl 3 (Flash subagent):** Implement 16 Weapons (`design/weapons.md` — `R1`/`R2`/`L2` `IN_ART` input, slow Chi regen, 5-pose sprites, `WEAPON_DEFS[]`)
- [x] **QA & Release:** Build, syntax/warning check (`0` errors / `0` warnings across core + SDL2 + headless; ASan/UBSan smoke tests passed), bump `VERSION` (`0.55`), commit & push.
