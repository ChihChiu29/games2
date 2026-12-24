import { PawPartyBridge } from '../nativeBridge';
import { PlatformBridge } from '../platformBridge';
import type { BulletinComment, BulletinPost, PawPartyState } from '../types';

const MAX_COMMENT_LENGTH = 80;
const MAX_COMMENTS_PER_POST = 20;
const TRANSIT_TTL_MS = 14 * 86_400_000;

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
  async addReply(state: PawPartyState, post: BulletinPost, text: string): Promise<void> {
    const trimmed = text.trim().slice(0, MAX_COMMENT_LENGTH);
    const roomId = normalizeRoomId(state.profile.roomId || '');
    const selfUid = (state.profile.userId || '').trim();
    if (!trimmed || !roomId || !post.id || !selfUid) return;

    if (!PlatformBridge.isAvailable()) {
      PawPartyBridge.addBulletinComment(post.id, trimmed);
      return;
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
          pushTargets.push({ uid: targetUid, eventId: evId });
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
        }),
      );

      // Best-effort non-blocking FCM push relay (~1s wakeup on Android 12-15)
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
      return true;
    }

    await enqueueForPost(post.id, async () => {
      await PlatformBridge.fs.deleteDoc(`rooms/${roomId}/bulletin/${post.id}`);
    });
    return true;
  },
};
