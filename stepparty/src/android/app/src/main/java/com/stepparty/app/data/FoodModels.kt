package com.stepparty.app.data

import com.stepparty.app.ui.theme.AppLanguage
import kotlin.random.Random

data class FoodItem(
    val id: String,
    val emoji: String,
    val nameEn: String,
    val nameZh: String,
    val rarity: SkinRarity,
    val heartGain: Double,
    val dropWeight: Int,
    val nameKo: String = "",
) {
    fun localizedName(language: AppLanguage): String = when (language) {
        AppLanguage.ZH -> nameZh
        AppLanguage.KO -> nameKo.ifBlank { nameEn }
        AppLanguage.EN -> nameEn
    }
}

data class ForagedFoodDrop(
    val petId: String,
    val food: FoodItem,
)

object FoodCatalog {
    val all: List<FoodItem> = listOf(
        // Common (+0.10 heart)
        FoodItem("cookie", "🍪", "Milk Cookie", "牛奶餅乾", SkinRarity.COMMON, 0.10, 12, "우유 쿠키"),
        FoodItem("berry", "🍓", "Fresh Berry", "新鮮草莓", SkinRarity.COMMON, 0.10, 12, "신선한 딸기"),
        FoodItem("onigiri", "🍙", "Onigiri", "三角飯糰", SkinRarity.COMMON, 0.10, 12, "삼각김밥"),
        FoodItem("donut", "🍩", "Pink Donut", "粉紅甜甜圈", SkinRarity.COMMON, 0.10, 12, "핑크 도넛"),
        FoodItem("croissant", "🥐", "Croissant", "奶油可頌", SkinRarity.COMMON, 0.10, 10, "버터 크루아상"),
        FoodItem("banana", "🍌", "Sweet Banana", "香甜香蕉", SkinRarity.COMMON, 0.10, 10, "달콤 바나나"),
        // Rare (+0.20 heart)
        FoodItem("boba", "🧋", "Boba Tea", "珍珠奶茶", SkinRarity.RARE, 0.20, 7, "버블티"),
        FoodItem("ramen", "🍜", "Cozy Ramen", "暖心拉麵", SkinRarity.RARE, 0.20, 7, "따뜻한 라멘"),
        FoodItem("pizza", "🍕", "Cheesy Pizza", "起司披薩", SkinRarity.RARE, 0.20, 7, "치즈 피자"),
        FoodItem("dango", "🍡", "Sweet Dango", "三色糰子", SkinRarity.RARE, 0.20, 7, "삼색 경단"),
        FoodItem("cupcake", "🧁", "Cupcake", "杯子蛋糕", SkinRarity.RARE, 0.20, 6, "컵케이크"),
        // Epic (+0.40 heart)
        FoodItem("cake", "🍰", "Shortcake", "草莓蛋糕", SkinRarity.EPIC, 0.40, 4, "딸기 케이크"),
        FoodItem("bento", "🍱", "Bento Feast", "豪華便當", SkinRarity.EPIC, 0.40, 4, "특선 도시락"),
        FoodItem("sushi", "🍣", "Salmon Sushi", "鮭魚壽司", SkinRarity.EPIC, 0.40, 4, "연어 초밥"),
        // Legend (+0.80 heart)
        FoodItem("parfait", "🍨", "Gold Parfait", "黃金聖代", SkinRarity.LEGEND, 0.80, 2, "골드 파르페"),
        FoodItem("macaron", "🌟", "Star Macaron", "星光馬卡龍", SkinRarity.LEGEND, 0.80, 2, "별빛 마카롱"),
    )

    private val byIdMap: Map<String, FoodItem> = all.associateBy { it.id }

    fun byId(id: String, extraCatalog: List<FoodItem> = emptyList()): FoodItem? =
        extraCatalog.firstOrNull { it.id == id } ?: byIdMap[id]

    fun pickRandomFood(random: Random = Random.Default, catalog: List<FoodItem> = all): FoodItem {
        val list = catalog.ifEmpty { all }
        val total = list.sumOf { it.dropWeight.coerceAtLeast(1) }
        var pick = random.nextInt(total)
        for (item in list) {
            val w = item.dropWeight.coerceAtLeast(1)
            if (pick < w) return item
            pick -= w
        }
        return list.first()
    }
}

object FoodForageEngine {
    const val MS_PER_HOUR = 3_600_000L
    const val MAX_CATCHUP_HOURS = 72L
    /** Every 2,000 raw steps walked grants +1 bonus foraging hour across eligible (>=3♥) pets. */
    const val STEPS_PER_BONUS_FORAGE_HOUR = 2_000
    const val MAX_STEP_BONUS_HOURS_PER_SYNC = 24

    /**
     * Per-hour probability that an eligible (>= 3.0 heart) pet finds a snack:
     * - Common: 0.006/hr (~1.0 snack/week over 168h)
     * - Rare:   0.009/hr (~1.5 snacks/week)
     * - Epic:   0.013/hr (~2.2 snacks/week)
     * - Legend: 0.018/hr (~3.0 snacks/week)
     */
    fun hourlyChanceFor(rarity: SkinRarity): Double = when (rarity) {
        SkinRarity.COMMON -> 0.006
        SkinRarity.RARE -> 0.009
        SkinRarity.EPIC -> 0.013
        SkinRarity.LEGEND -> 0.018
    }

    /**
     * Rolls elapsed whole hours since [state.lastForageCheckMs] across all owned pets
     * (starter 8 + unlocked Gacha skins) that have >= 3.0 effective hearts.
     */
    fun rollForaging(
        season: GachaSeason,
        state: GachaUserState,
        nowMs: Long,
        random: Random = Random.Default,
    ): Pair<GachaUserState, List<ForagedFoodDrop>> {
        if (state.lastForageCheckMs <= 0L) {
            return state.copy(lastForageCheckMs = nowMs) to emptyList()
        }
        val elapsedHours = ((nowMs - state.lastForageCheckMs) / MS_PER_HOUR).coerceAtMost(MAX_CATCHUP_HOURS)
        if (elapsedHours <= 0L) return state to emptyList()

        val ownedPetIds = linkedSetOf<String>()
        PresetAvatars.all.forEach { ownedPetIds.add(it.id) }
        ownedPetIds.addAll(state.unlockedSkinIds)

        val drops = mutableListOf<ForagedFoodDrop>()
        for (petId in ownedPetIds) {
            val h = PetCareEngine.stateFor(petId, state.petHearts, nowMs).effectiveHearts(nowMs)
            if (h < PetCareEngine.STABLE_HEARTS - 1e-6) continue
            val rarity = PetCareEngine.rarityForSkin(petId, season, state)
            val chance = hourlyChanceFor(rarity)
            repeat(elapsedHours.toInt()) {
                if (random.nextDouble() < chance) {
                    drops.add(ForagedFoodDrop(petId = petId, food = FoodCatalog.pickRandomFood(random, season.foods)))
                }
            }
        }

        // Advance lastForageCheckMs by exact rolled whole hours (or clamp to nowMs if capped at 72h)
        val advancedMs = if ((nowMs - state.lastForageCheckMs) / MS_PER_HOUR > MAX_CATCHUP_HOURS) {
            nowMs
        } else {
            state.lastForageCheckMs + elapsedHours * MS_PER_HOUR
        }

        val updatedInv = state.foodInventory.toMutableMap()
        drops.forEach { d ->
            updatedInv[d.food.id] = (updatedInv[d.food.id] ?: 0) + 1
        }
        val updatedState = state.copy(
            foodInventory = updatedInv,
            lastForageCheckMs = advancedMs,
        )
        return updatedState to drops
    }

    /**
     * Walking accelerates foraging: every [STEPS_PER_BONUS_FORAGE_HOUR] (2,000) raw steps
     * grants +1 bonus foraging hour of rolls across all eligible (>= 3.0♥) pets.
     */
    fun rollStepBonusForaging(
        rawStepsDelta: Int,
        season: GachaSeason,
        state: GachaUserState,
        nowMs: Long,
        random: Random = Random.Default,
    ): Pair<GachaUserState, List<ForagedFoodDrop>> {
        if (rawStepsDelta <= 0) return state to emptyList()
        val total = state.forageStepRemainder.coerceAtLeast(0) + rawStepsDelta
        val bonusHours = (total / STEPS_PER_BONUS_FORAGE_HOUR).coerceAtMost(MAX_STEP_BONUS_HOURS_PER_SYNC)
        val remainder = total % STEPS_PER_BONUS_FORAGE_HOUR
        if (bonusHours <= 0) {
            return state.copy(forageStepRemainder = remainder) to emptyList()
        }

        val ownedPetIds = linkedSetOf<String>()
        PresetAvatars.all.forEach { ownedPetIds.add(it.id) }
        ownedPetIds.addAll(state.unlockedSkinIds)

        val drops = mutableListOf<ForagedFoodDrop>()
        for (petId in ownedPetIds) {
            val h = PetCareEngine.stateFor(petId, state.petHearts, nowMs).effectiveHearts(nowMs)
            if (h < PetCareEngine.STABLE_HEARTS - 1e-6) continue
            val rarity = PetCareEngine.rarityForSkin(petId, season, state)
            val chance = hourlyChanceFor(rarity)
            repeat(bonusHours) {
                if (random.nextDouble() < chance) {
                    drops.add(ForagedFoodDrop(petId = petId, food = FoodCatalog.pickRandomFood(random, season.foods)))
                }
            }
        }

        val updatedInv = state.foodInventory.toMutableMap()
        drops.forEach { d ->
            updatedInv[d.food.id] = (updatedInv[d.food.id] ?: 0) + 1
        }
        return state.copy(
            foodInventory = updatedInv,
            forageStepRemainder = remainder,
        ) to drops
    }

    /** Consumes 1 [foodId] from inventory and adds its heartGain to [skinId]. */
    fun feedPet(
        skinId: String,
        foodId: String,
        state: GachaUserState,
        nowMs: Long,
        seasonFoods: List<FoodItem> = FoodCatalog.all,
    ): Pair<GachaUserState, FoodItem>? {
        val food = FoodCatalog.byId(foodId, seasonFoods) ?: return null
        val count = state.foodInventory[foodId] ?: 0
        if (count <= 0) return null

        val curPet = PetCareEngine.stateFor(skinId, state.petHearts, nowMs)
        val base = curPet.effectiveHearts(nowMs)
        if (base >= PetCareEngine.MAX_HEARTS - 1e-6) return null

        val nextHearts = (base + food.heartGain).coerceAtMost(PetCareEngine.MAX_HEARTS)
        val nextPet = curPet.copy(hearts = nextHearts, lastUpdatedMs = nowMs)
        val nextInv = state.foodInventory.toMutableMap()
        if (count <= 1) nextInv.remove(foodId) else nextInv[foodId] = count - 1

        val nextState = state.copy(
            petHearts = state.petHearts + (skinId to nextPet),
            foodInventory = nextInv,
        )
        return nextState to food
    }
}
