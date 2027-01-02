// PawParty Official Website — Live Public Data (Zero PII, Zero Build Step)

const RAW_BASE = 'https://raw.githubusercontent.com/ChihChiu29/games2/main/stepparty';
const RELEASES_API = 'https://api.github.com/repos/ChihChiu29/games2/releases/latest';

// Detect whether we're being served from the local games2 repo root so local edits preview instantly
const IS_LOCAL_REPO =
  (location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1' ||
    location.hostname.startsWith('192.168.') ||
    location.hostname.startsWith('10.')) &&
  location.pathname.includes('/stepparty/web');

const ASSET_BASE = IS_LOCAL_REPO ? '..' : RAW_BASE;

const BANNERS = [
  { key: '2027-01-onsen-shrine', live: true },
  { key: '2027-01-starlight-fluff', live: false },
  { key: '2027-01-deepspace-pals', live: false },
  { key: '2026-12-pusheen-cats', live: false },
  { key: '2026-12-santa-fluffy', live: false },
  { key: '2026-12-corner-pals', live: false },
];

const UI_THEMES = [
  { id: 'glass', swatch: '#f4d9c8', en: 'Frosted Glass', zh: '霧面玻璃', ko: '프로스트 글래스' },
  { id: 'darkglass', swatch: '#142347', en: 'Midnight Glass', zh: '暗夜琉璃', ko: '미드나잇 글래스' },
  { id: 'celestial', swatch: '#2b2060', en: 'Celestial Night', zh: '秘境星空', ko: '별빛 밤하늘' },
  { id: 'relief', swatch: '#e7dcd0', en: 'Carved Relief', zh: '溫潤浮雕', ko: '양각 부조' },
  { id: 'sketch', swatch: '#fff2cc', en: 'Scrapbook', zh: '手帳風', ko: '스크랩북' },
  { id: 'classic', swatch: '#ffdfc0', en: 'Classic Cozy', zh: '經典暖色', ko: '클래식 코지' },
  { id: 'ukiyoe', swatch: '#355c7d', en: 'Ukiyo-e', zh: '浮世繪', ko: '우키요에' },
];

const I18N = {
  en: {
    brandSub: 'Walk Together',
    navHow: 'How It Works',
    navBanners: 'Pet Banners',
    navThemes: 'Themes',
    navDownload: 'Download',
    heroBadgeLoading: 'Live Season · Loading…',
    heroTitle: 'Every Step Feeds a Cozy Party',
    heroDesc:
      'Turn everyday walks into a joyful weekly race with friends. Collect animated 2-frame pets, raise them to 5♥ for hand-illustrated postcards, and send cheers & snacks — 100% free with zero ads.',
    ctaDownload: 'Download for Android',
    ctaExplorePets: 'Explore Live Banner',
    metaFree: '100% Free',
    metaNoAds: 'No Ads',
    metaPrivacy: 'Privacy First',
    metaNoLogin: 'No Account Needed',
    demoBadge: 'LIVE PREVIEW',
    demoCaption: 'Sample Party Track (Not real players)',
    demoCheer: 'Cheer!',
    demoSnack: 'Snack',
    demoHint: 'Tap Cheer or Snack to see your pets react!',
    demoReset: 'Weekly reset · Sun 00:00',
    howEyebrow: 'SIMPLE & COZY LOOP',
    howTitle: 'How PawParty Works',
    howSub:
      'No complicated fitness dashboards — just walk, cheer your friends, and watch your pet crew grow.',
    step1Title: 'Walk Naturally',
    step1Desc:
      'Syncs seamlessly with Android Health Connect and your phone’s built-in step sensor. Your steps stay private on your account.',
    step2Title: 'Party & Park Mode',
    step2Desc:
      'Join a private room with friends via a 6-letter code. Race on weekly tracks, hang out in Park Mode, send daily cheers, snacks, and photo postcards.',
    step3Title: 'Collect & Awaken Pets',
    step3Desc:
      'Every 10,000 steps earns a gacha pull with a guaranteed Rare+ every 3 pulls. Duplicate pulls awaken stars (★1→★5 MAX), and 5♥ affection unlocks custom postcards!',
    bannerEyebrow: 'LIVE SEASONAL COLLECTION',
    bannerSectionTitle: 'Monthly Pet Banners & Postcards',
    bannerSectionSub:
      'Up to 3 featured pets are revealed per season — the rest stay as mystery silhouettes to discover in-game. Tap revealed pets for their 5♥ souvenir postcard!',
    filterAll: 'All',
    rarityLegend: 'Legend',
    rarityEpic: 'Epic',
    rarityRare: 'Rare',
    rarityCommon: 'Common',
    postcardHint: 'Tap for 5♥ postcard 💌',
    mysteryName: '???',
    mysteryHint: 'Discover in-game 🔒',
    statusLive: 'CURRENT SEASON',
    statusArchive: 'PAST / FEATURED',
    bannerRules: '{steps} steps / pull · Guaranteed Rare+ every {pity} pulls',
    themesEyebrow: 'MAKE IT YOURS',
    themesTitle: '7 Handcrafted Visual Themes',
    themesSub:
      'Tap any theme below to try its mood right here on the website — every theme is included free inside the app.',
    featParkTitle: 'Interactive Park Mode',
    featParkDesc:
      'Let your unlocked pets roam freely, drop snacks on the grass, and pet them for bonus affection hearts.',
    featPostcardTitle: '5♥ Souvenir Postcards',
    featPostcardDesc:
      'Bond with any pet to 5 hearts to unlock its exclusive full-art postcard, then send photo postcards to friends.',
    featAwakenTitle: 'Star Awakening (★1→★5)',
    featAwakenDesc:
      'Duplicate pulls never feel wasted — they awaken your pet’s star rank, boost daily affection limits, and grant bonus snacks.',
    featHistoryTitle: '2-Year Private Step History',
    featHistoryDesc:
      'Review your personal daily, weekly, and yearly step trends — protected by strict self-only privacy rules.',
    featSocialTitle: 'Cozy Group Bulletin',
    featSocialDesc:
      'Share walk photos, react with emojis, reply to threads, and get instant push pings when friends cheer you on.',
    featOtaTitle: 'Instant OTA Content Drops',
    featOtaDesc:
      'New pets, themes, and seasonal polish arrive right inside the app without constantly reinstalling APKs.',
    dlEyebrow: 'ANDROID FREE DOWNLOAD',
    dlTitle: 'Ready to Join the Party?',
    dlDesc:
      'Install the latest PawParty Android APK. Future seasonal banners, new themes, and improvements update automatically over-the-air.',
    dlShellLabel: 'Android APK',
    dlOtaLabel: 'Live Content OTA',
    dlPriceLabel: 'Price',
    dlFreeVal: '$0 · No Ads',
    dlBtn: 'Download Latest APK',
    dlAllReleases: 'View All Releases',
    dlNote:
      'Requires Android 8.0+ · Optional Health Connect permission for step syncing · Zero trackers or personal data collection.',
    footerNote: 'Built with love for daily walkers · Zero ads · Zero personal data shown on this site.',
    modalSub: '5♥ Affection Souvenir Postcard',
    cheerFeedback: '👏 Sent a cheer! Pets picked up the pace!',
    snackFeedback: '🍡 Dropped a warm snack! +1♥ affection boost!',
  },
  zh: {
    brandSub: '一起散步吧',
    navHow: '玩法介紹',
    navBanners: '寵物卡池',
    navThemes: '主題風格',
    navDownload: '免費下載',
    heroBadgeLoading: '當季卡池 · 載入中…',
    heroTitle: '每一步，都是最療癒的派對',
    heroDesc:
      '把每天的步數變成和好友一起玩的可愛競走派對！收集動態雙幀寵物、培養滿 5♥ 解鎖手繪明信片，還能互送加油與點心——完全免費、零廣告。',
    ctaDownload: '下載 Android 版',
    ctaExplorePets: '查看當季卡池',
    metaFree: '完全免費',
    metaNoAds: '零廣告',
    metaPrivacy: '重視隱私',
    metaNoLogin: '免註冊帳號',
    demoBadge: '互動預覽',
    demoCaption: '範例賽道（非真實玩家資料）',
    demoCheer: '加油！',
    demoSnack: '餵點心',
    demoHint: '點點看「加油」或「餵點心」，看看寵物們的反應！',
    demoReset: '每週日 00:00 重置賽季',
    howEyebrow: '輕鬆無壓的散步循環',
    howTitle: 'PawParty 怎麼玩？',
    howSub: '沒有冷冰冰的運動報表——只要自然散步、幫朋友加油，看著你的寵物小隊越來越大。',
    step1Title: '自然記錄步數',
    step1Desc: '自動串接 Android Health Connect 與手機內建計步器，個人步數紀錄完全私密保存。',
    step2Title: '好友派對 & 公園模式',
    step2Desc: '輸入 6 碼房號加入私密好友房間。每週輕鬆競走、在公園模式放風互動，互送加油、點心與照片明信片。',
    step3Title: '抽寵 & 星級覺醒',
    step3Desc: '每走 10,000 步就能抽一次寵，每 3 抽保底稀有以上！重複抽到會提升星級覺醒（★1→★5 MAX），滿 5♥ 解鎖專屬紀念明信片。',
    bannerEyebrow: '季節限定圖鑑',
    bannerSectionTitle: '當季寵物卡池與 5♥ 明信片',
    bannerSectionSub: '每季公開 3 隻主打寵物，其餘保留神秘輪廓等你進遊戲親自抽卡揭曉！點擊已公開寵物可預覽 5♥ 紀念明信片。',
    filterAll: '全部',
    rarityLegend: '傳說',
    rarityEpic: '史詩',
    rarityRare: '稀有',
    rarityCommon: '普通',
    postcardHint: '點擊看 5♥ 明信片 💌',
    mysteryName: '？？？',
    mysteryHint: '進遊戲抽卡解鎖 🔒',
    statusLive: '當季開放中',
    statusArchive: '精選 / 歷史卡池',
    bannerRules: '每 {steps} 步抽 1 次 · 每 {pity} 抽保底稀有以上',
    themesEyebrow: '隨心切換心情',
    themesTitle: '7 款原創手作介面主題',
    themesSub: '點擊下方任意主題，立刻在網頁體驗它的配色氛圍——App 內 7 款主題全部免費開放！',
    featParkTitle: '療癒公園模式',
    featParkDesc: '讓已解鎖的寵物在草地上自由漫步、擺放美味點心、摸摸牠們累積好感愛心。',
    featPostcardTitle: '5♥ 紀念明信片',
    featPostcardDesc: '和寵物培養到 5 顆心即可收藏專屬全彩手繪明信片，也能寄送照片明信片給好友。',
    featAwakenTitle: '星級覺醒（★1→★5）',
    featAwakenDesc: '抽到重複寵物絕不浪費——自動提升星級、增加每日摸摸上限並贈送額外點心。',
    featHistoryTitle: '2 年私密步數紀錄',
    featHistoryDesc: '隨時回顧自己的日、週、年步數曲線，由資料庫規則嚴格保護僅限本人可見。',
    featSocialTitle: '溫馨好友塗鴉牆',
    featSocialDesc: '分享散步照片、Emoji 互動與留言回覆，好友幫你加油時立刻收到推播提醒。',
    featOtaTitle: '即時 OTA 內容更新',
    featOtaDesc: '新寵物、新主題與體驗優化會直接在 App 內完成更新，不必反覆下載安裝檔。',
    dlEyebrow: 'ANDROID 免費下載',
    dlTitle: '準備好一起散步了嗎？',
    dlDesc: '安裝最新版 PawParty Android APK，後續季節卡池、新主題與功能更新都會透過 OTA 自動送達。',
    dlShellLabel: 'Android APK',
    dlOtaLabel: '即時內容版本',
    dlPriceLabel: '價格',
    dlFreeVal: '免費 · 零廣告',
    dlBtn: '下載最新 APK',
    dlAllReleases: '查看所有版本',
    dlNote: '支援 Android 8.0 以上 · 可選 Health Connect 計步權限 · 零廣告追蹤、本網站不展示任何個人資料。',
    footerNote: '獻給每天散步的你 · 零廣告 · 本網站不包含任何玩家個人資料。',
    modalSub: '5♥ 好感度紀念明信片',
    cheerFeedback: '👏 送出加油！寵物們跑得更起勁了！',
    snackFeedback: '🍡 放下熱呼呼的點心！好感度 +1♥！',
  },
  ko: {
    brandSub: '함께 걸어요',
    navHow: '게임 방법',
    navBanners: '펫 배너',
    navThemes: '테마',
    navDownload: '다운로드',
    heroBadgeLoading: '라이브 시즌 · 불러오는 중…',
    heroTitle: '매일의 걸음이 포근한 파티로',
    heroDesc:
      '일상의 걸음을 친구들과 함께하는 즐거운 주간 레이스로 바꿔보세요. 움직이는 2프레임 펫을 모으고, 5♥ 일러스트 엽서를 해금하고, 응원과 간식을 나눠보세요 — 완전 무료, 광고 없음.',
    ctaDownload: 'Android 다운로드',
    ctaExplorePets: '현재 배너 보기',
    metaFree: '완전 무료',
    metaNoAds: '광고 없음',
    metaPrivacy: '프라이버시 우선',
    metaNoLogin: '회원가입 불필요',
    demoBadge: '라이브 미리보기',
    demoCaption: '샘플 파티 트랙 (실제 유저 데이터 아님)',
    demoCheer: '응원!',
    demoSnack: '간식',
    demoHint: '응원이나 간식을 눌러 펫들의 반응을 확인해보세요!',
    demoReset: '매주 일요일 00:00 초기화',
    howEyebrow: '간단하고 포근한 루프',
    howTitle: 'PawParty 플레이 방법',
    howSub: '복잡한 운동 그래프 없이, 자연스럽게 걷고 친구를 응원하며 펫 친구들을 늘려보세요.',
    step1Title: '자연스러운 걸음 기록',
    step1Desc: 'Android Health Connect와 스마트폰 만보기를 자동 연동합니다. 개인 걸음 기록은 안전하게 보호됩니다.',
    step2Title: '파티 & 공원 모드',
    step2Desc: '6자리 코드로 친구 방에 참여하세요. 주간 레이스, 공원 모드 힐링, 응원·간식·사진 엽서를 주고받을 수 있어요.',
    step3Title: '펫 수집 & 별 각성',
    step3Desc: '10,000보마다 1회 뽑기, 3회마다 레어 이상 확정! 중복 펫은 별 각성(★1→★5 MAX)되며, 5♥ 달성 시 기념 엽서를 드립니다.',
    bannerEyebrow: '시즌 컬렉션',
    bannerSectionTitle: '이달의 펫 배너 & 5♥ 엽서',
    bannerSectionSub: '시즌별 대표 펫 3종만 공개되며, 나머지는 게임에서 직접 뽑아 확인하는 실루엣으로 숨겨져 있어요. 공개된 펫을 눌러 5♥ 엽서를 미리 보세요!',
    filterAll: '전체',
    rarityLegend: '전설',
    rarityEpic: '에픽',
    rarityRare: '레어',
    rarityCommon: '일반',
    postcardHint: '5♥ 엽서 보기 💌',
    mysteryName: '???',
    mysteryHint: '게임에서 뽑아 공개 🔒',
    statusLive: '진행 중 시즌',
    statusArchive: '추천 / 지난 배너',
    bannerRules: '{steps}보당 1회 뽑기 · {pity}회마다 레어+ 확정',
    themesEyebrow: '내 취향대로',
    themesTitle: '7가지 핸드크래프트 테마',
    themesSub: '아래 테마를 눌러 웹사이트 분위기를 바로 바꿔보세요 — 앱 안에서 모두 무료로 제공됩니다.',
    featParkTitle: '인터랙티브 공원 모드',
    featParkDesc: '수집한 펫들이 잔디 위를 자유롭게 뛰어놀고, 간식을 주며 애정 하트를 쌓을 수 있어요.',
    featPostcardTitle: '5♥ 기념 엽서',
    featPostcardDesc: '펫과 5하트를 달성하면 전용 일러스트 엽서를 소장하고 친구에게 사진 엽서도 보낼 수 있어요.',
    featAwakenTitle: '별 각성 (★1→★5)',
    featAwakenDesc: '중복 뽑기도 가치 있게! 펫의 별 등급을 올리고 일일 쓰다듬기 한도와 보너스 간식을 얻으세요.',
    featHistoryTitle: '2년 개인 걸음 기록',
    featHistoryDesc: '일간·주간·연간 걸음 통계를 확인하세요. 본인만 조회할 수 있도록 엄격하게 보호됩니다.',
    featSocialTitle: '포근한 그룹 게시판',
    featSocialDesc: '산책 사진을 공유하고 이모지 반응과 댓글을 남기세요. 친구가 응원하면 즉시 알림이 옵니다.',
    featOtaTitle: '즉시 OTA 콘텐츠 업데이트',
    featOtaDesc: '새 펫과 테마가 앱 재설치 없이 자동으로 도착합니다.',
    dlEyebrow: 'ANDROID 무료 다운로드',
    dlTitle: '파티에 합류할 준비가 되셨나요?',
    dlDesc: '최신 PawParty Android APK를 설치하세요. 향후 시즌 배너와 테마는 OTA로 자동 적용됩니다.',
    dlShellLabel: 'Android APK',
    dlOtaLabel: '라이브 OTA 버전',
    dlPriceLabel: '가격',
    dlFreeVal: '무료 · 광고 없음',
    dlBtn: '최신 APK 다운로드',
    dlAllReleases: '모든 릴리즈 보기',
    dlNote: 'Android 8.0 이상 지원 · Health Connect 선택 연동 · 광고 추적 및 개인정보 노출 없음.',
    footerNote: '매일 걷는 모두를 위해 · 광고 없음 · 이 사이트에는 개인정보가 표시되지 않습니다.',
    modalSub: '5♥ 애정 기념 엽서',
    cheerFeedback: '👏 응원을 보냈어요! 펫들이 신나게 달립니다!',
    snackFeedback: '🍡 따뜻한 간식을 놓았어요! 애정도 +1♥!',
  },
};

// State
let currentLang = detectLang();
let activeBannerKey = BANNERS[0].key;
let activeRarity = 'all';
const seasonCache = new Map();
let spriteFrame = 0;

// Sample demo lanes (fictional mascots — zero PII)
const demoRunners = [
  {
    name: { en: 'Snow Dragon', zh: '雪見湯龍', ko: '설경 온천용' },
    steps: 48200,
    pct: 82,
    f1: `${ASSET_BASE}/banners/2027-01-onsen-shrine/sprites/ic_char_onsen_snow_dragon_1.png`,
    f2: `${ASSET_BASE}/banners/2027-01-onsen-shrine/sprites/ic_char_onsen_snow_dragon_2.png`,
    bubbles: {
      en: ['Warm springs ahead! ♨️', 'Feeling unstoppable! ✨', 'Let’s hit 50k! 🐾'],
      zh: ['前面就是溫泉啦！♨️', '今天狀態超好！✨', '目標 5 萬步！🐾'],
      ko: ['온천이 코앞이에요! ♨️', '오늘 컨디션 최고! ✨', '5만 보 가자! 🐾'],
    },
  },
  {
    name: { en: 'Shrine Kitsune', zh: '巫女白狐', ko: '무녀 백여우' },
    steps: 39600,
    pct: 68,
    f1: `${ASSET_BASE}/banners/2027-01-onsen-shrine/sprites/ic_char_onsen_kitsune_miko_1.png`,
    f2: `${ASSET_BASE}/banners/2027-01-onsen-shrine/sprites/ic_char_onsen_kitsune_miko_2.png`,
    bubbles: {
      en: ['Catching up! 🦊', 'Nice evening walk 🌙', 'Thanks for the snack! 🍡'],
      zh: ['快追上囉！🦊', '傍晚散步好舒服 🌙', '謝謝點心！🍡'],
      ko: ['거의 다 따라잡았어! 🦊', '저녁 산책 최고 🌙', '간식 고마워요! 🍡'],
    },
  },
  {
    name: { en: 'Yuzu Capybara', zh: '柚子水豚', ko: '유자 카피바라' },
    steps: 31400,
    pct: 54,
    f1: `${ASSET_BASE}/banners/2027-01-onsen-shrine/sprites/ic_char_onsen_yuzu_capy_1.png`,
    f2: `${ASSET_BASE}/banners/2027-01-onsen-shrine/sprites/ic_char_onsen_yuzu_capy_2.png`,
    bubbles: {
      en: ['Chill pace today 🍊', 'Vibing with friends 💛', 'Wait for me~ 🐾'],
      zh: ['今天悠閒散步 🍊', '大家一起走真開心 💛', '等等我呀～🐾'],
      ko: ['오늘은 여유롭게 🍊', '함께 걸어 행복해 💛', '기다려줘요~ 🐾'],
    },
  },
];

function detectLang() {
  const saved = localStorage.getItem('pawparty_web_lang');
  if (saved && I18N[saved]) return saved;
  const nav = (navigator.language || 'en').toLowerCase();
  if (nav.startsWith('zh')) return 'zh';
  if (nav.startsWith('ko')) return 'ko';
  return 'en';
}

function t(key) {
  return (I18N[currentLang] && I18N[currentLang][key]) || I18N.en[key] || key;
}

function pickLocal(obj, fieldBase) {
  if (currentLang === 'zh') return obj[`${fieldBase}Zh`] || obj[`${fieldBase}En`] || obj.id || '';
  if (currentLang === 'ko') return obj[`${fieldBase}Ko`] || obj[`${fieldBase}En`] || obj.id || '';
  return obj[`${fieldBase}En`] || obj[`${fieldBase}Zh`] || obj.id || '';
}

function localizeAssetUrl(url) {
  if (!url) return '';
  if (IS_LOCAL_REPO && url.startsWith(RAW_BASE)) {
    return url.replace(RAW_BASE, '..');
  }
  return url;
}

function rarityLabel(rarity) {
  if (rarity === 'legend') return `★★★ ${t('rarityLegend')}`;
  if (rarity === 'epic') return `★★ ${t('rarityEpic')}`;
  if (rarity === 'rare') return `★ ${t('rarityRare')}`;
  return t('rarityCommon');
}

function applyTranslations() {
  document.documentElement.lang = currentLang === 'zh' ? 'zh-Hant' : currentLang;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });
  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lang === currentLang);
  });
  renderThemePicker();
  renderDemoLanes();
  renderBannerTabs();
  renderHeroLiveBadge();
  renderActiveBanner();
  renderDownloadParade();
}

function renderHeroLiveBadge() {
  const heroBadge = document.getElementById('hero-live-badge');
  if (!heroBadge) return;
  const liveMeta = BANNERS.find((b) => b.live);
  const liveSeason = liveMeta ? seasonCache.get(liveMeta.key) : null;
  if (!liveSeason) return;
  const localizedTitle = pickLocal(liveSeason, 'title');
  heroBadge.textContent = `${liveSeason.themeIcon || '✨'} ${t('statusLive')} · ${localizedTitle}`;
}

/* ---------- Theme Switcher ---------- */
function applyTheme(themeId) {
  document.documentElement.setAttribute('data-theme', themeId);
  localStorage.setItem('pawparty_web_theme', themeId);
  renderThemePicker();
}

function renderThemePicker() {
  const container = document.getElementById('theme-picker');
  if (!container) return;
  const active = document.documentElement.getAttribute('data-theme') || 'glass';
  container.innerHTML = '';
  UI_THEMES.forEach((th) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `theme-chip${active === th.id ? ' active' : ''}`;
    btn.innerHTML = `<span class="theme-swatch" style="background:${th.swatch}"></span><span>${th[currentLang] || th.en}</span>`;
    btn.addEventListener('click', () => applyTheme(th.id));
    container.appendChild(btn);
  });
}

/* ---------- Interactive Hero Demo Track ---------- */
let bubbleTick = 0;

function renderDemoLanes(burstEmoji = '') {
  const wrap = document.getElementById('demo-race-lanes');
  if (!wrap) return;
  wrap.innerHTML = '';
  demoRunners.forEach((r, idx) => {
    const bubbles = r.bubbles[currentLang] || r.bubbles.en;
    const bubbleText = bubbles[(bubbleTick + idx) % bubbles.length];
    const lane = document.createElement('div');
    lane.className = 'race-lane';
    lane.innerHTML = `
      <div class="lane-top">
        <span class="lane-rank">
          <span class="rank-pill ${idx === 0 ? 'rank-1' : ''}">#${idx + 1}</span>
          <span>${r.name[currentLang] || r.name.en}</span>
        </span>
        <span class="lane-steps">${r.steps.toLocaleString()}</span>
      </div>
      <div class="lane-track">
        <div class="lane-fill" style="width:${r.pct}%"></div>
        <div class="lane-runner" style="left:${Math.max(12, Math.min(88, r.pct))}%">
          <span class="lane-bubble">${bubbleText}</span>
          <img class="lane-sprite anim-sprite" data-f1="${r.f1}" data-f2="${r.f2}" src="${spriteFrame === 0 ? r.f1 : r.f2}" alt="${r.name.en}" />
        </div>
        ${burstEmoji ? `<span class="lane-burst">${burstEmoji}</span>` : ''}
      </div>
    `;
    wrap.appendChild(lane);
  });
}

function triggerDemoAction(type) {
  const toast = document.getElementById('demo-toast');
  demoRunners.forEach((r, idx) => {
    const gain = type === 'cheer' ? 420 + idx * 180 : 260 + idx * 140;
    r.steps += gain;
    r.pct = Math.min(88, r.pct + 2.5);
    if (r.pct >= 88 && idx === 0) {
      // Gently loop so visitors can click as many times as they like
      demoRunners.forEach((x, j) => {
        x.pct = 74 - j * 13;
      });
    }
  });
  bubbleTick += 1;
  renderDemoLanes(type === 'cheer' ? '👏✨' : '🍡♥');
  if (toast) toast.textContent = type === 'cheer' ? t('cheerFeedback') : t('snackFeedback');
}

/* ---------- Live Seasonal Banners ---------- */
async function fetchSeason(key) {
  if (seasonCache.has(key)) return seasonCache.get(key);
  const url = `${ASSET_BASE}/banners/${key}/season.json`;
  const resp = await fetch(url, { cache: 'no-cache' });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const data = await resp.json();
  seasonCache.set(key, data);
  return data;
}

function renderBannerTabs() {
  const wrap = document.getElementById('banner-tabs');
  if (!wrap) return;
  wrap.innerHTML = '';
  BANNERS.forEach((b) => {
    const cached = seasonCache.get(b.key);
    const label = cached ? `${cached.themeIcon || '✨'} ${pickLocal(cached, 'title')}` : b.key;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    btn.className = `banner-tab${b.key === activeBannerKey ? ' active' : ''}`;
    btn.innerHTML = `<span>${label}</span>${b.live ? `<span class="tab-live-tag">LIVE</span>` : ''}`;
    btn.addEventListener('click', () => {
      activeBannerKey = b.key;
      activeRarity = 'all';
      updateFilterPills();
      renderBannerTabs();
      loadAndRenderBanner(b.key);
    });
    wrap.appendChild(btn);
  });
}

function updateFilterPills() {
  document.querySelectorAll('#rarity-filters .filter-pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.rarity === activeRarity);
  });
}

async function loadAndRenderBanner(key) {
  const grid = document.getElementById('pet-grid');
  if (grid && !seasonCache.has(key)) {
    grid.innerHTML = `<p style="color:var(--muted);font-weight:700;">Loading…</p>`;
  }
  try {
    await fetchSeason(key);
    renderBannerTabs();
    renderActiveBanner();
  } catch (err) {
    if (grid) {
      grid.innerHTML = `<p style="color:var(--muted);">Could not load banner (${err.message}).</p>`;
    }
  }
}

function renderActiveBanner() {
  const season = seasonCache.get(activeBannerKey);
  if (!season) return;
  const meta = BANNERS.find((b) => b.key === activeBannerKey);

  const iconEl = document.getElementById('banner-theme-icon');
  const titleEl = document.getElementById('banner-title');
  const statusEl = document.getElementById('banner-status-pill');
  const rulesEl = document.getElementById('banner-rules');

  const localizedTitle = pickLocal(season, 'title');
  if (iconEl) iconEl.textContent = season.themeIcon || '✨';
  if (titleEl) titleEl.textContent = localizedTitle;
  if (statusEl) statusEl.textContent = meta && meta.live ? t('statusLive') : t('statusArchive');
  if (rulesEl) {
    rulesEl.textContent = t('bannerRules')
      .replace('{steps}', (season.stepsPerDraw || 10000).toLocaleString())
      .replace('{pity}', String(season.pityThreshold || 3));
  }
  renderHeroLiveBadge();

  const allSkins = Array.isArray(season.skins) ? season.skins : [];
  const totalWeight = allSkins.reduce((acc, s) => acc + (Number(s.weight) || 1), 0) || 1;
  const filtered =
    activeRarity === 'all' ? allSkins : allSkins.filter((s) => s.rarity === activeRarity);

  const allBtn = document.querySelector('#rarity-filters .filter-pill[data-rarity="all"]');
  if (allBtn) allBtn.textContent = `${t('filterAll')} (${allSkins.length})`;

  const grid = document.getElementById('pet-grid');
  if (!grid) return;
  grid.innerHTML = '';

  // Sort legend -> epic -> rare -> common for visual punch
  const order = { legend: 0, epic: 1, rare: 2, common: 3 };
  const allSorted = [...allSkins].sort((a, b) => (order[a.rarity] ?? 9) - (order[b.rarity] ?? 9));

  // Reveal up to 3 featured pets per banner (1 legend, 1 epic, 1 rare; fill from top if needed)
  const MAX_REVEALED = 3;
  const revealedIds = new Set();
  for (const tier of ['legend', 'epic', 'rare']) {
    const pick = allSorted.find((s) => s.rarity === tier && !revealedIds.has(s.id));
    if (pick && revealedIds.size < MAX_REVEALED) revealedIds.add(pick.id);
  }
  for (const s of allSorted) {
    if (revealedIds.size >= MAX_REVEALED) break;
    revealedIds.add(s.id);
  }

  const sorted = [...filtered].sort((a, b) => {
    const ra = revealedIds.has(a.id) ? 0 : 1;
    const rb = revealedIds.has(b.id) ? 0 : 1;
    if (ra !== rb) return ra - rb;
    return (order[a.rarity] ?? 9) - (order[b.rarity] ?? 9);
  });

  sorted.forEach((skin) => {
    const f1 = localizeAssetUrl(skin.frame1Url);
    const f2 = localizeAssetUrl(skin.frame2Url || skin.frame1Url);
    const pc = localizeAssetUrl(skin.souvenirPostcardUrl);
    const pct = (((Number(skin.weight) || 1) / totalWeight) * 100).toFixed(1);
    const isRevealed = revealedIds.has(skin.id);

    if (isRevealed) {
      const petName = pickLocal(skin, 'name');
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `pet-card rarity-${skin.rarity || 'common'}`;
      card.innerHTML = `
        <div class="pet-sprite-stage">
          <img class="pet-sprite-img anim-sprite" loading="lazy" data-f1="${f1}" data-f2="${f2}" src="${spriteFrame === 0 ? f1 : f2}" alt="${petName}" />
        </div>
        <span class="rarity-badge badge-${skin.rarity || 'common'}">${rarityLabel(skin.rarity)}</span>
        <div class="pet-name">${petName}</div>
        <div class="pet-sub">${pct}%</div>
        ${pc ? `<div class="pet-postcard-hint">${t('postcardHint')}</div>` : ''}
      `;
      card.addEventListener('click', () => openPostcardModal(skin, f1, pc));
      grid.appendChild(card);
    } else {
      const card = document.createElement('div');
      card.className = `pet-card is-silhouette rarity-${skin.rarity || 'common'}`;
      card.innerHTML = `
        <div class="pet-sprite-stage">
          <img class="pet-sprite-img silhouette-img" loading="lazy" draggable="false" src="${f1}" alt="${t('mysteryName')}" />
          <span class="silhouette-q" aria-hidden="true">?</span>
        </div>
        <span class="rarity-badge badge-${skin.rarity || 'common'}">${rarityLabel(skin.rarity)}</span>
        <div class="pet-name mystery-name">${t('mysteryName')}</div>
        <div class="pet-sub">${pct}%</div>
        <div class="pet-mystery-hint">${t('mysteryHint')}</div>
      `;
      grid.appendChild(card);
    }
  });
}

/* ---------- Download Parade ---------- */
function renderDownloadParade() {
  const wrap = document.getElementById('download-parade');
  if (!wrap) return;
  const items = [
    {
      name: { en: 'Snow Crane', zh: '雪鶴仙子', ko: '눈두루미 선녀' },
      f1: `${ASSET_BASE}/banners/2027-01-onsen-shrine/sprites/ic_char_onsen_snow_crane_1.png`,
      f2: `${ASSET_BASE}/banners/2027-01-onsen-shrine/sprites/ic_char_onsen_snow_crane_2.png`,
    },
    {
      name: { en: 'Astral Fawn', zh: '逐光星辰鹿', ko: '별빛 은하사슴' },
      f1: `${ASSET_BASE}/banners/2027-01-starlight-fluff/sprites/ic_char_sf_dawn_stag_1.png`,
      f2: `${ASSET_BASE}/banners/2027-01-starlight-fluff/sprites/ic_char_sf_dawn_stag_2.png`,
    },
    {
      name: { en: 'Lumina Fin', zh: '深海流光鯉', ko: '심해 빛잉어' },
      f1: `${ASSET_BASE}/banners/2027-01-starlight-fluff/sprites/ic_char_sf_tide_koi_1.png`,
      f2: `${ASSET_BASE}/banners/2027-01-starlight-fluff/sprites/ic_char_sf_tide_koi_2.png`,
    },
    {
      name: { en: 'Unicorn Cat', zh: '獨角獸貓', ko: '유니콘 고양이' },
      f1: `${ASSET_BASE}/banners/2026-12-pusheen-cats/sprites/ic_char_push_unicorn_1.png`,
      f2: `${ASSET_BASE}/banners/2026-12-pusheen-cats/sprites/ic_char_push_unicorn_2.png`,
    },
  ];
  wrap.innerHTML = '';
  items.forEach((it) => {
    const tile = document.createElement('div');
    tile.className = 'parade-tile';
    tile.innerHTML = `
      <img class="anim-sprite" loading="lazy" data-f1="${it.f1}" data-f2="${it.f2}" src="${spriteFrame === 0 ? it.f1 : it.f2}" alt="${it.name.en}" />
      <span>${it.name[currentLang] || it.name.en}</span>
    `;
    wrap.appendChild(tile);
  });
}

/* ---------- Postcard Modal ---------- */
function openPostcardModal(skin, spriteUrl, postcardUrl) {
  const modal = document.getElementById('postcard-modal');
  const img = document.getElementById('modal-postcard-img');
  const sp = document.getElementById('modal-pet-sprite');
  const rar = document.getElementById('modal-pet-rarity');
  const name = document.getElementById('modal-pet-name');
  const sub = document.getElementById('modal-pet-sub');
  if (!modal || !img || !sp || !rar || !name || !sub) return;

  img.src = postcardUrl || spriteUrl;
  img.alt = pickLocal(skin, 'name');
  sp.src = spriteUrl;
  sp.alt = pickLocal(skin, 'name');
  rar.className = `rarity-badge badge-${skin.rarity || 'common'}`;
  rar.textContent = rarityLabel(skin.rarity);
  name.textContent = pickLocal(skin, 'name');
  sub.textContent = t('modalSub');

  modal.hidden = false;
}

function closePostcardModal() {
  const modal = document.getElementById('postcard-modal');
  if (modal) modal.hidden = true;
}

/* ---------- Live Version Metadata (APK + OTA) ---------- */
async function loadLiveVersions() {
  const apkEl = document.getElementById('dl-apk-version');
  const otaEl = document.getElementById('dl-ota-version');
  const heroChip = document.getElementById('hero-version-chip');
  const dlLink = document.getElementById('dl-primary-link');
  const heroDl = document.getElementById('hero-download-btn');

  let apkVer = '';
  let otaVer = '';

  try {
    const manifestResp = await fetch(`${ASSET_BASE}/ota/v4/manifest.json`, { cache: 'no-cache' });
    if (manifestResp.ok) {
      const m = await manifestResp.json();
      if (m.bundleVersion) {
        otaVer = `v${m.bundleVersion}`;
        if (otaEl) otaEl.textContent = otaVer;
      }
    }
  } catch {
    // Keep default fallback
  }

  try {
    const verResp = await fetch(`${ASSET_BASE}/VERSION`, { cache: 'no-cache' });
    if (verResp.ok) {
      const rawVer = (await verResp.text()).trim();
      if (rawVer) {
        apkVer = rawVer.startsWith('v') ? rawVer : `v${rawVer}`;
        if (apkEl) apkEl.textContent = apkVer;
      }
    }
  } catch {
    // Keep default fallback
  }

  try {
    const relResp = await fetch(RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (relResp.ok) {
      const rel = await relResp.json();
      const apkAsset = Array.isArray(rel.assets)
        ? rel.assets.find((a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk'))
        : null;
      if (apkAsset && apkAsset.browser_download_url) {
        if (dlLink) dlLink.href = apkAsset.browser_download_url;
        if (heroDl) {
          heroDl.href = apkAsset.browser_download_url;
          heroDl.setAttribute('target', '_blank');
          heroDl.setAttribute('rel', 'noopener noreferrer');
        }
      }
      if (rel.tag_name && !apkVer) {
        apkVer = rel.tag_name;
        if (apkEl) apkEl.textContent = apkVer;
      }
    }
  } catch {
    // GitHub API rate-limit or offline preview: keep fallback link to Releases page
  }

  if (heroChip && (apkVer || otaVer)) {
    heroChip.textContent = `APK ${apkVer || 'v4.45'} · OTA ${otaVer || 'v1.148'}`;
  }
}

/* ---------- 2-Frame Sprite Animator ---------- */
function startSpriteLoop() {
  window.setInterval(() => {
    spriteFrame = spriteFrame === 0 ? 1 : 0;
    document.querySelectorAll('img.anim-sprite').forEach((img) => {
      const next = spriteFrame === 0 ? img.dataset.f1 : img.dataset.f2;
      if (next && img.getAttribute('src') !== next) {
        img.setAttribute('src', next);
      }
    });
  }, 420);

  window.setInterval(() => {
    bubbleTick += 1;
    renderDemoLanes();
  }, 4800);
}

/* ---------- Init ---------- */
function init() {
  const savedTheme = localStorage.getItem('pawparty_web_theme');
  if (savedTheme && UI_THEMES.some((th) => th.id === savedTheme)) {
    document.documentElement.setAttribute('data-theme', savedTheme);
  }

  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.lang;
      if (next && I18N[next]) {
        currentLang = next;
        localStorage.setItem('pawparty_web_lang', next);
        applyTranslations();
      }
    });
  });

  document.querySelectorAll('#rarity-filters .filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeRarity = btn.dataset.rarity || 'all';
      updateFilterPills();
      renderActiveBanner();
    });
  });

  document.getElementById('btn-demo-cheer')?.addEventListener('click', () => triggerDemoAction('cheer'));
  document.getElementById('btn-demo-snack')?.addEventListener('click', () => triggerDemoAction('snack'));

  document.getElementById('modal-close')?.addEventListener('click', closePostcardModal);
  document.getElementById('postcard-modal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closePostcardModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePostcardModal();
  });

  applyTranslations();
  startSpriteLoop();
  loadLiveVersions();

  // Preload active banner first, then warm remaining banner tabs in background
  loadAndRenderBanner(activeBannerKey).then(() => {
    BANNERS.slice(1).forEach((b) => {
      fetchSeason(b.key)
        .then(() => renderBannerTabs())
        .catch(() => {});
    });
  });
}

init();
