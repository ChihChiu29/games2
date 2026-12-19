package com.stepparty.app

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.DirectionsRun
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.CardGiftcard
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.viewmodel.compose.viewModel
import com.stepparty.app.steps.StepManager
import com.stepparty.app.ui.screens.GachaAndIconsScreen
import com.stepparty.app.ui.screens.HistoryScreen
import com.stepparty.app.ui.screens.PlayScreen
import com.stepparty.app.ui.screens.ProfileScreen
import com.stepparty.app.ui.screens.SetupScreen
import com.stepparty.app.ui.theme.LocalStrings
import com.stepparty.app.ui.theme.StepPartyTheme
import com.stepparty.app.ui.theme.stringsFor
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

    val strings = stringsFor(state.language)
    CompositionLocalProvider(LocalStrings provides strings) {
        if (!state.profile.setupComplete) {
            SetupScreen(
                initialProfile = state.profile,
                firebaseConfigured = state.firebaseConfigured,
                isLoading = state.isLoading,
                errorMessage = state.errorMessage,
                onToggleLanguage = { vm.toggleLanguage() },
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
            return@CompositionLocalProvider
        }

        val availableTickets = state.gachaState.availableTickets(state.gachaSeason.stepsPerDraw)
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
                        icon = { Icon(Icons.AutoMirrored.Filled.DirectionsRun, contentDescription = strings.navParty) },
                        label = { Text(strings.navParty) },
                    )
                    NavigationBarItem(
                        selected = currentTab == 1,
                        onClick = {
                            currentTab = 1
                            vm.clearMessages()
                            vm.loadGachaData()
                        },
                        icon = {
                            BadgedBox(
                                badge = {
                                    if (availableTickets > 0) {
                                        Badge { Text(availableTickets.toString()) }
                                    }
                                },
                            ) {
                                Icon(Icons.Default.CardGiftcard, contentDescription = strings.navGacha)
                            }
                        },
                        label = { Text(strings.navGacha) },
                    )
                    NavigationBarItem(
                        selected = currentTab == 2,
                        onClick = {
                            currentTab = 2
                            vm.clearMessages()
                        },
                        icon = { Icon(Icons.Default.BarChart, contentDescription = strings.navHistory) },
                        label = { Text(strings.navHistory) },
                    )
                    NavigationBarItem(
                        selected = currentTab == 3,
                        onClick = {
                            currentTab = 3
                            vm.clearMessages()
                        },
                        icon = { Icon(Icons.Default.Person, contentDescription = strings.navSettings) },
                        label = { Text(strings.navSettings) },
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
                        onToggleLanguage = { vm.toggleLanguage() },
                    )

                    1 -> GachaAndIconsScreen(
                        profile = state.profile,
                        gachaSeason = state.gachaSeason,
                        gachaState = state.gachaState,
                        lastGachaRoll = state.lastGachaRoll,
                        isDrawingGacha = state.isDrawingGacha,
                        infoMessage = state.infoMessage,
                        errorMessage = state.errorMessage,
                        onDrawGacha = { vm.drawGacha() },
                        onDismissGachaRoll = { vm.dismissGachaResult() },
                        onEquipAvatar = { aType, aId, aB64, f1, f2, label ->
                            vm.equipAvatarImmediate(aType, aId, aB64, f1, f2, label)
                        },
                    )

                    2 -> HistoryScreen(
                        profile = state.profile,
                        roomHistory = state.roomHistory,
                        dailyHistory = state.dailyHistory,
                        selectedDays = state.selectedChartDays,
                        isLoading = state.isLoading,
                        errorMessage = state.errorMessage,
                        onLoadRoomHistory = { vm.loadRoomHistory() },
                        onSelectChartDays = { days -> vm.loadDailyHistory(days) },
                    )

                    3 -> ProfileScreen(
                        profile = state.profile,
                        stepSourceStatus = state.stepSourceStatus,
                        isCheckingUpdate = state.isCheckingUpdate,
                        isLoading = state.isLoading,
                        infoMessage = state.infoMessage,
                        errorMessage = state.errorMessage,
                        onToggleLanguage = { vm.toggleLanguage() },
                        onOpenGachaTab = {
                            currentTab = 1
                            vm.clearMessages()
                            vm.loadGachaData()
                        },
                        onCheckUpdates = { vm.checkForUpdates(userInitiated = true) },
                        onSave = { dn, aType, aId, avatarB64, f1, f2, msgs, rId ->
                            vm.updateProfile(dn, aType, aId, avatarB64, f1, f2, msgs, rId)
                        },
                        onRequestHealthConnect = {
                            healthPermLauncher.launch(StepManager.HEALTH_PERMISSIONS)
                        },
                    )
                }
            }
        }

        val pendingUpdate = state.availableUpdate
        if (pendingUpdate != null) {
            AlertDialog(
                onDismissRequest = { vm.dismissUpdateDialog() },
                title = {
                    Text(
                        text = strings.updateDialogTitle(pendingUpdate.versionName),
                        fontWeight = FontWeight.ExtraBold,
                    )
                },
                text = {
                    Column(modifier = Modifier.fillMaxWidth()) {
                        val notes = pendingUpdate.localizedChangelog(strings.language)
                        if (notes.isNotBlank()) {
                            Text(text = notes, fontSize = 14.sp)
                            Spacer(Modifier.height(12.dp))
                        }
                        if (state.isDownloadingUpdate) {
                            if (state.updateDownloadProgress >= 0f) {
                                LinearProgressIndicator(
                                    progress = { state.updateDownloadProgress },
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(8.dp)
                                        .clip(RoundedCornerShape(4.dp)),
                                )
                                Spacer(Modifier.height(6.dp))
                                Text(
                                    text = strings.updateDownloading((state.updateDownloadProgress * 100).toInt()),
                                    fontSize = 12.sp,
                                )
                            } else {
                                LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                                Spacer(Modifier.height(6.dp))
                                Text(text = strings.updateDownloadingIndeterminate, fontSize = 12.sp)
                            }
                        }
                        if (!state.updateStatusMessage.isNullOrBlank()) {
                            Spacer(Modifier.height(8.dp))
                            Text(
                                text = state.updateStatusMessage!!,
                                color = MaterialTheme.colorScheme.error,
                                fontSize = 12.sp,
                            )
                        }
                    }
                },
                confirmButton = {
                    Button(
                        enabled = !state.isDownloadingUpdate,
                        onClick = { vm.downloadAndInstallUpdate() },
                    ) {
                        Text(strings.updateNowBtn, fontWeight = FontWeight.Bold)
                    }
                },
                dismissButton = {
                    TextButton(
                        enabled = !state.isDownloadingUpdate,
                        onClick = { vm.dismissUpdateDialog() },
                    ) {
                        Text(strings.updateLaterBtn)
                    }
                },
            )
        }
    }
}
