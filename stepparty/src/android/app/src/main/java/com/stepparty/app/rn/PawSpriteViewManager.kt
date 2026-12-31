package com.stepparty.app.rn

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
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
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import java.lang.ref.WeakReference
import java.util.concurrent.CopyOnWriteArrayList

/**
 * Native 2-frame running pet sprite ViewManager for bundled Android drawables
 * (`ic_char_<avatarId>_1` & `ic_char_<avatarId>_2`).
 *
 * Eliminates React `setState` + JS bridge traffic every 380ms across Party & Park
 * by driving the shared 2-frame clock + 2dp bounce entirely on Android's native UI loop
 * with an LRU-cached decoded bitmap pool.
 */
class PawSpriteViewManager : SimpleViewManager<PawSpriteView>() {
    override fun getName(): String = REACT_CLASS

    override fun createViewInstance(reactContext: ThemedReactContext): PawSpriteView =
        PawSpriteView(reactContext)

    @ReactProp(name = "avatarId")
    fun setAvatarId(view: PawSpriteView, avatarId: String?) {
        view.setAvatarId(avatarId)
    }

    @ReactProp(name = "animate", defaultBoolean = true)
    fun setAnimate(view: PawSpriteView, animate: Boolean) {
        view.setAnimate(animate)
    }

    @ReactProp(name = "silhouette", defaultBoolean = false)
    fun setSilhouette(view: PawSpriteView, silhouette: Boolean) {
        view.setSilhouette(silhouette)
    }

    companion object {
        const val REACT_CLASS = "PawSpriteView"
    }
}

private object PawSpriteRuntime {
    private const val TICK_MS = 380L
    private val mainHandler = Handler(Looper.getMainLooper())
    private val activeViews = CopyOnWriteArrayList<WeakReference<PawSpriteView>>()

    @Volatile
    var currentFrame: Int = 1
        private set

    private var clockRunning = false

    private val bitmapCacheKb: Int = run {
        val maxMemKb = (Runtime.getRuntime().maxMemory() / 1024L).toInt()
        (maxMemKb / 16).coerceIn(4 * 1024, 12 * 1024)
    }

    private val bitmapCache = object : LruCache<String, Bitmap>(bitmapCacheKb) {
        override fun sizeOf(key: String, value: Bitmap): Int =
            (value.allocationByteCount / 1024).coerceAtLeast(1)
    }

    private val resIdCache = LruCache<String, Int>(256)

    private val tickRunnable = object : Runnable {
        override fun run() {
            currentFrame = if (currentFrame == 1) 2 else 1
            var aliveCount = 0
            val iter = activeViews.iterator()
            while (iter.hasNext()) {
                val ref = iter.next()
                val v = ref.get()
                if (v == null || !v.isTickEligible()) {
                    activeViews.remove(ref)
                } else {
                    aliveCount++
                    v.invalidate()
                }
            }
            if (aliveCount > 0) {
                mainHandler.postDelayed(this, TICK_MS)
            } else {
                clockRunning = false
            }
        }
    }

    fun register(view: PawSpriteView) {
        for (ref in activeViews) {
            if (ref.get() === view) {
                ensureClockRunning()
                return
            }
        }
        activeViews.add(WeakReference(view))
        ensureClockRunning()
    }

    fun unregister(view: PawSpriteView) {
        for (ref in activeViews) {
            val v = ref.get()
            if (v == null || v === view) {
                activeViews.remove(ref)
            }
        }
        if (activeViews.isEmpty() && clockRunning) {
            mainHandler.removeCallbacks(tickRunnable)
            clockRunning = false
        }
    }

    private fun ensureClockRunning() {
        if (!clockRunning && activeViews.isNotEmpty()) {
            clockRunning = true
            mainHandler.postDelayed(tickRunnable, TICK_MS)
        }
    }

    fun getDrawableBitmap(context: Context, resName: String): Bitmap? {
        bitmapCache.get(resName)?.let { bmp ->
            if (!bmp.isRecycled) return bmp
        }
        val appCtx = context.applicationContext
        val cachedId = resIdCache.get(resName)
        val resId = if (cachedId != null) {
            cachedId
        } else {
            val lookedUp = appCtx.resources.getIdentifier(resName, "drawable", appCtx.packageName)
            resIdCache.put(resName, lookedUp)
            lookedUp
        }
        if (resId == 0) return null
        val decoded = runCatching {
            BitmapFactory.decodeResource(appCtx.resources, resId)
        }.getOrNull() ?: return null
        bitmapCache.put(resName, decoded)
        return decoded
    }
}

class PawSpriteView(context: Context) : View(context) {
    private val density = context.resources.displayMetrics.density
    private var safeAvatarId: String = "shiba"
    private var animateEnabled: Boolean = true
    private var silhouetteEnabled: Boolean = false
    private var frame1: Bitmap? = null
    private var frame2: Bitmap? = null
    private var windowVisible: Boolean = true

    private val normalPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val silhouettePaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply {
        colorFilter = PorterDuffColorFilter(Color.parseColor("#9E938B"), PorterDuff.Mode.SRC_ATOP)
        alpha = (0.55f * 255f).toInt()
    }
    private val dstRect = RectF()

    init {
        setWillNotDraw(false)
        loadBitmaps()
    }

    fun isTickEligible(): Boolean =
        animateEnabled && isAttachedToWindow && windowVisible && isShown

    fun setAvatarId(rawId: String?) {
        val cleaned = rawId.orEmpty().replace(Regex("[^a-zA-Z0-9_]"), "")
        val resolved = if (cleaned.isEmpty() || cleaned == "custom") "shiba" else cleaned
        if (resolved == safeAvatarId && frame1 != null) return
        safeAvatarId = resolved
        loadBitmaps()
        invalidate()
    }

    fun setAnimate(animate: Boolean) {
        if (animateEnabled == animate) return
        animateEnabled = animate
        syncRegistration()
        invalidate()
    }

    fun setSilhouette(silhouette: Boolean) {
        if (silhouetteEnabled == silhouette) return
        silhouetteEnabled = silhouette
        invalidate()
    }

    private fun loadBitmaps() {
        frame1 = PawSpriteRuntime.getDrawableBitmap(context, "ic_char_${safeAvatarId}_1")
            ?: PawSpriteRuntime.getDrawableBitmap(context, "ic_char_shiba_1")
        frame2 = PawSpriteRuntime.getDrawableBitmap(context, "ic_char_${safeAvatarId}_2")
            ?: frame1
    }

    private fun syncRegistration() {
        if (isTickEligible()) {
            PawSpriteRuntime.register(this)
        } else {
            PawSpriteRuntime.unregister(this)
        }
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        windowVisible = windowVisibility == VISIBLE
        syncRegistration()
    }

    override fun onDetachedFromWindow() {
        PawSpriteRuntime.unregister(this)
        super.onDetachedFromWindow()
    }

    override fun onWindowVisibilityChanged(visibility: Int) {
        super.onWindowVisibilityChanged(visibility)
        windowVisible = visibility == VISIBLE
        syncRegistration()
    }

    override fun onVisibilityChanged(changedView: View, visibility: Int) {
        super.onVisibilityChanged(changedView, visibility)
        syncRegistration()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return

        val activeFrame = if (animateEnabled) PawSpriteRuntime.currentFrame else 1
        val bmp = if (activeFrame == 2) (frame2 ?: frame1) else frame1
        if (bmp == null || bmp.isRecycled) return

        val bw = bmp.width.toFloat()
        val bh = bmp.height.toFloat()
        if (bw <= 0f || bh <= 0f) return

        // Reserve 2dp vertical headroom so the 2dp running bounce never clips the top edge
        val bounceRoomPx = if (animateEnabled) 2f * density else 0f
        val availH = (h - bounceRoomPx).coerceAtLeast(1f)
        val scale = minOf(w / bw, availH / bh)
        val dw = bw * scale
        val dh = bh * scale
        val dx = (w - dw) * 0.5f
        val bounceOffset = if (animateEnabled && activeFrame == 2) 0f else bounceRoomPx
        val dy = (availH - dh) * 0.5f + bounceOffset

        dstRect.set(dx, dy, dx + dw, dy + dh)
        canvas.drawBitmap(bmp, null, dstRect, if (silhouetteEnabled) silhouettePaint else normalPaint)
    }
}
