using System;
using BeatThemAll;
using BeatThemAll.Gameplay;
using BeatThemAll.MetaGame;
using CommonLib;

namespace BeatThemAll.Gameplay
{
    public static class Sor4RoguelikeMod
    {
        public const int SCORE_STEP_BASE = 10000;
        public const int SCORE_STEP_INC = 2500;
        public const int SCORE_STEP_MAX = 25000;
        public const int RESPAWN_COOLDOWN = 45;
        public const int TV_SPACING_UNITS = 2;
        public const int MAX_CRATE_UPGRADES = 2;
        public const int COMBO_STAR_MIN_HITS = 40;

        private static int _currentScoreStep = SCORE_STEP_BASE;
        private static int _nextScoreThresh = SCORE_STEP_BASE;
        private static int _pendingUpgrades = 0;
        private static bool _activeTvFlag = false;
        private static int _respawnCooldown = 0;
        private static bool _bossRewardGiven = false;
        private static int _lastFrames = 0;
        private static uint _rngState = 0x13579BDFu;
        private static bool _spawningChain = false;
        private static int _crateUpgradesThisStage = 0;
        private static bool _stageStartDropPending = false;

        private static uint NextRng()
        {
            uint x = _rngState;
            if (x == 0u) x = 0x9E3779B9u;
            x ^= x << 13;
            x ^= x >> 17;
            x ^= x << 5;
            _rngState = x;
            return x;
        }

        public static bool IsArcadeModeActive()
        {
            return GetArcadeMode() != null;
        }

        private static GameMode.ChallengeOrCampaign GetArcadeMode()
        {
            GameMode gm = game.GameMode;
            GameMode.ChallengeOrCampaign cc = gm as GameMode.ChallengeOrCampaign;
            if (cc == null) return null;
            if (cc.mode == GameMode.ChallengeOrCampaign.ModeEnum.arcade)
            {
                return cc;
            }
            return null;
        }

        // Steeper 4-Phase Difficulty Arc (stageId 0..11 = Stages 1..12)
        // Rescaled to p/(1+p) to account for multiply spawns also passing through spawn_npc:
        //   Act 1 (S1-4):  +15/25/35/50% extra spawns, 10/16/22/28% elites, HP +10/20% S3-4, DMG +6% S4
        //   Act 2 (S5-8):  +20/25/30/35% extra spawns, 34/40/46/52% elites, 1.5-4.5% mini-boss, HP +30..60%, DMG +12..30%
        //   Act 3 (S9-11): +40% extra spawns, 58/64/70% elites, 5.5-7.5% mini-boss, HP +70..90%, DMG +36..48%
        //   Act 4 (S12):   +60% extra spawns, 76% elites, 0% mini-boss (Mech safety), HP +120%/+160%, DMG +54%
        private static int GetExtraSpawnPct(int stageId)
        {
            if (stageId <= 0) return 13;  // Stage 1 -> ~15% net
            if (stageId == 1) return 20;  // Stage 2 -> ~25% net
            if (stageId == 2) return 26;  // Stage 3 -> ~35% net
            if (stageId == 3) return 33;  // Stage 4 -> ~50% net
            if (stageId == 4) return 17;  // Stage 5 -> ~20% net
            if (stageId == 5) return 20;  // Stage 6 -> ~25% net
            if (stageId == 6) return 23;  // Stage 7 -> ~30% net
            if (stageId == 7) return 26;  // Stage 8 -> ~35% net
            if (stageId <= 10) return 29; // Stages 9-11 -> ~40% net
            return 38;                    // Stage 12 Finale -> ~60% net
        }

        public static bool ShouldPreserveBonusesOnStageStart()
        {
            GameMode.ChallengeOrCampaign cc = GetArcadeMode();
            return cc != null && cc.stageId > 0;
        }

        private static int GetElitePromoPct(int stageId)
        {
            if (stageId < 0) stageId = 0;
            if (stageId > 11) stageId = 11;
            return 10 + stageId * 6; // 10, 16, 22, 28, 34, 40, 46, 52, 58, 64, 70, 76%
        }

        private static int GetMiniBossPerMille(int stageId)
        {
            if (stageId <= 3 || stageId >= 11) return 0; // S1-4: 0%; S12: 0% (protects Mech PhaseId!)
            return 15 + (stageId - 4) * 10;              // S5-11: 1.5%, 2.5%, 3.5%, 4.5%, 5.5%, 6.5%, 7.5%
        }

        private static int GetHpScalePct(int stageId, bool isBoss)
        {
            if (stageId <= 1) return 100; // Stages 1-2: vanilla HP
            if (stageId >= 11) return isBoss ? 260 : 220; // Stage 12 Finale
            int step = stageId - 1; // 1..9 (Stages 3..11)
            return 100 + step * (isBoss ? 15 : 10); // Normal: 110..190%; Boss: 115..235%
        }

        private static int GetDmgScalePct(int stageId)
        {
            if (stageId <= 2) return 100; // Stages 1-3: vanilla DMG
            if (stageId > 11) stageId = 11;
            return 100 + (stageId - 2) * 6; // S4-12: 106, 112, 118, 124, 130, 136, 142, 148, 154%
        }

        private static Character FindFirstAlivePlayer()
        {
            for (int pid = 0; pid < 4; pid++)
            {
                Character p = game.get_character_by_player_id(pid);
                if (p != null) return p;
            }
            return null;
        }

        private static bool HasLiveBonusTv(LevelState ls, bool pruneOffscreen)
        {
            if (ls == null || ls.physicalObjectList == null) return false;
            FixBoundingBox2d_s cam = game.CamerasBounds;
            bool validCam = cam.min.x < cam.max.x;
            Fix leftCutoff = cam.min.x - (Fix)4;
            bool anyReachable = false;

            for (int i = 0; i < ls.physicalObjectList.Count; i++)
            {
                ActivableInstance ai = ls.physicalObjectList[i] as ActivableInstance;
                if (ai == null || ai.bonusId < 0) continue;
                if (ai.state == ActivableInstance.StateEnum.destroying ||
                    ai.state == ActivableInstance.StateEnum.destroyingFromActivation)
                {
                    continue;
                }
                if (pruneOffscreen && validCam && ai.LevelSpacePosition.x < leftCutoff)
                {
                    ai.destroy();
                    continue;
                }
                anyReachable = true;
            }
            return anyReachable;
        }

        public static bool OnNonSurvivalBonusActivated()
        {
            if (_activeTvFlag)
            {
                if (_pendingUpgrades > 0) _pendingUpgrades--;
                _activeTvFlag = false;
                _respawnCooldown = RESPAWN_COOLDOWN;
            }
            return true;
        }

        public static void OnGameplayTick(GameState gs, LevelState ls)
        {
            if (gs == null || ls == null) return;
            if (gs.mode != GameSessionModeEnum.gameplay) return;
            if (gs.endSession != 0) return;

            GameMode.ChallengeOrCampaign cc = GetArcadeMode();
            if (cc == null) return;

            if (gs.isGameOver)
            {
                _currentScoreStep = SCORE_STEP_BASE;
                _nextScoreThresh = SCORE_STEP_BASE;
                _pendingUpgrades = 0;
                _activeTvFlag = false;
                _respawnCooldown = 0;
                _bossRewardGiven = false;
                _spawningChain = false;
                _crateUpgradesThisStage = 0;
                _stageStartDropPending = false;
                return;
            }

            int frames = gs.framesElapsed;
            bool newLevel = (frames <= 2) || (frames < _lastFrames);
            _lastFrames = frames;

            if (newLevel)
            {
                _activeTvFlag = false;
                _respawnCooldown = 60; // 1.0s gameplay settle before stage-start drop
                _bossRewardGiven = false;
                _spawningChain = false;
                if (cc.levelId == 0)
                {
                    _crateUpgradesThisStage = 0;
                }
                if (cc.stageId == 0 && cc.levelId == 0)
                {
                    _currentScoreStep = SCORE_STEP_BASE;
                    _nextScoreThresh = SCORE_STEP_BASE;
                    _pendingUpgrades = 1; // Free starter perk on Stage 1!
                }
                _stageStartDropPending = (_pendingUpgrades > 0);
            }

            // Boss kill -> +1 pending upgrade carried to next stage
            if (gs.bossHasBeenKilled && !_bossRewardGiven)
            {
                _bossRewardGiven = true;
                _pendingUpgrades++;
            }

            // Sum team score across active players
            int totalScore = 0;
            PlayerState_s[] psa = gs.playerStateArray;
            if (psa != null)
            {
                for (int i = 0; i < psa.Length; i++)
                {
                    totalScore += psa[i].score;
                }
            }

            while (totalScore >= _nextScoreThresh)
            {
                _pendingUpgrades++;
                _nextScoreThresh += _currentScoreStep;
                if (_currentScoreStep < SCORE_STEP_MAX)
                {
                    _currentScoreStep += SCORE_STEP_INC;
                    if (_currentScoreStep > SCORE_STEP_MAX) _currentScoreStep = SCORE_STEP_MAX;
                }
            }

            // If player scrolled past unpicked 3-TV set, prune off-screen TVs and unlock _activeTvFlag
            // (Skip while inside a retro arcade cabinet bonus level where levelStateList.Count > 1!)
            if (_activeTvFlag)
            {
                if ((gs.levelStateList == null || gs.levelStateList.Count <= 1) && !HasLiveBonusTv(ls, true))
                {
                    _activeTvFlag = false;
                    _spawningChain = false;
                }
                return;
            }

            if (_pendingUpgrades <= 0)
            {
                _spawningChain = false;
                return;
            }

            if (_respawnCooldown > 0)
            {
                _respawnCooldown--;
                return;
            }

            if (_bossRewardGiven)
            {
                return;
            }

            // Don't collide with an existing live crate/elite Bonus TV on screen
            if (HasLiveBonusTv(ls, true))
            {
                return;
            }

            bool shouldSpawn = _spawningChain ||
                               (gs.displayGoTimer > 0) ||
                               _stageStartDropPending;
            if (!shouldSpawn) return;

            Character p = FindFirstAlivePlayer();
            if (p == null) return;
            // Defer until player is grounded on solid floor (ellipse_cast skips hole lines when source.Y != 0!)
            FixVec2 playerPos = p.LevelSpacePosition;
            if (p.Y != Fix.Zero || !game.is_point_inside_walkable_no_hole(playerPos)) return;

            SurvivalConfigData scfg = main.SurvivalConfig;
            if (scfg == null || scfg.bonusArray == null || scfg.bonusArray.Length < 2) return;

            _rngState ^= (uint)(frames ^ totalScore);
            if (_rngState == 0u) _rngState = 0x9E3779B9u;

            FixVec2 basePos = playerPos;
            FixVec2 castRadius = new FixVec2(new Fix(1, 2), new Fix(1, 4));
            FixBoundingBox2d_s cam = game.CamerasBounds;
            bool hasCam = (cam.min.x < cam.max.x);
            Fix camSafeMinX = cam.min.x + (Fix)1;
            Fix camSafeMaxX = cam.max.x - (Fix)1;
            if (hasCam)
            {
                // Walk-cast from player toward horizontal screen center using player's real collision/wall/hole physics!
                // Stops right before any wall, fence, pit, or dynamic camera border so basePos is ALWAYS accessible.
                FixVec2 camCenter = new FixVec2((cam.min.x + cam.max.x) / 2, playerPos.y);
                FixVec2 probe = playerPos;
                game.ellipse_cast_precise_with_sliding(ref probe, castRadius, camCenter, null, false, true, p, true, false);
                if (game.is_point_inside_walkable_no_hole(probe) &&
                    probe.x >= camSafeMinX && probe.x <= camSafeMaxX)
                {
                    basePos = probe;
                }
            }
            int[] p0Bonuses = (psa != null && psa.Length > 0) ? psa[0].bonusIdArray : null;
            int[] chosen = new int[3];
            chosen[0] = -1;
            chosen[1] = -1;
            chosen[2] = -1;

            int spawnedCount = 0;
            for (int slot = 0; slot < 3; slot++)
            {
                int picked = PickValidBonus(scfg.bonusArray, chosen, p0Bonuses, 32);
                if (picked < 0) continue;
                chosen[slot] = picked;

                int dx1 = (slot == 0) ? -TV_SPACING_UNITS : (slot == 2 ? TV_SPACING_UNITS : 0);
                int dx2 = (slot == 0) ? (TV_SPACING_UNITS / 2) : (slot == 2 ? -(TV_SPACING_UNITS / 2) : 0);

                FixVec2 pos = basePos;
                if (dx1 != 0)
                {
                    FixVec2 cand1 = new FixVec2(basePos.x + (Fix)dx1, basePos.y);
                    FixVec2 step1 = basePos;
                    bool onScr1 = !hasCam || (cand1.x >= camSafeMinX && cand1.x <= camSafeMaxX);
                    if (onScr1 && game.is_point_inside_walkable_no_hole(cand1) &&
                        !game.ellipse_cast_precise_with_sliding(ref step1, castRadius, cand1, null, false, true, p, true, false))
                    {
                        pos = cand1;
                    }
                    else if (dx2 != 0)
                    {
                        FixVec2 cand2 = new FixVec2(basePos.x + (Fix)dx2, basePos.y);
                        FixVec2 step2 = basePos;
                        bool onScr2 = !hasCam || (cand2.x >= camSafeMinX && cand2.x <= camSafeMaxX);
                        if (onScr2 && game.is_point_inside_walkable_no_hole(cand2) &&
                            !game.ellipse_cast_precise_with_sliding(ref step2, castRadius, cand2, null, false, true, p, true, false))
                        {
                            pos = cand2;
                        }
                    }
                }

                FixVec3 worldPos = game.level_position_to_world_position(pos, Fix.Zero);
                ActivableInstance tv = ls.spawn_activable(ref scfg.bonus, worldPos, 30, -1);
                if (tv != null)
                {
                    tv.bonusId = picked;
                    spawnedCount++;
                }
            }

            _stageStartDropPending = false;
            if (spawnedCount > 0)
            {
                _activeTvFlag = true;
                _spawningChain = true;
            }
            else
            {
                // All eligible perks maxed out -> don't deadlock!
                if (_pendingUpgrades > 0) _pendingUpgrades--;
                _spawningChain = false;
                _respawnCooldown = RESPAWN_COOLDOWN;
            }
        }

        private static int PickValidBonus(SurvivalBonus[] bonuses, int[] exclude, int[] owned, int maxTries)
        {
            int n = bonuses.Length;
            for (int t = 0; t < maxTries; t++)
            {
                int cand = (int)(NextRng() % (uint)n);
                if (exclude != null && (cand == exclude[0] || cand == exclude[1])) continue;
                SurvivalBonus b = bonuses[cand];
                if (b == null) continue;
                if (b.resuscitatePlayers) continue;
                if (b.buff == SurvivalBuffEnum.ally) continue;
                if (b.maxOccurrences > 0 && owned != null)
                {
                    int cnt = 0;
                    for (int i = 0; i < owned.Length; i++)
                    {
                        if (owned[i] == cand) cnt++;
                    }
                    if (cnt >= b.maxOccurrences) continue;
                }
                return cand;
            }
            return -1;
        }

        private static bool SpawnSingleBonusTv(LevelState ls, FixVec3 worldPos)
        {
            if (HasLiveBonusTv(ls, true)) return false;
            SurvivalConfigData scfg = main.SurvivalConfig;
            if (scfg == null || scfg.bonusArray == null || scfg.bonusArray.Length < 2) return false;
            int[] p0Bonuses = (game.state != null && game.state.playerStateArray != null && game.state.playerStateArray.Length > 0)
                ? game.state.playerStateArray[0].bonusIdArray
                : null;
            int picked = PickValidBonus(scfg.bonusArray, null, p0Bonuses, 16);
            if (picked < 0) return false;
            ActivableInstance tv = ls.spawn_activable(ref scfg.bonus, worldPos, 15, -1);
            if (tv == null) return false;
            tv.bonusId = picked;
            return true;
        }

        private static FixVec3 GetSafeGroundDropPos(PhysicalObjectBase src)
        {
            FixVec2 lvlPos = src.LevelSpacePosition;
            FixBoundingBox2d_s cam = game.CamerasBounds;
            bool ok = game.is_point_inside_walkable_no_hole(lvlPos) &&
                      (cam.min.x >= cam.max.x || (lvlPos.x >= cam.min.x && lvlPos.x <= cam.max.x));
            if (!ok)
            {
                Character p = FindFirstAlivePlayer();
                if (p != null)
                {
                    lvlPos = p.LevelSpacePosition;
                }
            }
            return game.level_position_to_world_position(lvlPos, Fix.Zero);
        }

        public static void MaybeSwapWeapon(ref AssetRef_s<PickupData> pickupDataRef)
        {
            if (GetArcadeMode() == null) return;
            if (pickupDataRef.IsNull) return;
            PickupData pd = pickupDataRef.get_strict();
            if (pd == null || pd.weapon == null) return;
            // Preserve secret retro arcade cabinet Tasers, Golden Weapons (Bonus TVs), & forced/scripted pickups
            if (pd.weapon.type == WeaponTypeEnum.taser || pd.forcePickup || pd.function != null) return;
            string ppath = pickupDataRef.Path;
            if (ppath != null && ppath.IndexOf("gold", StringComparison.OrdinalIgnoreCase) >= 0) return;

            SurvivalConfigData scfg = main.SurvivalConfig;
            if (scfg == null || scfg.weaponDataRefArray == null || scfg.weaponDataRefArray.Length == 0) return;
            int idx = (int)(NextRng() % (uint)scfg.weaponDataRefArray.Length);
            if (!scfg.weaponDataRefArray[idx].IsNull)
            {
                pickupDataRef = scfg.weaponDataRefArray[idx];
            }
        }

        public static void OnCrateDropped(LevelState ls, FixVec3 worldPos)
        {
            if (ls == null) return;
            if (GetArcadeMode() == null) return;
            if (_activeTvFlag) return;
            if (_crateUpgradesThisStage >= MAX_CRATE_UPGRADES) return;
            if ((NextRng() & 7u) != 0u) return; // 12.5% chance

            if (SpawnSingleBonusTv(ls, worldPos))
            {
                _crateUpgradesThisStage++;
            }
        }

        public static void MaybeSwapEnemy(ref AssetRef_s<CharacterData> charRef, int spawnerId, int timelineId, string btStartAssetPath, byte startStanceId, int forceTeamId, int overrideMaxLife)
        {
            // Never swap posed or custom-HP NPCs
            if (startStanceId != 0 || overrideMaxLife >= 0) return;
            // Only randomize enemy team (-1 default enemy or 1)
            if (forceTeamId != -1 && forceTeamId != 1) return;

            // Two safe wave-enemy paths:
            //   Path A (spawn_reinforcements): spawnerId < 0 && timelineId >= 0 (362 standard wave spawns across Stages 1-12!)
            //   Path B (non-Timeline CharacterSpawner): spawnerId >= 0 && timelineId < 0 && btStartAssetPath == null
            // Blocks _replaceCharacter / chr_spawn_npc / Survival allies / training (spawnerId < 0 && timelineId < 0)
            // AND Timeline-scripted CharacterSpawners (spawnerId >= 0 && timelineId >= 0, e.g. Stage 1 car-crash targets).
            bool isReinforcement = (spawnerId < 0 && timelineId >= 0);
            if (isReinforcement)
            {
                if (btStartAssetPath != null)
                {
                    string reinfAi = (main.Globals != null) ? main.Globals.reinforcementStartingAi.Path : null;
                    if (reinfAi == null || btStartAssetPath != reinfAi) return;
                }
            }
            else
            {
                if (spawnerId < 0 || timelineId >= 0 || btStartAssetPath != null) return;
            }

            GameMode.ChallengeOrCampaign cc = GetArcadeMode();
            if (cc == null) return;
            if (charRef.IsNull) return;
            CharacterData orig = charRef.get_strict();
            if (orig == null) return;
            if (orig.alwaysInvincible || orig.takesNoDamage) return;
            if (orig.forceTeamId >= 0 && orig.forceTeamId != 1) return;

            // Keep stage bosses vanilla so boss-phase scripts (check_enemy_life / select_character / chr_force_move) never softlock
            if (orig.isBoss) return;

            bool allowBoost = isReinforcement;
            if (!isReinforcement)
            {
                // Fetch spawner metadata and enforce FULL scripted-spawner safety guards
                if (game.LevelData == null || game.LevelData._characterSpawnerArray == null || spawnerId >= game.LevelData._characterSpawnerArray.Length)
                {
                    return;
                }
                LevelObject.CharacterSpawner sp = game.LevelData._characterSpawnerArray[spawnerId];
                if (sp == null) return;
                allowBoost = !sp.multiplyOffset.IsZero;

                // Feed reinforcementsCounter before checking swap guards
                if (allowBoost && game.state != null)
                {
                    int extraPct = GetExtraSpawnPct(cc.stageId);
                    if (extraPct > 0)
                    {
                        Fix next = game.state.reinforcementsCounter + new Fix(extraPct, 100);
                        Fix cap = (Fix)2;
                        game.state.reinforcementsCounter = (next > cap) ? cap : next;
                    }
                    allowBoost = false;
                }

                // Never swap scripted-action, custom-AI (DoorBreak/WeaponWait), retreat-clamped, prop-linked (manhole),
                // posed, dummy, custom-HP, or launched/elevated spawners!
                if (sp.spawnAction != null) return;
                if (!sp.btStartRootRef.IsNull) return;
                if (sp.minimumLife > Fix.MinValue) return;
                if (!sp.visualDataRef.IsNull) return;
                if (sp.startStance != 0) return;
                if (sp.trainingDummy) return;
                if (sp.overrideMaxLife > Fix.Zero) return;
                if (sp.spawnHeight != Fix.Zero || !sp.spawnSpeed.IsZero) return;
            }

            // Phase #a: Feed SoR4's native reinforcementsCounter on spawn_reinforcements (capped at 2)
            if (allowBoost && game.state != null)
            {
                int extraPct = GetExtraSpawnPct(cc.stageId);
                if (extraPct > 0)
                {
                    Fix next = game.state.reinforcementsCounter + new Fix(extraPct, 100);
                    Fix cap = (Fix)2;
                    game.state.reinforcementsCounter = (next > cap) ? cap : next;
                }
            }

            // Keep existing elites/mini-bosses untouched
            Fix eliteHpThresh = (Fix)140;
            if (orig.alwaysSuperArmor || orig.maxLife >= eliteHpThresh) return;

            Fix storyHpCap = orig.maxLife + (Fix)25;
            bool isBossSwap = false;
            bool isElitePromo = false;
            int maxTries = 16;

            // Phase #b: Surprise Mini-Boss (Stages 6-11 ONLY, NEVER during bossMode!)
            bool inBossFight = (game.state != null && game.state.bossMode);
            int miniBossPerMille = (!inBossFight && cc.stageId < 11) ? GetMiniBossPerMille(cc.stageId) : 0;
            if (miniBossPerMille > 0 && (int)(NextRng() % 1000u) < miniBossPerMille)
            {
                isBossSwap = true;
                maxTries = 48;
            }
            else
            {
                // Phase #b: Ramping Elite/Chaos promotion (2% Stage 1 -> 55% Stage 12)
                int elitePct = GetElitePromoPct(cc.stageId);
                if ((int)(NextRng() % 100u) < elitePct)
                {
                    isElitePromo = true;
                }
            }

            SurvivalConfigData scfg = main.SurvivalConfig;
            if (scfg == null || scfg.enemyCategoryArray == null || scfg.enemyCategoryArray.Length == 0) return;

            for (int t = 0; t < maxTries; t++)
            {
                SurvivalEnemyCategoryData cat = scfg.enemyCategoryArray[NextRng() % (uint)scfg.enemyCategoryArray.Length];
                if (cat == null || cat.enemyArray == null || cat.enemyArray.Length == 0) continue;
                SurvivalEnemy se = cat.enemyArray[NextRng() % (uint)cat.enemyArray.Length];
                if (se == null || se.characterDataRef.IsNull) continue;
                CharacterData cand = se.characterDataRef.get_strict();
                if (cand == null || cand.alwaysInvincible || cand.takesNoDamage) continue;

                if (isBossSwap)
                {
                    if (!cand.isBoss) continue;
                }
                else
                {
                    if (cand.isBoss) continue;
                    if (!isElitePromo)
                    {
                        if (cand.alwaysSuperArmor || cand.maxLife > storyHpCap) continue;
                    }
                }

                charRef = se.characterDataRef;
                return;
            }
        }

        public static void OnEntityDied(PhysicalObjectBase obj)
        {
            Character chr = obj as Character;
            if (chr == null || chr.teamId != 1) return;
            if (GetArcadeMode() == null) return;

            CharacterData cd = chr.Data;
            if (cd == null) return;

            LevelState ls = game.LevelState;
            SurvivalConfigData scfg = main.SurvivalConfig;
            if (ls == null || scfg == null) return;

            FixVec3 pos = GetSafeGroundDropPos(chr);
            bool isEliteOrMiniBoss = cd.alwaysSuperArmor || cd.maxLife >= (Fix)140 || cd.isBoss;

            if (isEliteOrMiniBoss)
            {
                // Skip stage-ending boss kill (bossHasBeenKilled already gives guaranteed next-stage 3-TV upgrade)
                if (cd.isBoss && game.state != null && game.state.bossHasBeenKilled) return;

                // Guaranteed random Survival weapon drop
                if (scfg.weaponDataRefArray != null && scfg.weaponDataRefArray.Length > 0)
                {
                    int widx = (int)(NextRng() % (uint)scfg.weaponDataRefArray.Length);
                    AssetRef_s<PickupData> wref = scfg.weaponDataRefArray[widx];
                    if (!wref.IsNull)
                    {
                        ls.spawn_pickup(ref wref, pos, false);
                    }
                }

                // 20% bonus chance for a Survival Bonus TV if no 3-TV choice is active
                if (!_activeTvFlag && (NextRng() % 5u) == 0u)
                {
                    SpawnSingleBonusTv(ls, pos);
                }
                return;
            }

            // Generous normal minion drop: 8% small HP Apple (prevents death by 1,000 cuts!)
            if (!scfg.healingItemRef.IsNull && (NextRng() % 100u) < 8u)
            {
                ls.spawn_pickup(ref scfg.healingItemRef, pos, false);
            }
        }

        public static Fix ScaleEnemyMaxLife(Character chr, Fix maxLife)
        {
            if (chr == null || !chr.IsEnemy) return maxLife;
            GameMode.ChallengeOrCampaign cc = GetArcadeMode();
            if (cc == null) return maxLife;
            CharacterData cd = chr.Data;
            int pct = GetHpScalePct(cc.stageId, cd != null && cd.isBoss);
            if (pct == 100) return maxLife;
            return maxLife * new Fix(pct, 100);
        }

        public static Fix ScalePlayerDamageTaken(Character chr, Fix mult)
        {
            if (chr == null || !chr.IsPlayer) return mult;
            GameMode.ChallengeOrCampaign cc = GetArcadeMode();
            if (cc == null) return mult;
            int pct = GetDmgScalePct(cc.stageId);
            if (pct == 100) return mult;
            return mult * new Fix(pct, 100);
        }

        public static void OnComboValidated(GameState gs)
        {
            if (gs == null || gs.comboHitCount < COMBO_STAR_MIN_HITS) return;
            if (GetArcadeMode() == null) return;

            Character p = FindFirstAlivePlayer();
            if (p == null) return;
            LevelState ls = game.LevelState;
            SurvivalConfigData scfg = main.SurvivalConfig;
            if (ls == null || scfg == null || scfg.starPickupRef.IsNull) return;

            ls.spawn_pickup(ref scfg.starPickupRef, GetSafeGroundDropPos(p), false);
        }
    }
}
