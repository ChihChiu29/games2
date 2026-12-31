package com.stepparty.app.rn

import android.content.Context
import android.util.Base64
import android.util.LruCache
import com.stepparty.app.BuildConfig
import java.io.File
import java.security.MessageDigest
import com.stepparty.app.data.BulletinPost
import com.stepparty.app.data.BundledSkins
import com.stepparty.app.data.CoopGoalEngine
import com.stepparty.app.data.FoodCatalog
import com.stepparty.app.data.GachaSkin
import com.stepparty.app.data.PetCareEngine
import com.stepparty.app.data.Postcard
import com.stepparty.app.data.PresetAvatars
import com.stepparty.app.data.TwTimeUtils
import com.stepparty.app.ota.OtaBundleManager
import com.stepparty.app.ui.theme.AppLanguage
import com.stepparty.app.viewmodel.StepPartyUiState
import com.stepparty.app.viewmodel.StepPartyViewModel
import org.json.JSONArray
import org.json.JSONObject
import java.lang.ref.WeakReference

/**
 * Shared singleton bridge connecting the active [MainActivity] / [StepPartyViewModel]
 * to [PawPartyNativeBridgeModule] so React Native JS drives the exact same battle-tested
 * Kotlin ViewModel, Firebase Auth UID, Health Connect, StepSyncWorker, and Widget stack.
 */
object PawPartyBridgeHolder {
    @Volatile
    private var vmRef: WeakReference<StepPartyViewModel>? = null

    @Volatile
    var onRequestHealthConnect: (() -> Unit)? = null

    @Volatile
    var onRequestHealthBackground: (() -> Unit)? = null

    @Volatile
    var onRestartActivity: (() -> Unit)? = null

    @Volatile
    var onPickPostcardPhoto: ((Int, Int, Boolean, (String?) -> Unit) -> Unit)? = null

    @Volatile
    var onOpenNotificationSettings: (() -> Unit)? = null

    @Volatile
    var onStateChangedListener: ((String) -> Unit)? = null

    fun attachViewModel(vm: StepPartyViewModel) {
        vmRef = WeakReference(vm)
    }

    fun getViewModel(): StepPartyViewModel? = vmRef?.get()

    fun notifyStateChanged(context: Context, state: StepPartyUiState) {
        val listener = onStateChangedListener ?: return
        val json = serializeState(context, state)
        listener(json)
    }

    fun serializeState(context: Context, state: StepPartyUiState): String {
        val nowMs = System.currentTimeMillis()
        val root = JSONObject()
        root.put("initialized", state.initialized)
        root.put("firebaseConfigured", state.firebaseConfigured)
        root.put("language", state.language.code)
        root.put("bgmEnabled", state.bgmEnabled)
        root.put("notificationsEnabled", com.stepparty.app.notifications.PawPartyNotificationHelper.canPost(context))
        root.put("pendingOpenTarget", state.pendingOpenTarget ?: JSONObject.NULL)
        root.put("stepSourceStatus", state.stepSourceStatus.name)
        root.put("isLoading", state.isLoading)
        root.put("isSyncing", state.isSyncing)
        root.put("isOffline", state.isOffline)
        root.put("isDrawingGacha", state.isDrawingGacha)
        root.put("isSendingPostcard", state.isSendingPostcard)
        root.put("isPostingBulletin", state.isPostingBulletin)
        root.put("errorMessage", state.errorMessage ?: JSONObject.NULL)
        root.put("infoMessage", state.infoMessage ?: JSONObject.NULL)
        root.put("kickedFromRoomId", state.kickedFromRoomId ?: JSONObject.NULL)
        root.put("nativeVersionName", BuildConfig.VERSION_NAME)
        root.put("nativeVersionCode", BuildConfig.VERSION_CODE)
        root.put("activeJsVersion", OtaBundleManager.getActiveBundleVersion(context))
        root.put("isUsingOta", OtaBundleManager.isUsingOtaBundle(context))
        root.put("isCheckingNativeUpdate", state.isCheckingUpdate)
        root.put("isDownloadingNativeUpdate", state.isDownloadingUpdate)
        root.put("nativeUpdateProgress", state.updateDownloadProgress.toDouble())
        root.put("nativeUpdateStatus", state.updateStatusMessage ?: JSONObject.NULL)
        root.put("bannerDismissed", state.bannerDismissed)
        val bu = state.bannerUpdate
        if (bu != null) {
            root.put("nativeUpdate", JSONObject().apply {
                put("versionName", bu.versionName)
                put("versionCode", bu.versionCode)
                put("releaseNotes", bu.localizedChangelog(state.language))
            })
        } else {
            root.put("nativeUpdate", JSONObject.NULL)
        }
        val ota = state.availableOtaUpdate
        if (ota != null && ota.updated) {
            root.put("availableOtaUpdate", JSONObject().apply {
                put("updated", true)
                put("version", ota.version)
                put("changelogEn", ota.changelogEn)
                put("changelogZh", ota.changelogZh)
                put("message", ota.message)
            })
        } else {
            root.put("availableOtaUpdate", JSONObject.NULL)
        }

        // Profile
        val p = state.profile
        root.put("profile", JSONObject().apply {
            put("userId", p.userId)
            put("displayName", p.displayName)
            put("avatarType", p.avatarType)
            put("avatarId", p.avatarId)
            put("avatarBase64", p.avatarBase64 ?: JSONObject.NULL)
            put("avatarFrame1Url", p.avatarFrame1Url ?: JSONObject.NULL)
            put("avatarFrame2Url", p.avatarFrame2Url ?: JSONObject.NULL)
            put("customMessages", JSONArray(p.customMessages))
            put("roomId", p.roomId)
            put("setupComplete", p.setupComplete)
            put("equippedPetIds", JSONArray(p.effectiveWalkingPetIds()))
        })

        // Room Current
        val room = state.roomCurrent
        if (room != null) {
            val playersArr = JSONArray()
            room.players.forEach { pl ->
                playersArr.put(JSONObject().apply {
                    put("userId", pl.userId)
                    put("displayName", pl.displayName)
                    put("avatarType", pl.avatarType)
                    put("avatarId", pl.avatarId)
                    put("avatarBase64", pl.avatarBase64 ?: JSONObject.NULL)
                    put("avatarFrame1Url", pl.avatarFrame1Url ?: JSONObject.NULL)
                    put("avatarFrame2Url", pl.avatarFrame2Url ?: JSONObject.NULL)
                    put("customMessages", JSONArray(pl.customMessages))
                    put("weeklySteps", pl.weeklySteps)
                    put("rawWeeklySteps", pl.rawWeeklySteps)
                    put("todaySteps", pl.todaySteps)
                    put("petBoostPercent", pl.petBoostPercent)
                    put("walkStreak", pl.walkStreak)
                    put("rank", pl.rank)
                    put("totalPlayers", pl.totalPlayers)
                    put("showoffPostcards", JSONArray().apply {
                        pl.showoffPostcards.forEach { put(serializePostcardJson(context, it)) }
                    })
                    put("companionPets", JSONArray().apply {
                        pl.companionPets.forEach { c ->
                            put(JSONObject().apply {
                                put("id", c.id)
                                put("frame1Url", c.frame1Url ?: JSONObject.NULL)
                                put("frame2Url", c.frame2Url ?: JSONObject.NULL)
                            })
                        }
                    })
                })
            }
            root.put("roomCurrent", JSONObject().apply {
                put("roomId", room.roomId)
                put("weekStart", room.weekStart)
                put("weekEnd", room.weekEnd)
                put("nextResetEpochMs", room.nextResetEpochMs)
                put("players", playersArr)
                put("coopTotalRawSteps", CoopGoalEngine.totalRawSteps(room.players))
                put("coopTargetSteps", CoopGoalEngine.targetStepsForRoom(room.players.size))
                put("coopProgress", CoopGoalEngine.progressFraction(room.players).toDouble())
                put("coopClaimedThisWeek", room.weekStart in state.gachaState.claimedCoopWeeks)
            })
        } else {
            root.put("roomCurrent", JSONObject.NULL)
        }

        // Gacha Season
        val season = state.gachaSeason
        root.put("gachaSeason", JSONObject().apply {
            put("seasonId", season.seasonId)
            put("themeIcon", season.themeIcon)
            put("titleEn", season.titleEn)
            put("titleZh", season.titleZh)
            put("titleKo", season.titleKo)
            put("stepsPerDraw", season.stepsPerDraw)
            put("pityThreshold", season.pityThreshold)
            put("skins", JSONArray().apply {
                season.skins.forEach { put(serializeSkinJson(it)) }
            })
        })

        // Gacha User State
        val gs = state.gachaState
        val effectiveStepsPerDraw = gs.effectiveStepsPerDraw(season.stepsPerDraw)
        root.put("gachaState", JSONObject().apply {
            put("lifetimeSteps", gs.lifetimeSteps)
            put("spentSteps", gs.spentSteps)
            put("remainingSteps", gs.remainingSteps)
            put("bonusTickets", gs.bonusTickets)
            put("starDust", gs.starDust)
            put("effectiveStepsPerDraw", effectiveStepsPerDraw)
            put("availableTickets", gs.availableTickets(season.stepsPerDraw))
            put("stepsIntoCurrentTicket", gs.stepsIntoCurrentTicket(season.stepsPerDraw))
            put("unlockedSkinIds", JSONArray(gs.unlockedSkinIds.toList()))
            put("showoffPostcardIds", JSONArray(gs.showoffPostcardIds))
            put("unlockedSkinsMeta", JSONObject().apply {
                gs.unlockedSkinsMeta.forEach { (id, sk) -> put(id, serializeSkinJson(sk)) }
            })
            put("petHearts", JSONObject().apply {
                val todayTw = TwTimeUtils.todayTw().toString()
                val allKnownIds = (PresetAvatars.all.map { it.id } + gs.unlockedSkinIds + gs.petHearts.keys).distinct()
                allKnownIds.forEach { id ->
                    val ph = PetCareEngine.stateFor(id, gs.petHearts, nowMs)
                    val eff = ph.effectiveHearts(nowMs)
                    val rarity = PetCareEngine.rarityForSkin(id, season, gs)
                    val inBanner = PetCareEngine.isInCurrentBanner(id, season)
                    val pokeCapReached = ph.pokedTodayDate == todayTw &&
                        ph.pokedTodayGain >= PetCareEngine.POKE_DAILY_CAP - 1e-6
                    put(id, JSONObject().apply {
                        put("hearts", eff)
                        put("boostPercent", PetCareEngine.stepBoostPercent(eff, rarity, inBanner))
                        put("inCurrentBanner", inBanner)
                        put("pokeCapReached", pokeCapReached)
                        put("rarity", rarity.key)
                    })
                }
            })
            put("foodInventory", JSONObject().apply {
                gs.foodInventory.forEach { (id, cnt) -> if (cnt > 0) put(id, cnt) }
            })
        })

        // Food Catalog (current banner foods merged with default catalog so older owned snacks always display)
        val mergedFoods = linkedMapOf<String, com.stepparty.app.data.FoodItem>()
        season.foods.forEach { mergedFoods[it.id] = it }
        FoodCatalog.all.forEach { mergedFoods.putIfAbsent(it.id, it) }
        root.put("foodCatalog", JSONArray().apply {
            mergedFoods.values.forEach { f ->
                put(JSONObject().apply {
                    put("id", f.id)
                    put("emoji", f.emoji)
                    put("nameEn", f.nameEn)
                    put("nameZh", f.nameZh)
                    put("nameKo", f.nameKo)
                    put("rarity", f.rarity.key)
                    put("heartGain", f.heartGain)
                })
            }
        })

        // Weekly Recap (newly concluded past week podium)
        val recap = state.weeklyRecap
        if (recap != null) {
            root.put("weeklyRecap", JSONObject().apply {
                put("weekStart", recap.weekStart)
                put("weekEnd", recap.weekEnd)
                put("rankings", JSONArray().apply {
                    recap.rankings.forEach { r ->
                        put(JSONObject().apply {
                            put("userId", r.userId)
                            put("displayName", r.displayName)
                            put("avatarType", r.avatarType)
                            put("avatarId", r.avatarId)
                            put("avatarFrame1Url", r.avatarFrame1Url ?: JSONObject.NULL)
                            put("weeklySteps", r.weeklySteps)
                            put("rank", r.rank)
                        })
                    }
                })
            })
        } else {
            root.put("weeklyRecap", JSONObject.NULL)
        }

        // Starter Presets
        root.put("starterPresets", JSONArray().apply {
            PresetAvatars.all.forEach { pr ->
                put(JSONObject().apply {
                    put("id", pr.id)
                    put("label", pr.label)
                    put("labelEn", pr.labelEn)
                    put("labelKo", pr.labelKo)
                })
            }
        })

        // Last Gacha Roll
        val roll = state.lastGachaRoll
        if (roll != null) {
            root.put("lastGachaRoll", JSONObject().apply {
                put("skin", serializeSkinJson(roll.skin))
                put("isNew", roll.isNew)
                put("guaranteedByPity", roll.guaranteedByPity)
            })
        } else {
            root.put("lastGachaRoll", JSONObject.NULL)
        }

        // Social: Cheered Today, Incoming Social Events, Kick Votes
        root.put("cheeredTodayIds", JSONArray(state.cheeredTodayIds.toList()))
        root.put("incomingSocialEvents", JSONArray().apply {
            state.incomingSocialEvents.forEach { ev ->
                put(JSONObject().apply {
                    put("id", ev.id)
                    put("type", ev.type)
                    put("fromDisplayName", ev.fromDisplayName)
                    put("heartBonus", ev.heartBonus)
                    put("foodId", ev.foodId ?: JSONObject.NULL)
                    put("mentionPreview", ev.mentionPreview ?: JSONObject.NULL)
                })
            }
        })

        // Recent Foraged Snack Drops (for popup modal)
        root.put("recentForageDrops", JSONArray().apply {
            state.recentForageDrops.forEach { drop ->
                val skin = state.gachaSeason.skins.firstOrNull { it.id == drop.petId }
                    ?: state.gachaState.unlockedSkinsMeta[drop.petId]
                    ?: BundledSkins.byId(drop.petId)
                val petLabel = skin?.localizedName(state.language)
                    ?: PresetAvatars.all.firstOrNull { it.id == drop.petId }?.let { pr ->
                        when (state.language) {
                            AppLanguage.ZH -> pr.label
                            AppLanguage.KO -> pr.labelKo
                            AppLanguage.EN -> pr.labelEn
                        }
                    }
                    ?: drop.petId
                put(JSONObject().apply {
                    put("skinId", drop.petId)
                    put("petName", petLabel)
                    put("foodId", drop.food.id)
                    put("emoji", drop.food.emoji)
                    put("nameEn", drop.food.nameEn)
                    put("nameZh", drop.food.nameZh)
                    put("nameKo", drop.food.nameKo)
                })
            }
        })
        root.put("kickVotesByTarget", JSONObject().apply {
            state.kickVotesByTarget.forEach { (tid, sum) ->
                put(tid, JSONObject().apply {
                    put("targetUserId", sum.targetUserId)
                    put("voteCount", sum.voteCount)
                    put("votedByMe", sum.votedByMe)
                })
            }
        })

        // Bulletin / Group Chat Posts
        root.put("unreadChatCount", state.unreadChatCount)
        root.put("bulletinPosts", JSONArray().apply {
            state.bulletinPosts.forEach { post ->
                put(serializeBulletinJson(context, post))
            }
        })

        // Postcards (received + sent + delivering)
        root.put("receivedPostcards", JSONArray().apply {
            state.receivedPostcards.forEach { put(serializePostcardJson(context, it)) }
        })
        root.put("sentPostcards", JSONArray().apply {
            state.sentPostcards.forEach { put(serializePostcardJson(context, it)) }
        })
        root.put(
            "deliveringPostcard",
            state.deliveringPostcard?.let { serializePostcardJson(context, it) } ?: JSONObject.NULL,
        )

        // Room History & Daily History
        val rh = state.roomHistory
        if (rh != null) {
            root.put("roomHistory", JSONObject().apply {
                put("weeks", JSONArray().apply {
                    rh.weeks.forEach { w ->
                        put(JSONObject().apply {
                            put("weekStart", w.weekStart)
                            put("weekEnd", w.weekEnd)
                            put("rankings", JSONArray().apply {
                                w.rankings.forEach { r ->
                                    put(JSONObject().apply {
                                        put("userId", r.userId)
                                        put("displayName", r.displayName)
                                        put("avatarType", r.avatarType)
                                        put("avatarId", r.avatarId)
                                        put("avatarFrame1Url", r.avatarFrame1Url ?: JSONObject.NULL)
                                        put("weeklySteps", r.weeklySteps)
                                        put("rank", r.rank)
                                    })
                                }
                            })
                        })
                    }
                })
            })
        } else {
            root.put("roomHistory", JSONObject.NULL)
        }

        val dh = state.dailyHistory
        if (dh != null) {
            root.put("dailyHistory", JSONObject().apply {
                put("days", JSONArray().apply {
                    dh.entries.forEach { d ->
                        put(JSONObject().apply {
                            put("date", d.date)
                            put("steps", d.steps)
                        })
                    }
                })
            })
        } else {
            root.put("dailyHistory", JSONObject.NULL)
        }

        return root.toString()
    }

    private fun serializeSkinJson(sk: GachaSkin): JSONObject = JSONObject().apply {
        put("id", sk.id)
        put("nameEn", sk.nameEn)
        put("nameZh", sk.nameZh)
        put("nameKo", sk.nameKo)
        put("rarity", sk.rarity.key)
        put("stars", sk.rarity.stars)
        put("frame1Url", sk.frame1Url ?: JSONObject.NULL)
        put("frame2Url", sk.frame2Url ?: JSONObject.NULL)
        put("souvenirPostcardUrl", sk.souvenirPostcardUrl ?: JSONObject.NULL)
        put("seasonId", sk.seasonId)
        put("hasBundledDrawable", BundledSkins.bundledFramesFor(sk.id) != null)
    }

    private val base64PathCache = LruCache<String, String>(160)

    /**
     * Decodes a postcard WebP/image base64 blob once onto Android's cache directory so the
     * RN bridge sends a tiny `file://` path instead of re-serializing 50-150KB base64 strings
     * on every state emission.
     */
    private fun ensureCachedImageFile(context: Context, base64: String): String? {
        val raw = base64.trim()
        val trimmed = if (raw.startsWith("data:", ignoreCase = true)) {
            raw.substringAfter("base64,", raw).trim()
        } else {
            raw
        }
        if (trimmed.isEmpty()) return null
        val head = if (trimmed.length > 32) trimmed.substring(0, 32) else trimmed
        val memKey = "${trimmed.length}_${trimmed.hashCode()}_${head.hashCode()}"
        base64PathCache.get(memKey)?.let { cachedPath ->
            if (File(cachedPath).isFile) return cachedPath
        }
        return runCatching {
            val digest = MessageDigest.getInstance("SHA-256").digest(trimmed.toByteArray(Charsets.UTF_8))
            val hex = digest.take(12).joinToString("") { "%02x".format(it) }
            val dir = File(context.cacheDir, "paw_img_cache")
            if (!dir.exists()) dir.mkdirs()
            val outFile = File(dir, "$hex.webp")
            if (!outFile.isFile || outFile.length() == 0L) {
                val bytes = Base64.decode(trimmed, Base64.DEFAULT)
                val tmpFile = File(dir, "$hex.tmp.${Thread.currentThread().id}")
                tmpFile.writeBytes(bytes)
                if (!tmpFile.renameTo(outFile)) {
                    outFile.writeBytes(bytes)
                    tmpFile.delete()
                }
            }
            val abs = outFile.absolutePath
            base64PathCache.put(memKey, abs)
            abs
        }.getOrNull()
    }

    private fun serializePostcardJson(context: Context, pc: Postcard): JSONObject = JSONObject().apply {
        val existingLocal = pc.localPhotoPath?.takeIf { it.isNotBlank() && File(it).isFile }
        val resolvedLocal = existingLocal
            ?: pc.photoBase64?.takeIf { it.isNotBlank() }?.let { ensureCachedImageFile(context, it) }

        put("id", pc.id)
        put("fromUserId", pc.fromUserId)
        put("fromDisplayName", pc.fromDisplayName)
        put("toUserId", pc.toUserId)
        put("toDisplayName", pc.toDisplayName)
        put("messengerSkinId", pc.messengerSkinId)
        put("messengerFrame1Url", pc.messengerFrame1Url ?: JSONObject.NULL)
        put("messengerFrame2Url", pc.messengerFrame2Url ?: JSONObject.NULL)
        put("frameThemeId", pc.frameThemeId)
        put("souvenirImageUrl", pc.souvenirImageUrl ?: JSONObject.NULL)
        // Omit large inline photoBase64 over the bridge once disk-cached; JS services hydrate on demand
        put("photoBase64", if (resolvedLocal != null) JSONObject.NULL else (pc.photoBase64 ?: JSONObject.NULL))
        put("localPhotoPath", resolvedLocal ?: (pc.localPhotoPath ?: JSONObject.NULL))
        put("message", pc.message)
        put("isSouvenir", pc.isSouvenir)
        put("isBaked", pc.isBaked)
        put("read", pc.read)
        put("createdAtMs", pc.createdAtMs)
    }

    private fun serializeBulletinJson(context: Context, post: BulletinPost): JSONObject = JSONObject().apply {
        put("id", post.id)
        put("authorUserId", post.authorUserId)
        put("authorDisplayName", post.authorDisplayName)
        put("authorAvatarType", post.authorAvatarType)
        put("authorAvatarId", post.authorAvatarId)
        put("authorAvatarBase64", post.authorAvatarBase64 ?: JSONObject.NULL)
        put("authorFrame1Url", post.authorFrame1Url ?: JSONObject.NULL)
        put("authorFrame2Url", post.authorFrame2Url ?: JSONObject.NULL)
        put("text", post.text)
        put("attachedPostcard", post.attachedPostcard?.let { serializePostcardJson(context, it) } ?: JSONObject.NULL)
        put("likedBy", JSONArray(post.likedBy))
        put("mentionedUserIds", JSONArray(post.mentionedUserIds))
        put("reactions", JSONObject().apply {
            post.reactions.forEach { (emoji, uids) -> put(emoji, JSONArray(uids)) }
        })
        put("comments", JSONArray().apply {
            post.comments.forEach { c ->
                put(JSONObject().apply {
                    put("id", c.id)
                    put("authorUserId", c.authorUserId)
                    put("authorDisplayName", c.authorDisplayName)
                    put("text", c.text)
                    put("createdAtMs", c.createdAtMs)
                })
            }
        })
        put("createdAtMs", post.createdAtMs)
    }
}
