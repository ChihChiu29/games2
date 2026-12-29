package com.stepparty.app.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.stepparty.app.BuildConfig
import com.stepparty.app.audio.BgmPlayer
import com.stepparty.app.data.AppUpdateInfo
import com.stepparty.app.data.AppUpdater
import com.stepparty.app.data.BulletinPost
import com.stepparty.app.data.BundledSkins
import com.stepparty.app.data.CoopGoalEngine
import com.stepparty.app.data.DailyHistoryResponse
import com.stepparty.app.data.DailyStepEntry
import com.stepparty.app.data.FirebaseRepository
import com.stepparty.app.data.FoodCatalog
import com.stepparty.app.data.FoodForageEngine
import com.stepparty.app.data.ForagedFoodDrop
import com.stepparty.app.data.GachaEngine
import com.stepparty.app.data.GachaRollResult
import com.stepparty.app.data.GachaSeason
import com.stepparty.app.data.GachaSkin
import com.stepparty.app.data.GachaUserState
import com.stepparty.app.data.HistoryWeek
import com.stepparty.app.data.InstallLaunchResult
import com.stepparty.app.data.KickCooldownException
import com.stepparty.app.data.KickVoteEngine
import com.stepparty.app.data.KickVoteSummary
import com.stepparty.app.data.LocalPostcardStore
import com.stepparty.app.data.LocalProfile
import com.stepparty.app.data.PetCareEngine
import com.stepparty.app.data.Postcard
import com.stepparty.app.data.PostcardCatalog
import com.stepparty.app.data.PostcardExporter
import com.stepparty.app.data.PresetAvatars
import com.stepparty.app.data.RoomCurrentResponse
import com.stepparty.app.data.RoomHistoryResponse
import com.stepparty.app.data.RoomPlayer
import com.stepparty.app.data.RoomRankingUtils
import com.stepparty.app.data.SocialEvent
import com.stepparty.app.data.TwTimeUtils
import com.stepparty.app.data.UserPreferences
import com.stepparty.app.data.WalkStreakEngine
import com.stepparty.app.data.WalkingCompanion
import com.stepparty.app.notifications.PawPartyNotificationHelper
import com.stepparty.app.steps.StepManager
import com.stepparty.app.steps.StepSourceStatus
import com.stepparty.app.steps.StepSyncWorker
import com.stepparty.app.ui.theme.AppLanguage
import com.stepparty.app.ui.theme.stringsFor
import com.stepparty.app.widget.PawPartyWidgetProvider
import com.stepparty.app.ota.OtaBundleManager
import com.stepparty.app.ota.OtaCheckResult
import com.stepparty.app.widget.PawPartyWidgetSnapshot
import com.stepparty.app.widget.PawPartyWidgetStore
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

data class StepPartyUiState(
    val initialized: Boolean = false,
    val firebaseConfigured: Boolean = true,
    val language: AppLanguage = AppLanguage.fromDeviceLocale(),
    val bgmEnabled: Boolean = true,
    val profile: LocalProfile = LocalProfile(
        userId = "",
        displayName = "",
        avatarType = "preset",
        avatarId = "shiba",
        avatarBase64 = null,
        customMessages = List(5) { "" },
        roomId = "",
        setupComplete = false,
    ),
    val stepSourceStatus: StepSourceStatus = StepSourceStatus.UNAVAILABLE,
    val roomCurrent: RoomCurrentResponse? = null,
    val roomHistory: RoomHistoryResponse? = null,
    val weeklyRecap: HistoryWeek? = null,
    val dailyHistory: DailyHistoryResponse? = null,
    val selectedChartDays: Int = 30,
    val gachaSeason: GachaSeason = BundledSkins.santaSeason202612,
    val gachaState: GachaUserState = GachaUserState(),
    val lastGachaRoll: GachaRollResult? = null,
    val recentForageDrops: List<ForagedFoodDrop> = emptyList(),
    val cheeredTodayIds: Set<String> = emptySet(),
    val incomingSocialEvents: List<SocialEvent> = emptyList(),
    val receivedPostcards: List<Postcard> = emptyList(),
    val sentPostcards: List<Postcard> = emptyList(),
    val deliveringPostcard: Postcard? = null,
    val isSendingPostcard: Boolean = false,
    val bulletinPosts: List<BulletinPost> = emptyList(),
    val unreadChatCount: Int = 0,
    val isPostingBulletin: Boolean = false,
    val kickVotesByTarget: Map<String, KickVoteSummary> = emptyMap(),
    val kickedFromRoomId: String? = null,
    val isDrawingGacha: Boolean = false,
    val bannerUpdate: AppUpdateInfo? = null,
    val availableOtaUpdate: OtaCheckResult? = null,
    val bannerDismissed: Boolean = false,
    val showUpdateDialog: Boolean = false,
    val isCheckingUpdate: Boolean = false,
    val isDownloadingUpdate: Boolean = false,
    val updateDownloadProgress: Float = 0f,
    val updateStatusMessage: String? = null,
    val isLoading: Boolean = false,
    val isSyncing: Boolean = false,
    val isOffline: Boolean = false,
    val pendingOpenTarget: String? = null,
    val errorMessage: String? = null,
    val infoMessage: String? = null,
)

class StepPartyViewModel(application: Application) : AndroidViewModel(application) {
    private val prefs = UserPreferences(application)
    private val repo = FirebaseRepository(application)
    private val localPostcards = LocalPostcardStore(application)
    private val bgmPlayer = BgmPlayer(application)
    val stepManager = StepManager(application, prefs)

    private val _uiState = MutableStateFlow(
        StepPartyUiState(firebaseConfigured = repo.isConfigured()),
    )
    val uiState: StateFlow<StepPartyUiState> = _uiState.asStateFlow()

    private var roomObserveJob: Job? = null
    private var bulletinObserveJob: Job? = null
    private var kickVotesObserveJob: Job? = null
    private var kickNoticeObserveJob: Job? = null
    private var incomingPostcardsObserveJob: Job? = null
    private var incomingSocialObserveJob: Job? = null
    private var otaSignalObserveJob: Job? = null
    @Volatile
    private var isAppInForeground: Boolean = true
    private var lastSignaledNativeCode: Int = 0
    private val pendingUpdateCallbacks = mutableListOf<(AppUpdateInfo?, String?) -> Unit>()
    private var observedRoomId: String? = null
    private val likingPostIds = mutableSetOf<String>()
    private val kickVotingTargetIds = mutableSetOf<String>()
    private val gachaMutex = Mutex()
    private val stepSyncMutex = Mutex()
    private var gachaLoaded = false
    private var postcardsLoaded = false
    private var pokeSaveJob: Job? = null
    private var hasPendingPokeSave = false
    private var pendingPokeResync = false

    init {
        startObservingOtaSignal()
        viewModelScope.launch {
            prefs.profileFlow.collect { profile ->
                val wasInit = _uiState.value.initialized
                val resolvedLang = AppLanguage.resolve(profile.languageCode)
                bgmPlayer.setEnabled(profile.bgmEnabled)
                _uiState.update {
                    it.copy(
                        initialized = true,
                        profile = profile,
                        language = resolvedLang,
                        bgmEnabled = profile.bgmEnabled,
                    )
                }
                if (profile.setupComplete && profile.roomId.isNotBlank()) {
                    if (observedRoomId != profile.roomId) {
                        startObservingRoom(profile.roomId)
                    }
                    if (!wasInit) {
                        StepSyncWorker.schedule(getApplication())
                        refreshStepStatus()
                        syncStepsAndRefreshRoom()
                        loadGachaData()
                        loadPostcards()
                        loadRoomHistory()
                        refreshCheeredToday()
                        checkIncomingSocialEvents()
                    }
                }
            }
        }
        viewModelScope.launch {
            refreshStepStatus()
            restoreCachedUpdateReminder()
            // Clean up any already-installed or older cached APKs, while preserving a pending newer APK
            // (Android often restarts the app process when toggling "Allow from this source").
            AppUpdater.cleanupCachedUpdates(
                context = getApplication(),
                currentVersionName = BuildConfig.VERSION_NAME,
                keepVersionName = _uiState.value.bannerUpdate?.versionName,
            )
        }
    }

    fun toggleLanguage() {
        val next = _uiState.value.language.toggled()
        _uiState.update { it.copy(language = next) }
        viewModelScope.launch {
            prefs.saveLanguageCode(next.code)
        }
        refreshHomeWidget()
    }

    fun toggleBgm() {
        val next = !_uiState.value.bgmEnabled
        _uiState.update { it.copy(bgmEnabled = next) }
        bgmPlayer.setEnabled(next)
        viewModelScope.launch {
            prefs.saveBgmEnabled(next)
        }
    }

    fun setBgmVolume(volume: Float) {
        bgmPlayer.setVolume(volume)
    }

    private fun currentStrings() = stringsFor(_uiState.value.language)

    private fun startObservingOtaSignal() {
        if (!repo.isConfigured() || otaSignalObserveJob?.isActive == true) return
        otaSignalObserveJob = viewModelScope.launch {
            runCatching { repo.ensureSignedIn() }
                .onSuccess {
                    repo.observeOtaSignal()
                        .catch { /* keep existing state on transient listener error */ }
                        .collect { sig ->
                            if (sig == null) {
                                _uiState.update { it.copy(availableOtaUpdate = null) }
                                return@collect
                            }
                            val activeVer = OtaBundleManager.getActiveBundleVersion(getApplication())
                            val hasNewerOta = BuildConfig.VERSION_CODE >= sig.minNativeVersionCode &&
                                OtaBundleManager.isNewerVersion(sig.bundleVersion, activeVer)
                            val otaBanner = if (hasNewerOta) {
                                OtaCheckResult(
                                    updated = true,
                                    version = sig.bundleVersion,
                                    changelogEn = sig.changelogEn,
                                    changelogZh = sig.changelogZh,
                                    message = "Content Patch v${sig.bundleVersion} available",
                                )
                            } else {
                                null
                            }
                            _uiState.update { it.copy(availableOtaUpdate = otaBanner) }

                            // Also notify if a newer App Shell APK is pushed (at most once per signaled versionCode; never auto-downloads!)
                            if (sig.latestNativeVersionCode > BuildConfig.VERSION_CODE &&
                                sig.latestNativeVersionCode > lastSignaledNativeCode
                            ) {
                                lastSignaledNativeCode = sig.latestNativeVersionCode
                                checkForUpdates(userInitiated = false)
                            }
                        }
                }
        }
    }

    private fun syncFcmToken(roomId: String) {
        if (!repo.isConfigured()) return
        com.google.firebase.messaging.FirebaseMessaging.getInstance().token
            .addOnSuccessListener { token ->
                if (!token.isNullOrBlank()) {
                    viewModelScope.launch {
                        runCatching { repo.saveFcmToken(roomId, token) }
                    }
                }
            }
    }

    private fun ensureRoomObserversAlive() {
        val profile = _uiState.value.profile
        if (!profile.setupComplete || profile.roomId.isBlank() || !repo.isConfigured()) return
        val anyDead = observedRoomId != profile.roomId ||
            roomObserveJob?.isActive != true ||
            bulletinObserveJob?.isActive != true ||
            incomingPostcardsObserveJob?.isActive != true ||
            incomingSocialObserveJob?.isActive != true
        if (anyDead) {
            startObservingRoom(profile.roomId)
        }
    }

    private fun startObservingRoom(roomId: String) {
        roomObserveJob?.cancel()
        bulletinObserveJob?.cancel()
        kickVotesObserveJob?.cancel()
        kickNoticeObserveJob?.cancel()
        incomingPostcardsObserveJob?.cancel()
        incomingSocialObserveJob?.cancel()
        observedRoomId = roomId
        if (!repo.isConfigured()) return
        syncFcmToken(roomId)
        roomObserveJob = viewModelScope.launch {
            runCatching { repo.ensureSignedIn() }
                .onSuccess {
                    repo.observeRoomCurrent(roomId)
                        .catch { err ->
                            _uiState.update { it.copy(errorMessage = "${currentStrings().liveConnFailedPrefix}${err.message}") }
                        }
                        .collect { room ->
                            _uiState.update { ui ->
                                val merged = mergeLocalStepsIntoRoom(room, ui.profile, ui) ?: room
                                ui.copy(roomCurrent = merged)
                            }
                            refreshHomeWidget()
                            checkAndClaimRoomCoopGoal(_uiState.value.roomCurrent ?: room)
                        }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(errorMessage = "${currentStrings().connFailedPrefix}${err.message}") }
                }
        }
        bulletinObserveJob = viewModelScope.launch {
            runCatching { repo.ensureSignedIn() }
                .onSuccess {
                    repo.observeRoomBulletin(roomId)
                        .catch { /* keep existing feed on transient listener error */ }
                        .collect { posts ->
                            val myUid = _uiState.value.profile.userId
                            val lastSeen = PawPartyNotificationHelper.getLastSeenChatMs(getApplication())
                            val unread = posts.count { it.createdAtMs > lastSeen && it.authorUserId != myUid }
                            _uiState.update { it.copy(bulletinPosts = posts, unreadChatCount = unread) }
                            refreshHomeWidget()
                            if (!isAppInForeground) {
                                PawPartyNotificationHelper.notifyUnreadChatBadge(
                                    getApplication(),
                                    unread,
                                    _uiState.value.language,
                                )
                            } else if (unread == 0) {
                                PawPartyNotificationHelper.cancelUnreadChatBadge(getApplication())
                            }
                        }
                }
        }
        kickVotesObserveJob = viewModelScope.launch {
            runCatching { repo.ensureSignedIn() }
                .onSuccess {
                    repo.observeKickVotes(roomId)
                        .catch { /* keep existing votes on transient listener error */ }
                        .collect { votes ->
                            _uiState.update { it.copy(kickVotesByTarget = votes) }
                        }
                }
        }
        kickNoticeObserveJob = viewModelScope.launch {
            runCatching { repo.ensureSignedIn() }
                .onSuccess {
                    repo.observeMyKickNotice(roomId)
                        .catch { /* ignore transient listener error */ }
                        .collect { kickedAtMs ->
                            if (kickedAtMs != null && _uiState.value.profile.roomId.equals(roomId, ignoreCase = true)) {
                                handleKickedFromRoom(roomId)
                            }
                        }
                }
        }
        // Layer A real-time push: incoming postcards pop immediately in foreground on ANY tab,
        // and fire an Android OS notification immediately when backgrounded!
        incomingPostcardsObserveJob = viewModelScope.launch {
            runCatching { repo.ensureSignedIn() }
                .onSuccess {
                    repo.observeIncomingPostcards(roomId)
                        .catch { /* ignore transient listener error */ }
                        .collect { incoming ->
                            if (incoming.isEmpty()) return@collect
                            val lang = _uiState.value.language
                            if (!isAppInForeground) {
                                incoming.forEach { pc ->
                                    PawPartyNotificationHelper.notifyPostcard(getApplication(), pc, lang)
                                }
                            } else {
                                incoming.forEach { pc ->
                                    PawPartyNotificationHelper.markAlreadySeen(getApplication(), "postcard:${pc.id}")
                                }
                            }
                            _uiState.update { cur ->
                                val existingIds = cur.receivedPostcards.map { it.id }.toSet()
                                val newlyAdded = incoming.filter { it.id !in existingIds }
                                val mergedReceived = (newlyAdded + cur.receivedPostcards)
                                    .sortedByDescending { it.createdAtMs }
                                cur.copy(
                                    receivedPostcards = mergedReceived,
                                    deliveringPostcard = cur.deliveringPostcard ?: incoming.firstOrNull(),
                                )
                            }
                        }
                }
        }
        // Layer A real-time push: incoming cheers & snack gifts
        incomingSocialObserveJob = viewModelScope.launch {
            runCatching { repo.ensureSignedIn() }
                .onSuccess {
                    repo.observeIncomingSocialEvents(roomId)
                        .catch { /* ignore transient listener error */ }
                        .collect { events ->
                            if (events.isEmpty()) return@collect
                            if (isAppInForeground) {
                                checkIncomingSocialEvents()
                            } else {
                                val ui = _uiState.value
                                val lang = ui.language
                                events.forEach { ev ->
                                    val food = ev.foodId?.let { fid -> FoodCatalog.byId(fid, ui.gachaSeason.foods) }
                                    val foodLabel = food?.let { "${it.emoji} ${it.localizedName(lang)}" }
                                    PawPartyNotificationHelper.notifySocialEvent(getApplication(), ev, foodLabel, lang)
                                }
                            }
                        }
                }
        }
    }

    fun startSensorIfNeeded() {
        viewModelScope.launch {
            val status = stepManager.getStatus()
            _uiState.update { it.copy(stepSourceStatus = status) }
            if (status == StepSourceStatus.HARDWARE_SENSOR_FALLBACK ||
                status == StepSourceStatus.HEALTH_CONNECT_NEEDS_PERMISSION
            ) {
                stepManager.startHardwareSensorListener(viewModelScope) { _ ->
                    // Persisted in DataStore; next sync picks it up
                }
            }
        }
    }

    fun stopSensor() {
        stepManager.stopHardwareSensorListener()
    }

    fun clearMessages() {
        _uiState.update { it.copy(errorMessage = null, infoMessage = null) }
    }

    fun refreshStepStatus() {
        viewModelScope.launch {
            val status = stepManager.getStatus()
            _uiState.update { it.copy(stepSourceStatus = status) }
        }
    }

    fun completeOnboarding(
        displayName: String,
        avatarType: String,
        avatarId: String,
        avatarBase64: String?,
        customMessages: List<String>,
        roomId: String,
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            runCatching {
                val cleanRoom = repo.normalizeRoomId(roomId)
                val finalType = if (avatarType == "custom" && !avatarBase64.isNullOrBlank()) "custom" else "preset"
                val finalId = if (finalType == "custom") "custom" else avatarId
                val finalB64 = if (finalType == "custom") avatarBase64 else null

                val uid = repo.saveProfileAndJoinRoom(
                    displayName = displayName,
                    avatarType = finalType,
                    avatarId = finalId,
                    avatarBase64 = finalB64,
                    customMessages = customMessages,
                    newRoomId = cleanRoom,
                )

                val savedProfile = LocalProfile(
                    userId = uid,
                    displayName = displayName.trim().take(32),
                    avatarType = finalType,
                    avatarId = finalId,
                    avatarBase64 = finalB64,
                    customMessages = List(5) { idx -> customMessages.getOrElse(idx) { "" }.trim() },
                    roomId = cleanRoom,
                    setupComplete = true,
                    languageCode = _uiState.value.profile.languageCode,
                )

                prefs.saveProfile(
                    userId = savedProfile.userId,
                    displayName = savedProfile.displayName,
                    avatarType = savedProfile.avatarType,
                    avatarId = savedProfile.avatarId,
                    avatarBase64 = savedProfile.avatarBase64,
                    customMessages = savedProfile.customMessages,
                    roomId = savedProfile.roomId,
                    setupComplete = true,
                )
                StepSyncWorker.schedule(getApplication())
                savedProfile
            }.onSuccess { savedProfile ->
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        profile = savedProfile,
                        roomCurrent = null,
                        roomHistory = null,
                        infoMessage = currentStrings().welcomeInfo,
                    )
                }
                if (observedRoomId != savedProfile.roomId) {
                    startObservingRoom(savedProfile.roomId)
                }
                syncStepsAndRefreshRoom(profileOverride = savedProfile)
            }.onFailure { err ->
                val msg = if (err is KickCooldownException) {
                    KickVoteEngine.formatCooldownMessage(err.roomId, err.remainingMs, _uiState.value.language)
                } else {
                    "${currentStrings().joinFailedPrefix}${err.message}"
                }
                _uiState.update {
                    it.copy(isLoading = false, errorMessage = msg)
                }
            }
        }
    }

    @Volatile
    private var latestLocalStepsByDate: Map<String, Int> = emptyMap()

    /**
     * Merges the latest local Health Connect / sensor step readings into a [RoomCurrentResponse]
     * so stale Firestore offline cache snapshots can never overwrite fresh on-device steps.
     */
    private fun mergeLocalStepsIntoRoom(
        existingRoom: RoomCurrentResponse?,
        profile: LocalProfile,
        ui: StepPartyUiState,
    ): RoomCurrentResponse? {
        val localByDate = latestLocalStepsByDate
        if (localByDate.isEmpty() || !profile.setupComplete || profile.roomId.isBlank()) return existingRoom
        val today = TwTimeUtils.todayTw()
        val ws = TwTimeUtils.weekStartSunday(today)
        val we = TwTimeUtils.weekEndSaturday(ws)
        val todayStr = today.toString()
        val wsStr = ws.toString()
        val weStr = we.toString()

        val localTodaySteps = localByDate[todayStr] ?: 0
        var localRawWeeklySteps = 0
        for (i in 0..6) {
            localRawWeeklySteps += localByDate[ws.plusDays(i.toLong()).toString()] ?: 0
        }
        val localStreak = WalkStreakEngine.computeCurrentStreak(localByDate, today)
        val boostPct = currentPetBoostPercent(profile, ui.gachaSeason, ui.gachaState)

        fun buildSelfPlayer(totalPlayers: Int): RoomPlayer = RoomPlayer(
            userId = profile.userId,
            displayName = profile.displayName.ifBlank { "Player" },
            avatarType = profile.avatarType,
            avatarId = profile.avatarId,
            avatarBase64 = profile.avatarBase64,
            avatarFrame1Url = profile.avatarFrame1Url,
            avatarFrame2Url = profile.avatarFrame2Url,
            customMessages = profile.customMessages.filter { it.isNotBlank() },
            weeklySteps = localRawWeeklySteps,
            rawWeeklySteps = localRawWeeklySteps,
            todaySteps = localTodaySteps,
            rank = 1,
            totalPlayers = totalPlayers,
            petBoostPercent = boostPct,
            walkStreak = localStreak,
        )

        return if (existingRoom != null &&
            existingRoom.roomId.equals(profile.roomId, ignoreCase = true) &&
            existingRoom.weekStart == wsStr
        ) {
            var foundSelf = false
            val mappedPlayers = existingRoom.players.map { p ->
                if (p.userId == profile.userId) {
                    foundSelf = true
                    val mergedRawWeekly = maxOf(p.rawWeeklySteps, localRawWeeklySteps)
                    val rawDelta = (mergedRawWeekly - p.rawWeeklySteps).coerceAtLeast(0)
                    val mergedWeekly = if (rawDelta > 0) {
                        p.weeklySteps + PetCareEngine.applyBoostToSteps(rawDelta, boostPct)
                    } else {
                        p.weeklySteps
                    }
                    p.copy(
                        weeklySteps = mergedWeekly,
                        rawWeeklySteps = mergedRawWeekly,
                        todaySteps = maxOf(p.todaySteps, localTodaySteps),
                        petBoostPercent = boostPct,
                        walkStreak = maxOf(p.walkStreak, localStreak),
                    )
                } else {
                    p
                }
            }
            val updatedPlayers = if (foundSelf) {
                mappedPlayers
            } else {
                mappedPlayers + buildSelfPlayer(mappedPlayers.size + 1)
            }
            val ranks = RoomRankingUtils.computeCompetitionRanks(
                updatedPlayers.associate { it.userId to it.weeklySteps }
            )
            val ranked = updatedPlayers
                .map { it.copy(rank = ranks[it.userId] ?: it.rank, totalPlayers = updatedPlayers.size) }
                .sortedWith(compareBy<RoomPlayer> { it.rank }.thenBy { it.displayName.lowercase() }.thenBy { it.userId })
            existingRoom.copy(players = ranked)
        } else {
            RoomCurrentResponse(
                roomId = profile.roomId,
                weekStart = wsStr,
                weekEnd = weStr,
                nextResetEpochMs = TwTimeUtils.nextResetEpochMs(),
                players = listOf(buildSelfPlayer(1)),
            )
        }
    }

    /**
     * Client-local step authority: immediately reflects fresh Health Connect / sensor
     * readings in the Party screen, Daily Chart, and Home Widget without waiting for Firebase.
     */
    private fun applyLocalStepsToUi(profile: LocalProfile, entries: List<DailyStepEntry>) {
        if (entries.isEmpty()) return
        val localByDate = latestLocalStepsByDate.toMutableMap()
        for (e in entries) {
            val prev = localByDate[e.date] ?: 0
            localByDate[e.date] = maxOf(prev, e.steps.coerceAtLeast(0))
        }
        latestLocalStepsByDate = localByDate

        _uiState.update { ui ->
            val updatedRoom = mergeLocalStepsIntoRoom(ui.roomCurrent, profile, ui)
            val updatedDaily = ui.dailyHistory?.let { dh ->
                val mergedEntries = dh.entries.map { e ->
                    val localVal = localByDate[e.date]
                    if (localVal != null && localVal > e.steps) e.copy(steps = localVal) else e
                }
                val total = mergedEntries.sumOf { it.steps }
                val avg = if (mergedEntries.isNotEmpty()) total / mergedEntries.size else 0
                val maxEntry = mergedEntries.maxByOrNull { it.steps }
                dh.copy(
                    totalSteps = total,
                    avgSteps = avg,
                    maxSteps = maxEntry?.steps ?: 0,
                    maxDate = if ((maxEntry?.steps ?: 0) > 0) maxEntry?.date else null,
                    entries = mergedEntries,
                )
            }
            ui.copy(roomCurrent = updatedRoom, dailyHistory = updatedDaily)
        }
        refreshHomeWidget()
    }

    /**
     * Foreground local-only step refresh (zero Firebase reads/writes).
     * Called on a lightweight 10-second ticker while the app is open so the Party
     * page reflects new steps promptly without requiring a tab switch.
     */
    fun refreshLocalStepsOnly() {
        viewModelScope.launch {
            val profile = _uiState.value.profile
            if (!profile.setupComplete || profile.roomId.isBlank()) return@launch
            val entries: List<DailyStepEntry> = runCatching {
                stepManager.readRecentDailySteps(daysBack = 7)
            }.getOrDefault(emptyList())
            applyLocalStepsToUi(profile, entries)
        }
    }

    fun syncStepsAndRefreshRoom(profileOverride: LocalProfile? = null) {
        viewModelScope.launch {
            val profile = profileOverride ?: _uiState.value.profile
            if (!profile.setupComplete || profile.roomId.isBlank()) return@launch
            _uiState.update { it.copy(isSyncing = true, errorMessage = null) }

            // Channel A (Client-Local First): always read Health Connect / sensor locally &
            // update UI immediately — works 100% offline with zero Firebase dependency.
            val status = runCatching { stepManager.getStatus() }.getOrDefault(StepSourceStatus.UNAVAILABLE)
            _uiState.update { it.copy(stepSourceStatus = status) }
            val entries: List<DailyStepEntry> = runCatching {
                stepManager.readRecentDailySteps(daysBack = 14)
            }.getOrDefault(emptyList())
            applyLocalStepsToUi(profile, entries)

            // Best-effort Firebase push (Client -> Firebase) + room refresh (Firebase -> Client)
            runCatching {
                if (repo.isConfigured() && repo.hasPendingKickNotice(profile.roomId)) {
                    _uiState.update { it.copy(isSyncing = false) }
                    handleKickedFromRoom(profile.roomId)
                    return@launch
                }
                if (!gachaLoaded && repo.isConfigured()) {
                    gachaMutex.withLock {
                        if (!gachaLoaded) loadGachaDataLocked()
                    }
                }
                stepSyncMutex.withLock {
                    // Re-check room membership in case observeMyKickNotice removed us concurrently
                    if (!_uiState.value.profile.roomId.equals(profile.roomId, ignoreCase = true)) {
                        _uiState.update { it.copy(isSyncing = false) }
                        return@launch
                    }
                    repo.syncDailySteps(profile = profile, entries = entries) { newRawDelta ->
                        gachaMutex.withLock {
                            val uiNow = _uiState.value
                            val nowMs = System.currentTimeMillis()
                            var gState = uiNow.gachaState
                            // Never mutate or save gachaState if server state has not been loaded yet!
                            if (!gachaLoaded || !gState.loadedFromServer) {
                                return@withLock 0
                            }
                            if (newRawDelta > 0) {
                                val walkingIds = profile.effectiveWalkingPetIds()
                                val updatedHeartsMap = gState.petHearts.toMutableMap()
                                for (pid in walkingIds) {
                                    val curPet = PetCareEngine.stateFor(pid, updatedHeartsMap, nowMs)
                                    updatedHeartsMap[pid] = PetCareEngine.applyWalkSteps(curPet, newRawDelta, nowMs)
                                }
                                val baseWalkSteps = if (gState.lastWalkHeartSteps < 0) {
                                    gState.lifetimeSteps
                                } else {
                                    gState.lastWalkHeartSteps
                                }
                                val nextWalkSteps = maxOf(baseWalkSteps + newRawDelta, gState.lifetimeSteps)
                                val walkedBase = gState.copy(
                                    lifetimeSteps = maxOf(gState.lifetimeSteps, nextWalkSteps),
                                    petHearts = updatedHeartsMap,
                                    lastWalkHeartSteps = nextWalkSteps,
                                )
                                // Walking accelerates foraging: +1 bonus hour per 2,000 raw steps
                                val (walkedState, stepForageDrops) = FoodForageEngine.rollStepBonusForaging(
                                    rawStepsDelta = newRawDelta,
                                    season = uiNow.gachaSeason,
                                    state = walkedBase,
                                    nowMs = nowMs,
                                )
                                val (souvenirState, newSouvenirs) = checkAndClaimFiveHeartSouvenirs(
                                    profile,
                                    uiNow.gachaSeason,
                                    walkedState,
                                    nowMs,
                                )
                                val (persistedState, savedSouvenirs) = if (repo.isConfigured()) {
                                    saveSouvenirsFirst(walkedState, souvenirState, newSouvenirs).also { (st, _) ->
                                        runCatching { repo.saveGachaUserState(st) }
                                    }
                                } else {
                                    souvenirState to newSouvenirs
                                }
                                gState = persistedState
                                _uiState.update {
                                    val existingIds = it.receivedPostcards.map { p -> p.id }.toSet()
                                    val added = savedSouvenirs.filter { s -> s.id !in existingIds }
                                    it.copy(
                                        gachaState = gState,
                                        receivedPostcards = if (added.isNotEmpty()) added + it.receivedPostcards else it.receivedPostcards,
                                        deliveringPostcard = it.deliveringPostcard ?: added.firstOrNull(),
                                        recentForageDrops = if (stepForageDrops.isNotEmpty()) it.recentForageDrops + stepForageDrops else it.recentForageDrops,
                                    )
                                }
                            }
                            currentPetBoostPercent(profile, uiNow.gachaSeason, gState)
                        }
                    }
                }
                repo.getRoomCurrent(profile.roomId)
            }.onSuccess { room ->
                _uiState.update { ui ->
                    val merged = mergeLocalStepsIntoRoom(room, profile, ui) ?: room
                    ui.copy(isSyncing = false, isOffline = false, roomCurrent = merged)
                }
                refreshHomeWidget()
                loadGachaData()
                refreshCheeredToday()
                checkIncomingSocialEvents()
                checkAndClaimRoomCoopGoal(_uiState.value.roomCurrent ?: room)
            }.onFailure { err ->
                refreshHomeWidget()
                val offline = isNetworkFailure(err)
                _uiState.update {
                    it.copy(
                        isSyncing = false,
                        isOffline = offline,
                        errorMessage = if (offline) null else "${currentStrings().syncFailedPrefix}${err.message}",
                    )
                }
            }
        }
    }

    private fun isNetworkFailure(err: Throwable): Boolean {
        var cur: Throwable? = err
        while (cur != null) {
            if (cur is java.io.IOException) return true
            if (cur is com.google.firebase.FirebaseNetworkException) return true
            if (cur is com.google.firebase.firestore.FirebaseFirestoreException &&
                cur.code == com.google.firebase.firestore.FirebaseFirestoreException.Code.UNAVAILABLE
            ) return true
            cur = cur.cause
        }
        return false
    }

    fun loadRoomHistory() {
        viewModelScope.launch {
            val profile = _uiState.value.profile
            if (!profile.setupComplete || profile.roomId.isBlank()) return@launch
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            runCatching {
                repo.getRoomHistory(profile.roomId)
            }.onSuccess { hist ->
                val todayWs = TwTimeUtils.weekStartSunday(TwTimeUtils.todayTw()).toString()
                val latestPast = hist.weeks.firstOrNull { it.weekStart < todayWs && it.rankings.isNotEmpty() }
                val recapPrefs = getApplication<Application>().getSharedPreferences("pawparty_recap_prefs", android.content.Context.MODE_PRIVATE)
                val lastSeenKey = "last_seen_recap_${profile.roomId}"
                val lastSeen = recapPrefs.getString(lastSeenKey, null)
                val showRecap = if (latestPast != null && latestPast.weekStart != lastSeen) latestPast else null
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        roomHistory = hist,
                        weeklyRecap = it.weeklyRecap ?: showRecap,
                    )
                }
            }.onFailure { err ->
                _uiState.update { it.copy(isLoading = false, errorMessage = "${currentStrings().loadHistoryFailedPrefix}${err.message}") }
            }
        }
    }

    fun loadDailyHistory(days: Int = _uiState.value.selectedChartDays) {
        viewModelScope.launch {
            val profile = _uiState.value.profile
            if (!profile.setupComplete) return@launch
            _uiState.update { it.copy(isLoading = true, selectedChartDays = days, errorMessage = null) }
            val localEntries = runCatching {
                stepManager.readRecentDailySteps(daysBack = days.coerceAtMost(30))
            }.getOrDefault(emptyList())
            val localByDate = localEntries.associate { it.date to it.steps }
            runCatching {
                repo.getDailyHistory(days)
            }.onSuccess { daily ->
                val mergedEntries = daily.entries.map { e ->
                    val localVal = localByDate[e.date]
                    if (localVal != null && localVal > e.steps) e.copy(steps = localVal) else e
                }
                val total = mergedEntries.sumOf { it.steps }
                val avg = if (mergedEntries.isNotEmpty()) total / mergedEntries.size else 0
                val maxEntry = mergedEntries.maxByOrNull { it.steps }
                val mergedDaily = daily.copy(
                    totalSteps = total,
                    avgSteps = avg,
                    maxSteps = maxEntry?.steps ?: 0,
                    maxDate = if ((maxEntry?.steps ?: 0) > 0) maxEntry?.date else null,
                    entries = mergedEntries,
                )
                _uiState.update { it.copy(isLoading = false, dailyHistory = mergedDaily) }
            }.onFailure { err ->
                if (localEntries.isNotEmpty()) {
                    val today = TwTimeUtils.todayTw()
                    val clampedDays = days.coerceAtMost(30)
                    val built = (clampedDays - 1 downTo 0).map { offset ->
                        val ds = today.minusDays(offset.toLong()).toString()
                        DailyStepEntry(date = ds, steps = localByDate[ds] ?: 0)
                    }
                    val total = built.sumOf { it.steps }
                    val avg = if (built.isNotEmpty()) total / built.size else 0
                    val maxEntry = built.maxByOrNull { it.steps }
                    val fallbackDaily = DailyHistoryResponse(
                        userId = profile.userId,
                        startDate = built.first().date,
                        endDate = built.last().date,
                        days = built.size,
                        totalSteps = total,
                        avgSteps = avg,
                        maxSteps = maxEntry?.steps ?: 0,
                        maxDate = if ((maxEntry?.steps ?: 0) > 0) maxEntry?.date else null,
                        entries = built,
                    )
                    _uiState.update { it.copy(isLoading = false, dailyHistory = fallbackDaily) }
                } else {
                    _uiState.update { it.copy(isLoading = false, errorMessage = "${currentStrings().loadChartFailedPrefix}${err.message}") }
                }
            }
        }
    }

    fun loadGachaData() {
        viewModelScope.launch {
            if (!repo.isConfigured()) return@launch
            gachaMutex.withLock {
                loadGachaDataLocked()
            }
        }
    }

    private suspend fun loadGachaDataLocked() {
        if (!repo.isConfigured()) return
        // Flush any unsaved debounced poke before reading Firestore so we never overwrite recent pokes
        if (hasPendingPokeSave && gachaLoaded) {
            pokeSaveJob?.cancel()
            hasPendingPokeSave = false
            runCatching { repo.saveGachaUserState(_uiState.value.gachaState) }
        }
        val profile = _uiState.value.profile
        val roomId = profile.roomId
        runCatching {
            val season = repo.getCurrentGachaSeason()
            val rawState = repo.getGachaUserState()
            val (claimedState, wonWeeks) = if (roomId.isNotBlank()) {
                runCatching { repo.claimWeeklyWinnerRewards(roomId, rawState) }
                    .getOrDefault(rawState to emptyList())
            } else {
                rawState to emptyList()
            }
            // Award walking hearts (+1.0 per 10k new steps), roll hourly foraging, and check all 5-heart souvenirs
            val nowMs = System.currentTimeMillis()
            val walkedState = applyWalkingHeartProgress(profile, claimedState, nowMs)
            val (foragedState, forageDrops) = FoodForageEngine.rollForaging(season, walkedState, nowMs)
            val (souvenirState, newSouvenirs) = checkAndClaimFiveHeartSouvenirs(profile, season, foragedState, nowMs)
            val (finalState, savedSouvenirs) = saveSouvenirsFirst(foragedState, souvenirState, newSouvenirs)
            if (finalState !== claimedState) {
                runCatching { repo.saveGachaUserState(finalState) }
            }
            Triple(season, finalState, Triple(wonWeeks, forageDrops, savedSouvenirs))
        }.onSuccess { (season, gState, extras) ->
            val (wonWeeks, forageDrops, newSouvenirs) = extras
            gachaLoaded = true
            _uiState.update {
                val existingIds = it.receivedPostcards.map { p -> p.id }.toSet()
                val addedSouvenirs = newSouvenirs.filter { s -> s.id !in existingIds }
                it.copy(
                    gachaSeason = season,
                    gachaState = gState,
                    recentForageDrops = if (forageDrops.isNotEmpty()) {
                        it.recentForageDrops + forageDrops
                    } else {
                        it.recentForageDrops
                    },
                    receivedPostcards = if (addedSouvenirs.isNotEmpty()) {
                        addedSouvenirs + it.receivedPostcards
                    } else {
                        it.receivedPostcards
                    },
                    deliveringPostcard = it.deliveringPostcard ?: addedSouvenirs.firstOrNull(),
                    infoMessage = if (wonWeeks.isNotEmpty()) {
                        currentStrings().weeklyWinnerRewardInfo(wonWeeks.size)
                    } else {
                        it.infoMessage
                    },
                )
            }
            _uiState.value.roomCurrent?.let { checkAndClaimRoomCoopGoal(it) }
        }
    }

    fun dismissWeeklyRecap() {
        val recap = _uiState.value.weeklyRecap
        val roomId = _uiState.value.profile.roomId
        if (recap != null && roomId.isNotBlank()) {
            val recapPrefs = getApplication<Application>().getSharedPreferences("pawparty_recap_prefs", android.content.Context.MODE_PRIVATE)
            recapPrefs.edit().putString("last_seen_recap_$roomId", recap.weekStart).apply()
        }
        _uiState.update { it.copy(weeklyRecap = null) }
    }

    private fun resolveWalkingCompanions(
        profile: LocalProfile,
        season: GachaSeason,
        state: GachaUserState,
    ): List<WalkingCompanion> = profile.effectiveWalkingPetIds().map { pid ->
        val meta = season.skins.firstOrNull { it.id == pid }
            ?: state.unlockedSkinsMeta[pid]
            ?: BundledSkins.byId(pid)
        WalkingCompanion(
            id = pid,
            frame1Url = meta?.frame1Url,
            frame2Url = meta?.frame2Url,
        )
    }

    private fun currentPetBoostPercent(
        profile: LocalProfile,
        season: GachaSeason,
        state: GachaUserState,
    ): Int {
        val walkingIds = profile.effectiveWalkingPetIds()
        if (walkingIds.isEmpty()) return 0
        val nowMs = System.currentTimeMillis()
        return walkingIds.mapIndexed { idx, pid ->
            val hearts = PetCareEngine.stateFor(pid, state.petHearts, nowMs).effectiveHearts(nowMs)
            val rarity = PetCareEngine.rarityForSkin(pid, season, state)
            val inBanner = PetCareEngine.isInCurrentBanner(pid, season)
            val base = PetCareEngine.stepBoostPercent(hearts, rarity, inBanner)
            if (idx == 0) PetCareEngine.applyLeadMultiplier(base) else base
        }.sum()
    }

    private fun applyWalkingHeartProgress(
        profile: LocalProfile,
        state: GachaUserState,
        nowMs: Long,
    ): GachaUserState {
        if (state.lastWalkHeartSteps < 0) {
            return state.copy(lastWalkHeartSteps = state.lifetimeSteps)
        }
        val delta = state.lifetimeSteps - state.lastWalkHeartSteps
        if (delta <= 0) return state
        val walkingIds = profile.effectiveWalkingPetIds()
        if (walkingIds.isEmpty()) {
            return state.copy(lastWalkHeartSteps = state.lifetimeSteps)
        }
        val nextHearts = state.petHearts.toMutableMap()
        for (pid in walkingIds) {
            val cur = PetCareEngine.stateFor(pid, nextHearts, nowMs)
            nextHearts[pid] = PetCareEngine.applyWalkSteps(cur, delta, nowMs)
        }
        return state.copy(
            petHearts = nextHearts,
            lastWalkHeartSteps = state.lifetimeSteps,
        )
    }

    fun checkForaging() {
        viewModelScope.launch {
            if (!repo.isConfigured()) return@launch
            gachaMutex.withLock {
                if (!gachaLoaded) {
                    loadGachaDataLocked()
                    return@withLock
                }
                val ui = _uiState.value
                val nowMs = System.currentTimeMillis()
                val (nextState, drops) = FoodForageEngine.rollForaging(ui.gachaSeason, ui.gachaState, nowMs)
                if (nextState !== ui.gachaState) {
                    _uiState.update {
                        it.copy(
                            gachaState = nextState,
                            recentForageDrops = if (drops.isNotEmpty()) {
                                it.recentForageDrops + drops
                            } else {
                                it.recentForageDrops
                            },
                        )
                    }
                    runCatching { repo.saveGachaUserState(nextState) }
                }
            }
        }
    }

    fun dismissForageDrops() {
        _uiState.update { it.copy(recentForageDrops = emptyList()) }
    }

    fun feedPetWithFood(skinId: String, foodId: String) {
        viewModelScope.launch {
            var shouldResyncRoom = false
            gachaMutex.withLock {
                if (!gachaLoaded && repo.isConfigured()) {
                    loadGachaDataLocked()
                    if (!gachaLoaded) return@withLock
                }
                val ui = _uiState.value
                val nowMs = System.currentTimeMillis()
                val fed = FoodForageEngine.feedPet(skinId, foodId, ui.gachaState, nowMs, ui.gachaSeason.foods) ?: return@withLock
                val (fedState, _) = fed
                val (nextState, newSouvenirs) = checkAndClaimFiveHeartSouvenirs(ui.profile, ui.gachaSeason, fedState, nowMs)
                val (finalState, savedSouvenirs) = if (repo.isConfigured()) {
                    pokeSaveJob?.cancel()
                    hasPendingPokeSave = false
                    saveSouvenirsFirst(fedState, nextState, newSouvenirs).also { (st, _) ->
                        runCatching { repo.saveGachaUserState(st) }
                    }
                } else {
                    nextState to newSouvenirs
                }
                val oldBoost = currentPetBoostPercent(ui.profile, ui.gachaSeason, ui.gachaState)
                val newBoost = currentPetBoostPercent(ui.profile, ui.gachaSeason, finalState)
                _uiState.update {
                    val existingIds = it.receivedPostcards.map { p -> p.id }.toSet()
                    val added = savedSouvenirs.filter { s -> s.id !in existingIds }
                    it.copy(
                        gachaState = finalState,
                        receivedPostcards = if (added.isNotEmpty()) added + it.receivedPostcards else it.receivedPostcards,
                        deliveringPostcard = it.deliveringPostcard ?: added.firstOrNull(),
                    )
                }
                shouldResyncRoom = ui.profile.avatarType == "preset" &&
                    ui.profile.avatarId == skinId &&
                    oldBoost != newBoost
            }
            if (shouldResyncRoom) {
                syncStepsAndRefreshRoom()
            }
        }
    }

    fun pokePet(skinId: String) {
        viewModelScope.launch {
            var shouldDebounceSave = false
            var doImmediateResync = false
            gachaMutex.withLock {
                if (!gachaLoaded && repo.isConfigured()) {
                    loadGachaDataLocked()
                    if (!gachaLoaded) return@withLock
                }
                val nowMs = System.currentTimeMillis()
                val todayTw = TwTimeUtils.todayTw().toString()
                val currentUi = _uiState.value
                val gState = currentUi.gachaState
                val curPet = PetCareEngine.stateFor(skinId, gState.petHearts, nowMs)
                val pokeRes = PetCareEngine.poke(curPet, nowMs, todayTw)
                if (pokeRes.gainedHearts <= 0.0) return@withLock

                val pokedState = gState.copy(
                    petHearts = gState.petHearts + (skinId to pokeRes.newState),
                )
                val (nextState, newSouvenirs) = checkAndClaimFiveHeartSouvenirs(currentUi.profile, currentUi.gachaSeason, pokedState, nowMs)
                val oldBoost = currentPetBoostPercent(currentUi.profile, currentUi.gachaSeason, gState)
                val newBoost = currentPetBoostPercent(currentUi.profile, currentUi.gachaSeason, nextState)
                val boostChanged = currentUi.profile.avatarType == "preset" &&
                    currentUi.profile.avatarId == skinId &&
                    oldBoost != newBoost
                if (newSouvenirs.isNotEmpty() && repo.isConfigured()) {
                    // Save souvenir doc BEFORE marking souvenirClaimedSkinIds in gacha/state
                    pokeSaveJob?.cancel()
                    hasPendingPokeSave = false
                    val (finalState, savedSouvenirs) = saveSouvenirsFirst(pokedState, nextState, newSouvenirs)
                    runCatching { repo.saveGachaUserState(finalState) }
                    _uiState.update {
                        val existingIds = it.receivedPostcards.map { p -> p.id }.toSet()
                        val added = savedSouvenirs.filter { s -> s.id !in existingIds }
                        it.copy(
                            gachaState = finalState,
                            receivedPostcards = if (added.isNotEmpty()) added + it.receivedPostcards else it.receivedPostcards,
                            deliveringPostcard = it.deliveringPostcard ?: added.firstOrNull(),
                        )
                    }
                    doImmediateResync = boostChanged || pendingPokeResync
                    pendingPokeResync = false
                } else {
                    _uiState.update {
                        val existingIds = it.receivedPostcards.map { p -> p.id }.toSet()
                        val added = newSouvenirs.filter { s -> s.id !in existingIds }
                        it.copy(
                            gachaState = nextState,
                            receivedPostcards = if (added.isNotEmpty()) added + it.receivedPostcards else it.receivedPostcards,
                            deliveringPostcard = it.deliveringPostcard ?: added.firstOrNull(),
                        )
                    }
                    hasPendingPokeSave = true
                    shouldDebounceSave = true
                    if (boostChanged) pendingPokeResync = true
                }
            }
            if (doImmediateResync) {
                syncStepsAndRefreshRoom()
            } else if (shouldDebounceSave && repo.isConfigured()) {
                pokeSaveJob?.cancel()
                pokeSaveJob = viewModelScope.launch {
                    delay(600L)
                    var doResync = false
                    var snapshotToSave: GachaUserState? = null
                    gachaMutex.withLock {
                        if (hasPendingPokeSave) {
                            hasPendingPokeSave = false
                            snapshotToSave = _uiState.value.gachaState
                        }
                        doResync = pendingPokeResync
                        pendingPokeResync = false
                    }
                    // Perform network I/O outside gachaMutex so offline timeouts never stall subsequent pokes/feeds.
                    snapshotToSave?.let { snap ->
                        runCatching { repo.saveGachaUserState(snap) }
                    }
                    if (doResync) {
                        syncStepsAndRefreshRoom()
                    }
                }
            }
        }
    }

    private fun checkAndClaimFiveHeartSouvenirs(
        profile: LocalProfile,
        season: GachaSeason,
        state: GachaUserState,
        nowMs: Long,
    ): Pair<GachaUserState, List<Postcard>> {
        val claimed = state.souvenirClaimedSkinIds.toMutableSet()
        val souvenirs = mutableListOf<Postcard>()
        val lang = _uiState.value.language
        for ((skinId, ph) in state.petHearts) {
            if (skinId in claimed) continue
            if (ph.effectiveHearts(nowMs) >= PetCareEngine.MAX_HEARTS - 1e-6) {
                val skinMeta = season.skins.firstOrNull { it.id == skinId }
                    ?: state.unlockedSkinsMeta[skinId]
                    ?: BundledSkins.byId(skinId)
                val petName = skinMeta?.localizedName(lang)
                    ?: currentStrings().presetLabels[skinId]
                    ?: PresetAvatars.all.firstOrNull { it.id == skinId }?.label
                    ?: skinId
                souvenirs.add(
                    PostcardCatalog.buildFiveHeartSouvenir(
                        skinId = skinId,
                        petName = petName,
                        frame1Url = skinMeta?.frame1Url,
                        frame2Url = skinMeta?.frame2Url,
                        userId = profile.userId,
                        displayName = profile.displayName.ifBlank { "Me" },
                        language = lang,
                        nowMs = nowMs,
                        souvenirImageUrl = skinMeta?.souvenirPostcardUrl,
                    ),
                )
                claimed.add(skinId)
            }
        }
        if (souvenirs.isEmpty()) return state to emptyList()
        return state.copy(souvenirClaimedSkinIds = claimed) to souvenirs
    }

    /**
     * Persists each newly unlocked 5♥ souvenir postcard FIRST (idempotent via deterministic doc ID),
     * and only marks those that succeeded in [GachaUserState.souvenirClaimedSkinIds].
     * Prevents permanent souvenir loss if a transient network error fails `saveSouvenirPostcard`.
     */
    private suspend fun saveSouvenirsFirst(
        baseState: GachaUserState,
        candidateState: GachaUserState,
        newSouvenirs: List<Postcard>,
    ): Pair<GachaUserState, List<Postcard>> {
        if (newSouvenirs.isEmpty()) return candidateState to emptyList()
        val succeeded = mutableListOf<Postcard>()
        val succeededSkinIds = mutableSetOf<String>()
        for (souv in newSouvenirs) {
            if (runCatching { repo.saveSouvenirPostcard(souv) }.isSuccess) {
                succeeded.add(souv)
                succeededSkinIds.add(souv.messengerSkinId)
            }
        }
        val safeState = candidateState.copy(
            souvenirClaimedSkinIds = baseState.souvenirClaimedSkinIds + succeededSkinIds,
        )
        return safeState to succeeded
    }

    fun loadPostcards(syncShowoffsToRoom: Boolean = false) {
        viewModelScope.launch {
            val localRec = localPostcards.loadReceived()
            if (!repo.isConfigured()) {
                _uiState.update { it.copy(receivedPostcards = localRec, sentPostcards = emptyList()) }
                return@launch
            }
            val roomId = _uiState.value.profile.roomId
            runCatching {
                repo.getMyPostcards(roomId)
            }.onSuccess { snap ->
                postcardsLoaded = true

                // Consume any rejection notices for postcards we sent, notify user, and delete from Firebase
                var rejectionBanner: String? = null
                if (snap.rejectionNotices.isNotEmpty() && roomId.isNotBlank()) {
                    val firstRej = snap.rejectionNotices.first()
                    rejectionBanner = currentStrings().postcardDeclinedNotice(firstRej.toDisplayName.ifBlank { "Friend" })
                    snap.rejectionNotices.forEach { rej ->
                        runCatching { repo.deleteRoomPostcard(roomId, rej.id) }
                    }
                }

                // Merge permanent souvenirs + locally accepted postcards + incoming undelivered transit
                val receivedById = linkedMapOf<String, Postcard>()
                snap.souvenirs.forEach { receivedById[it.id] = it }
                localRec.forEach { receivedById[it.id] = it }
                snap.incomingTransit.forEach { incoming ->
                    // If already accepted locally, clean up stale transit doc from Firebase
                    if (incoming.id in receivedById && !incoming.isSouvenir) {
                        runCatching { repo.deleteRoomPostcard(roomId, incoming.id) }
                    } else {
                        receivedById[incoming.id] = incoming
                    }
                }
                val mergedReceived = receivedById.values.sortedByDescending { it.createdAtMs }

                // Sent list shows ONLY in-transit postcards still awaiting recipient acceptance;
                // once accepted (or declined), it disappears from the sender's side automatically.
                val inTransitSent = snap.sentTransit.sortedByDescending { it.createdAtMs }

                val firstUnread = mergedReceived.firstOrNull { !it.read }
                _uiState.update {
                    it.copy(
                        receivedPostcards = mergedReceived,
                        sentPostcards = inTransitSent,
                        deliveringPostcard = it.deliveringPostcard ?: firstUnread,
                        infoMessage = rejectionBanner ?: it.infoMessage,
                    )
                }
                if (syncShowoffsToRoom && roomId.isNotBlank()) {
                    val showoffIds = _uiState.value.gachaState.showoffPostcardIds
                    if (showoffIds.isNotEmpty()) {
                        val allById = mergedReceived.associateBy { it.id }
                        val pinned = showoffIds.mapNotNull { allById[it] }.map { localPostcards.ensurePhotoBase64(it) }
                        runCatching { repo.updateMemberShowoffPostcards(roomId, pinned) }
                    }
                }
            }
        }
    }

    fun sendPostcard(
        toUserId: String,
        toDisplayName: String,
        messengerSkinId: String,
        photoBase64: String,
        message: String,
        frameBorderHex: String? = null,
        frameBgHex: String? = null,
        stampText: String? = null,
        cropScale: Float = 1f,
        cropPanX: Float = 0f,
        cropPanY: Float = 0f,
        toUserIds: List<String> = emptyList(),
        toDisplayNames: List<String> = emptyList(),
    ) {
        val ui = _uiState.value
        val profile = ui.profile
        if (profile.roomId.isBlank() || ui.isSendingPostcard || photoBase64.isBlank()) return
        val recipients: List<Pair<String, String>> = if (toUserIds.isNotEmpty()) {
            toUserIds.mapIndexed { idx, uid ->
                uid to (toDisplayNames.getOrNull(idx)?.takeIf { it.isNotBlank() } ?: uid)
            }.distinctBy { it.first }
        } else if (toUserId.isNotBlank()) {
            listOf(toUserId to toDisplayName.ifBlank { toUserId })
        } else {
            emptyList()
        }
        if (recipients.isEmpty()) return

        viewModelScope.launch {
            _uiState.update { it.copy(isSendingPostcard = true, errorMessage = null) }
            runCatching {
                val skinMeta = ui.gachaSeason.skins.firstOrNull { it.id == messengerSkinId }
                    ?: ui.gachaState.unlockedSkinsMeta[messengerSkinId]
                    ?: BundledSkins.byId(messengerSkinId)
                val nowMs = System.currentTimeMillis()
                val frameTheme = PostcardCatalog.frameThemeForSeason(ui.gachaSeason)
                val cleanMsg = message.trim().take(100)
                val templateCard = Postcard(
                    id = "pc_${nowMs}_${(1000..9999).random()}",
                    fromUserId = profile.userId,
                    fromDisplayName = profile.displayName.ifBlank { "Friend" },
                    toUserId = recipients.first().first,
                    toDisplayName = recipients.first().second,
                    messengerSkinId = messengerSkinId,
                    messengerFrame1Url = skinMeta?.frame1Url,
                    messengerFrame2Url = skinMeta?.frame2Url,
                    frameThemeId = frameTheme,
                    premadeSceneId = null,
                    souvenirImageUrl = null,
                    photoBase64 = photoBase64,
                    message = cleanMsg,
                    isSouvenir = false,
                    isBaked = false,
                    read = false,
                    rejected = false,
                    createdAtMs = nowMs,
                )
                // Bake the standalone WebP ONCE and reuse across all recipients!
                val bakedWebp = PostcardExporter.bakeStandalonePostcardWebp(
                    context = getApplication(),
                    postcard = templateCard,
                    frameBorderHex = frameBorderHex,
                    frameBgHex = frameBgHex,
                    stampTextOverride = stampText,
                    cropScale = cropScale,
                    cropPanX = cropPanX,
                    cropPanY = cropPanY,
                )
                val basePhoto = if (!bakedWebp.isNullOrBlank()) bakedWebp else photoBase64
                val isBaked = !bakedWebp.isNullOrBlank()
                val sentList = mutableListOf<Postcard>()
                recipients.forEachIndexed { idx, (rcptUid, rcptName) ->
                    val pc = templateCard.copy(
                        id = "pc_${nowMs + idx}_${(1000..9999).random()}",
                        toUserId = rcptUid,
                        toDisplayName = rcptName,
                        photoBase64 = basePhoto,
                        isBaked = isBaked,
                        createdAtMs = nowMs + idx,
                    )
                    repo.sendRoomPostcard(profile.roomId, pc)
                    sentList.add(pc)
                }
                sentList
            }.onSuccess { sentList ->
                val sentIds = sentList.map { it.id }.toSet()
                val label = if (sentList.size == 1) {
                    sentList.first().toDisplayName
                } else {
                    "${sentList.size} ${if (_uiState.value.language == AppLanguage.ZH) "位好友" else if (_uiState.value.language == AppLanguage.KO) "명" else "friends"}"
                }
                _uiState.update {
                    it.copy(
                        isSendingPostcard = false,
                        sentPostcards = sentList + it.sentPostcards.filterNot { p -> p.id in sentIds },
                        infoMessage = currentStrings().postcardSentInfo(label),
                    )
                }
                if (sentList.any { it.toUserId == profile.userId }) {
                    loadPostcards()
                }
                val pushTargets = sentList
                    .filter { it.toUserId != profile.userId }
                    .map { it.toUserId to it.id }
                firePushRelayAsync(
                    roomId = profile.roomId,
                    targetEvents = pushTargets,
                    type = "postcard",
                    fromName = profile.displayName.ifBlank { "Friend" },
                    preview = sentList.firstOrNull()?.message.orEmpty().take(60),
                    openTarget = "postcard",
                )
            }.onFailure { err ->
                _uiState.update {
                    it.copy(isSendingPostcard = false, errorMessage = "${currentStrings().saveFailedPrefix}${err.message}")
                }
            }
        }
    }

    /**
     * Bakes a standalone photo postcard locally WITHOUT sending it to anyone — used when
     * creating a postcard on-the-fly inside the Moments composer!
     */
    suspend fun createMomentPostcard(
        messengerSkinId: String,
        photoBase64: String,
        message: String,
        frameBorderHex: String? = null,
        frameBgHex: String? = null,
        stampText: String? = null,
        cropScale: Float = 1f,
        cropPanX: Float = 0f,
        cropPanY: Float = 0f,
    ): String? {
        val ui = _uiState.value
        val profile = ui.profile
        if (photoBase64.isBlank()) return null
        return runCatching {
            val skinMeta = ui.gachaSeason.skins.firstOrNull { it.id == messengerSkinId }
                ?: ui.gachaState.unlockedSkinsMeta[messengerSkinId]
                ?: BundledSkins.byId(messengerSkinId)
            val nowMs = System.currentTimeMillis()
            val raw = Postcard(
                id = "pc_local_${nowMs}_${(1000..9999).random()}",
                fromUserId = profile.userId,
                fromDisplayName = profile.displayName.ifBlank { "Me" },
                toUserId = profile.userId,
                toDisplayName = profile.displayName.ifBlank { "Me" },
                messengerSkinId = messengerSkinId,
                messengerFrame1Url = skinMeta?.frame1Url,
                messengerFrame2Url = skinMeta?.frame2Url,
                frameThemeId = PostcardCatalog.frameThemeForSeason(ui.gachaSeason),
                premadeSceneId = null,
                souvenirImageUrl = null,
                photoBase64 = photoBase64,
                message = message.trim().take(100),
                isSouvenir = false,
                isBaked = false,
                read = true,
                rejected = false,
                createdAtMs = nowMs,
            )
            val bakedWebp = PostcardExporter.bakeStandalonePostcardWebp(
                context = getApplication(),
                postcard = raw,
                frameBorderHex = frameBorderHex,
                frameBgHex = frameBgHex,
                stampTextOverride = stampText,
                cropScale = cropScale,
                cropPanX = cropPanX,
                cropPanY = cropPanY,
            )
            val finalCard = if (!bakedWebp.isNullOrBlank()) {
                raw.copy(photoBase64 = bakedWebp, isBaked = true)
            } else {
                raw
            }
            val stored = localPostcards.addReceived(finalCard)
            _uiState.update { cur ->
                cur.copy(
                    receivedPostcards = listOf(stored) + cur.receivedPostcards.filterNot { it.id == stored.id },
                )
            }
            stored.id
        }.getOrNull()
    }

    /**
     * Accepts a delivered postcard:
     * - For 5♥ souvenirs: marks read in `users/{uid}/postcards`.
     * - For player-sent postcards: saves locally on-device and immediately deletes the transit doc
     *   (and its photo payload) from Firebase `rooms/{roomId}/postcards`.
     */
    fun acceptDeliveringPostcard() {
        val current = _uiState.value.deliveringPostcard ?: return
        val roomId = _uiState.value.profile.roomId
        viewModelScope.launch {
            if (!current.isSouvenir) {
                val count = localPostcards.countAccepted()
                if (count >= PostcardCatalog.MAX_ACCEPTED_POSTCARDS) {
                    _uiState.update { ui ->
                        val nextUnread = ui.receivedPostcards.firstOrNull { !it.read && it.id != current.id }
                        ui.copy(
                            deliveringPostcard = nextUnread,
                            errorMessage = currentStrings().postcardBoxFullError(PostcardCatalog.MAX_ACCEPTED_POSTCARDS),
                        )
                    }
                    return@launch
                }
                val stored = localPostcards.addReceived(current.copy(read = true))
                _uiState.update { ui ->
                    val updatedReceived = ui.receivedPostcards.map { if (it.id == current.id) stored else it }
                    val nextUnread = updatedReceived.firstOrNull { !it.read && it.id != current.id }
                    ui.copy(
                        receivedPostcards = updatedReceived,
                        sentPostcards = ui.sentPostcards.filterNot { it.id == current.id },
                        deliveringPostcard = nextUnread,
                    )
                }
                if (repo.isConfigured()) {
                    runCatching { repo.deleteRoomPostcard(roomId, current.id) }
                }
            } else {
                val accepted = current.copy(read = true)
                _uiState.update { ui ->
                    val updatedReceived = ui.receivedPostcards.map { if (it.id == current.id) accepted else it }
                    val nextUnread = updatedReceived.firstOrNull { !it.read && it.id != current.id }
                    ui.copy(
                        receivedPostcards = updatedReceived,
                        deliveringPostcard = nextUnread,
                    )
                }
                if (repo.isConfigured()) {
                    runCatching { repo.markPostcardRead(roomId, current) }
                }
            }
        }
    }

    fun deletePostcard(postcard: Postcard) {
        if (postcard.isSouvenir) return
        viewModelScope.launch {
            localPostcards.deleteReceived(postcard.id)
            val wasPinned = postcard.id in _uiState.value.gachaState.showoffPostcardIds
            _uiState.update { ui ->
                ui.copy(
                    receivedPostcards = ui.receivedPostcards.filterNot { it.id == postcard.id },
                    infoMessage = currentStrings().postcardDeletedInfo,
                )
            }
            if (wasPinned) {
                toggleShowoffPostcard(postcard)
            }
        }
    }

    fun savePostcardToGallery(postcard: Postcard) {
        viewModelScope.launch {
            val ok = PostcardExporter.saveToGallery(getApplication(), postcard)
            _uiState.update {
                if (ok) {
                    it.copy(infoMessage = currentStrings().postcardSavedInfo, errorMessage = null)
                } else {
                    it.copy(errorMessage = currentStrings().postcardSaveFailedInfo)
                }
            }
        }
    }

    /**
     * Declines an incoming player-sent postcard:
     * Does not save it locally, immediately strips the photo payload from Firebase, and leaves
     * a tiny (~250 B) rejection notice so the original sender is informed (then auto-deleted).
     */
    fun declineDeliveringPostcard() {
        val current = _uiState.value.deliveringPostcard ?: return
        if (current.isSouvenir) {
            acceptDeliveringPostcard()
            return
        }
        val roomId = _uiState.value.profile.roomId
        _uiState.update { ui ->
            val updatedReceived = ui.receivedPostcards.filterNot { it.id == current.id }
            val nextUnread = updatedReceived.firstOrNull { !it.read }
            ui.copy(
                receivedPostcards = updatedReceived,
                sentPostcards = ui.sentPostcards.filterNot { it.id == current.id },
                deliveringPostcard = nextUnread,
            )
        }
        viewModelScope.launch {
            if (repo.isConfigured()) {
                runCatching { repo.rejectRoomPostcard(roomId, current) }
            }
        }
    }

    fun toggleShowoffPostcard(postcard: Postcard) {
        viewModelScope.launch {
            gachaMutex.withLock {
                if (!gachaLoaded && repo.isConfigured()) {
                    loadGachaDataLocked()
                    if (!gachaLoaded) return@withLock
                }
                val roomId = _uiState.value.profile.roomId
                if (!postcardsLoaded && repo.isConfigured()) {
                    val localRec = localPostcards.loadReceived()
                    runCatching { repo.getMyPostcards(roomId) }.onSuccess { snap ->
                        postcardsLoaded = true
                        val recMap = linkedMapOf<String, Postcard>()
                        snap.souvenirs.forEach { recMap[it.id] = it }
                        localRec.forEach { recMap[it.id] = it }
                        snap.incomingTransit.forEach { recMap.putIfAbsent(it.id, it) }
                        _uiState.update {
                            it.copy(
                                receivedPostcards = recMap.values.sortedByDescending { p -> p.createdAtMs },
                                sentPostcards = snap.sentTransit.sortedByDescending { p -> p.createdAtMs },
                            )
                        }
                    }
                }
                val ui = _uiState.value
                val currentIds = ui.gachaState.showoffPostcardIds.toMutableList()
                if (postcard.id in currentIds) {
                    currentIds.remove(postcard.id)
                } else {
                    if (currentIds.size >= PostcardCatalog.MAX_SHOWOFF_POSTCARDS) {
                        currentIds.removeAt(0)
                    }
                    currentIds.add(postcard.id)
                }
                val nextState = ui.gachaState.copy(showoffPostcardIds = currentIds)
                _uiState.update { it.copy(gachaState = nextState) }
                if (repo.isConfigured()) {
                    runCatching { repo.saveGachaUserState(nextState) }
                    val allById = (ui.receivedPostcards + ui.sentPostcards + postcard).associateBy { it.id }
                    val pinned = currentIds.mapNotNull { allById[it] }.map { localPostcards.ensurePhotoBase64(it) }
                    runCatching { repo.updateMemberShowoffPostcards(ui.profile.roomId, pinned) }
                }
            }
        }
    }

    fun drawGacha() {
        if (_uiState.value.isDrawingGacha) return
        viewModelScope.launch {
            gachaMutex.withLock {
                val current = _uiState.value
                if (current.isDrawingGacha) return@withLock
                val season = current.gachaSeason
                val gState = current.gachaState
                if (gState.availableTickets(season.stepsPerDraw) <= 0) return@withLock

                _uiState.update { it.copy(isDrawingGacha = true, errorMessage = null) }
                runCatching {
                    val roll = GachaEngine.roll(season, gState)
                    repo.saveGachaUserState(roll.newState)
                    roll
                }.onSuccess { roll ->
                    _uiState.update {
                        it.copy(
                            isDrawingGacha = false,
                            gachaState = roll.newState,
                            lastGachaRoll = roll,
                        )
                    }
                }.onFailure { err ->
                    _uiState.update {
                        it.copy(isDrawingGacha = false, errorMessage = "${currentStrings().saveFailedPrefix}${err.message}")
                    }
                }
            }
        }
    }

    fun dismissGachaResult() {
        _uiState.update { it.copy(lastGachaRoll = null) }
    }

    private fun refreshCheeredToday() {
        viewModelScope.launch {
            val todayTw = TwTimeUtils.todayTw().toString()
            val ids = prefs.getCheeredUserIdsToday(todayTw)
            _uiState.update { it.copy(cheeredTodayIds = ids) }
        }
    }

    fun dismissSocialInbox() {
        _uiState.update { it.copy(incomingSocialEvents = emptyList()) }
    }

    /**
     * Checks if the room's collective weekly raw steps have reached the Co-op Goal for
     * [room.weekStart], and atomically claims +1 bonus pull & 2 Rare/Epic snacks once per week.
     */
    private fun checkAndClaimRoomCoopGoal(room: RoomCurrentResponse?) {
        if (room == null || !repo.isConfigured()) return
        if (room.weekStart.isBlank() || !CoopGoalEngine.isGoalReached(room.players)) return
        if (room.weekStart in _uiState.value.gachaState.claimedCoopWeeks) return
        viewModelScope.launch {
            gachaMutex.withLock {
                if (!gachaLoaded) {
                    loadGachaDataLocked()
                    if (!gachaLoaded) return@withLock
                }
                val curState = _uiState.value.gachaState
                if (room.weekStart in curState.claimedCoopWeeks) return@withLock
                runCatching {
                    repo.claimRoomCoopReward(room.weekStart, curState)
                }.onSuccess { (mergedState, awardedSnacks) ->
                    _uiState.update { ui ->
                        val s = currentStrings()
                        val snackText = awardedSnacks.joinToString(" & ") { "${it.emoji} ${it.localizedName(s.language)}" }
                        ui.copy(
                            gachaState = mergedState,
                            infoMessage = if (awardedSnacks.isNotEmpty()) {
                                s.coopGoalClaimedInfo(snackText)
                            } else {
                                ui.infoMessage
                            },
                        )
                    }
                }
            }
        }
    }

    /**
     * Checks Firestore for transient incoming social events (daily friend cheers +0.1♥ and gifted snacks).
     * Persists updated pet hearts / food inventory first, then immediately deletes each consumed event
     * from Firestore so the Spark free tier stays lean.
     */
    fun checkIncomingSocialEvents() {
        val profile = _uiState.value.profile
        if (!profile.setupComplete || profile.roomId.isBlank() || !repo.isConfigured()) return
        viewModelScope.launch {
            var shouldResyncRoom = false
            gachaMutex.withLock {
                val uiBefore = _uiState.value
                val roomId = uiBefore.profile.roomId
                if (roomId.isBlank()) return@withLock
                val alreadyShownIds = uiBefore.incomingSocialEvents.map { it.id }.toSet()
                val fetched = runCatching { repo.getIncomingSocialEvents(roomId) }
                    .getOrNull()
                    .orEmpty()
                    .filter { it.id !in alreadyShownIds }
                if (fetched.isEmpty()) return@withLock

                val needsGacha = fetched.any { it.isCheer || it.isSnackGift }
                if (needsGacha && !gachaLoaded) {
                    loadGachaDataLocked()
                    if (!gachaLoaded) return@withLock
                }
                val ui = _uiState.value

                val nowMs = System.currentTimeMillis()
                var gState = ui.gachaState
                val oldBoost = currentPetBoostPercent(ui.profile, ui.gachaSeason, gState)
                val equippedPetId = if (ui.profile.avatarType == "preset" && ui.profile.avatarId.isNotBlank()) {
                    ui.profile.avatarId
                } else {
                    "shiba"
                }

                val petHearts = gState.petHearts.toMutableMap()
                val foodInv = gState.foodInventory.toMutableMap()
                val validEvents = mutableListOf<SocialEvent>()

                for (ev in fetched) {
                    if (ev.isCheer) {
                        val curPet = PetCareEngine.stateFor(equippedPetId, petHearts, nowMs)
                        val bonus = ev.heartBonus.coerceIn(0.0, 1.0)
                        val nextHearts = (curPet.effectiveHearts(nowMs) + bonus).coerceAtMost(PetCareEngine.MAX_HEARTS)
                        petHearts[equippedPetId] = curPet.copy(hearts = nextHearts, lastUpdatedMs = nowMs)
                        validEvents.add(ev)
                    } else if (ev.isSnackGift) {
                        val fid = ev.foodId
                        if (!fid.isNullOrBlank() && FoodCatalog.byId(fid, ui.gachaSeason.foods) != null) {
                            foodInv[fid] = (foodInv[fid] ?: 0) + 1
                            validEvents.add(ev)
                        }
                    } else if (ev.isMention || ev.isChatPhoto) {
                        validEvents.add(ev)
                    }
                }

                if (validEvents.isEmpty()) {
                    // Clean up any malformed/unknown events so they don't pile up
                    fetched.forEach { ev -> runCatching { repo.deleteSocialEvent(roomId, ev.id) } }
                    return@withLock
                }

                val hasGachaMutation = validEvents.any { it.isCheer || it.isSnackGift }
                val updatedGState = gState.copy(petHearts = petHearts, foodInventory = foodInv)
                val (nextState, newSouvenirs) = if (hasGachaMutation) {
                    checkAndClaimFiveHeartSouvenirs(
                        ui.profile,
                        ui.gachaSeason,
                        updatedGState,
                        nowMs,
                    )
                } else {
                    gState to emptyList()
                }
                val (finalState, savedSouvenirs) = if (hasGachaMutation) {
                    saveSouvenirsFirst(updatedGState, nextState, newSouvenirs)
                } else {
                    gState to emptyList()
                }
                val savedOk = if (hasGachaMutation) {
                    runCatching {
                        pokeSaveJob?.cancel()
                        hasPendingPokeSave = false
                        repo.saveGachaUserState(finalState)
                    }.isSuccess
                } else {
                    true
                }

                if (savedOk) {
                    fetched.forEach { ev ->
                        PawPartyNotificationHelper.markAlreadySeen(getApplication(), "social:${ev.id}")
                        runCatching { repo.deleteSocialEvent(roomId, ev.id) }
                    }
                    val newBoost = currentPetBoostPercent(ui.profile, ui.gachaSeason, finalState)
                    shouldResyncRoom = oldBoost != newBoost
                    _uiState.update { cur ->
                        val existingPcIds = cur.receivedPostcards.map { p -> p.id }.toSet()
                        val addedSouv = savedSouvenirs.filter { s -> s.id !in existingPcIds }
                        cur.copy(
                            gachaState = finalState,
                            receivedPostcards = if (addedSouv.isNotEmpty()) addedSouv + cur.receivedPostcards else cur.receivedPostcards,
                            deliveringPostcard = cur.deliveringPostcard ?: addedSouv.firstOrNull(),
                            incomingSocialEvents = (cur.incomingSocialEvents + validEvents).distinctBy { it.id },
                        )
                    }
                }
            }
            if (shouldResyncRoom) {
                syncStepsAndRefreshRoom()
            }
        }
    }

    /** Sends a once-per-day Cheer (+0.1♥) to a room friend. */
    fun cheerFriend(targetUserId: String, targetDisplayName: String) {
        val ui = _uiState.value
        val profile = ui.profile
        if (!profile.setupComplete || profile.roomId.isBlank() || !repo.isConfigured()) return
        if (targetUserId == profile.userId || targetUserId in ui.cheeredTodayIds) return
        // Optimistic guard synchronously before launching coroutine to prevent rapid double-tap races
        _uiState.update { it.copy(cheeredTodayIds = it.cheeredTodayIds + targetUserId, errorMessage = null) }
        viewModelScope.launch {
            val todayTw = TwTimeUtils.todayTw().toString()
            val persisted = prefs.getCheeredUserIdsToday(todayTw)
            if (targetUserId in persisted) {
                _uiState.update { it.copy(cheeredTodayIds = it.cheeredTodayIds + persisted) }
                return@launch
            }
            val ev = SocialEvent(
                id = "cheer_${System.currentTimeMillis()}_${(1000..9999).random()}",
                type = SocialEvent.TYPE_CHEER,
                fromUserId = profile.userId,
                fromDisplayName = profile.displayName.ifBlank { "Friend" },
                toUserId = targetUserId,
                heartBonus = SocialEvent.CHEER_HEART_BONUS,
                createdAtMs = System.currentTimeMillis(),
            )
            runCatching {
                repo.sendSocialEvent(profile.roomId, ev)
                prefs.markCheeredUserToday(todayTw, targetUserId)
            }.onSuccess {
                _uiState.update {
                    it.copy(
                        cheeredTodayIds = it.cheeredTodayIds + targetUserId,
                        infoMessage = currentStrings().cheerSentInfo(targetDisplayName),
                    )
                }
                firePushRelayAsync(
                    roomId = profile.roomId,
                    targetEvents = listOf(targetUserId to ev.id),
                    type = SocialEvent.TYPE_CHEER,
                    fromName = ev.fromDisplayName,
                    preview = "",
                    openTarget = "social",
                )
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        cheeredTodayIds = it.cheeredTodayIds - targetUserId,
                        errorMessage = "${currentStrings().saveFailedPrefix}${err.message}",
                    )
                }
            }
        }
    }

    /** Gifts 1 owned snack from the player's Snacks Bag to a friend in the same room. */
    fun giftSnackToFriend(foodId: String, toUserId: String, toDisplayName: String) {
        val profile = _uiState.value.profile
        if (!profile.setupComplete || profile.roomId.isBlank() || !repo.isConfigured()) return
        if (toUserId == profile.userId) return
        viewModelScope.launch {
            gachaMutex.withLock {
                if (!gachaLoaded) {
                    loadGachaDataLocked()
                    if (!gachaLoaded) return@withLock
                }
                val ui = _uiState.value
                val food = FoodCatalog.byId(foodId, ui.gachaSeason.foods) ?: return@withLock
                val curState = ui.gachaState
                val owned = curState.foodInventory[foodId] ?: 0
                if (owned <= 0) return@withLock

                val nextInv = curState.foodInventory.toMutableMap()
                if (owned > 1) nextInv[foodId] = owned - 1 else nextInv.remove(foodId)
                val nextState = curState.copy(foodInventory = nextInv)

                val ev = SocialEvent(
                    id = "snack_${System.currentTimeMillis()}_${(1000..9999).random()}",
                    type = SocialEvent.TYPE_SNACK,
                    fromUserId = ui.profile.userId,
                    fromDisplayName = ui.profile.displayName.ifBlank { "Friend" },
                    toUserId = toUserId,
                    foodId = foodId,
                    createdAtMs = System.currentTimeMillis(),
                )
                runCatching {
                    pokeSaveJob?.cancel()
                    hasPendingPokeSave = false
                    repo.saveGachaUserState(nextState)
                    try {
                        repo.sendSocialEvent(ui.profile.roomId, ev)
                    } catch (sendErr: Throwable) {
                        // Roll back snack deduction if transit write failed
                        runCatching { repo.saveGachaUserState(curState) }
                        throw sendErr
                    }
                }.onSuccess {
                    val s = currentStrings()
                    val snackLabel = "${food.emoji} ${food.localizedName(s.language)}"
                    _uiState.update {
                        it.copy(
                            gachaState = nextState,
                            infoMessage = s.giftSnackSentInfo(snackLabel, toDisplayName),
                            errorMessage = null,
                        )
                    }
                    firePushRelayAsync(
                        roomId = ui.profile.roomId,
                        targetEvents = listOf(toUserId to ev.id),
                        type = SocialEvent.TYPE_SNACK,
                        fromName = ev.fromDisplayName,
                        preview = "${food.emoji} ${food.nameEn}",
                        openTarget = "social",
                    )
                }.onFailure { err ->
                    _uiState.update {
                        it.copy(errorMessage = "${currentStrings().saveFailedPrefix}${err.message}")
                    }
                }
            }
        }
    }

    private suspend fun restoreCachedUpdateReminder() {
        val cached = prefs.getPendingUpdate()
        if (cached != null) {
            if (cached.isNewerThan(BuildConfig.VERSION_CODE, BuildConfig.VERSION_NAME)) {
                _uiState.update { it.copy(bannerUpdate = cached) }
            } else {
                // User already upgraded! Clear the old persisted reminder.
                prefs.clearPendingUpdate()
                _uiState.update { it.copy(bannerUpdate = null, showUpdateDialog = false) }
            }
        }
    }

    fun requestOpenTarget(target: String) {
        if (target.isBlank()) return
        _uiState.update { it.copy(pendingOpenTarget = target) }
    }

    fun consumePendingOpenTarget() {
        if (_uiState.value.pendingOpenTarget != null) {
            _uiState.update { it.copy(pendingOpenTarget = null) }
        }
    }

    /** Called on Activity ON_RESUME: resumes BGM, checks hourly foraging, postcards, social events, and runs at most one update check per 24h. */
    fun onAppResumed() {
        isAppInForeground = true
        PawPartyNotificationHelper.isAppInForeground = true
        bgmPlayer.onForeground()
        startObservingOtaSignal()
        ensureRoomObserversAlive()
        if (_uiState.value.profile.setupComplete) {
            checkForaging()
            loadPostcards()
            refreshCheeredToday()
            checkIncomingSocialEvents()
        }
        viewModelScope.launch {
            restoreCachedUpdateReminder()
            val lastCheck = prefs.getLastUpdateCheckMs()
            if (AppUpdater.shouldAutoCheck(lastCheck, System.currentTimeMillis())) {
                checkForUpdates(userInitiated = false)
            }
        }
    }

    fun onAppPaused() {
        isAppInForeground = false
        PawPartyNotificationHelper.isAppInForeground = false
        bgmPlayer.onBackground()
        if (hasPendingPokeSave && repo.isConfigured()) {
            pokeSaveJob?.cancel()
            viewModelScope.launch {
                gachaMutex.withLock {
                    if (hasPendingPokeSave) {
                        hasPendingPokeSave = false
                        runCatching { repo.saveGachaUserState(_uiState.value.gachaState) }
                    }
                }
            }
        }
    }

    fun openUpdateDialog() {
        if (_uiState.value.bannerUpdate != null) {
            _uiState.update { it.copy(showUpdateDialog = true, updateStatusMessage = null) }
        }
    }

    fun dismissUpdateBanner() {
        _uiState.update { it.copy(bannerDismissed = true) }
    }

    fun dismissOtaBanner() {
        _uiState.update { it.copy(availableOtaUpdate = null) }
    }

    fun checkForUpdates(
        userInitiated: Boolean,
        onComplete: ((AppUpdateInfo?, String?) -> Unit)? = null,
    ) {
        if (onComplete != null) {
            synchronized(pendingUpdateCallbacks) { pendingUpdateCallbacks.add(onComplete) }
        }
        if (_uiState.value.isCheckingUpdate) {
            // Wait for the in-flight check to finish and invoke all queued callbacks with the real result
            return
        }
        fun flushUpdateCallbacks(remote: AppUpdateInfo?, err: String?) {
            val cbs = synchronized(pendingUpdateCallbacks) {
                val copy = pendingUpdateCallbacks.toList()
                pendingUpdateCallbacks.clear()
                copy
            }
            cbs.forEach { it(remote, err) }
        }
        viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isCheckingUpdate = true,
                    updateStatusMessage = null,
                    errorMessage = if (userInitiated) null else it.errorMessage,
                )
            }
            runCatching {
                // Primary: check GitHub Releases directly (zero manual script needed!)
                val ghResult = runCatching { AppUpdater.fetchLatestGithubRelease() }
                val gh = ghResult.getOrNull()
                if (gh != null && gh.isNewerThan(BuildConfig.VERSION_CODE, BuildConfig.VERSION_NAME)) {
                    gh
                } else {
                    // Fallback: Firestore appConfig/android override if present
                    val fs = if (repo.isConfigured()) runCatching { repo.getLatestAppUpdate() }.getOrNull() else null
                    if (fs != null && fs.isNewerThan(BuildConfig.VERSION_CODE, BuildConfig.VERSION_NAME)) {
                        fs
                    } else if (ghResult.isFailure && fs == null) {
                        throw ghResult.exceptionOrNull()!!
                    } else {
                        null
                    }
                }
            }.onSuccess { remote ->
                prefs.saveLastUpdateCheckMs(System.currentTimeMillis())
                if (remote != null && remote.isNewerThan(BuildConfig.VERSION_CODE, BuildConfig.VERSION_NAME)) {
                    prefs.savePendingUpdate(remote)
                    _uiState.update {
                        it.copy(
                            isCheckingUpdate = false,
                            bannerUpdate = remote,
                            bannerDismissed = false,
                            showUpdateDialog = userInitiated,
                        )
                    }
                    flushUpdateCallbacks(remote, null)
                } else {
                    prefs.clearPendingUpdate()
                    _uiState.update {
                        it.copy(
                            isCheckingUpdate = false,
                            bannerUpdate = null,
                            showUpdateDialog = false,
                            infoMessage = if (userInitiated) currentStrings().upToDateInfo(BuildConfig.VERSION_NAME) else it.infoMessage,
                        )
                    }
                    flushUpdateCallbacks(null, null)
                }
            }.onFailure { err ->
                val msg = "${currentStrings().updateFailedPrefix}${err.message}"
                _uiState.update {
                    it.copy(
                        isCheckingUpdate = false,
                        errorMessage = if (userInitiated) msg else it.errorMessage,
                    )
                }
                flushUpdateCallbacks(null, msg)
            }
        }
    }

    fun dismissUpdateDialog() {
        if (_uiState.value.isDownloadingUpdate) return
        _uiState.update {
            it.copy(
                showUpdateDialog = false,
                updateDownloadProgress = 0f,
                updateStatusMessage = null,
            )
        }
    }

    fun downloadAndInstallUpdate() {
        val update = _uiState.value.bannerUpdate ?: return
        if (_uiState.value.isDownloadingUpdate) return
        viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isDownloadingUpdate = true,
                    updateDownloadProgress = 0f,
                    updateStatusMessage = null,
                )
            }
            runCatching {
                // Reuse already-downloaded APK for this version if present (e.g. after granting install permission)
                val cachedApk = AppUpdater.findCachedApkForUpdate(getApplication(), update)
                val apkFile = if (cachedApk != null) {
                    _uiState.update { it.copy(updateDownloadProgress = 1f) }
                    cachedApk
                } else {
                    AppUpdater.downloadApk(
                        context = getApplication(),
                        update = update,
                        onProgress = { p ->
                            _uiState.update { it.copy(updateDownloadProgress = p) }
                        },
                    )
                }
                AppUpdater.launchInstall(getApplication(), apkFile)
            }.onSuccess { result ->
                if (result == InstallLaunchResult.NEEDS_UNKNOWN_SOURCES_PERMISSION) {
                    _uiState.update {
                        it.copy(
                            isDownloadingUpdate = false,
                            updateStatusMessage = currentStrings().updateAllowUnknownSourcesHint,
                        )
                    }
                } else {
                    _uiState.update {
                        it.copy(
                            isDownloadingUpdate = false,
                            showUpdateDialog = false,
                            updateDownloadProgress = 0f,
                        )
                    }
                }
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        isDownloadingUpdate = false,
                        updateStatusMessage = "${currentStrings().updateFailedPrefix}${err.message}",
                    )
                }
            }
        }
    }

    /**
     * Toggles a pet in/out of the player's 1..3 walking squad.
     * - If already in squad (and squad size > 1): removes it and promotes the next pet to Lead if needed.
     * - If not in squad and squad size < 3: adds it (syncing companionPets to Firestore).
     */
    fun toggleWalkSquadPet(skinId: String) {
        val ui = _uiState.value
        val profile = ui.profile
        if (!profile.setupComplete || skinId.isBlank()) return
        val current = profile.effectiveWalkingPetIds().toMutableList()
        val next = if (skinId in current) {
            if (current.size <= 1) return
            current.filterNot { it == skinId }
        } else {
            if (current.size >= PetCareEngine.MAX_WALK_SQUAD_SIZE) return
            current + skinId
        }
        viewModelScope.launch {
            prefs.saveEquippedPetIds(next)
            val newLead = next.first()
            val updatedProfile = profile.copy(equippedPetIds = next)
            val companions = resolveWalkingCompanions(updatedProfile, ui.gachaSeason, ui.gachaState)
            if (profile.avatarType == "preset" && newLead != profile.avatarId) {
                val leadMeta = companions.firstOrNull()
                equipAvatarImmediate(
                    avatarType = "preset",
                    avatarId = newLead,
                    avatarFrame1Url = leadMeta?.frame1Url,
                    avatarFrame2Url = leadMeta?.frame2Url,
                    displayLabel = newLead,
                )
            }
            if (repo.isConfigured() && profile.roomId.isNotBlank()) {
                runCatching { repo.updateMemberCompanionPets(profile.roomId, companions) }
            }
            syncStepsAndRefreshRoom(updatedProfile)
        }
    }

    fun equipAvatarImmediate(
        avatarType: String,
        avatarId: String,
        avatarBase64: String? = null,
        avatarFrame1Url: String? = null,
        avatarFrame2Url: String? = null,
        displayLabel: String = avatarId,
    ) {
        val profile = _uiState.value.profile
        if (!profile.setupComplete || profile.roomId.isBlank()) return
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            runCatching {
                val finalType = if (avatarType == "custom" && !avatarBase64.isNullOrBlank()) "custom" else "preset"
                val finalId = if (finalType == "custom") "custom" else avatarId
                val finalB64 = if (finalType == "custom") avatarBase64 else null
                val f1 = if (finalType == "preset") avatarFrame1Url else null
                val f2 = if (finalType == "preset") avatarFrame2Url else null

                val uid = repo.saveProfileAndJoinRoom(
                    displayName = profile.displayName,
                    avatarType = finalType,
                    avatarId = finalId,
                    avatarBase64 = finalB64,
                    avatarFrame1Url = f1,
                    avatarFrame2Url = f2,
                    customMessages = profile.customMessages,
                    newRoomId = profile.roomId,
                    oldRoomId = profile.roomId,
                )
                val nextSquad = if (finalType == "preset") {
                    (listOf(finalId) + profile.effectiveWalkingPetIds().filterNot { it == finalId })
                        .take(PetCareEngine.MAX_WALK_SQUAD_SIZE)
                } else {
                    profile.effectiveWalkingPetIds()
                }
                val saved = profile.copy(
                    userId = uid,
                    avatarType = finalType,
                    avatarId = finalId,
                    avatarBase64 = finalB64,
                    avatarFrame1Url = f1,
                    avatarFrame2Url = f2,
                    equippedPetIds = nextSquad,
                )
                prefs.saveProfile(
                    userId = saved.userId,
                    displayName = saved.displayName,
                    avatarType = saved.avatarType,
                    avatarId = saved.avatarId,
                    avatarBase64 = saved.avatarBase64,
                    avatarFrame1Url = saved.avatarFrame1Url,
                    avatarFrame2Url = saved.avatarFrame2Url,
                    customMessages = saved.customMessages,
                    roomId = saved.roomId,
                    setupComplete = true,
                )
                prefs.saveEquippedPetIds(nextSquad)
                val uiNow = _uiState.value
                val companions = resolveWalkingCompanions(saved, uiNow.gachaSeason, uiNow.gachaState)
                runCatching { repo.updateMemberCompanionPets(saved.roomId, companions) }
                saved
            }.onSuccess { saved ->
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        profile = saved,
                        infoMessage = currentStrings().skinEquippedInfo(displayLabel),
                    )
                }
                refreshHomeWidget()
                syncStepsAndRefreshRoom(profileOverride = saved)
            }.onFailure { err ->
                val msg = if (err is KickCooldownException) {
                    KickVoteEngine.formatCooldownMessage(err.roomId, err.remainingMs, _uiState.value.language)
                } else {
                    "${currentStrings().saveFailedPrefix}${err.message}"
                }
                _uiState.update { it.copy(isLoading = false, errorMessage = msg) }
            }
        }
    }

    fun updateProfile(
        displayName: String,
        avatarType: String,
        avatarId: String,
        avatarBase64: String?,
        avatarFrame1Url: String?,
        avatarFrame2Url: String?,
        customMessages: List<String>,
        roomId: String,
    ) {
        viewModelScope.launch {
            val profile = _uiState.value.profile
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            runCatching {
                val targetRoom = repo.normalizeRoomId(roomId.ifBlank { profile.roomId })
                val finalType = if (avatarType == "custom" && !avatarBase64.isNullOrBlank()) "custom" else "preset"
                val finalId = if (finalType == "custom") "custom" else avatarId
                val finalB64 = if (finalType == "custom") avatarBase64 else null
                val f1 = if (finalType == "preset") avatarFrame1Url else null
                val f2 = if (finalType == "preset") avatarFrame2Url else null

                val uid = repo.saveProfileAndJoinRoom(
                    displayName = displayName,
                    avatarType = finalType,
                    avatarId = finalId,
                    avatarBase64 = finalB64,
                    avatarFrame1Url = f1,
                    avatarFrame2Url = f2,
                    customMessages = customMessages,
                    newRoomId = targetRoom,
                    oldRoomId = profile.roomId,
                )

                val savedProfile = LocalProfile(
                    userId = uid,
                    displayName = displayName.trim().take(32),
                    avatarType = finalType,
                    avatarId = finalId,
                    avatarBase64 = finalB64,
                    avatarFrame1Url = f1,
                    avatarFrame2Url = f2,
                    customMessages = List(5) { idx -> customMessages.getOrElse(idx) { "" }.trim() },
                    roomId = targetRoom,
                    setupComplete = true,
                    languageCode = profile.languageCode,
                )

                prefs.saveProfile(
                    userId = savedProfile.userId,
                    displayName = savedProfile.displayName,
                    avatarType = savedProfile.avatarType,
                    avatarId = savedProfile.avatarId,
                    avatarBase64 = savedProfile.avatarBase64,
                    avatarFrame1Url = savedProfile.avatarFrame1Url,
                    avatarFrame2Url = savedProfile.avatarFrame2Url,
                    customMessages = savedProfile.customMessages,
                    roomId = savedProfile.roomId,
                    setupComplete = true,
                )
                savedProfile
            }.onSuccess { savedProfile ->
                val roomChanged = observedRoomId != savedProfile.roomId
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        profile = savedProfile,
                        roomCurrent = if (roomChanged) null else it.roomCurrent,
                        roomHistory = if (roomChanged) null else it.roomHistory,
                        receivedPostcards = if (roomChanged) emptyList() else it.receivedPostcards,
                        sentPostcards = if (roomChanged) emptyList() else it.sentPostcards,
                        deliveringPostcard = if (roomChanged) null else it.deliveringPostcard,
                        bulletinPosts = if (roomChanged) emptyList() else it.bulletinPosts,
                        kickVotesByTarget = if (roomChanged) emptyMap() else it.kickVotesByTarget,
                        infoMessage = currentStrings().settingsSavedInfo,
                    )
                }
                if (roomChanged) {
                    postcardsLoaded = false
                    startObservingRoom(savedProfile.roomId)
                    loadPostcards(syncShowoffsToRoom = true)
                    checkIncomingSocialEvents()
                }
                refreshHomeWidget()
                syncStepsAndRefreshRoom(profileOverride = savedProfile)
            }.onFailure { err ->
                val msg = if (err is KickCooldownException) {
                    KickVoteEngine.formatCooldownMessage(err.roomId, err.remainingMs, _uiState.value.language)
                } else {
                    "${currentStrings().saveFailedPrefix}${err.message}"
                }
                _uiState.update { it.copy(isLoading = false, errorMessage = msg) }
            }
        }
    }

    private fun refreshHomeWidget() {
        val state = _uiState.value
        val profile = state.profile
        if (!profile.setupComplete) return
        val selfPlayer = state.roomCurrent?.players?.firstOrNull { it.userId == profile.userId }
        val prev = PawPartyWidgetStore.load(getApplication())
        val sameRoom = prev.roomId == profile.roomId
        val snapshot = PawPartyWidgetSnapshot(
            displayName = profile.displayName,
            roomId = profile.roomId,
            todaySteps = selfPlayer?.todaySteps ?: prev.todaySteps,
            weeklySteps = selfPlayer?.weeklySteps ?: if (sameRoom) prev.weeklySteps else 0,
            rank = selfPlayer?.rank ?: if (sameRoom) prev.rank else 0,
            totalPlayers = selfPlayer?.totalPlayers ?: if (sameRoom) prev.totalPlayers else 0,
            avatarType = profile.avatarType,
            avatarId = profile.avatarId,
            avatarBase64 = profile.avatarBase64,
            avatarFrame1Url = profile.avatarFrame1Url,
            avatarFrame2Url = profile.avatarFrame2Url,
            languageCode = state.language.code,
            unreadChatCount = state.unreadChatCount,
        )
        PawPartyWidgetStore.save(getApplication(), snapshot)
        PawPartyWidgetProvider.requestUpdate(getApplication())
        val remoteUrl1 = if (profile.avatarType == "preset") profile.avatarFrame1Url else null
        val remoteUrl2 = if (profile.avatarType == "preset") profile.avatarFrame2Url else null
        if (!remoteUrl1.isNullOrBlank() || !remoteUrl2.isNullOrBlank()) {
            viewModelScope.launch {
                val dl1 = !remoteUrl1.isNullOrBlank() &&
                    PawPartyWidgetStore.cacheRemotePetSpriteIfNeeded(getApplication(), remoteUrl1)
                val dl2 = !remoteUrl2.isNullOrBlank() &&
                    PawPartyWidgetStore.cacheRemotePetSprite2IfNeeded(getApplication(), remoteUrl2)
                if (dl1 || dl2) {
                    PawPartyWidgetProvider.requestUpdate(getApplication())
                }
            }
        }
    }

    /** Marks Group Chat as read: clears unread counter, silent launcher badge, and widget unread line. */
    fun markChatRead() {
        val latestPostMs = _uiState.value.bulletinPosts.maxOfOrNull { it.createdAtMs } ?: 0L
        PawPartyNotificationHelper.markChatSeenNow(getApplication(), latestPostMs)
        if (_uiState.value.unreadChatCount != 0) {
            _uiState.update { it.copy(unreadChatCount = 0) }
        }
        refreshHomeWidget()
    }

    fun postBulletin(
        text: String,
        attachedPostcard: Postcard?,
        mentionedUserIds: List<String> = emptyList(),
        onSuccess: () -> Unit = {},
        onFailure: () -> Unit = {},
    ) {
        val ui = _uiState.value
        val profile = ui.profile
        val trimmed = text.trim().take(BulletinPost.MAX_TEXT_LENGTH)
        val cleanMentions = mentionedUserIds
            .map { it.trim() }
            .filter { it.isNotBlank() && it != profile.userId }
            .distinct()
            .take(20)
        if (!profile.setupComplete || profile.roomId.isBlank() || !repo.isConfigured()) {
            onFailure()
            return
        }
        if (ui.isPostingBulletin || (trimmed.isEmpty() && attachedPostcard == null)) {
            onFailure()
            return
        }
        // Set synchronously before launch to prevent double-submit races
        _uiState.update { it.copy(isPostingBulletin = true, errorMessage = null) }
        viewModelScope.launch {
            runCatching {
                val hydratedCard = attachedPostcard?.let { localPostcards.ensurePhotoBase64(it) }
                val nowMs = System.currentTimeMillis()
                val post = BulletinPost(
                    id = "post_${nowMs}_${(1000..9999).random()}",
                    authorUserId = profile.userId,
                    authorDisplayName = profile.displayName.ifBlank { "Friend" },
                    authorAvatarType = profile.avatarType,
                    authorAvatarId = profile.avatarId,
                    authorAvatarBase64 = profile.avatarBase64,
                    authorFrame1Url = profile.avatarFrame1Url,
                    authorFrame2Url = profile.avatarFrame2Url,
                    text = trimmed,
                    attachedPostcard = hydratedCard,
                    likedBy = emptyList(),
                    mentionedUserIds = cleanMentions,
                    createdAtMs = nowMs,
                )
                repo.createBulletinPost(profile.roomId, post)
                // Dispatch in-app + OS notifications:
                // 1) @mentioned teammates always receive TYPE_MENTION (loud OS notification)
                // 2) If a postcard/image is attached, ALL other room members receive TYPE_CHAT_PHOTO (loud OS notification)
                val preview = if (hydratedCard != null) {
                    if (trimmed.isNotBlank()) "🖼️ $trimmed".take(60) else "🖼️"
                } else {
                    trimmed.ifBlank { "💬" }.take(60)
                }
                if (cleanMentions.isNotEmpty()) {
                    val mentionTargets = mutableListOf<Pair<String, String>>()
                    for (targetUid in cleanMentions) {
                        val evId = "mention_${nowMs}_${targetUid.take(6)}"
                        mentionTargets.add(targetUid to evId)
                        runCatching {
                            repo.sendSocialEvent(
                                roomId = profile.roomId,
                                event = SocialEvent(
                                    id = evId,
                                    type = SocialEvent.TYPE_MENTION,
                                    fromUserId = profile.userId,
                                    fromDisplayName = profile.displayName.ifBlank { "Friend" },
                                    toUserId = targetUid,
                                    heartBonus = 0.0,
                                    mentionPreview = preview,
                                    createdAtMs = nowMs,
                                ),
                            )
                        }
                    }
                    firePushRelayAsync(
                        roomId = profile.roomId,
                        targetEvents = mentionTargets,
                        type = SocialEvent.TYPE_MENTION,
                        fromName = profile.displayName.ifBlank { "Friend" },
                        preview = preview,
                        openTarget = "social",
                    )
                }
                if (hydratedCard != null) {
                    val mentionSet = cleanMentions.toSet()
                    val otherMembers = _uiState.value.roomCurrent?.players
                        .orEmpty()
                        .map { it.userId }
                        .filter { it.isNotBlank() && it != profile.userId && it !in mentionSet }
                        .distinct()
                    val photoTargets = mutableListOf<Pair<String, String>>()
                    for (targetUid in otherMembers) {
                        val evId = "photo_${nowMs}_${targetUid.take(6)}"
                        photoTargets.add(targetUid to evId)
                        runCatching {
                            repo.sendSocialEvent(
                                roomId = profile.roomId,
                                event = SocialEvent(
                                    id = evId,
                                    type = SocialEvent.TYPE_CHAT_PHOTO,
                                    fromUserId = profile.userId,
                                    fromDisplayName = profile.displayName.ifBlank { "Friend" },
                                    toUserId = targetUid,
                                    heartBonus = 0.0,
                                    mentionPreview = trimmed.take(60).ifBlank { null },
                                    createdAtMs = nowMs,
                                ),
                            )
                        }
                    }
                    if (photoTargets.isNotEmpty()) {
                        firePushRelayAsync(
                            roomId = profile.roomId,
                            targetEvents = photoTargets,
                            type = SocialEvent.TYPE_CHAT_PHOTO,
                            fromName = profile.displayName.ifBlank { "Friend" },
                            preview = trimmed.take(60),
                            openTarget = "social",
                        )
                    }
                }
                post
            }.onSuccess {
                _uiState.update {
                    it.copy(
                        isPostingBulletin = false,
                        infoMessage = currentStrings().bulletinPostedInfo,
                    )
                }
                onSuccess()
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        isPostingBulletin = false,
                        errorMessage = "${currentStrings().saveFailedPrefix}${err.message}",
                    )
                }
                onFailure()
            }
        }
    }

    fun toggleBulletinLike(post: BulletinPost) {
        val profile = _uiState.value.profile
        if (!profile.setupComplete || profile.roomId.isBlank() || !repo.isConfigured()) return
        val uid = profile.userId
        if (uid.isBlank() || !likingPostIds.add(post.id)) return
        val currentlyLiked = uid in post.likedBy
        // Optimistic toggle for crisp UI feedback
        _uiState.update { ui ->
            ui.copy(
                bulletinPosts = ui.bulletinPosts.map { p ->
                    if (p.id == post.id) {
                        val nextLikes = if (currentlyLiked) p.likedBy - uid else (p.likedBy + uid).distinct()
                        p.copy(likedBy = nextLikes)
                    } else {
                        p
                    }
                },
            )
        }
        viewModelScope.launch {
            try {
                runCatching {
                    repo.toggleBulletinLike(profile.roomId, post.id, currentlyLiked)
                }.onFailure {
                    // Revert optimistic toggle on network error
                    _uiState.update { ui ->
                        ui.copy(
                            bulletinPosts = ui.bulletinPosts.map { p ->
                                if (p.id == post.id) {
                                    val reverted = if (currentlyLiked) (p.likedBy + uid).distinct() else p.likedBy - uid
                                    p.copy(likedBy = reverted)
                                } else {
                                    p
                                }
                            },
                        )
                    }
                }
            } finally {
                likingPostIds.remove(post.id)
            }
        }
    }

    fun deleteBulletinPost(post: BulletinPost) {
        val profile = _uiState.value.profile
        if (!profile.setupComplete || profile.roomId.isBlank() || !repo.isConfigured()) return
        if (post.authorUserId != profile.userId) return
        viewModelScope.launch {
            runCatching {
                repo.deleteBulletinPost(profile.roomId, post.id)
            }.onSuccess {
                _uiState.update {
                    it.copy(
                        bulletinPosts = it.bulletinPosts.filterNot { p -> p.id == post.id },
                        infoMessage = currentStrings().bulletinDeletedInfo,
                    )
                }
            }.onFailure { err ->
                _uiState.update { it.copy(errorMessage = "${currentStrings().saveFailedPrefix}${err.message}") }
            }
        }
    }

    fun voteToKickPlayer(targetUserId: String, targetDisplayName: String) {
        val profile = _uiState.value.profile
        if (!profile.setupComplete || profile.roomId.isBlank() || !repo.isConfigured()) return
        if (targetUserId == profile.userId || !kickVotingTargetIds.add(targetUserId)) return
        viewModelScope.launch {
            try {
                runCatching {
                    repo.toggleKickVote(profile.roomId, targetUserId)
                }.onSuccess { (newCount, votedByMe, wasKicked) ->
                    val s = currentStrings()
                    val msg = when {
                        wasKicked -> s.kickExecutedInfo(targetDisplayName)
                        votedByMe -> s.kickVoteRecordedInfo(targetDisplayName, newCount, KickVoteEngine.KICK_VOTE_THRESHOLD)
                        else -> s.kickVoteWithdrawnInfo(targetDisplayName)
                    }
                    _uiState.update { it.copy(infoMessage = msg, errorMessage = null) }
                }.onFailure { err ->
                    _uiState.update { it.copy(errorMessage = "${currentStrings().saveFailedPrefix}${err.message}") }
                }
            } finally {
                kickVotingTargetIds.remove(targetUserId)
            }
        }
    }

    private fun handleKickedFromRoom(roomId: String) {
        roomObserveJob?.cancel()
        bulletinObserveJob?.cancel()
        kickVotesObserveJob?.cancel()
        kickNoticeObserveJob?.cancel()
        incomingPostcardsObserveJob?.cancel()
        incomingSocialObserveJob?.cancel()
        observedRoomId = null
        val curProfile = _uiState.value.profile
        val clearedProfile = curProfile.copy(roomId = "")
        _uiState.update {
            it.copy(
                profile = clearedProfile,
                roomCurrent = null,
                roomHistory = null,
                bulletinPosts = emptyList(),
                kickVotesByTarget = emptyMap(),
                kickedFromRoomId = roomId,
            )
        }
        viewModelScope.launch {
            runCatching { repo.acknowledgeMyKickNotice(roomId) }
            runCatching {
                prefs.saveProfile(
                    userId = clearedProfile.userId,
                    displayName = clearedProfile.displayName,
                    avatarType = clearedProfile.avatarType,
                    avatarId = clearedProfile.avatarId,
                    avatarBase64 = clearedProfile.avatarBase64,
                    avatarFrame1Url = clearedProfile.avatarFrame1Url,
                    avatarFrame2Url = clearedProfile.avatarFrame2Url,
                    customMessages = clearedProfile.customMessages,
                    roomId = "",
                    setupComplete = true,
                )
            }
            refreshHomeWidget()
        }
    }

    fun toggleBulletinReaction(postId: String, emoji: String) {
        val roomId = _uiState.value.profile.roomId
        if (roomId.isBlank() || postId.isBlank() || !repo.isConfigured()) return
        viewModelScope.launch {
            runCatching { repo.toggleBulletinReaction(roomId, postId, emoji) }
        }
    }

    fun addBulletinComment(postId: String, text: String) {
        val profile = _uiState.value.profile
        val trimmed = text.trim().take(BulletinPost.MAX_COMMENT_LENGTH)
        if (profile.roomId.isBlank() || postId.isBlank() || trimmed.isEmpty() || !repo.isConfigured()) return
        val post = _uiState.value.bulletinPosts.firstOrNull { it.id == postId }
        viewModelScope.launch {
            runCatching {
                repo.addBulletinComment(profile.roomId, postId, profile.displayName, trimmed)
            }.onSuccess {
                if (post != null) {
                    val targets = buildList {
                        add(post.authorUserId)
                        addAll(post.mentionedUserIds)
                        addAll(post.comments.map { it.authorUserId })
                    }.filter { it.isNotBlank() && it != profile.userId }
                        .distinct()
                        .take(20)
                    if (targets.isNotEmpty()) {
                        val nowMs = System.currentTimeMillis()
                        val preview = "↩ ${trimmed.take(58)}"
                        val senderName = profile.displayName.ifBlank { "Friend" }
                        val replyTargets = mutableListOf<Pair<String, String>>()
                        for (targetUid in targets) {
                            val evId = "reply_${nowMs}_${targetUid.take(6)}"
                            replyTargets.add(targetUid to evId)
                            runCatching {
                                repo.sendSocialEvent(
                                    roomId = profile.roomId,
                                    event = SocialEvent(
                                        id = evId,
                                        type = SocialEvent.TYPE_MENTION,
                                        fromUserId = profile.userId,
                                        fromDisplayName = senderName,
                                        toUserId = targetUid,
                                        heartBonus = 0.0,
                                        mentionPreview = preview,
                                        createdAtMs = nowMs,
                                    ),
                                )
                            }
                        }
                        firePushRelayAsync(
                            roomId = profile.roomId,
                            targetEvents = replyTargets,
                            type = SocialEvent.TYPE_MENTION,
                            fromName = senderName,
                            preview = preview,
                            openTarget = "social",
                        )
                    }
                }
            }.onFailure { err ->
                _uiState.update { it.copy(errorMessage = "${currentStrings().saveFailedPrefix}${err.message}") }
            }
        }
    }

    fun deleteBulletinComment(postId: String, commentId: String) {
        val roomId = _uiState.value.profile.roomId
        if (roomId.isBlank() || postId.isBlank() || commentId.isBlank() || !repo.isConfigured()) return
        viewModelScope.launch {
            runCatching { repo.deleteBulletinComment(roomId, postId, commentId) }
        }
    }

    fun dismissKickedNotice() {
        _uiState.update { it.copy(kickedFromRoomId = null) }
    }

    /** Non-blocking best-effort FCM push relay trigger so UI actions never wait on relay latency. */
    private fun firePushRelayAsync(
        roomId: String,
        targetEvents: List<Pair<String, String>>,
        type: String,
        fromName: String,
        preview: String,
        openTarget: String = if (type == "postcard") "postcard" else "social",
    ) {
        if (roomId.isBlank() || targetEvents.isEmpty() || !repo.isConfigured()) return
        viewModelScope.launch {
            runCatching {
                repo.triggerPushRelay(
                    roomId = roomId,
                    targetEvents = targetEvents,
                    type = type,
                    fromName = fromName,
                    preview = preview,
                    openTarget = openTarget,
                )
            }
        }
    }

    fun cancelFirestoreObservers() {
        pokeSaveJob?.cancel()
        otaSignalObserveJob?.cancel()
        roomObserveJob?.cancel()
        bulletinObserveJob?.cancel()
        kickVotesObserveJob?.cancel()
        kickNoticeObserveJob?.cancel()
        incomingPostcardsObserveJob?.cancel()
        incomingSocialObserveJob?.cancel()
    }

    override fun onCleared() {
        cancelFirestoreObservers()
        stopSensor()
        bgmPlayer.release()
        super.onCleared()
    }
}
