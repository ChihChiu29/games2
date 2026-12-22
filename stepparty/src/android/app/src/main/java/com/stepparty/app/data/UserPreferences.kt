package com.stepparty.app.data

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.floatPreferencesKey
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

private val Context.dataStore: DataStore<Preferences> by preferencesDataStore(name = "stepparty_prefs")

data class LocalProfile(
    val userId: String,
    val displayName: String,
    val avatarType: String,
    val avatarId: String,
    val avatarBase64: String?,
    val avatarFrame1Url: String? = null,
    val avatarFrame2Url: String? = null,
    val customMessages: List<String>,
    val roomId: String,
    val setupComplete: Boolean,
    val languageCode: String = "",
    val bgmEnabled: Boolean = true,
    val equippedPetIds: List<String> = emptyList(),
) {
    /** Returns 1..3 distinct walking pet skin IDs (auto-migrating from lead [avatarId] if unset). */
    fun effectiveWalkingPetIds(): List<String> {
        val cleaned = equippedPetIds.map { it.trim() }.filter { it.isNotBlank() }.distinct()
        if (cleaned.isNotEmpty()) return cleaned.take(PetCareEngine.MAX_WALK_SQUAD_SIZE)
        return if (avatarType == "preset" && avatarId.isNotBlank()) listOf(avatarId) else emptyList()
    }
}

class UserPreferences(private val context: Context) {

    companion object {
        private val KEY_USER_ID = stringPreferencesKey("user_id")
        private val KEY_DISPLAY_NAME = stringPreferencesKey("display_name")
        private val KEY_AVATAR_TYPE = stringPreferencesKey("avatar_type")
        private val KEY_AVATAR_ID = stringPreferencesKey("avatar_id")
        private val KEY_AVATAR_BASE64 = stringPreferencesKey("avatar_base64")
        private val KEY_AVATAR_FRAME1_URL = stringPreferencesKey("avatar_frame1_url")
        private val KEY_AVATAR_FRAME2_URL = stringPreferencesKey("avatar_frame2_url")
        private val KEY_CUSTOM_MESSAGES = stringPreferencesKey("custom_messages")
        private val KEY_ROOM_ID = stringPreferencesKey("room_id")
        private val KEY_SETUP_COMPLETE = booleanPreferencesKey("setup_complete")
        private val KEY_LANGUAGE_CODE = stringPreferencesKey("language_code")
        private val KEY_BGM_ENABLED = booleanPreferencesKey("bgm_enabled")
        private val KEY_EQUIPPED_PET_IDS = stringPreferencesKey("equipped_pet_ids")

        // Fallback hardware step sensor state (keyed by Asia/Taipei date)
        private val KEY_SENSOR_LAST_TOTAL = floatPreferencesKey("sensor_last_total")
        private val KEY_SENSOR_DATE_TW = stringPreferencesKey("sensor_date_tw")
        private val KEY_SENSOR_TODAY_STEPS = intPreferencesKey("sensor_today_steps")

        // Once-per-day update check & persisted update reminder state
        private val KEY_LAST_UPDATE_CHECK_MS = androidx.datastore.preferences.core.longPreferencesKey("last_update_check_ms")
        private val KEY_PENDING_UPDATE_CODE = intPreferencesKey("pending_update_code")
        private val KEY_PENDING_UPDATE_NAME = stringPreferencesKey("pending_update_name")
        private val KEY_PENDING_UPDATE_URL = stringPreferencesKey("pending_update_url")
        private val KEY_PENDING_UPDATE_LOG_EN = stringPreferencesKey("pending_update_log_en")
        private val KEY_PENDING_UPDATE_LOG_ZH = stringPreferencesKey("pending_update_log_zh")

        // Daily cheer tracking (keyed by Asia/Taipei date)
        private val KEY_CHEER_DATE_TW = stringPreferencesKey("cheer_date_tw")
        private val KEY_CHEERED_USER_IDS = stringPreferencesKey("cheered_user_ids")
    }

    private val json = Json { ignoreUnknownKeys = true }

    val profileFlow: Flow<LocalProfile> = context.dataStore.data.map { prefs ->
        val rawMsgs = prefs[KEY_CUSTOM_MESSAGES]
        val msgs = if (!rawMsgs.isNullOrBlank()) {
            runCatching { json.decodeFromString<List<String>>(rawMsgs) }.getOrDefault(emptyList())
        } else {
            emptyList()
        }
        val paddedMsgs = List(5) { idx -> msgs.getOrElse(idx) { "" } }
        val rawEquipped = prefs[KEY_EQUIPPED_PET_IDS]
        val equippedIds = if (!rawEquipped.isNullOrBlank()) {
            runCatching { json.decodeFromString<List<String>>(rawEquipped) }.getOrDefault(emptyList())
        } else {
            emptyList()
        }
        LocalProfile(
            userId = prefs[KEY_USER_ID] ?: "",
            displayName = prefs[KEY_DISPLAY_NAME] ?: "",
            avatarType = prefs[KEY_AVATAR_TYPE] ?: "preset",
            avatarId = prefs[KEY_AVATAR_ID] ?: "shiba",
            avatarBase64 = prefs[KEY_AVATAR_BASE64],
            avatarFrame1Url = prefs[KEY_AVATAR_FRAME1_URL],
            avatarFrame2Url = prefs[KEY_AVATAR_FRAME2_URL],
            customMessages = paddedMsgs,
            roomId = prefs[KEY_ROOM_ID] ?: "",
            setupComplete = prefs[KEY_SETUP_COMPLETE] ?: false,
            languageCode = prefs[KEY_LANGUAGE_CODE] ?: "",
            bgmEnabled = prefs[KEY_BGM_ENABLED] ?: true,
            equippedPetIds = equippedIds,
        )
    }

    suspend fun saveLanguageCode(code: String) {
        context.dataStore.edit { prefs ->
            prefs[KEY_LANGUAGE_CODE] = code
        }
    }

    suspend fun saveBgmEnabled(enabled: Boolean) {
        context.dataStore.edit { prefs ->
            prefs[KEY_BGM_ENABLED] = enabled
        }
    }

    suspend fun saveEquippedPetIds(petIds: List<String>) {
        val normalized = petIds.map { it.trim() }.filter { it.isNotBlank() }.distinct().take(PetCareEngine.MAX_WALK_SQUAD_SIZE)
        context.dataStore.edit { prefs ->
            prefs[KEY_EQUIPPED_PET_IDS] = json.encodeToString(normalized)
        }
    }

    suspend fun saveProfile(
        userId: String,
        displayName: String,
        avatarType: String,
        avatarId: String,
        avatarBase64: String?,
        avatarFrame1Url: String? = null,
        avatarFrame2Url: String? = null,
        customMessages: List<String>,
        roomId: String,
        setupComplete: Boolean,
    ) {
        val normalizedMsgs = List(5) { idx -> customMessages.getOrElse(idx) { "" }.trim() }
        context.dataStore.edit { prefs ->
            prefs[KEY_USER_ID] = userId
            prefs[KEY_DISPLAY_NAME] = displayName
            prefs[KEY_AVATAR_TYPE] = avatarType
            prefs[KEY_AVATAR_ID] = avatarId
            if (!avatarBase64.isNullOrBlank()) {
                prefs[KEY_AVATAR_BASE64] = avatarBase64
            } else {
                prefs.remove(KEY_AVATAR_BASE64)
            }
            if (!avatarFrame1Url.isNullOrBlank() && !avatarFrame2Url.isNullOrBlank()) {
                prefs[KEY_AVATAR_FRAME1_URL] = avatarFrame1Url
                prefs[KEY_AVATAR_FRAME2_URL] = avatarFrame2Url
            } else {
                prefs.remove(KEY_AVATAR_FRAME1_URL)
                prefs.remove(KEY_AVATAR_FRAME2_URL)
            }
            prefs[KEY_CUSTOM_MESSAGES] = json.encodeToString(normalizedMsgs)
            prefs[KEY_ROOM_ID] = roomId
            prefs[KEY_SETUP_COMPLETE] = setupComplete
        }
    }

    suspend fun recordHardwareSensorReading(totalSinceBoot: Float, todayTw: String): Int {
        var result = 0
        context.dataStore.edit { prefs ->
            val prevDate = prefs[KEY_SENSOR_DATE_TW]
            val prevTotal = prefs[KEY_SENSOR_LAST_TOTAL]
            var todaySteps = if (prevDate == todayTw) prefs[KEY_SENSOR_TODAY_STEPS] ?: 0 else 0

            if (prevTotal != null && totalSinceBoot >= prevTotal) {
                val delta = (totalSinceBoot - prevTotal).toInt()
                if (delta in 0..100_000) {
                    todaySteps += delta
                }
            }
            prefs[KEY_SENSOR_LAST_TOTAL] = totalSinceBoot
            prefs[KEY_SENSOR_DATE_TW] = todayTw
            prefs[KEY_SENSOR_TODAY_STEPS] = todaySteps
            result = todaySteps
        }
        return result
    }

    suspend fun getHardwareSensorTodayOrNull(todayTw: String): Int? {
        val prefs = context.dataStore.data.first()
        return if (prefs[KEY_SENSOR_DATE_TW] == todayTw) {
            prefs[KEY_SENSOR_TODAY_STEPS]
        } else {
            null
        }
    }

    suspend fun getLastUpdateCheckMs(): Long {
        return context.dataStore.data.first()[KEY_LAST_UPDATE_CHECK_MS] ?: 0L
    }

    suspend fun saveLastUpdateCheckMs(tsMs: Long) {
        context.dataStore.edit { it[KEY_LAST_UPDATE_CHECK_MS] = tsMs }
    }

    suspend fun getPendingUpdate(): AppUpdateInfo? {
        val p = context.dataStore.data.first()
        val name = p[KEY_PENDING_UPDATE_NAME] ?: return null
        val url = p[KEY_PENDING_UPDATE_URL] ?: return null
        if (name.isBlank() || url.isBlank()) return null
        return AppUpdateInfo(
            versionCode = p[KEY_PENDING_UPDATE_CODE] ?: 0,
            versionName = name,
            downloadUrl = url,
            changelogEn = p[KEY_PENDING_UPDATE_LOG_EN] ?: "",
            changelogZh = p[KEY_PENDING_UPDATE_LOG_ZH] ?: "",
        )
    }

    suspend fun savePendingUpdate(info: AppUpdateInfo) {
        context.dataStore.edit { p ->
            p[KEY_PENDING_UPDATE_CODE] = info.versionCode
            p[KEY_PENDING_UPDATE_NAME] = info.versionName
            p[KEY_PENDING_UPDATE_URL] = info.downloadUrl
            p[KEY_PENDING_UPDATE_LOG_EN] = info.changelogEn
            p[KEY_PENDING_UPDATE_LOG_ZH] = info.changelogZh
        }
    }

    suspend fun clearPendingUpdate() {
        context.dataStore.edit { p ->
            p.remove(KEY_PENDING_UPDATE_CODE)
            p.remove(KEY_PENDING_UPDATE_NAME)
            p.remove(KEY_PENDING_UPDATE_URL)
            p.remove(KEY_PENDING_UPDATE_LOG_EN)
            p.remove(KEY_PENDING_UPDATE_LOG_ZH)
        }
    }

    suspend fun getCheeredUserIdsToday(todayTw: String): Set<String> {
        val p = context.dataStore.data.first()
        if (p[KEY_CHEER_DATE_TW] != todayTw) return emptySet()
        val raw = p[KEY_CHEERED_USER_IDS] ?: return emptySet()
        return raw.split(",").filter { it.isNotBlank() }.toSet()
    }

    suspend fun markCheeredUserToday(todayTw: String, targetUserId: String): Set<String> {
        var result = emptySet<String>()
        context.dataStore.edit { p ->
            val current = if (p[KEY_CHEER_DATE_TW] == todayTw) {
                (p[KEY_CHEERED_USER_IDS] ?: "").split(",").filter { it.isNotBlank() }.toMutableSet()
            } else {
                mutableSetOf()
            }
            current.add(targetUserId)
            p[KEY_CHEER_DATE_TW] = todayTw
            p[KEY_CHEERED_USER_IDS] = current.joinToString(",")
            result = current.toSet()
        }
        return result
    }
}
