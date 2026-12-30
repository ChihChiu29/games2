package com.stepparty.app.rn

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.stepparty.app.ota.OtaBundleManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.atomic.AtomicBoolean

/**
 * React Native NativeModule ("PawPartyNative") bridging JS UI <-> native Kotlin
 * StepPartyViewModel, Health Connect, Firebase Auth/Firestore, Widget, and OTA Bundle Manager.
 */
class PawPartyNativeBridgeModule(
    private val reactCtx: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactCtx) {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val platform by lazy { GenericPlatformBridge(reactCtx.applicationContext) }
    private var myStateListener: ((String) -> Unit)? = null

    override fun getName(): String = "PawPartyNative"

    override fun initialize() {
        super.initialize()
        val listener: (String) -> Unit = { stateJson ->
            if (reactCtx.hasActiveReactInstance()) {
                reactCtx
                    .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    .emit("PawPartyStateChanged", stateJson)
            }
        }
        myStateListener = listener
        PawPartyBridgeHolder.onStateChangedListener = listener
    }

    override fun invalidate() {
        if (PawPartyBridgeHolder.onStateChangedListener === myStateListener) {
            PawPartyBridgeHolder.onStateChangedListener = null
        }
        platform.fsUnlistenAll()
        scope.cancel()
        super.invalidate()
    }

    @ReactMethod
    fun addListener(eventName: String) {
        // Required for RN NativeEventEmitter
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        // Required for RN NativeEventEmitter
    }

    @ReactMethod
    fun markBootHealthy() {
        OtaBundleManager.markBootHealthy(reactCtx)
    }

    @ReactMethod
    fun getStateJson(promise: Promise) {
        val vm = PawPartyBridgeHolder.getViewModel()
        if (vm == null) {
            promise.resolve("{}")
            return
        }
        promise.resolve(PawPartyBridgeHolder.serializeState(reactCtx, vm.uiState.value))
    }

    @ReactMethod
    fun checkOtaAvailable(promise: Promise) {
        scope.launch {
            runCatching {
                OtaBundleManager.checkAvailableUpdate(reactCtx)
            }.onSuccess { res ->
                val obj = JSONObject().apply {
                    put("updated", res.updated)
                    put("version", res.version)
                    put("changelogEn", res.changelogEn)
                    put("changelogZh", res.changelogZh)
                    put("message", res.message)
                }
                promise.resolve(obj.toString())
            }.onFailure { err ->
                promise.reject("OTA_ERROR", err.message, err)
            }
        }
    }

    @ReactMethod
    fun checkOtaUpdate(promise: Promise) {
        scope.launch {
            runCatching {
                OtaBundleManager.checkAndDownloadUpdate(reactCtx)
            }.onSuccess { res ->
                val obj = JSONObject().apply {
                    put("updated", res.updated)
                    put("version", res.version)
                    put("changelogEn", res.changelogEn)
                    put("changelogZh", res.changelogZh)
                    put("message", res.message)
                }
                promise.resolve(obj.toString())
            }.onFailure { err ->
                promise.reject("OTA_ERROR", err.message, err)
            }
        }
    }

    @ReactMethod
    fun reloadApp() {
        scope.launch {
            PawPartyBridgeHolder.onRestartActivity?.invoke()
        }
    }

    @ReactMethod
    fun toggleLanguage() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.toggleLanguage() }
    }

    @ReactMethod
    fun toggleBgm() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.toggleBgm() }
    }

    @ReactMethod
    fun clearMessages() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.clearMessages() }
    }

    @ReactMethod
    fun syncSteps() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.syncStepsAndRefreshRoom() }
    }

    @ReactMethod
    fun requestHealthConnect() {
        scope.launch { PawPartyBridgeHolder.onRequestHealthConnect?.invoke() }
    }

    @ReactMethod
    fun loadGachaData() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.loadGachaData() }
    }

    @ReactMethod
    fun drawGacha() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.drawGacha() }
    }

    @ReactMethod
    fun dismissGachaResult() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.dismissGachaResult() }
    }

    @ReactMethod
    fun pokePet(skinId: String) {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.pokePet(skinId) }
    }

    @ReactMethod
    fun feedPet(skinId: String, foodId: String) {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.feedPetWithFood(skinId, foodId) }
    }

    @ReactMethod
    fun giftSnack(foodId: String, toUserId: String, toDisplayName: String) {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.giftSnackToFriend(foodId, toUserId, toDisplayName) }
    }

    private fun JSONObject.optNullableString(key: String): String? {
        if (!has(key) || isNull(key)) return null
        return optString(key, "").takeIf { it.isNotBlank() && it != "null" && it != "undefined" }
    }

    @ReactMethod
    fun equipAvatar(payloadJson: String) {
        scope.launch {
            val obj = runCatching { JSONObject(payloadJson) }.getOrNull() ?: return@launch
            PawPartyBridgeHolder.getViewModel()?.equipAvatarImmediate(
                avatarType = obj.optString("avatarType", "preset"),
                avatarId = obj.optString("avatarId", "shiba"),
                avatarBase64 = obj.optNullableString("avatarBase64"),
                avatarFrame1Url = obj.optNullableString("avatarFrame1Url"),
                avatarFrame2Url = obj.optNullableString("avatarFrame2Url"),
                displayLabel = obj.optString("displayLabel", ""),
            )
        }
    }

    @ReactMethod
    fun cheerFriend(targetUserId: String, targetDisplayName: String) {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.cheerFriend(targetUserId, targetDisplayName) }
    }

    @ReactMethod
    fun dismissSocialInbox() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.dismissSocialInbox() }
    }

    @ReactMethod
    fun dismissForageDrops() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.dismissForageDrops() }
    }

    @ReactMethod
    fun voteToKick(targetUserId: String, targetDisplayName: String) {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.voteToKickPlayer(targetUserId, targetDisplayName) }
    }

    @ReactMethod
    fun dismissKickedNotice() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.dismissKickedNotice() }
    }

    @ReactMethod
    fun loadPostcards() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.loadPostcards() }
    }

    @ReactMethod
    fun acceptDeliveringPostcard() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.acceptDeliveringPostcard() }
    }

    @ReactMethod
    fun declineDeliveringPostcard() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.declineDeliveringPostcard() }
    }

    @ReactMethod
    fun toggleShowoffPostcard(postcardId: String) {
        scope.launch {
            val vm = PawPartyBridgeHolder.getViewModel() ?: return@launch
            val pc = (vm.uiState.value.receivedPostcards + vm.uiState.value.sentPostcards)
                .firstOrNull { it.id == postcardId } ?: return@launch
            vm.toggleShowoffPostcard(pc)
        }
    }

    @ReactMethod
    fun deletePostcard(postcardId: String) {
        scope.launch {
            val vm = PawPartyBridgeHolder.getViewModel() ?: return@launch
            val pc = vm.uiState.value.receivedPostcards.firstOrNull { it.id == postcardId } ?: return@launch
            vm.deletePostcard(pc)
        }
    }

    @ReactMethod
    fun savePostcardToGallery(postcardId: String) {
        scope.launch {
            val vm = PawPartyBridgeHolder.getViewModel() ?: return@launch
            val allCards = vm.uiState.value.receivedPostcards +
                vm.uiState.value.sentPostcards +
                vm.uiState.value.bulletinPosts.mapNotNull { it.attachedPostcard } +
                vm.uiState.value.roomCurrent?.players?.flatMap { it.showoffPostcards }.orEmpty() +
                listOfNotNull(vm.uiState.value.deliveringPostcard)
            val pc = allCards.firstOrNull { it.id == postcardId } ?: return@launch
            vm.savePostcardToGallery(pc)
        }
    }

    @ReactMethod
    fun postBulletinWithMentions(text: String, existingPostcardId: String?, mentionedUserIdsJson: String?, promise: Promise) {
        scope.launch {
            val vm = PawPartyBridgeHolder.getViewModel()
            if (vm == null) {
                promise.resolve(false)
                return@launch
            }
            val card = if (!existingPostcardId.isNullOrBlank()) {
                (vm.uiState.value.receivedPostcards + vm.uiState.value.sentPostcards)
                    .firstOrNull { it.id == existingPostcardId }
            } else {
                null
            }
            if (text.trim().isEmpty() && card == null) {
                promise.resolve(false)
                return@launch
            }
            val mentionedIds = mutableListOf<String>()
            if (!mentionedUserIdsJson.isNullOrBlank()) {
                runCatching {
                    val arr = org.json.JSONArray(mentionedUserIdsJson)
                    for (i in 0 until arr.length()) {
                        val id = arr.optString(i, "").trim()
                        if (id.isNotBlank()) mentionedIds.add(id)
                    }
                }
            }
            vm.postBulletin(
                text = text,
                attachedPostcard = card,
                onSuccess = { promise.resolve(true) },
                onFailure = { promise.resolve(false) },
                mentionedUserIds = mentionedIds,
            )
        }
    }

    @ReactMethod
    fun postBulletin(text: String, existingPostcardId: String?, promise: Promise) {
        postBulletinWithMentions(text, existingPostcardId, null, promise)
    }

    @ReactMethod
    fun toggleBulletinLike(postId: String) {
        scope.launch {
            val vm = PawPartyBridgeHolder.getViewModel() ?: return@launch
            val post = vm.uiState.value.bulletinPosts.firstOrNull { it.id == postId } ?: return@launch
            vm.toggleBulletinLike(post)
        }
    }

    @ReactMethod
    fun toggleBulletinReaction(postId: String, emoji: String) {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.toggleBulletinReaction(postId, emoji) }
    }

    @ReactMethod
    fun addBulletinComment(postId: String, text: String) {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.addBulletinComment(postId, text) }
    }

    @ReactMethod
    fun deleteBulletinComment(postId: String, commentId: String) {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.deleteBulletinComment(postId, commentId) }
    }

    @ReactMethod
    fun dismissWeeklyRecap() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.dismissWeeklyRecap() }
    }

    @ReactMethod
    fun markChatRead() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.markChatRead() }
    }

    @ReactMethod
    fun consumePendingOpenTarget() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.consumePendingOpenTarget() }
    }

    @ReactMethod
    fun openNotificationSettings() {
        PawPartyBridgeHolder.onOpenNotificationSettings?.invoke()
    }

    @ReactMethod
    fun sendTestNotification(promise: Promise) {
        scope.launch {
            val vm = PawPartyBridgeHolder.getViewModel()
            val lang = vm?.uiState?.value?.language ?: com.stepparty.app.ui.theme.AppLanguage.EN
            val ok = com.stepparty.app.notifications.PawPartyNotificationHelper.sendTestNotification(
                reactApplicationContext,
                lang,
            )
            promise.resolve(ok)
        }
    }

    @ReactMethod
    fun deleteBulletinPost(postId: String) {
        scope.launch {
            val vm = PawPartyBridgeHolder.getViewModel() ?: return@launch
            val post = vm.uiState.value.bulletinPosts.firstOrNull { it.id == postId } ?: return@launch
            vm.deleteBulletinPost(post)
        }
    }

    @ReactMethod
    fun loadRoomHistory() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.loadRoomHistory() }
    }

    @ReactMethod
    fun loadDailyHistory(days: Int) {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.loadDailyHistory(days) }
    }

    @ReactMethod
    fun completeOnboarding(payloadJson: String) {
        scope.launch {
            val obj = runCatching { JSONObject(payloadJson) }.getOrNull() ?: return@launch
            val msgsArr = obj.optJSONArray("customMessages") ?: JSONArray()
            val msgs = List(5) { idx -> msgsArr.optString(idx, "") }
            PawPartyBridgeHolder.getViewModel()?.completeOnboarding(
                displayName = obj.optString("displayName", ""),
                avatarType = obj.optString("avatarType", "preset"),
                avatarId = obj.optString("avatarId", "shiba"),
                avatarBase64 = obj.optNullableString("avatarBase64"),
                customMessages = msgs,
                roomId = obj.optString("roomId", ""),
            )
        }
    }

    @ReactMethod
    fun updateProfile(payloadJson: String) {
        scope.launch {
            val vm = PawPartyBridgeHolder.getViewModel() ?: return@launch
            val cur = vm.uiState.value.profile
            val obj = runCatching { JSONObject(payloadJson) }.getOrNull() ?: return@launch
            val msgsArr = obj.optJSONArray("customMessages") ?: JSONArray()
            val msgs = List(5) { idx -> msgsArr.optString(idx, "") }
            vm.updateProfile(
                displayName = obj.optString("displayName", cur.displayName),
                avatarType = obj.optString("avatarType", "").ifBlank { cur.avatarType },
                avatarId = obj.optString("avatarId", "").ifBlank { cur.avatarId },
                avatarBase64 = if (obj.has("avatarBase64")) obj.optNullableString("avatarBase64") else cur.avatarBase64,
                avatarFrame1Url = if (obj.has("avatarFrame1Url")) obj.optNullableString("avatarFrame1Url") else cur.avatarFrame1Url,
                avatarFrame2Url = if (obj.has("avatarFrame2Url")) obj.optNullableString("avatarFrame2Url") else cur.avatarFrame2Url,
                customMessages = msgs,
                roomId = obj.optString("roomId", cur.roomId),
            )
        }
    }

    @ReactMethod
    fun checkNativeApkUpdate(promise: Promise) {
        scope.launch {
            val vm = PawPartyBridgeHolder.getViewModel()
            if (vm == null) {
                promise.resolve(JSONObject().apply { put("hasUpdate", false) }.toString())
                return@launch
            }
            val settled = AtomicBoolean(false)
            vm.checkForUpdates(userInitiated = true) { remote, err ->
                if (settled.compareAndSet(false, true)) {
                    val res = JSONObject().apply {
                        put("hasUpdate", remote != null)
                        put("versionName", remote?.versionName ?: "")
                        put("versionCode", remote?.versionCode ?: 0)
                        put("releaseNotes", remote?.localizedChangelog(vm.uiState.value.language) ?: "")
                        put("error", err ?: JSONObject.NULL)
                    }
                    promise.resolve(res.toString())
                }
            }
        }
    }

    @ReactMethod
    fun dismissUpdateBanner() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.dismissUpdateBanner() }
    }

    @ReactMethod
    fun dismissOtaBanner() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.dismissOtaBanner() }
    }

    @ReactMethod
    fun clearOtaAndReload() {
        scope.launch {
            OtaBundleManager.clearActiveOta(reactCtx)
            PawPartyBridgeHolder.onRestartActivity?.invoke()
        }
    }

    @ReactMethod
    fun installNativeApkUpdate() {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.downloadAndInstallUpdate() }
    }

    @ReactMethod
    fun pickImage(optionsJson: String?, promise: Promise) {
        scope.launch {
            val settled = AtomicBoolean(false)
            val resolveOnce: (String?) -> Unit = { value ->
                if (settled.compareAndSet(false, true)) {
                    promise.resolve(value)
                }
            }
            val picker = PawPartyBridgeHolder.onPickPostcardPhoto
            if (picker == null) {
                resolveOnce(null)
                return@launch
            }
            val obj = optionsJson?.let { runCatching { JSONObject(it) }.getOrNull() }
            val maxDim = obj?.optInt("maxDim", 960) ?: 960
            val quality = obj?.optInt("quality", 85) ?: 85
            val cropSquare = obj?.optBoolean("cropSquare", false) ?: false
            picker(maxDim, quality, cropSquare, resolveOnce)
        }
    }

    @ReactMethod
    fun pickPostcardPhoto(promise: Promise) {
        pickImage(null, promise)
    }

    @ReactMethod
    fun toggleWalkSquadPet(skinId: String) {
        scope.launch { PawPartyBridgeHolder.getViewModel()?.toggleWalkSquadPet(skinId) }
    }

    @ReactMethod
    fun createMomentPostcard(payloadJson: String, promise: Promise) {
        scope.launch {
            val obj = runCatching { JSONObject(payloadJson) }.getOrNull()
            val vm = PawPartyBridgeHolder.getViewModel()
            if (obj == null || vm == null) {
                promise.resolve(null)
                return@launch
            }
            val id = vm.createMomentPostcard(
                messengerSkinId = obj.optString("messengerSkinId", "shiba"),
                photoBase64 = obj.optString("photoBase64", ""),
                message = obj.optString("message", ""),
                frameBorderHex = obj.optString("frameBorderHex", "").ifBlank { null },
                frameBgHex = obj.optString("frameBgHex", "").ifBlank { null },
                stampText = obj.optString("stampText", "").ifBlank { null },
                cropScale = obj.optDouble("cropScale", 1.0).toFloat(),
                cropPanX = obj.optDouble("cropPanX", 0.0).toFloat(),
                cropPanY = obj.optDouble("cropPanY", 0.0).toFloat(),
            )
            promise.resolve(id)
        }
    }

    @ReactMethod
    fun sendPostcard(payloadJson: String) {
        scope.launch {
            val obj = runCatching { JSONObject(payloadJson) }.getOrNull() ?: return@launch
            val toIdsArr = obj.optJSONArray("toUserIds")
            val toNamesArr = obj.optJSONArray("toDisplayNames")
            val toIds = mutableListOf<String>()
            val toNames = mutableListOf<String>()
            if (toIdsArr != null) {
                for (i in 0 until toIdsArr.length()) {
                    val uid = toIdsArr.optString(i, "").trim()
                    if (uid.isNotBlank()) {
                        toIds.add(uid)
                        toNames.add(toNamesArr?.optString(i, uid)?.ifBlank { uid } ?: uid)
                    }
                }
            }
            PawPartyBridgeHolder.getViewModel()?.sendPostcard(
                toUserId = obj.optString("toUserId", ""),
                toDisplayName = obj.optString("toDisplayName", ""),
                messengerSkinId = obj.optString("messengerSkinId", "shiba"),
                photoBase64 = obj.optString("photoBase64", ""),
                message = obj.optString("message", ""),
                frameBorderHex = obj.optString("frameBorderHex", "").ifBlank { null },
                frameBgHex = obj.optString("frameBgHex", "").ifBlank { null },
                stampText = obj.optString("stampText", "").ifBlank { null },
                cropScale = obj.optDouble("cropScale", 1.0).toFloat(),
                cropPanX = obj.optDouble("cropPanX", 0.0).toFloat(),
                cropPanY = obj.optDouble("cropPanY", 0.0).toFloat(),
                toUserIds = toIds,
                toDisplayNames = toNames,
            )
        }
    }

    // =========================================================================
    // Generic Native Platform APIs (v4.31+ — Stable Shell for OTA-Driven Logic)
    // =========================================================================

    @ReactMethod
    fun platformCapabilities(promise: Promise) {
        promise.resolve(
            JSONObject().apply {
                put("version", 5)
                put("rpc", true)
                put("auth", true)
                put("firestore", true)
                put("push", true)
                put("notify", true)
                put("kv", true)
                put("steps", true)
                put("widget", true)
                put("work", true)
                put("perm", true)
                put("system", true)
                put("haptics", true)
                put("device", true)
                put("audio", true)
                put("svg", true)
                put("gradient", true)
                put("blur", true)
                put("systemBars", true)
                put("sfx", true)
                put("shareImage", true)
                put("saveImage", true)
                put("clipboardGet", true)
                put("screenShader", android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.TIRAMISU)
                put("shaderView", android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.TIRAMISU)
                put("pixelFont", true)
            }.toString(),
        )
    }

    @ReactMethod
    fun authGetUser(promise: Promise) {
        scope.launch {
            runCatching { platform.authGetUser() }
                .onSuccess { promise.resolve(it) }
                .onFailure { promise.reject("AUTH_ERROR", it.message, it) }
        }
    }

    @ReactMethod
    fun authGetIdToken(forceRefresh: Boolean, promise: Promise) {
        scope.launch {
            runCatching { platform.authGetIdToken(forceRefresh) }
                .onSuccess { promise.resolve(it) }
                .onFailure { promise.reject("AUTH_ERROR", it.message, it) }
        }
    }

    @ReactMethod
    fun fsGetDoc(path: String, promise: Promise) {
        scope.launch {
            runCatching { platform.fsGetDoc(path) }
                .onSuccess { promise.resolve(it) }
                .onFailure { promise.reject("FS_ERROR", it.message, it) }
        }
    }

    @ReactMethod
    fun fsSetDoc(path: String, dataJson: String, merge: Boolean, promise: Promise) {
        scope.launch {
            runCatching { platform.fsSetDoc(path, dataJson, merge) }
                .onSuccess { promise.resolve(it) }
                .onFailure { promise.reject("FS_ERROR", it.message, it) }
        }
    }

    @ReactMethod
    fun fsUpdateDoc(path: String, dataJson: String, promise: Promise) {
        scope.launch {
            runCatching { platform.fsUpdateDoc(path, dataJson) }
                .onSuccess { promise.resolve(it) }
                .onFailure { promise.reject("FS_ERROR", it.message, it) }
        }
    }

    @ReactMethod
    fun fsDeleteDoc(path: String, promise: Promise) {
        scope.launch {
            runCatching { platform.fsDeleteDoc(path) }
                .onSuccess { promise.resolve(it) }
                .onFailure { promise.reject("FS_ERROR", it.message, it) }
        }
    }

    @ReactMethod
    fun fsAtomicUpdate(path: String, opsJson: String, promise: Promise) {
        scope.launch {
            runCatching { platform.fsAtomicUpdate(path, opsJson) }
                .onSuccess { promise.resolve(it) }
                .onFailure { promise.reject("FS_ERROR", it.message, it) }
        }
    }

    @ReactMethod
    fun fsQuery(collectionPath: String, optionsJson: String?, promise: Promise) {
        scope.launch {
            runCatching { platform.fsQuery(collectionPath, optionsJson) }
                .onSuccess { promise.resolve(it) }
                .onFailure { promise.reject("FS_ERROR", it.message, it) }
        }
    }

    @ReactMethod
    fun fsListen(subId: String, path: String, isCollection: Boolean, optionsJson: String?, promise: Promise) {
        scope.launch {
            runCatching {
                platform.fsListen(subId, path, isCollection, optionsJson) { eventJson ->
                    if (reactCtx.hasActiveReactInstance()) {
                        reactCtx
                            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                            .emit("PawPartyFsEvent", eventJson)
                    }
                }
            }
                .onSuccess { promise.resolve(it) }
                .onFailure { promise.reject("FS_ERROR", it.message, it) }
        }
    }

    @ReactMethod
    fun fsUnlisten(subId: String) {
        platform.fsUnlisten(subId)
    }

    @ReactMethod
    fun pushSend(payloadJson: String, promise: Promise) {
        scope.launch {
            runCatching { platform.pushSend(payloadJson) }
                .onSuccess { promise.resolve(it) }
                .onFailure { promise.reject("PUSH_ERROR", it.message, it) }
        }
    }

    @ReactMethod
    fun notifyCreateChannel(optionsJson: String, promise: Promise) {
        runCatching { platform.notifyCreateChannel(optionsJson) }
            .onSuccess { promise.resolve(it) }
            .onFailure { promise.reject("NOTIFY_ERROR", it.message, it) }
    }

    @ReactMethod
    fun notifyPost(optionsJson: String, promise: Promise) {
        runCatching { platform.notifyPost(optionsJson) }
            .onSuccess { promise.resolve(it) }
            .onFailure { promise.reject("NOTIFY_ERROR", it.message, it) }
    }

    @ReactMethod
    fun notifyCancel(id: Int) {
        platform.notifyCancel(id)
    }

    @ReactMethod
    fun notifyMarkSeen(dedupKey: String) {
        platform.notifyMarkSeen(dedupKey)
    }

    @ReactMethod
    fun notifySetUnreadBadge(count: Int, languageCode: String?) {
        platform.notifySetUnreadBadge(count, languageCode)
    }

    @ReactMethod
    fun notifySetBadge(optionsJson: String, promise: Promise) {
        runCatching { platform.notifySetBadge(optionsJson) }
            .onSuccess { promise.resolve(it) }
            .onFailure { promise.reject("NOTIFY_ERROR", it.message, it) }
    }

    @ReactMethod
    fun notifyCanPost(promise: Promise) {
        promise.resolve(platform.notifyCanPost(null))
    }

    @ReactMethod
    fun notifyCanPostForChannel(channelId: String?, promise: Promise) {
        promise.resolve(platform.notifyCanPost(channelId))
    }

    @ReactMethod
    fun kvGet(key: String, promise: Promise) {
        promise.resolve(platform.kvGet(key))
    }

    @ReactMethod
    fun kvSet(key: String, value: String, promise: Promise) {
        promise.resolve(platform.kvSet(key, value))
    }

    @ReactMethod
    fun kvRemove(key: String, promise: Promise) {
        promise.resolve(platform.kvRemove(key))
    }

    @ReactMethod
    fun kvGetAll(prefix: String?, promise: Promise) {
        promise.resolve(platform.kvGetAll(prefix))
    }

    @ReactMethod
    fun stepsReadRecent(days: Int, promise: Promise) {
        scope.launch {
            runCatching { platform.stepsReadRecent(days) }
                .onSuccess { promise.resolve(it) }
                .onFailure { promise.reject("STEPS_ERROR", it.message, it) }
        }
    }

    @ReactMethod
    fun widgetUpdate(payloadJson: String, promise: Promise) {
        promise.resolve(platform.widgetUpdate(payloadJson))
    }

    @ReactMethod
    fun workGetConfig(promise: Promise) {
        promise.resolve(platform.workGetConfig())
    }

    @ReactMethod
    fun workConfigure(optionsJson: String, promise: Promise) {
        runCatching { platform.workConfigure(optionsJson) }
            .onSuccess { promise.resolve(it) }
            .onFailure { promise.reject("WORK_ERROR", it.message, it) }
    }

    @ReactMethod
    fun permGetStatus(promise: Promise) {
        scope.launch {
            runCatching { platform.permGetStatus() }
                .onSuccess { promise.resolve(it) }
                .onFailure { promise.reject("PERM_ERROR", it.message, it) }
        }
    }

    @ReactMethod
    fun permRequestHealthBackground(promise: Promise) {
        promise.resolve(platform.permRequestHealthBackground())
    }

    @ReactMethod
    fun systemOpenSettings(target: String, promise: Promise) {
        promise.resolve(platform.systemOpenSettings(target))
    }

    @ReactMethod
    fun systemShare(title: String, text: String, promise: Promise) {
        promise.resolve(platform.systemShare(title, text))
    }

    @ReactMethod
    fun clipboardSet(text: String, promise: Promise) {
        promise.resolve(platform.clipboardSet(text))
    }

    @ReactMethod
    fun hapticFeedback(style: String, promise: Promise) {
        promise.resolve(platform.hapticFeedback(style))
    }

    @ReactMethod
    fun deviceGetInfo(promise: Promise) {
        promise.resolve(platform.deviceGetInfo())
    }

    @ReactMethod
    fun audioSetVolume(volume: Double, promise: Promise) {
        promise.resolve(platform.audioSetVolume(volume))
    }

    @ReactMethod
    fun platformCall(op: String, argsJson: String?, promise: Promise) {
        scope.launch {
            runCatching { platform.platformCall(op, argsJson, reactApplicationContext.currentActivity) }
                .onSuccess { promise.resolve(it) }
                .onFailure { promise.reject("PLATFORM_RPC_ERROR", it.message, it) }
        }
    }
}
