package com.stepparty.app.ui.screens

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stepparty.app.data.LocalProfile
import com.stepparty.app.data.PresetAvatars
import com.stepparty.app.ui.components.RunningSticker
import com.stepparty.app.ui.components.SquareCropDialog
import com.stepparty.app.ui.theme.ChineseStrings
import com.stepparty.app.ui.theme.CoralPrimary
import com.stepparty.app.ui.theme.CreamBackground
import com.stepparty.app.ui.theme.EnglishStrings
import com.stepparty.app.ui.theme.EspressoText
import com.stepparty.app.ui.theme.LanguageToggleChip
import com.stepparty.app.ui.theme.LocalStrings
import com.stepparty.app.ui.theme.SoftPeachSurface
import kotlin.random.Random

@Composable
fun SetupScreen(
    initialProfile: LocalProfile,
    firebaseConfigured: Boolean,
    isLoading: Boolean,
    errorMessage: String?,
    onToggleLanguage: () -> Unit,
    onComplete: (
        displayName: String,
        avatarType: String,
        avatarId: String,
        avatarBase64: String?,
        customMessages: List<String>,
        roomId: String,
    ) -> Unit,
) {
    val s = LocalStrings.current
    var step by remember { mutableIntStateOf(1) }
    var displayName by remember { mutableStateOf(initialProfile.displayName) }
    var selectedAvatarType by remember { mutableStateOf(initialProfile.avatarType.ifBlank { "preset" }) }
    var selectedPresetId by remember { mutableStateOf(initialProfile.avatarId.ifBlank { "shiba" }) }
    var avatarBase64 by remember { mutableStateOf(initialProfile.avatarBase64) }
    var pendingCropUri by remember { mutableStateOf<Uri?>(null) }
    val customMessages = remember {
        mutableStateListOf(
            s.defaultMsg1,
            s.defaultMsg2,
            "",
            "",
            "",
        )
    }
    LaunchedEffect(s.language) {
        if (customMessages[0] == EnglishStrings.defaultMsg1 || customMessages[0] == ChineseStrings.defaultMsg1) {
            customMessages[0] = s.defaultMsg1
        }
        if (customMessages[1] == EnglishStrings.defaultMsg2 || customMessages[1] == ChineseStrings.defaultMsg2) {
            customMessages[1] = s.defaultMsg2
        }
    }
    var roomId by remember { mutableStateOf(initialProfile.roomId) }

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
                avatarBase64 = b64
                selectedAvatarType = "custom"
                pendingCropUri = null
            },
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(CreamBackground)
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Spacer(Modifier.height(12.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                text = s.appTitle,
                style = MaterialTheme.typography.headlineMedium,
                fontWeight = FontWeight.ExtraBold,
                color = EspressoText,
            )
            LanguageToggleChip(onToggle = onToggleLanguage)
        }
        Spacer(Modifier.height(4.dp))
        Text(
            text = if (step == 1) s.setupStep1Subtitle else s.setupStep2Subtitle,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(18.dp))

        if (step == 1) {
            Card(
                shape = RoundedCornerShape(24.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(18.dp)) {
                    // Live preview
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        RunningSticker(
                            avatarType = selectedAvatarType,
                            avatarId = selectedPresetId,
                            avatarBase64 = avatarBase64,
                            size = 72.dp,
                            animate = true,
                        )
                        Spacer(Modifier.width(14.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            OutlinedTextField(
                                value = displayName,
                                onValueChange = { if (it.length <= 32) displayName = it },
                                label = { Text(s.nicknameLabel) },
                                placeholder = { Text(s.nicknamePlaceholder) },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }

                    Spacer(Modifier.height(16.dp))
                    Text(
                        text = s.chooseStickerTitle,
                        fontWeight = FontWeight.Bold,
                        fontSize = 14.sp,
                        color = EspressoText,
                    )
                    Spacer(Modifier.height(10.dp))

                    // 2 rows x 4 columns of cute animated sticker presets
                    PresetAvatars.all.chunked(4).forEach { rowItems ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            rowItems.forEach { preset ->
                                val selected = selectedAvatarType == "preset" && selectedPresetId == preset.id
                                Column(
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(16.dp))
                                        .background(if (selected) SoftPeachSurface else Color(0xFFFAF6F2))
                                        .border(
                                            width = if (selected) 2.dp else 1.dp,
                                            color = if (selected) CoralPrimary else Color(0xFFEBE2D9),
                                            shape = RoundedCornerShape(16.dp),
                                        )
                                        .clickable {
                                            selectedAvatarType = "preset"
                                            selectedPresetId = preset.id
                                        }
                                        .padding(vertical = 8.dp),
                                ) {
                                    RunningSticker(
                                        avatarType = "preset",
                                        avatarId = preset.id,
                                        avatarBase64 = null,
                                        size = 48.dp,
                                        animate = selected,
                                    )
                                    Text(
                                        text = s.presetLabels[preset.id] ?: preset.label,
                                        fontSize = 11.sp,
                                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
                                        color = EspressoText,
                                    )
                                }
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                    }

                    Spacer(Modifier.height(6.dp))
                    OutlinedButton(
                        onClick = {
                            photoPicker.launch(
                                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly),
                            )
                        },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                    ) {
                        Icon(Icons.Default.PhotoLibrary, contentDescription = null)
                        Spacer(Modifier.width(8.dp))
                        Text(if (avatarBase64 != null && selectedAvatarType == "custom") s.repickPhotoBtn else s.pickPhotoBtn)
                    }

                    Spacer(Modifier.height(16.dp))
                    Text(
                        text = s.customMsgsSetupTitle,
                        fontWeight = FontWeight.Bold,
                        fontSize = 14.sp,
                        color = EspressoText,
                    )
                    Spacer(Modifier.height(6.dp))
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

                    Spacer(Modifier.height(14.dp))
                    Button(
                        enabled = displayName.trim().isNotEmpty(),
                        onClick = { step = 2 },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp),
                        shape = RoundedCornerShape(16.dp),
                    ) {
                        Text(s.nextToRoomBtn, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
        } else {
            Card(
                shape = RoundedCornerShape(24.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(18.dp)) {
                    Text(
                        text = s.joinOrCreateRoomTitle,
                        fontWeight = FontWeight.Bold,
                        fontSize = 16.sp,
                        color = EspressoText,
                    )
                    Text(
                        text = s.joinOrCreateRoomDesc,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(14.dp))

                    OutlinedTextField(
                        value = roomId,
                        onValueChange = { if (it.length <= 32) roomId = it.uppercase() },
                        label = { Text(s.roomIdLabel) },
                        placeholder = { Text(s.roomIdPlaceholder) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Spacer(Modifier.height(8.dp))
                    OutlinedButton(
                        onClick = {
                            val chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
                            roomId = (1..6).map { chars[Random.nextInt(chars.length)] }.joinToString("")
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(s.randomRoomBtn)
                    }

                    if (!firebaseConfigured) {
                        Spacer(Modifier.height(10.dp))
                        Text(
                            text = s.firebaseNotConfiguredWarn,
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }

                    if (!errorMessage.isNullOrBlank()) {
                        Spacer(Modifier.height(10.dp))
                        Text(
                            text = errorMessage,
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }

                    Spacer(Modifier.height(18.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        OutlinedButton(
                            enabled = !isLoading,
                            onClick = { step = 1 },
                            modifier = Modifier.weight(1f),
                        ) {
                            Text(s.backBtn)
                        }
                        Button(
                            enabled = !isLoading && roomId.trim().isNotEmpty(),
                            onClick = {
                                onComplete(
                                    displayName,
                                    selectedAvatarType,
                                    selectedPresetId,
                                    if (selectedAvatarType == "custom") avatarBase64 else null,
                                    customMessages.toList(),
                                    roomId,
                                )
                            },
                            modifier = Modifier.weight(2f),
                        ) {
                            if (isLoading) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(20.dp),
                                    color = Color.White,
                                    strokeWidth = 2.dp,
                                )
                            } else {
                                Text(s.startPartyBtn, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
        }
        Spacer(Modifier.height(24.dp))
    }
}
