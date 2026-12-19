package com.stepparty.app.ui.components

import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.stepparty.app.data.BundledSkins
import com.stepparty.app.data.PresetAvatars
import com.stepparty.app.data.SkinRarity
import com.stepparty.app.ui.theme.EspressoText
import kotlinx.coroutines.delay
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.sin

/**
 * Renders a cute animated running character:
 * - For bundled LINE-sticker presets: alternates between 2 running frames with bounce & dust puffs.
 * - For custom 1:1 user photos: circular sticker badge with animated running legs, bounce, tilt & dust puffs.
 */
@Composable
fun RunningSticker(
    avatarType: String,
    avatarId: String,
    avatarBase64: String?,
    avatarFrame1Url: String? = null,
    avatarFrame2Url: String? = null,
    size: Dp = 60.dp,
    animate: Boolean = true,
    silhouette: Boolean = false,
    rarity: SkinRarity? = null,
    phaseOffsetMs: Int = 0,
    modifier: Modifier = Modifier,
) {
    val shouldAnimate = animate && !silhouette
    var frame by remember { mutableIntStateOf(0) }
    LaunchedEffect(shouldAnimate, phaseOffsetMs) {
        if (!shouldAnimate) {
            frame = 0
            return@LaunchedEffect
        }
        if (phaseOffsetMs > 0) delay((phaseOffsetMs % 280).toLong())
        while (true) {
            delay(260L)
            frame = 1 - frame
        }
    }

    val transition = rememberInfiniteTransition(label = "run_cycle")
    val cycle by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 520, easing = LinearEasing),
            repeatMode = RepeatMode.Restart,
        ),
        label = "cycle",
    )

    val phase = ((cycle + (phaseOffsetMs % 520) / 520f) % 1f) * 2f * PI.toFloat()
    val bouncePx = if (shouldAnimate) -abs(sin(phase)) * 6f else 0f
    val tiltDeg = if (shouldAnimate) sin(phase) * 4.5f else 0f
    val dustAlpha = if (shouldAnimate) (1f - ((cycle + 0.3f) % 1f)) * 0.65f else 0f
    val dustShift = if (shouldAnimate) ((cycle + 0.3f) % 1f) * 14f else 0f
    // Alpha-preserving ColorMatrix silhouette (#B8A99D) works reliably on both Image and Coil AsyncImage across all GPUs
    val tintFilter = remember(silhouette) {
        if (silhouette) {
            ColorFilter.colorMatrix(
                ColorMatrix(
                    floatArrayOf(
                        0f, 0f, 0f, 0f, 184f,
                        0f, 0f, 0f, 0f, 169f,
                        0f, 0f, 0f, 0f, 157f,
                        0f, 0f, 0f, 1f, 0f,
                    ),
                ),
            )
        } else {
            null
        }
    }

    Box(
        modifier = modifier.size(width = size + 12.dp, height = size + 8.dp),
        contentAlignment = Alignment.Center,
    ) {
        // Soft rarity aura (光暈) behind Rare / Epic / Legend skins (works for both bundled & remote banners!)
        val resolvedRarity = rarity ?: if (avatarType == "preset") BundledSkins.byId(avatarId)?.rarity else null
        val rarityGlowColor = if (!silhouette) {
            when (resolvedRarity) {
                SkinRarity.RARE -> Color(0xFF4FA3F7)
                SkinRarity.EPIC -> Color(0xFFA855F7)
                SkinRarity.LEGEND -> Color(0xFFF59E0B)
                else -> null
            }
        } else {
            null
        }
        if (rarityGlowColor != null) {
            val glowAlpha = if (shouldAnimate) 0.34f + 0.14f * abs(sin(phase)) else 0.34f
            Canvas(modifier = Modifier.size(size + 8.dp)) {
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            rarityGlowColor.copy(alpha = glowAlpha),
                            rarityGlowColor.copy(alpha = glowAlpha * 0.35f),
                            Color.Transparent,
                        ),
                    ),
                )
            }
        }

        // Cute little dust puffs behind feet while running
        if (shouldAnimate) {
            Canvas(
                modifier = Modifier
                    .align(Alignment.BottomStart)
                    .size(20.dp)
                    .offset(x = (-2).dp, y = (-2).dp)
            ) {
                drawCircle(
                    color = Color(0xFFD8C7B8).copy(alpha = dustAlpha),
                    radius = 4.5f,
                    center = Offset(this.size.width - dustShift, this.size.height * 0.72f),
                )
                drawCircle(
                    color = Color(0xFFE6D8CB).copy(alpha = dustAlpha * 0.75f),
                    radius = 3.2f,
                    center = Offset(this.size.width - dustShift * 1.4f - 5f, this.size.height * 0.55f),
                )
            }
        }

        val customBitmap = remember(avatarType, avatarBase64) {
            if (avatarType == "custom" && !avatarBase64.isNullOrBlank()) {
                runCatching {
                    val bytes = Base64.decode(avatarBase64, Base64.DEFAULT)
                    BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
                }.getOrNull()
            } else {
                null
            }
        }

        if (customBitmap != null) {
            // Custom 1:1 cropped photo with bouncy sticker frame & cute animated running legs
            Box(
                modifier = Modifier
                    .size(size)
                    .graphicsLayer {
                        translationY = bouncePx
                        rotationZ = tiltDeg
                    },
                contentAlignment = Alignment.TopCenter,
            ) {
                if (animate) {
                    val legSwing = sin(phase) * 9f
                    Canvas(
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .size(width = size * 0.6f, height = 14.dp)
                    ) {
                        val cx = this.size.width / 2f
                        drawLine(
                            color = EspressoText,
                            start = Offset(cx - 6f, 0f),
                            end = Offset(cx - 6f + legSwing, this.size.height - 2f),
                            strokeWidth = 5f,
                            cap = StrokeCap.Round,
                        )
                        drawLine(
                            color = EspressoText,
                            start = Offset(cx + 6f, 0f),
                            end = Offset(cx + 6f - legSwing, this.size.height - 2f),
                            strokeWidth = 5f,
                            cap = StrokeCap.Round,
                        )
                    }
                }
                Image(
                    bitmap = customBitmap,
                    contentDescription = "Custom Avatar",
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .size(size - 8.dp)
                        .shadow(3.dp, CircleShape)
                        .clip(CircleShape)
                        .border(2.5.dp, Color.White, CircleShape)
                        .border(1.dp, EspressoText.copy(alpha = 0.25f), CircleShape),
                )
            }
        } else {
            val bundledSeasonal = BundledSkins.bundledFramesFor(avatarId)
            if (bundledSeasonal != null) {
                val drawableRes = if (frame == 0) bundledSeasonal.first else bundledSeasonal.second
                Image(
                    painter = painterResource(id = drawableRes),
                    contentDescription = avatarId,
                    contentScale = ContentScale.Fit,
                    colorFilter = tintFilter,
                    modifier = Modifier
                        .size(size)
                        .graphicsLayer {
                            translationY = bouncePx
                            rotationZ = tiltDeg * 0.7f
                        },
                )
            } else if (!avatarFrame1Url.isNullOrBlank() && !avatarFrame2Url.isNullOrBlank()) {
                val url = if (frame == 0) avatarFrame1Url else avatarFrame2Url
                AsyncImage(
                    model = url,
                    contentDescription = avatarId,
                    contentScale = ContentScale.Fit,
                    colorFilter = tintFilter,
                    modifier = Modifier
                        .size(size)
                        .graphicsLayer {
                            translationY = bouncePx
                            rotationZ = tiltDeg * 0.7f
                        },
                )
            } else {
                val preset = PresetAvatars.byId(avatarId)
                val drawableRes = if (frame == 0) preset.frame1 else preset.frame2
                Image(
                    painter = painterResource(id = drawableRes),
                    contentDescription = avatarId,
                    contentScale = ContentScale.Fit,
                    colorFilter = tintFilter,
                    modifier = Modifier
                        .size(size)
                        .graphicsLayer {
                            translationY = bouncePx
                            rotationZ = tiltDeg * 0.7f
                        },
                )
            }
        }
    }
}
