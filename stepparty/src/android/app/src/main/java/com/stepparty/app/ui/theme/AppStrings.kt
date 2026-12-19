package com.stepparty.app.ui.theme

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Language
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.Locale

enum class AppLanguage(val code: String) {
    EN("en"),
    ZH("zh");

    fun toggled(): AppLanguage = if (this == EN) ZH else EN

    companion object {
        /** Defaults to English; chooses Chinese if the device locale language is Chinese (zh). */
        fun fromDeviceLocale(locale: Locale = Locale.getDefault()): AppLanguage =
            if (locale.language.equals("zh", ignoreCase = true)) ZH else EN

        fun resolve(savedCode: String?, locale: Locale = Locale.getDefault()): AppLanguage =
            when (savedCode?.lowercase()) {
                "en" -> EN
                "zh" -> ZH
                else -> fromDeviceLocale(locale)
            }
    }
}

data class AppStrings(
    val language: AppLanguage,
    // Bottom nav
    val navParty: String,
    val navHistory: String,
    val navSettings: String,
    // Language toggle
    val switchLangShort: String,
    val switchLangDesc: String,
    val languageSettingLabel: String,
    // Setup
    val appTitle: String,
    val setupStep1Subtitle: String,
    val setupStep2Subtitle: String,
    val nicknameLabel: String,
    val nicknamePlaceholder: String,
    val chooseStickerTitle: String,
    val pickPhotoBtn: String,
    val repickPhotoBtn: String,
    val customMsgsSetupTitle: String,
    val msgSlotLabel: (Int) -> String,
    val defaultMsg1: String,
    val defaultMsg2: String,
    val nextToRoomBtn: String,
    val joinOrCreateRoomTitle: String,
    val joinOrCreateRoomDesc: String,
    val roomIdLabel: String,
    val roomIdPlaceholder: String,
    val randomRoomBtn: String,
    val firebaseNotConfiguredWarn: String,
    val backBtn: String,
    val startPartyBtn: String,
    // Play Screen
    val roomTitle: (String) -> String,
    val memberCount: (Int) -> String,
    val thisWeekRange: (String, String) -> String,
    val resetCountdownDays: (Long, Long) -> String,
    val resetCountdownHours: (Long, Long) -> String,
    val resetPrefix: (String) -> String,
    val syncContentDesc: String,
    val authorizeHealthConnectBtn: String,
    val sourceHealthConnectReady: String,
    val sourceHardwareSensor: String,
    val sourceUnavailable: String,
    val loadingRoomData: String,
    val emptyRoomData: String,
    val youSuffix: (String) -> String,
    val stepsCount: (String) -> String,
    // Speech bubbles
    val rankSolo: List<String>,
    val rankFirst: List<String>,
    val rankLast: List<String>,
    val rankSecond: List<String>,
    val rankThird: List<String>,
    val rankMiddle: List<String>,
    // History Screen
    val tabRoomHistory: String,
    val tabMyDailySteps: String,
    val emptyRoomHistory: String,
    val personalDailySubtitle: String,
    val rangeLabels: List<Pair<Int, String>>,
    val noStepData: String,
    val statTotalSteps: String,
    val statDailyAvg: String,
    val statBestDay: String,
    val tapChartHint: String,
    // Profile Screen
    val profileSectionTitle: String,
    val profilePickPhotoBtn: String,
    val profileMsgsTitle: String,
    val profileMsgsSubtitle: String,
    val roomAndStepsTitle: String,
    val authorizeHealthConnectShort: String,
    val saveAllSettingsBtn: String,
    val cloudSyncFooter: (String) -> String,
    // Settings tabs & Gacha / Icons
    val tabSettingsProfile: String,
    val tabSettingsIcons: String,
    val gachaBannerSubtitle: (Int) -> String,
    val gachaTicketsLeft: (Int) -> String,
    val gachaStepProgress: (String, String) -> String,
    val gachaDrawBtn: String,
    val gachaNoTicketsBtn: String,
    val gachaPityLabel: (Int, Int) -> String,
    val gachaPityReady: String,
    val starterIconsTitle: String,
    val seasonIconsTitle: (String, Int, Int) -> String,
    val pastUnlockedTitle: String,
    val lockedSkinHint: String,
    val lockedLabel: String,
    val gachaNewBadge: String,
    val gachaDupDustBadge: String,
    val gachaEquipNowBtn: String,
    val gachaCloseBtn: String,
    val skinEquippedInfo: (String) -> String,
    val rarityCommon: String,
    val rarityRare: String,
    val rarityEpic: String,
    val rarityLegend: String,
    // Square Crop Dialog
    val cropTitle: String,
    val cropSubtitle: String,
    val cropLoadError: String,
    val cancelBtn: String,
    val useAvatarBtn: String,
    // Preset avatar labels
    val presetLabels: Map<String, String>,
    // ViewModel messages
    val welcomeInfo: String,
    val settingsSavedInfo: String,
    val joinFailedPrefix: String,
    val syncFailedPrefix: String,
    val liveConnFailedPrefix: String,
    val connFailedPrefix: String,
    val loadHistoryFailedPrefix: String,
    val loadChartFailedPrefix: String,
    val saveFailedPrefix: String,
)

val EnglishStrings = AppStrings(
    language = AppLanguage.EN,
    navParty = "Party",
    navHistory = "History",
    navSettings = "Settings",
    switchLangShort = "中文",
    switchLangDesc = "Switch language",
    languageSettingLabel = "Language",
    appTitle = "StepParty",
    setupStep1Subtitle = "Step 1/2: Create your cute runner (no login)",
    setupStep2Subtitle = "Step 2/2: Enter a Room ID to join friends",
    nicknameLabel = "Display Name",
    nicknamePlaceholder = "e.g. Alex",
    chooseStickerTitle = "Choose an animated sticker",
    pickPhotoBtn = "Or pick a photo from device (1:1 crop)",
    repickPhotoBtn = "Pick another photo (1:1 crop)",
    customMsgsSetupTitle = "Custom 5 running messages (optional)",
    msgSlotLabel = { i -> "Message $i" },
    defaultMsg1 = "Feeling energized today!",
    defaultMsg2 = "Walking for boba tea 🧋",
    nextToRoomBtn = "Next: Enter Room ID",
    joinOrCreateRoomTitle = "Join or Create a Room",
    joinOrCreateRoomDesc = "Friends with the same Room ID see each other's weekly progress (resets Sun 00:00 TW time).",
    roomIdLabel = "Room ID",
    roomIdPlaceholder = "e.g. FAMILY2026",
    randomRoomBtn = "Generate Random Room ID",
    firebaseNotConfiguredWarn = "⚠️ Firebase not configured (add google-services.json to app/ and rebuild).",
    backBtn = "Back",
    startPartyBtn = "Start StepParty!",
    roomTitle = { id -> "Room $id" },
    memberCount = { n -> if (n == 1) "1 player" else "$n players" },
    thisWeekRange = { s, e -> "Week $s ~ $e (TW time)" },
    resetCountdownDays = { d, h -> "${d}d ${h}h left" },
    resetCountdownHours = { h, m -> "${h}h ${m}m left" },
    resetPrefix = { cd -> "⏰ Resets Sun 00:00 TW · $cd" },
    syncContentDesc = "Sync steps",
    authorizeHealthConnectBtn = "Allow Health Connect to read daily steps",
    sourceHealthConnectReady = "Health Connect connected",
    sourceHardwareSensor = "Using phone step sensor",
    sourceUnavailable = "No step source detected",
    loadingRoomData = "Loading room data...",
    emptyRoomData = "No data yet — tap refresh in the top right",
    youSuffix = { name -> "$name (You)" },
    stepsCount = { formatted -> "$formatted steps" },
    rankSolo = listOf("Let's walk together! 🐾", "Keep it up today!", "Happy strolling ✨"),
    rankFirst = listOf("I'm awesome! ✨", "#1 is mine! 🏆", "Catch me if you can~"),
    rankLast = listOf("Wait for me >_<", "Don't run so fast! 💦", "Still warming up~"),
    rankSecond = listOf("Almost caught #1!", "Go go go! 💪", "Just a bit more~"),
    rankThird = listOf("Holding top 3! ✨", "Keep those steps coming!", "Light on my feet 🐾"),
    rankMiddle = listOf("Steady pace~", "Walking feels great 🐾", "A few more steps today!"),
    tabRoomHistory = "Weekly Ranks",
    tabMyDailySteps = "My Daily Steps",
    emptyRoomHistory = "No completed past weeks yet",
    personalDailySubtitle = "Personal daily step trend (visible only to you)",
    rangeLabels = listOf(
        7 to "1W",
        30 to "1M",
        90 to "3M",
        180 to "6M",
        365 to "1Y",
        730 to "2Y",
    ),
    noStepData = "No step data yet",
    statTotalSteps = "Total Steps",
    statDailyAvg = "Daily Avg",
    statBestDay = "Best Day",
    tapChartHint = "Tap the chart to inspect any day",
    profileSectionTitle = "Avatar & Display Name",
    profilePickPhotoBtn = "Pick custom photo (1:1 crop)",
    profileMsgsTitle = "My 5 Running Messages",
    profileMsgsSubtitle = "Cycles with rank messages in your character's speech bubble",
    roomAndStepsTitle = "Room & Step Settings",
    authorizeHealthConnectShort = "Allow Health Connect step access",
    saveAllSettingsBtn = "Save All Settings",
    cloudSyncFooter = { shortUid -> "Cloud sync: Firebase Firestore (Device ID: $shortUid…)" },
    tabSettingsProfile = "Profile",
    tabSettingsIcons = "Icons & Gacha",
    gachaBannerSubtitle = { steps -> "1 draw per ${steps / 1000}k lifetime steps" },
    gachaTicketsLeft = { n -> if (n == 1) "🎟️ 1 ticket" else "🎟️ $n tickets" },
    gachaStepProgress = { cur, goal -> "$cur / $goal steps to next ticket" },
    gachaDrawBtn = "Draw Gacha (1 Ticket)",
    gachaNoTicketsBtn = "Walk 10k steps for next ticket",
    gachaPityLabel = { dust, max -> "✨ Star Dust $dust/$max (guaranteed NEW at $max)" },
    gachaPityReady = "✨ Pity Ready! Next draw is GUARANTEED NEW!",
    starterIconsTitle = "Starter Icons (Always Unlocked)",
    seasonIconsTitle = { title, got, total -> "$title ($got/$total unlocked)" },
    pastUnlockedTitle = "Past Season Unlocks",
    lockedSkinHint = "Locked — draw in Gacha above to unlock!",
    lockedLabel = "???",
    gachaNewBadge = "✨ NEW!",
    gachaDupDustBadge = "Duplicate · +1 ✨ Star Dust",
    gachaEquipNowBtn = "Equip Now",
    gachaCloseBtn = "Awesome!",
    skinEquippedInfo = { name -> "Equipped: $name" },
    rarityCommon = "Common",
    rarityRare = "Rare",
    rarityEpic = "Epic",
    rarityLegend = "Legend",
    cropTitle = "Crop Avatar (1:1)",
    cropSubtitle = "Pinch to zoom, drag to adjust",
    cropLoadError = "Could not load image",
    cancelBtn = "Cancel",
    useAvatarBtn = "Use Avatar",
    presetLabels = mapOf(
        "shiba" to "Shiba",
        "cat" to "Calico",
        "bunny" to "Bunny",
        "panda" to "Panda",
        "duck" to "Duck",
        "frog" to "Frog",
        "bear" to "Bear",
        "penguin" to "Penguin",
    ),
    welcomeInfo = "Welcome to StepParty!",
    settingsSavedInfo = "Settings saved!",
    joinFailedPrefix = "Join failed: ",
    syncFailedPrefix = "Sync failed: ",
    liveConnFailedPrefix = "Live sync error: ",
    connFailedPrefix = "Connection failed: ",
    loadHistoryFailedPrefix = "Failed to load history: ",
    loadChartFailedPrefix = "Failed to load chart: ",
    saveFailedPrefix = "Save failed: ",
)

val ChineseStrings = AppStrings(
    language = AppLanguage.ZH,
    navParty = "派對",
    navHistory = "紀錄",
    navSettings = "設定",
    switchLangShort = "EN",
    switchLangDesc = "切換語言",
    languageSettingLabel = "語言 / Language",
    appTitle = "StepParty 走路派對",
    setupStep1Subtitle = "步驟 1/2：建立你的可愛角色（免登入）",
    setupStep2Subtitle = "步驟 2/2：輸入房間代碼加入大家",
    nicknameLabel = "暱稱",
    nicknamePlaceholder = "例如：小明",
    chooseStickerTitle = "選擇可愛動態貼圖角色",
    pickPhotoBtn = "或從手機選擇圖片 (1:1 裁切)",
    repickPhotoBtn = "重新選擇相簿圖片 (1:1 裁切)",
    customMsgsSetupTitle = "自訂 5 句跑步對話（選填，之後可改）",
    msgSlotLabel = { i -> "對話 $i" },
    defaultMsg1 = "今天也要元氣滿滿！",
    defaultMsg2 = "散步順便喝杯奶茶🧋",
    nextToRoomBtn = "下一步：輸入房間代碼",
    joinOrCreateRoomTitle = "加入或建立房間",
    joinOrCreateRoomDesc = "同一個房間代碼的朋友會互相看到每週走路進度（每週日 00:00 台灣時間歸零）。",
    roomIdLabel = "房間代碼 Room ID",
    roomIdPlaceholder = "例如：FAMILY2026",
    randomRoomBtn = "隨機產生新房間代碼",
    firebaseNotConfiguredWarn = "⚠️ 此 APK 尚未綁定 Firebase（請將 google-services.json 放入 app/ 後重新編譯）。",
    backBtn = "上一步",
    startPartyBtn = "開始走路派對！",
    roomTitle = { id -> "房間 $id" },
    memberCount = { n -> "$n 人" },
    thisWeekRange = { s, e -> "本週 $s ~ $e (台灣時間)" },
    resetCountdownDays = { d, h -> "${d}天 ${h}小時後歸零" },
    resetCountdownHours = { h, m -> "${h}小時 ${m}分後歸零" },
    resetPrefix = { cd -> "⏰ 週日 00:00 重置 · $cd" },
    syncContentDesc = "同步步數",
    authorizeHealthConnectBtn = "授權 Health Connect 讀取每日步數",
    sourceHealthConnectReady = "Health Connect 已連線",
    sourceHardwareSensor = "使用手機計步感測器",
    sourceUnavailable = "未偵測到計步來源",
    loadingRoomData = "正在讀取房間資料...",
    emptyRoomData = "目前房間還沒有資料，點右上角重新整理",
    youSuffix = { name -> "$name (你)" },
    stepsCount = { formatted -> "$formatted 步" },
    rankSolo = listOf("一起來走路吧🐾", "今天也要加油！", "散步好開心✨"),
    rankFirst = listOf("我真厲害！✨", "第一名就是我🏆", "追得到我嗎～"),
    rankLast = listOf("等等我 >_<", "別跑太快嘛💦", "我還在熱身啦～"),
    rankSecond = listOf("快追上第一名了！", "衝啊衝啊💪", "就差一點點～"),
    rankThird = listOf("穩坐前三名✨", "繼續加油走起來！", "腳步輕快🐾"),
    rankMiddle = listOf("穩步前進中～", "散步好開心🐾", "今天也要多走幾步！"),
    tabRoomHistory = "房間每週排行",
    tabMyDailySteps = "我的每日步數",
    emptyRoomHistory = "尚無過去幾週的房間紀錄",
    personalDailySubtitle = "個人每日步數趨勢（僅限本人檢視）",
    rangeLabels = listOf(
        7 to "1週",
        30 to "1月",
        90 to "3月",
        180 to "6月",
        365 to "1年",
        730 to "2年",
    ),
    noStepData = "尚無步數資料",
    statTotalSteps = "期間總步數",
    statDailyAvg = "日均步數",
    statBestDay = "單日最高",
    tapChartHint = "點擊圖表可查看單日精確步數",
    profileSectionTitle = "角色與暱稱",
    profilePickPhotoBtn = "從相簿選擇自訂圖片 (1:1 裁切)",
    profileMsgsTitle = "我的 5 句跑步對話",
    profileMsgsSubtitle = "會與名次專屬台詞輪流顯示在角色泡泡中",
    roomAndStepsTitle = "房間與計步設定",
    authorizeHealthConnectShort = "授權 Health Connect 讀取步數",
    saveAllSettingsBtn = "儲存所有設定",
    cloudSyncFooter = { shortUid -> "雲端同步：Firebase Firestore (免登入裝置 ID: $shortUid…)" },
    tabSettingsProfile = "基本設定",
    tabSettingsIcons = "頭像與扭蛋",
    gachaBannerSubtitle = { steps -> "每累積走 ${steps / 1000}k 步可抽 1 次扭蛋" },
    gachaTicketsLeft = { n -> "🎟️ 剩餘 $n 張抽獎券" },
    gachaStepProgress = { cur, goal -> "距離下一張券：$cur / $goal 步" },
    gachaDrawBtn = "抽一次扭蛋 (消耗 1 張券)",
    gachaNoTicketsBtn = "再走滿 1 萬步即可獲得抽獎券",
    gachaPityLabel = { dust, max -> "✨ 星星碎片 $dust/$max（集滿 $max 必中未擁有）" },
    gachaPityReady = "✨ 保底啟動！下一抽必中全新角色！",
    starterIconsTitle = "基本角色（永久解鎖）",
    seasonIconsTitle = { title, got, total -> "$title（已解鎖 $got/$total）" },
    pastUnlockedTitle = "往期已解鎖角色",
    lockedSkinHint = "尚未解鎖 — 請透過上方扭蛋獲得！",
    lockedLabel = "???",
    gachaNewBadge = "✨ 新角色！",
    gachaDupDustBadge = "重複角色 · 獲得 +1 ✨ 星星碎片",
    gachaEquipNowBtn = "立即換上",
    gachaCloseBtn = "太棒了！",
    skinEquippedInfo = { name -> "已換上：$name" },
    rarityCommon = "普通",
    rarityRare = "稀有",
    rarityEpic = "史詩",
    rarityLegend = "傳說",
    cropTitle = "裁切頭像 (1:1)",
    cropSubtitle = "雙指縮放、拖曳調整位置",
    cropLoadError = "無法讀取圖片",
    cancelBtn = "取消",
    useAvatarBtn = "使用頭像",
    presetLabels = mapOf(
        "shiba" to "柴犬",
        "cat" to "三花貓",
        "bunny" to "兔兔",
        "panda" to "熊貓",
        "duck" to "小鴨",
        "frog" to "青蛙",
        "bear" to "熊熊",
        "penguin" to "企鵝",
    ),
    welcomeInfo = "歡迎加入 StepParty！",
    settingsSavedInfo = "設定已儲存！",
    joinFailedPrefix = "加入失敗：",
    syncFailedPrefix = "同步失敗：",
    liveConnFailedPrefix = "即時連線失敗：",
    connFailedPrefix = "連線失敗：",
    loadHistoryFailedPrefix = "讀取紀錄失敗：",
    loadChartFailedPrefix = "讀取步數圖表失敗：",
    saveFailedPrefix = "儲存失敗：",
)

fun stringsFor(language: AppLanguage): AppStrings =
    when (language) {
        AppLanguage.EN -> EnglishStrings
        AppLanguage.ZH -> ChineseStrings
    }

val LocalStrings = compositionLocalOf { EnglishStrings }

/** Compact globe icon pill to toggle English <-> Chinese anywhere in the app. */
@Composable
fun LanguageToggleChip(
    onToggle: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val s = LocalStrings.current
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .background(SoftPeachSurface)
            .clickable(onClick = onToggle)
            .padding(horizontal = 8.dp, vertical = 5.dp),
    ) {
        Icon(
            imageVector = Icons.Default.Language,
            contentDescription = s.switchLangDesc,
            tint = CoralPrimary,
            modifier = Modifier.size(16.dp),
        )
        Spacer(Modifier.width(4.dp))
        Text(
            text = s.switchLangShort,
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            color = CoralPrimary,
            maxLines = 1,
            softWrap = false,
        )
    }
}
