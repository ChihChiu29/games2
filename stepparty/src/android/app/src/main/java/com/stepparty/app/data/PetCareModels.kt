package com.stepparty.app.data

import kotlin.math.roundToInt

/**
 * Per-pet affection state (0.0 .. 5.0 hearts).
 * - Starter 8 pets begin at 3.0 hearts (stable, 0% boost/penalty).
 * - Newly pulled Gacha pets begin at 0.0 hearts.
 * - Hearts <= 3.0 never decay; hearts > 3.0 decay by 0.10 heart/day (floored at 3.0).
 */
data class PetHeartState(
    val hearts: Double,
    val lastUpdatedMs: Long = 0L,
    val pokedTodayDate: String = "",
    val pokedTodayGain: Double = 0.0,
) {
    /** Returns current hearts after applying smooth 0.10/day decay above 3.0. */
    fun effectiveHearts(nowMs: Long = System.currentTimeMillis()): Double {
        val clamped = hearts.coerceIn(0.0, PetCareEngine.MAX_HEARTS)
        if (clamped <= PetCareEngine.STABLE_HEARTS || lastUpdatedMs <= 0L) return clamped
        val elapsedMs = (nowMs - lastUpdatedMs).coerceAtLeast(0L)
        val elapsedDays = elapsedMs.toDouble() / PetCareEngine.MS_PER_DAY.toDouble()
        return (clamped - elapsedDays * PetCareEngine.DECAY_PER_DAY)
            .coerceAtLeast(PetCareEngine.STABLE_HEARTS)
    }
}

data class PokeResult(
    val newState: PetHeartState,
    val gainedHearts: Double,
    val hitDailyCap: Boolean,
)

object PetCareEngine {
    const val MAX_HEARTS = 5.0
    const val STABLE_HEARTS = 3.0
    const val DECAY_PER_DAY = 0.10
    const val POKE_GAIN = 0.02
    const val POKE_DAILY_CAP = 0.25
    const val STEPS_PER_HEART = 10_000.0
    const val MS_PER_DAY = 86_400_000L
    const val CURRENT_BANNER_BONUS_PERCENT = 5
    const val MAX_WALK_SQUAD_SIZE = 3
    const val LEAD_PET_BOOST_MULTIPLIER = 1.5

    /** Leading pet (slot 0) receives a 1.5x multiplier on positive boost (penalties stay 1.0x). */
    fun applyLeadMultiplier(boostPercent: Int): Int =
        if (boostPercent > 0) (boostPercent * LEAD_PET_BOOST_MULTIPLIER).roundToInt() else boostPercent

    fun isInCurrentBanner(skinId: String, season: GachaSeason): Boolean =
        season.skins.any { it.id == skinId }

    private val starterIds: Set<String> by lazy { PresetAvatars.all.map { it.id }.toSet() }

    fun isStarterSkin(skinId: String): Boolean = skinId in starterIds

    fun defaultHeartsFor(skinId: String): Double =
        if (isStarterSkin(skinId)) STABLE_HEARTS else 0.0

    fun stateFor(
        skinId: String,
        petHearts: Map<String, PetHeartState>,
        nowMs: Long = System.currentTimeMillis(),
    ): PetHeartState {
        return petHearts[skinId] ?: PetHeartState(
            hearts = defaultHeartsFor(skinId),
            lastUpdatedMs = nowMs,
        )
    }

    fun poke(
        current: PetHeartState,
        nowMs: Long,
        todayTw: String,
    ): PokeResult {
        val base = current.effectiveHearts(nowMs)
        val priorTodayGain = if (current.pokedTodayDate == todayTw) current.pokedTodayGain.coerceAtLeast(0.0) else 0.0
        val remainingCap = (POKE_DAILY_CAP - priorTodayGain).coerceAtLeast(0.0)
        val rawGain = minOf(POKE_GAIN, remainingCap, (MAX_HEARTS - base).coerceAtLeast(0.0))
        val gain = (rawGain * 1000.0).roundToInt() / 1000.0
        val nextHearts = (base + gain).coerceIn(0.0, MAX_HEARTS)
        val nextTodayGain = ((priorTodayGain + gain) * 1000.0).roundToInt() / 1000.0
        val nextState = PetHeartState(
            hearts = nextHearts,
            lastUpdatedMs = nowMs,
            pokedTodayDate = todayTw,
            pokedTodayGain = nextTodayGain,
        )
        return PokeResult(
            newState = nextState,
            gainedHearts = gain,
            hitDailyCap = remainingCap <= 1e-6 && base < MAX_HEARTS - 1e-6,
        )
    }

    /** Adds +1.0 heart per 10,000 steps walked with the equipped pet. */
    fun applyWalkSteps(
        current: PetHeartState,
        deltaSteps: Int,
        nowMs: Long,
    ): PetHeartState {
        val base = current.effectiveHearts(nowMs)
        if (deltaSteps <= 0) {
            return current.copy(hearts = base, lastUpdatedMs = nowMs)
        }
        val gain = deltaSteps.toDouble() / STEPS_PER_HEART
        val nextHearts = (base + gain).coerceIn(0.0, MAX_HEARTS)
        return current.copy(
            hearts = nextHearts,
            lastUpdatedMs = nowMs,
        )
    }

    /**
     * Per-pet Party Race weekly step boost/penalty (rebalanced for up to 3 walking pets, max +45%):
     * - hearts == 3.0 -> 0% for all rarities
     * - hearts > 3.0 -> scales up to Legend +10%, Epic +7%, Rare +5%, Common +3% at 5.0 hearts
     * - hearts < 3.0 -> scales down to Common -10%, Rare -7%, Epic -5%, Legend -3% at 0.0 hearts
     * - Current banner featured pets receive an extra +5% bonus on top (5♥ Featured Legend = +15%, 3x = +45% max!)
     */
    fun stepBoostPercent(hearts: Double, rarity: SkinRarity, inCurrentBanner: Boolean = false): Int {
        val h = hearts.coerceIn(0.0, MAX_HEARTS)
        val base = when {
            h > STABLE_HEARTS + 1e-6 -> {
                val frac = (h - STABLE_HEARTS) / (MAX_HEARTS - STABLE_HEARTS)
                val maxBoost = when (rarity) {
                    SkinRarity.LEGEND -> 10.0
                    SkinRarity.EPIC -> 7.0
                    SkinRarity.RARE -> 5.0
                    SkinRarity.COMMON -> 3.0
                }
                (frac * maxBoost).roundToInt()
            }
            h < STABLE_HEARTS - 1e-6 -> {
                val frac = (STABLE_HEARTS - h) / STABLE_HEARTS
                val maxPenalty = when (rarity) {
                    SkinRarity.COMMON -> 10.0
                    SkinRarity.RARE -> 7.0
                    SkinRarity.EPIC -> 5.0
                    SkinRarity.LEGEND -> 3.0
                }
                -(frac * maxPenalty).roundToInt()
            }
            else -> 0
        }
        return base + if (inCurrentBanner) CURRENT_BANNER_BONUS_PERCENT else 0
    }

    fun applyBoostToSteps(rawSteps: Int, boostPercent: Int): Int {
        if (rawSteps <= 0 || boostPercent == 0) return rawSteps.coerceAtLeast(0)
        return (rawSteps * (1.0 + boostPercent / 100.0)).roundToInt().coerceAtLeast(0)
    }

    /**
     * Computes the `(baseBoostedWeeklySteps, rawDelta)` pair for incremental weekly step updates
     * so switching pets NEVER alters previously earned steps:
     * - New week (`existingWeekStart != currentWeekStart`): starts fresh from `(0, rawCurrent)`.
     * - Same week WITHOUT `existingRawWeeklySteps` (legacy pre-v3.38 player): treats all existing
     *   steps as 1.0x baseline `(rawCurrent, 0)` so multipliers only apply to future step updates.
     * - Same week WITH `existingRawWeeklySteps`: keeps `existingWeeklySteps` untouched and only
     *   multiplies the new positive delta `(rawCurrent - existingRawWeeklySteps).coerceAtLeast(0)`.
     */
    fun computeWeeklyRawBaseline(
        existingWeekStart: String?,
        currentWeekStart: String,
        existingWeeklySteps: Int,
        existingRawWeeklySteps: Int?,
        rawCurrentWeeklySteps: Int,
    ): Pair<Int, Int> {
        val safeRaw = rawCurrentWeeklySteps.coerceAtLeast(0)
        if (existingWeekStart != currentWeekStart) {
            return 0 to safeRaw
        }
        if (existingRawWeeklySteps == null) {
            return safeRaw to 0
        }
        val safePrevRaw = existingRawWeeklySteps.coerceAtLeast(0)
        val delta = (safeRaw - safePrevRaw).coerceAtLeast(0)
        return existingWeeklySteps.coerceAtLeast(0) to delta
    }

    fun rarityForSkin(skinId: String, season: GachaSeason, state: GachaUserState): SkinRarity {
        season.skins.firstOrNull { it.id == skinId }?.let { return it.rarity }
        state.unlockedSkinsMeta[skinId]?.let { return it.rarity }
        BundledSkins.byId(skinId)?.let { return it.rarity }
        return SkinRarity.COMMON
    }
}

object WalkStreakEngine {
    const val DAILY_STREAK_TARGET = 5_000

    /**
     * Counts consecutive days with >= [DAILY_STREAK_TARGET] raw steps ending at [today]
     * (or yesterday if today hasn't reached the target yet, so active streaks stay alive during the day).
     */
    fun computeCurrentStreak(dailySteps: Map<String, Int>, today: java.time.LocalDate): Int {
        val todaySteps = dailySteps[today.toString()] ?: 0
        var cursor = if (todaySteps >= DAILY_STREAK_TARGET) today else today.minusDays(1)
        var streak = 0
        while (streak < 730) {
            val s = dailySteps[cursor.toString()] ?: 0
            if (s < DAILY_STREAK_TARGET) break
            streak++
            cursor = cursor.minusDays(1)
        }
        return streak
    }
}
