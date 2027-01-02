package com.twistrio.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.res.AssetManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

public class MainActivity extends Activity implements SensorEventListener {
    private static final String APP_HOST = "twistrio.local";
    private static final String APP_URL = "https://" + APP_HOST + "/index.html";
    private static final long SENSOR_PUSH_INTERVAL_MS = 16L;

    private boolean skipDestroy = false;
    private WebView webView;
    private SensorManager sensorManager;
    private Sensor accelSensor;
    private Sensor gyroSensor;
    private Sensor rotVecSensor;
    private Vibrator vibrator;

    private boolean sensorsWanted = false;
    private boolean sensorsRegistered = false;
    private long lastPushMs = 0L;
    private long lastGyroNs = 0L;
    private double lastAngleDeg = 0.0;
    private boolean hasAngle = false;
    private double flatYawDeg = 0.0;
    private boolean hasFlatYaw = false;
    private boolean pendingFlick = false;
    private boolean hasGravity = false;
    private float gx = 0f;
    private float gy = 9.81f;
    private float gz = 0f;
    private long hapticQuietUntilMs = 0L;
    private final float[] rotMatrix = new float[9];
    private final float[] orientAngles = new float[3];

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (!isTaskRoot()
                && getIntent().hasCategory(Intent.CATEGORY_LAUNCHER)
                && Intent.ACTION_MAIN.equals(getIntent().getAction())) {
            skipDestroy = true;
            finish();
            return;
        }

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        applyImmersiveUi();

        sensorManager = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) {
            accelSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            gyroSensor = sensorManager.getDefaultSensor(Sensor.TYPE_GYROSCOPE);
            rotVecSensor = sensorManager.getDefaultSensor(Sensor.TYPE_GAME_ROTATION_VECTOR);
            if (rotVecSensor == null) {
                rotVecSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
            }
            if (rotVecSensor == null) {
                rotVecSensor = sensorManager.getDefaultSensor(Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR);
            }
        }
        vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);

        webView = new WebView(this);
        webView.setBackgroundColor(0xFFF6EFE2);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);

        webView.addJavascriptInterface(new NativeBridge(), "TwistrioNative");
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new LocalAssetWebViewClient(getAssets()));

        setContentView(webView);
        webView.loadUrl(APP_URL);
    }

    private void applyImmersiveUi() {
        View decor = getWindow().getDecorView();
        decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
        );
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyImmersiveUi();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
        }
        if (sensorsWanted) {
            registerSensors();
        }
    }

    @Override
    protected void onPause() {
        unregisterSensors();
        if (webView != null) {
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (skipDestroy) {
            super.onDestroy();
            return;
        }
        unregisterSensors();
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private void registerSensors() {
        if (sensorsRegistered || sensorManager == null) return;
        if (accelSensor != null) {
            sensorManager.registerListener(this, accelSensor, SensorManager.SENSOR_DELAY_GAME);
        }
        if (gyroSensor != null) {
            sensorManager.registerListener(this, gyroSensor, SensorManager.SENSOR_DELAY_GAME);
        }
        if (rotVecSensor != null) {
            sensorManager.registerListener(this, rotVecSensor, SensorManager.SENSOR_DELAY_GAME);
        }
        lastGyroNs = 0L;
        sensorsRegistered = true;
    }

    private void unregisterSensors() {
        if (!sensorsRegistered || sensorManager == null) return;
        sensorManager.unregisterListener(this);
        sensorsRegistered = false;
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        int type = event.sensor.getType();
        if (type == Sensor.TYPE_GYROSCOPE) {
            if (lastGyroNs != 0L) {
                double dt = Math.min(0.05, (event.timestamp - lastGyroNs) * 1e-9);
                double wzDeg = Math.toDegrees(event.values[2]);
                flatYawDeg -= wzDeg * dt;
                hasFlatYaw = true;
            }
            lastGyroNs = event.timestamp;
            return;
        }

        if (type == Sensor.TYPE_GAME_ROTATION_VECTOR
                || type == Sensor.TYPE_ROTATION_VECTOR
                || type == Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR) {
            if (gyroSensor == null) {
                SensorManager.getRotationMatrixFromVector(rotMatrix, event.values);
                SensorManager.getOrientation(rotMatrix, orientAngles);
                flatYawDeg = Math.toDegrees(orientAngles[0]);
                hasFlatYaw = true;
            }
            return;
        }

        if (type != Sensor.TYPE_ACCELEROMETER) return;

        long nowMs = SystemClock.uptimeMillis();
        float ax = event.values[0];
        float ay = event.values[1];
        float az = event.values[2];

        // Suppress accelerometer spikes during vibration motor pulse so haptic ticks never jitter angle
        if (nowMs >= hapticQuietUntilMs) {
            if (!hasGravity) {
                gx = ax;
                gy = ay;
                gz = az;
                hasGravity = true;
            } else {
                // 1-pole low-pass filter strips high-frequency hand tremor at native sensor rate
                final float alpha = 0.16f;
                gx += alpha * (ax - gx);
                gy += alpha * (ay - gy);
                gz += alpha * (az - gz);
            }
        }

        double xyMag = Math.hypot(gx, gy);
        double totalMag = Math.sqrt(ax * ax + ay * ay + az * az);
        if (nowMs >= hapticQuietUntilMs && Math.abs(totalMag - 9.81) > 12.5) {
            pendingFlick = true;
        }

        double angleDeg = lastAngleDeg;
        if (xyMag > 2.2) {
            // Portrait upright: gy ≈ +9.8, clockwise twist gives gx < 0 -> atan2(-gx, gy) > 0
            angleDeg = Math.toDegrees(Math.atan2(-gx, gy));
            hasAngle = true;
        } else if (hasFlatYaw) {
            angleDeg = flatYawDeg;
            hasAngle = true;
        }

        if (!hasAngle) return;
        lastAngleDeg = angleDeg;

        if (nowMs - lastPushMs < SENSOR_PUSH_INTERVAL_MS) return;
        lastPushMs = nowMs;

        final double pushAngle = angleDeg;
        final double tiltX = Math.max(-1.0, Math.min(1.0, -gx / 9.81));
        final double tiltY = Math.max(-1.0, Math.min(1.0, gy / 9.81));
        final boolean flick = pendingFlick;
        pendingFlick = false;

        final String js = String.format(
                Locale.US,
                "window.__TWISTRIO_NATIVE_SENSOR__&&window.__TWISTRIO_NATIVE_SENSOR__({angleDeg:%.3f,tiltX:%.3f,tiltY:%.3f,flick:%s});",
                pushAngle, tiltX, tiltY, flick ? "true" : "false"
        );

        runOnUiThread(() -> {
            if (webView != null) {
                webView.evaluateJavascript(js, null);
            }
        });
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        // Not needed
    }

    private class NativeBridge {
        @JavascriptInterface
        public void startSensors() {
            sensorsWanted = true;
            runOnUiThread(MainActivity.this::registerSensors);
        }

        @JavascriptInterface
        public void stopSensors() {
            sensorsWanted = false;
            runOnUiThread(MainActivity.this::unregisterSensors);
        }

        @JavascriptInterface
        public void vibrateTick(String strength) {
            if (vibrator == null || !vibrator.hasVibrator()) return;
            long ms = 10L;
            int amp = 100;
            if ("heavy".equals(strength)) {
                ms = 28L;
                amp = 255;
            } else if ("medium".equals(strength)) {
                ms = 18L;
                amp = 175;
            }
            hapticQuietUntilMs = SystemClock.uptimeMillis() + ms + 35L;
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createOneShot(ms, amp));
                } else {
                    vibrator.vibrate(ms);
                }
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public String getDeviceInfo() {
            String mode = gyroSensor != null ? "accel+gyro" : (rotVecSensor != null ? "accel+geomag" : "accel");
            return "{\"model\":\"" + Build.MODEL + "\",\"sensors\":\"" + mode + "\"}";
        }
    }

    private static class LocalAssetWebViewClient extends WebViewClient {
        private final AssetManager assets;

        LocalAssetWebViewClient(AssetManager assets) {
            this.assets = assets;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (uri == null || !APP_HOST.equals(uri.getHost())) {
                return super.shouldInterceptRequest(view, request);
            }
            String reqPath = uri.getPath();
            if (reqPath == null || reqPath.isEmpty() || "/".equals(reqPath)) {
                reqPath = "/index.html";
            }
            String assetPath = "web" + reqPath;
            try {
                InputStream is = assets.open(assetPath);
                Map<String, String> headers = new HashMap<>();
                headers.put("Cache-Control", "no-store, no-cache, must-revalidate");
                headers.put("Access-Control-Allow-Origin", "*");
                return new WebResourceResponse(
                        guessMimeType(assetPath),
                        "UTF-8",
                        200,
                        "OK",
                        headers,
                        is
                );
            } catch (Exception e) {
                return new WebResourceResponse(
                        "text/plain",
                        "UTF-8",
                        404,
                        "Not Found",
                        null,
                        new ByteArrayInputStream("Not Found".getBytes())
                );
            }
        }

        private static String guessMimeType(String path) {
            String lower = path.toLowerCase(Locale.US);
            if (lower.endsWith(".html")) return "text/html";
            if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript";
            if (lower.endsWith(".css")) return "text/css";
            if (lower.endsWith(".json")) return "application/json";
            if (lower.endsWith(".png")) return "image/png";
            if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
            if (lower.endsWith(".svg")) return "image/svg+xml";
            if (lower.endsWith(".webp")) return "image/webp";
            if (lower.endsWith(".woff2")) return "font/woff2";
            return "application/octet-stream";
        }
    }
}
