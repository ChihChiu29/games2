package com.stepparty.app.data

import com.stepparty.app.ui.theme.AppLanguage

data class Postcard(
    val id: String,
    val fromUserId: String,
    val fromDisplayName: String,
    val toUserId: String,
    val toDisplayName: String,
    val messengerSkinId: String,
    val messengerFrame1Url: String? = null,
    val messengerFrame2Url: String? = null,
    val frameThemeId: String = "pusheen",
    val premadeSceneId: String? = "cozy_cafe",
    val photoBase64: String? = null,
    val message: String = "",
    val isSouvenir: Boolean = false,
    val read: Boolean = false,
    val createdAtMs: Long = System.currentTimeMillis(),
)

data class PremadeScene(
    val id: String,
    val emoji: String,
    val titleEn: String,
    val titleZh: String,
    val topColorHex: Long,
    val bottomColorHex: Long,
    val decorEmojis: String,
) {
    fun localizedTitle(language: AppLanguage): String =
        if (language == AppLanguage.ZH) titleZh else titleEn
}

object PostcardCatalog {
    const val MAX_SHOWOFF_POSTCARDS = 3

    val premadeScenes: List<PremadeScene> = listOf(
        PremadeScene("cozy_cafe", "☕", "Cozy Bakery", "溫馨烘焙屋", 0xFFFFE4D6, 0xFFFFF6EA, "🥐 ☕ 🍩"),
        PremadeScene("sakura_park", "🌸", "Sakura Walk", "櫻花步道", 0xFFFFDCE8, 0xFFFFF5F8, "🌸 🌷 🦋"),
        PremadeScene("snowy_village", "❄️", "Snowy Village", "雪國小屋", 0xFFDCEEFF, 0xFFF5FAFF, "❄️ 🌲 ⛄"),
        PremadeScene("starry_hill", "🌙", "Starry Hill", "星空山丘", 0xFF2B2D5C, 0xFF5D5A9A, "🌙 ✨ ⭐"),
        PremadeScene("seaside", "🌊", "Sunny Beach", "陽光海岸", 0xFFC5F0FF, 0xFFFFF3D6, "☀️ 🌊 🐚"),
        PremadeScene("matcha_garden", "🍵", "Matcha Garden", "抹茶庭園", 0xFFDDF5E4, 0xFFF6FFF7, "🍡 🍵 🎋"),
    )

    private val sceneById = premadeScenes.associateBy { it.id }

    fun sceneFor(id: String?): PremadeScene = sceneById[id] ?: premadeScenes.first()

    fun frameThemeForSeason(season: GachaSeason): String = when {
        season.titleEn.contains("Tabby", ignoreCase = true) -> "pusheen"
        season.titleEn.contains("Corner", ignoreCase = true) -> "corner"
        season.titleEn.contains("Santa", ignoreCase = true) -> "santa"
        else -> "sunny"
    }

    /** Returns all unlocked preset skin IDs (starter + Gacha) EXCEPT the currently equipped skin. */
    fun unusedMessengerSkinIds(profile: LocalProfile, gachaState: GachaUserState): List<String> {
        val allOwned = linkedSetOf<String>()
        allOwned.addAll(gachaState.unlockedSkinIds)
        PresetAvatars.all.forEach { allOwned.add(it.id) }
        if (profile.avatarType == "preset" && profile.avatarId.isNotBlank()) {
            allOwned.remove(profile.avatarId)
        }
        return allOwned.toList()
    }

    /** Builds a deterministic, unique one-time 5-heart souvenir postcard for [skinId]. */
    fun buildFiveHeartSouvenir(
        skinId: String,
        petName: String,
        frame1Url: String?,
        frame2Url: String?,
        userId: String,
        displayName: String,
        language: AppLanguage,
        nowMs: Long = System.currentTimeMillis(),
    ): Postcard {
        val scene = when {
            skinId.startsWith("santa_") -> sceneFor("snowy_village")
            skinId.startsWith("corner_") -> sceneFor("matcha_garden")
            skinId.startsWith("push_") -> sceneFor("cozy_cafe")
            skinId.startsWith("chii_") -> sceneFor("sakura_park")
            else -> premadeScenes[(skinId.hashCode().and(0x7FFFFFFF)) % premadeScenes.size]
        }
        val frame = when {
            skinId.startsWith("santa_") -> "santa"
            skinId.startsWith("corner_") -> "corner"
            skinId.startsWith("push_") -> "pusheen"
            else -> "starry"
        }
        val msg = if (language == AppLanguage.ZH) {
            "$petName 達到 5♥ 滿心！特地從${scene.titleZh}寄回專屬紀念明信片給你 💖"
        } else {
            "$petName reached 5♥! Brought you a special souvenir from ${scene.titleEn} 💖"
        }
        return Postcard(
            id = "souvenir_${skinId}",
            fromUserId = userId,
            fromDisplayName = petName,
            toUserId = userId,
            toDisplayName = displayName,
            messengerSkinId = skinId,
            messengerFrame1Url = frame1Url,
            messengerFrame2Url = frame2Url,
            frameThemeId = frame,
            premadeSceneId = scene.id,
            photoBase64 = null,
            message = msg,
            isSouvenir = true,
            read = false,
            createdAtMs = nowMs,
        )
    }
}
