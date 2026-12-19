package com.stepparty.app.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.stepparty.app.data.DailyHistoryResponse
import com.stepparty.app.data.DailyStepEntry
import com.stepparty.app.data.FirebaseRepository
import com.stepparty.app.data.LocalProfile
import com.stepparty.app.data.RoomCurrentResponse
import com.stepparty.app.data.RoomHistoryResponse
import com.stepparty.app.data.UserPreferences
import com.stepparty.app.steps.StepManager
import com.stepparty.app.steps.StepSourceStatus
import com.stepparty.app.steps.StepSyncWorker
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class StepPartyUiState(
    val initialized: Boolean = false,
    val firebaseConfigured: Boolean = true,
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
    val isLoading: Boolean = false,
    val isSyncing: Boolean = false,
    val errorMessage: String? = null,
    val infoMessage: String? = null,
)

class StepPartyViewModel(application: Application) : AndroidViewModel(application) {
    private val prefs = UserPreferences(application)
    private val repo = FirebaseRepository(application)
    val stepManager = StepManager(application, prefs)

    private val _uiState = MutableStateFlow(
        StepPartyUiState(firebaseConfigured = repo.isConfigured()),
    )
    val uiState: StateFlow<StepPartyUiState> = _uiState.asStateFlow()

    private var roomObserveJob: Job? = null
    private var observedRoomId: String? = null

    init {
        viewModelScope.launch {
            prefs.profileFlow.collect { profile ->
                val wasInit = _uiState.value.initialized
                _uiState.update { it.copy(initialized = true, profile = profile) }
                if (profile.setupComplete && profile.roomId.isNotBlank()) {
                    if (observedRoomId != profile.roomId) {
                        startObservingRoom(profile.roomId)
                    }
                    if (!wasInit) {
                        StepSyncWorker.schedule(getApplication())
                        refreshStepStatus()
                        syncStepsAndRefreshRoom()
                    }
                }
            }
        }
        viewModelScope.launch {
            refreshStepStatus()
        }
    }

    private fun startObservingRoom(roomId: String) {
        roomObserveJob?.cancel()
        observedRoomId = roomId
        if (!repo.isConfigured()) return
        roomObserveJob = viewModelScope.launch {
            runCatching { repo.ensureSignedIn() }
                .onSuccess {
                    repo.observeRoomCurrent(roomId)
                        .catch { err ->
                            _uiState.update { it.copy(errorMessage = "即時連線失敗：${err.message}") }
                        }
                        .collect { room ->
                            _uiState.update { it.copy(roomCurrent = room) }
                        }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(errorMessage = "連線失敗：${err.message}") }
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
                        infoMessage = "歡迎加入 StepParty！",
                    )
                }
                if (observedRoomId != savedProfile.roomId) {
                    startObservingRoom(savedProfile.roomId)
                }
                syncStepsAndRefreshRoom(profileOverride = savedProfile)
            }.onFailure { err ->
                _uiState.update {
                    it.copy(isLoading = false, errorMessage = "加入失敗：${err.message}")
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
                repo.syncDailySteps(profile = profile, entries = entries)
                repo.getRoomCurrent(profile.roomId)
            }.onSuccess { room ->
                _uiState.update { it.copy(isSyncing = false, roomCurrent = room) }
            }.onFailure { err ->
                _uiState.update {
                    it.copy(isSyncing = false, errorMessage = "同步失敗：${err.message}")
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
                _uiState.update { it.copy(isLoading = false, errorMessage = "讀取紀錄失敗：${err.message}") }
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
                _uiState.update { it.copy(isLoading = false, errorMessage = "讀取步數圖表失敗：${err.message}") }
            }
        }
    }

    fun updateProfile(
        displayName: String,
        avatarType: String,
        avatarId: String,
        avatarBase64: String?,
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

                val uid = repo.saveProfileAndJoinRoom(
                    displayName = displayName,
                    avatarType = finalType,
                    avatarId = finalId,
                    avatarBase64 = finalB64,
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
                    customMessages = List(5) { idx -> customMessages.getOrElse(idx) { "" }.trim() },
                    roomId = targetRoom,
                    setupComplete = true,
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
                savedProfile
            }.onSuccess { savedProfile ->
                val roomChanged = observedRoomId != savedProfile.roomId
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        profile = savedProfile,
                        roomCurrent = if (roomChanged) null else it.roomCurrent,
                        roomHistory = if (roomChanged) null else it.roomHistory,
                        infoMessage = "設定已儲存！",
                    )
                }
                if (roomChanged) {
                    startObservingRoom(savedProfile.roomId)
                }
                syncStepsAndRefreshRoom(profileOverride = savedProfile)
            }.onFailure { err ->
                _uiState.update { it.copy(isLoading = false, errorMessage = "儲存失敗：${err.message}") }
            }
        }
    }

    override fun onCleared() {
        roomObserveJob?.cancel()
        stopSensor()
        super.onCleared()
    }
}
