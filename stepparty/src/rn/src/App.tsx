import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { CyclingSpeechBubble } from './components/CyclingSpeechBubble';
import { DailyStepsChart } from './components/DailyStepsChart';
import { PetSprite } from './components/PetSprite';
import { PostcardView } from './components/PostcardView';
import { fetchLatestGithubApkRelease, PawPartyBridge, type FallbackApkRelease } from './nativeBridge';
import type { GachaSkin, OtaCheckResult, PawPartyState, PostcardData, RoomPlayer } from './types';

const REACTION_EMOJIS = ['❤️', '👏', '🔥', '😂', '🐾'];

const COLORS = {
  bg: '#FFF9F4',
  card: '#FFFFFF',
  peach: '#FFEBE0',
  coral: '#F06A4B',
  gold: '#FFD166',
  mint: '#38B88C',
  espresso: '#3B2820',
  muted: '#7B675C',
  border: '#F3DFD2',
  track: '#F0E6DD',
};

const RARITY_THEME: Record<string, { bg: string; border: string; text: string; labelEn: string; labelZh: string }> = {
  legend: { bg: '#FFF7DF', border: '#F2B830', text: '#B87400', labelEn: 'LEGEND', labelZh: '傳說' },
  epic: { bg: '#F7EEFF', border: '#B983FF', text: '#7B3FE4', labelEn: 'EPIC', labelZh: '史詩' },
  rare: { bg: '#EDF6FF', border: '#64B5F6', text: '#1E6FB8', labelEn: 'RARE', labelZh: '稀有' },
  common: { bg: '#FAF6F2', border: '#EBE2D9', text: '#7B675C', labelEn: 'COMMON', labelZh: '普通' },
};

const rankBadgeBg = (rank: number) =>
  rank === 1 ? '#FFD166' : rank === 2 ? '#DCE2EA' : rank === 3 ? '#F2C29B' : '#EFE6DE';

const fmtNum = (n: number) => Math.max(0, Math.round(n)).toLocaleString('en-US');

export default function App() {
  const [state, setState] = useState<PawPartyState | null>(null);
  const [tab, setTab] = useState<number>(0); // 0=Party, 1=Pets, 2=Social, 3=History, 4=Settings
  const [socialSub, setSocialSub] = useState<number>(0); // 0=Moments, 1=Postcards
  const [historySub, setHistorySub] = useState<number>(0); // 0=Weekly Ranks, 1=My Daily Steps
  const [dailyRange, setDailyRange] = useState<number>(30);
  const [otaBanner, setOtaBanner] = useState<OtaCheckResult | null>(null);
  const [fallbackApkUpdate, setFallbackApkUpdate] = useState<FallbackApkRelease | null>(null);
  const [checkingOta, setCheckingOta] = useState(false);
  const [applyingOta, setApplyingOta] = useState(false);
  const [checkingShell, setCheckingShell] = useState(false);
  const checkingShellRef = useRef(false);
  const latestStateRef = useRef<PawPartyState | null>(null);
  const pokeToastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pokeScale = useRef(new Animated.Value(1)).current;
  latestStateRef.current = state;

  // Modals
  const [inspectPet, setInspectPet] = useState<GachaSkin | null>(null);
  const [visitFriend, setVisitFriend] = useState<RoomPlayer | null>(null);
  const [visitPats, setVisitPats] = useState<number>(0);
  const [pokeToast, setPokeToast] = useState<string | null>(null);
  const [giftFoodId, setGiftFoodId] = useState<string | null>(null);
  const [showPostComposer, setShowPostComposer] = useState(false);
  const [postText, setPostText] = useState('');
  const [postAttachCardId, setPostAttachCardId] = useState<string | null>(null);
  const [commentPostId, setCommentPostId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [viewingCard, setViewingCard] = useState<PostcardData | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [showSendPostcard, setShowSendPostcard] = useState(false);
  const [pcTargetUid, setPcTargetUid] = useState<string>('');
  const [pcMessengerId, setPcMessengerId] = useState<string>('');
  const [pcPhotoBase64, setPcPhotoBase64] = useState<string | null>(null);
  const [pcMessage, setPcMessage] = useState('');
  const [waitingSendPhase, setWaitingSendPhase] = useState<'idle' | 'pending' | 'sending'>('idle');

  // Profile / Setup local form state
  const [editName, setEditName] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [editMsgs, setEditMsgs] = useState<string[]>(['', '', '', '', '']);
  const [setupAvatarId, setSetupAvatarId] = useState('shiba');

  // Confirm OTA bundle booted cleanly immediately on JS mount
  useEffect(() => {
    PawPartyBridge.markBootHealthy();
    return () => {
      if (pokeToastTimer.current) {
        clearTimeout(pokeToastTimer.current);
        pokeToastTimer.current = null;
      }
    };
  }, []);

  const allUnlockedSkins: GachaSkin[] = useMemo(() => {
    if (!state) return [];
    const map = new Map<string, GachaSkin>();
    for (const sk of state.gachaSeason.skins) {
      if (state.gachaState.unlockedSkinIds.includes(sk.id)) map.set(sk.id, sk);
    }
    for (const [id, sk] of Object.entries(state.gachaState.unlockedSkinsMeta)) {
      if (state.gachaState.unlockedSkinIds.includes(id) && !map.has(id)) map.set(id, sk);
    }
    return Array.from(map.values());
  }, [state?.gachaSeason, state?.gachaState]);

  const combinedPostcards = useMemo(() => {
    if (!state) return [];
    const seen = new Set<string>();
    const list: { card: PostcardData; inTransit: boolean }[] = [];
    for (const c of state.receivedPostcards) {
      seen.add(c.id);
      list.push({ card: c, inTransit: false });
    }
    for (const c of state.sentPostcards) {
      if (!seen.has(c.id)) {
        seen.add(c.id);
        list.push({ card: c, inTransit: true });
      }
    }
    list.sort((a, b) => (b.card.createdAtMs || 0) - (a.card.createdAtMs || 0));
    return list;
  }, [state?.receivedPostcards, state?.sentPostcards]);

  useEffect(() => {
    let lastOtaCheckMs = Date.now();
    const runSilentOtaCheck = (ver?: string, code?: number) => {
      PawPartyBridge.checkOtaAvailable(
        ver ?? latestStateRef.current?.activeJsVersion,
        code ?? latestStateRef.current?.nativeVersionCode,
      )
        .then(res => {
          if (res?.updated) setOtaBanner(res);
        })
        .catch(() => {});
    };

    PawPartyBridge.getState().then(initial => {
      if (initial) {
        setState(initial);
        setEditName(initial.profile.displayName);
        setEditRoom(initial.profile.roomId);
        setEditMsgs([0, 1, 2, 3, 4].map(i => initial.profile.customMessages[i] ?? ''));
        runSilentOtaCheck(initial.activeJsVersion, initial.nativeVersionCode);
      } else {
        runSilentOtaCheck();
      }
    });

    const unsub = PawPartyBridge.subscribeState(next => {
      setState(next);
    });

    const appStateSub = AppState?.addEventListener?.('change', nextState => {
      if (nextState === 'active' && Date.now() - lastOtaCheckMs >= 15 * 60_000) {
        lastOtaCheckMs = Date.now();
        runSilentOtaCheck();
      }
    });

    return () => {
      unsub();
      appStateSub?.remove?.();
    };
  }, []);

  // Keep Settings form synced when profile updates or switching to Settings/History
  useEffect(() => {
    if (tab === 4 && state) {
      setEditName(state.profile.displayName);
      setEditRoom(state.profile.roomId);
      setEditMsgs([0, 1, 2, 3, 4].map(i => state.profile.customMessages[i] ?? ''));
    }
    if (tab === 3) {
      PawPartyBridge.loadRoomHistory();
      PawPartyBridge.loadDailyHistory(dailyRange);
    }
  }, [tab, state?.profile.roomId, state?.profile.displayName]);

  // 2-phase close for Send Postcard modal: wait until native actually enters isSendingPostcard=true, then close on finish
  useEffect(() => {
    if (waitingSendPhase === 'idle' || !state) return;
    if (waitingSendPhase === 'pending') {
      if (state.isSendingPostcard) {
        setWaitingSendPhase('sending');
      } else if (state.errorMessage) {
        setWaitingSendPhase('idle');
      }
      return;
    }
    if (waitingSendPhase === 'sending' && !state.isSendingPostcard) {
      setWaitingSendPhase('idle');
      if (!state.errorMessage) {
        setShowSendPostcard(false);
        setPcPhotoBase64(null);
        setPcMessage('');
      }
    }
  }, [waitingSendPhase, state?.isSendingPostcard, state?.errorMessage]);

  // Clear stale poke/feed toast whenever Pet Care or Friend Visit modal opens/closes/switches
  useEffect(() => {
    if (pokeToastTimer.current) {
      clearTimeout(pokeToastTimer.current);
      pokeToastTimer.current = null;
    }
    setPokeToast(null);
    setVisitPats(0);
  }, [inspectPet?.id, visitFriend?.userId]);

  const isZh = state?.language === 'zh';

  const showTimedPokeToast = (msg: string) => {
    if (pokeToastTimer.current) clearTimeout(pokeToastTimer.current);
    setPokeToast(msg);
    pokeToastTimer.current = setTimeout(() => {
      pokeToastTimer.current = null;
      setPokeToast(null);
    }, 1100);
  };

  const triggerPokeBounce = () => {
    pokeScale.setValue(0.86);
    Animated.spring(pokeScale, {
      toValue: 1,
      friction: 4,
      tension: 160,
      useNativeDriver: true,
    }).start();
  };

  const formatRelativeTime = (createdAtMs: number) => {
    const diffMs = Math.max(0, Date.now() - createdAtMs);
    const mins = Math.floor(diffMs / 60_000);
    const hours = Math.floor(diffMs / 3_600_000);
    const days = Math.floor(diffMs / 86_400_000);
    if (mins < 1) return isZh ? '剛剛' : 'Just now';
    if (mins < 60) return isZh ? `${mins} 分鐘前` : `${mins}m ago`;
    if (hours < 24) return isZh ? `${hours} 小時前` : `${hours}h ago`;
    return isZh ? `${days} 天前` : `${days}d ago`;
  };

  const formatResetCountdown = (nextResetEpochMs: number) => {
    const remMs = Math.max(0, nextResetEpochMs - Date.now());
    const totalHours = Math.floor(remMs / 3_600_000);
    const d = Math.floor(totalHours / 24);
    const h = totalHours % 24;
    return isZh ? `⏳ 距離結算 ${d}天 ${h}小時` : `⏳ Resets in ${d}d ${h}h`;
  };

  const handlePickCustomAvatar = async () => {
    if (state && state.nativeVersionCode < 75) {
      Alert.alert(
        isZh ? '需要更新應用程式主體' : 'App Shell Update Required',
        isZh
          ? '自訂頭像照片需要應用程式主體 v4.11+。請至「設定 → 檢查主體版本更新」安裝！'
          : 'Custom photo avatars require App Shell v4.11+. Please update in Settings.',
      );
      return;
    }
    const b64 = await PawPartyBridge.pickImage({ maxDim: 200, quality: 85, cropSquare: true });
    if (b64) {
      PawPartyBridge.equipAvatar({
        avatarType: 'custom',
        avatarId: 'custom',
        avatarBase64: b64,
        displayLabel: isZh ? '自訂頭像' : 'Custom Photo',
      });
    }
  };

  const handleManualShellCheck = async () => {
    if (checkingShellRef.current || state?.isCheckingNativeUpdate) return;
    checkingShellRef.current = true;
    setCheckingShell(true);
    try {
      if (state && state.nativeVersionCode >= 75) {
        PawPartyBridge.clearMessages();
        const res = await PawPartyBridge.checkNativeApkUpdate();
        if (res?.error) {
          Alert.alert(isZh ? '檢查主體版本失敗' : 'App Shell Check Failed', res.error);
        } else if (res?.hasUpdate) {
          Alert.alert(
            isZh ? `📦 有新版主體 v${res.versionName}` : `📦 New App Shell v${res.versionName}`,
            res.releaseNotes ||
              (isZh ? '可直接在下方點擊「下載並安裝主體」進行更新。' : 'Tap "Install App Shell" below to download and install.'),
          );
        } else {
          Alert.alert(
            isZh ? '應用程式主體檢查' : 'App Shell Check',
            isZh
              ? `應用程式主體已是最新版本 (v${state.nativeVersionName})！`
              : `App Shell is already up to date (v${state.nativeVersionName})!`,
          );
        }
        return;
      }

      if (state) {
        const res = await fetchLatestGithubApkRelease(state.nativeVersionName);
        if (res.error) {
          Alert.alert(isZh ? '檢查主體版本失敗' : 'App Shell Check Failed', res.error);
        } else if (res.hasUpdate && res.latest) {
          setFallbackApkUpdate(res.latest);
          const url = res.latest.downloadUrl;
          Alert.alert(
            isZh ? `📦 有新版主體 v${res.latest.versionName}` : `📦 New App Shell v${res.latest.versionName}`,
            res.latest.releaseNotes ||
              (isZh ? '點擊「下載 APK」透過瀏覽器下載並安裝新版主體！' : 'Tap "Download APK" to download and install the new App Shell!'),
            [
              { text: isZh ? '稍後' : 'Later', style: 'cancel' },
              { text: isZh ? '下載 APK' : 'Download APK', onPress: () => Linking.openURL(url) },
            ],
          );
        } else {
          setFallbackApkUpdate(null);
          Alert.alert(
            isZh ? '應用程式主體檢查' : 'App Shell Check',
            isZh
              ? `應用程式主體已是最新版本 (v${state.nativeVersionName})！`
              : `App Shell is already up to date (v${state.nativeVersionName})!`,
          );
        }
      }
    } finally {
      checkingShellRef.current = false;
      setCheckingShell(false);
    }
  };

  const handleApplyOtaNow = async () => {
    if (applyingOta) return;
    setApplyingOta(true);
    try {
      const res = await PawPartyBridge.checkOtaUpdate();
      if (res.updated) {
        PawPartyBridge.reloadApp();
      } else {
        setOtaBanner(null);
        Alert.alert(
          isZh ? '遊戲內容更新' : 'Content Patch',
          res.message || (isZh ? `目前已是最新版本 (v${res.version})` : `Up to date (v${res.version})`),
        );
      }
    } catch (e: any) {
      Alert.alert(isZh ? '更新失敗' : 'Update Failed', String(e?.message || e));
    } finally {
      setApplyingOta(false);
    }
  };

  const handleManualOtaCheck = async () => {
    if (checkingOta || applyingOta) return;
    setCheckingOta(true);
    try {
      // Strictly check-only — never auto-downloads if offline/failed!
      const res = await PawPartyBridge.checkOtaAvailable(state?.activeJsVersion, state?.nativeVersionCode);
      if (!res) {
        Alert.alert(
          isZh ? '檢查失敗' : 'Check Failed',
          isZh ? '無法連線檢查遊戲內容版本，請稍後再試。' : 'Could not reach update server. Please try again later.',
        );
        return;
      }
      if (res.updated) {
        setOtaBanner(res);
        Alert.alert(
          isZh ? `✨ 發現遊戲內容更新 v${res.version}` : `✨ Content Patch v${res.version} Available`,
          (isZh ? res.changelogZh : res.changelogEn) ||
            (isZh ? '無需重新安裝主體程式，是否立即下載並套用？' : 'No app reinstall needed — download and apply now?'),
          [
            { text: isZh ? '稍後' : 'Later', style: 'cancel' },
            { text: isZh ? '立即更新' : 'Update Now', onPress: () => handleApplyOtaNow() },
          ],
        );
      } else {
        setOtaBanner(null);
        const isUpToDate = !res.message || res.message.toLowerCase().startsWith('up to date');
        Alert.alert(
          isZh ? '遊戲內容版本檢查' : 'Content Patch Check',
          isUpToDate
            ? (isZh ? `遊戲內容已是最新版本 (v${res.version})` : `Content Patch is up to date (v${res.version})`)
            : res.message,
        );
      }
    } catch (e: any) {
      Alert.alert(isZh ? '檢查失敗' : 'Check Failed', String(e?.message || e));
    } finally {
      setCheckingOta(false);
    }
  };

  if (!state || !state.initialized) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.coral} />
        <Text style={styles.mutedText}>Loading PawParty...</Text>
      </SafeAreaView>
    );
  }

  // Onboarding screen for brand new users
  if (!state.profile.setupComplete) {
    return (
      <SafeAreaView style={styles.container}>
        <ScrollView contentContainerStyle={styles.pad}>
          <View style={styles.rowBetween}>
            <Text style={styles.brandTitle}>🐾 {isZh ? '爪步派對' : 'PawParty'}</Text>
            <TouchableOpacity style={styles.iconPill} onPress={() => PawPartyBridge.toggleLanguage()}>
              <Text style={styles.iconPillText}>{isZh ? 'EN' : '中文'}</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.mutedText}>
            {isZh ? '建立你的可愛角色並輸入房間代碼（免登入）' : 'Create your cute runner & join a room (no login)'}
          </Text>
          {!!state.errorMessage && <Text style={styles.errorText}>{state.errorMessage}</Text>}
          <View style={[styles.card, { marginTop: 12 }]}>
            <Text style={styles.sectionTitle}>{isZh ? '暱稱' : 'Display Name'}</Text>
            <TextInput
              style={[styles.input, { marginTop: 6 }]}
              value={editName}
              onChangeText={setEditName}
              placeholder={isZh ? '例如：小明' : 'e.g. Alex'}
              maxLength={24}
            />
            <Text style={[styles.sectionTitle, { marginTop: 12 }]}>{isZh ? '房間代碼' : 'Room ID'}</Text>
            <TextInput
              style={[styles.input, { marginTop: 6 }]}
              value={editRoom}
              onChangeText={t => setEditRoom(t.toUpperCase())}
              placeholder="e.g. WALKGROUP"
              autoCapitalize="characters"
              maxLength={20}
            />
            <Text style={[styles.sectionTitle, { marginTop: 12 }]}>{isZh ? '選擇夥伴' : 'Choose Starter Pet'}</Text>
            <View style={styles.grid4}>
              {state.starterPresets.map(p => (
                <TouchableOpacity
                  key={p.id}
                  onPress={() => setSetupAvatarId(p.id)}
                  style={[styles.petTile, setupAvatarId === p.id && styles.petTileActive]}
                >
                  <PetSprite avatarType="preset" avatarId={p.id} size={44} animate={setupAvatarId === p.id} />
                  <Text style={styles.tileLabel} numberOfLines={1}>{p.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity
              disabled={state.isLoading}
              style={[styles.primaryBtn, { marginTop: 16 }, state.isLoading && styles.disabledBtn]}
              onPress={() =>
                PawPartyBridge.completeOnboarding({
                  displayName: editName.trim() || 'Walker',
                  avatarType: 'preset',
                  avatarId: setupAvatarId,
                  customMessages: editMsgs,
                  roomId: editRoom.trim() || 'WALKGROUP',
                })
              }
            >
              <Text style={styles.primaryBtnText}>
                {state.isLoading ? '...' : (isZh ? '開始爪步派對！' : 'Start PawParty!')}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const players = state.roomCurrent?.players ?? [];
  const maxSteps = Math.max(10_000, Math.round((players[0]?.weeklySteps ?? 0) * 1.25));
  const roomFriends = players.filter(p => p.userId !== state.profile.userId);
  const unreadPostcards = state.receivedPostcards.filter(p => !p.read).length;
  const exclusiveSkins = allUnlockedSkins.filter(s => s.seasonId.toLowerCase() === 'exclusive');

  const activeOtaBanner = state.availableOtaUpdate?.updated
    ? state.availableOtaUpdate
    : otaBanner?.updated
      ? otaBanner
      : null;

  // Strict single-modal priority queue so Android never stacks dark modal backdrops simultaneously
  const showKickedModal = !!state.kickedFromRoomId;
  const showDeliveringModal = !showKickedModal && !!state.deliveringPostcard;
  const showGachaModal = !showKickedModal && !showDeliveringModal && !!state.lastGachaRoll;
  const showWeeklyRecapModal = !showKickedModal && !showDeliveringModal && !showGachaModal && !!state.weeklyRecap;
  const showForageModal =
    !showKickedModal && !showDeliveringModal && !showGachaModal && !showWeeklyRecapModal && (state.recentForageDrops?.length ?? 0) > 0;
  const showSocialInboxModal =
    !showKickedModal &&
    !showDeliveringModal &&
    !showGachaModal &&
    !showWeeklyRecapModal &&
    !showForageModal &&
    state.incomingSocialEvents.length > 0;

  const stepSourceBadge =
    state.stepSourceStatus === 'HEALTH_CONNECT_READY'
      ? (isZh ? '💚 Health Connect' : '💚 Health Connect')
      : state.stepSourceStatus === 'SENSOR_FALLBACK'
        ? (isZh ? '📱 手機計步器' : '📱 Step Sensor')
        : state.stepSourceStatus === 'HEALTH_CONNECT_NEEDS_PERMISSION'
          ? (isZh ? '⚠️ 需授權計步' : '⚠️ Allow Steps')
          : (isZh ? '⚪ 計步未就緒' : '⚪ Steps Offline');

  // Build messenger pet list for Send Postcard modal (all unlocked + starters except equipped)
  const messengerCandidates: { id: string; label: string; frame1Url: string | null; frame2Url: string | null }[] = [
    ...allUnlockedSkins
      .filter(s => s.id !== state.profile.avatarId)
      .map(s => ({ id: s.id, label: isZh ? s.nameZh : s.nameEn, frame1Url: s.frame1Url, frame2Url: s.frame2Url })),
    ...state.starterPresets
      .filter(s => s.id !== state.profile.avatarId)
      .map(s => ({ id: s.id, label: s.label, frame1Url: null, frame2Url: null })),
  ];
  const selectedMessenger = messengerCandidates.find(m => m.id === pcMessengerId) ?? messengerCandidates[0];
  const selectedPostcardTarget = players.find(p => p.userId === pcTargetUid);

  const previewPostcard: PostcardData | null = pcPhotoBase64
    ? {
        id: 'preview',
        fromUserId: state.profile.userId,
        fromDisplayName: state.profile.displayName || 'Me',
        toUserId: pcTargetUid,
        toDisplayName: selectedPostcardTarget?.displayName ?? '',
        messengerSkinId: selectedMessenger?.id ?? 'shiba',
        messengerFrame1Url: selectedMessenger?.frame1Url ?? null,
        messengerFrame2Url: selectedMessenger?.frame2Url ?? null,
        frameThemeId: state.gachaSeason.titleEn.toLowerCase().includes('corner')
          ? 'corner'
          : state.gachaSeason.titleEn.toLowerCase().includes('santa')
            ? 'santa'
            : 'pusheen',
        souvenirImageUrl: null,
        photoBase64: pcPhotoBase64,
        localPhotoPath: null,
        message: pcMessage,
        isSouvenir: false,
        isBaked: false,
        read: true,
        createdAtMs: Date.now(),
      }
    : null;

  return (
    <SafeAreaView style={styles.container}>
      {/* Real-time Click-to-Update Content Patch Banner */}
      {activeOtaBanner && (
        <View style={[styles.otaBanner, styles.rowBetween]}>
          <TouchableOpacity style={{ flex: 1 }} disabled={applyingOta} onPress={handleApplyOtaNow}>
            <Text style={styles.otaBannerText}>
              {applyingOta
                ? (isZh ? `⏳ 正在下載並套用遊戲內容 v${activeOtaBanner.version}...` : `⏳ Downloading Content Patch v${activeOtaBanner.version}...`)
                : (isZh ? `✨ 有新版遊戲內容 v${activeOtaBanner.version} — 點擊立即更新！` : `✨ Content Patch v${activeOtaBanner.version} available — tap to update!`)}
            </Text>
          </TouchableOpacity>
          {!applyingOta && (
            <TouchableOpacity
              style={{ paddingLeft: 10 }}
              onPress={() => {
                setOtaBanner(null);
                PawPartyBridge.dismissOtaBanner();
              }}
            >
              <Text style={styles.otaBannerText}>✕</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
      {state.nativeUpdate && !state.bannerDismissed && tab !== 4 && (
        <View style={[styles.otaBanner, styles.rowBetween, { backgroundColor: COLORS.espresso }]}>
          <TouchableOpacity style={{ flex: 1 }} onPress={() => setTab(4)}>
            <Text style={styles.otaBannerText}>
              📦 {isZh ? `有新版應用程式主體 v${state.nativeUpdate.versionName} — 點擊前往設定更新` : `App Shell v${state.nativeUpdate.versionName} available — tap to update in Settings`}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={{ paddingLeft: 10 }} onPress={() => PawPartyBridge.dismissUpdateBanner()}>
            <Text style={styles.otaBannerText}>✕</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Global Info / Error Toast Banner visible on ALL tabs */}
      {(!!state.infoMessage || !!state.errorMessage) && (
        <TouchableOpacity
          style={[styles.toastBar, !!state.errorMessage && styles.toastBarError]}
          onPress={() => PawPartyBridge.clearMessages()}
        >
          <Text style={[styles.toastText, !!state.errorMessage && styles.toastTextError]} numberOfLines={2}>
            {state.errorMessage ? `⚠️ ${state.errorMessage}` : `✅ ${state.infoMessage}`}
          </Text>
          <Text style={[styles.toastDismiss, !!state.errorMessage && styles.toastTextError]}>✕</Text>
        </TouchableOpacity>
      )}

      {/* Main Tab Body */}
      <View style={{ flex: 1 }}>
        {/* TAB 0: PARTY */}
        {tab === 0 && (
          <ScrollView contentContainerStyle={styles.pad}>
            {/* Top Brand Bar */}
            <View style={styles.rowBetween}>
              <View style={styles.rowCenter}>
                <View style={styles.brandCircle}><Text style={{ fontSize: 16 }}>🐾</Text></View>
                <Text style={styles.brandTitle}>{isZh ? '爪步派對' : 'PawParty'}</Text>
                <View style={styles.versionPill}>
                  <Text style={styles.versionPillText}>
                    v{state.nativeVersionName} · {state.activeJsVersion}{state.isUsingOta ? ' ⚡' : ''}
                  </Text>
                </View>
              </View>
              <View style={styles.rowCenter}>
                <TouchableOpacity style={styles.iconPill} onPress={() => PawPartyBridge.toggleBgm()}>
                  <Text>{state.bgmEnabled ? '🎵' : '🔇'}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.iconPill} onPress={() => PawPartyBridge.toggleLanguage()}>
                  <Text style={styles.iconPillText}>{isZh ? 'EN' : '中文'}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.iconPill} onPress={() => PawPartyBridge.syncSteps()}>
                  <Text>{state.isSyncing ? '⏳' : '🔄'}</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Room Card with Countdown & Step Source Pill */}
            <View style={[styles.card, styles.roomCardHighlight, { marginTop: 10 }]}>
              <View style={styles.rowBetween}>
                <Text style={styles.roomTitle}>
                  🏃 {isZh ? `房間 ${state.profile.roomId || '—'}` : `Room ${state.profile.roomId || '—'}`}
                </Text>
                <TouchableOpacity
                  style={styles.statusChip}
                  onPress={() => {
                    if (state.stepSourceStatus === 'HEALTH_CONNECT_NEEDS_PERMISSION') {
                      PawPartyBridge.requestHealthConnect();
                    } else {
                      PawPartyBridge.syncSteps();
                    }
                  }}
                >
                  <Text style={styles.statusChipText}>{stepSourceBadge}</Text>
                </TouchableOpacity>
              </View>
              {state.roomCurrent && (
                <View style={[styles.rowBetween, { marginTop: 6, flexWrap: 'wrap', gap: 4 }]}>
                  <Text style={styles.mutedText}>
                    👥 {players.length} {isZh ? '位成員' : 'players'} · 📅 {state.roomCurrent.weekStart} ~ {state.roomCurrent.weekEnd}
                  </Text>
                  {state.roomCurrent.nextResetEpochMs > 0 && (
                    <Text style={styles.countdownText}>
                      {formatResetCountdown(state.roomCurrent.nextResetEpochMs)}
                    </Text>
                  )}
                </View>
              )}
              {state.stepSourceStatus === 'HEALTH_CONNECT_NEEDS_PERMISSION' && (
                <TouchableOpacity style={[styles.primaryBtn, { marginTop: 8 }]} onPress={() => PawPartyBridge.requestHealthConnect()}>
                  <Text style={styles.primaryBtnText}>{isZh ? '授權 Health Connect 讀取步數' : 'Allow Health Connect'}</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Weekly Room Co-op Goal */}
            {state.roomCurrent && players.length > 0 && (
              <View style={[styles.card, { marginTop: 10 }]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.sectionTitle}>🏔️ {isZh ? '房間每週共同目標' : 'Weekly Room Goal'}</Text>
                  <View style={[styles.chip, state.roomCurrent.coopClaimedThisWeek && styles.chipDone]}>
                    <Text style={[styles.chipText, state.roomCurrent.coopClaimedThisWeek && styles.chipTextDone]}>
                      {state.roomCurrent.coopClaimedThisWeek
                        ? (isZh ? '✅ 已領取！' : '✅ Claimed!')
                        : (isZh ? '🎁 +1 抽 · 2 點心' : '🎁 +1 Pull · 2 Snacks')}
                    </Text>
                  </View>
                </View>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${Math.min(100, Math.round(state.roomCurrent.coopProgress * 100))}%`,
                        backgroundColor:
                          state.roomCurrent.coopClaimedThisWeek || state.roomCurrent.coopProgress >= 1
                            ? COLORS.mint
                            : COLORS.gold,
                      },
                    ]}
                  />
                </View>
                <Text style={styles.mutedText}>
                  {fmtNum(state.roomCurrent.coopTotalRawSteps)} / {fmtNum(state.roomCurrent.coopTargetSteps)}{' '}
                  {isZh ? '原始步' : 'raw steps'} ({Math.round(state.roomCurrent.coopProgress * 100)}%)
                </Text>
              </View>
            )}

            {/* Empty Room State */}
            {players.length === 0 && (
              <View style={[styles.card, { marginTop: 10, alignItems: 'center', paddingVertical: 24 }]}>
                <Text style={{ fontSize: 28 }}>🐾</Text>
                <Text style={[styles.mutedText, { textAlign: 'center', marginTop: 6 }]}>
                  {state.profile.roomId
                    ? (isZh ? '正在載入房間成員或尚無步數紀錄，點右上角 🔄 同步看看！' : 'Waiting for room players — tap 🔄 to sync!')
                    : (isZh ? '目前尚未加入房間，請到「設定」輸入房間代碼。' : 'Not in a room yet — enter a Room ID in Settings.')}
                </Text>
              </View>
            )}

            {/* Player Race Cards */}
            {players.map((pl, idx) => {
              const isSelf = pl.userId === state.profile.userId;
              const pct = Math.min(100, Math.max(4, Math.round((pl.weeklySteps / maxSteps) * 100)));
              const cheered = state.cheeredTodayIds.includes(pl.userId);
              const kickInfo = !isSelf ? state.kickVotesByTarget[pl.userId] : undefined;
              const voteCount = kickInfo?.voteCount ?? 0;
              const votedByMe = kickInfo?.votedByMe ?? false;
              const rankText = pl.rank === 1 ? '👑 #1' : pl.rank === 2 ? '🥈 #2' : pl.rank === 3 ? '🥉 #3' : `#${pl.rank}`;

              return (
                <View key={pl.userId} style={[styles.card, { marginTop: 10 }, isSelf && styles.selfCard]}>
                  <View style={styles.rowBetween}>
                    <View style={[styles.rowCenter, { flex: 1, marginRight: 8 }]}>
                      <View style={[styles.rankBadge, { backgroundColor: rankBadgeBg(pl.rank) }]}>
                        <Text style={styles.rankText}>{rankText}</Text>
                      </View>
                      <Text style={[styles.playerName, { flexShrink: 1 }]} numberOfLines={1}>
                        {isSelf ? `${pl.displayName} (${isZh ? '你' : 'You'})` : pl.displayName}
                      </Text>
                      {(pl.walkStreak ?? 0) > 0 && (
                        <View style={styles.streakBadge}>
                          <Text style={styles.streakText}>🔥 {pl.walkStreak}d</Text>
                        </View>
                      )}
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <View style={styles.rowCenter}>
                        <Text style={[styles.scoreText, pl.rank === 1 && { color: COLORS.coral }]}>
                          {fmtNum(pl.weeklySteps)}
                        </Text>
                        {pl.petBoostPercent !== 0 && (
                          <View style={[styles.boostBadge, pl.petBoostPercent < 0 && styles.boostNeg]}>
                            <Text style={[styles.boostText, pl.petBoostPercent < 0 && styles.boostTextNeg]}>
                              {pl.petBoostPercent > 0 ? `+${pl.petBoostPercent}%` : `${pl.petBoostPercent}%`}
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.rawStepsText}>
                        👣 {fmtNum(pl.rawWeeklySteps)} {isZh ? '步' : 'steps'}
                      </Text>
                    </View>
                  </View>

                  {/* Cycling Speech Bubble + Anonymous Vote-to-Kick (Cheer is now interactive by tapping friend's pet!) */}
                  <View style={[styles.rowBetween, { marginTop: 6 }]}>
                    <CyclingSpeechBubble
                      rank={pl.rank}
                      totalPlayers={players.length}
                      customMessages={pl.customMessages}
                      isZh={isZh}
                      staggerIndex={idx}
                    />
                    {!isSelf && (
                      <View style={[styles.rowCenter, { marginLeft: 6 }]}>
                        <TouchableOpacity
                          style={[styles.kickPill, votedByMe && styles.kickPillVoted]}
                          onPress={() =>
                            Alert.alert(
                              votedByMe
                                ? (isZh ? `收回對 ${pl.displayName} 的投票？` : `Withdraw kick vote for ${pl.displayName}?`)
                                : (isZh ? `投票移出 ${pl.displayName}？` : `Vote to kick ${pl.displayName}?`),
                              isZh
                                ? `滿 3 票將移出房間（目前 ${voteCount}/3 票），投票完全匿名。`
                                : `Removed at 3 votes (currently ${voteCount}/3). Completely anonymous.`,
                              [
                                { text: isZh ? '取消' : 'Cancel', style: 'cancel' },
                                {
                                  text: votedByMe ? (isZh ? '收回' : 'Withdraw') : (isZh ? '確認投票' : 'Vote Kick'),
                                  style: 'destructive',
                                  onPress: () => PawPartyBridge.voteToKick(pl.userId, pl.displayName),
                                },
                              ],
                            )
                          }
                        >
                          <Text style={styles.kickPillText}>
                            {votedByMe ? `✓ ${voteCount}/3` : voteCount > 0 ? `🚪 ${voteCount}/3` : '🚪'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>

                  {/* Race track with animated running pet (tap friend's pet to pat & cheer!) + Finish Flag */}
                  <View style={styles.trackArea}>
                    <View style={styles.rowBetween}>
                      <TouchableOpacity
                        disabled={isSelf}
                        activeOpacity={0.75}
                        style={{ marginLeft: `${Math.min(74, pct - 4)}%`, alignItems: 'center' }}
                        onPress={() => !isSelf && setVisitFriend(pl)}
                      >
                        <PetSprite
                          avatarType={pl.avatarType}
                          avatarId={pl.avatarId}
                          avatarBase64={pl.avatarBase64}
                          frame1Url={pl.avatarFrame1Url}
                          frame2Url={pl.avatarFrame2Url}
                          size={52}
                          animate
                        />
                        {!isSelf && (
                          <Text style={styles.petTapHint}>
                            {cheered ? '💖' : (isZh ? '👆 互動' : '👆 Pet')}
                          </Text>
                        )}
                      </TouchableOpacity>
                      <Text style={{ fontSize: 14, opacity: 0.75, marginRight: 2 }}>🏁</Text>
                    </View>
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${pct}%`, backgroundColor: pl.rank === 1 ? COLORS.coral : COLORS.mint },
                        ]}
                      />
                    </View>
                  </View>

                  {/* Showoff Postcard Mini Thumbnails */}
                  {pl.showoffPostcards && pl.showoffPostcards.length > 0 && (
                    <View style={[styles.rowCenter, { marginTop: 8, gap: 6 }]}>
                      <Text style={{ fontSize: 12 }}>📌</Text>
                      {pl.showoffPostcards.slice(0, 3).map(pc => (
                        <TouchableOpacity key={pc.id} onPress={() => setViewingCard(pc)}>
                          <PostcardView postcard={pc} mode="mini" isZh={isZh} />
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>
        )}

        {/* TAB 1: PETS & GACHA */}
        {tab === 1 && (
          <ScrollView contentContainerStyle={styles.pad}>
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionTitle}>
                  {state.gachaSeason.themeIcon} {state.gachaSeason.seasonId}{' '}
                  {isZh ? state.gachaSeason.titleZh : state.gachaSeason.titleEn}
                </Text>
                <View style={styles.rankBadge}>
                  <Text style={styles.rankText}>🎟️ {state.gachaState.availableTickets}</Text>
                </View>
              </View>
              <View style={[styles.rowBetween, { marginTop: 6 }]}>
                <Text style={styles.mutedText}>
                  {fmtNum(state.gachaState.stepsIntoCurrentTicket)} / {fmtNum(state.gachaState.effectiveStepsPerDraw)}{' '}
                  {isZh ? '步' : 'steps'}
                </Text>
                <Text style={[styles.mutedText, state.gachaState.starDust >= state.gachaSeason.pityThreshold && { color: COLORS.coral, fontWeight: '800' }]}>
                  ✨ {state.gachaState.starDust}/{state.gachaSeason.pityThreshold}
                  {state.gachaState.starDust >= state.gachaSeason.pityThreshold
                    ? (isZh ? ' (保底就緒!)' : ' (Pity Ready!)')
                    : ''}
                </Text>
              </View>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.min(100, Math.round((state.gachaState.stepsIntoCurrentTicket / Math.max(1, state.gachaState.effectiveStepsPerDraw)) * 100))}%`,
                      backgroundColor: COLORS.coral,
                    },
                  ]}
                />
              </View>
              <TouchableOpacity
                disabled={state.gachaState.availableTickets <= 0 || state.isDrawingGacha}
                style={[styles.primaryBtn, { marginTop: 10 }, state.gachaState.availableTickets <= 0 && styles.disabledBtn]}
                onPress={() => PawPartyBridge.drawGacha()}
              >
                <Text style={styles.primaryBtnText}>
                  {state.isDrawingGacha
                    ? '...'
                    : state.gachaState.availableTickets > 0
                      ? (isZh ? '🎁 抽一次扭蛋 (1 張券)' : '🎁 Draw Gacha (1 Ticket)')
                      : (isZh ? '繼續走路收集抽獎券！' : 'Walk more to earn tickets!')}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Exclusive Pets */}
            {exclusiveSkins.length > 0 && (
              <View style={[styles.card, { marginTop: 10 }]}>
                <Text style={styles.sectionTitle}>✨ {isZh ? '限定專屬' : 'Exclusive'} ({exclusiveSkins.length})</Text>
                <View style={styles.grid4}>
                  {exclusiveSkins.map(sk => {
                    const equipped = state.profile.avatarType === 'preset' && state.profile.avatarId === sk.id;
                    const h = state.gachaState.petHearts[sk.id]?.hearts ?? 0;
                    const rt = RARITY_THEME[sk.rarity] ?? RARITY_THEME.legend;
                    return (
                      <TouchableOpacity
                        key={sk.id}
                        style={[
                          styles.petTile,
                          { backgroundColor: rt.bg, borderColor: rt.border, borderWidth: 1.5 },
                          equipped && styles.petTileActive,
                        ]}
                        onPress={() => setInspectPet(sk)}
                      >
                        <PetSprite avatarType="preset" avatarId={sk.id} frame1Url={sk.frame1Url} frame2Url={sk.frame2Url} size={44} animate={equipped} rarity={sk.rarity} />
                        <Text style={[styles.tileLabel, { color: rt.text }]} numberOfLines={2}>{isZh ? sk.nameZh : sk.nameEn}</Text>
                        <Text style={styles.heartText}>{sk.stars} ♥{h.toFixed(1)}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Current Banner */}
            <View style={[styles.card, { marginTop: 10 }]}>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionTitle}>
                  {state.gachaSeason.themeIcon} {isZh ? '當期扭蛋角色' : 'Current Banner'}
                </Text>
                <View style={styles.chip}>
                  <Text style={styles.chipText}>🔥 {isZh ? '當期 +5%' : 'Featured +5%'}</Text>
                </View>
              </View>
              <View style={styles.grid4}>
                {state.gachaSeason.skins.map(sk => {
                  const unlocked = state.gachaState.unlockedSkinIds.includes(sk.id);
                  const equipped = state.profile.avatarType === 'preset' && state.profile.avatarId === sk.id;
                  const h = state.gachaState.petHearts[sk.id]?.hearts ?? 0;
                  const rt = RARITY_THEME[sk.rarity] ?? RARITY_THEME.common;
                  return (
                    <TouchableOpacity
                      key={sk.id}
                      style={[
                        styles.petTile,
                        unlocked && { backgroundColor: rt.bg, borderColor: rt.border, borderWidth: sk.rarity === 'legend' ? 2 : 1.3 },
                        equipped && styles.petTileActive,
                      ]}
                      onPress={() => {
                        if (unlocked) {
                          setInspectPet(sk);
                        } else {
                          Alert.alert(
                            isZh ? '尚未解鎖' : 'Locked Pet',
                            isZh ? '走路收集抽獎券，來抽扭蛋解鎖這隻可愛角色吧！' : 'Walk to earn tickets and draw Gacha to unlock this pet!',
                          );
                        }
                      }}
                    >
                      <PetSprite
                        avatarType="preset"
                        avatarId={sk.id}
                        frame1Url={sk.frame1Url}
                        frame2Url={sk.frame2Url}
                        size={44}
                        animate={equipped}
                        silhouette={!unlocked}
                        rarity={unlocked ? sk.rarity : undefined}
                      />
                      <Text style={[styles.tileLabel, unlocked && { color: rt.text }]} numberOfLines={2}>
                        {unlocked ? (isZh ? sk.nameZh : sk.nameEn) : '???'}
                      </Text>
                      {unlocked && <Text style={styles.heartText}>{sk.stars} ♥{h.toFixed(1)}</Text>}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* All Unlocked Pets */}
            <View style={[styles.card, { marginTop: 10 }]}>
              <Text style={styles.sectionTitle}>⭐ {isZh ? '已解鎖寵物' : 'Unlocked Pets'} ({allUnlockedSkins.length})</Text>
              {allUnlockedSkins.length === 0 ? (
                <Text style={styles.mutedText}>
                  {isZh ? '尚未抽到扭蛋寵物，先試試抽一次吧！' : 'No gacha pets unlocked yet — try your first draw above!'}
                </Text>
              ) : (
                <View style={styles.grid4}>
                  {allUnlockedSkins.map(sk => {
                    const equipped = state.profile.avatarType === 'preset' && state.profile.avatarId === sk.id;
                    const h = state.gachaState.petHearts[sk.id]?.hearts ?? 0;
                    const rt = RARITY_THEME[sk.rarity] ?? RARITY_THEME.common;
                    return (
                      <TouchableOpacity
                        key={sk.id}
                        style={[
                          styles.petTile,
                          { backgroundColor: rt.bg, borderColor: rt.border, borderWidth: sk.rarity === 'legend' ? 2 : 1.3 },
                          equipped && styles.petTileActive,
                        ]}
                        onPress={() => setInspectPet(sk)}
                      >
                        <PetSprite avatarType="preset" avatarId={sk.id} frame1Url={sk.frame1Url} frame2Url={sk.frame2Url} size={44} animate={equipped} rarity={sk.rarity} />
                        <Text style={[styles.tileLabel, { color: rt.text }]} numberOfLines={2}>{isZh ? sk.nameZh : sk.nameEn}</Text>
                        <Text style={styles.heartText}>{sk.stars} ♥{h.toFixed(1)}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Snacks Bag */}
            <View style={[styles.card, { marginTop: 10 }]}>
              <Text style={styles.sectionTitle}>
                🎒 {isZh ? '點心袋' : 'Snacks Bag'} ({Object.values(state.gachaState.foodInventory).reduce((a, b) => a + b, 0)})
              </Text>
              <Text style={styles.mutedText}>
                {isZh ? '點擊點心可送給好友，或點擊寵物餵食！' : 'Tap a snack to gift a friend, or tap any pet to feed!'}
              </Text>
              {state.foodCatalog.filter(f => (state.gachaState.foodInventory[f.id] ?? 0) > 0).length === 0 ? (
                <Text style={[styles.mutedText, { marginTop: 8 }]}>
                  {isZh ? '點心袋空空的～把寵物養到 3♥ 以上每小時有機會幫忙尋寶喔！' : 'Bag is empty — pets above 3♥ forage snacks every hour!'}
                </Text>
              ) : (
                <View style={styles.grid4}>
                  {state.foodCatalog
                    .filter(f => (state.gachaState.foodInventory[f.id] ?? 0) > 0)
                    .map(f => {
                      const rt = RARITY_THEME[f.rarity] ?? RARITY_THEME.common;
                      return (
                        <TouchableOpacity
                          key={f.id}
                          style={[styles.petTile, { backgroundColor: rt.bg, borderColor: rt.border }]}
                          onPress={() => setGiftFoodId(f.id)}
                        >
                          <Text style={{ fontSize: 22 }}>{f.emoji}</Text>
                          <Text style={[styles.tileLabel, { color: rt.text }]} numberOfLines={2}>{isZh ? f.nameZh : f.nameEn}</Text>
                          <Text style={styles.heartText}>×{state.gachaState.foodInventory[f.id]} (+{f.heartGain}♥)</Text>
                        </TouchableOpacity>
                      );
                    })}
                </View>
              )}
            </View>

            {/* Starter / Basic Pets + Custom Photo Avatar */}
            <View style={[styles.card, { marginTop: 10 }]}>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionTitle}>🐾 {isZh ? '基本角色' : 'Starter Pets'}</Text>
                <TouchableOpacity style={styles.actionPill} onPress={handlePickCustomAvatar}>
                  <Text style={styles.actionPillText}>📷 {isZh ? '自訂頭像' : 'Custom Photo'}</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.grid4}>
                {state.starterPresets.map(pr => {
                  const equipped = state.profile.avatarType === 'preset' && state.profile.avatarId === pr.id;
                  const h = state.gachaState.petHearts[pr.id]?.hearts ?? 3.0;
                  return (
                    <TouchableOpacity
                      key={pr.id}
                      style={[styles.petTile, equipped && styles.petTileActive]}
                      onPress={() =>
                        setInspectPet({
                          id: pr.id,
                          nameEn: pr.label,
                          nameZh: pr.label,
                          rarity: 'common',
                          stars: '',
                          frame1Url: null,
                          frame2Url: null,
                          souvenirPostcardUrl: null,
                          seasonId: 'starter',
                          hasBundledDrawable: true,
                        })
                      }
                    >
                      <PetSprite avatarType="preset" avatarId={pr.id} size={44} animate={equipped} />
                      <Text style={styles.tileLabel} numberOfLines={1}>{pr.label}</Text>
                      <Text style={styles.heartText}>♥{h.toFixed(1)}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </ScrollView>
        )}

        {/* TAB 2: SOCIAL (Moments + Postcards) */}
        {tab === 2 && (
          <View style={{ flex: 1 }}>
            <View style={styles.subTabRow}>
              <TouchableOpacity
                style={[styles.subTabBtn, socialSub === 0 && styles.subTabActive]}
                onPress={() => setSocialSub(0)}
              >
                <Text style={[styles.subTabText, socialSub === 0 && styles.subTabTextActive]}>
                  📢 {isZh ? '朋友圈' : 'Moments'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.subTabBtn, socialSub === 1 && styles.subTabActive]}
                onPress={() => {
                  setSocialSub(1);
                  PawPartyBridge.loadPostcards();
                }}
              >
                <Text style={[styles.subTabText, socialSub === 1 && styles.subTabTextActive]}>
                  ✉️ {isZh ? '明信片' : 'Postcards'}{unreadPostcards > 0 ? ` (${unreadPostcards})` : ''}
                </Text>
              </TouchableOpacity>
            </View>

            {socialSub === 0 ? (
              <ScrollView contentContainerStyle={styles.pad}>
                <View style={[styles.card, styles.rowBetween]}>
                  <Text style={styles.sectionTitle}>📢 {isZh ? '朋友圈' : 'Moments'}</Text>
                  <TouchableOpacity style={styles.smallPrimaryBtn} onPress={() => setShowPostComposer(true)}>
                    <Text style={styles.primaryBtnText}>✏️ {isZh ? '發佈' : 'Post'}</Text>
                  </TouchableOpacity>
                </View>
                {state.bulletinPosts.length === 0 ? (
                  <View style={[styles.card, { marginTop: 10, alignItems: 'center', paddingVertical: 24 }]}>
                    <Text style={{ fontSize: 28 }}>📢</Text>
                    <Text style={[styles.mutedText, { marginTop: 6 }]}>
                      {isZh ? '還沒有動態，發佈第一則散步日記吧！' : 'No moments yet — share your first walk update!'}
                    </Text>
                  </View>
                ) : (
                  state.bulletinPosts.map(post => {
                    const isSelf = post.authorUserId === state.profile.userId;
                    const liked = post.likedBy.includes(state.profile.userId);
                    return (
                      <View key={post.id} style={[styles.card, { marginTop: 10 }]}>
                        <View style={styles.rowBetween}>
                          <View style={[styles.rowCenter, { flex: 1, marginRight: 8 }]}>
                            <PetSprite
                              avatarType={post.authorAvatarType}
                              avatarId={post.authorAvatarId}
                              avatarBase64={post.authorAvatarBase64}
                              frame1Url={post.authorFrame1Url}
                              size={34}
                              animate={false}
                            />
                            <View style={{ marginLeft: 8, flex: 1 }}>
                              <Text style={styles.playerName} numberOfLines={1}>
                                {isSelf ? `${post.authorDisplayName} (${isZh ? '你' : 'You'})` : post.authorDisplayName}
                              </Text>
                              <Text style={styles.rawStepsText}>{formatRelativeTime(post.createdAtMs)}</Text>
                            </View>
                          </View>
                          {isSelf && (
                            <TouchableOpacity onPress={() => PawPartyBridge.deleteBulletinPost(post.id)}>
                              <Text style={{ fontSize: 16 }}>🗑️</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                        {!!post.text && <Text style={styles.postBody}>{post.text}</Text>}
                        {post.attachedPostcard && (
                          <TouchableOpacity onPress={() => setViewingCard(post.attachedPostcard)}>
                            <PostcardView postcard={post.attachedPostcard} mode="card" isZh={isZh} />
                          </TouchableOpacity>
                        )}
                        {/* Quick Emoji Reactions Row + Reply Toggle */}
                        <View style={[styles.rowBetween, { marginTop: 8, flexWrap: 'wrap', gap: 5 }]}>
                          <View style={[styles.rowCenter, { flexWrap: 'wrap', gap: 5 }]}>
                            {REACTION_EMOJIS.map(em => {
                              const users =
                                post.reactions?.[em] ??
                                (em === '❤️' ? post.likedBy : []);
                              const reacted = users.includes(state.profile.userId);
                              return (
                                <TouchableOpacity
                                  key={em}
                                  style={[styles.reactionPill, reacted && styles.reactionPillActive]}
                                  onPress={() => PawPartyBridge.toggleBulletinReaction(post.id, em)}
                                >
                                  <Text style={[styles.reactionText, reacted && styles.reactionTextActive]}>
                                    {em}{users.length > 0 ? ` ${users.length}` : ''}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                          <TouchableOpacity
                            style={styles.reactionPill}
                            onPress={() => {
                              setCommentPostId(commentPostId === post.id ? null : post.id);
                              setCommentDraft('');
                            }}
                          >
                            <Text style={styles.reactionText}>
                              💬 {(post.comments?.length ?? 0) > 0 ? post.comments!.length : (isZh ? '留言' : 'Reply')}
                            </Text>
                          </TouchableOpacity>
                        </View>

                        {/* Comments List */}
                        {(post.comments?.length ?? 0) > 0 && (
                          <View style={styles.commentsBox}>
                            {post.comments!.map(c => (
                              <View key={c.id} style={[styles.rowBetween, { marginTop: 4 }]}>
                                <Text style={[styles.commentLine, { flex: 1 }]}>
                                  <Text style={styles.commentAuthor}>{c.authorDisplayName}: </Text>
                                  {c.text}
                                </Text>
                                {c.authorUserId === state.profile.userId && (
                                  <TouchableOpacity onPress={() => PawPartyBridge.deleteBulletinComment(post.id, c.id)}>
                                    <Text style={{ fontSize: 11, marginLeft: 6 }}>✕</Text>
                                  </TouchableOpacity>
                                )}
                              </View>
                            ))}
                          </View>
                        )}

                        {/* Inline 1-Line Reply Composer */}
                        {commentPostId === post.id && (
                          <View style={[styles.rowCenter, { marginTop: 8, gap: 6 }]}>
                            <TextInput
                              style={[styles.input, { flex: 1, paddingVertical: 6, fontSize: 12 }]}
                              value={commentDraft}
                              onChangeText={setCommentDraft}
                              placeholder={isZh ? '寫一句回覆...' : 'Write a short reply...'}
                              maxLength={80}
                            />
                            <TouchableOpacity
                              disabled={commentDraft.trim().length === 0}
                              style={[styles.smallPrimaryBtn, commentDraft.trim().length === 0 && styles.disabledBtn]}
                              onPress={() => {
                                PawPartyBridge.addBulletinComment(post.id, commentDraft);
                                setCommentDraft('');
                                setCommentPostId(null);
                              }}
                            >
                              <Text style={styles.primaryBtnText}>{isZh ? '送出' : 'Send'}</Text>
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    );
                  })
                )}
              </ScrollView>
            ) : (
              <ScrollView contentContainerStyle={styles.pad}>
                <View style={[styles.card, styles.rowBetween, { marginBottom: 10 }]}>
                  <Text style={styles.sectionTitle}>✉️ {isZh ? '我的明信片' : 'My Postcards'}</Text>
                  <TouchableOpacity
                    style={styles.smallPrimaryBtn}
                    onPress={() => {
                      const defaultTarget = roomFriends[0]?.userId ?? players[0]?.userId ?? '';
                      const defaultMessenger = messengerCandidates[0]?.id ?? 'shiba';
                      setPcTargetUid(defaultTarget);
                      setPcMessengerId(defaultMessenger);
                      setPcPhotoBase64(null);
                      setPcMessage('');
                      setShowSendPostcard(true);
                    }}
                  >
                    <Text style={styles.primaryBtnText}>✉️ {isZh ? '寄明信片' : 'Send'}</Text>
                  </TouchableOpacity>
                </View>
                {combinedPostcards.length === 0 ? (
                  <View style={[styles.card, { alignItems: 'center', paddingVertical: 24 }]}>
                    <Text style={{ fontSize: 28 }}>✉️</Text>
                    <Text style={[styles.mutedText, { textAlign: 'center', marginTop: 6 }]}>
                      {isZh ? '還沒有明信片！把寵物養到 5♥ 或和朋友互寄明信片吧。' : 'No postcards yet! Raise a pet to 5♥ or send one to a friend.'}
                    </Text>
                  </View>
                ) : (
                  combinedPostcards.map(({ card: pc, inTransit }) => {
                    const isPinned = state.gachaState.showoffPostcardIds.includes(pc.id);
                    return (
                      <TouchableOpacity key={pc.id} style={[styles.card, { marginBottom: 10 }]} onPress={() => setViewingCard(pc)}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.playerName} numberOfLines={1}>
                            {inTransit
                              ? (isZh ? `✈️ 寄送中給 ${pc.toDisplayName}` : `✈️ In transit to ${pc.toDisplayName}`)
                              : pc.isSouvenir
                                ? '⭐ 5♥ Souvenir'
                                : `✉️ ${pc.fromDisplayName}`}
                            {isPinned ? ' 📌' : ''}
                          </Text>
                          <Text style={styles.rawStepsText}>{formatRelativeTime(pc.createdAtMs)}</Text>
                        </View>
                        <PostcardView postcard={pc} mode="card" isZh={isZh} />
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>
            )}
          </View>
        )}

        {/* TAB 3: HISTORY */}
        {tab === 3 && (
          <View style={{ flex: 1 }}>
            <View style={styles.subTabRow}>
              <TouchableOpacity
                style={[styles.subTabBtn, historySub === 0 && styles.subTabActive]}
                onPress={() => setHistorySub(0)}
              >
                <Text style={[styles.subTabText, historySub === 0 && styles.subTabTextActive]}>
                  🏆 {isZh ? '每週排名' : 'Weekly Ranks'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.subTabBtn, historySub === 1 && styles.subTabActive]}
                onPress={() => {
                  setHistorySub(1);
                  PawPartyBridge.loadDailyHistory(dailyRange);
                }}
              >
                <Text style={[styles.subTabText, historySub === 1 && styles.subTabTextActive]}>
                  📊 {isZh ? '我的每日步數' : 'My Daily Steps'}
                </Text>
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.pad}>
              {historySub === 0 ? (
                (state.roomHistory?.weeks ?? []).length === 0 ? (
                  <View style={[styles.card, { alignItems: 'center', paddingVertical: 24 }]}>
                    <Text style={{ fontSize: 28 }}>🏆</Text>
                    <Text style={[styles.mutedText, { marginTop: 6 }]}>
                      {isZh ? '目前還沒有歷史週榜紀錄喔！' : 'No past weekly rankings yet!'}
                    </Text>
                  </View>
                ) : (
                  (state.roomHistory?.weeks ?? []).map(w => (
                    <View key={w.weekStart} style={[styles.card, { marginBottom: 10 }]}>
                      <Text style={styles.sectionTitle}>📅 {w.weekStart} ~ {w.weekEnd}</Text>
                      {(w.rankings ?? []).map(r => {
                        const live = players.find(p => p.userId === r.userId);
                        const isSelf = r.userId === state.profile.userId;
                        const medal = r.rank === 1 ? '👑' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : `#${r.rank}`;
                        return (
                          <View key={r.userId} style={[styles.rowBetween, styles.historyRow]}>
                            <View style={[styles.rowCenter, { flex: 1, marginRight: 8 }]}>
                              <View style={[styles.rankBadge, { minWidth: 34, alignItems: 'center', backgroundColor: rankBadgeBg(r.rank) }]}>
                                <Text style={styles.rankText}>{medal}</Text>
                              </View>
                              <PetSprite
                                avatarType={live ? live.avatarType : (r.avatarType || 'preset')}
                                avatarId={live ? live.avatarId : (r.avatarId || 'shiba')}
                                avatarBase64={live ? live.avatarBase64 : null}
                                frame1Url={live ? live.avatarFrame1Url : r.avatarFrame1Url}
                                frame2Url={live ? live.avatarFrame2Url : null}
                                size={32}
                                animate={false}
                              />
                              <Text style={[styles.playerName, { marginLeft: 8, flexShrink: 1 }]} numberOfLines={1}>
                                {isSelf ? `${r.displayName} (${isZh ? '你' : 'You'})` : r.displayName}
                              </Text>
                            </View>
                            <Text style={[styles.scoreText, r.rank === 1 && { color: COLORS.coral }]}>
                              👣 {fmtNum(r.weeklySteps)}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  ))
                )
              ) : (
                <>
                  <View style={[styles.card, styles.rowBetween, { marginBottom: 10 }]}>
                    <View style={[styles.rowCenter, { flex: 1 }]}>
                      <PetSprite
                        avatarType={state.profile.avatarType}
                        avatarId={state.profile.avatarId}
                        avatarBase64={state.profile.avatarBase64}
                        frame1Url={state.profile.avatarFrame1Url}
                        frame2Url={state.profile.avatarFrame2Url}
                        size={38}
                        animate
                      />
                      <View style={{ marginLeft: 10, flex: 1 }}>
                        <Text style={styles.sectionTitle} numberOfLines={1}>{state.profile.displayName}</Text>
                        <Text style={styles.rawStepsText}>
                          {isZh ? '每日步數趨勢與統計' : 'Daily step trend & summary'}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <DailyStepsChart
                    days={state.dailyHistory?.days ?? []}
                    selectedRange={dailyRange}
                    onSelectRange={days => {
                      setDailyRange(days);
                      PawPartyBridge.loadDailyHistory(days);
                    }}
                    isZh={isZh}
                  />

                  {(state.dailyHistory?.days ?? []).slice(-30).reverse().map(d => (
                    <View key={d.date} style={[styles.card, styles.rowBetween, { marginBottom: 6, paddingVertical: 10 }]}>
                      <Text style={styles.playerName}>{d.steps >= 10_000 ? '🔥' : '🐾'} {d.date}</Text>
                      <Text style={styles.scoreText}>👣 {fmtNum(d.steps)}</Text>
                    </View>
                  ))}
                </>
              )}
            </ScrollView>
          </View>
        )}

        {/* TAB 4: SETTINGS */}
        {tab === 4 && (
          <ScrollView contentContainerStyle={styles.pad}>
            {/* Collapsible About Guide */}
            <TouchableOpacity style={[styles.card, { marginBottom: 10 }]} onPress={() => setShowGuide(v => !v)}>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionTitle}>📖 {isZh ? '玩法說明與關於' : 'How PawParty Works'}</Text>
                <Text style={styles.mutedText}>{showGuide ? '▲' : '▼'}</Text>
              </View>
              {showGuide && (
                <Text style={styles.postBody}>
                  {isZh
                    ? '• 每週競賽：每週日 00:00 台灣時間結算，第一名（2 人以上）獲得 +1 抽。\n• 房間共同目標：全房累積達標，每人獲得 +1 抽與 2 份稀有/史詩點心。\n• 寵物愛心 (0–5♥)：戳一戳、餵點心或一起走路增加愛心，最高 +20% 步數加成。\n• 朋友圈與明信片：分享動態與明信片，養到 5♥ 可獲得專屬風景紀念明信片。'
                    : '• Weekly Race: Resets Sun 00:00 TW; #1 (2+ walkers) earns +1 Gacha pull.\n• Weekly Co-op Goal: Hit the room target together for +1 pull & 2 Rare/Epic snacks.\n• Pet Hearts (0–5♥): Poke, feed snacks, or walk together for up to +20% Party boost.\n• Moments & Postcards: Post updates/cards, and raise any pet to 5♥ for its souvenir card.'}
                </Text>
              )}
            </TouchableOpacity>

            {/* Quick Preferences (Avatar Preview + BGM + Language + Health Connect) */}
            <View style={[styles.card, { marginBottom: 10 }]}>
              <View style={styles.rowBetween}>
                <View style={[styles.rowCenter, { flex: 1 }]}>
                  <PetSprite
                    avatarType={state.profile.avatarType}
                    avatarId={state.profile.avatarId}
                    avatarBase64={state.profile.avatarBase64}
                    frame1Url={state.profile.avatarFrame1Url}
                    frame2Url={state.profile.avatarFrame2Url}
                    size={46}
                    animate
                  />
                  <View style={{ marginLeft: 10, flex: 1 }}>
                    <Text style={styles.sectionTitle} numberOfLines={1}>{state.profile.displayName}</Text>
                    <Text style={styles.rawStepsText}>{stepSourceBadge}</Text>
                  </View>
                </View>
                <TouchableOpacity style={styles.actionPill} onPress={handlePickCustomAvatar}>
                  <Text style={styles.actionPillText}>📷 {isZh ? '換照片' : 'Photo'}</Text>
                </TouchableOpacity>
              </View>
              <View style={[styles.rowBetween, { marginTop: 10, gap: 8 }]}>
                <TouchableOpacity style={[styles.outlineBtn, { flex: 1 }]} onPress={() => PawPartyBridge.toggleBgm()}>
                  <Text style={styles.outlineBtnText}>
                    {state.bgmEnabled ? (isZh ? '🎵 音樂：開' : '🎵 BGM: On') : (isZh ? '🔇 音樂：關' : '🔇 BGM: Off')}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.outlineBtn, { flex: 1 }]} onPress={() => PawPartyBridge.toggleLanguage()}>
                  <Text style={styles.outlineBtnText}>🌐 {isZh ? '切換 English' : 'Switch 中文'}</Text>
                </TouchableOpacity>
              </View>
              {state.stepSourceStatus === 'HEALTH_CONNECT_NEEDS_PERMISSION' && (
                <TouchableOpacity style={[styles.primaryBtn, { marginTop: 8 }]} onPress={() => PawPartyBridge.requestHealthConnect()}>
                  <Text style={styles.primaryBtnText}>{isZh ? '授權 Health Connect' : 'Allow Health Connect'}</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Unified Versions & Updates Card (Content Patch + App Shell) */}
            <View style={[styles.card, { marginBottom: 10 }]}>
              <Text style={styles.sectionTitle}>🔄 {isZh ? '版本與更新' : 'Versions & Updates'}</Text>

              {/* Row 1: Content Patch */}
              <View style={styles.versionRow}>
                <View style={styles.rowBetween}>
                  <Text style={styles.versionLabel}>✨ {isZh ? '遊戲內容 (Content)' : 'Content Patch'}</Text>
                  <View style={styles.versionPill}>
                    <Text style={styles.versionPillText}>
                      v{state.activeJsVersion}{state.isUsingOta ? ' ⚡' : ''}
                    </Text>
                  </View>
                </View>
                <Text style={styles.mutedText}>
                  {isZh ? '介面、活動與修復 — 免重新安裝，點擊即可秒更新。' : 'UI, events & fixes — updates in seconds without reinstalling.'}
                </Text>
                <TouchableOpacity
                  style={[styles.primaryBtn, { marginTop: 8 }]}
                  disabled={checkingOta || applyingOta}
                  onPress={handleManualOtaCheck}
                >
                  <Text style={styles.primaryBtnText}>
                    {checkingOta
                      ? (isZh ? '檢查遊戲內容中...' : 'Checking Content...')
                      : (isZh ? '✨ 檢查遊戲內容更新' : '✨ Check Content Update')}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Row 2: App Shell */}
              <View style={[styles.versionRow, { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: COLORS.border }]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.versionLabel}>📦 {isZh ? '應用程式主體 (App Shell)' : 'App Shell'}</Text>
                  <View style={[styles.versionPill, { backgroundColor: '#F3EEEA' }]}>
                    <Text style={[styles.versionPillText, { color: COLORS.espresso }]}>
                      v{state.nativeVersionName} (#{state.nativeVersionCode})
                    </Text>
                  </View>
                </View>
                <Text style={styles.mutedText}>
                  {isZh ? '底層計步、小工具與系統功能 — 僅偶爾需要更新。' : 'Core Android engine, widgets & sensors — rarely needs updating.'}
                </Text>

                {state.nativeUpdate ? (
                  <View style={styles.shellUpdateBox}>
                    <Text style={styles.playerName}>
                      🎉 {isZh ? `有新版主體 v${state.nativeUpdate.versionName}` : `New App Shell v${state.nativeUpdate.versionName}`}
                    </Text>
                    {!!state.nativeUpdate.releaseNotes && (
                      <Text style={styles.mutedText}>{state.nativeUpdate.releaseNotes}</Text>
                    )}
                    {state.isDownloadingNativeUpdate && (
                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressFill,
                            { width: `${Math.round(Math.max(0, Math.min(1, state.nativeUpdateProgress ?? 0)) * 100)}%`, backgroundColor: COLORS.coral },
                          ]}
                        />
                      </View>
                    )}
                    {!!state.nativeUpdateStatus && <Text style={styles.infoText}>{state.nativeUpdateStatus}</Text>}
                    <TouchableOpacity
                      style={[styles.primaryBtn, { marginTop: 8 }]}
                      disabled={state.isDownloadingNativeUpdate}
                      onPress={() => PawPartyBridge.installNativeApkUpdate()}
                    >
                      <Text style={styles.primaryBtnText}>
                        {state.isDownloadingNativeUpdate
                          ? `${isZh ? '下載中' : 'Downloading'} ${Math.round(Math.max(0, Math.min(1, state.nativeUpdateProgress ?? 0)) * 100)}%`
                          : (isZh ? `⬇️ 下載並安裝主體 v${state.nativeUpdate.versionName}` : `⬇️ Install App Shell v${state.nativeUpdate.versionName}`)}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : fallbackApkUpdate ? (
                  <View style={styles.shellUpdateBox}>
                    <Text style={styles.playerName}>
                      🎉 {isZh ? `有新版主體 v${fallbackApkUpdate.versionName}` : `New App Shell v${fallbackApkUpdate.versionName}`}
                    </Text>
                    {!!fallbackApkUpdate.releaseNotes && (
                      <Text style={styles.mutedText}>{fallbackApkUpdate.releaseNotes}</Text>
                    )}
                    <TouchableOpacity
                      style={[styles.primaryBtn, { marginTop: 8 }]}
                      onPress={() => Linking.openURL(fallbackApkUpdate.downloadUrl)}
                    >
                      <Text style={styles.primaryBtnText}>
                        {isZh ? `⬇️ 下載主體 APK v${fallbackApkUpdate.versionName}` : `⬇️ Download APK v${fallbackApkUpdate.versionName}`}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={[styles.outlineBtn, { marginTop: 8 }]}
                    disabled={checkingShell || state.isCheckingNativeUpdate}
                    onPress={handleManualShellCheck}
                  >
                    <Text style={styles.outlineBtnText}>
                      {checkingShell || state.isCheckingNativeUpdate
                        ? (isZh ? '檢查主體版本中...' : 'Checking App Shell...')
                        : (isZh ? '📦 檢查主體版本更新' : '📦 Check App Shell Update')}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Profile & Room */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>{isZh ? '基本設定與房間' : 'Profile & Room'}</Text>
              <Text style={styles.fieldLabel}>{isZh ? '暱稱' : 'Display Name'}</Text>
              <TextInput style={styles.input} value={editName} onChangeText={setEditName} placeholder="Display Name" maxLength={24} />
              <Text style={styles.fieldLabel}>{isZh ? '房間代碼' : 'Room ID'}</Text>
              <TextInput
                style={styles.input}
                value={editRoom}
                onChangeText={t => setEditRoom(t.toUpperCase())}
                placeholder="Room ID"
                autoCapitalize="characters"
                maxLength={20}
              />
              <Text style={styles.fieldLabel}>{isZh ? '我的 5 句跑步對話' : 'My 5 Running Messages'}</Text>
              {editMsgs.map((m, idx) => (
                <TextInput
                  key={idx}
                  style={[styles.input, { marginTop: 6 }]}
                  value={m}
                  onChangeText={val => setEditMsgs(prev => prev.map((x, i) => (i === idx ? val : x)))}
                  placeholder={`${isZh ? '跑步對話' : 'Message'} ${idx + 1}`}
                  maxLength={40}
                />
              ))}
              <TouchableOpacity
                disabled={state.isLoading || editName.trim().length === 0}
                style={[styles.primaryBtn, { marginTop: 12 }, (state.isLoading || editName.trim().length === 0) && styles.disabledBtn]}
                onPress={() =>
                  PawPartyBridge.updateProfile({
                    displayName: editName.trim(),
                    customMessages: editMsgs,
                    roomId: editRoom.trim(),
                  })
                }
              >
                <Text style={styles.primaryBtnText}>{state.isLoading ? '...' : (isZh ? '儲存設定' : 'Save Settings')}</Text>
              </TouchableOpacity>
              <Text style={[styles.rawStepsText, { textAlign: 'center', marginTop: 10 }]}>
                ID: {state.profile.userId.slice(0, 12)}
              </Text>
            </View>
          </ScrollView>
        )}
      </View>

      {/* Bottom 5-Tab Navigation Bar */}
      <View style={styles.bottomBar}>
        {[
          { idx: 0, icon: '🏃', label: isZh ? '派對' : 'Party' },
          { idx: 1, icon: '🐾', label: isZh ? '寵物' : 'Pets', badge: state.gachaState.availableTickets },
          { idx: 2, icon: '📢', label: isZh ? '動態' : 'Social', badge: unreadPostcards },
          { idx: 3, icon: '📊', label: isZh ? '紀錄' : 'History' },
          { idx: 4, icon: '⚙️', label: isZh ? '設定' : 'Settings' },
        ].map(item => {
          const active = tab === item.idx;
          return (
            <TouchableOpacity
              key={item.idx}
              style={styles.navItem}
              onPress={() => {
                if (item.idx === tab) return;
                setTab(item.idx);
                if (item.idx === 0) PawPartyBridge.syncSteps();
                if (item.idx === 1) PawPartyBridge.loadGachaData();
                if (item.idx === 2) PawPartyBridge.loadPostcards();
              }}
            >
              <View>
                <Text style={{ fontSize: 18 }}>{item.icon}</Text>
                {!!item.badge && item.badge > 0 && (
                  <View style={styles.navBadge}>
                    <Text style={styles.navBadgeText}>{item.badge > 99 ? '99+' : item.badge}</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.navLabel, active && styles.navLabelActive]}>{item.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Pet Care Modal (Poke / Feed Snacks / Equip) */}
      <Modal visible={!!inspectPet} transparent animationType="fade" onRequestClose={() => setInspectPet(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, inspectPet && { borderWidth: 2, borderColor: (RARITY_THEME[inspectPet.rarity] ?? RARITY_THEME.common).border }]}>
            <ScrollView style={{ width: '100%' }} contentContainerStyle={{ alignItems: 'center' }} showsVerticalScrollIndicator={false}>
              {inspectPet && (() => {
                const ph = state.gachaState.petHearts[inspectPet.id];
                const hearts = ph?.hearts ?? (inspectPet.seasonId === 'starter' ? 3.0 : 0);
                const boost = ph?.boostPercent ?? 0;
                const equipped = state.profile.avatarType === 'preset' && state.profile.avatarId === inspectPet.id;
                const rt = RARITY_THEME[inspectPet.rarity] ?? RARITY_THEME.common;
                const ownedSnacks = state.foodCatalog.filter(f => (state.gachaState.foodInventory[f.id] ?? 0) > 0);
                const fullHearts = Math.floor(hearts);
                const heartIcons = '♥'.repeat(fullHearts) + '♡'.repeat(Math.max(0, 5 - fullHearts));
                return (
                  <>
                    <View style={[styles.chip, { backgroundColor: rt.bg, borderWidth: 1, borderColor: rt.border }]}>
                      <Text style={[styles.chipText, { color: rt.text }]}>
                        {isZh ? rt.labelZh : rt.labelEn} {inspectPet.stars}
                      </Text>
                    </View>
                    <Text style={[styles.roomTitle, { marginTop: 6 }]}>
                      {isZh ? inspectPet.nameZh : inspectPet.nameEn}
                    </Text>
                    <Text style={[styles.mutedText, { color: boost > 0 ? '#157A5C' : boost < 0 ? '#C0392B' : COLORS.muted, fontWeight: '700' }]}>
                      {isZh ? '派對步數加成' : 'Party Step Boost'}: {boost > 0 ? `+${boost}%` : `${boost}%`}
                      {ph?.inCurrentBanner ? (isZh ? ' (含當期 +5% 🔥)' : ' (incl. Featured +5% 🔥)') : ''}
                    </Text>
                    <TouchableOpacity
                      style={{ marginVertical: 10, alignItems: 'center' }}
                      activeOpacity={0.85}
                      onPress={() => {
                        triggerPokeBounce();
                        if (hearts >= 5.0) {
                          showTimedPokeToast(isZh ? '💖 已經滿心 5.00♥ 啦！' : '💖 Already max 5.00♥!');
                        } else {
                          PawPartyBridge.pokePet(inspectPet.id);
                          const cute = isZh
                            ? ['💖 貼貼！好開心～', '✨ 蹭蹭你～', '💕 喜歡散步！']
                            : ['💖 Yay! So happy~', '✨ Nuzzle~', '💕 Loves walks!'];
                          showTimedPokeToast(cute[Math.floor(Math.random() * cute.length)]);
                        }
                      }}
                    >
                      <Animated.View style={{ transform: [{ scale: pokeScale }] }}>
                        <PetSprite
                          avatarType="preset"
                          avatarId={inspectPet.id}
                          frame1Url={inspectPet.frame1Url}
                          frame2Url={inspectPet.frame2Url}
                          size={108}
                          animate
                          rarity={inspectPet.rarity}
                        />
                      </Animated.View>
                      {!!pokeToast && <Text style={styles.infoText}>{pokeToast}</Text>}
                    </TouchableOpacity>
                    <Text style={[styles.heartText, { fontSize: 13 }]}>
                      {heartIcons}  {hearts.toFixed(2)} / 5.00
                    </Text>
                    <View style={[styles.progressTrack, { width: '100%' }]}>
                      <View style={[styles.progressFill, { width: `${Math.min(100, Math.round((hearts / 5) * 100))}%`, backgroundColor: COLORS.coral }]} />
                    </View>
                    <Text style={[styles.rawStepsText, { textAlign: 'center', marginTop: 6 }]}>
                      {isZh
                        ? '點擊寵物戳戳互動！3♥ 穩定不掉，>3♥ 每日緩慢下降 0.1♥，達 5♥ 解鎖專屬紀念明信片。'
                        : 'Tap pet to poke! Stable at 3♥, gently decays 0.1♥/day above 3♥; reach 5♥ for a souvenir postcard.'}
                    </Text>

                    {/* Feed Snacks Row */}
                    {hearts >= 5.0 ? (
                      <View style={[styles.chip, styles.chipDone, { marginTop: 10 }]}>
                        <Text style={[styles.chipText, styles.chipTextDone]}>🌟 {isZh ? '已滿心 MAX ♥' : 'MAX ♥ Reached!'}</Text>
                      </View>
                    ) : ownedSnacks.length > 0 ? (
                      <View style={{ width: '100%', marginTop: 10 }}>
                        <Text style={[styles.fieldLabel, { marginTop: 0 }]}>
                          🍓 {isZh ? '餵食點心' : 'Feed Snacks'}
                        </Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }}>
                          {ownedSnacks.map(f => (
                            <TouchableOpacity
                              key={f.id}
                              style={[styles.actionPill, { marginRight: 6 }]}
                              onPress={() => {
                                triggerPokeBounce();
                                PawPartyBridge.feedPet(inspectPet.id, f.id);
                                showTimedPokeToast(`${f.emoji} +${f.heartGain}♥ 💖`);
                              }}
                            >
                              <Text style={styles.actionPillText}>
                                {f.emoji} ×{state.gachaState.foodInventory[f.id]} (+{f.heartGain}♥)
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </ScrollView>
                      </View>
                    ) : (
                      <Text style={[styles.mutedText, { marginTop: 8 }]}>
                        {isZh ? '目前沒有點心可餵，戳戳互動或帶去散步也能增加愛心喔！' : 'No snacks in bag — poke or walk together to grow hearts!'}
                      </Text>
                    )}

                    <TouchableOpacity
                      disabled={equipped}
                      style={[styles.primaryBtn, { width: '100%', marginTop: 12 }, equipped && styles.disabledBtn]}
                      onPress={() => {
                        PawPartyBridge.equipAvatar({
                          avatarType: 'preset',
                          avatarId: inspectPet.id,
                          avatarFrame1Url: inspectPet.frame1Url,
                          avatarFrame2Url: inspectPet.frame2Url,
                          displayLabel: isZh ? inspectPet.nameZh : inspectPet.nameEn,
                        });
                        setInspectPet(null);
                      }}
                    >
                      <Text style={styles.primaryBtnText}>
                        {equipped ? (isZh ? '✓ 目前裝備中' : '✓ Equipped') : (isZh ? '換上這隻寵物' : 'Equip Pet')}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.outlineBtn, { width: '100%', marginTop: 8 }]} onPress={() => setInspectPet(null)}>
                      <Text style={styles.outlineBtnText}>{isZh ? '關閉' : 'Close'}</Text>
                    </TouchableOpacity>
                  </>
                );
              })()}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Gift Snack Modal */}
      <Modal visible={!!giftFoodId} transparent animationType="fade" onRequestClose={() => setGiftFoodId(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView style={{ width: '100%' }} contentContainerStyle={{ alignItems: 'center' }}>
              {(() => {
                const food = state.foodCatalog.find(f => f.id === giftFoodId);
                const count = giftFoodId ? (state.gachaState.foodInventory[giftFoodId] ?? 0) : 0;
                return (
                  <>
                    <Text style={styles.sectionTitle}>
                      🎁 {food ? `${food.emoji} ${isZh ? food.nameZh : food.nameEn} (×${count})` : (isZh ? '贈送點心給好友' : 'Gift Snack to Friend')}
                    </Text>
                    {roomFriends.length === 0 ? (
                      <Text style={styles.mutedText}>{isZh ? '房間裡還沒有其他好友喔！' : 'No other friends in room yet!'}</Text>
                    ) : (
                      roomFriends.map(f => (
                        <TouchableOpacity
                          key={f.userId}
                          style={[styles.primaryBtn, { width: '100%', marginTop: 8 }]}
                          onPress={() => {
                            if (giftFoodId) PawPartyBridge.giftSnack(giftFoodId, f.userId, f.displayName);
                            setGiftFoodId(null);
                          }}
                        >
                          <Text style={styles.primaryBtnText}>🎁 {f.displayName}</Text>
                        </TouchableOpacity>
                      ))
                    )}
                    <TouchableOpacity style={[styles.outlineBtn, { width: '100%', marginTop: 10 }]} onPress={() => setGiftFoodId(null)}>
                      <Text style={styles.outlineBtnText}>{isZh ? '取消' : 'Cancel'}</Text>
                    </TouchableOpacity>
                  </>
                );
              })()}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Moments Composer Modal */}
      <Modal visible={showPostComposer} transparent animationType="fade" onRequestClose={() => setShowPostComposer(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView style={{ width: '100%' }} contentContainerStyle={{ alignItems: 'center' }} keyboardShouldPersistTaps="handled">
              <Text style={styles.sectionTitle}>✏️ {isZh ? '發佈朋友圈' : 'New Moment'}</Text>
              <TextInput
                style={[styles.input, { width: '100%', height: 84, textAlignVertical: 'top', marginTop: 8 }]}
                multiline
                value={postText}
                onChangeText={setPostText}
                placeholder={isZh ? '分享今天散步的心情吧...' : "What's on your walk today?"}
                maxLength={280}
              />
              {combinedPostcards.length > 0 && (
                <View style={{ width: '100%', marginTop: 10 }}>
                  <Text style={[styles.fieldLabel, { marginTop: 0 }]}>
                    🖼️ {isZh ? '附加明信片（選填）' : 'Attach Postcard (Optional)'}
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ width: '100%' }}>
                    {combinedPostcards.slice(0, 12).map(({ card: pc }) => {
                      const sel = postAttachCardId === pc.id;
                      return (
                        <TouchableOpacity
                          key={pc.id}
                          style={[styles.attachThumb, sel && styles.petTileActive]}
                          onPress={() => setPostAttachCardId(sel ? null : pc.id)}
                        >
                          <PostcardView postcard={pc} mode="mini" isZh={isZh} />
                          <Text style={[styles.rawStepsText, { marginTop: 2 }]} numberOfLines={1}>
                            {pc.isSouvenir ? '5♥' : pc.fromDisplayName}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}
              {!!state.errorMessage && <Text style={styles.errorText}>{state.errorMessage}</Text>}
              <TouchableOpacity
                disabled={state.isPostingBulletin || (postText.trim().length === 0 && !postAttachCardId)}
                style={[
                  styles.primaryBtn,
                  { width: '100%', marginTop: 12 },
                  (state.isPostingBulletin || (postText.trim().length === 0 && !postAttachCardId)) && styles.disabledBtn,
                ]}
                onPress={async () => {
                  const ok = await PawPartyBridge.postBulletin(postText, postAttachCardId);
                  if (ok) {
                    setPostText('');
                    setPostAttachCardId(null);
                    setShowPostComposer(false);
                  }
                }}
              >
                <Text style={styles.primaryBtnText}>
                  {state.isPostingBulletin ? '...' : (isZh ? '發佈 📢' : 'Post 📢')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.outlineBtn, { width: '100%', marginTop: 8 }]} onPress={() => setShowPostComposer(false)}>
                <Text style={styles.outlineBtnText}>{isZh ? '取消' : 'Cancel'}</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Postcard Viewer Modal */}
      <Modal visible={!!viewingCard} transparent animationType="fade" onRequestClose={() => setViewingCard(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView style={{ width: '100%' }} contentContainerStyle={{ alignItems: 'center' }}>
              {viewingCard && (() => {
                const isPinned = state.gachaState.showoffPostcardIds.includes(viewingCard.id);
                const isOwned = state.receivedPostcards.some(p => p.id === viewingCard.id);
                return (
                  <>
                    <Text style={styles.sectionTitle}>
                      {viewingCard.isSouvenir ? '⭐ 5♥ Souvenir' : `✉️ ${viewingCard.fromDisplayName}`}
                    </Text>
                    <PostcardView postcard={viewingCard} mode="modal" isZh={isZh} />
                    {!!state.infoMessage && <Text style={styles.infoText}>✅ {state.infoMessage}</Text>}
                    {!!state.errorMessage && <Text style={styles.errorText}>⚠️ {state.errorMessage}</Text>}
                    <View style={[styles.rowBetween, { width: '100%', marginTop: 10, gap: 8 }]}>
                      {isOwned && (
                        <TouchableOpacity
                          style={[styles.outlineBtn, { flex: 1 }]}
                          onPress={() => PawPartyBridge.toggleShowoffPostcard(viewingCard.id)}
                        >
                          <Text style={styles.outlineBtnText}>
                            {isPinned ? (isZh ? '📌 取消展示' : '📌 Unpin') : (isZh ? '📌 設為展示' : '📌 Showoff')}
                          </Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        style={[styles.primaryBtn, { flex: 1 }]}
                        onPress={() => PawPartyBridge.savePostcardToGallery(viewingCard.id)}
                      >
                        <Text style={styles.primaryBtnText}>💾 {isZh ? '存到相簿' : 'Save'}</Text>
                      </TouchableOpacity>
                    </View>
                    {isOwned && !viewingCard.isSouvenir && (
                      <TouchableOpacity
                        style={[styles.outlineBtn, { width: '100%', marginTop: 8, borderColor: '#F3C5C5' }]}
                        onPress={() => {
                          PawPartyBridge.deletePostcard(viewingCard.id);
                          setViewingCard(null);
                        }}
                      >
                        <Text style={[styles.outlineBtnText, { color: '#C0392B' }]}>
                          🗑️ {isZh ? '刪除明信片' : 'Delete Postcard'}
                        </Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity style={[styles.outlineBtn, { width: '100%', marginTop: 8 }]} onPress={() => setViewingCard(null)}>
                      <Text style={styles.outlineBtnText}>{isZh ? '關閉' : 'Close'}</Text>
                    </TouchableOpacity>
                  </>
                );
              })()}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Send Photo Postcard Modal (visual pet picker + live preview + scrollable with keyboard) */}
      <Modal visible={showSendPostcard} transparent animationType="fade" onRequestClose={() => setShowSendPostcard(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView style={{ width: '100%' }} contentContainerStyle={{ alignItems: 'center' }} keyboardShouldPersistTaps="handled">
              <Text style={styles.sectionTitle}>✉️ {isZh ? '製作並寄送明信片' : 'Create & Send Postcard'}</Text>
              <Text style={styles.mutedText}>
                {isZh ? '照片會與當期邊框、郵戳和信差寵物合成為一張完整明信片圖片！' : 'Photo is baked with the banner frame, stamp & messenger pet into one standalone picture!'}
              </Text>

              <Text style={[styles.fieldLabel, { alignSelf: 'flex-start' }]}>{isZh ? '收件人' : 'Recipient'}</Text>
              {players.length === 0 ? (
                <Text style={styles.errorText}>{isZh ? '目前房間無可寄送成員' : 'No room players available'}</Text>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ width: '100%' }}>
                  {(roomFriends.length > 0 ? roomFriends : players).map(pl => (
                    <TouchableOpacity
                      key={pl.userId}
                      style={[styles.actionPill, { marginRight: 6 }, pcTargetUid === pl.userId && styles.actionPillDone]}
                      onPress={() => setPcTargetUid(pl.userId)}
                    >
                      <Text style={[styles.actionPillText, pcTargetUid === pl.userId && styles.actionPillTextDone]}>
                        {pl.displayName}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}

              <Text style={[styles.fieldLabel, { alignSelf: 'flex-start' }]}>{isZh ? '選擇信差寵物' : 'Messenger Pet'}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ width: '100%' }}>
                {messengerCandidates.map(m => {
                  const sel = (selectedMessenger?.id ?? '') === m.id;
                  return (
                    <TouchableOpacity
                      key={m.id}
                      style={[styles.messengerChip, sel && styles.petTileActive]}
                      onPress={() => setPcMessengerId(m.id)}
                    >
                      <PetSprite avatarType="preset" avatarId={m.id} frame1Url={m.frame1Url} frame2Url={m.frame2Url} size={34} animate={sel} />
                      <Text style={styles.tileLabel} numberOfLines={1}>{m.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <TouchableOpacity
                style={[styles.outlineBtn, { width: '100%', marginTop: 10 }]}
                onPress={async () => {
                  if (state.nativeVersionCode < 70) {
                    Alert.alert(
                      isZh ? '需要更新應用程式主體' : 'App Shell Update Required',
                      isZh
                        ? '相簿選圖合成明信片需要新版應用程式主體 (v4.4+)。請至「設定 → 檢查主體版本更新」安裝！'
                        : 'Photo postcard baking requires App Shell v4.4+. Please go to Settings → Check App Shell Update.',
                    );
                    return;
                  }
                  const b64 = await PawPartyBridge.pickPostcardPhoto();
                  if (b64) setPcPhotoBase64(b64);
                }}
              >
                <Text style={styles.outlineBtnText}>
                  {pcPhotoBase64 ? (isZh ? '🖼️ 已選照片（點擊更換）' : '🖼️ Photo Selected (Tap to Change)') : (isZh ? '📷 從相簿選擇照片' : '📷 Pick Photo from Album')}
                </Text>
              </TouchableOpacity>

              {previewPostcard && <PostcardView postcard={previewPostcard} mode="card" isZh={isZh} />}

              <TextInput
                style={[styles.input, { width: '100%', marginTop: 8 }]}
                value={pcMessage}
                onChangeText={setPcMessage}
                placeholder={isZh ? '寫一句悄悄話（選填）...' : 'Write a short note (optional)...'}
                maxLength={100}
              />

              {!!state.errorMessage && <Text style={styles.errorText}>⚠️ {state.errorMessage}</Text>}

              <TouchableOpacity
                disabled={!pcPhotoBase64 || !selectedPostcardTarget || state.isSendingPostcard || waitingSendPhase !== 'idle'}
                style={[
                  styles.primaryBtn,
                  { width: '100%', marginTop: 10 },
                  (!pcPhotoBase64 || !selectedPostcardTarget || state.isSendingPostcard || waitingSendPhase !== 'idle') && styles.disabledBtn,
                ]}
                onPress={() => {
                  if (!pcPhotoBase64 || !selectedPostcardTarget) return;
                  PawPartyBridge.clearMessages();
                  setState(prev => (prev ? { ...prev, errorMessage: null } : prev));
                  setWaitingSendPhase('pending');
                  PawPartyBridge.sendPostcard({
                    toUserId: selectedPostcardTarget.userId,
                    toDisplayName: selectedPostcardTarget.displayName,
                    messengerSkinId: selectedMessenger?.id ?? 'shiba',
                    photoBase64: pcPhotoBase64,
                    message: pcMessage,
                  });
                }}
              >
                <Text style={styles.primaryBtnText}>
                  {state.isSendingPostcard || waitingSendPhase !== 'idle'
                    ? (isZh ? '合成寄出中...' : 'Baking & Sending...')
                    : (isZh ? '✉️ 合成並寄出' : '✉️ Bake & Send')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.outlineBtn, { width: '100%', marginTop: 8 }]} onPress={() => setShowSendPostcard(false)}>
                <Text style={styles.outlineBtnText}>{isZh ? '取消' : 'Cancel'}</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Incoming Postcard Delivery Modal (Priority Queue #2) */}
      <Modal visible={showDeliveringModal} transparent animationType="fade" onRequestClose={() => {}}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView style={{ width: '100%' }} contentContainerStyle={{ alignItems: 'center' }}>
              {state.deliveringPostcard && (
                <>
                  <View style={[styles.rowCenter, { marginBottom: 6 }]}>
                    <PetSprite
                      avatarType="preset"
                      avatarId={state.deliveringPostcard.messengerSkinId}
                      frame1Url={state.deliveringPostcard.messengerFrame1Url}
                      frame2Url={state.deliveringPostcard.messengerFrame2Url}
                      size={44}
                      animate
                    />
                    <Text style={{ fontSize: 22, marginLeft: 6 }}>💨 ✉️</Text>
                  </View>
                  <Text style={styles.sectionTitle}>
                    {state.deliveringPostcard.isSouvenir
                      ? (isZh ? '5♥ 專屬紀念明信片送達！' : '5♥ Souvenir Postcard Arrived!')
                      : (isZh ? `收到來自 ${state.deliveringPostcard.fromDisplayName} 的明信片！` : `Postcard from ${state.deliveringPostcard.fromDisplayName}!`)}
                  </Text>
                  <PostcardView postcard={state.deliveringPostcard} mode="modal" isZh={isZh} />
                  <TouchableOpacity
                    style={[styles.primaryBtn, { width: '100%', marginTop: 12 }]}
                    onPress={() => PawPartyBridge.acceptDeliveringPostcard()}
                  >
                    <Text style={styles.primaryBtnText}>💖 {isZh ? '收下明信片' : 'Accept Postcard'}</Text>
                  </TouchableOpacity>
                  {!state.deliveringPostcard.isSouvenir && (
                    <TouchableOpacity
                      style={[styles.outlineBtn, { width: '100%', marginTop: 8 }]}
                      onPress={() => PawPartyBridge.declineDeliveringPostcard()}
                    >
                      <Text style={styles.outlineBtnText}>{isZh ? '婉拒退回' : 'Decline'}</Text>
                    </TouchableOpacity>
                  )}
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Gacha Result Modal (Priority Queue #3) */}
      <Modal visible={showGachaModal} transparent animationType="fade" onRequestClose={() => PawPartyBridge.dismissGachaResult()}>
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              state.lastGachaRoll && {
                backgroundColor: (RARITY_THEME[state.lastGachaRoll.skin.rarity] ?? RARITY_THEME.common).bg,
                borderWidth: 2,
                borderColor: (RARITY_THEME[state.lastGachaRoll.skin.rarity] ?? RARITY_THEME.common).border,
              },
            ]}
          >
            {state.lastGachaRoll && (() => {
              const sk = state.lastGachaRoll.skin;
              const rt = RARITY_THEME[sk.rarity] ?? RARITY_THEME.common;
              return (
                <>
                  <Text style={styles.roomTitle}>
                    {state.lastGachaRoll.isNew ? (isZh ? '✨ 獲得新角色！' : '✨ NEW PET!') : (isZh ? '✨ 獲得星星碎片 +1' : '✨ +1 Star Dust')}
                  </Text>
                  {state.lastGachaRoll.guaranteedByPity && (
                    <Text style={[styles.chipText, { marginTop: 4 }]}>🌟 {isZh ? '保底必中未擁有角色！' : 'Pity Guaranteed New Pet!'}</Text>
                  )}
                  <View style={{ marginVertical: 10 }}>
                    <PetSprite
                      avatarType="preset"
                      avatarId={sk.id}
                      frame1Url={sk.frame1Url}
                      frame2Url={sk.frame2Url}
                      size={108}
                      animate
                      rarity={sk.rarity}
                    />
                  </View>
                  <Text style={[styles.sectionTitle, { color: rt.text }]}>
                    {isZh ? sk.nameZh : sk.nameEn} {sk.stars}
                  </Text>
                  <TouchableOpacity
                    style={[styles.primaryBtn, { width: '100%', marginTop: 12 }]}
                    onPress={() => {
                      PawPartyBridge.equipAvatar({
                        avatarType: 'preset',
                        avatarId: sk.id,
                        avatarFrame1Url: sk.frame1Url,
                        avatarFrame2Url: sk.frame2Url,
                        displayLabel: isZh ? sk.nameZh : sk.nameEn,
                      });
                      PawPartyBridge.dismissGachaResult();
                    }}
                  >
                    <Text style={styles.primaryBtnText}>🐾 {isZh ? '立刻裝備！' : 'Equip Now!'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.outlineBtn, { width: '100%', marginTop: 8 }]} onPress={() => PawPartyBridge.dismissGachaResult()}>
                    <Text style={styles.outlineBtnText}>{isZh ? '太棒了！' : 'Awesome!'}</Text>
                  </TouchableOpacity>
                </>
              );
            })()}
          </View>
        </View>
      </Modal>

      {/* Friend Pet Visit Modal (Multi-Tap Pat to Cheer +0.1♥!) */}
      <Modal visible={!!visitFriend} transparent animationType="fade" onRequestClose={() => setVisitFriend(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {visitFriend && (() => {
              const alreadyCheered = state.cheeredTodayIds.includes(visitFriend.userId);
              const targetPats = 3;
              return (
                <>
                  <Text style={styles.roomTitle}>
                    🐾 {isZh ? `拜訪 ${visitFriend.displayName} 的夥伴` : `Visiting ${visitFriend.displayName}'s Pet`}
                  </Text>
                  <Text style={styles.mutedText}>
                    👣 {fmtNum(visitFriend.weeklySteps)} {isZh ? '本週分數' : 'weekly score'}
                    {(visitFriend.walkStreak ?? 0) > 0 ? ` · 🔥 ${visitFriend.walkStreak}d` : ''}
                  </Text>
                  <TouchableOpacity
                    style={{ marginVertical: 12, alignItems: 'center' }}
                    activeOpacity={0.85}
                    onPress={() => {
                      triggerPokeBounce();
                      const cute = isZh
                        ? ['💖 摸摸頭！好開心～', '✨ 搖尾巴中～', '🐾 加油加油！']
                        : ['💖 Pat pat! So happy~', '✨ Wagging happily~', '🐾 You got this!'];
                      if (alreadyCheered) {
                        showTimedPokeToast(cute[Math.floor(Math.random() * cute.length)]);
                      } else {
                        const next = visitPats + 1;
                        setVisitPats(next);
                        if (next >= targetPats) {
                          PawPartyBridge.cheerFriend(visitFriend.userId, visitFriend.displayName);
                          showTimedPokeToast(isZh ? '🎉 加油完成！送出 +0.1♥ 💖' : '🎉 Cheered! Sent +0.1♥ 💖');
                        } else {
                          showTimedPokeToast(`${cute[next % cute.length]} (${next}/${targetPats})`);
                        }
                      }
                    }}
                  >
                    <Animated.View style={{ transform: [{ scale: pokeScale }] }}>
                      <PetSprite
                        avatarType={visitFriend.avatarType}
                        avatarId={visitFriend.avatarId}
                        avatarBase64={visitFriend.avatarBase64}
                        frame1Url={visitFriend.avatarFrame1Url}
                        frame2Url={visitFriend.avatarFrame2Url}
                        size={112}
                        animate
                      />
                    </Animated.View>
                    {!!pokeToast && <Text style={styles.infoText}>{pokeToast}</Text>}
                  </TouchableOpacity>

                  {alreadyCheered ? (
                    <View style={[styles.chip, styles.chipDone]}>
                      <Text style={[styles.chipText, styles.chipTextDone]}>
                        ✓ {isZh ? '今天已幫他加油 (+0.1♥)！還可繼續摸摸～' : 'Cheered today (+0.1♥)! Keep patting for fun~'}
                      </Text>
                    </View>
                  ) : (
                    <>
                      <Text style={styles.heartText}>
                        {'💖'.repeat(Math.min(targetPats, visitPats))}{'🤍'.repeat(Math.max(0, targetPats - visitPats))}{' '}
                        {isZh ? `連點寵物 ${targetPats} 次送出每日加油 (+0.1♥)` : `Tap pet ${targetPats} times to send daily Cheer (+0.1♥)`}
                      </Text>
                      <View style={[styles.progressTrack, { width: '100%' }]}>
                        <View
                          style={[
                            styles.progressFill,
                            { width: `${Math.min(100, Math.round((visitPats / targetPats) * 100))}%`, backgroundColor: COLORS.coral },
                          ]}
                        />
                      </View>
                    </>
                  )}
                  <TouchableOpacity style={[styles.outlineBtn, { width: '100%', marginTop: 14 }]} onPress={() => setVisitFriend(null)}>
                    <Text style={styles.outlineBtnText}>{isZh ? '關閉' : 'Close'}</Text>
                  </TouchableOpacity>
                </>
              );
            })()}
          </View>
        </View>
      </Modal>

      {/* Sunday Weekly Recap Modal (Priority Queue #4) */}
      <Modal visible={showWeeklyRecapModal} transparent animationType="fade" onRequestClose={() => PawPartyBridge.dismissWeeklyRecap()}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { borderWidth: 2, borderColor: COLORS.gold }]}>
            <ScrollView style={{ width: '100%' }} contentContainerStyle={{ alignItems: 'center' }}>
              {state.weeklyRecap && (() => {
                const podium = state.weeklyRecap.rankings.slice(0, 3);
                const myEntry = state.weeklyRecap.rankings.find(r => r.userId === state.profile.userId);
                const wonCrown = myEntry?.rank === 1 && state.weeklyRecap.rankings.length >= 2;
                return (
                  <>
                    <Text style={styles.roomTitle}>🏆 {isZh ? '上週派對結算！' : "Last Week's Recap!"}</Text>
                    <Text style={styles.mutedText}>
                      📅 {state.weeklyRecap.weekStart} ~ {state.weeklyRecap.weekEnd}
                    </Text>
                    {wonCrown && (
                      <View style={[styles.chip, { marginTop: 8 }]}>
                        <Text style={styles.chipText}>👑 {isZh ? '恭喜奪冠！獲得 +1 抽獎券 🎟️' : 'You won #1! Earned +1 Gacha Ticket 🎟️'}</Text>
                      </View>
                    )}
                    <View style={{ width: '100%', marginTop: 10 }}>
                      {podium.map(r => {
                        const live = players.find(p => p.userId === r.userId);
                        const medal = r.rank === 1 ? '👑' : r.rank === 2 ? '🥈' : '🥉';
                        return (
                          <View key={r.userId} style={[styles.rowBetween, styles.eventRow]}>
                            <View style={[styles.rowCenter, { flex: 1, marginRight: 8 }]}>
                              <View style={[styles.rankBadge, { minWidth: 32, alignItems: 'center', backgroundColor: rankBadgeBg(r.rank) }]}>
                                <Text style={styles.rankText}>{medal}</Text>
                              </View>
                              <PetSprite
                                avatarType={live ? live.avatarType : (r.avatarType || 'preset')}
                                avatarId={live ? live.avatarId : (r.avatarId || 'shiba')}
                                avatarBase64={live ? live.avatarBase64 : null}
                                frame1Url={live ? live.avatarFrame1Url : r.avatarFrame1Url}
                                frame2Url={live ? live.avatarFrame2Url : null}
                                size={34}
                                animate
                              />
                              <Text style={[styles.playerName, { marginLeft: 8, flexShrink: 1 }]} numberOfLines={1}>
                                {r.displayName}
                              </Text>
                            </View>
                            <Text style={[styles.scoreText, r.rank === 1 && { color: COLORS.coral }]}>
                              👣 {fmtNum(r.weeklySteps)}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                    <TouchableOpacity
                      style={[styles.primaryBtn, { width: '100%', marginTop: 14 }]}
                      onPress={() => PawPartyBridge.dismissWeeklyRecap()}
                    >
                      <Text style={styles.primaryBtnText}>{isZh ? '開始新的一週！🐾' : 'Start New Week! 🐾'}</Text>
                    </TouchableOpacity>
                  </>
                );
              })()}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Foraged Snacks Discovery Modal (Priority Queue #5) */}
      <Modal visible={showForageModal} transparent animationType="fade" onRequestClose={() => PawPartyBridge.dismissForageDrops()}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView style={{ width: '100%' }} contentContainerStyle={{ alignItems: 'center' }}>
              <Text style={styles.sectionTitle}>🍓 {isZh ? '寵物尋寶找到點心！' : 'Your Pets Found Snacks!'}</Text>
              {(state.recentForageDrops ?? []).map((d, idx) => {
                const sk = allUnlockedSkins.find(s => s.id === d.skinId);
                return (
                  <View key={`${d.skinId}_${d.foodId}_${idx}`} style={[styles.rowCenter, styles.eventRow]}>
                    <PetSprite
                      avatarType="preset"
                      avatarId={d.skinId}
                      frame1Url={sk?.frame1Url ?? null}
                      frame2Url={sk?.frame2Url ?? null}
                      rarity={sk?.rarity}
                      size={34}
                      animate
                    />
                    <Text style={[styles.postBody, { marginTop: 0, marginLeft: 8, flex: 1 }]}>
                      {d.emoji} {isZh ? `${d.petName} 撿到了 ${d.nameZh}！` : `${d.petName} found ${d.nameEn}!`}
                    </Text>
                  </View>
                );
              })}
              <TouchableOpacity style={[styles.primaryBtn, { width: '100%', marginTop: 12 }]} onPress={() => PawPartyBridge.dismissForageDrops()}>
                <Text style={styles.primaryBtnText}>{isZh ? '收進點心袋 🎒' : 'Put in Bag 🎒'}</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Social Inbox Modal (Priority Queue #5) */}
      <Modal visible={showSocialInboxModal} transparent animationType="fade" onRequestClose={() => PawPartyBridge.dismissSocialInbox()}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView style={{ width: '100%' }} contentContainerStyle={{ alignItems: 'center' }}>
              <Text style={styles.sectionTitle}>🎉 {isZh ? '收到加油與禮物！' : 'Cheers & Gifts!'}</Text>
              {state.incomingSocialEvents.map(ev => {
                const food = ev.foodId ? state.foodCatalog.find(f => f.id === ev.foodId) : null;
                return (
                  <Text key={ev.id} style={[styles.postBody, { marginTop: 6 }]}>
                    {ev.type === 'cheer'
                      ? (isZh ? `👏 ${ev.fromDisplayName} 幫你加油！寵物 +0.1♥ 💖` : `👏 ${ev.fromDisplayName} cheered for you! Pet +0.1♥ 💖`)
                      : food
                        ? (isZh ? `🎁 ${ev.fromDisplayName} 送了你 ${food.emoji} ${food.nameZh}！` : `🎁 ${ev.fromDisplayName} gifted you ${food.emoji} ${food.nameEn}!`)
                        : (isZh ? `🎁 ${ev.fromDisplayName} 送了你一份點心！` : `🎁 ${ev.fromDisplayName} gifted you a snack!`)}
                  </Text>
                );
              })}
              <TouchableOpacity style={[styles.primaryBtn, { width: '100%', marginTop: 12 }]} onPress={() => PawPartyBridge.dismissSocialInbox()}>
                <Text style={styles.primaryBtnText}>{isZh ? '太棒了！' : 'Awesome!'}</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Kicked from Room Anonymous Notice (Priority Queue #1) */}
      <Modal visible={showKickedModal} transparent animationType="fade" onRequestClose={() => PawPartyBridge.dismissKickedNotice()}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>{isZh ? '已被移出房間' : 'Removed from Room'}</Text>
            <Text style={[styles.postBody, { marginTop: 8 }]}>
              {isZh
                ? `你已被移出房間 ${state.kickedFromRoomId}，需等待 7 天後才能重新加入。你也可以隨時在設定頁面加入其他房間。`
                : `You have been removed from Room ${state.kickedFromRoomId} and can rejoin after 7 days. You can join another room anytime in Settings.`}
            </Text>
            <TouchableOpacity style={[styles.primaryBtn, { width: '100%', marginTop: 12 }]} onPress={() => PawPartyBridge.dismissKickedNotice()}>
              <Text style={styles.primaryBtnText}>{isZh ? '知道了' : 'OK'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.bg },
  pad: { padding: 14, paddingBottom: 24 },
  otaBanner: { backgroundColor: COLORS.coral, paddingVertical: 8, paddingHorizontal: 14, alignItems: 'center' },
  otaBannerText: { color: '#FFF', fontWeight: '800', fontSize: 12 },
  toastBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#E1F7EE', paddingVertical: 7, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: '#C5EBDC' },
  toastBarError: { backgroundColor: '#FDECEC', borderBottomColor: '#F5C6C6' },
  toastText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#157A5C' },
  toastTextError: { color: '#C0392B' },
  toastDismiss: { marginLeft: 10, fontSize: 12, fontWeight: '800', color: '#157A5C' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  brandCircle: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  brandTitle: { fontSize: 19, fontWeight: '800', color: COLORS.espresso },
  versionPill: { marginLeft: 6, backgroundColor: COLORS.peach, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 2 },
  versionPillText: { fontSize: 10, fontWeight: '800', color: COLORS.coral },
  iconPill: { backgroundColor: '#FFF', borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, paddingHorizontal: 8, paddingVertical: 5, marginLeft: 5 },
  iconPillText: { fontSize: 11, fontWeight: '700', color: COLORS.coral },
  card: { backgroundColor: COLORS.card, borderRadius: 20, padding: 14, borderWidth: 1, borderColor: COLORS.border },
  roomCardHighlight: { backgroundColor: '#FFFBF6', borderColor: '#F7D4BE' },
  selfCard: { borderColor: COLORS.coral, borderWidth: 1.6, backgroundColor: '#FFFBF7' },
  roomTitle: { fontSize: 17, fontWeight: '800', color: COLORS.espresso },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.espresso },
  mutedText: { fontSize: 12, color: COLORS.muted, marginTop: 4 },
  infoText: { fontSize: 12, color: '#1F8A68', fontWeight: '700', marginTop: 6 },
  errorText: { fontSize: 12, color: '#C0392B', fontWeight: '700', marginTop: 6 },
  statusChip: { backgroundColor: '#F5EFE9', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  statusChipText: { fontSize: 10, fontWeight: '800', color: COLORS.espresso },
  countdownText: { fontSize: 11, fontWeight: '800', color: COLORS.coral },
  chip: { backgroundColor: COLORS.peach, borderRadius: 9, paddingHorizontal: 8, paddingVertical: 3 },
  chipDone: { backgroundColor: '#E1F7EE' },
  chipText: { fontSize: 10, fontWeight: '800', color: COLORS.coral },
  chipTextDone: { color: '#157A5C' },
  progressTrack: { height: 10, backgroundColor: COLORS.track, borderRadius: 6, overflow: 'hidden', marginTop: 8 },
  progressFill: { height: 10, backgroundColor: COLORS.gold, borderRadius: 6 },
  rankBadge: { backgroundColor: COLORS.gold, borderRadius: 9, paddingHorizontal: 8, paddingVertical: 3, marginRight: 8 },
  rankText: { fontSize: 12, fontWeight: '800', color: COLORS.espresso },
  playerName: { fontSize: 14, fontWeight: '700', color: COLORS.espresso },
  scoreText: { fontSize: 15, fontWeight: '800', color: COLORS.espresso },
  boostBadge: { marginLeft: 5, backgroundColor: '#E1F7EE', borderRadius: 7, paddingHorizontal: 5, paddingVertical: 1 },
  boostNeg: { backgroundColor: '#FDECEC' },
  boostText: { fontSize: 10, fontWeight: '800', color: '#157A5C' },
  boostTextNeg: { color: '#C0392B' },
  streakBadge: { marginLeft: 6, backgroundColor: '#FFF0E0', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  streakText: { fontSize: 10, fontWeight: '800', color: '#D95D24' },
  petTapHint: { fontSize: 9, fontWeight: '800', color: COLORS.coral, marginTop: -2 },
  reactionPill: { backgroundColor: '#FAF4EE', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: '#EFE4DA' },
  reactionPillActive: { backgroundColor: COLORS.peach, borderColor: COLORS.coral },
  reactionText: { fontSize: 11, fontWeight: '700', color: COLORS.espresso },
  reactionTextActive: { color: COLORS.coral, fontWeight: '800' },
  commentsBox: { marginTop: 8, backgroundColor: '#FAF6F2', borderRadius: 12, padding: 8 },
  commentLine: { fontSize: 12, color: COLORS.espresso, lineHeight: 16 },
  commentAuthor: { fontWeight: '800', color: COLORS.espresso },
  rawStepsText: { fontSize: 10, color: COLORS.muted },
  actionPill: { backgroundColor: COLORS.peach, borderRadius: 11, paddingHorizontal: 8, paddingVertical: 4 },
  actionPillDone: { backgroundColor: '#E1F7EE' },
  actionPillText: { fontSize: 11, fontWeight: '800', color: COLORS.coral },
  actionPillTextDone: { color: '#157A5C' },
  kickPill: { marginLeft: 5, backgroundColor: '#F5F1ED', borderRadius: 11, paddingHorizontal: 7, paddingVertical: 4 },
  kickPillVoted: { backgroundColor: '#FDECEC' },
  kickPillText: { fontSize: 11, fontWeight: '700', color: COLORS.muted },
  trackArea: { marginTop: 8 },
  grid4: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8, gap: 6 },
  petTile: { width: '23.3%', backgroundColor: '#FAF6F2', borderRadius: 14, padding: 6, alignItems: 'center', borderWidth: 1, borderColor: '#EBE2D9' },
  attachThumb: { marginRight: 8, padding: 4, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', backgroundColor: '#FFF' },
  messengerChip: { width: 64, marginRight: 6, padding: 5, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', backgroundColor: '#FAF6F2' },
  historyRow: { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#F6EDE6' },
  eventRow: { width: '100%', backgroundColor: '#FAF4EE', borderRadius: 12, padding: 8, marginTop: 8 },
  fieldLabel: { fontSize: 11, fontWeight: '700', color: COLORS.muted, marginTop: 10, marginBottom: 4 },
  versionRow: { marginTop: 10 },
  versionLabel: { fontSize: 13, fontWeight: '800', color: COLORS.espresso },
  shellUpdateBox: { marginTop: 8, backgroundColor: '#FFF7F2', borderRadius: 14, padding: 10, borderWidth: 1, borderColor: COLORS.coral },
  petTileActive: { borderColor: COLORS.coral, borderWidth: 2, backgroundColor: COLORS.peach },
  tileLabel: { fontSize: 10, fontWeight: '700', color: COLORS.espresso, textAlign: 'center', marginTop: 2 },
  heartText: { fontSize: 10, fontWeight: '700', color: COLORS.coral, marginTop: 2 },
  primaryBtn: { backgroundColor: COLORS.coral, borderRadius: 14, paddingVertical: 11, alignItems: 'center' },
  smallPrimaryBtn: { backgroundColor: COLORS.coral, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 7 },
  disabledBtn: { opacity: 0.45 },
  primaryBtnText: { color: '#FFF', fontWeight: '800', fontSize: 13 },
  outlineBtn: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, paddingVertical: 10, alignItems: 'center' },
  outlineBtnText: { color: COLORS.espresso, fontWeight: '700', fontSize: 13 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: '#FFF', color: COLORS.espresso },
  subTabRow: { flexDirection: 'row', backgroundColor: '#FFF', margin: 12, marginBottom: 4, borderRadius: 14, padding: 4 },
  subTabBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center' },
  subTabActive: { backgroundColor: COLORS.coral },
  subTabText: { fontSize: 13, fontWeight: '800', color: COLORS.muted },
  subTabTextActive: { color: '#FFF' },
  postBody: { fontSize: 14, color: COLORS.espresso, marginTop: 8, lineHeight: 20 },
  bottomBar: { flexDirection: 'row', backgroundColor: '#FFF', borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8 },
  navItem: { flex: 1, alignItems: 'center' },
  navBadge: { position: 'absolute', top: -4, right: -12, backgroundColor: COLORS.coral, borderRadius: 8, minWidth: 16, paddingHorizontal: 4, alignItems: 'center' },
  navBadgeText: { color: '#FFF', fontSize: 9, fontWeight: '800' },
  navLabel: { fontSize: 10, fontWeight: '700', color: COLORS.muted, marginTop: 2 },
  navLabelActive: { color: COLORS.coral, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 18 },
  modalCard: { width: '100%', maxHeight: '86%', backgroundColor: '#FFF', borderRadius: 24, padding: 18, alignItems: 'center' },
});
