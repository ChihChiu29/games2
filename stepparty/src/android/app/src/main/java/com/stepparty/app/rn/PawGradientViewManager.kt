package com.stepparty.app.rn

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.SweepGradient
import android.view.View
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin

/**
 * Native multi-stop Gradient + optional Paper Grain ViewManager (pure Android Canvas).
 * Unlocks linear/radial/sweep gradients, glass sheens, rainbow bars, and tactile grain via OTA.
 */
class PawGradientViewManager : SimpleViewManager<PawGradientView>() {
    override fun getName(): String = REACT_CLASS

    override fun createViewInstance(reactContext: ThemedReactContext): PawGradientView =
        PawGradientView(reactContext)

    @ReactProp(name = "colors")
    fun setColors(view: PawGradientView, colorsCsv: String?) {
        view.setColorsCsv(colorsCsv)
    }

    @ReactProp(name = "stops")
    fun setStops(view: PawGradientView, stopsCsv: String?) {
        view.setStopsCsv(stopsCsv)
    }

    @ReactProp(name = "angle", defaultFloat = 135f)
    fun setAngle(view: PawGradientView, angle: Float) {
        view.setAngleDeg(angle)
    }

    @ReactProp(name = "mode")
    fun setMode(view: PawGradientView, mode: String?) {
        view.setGradientMode(mode)
    }

    @ReactProp(name = "cornerRadius", defaultFloat = 0f)
    fun setCornerRadius(view: PawGradientView, radiusDp: Float) {
        view.setCornerRadiusDp(radiusDp)
    }

    @ReactProp(name = "strokeWidth", defaultFloat = 0f)
    fun setStrokeWidth(view: PawGradientView, widthDp: Float) {
        view.setStrokeWidthDp(widthDp)
    }

    @ReactProp(name = "strokeColor")
    fun setStrokeColor(view: PawGradientView, colorHex: String?) {
        view.setStrokeColorHex(colorHex)
    }

    @ReactProp(name = "noiseAlpha", defaultFloat = 0f)
    fun setNoiseAlpha(view: PawGradientView, alpha: Float) {
        view.setNoiseAlpha(alpha)
    }

    companion object {
        const val REACT_CLASS = "PawGradientView"
    }
}

class PawGradientView(context: Context) : View(context) {
    private val density = context.resources.displayMetrics.density
    private var colors: IntArray = intArrayOf(Color.TRANSPARENT, Color.TRANSPARENT)
    private var stops: FloatArray? = null
    private var angleDeg: Float = 135f
    private var mode: String = "linear"
    private var cornerRadiusPx: Float = 0f
    private var strokeWidthPx: Float = 0f
    private var strokeColor: Int = Color.TRANSPARENT
    private var noiseAlpha: Float = 0f

    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val noisePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val rect = RectF()
    private var shaderDirty = true

    init {
        setWillNotDraw(false)
    }

    fun setColorsCsv(csv: String?) {
        // Split on commas outside parentheses so rgba(r,g,b,a) entries are preserved intact
        val tokens = mutableListOf<String>()
        val raw = csv.orEmpty()
        var depth = 0
        var start = 0
        for (i in raw.indices) {
            when (raw[i]) {
                '(' -> depth++
                ')' -> if (depth > 0) depth--
                ',' -> if (depth == 0) {
                    tokens.add(raw.substring(start, i))
                    start = i + 1
                }
            }
        }
        if (start <= raw.length) tokens.add(raw.substring(start))
        val parsed = tokens.mapNotNull { parseCssOrHexColor(it) }
        colors = when {
            parsed.isEmpty() -> intArrayOf(Color.TRANSPARENT, Color.TRANSPARENT)
            parsed.size == 1 -> intArrayOf(parsed[0], parsed[0])
            else -> parsed.toIntArray()
        }
        shaderDirty = true
        invalidate()
    }

    fun setStopsCsv(csv: String?) {
        val parsed = csv.orEmpty()
            .split(",")
            .mapNotNull { it.trim().toFloatOrNull()?.coerceIn(0f, 1f) }
        stops = if (parsed.size >= 2) parsed.toFloatArray() else null
        shaderDirty = true
        invalidate()
    }

    fun setAngleDeg(angle: Float) {
        if (angleDeg != angle) {
            angleDeg = angle
            shaderDirty = true
            invalidate()
        }
    }

    fun setGradientMode(nextMode: String?) {
        val normalized = nextMode?.lowercase()?.trim().orEmpty().ifBlank { "linear" }
        if (mode != normalized) {
            mode = normalized
            shaderDirty = true
            invalidate()
        }
    }

    fun setCornerRadiusDp(dp: Float) {
        cornerRadiusPx = dp.coerceAtLeast(0f) * density
        invalidate()
    }

    fun setStrokeWidthDp(dp: Float) {
        strokeWidthPx = dp.coerceAtLeast(0f) * density
        strokePaint.strokeWidth = strokeWidthPx
        invalidate()
    }

    fun setStrokeColorHex(hex: String?) {
        strokeColor = parseCssOrHexColor(hex) ?: Color.TRANSPARENT
        strokePaint.color = strokeColor
        invalidate()
    }

    fun setNoiseAlpha(alpha: Float) {
        noiseAlpha = alpha.coerceIn(0f, 1f)
        if (noiseAlpha > 0f && noisePaint.shader == null) {
            noisePaint.shader = sharedNoiseShader()
        }
        noisePaint.alpha = (noiseAlpha * 255f).toInt().coerceIn(0, 255)
        invalidate()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        shaderDirty = true
    }

    private fun rebuildShader(w: Float, h: Float) {
        val validStops = stops?.takeIf { it.size == colors.size }
        fillPaint.shader = when (mode) {
            "radial" -> RadialGradient(
                w * 0.5f,
                h * 0.5f,
                max(w, h) * 0.55f,
                colors,
                validStops,
                Shader.TileMode.CLAMP,
            )
            "sweep" -> SweepGradient(w * 0.5f, h * 0.5f, colors, validStops)
            else -> {
                val rad = Math.toRadians((angleDeg - 90f).toDouble())
                val dx = cos(rad).toFloat() * w * 0.5f
                val dy = sin(rad).toFloat() * h * 0.5f
                val cx = w * 0.5f
                val cy = h * 0.5f
                LinearGradient(cx - dx, cy - dy, cx + dx, cy + dy, colors, validStops, Shader.TileMode.CLAMP)
            }
        }
        shaderDirty = false
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return

        if (shaderDirty) rebuildShader(w, h)

        val inset = strokeWidthPx * 0.5f
        rect.set(inset, inset, w - inset, h - inset)
        if (cornerRadiusPx > 0f) {
            canvas.drawRoundRect(rect, cornerRadiusPx, cornerRadiusPx, fillPaint)
            if (noiseAlpha > 0f) {
                canvas.drawRoundRect(rect, cornerRadiusPx, cornerRadiusPx, noisePaint)
            }
            if (strokeWidthPx > 0f && Color.alpha(strokeColor) > 0) {
                canvas.drawRoundRect(rect, cornerRadiusPx, cornerRadiusPx, strokePaint)
            }
        } else {
            canvas.drawRect(rect, fillPaint)
            if (noiseAlpha > 0f) {
                canvas.drawRect(rect, noisePaint)
            }
            if (strokeWidthPx > 0f && Color.alpha(strokeColor) > 0) {
                canvas.drawRect(rect, strokePaint)
            }
        }
    }

    companion object {
        @Volatile
        private var cachedNoiseShader: BitmapShader? = null

        private fun sharedNoiseShader(): BitmapShader {
            cachedNoiseShader?.let { return it }
            synchronized(this) {
                cachedNoiseShader?.let { return it }
                val size = 96
                val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
                var seed = 0x5A17C3u
                val pixels = IntArray(size * size)
                for (i in pixels.indices) {
                    seed = seed * 1664525u + 1013904223u
                    val v = ((seed shr 24) and 0xFFu).toInt()
                    val shade = if (v > 128) 255 else 0
                    val a = ((v and 0x3F) + 12).coerceAtMost(96)
                    pixels[i] = Color.argb(a, shade, shade, shade)
                }
                bmp.setPixels(pixels, 0, size, 0, 0, size, size)
                val shader = BitmapShader(bmp, Shader.TileMode.REPEAT, Shader.TileMode.REPEAT)
                cachedNoiseShader = shader
                return shader
            }
        }
    }
}
