package com.stepparty.app.rn

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffColorFilter
import android.graphics.RectF
import android.os.Handler
import android.os.Looper
import android.util.LruCache
import android.view.View
import com.caverock.androidsvg.PreserveAspectRatio
import com.caverock.androidsvg.SVG
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/**
 * Native SVG ViewManager backed by AndroidSVG (pure Java/AAR, zero NDK).
 * Allows OTA JS bundles to render arbitrary inline <svg> markup: organic hand-drawn
 * borders, kawaii stickers, wavy dividers, custom icons, curved gauges, etc.
 *
 * Includes two process-wide LRU caches + off-main-thread background rasterization:
 * 1) Parsed SVG cache (avoids repeated XML parsing for shared theme shapes/badges)
 * 2) Rasterized Bitmap cache keyed by (xml hash/length, width, height, scaleMode, tint)
 *    so repeated draws & scrolls blit a pre-rendered bitmap in <0.1ms.
 * 3) Cache misses parse & rasterize on a background worker pool and postInvalidate(),
 *    eliminating UI-thread frame drops on cold screens and fast scrolls.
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
        (maxMemKb / 10).coerceIn(6 * 1024, 24 * 1024)
    }

    private val bitmapCache = object : LruCache<String, Bitmap>(bitmapCacheKb) {
        override fun sizeOf(key: String, value: Bitmap): Int =
            (value.allocationByteCount / 1024).coerceAtLeast(1)
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private val workerPool = Executors.newFixedThreadPool(2) { r ->
        Thread(r, "PawSvgWorker").apply {
            isDaemon = true
            priority = Thread.NORM_PRIORITY - 1
        }
    }

    // Coalesce concurrent requests for the same bitmap key so multiple cards of the
    // same size share a single background rasterization pass.
    private val inFlightWaiters = ConcurrentHashMap<String, MutableList<(Boolean) -> Unit>>()
    private val inFlightParseWaiters = ConcurrentHashMap<String, MutableList<(SVG?) -> Unit>>()

    fun getParsedCached(xml: String): SVG? = parsedSvgCache.get(xml)

    fun getOrParseSync(xml: String): SVG? {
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
        return "${xml.hashCode()}_${head.hashCode()}_${xml.length}_${w}x${h}_${scaleMode}_${tintColor ?: "none"}"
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

    fun renderSvgOntoCanvas(
        canvas: Canvas,
        svg: SVG,
        w: Float,
        h: Float,
        scaleMode: String,
        tintColorInt: Int?,
    ) {
        val par = when (scaleMode) {
            "cover" -> PreserveAspectRatio.FULLSCREEN
            "stretch" -> PreserveAspectRatio.STRETCH
            else -> PreserveAspectRatio.LETTERBOX
        }
        synchronized(svg) {
            svg.setDocumentWidth(w)
            svg.setDocumentHeight(h)
            svg.documentPreserveAspectRatio = par
            if (tintColorInt != null) {
                val tp = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    colorFilter = PorterDuffColorFilter(tintColorInt, PorterDuff.Mode.SRC_IN)
                }
                val saveCount = canvas.saveLayer(RectF(0f, 0f, w, h), tp)
                try {
                    svg.renderToCanvas(canvas)
                } finally {
                    canvas.restoreToCount(saveCount)
                }
            } else {
                svg.renderToCanvas(canvas)
            }
        }
    }

    fun rasterizeAsync(
        key: String,
        xml: String,
        w: Int,
        h: Int,
        scaleMode: String,
        tintColorInt: Int?,
        onReady: (Boolean) -> Unit,
    ) {
        var shouldSubmit = false
        synchronized(inFlightWaiters) {
            val existing = inFlightWaiters[key]
            if (existing != null) {
                existing.add(onReady)
            } else {
                inFlightWaiters[key] = mutableListOf(onReady)
                shouldSubmit = true
            }
        }
        if (!shouldSubmit) return

        workerPool.execute {
            var ok = false
            try {
                if (getBitmap(key) != null) {
                    ok = true
                } else {
                    val svg = getOrParseSync(xml)
                    if (svg != null) {
                        ok = runCatching {
                            val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                            val offscreen = Canvas(bmp)
                            renderSvgOntoCanvas(offscreen, svg, w.toFloat(), h.toFloat(), scaleMode, tintColorInt)
                            bitmapCache.put(key, bmp)
                            true
                        }.getOrDefault(false)
                    }
                }
            } finally {
                val callbacks = synchronized(inFlightWaiters) {
                    inFlightWaiters.remove(key)
                }
                if (!callbacks.isNullOrEmpty()) {
                    val succeeded = ok
                    mainHandler.post {
                        callbacks.forEach { it(succeeded) }
                    }
                }
            }
        }
    }

    fun parseAsync(xml: String, onReady: (SVG?) -> Unit) {
        var shouldSubmit = false
        synchronized(inFlightParseWaiters) {
            val existing = inFlightParseWaiters[xml]
            if (existing != null) {
                existing.add(onReady)
            } else {
                inFlightParseWaiters[xml] = mutableListOf(onReady)
                shouldSubmit = true
            }
        }
        if (!shouldSubmit) return

        workerPool.execute {
            var svg: SVG? = null
            try {
                svg = getOrParseSync(xml)
            } finally {
                val callbacks = synchronized(inFlightParseWaiters) {
                    inFlightParseWaiters.remove(xml)
                }
                if (!callbacks.isNullOrEmpty()) {
                    val result = svg
                    mainHandler.post {
                        callbacks.forEach { it(result) }
                    }
                }
            }
        }
    }
}

class PawSvgView(context: Context) : View(context) {
    private var currentXml: String? = null
    private var parsedSvg: SVG? = null
    private var tintColorInt: Int? = null
    private var scaleMode: String = "contain"
    private var lastRequestedKey: String? = null

    init {
        setWillNotDraw(false)
    }

    fun setSvgXml(xml: String?) {
        if (xml == currentXml) return
        currentXml = xml
        lastRequestedKey = null
        if (xml.isNullOrBlank()) {
            parsedSvg = null
            invalidate()
            return
        }
        val cachedSvg = PawSvgCache.getParsedCached(xml)
        parsedSvg = cachedSvg
        if (cachedSvg == null && (width <= 0 || height <= 0)) {
            // Warm the parsed SVG cache on a worker thread before layout completes
            PawSvgCache.parseAsync(xml) { svg ->
                if (currentXml == xml) {
                    parsedSvg = svg
                    invalidate()
                }
            }
        } else {
            invalidate()
        }
    }

    fun setTintColorHex(colorHex: String?) {
        val parsed = parseCssOrHexColor(colorHex)
        if (parsed == tintColorInt) return
        tintColorInt = parsed
        lastRequestedKey = null
        invalidate()
    }

    fun setScaleMode(mode: String?) {
        val normalized = mode?.lowercase()?.trim().orEmpty().ifBlank { "contain" }
        if (normalized == scaleMode) return
        scaleMode = normalized
        lastRequestedKey = null
        invalidate()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        if (w != oldw || h != oldh) {
            lastRequestedKey = null
        }
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        lastRequestedKey = null
        if (!currentXml.isNullOrBlank()) {
            invalidate()
        }
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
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
                if (lastRequestedKey != key) {
                    lastRequestedKey = key
                    PawSvgCache.rasterizeAsync(key, xml, wi, hi, scaleMode, tintColorInt) { succeeded ->
                        if (succeeded && lastRequestedKey == key) {
                            // Clear so future LRU evictions re-rasterize cleanly
                            lastRequestedKey = null
                        }
                        if (succeeded && currentXml == xml && width == wi && height == hi && isAttachedToWindow) {
                            invalidate()
                        }
                    }
                }
                return
            }

            // Oversized SVG (>1400px or >4MB bitmap): direct render once parsed
            val svg = parsedSvg ?: PawSvgCache.getParsedCached(xml)
            if (svg != null) {
                parsedSvg = svg
                PawSvgCache.renderSvgOntoCanvas(canvas, svg, wi.toFloat(), hi.toFloat(), scaleMode, tintColorInt)
            } else if (lastRequestedKey != xml) {
                lastRequestedKey = xml
                PawSvgCache.parseAsync(xml) { loaded ->
                    if (loaded != null && lastRequestedKey == xml) {
                        lastRequestedKey = null
                    }
                    if (currentXml == xml && loaded != null) {
                        parsedSvg = loaded
                        if (isAttachedToWindow) invalidate()
                    }
                }
            }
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
