import { NativeEventEmitter, NativeModules } from 'react-native';
import type { OtaCheckResult, PawPartyState } from './types';

const Native = NativeModules.PawPartyNative;
const emitter = Native ? new NativeEventEmitter(Native) : null;

const OTA_MANIFEST_URL =
  'https://raw.githubusercontent.com/ChihChiu29/games2/main/stepparty/ota/v4/manifest.json';
const GITHUB_RELEASES_API =
  'https://api.github.com/repos/ChihChiu29/games2/releases?per_page=100';

function isNewerSemver(remote: string, current: string): boolean {
  const r = remote.trim().replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const c = current.trim().replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const len = Math.max(r.length, c.length);
  for (let i = 0; i < len; i++) {
    const rv = r[i] ?? 0;
    const cv = c[i] ?? 0;
    if (rv !== cv) return rv > cv;
  }
  return false;
}

export interface FallbackApkRelease {
  versionName: string;
  downloadUrl: string;
  releaseNotes: string;
}

export async function fetchLatestGithubApkRelease(
  currentVersionName: string,
): Promise<{ hasUpdate: boolean; latest: FallbackApkRelease | null; error?: string }> {
  try {
    const resp = await fetch(GITHUB_RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!resp.ok) return { hasUpdate: false, latest: null, error: `GitHub HTTP ${resp.status}` };
    const arr = await resp.json();
    if (!Array.isArray(arr)) return { hasUpdate: false, latest: null };
    let best: FallbackApkRelease | null = null;
    for (const rel of arr) {
      if (rel?.draft || rel?.prerelease) continue;
      const tag = String(rel?.tag_name || '');
      const assets = Array.isArray(rel?.assets) ? rel.assets : [];
      const apk = assets.find((a: any) => {
        const n = String(a?.name || '').toLowerCase();
        return n.endsWith('.apk') && (n.includes('stepparty') || tag.toLowerCase().startsWith('stepparty'));
      });
      if (!apk?.browser_download_url) continue;
      const m = (tag + ' ' + String(apk.name || '')).match(/v?(\d+(?:\.\d+)+)/i);
      if (!m) continue;
      const ver = m[1];
      const cand: FallbackApkRelease = {
        versionName: ver,
        downloadUrl: String(apk.browser_download_url),
        releaseNotes: String(rel?.body || '').trim(),
      };
      if (!best || isNewerSemver(cand.versionName, best.versionName)) {
        best = cand;
      }
    }
    if (best && isNewerSemver(best.versionName, currentVersionName)) {
      return { hasUpdate: true, latest: best };
    }
    return { hasUpdate: false, latest: best };
  } catch (e: any) {
    return { hasUpdate: false, latest: null, error: String(e?.message || e) };
  }
}

let lastNativeGachaMutationMs = 0;

export function markNativeGachaMutation(): void {
  lastNativeGachaMutationMs = Date.now();
}

/**
 * Waits until at least `minQuietMs` have elapsed since the last native `saveGachaUserState()`
 * trigger (poke 600ms debounce, feed, snack gift, postcard pin) so OTA Firestore writes to
 * `users/{uid}/gacha/state` cannot be clobbered by a stale native flush.
 */
export async function waitForNativeGachaSettle(minQuietMs = 1200): Promise<void> {
  for (let i = 0; i < 4; i++) {
    const remaining = minQuietMs - (Date.now() - lastNativeGachaMutationMs);
    if (remaining <= 0) return;
    await new Promise<void>(resolve => setTimeout(resolve, remaining));
  }
}

export const PawPartyBridge = {
  markBootHealthy: () => Native?.markBootHealthy(),
  getState: async (): Promise<PawPartyState | null> => {
    if (!Native) return null;
    const raw: string = await Native.getStateJson();
    if (!raw || raw === '{}') return null;
    return JSON.parse(raw) as PawPartyState;
  },
  subscribeState: (cb: (state: PawPartyState) => void) => {
    if (!emitter) return () => {};
    // Coalesce rapid bursts of PawPartyStateChanged (e.g. queued native pokePet flushes)
    // so only the latest snapshot is JSON.parsed & rendered per frame, keeping touch
    // handling (like closing a dialog immediately after rapid taps) 100% responsive.
    let pendingRaw: string | null = null;
    let flushTimer: ReturnType<typeof setTimeout> | null = null;
    const flush = () => {
      flushTimer = null;
      const raw = pendingRaw;
      pendingRaw = null;
      if (!raw) return;
      try {
        cb(JSON.parse(raw) as PawPartyState);
      } catch {
        // ignore malformed JSON
      }
    };
    const sub = emitter.addListener('PawPartyStateChanged', (raw: string) => {
      pendingRaw = raw;
      if (!flushTimer) {
        flushTimer = setTimeout(flush, 16);
      }
    });
    return () => {
      if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      pendingRaw = null;
      sub.remove();
    };
  },
  checkOtaAvailable: async (currentVersion?: string, nativeVersionCode?: number): Promise<OtaCheckResult | null> => {
    if (Native?.checkOtaAvailable) {
      const raw: string = await Native.checkOtaAvailable();
      return JSON.parse(raw) as OtaCheckResult;
    }
    // JS-level check-only fallback for pre-v4.8 native shells (never auto-downloads!)
    if (!currentVersion) return null;
    try {
      const resp = await fetch(`${OTA_MANIFEST_URL}?t=${Date.now()}`);
      if (!resp.ok) return null;
      const m = await resp.json();
      const remoteVer = String(m.bundleVersion || '').trim();
      const minCode = Number(m.minNativeVersionCode || 1);
      if (nativeVersionCode && nativeVersionCode < minCode) {
        return { updated: false, version: currentVersion, changelogEn: '', changelogZh: '', message: `Newer App Shell required (#${minCode})` };
      }
      if (remoteVer && isNewerSemver(remoteVer, currentVersion)) {
        return {
          updated: true,
          version: remoteVer,
          changelogEn: String(m.changelogEn || ''),
          changelogZh: String(m.changelogZh || ''),
          message: `Content Patch v${remoteVer} available`,
        };
      }
      return { updated: false, version: currentVersion, changelogEn: '', changelogZh: '', message: `Up to date (v${currentVersion})` };
    } catch {
      return null;
    }
  },
  checkOtaUpdate: async (): Promise<OtaCheckResult> => {
    const raw: string = await Native.checkOtaUpdate();
    return JSON.parse(raw) as OtaCheckResult;
  },
  reloadApp: () => Native?.reloadApp(),
  toggleLanguage: () => Native?.toggleLanguage(),
  toggleBgm: () => Native?.toggleBgm(),
  clearMessages: () => Native?.clearMessages(),
  syncSteps: () => Native?.syncSteps(),
  requestHealthConnect: () => Native?.requestHealthConnect(),
  loadGachaData: () => Native?.loadGachaData(),
  drawGacha: () => Native?.drawGacha(),
  dismissGachaResult: () => Native?.dismissGachaResult(),
  pokePet: (skinId: string) => {
    markNativeGachaMutation();
    return Native?.pokePet(skinId);
  },
  feedPet: (skinId: string, foodId: string) => {
    markNativeGachaMutation();
    return Native?.feedPet(skinId, foodId);
  },
  giftSnack: (foodId: string, toUserId: string, toDisplayName: string) => {
    markNativeGachaMutation();
    return Native?.giftSnack(foodId, toUserId, toDisplayName);
  },
  equipAvatar: (payload: {
    avatarType: string;
    avatarId: string;
    avatarBase64?: string | null;
    avatarFrame1Url?: string | null;
    avatarFrame2Url?: string | null;
    displayLabel: string;
  }) => {
    // Android org.json.JSONObject.optString(key, "") returns literal "null" when JSON value is null.
    // Coerce null/invalid values to "" so existing APK's `.ifBlank { null }` stores real null.
    const clean = (v?: string | null) => (!v || v === 'null' || v === 'undefined' ? '' : v);
    return Native?.equipAvatar(
      JSON.stringify({
        ...payload,
        avatarBase64: clean(payload.avatarBase64),
        avatarFrame1Url: clean(payload.avatarFrame1Url),
        avatarFrame2Url: clean(payload.avatarFrame2Url),
      }),
    );
  },
  cheerFriend: (uid: string, name: string) => Native?.cheerFriend(uid, name),
  dismissSocialInbox: () => Native?.dismissSocialInbox(),
  dismissForageDrops: () => Native?.dismissForageDrops(),
  voteToKick: (uid: string, name: string) => Native?.voteToKick(uid, name),
  dismissKickedNotice: () => Native?.dismissKickedNotice(),
  loadPostcards: () => Native?.loadPostcards(),
  acceptDeliveringPostcard: () => Native?.acceptDeliveringPostcard(),
  declineDeliveringPostcard: () => Native?.declineDeliveringPostcard(),
  toggleShowoffPostcard: (id: string) => {
    markNativeGachaMutation();
    return Native?.toggleShowoffPostcard(id);
  },
  deletePostcard: (id: string) => Native?.deletePostcard(id),
  savePostcardToGallery: (id: string) => Native?.savePostcardToGallery(id),
  postBulletin: async (
    text: string,
    existingPostcardId: string | null,
    mentionedUserIds?: string[],
  ): Promise<boolean> => {
    if (Native?.postBulletinWithMentions) {
      return Native.postBulletinWithMentions(
        text,
        existingPostcardId,
        JSON.stringify(mentionedUserIds ?? []),
      );
    }
    return Native?.postBulletin(text, existingPostcardId);
  },
  toggleBulletinLike: (postId: string) => Native?.toggleBulletinLike(postId),
  toggleBulletinReaction: (postId: string, emoji: string) =>
    Native?.toggleBulletinReaction ? Native.toggleBulletinReaction(postId, emoji) : emoji === '❤️' ? Native?.toggleBulletinLike(postId) : undefined,
  addBulletinComment: (postId: string, text: string) => Native?.addBulletinComment?.(postId, text),
  deleteBulletinComment: (postId: string, commentId: string) => Native?.deleteBulletinComment?.(postId, commentId),
  dismissWeeklyRecap: () => Native?.dismissWeeklyRecap?.(),
  markChatRead: () => Native?.markChatRead?.(),
  consumePendingOpenTarget: () => Native?.consumePendingOpenTarget?.(),
  openNotificationSettings: () => Native?.openNotificationSettings?.(),
  sendTestNotification: async (): Promise<boolean> => {
    if (!Native?.sendTestNotification) return false;
    return !!(await Native.sendTestNotification());
  },
  deleteBulletinPost: (postId: string) => Native?.deleteBulletinPost(postId),
  loadRoomHistory: () => Native?.loadRoomHistory(),
  loadDailyHistory: (days: number) => Native?.loadDailyHistory(days),
  completeOnboarding: (payload: {
    displayName: string;
    avatarType: string;
    avatarId: string;
    customMessages: string[];
    roomId: string;
  }) => Native?.completeOnboarding(JSON.stringify(payload)),
  updateProfile: (payload: {
    displayName: string;
    customMessages: string[];
    roomId: string;
    avatarType?: string;
    avatarId?: string;
    avatarBase64?: string | null;
    avatarFrame1Url?: string | null;
    avatarFrame2Url?: string | null;
  }) => {
    const clean = (v?: string | null) => (!v || v === 'null' || v === 'undefined' ? '' : v);
    const normalized: Record<string, unknown> = { ...payload };
    if ('avatarBase64' in payload) normalized.avatarBase64 = clean(payload.avatarBase64);
    if ('avatarFrame1Url' in payload) normalized.avatarFrame1Url = clean(payload.avatarFrame1Url);
    if ('avatarFrame2Url' in payload) normalized.avatarFrame2Url = clean(payload.avatarFrame2Url);
    return Native?.updateProfile(JSON.stringify(normalized));
  },
  checkNativeApkUpdate: async (): Promise<{
    hasUpdate: boolean;
    versionName: string;
    versionCode: number;
    releaseNotes: string;
    error: string | null;
  } | null> => {
    if (!Native?.checkNativeApkUpdate) return null;
    const raw = await Native.checkNativeApkUpdate();
    if (typeof raw === 'string' && raw.startsWith('{')) {
      return JSON.parse(raw);
    }
    return null;
  },
  dismissUpdateBanner: () => Native?.dismissUpdateBanner?.(),
  dismissOtaBanner: () => Native?.dismissOtaBanner?.(),
  clearOtaAndReload: () => Native?.clearOtaAndReload?.(),
  installNativeApkUpdate: () => Native?.installNativeApkUpdate(),
  pickImage: async (options?: { maxDim?: number; quality?: number; cropSquare?: boolean }): Promise<string | null> => {
    if (Native?.pickImage) {
      return Native.pickImage(options ? JSON.stringify(options) : null);
    }
    if (Native?.pickPostcardPhoto) {
      return Native.pickPostcardPhoto();
    }
    return null;
  },
  pickPostcardPhoto: async (): Promise<string | null> => {
    if (Native?.pickImage) return Native.pickImage(null);
    if (!Native?.pickPostcardPhoto) return null;
    return Native.pickPostcardPhoto();
  },
  toggleWalkSquadPet: (skinId: string) => Native?.toggleWalkSquadPet?.(skinId),
  createMomentPostcard: async (payload: {
    messengerSkinId: string;
    photoBase64: string;
    message: string;
    frameBorderHex?: string | null;
    frameBgHex?: string | null;
    stampText?: string | null;
    cropScale?: number;
    cropPanX?: number;
    cropPanY?: number;
  }): Promise<string | null> => {
    if (!Native?.createMomentPostcard) return null;
    return Native.createMomentPostcard(JSON.stringify(payload));
  },
  sendPostcard: (payload: {
    toUserId?: string;
    toDisplayName?: string;
    toUserIds?: string[];
    toDisplayNames?: string[];
    messengerSkinId: string;
    photoBase64: string;
    message: string;
    frameBorderHex?: string | null;
    frameBgHex?: string | null;
    stampText?: string | null;
    cropScale?: number;
    cropPanX?: number;
    cropPanY?: number;
  }) => Native?.sendPostcard(JSON.stringify(payload)),
};
