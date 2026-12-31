package com.stepparty.app.ota

import android.content.Context
import com.stepparty.app.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import com.stepparty.app.net.HappyEyeballsDnsNameResolverProvider
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import java.net.URL
import java.security.MessageDigest

data class OtaManifest(
    val bundleVersion: String,
    val minNativeVersionCode: Int,
    val bundleUrl: String,
    val sha256: String,
    val changelogEn: String = "",
    val changelogZh: String = "",
)

data class OtaCheckResult(
    val updated: Boolean,
    val version: String,
    val changelogEn: String = "",
    val changelogZh: String = "",
    val message: String = "",
)

/**
 * GitHub-hosted OTA React Native JS bundle manager with SHA-256 verification and
 * automatic crash-loop rollback to the APK's built-in `assets://index.android.bundle`.
 */
object OtaBundleManager {
    const val DEFAULT_MANIFEST_URL =
        "https://raw.githubusercontent.com/ChihChiu29/games2/main/stepparty/ota/v4/manifest.json"
    private const val PREFS_NAME = "pawparty_ota_prefs"
    private const val KEY_ACTIVE_PATH = "active_bundle_path"
    private const val KEY_ACTIVE_VERSION = "active_bundle_version"
    private const val KEY_ACTIVE_NATIVE_CODE = "active_native_version_code"
    private const val KEY_BOOT_FAILURES = "pending_boot_failures"
    private const val KEY_MANIFEST_URL = "custom_manifest_url"
    private const val MAX_CRASH_ATTEMPTS = 3
    private const val MAX_BUNDLE_BYTES = 15 * 1024 * 1024 // 15 MB safety cap
    private const val OTA_SUBDIR = "ota/v4"

    /**
     * Called by [com.stepparty.app.PawPartyApplication] during ReactNativeHost startup.
     * Returns the absolute file path to a verified OTA bundle, or `null` to use the
     * APK's built-in `assets://index.android.bundle`.
     */
    fun resolveJsBundleFilePath(context: Context): String? {
        val appCtx = context.applicationContext
        val prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val savedPath = prefs.getString(KEY_ACTIVE_PATH, null) ?: return null
        val savedNativeCode = prefs.getInt(KEY_ACTIVE_NATIVE_CODE, -1)

        // If user upgraded the native APK, clear older OTA bundles so the fresh APK bundle runs
        if (savedNativeCode != BuildConfig.VERSION_CODE) {
            clearActiveOta(appCtx)
            return null
        }

        val file = File(savedPath)
        if (!file.exists() || file.length() <= 0L) {
            clearActiveOta(appCtx)
            return null
        }

        // Crash-loop protection: if JS failed to mark boot healthy twice in a row, roll back
        val failures = prefs.getInt(KEY_BOOT_FAILURES, 0)
        if (failures >= MAX_CRASH_ATTEMPTS) {
            runCatching { file.delete() }
            clearActiveOta(appCtx)
            return null
        }

        // Commit synchronously so the failure count persists even if Hermes crashes immediately on boot
        prefs.edit().putInt(KEY_BOOT_FAILURES, failures + 1).commit()
        return file.absolutePath
    }

    /** Called by React Native JS right after mounting App.tsx to confirm the OTA bundle booted cleanly. */
    fun markBootHealthy(context: Context) {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putInt(KEY_BOOT_FAILURES, 0).apply()
    }

    fun getActiveBundleVersion(context: Context): String {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val savedNativeCode = prefs.getInt(KEY_ACTIVE_NATIVE_CODE, -1)
        val savedPath = prefs.getString(KEY_ACTIVE_PATH, null)
        val failures = prefs.getInt(KEY_BOOT_FAILURES, 0)
        return if (savedNativeCode == BuildConfig.VERSION_CODE &&
            failures < MAX_CRASH_ATTEMPTS &&
            !savedPath.isNullOrBlank() &&
            File(savedPath).exists()
        ) {
            prefs.getString(KEY_ACTIVE_VERSION, BuildConfig.CONTENT_VERSION) ?: BuildConfig.CONTENT_VERSION
        } else {
            BuildConfig.CONTENT_VERSION
        }
    }

    fun isUsingOtaBundle(context: Context): Boolean {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val savedNativeCode = prefs.getInt(KEY_ACTIVE_NATIVE_CODE, -1)
        val savedPath = prefs.getString(KEY_ACTIVE_PATH, null)
        val failures = prefs.getInt(KEY_BOOT_FAILURES, 0)
        return savedNativeCode == BuildConfig.VERSION_CODE &&
            failures < MAX_CRASH_ATTEMPTS &&
            !savedPath.isNullOrBlank() &&
            File(savedPath).exists()
    }

    fun clearActiveOta(context: Context) {
        val appCtx = context.applicationContext
        val prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit()
            .remove(KEY_ACTIVE_PATH)
            .remove(KEY_ACTIVE_VERSION)
            .remove(KEY_ACTIVE_NATIVE_CODE)
            .putInt(KEY_BOOT_FAILURES, 0)
            .commit()
    }

    fun getManifestUrl(context: Context): String {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val saved = prefs.getString(KEY_MANIFEST_URL, null)?.trim()
        return if (!saved.isNullOrBlank() && saved.startsWith("https://", ignoreCase = true)) {
            saved
        } else {
            DEFAULT_MANIFEST_URL
        }
    }

    /** Overrides the OTA manifest URL (HTTPS-only), or resets to [DEFAULT_MANIFEST_URL] if blank/null. */
    fun setManifestUrl(context: Context, url: String?): String {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val clean = url?.trim().orEmpty()
        if (clean.isEmpty()) {
            prefs.edit().remove(KEY_MANIFEST_URL).apply()
            return DEFAULT_MANIFEST_URL
        }
        require(clean.startsWith("https://", ignoreCase = true)) { "OTA manifest URL must use HTTPS" }
        prefs.edit().putString(KEY_MANIFEST_URL, clean).apply()
        return clean
    }

    /**
     * Checks `manifest.json` ONLY — never downloads or stages the JS bundle.
     * Used to show a "new update available" banner without auto-updating.
     */
    suspend fun checkAvailableUpdate(
        context: Context,
        manifestUrl: String = getManifestUrl(context),
    ): OtaCheckResult = withContext(Dispatchers.IO) {
        val currentVersion = getActiveBundleVersion(context)
        val manifestText = httpGetText(manifestUrl)
            ?: return@withContext OtaCheckResult(
                updated = false,
                version = currentVersion,
                message = "Could not fetch OTA manifest",
            )
        val manifest = parseManifestJson(manifestText)
            ?: return@withContext OtaCheckResult(
                updated = false,
                version = currentVersion,
                message = "Invalid OTA manifest",
            )

        if (BuildConfig.VERSION_CODE < manifest.minNativeVersionCode) {
            return@withContext OtaCheckResult(
                updated = false,
                version = currentVersion,
                message = "Newer App Shell required (minVersionCode=${manifest.minNativeVersionCode})",
            )
        }

        if (!isNewerVersion(manifest.bundleVersion, currentVersion)) {
            return@withContext OtaCheckResult(
                updated = false,
                version = currentVersion,
                message = "Up to date (v$currentVersion)",
            )
        }

        OtaCheckResult(
            updated = true,
            version = manifest.bundleVersion,
            changelogEn = manifest.changelogEn,
            changelogZh = manifest.changelogZh,
            message = "Content Patch v${manifest.bundleVersion} available",
        )
    }

    suspend fun checkAndDownloadUpdate(
        context: Context,
        manifestUrl: String = getManifestUrl(context),
    ): OtaCheckResult = withContext(Dispatchers.IO) {
        val currentVersion = getActiveBundleVersion(context)
        val manifestText = httpGetText(manifestUrl)
            ?: return@withContext OtaCheckResult(
                updated = false,
                version = currentVersion,
                message = "Could not fetch OTA manifest",
            )
        val manifest = parseManifestJson(manifestText)
            ?: return@withContext OtaCheckResult(
                updated = false,
                version = currentVersion,
                message = "Invalid OTA manifest",
            )

        if (BuildConfig.VERSION_CODE < manifest.minNativeVersionCode) {
            return@withContext OtaCheckResult(
                updated = false,
                version = currentVersion,
                message = "Newer APK shell required (minVersionCode=${manifest.minNativeVersionCode})",
            )
        }

        if (!isNewerVersion(manifest.bundleVersion, currentVersion)) {
            return@withContext OtaCheckResult(
                updated = false,
                version = currentVersion,
                message = "Up to date (v$currentVersion)",
            )
        }

        if (!manifest.bundleUrl.startsWith("https://", ignoreCase = true)) {
            return@withContext OtaCheckResult(
                updated = false,
                version = currentVersion,
                message = "Rejected non-HTTPS OTA bundle URL",
            )
        }

        val bundleBytes = httpGetBytes(manifest.bundleUrl)
            ?: return@withContext OtaCheckResult(
                updated = false,
                version = currentVersion,
                message = "Failed to download OTA bundle",
            )

        if (manifest.sha256.isBlank()) {
            return@withContext OtaCheckResult(
                updated = false,
                version = currentVersion,
                message = "Rejected OTA manifest without SHA-256",
            )
        }
        val actualSha = sha256Hex(bundleBytes)
        if (!actualSha.equals(manifest.sha256, ignoreCase = true)) {
            return@withContext OtaCheckResult(
                updated = false,
                version = currentVersion,
                message = "SHA-256 mismatch for OTA bundle",
            )
        }

        val appCtx = context.applicationContext
        val dir = File(appCtx.filesDir, OTA_SUBDIR).apply { mkdirs() }
        val safeVer = manifest.bundleVersion.replace(Regex("[^A-Za-z0-9._-]"), "_")
        val targetFile = File(dir, "bundle_$safeVer.js")
        val tmpFile = File(dir, "bundle_$safeVer.js.tmp")
        FileOutputStream(tmpFile).use { it.write(bundleBytes) }
        if (!tmpFile.renameTo(targetFile)) {
            tmpFile.copyTo(targetFile, overwrite = true)
            tmpFile.delete()
        }

        // Prune older OTA bundles
        dir.listFiles()?.forEach { f ->
            if (f.name != targetFile.name) runCatching { f.delete() }
        }

        val prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit()
            .putString(KEY_ACTIVE_PATH, targetFile.absolutePath)
            .putString(KEY_ACTIVE_VERSION, manifest.bundleVersion)
            .putInt(KEY_ACTIVE_NATIVE_CODE, BuildConfig.VERSION_CODE)
            .putInt(KEY_BOOT_FAILURES, 0)
            .commit()

        OtaCheckResult(
            updated = true,
            version = manifest.bundleVersion,
            changelogEn = manifest.changelogEn,
            changelogZh = manifest.changelogZh,
            message = "Downloaded v${manifest.bundleVersion}",
        )
    }

    internal fun parseManifestJson(raw: String): OtaManifest? = runCatching {
        val obj = Json.parseToJsonElement(raw).jsonObject
        val version = obj["bundleVersion"]?.jsonPrimitive?.content?.trim().orEmpty()
        val url = obj["bundleUrl"]?.jsonPrimitive?.content?.trim().orEmpty()
        if (version.isBlank() || url.isBlank()) return@runCatching null
        OtaManifest(
            bundleVersion = version,
            minNativeVersionCode = obj["minNativeVersionCode"]?.jsonPrimitive?.intOrNull ?: 1,
            bundleUrl = url,
            sha256 = obj["sha256"]?.jsonPrimitive?.content?.trim().orEmpty(),
            changelogEn = obj["changelogEn"]?.jsonPrimitive?.content.orEmpty(),
            changelogZh = obj["changelogZh"]?.jsonPrimitive?.content.orEmpty(),
        )
    }.getOrNull()

    internal fun isNewerVersion(remote: String, current: String): Boolean {
        val rParts = extractVersionParts(remote)
        val cParts = extractVersionParts(current)
        val maxLen = maxOf(rParts.size, cParts.size)
        for (i in 0 until maxLen) {
            val r = rParts.getOrElse(i) { 0 }
            val c = cParts.getOrElse(i) { 0 }
            if (r != c) return r > c
        }
        return false
    }

    private fun extractVersionParts(version: String): List<Int> =
        Regex("""\d+""").findAll(version.trim()).map { it.value.toIntOrNull() ?: 0 }.toList()

    internal fun sha256Hex(bytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
        return digest.joinToString("") { "%02x".format(it) }
    }

    private fun cacheBust(urlStr: String): String {
        val sep = if (urlStr.contains("?")) "&" else "?"
        return "${urlStr}${sep}t=${System.currentTimeMillis()}"
    }

    private fun httpGetText(urlStr: String): String? =
        httpGetBytes(cacheBust(urlStr))?.toString(Charsets.UTF_8)

    private fun httpGetBytes(urlStr: String): ByteArray? = runCatching {
        val client = HappyEyeballsDnsNameResolverProvider.sharedHttpClient(
            connectTimeoutMs = 10_000L,
            readTimeoutMs = 20_000L,
            followRedirects = false,
        )
        var currentUrl = urlStr
        var redirects = 0
        while (redirects < 6) {
            if (!currentUrl.startsWith("https://", ignoreCase = true)) return@runCatching null
            val req = Request.Builder()
                .url(currentUrl)
                .header("Cache-Control", "no-cache")
                .get()
                .build()
            client.newCall(req).execute().use { resp ->
                val code = resp.code
                if (code in 300..399) {
                    val loc = resp.header("Location") ?: return@runCatching null
                    val nextUrl = URL(URL(currentUrl), loc).toString()
                    if (!nextUrl.startsWith("https://", ignoreCase = true)) return@runCatching null
                    currentUrl = nextUrl
                    redirects++
                    return@use
                }
                if (code !in 200..299) return@runCatching null
                val body = resp.body ?: return@runCatching null
                val out = java.io.ByteArrayOutputStream()
                val buf = ByteArray(16 * 1024)
                var total = 0
                body.byteStream().use { input ->
                    while (true) {
                        val n = input.read(buf)
                        if (n <= 0) break
                        total += n
                        if (total > MAX_BUNDLE_BYTES) return@runCatching null
                        out.write(buf, 0, n)
                    }
                }
                return@runCatching out.toByteArray()
            }
        }
        null
    }.getOrNull()
}
