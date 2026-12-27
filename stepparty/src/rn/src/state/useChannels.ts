import { useMemo } from 'react';
import { t3 } from '../i18n';
import type { GachaSkin, PawPartyState, PostcardData } from '../types';

/**
 * Channel-isolated selectors implementing design_principle.md §1 (Strict Data Channel Isolation).
 * Slices the native state snapshot into explicit, memoized domain channels so UI modules
 * only depend on the channel they own rather than coupling to a monolithic state object.
 */
export function useChannels(state: PawPartyState | null) {
  const local = useMemo(() => {
    const lang = state?.language ?? 'en';
    const stepStatus = state?.stepSourceStatus ?? '';
    const stepSourceBadge =
      stepStatus === 'HEALTH_CONNECT_READY'
        ? '💚 Health Connect'
        : stepStatus === 'HARDWARE_SENSOR_FALLBACK' || stepStatus === 'SENSOR_FALLBACK'
          ? t3(lang, '📱 Step Sensor', '📱 手機計步器', '📱 기기 만보기')
          : stepStatus === 'HEALTH_CONNECT_NEEDS_PERMISSION'
            ? t3(lang, '⚠️ Allow Steps', '⚠️ 需授權計步', '⚠️ 걸음 권한 필요')
            : t3(lang, '⚪ Steps Offline', '⚪ 計步未就緒', '⚪ 걸음 오프라인');

    return {
      initialized: state?.initialized ?? false,
      firebaseConfigured: state?.firebaseConfigured ?? false,
      language: lang,
      bgmEnabled: state?.bgmEnabled ?? true,
      notificationsEnabled: state?.notificationsEnabled ?? false,
      pendingOpenTarget: state?.pendingOpenTarget ?? null,
      stepSourceStatus: stepStatus,
      stepSourceBadge,
      isOffline: state?.isOffline ?? false,
      isLoading: state?.isLoading ?? false,
      isSyncing: state?.isSyncing ?? false,
      profile: state?.profile ?? null,
    };
  }, [
    state?.initialized,
    state?.firebaseConfigured,
    state?.language,
    state?.bgmEnabled,
    state?.notificationsEnabled,
    state?.pendingOpenTarget,
    state?.stepSourceStatus,
    state?.isOffline,
    state?.isLoading,
    state?.isSyncing,
    state?.profile,
  ]);

  const gacha = useMemo(() => {
    const allUnlockedSkins: GachaSkin[] = [];
    if (state) {
      const map = new Map<string, GachaSkin>();
      for (const sk of state.gachaSeason.skins) {
        if (state.gachaState.unlockedSkinIds.includes(sk.id)) map.set(sk.id, sk);
      }
      for (const [id, sk] of Object.entries(state.gachaState.unlockedSkinsMeta)) {
        if (state.gachaState.unlockedSkinIds.includes(id) && !map.has(id)) map.set(id, sk);
      }
      allUnlockedSkins.push(...map.values());
    }
    return {
      gachaSeason: state?.gachaSeason ?? null,
      gachaState: state?.gachaState ?? null,
      allUnlockedSkins,
      lastGachaRoll: state?.lastGachaRoll ?? null,
      recentForageDrops: state?.recentForageDrops ?? [],
      isDrawingGacha: state?.isDrawingGacha ?? false,
    };
  }, [
    state?.gachaSeason,
    state?.gachaState,
    state?.lastGachaRoll,
    state?.recentForageDrops,
    state?.isDrawingGacha,
  ]);

  const postcards = useMemo(() => {
    const combinedPostcards: { card: PostcardData; inTransit: boolean }[] = [];
    let unreadPostcards = 0;
    if (state) {
      const seen = new Set<string>();
      for (const c of state.receivedPostcards) {
        seen.add(c.id);
        if (!c.read) unreadPostcards++;
        combinedPostcards.push({ card: c, inTransit: false });
      }
      for (const c of state.sentPostcards) {
        if (!seen.has(c.id)) {
          seen.add(c.id);
          combinedPostcards.push({ card: c, inTransit: true });
        }
      }
      combinedPostcards.sort((a, b) => (b.card.createdAtMs || 0) - (a.card.createdAtMs || 0));
    }
    return {
      combinedPostcards,
      unreadPostcards,
      deliveringPostcard: state?.deliveringPostcard ?? null,
      isSendingPostcard: state?.isSendingPostcard ?? false,
    };
  }, [
    state?.receivedPostcards,
    state?.sentPostcards,
    state?.deliveringPostcard,
    state?.isSendingPostcard,
  ]);

  const room = useMemo(
    () => ({
      roomCurrent: state?.roomCurrent ?? null,
      bulletinPosts: state?.bulletinPosts ?? [],
      unreadChatCount: state?.unreadChatCount ?? 0,
      kickVotesByTarget: state?.kickVotesByTarget ?? {},
      kickedFromRoomId: state?.kickedFromRoomId ?? null,
      incomingSocialEvents: state?.incomingSocialEvents ?? [],
      cheeredTodayIds: state?.cheeredTodayIds ?? [],
      weeklyRecap: state?.weeklyRecap ?? null,
    }),
    [
      state?.roomCurrent,
      state?.bulletinPosts,
      state?.unreadChatCount,
      state?.kickVotesByTarget,
      state?.kickedFromRoomId,
      state?.incomingSocialEvents,
      state?.cheeredTodayIds,
      state?.weeklyRecap,
    ],
  );

  const updates = useMemo(
    () => ({
      nativeVersionName: state?.nativeVersionName ?? '',
      nativeVersionCode: state?.nativeVersionCode ?? 0,
      activeJsVersion: state?.activeJsVersion ?? '',
      isUsingOta: state?.isUsingOta ?? false,
      nativeUpdate: state?.nativeUpdate ?? null,
      availableOtaUpdate: state?.availableOtaUpdate ?? null,
      isCheckingNativeUpdate: state?.isCheckingNativeUpdate ?? false,
      isDownloadingNativeUpdate: state?.isDownloadingNativeUpdate ?? false,
      nativeUpdateProgress: state?.nativeUpdateProgress ?? 0,
    }),
    [
      state?.nativeVersionName,
      state?.nativeVersionCode,
      state?.activeJsVersion,
      state?.isUsingOta,
      state?.nativeUpdate,
      state?.availableOtaUpdate,
      state?.isCheckingNativeUpdate,
      state?.isDownloadingNativeUpdate,
      state?.nativeUpdateProgress,
    ],
  );

  return { local, gacha, postcards, room, updates };
}
