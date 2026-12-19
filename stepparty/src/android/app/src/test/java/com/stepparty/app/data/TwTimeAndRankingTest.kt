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
        // Alphabetical order (case-insensitive): alice, Bob, Zoe
        assertEquals(listOf("alice", "Bob", "Zoe"), res.players.map { it.displayName })
        // Stale Bob auto-reset to 0; alice & Zoe tied at rank 1, Bob rank 3
        assertEquals(listOf(12000, 0, 12000), res.players.map { it.weeklySteps })
        assertEquals(listOf(1, 3, 1), res.players.map { it.rank })
        assertEquals(listOf("Go!", "Yay"), res.players[2].customMessages)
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
            stepsPerDraw = 10_000,
            pityThreshold = 3,
            skins = listOf(
                GachaSkin("s1", "S1", "S1", SkinRarity.COMMON, 100),
                GachaSkin("s2", "S2", "S2", SkinRarity.LEGEND, 1),
            ),
        )
        val initial = GachaUserState(lifetimeSteps = 35_400, spentTickets = 1, starDust = 2, unlockedSkinIds = setOf("s1"))
        assertEquals(3, initial.earnedTickets(10_000))
        assertEquals(2, initial.availableTickets(10_000))
        assertEquals(5_400, initial.stepsIntoCurrentTicket(10_000))

        // At starDust = 3 (pityThreshold), next roll MUST guarantee unowned "s2" and reset dust to 0
        val pityState = initial.copy(starDust = 3)
        val roll = GachaEngine.roll(season, pityState, kotlin.random.Random(42))
        assertEquals("s2", roll.skin.id)
        assertEquals(true, roll.isNew)
        assertEquals(true, roll.guaranteedByPity)
        assertEquals(0, roll.newState.starDust)
        assertEquals(2, roll.newState.spentTickets)
        assertEquals(setOf("s1", "s2"), roll.newState.unlockedSkinIds)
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
}
