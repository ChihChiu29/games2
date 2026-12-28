package org.te4.tome4;

import android.app.AlertDialog;
import android.content.res.AssetManager;
import android.os.Bundle;
import android.system.Os;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import org.libsdl.app.SDLActivity;
import org.libsdl.app.SDLAudioManager;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.concurrent.CountDownLatch;

public class ToME4Activity extends SDLActivity {
    private static final String ASSET_STAMP = ".extracted_v0.14";
    private volatile boolean assetsReady = false;
    private volatile String extractError = null;
    private final CountDownLatch extractErrorLatch = new CountDownLatch(1);
    private boolean mActivityResumed = false;
    private boolean mWindowFocused = false;
    private File dataDir;

    @Override
    protected String[] getLibraries() {
        return new String[] {
            "c++_shared",
            "zlib",
            "SDL2",
            "SDL2_image",
            "main"
        };
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        dataDir = getExternalFilesDir(null);
        if (dataDir == null) dataDir = getFilesDir();
        try {
            Os.setenv("TOME4_DATA_DIR", dataDir.getAbsolutePath(), true);
            Os.setenv("HOME", dataDir.getAbsolutePath(), true);
        } catch (Exception ignored) {}

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        enableImmersiveMode();

        final File stamp = new File(dataDir, "game/" + ASSET_STAMP);
        if (stamp.exists()) {
            assetsReady = true;
            super.onCreate(savedInstanceState);
            return;
        }

        /* Extract assets synchronously on a worker thread with a lightweight progress UI
         * before SDLActivity spawns SDLMain, so PhysFS sees all .team/.teae/.teaa files on disk. */
        super.onCreate(savedInstanceState);
    }

    private void updateAudioState() {
        if (mActivityResumed && mWindowFocused) {
            SDLAudioManager.audioResume();
        } else {
            SDLAudioManager.audioPause();
        }
    }

    @Override
    protected void onPause() {
        mActivityResumed = false;
        updateAudioState();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        mActivityResumed = true;
        enableImmersiveMode();
        updateAudioState();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        mWindowFocused = hasFocus;
        updateAudioState();
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) enableImmersiveMode();
    }

    @Override
    protected void onDestroy() {
        extractErrorLatch.countDown();
        SDLAudioManager.audioShutdown();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        /* Handled via KEYCODE_BACK -> SDLK_AC_BACK -> SDLK_ESCAPE in native code;
         * do not let accidental Back swipes finish() the Activity. */
        SDLActivity.onNativeKeyDown(android.view.KeyEvent.KEYCODE_ESCAPE);
        SDLActivity.onNativeKeyUp(android.view.KeyEvent.KEYCODE_ESCAPE);
    }

    private void enableImmersiveMode() {
        View decor = getWindow().getDecorView();
        decor.setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_FULLSCREEN
        );
    }

    @Override
    protected String getMainFunction() {
        ensureAssetsExtracted();
        if (!assetsReady) return "";
        return "SDL_main";
    }

    private void ensureAssetsExtracted() {
        if (assetsReady) return;
        File stamp = new File(dataDir, "game/" + ASSET_STAMP);
        if (stamp.exists()) {
            assetsReady = true;
            return;
        }

        final AlertDialog[] dlgHolder = new AlertDialog[1];
        final TextView[] statusHolder = new TextView[1];
        runOnUiThread(() -> {
            if (isFinishing() || isDestroyed()) return;
            try {
                LinearLayout box = new LinearLayout(this);
                box.setOrientation(LinearLayout.VERTICAL);
                box.setPadding(48, 36, 48, 36);
                ProgressBar pb = new ProgressBar(this);
                TextView tv = new TextView(this);
                tv.setText("First-time setup: extracting Tales of Maj'Eyal 1.7.6 assets...");
                tv.setPadding(0, 24, 0, 0);
                box.addView(pb);
                box.addView(tv);
                statusHolder[0] = tv;
                AlertDialog dlg = new AlertDialog.Builder(this)
                    .setTitle("Tales of Maj'Eyal 4")
                    .setView(box)
                    .setCancelable(false)
                    .create();
                dlg.show();
                dlgHolder[0] = dlg;
            } catch (Throwable ignored) {}
        });

        try {
            AssetManager am = getAssets();
            byte[] buf = new byte[1024 * 1024];
            extractAssetTree(am, "bootstrap", new File(dataDir, "bootstrap"), buf, statusHolder);
            extractAssetTree(am, "game", new File(dataDir, "game"), buf, statusHolder);
            /* Remove legacy procedural worldmap addon if upgrading from <= v0.46 */
            File legacyAddon = new File(dataDir, "game/addons/tome-chaos-world.teaa");
            if (legacyAddon.exists()) legacyAddon.delete();
            stamp.getParentFile().mkdirs();
            try (FileOutputStream fos = new FileOutputStream(stamp)) {
                fos.write("ok\n".getBytes());
            }
            assetsReady = true;
        } catch (IOException e) {
            extractError = e.toString();
            android.util.Log.e("ToME4", "First-run asset extraction failed: " + extractError, e);
            final String errMsg = extractError;
            runOnUiThread(() -> {
                try {
                    if (dlgHolder[0] != null && dlgHolder[0].isShowing() && !isDestroyed()) {
                        dlgHolder[0].dismiss();
                    }
                } catch (Throwable ignored) {}
                if (isFinishing() || isDestroyed()) {
                    extractErrorLatch.countDown();
                    return;
                }
                try {
                    new AlertDialog.Builder(this)
                        .setTitle("Tales of Maj'Eyal 4 — Setup Error")
                        .setMessage("Failed to extract game assets (check free storage):\n" + errMsg)
                        .setCancelable(false)
                        .setPositiveButton("Exit", (d, w) -> {
                            extractErrorLatch.countDown();
                            finish();
                        })
                        .show();
                } catch (Throwable ignored) {
                    extractErrorLatch.countDown();
                }
            });
            try {
                extractErrorLatch.await();
            } catch (InterruptedException ignored) {}
        } finally {
            runOnUiThread(() -> {
                try {
                    if (dlgHolder[0] != null && dlgHolder[0].isShowing() && !isDestroyed()) {
                        dlgHolder[0].dismiss();
                    }
                } catch (Throwable ignored) {}
            });
        }
    }

    private void extractAssetTree(AssetManager am, String assetPath, File outFile,
                                  byte[] buf, TextView[] statusHolder) throws IOException {
        String[] children = am.list(assetPath);
        if (children != null && children.length > 0) {
            outFile.mkdirs();
            for (String child : children) {
                extractAssetTree(am, assetPath + "/" + child, new File(outFile, child), buf, statusHolder);
            }
        } else {
            outFile.getParentFile().mkdirs();
            if (statusHolder[0] != null && assetPath.endsWith(".team")) {
                final String name = outFile.getName();
                runOnUiThread(() -> {
                    if (statusHolder[0] != null) statusHolder[0].setText("Extracting " + name + "...");
                });
            }
            try (InputStream in = am.open(assetPath);
                 FileOutputStream out = new FileOutputStream(outFile)) {
                int r;
                while ((r = in.read(buf)) != -1) {
                    out.write(buf, 0, r);
                }
            }
        }
    }
}
