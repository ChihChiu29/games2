package com.stepparty.app.rn

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffColorFilter
import android.graphics.RectF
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

class PawSvgView(context: Context) : View(context) {
    private var currentXml: String? = null
    private var parsedSvg: SVG? = null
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
            runCatching { SVG.getFromString(xml) }.getOrNull()
        }
        invalidate()
    }

    fun setTintColorHex(colorHex: String?) {
        val parsed = parseCssOrHexColor(colorHex)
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
        scaleMode = mode?.lowercase()?.trim().orEmpty().ifBlank { "contain" }
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val svg = parsedSvg ?: return
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return

        runCatching {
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
