package com.stepparty.app

import android.Manifest
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Base64
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.facebook.react.ReactApplication
import com.facebook.react.ReactInstanceManager
import com.facebook.react.ReactRootView
import com.facebook.react.modules.core.DefaultHardwareBackBtnHandler
import com.stepparty.app.data.FoodForageEngine
import com.stepparty.app.rn.PawPartyBridgeHolder
import com.stepparty.app.steps.StepManager
import com.stepparty.app.viewmodel.StepPartyViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream

/**
 * PawParty v4 Native Shell Activity:
 * - Hosts [ReactRootView] powered by Hermes + [com.stepparty.app.ota.OtaBundleManager]
 * - Retains native Health Connect, hardware step sensor, Firebase Auth/Firestore,
 *   hourly foraging, BGM, and Home Screen Widget via [StepPartyViewModel] & [PawPartyBridgeHolder].
 */
class MainActivity : AppCompatActivity(), DefaultHardwareBackBtnHandler {

    private val vm: StepPartyViewModel by viewModels()
    private var reactRootView: ReactRootView? = null
    private var reactInstanceManager: ReactInstanceManager? = null
    private var activityPermRequested = false
    private var myHealthConnectCallback: (() -> Unit)? = null
    private var myRestartCallback: (() -> Unit)? = null
    private var myPickPhotoCallback: (((String?) -> Unit) -> Unit)? = null
    private var pendingPhotoCallback: ((String?) -> Unit)? = null

    private val pickPhotoLauncher = registerForActivityResult(
        ActivityResultContracts.GetContent(),
    ) { uri: Uri? ->
        val cb = pendingPhotoCallback
        pendingPhotoCallback = null
        if (uri == null || cb == null) {
            cb?.invoke(null)
            return@registerForActivityResult
        }
        lifecycleScope.launch {
            var delivered = false
            try {
                val b64 = withContext(Dispatchers.IO) { decodeAndShrinkToWebpBase64(uri) }
                delivered = true
                cb(b64)
            } finally {
                if (!delivered) cb(null)
            }
        }
    }

    private val healthPermLauncher = registerForActivityResult(
        PermissionController.createRequestPermissionResultContract(),
    ) { _ ->
        vm.refreshStepStatus()
        vm.syncStepsAndRefreshRoom()
    }

    private val activityPermLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { _ ->
        vm.startSensorIfNeeded()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        PawPartyBridgeHolder.attachViewModel(vm)
        val hcCb: () -> Unit = {
            runOnUiThread {
                runCatching { healthPermLauncher.launch(StepManager.HEALTH_PERMISSIONS) }
            }
        }
        val restartCb: () -> Unit = {
            runOnUiThread {
                // Rebuild ReactInstanceManager so a newly downloaded OTA bundle takes effect immediately
                runCatching {
                    (application as? ReactApplication)?.reactNativeHost?.clear()
                }
                val restart = Intent(this, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
                }
                startActivity(restart)
                finish()
            }
        }
        val pickPhotoCb: ((String?) -> Unit) -> Unit = { cb ->
            runOnUiThread {
                pendingPhotoCallback?.invoke(null)
                pendingPhotoCallback = cb
                runCatching { pickPhotoLauncher.launch("image/*") }.onFailure {
                    pendingPhotoCallback = null
                    cb(null)
                }
            }
        }
        myHealthConnectCallback = hcCb
        myRestartCallback = restartCb
        myPickPhotoCallback = pickPhotoCb
        PawPartyBridgeHolder.onRequestHealthConnect = hcCb
        PawPartyBridgeHolder.onRestartActivity = restartCb
        PawPartyBridgeHolder.onPickPostcardPhoto = pickPhotoCb

        val reactApp = application as ReactApplication
        val manager = reactApp.reactNativeHost.reactInstanceManager
        reactInstanceManager = manager
        val rootView = ReactRootView(this)
        reactRootView = rootView
        rootView.startReactApplication(manager, "PawParty", null)

        // Never draw behind status bar, display cutout, or system navigation bar (including Android 15 edge-to-edge)
        WindowCompat.setDecorFitsSystemWindows(window, true)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = true
            isAppearanceLightNavigationBars = true
        }
        val safeContainer = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#FFF9F4"))
            addView(
                rootView,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT,
                ),
            )
        }
        ViewCompat.setOnApplyWindowInsetsListener(safeContainer) { view, windowInsets ->
            val bars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout(),
            )
            val ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime())
            view.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            WindowInsetsCompat.CONSUMED
        }
        setContentView(safeContainer)
        ViewCompat.requestApplyInsets(safeContainer)

        // Stream ViewModel state to React Native JS and manage permissions/sensor
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                vm.uiState.collect { state ->
                    PawPartyBridgeHolder.notifyStateChanged(applicationContext, state)
                    if (state.profile.setupComplete) {
                        if (!activityPermRequested && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                            activityPermRequested = true
                            activityPermLauncher.launch(Manifest.permission.ACTIVITY_RECOGNITION)
                        }
                        vm.startSensorIfNeeded()
                    }
                }
            }
        }

        // Hourly foreground foraging ticker
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                while (true) {
                    delay(FoodForageEngine.MS_PER_HOUR)
                    if (vm.uiState.value.profile.setupComplete) {
                        vm.checkForaging()
                    }
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        reactInstanceManager?.onHostResume(this, this)
        vm.onAppResumed()
    }

    override fun onPause() {
        super.onPause()
        reactInstanceManager?.onHostPause(this)
        vm.onAppPaused()
    }

    override fun onDestroy() {
        vm.stopSensor()
        if (PawPartyBridgeHolder.onRequestHealthConnect === myHealthConnectCallback) {
            PawPartyBridgeHolder.onRequestHealthConnect = null
        }
        if (PawPartyBridgeHolder.onRestartActivity === myRestartCallback) {
            PawPartyBridgeHolder.onRestartActivity = null
        }
        if (PawPartyBridgeHolder.onPickPostcardPhoto === myPickPhotoCallback) {
            PawPartyBridgeHolder.onPickPostcardPhoto = null
        }
        pendingPhotoCallback?.invoke(null)
        pendingPhotoCallback = null
        reactInstanceManager?.onHostDestroy(this)
        reactRootView?.unmountReactApplication()
        super.onDestroy()
    }

    override fun invokeDefaultOnBackPressed() {
        onBackPressedDispatcher.onBackPressed()
    }

    private fun decodeAndShrinkToWebpBase64(uri: Uri): String? = runCatching {
        val maxDim = 960
        // Pass 1: read dimensions only to avoid OOM on 12-50MP camera photos
        val boundsOpts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, boundsOpts) }
        val origW = boundsOpts.outWidth
        val origH = boundsOpts.outHeight
        if (origW <= 0 || origH <= 0) return@runCatching null

        var sampleSize = 1
        while ((origW / (sampleSize * 2)) >= maxDim || (origH / (sampleSize * 2)) >= maxDim) {
            sampleSize *= 2
        }
        val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
        val raw = contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, decodeOpts) }
            ?: return@runCatching null
        var bmp: Bitmap? = null
        try {
            val scale = minOf(1f, maxDim.toFloat() / maxOf(raw.width, raw.height).coerceAtLeast(1))
            val targetW = (raw.width * scale).toInt().coerceAtLeast(1)
            val targetH = (raw.height * scale).toInt().coerceAtLeast(1)
            bmp = if (scale < 1f) Bitmap.createScaledBitmap(raw, targetW, targetH, true) else raw
            val out = ByteArrayOutputStream()
            val fmt = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Bitmap.CompressFormat.WEBP_LOSSY
            } else {
                @Suppress("DEPRECATION")
                Bitmap.CompressFormat.WEBP
            }
            bmp.compress(fmt, 85, out)
            Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        } finally {
            if (bmp != null && bmp !== raw && !bmp.isRecycled) bmp.recycle()
            if (!raw.isRecycled) raw.recycle()
        }
    }.getOrNull()
}
