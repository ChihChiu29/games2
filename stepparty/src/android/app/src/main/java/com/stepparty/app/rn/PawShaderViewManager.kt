package com.stepparty.app.rn

import android.content.Context
import android.graphics.RenderEffect
import android.graphics.RuntimeShader
import android.os.Build
import android.util.Log
import android.view.View
import android.widget.FrameLayout
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.ViewGroupManager
import com.facebook.react.uimanager.annotations.ReactProp
import org.json.JSONArray
import org.json.JSONObject

/**
 * Shared AGSL RuntimeShader helper (Android 13+ / API 33+).
 * Used by both `screen.setShader` RPC (whole-window effect) and `PawShaderView` (per-subtree effect)
 * so OTA JS can supply arbitrary AGSL shader code + uniforms without future APK rebuilds.
 */
object AgslShaderHelper {
    private const val TAG = "PawAgslShader"
    private const val TAG_KEY_LISTENER = 0x50415753 // "PAWS"

    const val DEFAULT_PIXEL_AGSL = """
        uniform shader content;
        uniform float2 iResolution;
        uniform float pixelSize;
        uniform float colorLevels;
        uniform float scanlineAlpha;
        uniform float alphaCutoff;

        half4 main(float2 fragCoord) {
            float ps = max(1.0, pixelSize);
            float2 cell = floor(fragCoord / ps);
            float2 sampleCoord = clamp((cell + 0.5) * ps, float2(0.0), max(float2(1.0), iResolution - 1.0));
            half4 col = content.eval(sampleCoord);

            if (alphaCutoff > 0.001 && float(col.a) < alphaCutoff) {
                return half4(0.0);
            }

            if (col.a > 0.01 && colorLevels > 1.5) {
                float3 unpremul = clamp(float3(col.rgb) / float(col.a), 0.0, 1.0);
                float lv = colorLevels - 1.0;
                float2 b = mod(cell, 4.0);
                float idx = b.x + b.y * 4.0;
                float dither = (mod(idx * 5.0 + b.y * 3.0, 16.0) / 16.0 - 0.5) / lv;
                float3 quant = clamp(floor((unpremul + dither) * lv + 0.5) / lv, 0.0, 1.0);
                col.rgb = half3(quant * float(col.a));
            }

            if (scanlineAlpha > 0.001) {
                float scan = mod(cell.y, 2.0);
                col.rgb *= half(1.0 - scan * scanlineAlpha);
            }
            return col;
        }
    """

    data class ApplyResult(
        val ok: Boolean,
        val applied: Boolean,
        val supported: Boolean,
        val error: String? = null,
    )

    fun clearEffect(view: View) {
        val oldListener = view.getTag(TAG_KEY_LISTENER) as? View.OnLayoutChangeListener
        if (oldListener != null) {
            view.removeOnLayoutChangeListener(oldListener)
            view.setTag(TAG_KEY_LISTENER, null)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            runCatching { view.setRenderEffect(null) }
        }
    }

    fun applyEffect(
        view: View,
        enabled: Boolean,
        agslSource: String?,
        inputName: String = "content",
        uniforms: JSONObject? = null,
    ): ApplyResult {
        if (!enabled) {
            clearEffect(view)
            return ApplyResult(
                ok = true,
                applied = false,
                supported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU,
            )
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            clearEffect(view)
            return ApplyResult(ok = true, applied = false, supported = false)
        }
        val source = agslSource?.trim().takeUnless { it.isNullOrEmpty() } ?: DEFAULT_PIXEL_AGSL
        val input = inputName.trim().ifEmpty { "content" }
        return try {
            clearEffect(view)
            val shader = RuntimeShader(source)
            applyUniforms(shader, view.width.toFloat(), view.height.toFloat(), uniforms)
            view.setRenderEffect(RenderEffect.createRuntimeShaderEffect(shader, input))

            // Keep iResolution synced on layout/rotation changes
            val listener = View.OnLayoutChangeListener { v, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom ->
                val w = (right - left).toFloat()
                val h = (bottom - top).toFloat()
                val ow = (oldRight - oldLeft).toFloat()
                val oh = (oldBottom - oldTop).toFloat()
                if (w > 0f && h > 0f && (w != ow || h != oh)) {
                    runCatching {
                        val updated = RuntimeShader(source)
                        applyUniforms(updated, w, h, uniforms)
                        v.setRenderEffect(RenderEffect.createRuntimeShaderEffect(updated, input))
                    }
                }
            }
            view.addOnLayoutChangeListener(listener)
            view.setTag(TAG_KEY_LISTENER, listener)
            ApplyResult(ok = true, applied = true, supported = true)
        } catch (t: Throwable) {
            Log.w(TAG, "Failed to apply AGSL shader: ${t.message}")
            clearEffect(view)
            ApplyResult(ok = false, applied = false, supported = true, error = t.message ?: "shader_error")
        }
    }

    private fun applyUniforms(shader: RuntimeShader, widthPx: Float, heightPx: Float, uniforms: JSONObject?) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        val w = widthPx.coerceAtLeast(1f)
        val h = heightPx.coerceAtLeast(1f)
        runCatching { shader.setFloatUniform("iResolution", w, h) }
        if (uniforms == null) return
        val keys = uniforms.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            val v = uniforms.opt(k) ?: continue
            runCatching {
                when (v) {
                    is Number -> shader.setFloatUniform(k, v.toFloat())
                    is JSONArray -> {
                        when (v.length()) {
                            1 -> shader.setFloatUniform(k, v.optDouble(0, 0.0).toFloat())
                            2 -> shader.setFloatUniform(
                                k,
                                v.optDouble(0, 0.0).toFloat(),
                                v.optDouble(1, 0.0).toFloat(),
                            )
                            3 -> shader.setFloatUniform(
                                k,
                                v.optDouble(0, 0.0).toFloat(),
                                v.optDouble(1, 0.0).toFloat(),
                                v.optDouble(2, 0.0).toFloat(),
                            )
                            4 -> shader.setFloatUniform(
                                k,
                                v.optDouble(0, 0.0).toFloat(),
                                v.optDouble(1, 0.0).toFloat(),
                                v.optDouble(2, 0.0).toFloat(),
                                v.optDouble(3, 0.0).toFloat(),
                            )
                        }
                    }
                }
            }
        }
    }
}

/**
 * Native ViewGroup wrapper that applies an OTA-supplied AGSL RuntimeShader RenderEffect
 * to any child React Native subtree (e.g., PetSprite, PostcardView, or full screen).
 * Gracefully passes children through unmodified on Android 12 and below.
 */
class PawShaderViewManager : ViewGroupManager<PawShaderView>() {
    override fun getName(): String = REACT_CLASS

    override fun createViewInstance(reactContext: ThemedReactContext): PawShaderView =
        PawShaderView(reactContext)

    @ReactProp(name = "enabled", defaultBoolean = false)
    fun setEnabled(view: PawShaderView, enabled: Boolean) {
        view.setShaderEnabled(enabled)
    }

    @ReactProp(name = "agsl")
    fun setAgsl(view: PawShaderView, agsl: String?) {
        view.setAgslSource(agsl)
    }

    @ReactProp(name = "inputName")
    fun setInputName(view: PawShaderView, inputName: String?) {
        view.setInputName(inputName)
    }

    @ReactProp(name = "uniformsJson")
    fun setUniformsJson(view: PawShaderView, uniformsJson: String?) {
        view.setUniformsJson(uniformsJson)
    }

    override fun onAfterUpdateTransaction(view: PawShaderView) {
        super.onAfterUpdateTransaction(view)
        view.syncShader()
    }

    companion object {
        const val REACT_CLASS = "PawShaderView"
    }
}

class PawShaderView(context: Context) : FrameLayout(context) {
    private var shaderEnabled: Boolean = false
    private var agslSource: String? = null
    private var inputName: String = "content"
    private var uniformsJson: String? = null
    private var dirty: Boolean = false

    fun setShaderEnabled(enabled: Boolean) {
        if (shaderEnabled != enabled) {
            shaderEnabled = enabled
            dirty = true
        }
    }

    fun setAgslSource(agsl: String?) {
        if (agslSource != agsl) {
            agslSource = agsl
            dirty = true
        }
    }

    fun setInputName(name: String?) {
        val clean = name?.trim().takeUnless { it.isNullOrEmpty() } ?: "content"
        if (inputName != clean) {
            inputName = clean
            dirty = true
        }
    }

    fun setUniformsJson(json: String?) {
        if (uniformsJson != json) {
            uniformsJson = json
            dirty = true
        }
    }

    fun syncShader() {
        if (!dirty) return
        dirty = false
        val parsedUniforms = uniformsJson?.takeIf { it.isNotBlank() }?.let {
            runCatching { JSONObject(it) }.getOrNull()
        }
        AgslShaderHelper.applyEffect(
            view = this,
            enabled = shaderEnabled,
            agslSource = agslSource,
            inputName = inputName,
            uniforms = parsedUniforms,
        )
    }

    override fun onDetachedFromWindow() {
        AgslShaderHelper.clearEffect(this)
        super.onDetachedFromWindow()
    }
}
