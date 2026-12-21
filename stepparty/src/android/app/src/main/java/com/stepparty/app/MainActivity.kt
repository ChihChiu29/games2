package com.stepparty.app

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.DirectionsRun
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.CardGiftcard
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Mail
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.SystemUpdate
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.viewmodel.compose.viewModel
import com.stepparty.app.data.BundledSkins
import com.stepparty.app.data.FoodForageEngine
import com.stepparty.app.data.PresetAvatars
import com.stepparty.app.steps.StepManager
import com.stepparty.app.ui.components.ForageResultDialog
import com.stepparty.app.ui.components.PostcardDeliveryDialog
import com.stepparty.app.ui.components.SocialInboxDialog
import com.stepparty.app.ui.screens.BulletinScreen
import com.stepparty.app.ui.screens.GachaAndIconsScreen
import com.stepparty.app.ui.screens.HistoryScreen
import com.stepparty.app.ui.screens.PlayScreen
import com.stepparty.app.ui.screens.PostcardsScreen
import com.stepparty.app.ui.screens.ProfileScreen
import com.stepparty.app.ui.screens.SetupScreen
import com.stepparty.app.ui.theme.CoralPrimary
import com.stepparty.app.ui.theme.CreamBackground
import com.stepparty.app.ui.theme.EspressoText
import com.stepparty.app.ui.theme.LocalStrings
import com.stepparty.app.ui.theme.MutedBrown
import com.stepparty.app.ui.theme.SoftPeachSurface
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
    var socialSubTab by remember { mutableIntStateOf(0) } // 0 = Moments (朋友圈), 1 = Postcards (明信片)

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

    // Hourly foreground foraging ticker (also runs on app open and ON_RESUME)
    LaunchedEffect(state.profile.setupComplete) {
        if (!state.profile.setupComplete) return@LaunchedEffect
        while (true) {
            kotlinx.coroutines.delay(FoodForageEngine.MS_PER_HOUR)
            vm.checkForaging()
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

    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> vm.onAppResumed()
                Lifecycle.Event.ON_PAUSE -> vm.onAppPaused()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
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
        val unreadPostcards = state.receivedPostcards.count { !it.read }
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
                        label = { Text(strings.navParty, maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis, fontSize = 11.sp) },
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
                        label = { Text(strings.navGacha, maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis, fontSize = 11.sp) },
                    )
                    NavigationBarItem(
                        selected = currentTab == 2,
                        onClick = {
                            currentTab = 2
                            vm.clearMessages()
                            vm.loadPostcards()
                        },
                        icon = {
                            BadgedBox(
                                badge = {
                                    if (unreadPostcards > 0) {
                                        Badge { Text(unreadPostcards.toString()) }
                                    }
                                },
                            ) {
                                Icon(Icons.Default.Mail, contentDescription = strings.navSocial)
                            }
                        },
                        label = { Text(strings.navSocial, maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis, fontSize = 11.sp) },
                    )
                    NavigationBarItem(
                        selected = currentTab == 3,
                        onClick = {
                            currentTab = 3
                            vm.clearMessages()
                        },
                        icon = { Icon(Icons.Default.BarChart, contentDescription = strings.navHistory) },
                        label = { Text(strings.navHistory, maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis, fontSize = 11.sp) },
                    )
                    NavigationBarItem(
                        selected = currentTab == 4,
                        onClick = {
                            currentTab = 4
                            vm.clearMessages()
                        },
                        icon = { Icon(Icons.Default.Person, contentDescription = strings.navSettings) },
                        label = { Text(strings.navSettings, maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis, fontSize = 11.sp) },
                    )
                }
            },
        ) { innerPadding ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
            ) {
                val banner = state.bannerUpdate
                if (banner != null && !state.bannerDismissed) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(CoralPrimary)
                            .clickable { vm.openUpdateDialog() }
                            .padding(horizontal = 14.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.weight(1f),
                        ) {
                            Icon(
                                imageVector = Icons.Default.SystemUpdate,
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(18.dp),
                            )
                            Spacer(Modifier.width(8.dp))
                            Text(
                                text = strings.updateBannerText(banner.versionName),
                                color = Color.White,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        Spacer(Modifier.width(8.dp))
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(Color.White)
                                .padding(horizontal = 10.dp, vertical = 4.dp),
                        ) {
                            Text(
                                text = strings.updateBannerBtn,
                                color = CoralPrimary,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.ExtraBold,
                            )
                        }
                        Spacer(Modifier.width(4.dp))
                        IconButton(
                            onClick = { vm.dismissUpdateBanner() },
                            modifier = Modifier.size(28.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Default.Close,
                                contentDescription = strings.cancelBtn,
                                tint = Color.White,
                                modifier = Modifier.size(16.dp),
                            )
                        }
                    }
                }

                Box(modifier = Modifier.weight(1f)) {
                    when (currentTab) {
                        0 -> PlayScreen(
                            profile = state.profile,
                            roomCurrent = state.roomCurrent,
                            stepSourceStatus = state.stepSourceStatus,
                            isSyncing = state.isSyncing,
                            infoMessage = state.infoMessage,
                            errorMessage = state.errorMessage,
                            onSync = { vm.syncStepsAndRefreshRoom() },
                            onRequestHealthConnect = {
                                healthPermLauncher.launch(StepManager.HEALTH_PERMISSIONS)
                            },
                            onToggleLanguage = { vm.toggleLanguage() },
                            bgmEnabled = state.bgmEnabled,
                            onToggleBgm = { vm.toggleBgm() },
                            cheeredTodayIds = state.cheeredTodayIds,
                            onCheerFriend = { uid, name -> vm.cheerFriend(uid, name) },
                            coopClaimedThisWeek = state.roomCurrent?.weekStart?.let { it in state.gachaState.claimedCoopWeeks } == true,
                            kickVotesByTarget = state.kickVotesByTarget,
                            onVoteKick = { uid, name -> vm.voteToKickPlayer(uid, name) },
                        )

                        1 -> GachaAndIconsScreen(
                            profile = state.profile,
                            gachaSeason = state.gachaSeason,
                            gachaState = state.gachaState,
                            lastGachaRoll = state.lastGachaRoll,
                            isDrawingGacha = state.isDrawingGacha,
                            infoMessage = state.infoMessage,
                            errorMessage = state.errorMessage,
                            roomFriends = state.roomCurrent?.players.orEmpty().filter { it.userId != state.profile.userId },
                            onDrawGacha = { vm.drawGacha() },
                            onDismissGachaRoll = { vm.dismissGachaResult() },
                            onPokePet = { skinId -> vm.pokePet(skinId) },
                            onFeedPet = { skinId, foodId -> vm.feedPetWithFood(skinId, foodId) },
                            onGiftSnack = { foodId, toUid, toName -> vm.giftSnackToFriend(foodId, toUid, toName) },
                            onEquipAvatar = { aType, aId, aB64, f1, f2, label ->
                                vm.equipAvatarImmediate(aType, aId, aB64, f1, f2, label)
                            },
                        )

                        2 -> Column(
                            modifier = Modifier
                                .fillMaxSize()
                                .background(CreamBackground),
                        ) {
                            // 2-segment Social switcher: 📢 Moments (朋友圈) | ✉️ Postcards (明信片)
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 14.dp, vertical = 8.dp)
                                    .clip(RoundedCornerShape(16.dp))
                                    .background(Color.White)
                                    .padding(4.dp),
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                listOf(
                                    0 to strings.socialTabMoments,
                                    1 to if (unreadPostcards > 0) "${strings.socialTabPostcards} ($unreadPostcards)" else strings.socialTabPostcards,
                                ).forEach { (idx, label) ->
                                    val selected = socialSubTab == idx
                                    Box(
                                        modifier = Modifier
                                            .weight(1f)
                                            .clip(RoundedCornerShape(12.dp))
                                            .background(if (selected) CoralPrimary else Color.Transparent)
                                            .clickable {
                                                socialSubTab = idx
                                                vm.clearMessages()
                                                if (idx == 1) vm.loadPostcards()
                                            }
                                            .padding(horizontal = 6.dp, vertical = 8.dp),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        Text(
                                            text = label,
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            color = if (selected) Color.White else MutedBrown,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                }
                            }
                            Box(modifier = Modifier.weight(1f)) {
                                if (socialSubTab == 0) {
                                    BulletinScreen(
                                        profile = state.profile,
                                        gachaSeason = state.gachaSeason,
                                        gachaState = state.gachaState,
                                        posts = state.bulletinPosts,
                                        existingPostcards = state.receivedPostcards,
                                        isPosting = state.isPostingBulletin,
                                        infoMessage = state.infoMessage,
                                        errorMessage = state.errorMessage,
                                        onCreatePost = { text, card, onDone -> vm.postBulletin(text, card, onDone) },
                                        onToggleLike = { post -> vm.toggleBulletinLike(post) },
                                        onDeletePost = { post -> vm.deleteBulletinPost(post) },
                                        onSavePostcard = { pc -> vm.savePostcardToGallery(pc) },
                                    )
                                } else {
                                    PostcardsScreen(
                                        profile = state.profile,
                                        roomCurrent = state.roomCurrent,
                                        gachaSeason = state.gachaSeason,
                                        gachaState = state.gachaState,
                                        receivedPostcards = state.receivedPostcards,
                                        sentPostcards = state.sentPostcards,
                                        isSending = state.isSendingPostcard,
                                        infoMessage = state.infoMessage,
                                        errorMessage = state.errorMessage,
                                        onSendPostcard = { toUid, toName, messengerId, photoB64, msg ->
                                            vm.sendPostcard(toUid, toName, messengerId, photoB64, msg)
                                        },
                                        onToggleShowoff = { pc -> vm.toggleShowoffPostcard(pc) },
                                        onDeletePostcard = { pc -> vm.deletePostcard(pc) },
                                        onSavePostcard = { pc -> vm.savePostcardToGallery(pc) },
                                    )
                                }
                            }
                        }

                        3 -> HistoryScreen(
                            profile = state.profile,
                            roomHistory = state.roomHistory,
                            dailyHistory = state.dailyHistory,
                            selectedDays = state.selectedChartDays,
                            isLoading = state.isLoading,
                            errorMessage = state.errorMessage,
                            onLoadRoomHistory = { vm.loadRoomHistory() },
                            onSelectChartDays = { days -> vm.loadDailyHistory(days) },
                        )

                        4 -> ProfileScreen(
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
        }

        val delivering = state.deliveringPostcard
        if (delivering != null) {
            PostcardDeliveryDialog(
                postcard = delivering,
                isPinnedShowoff = delivering.id in state.gachaState.showoffPostcardIds,
                onToggleShowoff = { vm.toggleShowoffPostcard(delivering) },
                onAccept = { vm.acceptDeliveringPostcard() },
                onDecline = { vm.declineDeliveringPostcard() },
            )
        }

        if (state.incomingSocialEvents.isNotEmpty()) {
            SocialInboxDialog(
                events = state.incomingSocialEvents,
                onDismiss = { vm.dismissSocialInbox() },
            )
        }

        val kickedRoom = state.kickedFromRoomId
        if (!kickedRoom.isNullOrBlank()) {
            AlertDialog(
                onDismissRequest = { vm.dismissKickedNotice() },
                title = {
                    Text(
                        text = strings.kickedNoticeTitle,
                        fontWeight = FontWeight.ExtraBold,
                    )
                },
                text = {
                    Text(
                        text = strings.kickedNoticeBody(kickedRoom),
                        fontSize = 14.sp,
                    )
                },
                confirmButton = {
                    Button(onClick = { vm.dismissKickedNotice() }) {
                        Text(strings.kickedNoticeOkBtn, fontWeight = FontWeight.Bold)
                    }
                },
            )
        }

        if (state.recentForageDrops.isNotEmpty()) {
            ForageResultDialog(
                drops = state.recentForageDrops,
                petNameResolver = { petId ->
                    state.gachaSeason.skins.firstOrNull { it.id == petId }?.localizedName(strings.language)
                        ?: state.gachaState.unlockedSkinsMeta[petId]?.localizedName(strings.language)
                        ?: BundledSkins.byId(petId)?.localizedName(strings.language)
                        ?: strings.presetLabels[petId]
                        ?: PresetAvatars.all.firstOrNull { it.id == petId }?.label
                        ?: petId
                },
                petFrameResolver = { petId ->
                    val sk = state.gachaSeason.skins.firstOrNull { it.id == petId }
                        ?: state.gachaState.unlockedSkinsMeta[petId]
                        ?: BundledSkins.byId(petId)
                    sk?.frame1Url to sk?.frame2Url
                },
                onDismiss = { vm.dismissForageDrops() },
            )
        }

        val pendingUpdate = state.bannerUpdate
        if (pendingUpdate != null && state.showUpdateDialog) {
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
