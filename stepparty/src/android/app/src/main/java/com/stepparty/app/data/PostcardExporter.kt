package com.stepparty.app.data

import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import com.stepparty.app.net.HappyEyeballsDnsNameResolverProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.Request
import java.io.ByteArrayOutputStream
import java.io.File

/**
 * Renders any PawParty postcard (friend photo or 5♥ pet souvenir) with its banner frame,
 * postage stamp, messenger pet sprite, and sender/message footer as a crisp 960x740 PNG
 * and saves it to the device's system Gallery (`Pictures/PawParty/`).
 */
object PostcardExporter {

    suspend fun saveToGallery(context: Context, postcard: Postcard): Boolean = withContext(Dispatchers.IO) {
        runCatching {
            val bmp = if (postcard.isBaked) {
                loadBackgroundBitmap(postcard) ?: renderPostcardBitmap(context, postcard)
            } else {
                renderPostcardBitmap(context, postcard)
            }
            val safeId = postcard.id.replace(Regex("[^a-zA-Z0-9_\\-]"), "_").take(40)
            try {
                writePngToMediaStore(context, bmp, "pawparty_${safeId}.png")
            } finally {
                if (!bmp.isRecycled) bmp.recycle()
            }
        }.getOrDefault(false)
    }

    /**
     * Bakes a user-created photo postcard (banner frame + rounded border + 3:2 photo +
     * postage stamp + messenger pet sprite + sender/message footer) into a single
     * standalone WebP image (Base64 NO_WRAP) so the sent postcard is a self-contained picture.
     */
    suspend fun bakeStandalonePostcardWebp(
        context: Context,
        postcard: Postcard,
        frameBorderHex: String? = null,
        frameBgHex: String? = null,
        stampTextOverride: String? = null,
        cropScale: Float = 1f,
        cropPanX: Float = 0f,
        cropPanY: Float = 0f,
    ): String? = withContext(Dispatchers.IO) {
        runCatching {
            val fullBmp = renderPostcardBitmap(
                context,
                postcard,
                frameBorderHex,
                frameBgHex,
                stampTextOverride,
                cropScale,
                cropPanX,
                cropPanY,
            )
            val targetW = 720
            val targetH = 555
            val scaled = Bitmap.createScaledBitmap(fullBmp, targetW, targetH, true)
            if (scaled !== fullBmp && !fullBmp.isRecycled) fullBmp.recycle()
            try {
                val out = ByteArrayOutputStream()
                val fmt = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    Bitmap.CompressFormat.WEBP_LOSSY
                } else {
                    @Suppress("DEPRECATION")
                    Bitmap.CompressFormat.WEBP
                }
                scaled.compress(fmt, 82, out)
                Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
            } finally {
                if (!scaled.isRecycled) scaled.recycle()
            }
        }.getOrNull()
    }

    private fun parseHexColorOrNull(hex: String?): Int? =
        hex?.trim()?.takeIf { it.isNotBlank() }?.let { runCatching { Color.parseColor(it) }.getOrNull() }

    private fun renderPostcardBitmap(
        context: Context,
        postcard: Postcard,
        frameBorderHex: String? = null,
        frameBgHex: String? = null,
        stampTextOverride: String? = null,
        cropScale: Float = 1f,
        cropPanX: Float = 0f,
        cropPanY: Float = 0f,
    ): Bitmap {
        val outW = 960
        val outH = 740
        val out = Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)

        val borderColor = parseHexColorOrNull(frameBorderHex) ?: when (postcard.frameThemeId) {
            "pusheen" -> 0xFFD6B4FC.toInt()
            "corner" -> 0xFF9BE0C4.toInt()
            "santa" -> 0xFFE56B6F.toInt()
            "starry" -> 0xFFF5C156.toInt()
            else -> 0xFFFFB997.toInt()
        }
        val bgColor = parseHexColorOrNull(frameBgHex) ?: when (postcard.frameThemeId) {
            "pusheen" -> 0xFFFAF5FF.toInt()
            "corner" -> 0xFFF3FBF7.toInt()
            "santa" -> 0xFFFFF3F3.toInt()
            "starry" -> 0xFFFFFBF0.toInt()
            else -> 0xFFFFF8F2.toInt()
        }

        // Outer postcard frame
        val outerRect = RectF(10f, 10f, outW - 10f, outH - 10f)
        val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = bgColor; style = Paint.Style.FILL }
        val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = borderColor
            style = Paint.Style.STROKE
            strokeWidth = 8f
        }
        canvas.drawRoundRect(outerRect, 36f, 36f, fillPaint)
        canvas.drawRoundRect(outerRect, 36f, 36f, strokePaint)

        // Inner 3:2 image box (900x600)
        val imgRect = RectF(30f, 30f, outW - 30f, 30f + 600f)
        val clipPath = Path().apply { addRoundRect(imgRect, 24f, 24f, Path.Direction.CW) }
        val saveCount = canvas.save()
        canvas.clipPath(clipPath)

        val bgBitmap = loadBackgroundBitmap(postcard)
        if (bgBitmap != null) {
            val isPhoto = !postcard.localPhotoPath.isNullOrBlank() || !postcard.photoBase64.isNullOrBlank()
            val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
            if (isPhoto) {
                // Fit inside 3:2 frame at zoom=1.0, then apply user's interactive zoom & normalized pan
                val baseScale = minOf(imgRect.width() / bgBitmap.width, imgRect.height() / bgBitmap.height)
                val safeZoom = cropScale.coerceIn(1f, 4f)
                val scale = baseScale * safeZoom
                val dw = bgBitmap.width * scale
                val dh = bgBitmap.height * scale
                val left = imgRect.left + (imgRect.width() - dw) / 2f + cropPanX.coerceIn(-2f, 2f) * imgRect.width()
                val top = imgRect.top + (imgRect.height() - dh) / 2f + cropPanY.coerceIn(-2f, 2f) * imgRect.height()
                canvas.drawBitmap(bgBitmap, null, RectF(left, top, left + dw, top + dh), paint)
            } else {
                // Center-crop souvenir illustration to fill 3:2
                val scale = maxOf(imgRect.width() / bgBitmap.width, imgRect.height() / bgBitmap.height)
                val dw = bgBitmap.width * scale
                val dh = bgBitmap.height * scale
                val left = imgRect.left + (imgRect.width() - dw) / 2f
                val top = imgRect.top + (imgRect.height() - dh) / 2f
                canvas.drawBitmap(bgBitmap, null, RectF(left, top, left + dw, top + dh), paint)
            }
            bgBitmap.recycle()
        } else {
            val scene = PostcardCatalog.sceneFor(postcard.premadeSceneId)
            val gradPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                shader = LinearGradient(
                    0f, imgRect.top, 0f, imgRect.bottom,
                    scene.topColorHex.toInt(), scene.bottomColorHex.toInt(),
                    Shader.TileMode.CLAMP,
                )
            }
            canvas.drawRect(imgRect, gradPaint)
        }

        // Postage stamp badge in top-right
        val stampText = stampTextOverride?.takeIf { it.isNotBlank() }
            ?: if (postcard.isSouvenir) "★ 5♥ SOUVENIR" else "AIR MAIL"
        val stampTextPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = 0xFF3D2C24.toInt()
            textSize = 22f
            typeface = Typeface.DEFAULT_BOLD
        }
        val tw = stampTextPaint.measureText(stampText)
        val stampRect = RectF(imgRect.right - tw - 44f, imgRect.top + 16f, imgRect.right - 16f, imgRect.top + 56f)
        val stampBg = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(235, 255, 255, 255) }
        val stampBorder = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = borderColor
            style = Paint.Style.STROKE
            strokeWidth = 3f
        }
        canvas.drawRoundRect(stampRect, 14f, 14f, stampBg)
        canvas.drawRoundRect(stampRect, 14f, 14f, stampBorder)
        canvas.drawText(stampText, stampRect.left + 14f, stampRect.bottom - 12f, stampTextPaint)

        // Messenger pet sprite in bottom-right corner
        val petBmp = loadPetSpriteBitmap(context, postcard)
        if (petBmp != null) {
            val petSize = 148f
            val dst = RectF(
                imgRect.right - petSize - 12f,
                imgRect.bottom - petSize - 6f,
                imgRect.right - 12f,
                imgRect.bottom - 6f,
            )
            canvas.drawBitmap(petBmp, null, dst, Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG))
            petBmp.recycle()
        }

        canvas.restoreToCount(saveCount)
        canvas.drawRoundRect(
            imgRect,
            24f,
            24f,
            Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = borderColor
                style = Paint.Style.STROKE
                strokeWidth = 3f
            },
        )

        // Footer: sender name + message
        val senderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = 0xFF3D2C24.toInt()
            textSize = 28f
            typeface = Typeface.DEFAULT_BOLD
        }
        val senderLabel = if (postcard.isSouvenir) {
            "♥ ${postcard.fromDisplayName}  (♥♥♥♥♥)"
        } else {
            "From: ${postcard.fromDisplayName}"
        }
        canvas.drawText(senderLabel, 36f, 672f, senderPaint)

        if (postcard.message.isNotBlank()) {
            val msgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = 0xFF7D6659.toInt()
                textSize = 23f
            }
            val clippedMsg = if (postcard.message.length > 56) postcard.message.take(55) + "…" else postcard.message
            canvas.drawText(clippedMsg, 36f, 708f, msgPaint)
        }

        return out
    }

    private fun loadBackgroundBitmap(postcard: Postcard): Bitmap? {
        postcard.localPhotoPath?.let { p ->
            val f = File(p)
            if (f.isFile) {
                BitmapFactory.decodeFile(p)?.let { return it }
            }
        }
        if (!postcard.photoBase64.isNullOrBlank()) {
            runCatching {
                val bytes = Base64.decode(postcard.photoBase64, Base64.DEFAULT)
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
            }.getOrNull()?.let { return it }
        }
        val url = postcard.souvenirImageUrl ?: PostcardCatalog.souvenirImageUrlFor(postcard.messengerSkinId)
        if (!url.isNullOrBlank()) {
            return downloadBitmap(url)
        }
        return null
    }

    private fun loadPetSpriteBitmap(context: Context, postcard: Postcard): Bitmap? {
        // Prefer the remote single-source-of-truth banner sprite first so OTA sprite fixes
        // automatically apply to newly baked postcards; fall back to APK-bundled drawable offline.
        if (!postcard.messengerFrame1Url.isNullOrBlank()) {
            downloadBitmap(postcard.messengerFrame1Url)?.let { return it }
        }
        val bundled = BundledSkins.bundledFramesFor(postcard.messengerSkinId)?.first
            ?: PresetAvatars.all.firstOrNull { it.id == postcard.messengerSkinId }?.frame1
        if (bundled != null) {
            runCatching { BitmapFactory.decodeResource(context.resources, bundled) }.getOrNull()?.let { return it }
        }
        return null
    }

    private fun downloadBitmap(urlStr: String): Bitmap? = runCatching {
        val client = HappyEyeballsDnsNameResolverProvider.sharedHttpClient(
            connectTimeoutMs = 8_000L,
            readTimeoutMs = 10_000L,
            followRedirects = true,
        )
        val req = Request.Builder().url(urlStr).get().build()
        client.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) return@runCatching null
            resp.body?.byteStream()?.use { BitmapFactory.decodeStream(it) }
        }
    }.getOrNull()

    private fun writePngToMediaStore(context: Context, bmp: Bitmap, filename: String): Boolean {
        val resolver = context.contentResolver
        val values = ContentValues().apply {
            put(MediaStore.Images.Media.DISPLAY_NAME, filename)
            put(MediaStore.Images.Media.MIME_TYPE, "image/png")
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/PawParty")
                put(MediaStore.Images.Media.IS_PENDING, 1)
            }
        }
        val uri = runCatching { resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values) }.getOrNull()
        if (uri == null) {
            // Fallback for API 26-28 without WRITE_EXTERNAL_STORAGE: app-specific Pictures/PawParty dir
            val extDir = context.getExternalFilesDir(Environment.DIRECTORY_PICTURES) ?: return false
            val outDir = File(extDir, "PawParty").apply { if (!exists()) mkdirs() }
            val outFile = File(outDir, filename)
            return runCatching {
                outFile.outputStream().use { out -> bmp.compress(Bitmap.CompressFormat.PNG, 100, out) }
            }.getOrDefault(false)
        }
        var ok = false
        try {
            val compressed = resolver.openOutputStream(uri)?.use { out ->
                bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
            } ?: false
            if (!compressed) return false
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                values.clear()
                values.put(MediaStore.Images.Media.IS_PENDING, 0)
                resolver.update(uri, values, null, null)
            }
            ok = true
            return true
        } finally {
            if (!ok) {
                runCatching { resolver.delete(uri, null, null) }
            }
        }
    }
}
