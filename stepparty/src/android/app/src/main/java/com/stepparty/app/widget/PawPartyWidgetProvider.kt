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
import android.view.View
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
        private const val MAX_WIDGET_BITMAP_PX = 220

        fun requestUpdate(context: Context) {
            val appCtx = context.applicationContext
            val manager = AppWidgetManager.getInstance(appCtx) ?: return
            val ids = manager.getAppWidgetIds(ComponentName(appCtx, PawPartyWidgetProvider::class.java))
            if (ids.isEmpty()) return
            for (id in ids) {
                updateAppWidget(appCtx, manager, id)
            }
        }

        internal fun formatRankBadge(rank: Int, roomId: String, isZh: Boolean, isKo: Boolean = false): String {
            val rankText = when (rank) {
                1 -> "👑 #1"
                2 -> "🥈 #2"
                3 -> "🥉 #3"
                in 4..Int.MAX_VALUE -> "#$rank"
                else -> if (isZh) "🐾 派對" else if (isKo) "🐾 파티" else "🐾 Party"
            }
            return if (roomId.isNotBlank()) "$rankText · $roomId" else rankText
        }

        internal fun formatStepsLine(todaySteps: Int, weeklySteps: Int, isZh: Boolean, isKo: Boolean = false): String {
            val fmt = NumberFormat.getNumberInstance(Locale.US)
            val t = fmt.format(todaySteps.coerceAtLeast(0))
            val w = fmt.format(weeklySteps.coerceAtLeast(0))
            return when {
                isZh -> "👣 今日 $t · 本週 $w"
                isKo -> "👣 오늘 $t · 주간 $w"
                else -> "👣 Today $t · Week $w"
            }
        }

        internal fun formatUnreadLine(unreadCount: Int, isZh: Boolean, isKo: Boolean = false): String {
            return when {
                isZh -> "💬 有 $unreadCount 則未讀訊息"
                isKo -> "💬 읽지 않은 메시지 ${unreadCount}개"
                else -> if (unreadCount == 1) "💬 1 unread message" else "💬 $unreadCount unread messages"
            }
        }

        private fun updateAppWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int,
        ) {
            val snap = PawPartyWidgetStore.load(context)
            val lang = AppLanguage.resolve(snap.languageCode)
            val isZh = lang == AppLanguage.ZH
            val isKo = lang == AppLanguage.KO

            val views = RemoteViews(context.packageName, R.layout.widget_pawparty)
            val titleText = when (lang) {
                AppLanguage.ZH -> "爪步派對"
                AppLanguage.KO -> "포파티"
                AppLanguage.EN -> "PawParty"
            }
            views.setTextViewText(R.id.widget_title, titleText)
            views.setTextViewText(R.id.widget_rank_badge, formatRankBadge(snap.rank, snap.roomId, isZh, isKo))
            views.setTextViewText(R.id.widget_steps_line, formatStepsLine(snap.todaySteps, snap.weeklySteps, isZh, isKo))
            if (snap.unreadChatCount > 0) {
                views.setTextViewText(R.id.widget_unread_line, formatUnreadLine(snap.unreadChatCount, isZh, isKo))
                views.setViewVisibility(R.id.widget_unread_line, View.VISIBLE)
            } else {
                views.setViewVisibility(R.id.widget_unread_line, View.GONE)
            }

            val customBmp = if (snap.avatarType == "custom" && !snap.avatarBase64.isNullOrBlank()) {
                decodeSafeWidgetBitmap(snap.avatarBase64)
            } else {
                null
            }
            if (customBmp != null) {
                views.setImageViewBitmap(R.id.widget_pet_frame1, customBmp)
                views.setImageViewBitmap(R.id.widget_pet_frame2, customBmp)
            } else {
                val bundledPair = BundledSkins.bundledFramesFor(snap.avatarId)
                    ?: PresetAvatars.all.firstOrNull { it.id == snap.avatarId }?.let { it.frame1 to it.frame2 }
                if (bundledPair != null) {
                    views.setImageViewResource(R.id.widget_pet_frame1, bundledPair.first)
                    views.setImageViewResource(R.id.widget_pet_frame2, bundledPair.second)
                } else {
                    val remoteBmp1 = PawPartyWidgetStore.loadCachedRemoteBitmap(context, snap.avatarFrame1Url)
                    val remoteBmp2 = PawPartyWidgetStore.loadCachedRemoteBitmap2(context, snap.avatarFrame2Url) ?: remoteBmp1
                    if (remoteBmp1 != null) {
                        views.setImageViewBitmap(R.id.widget_pet_frame1, remoteBmp1)
                        views.setImageViewBitmap(R.id.widget_pet_frame2, remoteBmp2 ?: remoteBmp1)
                    } else {
                        views.setImageViewResource(R.id.widget_pet_frame1, R.drawable.ic_char_shiba_1)
                        views.setImageViewResource(R.id.widget_pet_frame2, R.drawable.ic_char_shiba_2)
                    }
                }
            }

            val launchIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                if (snap.unreadChatCount > 0) {
                    putExtra("open_target", "social")
                }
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
