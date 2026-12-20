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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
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
import com.stepparty.app.ui.theme.CoralPrimary
import com.stepparty.app.ui.theme.LocalStrings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Interactive 3:2 postcard photo cropper with pinch-to-zoom and drag-to-pan.
 * Exports a crisp 480x320 WebP Base64 string (~25-45 KB) for Firestore postcards.
 */
@Composable
fun PostcardCropDialog(
    imageUri: Uri,
    onDismiss: () -> Unit,
    onCropped: (String) -> Unit,
) {
    val context = LocalContext.current
    val s = LocalStrings.current
    val scope = rememberCoroutineScope()

    var bitmap by remember(imageUri) { mutableStateOf<Bitmap?>(null) }
    var isLoading by remember(imageUri) { mutableStateOf(true) }
    var isExporting by remember { mutableStateOf(false) }

    LaunchedEffect(imageUri) {
        isLoading = true
        bitmap = loadPostcardBitmap(context, imageUri, maxDim = 1280)
        isLoading = false
    }

    var scale by remember(imageUri) { mutableFloatStateOf(1f) }
    var offset by remember(imageUri) { mutableStateOf(Offset.Zero) }
    var boxSize by remember { mutableStateOf(IntSize.Zero) }

    Dialog(onDismissRequest = { if (!isExporting) onDismiss() }) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surface,
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(
                    text = s.postcardCropTitle,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    text = s.cropSubtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(12.dp))

                when {
                    isLoading -> {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .aspectRatio(1.5f)
                                .clip(RoundedCornerShape(14.dp))
                                .background(Color(0xFF222222)),
                            contentAlignment = Alignment.Center,
                        ) {
                            CircularProgressIndicator(color = Color.White, modifier = Modifier.size(28.dp))
                        }
                    }

                    bitmap == null -> {
                        Text(s.cropLoadError)
                    }

                    else -> {
                        val bmp = bitmap!!
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .aspectRatio(1.5f)
                                .clip(RoundedCornerShape(14.dp))
                                .background(Color(0xFF222222))
                                .onSizeChanged { boxSize = it }
                                .pointerInput(bmp) {
                                    detectTransformGestures { _, pan, zoom, _ ->
                                        val newScale = (scale * zoom).coerceIn(1f, 5f)
                                        val bw = bmp.width.toFloat()
                                        val bh = bmp.height.toFloat()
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
                                bitmap = bmp.asImageBitmap(),
                                contentDescription = "Postcard crop preview",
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
                            // Subtle 3:2 rule-of-thirds + frame guide overlay
                            Canvas(modifier = Modifier.fillMaxSize()) {
                                val thirdW = size.width / 3f
                                val thirdH = size.height / 3f
                                val gridColor = Color.White.copy(alpha = 0.35f)
                                val strokePx = 1.dp.toPx()
                                drawLine(gridColor, Offset(thirdW, 0f), Offset(thirdW, size.height), strokePx)
                                drawLine(gridColor, Offset(thirdW * 2f, 0f), Offset(thirdW * 2f, size.height), strokePx)
                                drawLine(gridColor, Offset(0f, thirdH), Offset(size.width, thirdH), strokePx)
                                drawLine(gridColor, Offset(0f, thirdH * 2f), Offset(size.width, thirdH * 2f), strokePx)
                                drawRect(
                                    color = Color.White.copy(alpha = 0.85f),
                                    style = Stroke(width = 2.dp.toPx()),
                                )
                            }
                        }
                    }
                }

                Spacer(Modifier.height(16.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    OutlinedButton(
                        enabled = !isExporting,
                        onClick = onDismiss,
                        modifier = Modifier.weight(1f),
                    ) {
                        Text(s.cancelBtn)
                    }
                    Button(
                        enabled = bitmap != null && !isLoading && !isExporting,
                        onClick = {
                            val bmp = bitmap ?: return@Button
                            isExporting = true
                            scope.launch {
                                val b64 = withContext(Dispatchers.IO) {
                                    cropToPostcardBase64(
                                        src = bmp,
                                        boxSize = boxSize,
                                        scale = scale,
                                        offset = offset,
                                        targetW = 480,
                                        targetH = 320,
                                    )
                                }
                                isExporting = false
                                onCropped(b64)
                            }
                        },
                        modifier = Modifier.weight(1f),
                        colors = ButtonDefaults.buttonColors(containerColor = CoralPrimary),
                    ) {
                        if (isExporting) {
                            CircularProgressIndicator(modifier = Modifier.size(16.dp), color = Color.White, strokeWidth = 2.dp)
                        } else {
                            Text(s.postcardUsePhotoBtn, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}

private suspend fun loadPostcardBitmap(context: Context, uri: Uri, maxDim: Int): Bitmap? = withContext(Dispatchers.IO) {
    runCatching {
        val optsBounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        context.contentResolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, optsBounds)
        }
        val maxSide = max(optsBounds.outWidth, optsBounds.outHeight)
        if (maxSide <= 0) return@withContext null
        var sample = 1
        while (maxSide / (sample * 2) >= maxDim) {
            sample *= 2
        }
        val opts = BitmapFactory.Options().apply { inSampleSize = sample }
        val decoded = context.contentResolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, opts)
        } ?: return@withContext null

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
            else -> return@withContext decoded
        }
        Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true).also {
            if (it !== decoded) decoded.recycle()
        }
    }.getOrNull()
}

private fun cropToPostcardBase64(
    src: Bitmap,
    boxSize: IntSize,
    scale: Float,
    offset: Offset,
    targetW: Int,
    targetH: Int,
): String {
    val bw = src.width.toFloat()
    val bh = src.height.toFloat()
    val viewW = if (boxSize.width > 0) boxSize.width.toFloat() else targetW.toFloat()
    val viewH = if (boxSize.height > 0) boxSize.height.toFloat() else targetH.toFloat()

    // ContentScale.Crop fills the 3:2 viewport completely
    val baseScale = max(viewW / bw, viewH / bh)
    val totalScale = baseScale * scale

    val centerX = bw / 2f - offset.x / totalScale
    val centerY = bh / 2f - offset.y / totalScale
    val cropW = (viewW / totalScale).coerceAtMost(bw)
    val cropH = (viewH / totalScale).coerceAtMost(bh)

    val left = (centerX - cropW / 2f).coerceIn(0f, max(0f, bw - cropW)).roundToInt()
    val top = (centerY - cropH / 2f).coerceIn(0f, max(0f, bh - cropH)).roundToInt()
    val widthInt = cropW.roundToInt().coerceIn(1, src.width - left)
    val heightInt = cropH.roundToInt().coerceIn(1, src.height - top)

    val cropped = Bitmap.createBitmap(src, left, top, widthInt, heightInt)
    val finalBmp = if (cropped.width != targetW || cropped.height != targetH) {
        Bitmap.createScaledBitmap(cropped, targetW, targetH, true).also {
            if (it !== cropped && cropped !== src) cropped.recycle()
        }
    } else {
        cropped
    }
    val out = ByteArrayOutputStream()
    val fmt = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        Bitmap.CompressFormat.WEBP_LOSSY
    } else {
        @Suppress("DEPRECATION")
        Bitmap.CompressFormat.WEBP
    }
    finalBmp.compress(fmt, 78, out)
    if (finalBmp !== src) finalBmp.recycle()
    return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
}
