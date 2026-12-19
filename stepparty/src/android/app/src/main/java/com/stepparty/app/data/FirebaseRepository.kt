package com.stepparty.app.data

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.SetOptions
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import java.time.LocalDate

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

    /** Signs in anonymously if needed and returns the persistent device UID. */
    suspend fun ensureSignedIn(): String {
        val auth = requireAuth()
        auth.currentUser?.uid?.let { return it }
        val result = auth.signInAnonymously().await()
        return result.user?.uid ?: error("Firebase anonymous sign-in failed")
    }

    /**
     * Saves the user's profile, joins [newRoomId], and removes them from [oldRoomId] if changed.
     */
    suspend fun saveProfileAndJoinRoom(
        displayName: String,
        avatarType: String,
        avatarId: String,
        avatarBase64: String?,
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
            "customMessages" to cleanMsgs,
            "roomId" to cleanRoom,
            "updatedAt" to nowMs,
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

        val memberDoc = mapOf(
            "userId" to uid,
            "displayName" to cleanName,
            "avatarType" to avatarType,
            "avatarId" to avatarId,
            "avatarBase64" to (if (avatarType == "custom") avatarBase64 else null),
            "customMessages" to nonBlankMsgs,
            "weekStart" to wsStr,
            "weeklySteps" to existingWeekly,
            "todayDate" to todayStr,
            "todaySteps" to existingToday,
            "updatedAt" to nowMs,
        )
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
            if (prunedAny) dirtyYears.add(yr)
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

        // Persist modified year docs
        val nowMs = System.currentTimeMillis()
        for (yr in dirtyYears) {
            val ym = yearMaps[yr] ?: continue
            db.collection("users").document(uid)
                .collection("stepYears").document(yr.toString())
                .set(mapOf("days" to ym, "updatedAt" to nowMs))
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

        val currentWeeklySteps = sumWeek(currentWs)
        val todaySteps = allDays[today] ?: 0
        val nonBlankMsgs = profile.customMessages.map { it.trim() }.filter { it.isNotEmpty() }.take(5)
        val avatarB64 = if (profile.avatarType == "custom") profile.avatarBase64 else null

        // Update live room member doc
        val memberDoc = mapOf(
            "userId" to uid,
            "displayName" to profile.displayName.trim().take(32),
            "avatarType" to profile.avatarType,
            "avatarId" to profile.avatarId,
            "avatarBase64" to avatarB64,
            "customMessages" to nonBlankMsgs,
            "weekStart" to currentWs.toString(),
            "weeklySteps" to currentWeeklySteps,
            "todayDate" to today.toString(),
            "todaySteps" to todaySteps,
            "updatedAt" to nowMs,
        )
        db.collection("rooms").document(cleanRoom)
            .collection("members").document(uid)
            .set(memberDoc, SetOptions.merge())
            .await()

        // Update room weekly history entries for every touched week
        val weekEntriesCol = db.collection("rooms").document(cleanRoom).collection("weekEntries")
        for (ws in touchedWeeks) {
            val wTotal = sumWeek(ws)
            if (wTotal > 0 || ws == currentWs) {
                val we = TwTimeUtils.weekEndSaturday(ws)
                val entryId = "${ws}_${uid}"
                val entryDoc = mapOf(
                    "weekStart" to ws.toString(),
                    "weekEnd" to we.toString(),
                    "userId" to uid,
                    "displayName" to profile.displayName.trim().take(32),
                    "avatarType" to profile.avatarType,
                    "avatarId" to profile.avatarId,
                    "avatarBase64" to avatarB64,
                    "weeklySteps" to wTotal,
                    "updatedAt" to nowMs,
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

    private fun parseMember(doc: DocumentSnapshot): RoomRankingUtils.RawRoomMember? {
        val uid = doc.id
        val name = doc.getString("displayName") ?: return null
        val msgs = (doc.get("customMessages") as? List<*>)?.mapNotNull { it as? String }.orEmpty()
        return RoomRankingUtils.RawRoomMember(
            userId = uid,
            displayName = name,
            avatarType = doc.getString("avatarType") ?: "preset",
            avatarId = doc.getString("avatarId") ?: "shiba",
            avatarBase64 = doc.getString("avatarBase64"),
            customMessages = msgs,
            weekStart = doc.getString("weekStart") ?: "",
            weeklySteps = (doc.getLong("weeklySteps") ?: 0L).toInt(),
            todayDate = doc.getString("todayDate") ?: "",
            todaySteps = (doc.getLong("todaySteps") ?: 0L).toInt(),
        )
    }
}
