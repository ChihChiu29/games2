import { PawPartyBridge } from '../nativeBridge';
import { PlatformBridge } from '../platformBridge';
import type { BulletinComment, BulletinPost, PawPartyState, PostcardData } from '../types';
import { readLocalFileAsBase64 } from './postcardService';

const MAX_POST_LENGTH = 280;
const MAX_POSTS_PER_ROOM = 500;
const MAX_COMMENT_LENGTH = 80;
const MAX_COMMENTS_PER_POST = 20;
const TRANSIT_TTL_MS = 14 * 86_400_000;
const PLAYER_TTL_MS = 180 * 86_400_000;

/**
 * Fast 2.5s connectivity probe so sending a local-disk picture message right after losing signal
 * (before native `state.isOffline` flips) never hangs inside native `PawPartyBridge.postBulletin`.
 */
export async function isNetworkReachable(timeoutMs = 2500): Promise<boolean> {
  if (typeof fetch !== 'function') return true;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const fetchPromise = fetch('https://clients3.google.com/generate_204', {
      method: 'HEAD',
      cache: 'no-store',
      ...(controller ? { signal: controller.signal } : {}),
    });
    // Prevent unhandled promise rejection if timeoutPromise wins and aborts fetchPromise
    fetchPromise.catch(() => {});
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        try {
          controller?.abort();
        } catch {
          // ignore
        }
        reject(new Error('Connectivity probe timeout'));
      }, timeoutMs);
    });
    const resp = await Promise.race([fetchPromise, timeoutPromise]);
    return Boolean(resp && resp.status === 204);
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function normalizeRoomId(raw: string): string {
  return raw.trim().toUpperCase().replace(/[/\\]/g, '').slice(0, 32);
}

// Per-post promise queue so rapid taps on reactions/replies execute sequentially in order
const postQueues = new Map<string, Promise<unknown>>();
function enqueueForPost<T>(postId: string, task: () => Promise<T>): Promise<T> {
  const prev = postQueues.get(postId) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(task);
  const tracked = next.catch(() => {}).finally(() => {
    if (postQueues.get(postId) === tracked) {
      postQueues.delete(postId);
    }
  });
  postQueues.set(postId, tracked);
  return next;
}

/**
 * OTA-controlled Group Chat mutations & implicit reply notification logic.
 * Uses the generic atomic `PlatformBridge.fs.atomicUpdate` (real Firestore `runTransaction`)
 * + `PlatformBridge.push.send` on v4.31+ APKs so future changes to chat rules, reactions,
 * or notification routing ship 100% via OTA with zero APK reinstalls.
 * Falls back cleanly to legacy `PawPartyBridge` on pre-v4.31 shells.
 */
export const ChatService = {
  async postBulletin(
    state: PawPartyState,
    text: string,
    attachedCard: PostcardData | null,
    mentionedUserIds: string[] = [],
    attachedPostcardId: string | null = null,
  ): Promise<boolean> {
    const trimmed = text.trim().slice(0, MAX_POST_LENGTH);
    const roomId = normalizeRoomId(state.profile.roomId || '');
    const selfUid = (state.profile.userId || '').trim();
    const effectiveCardId = attachedCard?.id ?? attachedPostcardId;
    if ((!trimmed && !effectiveCardId) || !roomId || !selfUid) return false;

    // If PlatformBridge is available and the card has a local-disk WebP without photoBase64,
    // hydrate it directly in JS so we write via PlatformBridge.fs.setDoc (which has a real timeout)
    // instead of native PawPartyBridge.postBulletin (which can hang indefinitely on a stale Firestore channel).
    let hydratedPhotoBase64: string | null = attachedCard?.photoBase64 ?? null;
    if (
      PlatformBridge.isAvailable() &&
      attachedCard &&
      !hydratedPhotoBase64 &&
      attachedCard.localPhotoPath
    ) {
      hydratedPhotoBase64 = await readLocalFileAsBase64(attachedCard.localPhotoPath);
    }

    // Delegate to native only if: pre-v4.31 shell, card metadata not yet hydrated into JS,
    // or JS local-file read failed to hydrate a localPhotoPath card.
    const needsNativeHydration = Boolean(
      (attachedPostcardId && !attachedCard) ||
        (attachedCard && !hydratedPhotoBase64 && attachedCard.localPhotoPath),
    );
    if (!PlatformBridge.isAvailable() || needsNativeHydration) {
      if (state.isOffline) {
        throw new Error('Offline');
      }
      // Verify real reachability before calling native postBulletin (which has no offline timeout)
      const online = await isNetworkReachable(2500);
      if (!online) {
        throw new Error('Offline');
      }
      let nativeTimer: ReturnType<typeof setTimeout> | null = null;
      try {
        return await Promise.race([
          PawPartyBridge.postBulletin(trimmed, effectiveCardId ?? null, mentionedUserIds),
          new Promise<boolean>((_, reject) => {
            nativeTimer = setTimeout(() => reject(new Error('Native postBulletin timeout')), 15_000);
          }),
        ]);
      } finally {
        if (nativeTimer) clearTimeout(nativeTimer);
      }
    }
    if (state.isOffline) {
      throw new Error('Offline');
    }

    const nowMs = Date.now();
    const postId = `post_${nowMs}_${Math.floor(1000 + Math.random() * 9000)}`;
    const senderName = (state.profile.displayName || 'Friend').trim().slice(0, 32) || 'Friend';
    const cleanMentions = Array.from(
      new Set(mentionedUserIds.filter(u => Boolean(u) && u !== selfUid)),
    ).slice(0, 20);

    const postDoc: Record<string, unknown> = {
      id: postId,
      authorUserId: selfUid,
      authorDisplayName: senderName,
      authorAvatarType: state.profile.avatarType || 'preset',
      authorAvatarId: state.profile.avatarId || 'shiba',
      authorAvatarBase64: state.profile.avatarBase64 ?? null,
      authorFrame1Url: state.profile.avatarFrame1Url ?? null,
      authorFrame2Url: state.profile.avatarFrame2Url ?? null,
      text: trimmed,
      likedBy: [],
      mentionedUserIds: cleanMentions,
      reactions: {},
      comments: [],
      createdAtMs: nowMs,
      expireAt: PlatformBridge.fs.timestampMs(nowMs + PLAYER_TTL_MS),
    };
    if (attachedCard) {
      postDoc.attachedPostcard = {
        id: attachedCard.id,
        fromUserId: attachedCard.fromUserId,
        fromDisplayName: attachedCard.fromDisplayName,
        toUserId: attachedCard.toUserId,
        toDisplayName: attachedCard.toDisplayName,
        messengerSkinId: attachedCard.messengerSkinId,
        messengerFrame1Url: attachedCard.messengerFrame1Url ?? null,
        messengerFrame2Url: attachedCard.messengerFrame2Url ?? null,
        frameThemeId: attachedCard.frameThemeId,
        souvenirImageUrl: attachedCard.souvenirImageUrl ?? null,
        photoBase64: hydratedPhotoBase64,
        message: attachedCard.message || '',
        isSouvenir: Boolean(attachedCard.isSouvenir),
        isBaked: Boolean(attachedCard.isBaked),
        createdAtMs: attachedCard.createdAtMs || nowMs,
      };
    }

    await PlatformBridge.fs.setDoc(`rooms/${roomId}/bulletin/${postId}`, postDoc);

    // Best-effort prune oldest posts strictly older than the 500th newest post (avoids fsQuery 500-doc clamp)
    if (state.bulletinPosts.length >= MAX_POSTS_PER_ROOM) {
      const cutoffMs = state.bulletinPosts[MAX_POSTS_PER_ROOM - 1]?.createdAtMs;
      if (typeof cutoffMs === 'number' && cutoffMs > 0) {
        PlatformBridge.fs
          .query(`rooms/${roomId}/bulletin`, {
            where: [{ field: 'createdAtMs', op: '<', value: cutoffMs }],
            orderBy: [{ field: 'createdAtMs', dir: 'asc' }],
            limit: 20,
          })
          .then(docs => {
            docs.forEach(old => {
              PlatformBridge.fs.deleteDoc(`rooms/${roomId}/bulletin/${old.id}`).catch(() => {});
            });
          })
          .catch(() => {});
      }
    }

    // Notify explicitly @mentioned users (only push targets whose socialEvent write succeeded)
    if (cleanMentions.length > 0) {
      const preview = trimmed.slice(0, 60) || (attachedCard ? '📷 Postcard' : '');
      const mentionTargets: { uid: string; eventId: string }[] = [];
      await Promise.allSettled(
        cleanMentions.map(async targetUid => {
          const evId = `mention_${nowMs}_${targetUid.slice(0, 6)}`;
          await PlatformBridge.fs.setDoc(`rooms/${roomId}/socialEvents/${evId}`, {
            id: evId,
            type: 'mention',
            fromUserId: selfUid,
            fromDisplayName: senderName,
            toUserId: targetUid,
            heartBonus: 0.0,
            mentionPreview: preview,
            createdAtMs: nowMs,
            expireAt: PlatformBridge.fs.timestampMs(nowMs + TRANSIT_TTL_MS),
          });
          mentionTargets.push({ uid: targetUid, eventId: evId });
        }),
      );
      if (mentionTargets.length > 0) {
        PlatformBridge.push
          .send({
            roomId,
            targets: mentionTargets,
            type: 'mention',
            fromName: senderName,
            preview,
            openTarget: 'social',
          })
          .catch(() => {});
      }
    }

    // If a postcard/photo was attached, notify remaining room members (chat_photo)
    if (attachedCard) {
      const mentionSet = new Set(cleanMentions);
      const otherMembers = Array.from(
        new Set(
          (state.roomCurrent?.players ?? [])
            .map(p => p.userId)
            .filter(uid => Boolean(uid) && uid !== selfUid && !mentionSet.has(uid)),
        ),
      ).slice(0, 20);
      if (otherMembers.length > 0) {
        const preview = trimmed.slice(0, 60);
        const photoTargets: { uid: string; eventId: string }[] = [];
        await Promise.allSettled(
          otherMembers.map(async targetUid => {
            const evId = `photo_${nowMs}_${targetUid.slice(0, 6)}`;
            await PlatformBridge.fs.setDoc(`rooms/${roomId}/socialEvents/${evId}`, {
              id: evId,
              type: 'chat_photo',
              fromUserId: selfUid,
              fromDisplayName: senderName,
              toUserId: targetUid,
              heartBonus: 0.0,
              mentionPreview: preview || null,
              createdAtMs: nowMs,
              expireAt: PlatformBridge.fs.timestampMs(nowMs + TRANSIT_TTL_MS),
            });
            photoTargets.push({ uid: targetUid, eventId: evId });
          }),
        );
        if (photoTargets.length > 0) {
          PlatformBridge.push
            .send({
              roomId,
              targets: photoTargets,
              type: 'chat_photo',
              fromName: senderName,
              preview,
              openTarget: 'social',
            })
            .catch(() => {});
        }
      }
    }

    return true;
  },

  async addReply(state: PawPartyState, post: BulletinPost, text: string): Promise<void> {
    const trimmed = text.trim().slice(0, MAX_COMMENT_LENGTH);
    const roomId = normalizeRoomId(state.profile.roomId || '');
    const selfUid = (state.profile.userId || '').trim();
    if (!trimmed || !roomId || !post.id || !selfUid) return;

    if (!PlatformBridge.isAvailable()) {
      PawPartyBridge.addBulletinComment(post.id, trimmed);
      return;
    }
    if (state.isOffline) {
      throw new Error('Offline');
    }

    await enqueueForPost(post.id, async () => {
      const nowMs = Date.now();
      const senderName = (state.profile.displayName || 'Friend').trim().slice(0, 32) || 'Friend';
      const newComment: BulletinComment = {
        id: `c_${nowMs}_${Math.floor(100 + Math.random() * 900)}`,
        authorUserId: selfUid,
        authorDisplayName: senderName,
        text: trimmed,
        createdAtMs: nowMs,
      };
      const docPath = `rooms/${roomId}/bulletin/${post.id}`;
      const res = await PlatformBridge.fs.atomicUpdate<{ comments?: BulletinComment[] }>(docPath, [
        {
          op: 'arrayAppendCapped',
          field: 'comments',
          item: newComment,
          max: MAX_COMMENTS_PER_POST,
        },
      ]);
      if (!res.applied) return;

      // Implicit tagging: notify post author, @mentioned users, and prior commenters (excluding self)
      const committedComments = Array.isArray(res.data?.comments) ? res.data!.comments : [];
      const rawTargets = [
        post.authorUserId,
        ...(post.mentionedUserIds ?? []),
        ...committedComments.map(c => c.authorUserId),
      ];
      const targetUids = Array.from(
        new Set(rawTargets.filter(uid => Boolean(uid) && uid !== selfUid)),
      ).slice(0, 20);
      if (targetUids.length === 0) return;

      const preview = `↩ ${trimmed.slice(0, 58)}`;
      const pushTargets: { uid: string; eventId: string }[] = [];
      await Promise.allSettled(
        targetUids.map(async targetUid => {
          const evId = `reply_${nowMs}_${targetUid.slice(0, 6)}`;
          await PlatformBridge.fs.setDoc(`rooms/${roomId}/socialEvents/${evId}`, {
            id: evId,
            type: 'mention',
            fromUserId: selfUid,
            fromDisplayName: senderName,
            toUserId: targetUid,
            heartBonus: 0.0,
            mentionPreview: preview,
            createdAtMs: nowMs,
            expireAt: PlatformBridge.fs.timestampMs(nowMs + TRANSIT_TTL_MS),
          });
          pushTargets.push({ uid: targetUid, eventId: evId });
        }),
      );

      // Best-effort non-blocking FCM push relay (~1s wakeup on Android 12-15)
      if (pushTargets.length > 0) {
        PlatformBridge.push
          .send({
            roomId,
            targets: pushTargets,
            type: 'mention',
            fromName: senderName,
            preview,
            openTarget: 'social',
          })
          .catch(() => {});
      }
    });
  },

  async deleteReply(state: PawPartyState, postId: string, commentId: string): Promise<void> {
    const roomId = normalizeRoomId(state.profile.roomId || '');
    const selfUid = (state.profile.userId || '').trim();
    if (!roomId || !postId || !commentId || !selfUid) return;

    if (!PlatformBridge.isAvailable()) {
      PawPartyBridge.deleteBulletinComment(postId, commentId);
      return;
    }
    if (state.isOffline) {
      throw new Error('Offline');
    }

    await enqueueForPost(postId, async () => {
      await PlatformBridge.fs.atomicUpdate(`rooms/${roomId}/bulletin/${postId}`, [
        {
          op: 'arrayFilterOut',
          field: 'comments',
          match: { id: commentId, authorUserId: selfUid },
        },
      ]);
    });
  },

  async toggleReaction(state: PawPartyState, postId: string, emoji: string): Promise<void> {
    const roomId = normalizeRoomId(state.profile.roomId || '');
    const selfUid = (state.profile.userId || '').trim();
    if (!roomId || !postId || !emoji || !selfUid) return;

    if (!PlatformBridge.isAvailable()) {
      PawPartyBridge.toggleBulletinReaction(postId, emoji);
      return;
    }
    if (state.isOffline) {
      throw new Error('Offline');
    }

    await enqueueForPost(postId, async () => {
      await PlatformBridge.fs.atomicUpdate(`rooms/${roomId}/bulletin/${postId}`, [
        {
          op: 'mapArrayToggle',
          field: 'reactions',
          key: emoji,
          value: selfUid,
          pruneEmpty: true,
          ...(emoji === '❤️' ? { mirrorArrayField: 'likedBy' } : {}),
        },
      ]);
    });
  },

  async deletePost(state: PawPartyState, post: BulletinPost): Promise<boolean> {
    const roomId = normalizeRoomId(state.profile.roomId || '');
    const selfUid = (state.profile.userId || '').trim();
    if (!roomId || !post.id || !selfUid || post.authorUserId !== selfUid) return false;

    if (!PlatformBridge.isAvailable()) {
      PawPartyBridge.deleteBulletinPost(post.id);
      // Native ViewModel emits infoMessage toast; return false so UI does not double-toast
      return false;
    }
    if (state.isOffline) {
      throw new Error('Offline');
    }

    await enqueueForPost(post.id, async () => {
      await PlatformBridge.fs.deleteDoc(`rooms/${roomId}/bulletin/${post.id}`);
    });
    return true;
  },
};
