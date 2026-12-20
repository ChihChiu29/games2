package com.stepparty.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

class CoopGoalEngineTest {
    private fun player(id: String, rawSteps: Int) = RoomPlayer(
        userId = id,
        displayName = id,
        avatarType = "preset",
        avatarId = "shiba",
        avatarBase64 = null,
        customMessages = emptyList(),
        weeklySteps = rawSteps,
        rawWeeklySteps = rawSteps,
        todaySteps = 0,
        rank = 1,
        totalPlayers = 1,
    )

    @Test
    fun targetStepsScalesWithRoomSizeWithMinimum() {
        assertEquals(100_000, CoopGoalEngine.targetStepsForRoom(0))
        assertEquals(100_000, CoopGoalEngine.targetStepsForRoom(1))
        assertEquals(100_000, CoopGoalEngine.targetStepsForRoom(2))
        assertEquals(150_000, CoopGoalEngine.targetStepsForRoom(3))
        assertEquals(250_000, CoopGoalEngine.targetStepsForRoom(5))
    }

    @Test
    fun goalReachedAndProgressUseRawSteps() {
        val threePlayersUnder = listOf(
            player("a", 50_000),
            player("b", 50_000),
            player("c", 49_999),
        )
        assertFalse(CoopGoalEngine.isGoalReached(threePlayersUnder))
        assertTrue(CoopGoalEngine.progressFraction(threePlayersUnder) < 1f)

        val threePlayersExact = listOf(
            player("a", 60_000),
            player("b", 50_000),
            player("c", 40_000),
        )
        assertTrue(CoopGoalEngine.isGoalReached(threePlayersExact))
        assertEquals(1f, CoopGoalEngine.progressFraction(threePlayersExact), 0.0001f)
    }

    @Test
    fun pickBonusSnacksReturnsTwoRareOrEpicItems() {
        val snacks = CoopGoalEngine.pickBonusSnacks(Random(42))
        assertEquals(CoopGoalEngine.COOP_BONUS_SNACKS, snacks.size)
        assertTrue(snacks.all { it.rarity == SkinRarity.RARE || it.rarity == SkinRarity.EPIC })
    }
}
