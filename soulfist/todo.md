# Soul Fist — Active Todo & Backlog (`todo.md`)

## Active Backlog
- [ ] **Weapon Reach & Visual Length (SHION `J` + Global Rule):**
  - Make **SHION**'s normal `J` attacks (`J1`/`J2`/`J3` + `Air J`) visually show a noticeably longer blade/slash reach (extended blade + slash arc sprite/VFX + matching hitbox reach).
  - **General rule:** Any weapon-wielding fighter/enemy must have clearly longer visual & mechanical attack reach than barehand fighters (`KURO`, `KAI`), so weapon silhouettes immediately communicate their range advantage.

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
