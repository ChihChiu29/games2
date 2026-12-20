package com.stepparty.app.data

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Persists accepted incoming postcards and local sent postcard receipts on-device so
 * transit photo payloads can be deleted from Firebase Firestore immediately after delivery.
 */
class LocalPostcardStore(private val context: Context) {
    private val mutex = Mutex()
    private val file: File
        get() = File(context.filesDir, "accepted_postcards.json")

    suspend fun loadAll(): Pair<List<Postcard>, List<Postcard>> = withContext(Dispatchers.IO) {
        mutex.withLock {
            readUnsafe()
        }
    }

    suspend fun addReceived(postcard: Postcard) = withContext(Dispatchers.IO) {
        mutex.withLock {
            val (rec, _) = readUnsafe()
            val updated = (listOf(postcard.copy(read = true)) + rec.filterNot { it.id == postcard.id })
                .sortedByDescending { it.createdAtMs }
                .take(MAX_STORED)
            writeUnsafe(updated, emptyList())
        }
    }

    suspend fun addSent(postcard: Postcard) = withContext(Dispatchers.IO) {
        mutex.withLock {
            val (rec, sent) = readUnsafe()
            val updated = (listOf(postcard) + sent.filterNot { it.id == postcard.id })
                .sortedByDescending { it.createdAtMs }
                .take(MAX_STORED)
            writeUnsafe(rec, updated)
        }
    }

    private fun readUnsafe(): Pair<List<Postcard>, List<Postcard>> {
        if (!file.exists()) return emptyList<Postcard>() to emptyList()
        return runCatching {
            val root = JSONObject(file.readText(Charsets.UTF_8))
            val rec = parseArray(root.optJSONArray("received"))
            val sent = parseArray(root.optJSONArray("sent"))
            rec to sent
        }.getOrDefault(emptyList<Postcard>() to emptyList())
    }

    private fun writeUnsafe(received: List<Postcard>, sent: List<Postcard>) {
        runCatching {
            val root = JSONObject().apply {
                put("received", toJsonArray(received))
                put("sent", toJsonArray(sent))
            }
            val tmp = File(context.filesDir, "accepted_postcards.json.tmp")
            tmp.writeText(root.toString(), Charsets.UTF_8)
            tmp.renameTo(file)
        }
    }

    private fun toJsonArray(list: List<Postcard>): JSONArray = JSONArray().apply {
        list.forEach { p ->
            put(
                JSONObject().apply {
                    put("id", p.id)
                    put("fromUserId", p.fromUserId)
                    put("fromDisplayName", p.fromDisplayName)
                    put("toUserId", p.toUserId)
                    put("toDisplayName", p.toDisplayName)
                    put("messengerSkinId", p.messengerSkinId)
                    put("messengerFrame1Url", p.messengerFrame1Url ?: JSONObject.NULL)
                    put("messengerFrame2Url", p.messengerFrame2Url ?: JSONObject.NULL)
                    put("frameThemeId", p.frameThemeId)
                    put("premadeSceneId", p.premadeSceneId ?: JSONObject.NULL)
                    put("souvenirImageUrl", p.souvenirImageUrl ?: JSONObject.NULL)
                    put("photoBase64", p.photoBase64 ?: JSONObject.NULL)
                    put("message", p.message)
                    put("isSouvenir", p.isSouvenir)
                    put("read", p.read)
                    put("rejected", p.rejected)
                    put("createdAtMs", p.createdAtMs)
                },
            )
        }
    }

    private fun parseArray(arr: JSONArray?): List<Postcard> {
        if (arr == null) return emptyList()
        val out = mutableListOf<Postcard>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val id = o.optString("id").takeIf { it.isNotBlank() } ?: continue
            val messenger = o.optString("messengerSkinId").takeIf { it.isNotBlank() } ?: continue
            out.add(
                Postcard(
                    id = id,
                    fromUserId = o.optString("fromUserId"),
                    fromDisplayName = o.optString("fromDisplayName"),
                    toUserId = o.optString("toUserId"),
                    toDisplayName = o.optString("toDisplayName"),
                    messengerSkinId = messenger,
                    messengerFrame1Url = o.optStringOrNull("messengerFrame1Url"),
                    messengerFrame2Url = o.optStringOrNull("messengerFrame2Url"),
                    frameThemeId = o.optString("frameThemeId", "pusheen"),
                    premadeSceneId = o.optStringOrNull("premadeSceneId"),
                    souvenirImageUrl = o.optStringOrNull("souvenirImageUrl"),
                    photoBase64 = o.optStringOrNull("photoBase64"),
                    message = o.optString("message"),
                    isSouvenir = o.optBoolean("isSouvenir", false),
                    read = o.optBoolean("read", true),
                    rejected = o.optBoolean("rejected", false),
                    createdAtMs = o.optLong("createdAtMs", 0L),
                ),
            )
        }
        return out
    }

    private fun JSONObject.optStringOrNull(key: String): String? =
        if (isNull(key)) null else optString(key).takeIf { it.isNotBlank() }

    companion object {
        private const val MAX_STORED = 100
    }
}
