package com.stepparty.app.data

import androidx.annotation.DrawableRes
import com.stepparty.app.R
import com.stepparty.app.ui.theme.AppLanguage
import kotlin.random.Random

enum class SkinRarity(val key: String, val stars: String) {
    COMMON("common", ""),
    RARE("rare", "★"),
    EPIC("epic", "★★"),
    LEGEND("legend", "★★★");

    companion object {
        fun fromKey(raw: String?): SkinRarity =
            entries.firstOrNull { it.key.equals(raw, ignoreCase = true) } ?: COMMON
    }
}

data class GachaSkin(
    val id: String,
    val nameEn: String,
    val nameZh: String,
    val rarity: SkinRarity,
    val weight: Int,
    @DrawableRes val frame1Res: Int? = null,
    @DrawableRes val frame2Res: Int? = null,
    val frame1Url: String? = null,
    val frame2Url: String? = null,
    val souvenirPostcardUrl: String? = null,
    val seasonId: String = "2026-12",
    val nameKo: String = "",
) {
    fun localizedName(language: AppLanguage): String = when (language) {
        AppLanguage.ZH -> nameZh
        AppLanguage.KO -> nameKo.ifBlank { nameEn }
        AppLanguage.EN -> nameEn
    }

    fun displayNameWithRarity(language: AppLanguage): String {
        val base = localizedName(language)
        return if (rarity.stars.isEmpty()) base else "$base ${rarity.stars}"
    }
}

data class GachaSeason(
    val seasonId: String,
    val themeIcon: String,
    val titleEn: String,
    val titleZh: String,
    val stepsPerDraw: Int = 20_000,
    val pityThreshold: Int = 3,
    val skins: List<GachaSkin>,
    val foods: List<FoodItem> = FoodCatalog.all,
    val titleKo: String = "",
) {
    fun localizedTitle(language: AppLanguage): String = when (language) {
        AppLanguage.ZH -> titleZh
        AppLanguage.KO -> titleKo.ifBlank { titleEn }
        AppLanguage.EN -> titleEn
    }
}

data class GachaUserState(
    val lifetimeSteps: Int = 0,
    val spentSteps: Int = 0,
    val bonusTickets: Int = 0,
    val starDust: Int = 0,
    val unlockedSkinIds: Set<String> = emptySet(),
    val unlockedSkinsMeta: Map<String, GachaSkin> = emptyMap(),
    val claimedWinWeeks: Set<String> = emptySet(),
    val claimedCoopWeeks: Set<String> = emptySet(),
    val stepsPerDrawOverride: Int? = null,
    val petHearts: Map<String, PetHeartState> = emptyMap(),
    val lastWalkHeartSteps: Int = -1,
    val foodInventory: Map<String, Int> = emptyMap(),
    val lastForageCheckMs: Long = 0L,
    val forageStepRemainder: Int = 0,
    val souvenirClaimedSkinIds: Set<String> = emptySet(),
    val showoffPostcardIds: List<String> = emptyList(),
    val loadedFromServer: Boolean = false,
) {
    /** Steps remaining to spend on Gacha pulls (steps is the only currency). */
    val remainingSteps: Int
        get() = (lifetimeSteps.coerceAtLeast(0) - spentSteps.coerceAtLeast(0)).coerceAtLeast(0)

    fun effectiveStepsPerDraw(seasonStepsPerDraw: Int = 20_000): Int =
        (stepsPerDrawOverride ?: seasonStepsPerDraw).coerceAtLeast(1)

    fun availableTickets(seasonStepsPerDraw: Int = 20_000): Int =
        (remainingSteps / effectiveStepsPerDraw(seasonStepsPerDraw)) + bonusTickets.coerceAtLeast(0)

    fun stepsIntoCurrentTicket(seasonStepsPerDraw: Int = 20_000): Int =
        remainingSteps % effectiveStepsPerDraw(seasonStepsPerDraw)
}

data class GachaRollResult(
    val skin: GachaSkin,
    val isNew: Boolean,
    val guaranteedByPity: Boolean,
    val newState: GachaUserState,
)

/**
 * Bundled drawables registry (both starter 8 + December 2026 Santa 8) and fallback season.
 */
object BundledSkins {
    private val santaDrawables: Map<String, Pair<Int, Int>> = mapOf(
        "santa_shiba" to (R.drawable.ic_char_santa_shiba_1 to R.drawable.ic_char_santa_shiba_2),
        "santa_bunny" to (R.drawable.ic_char_santa_bunny_1 to R.drawable.ic_char_santa_bunny_2),
        "santa_cat" to (R.drawable.ic_char_santa_cat_1 to R.drawable.ic_char_santa_cat_2),
        "santa_panda" to (R.drawable.ic_char_santa_panda_1 to R.drawable.ic_char_santa_panda_2),
        "santa_duck" to (R.drawable.ic_char_santa_duck_1 to R.drawable.ic_char_santa_duck_2),
        "santa_frog" to (R.drawable.ic_char_santa_frog_1 to R.drawable.ic_char_santa_frog_2),
        "santa_bear" to (R.drawable.ic_char_santa_bear_1 to R.drawable.ic_char_santa_bear_2),
        "santa_penguin" to (R.drawable.ic_char_santa_penguin_1 to R.drawable.ic_char_santa_penguin_2),
        "chii_mochi" to (R.drawable.ic_char_chii_mochi_1 to R.drawable.ic_char_chii_mochi_2),
        "chii_bluecat" to (R.drawable.ic_char_chii_bluecat_1 to R.drawable.ic_char_chii_bluecat_2),
        "chii_usagi" to (R.drawable.ic_char_chii_usagi_1 to R.drawable.ic_char_chii_usagi_2),
        "chii_momonga" to (R.drawable.ic_char_chii_momonga_1 to R.drawable.ic_char_chii_momonga_2),
        "chii_otter" to (R.drawable.ic_char_chii_otter_1 to R.drawable.ic_char_chii_otter_2),
        "chii_chestnut" to (R.drawable.ic_char_chii_chestnut_1 to R.drawable.ic_char_chii_chestnut_2),
        "chii_shisa" to (R.drawable.ic_char_chii_shisa_1 to R.drawable.ic_char_chii_shisa_2),
        "chii_pajama" to (R.drawable.ic_char_chii_pajama_1 to R.drawable.ic_char_chii_pajama_2),
        "corner_bear" to (R.drawable.ic_char_corner_bear_1 to R.drawable.ic_char_corner_bear_2),
        "corner_penguin" to (R.drawable.ic_char_corner_penguin_1 to R.drawable.ic_char_corner_penguin_2),
        "corner_cutlet" to (R.drawable.ic_char_corner_cutlet_1 to R.drawable.ic_char_corner_cutlet_2),
        "corner_cat" to (R.drawable.ic_char_corner_cat_1 to R.drawable.ic_char_corner_cat_2),
        "corner_dino" to (R.drawable.ic_char_corner_dino_1 to R.drawable.ic_char_corner_dino_2),
        "corner_shrimp" to (R.drawable.ic_char_corner_shrimp_1 to R.drawable.ic_char_corner_shrimp_2),
        "corner_boba" to (R.drawable.ic_char_corner_boba_1 to R.drawable.ic_char_corner_boba_2),
        "corner_snail" to (R.drawable.ic_char_corner_snail_1 to R.drawable.ic_char_corner_snail_2),
        "corner_ghost" to (R.drawable.ic_char_corner_ghost_1 to R.drawable.ic_char_corner_ghost_2),
        "corner_sparrow" to (R.drawable.ic_char_corner_sparrow_1 to R.drawable.ic_char_corner_sparrow_2),
        "corner_weed" to (R.drawable.ic_char_corner_weed_1 to R.drawable.ic_char_corner_weed_2),
        "corner_owl" to (R.drawable.ic_char_corner_owl_1 to R.drawable.ic_char_corner_owl_2),
        "push_classic" to (R.drawable.ic_char_push_classic_1 to R.drawable.ic_char_push_classic_2),
        "push_donut" to (R.drawable.ic_char_push_donut_1 to R.drawable.ic_char_push_donut_2),
        "push_pizza" to (R.drawable.ic_char_push_pizza_1 to R.drawable.ic_char_push_pizza_2),
        "push_boba" to (R.drawable.ic_char_push_boba_1 to R.drawable.ic_char_push_boba_2),
        "push_ramen" to (R.drawable.ic_char_push_ramen_1 to R.drawable.ic_char_push_ramen_2),
        "push_gamer" to (R.drawable.ic_char_push_gamer_1 to R.drawable.ic_char_push_gamer_2),
        "push_chef" to (R.drawable.ic_char_push_chef_1 to R.drawable.ic_char_push_chef_2),
        "push_strawberry" to (R.drawable.ic_char_push_strawberry_1 to R.drawable.ic_char_push_strawberry_2),
        "push_mermaid" to (R.drawable.ic_char_push_mermaid_1 to R.drawable.ic_char_push_mermaid_2),
        "push_dino" to (R.drawable.ic_char_push_dino_1 to R.drawable.ic_char_push_dino_2),
        "push_unicorn" to (R.drawable.ic_char_push_unicorn_1 to R.drawable.ic_char_push_unicorn_2),
        "push_dragon" to (R.drawable.ic_char_push_dragon_1 to R.drawable.ic_char_push_dragon_2),
    )

    fun bundledFramesFor(key: String?): Pair<Int, Int>? =
        if (key == null) null else santaDrawables[key]

    private val archivedSkins = listOf(
        GachaSkin("santa_shiba", "Santa Shiba", "聖誕柴犬", SkinRarity.COMMON, 12, R.drawable.ic_char_santa_shiba_1, R.drawable.ic_char_santa_shiba_2),
        GachaSkin("santa_bunny", "Reindeer Bunny", "馴鹿兔兔", SkinRarity.COMMON, 12, R.drawable.ic_char_santa_bunny_1, R.drawable.ic_char_santa_bunny_2),
        GachaSkin("santa_cat", "Elf Calico", "精靈三花貓", SkinRarity.COMMON, 12, R.drawable.ic_char_santa_cat_1, R.drawable.ic_char_santa_cat_2),
        GachaSkin("santa_panda", "Snow Panda", "雪人熊貓", SkinRarity.RARE, 8, R.drawable.ic_char_santa_panda_1, R.drawable.ic_char_santa_panda_2),
        GachaSkin("santa_duck", "Gift Duckling", "禮物小鴨", SkinRarity.RARE, 8, R.drawable.ic_char_santa_duck_1, R.drawable.ic_char_santa_duck_2),
        GachaSkin("santa_frog", "Xmas Tree Frog", "聖誕樹青蛙", SkinRarity.RARE, 8, R.drawable.ic_char_santa_frog_1, R.drawable.ic_char_santa_frog_2),
        GachaSkin("santa_bear", "Candy Cane Bear", "枴杖糖熊熊", SkinRarity.EPIC, 5, R.drawable.ic_char_santa_bear_1, R.drawable.ic_char_santa_bear_2),
        GachaSkin("santa_penguin", "Santa Penguin", "聖誕老人企鵝", SkinRarity.LEGEND, 3, R.drawable.ic_char_santa_penguin_1, R.drawable.ic_char_santa_penguin_2),
        GachaSkin("chii_mochi", "Mochi Puff", "麻糬小可愛", SkinRarity.COMMON, 12, R.drawable.ic_char_chii_mochi_1, R.drawable.ic_char_chii_mochi_2),
        GachaSkin("chii_bluecat", "Sky-Ear Kitty", "藍耳小貓", SkinRarity.COMMON, 12, R.drawable.ic_char_chii_bluecat_1, R.drawable.ic_char_chii_bluecat_2),
        GachaSkin("chii_usagi", "Butter Bunny", "奶油活力兔", SkinRarity.COMMON, 12, R.drawable.ic_char_chii_usagi_1, R.drawable.ic_char_chii_usagi_2),
        GachaSkin("chii_momonga", "Fluffy Glider", "蓬鬆小飛鼠", SkinRarity.RARE, 8, R.drawable.ic_char_chii_momonga_1, R.drawable.ic_char_chii_momonga_2),
        GachaSkin("chii_otter", "Cape Otter", "披風小海獺", SkinRarity.RARE, 8, R.drawable.ic_char_chii_otter_1, R.drawable.ic_char_chii_otter_2),
        GachaSkin("chii_chestnut", "Chestnut Bun", "栗子饅頭", SkinRarity.RARE, 8, R.drawable.ic_char_chii_chestnut_1, R.drawable.ic_char_chii_chestnut_2),
        GachaSkin("chii_shisa", "Fluffy Lion", "小獅薩", SkinRarity.EPIC, 5, R.drawable.ic_char_chii_shisa_1, R.drawable.ic_char_chii_shisa_2),
        GachaSkin("chii_pajama", "Mint Pajama", "薄荷睡衣寶", SkinRarity.LEGEND, 3, R.drawable.ic_char_chii_pajama_1, R.drawable.ic_char_chii_pajama_2),
        GachaSkin("corner_bear", "Shy Polar Bear", "怕冷小白熊", SkinRarity.COMMON, 12, R.drawable.ic_char_corner_bear_1, R.drawable.ic_char_corner_bear_2),
        GachaSkin("corner_penguin", "Cucumber Penguin", "小黃瓜企鵝", SkinRarity.COMMON, 12, R.drawable.ic_char_corner_penguin_1, R.drawable.ic_char_corner_penguin_2),
        GachaSkin("corner_cutlet", "Crispy Cutlet", "炸豬排君", SkinRarity.COMMON, 12, R.drawable.ic_char_corner_cutlet_1, R.drawable.ic_char_corner_cutlet_2),
        GachaSkin("corner_cat", "Shy Calico", "害羞小貓", SkinRarity.COMMON, 12, R.drawable.ic_char_corner_cat_1, R.drawable.ic_char_corner_cat_2),
        GachaSkin("corner_dino", "Water Dino", "小水龍", SkinRarity.RARE, 8, R.drawable.ic_char_corner_dino_1, R.drawable.ic_char_corner_dino_2),
        GachaSkin("corner_shrimp", "Crispy Shrimp", "炸蝦尾", SkinRarity.RARE, 8, R.drawable.ic_char_corner_shrimp_1, R.drawable.ic_char_corner_shrimp_2),
        GachaSkin("corner_boba", "Pastel Tapioca", "粉彩珍珠", SkinRarity.RARE, 8, R.drawable.ic_char_corner_boba_1, R.drawable.ic_char_corner_boba_2),
        GachaSkin("corner_snail", "Fake Snail", "假蝸牛", SkinRarity.RARE, 8, R.drawable.ic_char_corner_snail_1, R.drawable.ic_char_corner_snail_2),
        GachaSkin("corner_ghost", "Tidy Ghost", "愛乾淨小幽靈", SkinRarity.EPIC, 5, R.drawable.ic_char_corner_ghost_1, R.drawable.ic_char_corner_ghost_2),
        GachaSkin("corner_sparrow", "Plump Sparrow", "圓滾滾麻雀", SkinRarity.EPIC, 5, R.drawable.ic_char_corner_sparrow_1, R.drawable.ic_char_corner_sparrow_2),
        GachaSkin("corner_weed", "Lucky Sprout", "幸運小雜草", SkinRarity.LEGEND, 3, R.drawable.ic_char_corner_weed_1, R.drawable.ic_char_corner_weed_2),
        GachaSkin("corner_owl", "Starry Owl", "星空貓頭鷹", SkinRarity.LEGEND, 3, R.drawable.ic_char_corner_owl_1, R.drawable.ic_char_corner_owl_2),
    )

    val santaSeason202612 = GachaSeason(
        seasonId = "2026-12",
        themeIcon = "🐱",
        titleEn = "Chubby Tabby Party",
        titleZh = "胖胖虎斑貓派對",
        stepsPerDraw = 20_000,
        pityThreshold = 3,
        skins = listOf(
            GachaSkin("push_classic", "Chubby Tabby", "胖胖虎斑貓", SkinRarity.COMMON, 12, R.drawable.ic_char_push_classic_1, R.drawable.ic_char_push_classic_2),
            GachaSkin("push_donut", "Donut Cat", "甜甜圈貓", SkinRarity.COMMON, 12, R.drawable.ic_char_push_donut_1, R.drawable.ic_char_push_donut_2),
            GachaSkin("push_pizza", "Pizza Cat", "披薩貓", SkinRarity.COMMON, 12, R.drawable.ic_char_push_pizza_1, R.drawable.ic_char_push_pizza_2),
            GachaSkin("push_boba", "Milk Tea Cat", "珍奶貓", SkinRarity.COMMON, 12, R.drawable.ic_char_push_boba_1, R.drawable.ic_char_push_boba_2),
            GachaSkin("push_ramen", "Ramen Cat", "拉麵貓", SkinRarity.RARE, 8, R.drawable.ic_char_push_ramen_1, R.drawable.ic_char_push_ramen_2),
            GachaSkin("push_gamer", "Gamer Cat", "電玩貓", SkinRarity.RARE, 8, R.drawable.ic_char_push_gamer_1, R.drawable.ic_char_push_gamer_2),
            GachaSkin("push_chef", "Baker Cat", "烘焙師貓", SkinRarity.RARE, 8, R.drawable.ic_char_push_chef_1, R.drawable.ic_char_push_chef_2),
            GachaSkin("push_strawberry", "Berry Cat", "草莓貓", SkinRarity.RARE, 8, R.drawable.ic_char_push_strawberry_1, R.drawable.ic_char_push_strawberry_2),
            GachaSkin("push_mermaid", "Purrmaid Cat", "人魚貓", SkinRarity.EPIC, 5, R.drawable.ic_char_push_mermaid_1, R.drawable.ic_char_push_mermaid_2),
            GachaSkin("push_dino", "Cat-o-saur", "恐龍貓", SkinRarity.EPIC, 5, R.drawable.ic_char_push_dino_1, R.drawable.ic_char_push_dino_2),
            GachaSkin("push_unicorn", "Unicorn Cat", "獨角獸貓", SkinRarity.LEGEND, 3, R.drawable.ic_char_push_unicorn_1, R.drawable.ic_char_push_unicorn_2),
            GachaSkin("push_dragon", "Sky Dragon Cat", "飛龍貓", SkinRarity.LEGEND, 3, R.drawable.ic_char_push_dragon_1, R.drawable.ic_char_push_dragon_2),
        ),
    )

    private val allBundledById: Map<String, GachaSkin> =
        (archivedSkins + santaSeason202612.skins).associateBy { it.id }

    fun byId(id: String): GachaSkin? = allBundledById[id]
}

/**
 * Pure, unit-tested Gacha draw engine:
 * - Each 10,000 lifetime steps earns 1 gacha ticket.
 * - Rolling a duplicate awards +1 Star Dust.
 * - When Star Dust reaches pityThreshold (3) and unowned skins remain in the season,
 *   the next roll is GUARANTEED to be a NEW unowned skin and resets Star Dust to 0!
 */
object GachaEngine {
    fun roll(
        season: GachaSeason,
        state: GachaUserState,
        random: Random = Random.Default,
    ): GachaRollResult {
        require(season.skins.isNotEmpty()) { "Season has no skins" }
        require(state.availableTickets(season.stepsPerDraw) > 0) { "Not enough gacha tickets" }

        val unowned = season.skins.filter { it.id !in state.unlockedSkinIds }
        val guaranteedByPity = state.starDust >= season.pityThreshold && unowned.isNotEmpty()
        val pool = if (guaranteedByPity) unowned else season.skins

        val totalWeight = pool.sumOf { it.weight.coerceAtLeast(1) }
        var pick = random.nextInt(totalWeight)
        var chosen = pool.last()
        for (skin in pool) {
            val w = skin.weight.coerceAtLeast(1)
            if (pick < w) {
                chosen = skin
                break
            }
            pick -= w
        }

        val isNew = chosen.id !in state.unlockedSkinIds
        val nextDust = when {
            guaranteedByPity -> 0
            isNew -> state.starDust
            else -> (state.starDust + 1).coerceAtMost(season.pityThreshold)
        }
        val nextUnlocked = state.unlockedSkinIds + chosen.id
        val nextMeta = state.unlockedSkinsMeta + (chosen.id to chosen)

        val cost = state.effectiveStepsPerDraw(season.stepsPerDraw)
        val useBonus = state.bonusTickets > 0
        val nextBonus = if (useBonus) state.bonusTickets - 1 else state.bonusTickets
        val nextSpentSteps = if (useBonus) state.spentSteps else state.spentSteps + cost

        val nextState = state.copy(
            spentSteps = nextSpentSteps,
            bonusTickets = nextBonus,
            starDust = nextDust,
            unlockedSkinIds = nextUnlocked,
            unlockedSkinsMeta = nextMeta,
        )
        return GachaRollResult(
            skin = chosen,
            isNew = isNew,
            guaranteedByPity = guaranteedByPity,
            newState = nextState,
        )
    }

    /**
     * Returns completed weekStart IDs where [userId] finished #1 (ties count)
     * in a room with at least 2 active walkers (>0 steps) and hasn't claimed yet.
     * Each newly won week awards +1 bonus Gacha pull.
     */
    fun findNewlyWonWeeks(
        userId: String,
        completedWeeks: List<HistoryWeek>,
        alreadyClaimed: Set<String>,
    ): List<String> {
        if (userId.isBlank()) return emptyList()
        return completedWeeks.mapNotNull { week ->
            if (week.weekStart in alreadyClaimed) return@mapNotNull null
            val activeWalkers = week.rankings.count { it.weeklySteps > 0 }
            if (activeWalkers < 2) return@mapNotNull null
            val me = week.rankings.firstOrNull { it.userId == userId } ?: return@mapNotNull null
            if (me.rank == 1 && me.weeklySteps > 0) week.weekStart else null
        }
    }
}
