import { useEffect, useState } from 'react';
import { PawPartyBridge } from '../nativeBridge';
import { PlatformBridge } from '../platformBridge';
import type { PawPartyState, PostcardData } from '../types';
import { normalizeRoomId } from '../utils/domain';
import { ConnectivityService, probeReachability } from './connectivityService';

const TRANSIT_TTL_MS = 14 * 86_400_000;

/**
 * Reads a local app-private file (`localPhotoPath`) into raw base64 (without `data:...;base64,` prefix)
 * using React Native's built-in `fetch` + `FileReader` (100% Pure OTA, zero native bridge needed).
 */
export async function readLocalFileAsBase64(localPath: string): Promise<string | null> {
  if (!localPath || typeof fetch !== 'function' || typeof FileReader === 'undefined') {
    return null;
  }
  const uri = localPath.startsWith('file://') ? localPath : `file://${localPath}`;
  try {
    const resp = await fetch(uri);
    const blob = await resp.blob();
    return await new Promise<string | null>(resolve => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = typeof reader.result === 'string' ? reader.result : '';
        const commaIdx = res.indexOf(',');
        resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res || null);
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export interface SendPhysicalPostcardResult {
  ok: boolean;
  recipientName?: string;
  error?: 'offline' | 'no_bridge' | 'no_media' | 'failed';
}

// Exact event counter (replaces magic 3s wall-clock timer) so native `deletePostcard()`'s
// "Postcard deleted." infoMessage doesn't overwrite our "✉️ Postcard mailed!" toast or
// pop up after posting a postcard to chat.
let pendingSilentDeletes = 0;
// Local postcard IDs consumed on cold start before native `receivedPostcards` finished loading:
// flushed deterministically once `reconcileWithState(next)` observes the ID in `next.receivedPostcards`.
const pendingDeferredLocalDeletes = new Map<string, { silent: boolean }>();

// 0ms optimistic overlay for postcard delete/mail & showoff pin toggles (echo-convergent + 8s safety TTL)
const OVERLAY_TTL_MS = 8000;
const MAX_SHOWOFF_POSTCARDS = 5;
const hiddenPostcardExpiry = new Map<string, number>();
const pinOverrides = new Map<string, { desired: boolean; expiresAtMs: number }>();
const postcardOverlayListeners = new Set<() => void>();

function notifyPostcardOverlay() {
  postcardOverlayListeners.forEach(fn => fn());
}

function scheduleOverlayExpiry(delayMs = OVERLAY_TTL_MS) {
  setTimeout(() => {
    const now = Date.now();
    let changed = false;
    hiddenPostcardExpiry.forEach((exp, id) => {
      if (exp <= now) {
        hiddenPostcardExpiry.delete(id);
        changed = true;
      }
    });
    pinOverrides.forEach((ov, id) => {
      if (ov.expiresAtMs <= now) {
        pinOverrides.delete(id);
        changed = true;
      }
    });
    if (changed) notifyPostcardOverlay();
  }, delayMs + 40);
}

/**
 * Reactive 0ms optimistic overlay for Postcards (hides deleted/mailed cards immediately
 * and flips showoff pin state immediately, converging automatically when native echoes).
 */
export function usePostcardOverlay(state: PawPartyState): {
  hiddenIds: Set<string>;
  isPinned: (cardId: string) => boolean;
} {
  const [, setTick] = useState(0);

  useEffect(() => {
    const bump = () => setTick(t => t + 1);
    postcardOverlayListeners.add(bump);
    return () => {
      postcardOverlayListeners.delete(bump);
    };
  }, []);

  // Echo convergence: prune entries once native state reflects them
  useEffect(() => {
    let changed = false;
    const now = Date.now();
    const receivedIds = new Set(state.receivedPostcards.map(p => p.id));
    hiddenPostcardExpiry.forEach((exp, id) => {
      if (!receivedIds.has(id) || exp <= now) {
        hiddenPostcardExpiry.delete(id);
        changed = true;
      }
    });
    const nativePinned = new Set(state.gachaState.showoffPostcardIds);
    pinOverrides.forEach((ov, id) => {
      if (nativePinned.has(id) === ov.desired || ov.expiresAtMs <= now) {
        pinOverrides.delete(id);
        changed = true;
      }
    });
    if (changed) notifyPostcardOverlay();
  }, [state.receivedPostcards, state.gachaState.showoffPostcardIds]);

  const now = Date.now();
  const activeHidden = new Set<string>();
  hiddenPostcardExpiry.forEach((exp, id) => {
    if (exp > now) activeHidden.add(id);
  });

  const isPinned = (cardId: string): boolean => {
    const ov = pinOverrides.get(cardId);
    if (ov && ov.expiresAtMs > Date.now()) return ov.desired;
    return state.gachaState.showoffPostcardIds.includes(cardId);
  };

  return { hiddenIds: activeHidden, isPinned };
}

/**
 * Physical Postcard service:
 * - Sending a postcard transfers ownership to a single friend and removes it from the sender's inventory.
 * - Posting a postcard to Group Chat consumes it from the poster's inventory (leaving it visible in chat).
 */
export const PostcardService = {
  hidePostcardOptimistic(cardId: string): void {
    if (!cardId) return;
    hiddenPostcardExpiry.set(cardId, Date.now() + OVERLAY_TTL_MS);
    notifyPostcardOverlay();
    scheduleOverlayExpiry();
  },

  restorePostcardOptimistic(cardId: string): void {
    if (!cardId) return;
    if (hiddenPostcardExpiry.delete(cardId)) {
      notifyPostcardOverlay();
    }
  },

  togglePinOptimistic(
    cardId: string,
    nextPinned: boolean,
    currentPinnedIds: string[] = [],
  ): void {
    if (!cardId) return;
    const exp = Date.now() + OVERLAY_TTL_MS;
    pinOverrides.set(cardId, { desired: nextPinned, expiresAtMs: exp });
    // Mirror native FIFO eviction when pinning a 6th postcard
    if (
      nextPinned &&
      currentPinnedIds.length >= MAX_SHOWOFF_POSTCARDS &&
      !currentPinnedIds.includes(cardId)
    ) {
      const evictedId = currentPinnedIds[0];
      if (evictedId) {
        pinOverrides.set(evictedId, { desired: false, expiresAtMs: exp });
      }
    }
    notifyPostcardOverlay();
    scheduleOverlayExpiry();
  },

  /** Consumes one pending silent-delete token when native emits its delete infoMessage. */
  consumeSilentDeleteToast(): boolean {
    if (pendingSilentDeletes <= 0) return false;
    pendingSilentDeletes -= 1;
    return true;
  },

  /**
   * Flushes any deferred local postcard deletes once native `loadPostcards()` populates
   * `next.receivedPostcards` (prevents silent no-op + leaked `pendingSilentDeletes` on cold start).
   */
  reconcileWithState(next: PawPartyState): void {
    if (pendingDeferredLocalDeletes.size === 0 || next.receivedPostcards.length === 0) return;
    const loadedIds = new Set(next.receivedPostcards.map(p => p.id));
    let deletedAny = false;
    pendingDeferredLocalDeletes.forEach((meta, id) => {
      if (loadedIds.has(id)) {
        pendingDeferredLocalDeletes.delete(id);
        if (meta.silent) pendingSilentDeletes += 1;
        PawPartyBridge.deletePostcard(id);
        deletedAny = true;
      }
    });
    if (deletedAny) {
      PawPartyBridge.loadPostcards();
    }
  },

  /**
   * Permanently removes a consumed physical postcard from the player's own inventory
   * (both local storage and, for 5♥ souvenirs, `users/{uid}/postcards/{id}` in Firestore).
   * Accepts either a full `PostcardData` or a raw postcard `id` string (for freshly-created cards).
   */
  async consumeOwnedPostcard(
    state: PawPartyState,
    cardOrId: PostcardData | string,
    options?: { silent?: boolean },
  ): Promise<boolean> {
    const id = typeof cardOrId === 'string' ? cardOrId : cardOrId?.id;
    if (!id) return false;
    const isSouvenir = typeof cardOrId === 'string' ? false : !!cardOrId.isSouvenir;
    if (isSouvenir) {
      if (ConnectivityService.isOffline(state) || !PlatformBridge.isAvailable() || !state.profile.userId) {
        return false;
      }
      try {
        await PlatformBridge.fs.deleteDoc(`users/${state.profile.userId}/postcards/${id}`);
      } catch {
        return false;
      }
      // Unpin 5♥ souvenir after remote delete succeeds (native `deletePostcard` returns early on souvenirs)
      if (state.gachaState.showoffPostcardIds.includes(id)) {
        PawPartyBridge.toggleShowoffPostcard(id);
      }
      PawPartyBridge.loadPostcards();
      return true;
    }
    const loadedInNative = state.receivedPostcards.some(p => p.id === id);
    if (!loadedInNative) {
      // Cold-start guard: native `deletePostcard(id)` no-ops if `receivedPostcards` hasn't loaded yet.
      // Hide immediately and defer the native delete until `reconcileWithState` sees `id`.
      PostcardService.hidePostcardOptimistic(id);
      pendingDeferredLocalDeletes.set(id, { silent: Boolean(options?.silent) });
      PawPartyBridge.loadPostcards();
      return true;
    }
    if (options?.silent) {
      pendingSilentDeletes += 1;
    }
    PawPartyBridge.deletePostcard(id);
    PawPartyBridge.loadPostcards();
    return true;
  },

  /**
   * Mails a physical postcard to a single recipient (preserving the card's existing text verbatim)
   * and removes it from the sender's inventory once delivered to Firestore transit.
   */
  async sendPhysicalCard(
    state: PawPartyState,
    card: PostcardData,
    recipient: { userId: string; displayName: string },
  ): Promise<SendPhysicalPostcardResult> {
    const cleanRoom = normalizeRoomId(state.profile.roomId || '');
    const myUid = state.profile.userId;
    if (!cleanRoom || !myUid || !recipient?.userId) {
      return { ok: false, error: 'failed' };
    }
    if (!PlatformBridge.isAvailable()) {
      return { ok: false, error: 'no_bridge' };
    }
    if (ConnectivityService.isOffline(state) || !(await probeReachability(2000))) {
      return { ok: false, error: 'offline' };
    }

    // Resolve payload media: remote souvenirImageUrl OR existing photoBase64 OR local baked file
    const souvenirUrl = card.souvenirImageUrl || null;
    let photoBase64 = card.photoBase64 || null;
    if (!souvenirUrl && !photoBase64 && card.localPhotoPath) {
      photoBase64 = await readLocalFileAsBase64(card.localPhotoPath);
    }
    if (!souvenirUrl && !photoBase64) {
      return { ok: false, error: 'no_media' };
    }

    const fromName = (state.profile.displayName || '').trim() || 'Friend';
    const rcptName = (recipient.displayName || '').trim() || recipient.userId;
    const cardMsg = (card.message || '').trim().slice(0, 120);
    const nowMs = Date.now();
    const expireAt = PlatformBridge.fs.timestampMs(nowMs + TRANSIT_TTL_MS);
    const pcId = `pc_${nowMs}_${Math.floor(1000 + Math.random() * 9000)}`;

    const payload: Record<string, unknown> = {
      id: pcId,
      fromUserId: myUid,
      fromDisplayName: fromName,
      toUserId: recipient.userId,
      toDisplayName: rcptName,
      messengerSkinId: card.messengerSkinId || state.profile.avatarId || 'shiba',
      messengerFrame1Url: card.messengerFrame1Url ?? null,
      messengerFrame2Url: card.messengerFrame2Url ?? null,
      frameThemeId: card.frameThemeId || 'sunny',
      premadeSceneId: null,
      souvenirImageUrl: souvenirUrl,
      photoBase64: souvenirUrl ? null : photoBase64,
      message: cardMsg,
      // Delivered as a gift postcard owned by the receiver (preserves souvenirImageUrl if 5♥ card)
      isSouvenir: false,
      isBaked: souvenirUrl ? false : !!card.isBaked,
      read: false,
      rejected: false,
      createdAtMs: nowMs,
      expireAt,
    };

    try {
      await PlatformBridge.fs.setDoc(`rooms/${cleanRoom}/postcards/${pcId}`, payload, false);
    } catch {
      return { ok: false, error: 'failed' };
    }

    // Physical card transfer: remove from sender's inventory once handed to Firestore transit
    await PostcardService.consumeOwnedPostcard(state, card, { silent: true });

    if (recipient.userId !== myUid) {
      PlatformBridge.push
        .send({
          roomId: cleanRoom,
          targets: [{ uid: recipient.userId, eventId: pcId }],
          type: 'postcard',
          fromName,
          preview: cardMsg.slice(0, 60),
          openTarget: 'postcard',
        })
        .catch(() => {});
    }

    return { ok: true, recipientName: rcptName };
  },
};
