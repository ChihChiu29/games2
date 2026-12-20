package com.stepparty.app.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.stepparty.app.BuildConfig
import com.stepparty.app.audio.BgmPlayer
import com.stepparty.app.data.AppUpdateInfo
import com.stepparty.app.data.AppUpdater
import com.stepparty.app.data.BundledSkins
import com.stepparty.app.data.DailyHistoryResponse
import com.stepparty.app.data.DailyStepEntry
import com.stepparty.app.data.FirebaseRepository
import com.stepparty.app.data.FoodForageEngine
import com.stepparty.app.data.ForagedFoodDrop
import com.stepparty.app.data.GachaEngine
import com.stepparty.app.data.GachaRollResult
import com.stepparty.app.data.GachaSeason
import com.stepparty.app.data.GachaSkin
import com.stepparty.app.data.GachaUserState
import com.stepparty.app.data.InstallLaunchResult
import com.stepparty.app.data.LocalProfile
import com.stepparty.app.data.PetCareEngine
import com.stepparty.app.data.RoomCurrentResponse
import com.stepparty.app.data.RoomHistoryResponse
import com.stepparty.app.data.TwTimeUtils
import com.stepparty.app.data.UserPreferences
import com.stepparty.app.steps.StepManager
import com.stepparty.app.steps.StepSourceStatus
import com.stepparty.app.steps.StepSyncWorker
import com.stepparty.app.ui.theme.AppLanguage
import com.stepparty.app.ui.theme.stringsFor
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
    val dailyHistory: DailyHistoryResponse? = null,
    val selectedChartDays: Int = 30,
    val gachaSeason: GachaSeason = BundledSkins.santaSeason202612,
    val gachaState: GachaUserState = GachaUserState(),
    val lastGachaRoll: GachaRollResult? = null,
    val recentForageDrops: List<ForagedFoodDrop> = emptyList(),
    val isDrawingGacha: Boolean = false,
    val bannerUpdate: AppUpdateInfo? = null,
    val bannerDismissed: Boolean = false,
    val showUpdateDialog: Boolean = false,
    val isCheckingUpdate: Boolean = false,
    val isDownloadingUpdate: Boolean = false,
    val updateDownloadProgress: Float = 0f,
    val updateStatusMessage: String? = null,
    val isLoading: Boolean = false,
    val isSyncing: Boolean = false,
    val errorMessage: String? = null,
    val infoMessage: String? = null,
)

class StepPartyViewModel(application: Application) : AndroidViewModel(application) {
    private val prefs = UserPreferences(application)
    private val repo = FirebaseRepository(application)
    private val bgmPlayer = BgmPlayer(application)
    val stepManager = StepManager(application, prefs)

    private val _uiState = MutableStateFlow(
        StepPartyUiState(firebaseConfigured = repo.isConfigured()),
    )
    val uiState: StateFlow<StepPartyUiState> = _uiState.asStateFlow()

    private var roomObserveJob: Job? = null
    private var observedRoomId: String? = null
    private val gachaMutex = Mutex()
    private var gachaLoaded = false
    private var pokeSaveJob: Job? = null
    private var pendingPokeResync = false

    init {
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
    }

    fun toggleBgm() {
        val next = !_uiState.value.bgmEnabled
        _uiState.update { it.copy(bgmEnabled = next) }
        bgmPlayer.setEnabled(next)
        viewModelScope.launch {
            prefs.saveBgmEnabled(next)
        }
    }

    private fun currentStrings() = stringsFor(_uiState.value.language)

    private fun startObservingRoom(roomId: String) {
        roomObserveJob?.cancel()
        observedRoomId = roomId
        if (!repo.isConfigured()) return
        roomObserveJob = viewModelScope.launch {
            runCatching { repo.ensureSignedIn() }
                .onSuccess {
                    repo.observeRoomCurrent(roomId)
                        .catch { err ->
                            _uiState.update { it.copy(errorMessage = "${currentStrings().liveConnFailedPrefix}${err.message}") }
                        }
                        .collect { room ->
                            _uiState.update { it.copy(roomCurrent = room) }
                        }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(errorMessage = "${currentStrings().connFailedPrefix}${err.message}") }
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
                _uiState.update {
                    it.copy(isLoading = false, errorMessage = "${currentStrings().joinFailedPrefix}${err.message}")
                }
            }
        }
    }

    fun syncStepsAndRefreshRoom(profileOverride: LocalProfile? = null) {
        viewModelScope.launch {
            val profile = profileOverride ?: _uiState.value.profile
            if (!profile.setupComplete || profile.roomId.isBlank()) return@launch
            _uiState.update { it.copy(isSyncing = true, errorMessage = null) }
            runCatching {
                val status = stepManager.getStatus()
                _uiState.update { it.copy(stepSourceStatus = status) }

                val entries: List<DailyStepEntry> = stepManager.readRecentDailySteps(daysBack = 14)
                if (!gachaLoaded && repo.isConfigured()) {
                    gachaMutex.withLock {
                        if (!gachaLoaded) loadGachaDataLocked()
                    }
                }
                val uiNow = _uiState.value
                val boostPct = currentPetBoostPercent(profile, uiNow.gachaSeason, uiNow.gachaState)
                repo.syncDailySteps(profile = profile, entries = entries, petBoostPercent = boostPct)
                repo.getRoomCurrent(profile.roomId)
            }.onSuccess { room ->
                _uiState.update { it.copy(isSyncing = false, roomCurrent = room) }
                loadGachaData()
            }.onFailure { err ->
                _uiState.update {
                    it.copy(isSyncing = false, errorMessage = "${currentStrings().syncFailedPrefix}${err.message}")
                }
            }
        }
    }

    fun loadRoomHistory() {
        viewModelScope.launch {
            val profile = _uiState.value.profile
            if (!profile.setupComplete || profile.roomId.isBlank()) return@launch
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            runCatching {
                repo.getRoomHistory(profile.roomId)
            }.onSuccess { hist ->
                _uiState.update { it.copy(isLoading = false, roomHistory = hist) }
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
            runCatching {
                repo.getDailyHistory(days)
            }.onSuccess { daily ->
                _uiState.update { it.copy(isLoading = false, dailyHistory = daily) }
            }.onFailure { err ->
                _uiState.update { it.copy(isLoading = false, errorMessage = "${currentStrings().loadChartFailedPrefix}${err.message}") }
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
            // Award walking hearts (+1.0 per 10k new steps) and roll hourly foraging
            val nowMs = System.currentTimeMillis()
            val walkedState = applyWalkingHeartProgress(profile, claimedState, nowMs)
            val (foragedState, forageDrops) = FoodForageEngine.rollForaging(season, walkedState, nowMs)
            if (foragedState !== claimedState) {
                runCatching { repo.saveGachaUserState(foragedState) }
            }
            Triple(season, foragedState, Pair(wonWeeks, forageDrops))
        }.onSuccess { (season, gState, extras) ->
            val (wonWeeks, forageDrops) = extras
            gachaLoaded = true
            _uiState.update {
                it.copy(
                    gachaSeason = season,
                    gachaState = gState,
                    recentForageDrops = if (forageDrops.isNotEmpty()) {
                        it.recentForageDrops + forageDrops
                    } else {
                        it.recentForageDrops
                    },
                    infoMessage = if (wonWeeks.isNotEmpty()) {
                        currentStrings().weeklyWinnerRewardInfo(wonWeeks.size)
                    } else {
                        it.infoMessage
                    },
                )
            }
        }
    }

    private fun currentPetBoostPercent(
        profile: LocalProfile,
        season: GachaSeason,
        state: GachaUserState,
    ): Int {
        if (profile.avatarType != "preset" || profile.avatarId.isBlank()) return 0
        val nowMs = System.currentTimeMillis()
        val hearts = PetCareEngine.stateFor(profile.avatarId, state.petHearts, nowMs).effectiveHearts(nowMs)
        val rarity = PetCareEngine.rarityForSkin(profile.avatarId, season, state)
        return PetCareEngine.stepBoostPercent(hearts, rarity)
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
        if (profile.avatarType != "preset" || profile.avatarId.isBlank()) {
            return state.copy(lastWalkHeartSteps = state.lifetimeSteps)
        }
        val cur = PetCareEngine.stateFor(profile.avatarId, state.petHearts, nowMs)
        val updatedPet = PetCareEngine.applyWalkSteps(cur, delta, nowMs)
        return state.copy(
            petHearts = state.petHearts + (profile.avatarId to updatedPet),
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
                val fed = FoodForageEngine.feedPet(skinId, foodId, ui.gachaState, nowMs) ?: return@withLock
                val (nextState, _) = fed
                val oldBoost = currentPetBoostPercent(ui.profile, ui.gachaSeason, ui.gachaState)
                val newBoost = currentPetBoostPercent(ui.profile, ui.gachaSeason, nextState)
                _uiState.update { it.copy(gachaState = nextState) }
                if (repo.isConfigured()) {
                    runCatching { repo.saveGachaUserState(nextState) }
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
            var shouldResyncRoom = false
            var shouldSave = false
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

                val nextState = gState.copy(
                    petHearts = gState.petHearts + (skinId to pokeRes.newState),
                )
                val oldBoost = currentPetBoostPercent(currentUi.profile, currentUi.gachaSeason, gState)
                val newBoost = currentPetBoostPercent(currentUi.profile, currentUi.gachaSeason, nextState)
                _uiState.update { it.copy(gachaState = nextState) }
                shouldSave = true
                if (currentUi.profile.avatarType == "preset" &&
                    currentUi.profile.avatarId == skinId &&
                    oldBoost != newBoost
                ) {
                    pendingPokeResync = true
                }
            }
            if (shouldSave && repo.isConfigured()) {
                pokeSaveJob?.cancel()
                pokeSaveJob = viewModelScope.launch {
                    delay(600L)
                    var doResync = false
                    gachaMutex.withLock {
                        runCatching { repo.saveGachaUserState(_uiState.value.gachaState) }
                        doResync = pendingPokeResync
                        pendingPokeResync = false
                    }
                    if (doResync) {
                        syncStepsAndRefreshRoom()
                    }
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

    /** Called on Activity ON_RESUME: resumes BGM, checks hourly foraging, and runs at most one update check per 24h. */
    fun onAppResumed() {
        bgmPlayer.onForeground()
        if (_uiState.value.profile.setupComplete) {
            checkForaging()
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
        bgmPlayer.onBackground()
    }

    fun openUpdateDialog() {
        if (_uiState.value.bannerUpdate != null) {
            _uiState.update { it.copy(showUpdateDialog = true, updateStatusMessage = null) }
        }
    }

    fun dismissUpdateBanner() {
        _uiState.update { it.copy(bannerDismissed = true) }
    }

    fun checkForUpdates(userInitiated: Boolean) {
        if (_uiState.value.isCheckingUpdate) return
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
                }
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        isCheckingUpdate = false,
                        errorMessage = if (userInitiated) "${currentStrings().updateFailedPrefix}${err.message}" else it.errorMessage,
                    )
                }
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
                val saved = profile.copy(
                    userId = uid,
                    avatarType = finalType,
                    avatarId = finalId,
                    avatarBase64 = finalB64,
                    avatarFrame1Url = f1,
                    avatarFrame2Url = f2,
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
                saved
            }.onSuccess { saved ->
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        profile = saved,
                        infoMessage = currentStrings().skinEquippedInfo(displayLabel),
                    )
                }
                syncStepsAndRefreshRoom(profileOverride = saved)
            }.onFailure { err ->
                _uiState.update { it.copy(isLoading = false, errorMessage = "${currentStrings().saveFailedPrefix}${err.message}") }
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
                        infoMessage = currentStrings().settingsSavedInfo,
                    )
                }
                if (roomChanged) {
                    startObservingRoom(savedProfile.roomId)
                }
                syncStepsAndRefreshRoom(profileOverride = savedProfile)
            }.onFailure { err ->
                _uiState.update { it.copy(isLoading = false, errorMessage = "${currentStrings().saveFailedPrefix}${err.message}") }
            }
        }
    }

    override fun onCleared() {
        roomObserveJob?.cancel()
        stopSensor()
        bgmPlayer.release()
        super.onCleared()
    }
}
