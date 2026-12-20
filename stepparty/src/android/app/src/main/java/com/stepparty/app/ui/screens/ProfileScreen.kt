package com.stepparty.app.ui.screens

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CardGiftcard
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.stepparty.app.BuildConfig
import com.stepparty.app.data.FoodCatalog
import com.stepparty.app.data.FoodItem
import com.stepparty.app.data.GachaRollResult
import com.stepparty.app.data.GachaSeason
import com.stepparty.app.data.GachaSkin
import com.stepparty.app.data.GachaUserState
import com.stepparty.app.data.LocalProfile
import com.stepparty.app.data.PetCareEngine
import com.stepparty.app.data.PresetAvatars
import com.stepparty.app.data.RoomPlayer
import com.stepparty.app.data.SkinRarity
import com.stepparty.app.steps.StepSourceStatus
import com.stepparty.app.ui.components.GiftSnackDialog
import com.stepparty.app.ui.components.PetCareDialog
import com.stepparty.app.ui.components.PetInspectTarget
import com.stepparty.app.ui.components.RunningSticker
import com.stepparty.app.ui.components.SquareCropDialog
import com.stepparty.app.ui.theme.CoralPrimary
import com.stepparty.app.ui.theme.CreamBackground
import com.stepparty.app.ui.theme.EspressoText
import com.stepparty.app.ui.theme.LanguageToggleChip
import com.stepparty.app.ui.theme.LavenderAccent
import com.stepparty.app.ui.theme.LocalStrings
import com.stepparty.app.ui.theme.MintSecondary
import com.stepparty.app.ui.theme.MutedBrown
import com.stepparty.app.ui.theme.SoftPeachSurface
import com.stepparty.app.ui.theme.SunnyGold
import java.text.NumberFormat
import java.util.Locale

@Composable
fun ProfileScreen(
    profile: LocalProfile,
    stepSourceStatus: StepSourceStatus,
    isCheckingUpdate: Boolean,
    isLoading: Boolean,
    infoMessage: String?,
    errorMessage: String?,
    onToggleLanguage: () -> Unit,
    onOpenGachaTab: () -> Unit,
    onCheckUpdates: () -> Unit,
    onSave: (
        displayName: String,
        avatarType: String,
        avatarId: String,
        avatarBase64: String?,
        avatarFrame1Url: String?,
        avatarFrame2Url: String?,
        customMessages: List<String>,
        roomId: String,
    ) -> Unit,
    onRequestHealthConnect: () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(CreamBackground),
    ) {
        ProfileBasicsTab(
            profile = profile,
            stepSourceStatus = stepSourceStatus,
            isCheckingUpdate = isCheckingUpdate,
            isLoading = isLoading,
            infoMessage = infoMessage,
            errorMessage = errorMessage,
            onToggleLanguage = onToggleLanguage,
            onOpenIconsTab = onOpenGachaTab,
            onCheckUpdates = onCheckUpdates,
            onSave = onSave,
            onRequestHealthConnect = onRequestHealthConnect,
        )
    }
}

@Composable
fun GachaAndIconsScreen(
    profile: LocalProfile,
    gachaSeason: GachaSeason,
    gachaState: GachaUserState,
    lastGachaRoll: GachaRollResult?,
    isDrawingGacha: Boolean,
    infoMessage: String?,
    errorMessage: String?,
    roomFriends: List<RoomPlayer> = emptyList(),
    onDrawGacha: () -> Unit,
    onDismissGachaRoll: () -> Unit,
    onPokePet: (String) -> Unit = {},
    onFeedPet: (String, String) -> Unit = { _, _ -> },
    onGiftSnack: (foodId: String, toUserId: String, toDisplayName: String) -> Unit = { _, _, _ -> },
    onEquipAvatar: (
        avatarType: String,
        avatarId: String,
        avatarBase64: String?,
        avatarFrame1Url: String?,
        avatarFrame2Url: String?,
        displayLabel: String,
    ) -> Unit,
) {
    val s = LocalStrings.current
    var pendingCropUri by remember { mutableStateOf<Uri?>(null) }
    var inspectTarget by remember { mutableStateOf<PetInspectTarget?>(null) }
    var giftingFood by remember { mutableStateOf<FoodItem?>(null) }

    val photoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia(),
    ) { uri ->
        if (uri != null) pendingCropUri = uri
    }

    if (pendingCropUri != null) {
        SquareCropDialog(
            imageUri = pendingCropUri!!,
            onDismiss = { pendingCropUri = null },
            onCropped = { b64 ->
                pendingCropUri = null
                onEquipAvatar("custom", "custom", b64, null, null, s.profilePickPhotoBtn)
            },
        )
    }

    if (inspectTarget != null) {
        val target = inspectTarget!!
        val heartState = PetCareEngine.stateFor(target.skinId, gachaState.petHearts)
        val isEquipped = profile.avatarType == "preset" && profile.avatarId == target.skinId
        PetCareDialog(
            target = target,
            heartState = heartState,
            foodInventory = gachaState.foodInventory,
            isEquipped = isEquipped,
            onPoke = { onPokePet(target.skinId) },
            onFeedFood = { foodId -> onFeedPet(target.skinId, foodId) },
            onEquip = {
                onEquipAvatar(
                    "preset",
                    target.skinId,
                    null,
                    target.frame1Url,
                    target.frame2Url,
                    target.displayName,
                )
            },
            onDismiss = { inspectTarget = null },
        )
    }

    if (giftingFood != null) {
        val food = giftingFood!!
        val owned = gachaState.foodInventory[food.id] ?: 0
        GiftSnackDialog(
            food = food,
            ownedCount = owned,
            friends = roomFriends,
            onSendGift = { toUid, toName -> onGiftSnack(food.id, toUid, toName) },
            onDismiss = { giftingFood = null },
        )
    }

    if (lastGachaRoll != null) {
        GachaRevealDialog(
            roll = lastGachaRoll,
            onDismiss = onDismissGachaRoll,
            onEquip = { skin ->
                onDismissGachaRoll()
                onEquipAvatar(
                    "preset",
                    skin.id,
                    null,
                    skin.frame1Url,
                    skin.frame2Url,
                    skin.displayNameWithRarity(s.language),
                )
            },
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(CreamBackground),
    ) {
        IconsAndGachaTab(
            profile = profile,
            gachaSeason = gachaSeason,
            gachaState = gachaState,
            isDrawingGacha = isDrawingGacha,
            infoMessage = infoMessage,
            errorMessage = errorMessage,
            onDrawGacha = onDrawGacha,
            onPickCustomPhoto = {
                photoPicker.launch(
                    PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly),
                )
            },
            onInspectPet = { inspectTarget = it },
            onGiftSnackClick = { giftingFood = it },
        )
    }
}

@Composable
private fun ProfileBasicsTab(
    profile: LocalProfile,
    stepSourceStatus: StepSourceStatus,
    isCheckingUpdate: Boolean,
    isLoading: Boolean,
    infoMessage: String?,
    errorMessage: String?,
    onToggleLanguage: () -> Unit,
    onOpenIconsTab: () -> Unit,
    onCheckUpdates: () -> Unit,
    onSave: (
        displayName: String,
        avatarType: String,
        avatarId: String,
        avatarBase64: String?,
        avatarFrame1Url: String?,
        avatarFrame2Url: String?,
        customMessages: List<String>,
        roomId: String,
    ) -> Unit,
    onRequestHealthConnect: () -> Unit,
) {
    val s = LocalStrings.current
    var displayName by remember(profile.displayName) { mutableStateOf(profile.displayName) }
    val customMessages = remember(profile.customMessages) {
        mutableStateListOf<String>().apply {
            for (i in 0 until 5) add(profile.customMessages.getOrElse(i) { "" })
        }
    }
    var roomId by remember(profile.roomId) { mutableStateOf(profile.roomId) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        // Collapsible How StepParty Works / About Guide Card (at top of Settings)
        CollapsibleIconGroupCard(
            title = s.aboutGuideTitle,
            initiallyExpanded = false,
        ) {
            Text(
                text = s.aboutGuideBody,
                fontSize = 12.sp,
                color = EspressoText,
                lineHeight = 18.sp,
            )
        }

        // Profile & Nickname Card
        Card(
            shape = RoundedCornerShape(22.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(s.profileSectionTitle, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp, color = EspressoText)
                    LanguageToggleChip(onToggle = onToggleLanguage)
                }
                Spacer(Modifier.height(10.dp))

                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(16.dp))
                            .background(SoftPeachSurface)
                            .clickable(onClick = onOpenIconsTab)
                            .padding(4.dp),
                    ) {
                        RunningSticker(
                            avatarType = profile.avatarType,
                            avatarId = profile.avatarId,
                            avatarBase64 = profile.avatarBase64,
                            avatarFrame1Url = profile.avatarFrame1Url,
                            avatarFrame2Url = profile.avatarFrame2Url,
                            size = 64.dp,
                            animate = true,
                        )
                    }
                    Spacer(Modifier.width(12.dp))
                    OutlinedTextField(
                        value = displayName,
                        onValueChange = { if (it.length <= 32) displayName = it },
                        label = { Text(s.nicknameLabel) },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }

        // 5 Custom Messages Card
        Card(
            shape = RoundedCornerShape(22.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text(s.profileMsgsTitle, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp, color = EspressoText)
                Text(
                    text = s.profileMsgsSubtitle,
                    fontSize = 12.sp,
                    color = MutedBrown,
                )
                Spacer(Modifier.height(8.dp))
                for (i in 0 until 5) {
                    OutlinedTextField(
                        value = customMessages[i],
                        onValueChange = { if (it.length <= 60) customMessages[i] = it },
                        label = { Text(s.msgSlotLabel(i + 1)) },
                        singleLine = true,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 3.dp),
                    )
                }
            }
        }

        // Room & Cloud Sync Card
        Card(
            shape = RoundedCornerShape(22.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text(s.roomAndStepsTitle, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp, color = EspressoText)
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = roomId,
                    onValueChange = { if (it.length <= 32) roomId = it.uppercase() },
                    label = { Text(s.roomIdLabel) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )

                if (stepSourceStatus == StepSourceStatus.HEALTH_CONNECT_NEEDS_PERMISSION) {
                    Spacer(Modifier.height(10.dp))
                    OutlinedButton(
                        onClick = onRequestHealthConnect,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(s.authorizeHealthConnectShort)
                    }
                }

                if (!infoMessage.isNullOrBlank()) {
                    Spacer(Modifier.height(8.dp))
                    Text(infoMessage, color = Color(0xFF1F8A68), fontSize = 13.sp, fontWeight = FontWeight.Bold)
                }
                if (!errorMessage.isNullOrBlank()) {
                    Spacer(Modifier.height(8.dp))
                    Text(errorMessage, color = MaterialTheme.colorScheme.error, fontSize = 13.sp)
                }

                Spacer(Modifier.height(14.dp))
                Button(
                    enabled = !isLoading && displayName.trim().isNotEmpty(),
                    onClick = {
                        onSave(
                            displayName,
                            profile.avatarType,
                            profile.avatarId,
                            profile.avatarBase64,
                            profile.avatarFrame1Url,
                            profile.avatarFrame2Url,
                            customMessages.toList(),
                            roomId,
                        )
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp),
                    shape = RoundedCornerShape(16.dp),
                ) {
                    if (isLoading) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(20.dp),
                            color = Color.White,
                            strokeWidth = 2.dp,
                        )
                    } else {
                        Text(s.saveAllSettingsBtn, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    }
                }

                Spacer(Modifier.height(10.dp))
                OutlinedButton(
                    enabled = !isCheckingUpdate,
                    onClick = onCheckUpdates,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                ) {
                    Text(
                        text = if (isCheckingUpdate) s.checkingUpdatesBtn else s.checkUpdatesBtn(BuildConfig.VERSION_NAME),
                        fontWeight = FontWeight.Medium,
                    )
                }
            }
        }

        if (profile.userId.isNotBlank()) {
            Text(
                text = s.cloudSyncFooter(profile.userId.take(10)),
                fontSize = 11.sp,
                color = MutedBrown,
                modifier = Modifier.padding(horizontal = 4.dp),
            )
        }

        Spacer(Modifier.height(16.dp))
    }
}

@Composable
private fun IconsAndGachaTab(
    profile: LocalProfile,
    gachaSeason: GachaSeason,
    gachaState: GachaUserState,
    isDrawingGacha: Boolean,
    infoMessage: String?,
    errorMessage: String?,
    onDrawGacha: () -> Unit,
    onPickCustomPhoto: () -> Unit,
    onInspectPet: (PetInspectTarget) -> Unit,
    onGiftSnackClick: (FoodItem) -> Unit = {},
) {
    val s = LocalStrings.current
    val numFmt = remember { NumberFormat.getNumberInstance(Locale.US) }
    var lockedHint by remember { mutableStateOf<String?>(null) }

    val effectiveStepsPerDraw = gachaState.effectiveStepsPerDraw(gachaSeason.stepsPerDraw)
    val tickets = gachaState.availableTickets(gachaSeason.stepsPerDraw)
    val stepsIntoNext = gachaState.stepsIntoCurrentTicket(gachaSeason.stepsPerDraw)
    val progress = (stepsIntoNext.toFloat() / effectiveStepsPerDraw.toFloat()).coerceIn(0f, 1f)
    val seasonUnlockedCount = gachaSeason.skins.count { it.id in gachaState.unlockedSkinIds }

    val allUnlockedSkins = remember(gachaSeason, gachaState) {
        val currentMap = gachaSeason.skins.associateBy { it.id }
        val merged = linkedMapOf<String, GachaSkin>()
        gachaSeason.skins.filter { it.id in gachaState.unlockedSkinIds }.forEach { merged[it.id] = it }
        gachaState.unlockedSkinsMeta.values.forEach { sk ->
            if (sk.id in gachaState.unlockedSkinIds && sk.id !in merged) {
                merged[sk.id] = currentMap[sk.id] ?: sk
            }
        }
        merged.values.toList()
    }
    val pastSeasons = remember(gachaState, gachaSeason) {
        gachaState.unlockedSkinsMeta.values
            .filter { it.id in gachaState.unlockedSkinIds && it.seasonId != gachaSeason.seasonId }
            .groupBy { it.seasonId }
            .toSortedMap(compareByDescending { it })
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        // Monthly Gacha Banner Card
        Card(
            shape = RoundedCornerShape(22.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(
                        Brush.verticalGradient(
                            colors = listOf(Color(0xFFFFF3EC), Color.White),
                        ),
                    )
                    .padding(16.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "${gachaSeason.themeIcon} ${gachaSeason.seasonId} ${gachaSeason.localizedTitle(s.language)}",
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 17.sp,
                            color = EspressoText,
                        )
                        Text(
                            text = s.gachaBannerSubtitle(effectiveStepsPerDraw),
                            fontSize = 12.sp,
                            color = MutedBrown,
                        )
                    }
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .background(if (tickets > 0) SunnyGold else Color(0xFFEAE0D6))
                            .padding(horizontal = 10.dp, vertical = 5.dp),
                    ) {
                        Text(
                            text = s.gachaTicketsLeft(tickets),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = EspressoText,
                            maxLines = 1,
                            softWrap = false,
                        )
                    }
                }

                Spacer(Modifier.height(10.dp))
                LinearProgressIndicator(
                    progress = { progress },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(10.dp)
                        .clip(RoundedCornerShape(6.dp)),
                    color = MintSecondary,
                    trackColor = Color(0xFFF0E6DD),
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    text = s.gachaStepProgress(numFmt.format(stepsIntoNext), numFmt.format(effectiveStepsPerDraw)),
                    fontSize = 11.sp,
                    color = MutedBrown,
                )

                Spacer(Modifier.height(6.dp))
                val pityReady = gachaState.starDust >= gachaSeason.pityThreshold &&
                    seasonUnlockedCount < gachaSeason.skins.size
                Text(
                    text = if (pityReady) {
                        s.gachaPityReady
                    } else {
                        s.gachaPityLabel(gachaState.starDust, gachaSeason.pityThreshold)
                    },
                    fontSize = 11.sp,
                    fontWeight = if (pityReady) FontWeight.Bold else FontWeight.Medium,
                    color = if (pityReady) CoralPrimary else LavenderAccent,
                )

                Spacer(Modifier.height(12.dp))
                Button(
                    enabled = tickets > 0 && !isDrawingGacha,
                    onClick = onDrawGacha,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp),
                    shape = RoundedCornerShape(16.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = CoralPrimary),
                ) {
                    if (isDrawingGacha) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(20.dp),
                            color = Color.White,
                            strokeWidth = 2.dp,
                        )
                    } else {
                        Icon(Icons.Default.CardGiftcard, contentDescription = null)
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = if (tickets > 0) s.gachaDrawBtn else s.gachaNoTicketsBtn(effectiveStepsPerDraw),
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }
            }
        }

        if (!infoMessage.isNullOrBlank()) {
            Text(infoMessage, color = Color(0xFF1F8A68), fontSize = 13.sp, fontWeight = FontWeight.Bold)
        }
        if (!lockedHint.isNullOrBlank()) {
            Text(lockedHint!!, color = CoralPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
        }
        if (!errorMessage.isNullOrBlank()) {
            Text(errorMessage, color = MaterialTheme.colorScheme.error, fontSize = 13.sp)
        }

        // 1. Current Season Gacha Collection (vertical collapsible group, expanded by default)
        CollapsibleIconGroupCard(
            title = s.seasonIconsTitle(
                "${gachaSeason.themeIcon} ${gachaSeason.seasonId} ${gachaSeason.localizedTitle(s.language)}",
                seasonUnlockedCount,
                gachaSeason.skins.size,
            ),
            initiallyExpanded = true,
        ) {
            gachaSeason.skins.chunked(4).forEach { rowSkins ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    rowSkins.forEach { skin ->
                        val unlocked = skin.id in gachaState.unlockedSkinIds
                        val equipped = profile.avatarType == "preset" && profile.avatarId == skin.id
                        val rarityColor = rarityColorFor(skin.rarity)
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(14.dp))
                                .background(
                                    brush = when {
                                        equipped -> Brush.verticalGradient(listOf(SoftPeachSurface, Color(0xFFFFEFE6)))
                                        unlocked -> rarityCardBgBrush(skin.rarity)
                                        else -> Brush.verticalGradient(listOf(Color(0xFFF3EFEA), Color(0xFFF3EFEA)))
                                    },
                                )
                                .border(
                                    width = when {
                                        equipped -> 2.dp
                                        unlocked && skin.rarity == SkinRarity.LEGEND -> 2.dp
                                        unlocked && skin.rarity == SkinRarity.EPIC -> 1.5.dp
                                        else -> 1.dp
                                    },
                                    color = when {
                                        equipped -> CoralPrimary
                                        unlocked -> rarityColor.copy(alpha = 0.85f)
                                        else -> Color(0xFFE3DAD2)
                                    },
                                    shape = RoundedCornerShape(14.dp),
                                )
                                .clickable {
                                    if (unlocked) {
                                        lockedHint = null
                                        onInspectPet(
                                            PetInspectTarget(
                                                skinId = skin.id,
                                                displayName = skin.localizedName(s.language),
                                                rarity = skin.rarity,
                                                frame1Url = skin.frame1Url,
                                                frame2Url = skin.frame2Url,
                                            ),
                                        )
                                    } else {
                                        lockedHint = s.lockedSkinHint
                                    }
                                }
                                .padding(vertical = 6.dp, horizontal = 2.dp),
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                RunningSticker(
                                    avatarType = "preset",
                                    avatarId = skin.id,
                                    avatarBase64 = null,
                                    avatarFrame1Url = skin.frame1Url,
                                    avatarFrame2Url = skin.frame2Url,
                                    size = 48.dp,
                                    animate = equipped,
                                    silhouette = !unlocked,
                                    rarity = skin.rarity,
                                )
                                if (!unlocked) {
                                    Box(
                                        modifier = Modifier
                                            .align(Alignment.BottomEnd)
                                            .size(18.dp)
                                            .clip(CircleShape)
                                            .background(Color(0xFF8C7D72)),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        Icon(
                                            imageVector = Icons.Default.Lock,
                                            contentDescription = null,
                                            tint = Color.White,
                                            modifier = Modifier.size(11.dp),
                                        )
                                    }
                                }
                            }
                            Text(
                                text = if (unlocked) skin.localizedName(s.language) else s.lockedLabel,
                                fontSize = 10.sp,
                                lineHeight = 12.sp,
                                fontWeight = if (equipped || (unlocked && skin.rarity != SkinRarity.COMMON)) FontWeight.Bold else FontWeight.Medium,
                                color = if (unlocked) rarityTextColorFor(skin.rarity) else MutedBrown,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                                textAlign = TextAlign.Center,
                            )
                            if (unlocked) {
                                val h = PetCareEngine.stateFor(skin.id, gachaState.petHearts).effectiveHearts()
                                Row(
                                    horizontalArrangement = Arrangement.spacedBy(3.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    if (skin.rarity.stars.isNotEmpty()) {
                                        Text(
                                            text = skin.rarity.stars,
                                            fontSize = 9.sp,
                                            color = rarityTextColorFor(skin.rarity),
                                            fontWeight = FontWeight.ExtraBold,
                                            maxLines = 1,
                                            softWrap = false,
                                        )
                                    }
                                    Text(
                                        text = "♥${String.format(Locale.US, "%.1f", h)}",
                                        fontSize = 9.sp,
                                        color = CoralPrimary,
                                        fontWeight = FontWeight.Bold,
                                        maxLines = 1,
                                        softWrap = false,
                                    )
                                }
                            }
                        }
                    }
                    repeat(4 - rowSkins.size) { Spacer(Modifier.weight(1f)) }
                }
                Spacer(Modifier.height(8.dp))
            }
        }

        // 2. Unlocked Gacha Skins (vertical collapsible group)
        UnlockedSkinsCard(
            title = s.iconGroupUnlocked(allUnlockedSkins.size),
            skins = allUnlockedSkins,
            emptyText = s.noUnlockedSkinsYet,
            profile = profile,
            gachaState = gachaState,
            initiallyExpanded = true,
            onInspectPet = onInspectPet,
        )

        // 3. Snacks Bag (collapsible card right next to pets!)
        val totalSnacks = gachaState.foodInventory.values.sum()
        CollapsibleIconGroupCard(
            title = s.foodBagTitle(totalSnacks),
            initiallyExpanded = totalSnacks > 0,
        ) {
            val ownedFoods = FoodCatalog.all.mapNotNull { item ->
                val cnt = gachaState.foodInventory[item.id] ?: 0
                if (cnt > 0) item to cnt else null
            }
            if (ownedFoods.isEmpty()) {
                Text(
                    text = s.foodBagEmptyHint,
                    fontSize = 12.sp,
                    color = MutedBrown,
                )
            } else {
                Text(
                    text = s.foodBagTapToGiftHint,
                    fontSize = 11.sp,
                    color = MutedBrown,
                )
                Spacer(Modifier.height(6.dp))
                ownedFoods.chunked(4).forEach { rowFoods ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        rowFoods.forEach { (food, cnt) ->
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(rarityCardBgBrush(food.rarity))
                                    .border(1.dp, rarityColorFor(food.rarity), RoundedCornerShape(14.dp))
                                    .clickable { onGiftSnackClick(food) }
                                    .padding(vertical = 8.dp, horizontal = 4.dp),
                            ) {
                                Text(text = food.emoji, fontSize = 22.sp)
                                Text(
                                    text = food.localizedName(s.language),
                                    fontSize = 10.sp,
                                    lineHeight = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = rarityTextColorFor(food.rarity),
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis,
                                    textAlign = TextAlign.Center,
                                )
                                Text(
                                    text = "×$cnt · +${String.format(Locale.US, "%.1f", food.heartGain)}♥",
                                    fontSize = 9.sp,
                                    color = CoralPrimary,
                                    fontWeight = FontWeight.Bold,
                                )
                            }
                        }
                        repeat(4 - rowFoods.size) { Spacer(Modifier.weight(1f)) }
                    }
                    Spacer(Modifier.height(8.dp))
                }
            }
        }

        // 4. Starter / Basic Icons (Always Unlocked) + Custom Photo
        CollapsibleIconGroupCard(
            title = s.starterIconsTitle,
            initiallyExpanded = true,
        ) {
            PresetAvatars.all.chunked(4).forEach { rowItems ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    rowItems.forEach { preset ->
                        val selected = profile.avatarType == "preset" && profile.avatarId == preset.id
                        val label = s.presetLabels[preset.id] ?: preset.label
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(14.dp))
                                .background(if (selected) SoftPeachSurface else Color(0xFFFAF6F2))
                                .border(
                                    width = if (selected) 2.dp else 1.dp,
                                    color = if (selected) CoralPrimary else Color(0xFFEBE2D9),
                                    shape = RoundedCornerShape(14.dp),
                                )
                                .clickable {
                                    lockedHint = null
                                    onInspectPet(
                                        PetInspectTarget(
                                            skinId = preset.id,
                                            displayName = label,
                                            rarity = SkinRarity.COMMON,
                                            frame1Url = null,
                                            frame2Url = null,
                                        ),
                                    )
                                }
                                .padding(vertical = 6.dp),
                        ) {
                            RunningSticker(
                                avatarType = "preset",
                                avatarId = preset.id,
                                avatarBase64 = null,
                                size = 44.dp,
                                animate = selected,
                            )
                            Text(
                                text = label,
                                fontSize = 11.sp,
                                lineHeight = 13.sp,
                                color = EspressoText,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                                textAlign = TextAlign.Center,
                            )
                            val h = PetCareEngine.stateFor(preset.id, gachaState.petHearts).effectiveHearts()
                            Text(
                                text = "♥${String.format(Locale.US, "%.1f", h)}",
                                fontSize = 9.sp,
                                color = CoralPrimary,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                }
                Spacer(Modifier.height(6.dp))
            }

            Spacer(Modifier.height(6.dp))
            OutlinedButton(
                onClick = onPickCustomPhoto,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
            ) {
                Icon(Icons.Default.PhotoLibrary, contentDescription = null)
                Spacer(Modifier.width(8.dp))
                Text(s.profilePickPhotoBtn)
            }
        }

        // 4. Past Seasons & Exclusive Pets (each in its own collapsible card)
        pastSeasons.forEach { (pastId, skins) ->
            val isExclusive = pastId.equals("exclusive", ignoreCase = true)
            val groupTitle = if (isExclusive) {
                val label = if (s.language == com.stepparty.app.ui.theme.AppLanguage.ZH) "限定專屬" else "Exclusive"
                "✨ $label (${skins.size})"
            } else {
                "🎁 $pastId (${skins.size})"
            }
            UnlockedSkinsCard(
                title = groupTitle,
                skins = skins,
                emptyText = s.noUnlockedSkinsYet,
                profile = profile,
                gachaState = gachaState,
                initiallyExpanded = isExclusive,
                onInspectPet = onInspectPet,
            )
        }

        Spacer(Modifier.height(16.dp))
    }
}

@Composable
private fun CollapsibleIconGroupCard(
    title: String,
    initiallyExpanded: Boolean = true,
    content: @Composable () -> Unit,
) {
    var expanded by remember { mutableStateOf(initiallyExpanded) }
    Card(
        shape = RoundedCornerShape(22.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { expanded = !expanded },
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = title,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 15.sp,
                    color = EspressoText,
                    modifier = Modifier.weight(1f),
                )
                Icon(
                    imageVector = if (expanded) Icons.Default.ExpandLess else Icons.Default.ExpandMore,
                    contentDescription = null,
                    tint = MutedBrown,
                )
            }
            if (expanded) {
                Spacer(Modifier.height(10.dp))
                content()
            }
        }
    }
}

@Composable
private fun UnlockedSkinsCard(
    title: String,
    skins: List<GachaSkin>,
    emptyText: String,
    profile: LocalProfile,
    gachaState: GachaUserState,
    initiallyExpanded: Boolean = true,
    onInspectPet: (PetInspectTarget) -> Unit,
) {
    val s = LocalStrings.current
    CollapsibleIconGroupCard(
        title = title,
        initiallyExpanded = initiallyExpanded,
    ) {
            if (skins.isEmpty()) {
                Text(emptyText, fontSize = 13.sp, color = MutedBrown)
            } else {
                skins.chunked(4).forEach { rowSkins ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        rowSkins.forEach { skin ->
                            val equipped = profile.avatarType == "preset" && profile.avatarId == skin.id
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(
                                        brush = if (equipped) {
                                            Brush.verticalGradient(listOf(SoftPeachSurface, Color(0xFFFFEFE6)))
                                        } else {
                                            rarityCardBgBrush(skin.rarity)
                                        },
                                    )
                                    .border(
                                        width = if (equipped || skin.rarity == SkinRarity.LEGEND) 2.dp else 1.5.dp,
                                        color = if (equipped) CoralPrimary else rarityColorFor(skin.rarity),
                                        shape = RoundedCornerShape(14.dp),
                                    )
                                    .clickable {
                                        onInspectPet(
                                            PetInspectTarget(
                                                skinId = skin.id,
                                                displayName = skin.localizedName(s.language),
                                                rarity = skin.rarity,
                                                frame1Url = skin.frame1Url,
                                                frame2Url = skin.frame2Url,
                                            ),
                                        )
                                    }
                                    .padding(vertical = 6.dp, horizontal = 2.dp),
                            ) {
                                RunningSticker(
                                    avatarType = "preset",
                                    avatarId = skin.id,
                                    avatarBase64 = null,
                                    avatarFrame1Url = skin.frame1Url,
                                    avatarFrame2Url = skin.frame2Url,
                                    size = 48.dp,
                                    animate = equipped,
                                    rarity = skin.rarity,
                                )
                                Text(
                                    text = skin.localizedName(s.language),
                                    fontSize = 10.sp,
                                    lineHeight = 12.sp,
                                    fontWeight = if (equipped || skin.rarity != SkinRarity.COMMON) FontWeight.Bold else FontWeight.Medium,
                                    color = rarityTextColorFor(skin.rarity),
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis,
                                    textAlign = TextAlign.Center,
                                )
                                val h = PetCareEngine.stateFor(skin.id, gachaState.petHearts).effectiveHearts()
                                Row(
                                    horizontalArrangement = Arrangement.spacedBy(3.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    if (skin.rarity.stars.isNotEmpty()) {
                                        Text(
                                            text = skin.rarity.stars,
                                            fontSize = 9.sp,
                                            color = rarityTextColorFor(skin.rarity),
                                            fontWeight = FontWeight.ExtraBold,
                                            maxLines = 1,
                                            softWrap = false,
                                        )
                                    }
                                    Text(
                                        text = "♥${String.format(Locale.US, "%.1f", h)}",
                                        fontSize = 9.sp,
                                        color = CoralPrimary,
                                        fontWeight = FontWeight.Bold,
                                        maxLines = 1,
                                        softWrap = false,
                                    )
                                }
                            }
                        }
                        repeat(4 - rowSkins.size) { Spacer(Modifier.weight(1f)) }
                    }
                    Spacer(Modifier.height(8.dp))
                }
            }
        }
    }

@Composable
private fun GachaRevealDialog(
    roll: GachaRollResult,
    onDismiss: () -> Unit,
    onEquip: (GachaSkin) -> Unit,
) {
    val s = LocalStrings.current
    val rarityColor = rarityColorFor(roll.skin.rarity)
    val rarityTextColor = rarityTextColorFor(roll.skin.rarity)
    val rarityLabel = when (roll.skin.rarity) {
        SkinRarity.COMMON -> s.rarityCommon
        SkinRarity.RARE -> "★ ${s.rarityRare} ★"
        SkinRarity.EPIC -> "★★ ${s.rarityEpic} ★★"
        SkinRarity.LEGEND -> "★★★ ${s.rarityLegend} ★★★"
    }

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(26.dp),
            color = Color.White,
        ) {
            Column(
                modifier = Modifier
                    .background(rarityCardBgBrush(roll.skin.rarity))
                    .padding(22.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                RunningSticker(
                    avatarType = "preset",
                    avatarId = roll.skin.id,
                    avatarBase64 = null,
                    avatarFrame1Url = roll.skin.frame1Url,
                    avatarFrame2Url = roll.skin.frame2Url,
                    size = 110.dp,
                    animate = true,
                    rarity = roll.skin.rarity,
                )
                Spacer(Modifier.height(10.dp))
                Text(
                    text = roll.skin.localizedName(s.language),
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.ExtraBold,
                    color = rarityTextColor,
                    textAlign = TextAlign.Center,
                )
                Spacer(Modifier.height(6.dp))
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(12.dp))
                        .background(rarityColor.copy(alpha = 0.22f))
                        .border(1.dp, rarityColor.copy(alpha = 0.6f), RoundedCornerShape(12.dp))
                        .padding(horizontal = 12.dp, vertical = 4.dp),
                ) {
                    Text(
                        text = rarityLabel,
                        color = rarityTextColor,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 12.sp,
                    )
                }
                Spacer(Modifier.height(4.dp))
                Text(
                    text = if (roll.isNew) s.gachaNewBadge else s.gachaDupDustBadge,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (roll.isNew) CoralPrimary else LavenderAccent,
                )
                Spacer(Modifier.height(18.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    OutlinedButton(
                        onClick = onDismiss,
                        modifier = Modifier.weight(1f),
                    ) {
                        Text(s.gachaCloseBtn)
                    }
                    Button(
                        onClick = { onEquip(roll.skin) },
                        modifier = Modifier.weight(1f),
                    ) {
                        Text(s.gachaEquipNowBtn, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}

private fun rarityColorFor(rarity: SkinRarity): Color = when (rarity) {
    SkinRarity.COMMON -> Color(0xFFD8CCC2)
    SkinRarity.RARE -> Color(0xFF4FA3F7)
    SkinRarity.EPIC -> Color(0xFFA855F7)
    SkinRarity.LEGEND -> Color(0xFFF59E0B)
}

private fun rarityTextColorFor(rarity: SkinRarity): Color = when (rarity) {
    SkinRarity.COMMON -> EspressoText
    SkinRarity.RARE -> Color(0xFF1D5FA7)
    SkinRarity.EPIC -> Color(0xFF7B2CBF)
    SkinRarity.LEGEND -> Color(0xFFB45309)
}

private fun rarityCardBgBrush(rarity: SkinRarity): Brush = when (rarity) {
    SkinRarity.COMMON -> Brush.verticalGradient(listOf(Color(0xFFFAF6F2), Color(0xFFFAF6F2)))
    SkinRarity.RARE -> Brush.verticalGradient(listOf(Color(0xFFE6F3FF), Color(0xFFF6FBFF)))
    SkinRarity.EPIC -> Brush.verticalGradient(listOf(Color(0xFFF3E8FF), Color(0xFFFCF7FF)))
    SkinRarity.LEGEND -> Brush.verticalGradient(listOf(Color(0xFFFFF0B8), Color(0xFFFFFDF0)))
}
