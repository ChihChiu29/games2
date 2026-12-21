package com.stepparty.app.data

import android.content.Context
import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * File-backed on-device postcard store supporting up to 1,000 accepted postcards smoothly:
 * - Each postcard's WebP image is saved as its own file in `filesDir/postcards/{safeId}.webp` (~35 KB)
 *   so LazyColumn + Coil only decodes the 2–3 images visible on screen.
 * - `filesDir/accepted_postcards_index.json` holds ONLY lightweight metadata (~250 bytes/card,
 *   ~250 KB total at 1,000 cards) — zero Base64 strings in JSON!
 * - Automatically migrates legacy `accepted_postcards.json` on first read.
 */
class LocalPostcardStore(private val context: Context) {
    private val mutex = Mutex()

    private val photosDir: File
        get() = File(context.filesDir, "postcards").apply { if (!exists()) mkdirs() }

    private val indexFile: File
        get() = File(context.filesDir, "accepted_postcards_index.json")

    private val legacyFile: File
        get() = File(context.filesDir, "accepted_postcards.json")

    private fun safePhotoFile(id: String): File {
        val safe = id.replace(Regex("[^a-zA-Z0-9_\\-]"), "_").take(80)
        return File(photosDir, "$safe.webp")
    }

    suspend fun loadReceived(): List<Postcard> = withContext(Dispatchers.IO) {
        mutex.withLock {
            migrateLegacyIfNeededUnsafe()
            readIndexUnsafe()
        }
    }

    suspend fun countAccepted(): Int = withContext(Dispatchers.IO) {
        mutex.withLock {
            migrateLegacyIfNeededUnsafe()
            readIndexUnsafe().size
        }
    }

    /**
     * Saves an accepted postcard's photo to disk and appends its metadata to the index.
     * Returns the stored [Postcard] with `localPhotoPath` populated and `photoBase64` cleared.
     */
    suspend fun addReceived(postcard: Postcard): Postcard = withContext(Dispatchers.IO) {
        mutex.withLock {
            migrateLegacyIfNeededUnsafe()
            var localPath = postcard.localPhotoPath
            if (localPath.isNullOrBlank() && !postcard.photoBase64.isNullOrBlank()) {
                val outFile = safePhotoFile(postcard.id)
                runCatching {
                    val bytes = Base64.decode(postcard.photoBase64, Base64.DEFAULT)
                    outFile.writeBytes(bytes)
                    localPath = outFile.absolutePath
                }
            }
            val stored = postcard.copy(
                read = true,
                photoBase64 = null,
                localPhotoPath = localPath,
            )
            val existing = readIndexUnsafe()
            val updated = (listOf(stored) + existing.filterNot { it.id == stored.id })
                .sortedByDescending { it.createdAtMs }
                .take(PostcardCatalog.MAX_ACCEPTED_POSTCARDS)
            writeIndexUnsafe(updated)
            stored
        }
    }

    suspend fun deleteReceived(postcardId: String) = withContext(Dispatchers.IO) {
        mutex.withLock {
            migrateLegacyIfNeededUnsafe()
            val existing = readIndexUnsafe()
            val target = existing.firstOrNull { it.id == postcardId }
            val updated = existing.filterNot { it.id == postcardId }
            writeIndexUnsafe(updated)
            runCatching {
                val f = target?.localPhotoPath?.let { File(it) } ?: safePhotoFile(postcardId)
                if (f.exists()) f.delete()
            }
        }
    }

    /** Reads raw WebP bytes from `localPhotoPath` back into Base64 when pinning a Showoff card to Firestore. */
    suspend fun ensurePhotoBase64(postcard: Postcard): Postcard = withContext(Dispatchers.IO) {
        if (!postcard.photoBase64.isNullOrBlank()) return@withContext postcard
        val path = postcard.localPhotoPath ?: return@withContext postcard
        val b64 = runCatching {
            val f = File(path)
            if (f.isFile) Base64.encodeToString(f.readBytes(), Base64.NO_WRAP) else null
        }.getOrNull()
        if (b64 != null) postcard.copy(photoBase64 = b64) else postcard
    }

    private fun migrateLegacyIfNeededUnsafe() {
        if (!legacyFile.exists()) return
        runCatching {
            val root = JSONObject(legacyFile.readText(Charsets.UTF_8))
            val arr = root.optJSONArray("received")
            val migrated = mutableListOf<Postcard>()
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val id = o.optString("id").takeIf { it.isNotBlank() } ?: continue
                    val messenger = o.optString("messengerSkinId").takeIf { it.isNotBlank() } ?: continue
                    val b64 = o.optStringOrNull("photoBase64")
                    var localPath = o.optStringOrNull("localPhotoPath")
                    if (localPath == null && !b64.isNullOrBlank()) {
                        val f = safePhotoFile(id)
                        runCatching {
                            f.writeBytes(Base64.decode(b64, Base64.DEFAULT))
                            localPath = f.absolutePath
                        }
                    }
                    migrated.add(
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
                            photoBase64 = null,
                            localPhotoPath = localPath,
                            message = o.optString("message"),
                            isSouvenir = o.optBoolean("isSouvenir", false),
                            isBaked = o.optBoolean("isBaked", false),
                            read = true,
                            rejected = false,
                            createdAtMs = o.optLong("createdAtMs", 0L),
                        ),
                    )
                }
            }
            val current = readIndexUnsafe()
            val mergedById = linkedMapOf<String, Postcard>()
            current.forEach { mergedById[it.id] = it }
            migrated.forEach { mergedById.putIfAbsent(it.id, it) }
            writeIndexUnsafe(
                mergedById.values.sortedByDescending { it.createdAtMs }.take(PostcardCatalog.MAX_ACCEPTED_POSTCARDS),
            )
            legacyFile.delete()
        }
    }

    private fun readIndexUnsafe(): List<Postcard> {
        if (!indexFile.exists()) return emptyList()
        return runCatching {
            val arr = JSONArray(indexFile.readText(Charsets.UTF_8))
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
                        photoBase64 = null,
                        localPhotoPath = o.optStringOrNull("localPhotoPath"),
                        message = o.optString("message"),
                        isSouvenir = o.optBoolean("isSouvenir", false),
                        isBaked = o.optBoolean("isBaked", false),
                        read = o.optBoolean("read", true),
                        rejected = false,
                        createdAtMs = o.optLong("createdAtMs", 0L),
                    ),
                )
            }
            out
        }.getOrDefault(emptyList())
    }

    private fun writeIndexUnsafe(received: List<Postcard>) {
        runCatching {
            val arr = JSONArray()
            received.forEach { p ->
                arr.put(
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
                        put("localPhotoPath", p.localPhotoPath ?: JSONObject.NULL)
                        put("message", p.message)
                        put("isSouvenir", p.isSouvenir)
                        put("isBaked", p.isBaked)
                        put("read", p.read)
                        put("createdAtMs", p.createdAtMs)
                    },
                )
            }
            val tmp = File(context.filesDir, "accepted_postcards_index.json.tmp")
            tmp.writeText(arr.toString(), Charsets.UTF_8)
            tmp.renameTo(indexFile)
        }
    }

    private fun JSONObject.optStringOrNull(key: String): String? =
        if (isNull(key)) null else optString(key).takeIf { it.isNotBlank() }
}
