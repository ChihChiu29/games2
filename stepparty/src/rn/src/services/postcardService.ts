import { PawPartyBridge } from '../nativeBridge';
import { PlatformBridge } from '../platformBridge';
import type { PawPartyState, PostcardData } from '../types';
import { isNetworkReachable } from './chatService';

const TRANSIT_TTL_MS = 14 * 86_400_000;

function normalizeRoomId(raw: string): string {
  return raw.trim().toUpperCase().replace(/[/\\]/g, '').slice(0, 32);
}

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

// Short-lived suppression window so native `deletePostcard()`'s "Postcard deleted." infoMessage
// doesn't overwrite our "✉️ Postcard mailed!" toast or pop up after posting a postcard to chat.
let suppressDeleteToastUntilMs = 0;

/**
 * Physical Postcard service:
 * - Sending a postcard transfers ownership to a single friend and removes it from the sender's inventory.
 * - Posting a postcard to Group Chat consumes it from the poster's inventory (leaving it visible in chat).
 */
export const PostcardService = {
  isSuppressingDeleteToast(): boolean {
    return Date.now() < suppressDeleteToastUntilMs;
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
      if (state.isOffline || !PlatformBridge.isAvailable() || !state.profile.userId) {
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
    if (options?.silent) {
      suppressDeleteToastUntilMs = Date.now() + 3000;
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
    if (state.isOffline || !(await isNetworkReachable(2500))) {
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
