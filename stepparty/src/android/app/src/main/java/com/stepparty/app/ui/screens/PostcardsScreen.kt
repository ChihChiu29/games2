package com.stepparty.app.ui.screens

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.os.Build
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material.icons.filled.Send
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.stepparty.app.data.BundledSkins
import com.stepparty.app.data.GachaSeason
import com.stepparty.app.data.GachaUserState
import com.stepparty.app.data.LocalProfile
import com.stepparty.app.data.Postcard
import com.stepparty.app.data.PostcardCatalog
import com.stepparty.app.data.RoomCurrentResponse
import com.stepparty.app.ui.components.PostcardCanvasView
import com.stepparty.app.ui.components.PostcardViewerDialog
import com.stepparty.app.ui.components.RunningSticker
import com.stepparty.app.ui.theme.CoralPrimary
import com.stepparty.app.ui.theme.CreamBackground
import com.stepparty.app.ui.theme.EspressoText
import com.stepparty.app.ui.theme.LocalStrings
import com.stepparty.app.ui.theme.MutedBrown
import com.stepparty.app.ui.theme.SoftPeachSurface
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream

@Composable
fun PostcardsScreen(
    profile: LocalProfile,
    roomCurrent: RoomCurrentResponse?,
    gachaSeason: GachaSeason,
    gachaState: GachaUserState,
    receivedPostcards: List<Postcard>,
    sentPostcards: List<Postcard>,
    isSending: Boolean,
    infoMessage: String?,
    errorMessage: String?,
    onSendPostcard: (
        toUserId: String,
        toDisplayName: String,
        messengerSkinId: String,
        premadeSceneId: String?,
        photoBase64: String?,
        message: String,
    ) -> Unit,
    onToggleShowoff: (Postcard) -> Unit,
) {
    val s = LocalStrings.current
    var showComposer by remember { mutableStateOf(false) }
    var viewingPostcard by remember { mutableStateOf<Postcard?>(null) }

    if (viewingPostcard != null) {
        val pc = viewingPostcard!!
        val canPin = pc.toUserId == profile.userId || pc.isSouvenir
        PostcardViewerDialog(
            postcard = pc,
            canToggleShowoff = canPin,
            isPinnedShowoff = pc.id in gachaState.showoffPostcardIds,
            onToggleShowoff = { onToggleShowoff(pc) },
            onDismiss = { viewingPostcard = null },
        )
    }

    if (showComposer) {
        SendPostcardDialog(
            profile = profile,
            roomCurrent = roomCurrent,
            gachaSeason = gachaSeason,
            gachaState = gachaState,
            isSending = isSending,
            onSend = { toUid, toName, messengerId, sceneId, photoB64, msg ->
                onSendPostcard(toUid, toName, messengerId, sceneId, photoB64, msg)
                showComposer = false
            },
            onDismiss = { showComposer = false },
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
        // Header + Send button
        Card(
            shape = RoundedCornerShape(22.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Brush.horizontalGradient(listOf(Color(0xFFFFF3EC), Color.White)))
                    .padding(16.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = s.postcardsTitle,
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.ExtraBold,
                    color = EspressoText,
                )
                Button(
                    onClick = { showComposer = true },
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = CoralPrimary),
                ) {
                    Icon(Icons.Default.Send, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(s.sendPostcardBtn, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                }
            }
        }

        if (!infoMessage.isNullOrBlank()) {
            Text(infoMessage, color = Color(0xFF1F8A68), fontSize = 13.sp, fontWeight = FontWeight.Bold)
        }
        if (!errorMessage.isNullOrBlank()) {
            Text(errorMessage, color = MaterialTheme.colorScheme.error, fontSize = 13.sp)
        }

        // Received & 5-Heart Souvenirs
        Card(
            shape = RoundedCornerShape(22.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(14.dp)) {
                Text(
                    text = s.postcardInboxTitle(receivedPostcards.size),
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 15.sp,
                    color = EspressoText,
                )
                Spacer(Modifier.height(10.dp))
                if (receivedPostcards.isEmpty()) {
                    Text(s.postcardEmptyInbox, fontSize = 13.sp, color = MutedBrown)
                } else {
                    receivedPostcards.forEach { pc ->
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(bottom = 12.dp)
                                .clickable { viewingPostcard = pc },
                        ) {
                            PostcardCanvasView(
                                postcard = pc,
                                modifier = Modifier.fillMaxWidth(),
                                animatePet = false,
                            )
                            if (pc.id in gachaState.showoffPostcardIds) {
                                Box(
                                    modifier = Modifier
                                        .align(Alignment.TopStart)
                                        .padding(14.dp)
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(CoralPrimary)
                                        .padding(horizontal = 7.dp, vertical = 2.dp),
                                ) {
                                    Text("📌", fontSize = 11.sp, color = Color.White)
                                }
                            }
                        }
                    }
                }
            }
        }

        // Sent Postcards
        if (sentPostcards.isNotEmpty()) {
            Card(
                shape = RoundedCornerShape(22.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Text(
                        text = s.postcardSentTitle(sentPostcards.size),
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 15.sp,
                        color = EspressoText,
                    )
                    Spacer(Modifier.height(8.dp))
                    sentPostcards.forEach { pc ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 4.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(Color(0xFFFAF6F2))
                                .clickable { viewingPostcard = pc }
                                .padding(10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            RunningSticker(
                                avatarType = "preset",
                                avatarId = pc.messengerSkinId,
                                avatarBase64 = null,
                                avatarFrame1Url = pc.messengerFrame1Url,
                                avatarFrame2Url = pc.messengerFrame2Url,
                                size = 34.dp,
                                animate = false,
                            )
                            Spacer(Modifier.width(8.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "→ ${pc.toDisplayName}",
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 13.sp,
                                    color = EspressoText,
                                )
                                if (pc.message.isNotBlank()) {
                                    Text(
                                        text = pc.message,
                                        fontSize = 11.sp,
                                        color = MutedBrown,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        Spacer(Modifier.height(16.dp))
    }
}

@Composable
private fun SendPostcardDialog(
    profile: LocalProfile,
    roomCurrent: RoomCurrentResponse?,
    gachaSeason: GachaSeason,
    gachaState: GachaUserState,
    isSending: Boolean,
    onSend: (
        toUserId: String,
        toDisplayName: String,
        messengerSkinId: String,
        premadeSceneId: String?,
        photoBase64: String?,
        message: String,
    ) -> Unit,
    onDismiss: () -> Unit,
) {
    val s = LocalStrings.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val recipients = remember(roomCurrent, profile.userId) {
        val all = roomCurrent?.players.orEmpty()
        val others = all.filter { it.userId != profile.userId }
        if (others.isNotEmpty()) others else all
    }
    var selectedRecipient by remember(recipients) { mutableStateOf(recipients.firstOrNull()) }

    val unusedMessengers = remember(profile, gachaState) {
        PostcardCatalog.unusedMessengerSkinIds(profile, gachaState)
    }
    var selectedMessenger by remember(unusedMessengers) { mutableStateOf(unusedMessengers.firstOrNull()) }
    var selectedSceneId by remember { mutableStateOf(PostcardCatalog.premadeScenes.first().id) }
    var photoBase64 by remember { mutableStateOf<String?>(null) }
    var message by remember { mutableStateOf("") }

    val photoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia(),
    ) { uri ->
        if (uri != null) {
            scope.launch {
                photoBase64 = compressPostcardPhoto(context, uri)
            }
        }
    }

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(26.dp),
            color = Color.White,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(
                    text = s.sendPostcardBtn,
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.ExtraBold,
                    color = EspressoText,
                )

                // 1. Recipient picker
                Text(s.postcardChooseRecipient, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = MutedBrown)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    recipients.forEach { p ->
                        FilterChip(
                            selected = selectedRecipient?.userId == p.userId,
                            onClick = { selectedRecipient = p },
                            label = { Text(p.displayName, fontSize = 12.sp) },
                        )
                    }
                }

                // 2. Scene or Album Photo
                Text(s.postcardChooseSceneOrPhoto, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = MutedBrown)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    FilterChip(
                        selected = photoBase64 != null,
                        onClick = {
                            photoPicker.launch(
                                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly),
                            )
                        },
                        leadingIcon = { Icon(Icons.Default.PhotoLibrary, contentDescription = null, modifier = Modifier.size(15.dp)) },
                        label = { Text(s.postcardPickPhotoBtn, fontSize = 12.sp) },
                    )
                    PostcardCatalog.premadeScenes.forEach { sc ->
                        FilterChip(
                            selected = photoBase64 == null && selectedSceneId == sc.id,
                            onClick = {
                                photoBase64 = null
                                selectedSceneId = sc.id
                            },
                            label = { Text("${sc.emoji} ${sc.localizedTitle(s.language)}", fontSize = 12.sp) },
                        )
                    }
                }

                // 3. Unused Pet Messenger picker
                Text(s.postcardChooseMessenger, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = MutedBrown)
                if (unusedMessengers.isEmpty()) {
                    Text(s.postcardNoMessengerHint, fontSize = 12.sp, color = CoralPrimary)
                } else {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        unusedMessengers.forEach { sid ->
                            val isSel = selectedMessenger == sid
                            val meta = gachaSeason.skins.firstOrNull { it.id == sid }
                                ?: gachaState.unlockedSkinsMeta[sid]
                                ?: BundledSkins.byId(sid)
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(if (isSel) SoftPeachSurface else Color(0xFFFAF6F2))
                                    .border(
                                        width = if (isSel) 2.dp else 1.dp,
                                        color = if (isSel) CoralPrimary else Color(0xFFE3DAD2),
                                        shape = RoundedCornerShape(12.dp),
                                    )
                                    .clickable { selectedMessenger = sid }
                                    .padding(4.dp),
                            ) {
                                RunningSticker(
                                    avatarType = "preset",
                                    avatarId = sid,
                                    avatarBase64 = null,
                                    avatarFrame1Url = meta?.frame1Url,
                                    avatarFrame2Url = meta?.frame2Url,
                                    size = 42.dp,
                                    animate = isSel,
                                )
                            }
                        }
                    }
                }

                // 4. Short note
                OutlinedTextField(
                    value = message,
                    onValueChange = { if (it.length <= 80) message = it },
                    label = { Text(s.postcardMessageLabel) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )

                // Live Preview
                if (selectedMessenger != null) {
                    val mId = selectedMessenger!!
                    val meta = gachaSeason.skins.firstOrNull { it.id == mId }
                        ?: gachaState.unlockedSkinsMeta[mId]
                        ?: BundledSkins.byId(mId)
                    PostcardCanvasView(
                        postcard = Postcard(
                            id = "preview",
                            fromUserId = profile.userId,
                            fromDisplayName = profile.displayName.ifBlank { "Me" },
                            toUserId = selectedRecipient?.userId ?: "",
                            toDisplayName = selectedRecipient?.displayName ?: "",
                            messengerSkinId = mId,
                            messengerFrame1Url = meta?.frame1Url,
                            messengerFrame2Url = meta?.frame2Url,
                            frameThemeId = PostcardCatalog.frameThemeForSeason(gachaSeason),
                            premadeSceneId = if (photoBase64 == null) selectedSceneId else null,
                            photoBase64 = photoBase64,
                            message = message,
                        ),
                        modifier = Modifier.fillMaxWidth(),
                        animatePet = false,
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    OutlinedButton(
                        onClick = onDismiss,
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(14.dp),
                    ) {
                        Text(s.cancelBtn)
                    }
                    Button(
                        enabled = !isSending && selectedRecipient != null && selectedMessenger != null,
                        onClick = {
                            val r = selectedRecipient ?: return@Button
                            val m = selectedMessenger ?: return@Button
                            onSend(r.userId, r.displayName, m, selectedSceneId, photoBase64, message)
                        },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = CoralPrimary),
                    ) {
                        if (isSending) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp)
                        } else {
                            Text(s.postcardSendNowBtn, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}

/**
 * Downsamples (via inSampleSize) & compresses a picked album photo to a compact 480x320 WebP Base64
 * (~25-40 KB) with EXIF rotation, recycling intermediate bitmaps to prevent OOM on 12-50MP photos.
 */
private suspend fun compressPostcardPhoto(context: Context, uri: Uri): String? = withContext(Dispatchers.IO) {
    runCatching {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return@withContext null

        var sample = 1
        while (bounds.outWidth / (sample * 2) >= 480 && bounds.outHeight / (sample * 2) >= 320) {
            sample *= 2
        }
        val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sample }
        val raw = context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, decodeOpts) }
            ?: return@withContext null

        val orientation = context.contentResolver.openInputStream(uri)?.use { stream ->
            ExifInterface(stream).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
        } ?: ExifInterface.ORIENTATION_NORMAL
        val matrix = Matrix()
        when (orientation) {
            ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
            ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
            ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
        }
        val rotated = if (!matrix.isIdentity) {
            Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, matrix, true).also {
                if (it !== raw) raw.recycle()
            }
        } else {
            raw
        }
        val scale = minOf(480f / rotated.width, 320f / rotated.height, 1f)
        val tw = (rotated.width * scale).toInt().coerceAtLeast(1)
        val th = (rotated.height * scale).toInt().coerceAtLeast(1)
        val resized = if (tw != rotated.width || th != rotated.height) {
            Bitmap.createScaledBitmap(rotated, tw, th, true).also {
                if (it !== rotated) rotated.recycle()
            }
        } else {
            rotated
        }
        val baos = ByteArrayOutputStream()
        val fmt = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Bitmap.CompressFormat.WEBP_LOSSY
        } else {
            @Suppress("DEPRECATION")
            Bitmap.CompressFormat.WEBP
        }
        resized.compress(fmt, 76, baos)
        resized.recycle()
        Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
    }.getOrNull()
}
