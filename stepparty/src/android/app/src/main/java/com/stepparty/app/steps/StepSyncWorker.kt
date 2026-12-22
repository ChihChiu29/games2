package com.stepparty.app.steps

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.stepparty.app.data.BundledSkins
import com.stepparty.app.data.FirebaseRepository
import com.stepparty.app.data.FoodCatalog
import com.stepparty.app.data.PetCareEngine
import com.stepparty.app.data.PostcardCatalog
import com.stepparty.app.data.PresetAvatars
import com.stepparty.app.data.TwTimeUtils
import com.stepparty.app.data.UserPreferences
import com.stepparty.app.notifications.PawPartyNotificationHelper
import com.stepparty.app.ui.theme.AppLanguage
import com.stepparty.app.ui.theme.stringsFor
import com.stepparty.app.widget.PawPartyWidgetProvider
import com.stepparty.app.widget.PawPartyWidgetSnapshot
import com.stepparty.app.widget.PawPartyWidgetStore
import kotlinx.coroutines.flow.first
import java.util.concurrent.TimeUnit

class StepSyncWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val prefs = UserPreferences(applicationContext)
        val profile = prefs.profileFlow.first()
        if (!profile.setupComplete || profile.roomId.isBlank()) {
            return Result.success()
        }
        val repo = FirebaseRepository(applicationContext)
        if (!repo.isConfigured()) {
            return Result.success()
        }
        val stepManager = StepManager(applicationContext, prefs)
        val entries = stepManager.readRecentDailySteps(daysBack = 7)

        return runCatching {
            // Do not re-add the player to the room if they were kicked while offline
            // (let network errors propagate to Result.retry() instead of falling through)
            if (repo.hasPendingKickNotice(profile.roomId)) {
                return Result.success()
            }

            // Layer B ($0 Spark-tier periodic fallback): check unread postcards & social events
            // even when Android killed the app process, with strict local deduplication.
            val isZh = AppLanguage.resolve(profile.languageCode) == AppLanguage.ZH
            val seasonForNotif = runCatching { repo.getCurrentGachaSeason() }.getOrDefault(BundledSkins.santaSeason202612)
            runCatching {
                val snap = repo.getMyPostcards(profile.roomId)
                snap.incomingTransit.filter { !it.read && !it.rejected }.forEach { pc ->
                    PawPartyNotificationHelper.notifyPostcard(applicationContext, pc, isZh)
                }
            }
            runCatching {
                val socialEvents = repo.getIncomingSocialEvents(profile.roomId)
                socialEvents.forEach { ev ->
                    val food = ev.foodId?.let { fid -> FoodCatalog.byId(fid, seasonForNotif.foods) }
                    val foodLabel = food?.let { "${it.emoji} ${if (isZh) it.nameZh else it.nameEn}" }
                    PawPartyNotificationHelper.notifySocialEvent(applicationContext, ev, foodLabel, isZh)
                }
            }

            if (entries.isEmpty()) return Result.success()
            repo.syncDailySteps(profile = profile, entries = entries) { newRawDelta ->
                if (profile.avatarType != "preset" || profile.avatarId.isBlank()) return@syncDailySteps 0
                val season = runCatching { repo.getCurrentGachaSeason() }.getOrDefault(BundledSkins.santaSeason202612)
                val gState = runCatching { repo.getGachaUserState() }.getOrNull() ?: return@syncDailySteps 0
                val nowMs = System.currentTimeMillis()
                val curPet = PetCareEngine.stateFor(profile.avatarId, gState.petHearts, nowMs)
                val updatedPet = if (newRawDelta > 0) {
                    PetCareEngine.applyWalkSteps(curPet, newRawDelta, nowMs)
                } else {
                    curPet
                }
                if (newRawDelta > 0) {
                    // syncDailySteps already updated stepYears before this callback, so gState.lifetimeSteps
                    // already includes newRawDelta when lastWalkHeartSteps was uninitialized (< 0).
                    val nextWalkSteps = if (gState.lastWalkHeartSteps < 0) {
                        gState.lifetimeSteps
                    } else {
                        maxOf(gState.lastWalkHeartSteps + newRawDelta, gState.lifetimeSteps)
                    }
                    val updatedHearts = updatedPet.effectiveHearts(nowMs)
                    val shouldClaimSouvenir = updatedHearts >= PetCareEngine.MAX_HEARTS - 1e-6 &&
                        profile.avatarId !in gState.souvenirClaimedSkinIds
                    var souvenirSaved = false
                    if (shouldClaimSouvenir) {
                        val lang = AppLanguage.resolve(profile.languageCode)
                        val skinMeta = season.skins.firstOrNull { it.id == profile.avatarId }
                            ?: gState.unlockedSkinsMeta[profile.avatarId]
                            ?: BundledSkins.byId(profile.avatarId)
                        val petName = skinMeta?.localizedName(lang)
                            ?: stringsFor(lang).presetLabels[profile.avatarId]
                            ?: PresetAvatars.all.firstOrNull { it.id == profile.avatarId }?.label
                            ?: profile.avatarId
                        val souvenir = PostcardCatalog.buildFiveHeartSouvenir(
                            skinId = profile.avatarId,
                            petName = petName,
                            frame1Url = skinMeta?.frame1Url,
                            frame2Url = skinMeta?.frame2Url,
                            userId = profile.userId,
                            displayName = profile.displayName.ifBlank { "Me" },
                            language = lang,
                            nowMs = nowMs,
                            souvenirImageUrl = skinMeta?.souvenirPostcardUrl,
                        )
                        souvenirSaved = runCatching { repo.saveSouvenirPostcard(souvenir) }.isSuccess
                    }
                    val nextState = gState.copy(
                        lifetimeSteps = maxOf(gState.lifetimeSteps, nextWalkSteps),
                        petHearts = gState.petHearts + (profile.avatarId to updatedPet),
                        lastWalkHeartSteps = nextWalkSteps,
                        souvenirClaimedSkinIds = if (souvenirSaved) {
                            gState.souvenirClaimedSkinIds + profile.avatarId
                        } else {
                            gState.souvenirClaimedSkinIds
                        },
                    )
                    runCatching { repo.saveGachaUserState(nextState) }
                }
                val rarity = PetCareEngine.rarityForSkin(profile.avatarId, season, gState)
                val inBanner = PetCareEngine.isInCurrentBanner(profile.avatarId, season)
                PetCareEngine.stepBoostPercent(updatedPet.effectiveHearts(nowMs), rarity, inBanner)
            }
            // Refresh the Home Screen Widget with latest steps & rank
            val room = runCatching { repo.getRoomCurrent(profile.roomId) }.getOrNull()
            val selfPlayer = room?.players?.firstOrNull { it.userId == profile.userId }
            val prevSnap = PawPartyWidgetStore.load(applicationContext)
            val sameRoom = prevSnap.roomId == profile.roomId
            val todayDate = TwTimeUtils.todayTw().toString()
            val todayEntrySteps = entries.firstOrNull { it.date == todayDate }?.steps ?: 0
            PawPartyWidgetStore.save(
                applicationContext,
                PawPartyWidgetSnapshot(
                    displayName = profile.displayName,
                    roomId = profile.roomId,
                    todaySteps = selfPlayer?.todaySteps ?: todayEntrySteps,
                    weeklySteps = selfPlayer?.weeklySteps ?: if (sameRoom) prevSnap.weeklySteps else 0,
                    rank = selfPlayer?.rank ?: if (sameRoom) prevSnap.rank else 0,
                    totalPlayers = selfPlayer?.totalPlayers ?: if (sameRoom) prevSnap.totalPlayers else 0,
                    avatarType = profile.avatarType,
                    avatarId = profile.avatarId,
                    avatarBase64 = profile.avatarBase64,
                    avatarFrame1Url = profile.avatarFrame1Url,
                    languageCode = profile.languageCode,
                ),
            )
            if (profile.avatarType == "preset" && !profile.avatarFrame1Url.isNullOrBlank()) {
                PawPartyWidgetStore.cacheRemotePetSpriteIfNeeded(applicationContext, profile.avatarFrame1Url)
            }
            PawPartyWidgetProvider.requestUpdate(applicationContext)
            Result.success()
        }.getOrElse {
            Result.retry()
        }
    }

    companion object {
        private const val WORK_NAME = "stepparty_periodic_sync"

        fun schedule(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val req = PeriodicWorkRequestBuilder<StepSyncWorker>(15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.UPDATE,
                req,
            )
        }
    }
}
