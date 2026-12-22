package com.soulslay.game;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;

/**
 * Tiny Capacitor bridge plugin so the WebView applies a downloaded OTA bundle
 * ONLY when the player explicitly taps the "Update Ready — Reload" button.
 */
@CapacitorPlugin(name = "SoulslayOta")
public class SoulslayOtaPlugin extends Plugin {
    @PluginMethod
    public void applyUpdate(PluginCall call) {
        File dir = OtaUpdater.getActiveOtaDir(getContext(), BuildConfig.BUNDLED_CONTENT_VERSION);
        if (dir != null && getBridge() != null) {
            getBridge().setServerBasePath(dir.getAbsolutePath());
            call.resolve();
        } else {
            call.reject("No newer OTA bundle ready.");
        }
    }
}
