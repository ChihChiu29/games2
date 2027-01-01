package com.stepparty.app

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Base64
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.facebook.react.ReactApplication
import com.facebook.react.ReactInstanceManager
import com.facebook.react.ReactRootView
import com.facebook.react.modules.core.DefaultHardwareBackBtnHandler
import com.stepparty.app.data.FoodForageEngine
import com.stepparty.app.notifications.PawPartyNotificationHelper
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
    private var finishedAsDuplicate = false
    private var myHealthConnectCallback: (() -> Unit)? = null
    private var myHealthBgCallback: (() -> Unit)? = null
    private var myRestartCallback: (() -> Unit)? = null
    private var myPickPhotoCallback: ((Int, Int, Boolean, (String?) -> Unit) -> Unit)? = null
    private var pendingPhotoCallback: ((String?) -> Unit)? = null
    private var pendingMaxDim: Int = 960
    private var pendingQuality: Int = 85
    private var pendingCropSquare: Boolean = false
    private lateinit var rnBackCallback: OnBackPressedCallback

    private val pickPhotoLauncher = registerForActivityResult(
        ActivityResultContracts.GetContent(),
    ) { uri: Uri? ->
        val cb = pendingPhotoCallback
        val maxDim = pendingMaxDim
        val quality = pendingQuality
        val cropSquare = pendingCropSquare
        pendingPhotoCallback = null
        if (uri == null || cb == null) {
            cb?.invoke(null)
            return@registerForActivityResult
        }
        lifecycleScope.launch {
            var delivered = false
            try {
                val b64 = withContext(Dispatchers.IO) {
                    decodeAndShrinkToWebpBase64(uri, maxDim = maxDim, quality = quality, cropSquare = cropSquare)
                }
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
        activityPermInFlight = false
        vm.startSensorIfNeeded()
        requestNotificationPermissionIfNeeded()
    }

    private val notifPermLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { _ ->
        // Re-emit state so SettingsTab updates notificationsEnabled immediately
        lifecycleScope.launch(Dispatchers.Default) {
            PawPartyBridgeHolder.notifyStateChanged(applicationContext, vm.uiState.value)
        }
    }

    private var activityPermInFlight = false
    private var notifPermRequested = false
    private var myOpenNotifSettingsCallback: (() -> Unit)? = null

    private fun requestNotificationPermissionIfNeeded() {
        if (notifPermRequested || Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        val alreadyGranted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.POST_NOTIFICATIONS,
        ) == PackageManager.PERMISSION_GRANTED
        notifPermRequested = true
        if (!alreadyGranted) {
            runCatching { notifPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS) }
        }
    }

    private fun openAppNotificationSettings() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted && !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS) && !notifPermRequested) {
                notifPermRequested = true
                runCatching { notifPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS) }
                return
            }
        }
        val intent = Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
            putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, packageName)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
        runCatching { startActivity(intent) }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Guard against Android launcher launching a duplicate MainActivity over an existing task
        if (!isTaskRoot &&
            intent?.hasCategory(Intent.CATEGORY_LAUNCHER) == true &&
            intent?.action == Intent.ACTION_MAIN
        ) {
            finishedAsDuplicate = true
            finish()
            return
        }
        activityPermRequested = savedInstanceState?.getBoolean("activity_perm_requested", false) ?: false
        notifPermRequested = savedInstanceState?.getBoolean("notif_perm_requested", false) ?: false
        PawPartyNotificationHelper.ensureChannels(this)
        handleNotificationIntent(intent)

        PawPartyBridgeHolder.attachViewModel(vm)
        val hcCb: () -> Unit = {
            runOnUiThread {
                runCatching { healthPermLauncher.launch(vm.stepManager.requestableHealthPermissions()) }
            }
        }
        val hcBgCb: () -> Unit = {
            runOnUiThread {
                if (vm.stepManager.isBackgroundReadSupported()) {
                    runCatching {
                        healthPermLauncher.launch(
                            setOf(androidx.health.connect.client.permission.HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND),
                        )
                    }
                } else {
                    runCatching {
                        startActivity(Intent("androidx.health.ACTION_HEALTH_CONNECT_SETTINGS"))
                    }
                }
            }
        }
        val restartCb: () -> Unit = {
            runOnUiThread {
                // Pause BGM before spawning the new Activity so two BGM players never overlap
                vm.onAppPaused()
                // Cleanly unmount ReactRootView before clearing ReactInstanceManager so old & new instances don't race
                runCatching { reactRootView?.unmountReactApplication() }
                reactRootView = null
                runCatching {
                    (application as? ReactApplication)?.reactNativeHost?.clear()
                }
                reactInstanceManager = null
                val restart = (packageManager.getLaunchIntentForPackage(packageName)
                    ?: Intent(this, MainActivity::class.java).apply {
                        action = Intent.ACTION_MAIN
                        addCategory(Intent.CATEGORY_LAUNCHER)
                    }).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
                }
                startActivity(restart)
                finish()
            }
        }
        val pickPhotoCb: (Int, Int, Boolean, (String?) -> Unit) -> Unit = { maxDim, quality, cropSquare, cb ->
            runOnUiThread {
                pendingPhotoCallback?.invoke(null)
                pendingPhotoCallback = cb
                pendingMaxDim = maxDim.coerceIn(64, 1440)
                pendingQuality = quality.coerceIn(50, 95)
                pendingCropSquare = cropSquare
                runCatching { pickPhotoLauncher.launch("image/*") }.onFailure {
                    pendingPhotoCallback = null
                    cb(null)
                }
            }
        }
        val openNotifCb: () -> Unit = {
            runOnUiThread { openAppNotificationSettings() }
        }
        myHealthConnectCallback = hcCb
        myHealthBgCallback = hcBgCb
        myRestartCallback = restartCb
        myPickPhotoCallback = pickPhotoCb
        myOpenNotifSettingsCallback = openNotifCb
        PawPartyBridgeHolder.onRequestHealthConnect = hcCb
        PawPartyBridgeHolder.onRequestHealthBackground = hcBgCb
        PawPartyBridgeHolder.onRestartActivity = restartCb
        PawPartyBridgeHolder.onPickPostcardPhoto = pickPhotoCb
        PawPartyBridgeHolder.onOpenNotificationSettings = openNotifCb

        val reactApp = application as ReactApplication
        val manager = reactApp.reactNativeHost.reactInstanceManager
        reactInstanceManager = manager
        val rootView = ReactRootView(this)
        reactRootView = rootView
        rootView.startReactApplication(manager, "PawParty", null)

        // Let Android handle status bar, navigation bar, and adjustResize natively (with values-v35 opt-out)
        // so there is zero double-padding and the phone keeps its original system bar colors.
        WindowCompat.setDecorFitsSystemWindows(window, true)
        val safeContainer = FrameLayout(this).apply {
            addView(
                rootView,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT,
                ),
            )
        }
        setContentView(safeContainer)

        // Forward hardware Back button presses to React Native BackHandler / Modals
        rnBackCallback = object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val mgr = reactInstanceManager
                if (mgr != null) {
                    mgr.onBackPressed()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                    isEnabled = true
                }
            }
        }
        onBackPressedDispatcher.addCallback(this, rnBackCallback)

        // Stream ViewModel state to React Native JS on a background thread (StateFlow is inherently conflated)
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                vm.uiState.collect { state ->
                    if (state.profile.setupComplete) {
                        if (!activityPermRequested &&
                            Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
                            !vm.stepManager.isHealthConnectAvailable()
                        ) {
                            activityPermRequested = true
                            activityPermInFlight = true
                            activityPermLauncher.launch(Manifest.permission.ACTIVITY_RECOGNITION)
                        }
                        if (!activityPermInFlight) {
                            requestNotificationPermissionIfNeeded()
                        }
                        vm.startSensorIfNeeded()
                    }
                    withContext(Dispatchers.Default) {
                        PawPartyBridgeHolder.notifyStateChanged(applicationContext, state)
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

        // Local-only 10s foreground Health Connect ticker (zero Firebase reads — design_principle.md §1)
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                while (true) {
                    delay(10_000L)
                    if (vm.uiState.value.profile.setupComplete) {
                        vm.refreshLocalStepsOnly()
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleNotificationIntent(intent)
    }

    private fun handleNotificationIntent(intent: Intent?) {
        val target = intent?.getStringExtra("open_target") ?: return
        intent.removeExtra("open_target")
        vm.requestOpenTarget(target)
        when (target) {
            "postcard" -> vm.loadPostcards()
            "social" -> vm.checkIncomingSocialEvents()
        }
    }

    override fun onResume() {
        super.onResume()
        reactInstanceManager?.onHostResume(this, this)
        vm.onAppResumed()
        // Refresh notificationsEnabled state in case user just enabled notifications in Android Settings
        lifecycleScope.launch(Dispatchers.Default) {
            PawPartyBridgeHolder.notifyStateChanged(applicationContext, vm.uiState.value)
        }
    }

    override fun onPause() {
        super.onPause()
        reactInstanceManager?.onHostPause(this)
        vm.onAppPaused()
    }

    override fun onDestroy() {
        if (finishedAsDuplicate) {
            super.onDestroy()
            return
        }
        vm.stopSensor()
        if (PawPartyBridgeHolder.onRequestHealthConnect === myHealthConnectCallback) {
            PawPartyBridgeHolder.onRequestHealthConnect = null
        }
        if (PawPartyBridgeHolder.onRequestHealthBackground === myHealthBgCallback) {
            PawPartyBridgeHolder.onRequestHealthBackground = null
        }
        if (PawPartyBridgeHolder.onRestartActivity === myRestartCallback) {
            PawPartyBridgeHolder.onRestartActivity = null
        }
        if (PawPartyBridgeHolder.onPickPostcardPhoto === myPickPhotoCallback) {
            PawPartyBridgeHolder.onPickPostcardPhoto = null
        }
        if (PawPartyBridgeHolder.onOpenNotificationSettings === myOpenNotifSettingsCallback) {
            PawPartyBridgeHolder.onOpenNotificationSettings = null
        }
        pendingPhotoCallback?.invoke(null)
        pendingPhotoCallback = null
        reactInstanceManager?.onHostDestroy(this)
        reactRootView?.unmountReactApplication()
        super.onDestroy()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putBoolean("activity_perm_requested", activityPermRequested)
        outState.putBoolean("notif_perm_requested", notifPermRequested)
    }

    override fun invokeDefaultOnBackPressed() {
        if (::rnBackCallback.isInitialized) {
            rnBackCallback.isEnabled = false
            onBackPressedDispatcher.onBackPressed()
            rnBackCallback.isEnabled = true
        } else {
            onBackPressedDispatcher.onBackPressed()
        }
    }

    private fun decodeAndShrinkToWebpBase64(
        uri: Uri,
        maxDim: Int = 960,
        quality: Int = 85,
        cropSquare: Boolean = false,
    ): String? = runCatching {
        // Read EXIF orientation so portrait camera photos are upright
        val rotationDegrees = contentResolver.openInputStream(uri)?.use { stream ->
            runCatching {
                when (ExifInterface(stream).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                    ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                    ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                    ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                    else -> 0f
                }
            }.getOrDefault(0f)
        } ?: 0f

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
        var rotated: Bitmap = raw
        var cropped: Bitmap? = null
        var bmp: Bitmap? = null
        try {
            if (rotationDegrees != 0f) {
                val matrix = Matrix().apply { postRotate(rotationDegrees) }
                rotated = Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, matrix, true)
            }
            val src = if (cropSquare && rotated.width != rotated.height) {
                val side = minOf(rotated.width, rotated.height)
                val x = (rotated.width - side) / 2
                val y = (rotated.height - side) / 2
                Bitmap.createBitmap(rotated, x, y, side, side).also { cropped = it }
            } else {
                rotated
            }
            val scale = minOf(1f, maxDim.toFloat() / maxOf(src.width, src.height).coerceAtLeast(1))
            val targetW = (src.width * scale).toInt().coerceAtLeast(1)
            val targetH = (src.height * scale).toInt().coerceAtLeast(1)
            bmp = if (scale < 1f) Bitmap.createScaledBitmap(src, targetW, targetH, true) else src
            val out = ByteArrayOutputStream()
            val fmt = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Bitmap.CompressFormat.WEBP_LOSSY
            } else {
                @Suppress("DEPRECATION")
                Bitmap.CompressFormat.WEBP
            }
            bmp.compress(fmt, quality, out)
            Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        } finally {
            if (bmp != null && bmp !== cropped && bmp !== rotated && bmp !== raw && !bmp.isRecycled) bmp.recycle()
            if (cropped != null && cropped !== rotated && cropped !== raw && !cropped!!.isRecycled) cropped!!.recycle()
            if (rotated !== raw && !rotated.isRecycled) rotated.recycle()
            if (!raw.isRecycled) raw.recycle()
        }
    }.getOrNull()
}
