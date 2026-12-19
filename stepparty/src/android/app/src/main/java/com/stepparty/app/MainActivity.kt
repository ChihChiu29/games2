package com.stepparty.app

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.DirectionsRun
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.viewmodel.compose.viewModel
import com.stepparty.app.steps.StepManager
import com.stepparty.app.ui.screens.HistoryScreen
import com.stepparty.app.ui.screens.PlayScreen
import com.stepparty.app.ui.screens.ProfileScreen
import com.stepparty.app.ui.screens.SetupScreen
import com.stepparty.app.ui.theme.StepPartyTheme
import com.stepparty.app.viewmodel.StepPartyViewModel

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            StepPartyTheme {
                StepPartyApp()
            }
        }
    }
}

@Composable
private fun StepPartyApp(vm: StepPartyViewModel = viewModel()) {
    val state by vm.uiState.collectAsState()
    var currentTab by remember { mutableIntStateOf(0) }

    val healthPermLauncher = rememberLauncherForActivityResult(
        contract = PermissionController.createRequestPermissionResultContract(),
    ) { _ ->
        vm.refreshStepStatus()
        vm.syncStepsAndRefreshRoom()
    }

    val activityPermLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) { _ ->
        vm.startSensorIfNeeded()
    }

    LaunchedEffect(state.profile.setupComplete) {
        if (state.profile.setupComplete && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            activityPermLauncher.launch(Manifest.permission.ACTIVITY_RECOGNITION)
        }
    }

    DisposableEffect(state.profile.setupComplete) {
        if (state.profile.setupComplete) {
            vm.startSensorIfNeeded()
        }
        onDispose {
            vm.stopSensor()
        }
    }

    if (!state.initialized) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            CircularProgressIndicator()
        }
        return
    }

    if (!state.profile.setupComplete) {
        SetupScreen(
            initialProfile = state.profile,
            firebaseConfigured = state.firebaseConfigured,
            isLoading = state.isLoading,
            errorMessage = state.errorMessage,
            onComplete = { displayName, avatarType, avatarId, avatarB64, customMsgs, roomId ->
                vm.completeOnboarding(
                    displayName = displayName,
                    avatarType = avatarType,
                    avatarId = avatarId,
                    avatarBase64 = avatarB64,
                    customMessages = customMsgs,
                    roomId = roomId,
                )
            },
        )
        return
    }

    Scaffold(
        bottomBar = {
            NavigationBar(containerColor = Color.White) {
                NavigationBarItem(
                    selected = currentTab == 0,
                    onClick = {
                        currentTab = 0
                        vm.clearMessages()
                        vm.syncStepsAndRefreshRoom()
                    },
                    icon = { Icon(Icons.AutoMirrored.Filled.DirectionsRun, contentDescription = "派對") },
                    label = { Text("派對") },
                )
                NavigationBarItem(
                    selected = currentTab == 1,
                    onClick = {
                        currentTab = 1
                        vm.clearMessages()
                    },
                    icon = { Icon(Icons.Default.BarChart, contentDescription = "紀錄") },
                    label = { Text("紀錄") },
                )
                NavigationBarItem(
                    selected = currentTab == 2,
                    onClick = {
                        currentTab = 2
                        vm.clearMessages()
                    },
                    icon = { Icon(Icons.Default.Person, contentDescription = "設定") },
                    label = { Text("設定") },
                )
            }
        },
    ) { innerPadding ->
        Box(modifier = Modifier.padding(innerPadding)) {
            when (currentTab) {
                0 -> PlayScreen(
                    profile = state.profile,
                    roomCurrent = state.roomCurrent,
                    stepSourceStatus = state.stepSourceStatus,
                    isSyncing = state.isSyncing,
                    errorMessage = state.errorMessage,
                    onSync = { vm.syncStepsAndRefreshRoom() },
                    onRequestHealthConnect = {
                        healthPermLauncher.launch(StepManager.HEALTH_PERMISSIONS)
                    },
                )

                1 -> HistoryScreen(
                    profile = state.profile,
                    roomHistory = state.roomHistory,
                    dailyHistory = state.dailyHistory,
                    selectedDays = state.selectedChartDays,
                    isLoading = state.isLoading,
                    errorMessage = state.errorMessage,
                    onLoadRoomHistory = { vm.loadRoomHistory() },
                    onSelectChartDays = { days -> vm.loadDailyHistory(days) },
                )

                2 -> ProfileScreen(
                    profile = state.profile,
                    stepSourceStatus = state.stepSourceStatus,
                    isLoading = state.isLoading,
                    infoMessage = state.infoMessage,
                    errorMessage = state.errorMessage,
                    onSave = { dn, aType, aId, avatarB64, msgs, rId ->
                        vm.updateProfile(dn, aType, aId, avatarB64, msgs, rId)
                    },
                    onRequestHealthConnect = {
                        healthPermLauncher.launch(StepManager.HEALTH_PERMISSIONS)
                    },
                )
            }
        }
    }
}
