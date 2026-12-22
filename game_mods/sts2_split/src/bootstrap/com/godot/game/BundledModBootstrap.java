package com.godot.game;

import android.content.Context;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * First-launch bootstrapper embedded in Sts2MobileLauncher APK (v0.1.15):
 *   1. Copies assets/bundled_mods/AscensionClimbQoL/AscensionClimbQoL.{json,dll}
 *      -> <filesDir>/mods/AscensionClimbQoL/.
 *   2. On first install (guarded by version marker), ensures <filesDir>/default/1/settings.save
 *      has mod_settings.mods_enabled = true so the bundled Harmony mod loads immediately
 *      while remaining toggleable in the launcher's Mods menu.
 */
public final class BundledModBootstrap {
    private static final String TAG = "BundledModBootstrap";
    private static final String MOD_ID = "AscensionClimbQoL";
    private static final String ASSET_DIR = "bundled_mods/" + MOD_ID;
    private static final String MARKER_PREFIX = ".bundled_sts2_split_v";
    public static final String BUNDLE_VERSION = "1.0";

    private BundledModBootstrap() {}

    public static void installIfNeeded(Context ctx) {
        if (ctx == null) return;
        try {
            File filesDir = ctx.getFilesDir();
            if (filesDir == null) return;

            File modsRoot = new File(filesDir, "mods");
            File modDir = new File(modsRoot, MOD_ID);
            File marker = new File(modsRoot, MARKER_PREFIX + BUNDLE_VERSION);
            File dstJson = new File(modDir, MOD_ID + ".json");
            File dstDll = new File(modDir, MOD_ID + ".dll");

            if (marker.isFile() && dstJson.isFile() && dstDll.isFile() && dstDll.length() > 0) {
                return;
            }

            if (!modDir.exists()) {
                modDir.mkdirs();
            }

            Log.i(TAG, "Installing bundled StS2 mod " + MOD_ID + " v" + BUNDLE_VERSION + " -> " + modDir.getAbsolutePath());
            copyAssetAtomic(ctx, ASSET_DIR + "/" + MOD_ID + ".json", dstJson);
            copyAssetAtomic(ctx, ASSET_DIR + "/" + MOD_ID + ".dll", dstDll);

            // Enable global mod loading via ExtraSettingsRepository so all Android default settings are preserved
            ensureModsEnabledInSettings(ctx);

            FileOutputStream fos = new FileOutputStream(marker);
            try {
                fos.write(BUNDLE_VERSION.getBytes(StandardCharsets.UTF_8));
            } finally {
                fos.close();
            }
        } catch (Throwable t) {
            Log.e(TAG, "Failed to install bundled StS2 mod", t);
        }
    }

    private static void copyAssetAtomic(Context ctx, String assetPath, File dst) throws Exception {
        File parent = dst.getParentFile();
        if (parent != null && !parent.exists()) {
            parent.mkdirs();
        }
        File tmp = new File(parent, dst.getName() + ".tmp");
        byte[] buf = new byte[65536];
        InputStream in = ctx.getAssets().open(assetPath);
        try {
            FileOutputStream out = new FileOutputStream(tmp);
            try {
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                }
                out.flush();
            } finally {
                out.close();
            }
        } finally {
            in.close();
        }
        if (dst.exists()) {
            dst.delete();
        }
        if (!tmp.renameTo(dst)) {
            throw new RuntimeException("Failed to rename " + tmp + " -> " + dst);
        }
    }

    private static void ensureModsEnabledInSettings(Context ctx) {
        try {
            // Use ExtraSettingsRepository so clean installs generate the full Android default settings.save
            // (msaa: 0, vsync: "off", fps_limit: 60, android_graphics_preset, etc.) before setting mods_enabled = true.
            Class<?> repoCls = Class.forName("com.godot.game.ExtraSettingsRepository");
            Object repo = repoCls.getConstructor(Context.class).newInstance(ctx);
            JSONObject root = (JSONObject) repoCls.getMethod("loadSettingsJson").invoke(repo);
            if (root == null) {
                root = new JSONObject();
            }
            JSONObject modSettings = root.optJSONObject("mod_settings");
            if (modSettings == null) {
                modSettings = new JSONObject();
                root.put("mod_settings", modSettings);
            }
            modSettings.put("mods_enabled", true);
            if (!modSettings.has("mod_list") || modSettings.isNull("mod_list")) {
                modSettings.put("mod_list", new JSONArray());
            }
            repoCls.getMethod("saveSettingsJson", JSONObject.class).invoke(repo, root);
        } catch (Throwable t) {
            Log.w(TAG, "Could not update settings.save via ExtraSettingsRepository", t);
        }
    }

    private static String readUtf8(File f) throws Exception {
        FileInputStream fis = new FileInputStream(f);
        try {
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = fis.read(buf)) > 0) {
                baos.write(buf, 0, n);
            }
            return new String(baos.toByteArray(), StandardCharsets.UTF_8);
        } finally {
            fis.close();
        }
    }
}
