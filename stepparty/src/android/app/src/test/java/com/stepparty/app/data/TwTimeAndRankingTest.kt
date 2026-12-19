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
}
