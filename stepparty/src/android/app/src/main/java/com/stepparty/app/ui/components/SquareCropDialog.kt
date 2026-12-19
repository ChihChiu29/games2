package com.stepparty.app.ui.components

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.os.Build
import android.util.Base64
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import com.stepparty.app.ui.theme.LocalStrings
import java.io.ByteArrayOutputStream
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Interactive 1:1 square image cropper dialog.
 * Supports pinch-to-zoom and drag-to-pan, then exports a compact 160x160 WebP Base64 string
 * (~5-10 KB, stored directly in Firestore on the free Spark tier).
 */
@Composable
fun SquareCropDialog(
    imageUri: Uri,
    onDismiss: () -> Unit,
    onCropped: (String) -> Unit,
) {
    val context = LocalContext.current
    val s = LocalStrings.current
    val bitmap = remember(imageUri) { loadScaledBitmap(context, imageUri, maxDim = 1024) }

    var scale by remember { mutableFloatStateOf(1f) }
    var offset by remember { mutableStateOf(Offset.Zero) }
    var boxSize by remember { mutableStateOf(IntSize.Zero) }

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surface,
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(
                    text = s.cropTitle,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    text = s.cropSubtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(12.dp))

                if (bitmap == null) {
                    Text(s.cropLoadError)
                } else {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .aspectRatio(1f)
                            .clip(RoundedCornerShape(16.dp))
                            .background(Color(0xFF222222))
                            .onSizeChanged { boxSize = it }
                            .pointerInput(Unit) {
                                detectTransformGestures { _, pan, zoom, _ ->
                                    val newScale = (scale * zoom).coerceIn(1f, 5f)
                                    val bw = bitmap.width.toFloat()
                                    val bh = bitmap.height.toFloat()
                                    val viewW = boxSize.width.toFloat().coerceAtLeast(1f)
                                    val viewH = boxSize.height.toFloat().coerceAtLeast(1f)
                                    val baseScale = max(viewW / bw, viewH / bh)
                                    val renderedW = bw * baseScale * newScale
                                    val renderedH = bh * baseScale * newScale
                                    val maxOffsetX = ((renderedW - viewW) / 2f).coerceAtLeast(0f)
                                    val maxOffsetY = ((renderedH - viewH) / 2f).coerceAtLeast(0f)
                                    scale = newScale
                                    offset = Offset(
                                        x = (offset.x + pan.x).coerceIn(-maxOffsetX, maxOffsetX),
                                        y = (offset.y + pan.y).coerceIn(-maxOffsetY, maxOffsetY),
                                    )
                                }
                            },
                        contentAlignment = Alignment.Center,
                    ) {
                        Image(
                            bitmap = bitmap.asImageBitmap(),
                            contentDescription = "Crop preview",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .fillMaxSize()
                                .graphicsLayer {
                                    scaleX = scale
                                    scaleY = scale
                                    translationX = offset.x
                                    translationY = offset.y
                                },
                        )
                        // Circular + square crop guide overlay
                        Canvas(modifier = Modifier.fillMaxSize()) {
                            drawCircle(
                                color = Color.White.copy(alpha = 0.85f),
                                radius = min(size.width, size.height) / 2f - 4f,
                                style = Stroke(width = 3.dp.toPx()),
                            )
                        }
                    }
                }

                Spacer(Modifier.height(16.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    OutlinedButton(
                        onClick = onDismiss,
                        modifier = Modifier.weight(1f),
                    ) {
                        Text(s.cancelBtn)
                    }
                    Button(
                        enabled = bitmap != null,
                        onClick = {
                            if (bitmap != null) {
                                val b64 = cropToSquareBase64(bitmap, boxSize, scale, offset, targetSize = 160)
                                onCropped(b64)
                            }
                        },
                        modifier = Modifier.weight(1f),
                    ) {
                        Text(s.useAvatarBtn)
                    }
                }
            }
        }
    }
}

private fun loadScaledBitmap(context: Context, uri: Uri, maxDim: Int): Bitmap? {
    return runCatching {
        val optsBounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        context.contentResolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, optsBounds)
        }
        val maxSide = max(optsBounds.outWidth, optsBounds.outHeight)
        var sample = 1
        while (maxSide / (sample * 2) >= maxDim) {
            sample *= 2
        }
        val opts = BitmapFactory.Options().apply { inSampleSize = sample }
        val decoded = context.contentResolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, opts)
        } ?: return null

        val orientation = context.contentResolver.openInputStream(uri)?.use { stream ->
            ExifInterface(stream).getAttributeInt(
                ExifInterface.TAG_ORIENTATION,
                ExifInterface.ORIENTATION_NORMAL,
            )
        } ?: ExifInterface.ORIENTATION_NORMAL

        val matrix = Matrix()
        when (orientation) {
            ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
            ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
            ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
            ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.postScale(-1f, 1f)
            ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.postScale(1f, -1f)
            ExifInterface.ORIENTATION_TRANSPOSE -> {
                matrix.postRotate(90f)
                matrix.postScale(-1f, 1f)
            }
            ExifInterface.ORIENTATION_TRANSVERSE -> {
                matrix.postRotate(270f)
                matrix.postScale(-1f, 1f)
            }
            else -> return decoded
        }
        Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true)
    }.getOrNull()
}

private fun cropToSquareBase64(
    src: Bitmap,
    boxSize: IntSize,
    scale: Float,
    offset: Offset,
    targetSize: Int,
): String {
    val bw = src.width.toFloat()
    val bh = src.height.toFloat()
    val viewSide = max(1, min(boxSize.width, boxSize.height)).toFloat()

    // ContentScale.Crop fits the shorter bitmap dimension to viewSide
    val baseScale = viewSide / min(bw, bh)
    val totalScale = baseScale * scale

    // Center of visible crop box in bitmap pixel coordinates
    val centerX = bw / 2f - offset.x / totalScale
    val centerY = bh / 2f - offset.y / totalScale
    val cropSide = (viewSide / totalScale).coerceAtMost(min(bw, bh))

    val left = (centerX - cropSide / 2f).coerceIn(0f, max(0f, bw - cropSide)).roundToInt()
    val top = (centerY - cropSide / 2f).coerceIn(0f, max(0f, bh - cropSide)).roundToInt()
    val sideInt = cropSide.roundToInt().coerceIn(1, min(src.width - left, src.height - top))

    val matrix = Matrix().apply {
        val resize = targetSize.toFloat() / sideInt.toFloat()
        postScale(resize, resize)
    }
    val finalBmp = Bitmap.createBitmap(src, left, top, sideInt, sideInt, matrix, true)
    val out = ByteArrayOutputStream()
    val fmt = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        Bitmap.CompressFormat.WEBP_LOSSY
    } else {
        @Suppress("DEPRECATION")
        Bitmap.CompressFormat.WEBP
    }
    finalBmp.compress(fmt, 80, out)
    return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
}
