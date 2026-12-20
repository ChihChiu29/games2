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
import com.stepparty.app.data.PetCareEngine
import com.stepparty.app.data.UserPreferences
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
        if (entries.isEmpty()) return Result.success()

        return runCatching {
            val boostPct = if (profile.avatarType == "preset" && profile.avatarId.isNotBlank()) {
                val gState = runCatching { repo.getGachaUserState() }.getOrNull()
                if (gState != null) {
                    val nowMs = System.currentTimeMillis()
                    val hearts = PetCareEngine.stateFor(profile.avatarId, gState.petHearts, nowMs).effectiveHearts(nowMs)
                    val rarity = PetCareEngine.rarityForSkin(profile.avatarId, BundledSkins.santaSeason202612, gState)
                    PetCareEngine.stepBoostPercent(hearts, rarity)
                } else {
                    0
                }
            } else {
                0
            }
            repo.syncDailySteps(profile = profile, entries = entries, petBoostPercent = boostPct)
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
            val req = PeriodicWorkRequestBuilder<StepSyncWorker>(1, TimeUnit.HOURS)
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                req,
            )
        }
    }
}
