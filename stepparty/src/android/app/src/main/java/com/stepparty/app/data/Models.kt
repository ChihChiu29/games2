package com.stepparty.app.data

import androidx.annotation.DrawableRes
import com.stepparty.app.R

data class PresetAvatar(
    val id: String,
    val label: String,
    @DrawableRes val frame1: Int,
    @DrawableRes val frame2: Int,
)

object PresetAvatars {
    val all: List<PresetAvatar> = listOf(
        PresetAvatar("shiba", "柴犬", R.drawable.ic_char_shiba_1, R.drawable.ic_char_shiba_2),
        PresetAvatar("cat", "三花貓", R.drawable.ic_char_cat_1, R.drawable.ic_char_cat_2),
        PresetAvatar("bunny", "兔兔", R.drawable.ic_char_bunny_1, R.drawable.ic_char_bunny_2),
        PresetAvatar("panda", "熊貓", R.drawable.ic_char_panda_1, R.drawable.ic_char_panda_2),
        PresetAvatar("duck", "小鴨", R.drawable.ic_char_duck_1, R.drawable.ic_char_duck_2),
        PresetAvatar("frog", "青蛙", R.drawable.ic_char_frog_1, R.drawable.ic_char_frog_2),
        PresetAvatar("bear", "熊熊", R.drawable.ic_char_bear_1, R.drawable.ic_char_bear_2),
        PresetAvatar("penguin", "企鵝", R.drawable.ic_char_penguin_1, R.drawable.ic_char_penguin_2),
    )

    fun byId(id: String): PresetAvatar = all.firstOrNull { it.id == id } ?: all.first()
}

data class DailyStepEntry(
    val date: String,
    val steps: Int,
)

data class WalkingCompanion(
    val id: String,
    val frame1Url: String? = null,
    val frame2Url: String? = null,
)

data class RoomPlayer(
    val userId: String,
    val displayName: String,
    val avatarType: String,
    val avatarId: String,
    val avatarBase64: String? = null,
    val avatarFrame1Url: String? = null,
    val avatarFrame2Url: String? = null,
    val customMessages: List<String> = emptyList(),
    val weeklySteps: Int,
    val rawWeeklySteps: Int = weeklySteps,
    val todaySteps: Int,
    val rank: Int,
    val totalPlayers: Int,
    val petBoostPercent: Int = 0,
    val walkStreak: Int = 0,
    val showoffPostcards: List<Postcard> = emptyList(),
    val companionPets: List<WalkingCompanion> = emptyList(),
)

data class RoomCurrentResponse(
    val roomId: String,
    val weekStart: String,
    val weekEnd: String,
    val nextResetEpochMs: Long,
    val players: List<RoomPlayer>,
)

data class HistoryRankingEntry(
    val userId: String,
    val displayName: String,
    val avatarType: String,
    val avatarId: String,
    val avatarBase64: String? = null,
    val avatarFrame1Url: String? = null,
    val avatarFrame2Url: String? = null,
    val weeklySteps: Int,
    val rank: Int,
)

data class HistoryWeek(
    val weekStart: String,
    val weekEnd: String,
    val rankings: List<HistoryRankingEntry>,
)

data class RoomHistoryResponse(
    val roomId: String,
    val weeks: List<HistoryWeek>,
)

data class DailyHistoryResponse(
    val userId: String,
    val startDate: String,
    val endDate: String,
    val days: Int,
    val totalSteps: Int,
    val avgSteps: Int,
    val maxSteps: Int,
    val maxDate: String? = null,
    val entries: List<DailyStepEntry>,
)
