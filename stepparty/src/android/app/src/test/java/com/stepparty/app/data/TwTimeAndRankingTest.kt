package com.stepparty.app.data

import com.stepparty.app.ui.theme.AppLanguage
import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.ZonedDateTime
import java.util.Locale

class TwTimeAndRankingTest {

    @Test
    fun taiwanSundayMidnightWeekBoundaries() {
        // Saturday 2026-12-19 23:59:59 TW -> still in week starting Sunday 2026-12-13
        val satLate = ZonedDateTime.of(2026, 12, 19, 23, 59, 59, 0, TwTimeUtils.TW_ZONE)
        assertEquals(LocalDate.of(2026, 12, 13), TwTimeUtils.weekStartSunday(satLate.toLocalDate()))
        assertEquals(LocalDate.of(2026, 12, 19), TwTimeUtils.weekEndSaturday(LocalDate.of(2026, 12, 13)))
        val expectedNextSun = ZonedDateTime.of(2026, 12, 20, 0, 0, 0, 0, TwTimeUtils.TW_ZONE).toInstant().toEpochMilli()
        assertEquals(expectedNextSun, TwTimeUtils.nextResetEpochMs(satLate))

        // Sunday 2026-12-20 00:00:00 TW (= Saturday 16:00:00 UTC) -> new week starting 2026-12-20
        val sunMidnightUtc = ZonedDateTime.of(2026, 12, 19, 16, 0, 0, 0, ZoneOffset.UTC)
        assertEquals(LocalDate.of(2026, 12, 20), TwTimeUtils.todayTw(sunMidnightUtc))
        assertEquals(LocalDate.of(2026, 12, 20), TwTimeUtils.weekStartSunday(TwTimeUtils.todayTw(sunMidnightUtc)))
    }

    @Test
    fun retentionCutoffIs730DaysInclusive() {
        val today = LocalDate.of(2026, 12, 18)
        assertEquals(LocalDate.of(2024, 12, 19), TwTimeUtils.retentionCutoffDate(today))
    }

    @Test
    fun playModeSortsAlphabeticallyComputesTieRanksAndResetsStaleWeeks() {
        // Wednesday 2026-12-16 TW -> week_start = 2026-12-13
        val now = ZonedDateTime.of(2026, 12, 16, 12, 0, 0, 0, TwTimeUtils.TW_ZONE)
        val raw = listOf(
            RoomRankingUtils.RawRoomMember(
                userId = "u_zoe",
                displayName = "Zoe",
                avatarType = "preset",
                avatarId = "shiba",
                avatarBase64 = null,
                customMessages = listOf("Go!", "", "Yay"),
                weekStart = "2026-12-13",
                weeklySteps = 12000,
                todayDate = "2026-12-16",
                todaySteps = 4000,
            ),
            RoomRankingUtils.RawRoomMember(
                userId = "u_alice",
                displayName = "alice",
                avatarType = "preset",
                avatarId = "cat",
                avatarBase64 = null,
                customMessages = emptyList(),
                weekStart = "2026-12-13",
                weeklySteps = 12000,
                todayDate = "2026-12-16",
                todaySteps = 3000,
            ),
            RoomRankingUtils.RawRoomMember(
                userId = "u_bob",
                displayName = "Bob",
                avatarType = "preset",
                avatarId = "duck",
                avatarBase64 = null,
                customMessages = emptyList(),
                // Stale previous week! Must auto-reset to 0 in current week
                weekStart = "2026-12-06",
                weeklySteps = 99999,
                todayDate = "2026-12-12",
                todaySteps = 9999,
            ),
        )

        val res = RoomRankingUtils.buildRoomCurrent("FAMILY2026", raw, now)
        assertEquals("2026-12-13", res.weekStart)
        assertEquals("2026-12-19", res.weekEnd)
        // Rank order (alphabetical tie-breaker): alice (#1), Zoe (#1), Bob (#3)
        assertEquals(listOf("alice", "Zoe", "Bob"), res.players.map { it.displayName })
        // Stale Bob auto-reset to 0; alice & Zoe tied at rank 1, Bob rank 3
        assertEquals(listOf(12000, 12000, 0), res.players.map { it.weeklySteps })
        assertEquals(listOf(1, 1, 3), res.players.map { it.rank })
        assertEquals(listOf("Go!", "Yay"), res.players[1].customMessages)
    }

    @Test
    fun languageDefaultsToEnglishAndAutoSelectsChineseOnZhDevice() {
        assertEquals(AppLanguage.EN, AppLanguage.fromDeviceLocale(Locale.US))
        assertEquals(AppLanguage.EN, AppLanguage.fromDeviceLocale(Locale.JAPAN))
        assertEquals(AppLanguage.ZH, AppLanguage.fromDeviceLocale(Locale.TRADITIONAL_CHINESE))
        assertEquals(AppLanguage.ZH, AppLanguage.fromDeviceLocale(Locale.SIMPLIFIED_CHINESE))

        // Manual override always wins
        assertEquals(AppLanguage.ZH, AppLanguage.resolve("zh", Locale.US))
        assertEquals(AppLanguage.EN, AppLanguage.resolve("en", Locale.TRADITIONAL_CHINESE))
        // Empty saved code falls back to device locale
        assertEquals(AppLanguage.EN, AppLanguage.resolve("", Locale.US))
        assertEquals(AppLanguage.ZH, AppLanguage.resolve("", Locale.TRADITIONAL_CHINESE))
    }

    @Test
    fun gachaTicketsAndPityGuaranteeNewSkin() {
        val season = GachaSeason(
            seasonId = "2026-12",
            themeIcon = "🎅",
            titleEn = "Santa Party",
            titleZh = "聖誕老人派對",
            stepsPerDraw = 20_000,
            pityThreshold = 3,
            skins = listOf(
                GachaSkin("s1", "S1", "S1", SkinRarity.COMMON, 100),
                GachaSkin("s2", "S2", "S2", SkinRarity.LEGEND, 1),
            ),
        )
        val initial = GachaUserState(lifetimeSteps = 65_400, spentSteps = 20_000, starDust = 2, unlockedSkinIds = setOf("s1"))
        assertEquals(45_400, initial.remainingSteps)
        assertEquals(2, initial.availableTickets(20_000))
        assertEquals(5_400, initial.stepsIntoCurrentTicket(20_000))

        // At starDust = 3 (pityThreshold), next roll MUST guarantee unowned "s2", reset dust to 0, and spend 20k steps
        val pityState = initial.copy(starDust = 3)
        val roll = GachaEngine.roll(season, pityState, kotlin.random.Random(42))
        assertEquals("s2", roll.skin.id)
        assertEquals(true, roll.isNew)
        assertEquals(true, roll.guaranteedByPity)
        assertEquals(0, roll.newState.starDust)
        assertEquals(40_000, roll.newState.spentSteps)
        assertEquals(25_400, roll.newState.remainingSteps)
        assertEquals(setOf("s1", "s2"), roll.newState.unlockedSkinIds)

        // Per-user promotional stepsPerDrawOverride uses ONLY remainingSteps (never retroactively re-divides spentSteps!)
        val promoUser = GachaUserState(lifetimeSteps = 52_000, spentSteps = 40_000, stepsPerDrawOverride = 5_000)
        assertEquals(12_000, promoUser.remainingSteps)
        assertEquals(5_000, promoUser.effectiveStepsPerDraw(20_000))
        assertEquals(2, promoUser.availableTickets(20_000))
        assertEquals(2_000, promoUser.stepsIntoCurrentTicket(20_000))
        val promoRoll = GachaEngine.roll(season, promoUser, kotlin.random.Random(7))
        assertEquals(45_000, promoRoll.newState.spentSteps)
        assertEquals(7_000, promoRoll.newState.remainingSteps)
    }

    @Test
    fun weeklyWinnerAwardsOnePullPerUnclaimedMultiplayerWeek() {
        val weeks = listOf(
            // Won & unclaimed (2 active walkers) -> SHOULD award
            HistoryWeek(
                weekStart = "2026-12-06",
                weekEnd = "2026-12-12",
                rankings = listOf(
                    HistoryRankingEntry("u1", "Cato", "preset", "shiba", weeklySteps = 50000, rank = 1),
                    HistoryRankingEntry("u2", "Kappa", "preset", "cat", weeklySteps = 40000, rank = 2),
                ),
            ),
            // Won but already claimed -> SKIP
            HistoryWeek(
                weekStart = "2026-11-29",
                weekEnd = "2026-12-05",
                rankings = listOf(
                    HistoryRankingEntry("u1", "Cato", "preset", "shiba", weeklySteps = 30000, rank = 1),
                    HistoryRankingEntry("u2", "Kappa", "preset", "cat", weeklySteps = 20000, rank = 2),
                ),
            ),
            // Solo active walker (only 1 person > 0 steps) -> SKIP
            HistoryWeek(
                weekStart = "2026-11-22",
                weekEnd = "2026-11-28",
                rankings = listOf(
                    HistoryRankingEntry("u1", "Cato", "preset", "shiba", weeklySteps = 25000, rank = 1),
                    HistoryRankingEntry("u2", "Kappa", "preset", "cat", weeklySteps = 0, rank = 2),
                ),
            ),
            // Finished #2 -> SKIP
            HistoryWeek(
                weekStart = "2026-11-15",
                weekEnd = "2026-11-21",
                rankings = listOf(
                    HistoryRankingEntry("u2", "Kappa", "preset", "cat", weeklySteps = 60000, rank = 1),
                    HistoryRankingEntry("u1", "Cato", "preset", "shiba", weeklySteps = 45000, rank = 2),
                ),
            ),
            // Tied for #1 with 2 active walkers -> SHOULD award
            HistoryWeek(
                weekStart = "2026-11-08",
                weekEnd = "2026-11-14",
                rankings = listOf(
                    HistoryRankingEntry("u1", "Cato", "preset", "shiba", weeklySteps = 35000, rank = 1),
                    HistoryRankingEntry("u2", "Kappa", "preset", "cat", weeklySteps = 35000, rank = 1),
                ),
            ),
        )
        val newlyWon = GachaEngine.findNewlyWonWeeks(
            userId = "u1",
            completedWeeks = weeks,
            alreadyClaimed = setOf("2026-11-29"),
        )
        assertEquals(listOf("2026-12-06", "2026-11-08"), newlyWon)
    }

    @Test
    fun petHeartsDecayPokeWalkAndBoostMath() {
        // Starter pets default to 3.0 hearts; Gacha skins default to 0.0
        assertEquals(3.0, PetCareEngine.defaultHeartsFor("shiba"), 1e-6)
        assertEquals(0.0, PetCareEngine.defaultHeartsFor("push_unicorn"), 1e-6)

        // Decay above 3.0: 0.10 heart/day, floored at 3.0
        val t0 = 1_700_000_000_000L
        val fiveHeart = PetHeartState(hearts = 5.0, lastUpdatedMs = t0)
        assertEquals(4.5, fiveHeart.effectiveHearts(t0 + 5L * PetCareEngine.MS_PER_DAY), 1e-6)
        assertEquals(3.0, fiveHeart.effectiveHearts(t0 + 30L * PetCareEngine.MS_PER_DAY), 1e-6)

        // Stable at <= 3.0 (never decays below 3.0)
        val twoHeart = PetHeartState(hearts = 2.0, lastUpdatedMs = t0)
        assertEquals(2.0, twoHeart.effectiveHearts(t0 + 10L * PetCareEngine.MS_PER_DAY), 1e-6)

        // Poke adds +0.02 up to daily cap of +0.25
        var s = PetHeartState(hearts = 0.0, lastUpdatedMs = t0)
        repeat(20) {
            s = PetCareEngine.poke(s, t0, "2026-12-19").newState
        }
        assertEquals(0.25, s.hearts, 1e-3)

        // Walking adds +1.0 heart per 10,000 steps
        val afterWalk = PetCareEngine.applyWalkSteps(s, 15_000, t0)
        assertEquals(1.75, afterWalk.hearts, 1e-3)

        // Boost/penalty curve
        assertEquals(10, PetCareEngine.stepBoostPercent(5.0, SkinRarity.LEGEND))
        assertEquals(15, PetCareEngine.stepBoostPercent(5.0, SkinRarity.LEGEND, inCurrentBanner = true))
        assertEquals(7, PetCareEngine.stepBoostPercent(5.0, SkinRarity.EPIC))
        assertEquals(5, PetCareEngine.stepBoostPercent(5.0, SkinRarity.RARE))
        assertEquals(3, PetCareEngine.stepBoostPercent(5.0, SkinRarity.COMMON))
        assertEquals(0, PetCareEngine.stepBoostPercent(3.0, SkinRarity.LEGEND))
        assertEquals(0, PetCareEngine.stepBoostPercent(3.0, SkinRarity.COMMON))
        assertEquals(-10, PetCareEngine.stepBoostPercent(0.0, SkinRarity.COMMON))
        assertEquals(-3, PetCareEngine.stepBoostPercent(0.0, SkinRarity.LEGEND))
        assertEquals(12_000, PetCareEngine.applyBoostToSteps(10_000, 20))
        assertEquals(8_000, PetCareEngine.applyBoostToSteps(10_000, -20))
    }

    @Test
    fun foodForagingAndFeedingWorkCorrectly() {
        val t0 = 1_700_000_000_000L
        val season = BundledSkins.santaSeason202612
        // First run initializes lastForageCheckMs without drops
        val fresh = GachaUserState(lastForageCheckMs = 0L)
        val (inited, initDrops) = FoodForageEngine.rollForaging(season, fresh, t0, kotlin.random.Random(1))
        assertEquals(t0, inited.lastForageCheckMs)
        assertEquals(0, initDrops.size)

        // Over 72h with 8 starter 3.0-heart pets, foraging advances clock and finds snacks
        val (after72h, drops) = FoodForageEngine.rollForaging(
            season = season,
            state = inited,
            nowMs = t0 + 72L * FoodForageEngine.MS_PER_HOUR,
            random = kotlin.random.Random(42),
        )
        assertEquals(t0 + 72L * FoodForageEngine.MS_PER_HOUR, after72h.lastForageCheckMs)
        assertEquals(drops.size, after72h.foodInventory.values.sum())

        // Feeding a pet adds exact heartGain and decrements inventory
        val withFood = GachaUserState(
            foodInventory = mapOf("boba" to 2),
            petHearts = mapOf("push_unicorn" to PetHeartState(hearts = 1.0, lastUpdatedMs = t0)),
        )
        val fed = FoodForageEngine.feedPet("push_unicorn", "boba", withFood, t0)!!
        assertEquals(1.20, fed.first.petHearts["push_unicorn"]!!.hearts, 1e-6)
        assertEquals(1, fed.first.foodInventory["boba"])
    }

    @Test
    fun postcardUnusedMessengersAndFiveHeartSouvenir() {
        val profile = LocalProfile(
            userId = "u1",
            displayName = "Kappa",
            avatarType = "preset",
            avatarId = "shiba",
            avatarBase64 = null,
            customMessages = List(5) { "" },
            roomId = "WALKGROUP",
            setupComplete = true,
        )
        val gState = GachaUserState(unlockedSkinIds = setOf("push_unicorn", "santa_shiba"))
        val unused = PostcardCatalog.unusedMessengerSkinIds(profile, gState)
        assertEquals(false, "shiba" in unused)
        assertEquals(true, "push_unicorn" in unused)
        assertEquals(true, "cat" in unused)

        val souvenir = PostcardCatalog.buildFiveHeartSouvenir(
            skinId = "push_unicorn",
            petName = "Unicorn Cat",
            frame1Url = null,
            frame2Url = null,
            userId = "u1",
            displayName = "Kappa",
            language = AppLanguage.EN,
            nowMs = 1_700_000_000_000L,
        )
        assertEquals("souvenir_push_unicorn", souvenir.id)
        assertEquals(true, souvenir.isSouvenir)
        assertEquals("cozy_cafe", souvenir.premadeSceneId)
        assertEquals("pusheen", souvenir.frameThemeId)
    }

    @Test
    fun appUpdateRequiresHigherVersionCodeAndHttpsUrl() {
        val valid = AppUpdateInfo(
            versionCode = 12,
            versionName = "3.3",
            downloadUrl = "https://github.com/ChihChiu29/games2/releases/download/stepparty-v3.3/stepparty_v3.3.apk",
        )
        assertEquals(true, valid.isNewerThan(11))
        assertEquals(false, valid.isNewerThan(12))
        assertEquals(false, valid.isNewerThan(13))

        val insecure = valid.copy(downloadUrl = "http://example.com/app.apk")
        assertEquals(false, insecure.isNewerThan(1))
    }

    @Test
    fun githubReleasesParsingAndSemverComparison() {
        assertEquals(true, AppUpdater.compareVersionNames("3.10", "3.9") > 0)
        assertEquals(true, AppUpdater.compareVersionNames("4.0", "3.99") > 0)
        assertEquals(0, AppUpdater.compareVersionNames("v3.4", "3.4"))

        val sampleJson = """
            [
              {
                "tag_name": "stepparty-v3.6",
                "draft": true,
                "prerelease": false,
                "body": "Draft release",
                "assets": [{"name": "stepparty_v3.6.apk", "browser_download_url": "https://github.com/x/stepparty_v3.6.apk"}]
              },
              {
                "tag_name": "other-mod-v9.9",
                "draft": false,
                "prerelease": false,
                "body": "Not stepparty",
                "assets": [{"name": "other.apk", "browser_download_url": "https://github.com/x/other.apk"}]
              },
              {
                "tag_name": "stepparty-v3.5",
                "draft": false,
                "prerelease": false,
                "body": "New lunar skin!",
                "assets": [{"name": "stepparty_v3.5.apk", "browser_download_url": "https://github.com/ChihChiu29/games2/releases/download/stepparty-v3.5/stepparty_v3.5.apk"}]
              }
            ]
        """.trimIndent()

        val parsed = AppUpdater.parseLatestGithubReleaseJson(sampleJson)!!
        assertEquals("3.5", parsed.versionName)
        assertEquals("New lunar skin!", parsed.changelogEn)
        assertEquals(true, parsed.isNewerThan(13, "3.4"))
        assertEquals(false, parsed.isNewerThan(14, "3.5"))

        // Empty array and null body should be handled cleanly without literal "null"
        assertEquals(null, AppUpdater.parseLatestGithubReleaseJson("[]"))
        val nullBodyJson = """
            [{"tag_name":"stepparty-v3.6","draft":false,"prerelease":false,"body":null,
              "assets":[{"name":"stepparty_v3.6.apk","browser_download_url":"https://github.com/x/stepparty_v3.6.apk"}]}]
        """.trimIndent()
        val parsedNullBody = AppUpdater.parseLatestGithubReleaseJson(nullBodyJson)!!
        assertEquals("", parsedNullBody.changelogEn)

        // Once-per-day auto-check throttle
        val dayMs = AppUpdater.AUTO_CHECK_INTERVAL_MS
        assertEquals(true, AppUpdater.shouldAutoCheck(0L, 1_000L))
        assertEquals(false, AppUpdater.shouldAutoCheck(10_000L, 10_000L + dayMs - 1L))
        assertEquals(true, AppUpdater.shouldAutoCheck(10_000L, 10_000L + dayMs))
    }

    @Test
    fun incrementalWeeklyStepDeltaPreservesPastStepsOnPetSwitch() {
        val ws = "2026-12-20"

        // 1. Legacy player mid-week without rawWeeklySteps -> all existing steps treated as 1.0x, 0 delta
        val (legacyBase, legacyDelta) = PetCareEngine.computeWeeklyRawBaseline(
            existingWeekStart = ws,
            currentWeekStart = ws,
            existingWeeklySteps = 42_000,
            existingRawWeeklySteps = null,
            rawCurrentWeeklySteps = 50_000,
        )
        assertEquals(50_000, legacyBase)
        assertEquals(0, legacyDelta)

        // 2. Switching to a 0-heart (-20%) pet with 0 new steps NEVER changes existing weeklySteps
        val (switchBase, switchDelta) = PetCareEngine.computeWeeklyRawBaseline(
            existingWeekStart = ws,
            currentWeekStart = ws,
            existingWeeklySteps = 50_000,
            existingRawWeeklySteps = 50_000,
            rawCurrentWeeklySteps = 50_000,
        )
        assertEquals(50_000, switchBase)
        assertEquals(0, switchDelta)
        assertEquals(50_000, switchBase + PetCareEngine.applyBoostToSteps(switchDelta, -20))

        // 3. Walking +5,000 new steps with a +20% Legend multiplies ONLY the +5,000 delta -> 56,000
        val (walkBase, walkDelta) = PetCareEngine.computeWeeklyRawBaseline(
            existingWeekStart = ws,
            currentWeekStart = ws,
            existingWeeklySteps = 50_000,
            existingRawWeeklySteps = 50_000,
            rawCurrentWeeklySteps = 55_000,
        )
        assertEquals(50_000, walkBase)
        assertEquals(5_000, walkDelta)
        assertEquals(56_000, walkBase + PetCareEngine.applyBoostToSteps(walkDelta, +20))

        // 4. Fresh Sunday rollover starts from 0 and boosts the new week's raw steps
        val (newWeekBase, newWeekDelta) = PetCareEngine.computeWeeklyRawBaseline(
            existingWeekStart = "2026-12-13",
            currentWeekStart = ws,
            existingWeeklySteps = 56_000,
            existingRawWeeklySteps = 55_000,
            rawCurrentWeeklySteps = 1_000,
        )
        assertEquals(0, newWeekBase)
        assertEquals(1_000, newWeekDelta)
    }
}
