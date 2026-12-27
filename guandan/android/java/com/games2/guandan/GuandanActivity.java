package com.games2.guandan;

import android.content.res.AssetManager;
import android.os.Bundle;
import android.system.Os;
import android.view.View;
import android.view.WindowManager;
import org.libsdl.app.SDLActivity;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;

public class GuandanActivity extends SDLActivity {
    private static final String ASSET_STAMP = ".extracted_v1.0";
    private File dataDir;

    @Override
    protected String[] getLibraries() {
        return new String[] {
            "c++_shared",
            "zlib",
            "SDL2",
            "main"
        };
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        dataDir = getFilesDir();
        try {
            Os.setenv("GUANDAN_DATA_DIR", dataDir.getAbsolutePath(), true);
        } catch (Exception ignored) {}

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        enableImmersiveMode();
        super.onCreate(savedInstanceState);
    }

    @Override
    protected void onResume() {
        super.onResume();
        enableImmersiveMode();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) enableImmersiveMode();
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
        return "SDL_main";
    }

    private void ensureAssetsExtracted() {
        File stamp = new File(dataDir, "fonts/" + ASSET_STAMP);
        if (stamp.exists()) return;
        try {
            copyAssetDir(getAssets(), "fonts", new File(dataDir, "fonts"));
            copyAssetDir(getAssets(), "models", new File(dataDir, "models"));
            copyAssetDir(getAssets(), "art", new File(dataDir, "art"));
            try (FileOutputStream out = new FileOutputStream(stamp)) {
                out.write(1);
            }
        } catch (IOException ignored) {}
    }

    private static void copyAssetDir(AssetManager am, String assetPath, File outDir) throws IOException {
        if (!outDir.exists() && !outDir.mkdirs()) return;
        String[] list = am.list(assetPath);
        if (list == null) return;
        byte[] buf = new byte[65536];
        for (String name : list) {
            String childAsset = assetPath + "/" + name;
            File childOut = new File(outDir, name);
            String[] sub = am.list(childAsset);
            if (sub != null && sub.length > 0) {
                copyAssetDir(am, childAsset, childOut);
            } else {
                try (InputStream in = am.open(childAsset);
                     FileOutputStream out = new FileOutputStream(childOut)) {
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                    }
                }
            }
        }
    }
}
