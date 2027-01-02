export interface LocalProfile {
  userId: string;
  displayName: string;
  avatarType: string;
  avatarId: string;
  avatarBase64: string | null;
  avatarFrame1Url: string | null;
  avatarFrame2Url: string | null;
  customMessages: string[];
  roomId: string;
  setupComplete: boolean;
  equippedPetIds?: string[];
}

export interface WalkingCompanion {
  id: string;
  frame1Url?: string | null;
  frame2Url?: string | null;
}

export interface PostcardData {
  id: string;
  fromUserId: string;
  fromDisplayName: string;
  toUserId: string;
  toDisplayName: string;
  messengerSkinId: string;
  messengerFrame1Url: string | null;
  messengerFrame2Url: string | null;
  frameThemeId: string;
  souvenirImageUrl: string | null;
  photoBase64: string | null;
  localPhotoPath: string | null;
  message: string;
  isSouvenir: boolean;
  isBaked?: boolean;
  read: boolean;
  createdAtMs: number;
}

export interface RoomPlayer {
  userId: string;
  displayName: string;
  avatarType: string;
  avatarId: string;
  avatarBase64: string | null;
  avatarFrame1Url: string | null;
  avatarFrame2Url: string | null;
  customMessages: string[];
  weeklySteps: number;
  rawWeeklySteps: number;
  todaySteps: number;
  petBoostPercent: number;
  walkStreak?: number;
  rank: number;
  totalPlayers: number;
  showoffPostcards: PostcardData[];
  companionPets?: WalkingCompanion[];
}

export interface RoomCurrent {
  roomId: string;
  weekStart: string;
  weekEnd: string;
  nextResetEpochMs: number;
  players: RoomPlayer[];
  coopTotalRawSteps: number;
  coopTargetSteps: number;
  coopProgress: number;
  coopClaimedThisWeek: boolean;
}

export interface GachaSkin {
  id: string;
  nameEn: string;
  nameZh: string;
  nameKo?: string;
  rarity: 'common' | 'rare' | 'epic' | 'legend';
  stars: string;
  frame1Url: string | null;
  frame2Url: string | null;
  souvenirPostcardUrl: string | null;
  seasonId: string;
  hasBundledDrawable: boolean;
}

export interface GachaSeason {
  seasonId: string;
  themeIcon: string;
  titleEn: string;
  titleZh: string;
  titleKo?: string;
  stepsPerDraw: number;
  pityThreshold: number;
  skins: GachaSkin[];
}

export interface PetHeartInfo {
  hearts: number;
  boostPercent: number;
  inCurrentBanner?: boolean;
  pokeCapReached?: boolean;
  rarity: string;
}

export interface GachaState {
  lifetimeSteps: number;
  spentSteps: number;
  remainingSteps: number;
  bonusTickets: number;
  starDust: number;
  effectiveStepsPerDraw: number;
  availableTickets: number;
  stepsIntoCurrentTicket: number;
  unlockedSkinIds: string[];
  showoffPostcardIds: string[];
  unlockedSkinsMeta: Record<string, GachaSkin>;
  petHearts: Record<string, PetHeartInfo>;
  foodInventory: Record<string, number>;
}

export interface FoodItem {
  id: string;
  emoji: string;
  nameEn: string;
  nameZh: string;
  nameKo?: string;
  rarity: string;
  heartGain: number;
}

export interface KickVoteSummary {
  targetUserId: string;
  voteCount: number;
  votedByMe: boolean;
}

export interface BulletinComment {
  id: string;
  authorUserId: string;
  authorDisplayName: string;
  text: string;
  createdAtMs: number;
}

export interface BulletinPost {
  id: string;
  authorUserId: string;
  authorDisplayName: string;
  authorAvatarType: string;
  authorAvatarId: string;
  authorAvatarBase64: string | null;
  authorFrame1Url: string | null;
  authorFrame2Url: string | null;
  text: string;
  attachedPostcard: PostcardData | null;
  likedBy: string[];
  mentionedUserIds?: string[];
  reactions?: Record<string, string[]>;
  comments?: BulletinComment[];
  createdAtMs: number;
}

export interface SocialEvent {
  id: string;
  type: string;
  fromDisplayName: string;
  heartBonus: number;
  foodId: string | null;
  mentionPreview?: string | null;
}

export interface ForagedDrop {
  skinId: string;
  petName: string;
  foodId: string;
  emoji: string;
  nameEn: string;
  nameZh: string;
  nameKo?: string;
}

export interface PawPartyState {
  initialized: boolean;
  firebaseConfigured: boolean;
  language: 'en' | 'zh' | 'ko';
  bgmEnabled: boolean;
  notificationsEnabled?: boolean;
  pendingOpenTarget?: string | null;
  stepSourceStatus: string;
  isLoading: boolean;
  isSyncing: boolean;
  isOffline?: boolean;
  isDrawingGacha: boolean;
  isSendingPostcard: boolean;
  isPostingBulletin: boolean;
  errorMessage: string | null;
  infoMessage: string | null;
  kickedFromRoomId: string | null;
  nativeVersionName: string;
  nativeVersionCode: number;
  activeJsVersion: string;
  isUsingOta: boolean;
  isCheckingNativeUpdate?: boolean;
  isDownloadingNativeUpdate?: boolean;
  nativeUpdateProgress?: number;
  nativeUpdateStatus?: string | null;
  bannerDismissed?: boolean;
  nativeUpdate?: {
    versionName: string;
    versionCode: number;
    releaseNotes: string;
  } | null;
  availableOtaUpdate?: OtaCheckResult | null;
  profile: LocalProfile;
  roomCurrent: RoomCurrent | null;
  gachaSeason: GachaSeason;
  gachaState: GachaState;
  foodCatalog: FoodItem[];
  starterPresets: { id: string; label: string; labelEn?: string; labelKo?: string }[];
  lastGachaRoll: {
    skin: GachaSkin;
    isNew: boolean;
    guaranteedByPity: boolean;
    /** Present on duplicate pulls: previous & new Awakening level (1..5). */
    awakeningFrom?: number;
    awakeningTo?: number;
    /** Total copies pulled of this pet (including this pull). */
    totalCopies?: number;
    /** Instant affection heart bonus granted by this duplicate pull. */
    heartBonus?: number;
    /** Bonus snack foodId granted when pet is already 5♥ or ★5 MAX. */
    bonusFoodId?: string | null;
  } | null;
  cheeredTodayIds: string[];
  incomingSocialEvents: SocialEvent[];
  recentForageDrops?: ForagedDrop[];
  kickVotesByTarget: Record<string, KickVoteSummary>;
  bulletinPosts: BulletinPost[];
  unreadChatCount?: number;
  receivedPostcards: PostcardData[];
  sentPostcards: PostcardData[];
  deliveringPostcard: PostcardData | null;
  weeklyRecap?: {
    weekStart: string;
    weekEnd: string;
    rankings: {
      userId: string;
      displayName: string;
      avatarType: string;
      avatarId: string;
      avatarFrame1Url: string | null;
      weeklySteps: number;
      rank: number;
    }[];
  } | null;
  roomHistory: {
    weeks: {
      weekStart: string;
      weekEnd: string;
      rankings: {
        userId: string;
        displayName: string;
        avatarType: string;
        avatarId: string;
        avatarFrame1Url: string | null;
        weeklySteps: number;
        rank: number;
      }[];
    }[];
  } | null;
  dailyHistory: { days: { date: string; steps: number }[] } | null;
}

export interface OtaCheckResult {
  updated: boolean;
  version: string;
  changelogEn: string;
  changelogZh: string;
  message: string;
}
