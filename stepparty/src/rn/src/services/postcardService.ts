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
async function readLocalFileAsBase64(localPath: string): Promise<string | null> {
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

export interface ForwardPostcardResult {
  sentCount: number;
  sentNames: string[];
  error?: 'offline' | 'no_bridge' | 'no_media' | 'failed';
}

/**
 * Sends an existing postcard (5♥ souvenir, received postcard, or previously created baked card)
 * directly to one or more friends in the current room — skipping the photo-crop/creation wizard.
 */
export const PostcardService = {
  async forwardToFriends(
    state: PawPartyState,
    card: PostcardData,
    recipients: { userId: string; displayName: string }[],
    customMessage?: string,
  ): Promise<ForwardPostcardResult> {
    const cleanRoom = normalizeRoomId(state.profile.roomId || '');
    const myUid = state.profile.userId;
    if (!cleanRoom || !myUid || recipients.length === 0) {
      return { sentCount: 0, sentNames: [], error: 'failed' };
    }
    if (!PlatformBridge.isAvailable()) {
      return { sentCount: 0, sentNames: [], error: 'no_bridge' };
    }
    if (state.isOffline || !(await isNetworkReachable(2500))) {
      return { sentCount: 0, sentNames: [], error: 'offline' };
    }

    // Resolve payload media: remote souvenirImageUrl OR existing photoBase64 OR local baked file
    const souvenirUrl = card.souvenirImageUrl || null;
    let photoBase64 = card.photoBase64 || null;
    if (!souvenirUrl && !photoBase64 && card.localPhotoPath) {
      photoBase64 = await readLocalFileAsBase64(card.localPhotoPath);
    }
    if (!souvenirUrl && !photoBase64) {
      return { sentCount: 0, sentNames: [], error: 'no_media' };
    }

    const fromName = (state.profile.displayName || '').trim() || 'Friend';
    const cleanMsg = (customMessage !== undefined ? customMessage : card.message || '').trim().slice(0, 120);
    const nowMs = Date.now();
    const expireAt = PlatformBridge.fs.timestampMs(nowMs + TRANSIT_TTL_MS);

    const uniqueRecipients = recipients.filter(
      (r, i, arr) => r.userId && arr.findIndex(x => x.userId === r.userId) === i,
    );

    const pushTargets: { uid: string; eventId: string }[] = [];
    const sentNames: string[] = [];

    for (let idx = 0; idx < uniqueRecipients.length; idx++) {
      const rcpt = uniqueRecipients[idx];
      const pcId = `pc_${nowMs + idx}_${Math.floor(1000 + Math.random() * 9000)}`;
      const rcptName = (rcpt.displayName || '').trim() || rcpt.userId;
      const payload: Record<string, unknown> = {
        id: pcId,
        fromUserId: myUid,
        fromDisplayName: fromName,
        toUserId: rcpt.userId,
        toDisplayName: rcptName,
        messengerSkinId: card.messengerSkinId || state.profile.avatarId || 'shiba',
        messengerFrame1Url: card.messengerFrame1Url ?? null,
        messengerFrame2Url: card.messengerFrame2Url ?? null,
        frameThemeId: card.frameThemeId || 'sunny',
        premadeSceneId: null,
        souvenirImageUrl: souvenirUrl,
        photoBase64: souvenirUrl ? null : photoBase64,
        message: cleanMsg,
        // Mark as regular gift postcard so it delivers to recipient's inbox & shows in sentTransit
        isSouvenir: false,
        isBaked: souvenirUrl ? false : !!card.isBaked,
        read: false,
        rejected: false,
        createdAtMs: nowMs + idx,
        expireAt,
      };
      try {
        await PlatformBridge.fs.setDoc(`rooms/${cleanRoom}/postcards/${pcId}`, payload, false);
        sentNames.push(rcptName);
        if (rcpt.userId !== myUid) {
          pushTargets.push({ uid: rcpt.userId, eventId: pcId });
        }
      } catch {
        // Continue trying remaining recipients if one fails
      }
    }

    if (sentNames.length > 0) {
      PawPartyBridge.loadPostcards();
      if (pushTargets.length > 0) {
        PlatformBridge.push
          .send({
            roomId: cleanRoom,
            targets: pushTargets,
            type: 'postcard',
            fromName,
            preview: cleanMsg.slice(0, 60),
            openTarget: 'postcard',
          })
          .catch(() => {});
      }
      return { sentCount: sentNames.length, sentNames };
    }
    return { sentCount: 0, sentNames: [], error: 'failed' };
  },
};
