package com.soulslay.game;

import android.os.Bundle;
import android.widget.Toast;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.ServerPath;

import java.io.File;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SoulslayOtaPlugin.class);
        super.onCreate(savedInstanceState);

        final String bundledContentVersion = BuildConfig.BUNDLED_CONTENT_VERSION;
        final int shellVersionCode = BuildConfig.VERSION_CODE;

        // Silently check GitHub for newer OTA content in the background when online.
        // Never force-reload mid-game: only notify the WebView so the player chooses when to reload!
        OtaUpdater.checkAndUpdateInBackground(
                this,
                shellVersionCode,
                bundledContentVersion,
                (newVersion, newOtaDir) -> {
                    if (isFinishing() || isDestroyed()) return;
                    if (getBridge() != null && getBridge().getWebView() != null) {
                        String safeVer = newVersion.replace("'", "");
                        String js = "window.dispatchEvent(new CustomEvent('soulslay-ota-ready', { detail: { version: '"
                                + safeVer
                                + "' } }));";
                        getBridge().getWebView().evaluateJavascript(js, null);
                    }
                    Toast.makeText(
                            this,
                            "Soulslay v" + newVersion + " downloaded — tap Update to apply",
                            Toast.LENGTH_SHORT
                    ).show();
                }
        );
    }

    /**
     * Configure cached OTA ServerPath BEFORE super.load() initializes the WebView,
     * eliminating double-loads and mixed-bundle races on cold boot.
     */
    @Override
    protected void load() {
        File activeOtaDir = OtaUpdater.getActiveOtaDir(this, BuildConfig.BUNDLED_CONTENT_VERSION);
        if (activeOtaDir != null) {
            bridgeBuilder.setServerPath(
                    new ServerPath(ServerPath.PathType.BASE_PATH, activeOtaDir.getAbsolutePath())
            );
        }
        super.load();
    }
}
