package com.stepparty.app.data

import kotlin.random.Random

/**
 * Pure business logic for the Shared Weekly Room Co-op Goal.
 * Every player in the room contributes their raw weekly walking steps toward a collective target.
 * Once reached for a given weekStart, every room member atomically claims +1 bonus Gacha pull
 * and 2 random Rare/Epic pet snacks once per week.
 */
object CoopGoalEngine {
    const val MIN_TARGET_STEPS = 100_000
    const val STEPS_PER_PLAYER = 50_000
    const val COOP_BONUS_TICKETS = 1
    const val COOP_BONUS_SNACKS = 2

    fun targetStepsForRoom(playerCount: Int): Int =
        maxOf(MIN_TARGET_STEPS, playerCount.coerceAtLeast(1) * STEPS_PER_PLAYER)

    fun totalRawSteps(players: List<RoomPlayer>): Int =
        players.sumOf { it.rawWeeklySteps.coerceAtLeast(0) }

    fun progressFraction(players: List<RoomPlayer>): Float {
        if (players.isEmpty()) return 0f
        val target = targetStepsForRoom(players.size)
        return (totalRawSteps(players).toFloat() / target.toFloat()).coerceIn(0f, 1f)
    }

    fun isGoalReached(players: List<RoomPlayer>): Boolean =
        players.isNotEmpty() && totalRawSteps(players) >= targetStepsForRoom(players.size)

    fun pickBonusSnacks(rng: Random = Random.Default): List<FoodItem> {
        val pool = FoodCatalog.all.filter {
            it.rarity == SkinRarity.RARE || it.rarity == SkinRarity.EPIC
        }.ifEmpty { FoodCatalog.all }
        if (pool.isEmpty()) return emptyList()
        return List(COOP_BONUS_SNACKS) { pool[rng.nextInt(pool.size)] }
    }
}
