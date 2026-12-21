package com.stepparty.app.ui.screens

import android.net.Uri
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
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.stepparty.app.data.BulletinPost
import com.stepparty.app.data.BundledSkins
import com.stepparty.app.data.GachaSeason
import com.stepparty.app.data.GachaUserState
import com.stepparty.app.data.LocalProfile
import com.stepparty.app.data.Postcard
import com.stepparty.app.data.PostcardCatalog
import com.stepparty.app.data.PresetAvatars
import com.stepparty.app.ui.components.PostcardCanvasView
import com.stepparty.app.ui.components.PostcardCropDialog
import com.stepparty.app.ui.components.PostcardViewerDialog
import com.stepparty.app.ui.components.RunningSticker
import com.stepparty.app.ui.theme.CoralPrimary
import com.stepparty.app.ui.theme.CreamBackground
import com.stepparty.app.ui.theme.EspressoText
import com.stepparty.app.ui.theme.LocalStrings
import com.stepparty.app.ui.theme.MutedBrown
import com.stepparty.app.ui.theme.SoftPeachSurface
import kotlinx.coroutines.delay

@Composable
fun BulletinScreen(
    profile: LocalProfile,
    gachaSeason: GachaSeason,
    gachaState: GachaUserState,
    posts: List<BulletinPost>,
    existingPostcards: List<Postcard>,
    isPosting: Boolean,
    infoMessage: String?,
    errorMessage: String?,
    onCreatePost: (text: String, attachedPostcard: Postcard?, onSuccess: () -> Unit) -> Unit,
    onToggleLike: (BulletinPost) -> Unit,
    onDeletePost: (BulletinPost) -> Unit,
    onSavePostcard: (Postcard) -> Unit,
) {
    val s = LocalStrings.current
    var showComposer by remember { mutableStateOf(false) }
    var viewingPostcard by remember { mutableStateOf<Postcard?>(null) }
    var nowMs by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(30_000L)
            nowMs = System.currentTimeMillis()
        }
    }

    if (viewingPostcard != null) {
        val pc = viewingPostcard!!
        PostcardViewerDialog(
            postcard = pc,
            canToggleShowoff = false,
            isPinnedShowoff = false,
            onToggleShowoff = {},
            canDelete = false,
            onDelete = {},
            onSaveToGallery = { onSavePostcard(pc) },
            onDismiss = { viewingPostcard = null },
        )
    }

    if (showComposer) {
        CreateBulletinPostDialog(
            profile = profile,
            gachaSeason = gachaSeason,
            gachaState = gachaState,
            existingPostcards = existingPostcards,
            isPosting = isPosting,
            onPublish = { text, card ->
                onCreatePost(text, card) {
                    showComposer = false
                }
            },
            onDismiss = { if (!isPosting) showComposer = false },
        )
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(CreamBackground)
            .padding(horizontal = 14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item(key = "bulletin_header") {
            Spacer(Modifier.height(6.dp))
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
                        .padding(horizontal = 16.dp, vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(
                        text = s.bulletinTitle,
                        fontSize = 18.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = EspressoText,
                        modifier = Modifier.weight(1f),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Spacer(Modifier.width(8.dp))
                    Button(
                        enabled = !isPosting,
                        onClick = { showComposer = true },
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = CoralPrimary),
                    ) {
                        Icon(Icons.Default.Edit, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(5.dp))
                        Text(s.bulletinPostBtn, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    }
                }
            }
        }

        if (!infoMessage.isNullOrBlank()) {
            item(key = "bulletin_info") {
                Text(infoMessage, color = Color(0xFF1F8A68), fontSize = 13.sp, fontWeight = FontWeight.Bold)
            }
        }
        if (!errorMessage.isNullOrBlank()) {
            item(key = "bulletin_error") {
                Text(errorMessage, color = MaterialTheme.colorScheme.error, fontSize = 13.sp)
            }
        }

        if (posts.isEmpty()) {
            item(key = "bulletin_empty") {
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = s.bulletinEmptyHint,
                        fontSize = 13.sp,
                        color = MutedBrown,
                        modifier = Modifier.padding(18.dp),
                    )
                }
            }
        } else {
            items(posts, key = { it.id }) { post ->
                BulletinPostCard(
                    post = post,
                    nowMs = nowMs,
                    isSelf = post.authorUserId == profile.userId,
                    isLikedByMe = profile.userId in post.likedBy,
                    onToggleLike = { onToggleLike(post) },
                    onDelete = { onDeletePost(post) },
                    onInspectPostcard = { pc -> viewingPostcard = pc },
                )
            }
        }

        item(key = "bulletin_bottom_spacer") {
            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable
private fun BulletinPostCard(
    post: BulletinPost,
    nowMs: Long,
    isSelf: Boolean,
    isLikedByMe: Boolean,
    onToggleLike: () -> Unit,
    onDelete: () -> Unit,
    onInspectPostcard: (Postcard) -> Unit,
) {
    val s = LocalStrings.current
    val timeLabel = remember(post.createdAtMs, nowMs, s.language) {
        val diffMs = (nowMs - post.createdAtMs).coerceAtLeast(0L)
        val mins = diffMs / 60_000L
        val hours = diffMs / 3_600_000L
        val days = diffMs / 86_400_000L
        when {
            mins < 1L -> s.bulletinJustNow
            mins < 60L -> s.bulletinMinutesAgo(mins)
            hours < 24L -> s.bulletinHoursAgo(hours)
            else -> s.bulletinDaysAgo(days)
        }
    }

    Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, Color(0xFFFFE5D6), RoundedCornerShape(20.dp)),
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            // Author row
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(CircleShape)
                        .background(SoftPeachSurface),
                    contentAlignment = Alignment.Center,
                ) {
                    RunningSticker(
                        avatarType = post.authorAvatarType,
                        avatarId = post.authorAvatarId,
                        avatarBase64 = post.authorAvatarBase64,
                        avatarFrame1Url = post.authorFrame1Url,
                        avatarFrame2Url = post.authorFrame2Url,
                        size = 36.dp,
                        animate = false,
                    )
                }
                Spacer(Modifier.width(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = if (isSelf) s.youSuffix(post.authorDisplayName) else post.authorDisplayName,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = EspressoText,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        text = timeLabel,
                        fontSize = 11.sp,
                        color = MutedBrown,
                    )
                }
                if (isSelf) {
                    IconButton(
                        onClick = onDelete,
                        modifier = Modifier.size(30.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Default.Delete,
                            contentDescription = s.postcardDeleteBtn,
                            tint = MutedBrown,
                            modifier = Modifier.size(18.dp),
                        )
                    }
                }
            }

            if (post.text.isNotBlank()) {
                Spacer(Modifier.height(10.dp))
                Text(
                    text = post.text,
                    fontSize = 14.sp,
                    color = EspressoText,
                    lineHeight = 20.sp,
                )
            }

            if (post.attachedPostcard != null) {
                Spacer(Modifier.height(10.dp))
                PostcardCanvasView(
                    postcard = post.attachedPostcard,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onInspectPostcard(post.attachedPostcard) },
                )
            }

            Spacer(Modifier.height(10.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier
                        .clip(RoundedCornerShape(12.dp))
                        .background(if (isLikedByMe) SoftPeachSurface else Color(0xFFF7F2ED))
                        .border(
                            1.dp,
                            if (isLikedByMe) CoralPrimary.copy(alpha = 0.6f) else Color(0xFFEBE2D9),
                            RoundedCornerShape(12.dp),
                        )
                        .clickable(onClick = onToggleLike)
                        .padding(horizontal = 10.dp, vertical = 5.dp),
                ) {
                    Icon(
                        imageVector = if (isLikedByMe) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                        contentDescription = s.bulletinLikeLabel,
                        tint = if (isLikedByMe) CoralPrimary else MutedBrown,
                        modifier = Modifier.size(15.dp),
                    )
                    Spacer(Modifier.width(5.dp))
                    Text(
                        text = if (post.likedBy.isNotEmpty()) "${post.likedBy.size}" else s.bulletinLikeLabel,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (isLikedByMe) CoralPrimary else MutedBrown,
                    )
                }
            }
        }
    }
}

@Composable
private fun CreateBulletinPostDialog(
    profile: LocalProfile,
    gachaSeason: GachaSeason,
    gachaState: GachaUserState,
    existingPostcards: List<Postcard>,
    isPosting: Boolean,
    onPublish: (text: String, attachedPostcard: Postcard?) -> Unit,
    onDismiss: () -> Unit,
) {
    val s = LocalStrings.current
    var text by remember { mutableStateOf("") }
    var attachedPostcard by remember { mutableStateOf<Postcard?>(null) }
    var showExistingPicker by remember { mutableStateOf(false) }
    var pendingCropUri by remember { mutableStateOf<Uri?>(null) }
    var creatingNewPhotoB64 by remember { mutableStateOf<String?>(null) }

    val availablePets = remember(profile, gachaState) {
        val starters = PresetAvatars.all.map { it.id }
        val all = (starters + gachaState.unlockedSkinIds).distinct()
        if (profile.avatarType == "preset" && profile.avatarId in all) {
            listOf(profile.avatarId) + all.filterNot { it == profile.avatarId }
        } else {
            all
        }
    }
    var newCardPetId by remember(availablePets) { mutableStateOf(availablePets.firstOrNull() ?: "shiba") }
    var newCardCaption by remember { mutableStateOf("") }

    val photoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia(),
    ) { uri ->
        if (uri != null) pendingCropUri = uri
    }

    if (pendingCropUri != null) {
        PostcardCropDialog(
            imageUri = pendingCropUri!!,
            onDismiss = { pendingCropUri = null },
            onCropped = { b64 ->
                pendingCropUri = null
                creatingNewPhotoB64 = b64
            },
        )
    }

    if (showExistingPicker) {
        ExistingPostcardPickerDialog(
            postcards = existingPostcards,
            onPick = { picked ->
                attachedPostcard = picked
                creatingNewPhotoB64 = null
                showExistingPicker = false
            },
            onDismiss = { showExistingPicker = false },
        )
    }

    // Build live new-postcard object whenever user picked a new cropped photo
    val liveNewCard = remember(creatingNewPhotoB64, newCardPetId, newCardCaption, gachaSeason, gachaState, profile) {
        val b64 = creatingNewPhotoB64 ?: return@remember null
        val skinMeta = gachaSeason.skins.firstOrNull { it.id == newCardPetId }
            ?: gachaState.unlockedSkinsMeta[newCardPetId]
            ?: BundledSkins.byId(newCardPetId)
        Postcard(
            id = "bcard_${System.currentTimeMillis()}",
            fromUserId = profile.userId,
            fromDisplayName = profile.displayName.ifBlank { "Me" },
            toUserId = "",
            toDisplayName = "",
            messengerSkinId = newCardPetId,
            messengerFrame1Url = skinMeta?.frame1Url,
            messengerFrame2Url = skinMeta?.frame2Url,
            frameThemeId = PostcardCatalog.frameThemeForSeason(gachaSeason),
            premadeSceneId = null,
            souvenirImageUrl = null,
            photoBase64 = b64,
            message = newCardCaption.trim().take(100),
            isSouvenir = false,
            read = true,
            createdAtMs = System.currentTimeMillis(),
        )
    }
    val effectiveAttachment = liveNewCard ?: attachedPostcard

    Dialog(onDismissRequest = { if (!isPosting) onDismiss() }) {
        Surface(
            shape = RoundedCornerShape(26.dp),
            color = Color.White,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Brush.verticalGradient(listOf(Color(0xFFFFF5EB), Color.White)))
                    .verticalScroll(rememberScrollState())
                    .padding(18.dp),
            ) {
                Text(
                    text = s.bulletinComposeTitle,
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.ExtraBold,
                    color = EspressoText,
                )
                Spacer(Modifier.height(10.dp))

                OutlinedTextField(
                    value = text,
                    onValueChange = { if (it.length <= BulletinPost.MAX_TEXT_LENGTH) text = it },
                    placeholder = { Text(s.bulletinTextHint, fontSize = 13.sp) },
                    minLines = 3,
                    maxLines = 5,
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(10.dp))

                // Two ways to attach a postcard: pick existing OR create a new framed 3:2 photo postcard
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    OutlinedButton(
                        enabled = !isPosting,
                        onClick = { showExistingPicker = true },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp),
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 8.dp),
                    ) {
                        Text(
                            text = s.bulletinAttachExistingBtn,
                            fontSize = 11.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    OutlinedButton(
                        enabled = !isPosting,
                        onClick = {
                            photoPicker.launch(
                                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly),
                            )
                        },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp),
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 8.dp),
                    ) {
                        Text(
                            text = s.bulletinAttachNewCardBtn,
                            fontSize = 11.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }

                // If creating a new photo postcard, let user pick which pet sticker & optional caption
                if (creatingNewPhotoB64 != null) {
                    Spacer(Modifier.height(10.dp))
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        availablePets.forEach { skinId ->
                            val selected = newCardPetId == skinId
                            val skinMeta = gachaSeason.skins.firstOrNull { it.id == skinId }
                                ?: gachaState.unlockedSkinsMeta[skinId]
                                ?: BundledSkins.byId(skinId)
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(if (selected) SoftPeachSurface else Color(0xFFFAF6F2))
                                    .border(
                                        width = if (selected) 2.dp else 1.dp,
                                        color = if (selected) CoralPrimary else Color(0xFFEBE2D9),
                                        shape = RoundedCornerShape(12.dp),
                                    )
                                    .clickable { newCardPetId = skinId }
                                    .padding(4.dp),
                            ) {
                                RunningSticker(
                                    avatarType = "preset",
                                    avatarId = skinId,
                                    avatarBase64 = null,
                                    avatarFrame1Url = skinMeta?.frame1Url,
                                    avatarFrame2Url = skinMeta?.frame2Url,
                                    size = 38.dp,
                                    animate = selected,
                                )
                            }
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(
                        value = newCardCaption,
                        onValueChange = { if (it.length <= 100) newCardCaption = it },
                        label = { Text(s.postcardMessageLabel, fontSize = 12.sp) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }

                // Live preview of attached postcard
                if (effectiveAttachment != null) {
                    Spacer(Modifier.height(10.dp))
                    Box(modifier = Modifier.fillMaxWidth()) {
                        PostcardCanvasView(
                            postcard = effectiveAttachment,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        IconButton(
                            onClick = {
                                attachedPostcard = null
                                creatingNewPhotoB64 = null
                                newCardCaption = ""
                            },
                            modifier = Modifier
                                .align(Alignment.TopEnd)
                                .padding(4.dp)
                                .size(28.dp)
                                .clip(CircleShape)
                                .background(Color.Black.copy(alpha = 0.55f)),
                        ) {
                            Icon(
                                imageVector = Icons.Default.Close,
                                contentDescription = s.bulletinRemoveAttachmentBtn,
                                tint = Color.White,
                                modifier = Modifier.size(16.dp),
                            )
                        }
                    }
                }

                Spacer(Modifier.height(14.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    OutlinedButton(
                        enabled = !isPosting,
                        onClick = onDismiss,
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(14.dp),
                    ) {
                        Text(s.cancelBtn)
                    }
                    Button(
                        enabled = !isPosting && (text.isNotBlank() || effectiveAttachment != null),
                        onClick = { onPublish(text, effectiveAttachment) },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = CoralPrimary),
                    ) {
                        if (isPosting) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp)
                        } else {
                            Text(s.bulletinPublishBtn, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ExistingPostcardPickerDialog(
    postcards: List<Postcard>,
    onPick: (Postcard) -> Unit,
    onDismiss: () -> Unit,
) {
    val s = LocalStrings.current
    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = Color.White,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Brush.verticalGradient(listOf(Color(0xFFFFF5EB), Color.White)))
                    .padding(16.dp),
            ) {
                Text(
                    text = s.bulletinPickCardTitle,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.ExtraBold,
                    color = EspressoText,
                )
                Spacer(Modifier.height(10.dp))
                if (postcards.isEmpty()) {
                    Text(
                        text = s.bulletinNoExistingCardsHint,
                        fontSize = 13.sp,
                        color = MutedBrown,
                    )
                } else {
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(max = 380.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        items(postcards, key = { it.id }) { pc ->
                            PostcardCanvasView(
                                postcard = pc,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { onPick(pc) },
                            )
                        }
                    }
                }
                Spacer(Modifier.height(10.dp))
                OutlinedButton(
                    onClick = onDismiss,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                ) {
                    Text(s.cancelBtn)
                }
            }
        }
    }
}
