package com.stepparty.app.notifications

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.stepparty.app.MainActivity
import com.stepparty.app.R
import com.stepparty.app.data.Postcard
import com.stepparty.app.data.SocialEvent
import com.stepparty.app.ui.theme.AppLanguage
import kotlinx.serialization.json.contentOrNull

/**
 * Unified Android OS Notification helper ($0 Spark Tier — Hybrid Push + 15-min WorkManager).
 * Deduplicates notifications locally via SharedPreferences so Layer A (real-time background
 * Firestore listener) and Layer B (WorkManager fallback) never double-notify the user.
 */
object PawPartyNotificationHelper {
    const val CHANNEL_SOCIAL = "pawparty_social_v2"
    private const val LEGACY_CHANNEL_SOCIAL = "pawparty_social"
    const val CHANNEL_PETS = "pawparty_pets"
    const val CHANNEL_UPDATES = "pawparty_updates"
    const val CHANNEL_UNREAD = "pawparty_unread"

    private const val PREFS_NAME = "pawparty_notify_prefs"
    private const val KEY_NOTIFIED_IDS = "notified_ids_csv"
    private const val KEY_LAST_SEEN_CHAT_MS = "last_seen_chat_ms"
    private const val NOTIF_ID_UNREAD_BADGE = 9001
    private const val NOTIF_ID_TEST = 9999
    private const val MAX_STORED_IDS = 200

    /** Shared foreground flag updated by MainActivity/ViewModel so StepSyncWorker & FCM respect foreground state. */
    @Volatile
    var isAppInForeground: Boolean = false

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        runCatching { nm.deleteNotificationChannel(LEGACY_CHANNEL_SOCIAL) }
        val channels = listOf(
            NotificationChannel(
                CHANNEL_SOCIAL,
                "Social, Mentions & Postcards",
                NotificationManager.IMPORTANCE_HIGH,
            ).apply {
                description = "Incoming @mentions, postcards, friend cheers, and gifted snacks"
                enableVibration(true)
                setShowBadge(true)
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
            NotificationChannel(
                CHANNEL_UNREAD,
                "Unread Chat Badge",
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = "Silent unread chat counter for app icon badge"
                setShowBadge(true)
                enableVibration(false)
                setSound(null, null)
            },
        )
        channels.forEach { nm.createNotificationChannel(it) }
    }

    /** Generic helper allowing OTA JS to register new Android notification channels dynamically. */
    fun createChannel(
        context: Context,
        id: String,
        name: String,
        descriptionText: String = "",
        importance: Int = NotificationManager.IMPORTANCE_DEFAULT,
        enableVibration: Boolean = true,
        showBadge: Boolean = true,
    ): Boolean {
        if (id.isBlank() || name.isBlank()) return false
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return false
        val ch = NotificationChannel(id.trim(), name.trim(), importance).apply {
            description = descriptionText
            enableVibration(enableVibration)
            setShowBadge(showBadge)
        }
        nm.createNotificationChannel(ch)
        return true
    }

    fun canPost(context: Context, channelId: String? = CHANNEL_SOCIAL): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return false
        }
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !channelId.isNullOrBlank()) {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            val ch = nm?.getNotificationChannel(channelId)
            if (ch != null && ch.importance == NotificationManager.IMPORTANCE_NONE) return false
        }
        return true
    }

    private fun safeNotifId(dedupKey: String): Int =
        (dedupKey.hashCode() and 0x0FFFFFFF) + 10_000

    /** Generic OS notification helper for OTA-driven notification titles, bodies, channels, and dedup keys. */
    fun notifyGeneric(
        context: Context,
        channelId: String = CHANNEL_SOCIAL,
        title: String,
        body: String,
        openTarget: String = "social",
        dedupKey: String? = null,
        explicitId: Int? = null,
    ): Boolean {
        if (title.isBlank() || !canPost(context, channelId)) return false
        if (!dedupKey.isNullOrBlank() && !markIfNew(context, dedupKey)) return false
        ensureChannels(context)
        val notifId = explicitId ?: safeNotifId(dedupKey ?: "$title:$body:${System.currentTimeMillis()}")
        showNotification(context, channelId, notifId, title, body, openTarget)
        return true
    }

    fun cancelNotification(context: Context, id: Int) {
        runCatching {
            NotificationManagerCompat.from(context).cancel(id)
        }
    }

    /**
     * Persists OTA-configurable FCM notification templates (JSON map of
     * `{ "<type>": { "<lang>": { "title": "...", "body": "..." } } }`) supporting `{fromName}` and
     * `{preview}` placeholders so killed-app push copy can be updated via OTA with zero APK rebuilds.
     */
    fun setFcmTemplatesJson(context: Context, templatesJson: String?) {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (templatesJson.isNullOrBlank()) {
            prefs.edit().remove("fcm_templates_json").apply()
        } else {
            prefs.edit().putString("fcm_templates_json", templatesJson).apply()
        }
    }

    fun getFcmTemplatesJson(context: Context): String {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getString("fcm_templates_json", "{}") ?: "{}"
    }

    internal fun resolveOtaTemplate(
        templatesJson: String?,
        type: String,
        language: AppLanguage,
        fromName: String,
        preview: String,
    ): Pair<String, String>? {
        if (templatesJson.isNullOrBlank() || templatesJson == "{}") return null
        return runCatching {
            val root = kotlinx.serialization.json.Json.parseToJsonElement(templatesJson)
            val rootObj = root as? kotlinx.serialization.json.JsonObject ?: return@runCatching null
            val byType = rootObj[type] as? kotlinx.serialization.json.JsonObject ?: return@runCatching null
            val langKey = when (language) {
                AppLanguage.ZH -> "zh"
                AppLanguage.KO -> "ko"
                AppLanguage.EN -> "en"
            }
            val entry = (byType[langKey] as? kotlinx.serialization.json.JsonObject)
                ?: (byType["en"] as? kotlinx.serialization.json.JsonObject)
                ?: return@runCatching null
            val rawTitle = (entry["title"] as? kotlinx.serialization.json.JsonPrimitive)?.contentOrNull?.trim().orEmpty()
            if (rawTitle.isEmpty()) return@runCatching null
            val rawBody = (entry["body"] as? kotlinx.serialization.json.JsonPrimitive)?.contentOrNull?.trim().orEmpty()
            val title = rawTitle.replace("{fromName}", fromName).replace("{preview}", preview)
            val body = rawBody.replace("{fromName}", fromName).replace("{preview}", preview)
                .ifBlank { preview }
            title to body
        }.getOrNull()
    }

    /** Handles incoming high-priority FCM push payloads with shared local deduplication. */
    fun notifyFromFcmPayload(
        context: Context,
        type: String,
        eventId: String,
        fromName: String,
        preview: String,
        target: String,
        language: AppLanguage,
        customTitle: String? = null,
        customBody: String? = null,
    ) {
        val dedupPrefix = if (type == "postcard") "postcard" else "social"
        val dedupKey = "$dedupPrefix:$eventId"
        if (!canPost(context) || !markIfNew(context, dedupKey)) return
        ensureChannels(context)
        val otaOverride = if (customTitle.isNullOrBlank()) {
            resolveOtaTemplate(getFcmTemplatesJson(context), type, language, fromName, preview)
        } else {
            null
        }
        val (title, body) = if (!customTitle.isNullOrBlank()) {
            customTitle to (customBody?.ifBlank { preview } ?: preview)
        } else if (otaOverride != null) {
            otaOverride
        } else when (type) {
            "postcard" -> when (language) {
                AppLanguage.ZH -> "✉️ 收到來自 $fromName 的明信片！" to preview.ifBlank { "點擊打開爪步派對拆開明信片吧 🐾" }
                AppLanguage.KO -> "✉️ ${fromName}님의 엽서가 도착했어요!" to preview.ifBlank { "포파티를 열어 엽서를 확인해 보세요 🐾" }
                AppLanguage.EN -> "✉️ Postcard from $fromName!" to preview.ifBlank { "Tap to open PawParty and view your postcard 🐾" }
            }
            SocialEvent.TYPE_MENTION -> when (language) {
                AppLanguage.ZH -> "💬 $fromName 在群聊中標記了你！" to preview.ifBlank { "點擊打開爪步派對查看訊息 🐾" }
                AppLanguage.KO -> "💬 ${fromName}님이 채팅에서 멘션했어요!" to preview.ifBlank { "포파티를 열어 메시지를 확인하세요 🐾" }
                AppLanguage.EN -> "💬 $fromName mentioned you in chat!" to preview.ifBlank { "Tap to open PawParty and read the message 🐾" }
            }
            SocialEvent.TYPE_CHAT_PHOTO -> when (language) {
                AppLanguage.ZH -> "🖼️ $fromName 在群聊分享了明信片！" to preview.ifBlank { "點擊打開群聊欣賞照片 🐾" }
                AppLanguage.KO -> "🖼️ ${fromName}님이 채팅에 엽서를 공유했어요!" to preview.ifBlank { "채팅을 열어 사진을 확인하세요 🐾" }
                AppLanguage.EN -> "🖼️ $fromName shared a postcard in Chat!" to preview.ifBlank { "Tap to open Chat and view the photo 🐾" }
            }
            SocialEvent.TYPE_CHEER -> when (language) {
                AppLanguage.ZH -> "👏 $fromName 幫你加油了！" to "你的寵物獲得 +0.1♥ 愛心 💖"
                AppLanguage.KO -> "👏 ${fromName}님이 응원했어요!" to "펫의 하트가 +0.1♥ 올랐어요 💖"
                AppLanguage.EN -> "👏 $fromName cheered for you!" to "Your pet gained +0.1♥ hearts 💖"
            }
            else -> when (language) {
                AppLanguage.ZH -> "🎁 $fromName 送了你一份點心！" to preview.ifBlank { "快打開爪步派對收進點心袋！" }
                AppLanguage.KO -> "🎁 ${fromName}님이 간식을 보냈어요!" to preview.ifBlank { "포파티를 열어 간식을 받아 보세요!" }
                AppLanguage.EN -> "🎁 $fromName gifted you a snack!" to preview.ifBlank { "Open PawParty to collect your gift!" }
            }
        }
        showNotification(context, CHANNEL_SOCIAL, safeNotifId(dedupKey), title, body, target)
    }

    /** Sends an immediate test heads-up notification so users can verify OS notification delivery. */
    fun sendTestNotification(context: Context, language: AppLanguage): Boolean {
        if (!canPost(context)) return false
        ensureChannels(context)
        val (title, body) = when (language) {
            AppLanguage.ZH -> "🐾 爪步派對通知正常運作中！" to "當朋友 @標記你 或寄明信片時，你就會立刻收到像這樣的提醒 💖"
            AppLanguage.KO -> "🐾 포파티 알림이 정상 작동해요!" to "친구가 @멘션하거나 엽서를 보내면 바로 이렇게 알려드려요 💖"
            AppLanguage.EN -> "🐾 PawParty notifications are working!" to "You'll get alerts just like this when friends @mention you or send postcards 💖"
        }
        showNotification(context, CHANNEL_SOCIAL, NOTIF_ID_TEST, title, body, "social")
        return true
    }

    @Synchronized
    private fun markIfNew(context: Context, dedupKey: String): Boolean {
        val cleanKey = dedupKey.replace(",", "_").trim()
        if (cleanKey.isEmpty()) return false
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_NOTIFIED_IDS, "") ?: ""
        val list = if (raw.isBlank()) mutableListOf() else raw.split(",").filter { it.isNotBlank() }.toMutableList()
        if (cleanKey in list) return false
        list.add(cleanKey)
        val trimmed = if (list.size > MAX_STORED_IDS) list.takeLast(MAX_STORED_IDS) else list
        prefs.edit().putString(KEY_NOTIFIED_IDS, trimmed.joinToString(",")).apply()
        return true
    }

    fun markAlreadySeen(context: Context, dedupKey: String) {
        markIfNew(context, dedupKey)
    }

    /**
     * Returns the last timestamp the user opened/read Group Chat.
     * Initializes to `now` on first install/upgrade so existing history does not trigger stale unread badges.
     */
    fun getLastSeenChatMs(context: Context): Long {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val existing = prefs.getLong(KEY_LAST_SEEN_CHAT_MS, 0L)
        if (existing > 0L) return existing
        val now = System.currentTimeMillis()
        prefs.edit().putLong(KEY_LAST_SEEN_CHAT_MS, now).apply()
        return now
    }

    /** Marks all Group Chat messages up to [latestMs] as read and clears any silent unread badge. */
    fun markChatSeenNow(context: Context, latestMs: Long = System.currentTimeMillis()) {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val ts = maxOf(latestMs, System.currentTimeMillis())
        prefs.edit().putLong(KEY_LAST_SEEN_CHAT_MS, ts).apply()
        cancelUnreadChatBadge(context)
    }

    /**
     * Posts/updates a silent notification that drives Android's launcher icon badge counter (`setNumber`).
     * No sound, no vibration, no heads-up popup; cleared automatically when the user opens the Chat tab.
     */
    fun notifyUnreadChatBadge(
        context: Context,
        unreadCount: Int,
        language: AppLanguage,
        customTitle: String? = null,
        customBody: String? = null,
    ) {
        if (unreadCount <= 0) {
            cancelUnreadChatBadge(context)
            return
        }
        if (!canPost(context, CHANNEL_UNREAD)) return
        ensureChannels(context)
        val title = customTitle?.takeIf { it.isNotBlank() } ?: when (language) {
            AppLanguage.ZH -> "爪步派對 群聊"
            AppLanguage.KO -> "포파티 그룹 채팅"
            AppLanguage.EN -> "PawParty Chat"
        }
        val body = customBody?.takeIf { it.isNotBlank() } ?: when (language) {
            AppLanguage.ZH -> "有 $unreadCount 則未讀訊息"
            AppLanguage.KO -> "읽지 않은 메시지 ${unreadCount}개"
            AppLanguage.EN -> if (unreadCount == 1) "1 unread message" else "$unreadCount unread messages"
        }
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("open_target", "social")
        }
        val piFlags = PendingIntent.FLAG_UPDATE_CURRENT or
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
        val pendingIntent = PendingIntent.getActivity(context, NOTIF_ID_UNREAD_BADGE, intent, piFlags)

        val notif = NotificationCompat.Builder(context, CHANNEL_UNREAD)
            .setSmallIcon(R.drawable.ic_notif_paw)
            .setContentTitle(title)
            .setContentText(body)
            .setNumber(unreadCount)
            .setSilent(true)
            .setOnlyAlertOnce(true)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(pendingIntent)
            .build()

        runCatching {
            NotificationManagerCompat.from(context).notify(NOTIF_ID_UNREAD_BADGE, notif)
        }
    }

    fun cancelUnreadChatBadge(context: Context) {
        runCatching {
            NotificationManagerCompat.from(context).cancel(NOTIF_ID_UNREAD_BADGE)
        }
    }

    fun notifyPostcard(context: Context, postcard: Postcard, language: AppLanguage) {
        val dedupKey = "postcard:${postcard.id}"
        if (!canPost(context) || !markIfNew(context, dedupKey)) return
        ensureChannels(context)
        val title = when (language) {
            AppLanguage.ZH -> "✉️ 收到來自 ${postcard.fromDisplayName} 的明信片！"
            AppLanguage.KO -> "✉️ ${postcard.fromDisplayName}님의 엽서가 도착했어요!"
            AppLanguage.EN -> "✉️ Postcard from ${postcard.fromDisplayName}!"
        }
        val body = postcard.message.ifBlank {
            when (language) {
                AppLanguage.ZH -> "點擊打開爪步派對拆開明信片吧 🐾"
                AppLanguage.KO -> "포파티를 열어 엽서를 확인해 보세요 🐾"
                AppLanguage.EN -> "Tap to open PawParty and view your postcard 🐾"
            }
        }
        showNotification(context, CHANNEL_SOCIAL, safeNotifId(dedupKey), title, body, "postcard")
    }

    fun notifySocialEvent(
        context: Context,
        event: SocialEvent,
        foodLabel: String?,
        language: AppLanguage,
    ) {
        val dedupKey = "social:${event.id}"
        if (!canPost(context) || !markIfNew(context, dedupKey)) return
        ensureChannels(context)
        val (title, body) = when (event.type) {
            SocialEvent.TYPE_CHEER -> when (language) {
                AppLanguage.ZH -> "👏 ${event.fromDisplayName} 幫你加油了！" to "你的寵物獲得 +0.1♥ 愛心 💖"
                AppLanguage.KO -> "👏 ${event.fromDisplayName}님이 응원했어요!" to "펫의 하트가 +0.1♥ 올랐어요 💖"
                AppLanguage.EN -> "👏 ${event.fromDisplayName} cheered for you!" to "Your pet gained +0.1♥ hearts 💖"
            }
            SocialEvent.TYPE_MENTION -> {
                val t = when (language) {
                    AppLanguage.ZH -> "💬 ${event.fromDisplayName} 在群聊中標記了你！"
                    AppLanguage.KO -> "💬 ${event.fromDisplayName}님이 채팅에서 멘션했어요!"
                    AppLanguage.EN -> "💬 ${event.fromDisplayName} mentioned you in chat!"
                }
                val b = event.mentionPreview?.takeIf { it.isNotBlank() } ?: when (language) {
                    AppLanguage.ZH -> "點擊打開爪步派對查看訊息 🐾"
                    AppLanguage.KO -> "포파티를 열어 메시지를 확인하세요 🐾"
                    AppLanguage.EN -> "Tap to open PawParty and read the message 🐾"
                }
                t to b
            }
            SocialEvent.TYPE_CHAT_PHOTO -> {
                val t = when (language) {
                    AppLanguage.ZH -> "🖼️ ${event.fromDisplayName} 在群聊分享了明信片！"
                    AppLanguage.KO -> "🖼️ ${event.fromDisplayName}님이 채팅에 엽서를 공유했어요!"
                    AppLanguage.EN -> "🖼️ ${event.fromDisplayName} shared a postcard in Chat!"
                }
                val b = event.mentionPreview?.takeIf { it.isNotBlank() } ?: when (language) {
                    AppLanguage.ZH -> "點擊打開群聊欣賞照片 🐾"
                    AppLanguage.KO -> "채팅을 열어 사진을 확인하세요 🐾"
                    AppLanguage.EN -> "Tap to open Chat and view the photo 🐾"
                }
                t to b
            }
            else -> {
                val t = when (language) {
                    AppLanguage.ZH -> "🎁 ${event.fromDisplayName} 送了你一份點心！"
                    AppLanguage.KO -> "🎁 ${event.fromDisplayName}님이 간식을 보냈어요!"
                    AppLanguage.EN -> "🎁 ${event.fromDisplayName} gifted you a snack!"
                }
                val b = if (!foodLabel.isNullOrBlank()) {
                    when (language) {
                        AppLanguage.ZH -> "收到 $foodLabel，快打開看看吧！"
                        AppLanguage.KO -> "$foodLabel 선물이 도착했어요! 탭해서 확인하세요"
                        AppLanguage.EN -> "Received $foodLabel — tap to collect!"
                    }
                } else {
                    when (language) {
                        AppLanguage.ZH -> "快打開爪步派對收進點心袋！"
                        AppLanguage.KO -> "포파티를 열어 간식을 받아 보세요!"
                        AppLanguage.EN -> "Open PawParty to collect your gift!"
                    }
                }
                t to b
            }
        }
        showNotification(context, CHANNEL_SOCIAL, safeNotifId(dedupKey), title, body, "social")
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
            .setSmallIcon(R.drawable.ic_notif_paw)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setContentIntent(pendingIntent)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .build()

        runCatching {
            NotificationManagerCompat.from(context).notify(notificationId, notif)
        }.onFailure { err ->
            Log.e("PawPartyNotif", "Failed to post notification id=$notificationId: ${err.message}", err)
        }
    }
}
