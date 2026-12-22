package com.stepparty.app.notifications

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.stepparty.app.MainActivity
import com.stepparty.app.R
import com.stepparty.app.data.Postcard
import com.stepparty.app.data.SocialEvent

/**
 * Unified Android OS Notification helper ($0 Spark Tier — Hybrid Push + 15-min WorkManager).
 * Deduplicates notifications locally via SharedPreferences so Layer A (real-time background
 * Firestore listener) and Layer B (WorkManager fallback) never double-notify the user.
 */
object PawPartyNotificationHelper {
    const val CHANNEL_SOCIAL = "pawparty_social"
    const val CHANNEL_PETS = "pawparty_pets"
    const val CHANNEL_UPDATES = "pawparty_updates"

    private const val PREFS_NAME = "pawparty_notify_prefs"
    private const val KEY_NOTIFIED_IDS = "notified_ids_csv"
    private const val MAX_STORED_IDS = 200

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val channels = listOf(
            NotificationChannel(
                CHANNEL_SOCIAL,
                "Social & Postcards",
                NotificationManager.IMPORTANCE_DEFAULT,
            ).apply {
                description = "Incoming postcards, friend cheers, and gifted snacks"
            },
            NotificationChannel(
                CHANNEL_PETS,
                "Pet Care & Foraging",
                NotificationManager.IMPORTANCE_DEFAULT,
            ).apply {
                description = "Snacks found by your pets and heart milestones"
            },
            NotificationChannel(
                CHANNEL_UPDATES,
                "Updates",
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = "PawParty content & app updates"
            },
        )
        channels.forEach { nm.createNotificationChannel(it) }
    }

    private fun canPost(context: Context): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return false
        }
        return NotificationManagerCompat.from(context).areNotificationsEnabled()
    }

    @Synchronized
    private fun markIfNew(context: Context, dedupKey: String): Boolean {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_NOTIFIED_IDS, "") ?: ""
        val list = if (raw.isBlank()) mutableListOf() else raw.split(",").filter { it.isNotBlank() }.toMutableList()
        if (dedupKey in list) return false
        list.add(dedupKey)
        val trimmed = if (list.size > MAX_STORED_IDS) list.takeLast(MAX_STORED_IDS) else list
        prefs.edit().putString(KEY_NOTIFIED_IDS, trimmed.joinToString(",")).apply()
        return true
    }

    fun markAlreadySeen(context: Context, dedupKey: String) {
        markIfNew(context, dedupKey)
    }

    fun notifyPostcard(context: Context, postcard: Postcard, isZh: Boolean) {
        val dedupKey = "postcard:${postcard.id}"
        if (!canPost(context) || !markIfNew(context, dedupKey)) return
        ensureChannels(context)
        val title = if (isZh) {
            "✉️ 收到來自 ${postcard.fromDisplayName} 的明信片！"
        } else {
            "✉️ Postcard from ${postcard.fromDisplayName}!"
        }
        val body = postcard.message.ifBlank {
            if (isZh) "點擊打開爪步派對拆開明信片吧 🐾" else "Tap to open PawParty and view your postcard 🐾"
        }
        showNotification(context, CHANNEL_SOCIAL, dedupKey.hashCode(), title, body, "postcard")
    }

    fun notifySocialEvent(
        context: Context,
        event: SocialEvent,
        foodLabel: String?,
        isZh: Boolean,
    ) {
        val dedupKey = "social:${event.id}"
        if (!canPost(context) || !markIfNew(context, dedupKey)) return
        ensureChannels(context)
        val (title, body) = if (event.type == SocialEvent.TYPE_CHEER) {
            val t = if (isZh) "👏 ${event.fromDisplayName} 幫你加油了！" else "👏 ${event.fromDisplayName} cheered for you!"
            val b = if (isZh) "你的寵物獲得 +0.1♥ 愛心 💖" else "Your pet gained +0.1♥ hearts 💖"
            t to b
        } else {
            val t = if (isZh) "🎁 ${event.fromDisplayName} 送了你一份點心！" else "🎁 ${event.fromDisplayName} gifted you a snack!"
            val b = if (!foodLabel.isNullOrBlank()) {
                if (isZh) "收到 $foodLabel，快打開看看吧！" else "Received $foodLabel — tap to collect!"
            } else {
                if (isZh) "快打開爪步派對收進點心袋！" else "Open PawParty to collect your gift!"
            }
            t to b
        }
        showNotification(context, CHANNEL_SOCIAL, dedupKey.hashCode(), title, body, "social")
    }

    private fun showNotification(
        context: Context,
        channelId: String,
        notificationId: Int,
        title: String,
        body: String,
        target: String,
    ) {
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("open_target", target)
        }
        val piFlags = PendingIntent.FLAG_UPDATE_CURRENT or
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
        val pendingIntent = PendingIntent.getActivity(context, notificationId, intent, piFlags)

        val notif = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.drawable.ic_char_shiba_1)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .build()

        runCatching {
            NotificationManagerCompat.from(context).notify(notificationId, notif)
        }
    }
}
