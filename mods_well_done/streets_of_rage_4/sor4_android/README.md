# Streets of Rage 4 — Android Roguelike Mod

Full port of the Streets of Rage 4 Switch Roguelike Mod (v1.5 feature set + all hidden characters unlocked) to the Android Crunchyroll APK (`v1.4.17`, `.NET 9 / Mono arm64-v8a`).

## Features (Active in Story Mode & Arcade Mode)
- **Free Starter Choose-1-of-3 Upgrade**: 1 second into Stage 1, 3 Survival Bonus TVs spawn around the player (`-4, 0, +4` units with wall/hole fallbacks). Pick 1 and the other 2 vanish.
- **Score-Driven Roguelike Upgrades**: Every **10,000 points**, a choose-1-of-3 Bonus TV set drops at the next `"GO!"` beat. Multiple thresholds crossed before `"GO!"` chain automatically (0.75s cooldown between picks).
- **Boss Clear Rewards**: Defeating a stage boss awards +1 bonus upgrade carried into the start of the next stage.
- **Elemental Stacking**: Fire, Electric, and Toxic elemental perks stack on the same move instead of overwriting each other.
- **Random Survival Weapons & Crate Perks**: Every weapon pickup rolls from the full Survival weapon pool; destructible crates have a 12.5% chance to drop a Survival Bonus TV (max 2 per stage).
- **Random Enemies & Boss Randomizer**:
  - Story Mode: Normal enemies randomize within a balanced HP tier, with a 12.5% chance to promote to the Chaos/Elite pool.
  - Arcade Mode: Full Chaos enemy pool.
  - Stages 1–11 bosses randomize across the Survival boss roster (Stage 12 final boss preserved).
- **Elite Bounties & Big Combo Rewards**:
  - Defeating any non-boss elite/mini-boss (super armor or ≥140 HP) guarantees a random Survival weapon drop + 33% chance of a Bonus TV.
  - Cashing in a 40+ hit combo drops a bonus Star pickup.
- **Arcade Mode Unlocked & Fast Transitions**: Arcade Mode is unlocked on a fresh save and skips intro/start/end story cutscenes for nonstop action.
- **All Hidden Characters Unlocked by Default**: Adam, Roo, and all retro SoR1/2/3 unlockable characters are immediately selectable from a fresh save.

## Technical Architecture
- `SOR4.dll` is stored inside `lib/arm64-v8a/libassemblies.arm64-v8a.blob.so` (ELF64 non-ALLOC `payload` section containing a Xamarin `XABA` v2 store with `XALZ` LZ4-compressed .NET 9 DLLs).
- `tools/Sor4ModLib/` compiles `BeatThemAll.Gameplay.Sor4RoguelikeMod` directly against the extracted `SOR4.dll` and `System.Private.CoreLib.dll`.
- `tools/Sor4Patcher/` (`Mono.Cecil 0.11.6`) clones `Sor4RoguelikeMod` directly into `SOR4.dll` (zero new assembly references) and injects all 11 IL hooks.
- `patch_sor4_apk.py` runs `ilverify`, re-packs `SOR4.dll` as `XALZ` appended to the `payload` section, aligns with `zipalign -P 16 -f 4` (16KB page-aligned `.so`), and signs with `apksigner` (v1+v2+v3).

## Security Pre-Check (Source APK)
- Inspected `crunchyroll-sor4-v1.4.17-mod-menu-apkvision.apk` before patching:
  - Permissions are minimal and clean (`INTERNET`, `ACCESS_NETWORK_STATE`, `FOREGROUND_SERVICE` / `POST_NOTIFICATIONS` only; no SMS/contacts/storage/overlay/accessibility abuse).
  - Contains the standard Crunchyroll PairIP + ApkVision login-bypass wrapper (`libAPKVISION.so`, `classes5.dex`). Left intact so Crunchyroll subscription bypass remains functional.

## Build
```bash
./build.sh
```
Output: `release/SoR4_<VERSION>.apk`

## Changelog
- **1.13**: Fixed 2 critical in-place `ref` mutation bugs & mode-isolation issues caught by Round-2 independent audit:
  - `LevelState.spawn_pickup` and `LevelState.spawn_npc` now copy `ref pickupDataRef` / `ref characterDataRef` into local variables before calling `MaybeSwapWeapon` / `MaybeSwapEnemy` (eliminates permanent in-memory corruption of `SurvivalConfig.bonusArray` and cached `LevelData` spawners across multiply spawns and mode switches!).
  - `MaybeSwapWeapon` now preserves Golden Weapons (`*gold*`) so Golden Weapon Bonus TVs always drop the Golden Weapon.
  - Removed unnecessary `ActivableInstance.apply_bonus_effects` patch (Arcade Mode already stacks elemental perks natively, restoring 100% Custom Survival Mode isolation).
  - Reset `_crateUpgradesThisStage` per stage (`levelId == 0`) instead of per sub-level, and guarded `_activeTvFlag` pruning against retro bonus cabinets (`levelStateList.Count <= 1`).
- **1.12**: Fixed subtle mid-air 3-TV spawn edge case caught by adversarial audit: defers 3-TV spawning until the player is grounded on solid floor (`p.Y == 0 && is_point_inside_walkable_no_hole`), ensuring `ellipse_cast_precise_with_sliding` always enforces `DecorZoneEnum.hole` collision lines and never falls back to a pit position.
- **1.11**: Steeper Arcade difficulty progression (HP scales from Stage 3 `+10%→+90%` normal / `+15%→+135%` boss and `+120%/+160%` Stage 12; DMG scales from Stage 4 `+6%→+54%`; Elites ramp `10%→76%`; Mini-Bosses start at Stage 5 `1.5%→7.5%`; extra spawns `+15%→+50%` S1–4, `+20%→+35%` S5–8, `+40%` S9–11, `+60%` S12); fixed 3-TV perk spawn accessibility by collision-casting (`game.ellipse_cast_precise_with_sliding`) from the player toward screen center and verifying every TV slot is on-screen (`CamerasBounds` with 1-unit edge margin) and reachable without crossing walls, fences, or pits.
- **1.10**: Removed all cutscene/video/animation disablers (`PatchArcadeFastTransitions` / `launch_cutscene`) so both Star Move animations and story animations play completely vanilla.
- **1.9**: Fixed **Stage 1 car-crash (`Wave4b`/`Wave4c`) softlock** AND fixed enemy randomization in Stage 1: restored all 9 strict `CharacterSpawner` guards (`btStartRootRef`, `visualDataRef`, `spawnHeight`, `spawnSpeed`, etc. — protects `DoorBreak`, `WeaponWait`, `hazard_manhole` scripted spawners), and enabled safe enemy randomization + extra-enemy reinforcement scaling on **`FunctionData.spawn_reinforcements`** (`spawnerId < 0 && timelineId >= 0`, the 362 standard wave-enemy spawns across Stages 1–12 including ~40 in Stage 1!).
- **1.8**: Fixed **critical bug where modifiers/perks were wiped between Arcade stages** (`MetaGameGlobalState.reset_for_stage_start` was clearing `playerArray[i].bonusIdArray = null` on every stage start — now preserved across Arcade Stages 2–12 while still resetting on Stage 1!); relaxed over-strict spawner guards (`btStartRootRef`, `visualDataRef`, `spawnHeight`/`spawnSpeed` now allow normal enemy swaps while still blocking big-boss swaps and keeping all softlock-critical guards); bumped Stage 1–4 elite promotion to `8%/12%/16%/20%` so Stage 1 reliably spawns elites.
- **1.7**: Dropped **all** remaining story scenes in Arcade Mode: now also skips in-level story cutscenes/dialogue (`FunctionData.launch_cutscene.execute`, preserving `validate_command()`), inter-level story videos (`lastLevelIntroVideo`), and the Stage 12 `campaign_end` video.
- **1.6**: Comprehensive 2-agent deep-audit hardening pass:
  - Fixed critical `new Fix(int)` raw-Q16.16 bug (`(Fix)140`, `(Fix)25`, `(Fix)dx1`, `(Fix)dx2`) that had broken Android enemy randomization, TV spacing, and minion Apple drops.
  - Added full `CharacterSpawner` softlock guards (`spawnerId >= 0`, `spawnAction`, `btStartRootRef`, `minimumLife`, `visualDataRef`, `startStance`, `trainingDummy`, `overrideMaxLife`, `spawnHeight`, `spawnSpeed`), kept stage bosses vanilla to protect scripted boss phases, and blocked Surprise Mini-Bosses during `bossMode` and Stage 12.
  - Capped `reinforcementsCounter` at `2` (only on `multiplyOffset`-enabled spawners) and rescaled `extraPct` to `p/(1+p)` to eliminate the geometric feedback loop.
  - Fixed `_activeTvFlag` off-screen/zero-spawn deadlocks, prevented crate/elite TV collisions with 3-TV sets, grounded all enemy death drops safely on walkable ground, respected `maxOccurrences` on single Bonus TVs, preserved secret retro-stage Tasers in `MaybeSwapWeapon`, and supported P1–P4 in co-op 40+ hit Star rewards.
- **1.5**: Fixed Stage 1 camera-lock softlock by replacing direct recursive `spawn_npc` extra-enemy spawning (which could spawn an extra enemy behind a fence/door/off-screen without `spawnSpeed`/`spawnAction`) with SoR4's native `GameState.reinforcementsCounter` multiplier, and skipping enemy swaps on spawners with custom `spawnAction` scripts.
- **1.4**: Centered the 3-TV level-up reward spawn horizontally on the camera/screen center (`game.CamerasBounds`, with walkable fallback to player position) and tightened TV spacing from `±4.0` to `±2.0` units (`±1.0` wall fallback) so all 3 TVs stay comfortably inside one screen width without scrolling past the left TV.
- **1.3**: Reverted **Story Mode to 100% vanilla** so all roguelike mechanics live exclusively in **Arcade Mode**; implemented the **4-Phase Difficulty Arc** (Stages 1–4 extra enemy swarm +10%→+40% & light elites 2%→12%, no HP/DMG boost; Stages 5–8 spawn reset +10%→+25% & elites 18%→36% + mini-bosses 0%→3%; Stages 9–11 flat +30% spawns, elites 40%→48%, mini-bosses 3.5%→4.5%, HP +10/20/30% normal / +15/30/45% boss, DMG +8/15/22%; Stage 12 finale +50% spawns, 55% elites, 5% mini-bosses, +45%/+60% HP, +30% DMG); generous **8% Apple drops** on normal minion kills (removed invisible +500 score); scaling upgrade cost (`10k → 25k`, `+2.5k`/upgrade) and 20% elite Bonus TV chance.
- **1.2**: Added **Minion Drops** (normal enemy kills have a 6% chance to drop a small HP Apple and a 10% chance for +500 bonus score), **Gentle Stage Difficulty Scaling** (Normal/Elite HP +6%/stage, Boss HP +10%/stage, Enemy Damage +3%/stage), **Ramping Story Elite Promotion** (2% Stage 1 → 46% Stage 12), and **RNG Surprise Mini-Bosses** (linear 0% at Stage 5 → 5% at Stage 12, uncapped).
- **1.1**: Fixed Stage 2 initial jail cell softlock by skipping enemy randomization for scripted/timeline/posed NPCs (`timelineId >= 0`, `btStartAssetPath != null`, `startStanceId != 0`, or non-enemy `orig.forceTeamId`); fixed boss-clear carryover Bonus TV drop so it triggers reliably once gameplay control begins (`frames >= 60`) even after long in-level intros.
- **1.0**: Initial Android APK release with full v1.5 roguelike feature set + all hidden characters unlocked by default.
