import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  Linking,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { PetSprite } from './components/PetSprite';
import { PostcardView } from './components/PostcardView';
import { fetchLatestGithubApkRelease, PawPartyBridge, type FallbackApkRelease } from './nativeBridge';
import type { GachaSkin, OtaCheckResult, PawPartyState, PostcardData } from './types';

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

const fmtNum = (n: number) => Math.max(0, Math.round(n)).toLocaleString('en-US');

export default function App() {
  const [state, setState] = useState<PawPartyState | null>(null);
  const [tab, setTab] = useState<number>(0); // 0=Party, 1=Pets, 2=Social, 3=History, 4=Settings
  const [socialSub, setSocialSub] = useState<number>(0); // 0=Moments, 1=Postcards
  const [historySub, setHistorySub] = useState<number>(0); // 0=Weekly Ranks, 1=My Daily Steps
  const [otaBanner, setOtaBanner] = useState<OtaCheckResult | null>(null);
  const [fallbackApkUpdate, setFallbackApkUpdate] = useState<FallbackApkRelease | null>(null);
  const [checkingOta, setCheckingOta] = useState(false);
  const [applyingOta, setApplyingOta] = useState(false);
  const [checkingShell, setCheckingShell] = useState(false);
  const checkingShellRef = React.useRef(false);
  const shellCheckSawBusy = React.useRef(false);
  const shellCheckTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestStateRef = React.useRef<PawPartyState | null>(null);
  latestStateRef.current = state;

  // Modals
  const [inspectPet, setInspectPet] = useState<GachaSkin | null>(null);
  const [pokeToast, setPokeToast] = useState<string | null>(null);
  const [giftFoodId, setGiftFoodId] = useState<string | null>(null);
  const [showPostComposer, setShowPostComposer] = useState(false);
  const [postText, setPostText] = useState('');
  const [postAttachCardId, setPostAttachCardId] = useState<string | null>(null);
  const [viewingCard, setViewingCard] = useState<PostcardData | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [showSendPostcard, setShowSendPostcard] = useState(false);
  const [pcTargetUid, setPcTargetUid] = useState<string>('');
  const [pcMessengerId, setPcMessengerId] = useState<string>('');
  const [pcPhotoBase64, setPcPhotoBase64] = useState<string | null>(null);
  const [pcMessage, setPcMessage] = useState('');

  // Profile / Setup local form state
  const [editName, setEditName] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [editMsgs, setEditMsgs] = useState<string[]>(['', '', '', '', '']);
  const [setupAvatarId, setSetupAvatarId] = useState('shiba');

    // Confirm OTA bundle booted cleanly only after state is initialized & main UI can render
    useEffect(() => {
      if (state?.initialized) {
        PawPartyBridge.markBootHealthy();
      }
    }, [state?.initialized]);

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

    useEffect(() => {
      PawPartyBridge.getState().then(initial => {
      if (initial) {
        setState(initial);
        setEditName(initial.profile.displayName);
        setEditRoom(initial.profile.roomId);
        setEditMsgs([0, 1, 2, 3, 4].map(i => initial.profile.customMessages[i] ?? ''));
      }
    });

    const unsub = PawPartyBridge.subscribeState(next => {
      setState(next);
    });

    // Check-only OTA availability on launch & on foreground resume (NEVER auto-downloads or auto-updates!)
    let lastOtaCheckMs = Date.now();
    const runSilentOtaCheck = (ver?: string, code?: number) => {
      PawPartyBridge.checkOtaAvailable(ver ?? latestStateRef.current?.activeJsVersion, code ?? latestStateRef.current?.nativeVersionCode)
        .then(res => {
          if (res?.updated) setOtaBanner(res);
        })
        .catch(() => {});
    };
    PawPartyBridge.getState().then(initial => {
      if (initial) {
        runSilentOtaCheck(initial.activeJsVersion, initial.nativeVersionCode);
      } else {
        runSilentOtaCheck();
      }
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

  // Sync profile form when switching to Settings tab
  useEffect(() => {
    if (tab === 4 && state) {
      setEditName(state.profile.displayName);
      setEditRoom(state.profile.roomId);
      setEditMsgs([0, 1, 2, 3, 4].map(i => state.profile.customMessages[i] ?? ''));
    }
    if (tab === 3) {
      PawPartyBridge.loadRoomHistory();
      PawPartyBridge.loadDailyHistory(30);
    }
  }, [tab]);

  const isZh = state?.language === 'zh';

  // Cleanup pending App Shell check timer on unmount
  useEffect(() => {
    return () => {
      if (shellCheckTimer.current) {
        clearTimeout(shellCheckTimer.current);
        shellCheckTimer.current = null;
      }
    };
  }, []);

  // Show a clear popup Alert when manual App Shell update check finishes
  useEffect(() => {
    if (!checkingShell || !state) return;
    if (state.isCheckingNativeUpdate) {
      shellCheckSawBusy.current = true;
      return;
    }
    if (shellCheckSawBusy.current) {
      shellCheckSawBusy.current = false;
      checkingShellRef.current = false;
      setCheckingShell(false);
      if (shellCheckTimer.current) {
        clearTimeout(shellCheckTimer.current);
        shellCheckTimer.current = null;
      }
      if (state.nativeUpdate) {
        Alert.alert(
          isZh ? `📦 有新版主體 v${state.nativeUpdate.versionName}` : `📦 New App Shell v${state.nativeUpdate.versionName}`,
          state.nativeUpdate.releaseNotes ||
            (isZh ? '可直接在下方點擊「下載並安裝主體」進行更新。' : 'Tap "Install App Shell" below to download and install.'),
        );
      } else if (state.errorMessage) {
        Alert.alert(isZh ? '檢查主體版本失敗' : 'App Shell Check Failed', state.errorMessage);
      } else {
        Alert.alert(
          isZh ? '應用程式主體檢查' : 'App Shell Check',
          isZh
            ? `應用程式主體已是最新版本 (v${state.nativeVersionName})！`
            : `App Shell is already up to date (v${state.nativeVersionName})!`,
        );
      }
    }
  }, [checkingShell, state?.isCheckingNativeUpdate, state?.nativeUpdate, state?.infoMessage, state?.errorMessage, state?.nativeVersionName, isZh]);

  const handleManualShellCheck = async () => {
    if (checkingShellRef.current || state?.isCheckingNativeUpdate) return;
    // Older App Shells (< #70, e.g. v4.1) did not expose nativeUpdate/installNativeApkUpdate over the RN bridge,
    // so check GitHub Releases directly in JS and let the user download the new APK in one tap!
    if (state && state.nativeVersionCode < 70) {
      checkingShellRef.current = true;
      setCheckingShell(true);
      try {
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
      } finally {
        checkingShellRef.current = false;
        setCheckingShell(false);
      }
      return;
    }

    checkingShellRef.current = true;
    setCheckingShell(true);
    shellCheckSawBusy.current = false;
    PawPartyBridge.clearMessages();
    PawPartyBridge.checkNativeApkUpdate();
    if (shellCheckTimer.current) clearTimeout(shellCheckTimer.current);
    shellCheckTimer.current = setTimeout(() => {
      shellCheckTimer.current = null;
      if (!checkingShellRef.current) return;
      checkingShellRef.current = false;
      shellCheckSawBusy.current = false;
      setCheckingShell(false);
      const cur = latestStateRef.current;
      const curZh = cur?.language === 'zh';
      if (cur?.nativeUpdate) {
        Alert.alert(
          curZh ? `📦 有新版主體 v${cur.nativeUpdate.versionName}` : `📦 New App Shell v${cur.nativeUpdate.versionName}`,
          cur.nativeUpdate.releaseNotes ||
            (curZh ? '可直接在下方點擊「下載並安裝主體」進行更新。' : 'Tap "Install App Shell" below to download and install.'),
        );
      } else if (cur?.errorMessage) {
        Alert.alert(curZh ? '檢查主體版本失敗' : 'App Shell Check Failed', cur.errorMessage);
      } else {
        Alert.alert(
          curZh ? '應用程式主體檢查' : 'App Shell Check',
          curZh
            ? `應用程式主體已是最新版本 (v${cur?.nativeVersionName ?? ''})！`
            : `App Shell is already up to date (v${cur?.nativeVersionName ?? ''})!`,
        );
      }
    }, 8000);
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
      // Check-only first (never auto-downloads without user confirmation)
      const res =
        (await PawPartyBridge.checkOtaAvailable(state?.activeJsVersion, state?.nativeVersionCode)) ??
        (await PawPartyBridge.checkOtaUpdate());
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
        Alert.alert(
          isZh ? '遊戲內容版本檢查' : 'Content Patch Check',
          isZh ? `遊戲內容已是最新版本 (v${res.version})` : `Content Patch is up to date (v${res.version})`,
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
        <Text style={styles.mutedText}>Loading PawParty v4...</Text>
      </SafeAreaView>
    );
  }

  // Onboarding screen for brand new users
  if (!state.profile.setupComplete) {
    return (
      <SafeAreaView style={styles.container}>
        <ScrollView contentContainerStyle={styles.pad}>
          <Text style={styles.brandTitle}>🐾 {isZh ? '爪步派對' : 'PawParty'} v{state.activeJsVersion}</Text>
          <Text style={styles.mutedText}>
            {isZh ? '建立你的可愛角色並輸入房間代碼（免登入）' : 'Create your cute runner & join a room (no login)'}
          </Text>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{isZh ? '暱稱' : 'Display Name'}</Text>
            <TextInput
              style={styles.input}
              value={editName}
              onChangeText={setEditName}
              placeholder={isZh ? '例如：小明' : 'e.g. Alex'}
            />
            <Text style={[styles.sectionTitle, { marginTop: 12 }]}>{isZh ? '房間代碼' : 'Room ID'}</Text>
            <TextInput
              style={styles.input}
              value={editRoom}
              onChangeText={t => setEditRoom(t.toUpperCase())}
              placeholder="e.g. WALKGROUP"
              autoCapitalize="characters"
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
              style={[styles.primaryBtn, { marginTop: 16 }]}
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
              <Text style={styles.primaryBtnText}>{isZh ? '開始爪步派對！' : 'Start PawParty!'}</Text>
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

  return (
    <SafeAreaView style={styles.container}>
      {/* Real-time Click-to-Update Content Patch Banner (never auto-updates!) */}
      {activeOtaBanner && (
        <TouchableOpacity style={styles.otaBanner} disabled={applyingOta} onPress={handleApplyOtaNow}>
          <Text style={styles.otaBannerText}>
            {applyingOta
              ? (isZh ? `⏳ 正在下載並套用遊戲內容 v${activeOtaBanner.version}...` : `⏳ Downloading Content Patch v${activeOtaBanner.version}...`)
              : (isZh ? `✨ 有新版遊戲內容 v${activeOtaBanner.version} — 點擊立即更新！` : `✨ Content Patch v${activeOtaBanner.version} available — tap to update!`)}
          </Text>
        </TouchableOpacity>
      )}
      {state.nativeUpdate && tab !== 4 && (
        <TouchableOpacity style={[styles.otaBanner, { backgroundColor: COLORS.espresso }]} onPress={() => setTab(4)}>
          <Text style={styles.otaBannerText}>
            📦 {isZh ? `有新版應用程式主體 v${state.nativeUpdate.versionName} — 點擊前往設定更新` : `App Shell v${state.nativeUpdate.versionName} available — tap to update in Settings`}
          </Text>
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

            {/* Room Card */}
            <View style={[styles.card, { marginTop: 10 }]}>
              <Text style={styles.roomTitle}>
                🏃 {isZh ? `房間 ${state.profile.roomId || '—'}` : `Room ${state.profile.roomId || '—'}`}
              </Text>
              {state.roomCurrent && (
                <Text style={styles.mutedText}>
                  👥 {players.length} {isZh ? '位成員' : 'players'} · 📅 {state.roomCurrent.weekStart} ~ {state.roomCurrent.weekEnd}
                </Text>
              )}
              {state.stepSourceStatus === 'HEALTH_CONNECT_NEEDS_PERMISSION' && (
                <TouchableOpacity style={[styles.primaryBtn, { marginTop: 8 }]} onPress={() => PawPartyBridge.requestHealthConnect()}>
                  <Text style={styles.primaryBtnText}>{isZh ? '授權 Health Connect 讀取步數' : 'Allow Health Connect'}</Text>
                </TouchableOpacity>
              )}
              {!!state.infoMessage && <Text style={styles.infoText}>{state.infoMessage}</Text>}
              {!!state.errorMessage && <Text style={styles.errorText}>{state.errorMessage}</Text>}
            </View>

            {/* Weekly Room Co-op Goal */}
            {state.roomCurrent && players.length > 0 && (
              <View style={[styles.card, { marginTop: 10 }]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.sectionTitle}>🏔️ {isZh ? '房間每週共同目標' : 'Weekly Room Goal'}</Text>
                  <View style={styles.chip}>
                    <Text style={styles.chipText}>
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
                      { width: `${Math.min(100, Math.round(state.roomCurrent.coopProgress * 100))}%` },
                    ]}
                  />
                </View>
                <Text style={styles.mutedText}>
                  {fmtNum(state.roomCurrent.coopTotalRawSteps)} / {fmtNum(state.roomCurrent.coopTargetSteps)}{' '}
                  {isZh ? '原始步' : 'raw steps'} ({Math.round(state.roomCurrent.coopProgress * 100)}%)
                </Text>
              </View>
            )}

            {/* Player Race Cards */}
            {players.map(pl => {
              const isSelf = pl.userId === state.profile.userId;
              const pct = Math.min(100, Math.max(4, Math.round((pl.weeklySteps / maxSteps) * 100)));
              const cheered = state.cheeredTodayIds.includes(pl.userId);
              const kickInfo = !isSelf ? state.kickVotesByTarget[pl.userId] : undefined;
              const voteCount = kickInfo?.voteCount ?? 0;
              const votedByMe = kickInfo?.votedByMe ?? false;
              const rankText = pl.rank === 1 ? '👑 #1' : pl.rank === 2 ? '🥈 #2' : pl.rank === 3 ? '🥉 #3' : `#${pl.rank}`;
              const bubbleMsg = pl.customMessages.find(m => m.trim().length > 0) || (pl.rank === 1 ? '✨ #1!' : '🐾 Walking!');

              return (
                <View key={pl.userId} style={[styles.card, { marginTop: 10 }, isSelf && styles.selfCard]}>
                  <View style={styles.rowBetween}>
                    <View style={styles.rowCenter}>
                      <View style={styles.rankBadge}><Text style={styles.rankText}>{rankText}</Text></View>
                      <Text style={styles.playerName} numberOfLines={1}>
                        {isSelf ? `${pl.displayName} (${isZh ? '你' : 'You'})` : pl.displayName}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <View style={styles.rowCenter}>
                        <Text style={styles.scoreText}>{fmtNum(pl.weeklySteps)}</Text>
                        {pl.petBoostPercent !== 0 && (
                          <View style={[styles.boostBadge, pl.petBoostPercent < 0 && styles.boostNeg]}>
                            <Text style={styles.boostText}>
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

                  {/* Speech bubble + Cheer + Anonymous Vote-to-Kick */}
                  <View style={[styles.rowBetween, { marginTop: 6 }]}>
                    <View style={styles.bubble}>
                      <Text style={styles.bubbleText} numberOfLines={1}>{bubbleMsg}</Text>
                    </View>
                    {!isSelf && (
                      <View style={[styles.rowCenter, { marginLeft: 6 }]}>
                        <TouchableOpacity
                          disabled={cheered}
                          style={[styles.actionPill, cheered && styles.actionPillDone]}
                          onPress={() => PawPartyBridge.cheerFriend(pl.userId, pl.displayName)}
                        >
                          <Text style={styles.actionPillText}>
                            {cheered ? (isZh ? '✓ 已加油' : '✓ Cheered') : (isZh ? '👏 加油' : '👏 Cheer')}
                          </Text>
                        </TouchableOpacity>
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

                  {/* Race track with animated running pet */}
                  <View style={styles.trackArea}>
                    <View style={{ marginLeft: `${Math.min(78, pct - 4)}%` }}>
                      <PetSprite
                        avatarType={pl.avatarType}
                        avatarId={pl.avatarId}
                        avatarBase64={pl.avatarBase64}
                        frame1Url={pl.avatarFrame1Url}
                        frame2Url={pl.avatarFrame2Url}
                        size={52}
                        animate
                      />
                    </View>
                    <View style={styles.progressTrack}>
                      <View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: pl.rank === 1 ? COLORS.coral : COLORS.mint }]} />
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
              <Text style={styles.mutedText}>
                {fmtNum(state.gachaState.stepsIntoCurrentTicket)} / {fmtNum(state.gachaState.effectiveStepsPerDraw)}{' '}
                {isZh ? '步' : 'steps'} · ✨ {state.gachaState.starDust}/{state.gachaSeason.pityThreshold}
              </Text>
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

            {!!state.infoMessage && <Text style={[styles.infoText, { marginTop: 8 }]}>{state.infoMessage}</Text>}

            {/* Exclusive Pets */}
            {exclusiveSkins.length > 0 && (
              <View style={[styles.card, { marginTop: 10 }]}>
                <Text style={styles.sectionTitle}>✨ {isZh ? '限定專屬' : 'Exclusive'} ({exclusiveSkins.length})</Text>
                <View style={styles.grid4}>
                  {exclusiveSkins.map(sk => {
                    const equipped = state.profile.avatarId === sk.id;
                    const h = state.gachaState.petHearts[sk.id]?.hearts ?? 0;
                    return (
                      <TouchableOpacity
                        key={sk.id}
                        style={[styles.petTile, equipped && styles.petTileActive]}
                        onPress={() => setInspectPet(sk)}
                      >
                        <PetSprite avatarType="preset" avatarId={sk.id} frame1Url={sk.frame1Url} frame2Url={sk.frame2Url} size={44} animate={equipped} />
                        <Text style={styles.tileLabel} numberOfLines={2}>{isZh ? sk.nameZh : sk.nameEn}</Text>
                        <Text style={styles.heartText}>★★★ ♥{h.toFixed(1)}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Current Banner */}
            <View style={[styles.card, { marginTop: 10 }]}>
              <Text style={styles.sectionTitle}>
                {state.gachaSeason.themeIcon} {isZh ? '當期扭蛋角色' : 'Current Banner'}
              </Text>
              <View style={styles.grid4}>
                {state.gachaSeason.skins.map(sk => {
                  const unlocked = state.gachaState.unlockedSkinIds.includes(sk.id);
                  const equipped = state.profile.avatarId === sk.id;
                  const h = state.gachaState.petHearts[sk.id]?.hearts ?? 0;
                  return (
                    <TouchableOpacity
                      key={sk.id}
                      style={[styles.petTile, equipped && styles.petTileActive]}
                      onPress={() => unlocked && setInspectPet(sk)}
                    >
                      <PetSprite
                        avatarType="preset"
                        avatarId={sk.id}
                        frame1Url={sk.frame1Url}
                        frame2Url={sk.frame2Url}
                        size={44}
                        animate={equipped}
                        silhouette={!unlocked}
                      />
                      <Text style={styles.tileLabel} numberOfLines={2}>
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
              <View style={styles.grid4}>
                {allUnlockedSkins.map(sk => {
                  const equipped = state.profile.avatarId === sk.id;
                  const h = state.gachaState.petHearts[sk.id]?.hearts ?? 0;
                  return (
                    <TouchableOpacity
                      key={sk.id}
                      style={[styles.petTile, equipped && styles.petTileActive]}
                      onPress={() => setInspectPet(sk)}
                    >
                      <PetSprite avatarType="preset" avatarId={sk.id} frame1Url={sk.frame1Url} frame2Url={sk.frame2Url} size={44} animate={equipped} />
                      <Text style={styles.tileLabel} numberOfLines={2}>{isZh ? sk.nameZh : sk.nameEn}</Text>
                      <Text style={styles.heartText}>{sk.stars} ♥{h.toFixed(1)}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Snacks Bag */}
            <View style={[styles.card, { marginTop: 10 }]}>
              <Text style={styles.sectionTitle}>
                🎒 {isZh ? '點心袋' : 'Snacks Bag'} ({Object.values(state.gachaState.foodInventory).reduce((a, b) => a + b, 0)})
              </Text>
              <Text style={styles.mutedText}>
                {isZh ? '點擊點心可送給好友，或點擊寵物餵食！' : 'Tap a snack to gift a friend, or tap any pet to feed!'}
              </Text>
              <View style={styles.grid4}>
                {state.foodCatalog
                  .filter(f => (state.gachaState.foodInventory[f.id] ?? 0) > 0)
                  .map(f => (
                    <TouchableOpacity key={f.id} style={styles.petTile} onPress={() => setGiftFoodId(f.id)}>
                      <Text style={{ fontSize: 22 }}>{f.emoji}</Text>
                      <Text style={styles.tileLabel} numberOfLines={2}>{isZh ? f.nameZh : f.nameEn}</Text>
                      <Text style={styles.heartText}>×{state.gachaState.foodInventory[f.id]}</Text>
                    </TouchableOpacity>
                  ))}
              </View>
            </View>

            {/* Starter / Basic Pets (Always Unlocked) */}
            <View style={[styles.card, { marginTop: 10 }]}>
              <Text style={styles.sectionTitle}>🐾 {isZh ? '基本角色（永久解鎖）' : 'Starter Pets (Always Unlocked)'}</Text>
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
                {state.bulletinPosts.map(post => {
                  const isSelf = post.authorUserId === state.profile.userId;
                  const liked = post.likedBy.includes(state.profile.userId);
                  return (
                    <View key={post.id} style={[styles.card, { marginTop: 10 }]}>
                      <View style={styles.rowBetween}>
                        <View style={styles.rowCenter}>
                          <PetSprite
                            avatarType={post.authorAvatarType}
                            avatarId={post.authorAvatarId}
                            avatarBase64={post.authorAvatarBase64}
                            frame1Url={post.authorFrame1Url}
                            size={34}
                            animate={false}
                          />
                          <View style={{ marginLeft: 8 }}>
                            <Text style={styles.playerName}>{post.authorDisplayName}</Text>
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
                      <TouchableOpacity
                        style={[styles.actionPill, { alignSelf: 'flex-start', marginTop: 8 }]}
                        onPress={() => PawPartyBridge.toggleBulletinLike(post.id)}
                      >
                        <Text style={styles.actionPillText}>
                          {liked ? '❤️' : '🤍'} {post.likedBy.length > 0 ? post.likedBy.length : (isZh ? '讚' : 'Like')}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </ScrollView>
            ) : (
              <ScrollView contentContainerStyle={styles.pad}>
                <View style={[styles.card, styles.rowBetween, { marginBottom: 10 }]}>
                  <Text style={styles.sectionTitle}>✉️ {isZh ? '我的明信片' : 'My Postcards'}</Text>
                  <TouchableOpacity
                    style={styles.smallPrimaryBtn}
                    onPress={() => {
                      const defaultTarget = roomFriends[0]?.userId ?? state.profile.userId;
                      const unusedMessenger =
                        allUnlockedSkins.find(s => s.id !== state.profile.avatarId)?.id ??
                        state.starterPresets.find(s => s.id !== state.profile.avatarId)?.id ??
                        'shiba';
                      setPcTargetUid(defaultTarget);
                      setPcMessengerId(unusedMessenger);
                      setPcPhotoBase64(null);
                      setPcMessage('');
                      setShowSendPostcard(true);
                    }}
                  >
                    <Text style={styles.primaryBtnText}>✉️ {isZh ? '寄明信片' : 'Send'}</Text>
                  </TouchableOpacity>
                </View>
                {state.receivedPostcards.length === 0 ? (
                  <View style={styles.card}>
                    <Text style={styles.mutedText}>
                      {isZh ? '還沒有明信片！把寵物養到 5♥ 或和朋友互寄明信片吧。' : 'No postcards yet! Raise a pet to 5♥ or send one to a friend.'}
                    </Text>
                  </View>
                ) : (
                  state.receivedPostcards.map(pc => {
                    const isPinned = state.gachaState.showoffPostcardIds.includes(pc.id);
                    return (
                      <TouchableOpacity key={pc.id} style={[styles.card, { marginBottom: 10 }]} onPress={() => setViewingCard(pc)}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.playerName}>
                            {pc.isSouvenir ? '⭐ 5♥ Souvenir' : `✉️ ${pc.fromDisplayName}`}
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
                onPress={() => setHistorySub(1)}
              >
                <Text style={[styles.subTabText, historySub === 1 && styles.subTabTextActive]}>
                  📊 {isZh ? '我的每日步數' : 'My Daily Steps'}
                </Text>
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.pad}>
              {historySub === 0
                ? (state.roomHistory?.weeks ?? []).map(w => (
                    <View key={w.weekStart} style={[styles.card, { marginBottom: 10 }]}>
                      <Text style={styles.sectionTitle}>📅 {w.weekStart} ~ {w.weekEnd}</Text>
                      {(w.rankings ?? []).map(r => {
                        const live = players.find(p => p.userId === r.userId);
                        const medal = r.rank === 1 ? '👑' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : `#${r.rank}`;
                        return (
                          <View key={r.userId} style={[styles.rowBetween, { marginTop: 8 }]}>
                            <View style={[styles.rowCenter, { flex: 1, marginRight: 8 }]}>
                              <View style={[styles.rankBadge, { minWidth: 34, alignItems: 'center' }]}>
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
                                {r.displayName}
                              </Text>
                            </View>
                            <Text style={styles.scoreText}>👣 {fmtNum(r.weeklySteps)}</Text>
                          </View>
                        );
                      })}
                    </View>
                  ))
                : (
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
                              {isZh ? '最近 30 天每日步數紀錄' : 'Last 30 days daily steps'}
                            </Text>
                          </View>
                        </View>
                      </View>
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

            {/* Unified Versions & Updates Card (Content Patch + App Shell) */}
            <View style={[styles.card, { marginBottom: 10 }]}>
              <Text style={styles.sectionTitle}>🔄 {isZh ? '版本與更新' : 'Versions & Updates'}</Text>

              {/* Row 1: Content Patch (fast, no reinstall) */}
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
                  disabled={checkingOta}
                  onPress={handleManualOtaCheck}
                >
                  <Text style={styles.primaryBtnText}>
                    {checkingOta
                      ? (isZh ? '檢查遊戲內容中...' : 'Checking Content...')
                      : (isZh ? '✨ 檢查遊戲內容更新' : '✨ Check Content Update')}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Row 2: App Shell (native Android package) */}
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
                            { width: `${Math.round((state.nativeUpdateProgress ?? 0) * 100)}%`, backgroundColor: COLORS.coral },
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
                          ? `${isZh ? '下載中' : 'Downloading'} ${Math.round((state.nativeUpdateProgress ?? 0) * 100)}%`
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
                {!!state.infoMessage && <Text style={styles.infoText}>{state.infoMessage}</Text>}
                {!!state.errorMessage && <Text style={styles.errorText}>{state.errorMessage}</Text>}
              </View>
            </View>

            {/* Profile & Room */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>{isZh ? '基本設定與房間' : 'Profile & Room'}</Text>
              <Text style={styles.fieldLabel}>{isZh ? '暱稱' : 'Display Name'}</Text>
              <TextInput style={styles.input} value={editName} onChangeText={setEditName} placeholder="Display Name" />
              <Text style={styles.fieldLabel}>{isZh ? '房間代碼' : 'Room ID'}</Text>
              <TextInput
                style={styles.input}
                value={editRoom}
                onChangeText={t => setEditRoom(t.toUpperCase())}
                placeholder="Room ID"
                autoCapitalize="characters"
              />
              <Text style={styles.fieldLabel}>{isZh ? '我的 5 句跑步對話' : 'My 5 Running Messages'}</Text>
              {editMsgs.map((m, idx) => (
                <TextInput
                  key={idx}
                  style={[styles.input, { marginTop: 6 }]}
                  value={m}
                  onChangeText={val => setEditMsgs(prev => prev.map((x, i) => (i === idx ? val : x)))}
                  placeholder={`${isZh ? '跑步對話' : 'Message'} ${idx + 1}`}
                />
              ))}
              {!!state.infoMessage && <Text style={styles.infoText}>{state.infoMessage}</Text>}
              {!!state.errorMessage && <Text style={styles.errorText}>{state.errorMessage}</Text>}
              <TouchableOpacity
                style={[styles.primaryBtn, { marginTop: 12 }]}
                onPress={() =>
                  PawPartyBridge.updateProfile({
                    displayName: editName,
                    customMessages: editMsgs,
                    roomId: editRoom,
                  })
                }
              >
                <Text style={styles.primaryBtnText}>{isZh ? '儲存設定' : 'Save Settings'}</Text>
              </TouchableOpacity>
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
                setTab(item.idx);
                PawPartyBridge.clearMessages();
                if (item.idx === 0) PawPartyBridge.syncSteps();
                if (item.idx === 1) PawPartyBridge.loadGachaData();
                if (item.idx === 2) PawPartyBridge.loadPostcards();
              }}
            >
              <Text style={{ fontSize: 18 }}>{item.icon}</Text>
              <Text style={[styles.navLabel, active && styles.navLabelActive]}>
                {item.label}{item.badge && item.badge > 0 ? ` (${item.badge})` : ''}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Pet Care Modal (Poke / Feed Snacks / Equip) */}
      <Modal visible={!!inspectPet} transparent animationType="fade" onRequestClose={() => setInspectPet(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {inspectPet && (() => {
              const ph = state.gachaState.petHearts[inspectPet.id];
              const hearts = ph?.hearts ?? 0;
              const boost = ph?.boostPercent ?? 0;
              const ownedSnacks = state.foodCatalog.filter(f => (state.gachaState.foodInventory[f.id] ?? 0) > 0);
              return (
                <>
                  <Text style={styles.roomTitle}>
                    {isZh ? inspectPet.nameZh : inspectPet.nameEn} {inspectPet.stars}
                  </Text>
                  <Text style={styles.mutedText}>
                    {isZh ? '派對加成' : 'Party Boost'}: {boost > 0 ? `+${boost}%` : `${boost}%`}
                  </Text>
                  <TouchableOpacity
                    style={{ marginVertical: 10, alignItems: 'center' }}
                    onPress={() => {
                      PawPartyBridge.pokePet(inspectPet.id);
                      setPokeToast(isZh ? '💖 貼貼！好開心～' : '💖 Yay! So happy~');
                      setTimeout(() => setPokeToast(null), 900);
                    }}
                  >
                    <PetSprite
                      avatarType="preset"
                      avatarId={inspectPet.id}
                      frame1Url={inspectPet.frame1Url}
                      frame2Url={inspectPet.frame2Url}
                      size={104}
                      animate
                    />
                    {!!pokeToast && <Text style={styles.infoText}>{pokeToast}</Text>}
                  </TouchableOpacity>
                  <Text style={styles.heartText}>
                    ♥ {hearts.toFixed(2)} / 5.00 · {isZh ? '點擊寵物戳戳互動！' : 'Tap pet to poke!'}
                  </Text>

                  {/* Feed Snacks Row */}
                  {ownedSnacks.length > 0 && hearts < 5.0 && (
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
                              PawPartyBridge.feedPet(inspectPet.id, f.id);
                              setPokeToast(`${f.emoji} +${f.heartGain}♥ 💖`);
                              setTimeout(() => setPokeToast(null), 900);
                            }}
                          >
                            <Text style={styles.actionPillText}>
                              {f.emoji} ×{state.gachaState.foodInventory[f.id]} (+{f.heartGain}♥)
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    </View>
                  )}

                  <TouchableOpacity
                    style={[styles.primaryBtn, { width: '100%', marginTop: 12 }]}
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
                    <Text style={styles.primaryBtnText}>{isZh ? '換上這隻寵物' : 'Equip Pet'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.outlineBtn, { width: '100%', marginTop: 8 }]} onPress={() => setInspectPet(null)}>
                    <Text style={styles.outlineBtnText}>{isZh ? '關閉' : 'Close'}</Text>
                  </TouchableOpacity>
                </>
              );
            })()}
          </View>
        </View>
      </Modal>

      {/* Gift Snack Modal */}
      <Modal visible={!!giftFoodId} transparent animationType="fade" onRequestClose={() => setGiftFoodId(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>{isZh ? '🎁 贈送點心給好友' : '🎁 Gift Snack to Friend'}</Text>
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
          </View>
        </View>
      </Modal>

      {/* Moments Composer Modal */}
      <Modal visible={showPostComposer} transparent animationType="fade" onRequestClose={() => setShowPostComposer(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>✏️ {isZh ? '發佈朋友圈' : 'New Moment'}</Text>
            <TextInput
              style={[styles.input, { width: '100%', height: 80, textAlignVertical: 'top', marginTop: 8 }]}
              multiline
              value={postText}
              onChangeText={setPostText}
              placeholder={isZh ? '分享今天散步的心情吧...' : "What's on your walk today?"}
            />
            {state.receivedPostcards.length > 0 && (
              <ScrollView horizontal style={{ marginTop: 8, maxHeight: 40 }}>
                {state.receivedPostcards.slice(0, 10).map(pc => (
                  <TouchableOpacity
                    key={pc.id}
                    style={[styles.actionPill, { marginRight: 6 }, postAttachCardId === pc.id && styles.actionPillDone]}
                    onPress={() => setPostAttachCardId(postAttachCardId === pc.id ? null : pc.id)}
                  >
                    <Text style={styles.actionPillText}>🖼️ {pc.fromDisplayName || '5♥'}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
            <TouchableOpacity
              style={[styles.primaryBtn, { width: '100%', marginTop: 12 }]}
              onPress={async () => {
                const ok = await PawPartyBridge.postBulletin(postText, postAttachCardId);
                if (ok) {
                  setPostText('');
                  setPostAttachCardId(null);
                  setShowPostComposer(false);
                }
              }}
            >
              <Text style={styles.primaryBtnText}>{isZh ? '發佈 📢' : 'Post 📢'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.outlineBtn, { width: '100%', marginTop: 8 }]} onPress={() => setShowPostComposer(false)}>
              <Text style={styles.outlineBtnText}>{isZh ? '取消' : 'Cancel'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Postcard Viewer Modal */}
      <Modal visible={!!viewingCard} transparent animationType="fade" onRequestClose={() => setViewingCard(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {viewingCard && (() => {
              const isPinned = state.gachaState.showoffPostcardIds.includes(viewingCard.id);
              const isOwned = state.receivedPostcards.some(p => p.id === viewingCard.id);
              return (
                <>
                  <Text style={styles.sectionTitle}>
                    {viewingCard.isSouvenir ? '⭐ 5♥ Souvenir' : `✉️ ${viewingCard.fromDisplayName}`}
                  </Text>
                  <PostcardView postcard={viewingCard} mode="modal" isZh={isZh} />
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
          </View>
        </View>
      </Modal>

      {/* Send Photo Postcard Modal (bakes standalone framed image on send) */}
      <Modal visible={showSendPostcard} transparent animationType="fade" onRequestClose={() => setShowSendPostcard(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>✉️ {isZh ? '製作並寄送明信片' : 'Create & Send Postcard'}</Text>
            <Text style={styles.mutedText}>
              {isZh ? '照片會與當期邊框、郵戳和信差寵物合成為一張完整明信片圖片！' : 'Photo is baked with the banner frame, stamp & messenger pet into one standalone picture!'}
            </Text>

            <Text style={[styles.fieldLabel, { alignSelf: 'flex-start' }]}>{isZh ? '收件人' : 'Recipient'}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ width: '100%', maxHeight: 38 }}>
              {(roomFriends.length > 0 ? roomFriends : players).map(pl => (
                <TouchableOpacity
                  key={pl.userId}
                  style={[styles.actionPill, { marginRight: 6 }, pcTargetUid === pl.userId && styles.actionPillDone]}
                  onPress={() => setPcTargetUid(pl.userId)}
                >
                  <Text style={styles.actionPillText}>{pl.displayName}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={[styles.fieldLabel, { alignSelf: 'flex-start' }]}>{isZh ? '選擇信差寵物' : 'Messenger Pet'}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ width: '100%', maxHeight: 42 }}>
              {[
                ...allUnlockedSkins.filter(s => s.id !== state.profile.avatarId).map(s => ({ id: s.id, label: isZh ? s.nameZh : s.nameEn })),
                ...state.starterPresets.filter(s => s.id !== state.profile.avatarId),
              ].slice(0, 12).map(m => (
                <TouchableOpacity
                  key={m.id}
                  style={[styles.actionPill, { marginRight: 6 }, pcMessengerId === m.id && styles.actionPillDone]}
                  onPress={() => setPcMessengerId(m.id)}
                >
                  <Text style={styles.actionPillText}>{m.label}</Text>
                </TouchableOpacity>
              ))}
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

            {pcPhotoBase64 && (
              <Image
                source={{ uri: `data:image/webp;base64,${pcPhotoBase64}` }}
                style={{ width: '100%', height: 110, borderRadius: 12, marginTop: 8 }}
                resizeMode="contain"
              />
            )}

            <TextInput
              style={[styles.input, { width: '100%', marginTop: 8 }]}
              value={pcMessage}
              onChangeText={setPcMessage}
              placeholder={isZh ? '寫一句悄悄話（選填）...' : 'Write a short note (optional)...'}
              maxLength={100}
            />

            <TouchableOpacity
              disabled={!pcPhotoBase64 || !pcTargetUid || state.isSendingPostcard}
              style={[styles.primaryBtn, { width: '100%', marginTop: 10 }, (!pcPhotoBase64 || !pcTargetUid) && styles.disabledBtn]}
              onPress={() => {
                const target = players.find(p => p.userId === pcTargetUid);
                if (!pcPhotoBase64 || !target) return;
                PawPartyBridge.sendPostcard({
                  toUserId: target.userId,
                  toDisplayName: target.displayName,
                  messengerSkinId: pcMessengerId || 'shiba',
                  photoBase64: pcPhotoBase64,
                  message: pcMessage,
                });
                setShowSendPostcard(false);
              }}
            >
              <Text style={styles.primaryBtnText}>
                {state.isSendingPostcard ? '...' : (isZh ? '✉️ 合成並寄出' : '✉️ Bake & Send')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.outlineBtn, { width: '100%', marginTop: 8 }]} onPress={() => setShowSendPostcard(false)}>
              <Text style={styles.outlineBtnText}>{isZh ? '取消' : 'Cancel'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Incoming Postcard Delivery Modal */}
      <Modal visible={!!state.deliveringPostcard} transparent animationType="fade" onRequestClose={() => {}}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {state.deliveringPostcard && (
              <>
                <Text style={styles.sectionTitle}>
                  📬 {state.deliveringPostcard.isSouvenir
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
          </View>
        </View>
      </Modal>

      {/* Gacha Result Modal */}
      <Modal visible={!!state.lastGachaRoll} transparent animationType="fade" onRequestClose={() => PawPartyBridge.dismissGachaResult()}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {state.lastGachaRoll && (
              <>
                <Text style={styles.roomTitle}>
                  {state.lastGachaRoll.isNew ? (isZh ? '✨ 新角色！' : '✨ NEW PET!') : (isZh ? '✨ 獲得星星碎片 +1' : '✨ +1 Star Dust')}
                </Text>
                <PetSprite
                  avatarType="preset"
                  avatarId={state.lastGachaRoll.skin.id}
                  frame1Url={state.lastGachaRoll.skin.frame1Url}
                  frame2Url={state.lastGachaRoll.skin.frame2Url}
                  size={100}
                  animate
                />
                <Text style={styles.sectionTitle}>
                  {isZh ? state.lastGachaRoll.skin.nameZh : state.lastGachaRoll.skin.nameEn} {state.lastGachaRoll.skin.stars}
                </Text>
                <TouchableOpacity style={[styles.primaryBtn, { width: '100%', marginTop: 12 }]} onPress={() => PawPartyBridge.dismissGachaResult()}>
                  <Text style={styles.primaryBtnText}>{isZh ? '太棒了！' : 'Awesome!'}</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Social Inbox Modal (Cheers + Gifted Snacks) */}
      <Modal visible={state.incomingSocialEvents.length > 0} transparent animationType="fade" onRequestClose={() => PawPartyBridge.dismissSocialInbox()}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>🎉 {isZh ? '收到加油與禮物！' : 'Cheers & Gifts!'}</Text>
            {state.incomingSocialEvents.map(ev => (
              <Text key={ev.id} style={[styles.postBody, { marginTop: 6 }]}>
                {ev.type === 'cheer'
                  ? (isZh ? `👏 ${ev.fromDisplayName} 幫你加油！寵物 +0.1♥ 💖` : `👏 ${ev.fromDisplayName} cheered for you! Pet +0.1♥ 💖`)
                  : (isZh ? `🎁 ${ev.fromDisplayName} 送了你一份點心！` : `🎁 ${ev.fromDisplayName} gifted you a snack!`)}
              </Text>
            ))}
            <TouchableOpacity style={[styles.primaryBtn, { width: '100%', marginTop: 12 }]} onPress={() => PawPartyBridge.dismissSocialInbox()}>
              <Text style={styles.primaryBtnText}>{isZh ? '太棒了！' : 'Awesome!'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Kicked from Room Anonymous Notice */}
      <Modal visible={!!state.kickedFromRoomId} transparent animationType="fade" onRequestClose={() => PawPartyBridge.dismissKickedNotice()}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>{isZh ? '已被移出房間' : 'Removed from Room'}</Text>
            <Text style={[styles.postBody, { marginTop: 8 }]}>
              {isZh
                ? `你已被移出房間 ${state.kickedFromRoomId}。你可以隨時在設定頁面加入其他房間。`
                : `You have been removed from Room ${state.kickedFromRoomId}. You can join another room anytime in Settings.`}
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
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  brandCircle: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  brandTitle: { fontSize: 19, fontWeight: '800', color: COLORS.espresso },
  versionPill: { marginLeft: 6, backgroundColor: COLORS.peach, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 2 },
  versionPillText: { fontSize: 10, fontWeight: '800', color: COLORS.coral },
  iconPill: { backgroundColor: '#FFF', borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, paddingHorizontal: 8, paddingVertical: 5, marginLeft: 5 },
  iconPillText: { fontSize: 11, fontWeight: '700', color: COLORS.coral },
  card: { backgroundColor: COLORS.card, borderRadius: 20, padding: 14, borderWidth: 1, borderColor: COLORS.border },
  selfCard: { borderColor: COLORS.coral, borderWidth: 1.6, backgroundColor: '#FFFBF7' },
  roomTitle: { fontSize: 17, fontWeight: '800', color: COLORS.espresso },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.espresso },
  mutedText: { fontSize: 12, color: COLORS.muted, marginTop: 4 },
  infoText: { fontSize: 12, color: '#1F8A68', fontWeight: '700', marginTop: 6 },
  errorText: { fontSize: 12, color: '#C0392B', fontWeight: '700', marginTop: 6 },
  chip: { backgroundColor: COLORS.peach, borderRadius: 9, paddingHorizontal: 8, paddingVertical: 3 },
  chipText: { fontSize: 10, fontWeight: '800', color: COLORS.coral },
  progressTrack: { height: 10, backgroundColor: COLORS.track, borderRadius: 6, overflow: 'hidden', marginTop: 8 },
  progressFill: { height: 10, backgroundColor: COLORS.gold, borderRadius: 6 },
  rankBadge: { backgroundColor: COLORS.gold, borderRadius: 9, paddingHorizontal: 8, paddingVertical: 3, marginRight: 8 },
  rankText: { fontSize: 12, fontWeight: '800', color: COLORS.espresso },
  playerName: { fontSize: 14, fontWeight: '700', color: COLORS.espresso },
  scoreText: { fontSize: 15, fontWeight: '800', color: COLORS.espresso },
  boostBadge: { marginLeft: 5, backgroundColor: '#E1F7EE', borderRadius: 7, paddingHorizontal: 5, paddingVertical: 1 },
  boostNeg: { backgroundColor: '#FDECEC' },
  boostText: { fontSize: 10, fontWeight: '800', color: '#157A5C' },
  rawStepsText: { fontSize: 10, color: COLORS.muted },
  bubble: { flex: 1, backgroundColor: '#FAF4EE', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 },
  bubbleText: { fontSize: 12, color: COLORS.espresso },
  actionPill: { backgroundColor: COLORS.peach, borderRadius: 11, paddingHorizontal: 8, paddingVertical: 4 },
  actionPillDone: { backgroundColor: '#E1F7EE' },
  actionPillText: { fontSize: 11, fontWeight: '800', color: COLORS.coral },
  kickPill: { marginLeft: 5, backgroundColor: '#F5F1ED', borderRadius: 11, paddingHorizontal: 7, paddingVertical: 4 },
  kickPillVoted: { backgroundColor: '#FDECEC' },
  kickPillText: { fontSize: 11, fontWeight: '700', color: COLORS.muted },
  trackArea: { marginTop: 8 },
  grid4: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8, gap: 6 },
  petTile: { width: '23.3%', backgroundColor: '#FAF6F2', borderRadius: 14, padding: 6, alignItems: 'center', borderWidth: 1, borderColor: '#EBE2D9' },
  miniShowoff: { width: 48, height: 32, borderRadius: 6, backgroundColor: '#FAF4EE', alignItems: 'center', justifyContent: 'center' },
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
  cardThumb: { marginTop: 8, backgroundColor: '#FAF4EE', borderRadius: 12, padding: 10 },
  postcardImage: { width: '100%', height: 160, borderRadius: 14, marginTop: 8 },
  bottomBar: { flexDirection: 'row', backgroundColor: '#FFF', borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8 },
  navItem: { flex: 1, alignItems: 'center' },
  navLabel: { fontSize: 10, fontWeight: '700', color: COLORS.muted, marginTop: 2 },
  navLabelActive: { color: COLORS.coral, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalCard: { width: '100%', backgroundColor: '#FFF', borderRadius: 24, padding: 20, alignItems: 'center' },
});
