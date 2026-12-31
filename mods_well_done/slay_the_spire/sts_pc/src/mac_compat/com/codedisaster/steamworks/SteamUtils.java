package com.codedisaster.steamworks;

import java.nio.ByteBuffer;

/**
 * Offline-safe SteamUtils wrapper for dual-platform (Windows + macOS ARM64) StSv234D:
 * When SteamAPI is not loaded/running (e.g. macOS ARM64 without x86_64 libsteamworks4j.dylib),
 * all native SteamUtilsNative calls return safe defaults instead of throwing UnsatisfiedLinkError.
 * When SteamAPI IS running (e.g. Windows with Steam), delegates 100% to SteamUtilsNative as usual.
 */
public class SteamUtils extends SteamInterface {
    public enum SteamAPICallFailure {
        None(-1),
        SteamGone(0),
        NetworkFailure(1),
        InvalidHandle(2),
        MismatchedCallback(3);

        private final int code;
        private static final SteamAPICallFailure[] values = values();

        SteamAPICallFailure(int code) {
            this.code = code;
        }

        static SteamAPICallFailure byValue(int code) {
            for (SteamAPICallFailure value : values) {
                if (value.code == code) {
                    return value;
                }
            }
            return None;
        }
    }

    public enum NotificationPosition {
        TopLeft,
        TopRight,
        BottomLeft,
        BottomRight
    }

    public enum FloatingGamepadTextInputMode {
        ModeSingleLine,
        ModeMultipleLines,
        ModeEmail,
        ModeNumeric
    }

    private final SteamUtilsCallbackAdapter callbackAdapter;

    public SteamUtils(SteamUtilsCallback callback) {
        this.callbackAdapter = new SteamUtilsCallbackAdapter(callback);
        if (SteamAPI.isSteamRunning()) {
            try {
                setCallback(SteamUtilsNative.createCallback(this.callbackAdapter));
            } catch (UnsatisfiedLinkError ignored) {
            }
        }
    }

    public int getSecondsSinceAppActive() {
        return SteamAPI.isSteamRunning() ? SteamUtilsNative.getSecondsSinceAppActive() : 0;
    }

    public int getSecondsSinceComputerActive() {
        return SteamAPI.isSteamRunning() ? SteamUtilsNative.getSecondsSinceComputerActive() : 0;
    }

    public SteamUniverse getConnectedUniverse() {
        return SteamAPI.isSteamRunning()
            ? SteamUniverse.byValue(SteamUtilsNative.getConnectedUniverse())
            : SteamUniverse.Invalid;
    }

    public int getServerRealTime() {
        return SteamAPI.isSteamRunning() ? SteamUtilsNative.getServerRealTime() : 0;
    }

    public int getImageWidth(int image) {
        return SteamAPI.isSteamRunning() ? SteamUtilsNative.getImageWidth(image) : 0;
    }

    public int getImageHeight(int image) {
        return SteamAPI.isSteamRunning() ? SteamUtilsNative.getImageHeight(image) : 0;
    }

    public boolean getImageSize(int image, int[] size) {
        return SteamAPI.isSteamRunning() && SteamUtilsNative.getImageSize(image, size);
    }

    public boolean getImageRGBA(int image, ByteBuffer dest) throws SteamException {
        checkBuffer(dest);
        return SteamAPI.isSteamRunning()
            && SteamUtilsNative.getImageRGBA(image, dest, dest.position(), dest.remaining());
    }

    public int getAppID() {
        return SteamAPI.isSteamRunning() ? SteamUtilsNative.getAppID() : 0;
    }

    public void setOverlayNotificationPosition(NotificationPosition position) {
        if (SteamAPI.isSteamRunning()) {
            SteamUtilsNative.setOverlayNotificationPosition(position.ordinal());
        }
    }

    public boolean isAPICallCompleted(SteamAPICall handle, boolean[] result) {
        return SteamAPI.isSteamRunning() && SteamUtilsNative.isAPICallCompleted(handle.handle, result);
    }

    public SteamAPICallFailure getAPICallFailureReason(SteamAPICall handle) {
        return SteamAPI.isSteamRunning()
            ? SteamAPICallFailure.byValue(SteamUtilsNative.getAPICallFailureReason(handle.handle))
            : SteamAPICallFailure.None;
    }

    public void setWarningMessageHook(SteamAPIWarningMessageHook messageHook) {
        this.callbackAdapter.setWarningMessageHook(messageHook);
        if (SteamAPI.isSteamRunning() && this.callback != 0L) {
            SteamUtilsNative.enableWarningMessageHook(this.callback, messageHook != null);
        }
    }

    public boolean isOverlayEnabled() {
        return SteamAPI.isSteamRunning() && SteamUtilsNative.isOverlayEnabled();
    }

    public boolean isSteamRunningOnSteamDeck() {
        return SteamAPI.isSteamRunning() && SteamUtilsNative.isSteamRunningOnSteamDeck();
    }

    public boolean showFloatingGamepadTextInput(
            FloatingGamepadTextInputMode keyboardMode,
            int textFieldXPosition,
            int textFieldYPosition,
            int textFieldWidth,
            int textFieldHeight) {
        return SteamAPI.isSteamRunning()
            && SteamUtilsNative.showFloatingGamepadTextInput(
                keyboardMode.ordinal(),
                textFieldXPosition,
                textFieldYPosition,
                textFieldWidth,
                textFieldHeight);
    }

    public boolean dismissFloatingGamepadTextInput() {
        return SteamAPI.isSteamRunning() && SteamUtilsNative.dismissFloatingGamepadTextInput();
    }

    @Override
    public void dispose() {
        if (SteamAPI.isSteamRunning() && this.callback != 0L) {
            super.dispose();
        }
    }
}
