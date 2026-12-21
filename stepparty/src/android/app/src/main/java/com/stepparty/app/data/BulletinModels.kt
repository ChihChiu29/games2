package com.stepparty.app.data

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
    val createdAtMs: Long = 0L,
) {
    companion object {
        const val MAX_POSTS_PER_ROOM = 50
        const val MAX_TEXT_LENGTH = 280
    }
}
