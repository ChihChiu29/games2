package com.stepparty.app.rn

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffColorFilter
import android.graphics.RectF
import android.util.LruCache
import android.view.View
import com.caverock.androidsvg.PreserveAspectRatio
import com.caverock.androidsvg.SVG
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

/**
 * Native SVG ViewManager backed by AndroidSVG (pure Java/AAR, zero NDK).
 * Allows OTA JS bundles to render arbitrary inline <svg> markup: organic hand-drawn
 * borders, kawaii stickers, wavy dividers, custom icons, curved gauges, etc.
 *
 * Includes two process-wide LRU caches for smooth tab switching & scrolling:
 * 1) Parsed SVG cache (avoids repeated XML parsing for shared theme shapes/badges)
 * 2) Rasterized Bitmap cache keyed by (xml hash/length, width, height, scaleMode, tint)
 *    so repeated draws & scrolls blit a pre-rendered bitmap instead of re-tessellating paths.
 */
class PawSvgViewManager : SimpleViewManager<PawSvgView>() {
    override fun getName(): String = REACT_CLASS

    override fun createViewInstance(reactContext: ThemedReactContext): PawSvgView =
        PawSvgView(reactContext)

    @ReactProp(name = "xml")
    fun setXml(view: PawSvgView, xml: String?) {
        view.setSvgXml(xml)
    }

    @ReactProp(name = "tintColor")
    fun setTintColor(view: PawSvgView, colorHex: String?) {
        view.setTintColorHex(colorHex)
    }

    @ReactProp(name = "scaleMode")
    fun setScaleMode(view: PawSvgView, mode: String?) {
        view.setScaleMode(mode)
    }

    companion object {
        const val REACT_CLASS = "PawSvgView"
    }
}

private object PawSvgCache {
    private const val MAX_PARSED_SVGS = 128
    private const val MAX_CACHEABLE_DIM_PX = 1400
    private const val MAX_SINGLE_BITMAP_BYTES = 4L * 1024L * 1024L

    private val parsedSvgCache = LruCache<String, SVG>(MAX_PARSED_SVGS)

    private val bitmapCacheKb: Int = run {
        val maxMemKb = (Runtime.getRuntime().maxMemory() / 1024L).toInt()
        (maxMemKb / 12).coerceIn(4 * 1024, 16 * 1024)
    }

    private val bitmapCache = object : LruCache<String, Bitmap>(bitmapCacheKb) {
        override fun sizeOf(key: String, value: Bitmap): Int =
            (value.allocationByteCount / 1024).coerceAtLeast(1)
    }

    fun getOrParse(xml: String): SVG? {
        parsedSvgCache.get(xml)?.let { return it }
        val parsed = runCatching { SVG.getFromString(xml) }.getOrNull() ?: return null
        parsedSvgCache.put(xml, parsed)
        return parsed
    }

    fun buildBitmapKey(
        xml: String,
        w: Int,
        h: Int,
        scaleMode: String,
        tintColor: Int?,
    ): String {
        val head = if (xml.length > 48) xml.substring(0, 48) else xml
        return "${xml.hashCode()}_${head.hashCode()}_${xml.length}_${w}x${h}_${scaleMode}_${tintColor ?: 0}"
    }

    fun getBitmap(key: String): Bitmap? {
        val bmp = bitmapCache.get(key) ?: return null
        return if (bmp.isRecycled) null else bmp
    }

    fun canCacheBitmap(w: Int, h: Int): Boolean {
        if (w <= 0 || h <= 0) return false
        if (w > MAX_CACHEABLE_DIM_PX || h > MAX_CACHEABLE_DIM_PX) return false
        return w.toLong() * h.toLong() * 4L <= MAX_SINGLE_BITMAP_BYTES
    }

    fun putBitmap(key: String, bmp: Bitmap) {
        bitmapCache.put(key, bmp)
    }
}

class PawSvgView(context: Context) : View(context) {
    private var currentXml: String? = null
    private var parsedSvg: SVG? = null
    private var tintColorInt: Int? = null
    private var tintPaint: Paint? = null
    private var scaleMode: String = "contain"
    private val layerRect = RectF()

    init {
        setWillNotDraw(false)
    }

    fun setSvgXml(xml: String?) {
        if (xml == currentXml) return
        currentXml = xml
        parsedSvg = if (xml.isNullOrBlank()) {
            null
        } else {
            PawSvgCache.getOrParse(xml)
        }
        invalidate()
    }

    fun setTintColorHex(colorHex: String?) {
        val parsed = parseCssOrHexColor(colorHex)
        if (parsed == tintColorInt) return
        tintColorInt = parsed
        tintPaint = if (parsed == null) {
            null
        } else {
            Paint(Paint.ANTI_ALIAS_FLAG).apply {
                colorFilter = PorterDuffColorFilter(parsed, PorterDuff.Mode.SRC_IN)
            }
        }
        invalidate()
    }

    fun setScaleMode(mode: String?) {
        val normalized = mode?.lowercase()?.trim().orEmpty().ifBlank { "contain" }
        if (normalized == scaleMode) return
        scaleMode = normalized
        invalidate()
    }

    private fun renderSvgDirect(canvas: Canvas, svg: SVG, w: Float, h: Float) {
        svg.setDocumentWidth(w)
        svg.setDocumentHeight(h)
        svg.documentPreserveAspectRatio = when (scaleMode) {
            "cover" -> PreserveAspectRatio.FULLSCREEN
            "stretch" -> PreserveAspectRatio.STRETCH
            else -> PreserveAspectRatio.LETTERBOX
        }

        val tp = tintPaint
        if (tp != null) {
            layerRect.set(0f, 0f, w, h)
            val saveCount = canvas.saveLayer(layerRect, tp)
            try {
                svg.renderToCanvas(canvas)
            } finally {
                canvas.restoreToCount(saveCount)
            }
        } else {
            svg.renderToCanvas(canvas)
        }
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val svg = parsedSvg ?: return
        val xml = currentXml ?: return
        val wi = width
        val hi = height
        if (wi <= 0 || hi <= 0) return

        runCatching {
            if (PawSvgCache.canCacheBitmap(wi, hi)) {
                val key = PawSvgCache.buildBitmapKey(xml, wi, hi, scaleMode, tintColorInt)
                val cached = PawSvgCache.getBitmap(key)
                if (cached != null) {
                    canvas.drawBitmap(cached, 0f, 0f, null)
                    return
                }
                val rendered = runCatching {
                    val bmp = Bitmap.createBitmap(wi, hi, Bitmap.Config.ARGB_8888)
                    val offscreen = Canvas(bmp)
                    renderSvgDirect(offscreen, svg, wi.toFloat(), hi.toFloat())
                    PawSvgCache.putBitmap(key, bmp)
                    bmp
                }.getOrNull()
                if (rendered != null) {
                    canvas.drawBitmap(rendered, 0f, 0f, null)
                    return
                }
            }
            renderSvgDirect(canvas, svg, wi.toFloat(), hi.toFloat())
        }
    }
}

private val RGBA_REGEX = Regex("""^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*,\s*([0-9.]+))?\s*\)$""", RegexOption.IGNORE_CASE)

/**
 * Parses Android hex colors (`#RGB`, `#RRGGBB`, `#AARRGGBB`) as well as CSS `rgb(r,g,b)` / `rgba(r,g,b,a)`.
 */
internal fun parseCssOrHexColor(raw: String?): Int? {
    val s = raw?.trim().orEmpty()
    if (s.isEmpty()) return null
    if (s.equals("transparent", ignoreCase = true)) return Color.TRANSPARENT
    val m = RGBA_REGEX.matchEntire(s)
    if (m != null) {
        val r = m.groupValues[1].toFloatOrNull()?.toInt()?.coerceIn(0, 255) ?: return null
        val g = m.groupValues[2].toFloatOrNull()?.toInt()?.coerceIn(0, 255) ?: return null
        val b = m.groupValues[3].toFloatOrNull()?.toInt()?.coerceIn(0, 255) ?: return null
        val aStr = m.groupValues[4]
        val a = if (aStr.isEmpty()) 255 else ((aStr.toFloatOrNull() ?: 1f).coerceIn(0f, 1f) * 255f).toInt()
        return Color.argb(a, r, g, b)
    }
    return runCatching { Color.parseColor(s) }.getOrNull()
}
