import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Platform,
  SafeAreaView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { GlobalHeader } from './components/GlobalHeader';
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
import { useRotatingTips } from './hooks/useRotatingTips';
import { useUpdateOrchestrator } from './hooks/useUpdateOrchestrator';
import { t3 } from './i18n';
import { PawPartyBridge } from './nativeBridge';
import { PlatformBridge } from './platformBridge';
import {
  GlobalBannerSlot,
  NotificationProvider,
  useNotify,
} from './notifications/NotificationCenter';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { isNetworkReachable } from './services/chatService';
import { ChatOutbox, usePendingChatMessages } from './services/chatOutbox';
import { useChannels } from './state/useChannels';
import { HistoryTab } from './tabs/HistoryTab';
import { PartyTab } from './tabs/PartyTab';
import { PetsTab } from './tabs/PetsTab';
import { SettingsTab } from './tabs/SettingsTab';
import { SocialTab } from './tabs/SocialTab';
import { COLORS, styles } from './theme';
import type { PawPartyState } from './types';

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
  const [tab, setTab] = useState<number>(0); // 0=Party, 1=Pets, 2=Chat, 3=History, 4=Settings
  const [requestedSocialSub, setRequestedSocialSub] = useState<number | null>(null);
  const [dailyRange, setDailyRange] = useState<number>(30);

  const dialog = useDialog();
  const notify = useNotify();
  const { local, gacha, postcards, room, updates } = useChannels(state);
  const lang = local.language;
  const isZh = lang === 'zh';

  // Confirm OTA bundle booted cleanly & subscribe to native bridge state
  useEffect(() => {
    PawPartyBridge.markBootHealthy();
    PawPartyBridge.getState().then(initial => {
      if (initial) setState(initial);
    });
    return PawPartyBridge.subscribeState(next => setState(next));
  }, []);

  // Load history data when switching to History tab
  useEffect(() => {
    if (tab === 3) {
      PawPartyBridge.loadRoomHistory();
      PawPartyBridge.loadDailyHistory(dailyRange);
    }
  }, [tab]);

  // Orchestrate OTA & App Shell update banners + periodic check
  const {
    checkingOta,
    applyingOta,
    checkingShell,
    fallbackApkUpdate,
    handleManualOtaCheck,
    handleManualShellCheck,
  } = useUpdateOrchestrator(state, updates);

  // Rotating low-priority gameplay tips banner
  useRotatingTips(Boolean(local.initialized && local.profile?.setupComplete), lang);

  // Navigate directly to Chat or Postcards when user taps an Android OS notification
  useEffect(() => {
    const target = local.pendingOpenTarget;
    if (!target || !local.initialized || !local.profile?.setupComplete) return;
    if (target === 'social') {
      setTab(2);
      setRequestedSocialSub(0);
      PawPartyBridge.markChatRead();
    } else if (target === 'postcard') {
      setTab(2);
      setRequestedSocialSub(1);
      PawPartyBridge.loadPostcards();
    } else if (target === 'pets') {
      setTab(1);
      PawPartyBridge.loadGachaData();
    }
    PawPartyBridge.consumePendingOpenTarget();
  }, [local.pendingOpenTarget, local.initialized, local.profile?.setupComplete]);

  const recoveryInFlightRef = useRef(false);
  const resettingCacheRef = useRef(false);

  // Explicit native channel offline banner (zero string-sniffing per design_principle.md §1)
  useEffect(() => {
    if (local.isOffline) {
      notify.setBanner({
        id: 'offline_mode',
        tone: 'warning',
        priority: 85,
        message: t3(
          lang,
          '📡 Offline — showing local Health Connect steps',
          '📡 離線模式 — 顯示本機 Health Connect 步數',
          '📡 오프라인 — 기기 Health Connect 걸음 수 표시 중',
        ),
        actionLabel: t3(lang, 'Retry', '重試', '재시도'),
        onAction: async () => {
          if (recoveryInFlightRef.current || resettingCacheRef.current) return;
          recoveryInFlightRef.current = true;
          try {
            // Capture real pre-existing Firestore logcat lines BEFORE touching network state
            const preLogs = PlatformBridge.hasRpc()
              ? await PlatformBridge.call<{ lines?: string[] }>('diag.logTail', {
                  maxLines: 8,
                  filter: 'Firestore',
                }).catch(() => null)
              : null;

            let token: string | null = null;
            let restStatus = 'skip';
            if (PlatformBridge.hasRpc()) {
              try {
                token = await PlatformBridge.auth.getIdToken(true);
                const cfg = await PlatformBridge.call<{ projectId?: string }>('auth.config');
                if (cfg?.projectId && token) {
                  const r = await fetch(
                    `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/appConfig/ota`,
                    { headers: { Authorization: `Bearer ${token}` } },
                  );
                  restStatus = `HTTP ${r.status}`;
                } else {
                  restStatus = `no-token(proj=${cfg?.projectId ? 1 : 0},tok=${token ? 1 : 0})`;
                }
              } catch (re: any) {
                restStatus = `ERR(${String(re?.message || re).slice(0, 60)})`;
              }
              try {
                await PlatformBridge.call('fs.enableNetwork');
              } catch {
                // ignore
              }
            }
            PawPartyBridge.syncSteps();
            if (!PlatformBridge.hasRpc()) return;
            try {
              await PlatformBridge.call('fs.getDocWithSource', {
                path: 'appConfig/ota',
                source: 'server',
              });
              notify.toast(
                t3(lang, '✅ Cloud reconnected — syncing...', '✅ 已重新連線至雲端，同步中...', '✅ 클라우드 재연결됨 — 동기화 중...'),
                'success',
                2500,
              );
            } catch (e: any) {
              const net = await PlatformBridge.call<{
                connected?: boolean;
                validated?: boolean;
                transport?: string;
                privateDnsActive?: boolean;
              }>('net.status').catch(() => null);
              const postLogs = await PlatformBridge.call<{ lines?: string[] }>('diag.logTail', {
                maxLines: 6,
                filter: 'Firestore',
              }).catch(() => null);
              const combinedLogs = [...(preLogs?.lines ?? []), ...(postLogs?.lines ?? [])];
              const uniqueLogs = Array.from(new Set(combinedLogs)).slice(-4);
              const logText = uniqueLogs.map(l => l.replace(/^.*?\b(?:Firestore|Grpc|WatchStream|WriteStream)\b/, m => m).slice(-120)).join('\n');
              const netSummary = net
                ? `${net.transport ?? '?'}(val=${net.validated ? 1 : 0},dns=${net.privateDnsActive ? 1 : 0})`
                : '';
              const detail = `REST: ${restStatus} | Net: ${netSummary}\nSDK: ${String(e?.message || e)}${logText ? `\n${logText}` : ''}`;
              dialog.openDialog({
                id: 'offline_reset_cache',
                render: close => (
                  <ConfirmDialog
                    icon="📡"
                    title={t3(lang, 'Cloud Sync Diagnostics', '雲端連線診斷', '클라우드 연결 진단')}
                    message={`${detail}\n\n${t3(
                      lang,
                      'Reset local Firestore cache and reload? (Your login, steps, pets, and postcards stay safe.)',
                      '要清除本機 Firestore 快取並重新載入嗎？（登入帳號、步數、寵物與明信片皆會保留）',
                      '로컬 Firestore 캐시를 초기화하고 다시 불러올까요? (계정, 걸음 수, 펫, 엽서는 안전하게 유지됩니다)',
                    )}`}
                    cancelLabel={t3(lang, 'Close', '關閉', '닫기')}
                    confirmLabel={t3(lang, 'Reset Cache', '清除快取重連', '캐시 초기화')}
                    onConfirm={async () => {
                      if (resettingCacheRef.current) return;
                      resettingCacheRef.current = true;
                      try {
                        await PlatformBridge.call('fs.clearPersistence');
                      } catch {
                        // ignore
                      }
                      PawPartyBridge.reloadApp();
                    }}
                    onClose={close}
                  />
                ),
              });
            }
          } finally {
            recoveryInFlightRef.current = false;
          }
        },
        dismissible: false,
      });
    } else {
      notify.dismissBanner('offline_mode');
    }
  }, [local.isOffline, lang]);

  const pendingOutbox = usePendingChatMessages(local.profile?.roomId || '');
  const hasPendingOutbox = pendingOutbox.length > 0;
  const latestStateRef = useRef<PawPartyState | null>(null);
  latestStateRef.current = state;

  // Automatic offline recovery with bounded exponential backoff (10s -> 20s -> 30s -> 60s),
  // active ONLY while `local.isOffline === true` and app is in foreground (zero cost when online or backgrounded).
  useEffect(() => {
    if (!local.isOffline || !local.initialized || !local.profile?.setupComplete) return;
    const BACKOFF_MS = [10_000, 20_000, 30_000, 60_000];
    let attempt = 0;
    let generation = 0;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let isForeground = Platform.OS === 'web' || AppState.currentState === 'active';

    const clearTimer = () => {
      generation += 1;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const scheduleNext = (delayMs?: number) => {
      clearTimer();
      if (cancelled || !isForeground) return;
      const myGen = generation;
      const wait = delayMs ?? BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)];
      timer = setTimeout(async () => {
        timer = null;
        if (cancelled || !isForeground || myGen !== generation) return;
        const cur = latestStateRef.current;
        if (!cur || !cur.isOffline) return;
        const online = await isNetworkReachable(2500);
        if (cancelled || !isForeground || myGen !== generation) return;
        const after = latestStateRef.current;
        if (!after || !after.isOffline) return;
        if (online && !after.isSyncing && !recoveryInFlightRef.current && !resettingCacheRef.current) {
          // On v4.35+ shells, OTA ensures Auth token is fresh & Firestore network is enabled before syncing
          // (avoid calling disableNetwork here so we never tear down an active gRPC handshake)
          recoveryInFlightRef.current = true;
          try {
            if (PlatformBridge.hasRpc()) {
              try {
                await PlatformBridge.auth.getIdToken(true);
                await PlatformBridge.call('fs.enableNetwork');
              } catch {
                // ignore and still trigger syncSteps
              }
            }
            if (cancelled || !isForeground || myGen !== generation || resettingCacheRef.current) return;
            PawPartyBridge.syncSteps();
          } finally {
            recoveryInFlightRef.current = false;
          }
        }
        attempt += 1;
        scheduleNext();
      }, wait);
    };

    scheduleNext();
    const sub = AppState?.addEventListener?.('change', next => {
      isForeground = next === 'active';
      if (isForeground) {
        attempt = 0;
        scheduleNext(1500);
      } else {
        clearTimer();
      }
    });

    return () => {
      cancelled = true;
      clearTimer();
      sub?.remove?.();
    };
  }, [local.isOffline, local.initialized, local.profile?.setupComplete]);

  // Auto-flush offline queued chat messages whenever online (on reconnect, postcard load, app resume, or 15s poll while pending)
  const tryFlushOutbox = useRef<(probeWhenOffline?: boolean) => void>(() => {});
  tryFlushOutbox.current = (probeWhenOffline = false) => {
    const cur = latestStateRef.current;
    if (!cur || !cur.initialized || !cur.profile.setupComplete) return;
    if (!probeWhenOffline && cur.isOffline) return;
    ChatOutbox.flush(
      () => latestStateRef.current,
      count => {
        const latest = latestStateRef.current;
        if (latest?.isOffline) PawPartyBridge.syncSteps();
        const l = latest?.language ?? cur.language;
        notify.toast(
          t3(
            l,
            `✅ Sent ${count} queued message${count > 1 ? 's' : ''}!`,
            `✅ 已自動發送 ${count} 則待傳訊息！`,
            `✅ 대기 중이던 메시지 ${count}개를 자동 전송했어요!`,
          ),
          'success',
        );
      },
      { ignoreIsOfflineFlag: probeWhenOffline },
    ).catch(() => {});
  };

  useEffect(() => {
    if (local.initialized && local.profile?.setupComplete && !local.isOffline) {
      tryFlushOutbox.current(false);
    }
    const sub = AppState?.addEventListener?.('change', next => {
      if (next === 'active') tryFlushOutbox.current(true);
    });
    return () => {
      sub?.remove?.();
    };
  }, [
    local.initialized,
    local.profile?.setupComplete,
    local.profile?.roomId,
    local.isOffline,
    postcards.combinedPostcards.length,
  ]);

  // Lightweight 15s auto-retry ONLY while there are pending queued messages (zero cost when empty)
  useEffect(() => {
    if (!hasPendingOutbox || !local.initialized || !local.profile?.setupComplete) return;
    const timer = setInterval(() => tryFlushOutbox.current(true), 15_000);
    return () => clearInterval(timer);
  }, [hasPendingOutbox, local.initialized, local.profile?.setupComplete]);

  // Bridge legacy native error/info messages into unified NotificationCenter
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

  // Push interrupting system dialogs onto DialogHost's stack on ANY tab
  useEffect(() => {
    if (!state?.profile.setupComplete) return;
    if (room.kickedFromRoomId) {
      const roomId = room.kickedFromRoomId;
      dialog.openDialog({
        id: 'sys_kicked',
        dismissible: false,
        render: (close, live) => (
          <KickedDialog roomId={roomId} isZh={(live ?? state).language === 'zh'} onClose={close} />
        ),
      });
    } else {
      dialog.closeDialog('sys_kicked');
    }
  }, [state?.profile.setupComplete, room.kickedFromRoomId]);

  useEffect(() => {
    if (!state?.profile.setupComplete || !postcards.deliveringPostcard) return;
    const card = postcards.deliveringPostcard;
    dialog.openDialog({
      id: `sys_postcard_${card.id}`,
      dismissible: false,
      render: (close, live) => (
        <PostcardDeliveryDialog card={card} state={live ?? state} onClose={close} />
      ),
    });
  }, [state?.profile.setupComplete, postcards.deliveringPostcard?.id]);

  useEffect(() => {
    if (!state?.profile.setupComplete || !gacha.lastGachaRoll) return;
    const roll = gacha.lastGachaRoll;
    dialog.openDialog({
      id: 'sys_gacha_roll',
      onDismiss: () => PawPartyBridge.dismissGachaResult(),
      render: (close, live) => (
        <GachaResultDialog roll={roll} state={live ?? state} onClose={close} />
      ),
    });
  }, [state?.profile.setupComplete, gacha.lastGachaRoll]);

  useEffect(() => {
    if (!state?.profile.setupComplete || !room.weeklyRecap) return;
    const recap = room.weeklyRecap;
    dialog.openDialog({
      id: `sys_weekly_recap_${recap.weekStart}`,
      onDismiss: () => PawPartyBridge.dismissWeeklyRecap(),
      render: (close, live) => (
        <WeeklyRecapDialog recap={recap} state={live ?? state} onClose={close} />
      ),
    });
  }, [state?.profile.setupComplete, room.weeklyRecap?.weekStart]);

  useEffect(() => {
    if (!state?.profile.setupComplete || gacha.recentForageDrops.length === 0) return;
    dialog.openDialog({
      id: 'sys_forage_drops',
      onDismiss: () => PawPartyBridge.dismissForageDrops(),
      render: (close, live) => (
        <ForageDropsDialog
          state={live ?? state}
          allUnlockedSkins={gacha.allUnlockedSkins}
          onClose={close}
        />
      ),
    });
  }, [state?.profile.setupComplete, gacha.recentForageDrops.length]);

  useEffect(() => {
    if (!state?.profile.setupComplete || room.incomingSocialEvents.length === 0) return;
    dialog.openDialog({
      id: 'sys_social_inbox',
      onDismiss: () => PawPartyBridge.dismissSocialInbox(),
      render: (close, live) => <SocialInboxDialog state={live ?? state} onClose={close} />,
    });
  }, [state?.profile.setupComplete, room.incomingSocialEvents.length]);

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

  if (!state || !local.initialized) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.coral} />
        <Text style={styles.mutedText}>Loading PawParty...</Text>
      </SafeAreaView>
    );
  }

  if (!state.profile.setupComplete) {
    return <OnboardingScreen state={state} />;
  }

  return (
    <SafeAreaView style={styles.container}>
      <GlobalHeader state={state} />
      <GlobalBannerSlot />

      <View style={{ flex: 1 }}>
        {tab === 0 && (
          <PartyTab
            state={state}
            allUnlockedSkins={gacha.allUnlockedSkins}
            stepSourceBadge={local.stepSourceBadge}
          />
        )}
        {tab === 1 && (
          <PetsTab
            state={state}
            allUnlockedSkins={gacha.allUnlockedSkins}
            onPickCustomAvatar={handlePickCustomAvatar}
          />
        )}
        {tab === 2 && (
          <SocialTab
            state={state}
            allUnlockedSkins={gacha.allUnlockedSkins}
            combinedPostcards={postcards.combinedPostcards}
            unreadPostcards={postcards.unreadPostcards}
            requestedSubTab={requestedSocialSub}
            onConsumedSubTab={() => setRequestedSocialSub(null)}
          />
        )}
        {tab === 3 && (
          <HistoryTab state={state} dailyRange={dailyRange} onChangeDailyRange={setDailyRange} />
        )}
        {tab === 4 && (
          <SettingsTab
            state={state}
            stepSourceBadge={local.stepSourceBadge}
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

      <View style={styles.bottomBar}>
        {[
          { idx: 0, icon: '🏃', label: t3(lang, 'Party', '派對', '파티') },
          { idx: 1, icon: '🐾', label: t3(lang, 'Pets', '寵物', '펫'), badge: state.gachaState.availableTickets },
          { idx: 2, icon: '💬', label: t3(lang, 'Chat', '群聊', '채팅'), badge: room.unreadChatCount + postcards.unreadPostcards },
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
