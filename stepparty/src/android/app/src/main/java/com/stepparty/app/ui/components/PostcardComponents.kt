package com.stepparty.app.ui.components

import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import coil.compose.AsyncImage
import com.stepparty.app.data.Postcard
import com.stepparty.app.data.PostcardCatalog
import com.stepparty.app.ui.theme.CoralPrimary
import com.stepparty.app.ui.theme.EspressoText
import com.stepparty.app.ui.theme.LocalStrings
import com.stepparty.app.ui.theme.MintSecondary
import com.stepparty.app.ui.theme.MutedBrown
import com.stepparty.app.ui.theme.SunnyGold
import java.io.File

private fun frameBorderColor(themeId: String): Color = when (themeId) {
    "pusheen" -> Color(0xFFD6B4FC)
    "corner" -> Color(0xFF9BE0C4)
    "santa" -> Color(0xFFE56B6F)
    "starry" -> Color(0xFFF5C156)
    else -> Color(0xFFFFB997)
}

private fun frameBgColor(themeId: String): Color = when (themeId) {
    "pusheen" -> Color(0xFFFAF5FF)
    "corner" -> Color(0xFFF3FBF7)
    "santa" -> Color(0xFFFFF3F3)
    "starry" -> Color(0xFFFFFBF0)
    else -> Color(0xFFFFF8F2)
}

private fun frameStampEmoji(themeId: String): String = when (themeId) {
    "pusheen" -> "🐱"
    "corner" -> "🍡"
    "santa" -> "🎅"
    "starry" -> "🌟"
    else -> "🐾"
}

/**
 * Renders a banner-framed postcard with either the user's album photo or a premade scenic backdrop,
 * with the messenger pet integrated right into the postcard corner + postage stamp + message strip.
 */
@Composable
fun PostcardCanvasView(
    postcard: Postcard,
    modifier: Modifier = Modifier,
    animatePet: Boolean = true,
) {
    val s = LocalStrings.current
    val borderCol = frameBorderColor(postcard.frameThemeId)
    val frameBg = frameBgColor(postcard.frameThemeId)
    val scene = PostcardCatalog.sceneFor(postcard.premadeSceneId)

    val photoBitmap = remember(postcard.photoBase64) {
        if (!postcard.photoBase64.isNullOrBlank()) {
            runCatching {
                val bytes = Base64.decode(postcard.photoBase64, Base64.DEFAULT)
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
            }.getOrNull()
        } else {
            null
        }
    }

    Column(
        modifier = modifier
            .shadow(4.dp, RoundedCornerShape(18.dp))
            .clip(RoundedCornerShape(18.dp))
            .background(frameBg)
            .border(2.5.dp, borderCol, RoundedCornerShape(18.dp))
            .padding(8.dp),
    ) {
        // Inner 3:2 photo / scenic canvas
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(1.5f)
                .clip(RoundedCornerShape(12.dp))
                .background(frameBg)
                .border(1.dp, borderCol.copy(alpha = 0.5f), RoundedCornerShape(12.dp)),
        ) {
            val localPhotoFile = remember(postcard.localPhotoPath) {
                postcard.localPhotoPath?.takeIf { it.isNotBlank() }?.let { File(it) }?.takeIf { it.isFile }
            }
            if (localPhotoFile != null) {
                AsyncImage(
                    model = localPhotoFile,
                    contentDescription = "Postcard Photo",
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.fillMaxSize(),
                )
            } else if (photoBitmap != null) {
                Image(
                    bitmap = photoBitmap,
                    contentDescription = "Postcard Photo",
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.fillMaxSize(),
                )
            } else {
                val souvenirUrl = postcard.souvenirImageUrl
                    ?: PostcardCatalog.souvenirImageUrlFor(postcard.messengerSkinId)
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(
                            Brush.verticalGradient(
                                colors = listOf(Color(scene.topColorHex), Color(scene.bottomColorHex)),
                            ),
                        ),
                ) {
                    if (!souvenirUrl.isNullOrBlank()) {
                        AsyncImage(
                            model = souvenirUrl,
                            contentDescription = "Souvenir Postcard Art",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize(),
                        )
                    } else {
                        val isDark = scene.id == "starry_hill"
                        Text(
                            text = scene.decorEmojis,
                            fontSize = 24.sp,
                            modifier = Modifier
                                .align(Alignment.TopStart)
                                .padding(12.dp),
                        )
                        Text(
                            text = scene.localizedTitle(s.language),
                            fontSize = 13.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = if (isDark) Color(0xFFFFF4C2) else EspressoText.copy(alpha = 0.78f),
                            modifier = Modifier
                                .align(Alignment.BottomStart)
                                .padding(12.dp),
                        )
                    }
                }
            }

            // Postage stamp badge in top-right
            Box(
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(6.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(Color.White.copy(alpha = 0.92f))
                    .border(1.dp, borderCol, RoundedCornerShape(8.dp))
                    .padding(horizontal = 6.dp, vertical = 2.dp),
            ) {
                Text(
                    text = if (postcard.isSouvenir) "⭐ ${s.postcardSouvenirBadge}" else "${frameStampEmoji(postcard.frameThemeId)} AIR MAIL",
                    fontSize = 9.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = EspressoText,
                )
            }

            // Messenger pet integrated right into the bottom-right corner of the postcard!
            Box(
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(end = 4.dp, bottom = 2.dp),
            ) {
                RunningSticker(
                    avatarType = "preset",
                    avatarId = postcard.messengerSkinId,
                    avatarBase64 = null,
                    avatarFrame1Url = postcard.messengerFrame1Url,
                    avatarFrame2Url = postcard.messengerFrame2Url,
                    size = 54.dp,
                    animate = animatePet,
                )
            }
        }

        // Caption & sender footer
        Spacer(Modifier.height(6.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = if (postcard.isSouvenir) "💖 ${postcard.fromDisplayName}" else "✉️ ${postcard.fromDisplayName}",
                fontSize = 11.sp,
                fontWeight = FontWeight.ExtraBold,
                color = EspressoText,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            if (postcard.isSouvenir) {
                Text(
                    text = "♥♥♥♥♥",
                    fontSize = 10.sp,
                    color = CoralPrimary,
                )
            }
        }
        if (postcard.message.isNotBlank()) {
            Spacer(Modifier.height(2.dp))
            Text(
                text = postcard.message,
                fontSize = 11.sp,
                color = MutedBrown,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                lineHeight = 14.sp,
            )
        }
    }
}

/** Compact polaroid thumbnail (54x38 dp) for the Party Showoff strip under each player's race track. */
@Composable
fun PostcardMiniThumbnail(
    postcard: Postcard,
    onClick: () -> Unit,
) {
    val borderCol = frameBorderColor(postcard.frameThemeId)
    val scene = PostcardCatalog.sceneFor(postcard.premadeSceneId)
    val photoBitmap = remember(postcard.photoBase64) {
        if (!postcard.photoBase64.isNullOrBlank()) {
            runCatching {
                val bytes = Base64.decode(postcard.photoBase64, Base64.DEFAULT)
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
            }.getOrNull()
        } else {
            null
        }
    }

    Box(
        modifier = Modifier
            .size(width = 54.dp, height = 38.dp)
            .shadow(2.dp, RoundedCornerShape(8.dp))
            .clip(RoundedCornerShape(8.dp))
            .background(Color.White)
            .border(1.5.dp, borderCol, RoundedCornerShape(8.dp))
            .clickable(onClick = onClick)
            .padding(2.dp),
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .clip(RoundedCornerShape(6.dp))
                .background(frameBgColor(postcard.frameThemeId)),
        ) {
            val localPhotoFile = remember(postcard.localPhotoPath) {
                postcard.localPhotoPath?.takeIf { it.isNotBlank() }?.let { File(it) }?.takeIf { it.isFile }
            }
            if (localPhotoFile != null) {
                AsyncImage(
                    model = localPhotoFile,
                    contentDescription = "Showoff Postcard",
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.fillMaxSize(),
                )
            } else if (photoBitmap != null) {
                Image(
                    bitmap = photoBitmap,
                    contentDescription = "Showoff Postcard",
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.fillMaxSize(),
                )
            } else {
                val souvenirUrl = postcard.souvenirImageUrl
                    ?: PostcardCatalog.souvenirImageUrlFor(postcard.messengerSkinId)
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(
                            Brush.verticalGradient(
                                colors = listOf(Color(scene.topColorHex), Color(scene.bottomColorHex)),
                            ),
                        ),
                ) {
                    if (!souvenirUrl.isNullOrBlank()) {
                        AsyncImage(
                            model = souvenirUrl,
                            contentDescription = "Showoff Souvenir",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize(),
                        )
                    }
                }
            }
            Box(modifier = Modifier.align(Alignment.BottomEnd)) {
                RunningSticker(
                    avatarType = "preset",
                    avatarId = postcard.messengerSkinId,
                    avatarBase64 = null,
                    avatarFrame1Url = postcard.messengerFrame1Url,
                    avatarFrame2Url = postcard.messengerFrame2Url,
                    size = 24.dp,
                    animate = false,
                )
            }
        }
    }
}

/**
 * Animated Messenger Delivery Dialog:
 * The messenger pet runs across the top track carrying an envelope (✉️) to deliver the postcard!
 */
@Composable
fun PostcardDeliveryDialog(
    postcard: Postcard,
    isPinnedShowoff: Boolean,
    onToggleShowoff: () -> Unit,
    onAccept: () -> Unit,
    onDecline: () -> Unit = {},
) {
    val s = LocalStrings.current
    val runProgress = remember(postcard.id) { Animatable(0f) }
    LaunchedEffect(postcard.id) {
        runProgress.snapTo(0f)
        runProgress.animateTo(1f, tween(durationMillis = 1500, easing = LinearEasing))
    }

    Dialog(onDismissRequest = { if (postcard.isSouvenir) onAccept() }) {
        Surface(
            shape = RoundedCornerShape(26.dp),
            color = Color.White,
        ) {
            Column(
                modifier = Modifier
                    .background(Brush.verticalGradient(listOf(Color(0xFFFFF6EE), Color.White)))
                    .padding(18.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(
                    text = s.postcardDeliveryTitle(postcard.fromDisplayName),
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.ExtraBold,
                    color = EspressoText,
                )
                Spacer(Modifier.height(6.dp))

                // Animated messenger delivery track!
                BoxWithConstraints(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(58.dp),
                ) {
                    val travelDp = (maxWidth - 76.dp).coerceAtLeast(0.dp)
                    Row(
                        modifier = Modifier.offset(x = travelDp * runProgress.value),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        RunningSticker(
                            avatarType = "preset",
                            avatarId = postcard.messengerSkinId,
                            avatarBase64 = null,
                            avatarFrame1Url = postcard.messengerFrame1Url,
                            avatarFrame2Url = postcard.messengerFrame2Url,
                            size = 46.dp,
                            animate = true,
                        )
                        Text(text = "✉️", fontSize = 18.sp)
                    }
                }

                Spacer(Modifier.height(6.dp))
                PostcardCanvasView(
                    postcard = postcard,
                    modifier = Modifier.fillMaxWidth(),
                    animatePet = true,
                )

                Spacer(Modifier.height(12.dp))
                if (postcard.isSouvenir) {
                    OutlinedButton(
                        onClick = onToggleShowoff,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                    ) {
                        Text(
                            text = if (isPinnedShowoff) s.postcardUnpinShowoffBtn else s.postcardPinShowoffBtn,
                            fontWeight = FontWeight.Bold,
                            color = if (isPinnedShowoff) MintSecondary else CoralPrimary,
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    Button(
                        onClick = onAccept,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = CoralPrimary),
                    ) {
                        Text(s.forageCollectBtn, fontWeight = FontWeight.Bold)
                    }
                } else {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        OutlinedButton(
                            onClick = onDecline,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(14.dp),
                        ) {
                            Text(
                                text = s.postcardDeclineBtn,
                                fontWeight = FontWeight.Bold,
                                color = MutedBrown,
                            )
                        }
                        Button(
                            onClick = onAccept,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = CoralPrimary),
                        ) {
                            Text(s.postcardAcceptBtn, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}

/** Full-size viewer dialog when tapping any postcard in Postcards tab or Party Showoff strip. */
@Composable
fun PostcardViewerDialog(
    postcard: Postcard,
    canToggleShowoff: Boolean,
    isPinnedShowoff: Boolean,
    onToggleShowoff: () -> Unit,
    canDelete: Boolean = false,
    onDelete: () -> Unit = {},
    onSaveToGallery: (() -> Unit)? = null,
    onDismiss: () -> Unit,
) {
    val s = LocalStrings.current
    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(26.dp),
            color = Color.White,
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                PostcardCanvasView(
                    postcard = postcard,
                    modifier = Modifier.fillMaxWidth(),
                    animatePet = true,
                )
                Spacer(Modifier.height(12.dp))
                if (canToggleShowoff) {
                    OutlinedButton(
                        onClick = onToggleShowoff,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                    ) {
                        Text(
                            text = if (isPinnedShowoff) s.postcardUnpinShowoffBtn else s.postcardPinShowoffBtn,
                            fontWeight = FontWeight.Bold,
                            color = if (isPinnedShowoff) Color(0xFF157A5C) else CoralPrimary,
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                }
                if (onSaveToGallery != null || canDelete) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        if (onSaveToGallery != null) {
                            OutlinedButton(
                                onClick = onSaveToGallery,
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(14.dp),
                            ) {
                                Text(
                                    text = s.postcardSaveBtn,
                                    fontWeight = FontWeight.Bold,
                                    color = EspressoText,
                                )
                            }
                        }
                        if (canDelete) {
                            OutlinedButton(
                                onClick = {
                                    onDelete()
                                    onDismiss()
                                },
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(14.dp),
                            ) {
                                Text(
                                    text = s.postcardDeleteBtn,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.error,
                                )
                            }
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                }
                Button(
                    onClick = onDismiss,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = CoralPrimary),
                ) {
                    Text(s.gachaCloseBtn, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}
