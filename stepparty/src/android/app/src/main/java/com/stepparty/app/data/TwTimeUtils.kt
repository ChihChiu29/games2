package com.stepparty.app.data

import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime

/**
 * Taiwan (Asia/Taipei, UTC+8) weekly reset & 2-year retention helpers.
 * Weeks run Sunday 00:00:00 .. Saturday 23:59:59 Asia/Taipei.
 */
object TwTimeUtils {
    val TW_ZONE: ZoneId = ZoneId.of("Asia/Taipei")
    const val RETENTION_DAYS: Int = 730 // 2 years

    fun nowTw(): ZonedDateTime = ZonedDateTime.now(TW_ZONE)

    fun todayTw(now: ZonedDateTime = nowTw()): LocalDate = now.withZoneSameInstant(TW_ZONE).toLocalDate()

    /** Returns the Sunday (inclusive) starting the week containing [d]. */
    fun weekStartSunday(d: LocalDate): LocalDate {
        // DayOfWeek.value: Monday=1 .. Saturday=6, Sunday=7 -> % 7 gives Sunday=0, Monday=1 .. Saturday=6
        val daysSinceSunday = (d.dayOfWeek.value % 7).toLong()
        return d.minusDays(daysSinceSunday)
    }

    /** Returns the Saturday (inclusive) ending the week starting on [weekStart]. */
    fun weekEndSaturday(weekStart: LocalDate): LocalDate = weekStart.plusDays(6)

    /** Returns the next Sunday 00:00:00 Asia/Taipei epoch milliseconds strictly after [now]. */
    fun nextResetEpochMs(now: ZonedDateTime = nowTw()): Long {
        val twNow = now.withZoneSameInstant(TW_ZONE)
        val nextSunday = weekStartSunday(twNow.toLocalDate()).plusDays(7)
        return nextSunday.atStartOfDay(TW_ZONE).toInstant().toEpochMilli()
    }

    /** Returns the oldest date (inclusive) kept in the 730-day retention window. */
    fun retentionCutoffDate(today: LocalDate = todayTw()): LocalDate =
        today.minusDays((RETENTION_DAYS - 1).toLong())
}

/**
 * Pure ranking and sorting logic (unit-tested on JVM).
 */
object RoomRankingUtils {
    data class RawRoomMember(
        val userId: String,
        val displayName: String,
        val avatarType: String,
        val avatarId: String,
        val avatarBase64: String?,
        val avatarFrame1Url: String? = null,
        val avatarFrame2Url: String? = null,
        val customMessages: List<String>,
        val weekStart: String,
        val weeklySteps: Int,
        val rawWeeklySteps: Int = weeklySteps,
        val todayDate: String,
        val todaySteps: Int,
        val petBoostPercent: Int = 0,
        val walkStreak: Int = 0,
        val showoffPostcards: List<Postcard> = emptyList(),
        val companionPets: List<WalkingCompanion> = emptyList(),
    )

    /** Standard competition ranking (1, 1, 3) by steps descending. */
    fun computeCompetitionRanks(stepsByUser: Map<String, Int>): Map<String, Int> {
        val sorted = stepsByUser.entries.sortedByDescending { it.value }
        val ranks = mutableMapOf<String, Int>()
        var prevSteps: Int? = null
        var currentRank = 0
        sorted.forEachIndexed { idx, (uid, steps) ->
            if (prevSteps == null || steps < prevSteps!!) {
                currentRank = idx + 1
                prevSteps = steps
            }
            ranks[uid] = currentRank
        }
        return ranks
    }

    /**
     * Builds the Play Mode response for [roomId]:
     * - Automatically resets stale members from previous weeks to 0 steps at Sunday 00:00 TW.
     * - Computes competition ranks by weeklySteps descending.
     * - Sorts players by competition rank ascending (alphabetical tie-breaker).
     */
    fun buildRoomCurrent(
        roomId: String,
        members: List<RawRoomMember>,
        now: ZonedDateTime = TwTimeUtils.nowTw(),
    ): RoomCurrentResponse {
        val twNow = now.withZoneSameInstant(TwTimeUtils.TW_ZONE)
        val today = twNow.toLocalDate()
        val ws = TwTimeUtils.weekStartSunday(today)
        val we = TwTimeUtils.weekEndSaturday(ws)
        val wsStr = ws.toString()
        val todayStr = today.toString()

        val effectiveWeekly = members.associate { m ->
            m.userId to if (m.weekStart == wsStr) m.weeklySteps.coerceAtLeast(0) else 0
        }
        val ranks = computeCompetitionRanks(effectiveWeekly)
        val total = members.size

        val players = members.map { m ->
            val wSteps = effectiveWeekly[m.userId] ?: 0
            val rSteps = if (m.weekStart == wsStr) m.rawWeeklySteps.coerceAtLeast(0) else 0
            val tSteps = if (m.todayDate == todayStr) m.todaySteps.coerceAtLeast(0) else 0
            RoomPlayer(
                userId = m.userId,
                displayName = m.displayName,
                avatarType = m.avatarType,
                avatarId = m.avatarId,
                avatarBase64 = m.avatarBase64,
                avatarFrame1Url = m.avatarFrame1Url,
                avatarFrame2Url = m.avatarFrame2Url,
                customMessages = m.customMessages.map { it.trim() }.filter { it.isNotEmpty() }.take(5),
                weeklySteps = wSteps,
                rawWeeklySteps = rSteps,
                todaySteps = tSteps,
                rank = ranks[m.userId] ?: total.coerceAtLeast(1),
                totalPlayers = total,
                petBoostPercent = if (m.weekStart == wsStr) m.petBoostPercent else 0,
                walkStreak = m.walkStreak.coerceAtLeast(0),
                showoffPostcards = m.showoffPostcards,
                companionPets = m.companionPets,
            )
        }.sortedWith(
            compareBy<RoomPlayer> { it.rank }
                .thenBy { it.displayName.lowercase() }
                .thenBy { it.userId },
        )

        return RoomCurrentResponse(
            roomId = roomId,
            weekStart = wsStr,
            weekEnd = we.toString(),
            nextResetEpochMs = TwTimeUtils.nextResetEpochMs(twNow),
            players = players,
        )
    }
}
