package com.stepparty.app

import android.Manifest
import android.content.Intent
import android.os.Build
import android.os.Bundle
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.appcompat.app.AppCompatActivity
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
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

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
        myHealthConnectCallback = hcCb
        myRestartCallback = restartCb
        PawPartyBridgeHolder.onRequestHealthConnect = hcCb
        PawPartyBridgeHolder.onRestartActivity = restartCb

        val reactApp = application as ReactApplication
        val manager = reactApp.reactNativeHost.reactInstanceManager
        reactInstanceManager = manager
        val rootView = ReactRootView(this)
        reactRootView = rootView
        rootView.startReactApplication(manager, "PawParty", null)
        setContentView(rootView)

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
        reactInstanceManager?.onHostDestroy(this)
        reactRootView?.unmountReactApplication()
        super.onDestroy()
    }

    override fun invokeDefaultOnBackPressed() {
        onBackPressedDispatcher.onBackPressed()
    }
}
