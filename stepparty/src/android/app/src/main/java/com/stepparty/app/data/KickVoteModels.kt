package com.stepparty.app.data

import com.stepparty.app.ui.theme.AppLanguage

/**
 * Summary of anonymous vote-to-kick status for a room member (never visible to the target player).
 */
data class KickVoteSummary(
    val targetUserId: String,
    val voteCount: Int,
    val votedByMe: Boolean,
)

class KickCooldownException(
    val roomId: String,
    val remainingMs: Long,
) : Exception("Kicked from room $roomId; cooldown remaining ${remainingMs}ms")

object KickVoteEngine {
    const val KICK_VOTE_THRESHOLD = 3
    const val KICK_BAN_DURATION_MS = 7L * 24L * 60L * 60L * 1000L // 1 week

    fun shouldKick(voterCount: Int): Boolean = voterCount >= KICK_VOTE_THRESHOLD

    fun remainingBanMs(bannedUntilMs: Long, nowMs: Long = System.currentTimeMillis()): Long =
        (bannedUntilMs - nowMs).coerceAtLeast(0L)

    fun formatCooldownMessage(roomId: String, remainingMs: Long, language: AppLanguage): String {
        val totalHours = ((remainingMs + 3_599_999L) / 3_600_000L).coerceAtLeast(1L)
        val days = totalHours / 24L
        val hours = totalHours % 24L
        return if (language == AppLanguage.ZH) {
            if (days > 0) {
                "你已被移出房間 $roomId，需等待 ${days}天 ${hours}小時 後才能重新加入。"
            } else {
                "你已被移出房間 $roomId，需等待 ${hours}小時 後才能重新加入。"
            }
        } else {
            if (days > 0) {
                "You were removed from Room $roomId and can rejoin in ${days}d ${hours}h."
            } else {
                "You were removed from Room $roomId and can rejoin in ${hours}h."
            }
        }
    }
}
