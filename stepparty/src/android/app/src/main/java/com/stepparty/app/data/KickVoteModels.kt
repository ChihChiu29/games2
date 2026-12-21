package com.stepparty.app.data

/**
 * Summary of anonymous vote-to-kick status for a room member (never visible to the target player).
 */
data class KickVoteSummary(
    val targetUserId: String,
    val voteCount: Int,
    val votedByMe: Boolean,
)

object KickVoteEngine {
    const val KICK_VOTE_THRESHOLD = 3

    fun shouldKick(voterCount: Int): Boolean = voterCount >= KICK_VOTE_THRESHOLD
}
