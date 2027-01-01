import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Image,
  Platform,
  SafeAreaView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SKETCH_PAPER_BG_URI } from './assets/sketchThemeAssets';
import { GlobalHeader } from './components/GlobalHeader';
import { RELIEF_TRANSPARENT_BOX, ReliefBackdrop } from './components/ui';
import { NativeGradient, NativeSvg } from './components/ui/NativeVisuals';
import {
  SVG_CELESTIAL_NAV_DOME,
  SVG_CELESTIAL_SKY,
  SVG_DARKGLASS_BACKDROP,
  SVG_RELIEF_NAV_WAVE,
  SVG_SKETCH_JEWEL_BG,
  SVG_SKETCH_NAV_TABS,
  SVG_UKIYOE_BG_TOP,
  SVG_UKIYOE_BG_WAVE,
  SVG_UKIYOE_BRIDGE_NAV,
} from './components/ui/ThemeSvgs';
import { ConfirmDialog } from './dialogs/ConfirmDialog';
import { DialogProvider, useDialog } from './dialogs/DialogHost';
import {
  ForageDropsDialog,
  GachaResultDialog,
  KickedDialog,
  SocialInboxDialog,
  WeeklyRecapDialog,
} from './dialogs/EventDialogs';
import {
  fetchPermissionChecklist,
  PERMISSION_SETUP_DIALOG_ID,
  PermissionSetupDialog,
} from './dialogs/PermissionSetupDialog';
import { PostcardDeliveryDialog } from './dialogs/PostcardDialogs';
import { useRotatingTips } from './hooks/useRotatingTips';
import { useSystemAnnouncement } from './hooks/useSystemAnnouncement';
import { useUpdateOrchestrator } from './hooks/useUpdateOrchestrator';
import { foodDisplayName, t3 } from './i18n';
import { PawPartyBridge } from './nativeBridge';
import { PlatformBridge } from './platformBridge';
import {
  GlobalBannerSlot,
  NotificationProvider,
  useNotify,
} from './notifications/NotificationCenter';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { useActiveGachaSummary } from './services/bannerOverrideService';
import { ChatOutbox, usePendingChatMessages } from './services/chatOutbox';
import {
  getTotalUnreadChatCount,
  isRoomSeenInitialized,
  seedInitialIfNeeded,
  useChatSeenVersion,
} from './services/chatSeenStore';
import { isNetworkReachable } from './services/chatService';
import { CoopGoalService, FIXED_ROOM_COOP_TARGET } from './services/coopGoalService';
import { OptimisticSync, useHasPendingOptimistic } from './services/optimisticSync';
import { flushDirtyPetHearts } from './services/petCareStore';
import { PostcardService } from './services/postcardService';
import { mergeStructuralState } from './state/mergeState';
import { useChannels } from './state/useChannels';
import { HistoryTab } from './tabs/HistoryTab';
import { PartyTab } from './tabs/PartyTab';
import { PetsTab } from './tabs/PetsTab';
import { SettingsTab } from './tabs/SettingsTab';
import { SocialTab } from './tabs/SocialTab';
import {
  COLORS,
  getUiTheme,
  hydrateUiTheme,
  styles,
  subscribeUiTheme,
  type UiTheme,
} from './theme';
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

/**
 * Freezes reconciliation of hidden keep-mounted tabs so native state updates
 * only re-render the single currently visible tab instead of all 5 mounted tabs.
 */
const FrozenTabPane = React.memo(
  function FrozenTabPane({
    isActive,
    children,
  }: {
    isActive: boolean;
    children: React.ReactNode;
  }) {
    return (
      <View style={{ flex: 1, display: isActive ? 'flex' : 'none' }}>
        {children}
      </View>
    );
  },
  (prev, next) => !prev.isActive && !next.isActive,
);

const OutboxRetryManager = React.memo(function OutboxRetryManager({
  roomId,
  enabled,
  onTick,
}: {
  roomId: string;
  enabled: boolean;
  onTick: () => void;
}) {
  const pendingOutbox = usePendingChatMessages(roomId);
  const hasPendingOptimistic = useHasPendingOptimistic(roomId);
  const hasPendingSync = pendingOutbox.length > 0 || hasPendingOptimistic;
  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;

  useEffect(() => {
    if (!hasPendingSync || !enabled) return;
    const timer = setInterval(() => onTickRef.current(), 15_000);
    return () => clearInterval(timer);
  }, [hasPendingSync, enabled]);

  return null;
});

function PawPartyShell({
  state,
  setState,
}: {
  state: PawPartyState | null;
  setState: React.Dispatch<React.SetStateAction<PawPartyState | null>>;
}) {
  const [tab, setTab] = useState<number>(0); // 0=Party, 1=Pets, 2=Chat, 3=History, 4=Settings
  const [mountedTabs, setMountedTabs] = useState<Record<number, boolean>>({ 0: true });
  const [requestedSocialSub, setRequestedSocialSub] = useState<number | null>(null);
  const [dailyRange, setDailyRange] = useState<number>(30);
  const [uiTheme, setUiTheme] = useState<UiTheme>(() => getUiTheme());
  const lastTabSyncRef = useRef<Record<number, number>>({});

  useEffect(() => {
    setMountedTabs(prev => (prev[tab] ? prev : { ...prev, [tab]: true }));
  }, [tab]);

  // Reset off-screen mounted tabs on theme change so SVG card dimensions & styles rebuild cleanly
  useEffect(() => {
    setMountedTabs({ [tab]: true });
  }, [uiTheme]);

  useEffect(() => {
    hydrateUiTheme().catch(() => {});
    return subscribeUiTheme(t => setUiTheme(t));
  }, []);

  // Sync Android system status/navigation bar colors with the active OTA theme (APK v4.36+)
  useEffect(() => {
    const barCfg =
      uiTheme === 'darkglass'
        ? { statusBarColor: '#0A0F1E', navBarColor: '#0C1224', lightStatusIcons: false, lightNavIcons: false }
        : uiTheme === 'relief'
          ? { statusBarColor: '#EAE6DF', navBarColor: '#EFECE6', lightStatusIcons: true, lightNavIcons: true }
          : uiTheme === 'celestial'
          ? { statusBarColor: '#050507', navBarColor: '#09080C', lightStatusIcons: false, lightNavIcons: false }
        : uiTheme === 'ukiyoe'
          ? { statusBarColor: '#FAF2E1', navBarColor: '#162E4A', lightStatusIcons: true, lightNavIcons: false }
          : uiTheme === 'sketch'
            ? { statusBarColor: '#FFFDF8', navBarColor: '#FFFDF8', lightStatusIcons: true, lightNavIcons: true }
              : uiTheme === 'classic'
                ? { statusBarColor: '#FDF8F2', navBarColor: '#FFFFFF', lightStatusIcons: true, lightNavIcons: true }
                : { statusBarColor: '#F7F1E8', navBarColor: '#F5EFE6', lightStatusIcons: true, lightNavIcons: true };
    PlatformBridge.setSystemBars(barCfg).catch(() => {});
  }, [uiTheme]);

  // Ensure any previously-installed whole-screen shader (e.g. from older OTA bundles) is cleared cleanly
  useEffect(() => {
    PlatformBridge.setScreenShader({ enabled: false }).catch(() => {});
  }, [uiTheme]);

  const dialog = useDialog();
  const notify = useNotify();
  const { local, gacha, postcards, room, updates } = useChannels(state);
  const { activeAvailableTickets } = useActiveGachaSummary(state);
  const lang = local.language;
  const isZh = lang === 'zh';

  // Confirm OTA bundle booted cleanly & subscribe to native bridge state
  useEffect(() => {
    PawPartyBridge.markBootHealthy();
    PawPartyBridge.getState().then(initial => {
      if (initial) {
        OptimisticSync.reconcileWithState(initial);
        setState(prev => mergeStructuralState(prev, initial));
      }
    });
    return PawPartyBridge.subscribeState(next => {
      OptimisticSync.reconcileWithState(next);
      setState(prev => mergeStructuralState(prev, next));
    });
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

  // Server-driven in-app system announcements (Firestore `appConfig/announcement`)
  useSystemAnnouncement(state, setTab);

  // Rotating low-priority gameplay tips banner
  useRotatingTips(Boolean(local.initialized && local.profile?.setupComplete), lang);

  // Auto-open Permissions Setup Dialog strictly on app open (cold start) and resume (background -> active),
  // never while backgrounded and never re-triggered when other dialogs open/close.
  const dialogRef = useRef(dialog);
  dialogRef.current = dialog;
  useEffect(() => {
    if (!local.initialized || !local.profile?.setupComplete) return;
    let cancelled = false;
    let prevAppState = AppState.currentState || 'active';

    const checkAndPromptPermissions = async () => {
      if (Platform.OS !== 'web' && AppState.currentState !== 'active') return;
      const cur = latestStateRef.current;
      if (cancelled || !cur || !cur.initialized || !cur.profile.setupComplete) return;
      if (dialogRef.current.hasDialog(PERMISSION_SETUP_DIALOG_ID)) return;
      const result = await fetchPermissionChecklist(cur).catch(() => null);
      if (cancelled || !result || result.allChecked) return;
      if (Platform.OS !== 'web' && AppState.currentState !== 'active') return;
      if (dialogRef.current.hasDialog(PERMISSION_SETUP_DIALOG_ID)) return;
      dialogRef.current.openDialog({
        id: PERMISSION_SETUP_DIALOG_ID,
        render: (close, liveState) => (
          <PermissionSetupDialog
            state={liveState ?? cur}
            initialChecklist={result}
            onClose={close}
          />
        ),
      });
    };

    const bootTimer = setTimeout(() => {
      checkAndPromptPermissions().catch(() => {});
    }, 600);

    const sub = AppState?.addEventListener?.('change', next => {
      const wasBackground = prevAppState === 'background';
      prevAppState = next;
      if (wasBackground && next === 'active') {
        checkAndPromptPermissions().catch(() => {});
      }
    });

    return () => {
      cancelled = true;
      clearTimeout(bootTimer);
      sub?.remove?.();
    };
  }, [local.initialized, local.profile?.setupComplete]);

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
          if (recoveryInFlightRef.current) return;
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
            PawPartyBridge.syncSteps();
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
        if (online && !after.isSyncing && !recoveryInFlightRef.current) {
          recoveryInFlightRef.current = true;
          try {
            if (PlatformBridge.hasRpc()) {
              try {
                await PlatformBridge.auth.getIdToken(true);
                await PlatformBridge.call('fs.disableNetwork');
                await new Promise(r => setTimeout(r, 150));
                await PlatformBridge.call('fs.enableNetwork');
              } catch {
                // ignore and still trigger syncSteps
              }
            }
            if (cancelled || !isForeground || myGen !== generation) return;
            PawPartyBridge.syncSteps();
            setTimeout(() => {
              if (!cancelled && isForeground) tryFlushOutbox.current(true);
            }, 1500);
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

  // Auto-flush offline queued chat messages & optimistic actions (reactions, replies, deletes, cheers)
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
    OptimisticSync.flush(() => latestStateRef.current, {
      ignoreIsOfflineFlag: probeWhenOffline,
    }).catch(() => {});
    if (cur.profile.userId) {
      flushDirtyPetHearts(cur.profile.userId).catch(() => {});
    }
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

  // OTA-driven fixed 150,000-step Weekly Room Co-op Goal claimer (zero APK update needed).
  // Waits until `!isSyncing` + 1.5s settle so native `loadGachaData()` finishes before OTA writes.
  const coopWeekStart = state?.roomCurrent?.weekStart || '';
  const coopTotalRaw = state?.roomCurrent?.coopTotalRawSteps ?? 0;
  const coopClaimedNative = !!state?.roomCurrent?.coopClaimedThisWeek;
  const isSyncingNow = !!state?.isSyncing;
  const foodCatalogLen = state?.foodCatalog?.length ?? 0;
  const spentStepsVal = state?.gachaState?.spentSteps;
  const roomPlayerCount = state?.roomCurrent?.players?.length ?? 0;
  useEffect(() => {
    const cur = latestStateRef.current;
    if (
      !cur ||
      !cur.initialized ||
      !cur.profile.setupComplete ||
      cur.isOffline ||
      isSyncingNow ||
      foodCatalogLen === 0 ||
      !coopWeekStart ||
      coopClaimedNative ||
      coopTotalRaw < FIXED_ROOM_COOP_TARGET
    ) {
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      const latest = latestStateRef.current;
      if (!latest || latest.isOffline || latest.isSyncing) return;
      CoopGoalService.checkAndClaimIfReached(latest)
        .then(awarded => {
          if (cancelled || !awarded || awarded.length === 0) return;
          const l = latestStateRef.current?.language ?? latest.language;
          const snackText = awarded.map(s => `${s.emoji} ${foodDisplayName(l, s)}`).join(' & ');
          notify.toast(
            t3(
              l,
              `🏔️ Room Goal Reached! +1 Pull & ${snackText}!`,
              `🏔️ 房間目標達成！獲得 +1 抽獎券與 ${snackText}！`,
              `🏔️ 방 목표 달성! 뽑기 +1 & ${snackText} 획득!`,
            ),
            'success',
            4000,
          );
        })
        .catch(() => {});
    }, 1500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    local.initialized,
    local.profile?.setupComplete,
    local.isOffline,
    isSyncingNow,
    foodCatalogLen,
    spentStepsVal,
    roomPlayerCount,
    coopWeekStart,
    coopTotalRaw,
    coopClaimedNative,
  ]);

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
      const suppressDelete =
        PostcardService.isSuppressingDeleteToast() &&
        /deleted|刪除|삭제/i.test(state.infoMessage);
      if (!suppressDelete) {
        notify.toast(`✅ ${state.infoMessage}`, 'success', 2600);
      }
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
          <KickedDialog roomId={roomId} lang={(live ?? state).language} onClose={close} />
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

  const dismissedSocialIdsRef = useRef<Set<string>>(new Set());
  const dismissedForageSigRef = useRef<string>('');

  useEffect(() => {
    if (!state?.profile.setupComplete || gacha.recentForageDrops.length === 0) return;
    const sig = gacha.recentForageDrops.map(d => `${d.skinId}:${d.foodId}`).join('|');
    if (sig === dismissedForageSigRef.current) return;
    const snapshot = [...gacha.recentForageDrops];
    dialog.openDialog({
      id: 'sys_forage_drops',
      onDismiss: () => {
        dismissedForageSigRef.current = sig;
        PawPartyBridge.dismissForageDrops();
      },
      render: (close, live) => (
        <ForageDropsDialog
          state={live ?? state}
          drops={snapshot}
          allUnlockedSkins={gacha.allUnlockedSkins}
          onClose={close}
        />
      ),
    });
  }, [state?.profile.setupComplete, gacha.recentForageDrops.length]);

  useEffect(() => {
    if (!state?.profile.setupComplete || room.incomingSocialEvents.length === 0) return;
    const unseen = room.incomingSocialEvents.filter(
      ev => !dismissedSocialIdsRef.current.has(ev.id),
    );
    if (unseen.length === 0) return;

    let cancelled = false;
    const snapshot = [...unseen];
    const markAllDismissed = () => {
      for (const ev of snapshot) dismissedSocialIdsRef.current.add(ev.id);
      PawPartyBridge.dismissSocialInbox();
    };

    const maybeShowOrSilence = async () => {
      // If Android OS notifications are already enabled, skip the redundant in-app dialog
      let osNotifEnabled = state.notificationsEnabled === true;
      try {
        const perm = await PlatformBridge.perm.getStatus();
        if (perm && typeof perm.notifications === 'boolean') {
          osNotifEnabled = perm.notifications;
        }
      } catch {
        // fall back to state.notificationsEnabled
      }
      if (cancelled) return;
      if (osNotifEnabled) {
        markAllDismissed();
        return;
      }
      dialog.openDialog({
        id: 'sys_social_inbox',
        onDismiss: markAllDismissed,
        render: (close, live) => (
          <SocialInboxDialog state={live ?? state} events={snapshot} onClose={close} />
        ),
      });
    };

    maybeShowOrSilence();
    return () => {
      cancelled = true;
    };
  }, [state?.profile.setupComplete, room.incomingSocialEvents]);

  const handlePickCustomAvatar = async () => {
    if (state && state.nativeVersionCode < 75) {
      dialog.openDialog({
        id: 'avatar_shell_req',
        render: close => (
          <ConfirmDialog
            icon="📦"
            title={t3(lang, 'App Shell Update Required', '需要更新應用程式主體', '앱 셸 업데이트 필요')}
            message={t3(
              lang,
              'Custom photo avatars require App Shell v4.11+. Please update in Settings.',
              '自訂頭像照片需要應用程式主體 v4.11+。請至「設定 → 檢查主體版本更新」安裝！',
              '사진 아바타는 앱 셸 v4.11+가 필요해요. 설정에서 업데이트해 주세요!',
            )}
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
        displayLabel: t3(lang, 'Custom Photo', '自訂頭像', '사진 아바타'),
      });
      notify.toast(t3(lang, '📷 Custom photo updated!', '📷 已更新自訂頭像！', '📷 사진 아바타가 변경되었어요!'));
    }
  };

  const activeRoomId = state?.profile.roomId ?? '';
  const myUserIdForSeen = state?.profile.userId ?? '';
  const chatSeenVer = useChatSeenVersion(activeRoomId);
  useEffect(() => {
    if (activeRoomId && room.bulletinPosts.length > 0) {
      seedInitialIfNeeded(activeRoomId, room.bulletinPosts);
    }
  }, [activeRoomId, room.bulletinPosts, chatSeenVer]);

  const unreadChatMessages = useMemo(() => {
    if (!activeRoomId || !isRoomSeenInitialized(activeRoomId)) {
      return room.unreadChatCount;
    }
    return getTotalUnreadChatCount(activeRoomId, room.bulletinPosts, myUserIdForSeen);
  }, [activeRoomId, room.bulletinPosts, room.unreadChatCount, myUserIdForSeen, chatSeenVer]);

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
    <SafeAreaView key={uiTheme} style={styles.container}>
      {/* Rich warm sunset-aurora wallpaper behind frosted-glass cards */}
      {uiTheme === 'glass' && (
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
        {/* Warm coral-apricot sunrise glow (top-left) */}
        <View
          style={{
            position: 'absolute',
            top: -90,
            left: -80,
            width: 320,
            height: 320,
            borderRadius: 160,
            backgroundColor: 'rgba(255, 148, 112, 0.44)',
          }}
        />
        <View
          style={{
            position: 'absolute',
            top: -30,
            left: -20,
            width: 210,
            height: 210,
            borderRadius: 105,
            backgroundColor: 'rgba(255, 184, 130, 0.42)',
          }}
        />
        {/* Golden sunlit amber glow (upper-right) */}
        <View
          style={{
            position: 'absolute',
            top: 40,
            right: -100,
            width: 300,
            height: 300,
            borderRadius: 150,
            backgroundColor: 'rgba(255, 206, 110, 0.48)',
          }}
        />
        {/* Dreamy rose-lavender mist (mid-left) */}
        <View
          style={{
            position: 'absolute',
            top: 260,
            left: -90,
            width: 290,
            height: 290,
            borderRadius: 145,
            backgroundColor: 'rgba(228, 162, 232, 0.36)',
          }}
        />
        {/* Soft sky-mint breeze (mid-right) */}
        <View
          style={{
            position: 'absolute',
            bottom: 180,
            right: -85,
            width: 290,
            height: 290,
            borderRadius: 145,
            backgroundColor: 'rgba(130, 222, 212, 0.38)',
          }}
        />
        {/* Warm peach-rose glow behind floating bottom dock */}
        <View
          style={{
            position: 'absolute',
            bottom: -90,
            left: 30,
            width: 320,
            height: 280,
            borderRadius: 160,
            backgroundColor: 'rgba(255, 162, 142, 0.44)',
          }}
        />
      </View>
      )}

      {uiTheme === 'darkglass' && (
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
        <NativeGradient
          colors={['#050915', '#0B1328', '#080F22', '#050814']}
          angle={160}
          noiseAlpha={0.035}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
        <NativeSvg
          xml={SVG_DARKGLASS_BACKDROP}
          scaleMode="stretch"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
      </View>
      )}

      {uiTheme === 'relief' && (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        >
          <NativeGradient
            colors={['#E2DDD4', '#D9D3C9', '#E0DBD1', '#D5CEC3']}
            angle={145}
            noiseAlpha={0.05}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          />
          <NativeSvg
            xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 280">
              <path d="M -24,46 C 52,8 118,108 202,64 C 272,26 318,86 384,42" fill="none" stroke="#9B9285" stroke-width="32" stroke-opacity="0.34" stroke-linecap="round" transform="translate(4,7)"/>
              <path d="M -24,46 C 52,8 118,108 202,64 C 272,26 318,86 384,42" fill="none" stroke="#F4F1EB" stroke-width="26" stroke-linecap="round"/>
              <path d="M -24,46 C 52,8 118,108 202,64 C 272,26 318,86 384,42" fill="none" stroke="#FFFFFF" stroke-width="8.5" stroke-opacity="0.92" stroke-linecap="round" transform="translate(-2.5,-4)"/>
              <path d="M -14,136 C 68,94 140,176 238,124 C 298,92 334,136 384,110" fill="none" stroke="#9F9689" stroke-width="24" stroke-opacity="0.30" stroke-linecap="round" transform="translate(3.5,5.5)"/>
              <path d="M -14,136 C 68,94 140,176 238,124 C 298,92 334,136 384,110" fill="none" stroke="#EFECE5" stroke-width="19" stroke-linecap="round"/>
              <path d="M -14,136 C 68,94 140,176 238,124 C 298,92 334,136 384,110" fill="none" stroke="#FFFFFF" stroke-width="5.5" stroke-opacity="0.86" stroke-linecap="round" transform="translate(-2,-3)"/>
              <circle cx="48" cy="24" r="5" fill="#F7F4EE" stroke="#BEB5A7" stroke-width="1"/>
              <circle cx="312" cy="88" r="4" fill="#F7F4EE" stroke="#BEB5A7" stroke-width="1"/>
            </svg>`}
            scaleMode="cover"
            style={{ position: 'absolute', top: 30, left: 0, right: 0, height: 270 }}
          />
          <NativeSvg
            xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 280">
              <path d="M -20,218 C 68,248 134,164 226,196 C 292,218 334,174 385,198" fill="none" stroke="#BDB5A8" stroke-width="28" stroke-opacity="0.34" stroke-linecap="round" transform="translate(3,5)"/>
              <path d="M -20,218 C 68,248 134,164 226,196 C 292,218 334,174 385,198" fill="none" stroke="#F4F1EB" stroke-width="24" stroke-linecap="round"/>
              <path d="M -20,218 C 68,248 134,164 226,196 C 292,218 334,174 385,198" fill="none" stroke="#FFFFFF" stroke-width="7.5" stroke-opacity="0.88" stroke-linecap="round" transform="translate(-2,-3)"/>
            </svg>`}
            scaleMode="cover"
            style={{ position: 'absolute', bottom: 32, left: 0, right: 0, height: 260 }}
          />
        </View>
      )}

      {uiTheme === 'sketch' && (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        >
          <NativeGradient
            colors={['#FAF4E8', '#EEF2FA', '#F9F2EA', '#EEF7F1']}
            angle={165}
            noiseAlpha={0.05}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          />
          <Image
            source={{ uri: SKETCH_PAPER_BG_URI }}
            resizeMode="cover"
            style={{ width: '100%', height: '100%', opacity: 0.34 }}
          />
          <NativeSvg
            xml={SVG_SKETCH_JEWEL_BG}
            scaleMode="cover"
            style={{ position: 'absolute', top: 36, left: 0, right: 0, height: 280 }}
          />
          <NativeSvg
            xml={SVG_SKETCH_JEWEL_BG}
            scaleMode="cover"
            style={{
              position: 'absolute',
              bottom: 24,
              left: 0,
              right: 0,
              height: 260,
              opacity: 0.88,
            }}
          />
        </View>
      )}

      {uiTheme === 'celestial' && (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        >
          <NativeGradient
            colors={['#040406', '#0A090D', '#070609', '#040406']}
            angle={160}
            noiseAlpha={0.08}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          />
          <NativeSvg
            xml={SVG_CELESTIAL_SKY}
            scaleMode="cover"
            style={{ position: 'absolute', top: 24, left: 0, right: 0, height: 280 }}
          />
          <NativeSvg
            xml={SVG_CELESTIAL_SKY}
            scaleMode="cover"
            style={{
              position: 'absolute',
              bottom: 10,
              left: 0,
              right: 0,
              height: 260,
              opacity: 0.72,
              transform: [{ scaleX: -1 }],
            }}
          />
        </View>
      )}

      {uiTheme === 'ukiyoe' && (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        >
          <NativeGradient
            colors={['#234E76', '#6F92A6', '#E9CFA0', '#E5A276', '#DFC191']}
            angle={180}
            noiseAlpha={0.1}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          />
          <NativeSvg
            xml={SVG_UKIYOE_BG_TOP}
            scaleMode="cover"
            style={{ position: 'absolute', top: 40, left: 0, right: 0, height: 290 }}
          />
          <NativeSvg
            xml={SVG_UKIYOE_BG_WAVE}
            scaleMode="cover"
            style={{ position: 'absolute', bottom: 40, left: 0, right: 0, height: 360 }}
          />
        </View>
      )}

      <GlobalHeader state={state} />
      <GlobalBannerSlot />

      <View style={{ flex: 1 }}>
        {mountedTabs[0] && (
          <FrozenTabPane isActive={tab === 0}>
            <PartyTab
              state={state}
              allUnlockedSkins={gacha.allUnlockedSkins}
              stepSourceBadge={local.stepSourceBadge}
              isActive={tab === 0}
            />
          </FrozenTabPane>
        )}
        {mountedTabs[1] && (
          <FrozenTabPane isActive={tab === 1}>
            <PetsTab
              state={state}
              allUnlockedSkins={gacha.allUnlockedSkins}
              onPickCustomAvatar={handlePickCustomAvatar}
              isActive={tab === 1}
            />
          </FrozenTabPane>
        )}
        {mountedTabs[2] && (
          <FrozenTabPane isActive={tab === 2}>
            <SocialTab
              state={state}
              allUnlockedSkins={gacha.allUnlockedSkins}
              combinedPostcards={postcards.combinedPostcards}
              unreadChatMessages={unreadChatMessages}
              unreadPostcards={postcards.unreadPostcards}
              requestedSubTab={requestedSocialSub}
              onConsumedSubTab={() => setRequestedSocialSub(null)}
              isActive={tab === 2}
            />
          </FrozenTabPane>
        )}
        {mountedTabs[3] && (
          <FrozenTabPane isActive={tab === 3}>
            <HistoryTab state={state} dailyRange={dailyRange} onChangeDailyRange={setDailyRange} />
          </FrozenTabPane>
        )}
        {mountedTabs[4] && (
          <FrozenTabPane isActive={tab === 4}>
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
          </FrozenTabPane>
        )}
      </View>

      <OutboxRetryManager
        roomId={local.profile?.roomId || ''}
        enabled={!!(local.initialized && local.profile?.setupComplete)}
        onTick={() => tryFlushOutbox.current(true)}
      />
      <View
        style={[
          styles.bottomBar,
          (uiTheme === 'ukiyoe' || uiTheme === 'celestial' || uiTheme === 'sketch' || uiTheme === 'relief') && {
            backgroundColor: 'transparent',
            borderWidth: 0,
            borderTopWidth: 0,
            borderBottomWidth: 0,
            borderColor: 'transparent',
            elevation: 0,
            paddingTop: 14,
            overflow: 'visible',
          },
        ]}
      >
        {(uiTheme === 'ukiyoe' || uiTheme === 'celestial' || uiTheme === 'sketch' || uiTheme === 'relief') && (
          <View
            pointerEvents="none"
            style={{ position: 'absolute', top: -8, left: -4, right: -4, bottom: -2 }}
          >
            <NativeSvg
              xml={
                uiTheme === 'ukiyoe'
                  ? SVG_UKIYOE_BRIDGE_NAV
                  : uiTheme === 'celestial'
                    ? SVG_CELESTIAL_NAV_DOME
                    : uiTheme === 'relief'
                      ? SVG_RELIEF_NAV_WAVE
                      : SVG_SKETCH_NAV_TABS
              }
              scaleMode="stretch"
              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
            />
          </View>
        )}
        {[
          { idx: 0, icon: '🏃', label: t3(lang, 'Party', '派對', '파티') },
          { idx: 1, icon: '🐾', label: t3(lang, 'Pets', '寵物', '펫'), badge: activeAvailableTickets },
          { idx: 2, icon: '💬', label: t3(lang, 'Social', '社交', '소셜'), badge: unreadChatMessages + postcards.unreadPostcards },
          { idx: 3, icon: '📊', label: t3(lang, 'History', '紀錄', '기록') },
          { idx: 4, icon: '⚙️', label: t3(lang, 'Settings', '設定', '설정') },
        ].map(item => {
          const active = tab === item.idx;
          return (
            <TouchableOpacity
              key={item.idx}
              style={[
                styles.navItem,
                active && styles.navItemActive,
                active && uiTheme === 'relief' && [RELIEF_TRANSPARENT_BOX, { paddingHorizontal: 8, paddingVertical: 5 }],
              ]}
              onPress={() => {
                if (item.idx === tab) return;
                setTab(item.idx);
                const now = Date.now();
                const last = lastTabSyncRef.current[item.idx] ?? 0;
                if (now - last > 15_000) {
                  lastTabSyncRef.current[item.idx] = now;
                  if (item.idx === 0) PawPartyBridge.syncSteps();
                  if (item.idx === 1) PawPartyBridge.loadGachaData();
                  if (item.idx === 2) PawPartyBridge.loadPostcards();
                }
              }}
            >
              {active && <ReliefBackdrop kind="plaque" />}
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
