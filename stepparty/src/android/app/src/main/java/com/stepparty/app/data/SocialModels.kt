package com.stepparty.app.data

/**
 * Lightweight transient social event sent between room friends in `rooms/{roomId}/socialEvents/{id}`.
 * Deleted from Firestore immediately once received & applied by the recipient (with 14-day TTL safety net).
 */
data class SocialEvent(
    val id: String,
    val type: String, // "cheer", "snack", or "mention"
    val fromUserId: String,
    val fromDisplayName: String,
    val toUserId: String,
    val heartBonus: Double = CHEER_HEART_BONUS,
    val foodId: String? = null,
    val mentionPreview: String? = null,
    val createdAtMs: Long = System.currentTimeMillis(),
) {
    val isCheer: Boolean get() = type == TYPE_CHEER
    val isSnackGift: Boolean get() = type == TYPE_SNACK && !foodId.isNullOrBlank()
    val isMention: Boolean get() = type == TYPE_MENTION
    val isChatPhoto: Boolean get() = type == TYPE_CHAT_PHOTO

    companion object {
        const val TYPE_CHEER = "cheer"
        const val TYPE_SNACK = "snack"
        const val TYPE_MENTION = "mention"
        const val TYPE_CHAT_PHOTO = "chat_photo"
        const val CHEER_HEART_BONUS = 0.10
    }
}
