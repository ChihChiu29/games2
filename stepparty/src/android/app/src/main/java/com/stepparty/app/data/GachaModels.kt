package com.stepparty.app.data

import androidx.annotation.DrawableRes
import com.stepparty.app.R
import com.stepparty.app.ui.theme.AppLanguage
import kotlin.random.Random

enum class SkinRarity(val key: String) {
    COMMON("common"),
    RARE("rare"),
    EPIC("epic"),
    LEGEND("legend");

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
    val seasonId: String = "2026-12",
) {
    fun localizedName(language: AppLanguage): String =
        if (language == AppLanguage.ZH) nameZh else nameEn
}

data class GachaSeason(
    val seasonId: String,
    val themeIcon: String,
    val titleEn: String,
    val titleZh: String,
    val stepsPerDraw: Int = 20_000,
    val pityThreshold: Int = 3,
    val skins: List<GachaSkin>,
) {
    fun localizedTitle(language: AppLanguage): String =
        if (language == AppLanguage.ZH) titleZh else titleEn
}

data class GachaUserState(
    val lifetimeSteps: Int = 0,
    val spentTickets: Int = 0,
    val starDust: Int = 0,
    val unlockedSkinIds: Set<String> = emptySet(),
    val unlockedSkinsMeta: Map<String, GachaSkin> = emptyMap(),
) {
    fun earnedTickets(stepsPerDraw: Int = 20_000): Int =
        (lifetimeSteps.coerceAtLeast(0)) / stepsPerDraw.coerceAtLeast(1)

    fun availableTickets(stepsPerDraw: Int = 20_000): Int =
        (earnedTickets(stepsPerDraw) - spentTickets).coerceAtLeast(0)

    fun stepsIntoCurrentTicket(stepsPerDraw: Int = 20_000): Int =
        (lifetimeSteps.coerceAtLeast(0)) % stepsPerDraw.coerceAtLeast(1)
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
    )

    fun bundledFramesFor(key: String?): Pair<Int, Int>? =
        if (key == null) null else santaDrawables[key]

    val santaSeason202612 = GachaSeason(
        seasonId = "2026-12",
        themeIcon = "🎅",
        titleEn = "Santa Party",
        titleZh = "聖誕老人派對",
        stepsPerDraw = 20_000,
        pityThreshold = 3,
        skins = listOf(
            GachaSkin("santa_shiba", "Santa Shiba", "聖誕柴犬", SkinRarity.COMMON, 22, R.drawable.ic_char_santa_shiba_1, R.drawable.ic_char_santa_shiba_2),
            GachaSkin("santa_bunny", "Reindeer Bunny", "馴鹿兔兔", SkinRarity.COMMON, 22, R.drawable.ic_char_santa_bunny_1, R.drawable.ic_char_santa_bunny_2),
            GachaSkin("santa_cat", "Elf Calico", "精靈三花貓", SkinRarity.COMMON, 20, R.drawable.ic_char_santa_cat_1, R.drawable.ic_char_santa_cat_2),
            GachaSkin("santa_panda", "Snow Panda", "雪人熊貓", SkinRarity.RARE, 12, R.drawable.ic_char_santa_panda_1, R.drawable.ic_char_santa_panda_2),
            GachaSkin("santa_duck", "Gift Duckling", "禮物小鴨", SkinRarity.RARE, 10, R.drawable.ic_char_santa_duck_1, R.drawable.ic_char_santa_duck_2),
            GachaSkin("santa_frog", "Xmas Tree Frog", "聖誕樹青蛙", SkinRarity.RARE, 7, R.drawable.ic_char_santa_frog_1, R.drawable.ic_char_santa_frog_2),
            GachaSkin("santa_bear", "Candy Cane Bear", "枴杖糖熊熊", SkinRarity.EPIC, 5, R.drawable.ic_char_santa_bear_1, R.drawable.ic_char_santa_bear_2),
            GachaSkin("santa_penguin", "Santa Penguin", "聖誕老人企鵝", SkinRarity.LEGEND, 2, R.drawable.ic_char_santa_penguin_1, R.drawable.ic_char_santa_penguin_2),
        ),
    )

    fun byId(id: String): GachaSkin? =
        santaSeason202612.skins.firstOrNull { it.id == id }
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

        val nextState = state.copy(
            spentTickets = state.spentTickets + 1,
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
}
