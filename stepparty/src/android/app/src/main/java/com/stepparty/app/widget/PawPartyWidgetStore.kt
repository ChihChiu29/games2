package com.stepparty.app.widget

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL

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
    val avatarFrame1Url: String? = null,
    val languageCode: String = "",
)

/**
 * Lightweight SharedPreferences + local bitmap cache so [PawPartyWidgetProvider] can render
 * instantaneously on the main thread (including remote-URL-only / exclusive pets) without blocking
 * on DataStore or network calls.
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
    private const val KEY_AVATAR_FRAME1_URL = "avatar_frame1_url"
    private const val KEY_CACHED_REMOTE_URL = "cached_remote_url"
    private const val KEY_LANG_CODE = "lang_code"
    private const val CACHE_FILE_NAME = "widget_pet_cache.png"
    private const val MAX_CACHE_PX = 160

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
            .putString(KEY_AVATAR_FRAME1_URL, snapshot.avatarFrame1Url)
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
            avatarFrame1Url = prefs.getString(KEY_AVATAR_FRAME1_URL, null),
            languageCode = prefs.getString(KEY_LANG_CODE, "").orEmpty(),
        )
    }

    /** Returns the cached remote pet bitmap if it matches [expectedUrl], else null. */
    fun loadCachedRemoteBitmap(context: Context, expectedUrl: String?): Bitmap? {
        if (expectedUrl.isNullOrBlank()) return null
        val appCtx = context.applicationContext
        val prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (prefs.getString(KEY_CACHED_REMOTE_URL, null) != expectedUrl) return null
        val file = File(appCtx.filesDir, CACHE_FILE_NAME)
        if (!file.exists()) return null
        return runCatching { BitmapFactory.decodeFile(file.absolutePath) }.getOrNull()
    }

    /**
     * Downloads and scales [url] into a local PNG cache if not already cached for [url].
     * Returns true if a new bitmap was downloaded and cached.
     */
    suspend fun cacheRemotePetSpriteIfNeeded(context: Context, url: String?): Boolean {
        if (url.isNullOrBlank()) return false
        val appCtx = context.applicationContext
        val prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val cacheFile = File(appCtx.filesDir, CACHE_FILE_NAME)
        if (prefs.getString(KEY_CACHED_REMOTE_URL, null) == url && cacheFile.exists()) {
            return false
        }
        return withContext(Dispatchers.IO) {
            runCatching {
                val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 8_000
                    readTimeout = 8_000
                    instanceFollowRedirects = true
                }
                val bytes = try {
                    if (conn.responseCode !in 200..299) return@runCatching false
                    conn.inputStream.use { it.readBytes() }
                } finally {
                    conn.disconnect()
                }
                val raw = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return@runCatching false
                val scaled = if (raw.width <= MAX_CACHE_PX && raw.height <= MAX_CACHE_PX) {
                    raw
                } else {
                    val ratio = minOf(MAX_CACHE_PX.toFloat() / raw.width, MAX_CACHE_PX.toFloat() / raw.height)
                    val nw = (raw.width * ratio).toInt().coerceAtLeast(1)
                    val nh = (raw.height * ratio).toInt().coerceAtLeast(1)
                    Bitmap.createScaledBitmap(raw, nw, nh, true).also {
                        if (it !== raw) raw.recycle()
                    }
                }
                try {
                    val tmp = File(appCtx.filesDir, "$CACHE_FILE_NAME.tmp")
                    FileOutputStream(tmp).use { out ->
                        scaled.compress(Bitmap.CompressFormat.PNG, 95, out)
                    }
                    if (!tmp.renameTo(cacheFile)) {
                        tmp.copyTo(cacheFile, overwrite = true)
                        tmp.delete()
                    }
                    prefs.edit().putString(KEY_CACHED_REMOTE_URL, url).apply()
                    true
                } finally {
                    scaled.recycle()
                }
            }.getOrDefault(false)
        }
    }
}
