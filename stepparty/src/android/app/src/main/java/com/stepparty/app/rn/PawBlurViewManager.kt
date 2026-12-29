package com.stepparty.app.rn

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.RenderEffect
import android.graphics.Shader
import android.os.Build
import android.view.View
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

/**
 * Native Frosted-Glass / Blur surface ViewManager.
 * Uses Android 12+ RenderEffect blur when available and renders a clean translucent
 * tinted-glass surface with top specular sheen on all Android versions (API 26+).
 */
class PawBlurViewManager : SimpleViewManager<PawBlurView>() {
    override fun getName(): String = REACT_CLASS

    override fun createViewInstance(reactContext: ThemedReactContext): PawBlurView =
        PawBlurView(reactContext)

    @ReactProp(name = "blurRadius", defaultFloat = 16f)
    fun setBlurRadius(view: PawBlurView, radiusDp: Float) {
        view.setBlurRadiusDp(radiusDp)
    }

    @ReactProp(name = "tintColor")
    fun setTintColor(view: PawBlurView, colorHex: String?) {
        view.setTintColorHex(colorHex)
    }

    @ReactProp(name = "cornerRadius", defaultFloat = 16f)
    fun setCornerRadius(view: PawBlurView, radiusDp: Float) {
        view.setCornerRadiusDp(radiusDp)
    }

    @ReactProp(name = "borderColor")
    fun setBorderColor(view: PawBlurView, colorHex: String?) {
        view.setBorderColorHex(colorHex)
    }

    @ReactProp(name = "borderWidth", defaultFloat = 1f)
    fun setBorderWidth(view: PawBlurView, widthDp: Float) {
        view.setBorderWidthDp(widthDp)
    }

    @ReactProp(name = "sheenAlpha", defaultFloat = 0.22f)
    fun setSheenAlpha(view: PawBlurView, alpha: Float) {
        view.setSheenAlpha(alpha)
    }

    companion object {
        const val REACT_CLASS = "PawBlurView"
    }
}

class PawBlurView(context: Context) : View(context) {
    private val density = context.resources.displayMetrics.density
    private var blurRadiusPx: Float = 16f * density
    private var cornerRadiusPx: Float = 16f * density
    private var borderWidthPx: Float = 1f * density
    private var sheenAlpha: Float = 0.22f

    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
        color = Color.argb(204, 255, 250, 244)
    }
    private val sheenPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
    }
    private val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        color = Color.argb(180, 255, 255, 255)
        strokeWidth = borderWidthPx
    }
    private val rect = RectF()
    private var sheenDirty = true

    init {
        setWillNotDraw(false)
        applyRenderEffect()
    }

    fun setBlurRadiusDp(dp: Float) {
        blurRadiusPx = dp.coerceIn(0f, 64f) * density
        applyRenderEffect()
        invalidate()
    }

    fun setTintColorHex(hex: String?) {
        fillPaint.color = parseCssOrHexColor(hex) ?: Color.argb(204, 255, 250, 244)
        invalidate()
    }

    fun setCornerRadiusDp(dp: Float) {
        cornerRadiusPx = dp.coerceAtLeast(0f) * density
        invalidate()
    }

    fun setBorderColorHex(hex: String?) {
        borderPaint.color = parseCssOrHexColor(hex) ?: Color.TRANSPARENT
        invalidate()
    }

    fun setBorderWidthDp(dp: Float) {
        borderWidthPx = dp.coerceAtLeast(0f) * density
        borderPaint.strokeWidth = borderWidthPx
        invalidate()
    }

    fun setSheenAlpha(alpha: Float) {
        sheenAlpha = alpha.coerceIn(0f, 1f)
        sheenDirty = true
        invalidate()
    }

    private fun applyRenderEffect() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (blurRadiusPx > 0.5f) {
                runCatching {
                    setRenderEffect(
                        RenderEffect.createBlurEffect(
                            blurRadiusPx * 0.25f,
                            blurRadiusPx * 0.25f,
                            Shader.TileMode.CLAMP,
                        )
                    )
                }
            } else {
                setRenderEffect(null)
            }
        }
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        sheenDirty = true
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return

        if (sheenDirty && sheenAlpha > 0f) {
            val topAlpha = (sheenAlpha * 255f).toInt().coerceIn(0, 255)
            sheenPaint.shader = LinearGradient(
                0f, 0f, 0f, h * 0.55f,
                intArrayOf(Color.argb(topAlpha, 255, 255, 255), Color.TRANSPARENT),
                floatArrayOf(0f, 1f),
                Shader.TileMode.CLAMP,
            )
            sheenDirty = false
        }

        val inset = borderWidthPx * 0.5f
        rect.set(inset, inset, w - inset, h - inset)
        canvas.drawRoundRect(rect, cornerRadiusPx, cornerRadiusPx, fillPaint)
        if (sheenAlpha > 0f) {
            canvas.drawRoundRect(rect, cornerRadiusPx, cornerRadiusPx, sheenPaint)
        }
        if (borderWidthPx > 0f && Color.alpha(borderPaint.color) > 0) {
            canvas.drawRoundRect(rect, cornerRadiusPx, cornerRadiusPx, borderPaint)
        }
    }
}
