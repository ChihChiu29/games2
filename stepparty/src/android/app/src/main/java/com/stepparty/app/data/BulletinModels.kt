package com.stepparty.app.data

data class BulletinComment(
    val id: String,
    val authorUserId: String,
    val authorDisplayName: String,
    val text: String,
    val createdAtMs: Long = 0L,
)

/**
 * A room Bulletin / Moments (朋友圈) post shared with all members of the same room.
 * Rooms keep at most [MAX_POSTS_PER_ROOM] (50) most recent posts sorted newest-first.
 */
data class BulletinPost(
    val id: String,
    val authorUserId: String,
    val authorDisplayName: String,
    val authorAvatarType: String = "preset",
    val authorAvatarId: String = "shiba",
    val authorAvatarBase64: String? = null,
    val authorFrame1Url: String? = null,
    val authorFrame2Url: String? = null,
    val text: String = "",
    val attachedPostcard: Postcard? = null,
    val likedBy: List<String> = emptyList(),
    val reactions: Map<String, List<String>> = emptyMap(),
    val comments: List<BulletinComment> = emptyList(),
    val mentionedUserIds: List<String> = emptyList(),
    val createdAtMs: Long = 0L,
) {
    companion object {
        const val MAX_POSTS_PER_ROOM = 500
        const val MAX_TEXT_LENGTH = 280
        const val MAX_COMMENTS_PER_POST = 20
        const val MAX_COMMENT_LENGTH = 80
        val ALLOWED_REACTIONS = listOf("❤️", "👏", "🔥", "😂", "🐾")
    }
}
