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
import androidx.compose.runtime.getValue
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
import com.stepparty.app.steps.StepSourceStatus
import com.stepparty.app.ui.components.RunningSticker
import com.stepparty.app.ui.components.SquareCropDialog
import com.stepparty.app.ui.theme.CoralPrimary
import com.stepparty.app.ui.theme.CreamBackground
import com.stepparty.app.ui.theme.EspressoText
import com.stepparty.app.ui.theme.LanguageToggleChip
import com.stepparty.app.ui.theme.LocalStrings
import com.stepparty.app.ui.theme.MutedBrown
import com.stepparty.app.ui.theme.SoftPeachSurface

@Composable
fun ProfileScreen(
    profile: LocalProfile,
    stepSourceStatus: StepSourceStatus,
    isLoading: Boolean,
    infoMessage: String?,
    errorMessage: String?,
    onToggleLanguage: () -> Unit,
    onSave: (
        displayName: String,
        avatarType: String,
        avatarId: String,
        avatarBase64: String?,
        customMessages: List<String>,
        roomId: String,
    ) -> Unit,
    onRequestHealthConnect: () -> Unit,
) {
    val s = LocalStrings.current
    var displayName by remember(profile.displayName) { mutableStateOf(profile.displayName) }
    var avatarType by remember(profile.avatarType) { mutableStateOf(profile.avatarType) }
    var avatarId by remember(profile.avatarId) { mutableStateOf(profile.avatarId.ifBlank { "shiba" }) }
    var avatarBase64 by remember(profile.avatarBase64) { mutableStateOf(profile.avatarBase64) }
    var pendingCropUri by remember { mutableStateOf<Uri?>(null) }
    val customMessages = remember(profile.customMessages) {
        mutableStateListOf<String>().apply {
            for (i in 0 until 5) add(profile.customMessages.getOrElse(i) { "" })
        }
    }
    var roomId by remember(profile.roomId) { mutableStateOf(profile.roomId) }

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
                avatarType = "custom"
                pendingCropUri = null
            },
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(CreamBackground)
            .verticalScroll(rememberScrollState())
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        // Profile & Avatar Card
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
                    RunningSticker(
                        avatarType = avatarType,
                        avatarId = avatarId,
                        avatarBase64 = avatarBase64,
                        size = 64.dp,
                        animate = true,
                    )
                    Spacer(Modifier.width(12.dp))
                    OutlinedTextField(
                        value = displayName,
                        onValueChange = { if (it.length <= 32) displayName = it },
                        label = { Text(s.nicknameLabel) },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                }

                Spacer(Modifier.height(12.dp))
                PresetAvatars.all.chunked(4).forEach { rowItems ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        rowItems.forEach { preset ->
                            val selected = avatarType == "preset" && avatarId == preset.id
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
                                        avatarType = "preset"
                                        avatarId = preset.id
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
                                Text(s.presetLabels[preset.id] ?: preset.label, fontSize = 11.sp, color = EspressoText)
                            }
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                }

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
                    Text(s.profilePickPhotoBtn)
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
                            avatarType,
                            avatarId,
                            if (avatarType == "custom") avatarBase64 else null,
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
