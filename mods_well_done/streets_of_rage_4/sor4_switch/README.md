# Streets of Rage 4 (Nintendo Switch) — Story Mode Roguelike Upgrades Mod

Combines Base (`0100EC9010258000`) + **Mr. X Nightmare DLC** (`0100EC9010259001`) + **Update v458752 (v1.0.8)** into a single trimmed `.xci` and adds **Survival roguelike upgrades** directly into **Story Mode**.

## Features

- **Merged Single `.xci`:** Base game + Mr. X Nightmare DLC + latest v1.0.8 (`v458752`) update in one clean `.xci` (`rights_id` stripped, all CNMT & NCA hashes rebuilt).
- **Story Mode & Arcade Mode Roguelike Upgrades:**
  - **Free Starter Perk:** Every new Story or Arcade run drops a free choose-1-of-3 Bonus TV set 1 second into Stage 1.
  - **Score thresholds:** Every **10,000 points** (configurable via `--score-step`) queues **+1 pending upgrade** (handles both Story per-stage score resets and Arcade cumulative score across Stages 1–12).
  - **Multi-upgrade chaining:** Earning enough points for multiple upgrades before `"GO!"` queues all of them; picking 1 of the 3 TVs drops the next set 0.75s (45 frames) later until all pending upgrades are spent.
  - **Boss-clear bonus:** Defeating a stage boss (`GameState.bossHasBeenKilled`) queues **+1 bonus upgrade** carried cleanly into the start of the next stage.
- **Random Survival Weapons & Crate Upgrade Drops:**
  - All weapon pickups (floor, crate, enemy drops) randomize across the full **Mr. X Nightmare Survival weapon pool** (`SurvivalConfigData.weaponDataRefArray` — golden weapons, halberds, laser swords, etc.). Food, money, and stars are untouched.
  - Breaking crates/barrels has a **12.5% chance** (capped at **max 2 bonus crate upgrades per stage**, and skipped if a 3-TV level-up set is currently active) to pop out a surprise Survival Bonus TV right where the crate broke.
- **Elemental Stacking:** Fire + Electric + Toxic perks stack together on the same move instead of overriding (`ActivableInstance.apply_bonus_effects` @ `0x006CCD28` → `b #0x6ccd48`).
- **Random Normal Enemies, Elite Promotion, & Boss Randomizer:**
  - Normal enemies (`!isBoss`, `!alwaysSuperArmor`, `!alwaysInvincible`, `!takesNoDamage`, `maxLife < 140`) are randomly swapped from `SurvivalConfigData.enemyCategoryArray`.
  - **Story Mode:** 12.5% chance to promote a normal enemy into a Chaos/Elite enemy; otherwise tier-matched normal enemies (`cand.maxLife <= orig.maxLife + 25`).
  - **Arcade Chaos Mode:** Full chaos — normal enemies can swap to ANY non-boss enemy across the entire Survival roster!
  - **Boss Randomizer (Stages 1–11):** Stage bosses randomly swap across standalone Survival arena bosses (`isBoss == 1`); Stage 12's final boss stays untouched so the ending never softlocks.
- **Elite Bounties & Big Combo Rewards:**
  - Defeating a non-boss elite/mini-boss (`alwaysSuperArmor` or `maxLife >= 140`) drops a **guaranteed random Survival weapon** plus a **33% chance** for a surprise **Survival Bonus TV** (when no 3-TV level-up choice is active).
  - Cashing in a **40+ hit combo** (`GameState.combo_validate`) drops a **bonus Star** right at Player 1!
- **Arcade Mode Unlocked & Fast Action Transitions:**
  - Arcade Mode (plus Mania / Boss Rush) is immediately unlocked on any save (`CampaignAllStagesFinished.internal_evaluate -> true`).
  - Stage start & end story cutscenes are skipped in Arcade Mode for fast, non-stop action.
- **Full Persistence & Smart Pool Filtering:**
  - Earned perks persist across Stages 1–12 via `PlayerState_s.bonusIdArray` (resetting on Stage 1 New Run / Game Over).
  - Excludes Revive (`resuscitatePlayers`), Ally (`buff == 0x12`, Survival-only), and perks at their `maxOccurrences` cap.
  - **Survival Mode is 100% untouched.**

## Build

Prerequisites:
- `~/.switch/prod.keys`
- Source files in `original/`:
  - `SoR4_Base_v107_DLC.xci`
  - `SoR4_Update_v458752.nsp`

```bash
./build.sh
# Optional: custom score threshold (default 10000)
./build.sh --score-step 15000
# Optional: clean merged Base + DLC + v1.0.8 XCI without mod patches
./build.sh --clean-only
```

Output: `release/SoR4_<VERSION>.zip`

## Technical Details (v458752 `main` NSO)

- **BuildID:** `8817441976E32E94909A95F64405A99A092B43DC`
- **Code Caves:** `.text` slack @ `0x0345A650` (1,088 bytes; `< .rodata` @ `0x0345B000`)
- **Static State:** Extended `.bss` (+`0x100` bytes) @ `0x07238000`
- **Hooks:**
  - `ActivableInstance.on_activate` @ `0x006CC024` (`tbz w0, #0, #0x6cbe6c` -> `b cave_on_activate`)
  - `GameState.update` @ `0x0078ECE4` (`bl #0x7ab8a0` -> `bl cave_story_tick`)
- **Engine Helpers Called:**
  - `LevelState.update` (`0x007AB8A0`)
  - `game.get_GameMode` (`0x00777030`, compared against `VTable_ChallengeOrCampaign` @ `0x055AB910`, `mode == 0`)
  - `game.get_character_by_player_id` (`0x00777600`)
  - `PhysicalObjectBase.get_LevelSpacePosition` (`0x007B2740`)
  - `get_SurvivalConfigData` (`0x0082FAE0`)
  - `game.is_point_inside_walkable_no_hole` (`0x0077C670`)
  - `game.level_position_to_world_position` (`0x00777B10`)
  - `LevelState.spawn_activable` (`0x0079D6C0`)

## Changelog

- **v1.21:** Ported Android weapon-preservation parity fix to Switch (`cave5` @ `0x0087CE28`): `cave_maybe_swap_weapon` now preserves secret retro arcade cabinet Tasers (`WeaponTypeEnum.taser == 6`), Golden Weapons (`*gold*` from Golden Weapon Bonus TVs), `PickupData.forcePickup`, and `PickupData.function != null`; packed `release/SoR4_1.21.zip`.
- **v1.20:** Fixed 2 issues caught by Round-2 independent audit: removed unnecessary `HOOK_ELEM_STACK` (`0x006CCD28`, restoring 100% Survival Mode isolation while keeping elemental stacking in Arcade Mode), and added a walkable pre-check on `playerPos` in `c4_cam_center` (`cave_story_tick` defers 1 frame if player is mid-air over a pit); packed `release/SoR4_1.20.zip`.
- **v1.19:** Fixed two 3-TV spawn edge cases caught by adversarial audit: removed early screen-edge bailout in `c4_cam_center` so near-edge players step inward toward screen center, and added tail-call `c4_check_slot` so every TV slot (`±2`, fallback `±1`) checks on-screen bounds (`CamerasBounds ± 1.0`) and walkability; packed `release/SoR4_1.19.zip`.
- **v1.18:** Steeper Arcade difficulty progression (HP scales from Stage 3 `+10%→+90%` normal / `+15%→+135%` boss and `+120%/+160%` Stage 12; DMG scales from Stage 4 `+6%→+54%`; Elites ramp `10%→76%`; Mini-Bosses start at Stage 5 `1.5%→7.5%`; extra spawns `+15%→+50%` S1–4, `+20%→+35%` S5–8, `+40%` S9–11, `+60%` S12); upgraded `c4_cam_center` to 4-step continuous walkability + on-screen margin (`CamerasBounds ± 1.0`) check from player toward screen center so 3-TV perk spawns never jump across pits/walls or clip off-screen; packed `release/SoR4_1.18.zip`.
- **v1.17:** Removed all cutscene/video/animation disablers (`HOOK_ARCADE_SKIP_START`, `HOOK_ARCADE_SKIP_END`, `HOOK_SKIP_INLEVEL_CUT`) so both Star Move animations and story animations play completely vanilla; packed `release/SoR4_1.17.zip`.
- **v1.16:** Fixed **Stage 1 car-crash (`Wave4b`/`Wave4c`) softlock** AND fixed enemy randomization in Stage 1: restored all 9 strict `CharacterSpawner` guards (`btStartRootRef`, `visualDataRef`, `spawnHeight`, `spawnSpeed`, etc. — protects `DoorBreak`, `WeaponWait`, `hazard_manhole` scripted spawners), and enabled safe enemy randomization + extra-enemy reinforcement scaling on **`FunctionData.spawn_reinforcements`** (`spawnerId < 0 && timelineId >= 0`, the 362 standard wave-enemy spawns across Stages 1–12 including ~40 in Stage 1!); packed `release/SoR4_1.16.zip`.
- **v1.15:** Fixed **critical bug where modifiers/perks were wiped between Arcade stages** (`MetaGameGlobalState.reset_for_stage_start` @ `0x0087F2FC` → `c4_keep_bonus` now preserves `bonusIdArray` across Arcade Stages 2–12 while still resetting on Stage 1!); relaxed over-strict spawner guards (`btStartRootRef`, `visualDataRef`, `spawnHeight`/`spawnSpeed` now allow normal enemy swaps while keeping all softlock-critical guards); bumped Stage 1–4 elite promotion to `8%/12%/16%/20%`; packed `release/EdenSoR41.15.zip`.
- **v1.14:** Dropped in-level story cutscenes/dialogue in Arcade Mode via `GameState.update` (`0x0078EB4C` → `c4_skip_cutscene`, immediately nullifying `currentCutsceneDataRef` on frame 1 in Arcade Mode while keeping Story Mode untouched); packed `release/EdenSoR41.14.zip`.
- **v1.13:** Comprehensive 2-agent deep-audit hardening pass: added full `CharacterSpawner` softlock guards (`spawnerId >= 0`, `spawnAction`, `btStartRootRef`, `trainingDummy`, `spawnHeight`, `spawnSpeed`, `visualDataRef`, `overrideMaxLife`, `startStance`, `minimumLife`) + `orig.forceTeamId` check, kept stage bosses vanilla to protect scripted boss phases, blocked Surprise Mini-Bosses during `bossMode` and Stage 12, capped `reinforcementsCounter` at `2` (only on `multiplyOffset`-enabled spawners) with `p/(1+p)` rescaling, fixed `weaponDataRefArray` length check and `flipX=false`; packed `release/EdenSoR41.13.zip`.
- **v1.12:** Fixed Stage 1 camera-lock softlock by replacing direct recursive `spawn_npc` extra-enemy spawning (which could spawn an extra enemy behind a fence/door/off-screen without `spawnSpeed`/`spawnAction`) with SoR4's native `GameState.reinforcementsCounter` (`+0xC0`) multiplier, and skipping enemy swaps on spawners with custom `spawnAction` (`+0x50`) scripts; packed `release/EdenSoR41.12.zip`.
- **v1.11:** Centered the 3-TV level-up reward spawn horizontally on the camera/screen center (`game.get_CamerasBounds` @ `0x00775A00`, with walkable fallback to player position) and tightened TV spacing from `±4.0` to `±2.0` units (`±1.0` wall fallback) so all 3 TVs stay comfortably inside one screen width without scrolling past the left TV; packed `release/EdenSoR41.11.zip`.
- **v1.10:** Reverted **Story Mode to 100% vanilla** so all roguelike mechanics live exclusively in **Arcade Mode**; implemented the **4-Phase Difficulty Arc** (Stages 1–4 extra enemy swarm +10%→+40% & light elites, no HP/DMG boost; Stages 5–8 spawn reset +10%→+25% & elites 18%→36% + mini-bosses 0%→3%; Stages 9–11 flat +30% spawns, elites 40%→48%, mini-bosses 3.5%→4.5%, HP +10/20/30% normal / +15/30/45% boss, DMG +8/15/22%; Stage 12 finale +50% spawns, 55% elites, 5% mini-bosses, +45%/+60% HP, +29% DMG); generous **8% Apple drops** on normal minion kills (removed invisible +500 score); scaling upgrade cost (`10k → 25k`, `+2.5k`/upgrade) and 20% elite Bonus TV chance; packed `release/EdenSoR41.10.zip`.
- **v1.9:** Fixed a critical register-clobber crash in `c3_scale_dmg` (`x21` is overwritten by `playersDamagesTakenMultiplier` at `0x701C98` before `0x701D00`) by bypassing non-players at `0x701B90` (`b.eq #0x701d04`) and removing the `[x21, #0x3c]` load; packed `release/EdenSoR41.9.zip`.
- **v1.8:** Added **Minion Drops** (normal enemy kills have a 6% chance to drop a small HP Apple and a 10% chance for +500 bonus score), **Gentle Stage Difficulty Scaling** (Normal/Elite HP +6%/stage, Boss HP +10%/stage, Enemy Damage +3%/stage), **Ramping Story Elite Promotion** (2% Stage 1 → 46% Stage 12), and **RNG Surprise Mini-Bosses** (linear 0% at Stage 5 → 5% at Stage 12, uncapped).
- **v1.7:** Fixed Stage 2 initial jail cell softlock by skipping enemy randomization for scripted/timeline/posed NPCs (`timelineId >= 0`, `btStartAssetPath != null`, `startStanceId != 0`) and properly checking `forceTeamId` (`[x29+0x10]`); fixed boss-clear carryover Bonus TV drop so it triggers reliably 1.0s after gameplay control begins on the next stage even after long in-level intros; packed `release/EdenSoR41.7.zip`.
- **v1.6:** Unlocked **all hidden characters by default** (Adam, Roo, and all SoR1/2/3 retro unlockable characters) via `CharacterSelectionScreen.is_character_unlocked` (`0x00837590` → `mov w0, #1; ret`) and `PlayableCharacter.get_IsStoryLocked` (`0x0087CE20` → `mov w0, #0; ret`); packed `release/EdenSoR41.6.zip`.
- **v1.5:** Added **Elemental Stacking** (Fire + Electric + Toxic stack on the same move), **Boss Randomizer** (Stages 1–11 swap across Survival arena bosses; Stage 12 preserved), **12.5% Story Elite Promotion**, **Elite Bounties** (guaranteed random Survival weapon + 33% Bonus TV on elite/mini-boss kill), and **Big Combo Star Rewards** (40+ hit cashed-in combo drops a Star); packed `release/EdenSoR41.5.zip`.
- **v1.4:** Case-insensitive StS shader/cache stripping in `build.sh` (`EdenSoR41.4.zip`).
- **v1.3:** Fixed Arcade Mode unlock from a fresh save by also patching `GameCondition+StoryStageFinished.internal_evaluate` (`0x0084D190` → `mov w0, #1; ret`), and packaged portable Windows Eden bundle (`release/EdenSoR41.3.zip`).
- **v1.2:** Added Free Starter Perk on Stage 1, Random Survival Weapons (`LevelState.spawn_pickup`), 12.5% Crate Bonus TV drops (max 2/stage), Random Normal Enemies (tier-matched in Story, **Chaos Mode** in Arcade; elites & bosses untouched), Arcade Mode enabled & unlocked with fast cutscene-skip transitions.
- **v1.1:** Fixed Bonus TV horizontal spacing from `90` (off-screen in level-space units, causing all 3 TVs to fall back and stack on the player) to **`4.0` level-space units** (matching vanilla Survival Mode's exact `Fixed.FromInt(4)` spacing at `0x007a8db8`), with secondary `±2.0` unit wall-fallback offsets so all 3 TVs stay clearly separated even near walls.
- **v1.0:** Initial release — merged Base + Mr. X Nightmare DLC + v1.0.8 (`v458752`) SuperXCI with Story Mode Roguelike Upgrades (10,000-pt score threshold, chained multi-upgrades on `"GO!"`, boss-clear bonus upgrade carryover, native 3-TV Survival perk picker).
