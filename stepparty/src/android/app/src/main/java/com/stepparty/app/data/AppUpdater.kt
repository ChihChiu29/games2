package com.stepparty.app.data

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import com.stepparty.app.net.HappyEyeballsDnsNameResolverProvider
import com.stepparty.app.ui.theme.AppLanguage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.Request
import okhttp3.Response
import java.io.File
import java.io.FileOutputStream
import java.net.URL

data class AppUpdateInfo(
    val versionCode: Int = 0,
    val versionName: String,
    val downloadUrl: String,
    val changelogEn: String = "",
    val changelogZh: String = "",
) {
    fun isNewerThan(currentVersionCode: Int, currentVersionName: String = ""): Boolean {
        if (!downloadUrl.startsWith("https://")) return false
        if (versionCode > 0 && currentVersionCode > 0) {
            return versionCode > currentVersionCode
        }
        return AppUpdater.compareVersionNames(versionName, currentVersionName) > 0
    }

    fun localizedChangelog(language: AppLanguage): String =
        if (language == AppLanguage.ZH) {
            changelogZh.ifBlank { changelogEn }
        } else {
            changelogEn.ifBlank { changelogZh }
        }
}

enum class InstallLaunchResult {
    LAUNCHED_INSTALLER,
    NEEDS_UNKNOWN_SOURCES_PERMISSION,
}

object AppUpdater {

    const val GITHUB_RELEASES_API = "https://api.github.com/repos/ChihChiu29/games2/releases?per_page=100"
    const val AUTO_CHECK_INTERVAL_MS = 24L * 60L * 60L * 1000L // once per day
    private val json = Json { ignoreUnknownKeys = true }

    fun shouldAutoCheck(lastCheckMs: Long, nowMs: Long): Boolean =
        lastCheckMs <= 0L || (nowMs - lastCheckMs) >= AUTO_CHECK_INTERVAL_MS

    /** Returns the versioned cache file path for [versionName], e.g. cacheDir/updates/stepparty_v3.11.apk. */
    fun cachedApkFile(context: Context, versionName: String): File {
        val safeVer = versionName.replace(Regex("""[^A-Za-z0-9._-]"""), "_")
        val updatesDir = File(context.cacheDir, "updates")
        return File(updatesDir, "stepparty_v$safeVer.apk")
    }

    /**
     * Checks if a valid downloaded APK for [update] already exists in cacheDir/updates/.
     * Prevents re-downloading 25 MB after granting "Allow from this source" or retrying install.
     */
    suspend fun findCachedApkForUpdate(context: Context, update: AppUpdateInfo): File? =
        withContext(Dispatchers.IO) {
            val file = cachedApkFile(context, update.versionName)
            if (!file.isFile || file.length() < 100_000L) return@withContext null
            runCatching {
                @Suppress("DEPRECATION")
                val pkgInfo = context.packageManager.getPackageArchiveInfo(file.absolutePath, 0)
                    ?: return@withContext null
                if (pkgInfo.packageName != context.packageName) return@withContext null
                val apkVerName = pkgInfo.versionName.orEmpty()
                if (parseVersionParts(apkVerName).isEmpty() ||
                    parseVersionParts(update.versionName).isEmpty()
                ) {
                    return@withContext null
                }
                if (compareVersionNames(apkVerName, update.versionName) == 0) file else null
            }.getOrNull()
        }

    /**
     * Deletes stale cached APKs in cacheDir/updates/ whose version is <= [currentVersionName]
     * (or all files when [keepVersionName] is null and no newer update is pending).
     */
    suspend fun cleanupCachedUpdates(
        context: Context,
        currentVersionName: String? = null,
        keepVersionName: String? = null,
    ) = withContext(Dispatchers.IO) {
        runCatching {
            val updatesDir = File(context.cacheDir, "updates")
            if (!updatesDir.isDirectory) return@withContext
            val keepFileName = keepVersionName?.let { cachedApkFile(context, it).name }
            updatesDir.listFiles()?.forEach { f ->
                if (keepFileName != null && f.name == keepFileName) return@forEach
                val fileVer = extractVersionName(f.name)
                val shouldDelete = when {
                    f.name.endsWith(".tmp") -> true
                    currentVersionName == null -> true
                    fileVer == null -> true
                    else -> compareVersionNames(fileVer, currentVersionName) <= 0
                }
                if (shouldDelete) f.delete()
            }
        }
    }

    /** Compares dot-separated numeric versions (e.g. "3.10" > "3.9", "v3.5" > "3.4"). */
    fun compareVersionNames(a: String, b: String): Int {
        val pa = parseVersionParts(a)
        val pb = parseVersionParts(b)
        if (pa.isEmpty() || pb.isEmpty()) return 0
        val len = maxOf(pa.size, pb.size)
        for (i in 0 until len) {
            val va = pa.getOrElse(i) { 0 }
            val vb = pb.getOrElse(i) { 0 }
            if (va != vb) return va.compareTo(vb)
        }
        return 0
    }

    private fun parseVersionParts(raw: String): List<Int> {
        val match = Regex("""(\d+(?:\.\d+)*)""").find(raw) ?: return emptyList()
        return match.groupValues[1].split(".").mapNotNull { it.toIntOrNull() }
    }

    /** Parses GitHub Releases JSON and returns the newest non-draft StepParty APK release. */
    fun parseLatestGithubReleaseJson(jsonBody: String): AppUpdateInfo? {
        val arr = json.parseToJsonElement(jsonBody).jsonArray
        var best: AppUpdateInfo? = null
        for (elem in arr) {
            val obj = elem.jsonObject
            if (obj["draft"]?.jsonPrimitive?.booleanOrNull == true) continue
            if (obj["prerelease"]?.jsonPrimitive?.booleanOrNull == true) continue

            val tag = obj["tag_name"]?.jsonPrimitive?.contentOrNull.orEmpty()
            val body = obj["body"]?.jsonPrimitive?.contentOrNull.orEmpty().trim()
            val assets = obj["assets"] as? JsonArray ?: continue

            val apkAsset = assets.firstOrNull { a ->
                val name = a.jsonObject["name"]?.jsonPrimitive?.contentOrNull.orEmpty().lowercase()
                name.endsWith(".apk") && (name.contains("stepparty") || tag.lowercase().startsWith("stepparty"))
            }?.jsonObject ?: continue

            val url = apkAsset["browser_download_url"]?.jsonPrimitive?.contentOrNull.orEmpty()
            if (!url.startsWith("https://")) continue

            val assetName = apkAsset["name"]?.jsonPrimitive?.contentOrNull.orEmpty()
            val versionName = extractVersionName(tag) ?: extractVersionName(assetName) ?: continue
            val candidate = AppUpdateInfo(
                versionCode = 0,
                versionName = versionName,
                downloadUrl = url,
                changelogEn = body,
                changelogZh = body,
            )
            if (best == null || compareVersionNames(candidate.versionName, best.versionName) > 0) {
                best = candidate
            }
        }
        return best
    }

    private fun extractVersionName(text: String): String? {
        val m = Regex("""v?(\d+(?:\.\d+)+)""", RegexOption.IGNORE_CASE).find(text)
        return m?.groupValues?.get(1)
    }

    /** Fetches the latest StepParty APK release directly from GitHub Releases API. */
    suspend fun fetchLatestGithubRelease(): AppUpdateInfo? = withContext(Dispatchers.IO) {
        val client = HappyEyeballsDnsNameResolverProvider.sharedHttpClient(
            connectTimeoutMs = 10_000L,
            readTimeoutMs = 15_000L,
            followRedirects = true,
        )
        val req = Request.Builder()
            .url(GITHUB_RELEASES_API)
            .header("Accept", "application/vnd.github+json")
            .header("User-Agent", "StepParty-Android")
            .get()
            .build()
        client.newCall(req).execute().use { resp ->
            val code = resp.code
            if (code != 200) {
                error("GitHub API HTTP $code")
            }
            val body = resp.body?.string().orEmpty()
            parseLatestGithubReleaseJson(body)
        }
    }

    suspend fun downloadApk(
        context: Context,
        update: AppUpdateInfo,
        onProgress: (Float) -> Unit,
    ): File = withContext(Dispatchers.IO) {
        val downloadUrl = update.downloadUrl
        require(downloadUrl.startsWith("https://")) { "Update URL must use HTTPS" }

        val outFile = cachedApkFile(context, update.versionName)
        outFile.parentFile?.mkdirs()
        val tmpFile = File(outFile.parentFile, "${outFile.name}.tmp")

        val client = HappyEyeballsDnsNameResolverProvider.sharedHttpClient(
            connectTimeoutMs = 15_000L,
            readTimeoutMs = 30_000L,
            followRedirects = false,
        )
        var currentUrl = downloadUrl
        var activeResp: Response? = null
        var redirects = 0
        try {
            while (redirects < 6) {
                val req = Request.Builder()
                    .url(currentUrl)
                    .get()
                    .build()
                val resp = client.newCall(req).execute()
                val code = resp.code
                if (code in 300..399) {
                    val loc = resp.header("Location") ?: run {
                        resp.close()
                        error("Redirect without Location header")
                    }
                    resp.close()
                    val nextUrl = URL(URL(currentUrl), loc).toString()
                    require(nextUrl.startsWith("https://")) { "Redirect URL must use HTTPS" }
                    currentUrl = nextUrl
                    redirects++
                    continue
                }
                if (code != 200) {
                    resp.close()
                    error("HTTP $code downloading APK")
                }
                activeResp = resp
                break
            }
            val active = activeResp ?: error("Too many redirects")
            val body = active.body ?: error("Empty APK response body")
            val totalBytes = body.contentLength()
            var downloaded = 0L
            var lastProgressMs = 0L
            var lastPct = -1
            body.byteStream().use { input ->
                FileOutputStream(tmpFile).use { output ->
                    val buf = ByteArray(16 * 1024)
                    while (true) {
                        val read = input.read(buf)
                        if (read <= 0) break
                        output.write(buf, 0, read)
                        downloaded += read
                        val now = System.currentTimeMillis()
                        if (totalBytes > 0) {
                            val frac = (downloaded.toFloat() / totalBytes.toFloat()).coerceIn(0f, 1f)
                            val pct = (frac * 100f).toInt()
                            if (pct != lastPct && (now - lastProgressMs >= 150L || pct == 100)) {
                                lastPct = pct
                                lastProgressMs = now
                                onProgress(frac)
                            }
                        } else if (now - lastProgressMs >= 250L) {
                            lastProgressMs = now
                            onProgress(0f)
                        }
                    }
                    output.flush()
                }
            }
            if (outFile.exists()) outFile.delete()
            if (!tmpFile.renameTo(outFile)) {
                tmpFile.copyTo(outFile, overwrite = true)
                tmpFile.delete()
            }
            // Only remove older cached APKs AFTER the new download succeeds
            cleanupCachedUpdates(context, keepVersionName = update.versionName)
            onProgress(1f)
            outFile
        } finally {
            activeResp?.close()
            if (tmpFile.exists()) tmpFile.delete()
        }
    }

    fun launchInstall(context: Context, apkFile: File): InstallLaunchResult {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !context.packageManager.canRequestPackageInstalls()
        ) {
            val permIntent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${context.packageName}"),
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(permIntent)
            return InstallLaunchResult.NEEDS_UNKNOWN_SOURCES_PERMISSION
        }

        val apkUri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            apkFile,
        )
        val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(apkUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(installIntent)
        return InstallLaunchResult.LAUNCHED_INSTALLER
    }
}
