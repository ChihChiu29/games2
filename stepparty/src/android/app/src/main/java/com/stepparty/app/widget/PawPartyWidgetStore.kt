package com.stepparty.app.widget

import android.content.Context

data class PawPartyWidgetSnapshot(
    val displayName: String = "",
    val roomId: String = "",
    val todaySteps: Int = 0,
    val weeklySteps: Int = 0,
    val rank: Int = 0,
    val totalPlayers: Int = 0,
    val avatarType: String = "preset",
    val avatarId: String = "shiba",
    val avatarBase64: String? = null,
    val languageCode: String = "",
)

/**
 * Lightweight SharedPreferences cache so [PawPartyWidgetProvider] can render instantaneously
 * on the main thread without blocking on DataStore or network calls.
 */
object PawPartyWidgetStore {
    private const val PREFS_NAME = "pawparty_widget_prefs"
    private const val KEY_DISPLAY_NAME = "display_name"
    private const val KEY_ROOM_ID = "room_id"
    private const val KEY_TODAY_STEPS = "today_steps"
    private const val KEY_WEEKLY_STEPS = "weekly_steps"
    private const val KEY_RANK = "rank"
    private const val KEY_TOTAL_PLAYERS = "total_players"
    private const val KEY_AVATAR_TYPE = "avatar_type"
    private const val KEY_AVATAR_ID = "avatar_id"
    private const val KEY_AVATAR_BASE64 = "avatar_base64"
    private const val KEY_LANG_CODE = "lang_code"

    fun save(context: Context, snapshot: PawPartyWidgetSnapshot) {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit()
            .putString(KEY_DISPLAY_NAME, snapshot.displayName)
            .putString(KEY_ROOM_ID, snapshot.roomId)
            .putInt(KEY_TODAY_STEPS, snapshot.todaySteps.coerceAtLeast(0))
            .putInt(KEY_WEEKLY_STEPS, snapshot.weeklySteps.coerceAtLeast(0))
            .putInt(KEY_RANK, snapshot.rank.coerceAtLeast(0))
            .putInt(KEY_TOTAL_PLAYERS, snapshot.totalPlayers.coerceAtLeast(0))
            .putString(KEY_AVATAR_TYPE, snapshot.avatarType)
            .putString(KEY_AVATAR_ID, snapshot.avatarId)
            .putString(KEY_AVATAR_BASE64, snapshot.avatarBase64)
            .putString(KEY_LANG_CODE, snapshot.languageCode)
            .apply()
    }

    fun load(context: Context): PawPartyWidgetSnapshot {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return PawPartyWidgetSnapshot(
            displayName = prefs.getString(KEY_DISPLAY_NAME, "").orEmpty(),
            roomId = prefs.getString(KEY_ROOM_ID, "").orEmpty(),
            todaySteps = prefs.getInt(KEY_TODAY_STEPS, 0).coerceAtLeast(0),
            weeklySteps = prefs.getInt(KEY_WEEKLY_STEPS, 0).coerceAtLeast(0),
            rank = prefs.getInt(KEY_RANK, 0).coerceAtLeast(0),
            totalPlayers = prefs.getInt(KEY_TOTAL_PLAYERS, 0).coerceAtLeast(0),
            avatarType = prefs.getString(KEY_AVATAR_TYPE, "preset") ?: "preset",
            avatarId = prefs.getString(KEY_AVATAR_ID, "shiba") ?: "shiba",
            avatarBase64 = prefs.getString(KEY_AVATAR_BASE64, null),
            languageCode = prefs.getString(KEY_LANG_CODE, "").orEmpty(),
        )
    }
}
