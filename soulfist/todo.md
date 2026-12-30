# Soul Fist — Active Todo & Backlog (`todo.md`)

## Active Backlog
- [ ] **PRIORITY 1 — Coherent Continuous Level 1 Map (Option C Hybrid — Queued for ~05:30 PST Image Quota):**
  - Replace the 6 forcibly-stitched panels with **ONE genuinely coherent, continuous scrolling Level 1 map** anchored strictly to `seg1_alley.png`'s exact palette, lighting, and perspective.
  - **Far Layer:** 1 slow-scrolling continuous crimson-moon city skyline (`0.25×` parallax).
  - **Midground / Walkway:** Edge-anchored outpainted strips feeding the rightmost `~120px` slice of each strip into the next so alley → stairs up → rooftop ramp down → continuous elevator shaft → neon skybridge → pagoda sanctum flow seamlessly with zero hard cuts.
  - **Engine:** Refactor `test_level1.html` and `test_maps.html` to a single continuous 2D scrolling world camera (zero segment teleports).
- [ ] **PRIORITY 2 — Dedicated 4-Frame Run Cycles for KUROGAMI, SHION, and KAI (~05:30 PST Quota):**
  - Generate crisp 4-frame chunky GBA run-cycle sprite sheets for all 3 playable fighters (no fake hopping/recycled frames).
- [ ] **PRIORITY 2.5 — Real 16-Color Pixel Art for Enemy Projectiles & Props (~05:30 PST Quota):**
  - Generate a dedicated 4×2 chunky GBA pixel-art sheet (`en_props_projectiles_sheet.jpg`) and bake into `data/vfx_sprites.json` to eliminate every raw `ctx.fillRect` placeholder: rolling **Dumpster** (2-frame tumble), **Explosive Soda Can**, **Steel Kunai**, **Neon Thunder-Orb**, **Ground Tremor Shockwave**, **Healing Ramen Bowl**, and **Flaming Oil Patch**.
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
  - **User Directive (v0.94):** Elites & Bosses are dramatically more fun than cannon-fodder mobs — shift roster balance to **~20 distinct utility mobs (`7/20`), ~50 memorable Elites (`1/50`), and ~30 towering formidable Bosses (`2/30`)**!
  - **Current Done (10):** 7 Standard (`ENEMY_RONIN`, `ENEMY_SHINOBI`, `ENEMY_BULWARK`, `EN_VEND_MIMIC`, `EN_NEON_BRUISER`, `EN_DUMPSTER_HULK`, `EN_RAMEN_PYRO`), 1 Elite (`ELITE_ONI`), 2 Bosses (`BOSS_KUROGANE`, `BOSS_KAZUCHI`).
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
