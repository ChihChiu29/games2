import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  SafeAreaView,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { GlobalHeader } from './components/GlobalHeader';
import { PetSprite } from './components/PetSprite';
import { ConfirmDialog } from './dialogs/ConfirmDialog';
import { DialogProvider, useDialog } from './dialogs/DialogHost';
import {
  ForageDropsDialog,
  GachaResultDialog,
  KickedDialog,
  SocialInboxDialog,
  WeeklyRecapDialog,
} from './dialogs/EventDialogs';
import { PostcardDeliveryDialog } from './dialogs/PostcardDialogs';
import { t3 } from './i18n';
import { fetchLatestGithubApkRelease, PawPartyBridge, type FallbackApkRelease } from './nativeBridge';
import {
  GlobalBannerSlot,
  NotificationProvider,
  useNotify,
} from './notifications/NotificationCenter';
import { HistoryTab } from './tabs/HistoryTab';
import { PartyTab } from './tabs/PartyTab';
import { PetsTab } from './tabs/PetsTab';
import { SettingsTab } from './tabs/SettingsTab';
import { SocialTab } from './tabs/SocialTab';
import { COLORS, styles } from './theme';
import type { GachaSkin, OtaCheckResult, PawPartyState, PostcardData } from './types';

export default function App() {
  const [state, setState] = useState<PawPartyState | null>(null);
  return (
    <NotificationProvider>
      <DialogProvider liveState={state}>
        <PawPartyShell state={state} setState={setState} />
      </DialogProvider>
    </NotificationProvider>
  );
}

function PawPartyShell({
  state,
  setState,
}: {
  state: PawPartyState | null;
  setState: React.Dispatch<React.SetStateAction<PawPartyState | null>>;
}) {
  const [tab, setTab] = useState<number>(0); // 0=Party, 1=Pets, 2=Social, 3=History, 4=Settings
  const [dailyRange, setDailyRange] = useState<number>(30);
  const [otaBanner, setOtaBanner] = useState<OtaCheckResult | null>(null);
  const [fallbackApkUpdate, setFallbackApkUpdate] = useState<FallbackApkRelease | null>(null);
  const [checkingOta, setCheckingOta] = useState(false);
  const [applyingOta, setApplyingOta] = useState(false);
  const [checkingShell, setCheckingShell] = useState(false);
  const checkingShellRef = useRef(false);
  const latestStateRef = useRef<PawPartyState | null>(null);
  latestStateRef.current = state;

  // Onboarding local form state
  const [setupName, setSetupName] = useState('');
  const [setupRoom, setSetupRoom] = useState('');
  const [setupAvatarId, setSetupAvatarId] = useState('shiba');

  const dialog = useDialog();
  const notify = useNotify();
  const lang = state?.language ?? 'en';
  const isZh = lang === 'zh';

  // Confirm OTA bundle booted cleanly immediately on JS mount
  useEffect(() => {
    PawPartyBridge.markBootHealthy();
  }, []);

  // Subscribe to native ViewModel state + periodic silent OTA check (check-only, never auto-updates)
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
        setSetupName(initial.profile.displayName);
        setSetupRoom(initial.profile.roomId);
        runSilentOtaCheck(initial.activeJsVersion, initial.nativeVersionCode);
      } else {
        runSilentOtaCheck();
      }
    });

    const unsub = PawPartyBridge.subscribeState(next => setState(next));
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

  // Load history data when switching to History tab
  useEffect(() => {
    if (tab === 3) {
      PawPartyBridge.loadRoomHistory();
      PawPartyBridge.loadDailyHistory(dailyRange);
    }
  }, [tab]);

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

  const activeOtaBanner = state?.availableOtaUpdate?.updated
    ? state.availableOtaUpdate
    : otaBanner?.updated
      ? otaBanner
      : null;

  const handleApplyOtaNow = async () => {
    if (applyingOta) return;
    setApplyingOta(true);
    try {
      const res = await PawPartyBridge.checkOtaUpdate();
      if (res.updated) {
        PawPartyBridge.reloadApp();
      } else {
        setOtaBanner(null);
        notify.toast(res.message || (isZh ? `目前已是最新版本 (v${res.version})` : `Up to date (v${res.version})`), 'info');
      }
    } catch (e: any) {
      notify.toast(String(e?.message || e), 'error', 3500);
    } finally {
      setApplyingOta(false);
    }
  };

  // Sync unified Global Banners (OTA update + native error/info messages)
  useEffect(() => {
    if (activeOtaBanner) {
      const l = state?.language ?? 'en';
      notify.setBanner({
        id: 'ota_update',
        tone: 'update',
        priority: 100,
        message: applyingOta
          ? t3(
              l,
              `⏳ Downloading Content Patch v${activeOtaBanner.version}...`,
              `⏳ 正在下載並套用遊戲內容 v${activeOtaBanner.version}...`,
              `⏳ 콘텐츠 패치 v${activeOtaBanner.version} 다운로드 중...`,
            )
          : t3(
              l,
              `✨ Content Patch v${activeOtaBanner.version} available — Tap to update`,
              `✨ 有新版遊戲內容 v${activeOtaBanner.version}！點擊立即更新`,
              `✨ 콘텐츠 패치 v${activeOtaBanner.version} 출시 — 탭하여 업데이트`,
            ),
        actionLabel: applyingOta ? undefined : t3(l, 'Update', '更新', '업데이트'),
        onAction: applyingOta ? undefined : handleApplyOtaNow,
        onDismiss: () => {
          setOtaBanner(null);
          PawPartyBridge.dismissOtaBanner();
        },
      });
    } else {
      notify.dismissBanner('ota_update');
    }
  }, [activeOtaBanner?.version, applyingOta, state?.language]);

  // App Shell (APK) update banner (priority 90, below OTA priority 100)
  useEffect(() => {
    if (state?.nativeUpdate) {
      const ver = state.nativeUpdate.versionName;
      const lang = state.language;
      const downloading = !!state.isDownloadingNativeUpdate;
      const pct = Math.max(0, Math.min(100, Math.round(state.nativeUpdateProgress ?? 0)));
      notify.setBanner({
        id: 'shell_update',
        tone: 'update',
        priority: 90,
        message: downloading
          ? t3(
              lang,
              `⬇️ Downloading App Shell v${ver}... ${pct}%`,
              `⬇️ 正在下載新版主程式 v${ver}... ${pct}%`,
              `⬇️ 앱 셸 v${ver} 다운로드 중... ${pct}%`,
            )
          : t3(
              lang,
              `📦 New App Shell v${ver} available — tap to download & install`,
              `📦 有新版主程式 v${ver}！點擊立即下載安裝`,
              `📦 새 앱 셸 v${ver} 출시 — 탭하여 다운로드 및 설치`,
            ),
        actionLabel: downloading ? undefined : t3(lang, 'Update', '更新', '업데이트'),
        onAction: downloading ? undefined : () => PawPartyBridge.installNativeApkUpdate(),
        onDismiss: downloading ? undefined : () => PawPartyBridge.dismissUpdateBanner(),
        dismissible: !downloading,
      });
    } else {
      notify.dismissBanner('shell_update');
    }
  }, [
    state?.nativeUpdate?.versionName,
    state?.isDownloadingNativeUpdate,
    state?.nativeUpdateProgress,
    state?.language,
  ]);

  // Explicit native channel offline banner (zero string-sniffing per design_principle.md §1)
  useEffect(() => {
    if (state?.isOffline) {
      const l = state.language;
      notify.setBanner({
        id: 'offline_mode',
        tone: 'warning',
        priority: 85,
        message: t3(
          l,
          '📡 Offline — showing local Health Connect steps',
          '📡 離線模式 — 顯示本機 Health Connect 步數',
          '📡 오프라인 — 기기 Health Connect 걸음 수 표시 중',
        ),
        dismissible: false,
      });
    } else {
      notify.dismissBanner('offline_mode');
    }
  }, [state?.isOffline, state?.language]);

  useEffect(() => {
    if (state?.errorMessage) {
      notify.setBanner({
        id: 'native_error',
        tone: 'error',
        priority: 80,
        message: `⚠️ ${state.errorMessage}`,
        onDismiss: () => PawPartyBridge.clearMessages(),
      });
    } else {
      notify.dismissBanner('native_error');
    }
  }, [state?.errorMessage]);

  useEffect(() => {
    if (state?.infoMessage) {
      notify.toast(`✅ ${state.infoMessage}`, 'success', 2600);
      PawPartyBridge.clearMessages();
    }
  }, [state?.infoMessage]);

  // Dedicated per-event effects so each event pushes cleanly to the top of DialogHost's stack
  // without re-ordering already-open dialogs, and hardware Back clears native state via onDismiss.
  useEffect(() => {
    if (!state?.profile.setupComplete) return;
    if (state.kickedFromRoomId) {
      const roomId = state.kickedFromRoomId;
      dialog.openDialog({
        id: 'sys_kicked',
        dismissible: false,
        render: (close, live) => <KickedDialog roomId={roomId} isZh={(live ?? state).language === 'zh'} onClose={close} />,
      });
    } else {
      dialog.closeDialog('sys_kicked');
    }
  }, [state?.profile.setupComplete, state?.kickedFromRoomId]);

  useEffect(() => {
    if (!state?.profile.setupComplete || !state.deliveringPostcard) return;
    const card = state.deliveringPostcard;
    dialog.openDialog({
      id: `sys_postcard_${card.id}`,
      dismissible: false,
      render: (close, live) => <PostcardDeliveryDialog card={card} state={live ?? state} onClose={close} />,
    });
  }, [state?.profile.setupComplete, state?.deliveringPostcard?.id]);

  useEffect(() => {
    if (!state?.profile.setupComplete || !state.lastGachaRoll) return;
    const roll = state.lastGachaRoll;
    dialog.openDialog({
      id: 'sys_gacha_roll',
      onDismiss: () => PawPartyBridge.dismissGachaResult(),
      render: (close, live) => <GachaResultDialog roll={roll} state={live ?? state} onClose={close} />,
    });
  }, [state?.profile.setupComplete, state?.lastGachaRoll]);

  useEffect(() => {
    if (!state?.profile.setupComplete || !state.weeklyRecap) return;
    const recap = state.weeklyRecap;
    dialog.openDialog({
      id: `sys_weekly_recap_${recap.weekStart}`,
      onDismiss: () => PawPartyBridge.dismissWeeklyRecap(),
      render: (close, live) => <WeeklyRecapDialog recap={recap} state={live ?? state} onClose={close} />,
    });
  }, [state?.profile.setupComplete, state?.weeklyRecap?.weekStart]);

  useEffect(() => {
    if (!state?.profile.setupComplete || (state.recentForageDrops?.length ?? 0) === 0) return;
    dialog.openDialog({
      id: 'sys_forage_drops',
      onDismiss: () => PawPartyBridge.dismissForageDrops(),
      render: (close, live) => <ForageDropsDialog state={live ?? state} allUnlockedSkins={allUnlockedSkins} onClose={close} />,
    });
  }, [state?.profile.setupComplete, state?.recentForageDrops?.length]);

  useEffect(() => {
    if (!state?.profile.setupComplete || state.incomingSocialEvents.length === 0) return;
    dialog.openDialog({
      id: 'sys_social_inbox',
      onDismiss: () => PawPartyBridge.dismissSocialInbox(),
      render: (close, live) => <SocialInboxDialog state={live ?? state} onClose={close} />,
    });
  }, [state?.profile.setupComplete, state?.incomingSocialEvents.length]);

  const handlePickCustomAvatar = async () => {
    if (state && state.nativeVersionCode < 75) {
      dialog.openDialog({
        id: 'avatar_shell_req',
        render: close => (
          <ConfirmDialog
            icon="📦"
            title={isZh ? '需要更新應用程式主體' : 'App Shell Update Required'}
            message={
              isZh
                ? '自訂頭像照片需要應用程式主體 v4.11+。請至「設定 → 檢查主體版本更新」安裝！'
                : 'Custom photo avatars require App Shell v4.11+. Please update in Settings.'
            }
            onClose={close}
          />
        ),
      });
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
      notify.toast(isZh ? '📷 已更新自訂頭像！' : '📷 Custom photo updated!');
    }
  };

  const handleManualShellCheck = async () => {
    if (checkingShellRef.current || state?.isCheckingNativeUpdate || !state) return;
    checkingShellRef.current = true;
    setCheckingShell(true);
    try {
      if (state.nativeVersionCode >= 75) {
        PawPartyBridge.clearMessages();
        const res = await PawPartyBridge.checkNativeApkUpdate();
        if (res?.error) {
          notify.toast(res.error, 'error', 3500);
        } else if (res?.hasUpdate) {
          dialog.openDialog({
            id: 'shell_update_info',
            render: close => (
              <ConfirmDialog
                icon="📦"
                title={isZh ? `有新版主體 v${res.versionName}` : `New App Shell v${res.versionName}`}
                message={
                  res.releaseNotes ||
                  (isZh ? '可直接在設定頁點擊「下載並安裝主體」進行更新。' : 'Tap "Install App Shell" in Settings to update.')
                }
                onClose={close}
              />
            ),
          });
        } else {
          notify.toast(
            isZh
              ? `📦 主體已是最新版本 (v${state.nativeVersionName})！`
              : `📦 App Shell is up to date (v${state.nativeVersionName})!`,
            'info',
          );
        }
        return;
      }

      const res = await fetchLatestGithubApkRelease(state.nativeVersionName);
      if (res.error) {
        notify.toast(res.error, 'error', 3500);
      } else if (res.hasUpdate && res.latest) {
        setFallbackApkUpdate(res.latest);
        const url = res.latest.downloadUrl;
        dialog.openDialog({
          id: 'shell_fallback_update',
          render: close => (
            <ConfirmDialog
              icon="📦"
              title={isZh ? `有新版主體 v${res.latest!.versionName}` : `New App Shell v${res.latest!.versionName}`}
              message={
                res.latest!.releaseNotes ||
                (isZh ? '點擊「下載 APK」透過瀏覽器下載並安裝新版主體！' : 'Tap "Download APK" to download and install the new App Shell!')
              }
              cancelLabel={isZh ? '稍後' : 'Later'}
              confirmLabel={isZh ? '下載 APK' : 'Download APK'}
              onConfirm={() => Linking.openURL(url)}
              onClose={close}
            />
          ),
        });
      } else {
        setFallbackApkUpdate(null);
        notify.toast(
          isZh
            ? `📦 主體已是最新版本 (v${state.nativeVersionName})！`
            : `📦 App Shell is up to date (v${state.nativeVersionName})!`,
          'info',
        );
      }
    } finally {
      checkingShellRef.current = false;
      setCheckingShell(false);
    }
  };

  const handleManualOtaCheck = async () => {
    if (checkingOta || applyingOta) return;
    setCheckingOta(true);
    try {
      const res = await PawPartyBridge.checkOtaAvailable(state?.activeJsVersion, state?.nativeVersionCode);
      if (!res) {
        notify.toast(isZh ? '無法連線檢查遊戲內容版本' : 'Could not reach update server', 'error');
        return;
      }
      if (res.updated) {
        setOtaBanner(res);
        dialog.openDialog({
          id: 'ota_confirm_apply',
          render: close => (
            <ConfirmDialog
              icon="✨"
              title={isZh ? `發現遊戲內容更新 v${res.version}` : `Content Patch v${res.version} Available`}
              message={
                (isZh ? res.changelogZh : res.changelogEn) ||
                (isZh ? '無需重新安裝主體程式，是否立即下載並套用？' : 'No app reinstall needed — download and apply now?')
              }
              cancelLabel={isZh ? '稍後' : 'Later'}
              confirmLabel={isZh ? '立即更新' : 'Update Now'}
              onConfirm={handleApplyOtaNow}
              onClose={close}
            />
          ),
        });
      } else {
        setOtaBanner(null);
        const isUpToDate = !res.message || res.message.toLowerCase().startsWith('up to date');
        notify.toast(
          isUpToDate
            ? (isZh ? `✨ 遊戲內容已是最新版本 (v${res.version})` : `✨ Content Patch is up to date (v${res.version})`)
            : res.message,
          'info',
        );
      }
    } catch (e: any) {
      notify.toast(String(e?.message || e), 'error', 3500);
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
              value={setupName}
              onChangeText={setSetupName}
              placeholder={isZh ? '例如：小明' : 'e.g. Alex'}
              maxLength={24}
            />
            <Text style={[styles.sectionTitle, { marginTop: 12 }]}>{isZh ? '房間代碼' : 'Room ID'}</Text>
            <TextInput
              style={[styles.input, { marginTop: 6 }]}
              value={setupRoom}
              onChangeText={t => setSetupRoom(t.toUpperCase())}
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
                  displayName: setupName.trim() || 'Walker',
                  avatarType: 'preset',
                  avatarId: setupAvatarId,
                  customMessages: ['', '', '', '', ''],
                  roomId: setupRoom.trim() || 'WALKGROUP',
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

  const unreadPostcards = state.receivedPostcards.filter(p => !p.read).length;
  const stepSourceBadge =
    state.stepSourceStatus === 'HEALTH_CONNECT_READY'
      ? '💚 Health Connect'
      : state.stepSourceStatus === 'SENSOR_FALLBACK'
        ? (isZh ? '📱 手機計步器' : '📱 Step Sensor')
        : state.stepSourceStatus === 'HEALTH_CONNECT_NEEDS_PERMISSION'
          ? (isZh ? '⚠️ 需授權計步' : '⚠️ Allow Steps')
          : (isZh ? '⚪ 計步未就緒' : '⚪ Steps Offline');

  return (
    <SafeAreaView style={styles.container}>
      {/* Persistent Global Header shared across ALL 5 tabs */}
      <GlobalHeader state={state} />

      {/* Unified Global Notification Banner Slot (OTA / Errors / Info) */}
      <GlobalBannerSlot />

      {/* Active Tab Content */}
      <View style={{ flex: 1 }}>
        {tab === 0 && (
          <PartyTab
            state={state}
            allUnlockedSkins={allUnlockedSkins}
            stepSourceBadge={stepSourceBadge}
          />
        )}
        {tab === 1 && (
          <PetsTab
            state={state}
            allUnlockedSkins={allUnlockedSkins}
            onPickCustomAvatar={handlePickCustomAvatar}
          />
        )}
        {tab === 2 && (
          <SocialTab
            state={state}
            allUnlockedSkins={allUnlockedSkins}
            combinedPostcards={combinedPostcards}
            unreadPostcards={unreadPostcards}
          />
        )}
        {tab === 3 && (
          <HistoryTab
            state={state}
            dailyRange={dailyRange}
            onChangeDailyRange={setDailyRange}
          />
        )}
        {tab === 4 && (
          <SettingsTab
            state={state}
            stepSourceBadge={stepSourceBadge}
            checkingOta={checkingOta}
            applyingOta={applyingOta}
            checkingShell={checkingShell}
            fallbackApkUpdate={fallbackApkUpdate}
            onPickCustomAvatar={handlePickCustomAvatar}
            onManualOtaCheck={handleManualOtaCheck}
            onManualShellCheck={handleManualShellCheck}
          />
        )}
      </View>

      {/* Bottom 5-Tab Navigation Bar */}
      <View style={styles.bottomBar}>
        {[
          { idx: 0, icon: '🏃', label: t3(lang, 'Party', '派對', '파티') },
          { idx: 1, icon: '🐾', label: t3(lang, 'Pets', '寵物', '펫'), badge: state.gachaState.availableTickets },
          { idx: 2, icon: '💬', label: t3(lang, 'Chat', '群聊', '채팅'), badge: (state.unreadChatCount ?? 0) + unreadPostcards },
          { idx: 3, icon: '📊', label: t3(lang, 'History', '紀錄', '기록') },
          { idx: 4, icon: '⚙️', label: t3(lang, 'Settings', '設定', '설정') },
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
    </SafeAreaView>
  );
}
