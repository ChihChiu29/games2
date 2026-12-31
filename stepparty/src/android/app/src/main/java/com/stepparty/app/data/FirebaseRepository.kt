package com.stepparty.app.data

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.SetOptions
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.tasks.await
import java.time.LocalDate
import java.util.Date
import java.util.Locale

/**
 * Cloud Firestore + Firebase Anonymous Auth repository (Spark Free Tier).
 *
 * Schema:
 * - users/{uid}                                 (self-only profile)
 * - users/{uid}/stepYears/{yyyy}                (self-only daily step map, 730-day retention)
 * - rooms/{roomId}/members/{uid}                (live Play Mode members; real-time listener)
 * - rooms/{roomId}/weekEntries/{weekStart}_{uid}(past & current weekly totals for Room History)
 */
class FirebaseRepository(private val context: Context) {

    companion object {
        /** 14-day TTL for in-transit player-to-player postcards & rejection notices. */
        private const val TRANSIT_TTL_MS = 14L * 86_400_000L
        /** 180-day (~6-month) TTL for all player data (refreshed while player stays active). */
        private const val PLAYER_TTL_MS = 180L * 86_400_000L
        /** Refresh an existing player doc's TTL only if >7 days have elapsed (keeps Spark writes minimal). */
        private const val TTL_REFRESH_THRESHOLD_MS = 173L * 86_400_000L
    }

    private fun transitExpireAt(nowMs: Long = System.currentTimeMillis()): Timestamp =
        Timestamp(Date(nowMs + TRANSIT_TTL_MS))

    private fun playerExpireAt(nowMs: Long = System.currentTimeMillis()): Timestamp =
        Timestamp(Date(nowMs + PLAYER_TTL_MS))

    private fun needsPlayerTtlRefresh(doc: DocumentSnapshot, nowMs: Long): Boolean {
        val ts = doc.getTimestamp("expireAt") ?: return true
        return ts.toDate().time < nowMs + TTL_REFRESH_THRESHOLD_MS
    }

    fun isConfigured(): Boolean {
        return runCatching {
            FirebaseApp.getApps(context).isNotEmpty() || FirebaseApp.initializeApp(context) != null
        }.getOrDefault(false)
    }

    private fun requireAuth(): FirebaseAuth {
        if (!isConfigured()) {
            error("Firebase not configured (place google-services.json in app/ and rebuild)")
        }
        return FirebaseAuth.getInstance()
    }

    private fun requireDb(): FirebaseFirestore {
        if (!isConfigured()) {
            error("Firebase not configured (place google-services.json in app/ and rebuild)")
        }
        return FirebaseFirestore.getInstance()
    }

    fun normalizeRoomId(raw: String): String {
        val cleaned = raw.trim().uppercase().replace("/", "").replace("\\", "").take(32)
        require(cleaned.isNotEmpty()) { "Room ID cannot be empty" }
        return cleaned
    }

    private val authMutex = kotlinx.coroutines.sync.Mutex()
    @Volatile private var cachedPushRelayUrl: String? = null
    @Volatile private var cachedPushRelayFetchedAtMs: Long = 0L

    /** Signs in anonymously if needed (single-flight mutex) and returns the persistent device UID. */
    suspend fun ensureSignedIn(): String {
        val auth = requireAuth()
        auth.currentUser?.uid?.let { return it }
        return authMutex.withLock {
            auth.currentUser?.uid?.let { return@withLock it }
            val result = auth.signInAnonymously().await()
            result.user?.uid ?: error("Firebase anonymous sign-in failed")
        }
    }

    /** Saves this device's FCM registration token to user doc and active room member doc for ~1s push delivery. */
    suspend fun saveFcmToken(roomId: String, token: String) {
        if (token.isBlank()) return
        val uid = ensureSignedIn()
        val db = requireDb()
        runCatching {
            db.collection("users").document(uid)
                .set(mapOf("fcmToken" to token, "fcmUpdatedAtMs" to System.currentTimeMillis()), SetOptions.merge())
                .await()
        }
        if (roomId.isNotBlank()) {
            val cleanRoom = normalizeRoomId(roomId)
            runCatching {
                db.collection("rooms").document(cleanRoom)
                    .collection("members").document(uid)
                    .update("fcmToken", token)
                    .await()
            }
        }
    }

    /** Reads server-driven FCM push relay URL from `appConfig/push.relayUrl` (cached 10 min; null if not configured). */
    private suspend fun getPushRelayUrl(): String? {
        val now = System.currentTimeMillis()
        if (now - cachedPushRelayFetchedAtMs < 10 * 60 * 1000L) {
            return cachedPushRelayUrl
        }
        return runCatching {
            val doc = requireDb().collection("appConfig").document("push").get().await()
            val url = doc.getString("relayUrl")?.trim()?.takeIf { it.startsWith("https://") }
            cachedPushRelayUrl = url
            cachedPushRelayFetchedAtMs = now
            url
        }.getOrNull()
    }

    /** Best-effort trigger of the $0/month Cloudflare FCM push relay (no-op if `appConfig/push.relayUrl` is unset). */
    suspend fun triggerPushRelay(
        roomId: String,
        targetEvents: List<Pair<String, String>>,
        type: String,
        fromName: String,
        preview: String,
        openTarget: String = if (type == "postcard") "postcard" else "social",
        title: String? = null,
        body: String? = null,
    ) {
        val cleanTargets = targetEvents
            .filter { (uid, evId) -> uid.isNotBlank() && evId.isNotBlank() }
            .distinctBy { it.first }
            .take(20)
        if (roomId.isBlank() || cleanTargets.isEmpty()) return
        val relayUrl = getPushRelayUrl() ?: return
        val idToken = runCatching { requireAuth().currentUser?.getIdToken(false)?.await()?.token }.getOrNull() ?: return
        val cleanRoom = normalizeRoomId(roomId)
        val targetsJson = org.json.JSONArray().apply {
            cleanTargets.forEach { (uid, evId) ->
                put(
                    org.json.JSONObject().apply {
                        put("uid", uid)
                        put("eventId", evId.take(64))
                    },
                )
            }
        }
        val payload = org.json.JSONObject().apply {
            put("roomId", cleanRoom)
            put("targets", targetsJson)
            put("type", type)
            put("fromName", fromName.take(32))
            put("preview", preview.take(80))
            put("openTarget", openTarget)
            if (!title.isNullOrBlank()) put("title", title.take(80))
            if (!body.isNullOrBlank()) put("body", body.take(160))
        }.toString()
        kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
            runCatching {
                val client = com.stepparty.app.net.HappyEyeballsDnsNameResolverProvider.sharedHttpClient(
                    connectTimeoutMs = 5_000L,
                    readTimeoutMs = 5_000L,
                    writeTimeoutMs = 5_000L,
                    followRedirects = true,
                )
                val mediaType = with(okhttp3.MediaType.Companion) {
                    "application/json; charset=utf-8".toMediaType()
                }
                val body = with(okhttp3.RequestBody.Companion) {
                    payload.toRequestBody(mediaType)
                }
                val req = okhttp3.Request.Builder()
                    .url(relayUrl)
                    .header("Authorization", "Bearer $idToken")
                    .header("Content-Type", "application/json")
                    .post(body)
                    .build()
                client.newCall(req).execute().use { it.code }
            }
        }
    }

    /**
     * Saves the user's profile, joins [newRoomId], and removes them from [oldRoomId] if changed.
     */
    suspend fun saveProfileAndJoinRoom(
        displayName: String,
        avatarType: String,
        avatarId: String,
        avatarBase64: String?,
        avatarFrame1Url: String? = null,
        avatarFrame2Url: String? = null,
        customMessages: List<String>,
        newRoomId: String,
        oldRoomId: String? = null,
    ): String {
        val uid = ensureSignedIn()
        val db = requireDb()
        val cleanName = displayName.trim().take(32)
        require(cleanName.isNotEmpty()) { "Display name cannot be empty" }
        val cleanRoom = normalizeRoomId(newRoomId)
        val cleanMsgs = customMessages.take(5).map { it.trim().take(60) }
        val nonBlankMsgs = cleanMsgs.filter { it.isNotEmpty() }
        val nowMs = System.currentTimeMillis()

        // Enforce 7-day rejoin cooldown if the user was kicked from [cleanRoom]
        val remainingBan = getKickBanRemainingMs(cleanRoom, nowMs)
        if (remainingBan > 0L) {
            throw KickCooldownException(cleanRoom, remainingBan)
        }
        // Clean up expired kick doc if present so the room rejoins cleanly
        runCatching {
            val kickRef = db.collection("rooms").document(cleanRoom).collection("kicks").document(uid)
            val kickSnap = kickRef.get().await()
            if (kickSnap.exists()) {
                kickRef.delete().await()
            }
        }
        val today = TwTimeUtils.todayTw()
        val wsStr = TwTimeUtils.weekStartSunday(today).toString()
        val todayStr = today.toString()

        // 1. Update self-only user profile doc
        val userDoc = mapOf(
            "userId" to uid,
            "displayName" to cleanName,
            "avatarType" to avatarType,
            "avatarId" to avatarId,
            "avatarBase64" to (if (avatarType == "custom") avatarBase64 else null),
            "avatarFrame1Url" to (if (avatarType == "preset") avatarFrame1Url else null),
            "avatarFrame2Url" to (if (avatarType == "preset") avatarFrame2Url else null),
            "customMessages" to cleanMsgs,
            "roomId" to cleanRoom,
            "updatedAt" to nowMs,
            "expireAt" to playerExpireAt(nowMs),
        )
        db.collection("users").document(uid).set(userDoc, SetOptions.merge()).await()

        // 2. Remove from previous room if switching rooms
        val cleanOld = oldRoomId?.trim()?.uppercase()?.replace("/", "")?.replace("\\", "")
        if (!cleanOld.isNullOrBlank() && cleanOld != cleanRoom) {
            runCatching {
                db.collection("rooms").document(cleanOld)
                    .collection("members").document(uid)
                    .delete().await()
            }
        }

        // 3. Preserve existing weeklySteps/todaySteps if already in this room for current week
        val memberRef = db.collection("rooms").document(cleanRoom)
            .collection("members").document(uid)
        val existing = runCatching { memberRef.get().await() }.getOrNull()
        val existingWs = existing?.getString("weekStart")
        val existingWeekly = if (existingWs == wsStr) (existing.getLong("weeklySteps") ?: 0L) else 0L
        val existingTodayDate = existing?.getString("todayDate")
        val existingToday = if (existingTodayDate == todayStr) (existing.getLong("todaySteps") ?: 0L) else 0L

        val memberDoc = mutableMapOf<String, Any?>(
            "userId" to uid,
            "displayName" to cleanName,
            "avatarType" to avatarType,
            "avatarId" to avatarId,
            "avatarBase64" to (if (avatarType == "custom") avatarBase64 else null),
            "avatarFrame1Url" to (if (avatarType == "preset") avatarFrame1Url else null),
            "avatarFrame2Url" to (if (avatarType == "preset") avatarFrame2Url else null),
            "customMessages" to nonBlankMsgs,
            "weekStart" to wsStr,
            "weeklySteps" to existingWeekly,
            "todayDate" to todayStr,
            "todaySteps" to existingToday,
            "updatedAt" to nowMs,
            "expireAt" to playerExpireAt(nowMs),
        )
        // On Sunday week rollover, reset rawWeeklySteps to 0 so last week's raw total never blocks new-week deltas
        if (existing != null && existing.exists() && existingWs != wsStr) {
            memberDoc["rawWeeklySteps"] = 0L
        }
        memberRef.set(memberDoc, SetOptions.merge()).await()
        return uid
    }

    /**
     * Merges daily steps into self-only per-year docs (monotonic MAX, 730-day retention),
     * then updates the user's current week total in rooms/{roomId}/members/{uid}
     * and weekly history entries in rooms/{roomId}/weekEntries/{weekStart}_{uid}.
     */
    suspend fun syncDailySteps(
        profile: LocalProfile,
        entries: List<DailyStepEntry>,
        resolveBoostForNewSteps: suspend (newRawStepDelta: Int) -> Int = { 0 },
    ) {
        if (profile.roomId.isBlank()) return
        val uid = ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(profile.roomId)

        val today = TwTimeUtils.todayTw()
        val cutoff = TwTimeUtils.retentionCutoffDate(today)
        val maxFuture = today.plusDays(1)
        val currentWs = TwTimeUtils.weekStartSunday(today)
        val currentWe = TwTimeUtils.weekEndSaturday(currentWs)

        // Filter valid entries within 2-year retention window
        val validEntries = entries.mapNotNull { e ->
            val d = runCatching { LocalDate.parse(e.date) }.getOrNull() ?: return@mapNotNull null
            if (d.isBefore(cutoff) || d.isAfter(maxFuture)) return@mapNotNull null
            d to e.steps.coerceIn(0, 500_000)
        }

        // Load relevant year docs (current year and up to 2 previous years)
        val yearsToLoad = (today.year - 2..today.year).toSet() + validEntries.map { it.first.year }
        val yearMaps = mutableMapOf<Int, MutableMap<String, Int>>()
        val dirtyYears = mutableSetOf<Int>()

        val nowMs = System.currentTimeMillis()
        for (yr in yearsToLoad) {
            val snap = db.collection("users").document(uid)
                .collection("stepYears").document(yr.toString())
                .get().await()
            val rawDays = snap.get("days") as? Map<*, *>
            val parsed = mutableMapOf<String, Int>()
            var prunedAny = false
            rawDays?.forEach { (k, v) ->
                val ds = k as? String ?: return@forEach
                val d = runCatching { LocalDate.parse(ds) }.getOrNull() ?: return@forEach
                if (d.isBefore(cutoff)) {
                    prunedAny = true
                } else {
                    val steps = (v as? Number)?.toInt() ?: 0
                    parsed[ds] = steps.coerceAtLeast(0)
                }
            }
            yearMaps[yr] = parsed
            if (prunedAny || (snap.exists() && needsPlayerTtlRefresh(snap, nowMs))) {
                dirtyYears.add(yr)
            }
        }

        // Merge incoming entries with monotonic MAX
        val touchedWeeks = mutableSetOf(currentWs)
        for ((d, steps) in validEntries) {
            val ym = yearMaps.getOrPut(d.year) { mutableMapOf() }
            val ds = d.toString()
            val prev = ym[ds] ?: 0
            val merged = maxOf(prev, steps)
            if (merged != prev || !ym.containsKey(ds)) {
                ym[ds] = merged
                dirtyYears.add(d.year)
            }
            touchedWeeks.add(TwTimeUtils.weekStartSunday(d))
        }

        // Persist modified year docs (with 6-month sliding TTL)
        val playerExp = playerExpireAt(nowMs)
        for (yr in dirtyYears) {
            val ym = yearMaps[yr] ?: continue
            db.collection("users").document(uid)
                .collection("stepYears").document(yr.toString())
                .set(mapOf("days" to ym, "updatedAt" to nowMs, "expireAt" to playerExp))
                .await()
        }

        // Flatten all retained daily steps to compute exact Taiwan weekly totals
        val allDays = mutableMapOf<LocalDate, Int>()
        yearMaps.values.forEach { ym ->
            ym.forEach { (ds, s) ->
                runCatching { LocalDate.parse(ds) }.getOrNull()?.let { allDays[it] = s }
            }
        }

        fun sumWeek(ws: LocalDate): Int {
            var total = 0
            for (i in 0..6) {
                total += allDays[ws.plusDays(i.toLong())] ?: 0
            }
            return total
        }

        val rawCurrentWeeklySteps = sumWeek(currentWs)
        val memberRef = db.collection("rooms").document(cleanRoom)
            .collection("members").document(uid)
        val existingMemberSnap = runCatching { memberRef.get().await() }.getOrNull()
        val existingWs = existingMemberSnap?.getString("weekStart")
        val existingWeekly = (existingMemberSnap?.getLong("weeklySteps") ?: 0L).toInt().coerceAtLeast(0)
        val existingRawWeekly = if (existingMemberSnap?.contains("rawWeeklySteps") == true) {
            (existingMemberSnap.getLong("rawWeeklySteps") ?: 0L).toInt().coerceAtLeast(0)
        } else {
            null
        }

        val (baseBoostedWeekly, rawDelta) = PetCareEngine.computeWeeklyRawBaseline(
            existingWeekStart = existingWs,
            currentWeekStart = currentWs.toString(),
            existingWeeklySteps = existingWeekly,
            existingRawWeeklySteps = existingRawWeekly,
            rawCurrentWeeklySteps = rawCurrentWeeklySteps,
        )
        // First update equipped pet hearts using rawDelta, then get the updated pet's boost multiplier
        val petBoostPercent = resolveBoostForNewSteps(rawDelta)
        val boostedDelta = if (rawDelta > 0) PetCareEngine.applyBoostToSteps(rawDelta, petBoostPercent) else 0
        val currentWeeklySteps = baseBoostedWeekly + boostedDelta
        val nextRawWeeklySteps = if (existingWs == currentWs.toString() && existingRawWeekly != null) {
            maxOf(existingRawWeekly, rawCurrentWeeklySteps)
        } else {
            rawCurrentWeeklySteps
        }
        val todaySteps = allDays[today] ?: 0
        val nonBlankMsgs = profile.customMessages.map { it.trim() }.filter { it.isNotEmpty() }.take(5)
        val avatarB64 = if (profile.avatarType == "custom") profile.avatarBase64 else null
        val frame1Url = if (profile.avatarType == "preset") profile.avatarFrame1Url else null
        val frame2Url = if (profile.avatarType == "preset") profile.avatarFrame2Url else null

        // Update live room member doc
        val walkStreak = WalkStreakEngine.computeCurrentStreak(
            allDays.mapKeys { it.key.toString() },
            today,
        )
        val memberDoc = mapOf(
            "userId" to uid,
            "displayName" to profile.displayName.trim().take(32),
            "avatarType" to profile.avatarType,
            "avatarId" to profile.avatarId,
            "avatarBase64" to avatarB64,
            "avatarFrame1Url" to frame1Url,
            "avatarFrame2Url" to frame2Url,
            "customMessages" to nonBlankMsgs,
            "weekStart" to currentWs.toString(),
            "weeklySteps" to currentWeeklySteps,
            "rawWeeklySteps" to nextRawWeeklySteps,
            "todayDate" to today.toString(),
            "todaySteps" to todaySteps,
            "petBoostPercent" to petBoostPercent,
            "walkStreak" to walkStreak,
            "updatedAt" to nowMs,
            "expireAt" to playerExp,
        )
        memberRef.set(memberDoc, SetOptions.merge()).await()

        // Periodically refresh root users/{uid} TTL (at most once per week while active)
        runCatching {
            val userRef = db.collection("users").document(uid)
            val userSnap = userRef.get().await()
            if (userSnap.exists() && needsPlayerTtlRefresh(userSnap, nowMs)) {
                userRef.set(mapOf("expireAt" to playerExp), SetOptions.merge()).await()
            }
        }

        // Update room weekly history entries for every touched week
        val weekEntriesCol = db.collection("rooms").document(cleanRoom).collection("weekEntries")
        for (ws in touchedWeeks) {
            val rawTotal = sumWeek(ws)
            val entryId = "${ws}_${uid}"
            val wTotal = if (ws == currentWs) {
                currentWeeklySteps
            } else {
                // Never strip prior week's Pet Boost on a late post-rollover Health Connect sync
                val existingSteps = runCatching {
                    weekEntriesCol.document(entryId).get().await().getLong("weeklySteps")?.toInt() ?: 0
                }.getOrDefault(0)
                maxOf(rawTotal, existingSteps)
            }
            if (wTotal > 0 || ws == currentWs) {
                val we = TwTimeUtils.weekEndSaturday(ws)
                val entryDoc = mapOf(
                    "weekStart" to ws.toString(),
                    "weekEnd" to we.toString(),
                    "userId" to uid,
                    "displayName" to profile.displayName.trim().take(32),
                    "avatarType" to profile.avatarType,
                    "avatarId" to profile.avatarId,
                    "avatarBase64" to avatarB64,
                    "avatarFrame1Url" to frame1Url,
                    "avatarFrame2Url" to frame2Url,
                    "weeklySteps" to wTotal,
                    "updatedAt" to nowMs,
                    "expireAt" to playerExp,
                )
                weekEntriesCol.document(entryId).set(entryDoc, SetOptions.merge()).await()
            }
        }
    }

    /** Real-time listener for Play Mode room members. */
    fun observeRoomCurrent(roomId: String): Flow<RoomCurrentResponse> = callbackFlow {
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val listener = db.collection("rooms").document(cleanRoom)
            .collection("members")
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    close(error)
                    return@addSnapshotListener
                }
                val members = snapshot?.documents?.mapNotNull { parseMember(it) }.orEmpty()
                trySend(RoomRankingUtils.buildRoomCurrent(cleanRoom, members))
            }
        awaitClose { listener.remove() }
    }

    /** One-shot fetch for Play Mode room members. */
    suspend fun getRoomCurrent(roomId: String): RoomCurrentResponse {
        ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val snap = db.collection("rooms").document(cleanRoom)
            .collection("members")
            .get().await()
        val members = snap.documents.mapNotNull { parseMember(it) }
        return RoomRankingUtils.buildRoomCurrent(cleanRoom, members)
    }

    /** Fetches past weeks' rankings & weekly totals for [roomId]. */
    suspend fun getRoomHistory(roomId: String): RoomHistoryResponse {
        ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val currentWsStr = TwTimeUtils.weekStartSunday(TwTimeUtils.todayTw()).toString()
        val cutoffStr = TwTimeUtils.retentionCutoffDate().toString()

        val snap = db.collection("rooms").document(cleanRoom)
            .collection("weekEntries")
            .whereGreaterThanOrEqualTo("weekStart", cutoffStr)
            .whereLessThan("weekStart", currentWsStr)
            .orderBy("weekStart", Query.Direction.DESCENDING)
            .limit(600)
            .get().await()

        data class RawEntry(
            val weekStart: String,
            val weekEnd: String,
            val userId: String,
            val displayName: String,
            val avatarType: String,
            val avatarId: String,
            val avatarBase64: String?,
            val avatarFrame1Url: String?,
            val avatarFrame2Url: String?,
            val weeklySteps: Int,
        )

        val byWeek = mutableMapOf<String, MutableList<RawEntry>>()
        for (doc in snap.documents) {
            val ws = doc.getString("weekStart") ?: continue
            if (ws >= currentWsStr || ws < cutoffStr) continue
            val we = doc.getString("weekEnd")
                ?: runCatching { TwTimeUtils.weekEndSaturday(LocalDate.parse(ws)).toString() }.getOrDefault(ws)
            val uid = doc.getString("userId") ?: continue
            val entry = RawEntry(
                weekStart = ws,
                weekEnd = we,
                userId = uid,
                displayName = doc.getString("displayName") ?: "Player",
                avatarType = doc.getString("avatarType") ?: "preset",
                avatarId = doc.getString("avatarId") ?: "shiba",
                avatarBase64 = doc.getString("avatarBase64"),
                avatarFrame1Url = doc.getString("avatarFrame1Url"),
                avatarFrame2Url = doc.getString("avatarFrame2Url"),
                weeklySteps = (doc.getLong("weeklySteps") ?: 0L).toInt().coerceAtLeast(0),
            )
            byWeek.getOrPut(ws) { mutableListOf() }.add(entry)
        }

        val weeks = byWeek.keys.sortedDescending().map { ws ->
            val list = byWeek[ws].orEmpty()
            val ranks = RoomRankingUtils.computeCompetitionRanks(list.associate { it.userId to it.weeklySteps })
            val rankings = list.map { e ->
                HistoryRankingEntry(
                    userId = e.userId,
                    displayName = e.displayName,
                    avatarType = e.avatarType,
                    avatarId = e.avatarId,
                    avatarBase64 = e.avatarBase64,
                    avatarFrame1Url = e.avatarFrame1Url,
                    avatarFrame2Url = e.avatarFrame2Url,
                    weeklySteps = e.weeklySteps,
                    rank = ranks[e.userId] ?: 1,
                )
            }.sortedWith(compareBy<HistoryRankingEntry> { it.rank }.thenBy { it.displayName.lowercase() })
            HistoryWeek(
                weekStart = ws,
                weekEnd = list.firstOrNull()?.weekEnd ?: ws,
                rankings = rankings,
            )
        }
        return RoomHistoryResponse(roomId = cleanRoom, weeks = weeks)
    }

    /** Self-only daily step history up to 730 days (reads at most 3 Firestore docs). */
    suspend fun getDailyHistory(days: Int): DailyHistoryResponse {
        val uid = ensureSignedIn()
        val db = requireDb()
        val clampedDays = days.coerceIn(1, TwTimeUtils.RETENTION_DAYS)
        val today = TwTimeUtils.todayTw()
        val cutoff = TwTimeUtils.retentionCutoffDate(today)
        val startDate = maxOf(cutoff, today.minusDays((clampedDays - 1).toLong()))

        val stepMap = mutableMapOf<String, Int>()
        for (yr in startDate.year..today.year) {
            val snap = db.collection("users").document(uid)
                .collection("stepYears").document(yr.toString())
                .get().await()
            val rawDays = snap.get("days") as? Map<*, *>
            rawDays?.forEach { (k, v) ->
                val ds = k as? String ?: return@forEach
                stepMap[ds] = ((v as? Number)?.toInt() ?: 0).coerceAtLeast(0)
            }
        }

        val series = mutableListOf<DailyStepEntry>()
        var cur = startDate
        var total = 0
        var maxSteps = 0
        var maxDate: String? = null
        while (!cur.isAfter(today)) {
            val ds = cur.toString()
            val s = stepMap[ds] ?: 0
            series.add(DailyStepEntry(date = ds, steps = s))
            total += s
            if (s > maxSteps) {
                maxSteps = s
                maxDate = ds
            }
            cur = cur.plusDays(1)
        }
        val avg = if (series.isNotEmpty()) (total.toDouble() / series.size).toInt() else 0
        return DailyHistoryResponse(
            userId = uid,
            startDate = startDate.toString(),
            endDate = today.toString(),
            days = series.size,
            totalSteps = total,
            avgSteps = avg,
            maxSteps = maxSteps,
            maxDate = maxDate,
            entries = series,
        )
    }

    /** Fetches latest Android APK release metadata from Firestore (appConfig/android). */
    suspend fun getLatestAppUpdate(): AppUpdateInfo? {
        if (!isConfigured()) return null
        ensureSignedIn()
        val db = requireDb()
        val snap = db.collection("appConfig").document("android").get().await()
        if (!snap.exists()) return null
        val code = (snap.getLong("versionCode") ?: 0L).toInt()
        val name = snap.getString("versionName") ?: return null
        val url = snap.getString("downloadUrl") ?: return null
        return AppUpdateInfo(
            versionCode = code,
            versionName = name,
            downloadUrl = url,
            changelogEn = snap.getString("changelogEn") ?: "",
            changelogZh = snap.getString("changelogZh") ?: "",
        )
    }

    /**
     * Loads the current Taiwan-month gacha season from Firestore (gachaSeasons/{yyyy-MM}).
     * Falls back to the bundled December 2026 Santa season if not yet published to Firestore.
     */
    suspend fun getCurrentGachaSeason(): GachaSeason {
        val today = TwTimeUtils.todayTw()
        val seasonId = String.format(Locale.US, "%04d-%02d", today.year, today.monthValue)
        if (!isConfigured()) return BundledSkins.santaSeason202612
        return runCatching {
            ensureSignedIn()
            val db = requireDb()
            val snap = db.collection("gachaSeasons").document(seasonId).get().await()
            if (!snap.exists()) return BundledSkins.santaSeason202612
            parseGachaSeason(snap) ?: BundledSkins.santaSeason202612
        }.getOrDefault(BundledSkins.santaSeason202612)
    }

    /** Loads the user's lifetime steps (for 10k-step tickets) and gacha unlock state. */
    suspend fun getGachaUserState(): GachaUserState {
        val uid = ensureSignedIn()
        val db = requireDb()
        val today = TwTimeUtils.todayTw()

        // Sum all stored daily steps across retained years for lifetime gacha tickets
        var lifetimeSteps = 0
        for (yr in (today.year - 2)..today.year) {
            val snap = runCatching {
                db.collection("users").document(uid)
                    .collection("stepYears").document(yr.toString())
                    .get().await()
            }.getOrNull() ?: continue
            val rawDays = snap.get("days") as? Map<*, *> ?: continue
            rawDays.values.forEach { v ->
                lifetimeSteps += ((v as? Number)?.toInt() ?: 0).coerceAtLeast(0)
            }
        }

        // NEVER swallow network errors when reading gacha/state — returning an empty state on
        // transient failure would cause subsequent saves to overwrite the player's unlocked pets!
        val gachaSnap = db.collection("users").document(uid)
            .collection("gacha").document("state")
            .get().await()

        val peakStored = (gachaSnap.getLong("peakLifetimeSteps") ?: 0L).toInt().coerceAtLeast(0)
        val effectiveLifetime = maxOf(lifetimeSteps, peakStored)
        val rawBonus = (gachaSnap.getLong("bonusTickets") ?: 0L).toInt().coerceAtLeast(0)
        val spentSteps: Int
        val bonusTickets: Int
        if (gachaSnap.contains("spentSteps")) {
            spentSteps = (gachaSnap.getLong("spentSteps") ?: 0L).toInt().coerceAtLeast(0)
            bonusTickets = rawBonus
        } else {
            // One-time migration from legacy spentTickets counter to remaining-steps currency
            val legacySpentTickets = (gachaSnap.getLong("spentTickets") ?: 0L).toInt().coerceAtLeast(0)
            val legacyStepPulls = (legacySpentTickets - rawBonus).coerceAtLeast(0)
            spentSteps = (legacyStepPulls * 20_000).coerceAtMost(effectiveLifetime)
            bonusTickets = (rawBonus - legacySpentTickets).coerceAtLeast(0)
        }
        val starDust = (gachaSnap.getLong("starDust") ?: 0L).toInt().coerceAtLeast(0)
        val unlockedIds = (gachaSnap.get("unlockedSkinIds") as? List<*>)
            ?.mapNotNull { it as? String }
            ?.toSet()
            .orEmpty()
        val claimedWinWeeks = (gachaSnap.get("claimedWinWeeks") as? List<*>)
            ?.mapNotNull { it as? String }
            ?.toSet()
            .orEmpty()
        val claimedCoopWeeks = (gachaSnap.get("claimedCoopWeeks") as? List<*>)
            ?.mapNotNull { it as? String }
            ?.toSet()
            .orEmpty()
        val stepsPerDrawOverride = gachaSnap.getLong("stepsPerDrawOverride")?.toInt()?.takeIf { it > 0 }
        val lastWalkHeartSteps = gachaSnap.getLong("lastWalkHeartSteps")?.toInt() ?: -1
        val lastForageCheckMs = (gachaSnap.getLong("lastForageCheckMs") ?: 0L).coerceAtLeast(0L)
        val forageStepRemainder = (gachaSnap.getLong("forageStepRemainder") ?: 0L).toInt().coerceAtLeast(0)
        val foodInventory = mutableMapOf<String, Int>()
        val rawFood = gachaSnap.get("foodInventory") as? Map<*, *>
        rawFood?.forEach { (k, v) ->
            val id = k as? String ?: return@forEach
            val cnt = ((v as? Number)?.toInt() ?: 0).coerceAtLeast(0)
            if (cnt > 0) foodInventory[id] = cnt
        }
        val souvenirClaimedSkinIds = (gachaSnap.get("souvenirClaimedSkinIds") as? List<*>)
            ?.mapNotNull { it as? String }
            ?.toSet()
            .orEmpty()
        val showoffPostcardIds = (gachaSnap.get("showoffPostcardIds") as? List<*>)
            ?.mapNotNull { it as? String }
            ?.take(PostcardCatalog.MAX_SHOWOFF_POSTCARDS)
            .orEmpty()

        val petHeartsMap = mutableMapOf<String, PetHeartState>()
        val rawHearts = gachaSnap.get("petHearts") as? Map<*, *>
        rawHearts?.forEach { (k, v) ->
            val id = k as? String ?: return@forEach
            val m = v as? Map<*, *> ?: return@forEach
            val h = (m["hearts"] as? Number)?.toDouble() ?: PetCareEngine.defaultHeartsFor(id)
            val ts = (m["lastUpdatedMs"] as? Number)?.toLong() ?: 0L
            val pd = (m["pokedTodayDate"] as? String) ?: ""
            val pg = (m["pokedTodayGain"] as? Number)?.toDouble() ?: 0.0
            petHeartsMap[id] = PetHeartState(
                hearts = h.coerceIn(0.0, PetCareEngine.MAX_HEARTS),
                lastUpdatedMs = ts,
                pokedTodayDate = pd,
                pokedTodayGain = pg.coerceAtLeast(0.0),
            )
        }

        val metaMap = mutableMapOf<String, GachaSkin>()
        val rawMeta = gachaSnap.get("unlockedSkinsMeta") as? Map<*, *>
        rawMeta?.forEach { (k, v) ->
            val id = k as? String ?: return@forEach
            val m = v as? Map<*, *> ?: return@forEach
            val bundled = BundledSkins.bundledFramesFor(m["bundledDrawableKey"] as? String ?: id)
            metaMap[id] = GachaSkin(
                id = id,
                nameEn = (m["nameEn"] as? String) ?: id,
                nameZh = (m["nameZh"] as? String) ?: id,
                nameKo = (m["nameKo"] as? String) ?: "",
                rarity = SkinRarity.fromKey(m["rarity"] as? String),
                weight = ((m["weight"] as? Number)?.toInt() ?: 10).coerceAtLeast(1),
                frame1Res = bundled?.first,
                frame2Res = bundled?.second,
                frame1Url = m["frame1Url"] as? String,
                frame2Url = m["frame2Url"] as? String,
                souvenirPostcardUrl = m["souvenirPostcardUrl"] as? String,
                seasonId = (m["seasonId"] as? String) ?: "2026-12",
            )
        }
        return GachaUserState(
            lifetimeSteps = effectiveLifetime,
            spentSteps = spentSteps,
            bonusTickets = bonusTickets,
            starDust = starDust,
            unlockedSkinIds = unlockedIds,
            unlockedSkinsMeta = metaMap,
            claimedWinWeeks = claimedWinWeeks,
            claimedCoopWeeks = claimedCoopWeeks,
            stepsPerDrawOverride = stepsPerDrawOverride,
            petHearts = petHeartsMap,
            lastWalkHeartSteps = lastWalkHeartSteps,
            foodInventory = foodInventory,
            lastForageCheckMs = lastForageCheckMs,
            forageStepRemainder = forageStepRemainder,
            souvenirClaimedSkinIds = souvenirClaimedSkinIds,
            showoffPostcardIds = showoffPostcardIds,
            loadedFromServer = true,
        )
    }

    suspend fun saveGachaUserState(state: GachaUserState) {
        // Hard safety guard: never write an uninitialized/default GachaUserState to Firestore
        if (!state.loadedFromServer) return
        val uid = ensureSignedIn()
        val db = requireDb()
        val stateRef = db.collection("users").document(uid)
            .collection("gacha").document("state")

        val localMetaSerialized = state.unlockedSkinsMeta.mapValues { (_, sk) ->
            mapOf(
                "nameEn" to sk.nameEn,
                "nameZh" to sk.nameZh,
                "nameKo" to sk.nameKo,
                "rarity" to sk.rarity.key,
                "weight" to sk.weight,
                "bundledDrawableKey" to (if (sk.frame1Res != null) sk.id else null),
                "frame1Url" to sk.frame1Url,
                "frame2Url" to sk.frame2Url,
                "souvenirPostcardUrl" to sk.souvenirPostcardUrl,
                "seasonId" to sk.seasonId,
            )
        }
        val heartsSerialized = state.petHearts.mapValues { (_, ph) ->
            mapOf(
                "hearts" to ph.hearts,
                "lastUpdatedMs" to ph.lastUpdatedMs,
                "pokedTodayDate" to ph.pokedTodayDate,
                "pokedTodayGain" to ph.pokedTodayGain,
            )
        }

        // Atomic monotonic merge: never let a stale in-memory client overwrite server-granted
        // unlocked pets, metadata, claimed weeks, souvenirs, or peakLifetimeSteps.
        db.runTransaction { tx ->
            val snap = tx.get(stateRef)
            val serverPeak = (snap.getLong("peakLifetimeSteps") ?: 0L).toInt().coerceAtLeast(0)
            val serverUnlocked = (snap.get("unlockedSkinIds") as? List<*>)
                ?.mapNotNull { it as? String }
                ?.toSet()
                .orEmpty()
            val serverClaimedWin = (snap.get("claimedWinWeeks") as? List<*>)
                ?.mapNotNull { it as? String }
                ?.toSet()
                .orEmpty()
            val serverClaimedCoop = (snap.get("claimedCoopWeeks") as? List<*>)
                ?.mapNotNull { it as? String }
                ?.toSet()
                .orEmpty()
            val serverSouvenirs = (snap.get("souvenirClaimedSkinIds") as? List<*>)
                ?.mapNotNull { it as? String }
                ?.toSet()
                .orEmpty()
            val mergedMeta = mutableMapOf<String, Any>()
            (snap.get("unlockedSkinsMeta") as? Map<*, *>)?.forEach { (k, v) ->
                val id = k as? String ?: return@forEach
                if (v is Map<*, *>) mergedMeta[id] = v
            }
            localMetaSerialized.forEach { (k, v) ->
                mergedMeta[k] = v
            }

            val doc = mapOf(
                "peakLifetimeSteps" to maxOf(serverPeak, state.lifetimeSteps),
                "spentSteps" to state.spentSteps,
                "bonusTickets" to state.bonusTickets,
                "starDust" to state.starDust,
                "unlockedSkinIds" to (serverUnlocked + state.unlockedSkinIds).toList(),
                "unlockedSkinsMeta" to mergedMeta,
                "claimedWinWeeks" to (serverClaimedWin + state.claimedWinWeeks).toList(),
                "claimedCoopWeeks" to (serverClaimedCoop + state.claimedCoopWeeks).toList(),
                "petHearts" to heartsSerialized,
                "lastWalkHeartSteps" to state.lastWalkHeartSteps,
                "foodInventory" to state.foodInventory,
                "lastForageCheckMs" to state.lastForageCheckMs,
                "forageStepRemainder" to state.forageStepRemainder.coerceAtLeast(0),
                "souvenirClaimedSkinIds" to (serverSouvenirs + state.souvenirClaimedSkinIds).toList(),
                "showoffPostcardIds" to state.showoffPostcardIds.take(PostcardCatalog.MAX_SHOWOFF_POSTCARDS),
                "updatedAt" to System.currentTimeMillis(),
                "expireAt" to playerExpireAt(),
            )
            tx.set(stateRef, doc, SetOptions.mergeFields(doc.keys.toList()))
        }.await()
    }

    /**
     * Checks recent completed weeks in [roomId] and atomically awards +1 bonusTicket per
     * unclaimed #1 finish (requires >= 2 active walkers in the room that week) via a
     * Firestore transaction that only touches `bonusTickets`, `claimedWinWeeks`, and `updatedAt`.
     */
    suspend fun claimWeeklyWinnerRewards(
        roomId: String,
        currentState: GachaUserState,
    ): Pair<GachaUserState, List<String>> {
        if (roomId.isBlank()) return currentState to emptyList()
        val uid = ensureSignedIn()
        val db = requireDb()
        val history = getRoomHistory(roomId)
        val candidateWins = GachaEngine.findNewlyWonWeeks(
            userId = uid,
            completedWeeks = history.weeks,
            alreadyClaimed = currentState.claimedWinWeeks,
        )
        if (candidateWins.isEmpty()) return currentState to emptyList()

        val stateRef = db.collection("users").document(uid)
            .collection("gacha").document("state")

        data class ClaimTxResult(
            val spentSteps: Int,
            val bonusTickets: Int,
            val claimedWinWeeks: Set<String>,
            val newlyWon: List<String>,
        )

        val txResult = db.runTransaction { tx ->
            val snap = tx.get(stateRef)
            val rawBonus = (snap.getLong("bonusTickets") ?: 0L).toInt().coerceAtLeast(0)
            val alreadyMigrated = snap.contains("spentSteps")
            val peakStored = (snap.getLong("peakLifetimeSteps") ?: 0L).toInt().coerceAtLeast(0)
            val effectiveLifetime = maxOf(currentState.lifetimeSteps, peakStored)
            val baseSpentSteps: Int
            val baseBonus: Int
            if (alreadyMigrated) {
                baseSpentSteps = (snap.getLong("spentSteps") ?: 0L).toInt().coerceAtLeast(0)
                baseBonus = rawBonus
            } else {
                val legacySpentTickets = (snap.getLong("spentTickets") ?: 0L).toInt().coerceAtLeast(0)
                val legacyStepPulls = (legacySpentTickets - rawBonus).coerceAtLeast(0)
                baseSpentSteps = (legacyStepPulls * 20_000).coerceAtMost(effectiveLifetime)
                baseBonus = (rawBonus - legacySpentTickets).coerceAtLeast(0)
            }
            val latestClaimed = (snap.get("claimedWinWeeks") as? List<*>)
                ?.mapNotNull { it as? String }
                ?.toSet()
                .orEmpty()
            val newlyWon = GachaEngine.findNewlyWonWeeks(
                userId = uid,
                completedWeeks = history.weeks,
                alreadyClaimed = latestClaimed,
            )
            if (newlyWon.isEmpty()) {
                ClaimTxResult(baseSpentSteps, baseBonus, latestClaimed, emptyList())
            } else {
                val updatedBonus = baseBonus + newlyWon.size
                val updatedClaimed = latestClaimed + newlyWon
                val updates = mutableMapOf<String, Any>(
                    "bonusTickets" to updatedBonus,
                    "claimedWinWeeks" to updatedClaimed.toList(),
                    "updatedAt" to System.currentTimeMillis(),
                    "expireAt" to playerExpireAt(),
                )
                if (!alreadyMigrated) {
                    updates["spentSteps"] = baseSpentSteps
                    updates["peakLifetimeSteps"] = effectiveLifetime
                }
                tx.set(stateRef, updates, SetOptions.merge())
                ClaimTxResult(baseSpentSteps, updatedBonus, updatedClaimed, newlyWon)
            }
        }.await()

        val mergedState = currentState.copy(
            spentSteps = txResult.spentSteps,
            bonusTickets = txResult.bonusTickets,
            claimedWinWeeks = txResult.claimedWinWeeks,
        )
        return mergedState to txResult.newlyWon
    }

    /**
     * Atomically claims the Shared Weekly Room Co-op Goal reward (+1 bonus Gacha pull &
     * 2 random Rare/Epic snacks) once per [weekStart] via a Firestore transaction.
     */
    suspend fun claimRoomCoopReward(
        weekStart: String,
        currentState: GachaUserState,
    ): Pair<GachaUserState, List<FoodItem>> {
        if (weekStart.isBlank() || weekStart in currentState.claimedCoopWeeks) {
            return currentState to emptyList()
        }
        val uid = ensureSignedIn()
        val db = requireDb()
        val stateRef = db.collection("users").document(uid)
            .collection("gacha").document("state")

        val pickedSnacks = CoopGoalEngine.pickBonusSnacks()

        data class CoopTxResult(
            val spentSteps: Int,
            val bonusTickets: Int,
            val foodInventory: Map<String, Int>,
            val claimedCoopWeeks: Set<String>,
            val awarded: List<FoodItem>,
        )

        val txResult = db.runTransaction { tx ->
            val snap = tx.get(stateRef)
            val rawBonus = (snap.getLong("bonusTickets") ?: 0L).toInt().coerceAtLeast(0)
            val alreadyMigrated = snap.contains("spentSteps")
            val peakStored = (snap.getLong("peakLifetimeSteps") ?: 0L).toInt().coerceAtLeast(0)
            val effectiveLifetime = maxOf(currentState.lifetimeSteps, peakStored)
            val baseSpentSteps: Int
            val baseBonus: Int
            if (alreadyMigrated) {
                baseSpentSteps = (snap.getLong("spentSteps") ?: 0L).toInt().coerceAtLeast(0)
                baseBonus = rawBonus
            } else {
                val legacySpentTickets = (snap.getLong("spentTickets") ?: 0L).toInt().coerceAtLeast(0)
                val legacyStepPulls = (legacySpentTickets - rawBonus).coerceAtLeast(0)
                baseSpentSteps = (legacyStepPulls * 20_000).coerceAtMost(effectiveLifetime)
                baseBonus = (rawBonus - legacySpentTickets).coerceAtLeast(0)
            }
            val latestClaimed = (snap.get("claimedCoopWeeks") as? List<*>)
                ?.mapNotNull { it as? String }
                ?.toSet()
                .orEmpty()
            val latestFood = mutableMapOf<String, Int>()
            (snap.get("foodInventory") as? Map<*, *>)?.forEach { (k, v) ->
                val id = k as? String ?: return@forEach
                val cnt = ((v as? Number)?.toInt() ?: 0).coerceAtLeast(0)
                if (cnt > 0) latestFood[id] = cnt
            }
            if (weekStart in latestClaimed) {
                CoopTxResult(baseSpentSteps, baseBonus, latestFood, latestClaimed, emptyList())
            } else {
                val updatedBonus = baseBonus + CoopGoalEngine.COOP_BONUS_TICKETS
                val updatedClaimed = latestClaimed + weekStart
                for (snack in pickedSnacks) {
                    latestFood[snack.id] = (latestFood[snack.id] ?: 0) + 1
                }
                val updates = mutableMapOf<String, Any>(
                    "bonusTickets" to updatedBonus,
                    "foodInventory" to latestFood,
                    "claimedCoopWeeks" to updatedClaimed.toList(),
                    "updatedAt" to System.currentTimeMillis(),
                    "expireAt" to playerExpireAt(),
                )
                if (!alreadyMigrated) {
                    updates["spentSteps"] = baseSpentSteps
                    updates["peakLifetimeSteps"] = effectiveLifetime
                }
                tx.set(stateRef, updates, SetOptions.merge())
                CoopTxResult(baseSpentSteps, updatedBonus, latestFood, updatedClaimed, pickedSnacks)
            }
        }.await()

        val mergedState = currentState.copy(
            spentSteps = txResult.spentSteps,
            bonusTickets = txResult.bonusTickets,
            foodInventory = txResult.foodInventory,
            claimedCoopWeeks = txResult.claimedCoopWeeks,
        )
        return mergedState to txResult.awarded
    }

    private fun parseGachaSeason(doc: DocumentSnapshot): GachaSeason? {
        val seasonId = doc.getString("seasonId") ?: doc.id
        val rawSkins = doc.get("skins") as? List<*> ?: return null
        val parsed = rawSkins.mapNotNull { item ->
            val m = item as? Map<*, *> ?: return@mapNotNull null
            val id = m["id"] as? String ?: return@mapNotNull null
            val bundled = BundledSkins.bundledFramesFor(m["bundledDrawableKey"] as? String ?: id)
            val f1Url = m["frame1Url"] as? String
            val f2Url = m["frame2Url"] as? String
            if (bundled == null && (f1Url.isNullOrBlank() || f2Url.isNullOrBlank())) return@mapNotNull null
            GachaSkin(
                id = id,
                nameEn = (m["nameEn"] as? String) ?: id,
                nameZh = (m["nameZh"] as? String) ?: id,
                nameKo = (m["nameKo"] as? String) ?: "",
                rarity = SkinRarity.fromKey(m["rarity"] as? String),
                weight = ((m["weight"] as? Number)?.toInt() ?: 10).coerceAtLeast(1),
                frame1Res = bundled?.first,
                frame2Res = bundled?.second,
                frame1Url = f1Url,
                frame2Url = f2Url,
                souvenirPostcardUrl = m["souvenirPostcardUrl"] as? String,
                seasonId = seasonId,
            )
        }
        if (parsed.isEmpty()) return null
        val rawFoods = doc.get("foods") as? List<*>
        val parsedFoods = rawFoods?.mapNotNull { item ->
            val m = item as? Map<*, *> ?: return@mapNotNull null
            val id = (m["id"] as? String)?.takeIf { it.isNotBlank() } ?: return@mapNotNull null
            FoodItem(
                id = id,
                emoji = (m["emoji"] as? String)?.takeIf { it.isNotBlank() } ?: "🍓",
                nameEn = (m["nameEn"] as? String) ?: id,
                nameZh = (m["nameZh"] as? String) ?: id,
                nameKo = (m["nameKo"] as? String) ?: "",
                rarity = SkinRarity.fromKey(m["rarity"] as? String),
                heartGain = ((m["heartGain"] as? Number)?.toDouble() ?: 0.15).coerceIn(0.05, 1.5),
                dropWeight = ((m["dropWeight"] as? Number)?.toInt() ?: 8).coerceAtLeast(1),
            )
        }.orEmpty()
        return GachaSeason(
            seasonId = seasonId,
            themeIcon = doc.getString("themeIcon") ?: "🎁",
            titleEn = doc.getString("titleEn") ?: seasonId,
            titleZh = doc.getString("titleZh") ?: seasonId,
            titleKo = doc.getString("titleKo") ?: "",
            stepsPerDraw = (doc.getLong("stepsPerDraw") ?: 20_000L).toInt().coerceAtLeast(1),
            pityThreshold = (doc.getLong("pityThreshold") ?: 3L).toInt().coerceAtLeast(1),
            skins = parsed,
            foods = parsedFoods.ifEmpty { FoodCatalog.all },
        )
    }

    suspend fun sendRoomPostcard(roomId: String, postcard: Postcard) {
        val uid = ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val payload = serializePostcard(postcard.copy(fromUserId = uid)) + ("expireAt" to transitExpireAt())
        db.collection("rooms").document(cleanRoom)
            .collection("postcards").document(postcard.id)
            .set(payload)
            .await()
    }

    suspend fun saveSouvenirPostcard(postcard: Postcard) {
        val uid = ensureSignedIn()
        val db = requireDb()
        val payload = serializePostcard(postcard.copy(fromUserId = uid, toUserId = uid, isSouvenir = true)) +
            ("expireAt" to playerExpireAt())
        db.collection("users").document(uid)
            .collection("postcards").document(postcard.id)
            .set(payload, SetOptions.merge())
            .await()
    }

    data class RemotePostcardsSnapshot(
        val souvenirs: List<Postcard>,
        val incomingTransit: List<Postcard>,
        val sentTransit: List<Postcard>,
        val rejectionNotices: List<Postcard>,
    )

    suspend fun getMyPostcards(roomId: String): RemotePostcardsSnapshot {
        val uid = ensureSignedIn()
        val db = requireDb()
        val souvenirs = mutableListOf<Postcard>()
        val incomingTransit = mutableListOf<Postcard>()
        val sentTransit = mutableListOf<Postcard>()
        val rejectionNotices = mutableListOf<Postcard>()

        // 1. Self-owned 5-heart souvenir postcards (persist across rooms; 6-month sliding TTL refreshed while active)
        val nowMs = System.currentTimeMillis()
        runCatching {
            val souvCol = db.collection("users").document(uid).collection("postcards")
            val souvSnap = souvCol.get().await()
            val refreshedExp = playerExpireAt(nowMs)
            souvSnap.documents.forEach { doc ->
                parsePostcardMap(doc.id, doc.data)?.let { souvenirs.add(it) }
                if (needsPlayerTtlRefresh(doc, nowMs)) {
                    runCatching {
                        souvCol.document(doc.id).set(mapOf("expireAt" to refreshedExp), SetOptions.merge()).await()
                    }
                }
            }
        }

        // 2. Room transit postcards (only undelivered mail + pending rejection notices)
        if (roomId.isNotBlank()) {
            val cleanRoom = normalizeRoomId(roomId)
            runCatching {
                val roomSnap = db.collection("rooms").document(cleanRoom)
                    .collection("postcards")
                    .orderBy("createdAtMs", Query.Direction.DESCENDING)
                    .limit(100)
                    .get().await()
                roomSnap.documents.mapNotNull { parsePostcardMap(it.id, it.data) }.forEach { pc ->
                    if (pc.rejected) {
                        if (pc.fromUserId == uid) rejectionNotices.add(pc)
                    } else {
                        if (pc.toUserId == uid) incomingTransit.add(pc)
                        if (pc.fromUserId == uid && !pc.isSouvenir) sentTransit.add(pc)
                    }
                }
            }
        }
        return RemotePostcardsSnapshot(
            souvenirs = souvenirs.sortedByDescending { it.createdAtMs },
            incomingTransit = incomingTransit.sortedByDescending { it.createdAtMs },
            sentTransit = sentTransit.sortedByDescending { it.createdAtMs },
            rejectionNotices = rejectionNotices.sortedByDescending { it.createdAtMs },
        )
    }

    suspend fun deleteRoomPostcard(roomId: String, postcardId: String) {
        if (roomId.isBlank() || postcardId.isBlank()) return
        ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        db.collection("rooms").document(cleanRoom)
            .collection("postcards").document(postcardId)
            .delete()
            .await()
    }

    /**
     * Immediately purges the photo payload from Firebase and leaves a tiny (~250 B) rejection notice
     * so the original sender sees who declined, after which the sender's client deletes the notice.
     */
    suspend fun rejectRoomPostcard(roomId: String, postcard: Postcard) {
        if (roomId.isBlank()) return
        ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val notice = postcard.copy(
            photoBase64 = null,
            souvenirImageUrl = null,
            message = "",
            rejected = true,
            read = false,
            createdAtMs = System.currentTimeMillis(),
        )
        db.collection("rooms").document(cleanRoom)
            .collection("postcards").document(postcard.id)
            .set(serializePostcard(notice) + ("expireAt" to transitExpireAt()))
            .await()
    }

    suspend fun markPostcardRead(roomId: String, postcard: Postcard) {
        val uid = ensureSignedIn()
        val db = requireDb()
        if (postcard.isSouvenir) {
            db.collection("users").document(uid)
                .collection("postcards").document(postcard.id)
                .set(mapOf("read" to true, "expireAt" to playerExpireAt()), SetOptions.merge())
                .await()
        } else if (roomId.isNotBlank()) {
            val cleanRoom = normalizeRoomId(roomId)
            db.collection("rooms").document(cleanRoom)
                .collection("postcards").document(postcard.id)
                .set(mapOf("read" to true), SetOptions.merge())
                .await()
        }
    }

    suspend fun updateMemberCompanionPets(roomId: String, companions: List<WalkingCompanion>) {
        if (roomId.isBlank()) return
        val uid = ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val serialized = companions.take(PetCareEngine.MAX_WALK_SQUAD_SIZE).map { c ->
            mapOf(
                "id" to c.id,
                "frame1Url" to c.frame1Url,
                "frame2Url" to c.frame2Url,
            )
        }
        db.collection("rooms").document(cleanRoom)
            .collection("members").document(uid)
            .set(
                mapOf("userId" to uid, "companionPets" to serialized, "expireAt" to playerExpireAt()),
                SetOptions.mergeFields("userId", "companionPets", "expireAt"),
            )
            .await()
    }

    suspend fun updateMemberShowoffPostcards(roomId: String, postcards: List<Postcard>) {
        if (roomId.isBlank()) return
        val uid = ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val serialized = postcards.take(PostcardCatalog.MAX_SHOWOFF_POSTCARDS).map { serializePostcard(it) }
        db.collection("rooms").document(cleanRoom)
            .collection("members").document(uid)
            .set(
                mapOf("userId" to uid, "showoffPostcards" to serialized, "expireAt" to playerExpireAt()),
                SetOptions.mergeFields("userId", "showoffPostcards", "expireAt"),
            )
            .await()
    }

    /** Sends a transient daily cheer (+0.1♥) or snack gift to a friend in [roomId] (14-day TTL safety net). */
    suspend fun sendSocialEvent(roomId: String, event: SocialEvent) {
        if (roomId.isBlank()) return
        val uid = ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val payload = mapOf(
            "id" to event.id,
            "type" to event.type,
            "fromUserId" to uid,
            "fromDisplayName" to event.fromDisplayName.trim().take(32),
            "toUserId" to event.toUserId,
            "heartBonus" to event.heartBonus,
            "foodId" to event.foodId,
            "mentionPreview" to event.mentionPreview,
            "createdAtMs" to event.createdAtMs,
            "expireAt" to transitExpireAt(),
        )
        db.collection("rooms").document(cleanRoom)
            .collection("socialEvents").document(event.id)
            .set(payload)
            .await()
    }

    /** Fetches all pending social events (cheers & snack gifts) addressed to the current user in [roomId]. */
    /** Real-time push listener for undelivered incoming postcards addressed to this user. */
    fun observeIncomingPostcards(roomId: String): Flow<List<Postcard>> = callbackFlow {
        val cleanRoom = normalizeRoomId(roomId)
        val uid = runCatching { requireAuth().currentUser?.uid }.getOrNull()
        val db = runCatching { requireDb() }.getOrNull()
        if (cleanRoom.isBlank() || uid.isNullOrBlank() || db == null) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }
        val reg = db.collection("rooms").document(cleanRoom)
            .collection("postcards")
            .whereEqualTo("toUserId", uid)
            .addSnapshotListener { snap, err ->
                if (err != null) {
                    close(err)
                    return@addSnapshotListener
                }
                val incoming = snap?.documents
                    ?.mapNotNull { parsePostcardMap(it.id, it.data) }
                    ?.filter { !it.rejected && !it.read }
                    ?.sortedByDescending { it.createdAtMs }
                    .orEmpty()
                trySend(incoming)
            }
        awaitClose { reg.remove() }
    }

    /** Real-time push listener for incoming cheers & snack gifts addressed to this user. */
    fun observeIncomingSocialEvents(roomId: String): Flow<List<SocialEvent>> = callbackFlow {
        val cleanRoom = normalizeRoomId(roomId)
        val uid = runCatching { requireAuth().currentUser?.uid }.getOrNull()
        val db = runCatching { requireDb() }.getOrNull()
        if (cleanRoom.isBlank() || uid.isNullOrBlank() || db == null) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }
        val reg = db.collection("rooms").document(cleanRoom)
            .collection("socialEvents")
            .whereEqualTo("toUserId", uid)
            .addSnapshotListener { snap, err ->
                if (err != null) {
                    close(err)
                    return@addSnapshotListener
                }
                val events = snap?.documents?.mapNotNull { doc ->
                    val type = doc.getString("type") ?: return@mapNotNull null
                    SocialEvent(
                        id = doc.id,
                        type = type,
                        fromUserId = doc.getString("fromUserId") ?: "",
                        fromDisplayName = doc.getString("fromDisplayName") ?: "Friend",
                        toUserId = doc.getString("toUserId") ?: uid,
                        heartBonus = doc.getDouble("heartBonus") ?: SocialEvent.CHEER_HEART_BONUS,
                        foodId = doc.getString("foodId"),
                        mentionPreview = doc.getString("mentionPreview"),
                        createdAtMs = doc.getLong("createdAtMs") ?: 0L,
                    )
                }?.sortedBy { it.createdAtMs }.orEmpty()
                trySend(events)
            }
        awaitClose { reg.remove() }
    }

    suspend fun getIncomingSocialEvents(roomId: String): List<SocialEvent> {
        if (roomId.isBlank()) return emptyList()
        val uid = ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val snap = db.collection("rooms").document(cleanRoom)
            .collection("socialEvents")
            .whereEqualTo("toUserId", uid)
            .limit(50)
            .get().await()
        return snap.documents.mapNotNull { doc ->
            val type = doc.getString("type") ?: return@mapNotNull null
            SocialEvent(
                id = doc.id,
                type = type,
                fromUserId = doc.getString("fromUserId") ?: "",
                fromDisplayName = doc.getString("fromDisplayName") ?: "Friend",
                toUserId = doc.getString("toUserId") ?: uid,
                heartBonus = doc.getDouble("heartBonus") ?: SocialEvent.CHEER_HEART_BONUS,
                foodId = doc.getString("foodId"),
                mentionPreview = doc.getString("mentionPreview"),
                createdAtMs = doc.getLong("createdAtMs") ?: 0L,
            )
        }.sortedBy { it.createdAtMs }
    }

    /** Deletes a consumed social event from Firebase immediately after applying it. */
    suspend fun deleteSocialEvent(roomId: String, eventId: String) {
        if (roomId.isBlank() || eventId.isBlank()) return
        ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        db.collection("rooms").document(cleanRoom)
            .collection("socialEvents").document(eventId)
            .delete()
            .await()
    }

    /** Real-time listener for the room's Bulletin / Moments feed (newest 50 posts). */
    fun observeRoomBulletin(roomId: String): Flow<List<BulletinPost>> = callbackFlow {
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val reg = db.collection("rooms").document(cleanRoom)
            .collection("bulletin")
            .orderBy("createdAtMs", Query.Direction.DESCENDING)
            .limit(BulletinPost.MAX_POSTS_PER_ROOM.toLong())
            .addSnapshotListener { snap, err ->
                if (err != null) {
                    close(err)
                    return@addSnapshotListener
                }
                val posts = snap?.documents?.mapNotNull { doc -> parseBulletinPost(doc) }.orEmpty()
                trySend(posts)
            }
        awaitClose { reg.remove() }
    }

    /** One-shot fetch of recent Group Chat messages (used by background StepSyncWorker for unread counts). */
    suspend fun getRecentBulletinPosts(roomId: String, limit: Int = 30): List<BulletinPost> {
        if (roomId.isBlank()) return emptyList()
        ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val snap = db.collection("rooms").document(cleanRoom)
            .collection("bulletin")
            .orderBy("createdAtMs", Query.Direction.DESCENDING)
            .limit(limit.coerceIn(1, 100).toLong())
            .get()
            .await()
        return snap.documents.mapNotNull { doc -> parseBulletinPost(doc) }
    }

    /**
     * Publishes a new Bulletin / Moments post (with optional attached postcard) and
     * prunes any overflow posts beyond the latest [BulletinPost.MAX_POSTS_PER_ROOM] (50).
     */
    suspend fun createBulletinPost(roomId: String, post: BulletinPost) {
        if (roomId.isBlank()) return
        val uid = ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val col = db.collection("rooms").document(cleanRoom).collection("bulletin")

        val doc = mutableMapOf<String, Any?>(
            "id" to post.id,
            "authorUserId" to uid,
            "authorDisplayName" to post.authorDisplayName.take(32),
            "authorAvatarType" to post.authorAvatarType,
            "authorAvatarId" to post.authorAvatarId,
            "authorAvatarBase64" to post.authorAvatarBase64,
            "authorFrame1Url" to post.authorFrame1Url,
            "authorFrame2Url" to post.authorFrame2Url,
            "text" to post.text.take(BulletinPost.MAX_TEXT_LENGTH),
            "likedBy" to emptyList<String>(),
            "mentionedUserIds" to post.mentionedUserIds.distinct().take(20),
            "createdAtMs" to post.createdAtMs,
            "expireAt" to playerExpireAt(),
        )
        if (post.attachedPostcard != null) {
            doc["attachedPostcard"] = serializePostcard(post.attachedPostcard)
        }
        col.document(post.id).set(doc).await()

        // Prune overflow posts beyond the 50 most recent (best-effort so post creation never fails)
        runCatching {
            val snap = col
                .orderBy("createdAtMs", Query.Direction.DESCENDING)
                .limit((BulletinPost.MAX_POSTS_PER_ROOM + 20).toLong())
                .get()
                .await()
            val overflow = snap.documents.drop(BulletinPost.MAX_POSTS_PER_ROOM)
            if (overflow.isNotEmpty()) {
                val batch = db.batch()
                overflow.forEach { batch.delete(it.reference) }
                batch.commit().await()
            }
        }
    }

    /** Atomically toggles the current user's like on a Bulletin post. */
    suspend fun toggleBulletinLike(roomId: String, postId: String, currentlyLiked: Boolean) {
        if (roomId.isBlank() || postId.isBlank()) return
        val uid = ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val op = if (currentlyLiked) FieldValue.arrayRemove(uid) else FieldValue.arrayUnion(uid)
        db.collection("rooms").document(cleanRoom)
            .collection("bulletin").document(postId)
            .update("likedBy", op)
            .await()
    }

    /** Atomically toggles an emoji reaction on a Bulletin post. */
    suspend fun toggleBulletinReaction(roomId: String, postId: String, emoji: String) {
        if (roomId.isBlank() || postId.isBlank() || emoji !in BulletinPost.ALLOWED_REACTIONS) return
        val uid = ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val docRef = db.collection("rooms").document(cleanRoom).collection("bulletin").document(postId)
        db.runTransaction { tx ->
            val snap = tx.get(docRef)
            if (!snap.exists()) return@runTransaction
            val rawMap = (snap.get("reactions") as? Map<*, *>).orEmpty()
            val reactions = mutableMapOf<String, MutableList<String>>()
            rawMap.forEach { (k, v) ->
                val key = k as? String ?: return@forEach
                val list = (v as? List<*>)?.mapNotNull { it as? String }?.toMutableList() ?: mutableListOf()
                if (list.isNotEmpty()) reactions[key] = list
            }
            // Merge legacy likedBy into ❤️ if needed
            val likedBy = (snap.get("likedBy") as? List<*>)?.mapNotNull { it as? String }?.toMutableList() ?: mutableListOf()
            if (emoji == "❤️") {
                val curHeart = reactions.getOrPut("❤️") { likedBy.toMutableList() }
                if (uid in curHeart) {
                    curHeart.remove(uid)
                    likedBy.remove(uid)
                } else {
                    curHeart.add(uid)
                    if (uid !in likedBy) likedBy.add(uid)
                }
                if (curHeart.isEmpty()) reactions.remove("❤️")
                tx.update(docRef, mapOf("reactions" to reactions, "likedBy" to likedBy))
            } else {
                val list = reactions.getOrPut(emoji) { mutableListOf() }
                if (uid in list) list.remove(uid) else list.add(uid)
                if (list.isEmpty()) reactions.remove(emoji)
                tx.update(docRef, "reactions", reactions)
            }
        }.await()
    }

    /** Appends a short 1-line comment to a Bulletin post (capped at 20 comments). */
    suspend fun addBulletinComment(roomId: String, postId: String, displayName: String, text: String) {
        val cleanText = text.trim().take(BulletinPost.MAX_COMMENT_LENGTH)
        if (roomId.isBlank() || postId.isBlank() || cleanText.isEmpty()) return
        val uid = ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val docRef = db.collection("rooms").document(cleanRoom).collection("bulletin").document(postId)
        val commentMap = mapOf(
            "id" to "c_${System.currentTimeMillis()}_${(100..999).random()}",
            "authorUserId" to uid,
            "authorDisplayName" to displayName.trim().ifBlank { "Friend" }.take(32),
            "text" to cleanText,
            "createdAtMs" to System.currentTimeMillis(),
        )
        db.runTransaction { tx ->
            val snap = tx.get(docRef)
            if (!snap.exists()) return@runTransaction
            val existing = (snap.get("comments") as? List<*>)?.mapNotNull { it as? Map<*, *> }.orEmpty()
            val updated = (existing + commentMap).takeLast(BulletinPost.MAX_COMMENTS_PER_POST)
            tx.update(docRef, "comments", updated)
        }.await()
    }

    /** Removes a comment authored by the current user from a Bulletin post. */
    suspend fun deleteBulletinComment(roomId: String, postId: String, commentId: String) {
        if (roomId.isBlank() || postId.isBlank() || commentId.isBlank()) return
        val uid = ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val docRef = db.collection("rooms").document(cleanRoom).collection("bulletin").document(postId)
        db.runTransaction { tx ->
            val snap = tx.get(docRef)
            if (!snap.exists()) return@runTransaction
            val existing = (snap.get("comments") as? List<*>)?.mapNotNull { it as? Map<*, *> }.orEmpty()
            val updated = existing.filterNot {
                (it["id"] as? String) == commentId && (it["authorUserId"] as? String) == uid
            }
            tx.update(docRef, "comments", updated)
        }.await()
    }

    /** Deletes a Bulletin post from the room feed. */
    suspend fun deleteBulletinPost(roomId: String, postId: String) {
        if (roomId.isBlank() || postId.isBlank()) return
        ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        db.collection("rooms").document(cleanRoom)
            .collection("bulletin").document(postId)
            .delete()
            .await()
    }

    /**
     * Real-time listener for anonymous kick votes in [roomId], excluding any votes targeting the
     * current user (also enforced at the Firestore security-rule level so the target can never see them).
     */
    fun observeKickVotes(roomId: String): Flow<Map<String, KickVoteSummary>> = callbackFlow {
        val uid = FirebaseAuth.getInstance().currentUser?.uid
        if (uid.isNullOrBlank()) {
            trySend(emptyMap())
            close()
            return@callbackFlow
        }
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val reg = db.collection("rooms").document(cleanRoom)
            .collection("kickVotes")
            .whereNotEqualTo("targetUserId", uid)
            .addSnapshotListener { snap, err ->
                if (err != null) {
                    close(err)
                    return@addSnapshotListener
                }
                val map = mutableMapOf<String, KickVoteSummary>()
                snap?.documents?.forEach { doc ->
                    val targetId = doc.getString("targetUserId") ?: doc.id
                    if (targetId == uid) return@forEach
                    val voters = (doc.get("voters") as? List<*>)
                        ?.mapNotNull { it as? String }
                        ?.distinct()
                        .orEmpty()
                    if (voters.isNotEmpty()) {
                        map[targetId] = KickVoteSummary(
                            targetUserId = targetId,
                            voteCount = voters.size,
                            votedByMe = uid in voters,
                        )
                    }
                }
                trySend(map)
            }
        awaitClose { reg.remove() }
    }

    /**
     * Real-time listener for an anonymous kick notice targeting the current user in [roomId].
     * Emits the kicked timestamp (> 0) if the current user has been removed from the room.
     */
    fun observeMyKickNotice(roomId: String): Flow<Long?> = callbackFlow {
        val uid = FirebaseAuth.getInstance().currentUser?.uid
        if (uid.isNullOrBlank()) {
            trySend(null)
            close()
            return@callbackFlow
        }
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val reg = db.collection("rooms").document(cleanRoom)
            .collection("kicks").document(uid)
            .addSnapshotListener { snap, err ->
                if (err != null) {
                    close(err)
                    return@addSnapshotListener
                }
                if (snap != null && snap.exists()) {
                    val nowMs = System.currentTimeMillis()
                    val kickedAtMs = (snap.getLong("kickedAtMs") ?: nowMs).coerceAtLeast(1L)
                    val bannedUntilMs = snap.getLong("bannedUntilMs")
                        ?: snap.getTimestamp("bannedUntil")?.toDate()?.time
                        ?: (kickedAtMs + KickVoteEngine.KICK_BAN_DURATION_MS)
                    val isActiveBan = KickVoteEngine.remainingBanMs(bannedUntilMs, nowMs) > 0L
                    if (isActiveBan) {
                        trySend(kickedAtMs)
                    } else {
                        trySend(null)
                    }
                } else {
                    trySend(null)
                }
            }
        awaitClose { reg.remove() }
    }

    /** Returns remaining kick ban duration in ms for [roomId] (`0L` if not banned or cooldown expired). */
    suspend fun getKickBanRemainingMs(roomId: String, nowMs: Long = System.currentTimeMillis()): Long {
        if (roomId.isBlank()) return 0L
        val uid = ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val snap = db.collection("rooms").document(cleanRoom)
            .collection("kicks").document(uid)
            .get()
            .await()
        if (!snap.exists()) return 0L
        val kickedAtMs = snap.getLong("kickedAtMs") ?: 0L
        val bannedUntilMs = snap.getLong("bannedUntilMs")
            ?: snap.getTimestamp("bannedUntil")?.toDate()?.time
            ?: (if (kickedAtMs > 0L) kickedAtMs + KickVoteEngine.KICK_BAN_DURATION_MS else 0L)
        return KickVoteEngine.remainingBanMs(bannedUntilMs, nowMs)
    }

    /** Returns true if an active 7-day kick ban exists for the current user in [roomId]. */
    suspend fun hasPendingKickNotice(roomId: String): Boolean =
        getKickBanRemainingMs(roomId) > 0L

    /** Marks the kick notice as acknowledged without deleting the 7-day rejoin cooldown doc. */
    suspend fun acknowledgeMyKickNotice(roomId: String) {
        if (roomId.isBlank()) return
        val uid = ensureSignedIn()
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        db.collection("rooms").document(cleanRoom)
            .collection("kicks").document(uid)
            .update("noticed", true)
            .await()
    }

    /**
     * Atomically toggles the current user's anonymous vote to kick [targetUserId] in [roomId].
     * Returns `(newVoteCount, votedByMe, wasKicked)`.
     * When `newVoteCount >= 3`, writes an anonymous kick notice (zero voter IDs), removes
     * [targetUserId] from `rooms/{roomId}/members`, and cleans up `kickVotes/{targetUserId}`.
     */
    suspend fun toggleKickVote(
        roomId: String,
        targetUserId: String,
    ): Triple<Int, Boolean, Boolean> {
        if (roomId.isBlank() || targetUserId.isBlank()) return Triple(0, false, false)
        val uid = ensureSignedIn()
        if (uid == targetUserId) return Triple(0, false, false)
        val db = requireDb()
        val cleanRoom = normalizeRoomId(roomId)
        val voteRef = db.collection("rooms").document(cleanRoom)
            .collection("kickVotes").document(targetUserId)

        val (newCount, nowVoted) = db.runTransaction { tx ->
            val snap = tx.get(voteRef)
            val existing = (snap.get("voters") as? List<*>)
                ?.mapNotNull { it as? String }
                ?.distinct()
                ?.toMutableList()
                ?: mutableListOf()
            val voted: Boolean
            if (uid in existing) {
                existing.removeAll { it == uid }
                voted = false
            } else {
                existing.add(uid)
                voted = true
            }
            if (existing.isEmpty()) {
                if (snap.exists()) tx.delete(voteRef)
            } else {
                tx.set(
                    voteRef,
                    mapOf(
                        "targetUserId" to targetUserId,
                        "voters" to existing,
                        "updatedAt" to System.currentTimeMillis(),
                        "expireAt" to transitExpireAt(),
                    ),
                )
            }
            existing.size to voted
        }.await()

        if (KickVoteEngine.shouldKick(newCount)) {
            // 3+ distinct votes committed on server — now execute anonymous kick & clean up vote doc
            val kickNoticeRef = db.collection("rooms").document(cleanRoom)
                .collection("kicks").document(targetUserId)
            val memberRef = db.collection("rooms").document(cleanRoom)
                .collection("members").document(targetUserId)
            // Notice contains ZERO voter UIDs or names, and enforces a 7-day rejoin cooldown
            val kickNowMs = System.currentTimeMillis()
            val bannedUntilMs = kickNowMs + KickVoteEngine.KICK_BAN_DURATION_MS
            kickNoticeRef.set(
                mapOf(
                    "roomId" to cleanRoom,
                    "kickedAtMs" to kickNowMs,
                    "bannedUntilMs" to bannedUntilMs,
                    "bannedUntil" to Timestamp(Date(bannedUntilMs)),
                    "noticed" to false,
                    "expireAt" to transitExpireAt(kickNowMs),
                ),
            ).await()
            runCatching { memberRef.delete().await() }
            runCatching { voteRef.delete().await() }
            return Triple(newCount, nowVoted, true)
        }
        return Triple(newCount, nowVoted, false)
    }

    private fun parseBulletinPost(doc: DocumentSnapshot): BulletinPost? {
        val authorId = doc.getString("authorUserId") ?: return null
        val authorName = doc.getString("authorDisplayName") ?: "Friend"
        val likedBy = (doc.get("likedBy") as? List<*>)?.mapNotNull { it as? String }.orEmpty()
        val rawReactions = (doc.get("reactions") as? Map<*, *>).orEmpty()
        val reactions = linkedMapOf<String, List<String>>()
        rawReactions.forEach { (k, v) ->
            val key = k as? String ?: return@forEach
            val uids = (v as? List<*>)?.mapNotNull { it as? String }.orEmpty()
            if (uids.isNotEmpty()) reactions[key] = uids
        }
        if (likedBy.isNotEmpty() && "❤️" !in reactions) {
            reactions["❤️"] = likedBy
        }
        val comments = (doc.get("comments") as? List<*>)?.mapNotNull { item ->
            val m = item as? Map<*, *> ?: return@mapNotNull null
            val cid = (m["id"] as? String)?.takeIf { it.isNotBlank() } ?: return@mapNotNull null
            val cText = (m["text"] as? String)?.takeIf { it.isNotBlank() } ?: return@mapNotNull null
            BulletinComment(
                id = cid,
                authorUserId = (m["authorUserId"] as? String) ?: "",
                authorDisplayName = (m["authorDisplayName"] as? String) ?: "Friend",
                text = cText,
                createdAtMs = (m["createdAtMs"] as? Number)?.toLong() ?: 0L,
            )
        }.orEmpty()
        val attached = parsePostcardMap(null, doc.get("attachedPostcard") as? Map<*, *>)
        return BulletinPost(
            id = doc.getString("id")?.takeIf { it.isNotBlank() } ?: doc.id,
            authorUserId = authorId,
            authorDisplayName = authorName,
            authorAvatarType = doc.getString("authorAvatarType") ?: "preset",
            authorAvatarId = doc.getString("authorAvatarId") ?: "shiba",
            authorAvatarBase64 = doc.getString("authorAvatarBase64"),
            authorFrame1Url = doc.getString("authorFrame1Url"),
            authorFrame2Url = doc.getString("authorFrame2Url"),
            text = doc.getString("text") ?: "",
            attachedPostcard = attached,
            likedBy = likedBy,
            reactions = reactions,
            comments = comments,
            mentionedUserIds = (doc.get("mentionedUserIds") as? List<*>)?.mapNotNull { it as? String }.orEmpty(),
            createdAtMs = (doc.getLong("createdAtMs") ?: 0L).coerceAtLeast(0L),
        )
    }

    private fun serializePostcard(p: Postcard): Map<String, Any?> = mapOf(
        "id" to p.id,
        "fromUserId" to p.fromUserId,
        "fromDisplayName" to p.fromDisplayName,
        "toUserId" to p.toUserId,
        "toDisplayName" to p.toDisplayName,
        "messengerSkinId" to p.messengerSkinId,
        "messengerFrame1Url" to p.messengerFrame1Url,
        "messengerFrame2Url" to p.messengerFrame2Url,
        "frameThemeId" to p.frameThemeId,
        "premadeSceneId" to p.premadeSceneId,
        "souvenirImageUrl" to p.souvenirImageUrl,
        "photoBase64" to p.photoBase64,
        "message" to p.message.take(120),
        "isSouvenir" to p.isSouvenir,
        "isBaked" to p.isBaked,
        "read" to p.read,
        "rejected" to p.rejected,
        "createdAtMs" to p.createdAtMs,
    )

    private fun parsePostcardMap(docId: String?, data: Map<*, *>?): Postcard? {
        if (data == null) return null
        val id = (data["id"] as? String)?.takeIf { it.isNotBlank() } ?: docId ?: return null
        val messenger = (data["messengerSkinId"] as? String)?.takeIf { it.isNotBlank() } ?: return null
        return Postcard(
            id = id,
            fromUserId = (data["fromUserId"] as? String) ?: "",
            fromDisplayName = (data["fromDisplayName"] as? String) ?: "",
            toUserId = (data["toUserId"] as? String) ?: "",
            toDisplayName = (data["toDisplayName"] as? String) ?: "",
            messengerSkinId = messenger,
            messengerFrame1Url = data["messengerFrame1Url"] as? String,
            messengerFrame2Url = data["messengerFrame2Url"] as? String,
            frameThemeId = (data["frameThemeId"] as? String) ?: "pusheen",
            premadeSceneId = data["premadeSceneId"] as? String,
            souvenirImageUrl = data["souvenirImageUrl"] as? String,
            photoBase64 = data["photoBase64"] as? String,
            message = (data["message"] as? String) ?: "",
            isSouvenir = (data["isSouvenir"] as? Boolean) ?: false,
            isBaked = (data["isBaked"] as? Boolean) ?: false,
            read = (data["read"] as? Boolean) ?: false,
            rejected = (data["rejected"] as? Boolean) ?: false,
            createdAtMs = (data["createdAtMs"] as? Number)?.toLong() ?: 0L,
        )
    }

    data class OtaSignal(
        val bundleVersion: String,
        val minNativeVersionCode: Int = 1,
        val changelogEn: String = "",
        val changelogZh: String = "",
        val latestNativeVersionCode: Int = 0,
        val latestNativeVersionName: String = "",
    )

    /** Real-time Firestore listener on `appConfig/ota` to notify open apps within ~1-2s of a new release. */
    fun observeOtaSignal(): Flow<OtaSignal?> = callbackFlow {
        val db = runCatching { requireDb() }.getOrNull() ?: run {
            trySend(null)
            close()
            return@callbackFlow
        }
        val reg = db.collection("appConfig")
            .document("ota")
            .addSnapshotListener { snap, err ->
                if (err != null) {
                    // Transient network/rules error: keep stream alive without crashing
                    return@addSnapshotListener
                }
                if (snap == null || !snap.exists()) {
                    trySend(null)
                    return@addSnapshotListener
                }
                val ver = snap.getString("bundleVersion")?.trim().orEmpty()
                if (ver.isBlank()) {
                    trySend(null)
                    return@addSnapshotListener
                }
                trySend(
                    OtaSignal(
                        bundleVersion = ver,
                        minNativeVersionCode = (snap.getLong("minNativeVersionCode") ?: 1L).toInt(),
                        changelogEn = snap.getString("changelogEn").orEmpty(),
                        changelogZh = snap.getString("changelogZh").orEmpty(),
                        latestNativeVersionCode = (snap.getLong("latestNativeVersionCode") ?: 0L).toInt(),
                        latestNativeVersionName = snap.getString("latestNativeVersionName").orEmpty(),
                    ),
                )
            }
        awaitClose { reg.remove() }
    }

    private fun parseMember(doc: DocumentSnapshot): RoomRankingUtils.RawRoomMember? {
        val uid = doc.id
        val name = doc.getString("displayName") ?: return null
        val msgs = (doc.get("customMessages") as? List<*>)?.mapNotNull { it as? String }.orEmpty()
        val showoffs = (doc.get("showoffPostcards") as? List<*>)
            ?.mapNotNull { item -> parsePostcardMap(null, item as? Map<*, *>) }
            ?.take(PostcardCatalog.MAX_SHOWOFF_POSTCARDS)
            .orEmpty()
        val companions = (doc.get("companionPets") as? List<*>)
            ?.mapNotNull { item ->
                val m = item as? Map<*, *> ?: return@mapNotNull null
                val cid = (m["id"] as? String)?.trim()?.takeIf { it.isNotBlank() } ?: return@mapNotNull null
                WalkingCompanion(
                    id = cid,
                    frame1Url = m["frame1Url"] as? String,
                    frame2Url = m["frame2Url"] as? String,
                )
            }
            ?.take(PetCareEngine.MAX_WALK_SQUAD_SIZE)
            .orEmpty()
        return RoomRankingUtils.RawRoomMember(
            userId = uid,
            displayName = name,
            avatarType = doc.getString("avatarType") ?: "preset",
            avatarId = doc.getString("avatarId") ?: "shiba",
            avatarBase64 = doc.getString("avatarBase64"),
            avatarFrame1Url = doc.getString("avatarFrame1Url"),
            avatarFrame2Url = doc.getString("avatarFrame2Url"),
            customMessages = msgs,
            weekStart = doc.getString("weekStart") ?: "",
            weeklySteps = (doc.getLong("weeklySteps") ?: 0L).toInt(),
            rawWeeklySteps = (doc.getLong("rawWeeklySteps") ?: doc.getLong("weeklySteps") ?: 0L).toInt(),
            todayDate = doc.getString("todayDate") ?: "",
            todaySteps = (doc.getLong("todaySteps") ?: 0L).toInt(),
            petBoostPercent = (doc.getLong("petBoostPercent") ?: 0L).toInt(),
            walkStreak = (doc.getLong("walkStreak") ?: 0L).toInt().coerceAtLeast(0),
            showoffPostcards = showoffs,
            companionPets = companions,
        )
    }
}
