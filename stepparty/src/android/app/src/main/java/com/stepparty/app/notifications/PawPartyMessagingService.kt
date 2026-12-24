package com.stepparty.app.notifications

import android.util.Log
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.stepparty.app.data.FirebaseRepository
import com.stepparty.app.data.UserPreferences
import com.stepparty.app.ui.theme.AppLanguage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeoutOrNull

/**
 * Firebase Cloud Messaging (FCM) receiver for instant ~1s background push notifications
 * even when Android 12-15 Cached Apps Freezer has frozen the app or the app is force-closed.
 * Routes all notifications strictly through [PawPartyNotificationHelper] with shared deduplication.
 */
class PawPartyMessagingService : FirebaseMessagingService() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onDestroy() {
        serviceScope.cancel()
        super.onDestroy()
    }

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        if (token.isBlank()) return
        serviceScope.launch {
            runCatching {
                val prefs = UserPreferences(applicationContext)
                val profile = prefs.profileFlow.first()
                val repo = FirebaseRepository(applicationContext)
                if (repo.isConfigured()) {
                    repo.saveFcmToken(profile.roomId, token)
                }
            }.onFailure { err ->
                Log.w("PawPartyFCM", "Failed to save rotated FCM token: ${err.message}")
            }
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val data = message.data
        if (data.isEmpty()) return

        // If user is actively in foreground, in-app dialogs handle it cleanly
        if (PawPartyNotificationHelper.isAppInForeground) return

        val type = data["type"].orEmpty()
        val eventId = data["eventId"].orEmpty().ifBlank { message.messageId ?: System.currentTimeMillis().toString() }
        val fromName = data["fromName"].orEmpty().ifBlank { "Friend" }
        val preview = data["preview"].orEmpty()
        val customTitle = data["title"].orEmpty().ifBlank { null }
        val customBody = data["body"].orEmpty().ifBlank { null }
        val target = data["open_target"].orEmpty().ifBlank {
            if (type == "postcard") "postcard" else "social"
        }

        // Complete synchronously on FCM's background worker thread before returning so Android 12-15
        // Doze / Cached Apps Freezer cannot re-freeze the process prior to posting the notification.
        val lang = runBlocking {
            withTimeoutOrNull(2500L) {
                runCatching {
                    val prefs = UserPreferences(applicationContext)
                    AppLanguage.resolve(prefs.profileFlow.first().languageCode)
                }.getOrNull()
            }
        } ?: AppLanguage.EN

        PawPartyNotificationHelper.notifyFromFcmPayload(
            context = applicationContext,
            type = type,
            eventId = eventId,
            fromName = fromName,
            preview = preview,
            target = target,
            language = lang,
            customTitle = customTitle,
            customBody = customBody,
        )
    }
}
