package com.soulslay.game;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Offline-first GitHub OTA content updater for Soulslay Shell APK.
 * - Game boots immediately from local cached OTA bundle (or built-in APK fallback).
 * - Silently checks GitHub manifest.json in background when online.
 * - Verifies SHA-256 and extracts atomically with Zip-Slip protection.
 */
public final class OtaUpdater {
    private static final String TAG = "SoulslayOTA";
    private static final String PREFS = "soulslay_ota_prefs";
    private static final String KEY_INSTALLED_VER = "installed_content_version";
    private static final String MANIFEST_URL =
            "https://raw.githubusercontent.com/ChihChiu29/games2/main/soulslay/ota/v1/manifest.json";
    private static final int CONNECT_TIMEOUT_MS = 8000;
    private static final int READ_TIMEOUT_MS = 20000;

    public interface UpdateListener {
        void onUpdateReady(String newVersion, File newOtaDir);
    }

    private OtaUpdater() {}

    public static File getCurrentOtaDir(Context ctx) {
        return new File(new File(ctx.getFilesDir(), "ota"), "current");
    }

    public static String getInstalledContentVersion(Context ctx, String bundledFallback) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String installed = sp.getString(KEY_INSTALLED_VER, null);
        if (installed != null && compareVersions(installed, bundledFallback) >= 0) {
            File indexHtml = new File(getCurrentOtaDir(ctx), "index.html");
            if (indexHtml.isFile()) {
                return installed;
            }
        }
        return bundledFallback;
    }

    /**
     * Returns the cached OTA directory ONLY if it is strictly newer than the bundled APK content.
     * Cleans up stale older OTA caches automatically after a Shell APK upgrade.
     */
    public static File getActiveOtaDir(Context ctx, String bundledVersion) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String installed = sp.getString(KEY_INSTALLED_VER, null);
        if (installed == null) {
            return null;
        }
        if (compareVersions(installed, bundledVersion) <= 0) {
            deleteRecursive(getCurrentOtaDir(ctx));
            sp.edit().remove(KEY_INSTALLED_VER).apply();
            return null;
        }
        File dir = getCurrentOtaDir(ctx);
        File indexHtml = new File(dir, "index.html");
        return indexHtml.isFile() ? dir : null;
    }

    public static void checkAndUpdateInBackground(
            Context ctx,
            int shellVersionCode,
            String bundledVersion,
            UpdateListener listener
    ) {
        final Context appCtx = ctx.getApplicationContext();
        Thread t = new Thread(() -> {
            try {
                String manifestJson = downloadText(MANIFEST_URL);
                JSONObject obj = new JSONObject(manifestJson);
                String remoteVersion = obj.optString("contentVersion", "").trim();
                int minShellCode = obj.optInt("minShellVersionCode", 1);
                String bundleUrl = obj.optString("bundleUrl", "").trim();
                String expectedSha = obj.optString("sha256", "").trim().toLowerCase();

                if (remoteVersion.isEmpty() || bundleUrl.isEmpty() || expectedSha.isEmpty()) {
                    return;
                }
                if (shellVersionCode < minShellCode) {
                    Log.i(TAG, "Skipping OTA " + remoteVersion + ": requires shell versionCode >= " + minShellCode);
                    return;
                }

                String currentVersion = getInstalledContentVersion(appCtx, bundledVersion);
                if (compareVersions(remoteVersion, currentVersion) <= 0) {
                    Log.i(TAG, "OTA up to date (" + currentVersion + ").");
                    return;
                }

                Log.i(TAG, "Downloading OTA " + remoteVersion + " from " + bundleUrl);
                File otaRoot = new File(appCtx.getFilesDir(), "ota");
                if (!otaRoot.exists() && !otaRoot.mkdirs()) {
                    return;
                }
                File zipFile = new File(otaRoot, "staging.zip");
                downloadFile(bundleUrl, zipFile);

                String actualSha = sha256File(zipFile);
                if (!expectedSha.equalsIgnoreCase(actualSha)) {
                    Log.w(TAG, "OTA SHA-256 mismatch! Expected " + expectedSha + ", got " + actualSha);
                    //noinspection ResultOfMethodCallIgnored
                    zipFile.delete();
                    return;
                }

                File stagingDir = new File(otaRoot, "staging");
                deleteRecursive(stagingDir);
                if (!stagingDir.mkdirs()) {
                    return;
                }
                unzipSafe(zipFile, stagingDir);
                //noinspection ResultOfMethodCallIgnored
                zipFile.delete();

                if (!new File(stagingDir, "index.html").isFile()) {
                    Log.w(TAG, "OTA zip missing index.html; aborting.");
                    deleteRecursive(stagingDir);
                    return;
                }

                File currentDir = getCurrentOtaDir(appCtx);
                File backupDir = new File(otaRoot, "backup");
                deleteRecursive(backupDir);
                if (currentDir.exists() && !currentDir.renameTo(backupDir)) {
                    deleteRecursive(currentDir);
                }
                if (!stagingDir.renameTo(currentDir)) {
                    Log.w(TAG, "Failed to swap OTA staging -> current; restoring backup.");
                    if (backupDir.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        backupDir.renameTo(currentDir);
                    }
                    return;
                }
                deleteRecursive(backupDir);

                appCtx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                        .edit()
                        .putString(KEY_INSTALLED_VER, remoteVersion)
                        .apply();

                Log.i(TAG, "OTA updated successfully to " + remoteVersion);
                if (listener != null) {
                    new Handler(Looper.getMainLooper()).post(() -> listener.onUpdateReady(remoteVersion, currentDir));
                }
            } catch (Exception e) {
                // Silent when offline or GitHub unreachable
                Log.d(TAG, "OTA check skipped/failed (offline-safe): " + e.getMessage());
            }
        }, "SoulslayOtaThread");
        t.setDaemon(true);
        t.start();
    }

    static int compareVersions(String a, String b) {
        String[] pa = a.split("\\.");
        String[] pb = b.split("\\.");
        int len = Math.max(pa.length, pb.length);
        for (int i = 0; i < len; i++) {
            int va = i < pa.length ? parseIntSafe(pa[i]) : 0;
            int vb = i < pb.length ? parseIntSafe(pb[i]) : 0;
            if (va != vb) return Integer.compare(va, vb);
        }
        return 0;
    }

    private static int parseIntSafe(String s) {
        try {
            return Integer.parseInt(s.replaceAll("[^0-9]", ""));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private static String downloadText(String urlStr) throws IOException {
        HttpURLConnection conn = openConn(urlStr);
        try (InputStream is = new BufferedInputStream(conn.getInputStream());
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096];
            int n;
            while ((n = is.read(buf)) != -1) out.write(buf, 0, n);
            return out.toString(StandardCharsets.UTF_8.name());
        } finally {
            conn.disconnect();
        }
    }

    private static void downloadFile(String urlStr, File dest) throws IOException {
        HttpURLConnection conn = openConn(urlStr);
        try (InputStream is = new BufferedInputStream(conn.getInputStream());
             FileOutputStream fos = new FileOutputStream(dest)) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) != -1) fos.write(buf, 0, n);
        } finally {
            conn.disconnect();
        }
    }

    private static HttpURLConnection openConn(String urlStr) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
        conn.setReadTimeout(READ_TIMEOUT_MS);
        conn.setInstanceFollowRedirects(true);
        conn.setRequestProperty("Cache-Control", "no-cache");
        int code = conn.getResponseCode();
        if (code < 200 || code >= 300) {
            conn.disconnect();
            throw new IOException("HTTP " + code);
        }
        return conn;
    }

    private static String sha256File(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream is = new BufferedInputStream(new FileInputStream(f))) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) != -1) md.update(buf, 0, n);
        }
        StringBuilder sb = new StringBuilder();
        for (byte b : md.digest()) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private static void unzipSafe(File zipFile, File destDir) throws IOException {
        String destCanon = destDir.getCanonicalPath() + File.separator;
        try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(zipFile)))) {
            ZipEntry entry;
            byte[] buf = new byte[8192];
            while ((entry = zis.getNextEntry()) != null) {
                File out = new File(destDir, entry.getName());
                String outCanon = out.getCanonicalPath();
                if (!outCanon.startsWith(destCanon)) {
                    throw new IOException("Blocked Zip-Slip entry: " + entry.getName());
                }
                if (entry.isDirectory()) {
                    //noinspection ResultOfMethodCallIgnored
                    out.mkdirs();
                } else {
                    File parent = out.getParentFile();
                    if (parent != null && !parent.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        parent.mkdirs();
                    }
                    try (FileOutputStream fos = new FileOutputStream(out)) {
                        int n;
                        while ((n = zis.read(buf)) != -1) fos.write(buf, 0, n);
                    }
                }
                zis.closeEntry();
            }
        }
    }

    private static void deleteRecursive(File f) {
        if (f == null || !f.exists()) return;
        if (f.isDirectory()) {
            File[] children = f.listFiles();
            if (children != null) {
                for (File c : children) deleteRecursive(c);
            }
        }
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }
}
