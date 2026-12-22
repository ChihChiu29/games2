package io.stamethyst;

import android.app.ActivityManager;
import android.app.Application;
import android.content.Context;
import android.os.Build;
import android.os.Process;
import android.util.Log;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * First-launch bootstrapper embedded in SlayTheAmethyst APK (v2.0.2):
 *   1. Copies assets/bundled/desktop-1.0.jar -> <extFiles>/sts/steamapps/common/SlayTheSpire/desktop-1.0.jar if missing.
 *   2. Copies assets/bundled/AscensionClimbQoL.jar -> <extFiles>/sts/mods_library/AscensionClimbQoL.jar.
 *   3. Enables "ascensionclimbqol" in <extFiles>/sts/enabled_mods.txt on first install (user can toggle off later).
 *
 * Uses exact RuntimePaths (Lsa/t0;) directory layout directly without relying on R8-obfuscated class names.
 */
public final class BundledPayloadBootstrap {
    private static final String TAG = "BundledPayloadBootstrap";
    private static final String ASSET_DESKTOP_JAR = "bundled/desktop-1.0.jar";
    private static final String ASSET_MOD_JAR = "bundled/AscensionClimbQoL.jar";
    private static final String MOD_FILE_NAME = "AscensionClimbQoL.jar";
    private static final String MOD_ID = "ascensionclimbqol";
    private static final String MARKER_PREFIX = ".bundled_amethyst_mod_v";
    public static final String BUNDLE_VERSION = "1.0";

    private BundledPayloadBootstrap() {}

    public static void installIfNeeded(Context ctx) {
        if (ctx == null) return;
        try {
            if (!isDefaultProcess(ctx)) {
                return;
            }

            // Matches Lsa/t0;.d1(Context) -> getExternalFilesDir(null) ?: getFilesDir()
            File storageRoot = ctx.getExternalFilesDir(null);
            if (storageRoot == null) {
                storageRoot = ctx.getFilesDir();
            }
            // Matches Lsa/t0;.h1(Context) -> <storageRoot>/sts
            File stsRoot = new File(storageRoot, "sts");
            // Matches Lsa/t0;.U(Context) -> <stsRoot>/steamapps/common/SlayTheSpire/desktop-1.0.jar
            File desktopJar = new File(new File(new File(new File(stsRoot, "steamapps"), "common"), "SlayTheSpire"), "desktop-1.0.jar");
            // Matches Lsa/t0;.G0(Context) -> <stsRoot>/mods_library
            File optModsDir = new File(stsRoot, "mods_library");
            // Matches Lsa/t0;.C(Context) -> <stsRoot>/enabled_mods.txt
            File enabledCfg = new File(stsRoot, "enabled_mods.txt");

            File marker = new File(stsRoot, MARKER_PREFIX + BUNDLE_VERSION);
            File modTarget = new File(optModsDir, MOD_FILE_NAME);
            if (marker.isFile() && desktopJar.isFile() && desktopJar.length() > 1000000L && modTarget.isFile()) {
                return;
            }

            if (!stsRoot.exists()) {
                stsRoot.mkdirs();
            }

            // 1. Copy bundled vanilla desktop-1.0.jar if not already imported
            if (!desktopJar.isFile() || desktopJar.length() < 1000000L) {
                if (assetExists(ctx, ASSET_DESKTOP_JAR)) {
                    Log.i(TAG, "Installing bundled desktop-1.0.jar -> " + desktopJar.getAbsolutePath());
                    copyAssetAtomic(ctx, ASSET_DESKTOP_JAR, desktopJar);
                }
            }

            // 2. Copy/update bundled AscensionClimbQoL.jar when version marker is absent
            if (assetExists(ctx, ASSET_MOD_JAR)) {
                if (!optModsDir.exists()) {
                    optModsDir.mkdirs();
                }
                Log.i(TAG, "Installing bundled " + MOD_FILE_NAME + " -> " + modTarget.getAbsolutePath());
                copyAssetAtomic(ctx, ASSET_MOD_JAR, modTarget);

                // 3. Enable in enabled_mods.txt if not already present (matched by modid via Lz9/w4;.o)
                enableModInConfig(enabledCfg, MOD_ID);
            }

            // Write version marker so subsequent launches return immediately (and user can toggle off if desired)
            FileOutputStream fos = new FileOutputStream(marker);
            try {
                fos.write(BUNDLE_VERSION.getBytes(StandardCharsets.UTF_8));
            } finally {
                fos.close();
            }
        } catch (Throwable t) {
            Log.e(TAG, "Failed to install bundled StS payload/mod", t);
        }
    }

    private static boolean isDefaultProcess(Context ctx) {
        String pkg = ctx.getPackageName();
        if (pkg == null || pkg.isEmpty()) return true;
        if (Build.VERSION.SDK_INT >= 28) {
            String proc = Application.getProcessName();
            if (proc != null && !proc.isEmpty()) {
                return pkg.equals(proc);
            }
        }
        try {
            ActivityManager am = (ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
            if (am != null) {
                int pid = Process.myPid();
                List<ActivityManager.RunningAppProcessInfo> procs = am.getRunningAppProcesses();
                if (procs != null) {
                    for (ActivityManager.RunningAppProcessInfo info : procs) {
                        if (info.pid == pid) {
                            return pkg.equals(info.processName);
                        }
                    }
                }
            }
        } catch (Throwable ignored) {
        }
        return true;
    }

    private static boolean assetExists(Context ctx, String assetPath) {
        try {
            InputStream in = ctx.getAssets().open(assetPath);
            in.close();
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static void copyAssetAtomic(Context ctx, String assetPath, File dst) throws Exception {
        File parent = dst.getParentFile();
        if (parent != null && !parent.exists()) {
            parent.mkdirs();
        }
        File tmp = new File(dst.getParentFile(), dst.getName() + ".tmp");
        byte[] buf = new byte[1024 * 1024];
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

    private static void enableModInConfig(File enabledCfg, String modId) throws Exception {
        Set<String> lines = new LinkedHashSet<String>();
        boolean alreadyPresent = false;
        if (enabledCfg.isFile()) {
            BufferedReader br = new BufferedReader(
                new InputStreamReader(new FileInputStream(enabledCfg), StandardCharsets.UTF_8));
            try {
                String line;
                while ((line = br.readLine()) != null) {
                    String trimmed = line.trim();
                    if (!trimmed.isEmpty()) {
                        lines.add(trimmed);
                        if (trimmed.equalsIgnoreCase(modId)) {
                            alreadyPresent = true;
                        }
                    }
                }
            } finally {
                br.close();
            }
        }
        if (!alreadyPresent) {
            lines.add(modId);
            File parent = enabledCfg.getParentFile();
            if (parent != null && !parent.exists()) {
                parent.mkdirs();
            }
            OutputStreamWriter w = new OutputStreamWriter(new FileOutputStream(enabledCfg), StandardCharsets.UTF_8);
            try {
                for (String l : lines) {
                    w.write(l);
                    w.write('\n');
                }
            } finally {
                w.close();
            }
        }
    }
}
