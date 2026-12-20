package com.stepparty.app.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import android.widget.RemoteViews
import com.stepparty.app.MainActivity
import com.stepparty.app.R
import com.stepparty.app.data.BundledSkins
import com.stepparty.app.data.PresetAvatars
import com.stepparty.app.ui.theme.AppLanguage
import java.text.NumberFormat
import java.util.Locale

/**
 * Lightweight 4×1 resizable Android Home Screen Widget for PawParty.
 * Displays the player's equipped pet sprite, current room rank badge, today's steps,
 * and weekly Party score. Tapping opens PawParty directly.
 */
class PawPartyWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray,
    ) {
        for (widgetId in appWidgetIds) {
            updateAppWidget(context, appWidgetManager, widgetId)
        }
    }

    companion object {
        private const val MAX_WIDGET_BITMAP_PX = 160

        fun requestUpdate(context: Context) {
            val appCtx = context.applicationContext
            val manager = AppWidgetManager.getInstance(appCtx) ?: return
            val ids = manager.getAppWidgetIds(ComponentName(appCtx, PawPartyWidgetProvider::class.java))
            if (ids.isEmpty()) return
            for (id in ids) {
                updateAppWidget(appCtx, manager, id)
            }
        }

        internal fun formatRankBadge(rank: Int, roomId: String, isZh: Boolean): String {
            val rankText = when (rank) {
                1 -> "👑 #1"
                2 -> "🥈 #2"
                3 -> "🥉 #3"
                in 4..Int.MAX_VALUE -> "#$rank"
                else -> if (isZh) "🐾 派對" else "🐾 Party"
            }
            return if (roomId.isNotBlank()) "$rankText · $roomId" else rankText
        }

        internal fun formatStepsLine(todaySteps: Int, weeklySteps: Int, isZh: Boolean): String {
            val fmt = NumberFormat.getNumberInstance(Locale.US)
            val t = fmt.format(todaySteps.coerceAtLeast(0))
            val w = fmt.format(weeklySteps.coerceAtLeast(0))
            return if (isZh) "👣 今日 $t · 本週 $w" else "👣 Today $t · Week $w"
        }

        private fun updateAppWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int,
        ) {
            val snap = PawPartyWidgetStore.load(context)
            val lang = AppLanguage.resolve(snap.languageCode)
            val isZh = lang == AppLanguage.ZH

            val views = RemoteViews(context.packageName, R.layout.widget_pawparty)
            val titleText = if (isZh) "爪步派對" else "PawParty"
            views.setTextViewText(R.id.widget_title, titleText)
            views.setTextViewText(R.id.widget_rank_badge, formatRankBadge(snap.rank, snap.roomId, isZh))
            views.setTextViewText(R.id.widget_steps_line, formatStepsLine(snap.todaySteps, snap.weeklySteps, isZh))

            val customBmp = if (snap.avatarType == "custom" && !snap.avatarBase64.isNullOrBlank()) {
                decodeSafeWidgetBitmap(snap.avatarBase64)
            } else {
                null
            }
            if (customBmp != null) {
                views.setImageViewBitmap(R.id.widget_pet_icon, customBmp)
            } else {
                val bundledResId = BundledSkins.bundledFramesFor(snap.avatarId)?.first
                    ?: PresetAvatars.all.firstOrNull { it.id == snap.avatarId }?.frame1
                if (bundledResId != null) {
                    views.setImageViewResource(R.id.widget_pet_icon, bundledResId)
                } else {
                    val remoteBmp = PawPartyWidgetStore.loadCachedRemoteBitmap(context, snap.avatarFrame1Url)
                    if (remoteBmp != null) {
                        views.setImageViewBitmap(R.id.widget_pet_icon, remoteBmp)
                    } else {
                        views.setImageViewResource(R.id.widget_pet_icon, R.drawable.ic_char_shiba_1)
                    }
                }
            }

            val launchIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pendingIntent = PendingIntent.getActivity(
                context,
                appWidgetId,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            views.setOnClickPendingIntent(R.id.widget_root, pendingIntent)

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }

        private fun decodeSafeWidgetBitmap(b64: String): Bitmap? = runCatching {
            val bytes = Base64.decode(b64, Base64.DEFAULT)
            val raw = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return null
            if (raw.width <= MAX_WIDGET_BITMAP_PX && raw.height <= MAX_WIDGET_BITMAP_PX) {
                raw
            } else {
                val scaled = Bitmap.createScaledBitmap(raw, MAX_WIDGET_BITMAP_PX, MAX_WIDGET_BITMAP_PX, true)
                if (scaled !== raw) raw.recycle()
                scaled
            }
        }.getOrNull()
    }
}
