package com.stepparty.app.rn

import android.Manifest
import android.app.Activity
import android.app.NotificationManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.PowerManager
import android.os.Process
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.util.Log
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.WindowCompat
import com.stepparty.app.net.HappyEyeballsDnsNameResolverProvider
import okhttp3.Request
import java.io.File
import kotlin.math.PI
import kotlin.math.sin
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.permission.HealthPermission
import com.google.firebase.FirebaseApp
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.SetOptions
import com.google.firebase.firestore.Source
import com.facebook.drawee.backends.pipeline.Fresco
import com.facebook.imagepipeline.request.ImageRequest
import com.stepparty.app.BuildConfig
import com.stepparty.app.data.FirebaseRepository
import com.stepparty.app.data.TwTimeUtils
import com.stepparty.app.data.UserPreferences
import com.stepparty.app.notifications.PawPartyNotificationHelper
import com.stepparty.app.ota.OtaBundleManager
import com.stepparty.app.steps.StepManager
import com.stepparty.app.steps.StepSyncWorker
import com.stepparty.app.ui.theme.AppLanguage
import com.stepparty.app.widget.PawPartyWidgetProvider
import com.stepparty.app.widget.PawPartyWidgetStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import org.json.JSONArray
import org.json.JSONObject
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit

/**
 * Generic, stable native platform APIs exposed to OTA React Native JS so that
 * business logic, Firestore schemas, notification routing/copy, and local prefs
 * can evolve 100% via OTA bundles with ZERO APK rebuilds.
 */
class GenericPlatformBridge(private val appContext: Context) {

    private val repo = FirebaseRepository(appContext)
    private val listenerLock = Any()
    private val sfxSemaphore = Semaphore(2)
    private val fsLifecycleMutex = Mutex()
    private val listeners = HashMap<String, ListenerRegistration>()
    private val activeTokens = HashMap<String, Long>()
    private var nextListenerToken = 0L

    companion object {
        private const val TAG = "PawPartyPlatform"
        private const val KV_PREFS_NAME = "pawparty_ota_kv"
        private const val MAX_LISTENERS = 32
        private const val FS_OP_TIMEOUT_MS = 12_000L
    }

    private fun isFirebaseReady(): Boolean = runCatching {
        FirebaseApp.getApps(appContext).isNotEmpty() || FirebaseApp.initializeApp(appContext) != null
    }.getOrDefault(false)

    private fun requireDb(): FirebaseFirestore {
        if (!isFirebaseReady()) error("Firebase not configured")
        return FirebaseFirestore.getInstance()
    }

    // -------------------------------------------------------------------------
    // 1. Generic Firebase Auth
    // -------------------------------------------------------------------------

    suspend fun authGetUser(): String {
        val configured = repo.isConfigured()
        val uid = if (configured) runCatching { repo.ensureSignedIn() }.getOrNull().orEmpty() else ""
        return JSONObject().apply {
            put("configured", configured)
            put("uid", uid)
        }.toString()
    }

    suspend fun authGetIdToken(forceRefresh: Boolean): String? {
        if (!repo.isConfigured()) return null
        return runCatching {
            withTimeout(FS_OP_TIMEOUT_MS) {
                repo.ensureSignedIn()
                FirebaseAuth.getInstance().currentUser?.getIdToken(forceRefresh)?.await()?.token
            }
        }.getOrNull()
    }

    // -------------------------------------------------------------------------
    // 2. Generic Firestore CRUD + Query + Real-Time Listeners
    // -------------------------------------------------------------------------

    private fun validateDocPath(path: String): String {
        val clean = path.trim().trim('/')
        val parts = clean.split("/").filter { it.isNotBlank() }
        require(parts.size >= 2 && parts.size % 2 == 0) { "Invalid document path: $path" }
        return parts.joinToString("/")
    }

    private fun validateCollectionPath(path: String): String {
        val clean = path.trim().trim('/')
        val parts = clean.split("/").filter { it.isNotBlank() }
        require(parts.isNotEmpty() && parts.size % 2 == 1) { "Invalid collection path: $path" }
        return parts.joinToString("/")
    }

    suspend fun fsGetDoc(path: String): String = withTimeout(FS_OP_TIMEOUT_MS) {
        repo.ensureSignedIn()
        val snap = requireDb().document(validateDocPath(path)).get().await()
        JSONObject().apply {
            put("exists", snap.exists())
            put("id", snap.id)
            put("data", if (snap.exists()) mapToJson(snap.data) else JSONObject.NULL)
        }.toString()
    }

    suspend fun fsSetDoc(path: String, dataJson: String, merge: Boolean): Boolean = withTimeout(FS_OP_TIMEOUT_MS) {
        repo.ensureSignedIn()
        val map = jsonToMap(JSONObject(dataJson))
        val ref = requireDb().document(validateDocPath(path))
        if (merge) {
            ref.set(map, SetOptions.merge()).await()
        } else {
            ref.set(map).await()
        }
        true
    }

    suspend fun fsUpdateDoc(path: String, dataJson: String): Boolean = withTimeout(FS_OP_TIMEOUT_MS) {
        repo.ensureSignedIn()
        val map = jsonToMap(JSONObject(dataJson))
        requireDb().document(validateDocPath(path)).update(map).await()
        true
    }

    suspend fun fsDeleteDoc(path: String): Boolean = withTimeout(FS_OP_TIMEOUT_MS) {
        repo.ensureSignedIn()
        requireDb().document(validateDocPath(path)).delete().await()
        true
    }

    /**
     * Generic atomic Firestore transaction (`db.runTransaction`) driven by declarative OTA ops:
     * - `{"op": "arrayAppendCapped", "field": "comments", "item": {...}, "max": 20}`
     * - `{"op": "arrayFilterOut", "field": "comments", "match": {"id": "...", "authorUserId": "..."}}`
     * - `{"op": "mapArrayToggle", "field": "reactions", "key": "❤️", "value": "<uid>", "pruneEmpty": true, "mirrorArrayField": "likedBy"}`
     * - `{"op": "setField", "field": "...", "value": ...}`
     */
    suspend fun fsAtomicUpdate(path: String, opsJson: String): String = withTimeout(FS_OP_TIMEOUT_MS) {
        repo.ensureSignedIn()
        val db = requireDb()
        val docRef = db.document(validateDocPath(path))
        val opsArr = JSONArray(opsJson)
        val result = db.runTransaction { tx ->
            val snap = tx.get(docRef)
            if (!snap.exists()) {
                return@runTransaction Pair(false, null as Map<String, Any?>?)
            }
            val currentData = snap.data?.toMutableMap() ?: mutableMapOf()
            val updates = LinkedHashMap<String, Any?>()

            for (i in 0 until opsArr.length()) {
                val opObj = opsArr.optJSONObject(i) ?: continue
                val op = opObj.optString("op", "").trim()
                val field = opObj.optString("field", "").trim()
                if (field.isEmpty()) continue

                when (op) {
                    "arrayAppendCapped" -> {
                        val item = jsonValueToFirestore(opObj.opt("item"))
                        val max = opObj.optInt("max", 100).coerceIn(1, 500)
                        val cur = (updates[field] ?: currentData[field]) as? List<*>
                        val next = (cur.orEmpty() + item).takeLast(max)
                        updates[field] = next
                        currentData[field] = next
                    }
                    "arrayFilterOut" -> {
                        val matchObj = opObj.optJSONObject("match") ?: continue
                        val matchMap = jsonToMap(matchObj)
                        if (matchMap.isEmpty()) continue
                        val cur = (updates[field] ?: currentData[field]) as? List<*>
                        val next = cur.orEmpty().filterNot { elem ->
                            val elemMap = elem as? Map<*, *> ?: return@filterNot false
                            matchMap.all { (k, v) -> elemMap[k] == v }
                        }
                        updates[field] = next
                        currentData[field] = next
                    }
                    "mapArrayToggle" -> {
                        val key = opObj.optString("key", "")
                        val value = opObj.optString("value", "")
                        if (key.isEmpty() || value.isEmpty()) continue
                        val pruneEmpty = opObj.optBoolean("pruneEmpty", true)
                        val mirrorField = opObj.optString("mirrorArrayField", "").trim()

                        val rawMap = ((updates[field] ?: currentData[field]) as? Map<*, *>).orEmpty()
                        val nextMap = LinkedHashMap<String, MutableList<String>>()
                        rawMap.forEach { (k, v) ->
                            val ks = k as? String ?: return@forEach
                            val list = (v as? List<*>)?.mapNotNull { it as? String }?.toMutableList() ?: mutableListOf()
                            if (list.isNotEmpty() || !pruneEmpty) nextMap[ks] = list
                        }

                        val mirrorList = if (mirrorField.isNotEmpty()) {
                            ((updates[mirrorField] ?: currentData[mirrorField]) as? List<*>)
                                ?.mapNotNull { it as? String }
                                ?.toMutableList() ?: mutableListOf()
                        } else {
                            null
                        }

                        val targetList = nextMap.getOrPut(key) {
                            mirrorList?.toMutableList() ?: mutableListOf()
                        }
                        if (value in targetList) {
                            targetList.removeAll { it == value }
                            mirrorList?.removeAll { it == value }
                        } else {
                            targetList.add(value)
                            if (mirrorList != null && value !in mirrorList) {
                                mirrorList.add(value)
                            }
                        }
                        if (pruneEmpty && targetList.isEmpty()) {
                            nextMap.remove(key)
                        }
                        updates[field] = nextMap
                        currentData[field] = nextMap
                        if (mirrorField.isNotEmpty() && mirrorList != null) {
                            updates[mirrorField] = mirrorList
                            currentData[mirrorField] = mirrorList
                        }
                    }
                    "setField" -> {
                        if (opObj.has("value")) {
                            val v = jsonValueToFirestore(opObj.get("value"))
                            updates[field] = v
                            currentData[field] = v
                        }
                    }
                }
            }

            if (updates.isNotEmpty()) {
                tx.update(docRef, updates)
            }
            Pair(true, currentData as Map<String, Any?>)
        }.await()

        JSONObject().apply {
            put("applied", result.first)
            put("data", if (result.second != null) mapToJson(result.second) else JSONObject.NULL)
        }.toString()
    }

    suspend fun fsQuery(collectionPath: String, optionsJson: String?): String = withTimeout(FS_OP_TIMEOUT_MS) {
        repo.ensureSignedIn()
        val query = buildQuery(requireDb(), validateCollectionPath(collectionPath), optionsJson)
        val snap = query.get().await()
        val arr = JSONArray()
        for (doc in snap.documents) {
            arr.put(
                JSONObject().apply {
                    put("id", doc.id)
                    put("data", mapToJson(doc.data))
                },
            )
        }
        arr.toString()
    }

    suspend fun fsListen(
        subId: String,
        path: String,
        isCollection: Boolean,
        optionsJson: String?,
        emit: (String) -> Unit,
    ): Boolean {
        val cleanId = subId.trim()
        require(cleanId.isNotEmpty()) { "subId cannot be empty" }
        val validatedPath = if (isCollection) validateCollectionPath(path) else validateDocPath(path)

        val token: Long = synchronized(listenerLock) {
            if (!listeners.containsKey(cleanId) && listeners.size >= MAX_LISTENERS) {
                error("Too many active Firestore listeners (max $MAX_LISTENERS)")
            }
            listeners.remove(cleanId)?.remove()
            val nextTok = ++nextListenerToken
            activeTokens[cleanId] = nextTok
            nextTok
        }

        repo.ensureSignedIn()
        val db = requireDb()

        // Bail out before attaching if fsUnlisten/fsUnlistenAll or a newer fsListen ran during ensureSignedIn()
        synchronized(listenerLock) {
            if (activeTokens[cleanId] != token) return false
        }

        val reg: ListenerRegistration = if (isCollection) {
            val q = buildQuery(db, validatedPath, optionsJson)
            q.addSnapshotListener { snap, err ->
                if (err != null) {
                    emit(
                        JSONObject().apply {
                            put("subId", cleanId)
                            put("ok", false)
                            put("error", err.message ?: "Listener error")
                        }.toString(),
                    )
                    return@addSnapshotListener
                }
                val docsArr = JSONArray()
                snap?.documents?.forEach { doc ->
                    docsArr.put(
                        JSONObject().apply {
                            put("id", doc.id)
                            put("data", mapToJson(doc.data))
                        },
                    )
                }
                emit(
                    JSONObject().apply {
                        put("subId", cleanId)
                        put("ok", true)
                        put("docs", docsArr)
                    }.toString(),
                )
            }
        } else {
            val docRef = db.document(validatedPath)
            docRef.addSnapshotListener { snap, err ->
                if (err != null) {
                    emit(
                        JSONObject().apply {
                            put("subId", cleanId)
                            put("ok", false)
                            put("error", err.message ?: "Listener error")
                        }.toString(),
                    )
                    return@addSnapshotListener
                }
                emit(
                    JSONObject().apply {
                        put("subId", cleanId)
                        put("ok", true)
                        put("exists", snap?.exists() == true)
                        put("id", snap?.id ?: "")
                        put("data", if (snap?.exists() == true) mapToJson(snap.data) else JSONObject.NULL)
                    }.toString(),
                )
            }
        }

        val registered = synchronized(listenerLock) {
            if (activeTokens[cleanId] != token) {
                false
            } else {
                listeners.put(cleanId, reg)?.remove()
                true
            }
        }
        if (!registered) {
            runCatching { reg.remove() }
            return false
        }
        return true
    }

    fun fsUnlisten(subId: String) {
        val cleanId = subId.trim()
        val removed = synchronized(listenerLock) {
            activeTokens.remove(cleanId)
            listeners.remove(cleanId)
        }
        runCatching { removed?.remove() }
    }

    fun fsUnlistenAll() {
        val all = synchronized(listenerLock) {
            activeTokens.clear()
            val copy = listeners.values.toList()
            listeners.clear()
            copy
        }
        all.forEach { runCatching { it.remove() } }
    }

    private fun buildQuery(db: FirebaseFirestore, collectionPath: String, optionsJson: String?): Query {
        var q: Query = db.collection(collectionPath)
        if (optionsJson.isNullOrBlank()) return q
        val opts = JSONObject(optionsJson)
        val wheres = opts.optJSONArray("where")
        if (wheres != null) {
            for (i in 0 until wheres.length()) {
                val w = wheres.optJSONObject(i) ?: continue
                val field = w.optString("field", "").trim()
                val op = w.optString("op", "==").trim()
                if (field.isEmpty() || !w.has("value")) continue
                val rawVal = jsonValueToFirestore(w.get("value"))
                q = when (op) {
                    "==" -> q.whereEqualTo(field, rawVal)
                    "!=" -> q.whereNotEqualTo(field, rawVal)
                    "<" -> if (rawVal != null) q.whereLessThan(field, rawVal) else q
                    "<=" -> if (rawVal != null) q.whereLessThanOrEqualTo(field, rawVal) else q
                    ">" -> if (rawVal != null) q.whereGreaterThan(field, rawVal) else q
                    ">=" -> if (rawVal != null) q.whereGreaterThanOrEqualTo(field, rawVal) else q
                    "array-contains" -> if (rawVal != null) q.whereArrayContains(field, rawVal) else q
                    "in" -> {
                        val list = (rawVal as? List<*>)?.filterNotNull().orEmpty()
                        if (list.isNotEmpty()) q.whereIn(field, list) else q
                    }
                    else -> q
                }
            }
        }
        val orderBys = opts.optJSONArray("orderBy")
        if (orderBys != null) {
            for (i in 0 until orderBys.length()) {
                val o = orderBys.optJSONObject(i) ?: continue
                val field = o.optString("field", "").trim()
                if (field.isEmpty()) continue
                val dir = if (o.optString("dir", "asc").equals("desc", ignoreCase = true)) {
                    Query.Direction.DESCENDING
                } else {
                    Query.Direction.ASCENDING
                }
                q = q.orderBy(field, dir)
            }
        }
        val limit = opts.optLong("limit", 0L)
        if (limit > 0L) {
            q = q.limit(limit.coerceAtMost(500L))
        }
        return q
    }

    // -------------------------------------------------------------------------
    // 3. Generic Push Relay (Server-Driven appConfig/push.relayUrl)
    // -------------------------------------------------------------------------

    suspend fun pushSend(payloadJson: String): Boolean {
        val obj = JSONObject(payloadJson)
        val roomId = obj.optString("roomId", "").trim()
        val type = obj.optString("type", "mention").trim()
        val fromName = obj.optString("fromName", "Friend").trim()
        val preview = obj.optString("preview", "")
        val openTarget = obj.optString("openTarget", if (type == "postcard") "postcard" else "social")
        val title = obj.optString("title", "").ifBlank { null }
        val body = obj.optString("body", "").ifBlank { null }

        val targets = mutableListOf<Pair<String, String>>()
        val arr = obj.optJSONArray("targets")
        if (arr != null) {
            for (i in 0 until arr.length()) {
                val item = arr.optJSONObject(i) ?: continue
                val uid = item.optString("uid", "").trim()
                val eventId = item.optString("eventId", "").trim()
                if (uid.isNotBlank() && eventId.isNotBlank()) {
                    targets.add(uid to eventId)
                }
            }
        }
        if (roomId.isBlank() || targets.isEmpty()) return false
        repo.triggerPushRelay(
            roomId = roomId,
            targetEvents = targets,
            type = type,
            fromName = fromName,
            preview = preview,
            openTarget = openTarget,
            title = title,
            body = body,
        )
        return true
    }

    // -------------------------------------------------------------------------
    // 4. Generic Android OS Notifications
    // -------------------------------------------------------------------------

    private fun resolveChannelId(raw: String?): String {
        val clean = raw?.trim().orEmpty()
        return when (clean.lowercase()) {
            "", "social" -> PawPartyNotificationHelper.CHANNEL_SOCIAL
            "pets" -> PawPartyNotificationHelper.CHANNEL_PETS
            "updates" -> PawPartyNotificationHelper.CHANNEL_UPDATES
            "unread" -> PawPartyNotificationHelper.CHANNEL_UNREAD
            else -> clean
        }
    }

    fun notifyCreateChannel(optionsJson: String): Boolean {
        val obj = JSONObject(optionsJson)
        val id = obj.optString("id", "").trim()
        val name = obj.optString("name", "").trim()
        if (id.isEmpty() || name.isEmpty()) return false
        val desc = obj.optString("description", "")
        val importance = when (obj.optString("importance", "default").lowercase()) {
            "high" -> NotificationManager.IMPORTANCE_HIGH
            "low" -> NotificationManager.IMPORTANCE_LOW
            "min" -> NotificationManager.IMPORTANCE_MIN
            else -> NotificationManager.IMPORTANCE_DEFAULT
        }
        val vibrate = obj.optBoolean("vibrate", importance >= NotificationManager.IMPORTANCE_DEFAULT)
        val showBadge = obj.optBoolean("showBadge", true)
        return PawPartyNotificationHelper.createChannel(
            context = appContext,
            id = id,
            name = name,
            descriptionText = desc,
            importance = importance,
            enableVibration = vibrate,
            showBadge = showBadge,
        )
    }

    fun notifyPost(optionsJson: String): Boolean {
        val obj = JSONObject(optionsJson)
        val title = obj.optString("title", "").trim()
        val body = obj.optString("body", "").trim()
        if (title.isEmpty()) return false
        val channel = resolveChannelId(obj.optString("channel", "social"))
        val dedupKey = obj.optString("dedupKey", "").ifBlank { null }
        val openTarget = obj.optString("openTarget", "social").ifBlank { "social" }
        val explicitId = if (obj.has("id") && !obj.isNull("id")) obj.optInt("id", 0) else 0
        return PawPartyNotificationHelper.notifyGeneric(
            context = appContext,
            channelId = channel,
            title = title,
            body = body,
            openTarget = openTarget,
            dedupKey = dedupKey,
            explicitId = explicitId.takeIf { it > 0 },
        )
    }

    fun notifyCancel(id: Int) {
        PawPartyNotificationHelper.cancelNotification(appContext, id)
    }

    fun notifyMarkSeen(dedupKey: String) {
        if (dedupKey.isNotBlank()) {
            PawPartyNotificationHelper.markAlreadySeen(appContext, dedupKey)
        }
    }

    fun notifySetUnreadBadge(
        count: Int,
        languageCode: String?,
        customTitle: String? = null,
        customBody: String? = null,
    ) {
        val lang = AppLanguage.resolve(languageCode ?: "auto")
        PawPartyNotificationHelper.notifyUnreadChatBadge(appContext, count, lang, customTitle, customBody)
    }

    fun notifySetBadge(optionsJson: String): Boolean {
        val obj = JSONObject(optionsJson)
        val count = obj.optInt("count", 0)
        val lang = obj.optString("languageCode", "auto")
        val title = if (obj.has("title") && !obj.isNull("title")) obj.optString("title", "").ifBlank { null } else null
        val body = if (obj.has("body") && !obj.isNull("body")) obj.optString("body", "").ifBlank { null } else null
        notifySetUnreadBadge(count, lang, title, body)
        return true
    }

    fun notifyCanPost(channelId: String? = null): Boolean {
        val resolved = if (channelId.isNullOrBlank()) null else resolveChannelId(channelId)
        return PawPartyNotificationHelper.canPost(appContext, resolved)
    }

    // -------------------------------------------------------------------------
    // 5. Generic Local KV Storage (Isolated from Native DataStore)
    // -------------------------------------------------------------------------

    private fun kvPrefs() = appContext.getSharedPreferences(KV_PREFS_NAME, Context.MODE_PRIVATE)

    fun kvGet(key: String): String? = kvPrefs().getString(key, null)

    fun kvSet(key: String, value: String): Boolean {
        kvPrefs().edit().putString(key, value).apply()
        return true
    }

    fun kvRemove(key: String): Boolean {
        kvPrefs().edit().remove(key).apply()
        return true
    }

    fun kvGetAll(prefix: String?): String {
        val out = JSONObject()
        val pfx = prefix.orEmpty()
        kvPrefs().all.forEach { (k, v) ->
            if (pfx.isEmpty() || k.startsWith(pfx)) {
                if (v is String) out.put(k, v)
            }
        }
        return out.toString()
    }

    // -------------------------------------------------------------------------
    // 6. Generic Local Steps & Home Screen Widget
    // -------------------------------------------------------------------------

    suspend fun stepsReadRecent(days: Int): String = withContext(Dispatchers.IO) {
        val clamped = days.coerceIn(1, 365)
        val mgr = StepManager(appContext, UserPreferences(appContext))
        val status = mgr.getStatus()
        val entries = mgr.readRecentDailySteps(clamped)
        val today = TwTimeUtils.todayTw().toString()
        val dailyObj = JSONObject()
        var todaySteps = 0L
        for (entry in entries) {
            dailyObj.put(entry.date, entry.steps)
            if (entry.date == today) todaySteps = entry.steps.toLong()
        }
        JSONObject().apply {
            put("source", status.name)
            put("todaySteps", todaySteps)
            put("dailySteps", dailyObj)
        }.toString()
    }

    fun widgetUpdate(payloadJson: String): Boolean {
        return runCatching {
            val obj = JSONObject(payloadJson)
            val existing = PawPartyWidgetStore.load(appContext)
            val nextWeekly = when {
                obj.has("weeklySteps") && !obj.isNull("weeklySteps") -> obj.optInt("weeklySteps", existing.weeklySteps)
                obj.has("weeklyScore") && !obj.isNull("weeklyScore") -> obj.optInt("weeklyScore", existing.weeklySteps)
                else -> existing.weeklySteps
            }
            val next = existing.copy(
                displayName = if (obj.has("displayName") && !obj.isNull("displayName")) obj.optString("displayName", existing.displayName) else existing.displayName,
                roomId = if (obj.has("roomId") && !obj.isNull("roomId")) obj.optString("roomId", existing.roomId) else existing.roomId,
                todaySteps = if (obj.has("todaySteps") && !obj.isNull("todaySteps")) obj.optInt("todaySteps", existing.todaySteps) else existing.todaySteps,
                weeklySteps = nextWeekly,
                rank = if (obj.has("rank") && !obj.isNull("rank")) obj.optInt("rank", existing.rank) else existing.rank,
                totalPlayers = if (obj.has("totalPlayers") && !obj.isNull("totalPlayers")) obj.optInt("totalPlayers", existing.totalPlayers) else existing.totalPlayers,
                unreadChatCount = if (obj.has("unreadChatCount") && !obj.isNull("unreadChatCount")) obj.optInt("unreadChatCount", existing.unreadChatCount) else existing.unreadChatCount,
            )
            PawPartyWidgetStore.save(appContext, next)
            PawPartyWidgetProvider.requestUpdate(appContext)
            true
        }.onFailure { err ->
            Log.w(TAG, "widgetUpdate failed: ${err.message}")
        }.getOrDefault(false)
    }

    // -------------------------------------------------------------------------
    // 7. Generic Background WorkManager Control (OTA-Configurable)
    // -------------------------------------------------------------------------

    fun workGetConfig(): String {
        return JSONObject().apply {
            put("enabled", StepSyncWorker.isEnabled(appContext))
            put("intervalMinutes", StepSyncWorker.getIntervalMinutes(appContext))
        }.toString()
    }

    fun workConfigure(optionsJson: String): String {
        val obj = JSONObject(optionsJson)
        val enabled = if (obj.has("enabled") && !obj.isNull("enabled")) {
            obj.optBoolean("enabled", true)
        } else {
            StepSyncWorker.isEnabled(appContext)
        }
        val interval = if (obj.has("intervalMinutes") && !obj.isNull("intervalMinutes")) {
            obj.optLong("intervalMinutes", StepSyncWorker.DEFAULT_INTERVAL_MIN)
        } else {
            null
        }
        StepSyncWorker.configure(appContext, enabled, interval)
        return workGetConfig()
    }

    // -------------------------------------------------------------------------
    // 8. Generic Permissions, System Settings, Share, Clipboard, Haptics, Device
    // -------------------------------------------------------------------------

    suspend fun permGetStatus(): String = withContext(Dispatchers.IO) {
        val notifications = PawPartyNotificationHelper.canPost(appContext, null)
        val activityRec = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContextCompat.checkSelfPermission(
                appContext,
                Manifest.permission.ACTIVITY_RECOGNITION,
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
        val pm = appContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
        val ignoringBatteryOpt = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            pm?.isIgnoringBatteryOptimizations(appContext.packageName) == true
        } else {
            true
        }
        var healthConnect = false
        var healthBackground = false
        var healthBackgroundSupported = false
        runCatching {
            if (HealthConnectClient.getSdkStatus(appContext) == HealthConnectClient.SDK_AVAILABLE) {
                val client = HealthConnectClient.getOrCreate(appContext)
                healthBackgroundSupported = client.features.getFeatureStatus(
                    HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND,
                ) == HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
                val granted = client.permissionController.getGrantedPermissions()
                healthConnect = granted.containsAll(StepManager.HEALTH_PERMISSIONS)
                healthBackground = granted.contains(HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND)
            }
        }
        JSONObject().apply {
            put("notifications", notifications)
            put("healthConnect", healthConnect)
            put("healthBackground", healthBackground)
            put("healthBackgroundSupported", healthBackgroundSupported)
            put("activityRecognition", activityRec)
            put("ignoringBatteryOptimizations", ignoringBatteryOpt)
        }.toString()
    }

    fun permRequestHealthBackground(): Boolean {
        val cb = PawPartyBridgeHolder.onRequestHealthBackground ?: return false
        cb.invoke()
        return true
    }

    fun systemOpenSettings(target: String): Boolean {
        val intent = when (target.trim().lowercase()) {
            "notifications" -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                        putExtra(Settings.EXTRA_APP_PACKAGE, appContext.packageName)
                    }
                } else {
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                        data = Uri.fromParts("package", appContext.packageName, null)
                    }
                }
            }
            "battery" -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                } else {
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                        data = Uri.fromParts("package", appContext.packageName, null)
                    }
                }
            }
            "health_connect" -> {
                Intent("androidx.health.ACTION_HEALTH_CONNECT_SETTINGS")
            }
            else -> {
                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = Uri.fromParts("package", appContext.packageName, null)
                }
            }
        }.apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return runCatching {
            appContext.startActivity(intent)
            true
        }.getOrElse {
            // Fallback to App Details if a specialized settings action is unavailable on this ROM
            runCatching {
                val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = Uri.fromParts("package", appContext.packageName, null)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                appContext.startActivity(fallback)
                true
            }.getOrDefault(false)
        }
    }

    fun systemShare(title: String, text: String): Boolean {
        if (text.isBlank()) return false
        return runCatching {
            val send = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_TEXT, text)
                if (title.isNotBlank()) putExtra(Intent.EXTRA_SUBJECT, title)
            }
            val chooser = Intent.createChooser(send, title.ifBlank { "Share" }).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            appContext.startActivity(chooser)
            true
        }.getOrDefault(false)
    }

    fun clipboardSet(text: String): Boolean {
        return runCatching {
            val cm = appContext.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return false
            cm.setPrimaryClip(ClipData.newPlainText("PawParty", text))
            true
        }.getOrDefault(false)
    }

    @Suppress("DEPRECATION")
    fun hapticFeedback(style: String): Boolean {
        return runCatching {
            val vibrator: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vm = appContext.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                vm?.defaultVibrator
            } else {
                appContext.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            }
            if (vibrator == null || !vibrator.hasVibrator()) return false
            val (ms, amp) = when (style.trim().lowercase()) {
                "heavy" -> 35L to 220
                "medium" -> 20L to 140
                else -> 10L to 75
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createOneShot(ms, amp))
            } else {
                vibrator.vibrate(ms)
            }
            true
        }.getOrDefault(false)
    }

    fun deviceGetInfo(): String {
        return JSONObject().apply {
            put("sdkInt", Build.VERSION.SDK_INT)
            put("manufacturer", Build.MANUFACTURER ?: "")
            put("model", Build.MODEL ?: "")
            put("appVersionName", BuildConfig.VERSION_NAME)
            put("appVersionCode", BuildConfig.VERSION_CODE)
            put("contentVersion", BuildConfig.CONTENT_VERSION)
            put("timezone", TimeZone.getDefault().id)
            put("locale", Locale.getDefault().toLanguageTag())
        }.toString()
    }

    fun audioSetVolume(volume: Double): Boolean {
        PawPartyBridgeHolder.getViewModel()?.setBgmVolume(volume.toFloat()) ?: return false
        return true
    }

    // -------------------------------------------------------------------------
    // Generic Extensible RPC Dispatcher (v4.35+ — Pure Native SDK/OS Bindings)
    // Zero business logic or retry policy; OTA JS owns all orchestration.
    // -------------------------------------------------------------------------

    suspend fun platformCall(op: String, argsJson: String?, activity: Activity? = null): String {
        val args = if (argsJson.isNullOrBlank()) JSONObject() else JSONObject(argsJson)
        return when (op.trim()) {
            "fs.enableNetwork" -> fsLifecycleMutex.withLock {
                withTimeout(FS_OP_TIMEOUT_MS) {
                    requireDb().enableNetwork().await()
                    JSONObject().put("ok", true).toString()
                }
            }
            "fs.disableNetwork" -> fsLifecycleMutex.withLock {
                withTimeout(FS_OP_TIMEOUT_MS) {
                    requireDb().disableNetwork().await()
                    JSONObject().put("ok", true).toString()
                }
            }
            "fs.waitForPendingWrites" -> fsLifecycleMutex.withLock {
                withTimeout(FS_OP_TIMEOUT_MS) {
                    requireDb().waitForPendingWrites().await()
                    JSONObject().put("ok", true).toString()
                }
            }
            "fs.clearPersistence" -> fsLifecycleMutex.withLock {
                withTimeout(FS_OP_TIMEOUT_MS) {
                    fsUnlistenAll()
                    PawPartyBridgeHolder.getViewModel()?.cancelFirestoreObservers()
                    kotlinx.coroutines.delay(150L)
                    val db = requireDb()
                    db.terminate().await()
                    db.clearPersistence().await()
                    JSONObject().put("ok", true).toString()
                }
            }
            "fs.getDocWithSource" -> withTimeout(FS_OP_TIMEOUT_MS) {
                repo.ensureSignedIn()
                val path = validateDocPath(args.optString("path", ""))
                val src = when (args.optString("source", "default").lowercase(Locale.US)) {
                    "server" -> Source.SERVER
                    "cache" -> Source.CACHE
                    else -> Source.DEFAULT
                }
                val snap = requireDb().document(path).get(src).await()
                JSONObject().apply {
                    put("exists", snap.exists())
                    put("id", snap.id)
                    put("fromCache", snap.metadata.isFromCache)
                    put("data", if (snap.exists()) mapToJson(snap.data) else JSONObject.NULL)
                }.toString()
            }
            "auth.config" -> {
                val configured = isFirebaseReady()
                val opts = if (configured) runCatching { FirebaseApp.getInstance().options }.getOrNull() else null
                JSONObject().apply {
                    put("configured", configured)
                    put("projectId", opts?.projectId ?: "")
                    put("apiKey", opts?.apiKey ?: "")
                    put("appId", opts?.applicationId ?: "")
                }.toString()
            }
            "net.status" -> {
                val cm = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
                val net = cm?.activeNetwork
                val caps = if (net != null) cm.getNetworkCapabilities(net) else null
                val transport = when {
                    caps == null -> "none"
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) -> "vpn"
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "cellular"
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "ethernet"
                    else -> "other"
                }
                val linkProps = if (net != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    runCatching { cm.getLinkProperties(net) }.getOrNull()
                } else {
                    null
                }
                JSONObject().apply {
                    put("connected", caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true)
                    put("validated", caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true)
                    put("metered", cm?.isActiveNetworkMetered == true)
                    put("transport", transport)
                    put(
                        "privateDnsActive",
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) linkProps?.isPrivateDnsActive == true else false,
                    )
                }.toString()
            }
            "net.getPolicy" -> {
                HappyEyeballsDnsNameResolverProvider.getPolicy().toJson().toString()
            }
            "net.setPolicy" -> {
                val applied = HappyEyeballsDnsNameResolverProvider.updatePolicy(appContext, args)
                JSONObject().apply {
                    put("ok", true)
                    put("policy", applied.toJson())
                }.toString()
            }
            "net.clearDnsCache" -> {
                HappyEyeballsDnsNameResolverProvider.clearAllCaches()
                JSONObject().put("ok", true).toString()
            }
            "net.diagnostics" -> {
                HappyEyeballsDnsNameResolverProvider.getDiagnosticsJson().toString()
            }
            "img.clearCache" -> withContext(Dispatchers.IO) {
                val url = args.optString("url", "").trim()
                val scope = args.optString("scope", "all").trim().lowercase(Locale.US)
                val pipeline = runCatching { Fresco.getImagePipeline() }.getOrNull()
                if (pipeline != null) {
                    if (url.isNotEmpty()) {
                        runCatching { pipeline.evictFromCache(Uri.parse(url)) }
                    } else {
                        when (scope) {
                            "memory" -> runCatching { pipeline.clearMemoryCaches() }
                            "disk" -> runCatching { pipeline.clearDiskCaches() }
                            else -> runCatching { pipeline.clearCaches() }
                        }
                    }
                }
                JSONObject().put("ok", pipeline != null).put("scope", if (url.isNotEmpty()) "url" else scope).toString()
            }
            "img.prefetch" -> withContext(Dispatchers.IO) {
                val urlsArr = args.optJSONArray("urls")
                val pipeline = runCatching { Fresco.getImagePipeline() }.getOrNull()
                var requested = 0
                if (pipeline != null && urlsArr != null) {
                    val max = minOf(urlsArr.length(), 64)
                    for (i in 0 until max) {
                        val u = urlsArr.optString(i, "").trim()
                        if (u.startsWith("https://") || u.startsWith("http://")) {
                            runCatching {
                                pipeline.prefetchToDiskCache(ImageRequest.fromUri(u), appContext)
                                requested++
                            }
                        }
                    }
                }
                JSONObject().put("ok", pipeline != null).put("requested", requested).toString()
            }
            "img.stats" -> withContext(Dispatchers.IO) {
                val cacheDir = File(appContext.cacheDir, "image_cache")
                var fileCount = 0
                var totalBytes = 0L
                if (cacheDir.exists()) {
                    cacheDir.walkTopDown().filter { it.isFile }.forEach { f ->
                        fileCount++
                        totalBytes += f.length()
                    }
                }
                JSONObject().apply {
                    put("fileCount", fileCount)
                    put("totalBytes", totalBytes)
                }.toString()
            }
            "sync.getConfig" -> {
                val (qStart, qEnd) = StepSyncWorker.getQuietHours(appContext)
                JSONObject().apply {
                    put("enabled", StepSyncWorker.isEnabled(appContext))
                    put("intervalMinutes", StepSyncWorker.getIntervalMinutes(appContext))
                    put("quietStartHour", qStart ?: JSONObject.NULL)
                    put("quietEndHour", qEnd ?: JSONObject.NULL)
                }.toString()
            }
            "sync.configure" -> {
                val enabled = if (args.has("enabled") && !args.isNull("enabled")) {
                    args.optBoolean("enabled", true)
                } else {
                    StepSyncWorker.isEnabled(appContext)
                }
                val interval = if (args.has("intervalMinutes") && !args.isNull("intervalMinutes")) {
                    args.optLong("intervalMinutes", StepSyncWorker.DEFAULT_INTERVAL_MIN)
                } else {
                    null
                }
                StepSyncWorker.configure(appContext, enabled, interval)
                if (args.has("quietStartHour") || args.has("quietEndHour")) {
                    val (curStart, curEnd) = StepSyncWorker.getQuietHours(appContext)
                    val qStart = when {
                        !args.has("quietStartHour") -> curStart
                        args.isNull("quietStartHour") -> null
                        else -> args.optInt("quietStartHour", -1).takeIf { it in 0..23 }
                    }
                    val qEnd = when {
                        !args.has("quietEndHour") -> curEnd
                        args.isNull("quietEndHour") -> null
                        else -> args.optInt("quietEndHour", -1).takeIf { it in 0..23 }
                    }
                    StepSyncWorker.setQuietHours(appContext, qStart, qEnd)
                }
                val (qStart, qEnd) = StepSyncWorker.getQuietHours(appContext)
                JSONObject().apply {
                    put("ok", true)
                    put("enabled", StepSyncWorker.isEnabled(appContext))
                    put("intervalMinutes", StepSyncWorker.getIntervalMinutes(appContext))
                    put("quietStartHour", qStart ?: JSONObject.NULL)
                    put("quietEndHour", qEnd ?: JSONObject.NULL)
                }.toString()
            }
            "sync.triggerNow" -> {
                StepSyncWorker.triggerNow(appContext)
                JSONObject().put("ok", true).toString()
            }
            "ota.getConfig" -> {
                JSONObject().apply {
                    put("manifestUrl", OtaBundleManager.getManifestUrl(appContext))
                    put("defaultManifestUrl", OtaBundleManager.DEFAULT_MANIFEST_URL)
                    put("activeVersion", OtaBundleManager.getActiveBundleVersion(appContext))
                    put("isUsingOta", OtaBundleManager.isUsingOtaBundle(appContext))
                    put("nativeVersionCode", BuildConfig.VERSION_CODE)
                }.toString()
            }
            "ota.configure" -> {
                val url = if (args.optBoolean("reset", false) || args.isNull("manifestUrl")) {
                    null
                } else {
                    args.optString("manifestUrl", "").trim().ifBlank { null }
                }
                val appliedUrl = OtaBundleManager.setManifestUrl(appContext, url)
                JSONObject().apply {
                    put("ok", true)
                    put("manifestUrl", appliedUrl)
                }.toString()
            }
            "ota.rollback" -> {
                OtaBundleManager.clearActiveOta(appContext)
                JSONObject().apply {
                    put("ok", true)
                    put("activeVersion", OtaBundleManager.getActiveBundleVersion(appContext))
                }.toString()
            }
            "notify.getTemplates" -> {
                PawPartyNotificationHelper.getFcmTemplatesJson(appContext)
            }
            "notify.setTemplates" -> {
                val templatesObj = args.optJSONObject("templates")
                val raw = if (args.optBoolean("reset", false) || templatesObj == null) {
                    null
                } else {
                    templatesObj.toString()
                }
                PawPartyNotificationHelper.setFcmTemplatesJson(appContext, raw)
                JSONObject().apply {
                    put("ok", true)
                    put("templates", JSONObject(PawPartyNotificationHelper.getFcmTemplatesJson(appContext)))
                }.toString()
            }
            "diag.logTail" -> withTimeout(4_000L) {
                withContext(Dispatchers.IO) {
                    val maxLines = args.optInt("maxLines", 40).coerceIn(1, 200)
                    val filter = args.optString("filter", "").trim()
                    val fetchLines = if (filter.isNotEmpty()) (maxLines * 8).coerceAtMost(1000) else maxLines
                    val pid = Process.myPid().toString()
                    val lines = runCatching {
                        val proc = ProcessBuilder("logcat", "-d", "-t", fetchLines.toString(), "--pid=$pid")
                            .redirectErrorStream(true)
                            .start()
                        try {
                            val text = proc.inputStream.bufferedReader().use { it.readText() }
                            proc.waitFor(2, TimeUnit.SECONDS)
                            text.lineSequence()
                                .filter { it.isNotBlank() && (filter.isEmpty() || it.contains(filter, ignoreCase = true)) }
                                .toList()
                                .takeLast(maxLines)
                        } finally {
                            proc.destroyForcibly()
                        }
                    }.getOrDefault(emptyList())
                    JSONObject().apply {
                        put("pid", pid)
                        put("lines", JSONArray(lines))
                    }.toString()
                }
            }
            "system.setBars" -> withContext(Dispatchers.Main) {
                val act = activity ?: return@withContext JSONObject().put("ok", false).put("reason", "no_activity").toString()
                val win = act.window ?: return@withContext JSONObject().put("ok", false).put("reason", "no_window").toString()
                val statusHex = args.optString("statusBarColor", "").trim()
                val navHex = args.optString("navBarColor", "").trim()
                @Suppress("DEPRECATION")
                if (statusHex.isNotEmpty()) {
                    runCatching { win.statusBarColor = Color.parseColor(statusHex) }
                }
                @Suppress("DEPRECATION")
                if (navHex.isNotEmpty()) {
                    runCatching { win.navigationBarColor = Color.parseColor(navHex) }
                }
                val ctrl = WindowCompat.getInsetsController(win, win.decorView)
                if (args.has("lightStatusIcons")) {
                    // lightStatusIcons = true means dark icons on a light background
                    ctrl.isAppearanceLightStatusBars = args.optBoolean("lightStatusIcons", true)
                }
                if (args.has("lightNavIcons")) {
                    ctrl.isAppearanceLightNavigationBars = args.optBoolean("lightNavIcons", true)
                }
                JSONObject().put("ok", true).toString()
            }
            "screen.setShader" -> withContext(Dispatchers.Main) {
                val act = activity ?: return@withContext JSONObject()
                    .put("ok", false)
                    .put("applied", false)
                    .put("supported", Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU)
                    .put("reason", "no_activity")
                    .toString()
                val targetName = args.optString("target", "content").trim().lowercase(Locale.US)
                val targetView: android.view.View? = if (targetName == "decor") {
                    act.window?.decorView
                } else {
                    act.findViewById(android.R.id.content)
                }
                if (targetView == null) {
                    return@withContext JSONObject()
                        .put("ok", false)
                        .put("applied", false)
                        .put("supported", Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU)
                        .put("reason", "no_target_view")
                        .toString()
                }
                val enabled = args.optBoolean("enabled", false)
                val agsl = args.optString("agsl", "").ifBlank { null }
                val inputName = args.optString("inputName", "content").ifBlank { "content" }
                val uniforms = args.optJSONObject("uniforms")
                val res = AgslShaderHelper.applyEffect(
                    view = targetView,
                    enabled = enabled,
                    agslSource = agsl,
                    inputName = inputName,
                    uniforms = uniforms,
                )
                JSONObject().apply {
                    put("ok", res.ok)
                    put("applied", res.applied)
                    put("supported", res.supported)
                    put("sdkInt", Build.VERSION.SDK_INT)
                    if (res.error != null) put("error", res.error)
                }.toString()
            }
            "clipboard.get" -> withContext(Dispatchers.Main) {
                val cm = appContext.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                val text = cm?.primaryClip?.takeIf { it.itemCount > 0 }
                    ?.getItemAt(0)?.coerceToText(appContext)?.toString().orEmpty()
                JSONObject().put("text", text).toString()
            }
            "sfx.play" -> withContext(Dispatchers.IO) {
                val tone = args.optString("tone", "pop").lowercase(Locale.US).trim()
                val vol = args.optDouble("volume", 0.35).toFloat().coerceIn(0f, 1f)
                playSynthesizedSfx(tone, vol)
                JSONObject().put("ok", true).put("tone", tone).toString()
            }
            "media.saveImage" -> withContext(Dispatchers.IO) {
                val bytes = resolveMediaBytes(args)
                    ?: throw IllegalArgumentException("Missing valid base64 or url for media.saveImage")
                val mime = args.optString("mimeType", "image/png").trim().ifBlank { "image/png" }
                val ext = when {
                    mime.contains("webp") -> "webp"
                    mime.contains("jpeg") || mime.contains("jpg") -> "jpg"
                    else -> "png"
                }
                val rawName = args.optString("filename", "pawparty_${System.currentTimeMillis()}.$ext")
                    .replace(Regex("[^A-Za-z0-9._-]"), "_")
                val finalName = if (rawName.contains('.')) rawName else "$rawName.$ext"
                val values = ContentValues().apply {
                    put(MediaStore.Images.Media.DISPLAY_NAME, finalName)
                    put(MediaStore.Images.Media.MIME_TYPE, mime)
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/PawParty")
                        put(MediaStore.Images.Media.IS_PENDING, 1)
                    }
                }
                val resolver = appContext.contentResolver
                val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                    ?: throw IllegalStateException("MediaStore insert failed")
                try {
                    resolver.openOutputStream(uri)?.use { it.write(bytes) }
                        ?: throw IllegalStateException("Failed to open MediaStore output stream")
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        values.clear()
                        values.put(MediaStore.Images.Media.IS_PENDING, 0)
                        resolver.update(uri, values, null, null)
                    }
                } catch (t: Throwable) {
                    runCatching { resolver.delete(uri, null, null) }
                    throw t
                }
                JSONObject().put("ok", true).put("uri", uri.toString()).put("filename", finalName).toString()
            }
            "share.image" -> withContext(Dispatchers.IO) {
                val bytes = resolveMediaBytes(args)
                    ?: throw IllegalArgumentException("Missing valid base64 or url for share.image")
                val mime = args.optString("mimeType", "image/png").trim().ifBlank { "image/png" }
                val ext = when {
                    mime.contains("webp") -> "webp"
                    mime.contains("jpeg") || mime.contains("jpg") -> "jpg"
                    else -> "png"
                }
                val dir = File(appContext.cacheDir, "shared_media").apply { mkdirs() }
                // Clean up stale shared files (>5 files)
                dir.listFiles()?.sortedByDescending { it.lastModified() }?.drop(5)?.forEach { it.delete() }
                val file = File(dir, "share_${System.currentTimeMillis()}.$ext")
                file.writeBytes(bytes)
                val uri = FileProvider.getUriForFile(appContext, "${appContext.packageName}.fileprovider", file)
                val text = args.optString("text", "")
                val title = args.optString("title", "PawParty")
                withContext(Dispatchers.Main) {
                    val intent = Intent(Intent.ACTION_SEND).apply {
                        type = mime
                        putExtra(Intent.EXTRA_STREAM, uri)
                        clipData = ClipData.newRawUri("", uri)
                        if (text.isNotBlank()) putExtra(Intent.EXTRA_TEXT, text)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    val chooser = Intent.createChooser(intent, title).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    appContext.startActivity(chooser)
                }
                JSONObject().put("ok", true).toString()
            }
            else -> throw IllegalArgumentException("Unknown platformCall op: $op")
        }
    }

    private fun resolveMediaBytes(args: JSONObject): ByteArray? {
        val maxBytes = 16 * 1024 * 1024
        val b64 = args.optString("base64", "").trim()
        if (b64.isNotEmpty()) {
            val clean = b64.substringAfter("base64,", b64)
            if (clean.length > (maxBytes * 4) / 3 + 16) return null
            return runCatching { Base64.decode(clean, Base64.DEFAULT) }.getOrNull()
        }
        val urlStr = args.optString("url", "").trim()
        if (urlStr.startsWith("https://") || urlStr.startsWith("http://")) {
            return runCatching {
                val client = HappyEyeballsDnsNameResolverProvider.sharedHttpClient(
                    connectTimeoutMs = 8_000L,
                    readTimeoutMs = 10_000L,
                    followRedirects = true,
                )
                val req = Request.Builder().url(urlStr).get().build()
                client.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) return@runCatching null
                    val body = resp.body ?: return@runCatching null
                    val cl = body.contentLength()
                    if (cl > maxBytes) return@runCatching null
                    body.byteStream().use { inp ->
                        val out = java.io.ByteArrayOutputStream()
                        val buf = ByteArray(16 * 1024)
                        var total = 0
                        while (true) {
                            val n = inp.read(buf)
                            if (n <= 0) break
                            total += n
                            if (total > maxBytes) return@runCatching null
                            out.write(buf, 0, n)
                        }
                        out.toByteArray()
                    }
                }
            }.getOrNull()
        }
        return null
    }

    private suspend fun playSynthesizedSfx(tone: String, volume: Float) {
        if (volume <= 0.001f) return
        sfxSemaphore.withPermit {
            runCatching {
                val sampleRate = 22050
                val notes: List<Pair<Double, Int>> = when (tone) {
                    "tap" -> listOf(520.0 to 35)
                    "page" -> listOf(380.0 to 40, 560.0 to 45)
                    "heart" -> listOf(587.33 to 55, 880.0 to 90)
                    "chime" -> listOf(659.25 to 70, 987.77 to 110)
                    "sparkle" -> listOf(783.99 to 55, 1046.5 to 60, 1318.5 to 95)
                    "fanfare" -> listOf(523.25 to 75, 659.25 to 75, 783.99 to 80, 1046.5 to 170)
                    else -> listOf(440.0 to 45, 660.0 to 65) // "pop"
                }
                val totalSamples = notes.sumOf { (it.second * sampleRate) / 1000 }
                val pcm = ShortArray(totalSamples)
                var cursor = 0
                for ((freq, durMs) in notes) {
                    val count = (durMs * sampleRate) / 1000
                    for (i in 0 until count) {
                        val t = i.toDouble() / sampleRate
                        val env = when {
                            i < count * 0.1 -> i / (count * 0.1)
                            else -> (1.0 - (i - count * 0.1) / (count * 0.9)).coerceIn(0.0, 1.0)
                        }
                        val sample = sin(2.0 * PI * freq * t) * env * volume * Short.MAX_VALUE
                        if (cursor < pcm.size) {
                            pcm[cursor++] = sample.toInt().coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
                        }
                    }
                }
                val minBuf = AudioTrack.getMinBufferSize(
                    sampleRate,
                    AudioFormat.CHANNEL_OUT_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                ).coerceAtLeast(pcm.size * 2)
                val track = AudioTrack.Builder()
                    .setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_GAME)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build(),
                    )
                    .setAudioFormat(
                        AudioFormat.Builder()
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setSampleRate(sampleRate)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                            .build(),
                    )
                    .setTransferMode(AudioTrack.MODE_STATIC)
                    .setBufferSizeInBytes(minBuf)
                    .build()
                try {
                    track.write(pcm, 0, pcm.size)
                    track.play()
                    delay((totalSamples * 1000L / sampleRate) + 40L)
                } finally {
                    runCatching { track.stop() }
                    runCatching { track.release() }
                }
            }
        }
    }

    // -------------------------------------------------------------------------
    // JSON <-> Firestore Conversion Helpers
    // -------------------------------------------------------------------------

    private fun jsonToMap(obj: JSONObject): Map<String, Any?> {
        val out = LinkedHashMap<String, Any?>()
        val keys = obj.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            out[k] = jsonValueToFirestore(obj.get(k))
        }
        return out
    }

    private fun jsonValueToFirestore(value: Any?): Any? {
        if (value == null || value === JSONObject.NULL) return null
        return when (value) {
            is JSONObject -> {
                when {
                    value.length() == 1 && value.optString("__ts") == "server" -> FieldValue.serverTimestamp()
                    value.length() == 1 && value.has("__ts_ms") -> Timestamp(Date(value.optLong("__ts_ms")))
                    value.length() == 1 && value.optBoolean("__del", false) -> FieldValue.delete()
                    value.length() == 1 && value.has("__inc") -> {
                        val raw = value.get("__inc")
                        if (raw is Double || raw is Float) FieldValue.increment((raw as Number).toDouble())
                        else FieldValue.increment((raw as Number).toLong())
                    }
                    value.length() == 1 && value.has("__union") -> {
                        val arr = value.optJSONArray("__union") ?: JSONArray()
                        val items = Array<Any?>(arr.length()) { idx -> jsonValueToFirestore(arr.get(idx)) }
                        FieldValue.arrayUnion(*items)
                    }
                    value.length() == 1 && value.has("__remove") -> {
                        val arr = value.optJSONArray("__remove") ?: JSONArray()
                        val items = Array<Any?>(arr.length()) { idx -> jsonValueToFirestore(arr.get(idx)) }
                        FieldValue.arrayRemove(*items)
                    }
                    else -> jsonToMap(value)
                }
            }
            is JSONArray -> {
                val list = ArrayList<Any?>(value.length())
                for (i in 0 until value.length()) {
                    list.add(jsonValueToFirestore(value.get(i)))
                }
                list
            }
            else -> value
        }
    }

    private fun mapToJson(map: Map<String, Any?>?): JSONObject {
        val out = JSONObject()
        map?.forEach { (k, v) -> out.put(k, firestoreValueToJson(v)) }
        return out
    }

    private fun firestoreValueToJson(value: Any?): Any {
        if (value == null) return JSONObject.NULL
        return when (value) {
            is Timestamp -> value.toDate().time
            is Date -> value.time
            is Map<*, *> -> {
                val obj = JSONObject()
                value.forEach { (k, v) ->
                    if (k is String) obj.put(k, firestoreValueToJson(v))
                }
                obj
            }
            is List<*> -> {
                val arr = JSONArray()
                value.forEach { arr.put(firestoreValueToJson(it)) }
                arr
            }
            else -> value
        }
    }
}
