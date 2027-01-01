import { useEffect, useMemo, useState } from 'react';
import { PlatformBridge } from '../platformBridge';
import type { BulletinPost, PawPartyState } from '../types';
import { ChatService } from './chatService';
import { ConnectivityService, probeReachability } from './connectivityService';
import { SocialService, useOtaCheeredIds } from './socialService';

export type OptimisticAction =
  | {
      id: string;
      kind: 'reaction';
      postId: string;
      emoji: string;
      desired: boolean;
      createdAtMs: number;
    }
  | {
      id: string;
      kind: 'reply';
      postId: string;
      text: string;
      authorUserId: string;
      authorDisplayName: string;
      postAuthorUserId: string;
      postMentionedUserIds: string[];
      postCommentAuthorIds: string[];
      createdAtMs: number;
    }
  | {
      id: string;
      kind: 'delete_reply';
      postId: string;
      commentId: string;
      createdAtMs: number;
    }
  | {
      id: string;
      kind: 'delete_post';
      postId: string;
      authorUserId: string;
      createdAtMs: number;
    }
  | {
      id: string;
      kind: 'cheer';
      targetUserId: string;
      targetDisplayName: string;
      dayKey: string;
      createdAtMs: number;
    };

export interface OptimisticOverlay {
  reactionOverrides: Map<string, boolean>; // key: `${postId}|${emoji}`
  pendingRepliesByPost: Map<string, Extract<OptimisticAction, { kind: 'reply' }>[]>;
  hiddenPostIds: Set<string>;
  hiddenCommentIds: Set<string>;
  optimisticCheeredIds: Set<string>;
  pendingCount: number;
}

const KV_PREFIX = 'optimistic_actions_v1:';
const MAX_ACTIONS_PER_ROOM = 80;
const EMPTY_ACTIONS: OptimisticAction[] = [];

interface SettledHoldEntry {
  action: OptimisticAction;
  expiresAtMs: number;
  /** For `reply` actions: count of already-present matching comments before this reply was committed. */
  baselineReplyMatches?: number;
}

const actionsByRoom = new Map<string, OptimisticAction[]>();
// Echo-convergent hold after Firestore write completes: pruned immediately as soon as
// `reconcileWithState(next)` observes the server echo, with an 8s safety fallback TTL
// so slow Firestore onSnapshot round-trips never cause a UI flicker/revert.
const settledHoldByRoom = new Map<string, SettledHoldEntry[]>();
const hydratedRooms = new Set<string>();
const flushingRooms = new Set<string>();
const inFlightActionIdByRoom = new Map<string, string>();
const listeners = new Set<() => void>();
const cheerOnlyListeners = new Set<() => void>();
const reactionListenersByKey = new Map<string, Set<() => void>>();

function notifyCheerOnlyListeners() {
  cheerOnlyListeners.forEach(fn => fn());
}

function notifyReactionPost(cleanRoom: string, postId: string) {
  const bucket = reactionListenersByKey.get(`${cleanRoom}|${postId}`);
  if (bucket) bucket.forEach(fn => fn());
}

function notifyAllReactionPosts() {
  reactionListenersByKey.forEach(bucket => bucket.forEach(fn => fn()));
}

function addSettledHold(
  cleanRoom: string,
  action: OptimisticAction,
  holdMs = 8000,
  baselineReplyMatches?: number,
) {
  const now = Date.now();
  const prev = (settledHoldByRoom.get(cleanRoom) ?? []).filter(h => {
    if (h.expiresAtMs <= now) return false;
    // Coalesce settled holds for the same reaction so rapid ON->OFF never leaves a stale ON hold behind
    if (
      action.kind === 'reaction' &&
      h.action.kind === 'reaction' &&
      h.action.postId === action.postId &&
      h.action.emoji === action.emoji
    ) {
      return false;
    }
    return true;
  });
  prev.push({ action, expiresAtMs: now + holdMs, baselineReplyMatches });
  settledHoldByRoom.set(cleanRoom, prev);
  setTimeout(() => {
    const cur = settledHoldByRoom.get(cleanRoom);
    if (!cur) return;
    const pruned = cur.filter(h => h.expiresAtMs > Date.now());
    if (pruned.length === 0) settledHoldByRoom.delete(cleanRoom);
    else settledHoldByRoom.set(cleanRoom, pruned);
    if (action.kind === 'reaction') {
      notifyReactionPost(cleanRoom, action.postId);
    } else if (action.kind === 'cheer') {
      notifyCheerOnlyListeners();
      notifyListeners();
    } else {
      notifyListeners();
    }
  }, holdMs + 30);
}

function normalizeRoomId(raw: string): string {
  return (raw || '').trim().toUpperCase().replace(/[/\\]/g, '').slice(0, 32);
}

function todayTwKey(): string {
  const tw = new Date(Date.now() + 8 * 3600_000);
  const y = tw.getUTCFullYear();
  const m = String(tw.getUTCMonth() + 1).padStart(2, '0');
  const d = String(tw.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function notifyListeners() {
  listeners.forEach(fn => fn());
}

async function persistRoom(cleanRoom: string) {
  if (!cleanRoom || !PlatformBridge.isAvailable()) return;
  const list = actionsByRoom.get(cleanRoom) ?? [];
  try {
    if (list.length === 0) {
      await PlatformBridge.kv.remove(`${KV_PREFIX}${cleanRoom}`);
    } else {
      await PlatformBridge.kv.set(`${KV_PREFIX}${cleanRoom}`, JSON.stringify(list));
    }
  } catch {
    // non-fatal
  }
}

async function hydrateRoom(cleanRoom: string): Promise<OptimisticAction[]> {
  if (!cleanRoom) return EMPTY_ACTIONS;
  if (hydratedRooms.has(cleanRoom)) return actionsByRoom.get(cleanRoom) ?? EMPTY_ACTIONS;
  hydratedRooms.add(cleanRoom);
  if (!PlatformBridge.isAvailable()) {
    return actionsByRoom.get(cleanRoom) ?? EMPTY_ACTIONS;
  }
  try {
    const raw = await PlatformBridge.kv.get(`${KV_PREFIX}${cleanRoom}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter(
          (x: any) => x && typeof x.id === 'string' && typeof x.kind === 'string',
        ) as OptimisticAction[];
        const existing = actionsByRoom.get(cleanRoom) ?? [];
        const existingIds = new Set(existing.map(a => a.id));
        const merged = [...valid.filter(a => !existingIds.has(a.id)), ...existing].slice(
          -MAX_ACTIONS_PER_ROOM,
        );
        actionsByRoom.set(cleanRoom, merged);
        notifyListeners();
        notifyCheerOnlyListeners();
        notifyAllReactionPosts();
        return merged;
      }
    }
  } catch {
    // ignore corrupt cache
  }
  return actionsByRoom.get(cleanRoom) ?? EMPTY_ACTIONS;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
}

function computeOverlay(
  pendingList: OptimisticAction[],
  settledList: { action: OptimisticAction; expiresAtMs: number }[] = [],
): OptimisticOverlay {
  const reactionOverrides = new Map<string, boolean>();
  const pendingRepliesByPost = new Map<string, Extract<OptimisticAction, { kind: 'reply' }>[]>();
  const hiddenPostIds = new Set<string>();
  const hiddenCommentIds = new Set<string>();
  const optimisticCheeredIds = new Set<string>();
  const today = todayTwKey();
  const now = Date.now();

  // Apply recently-settled holds first, then active pending actions on top so newer taps always win
  const combined: OptimisticAction[] = [
    ...settledList.filter(h => h.expiresAtMs > now).map(h => h.action),
    ...pendingList,
  ];

  for (const a of combined) {
    switch (a.kind) {
      case 'reaction':
        reactionOverrides.set(`${a.postId}|${a.emoji}`, a.desired);
        break;
      case 'reply': {
        const arr = pendingRepliesByPost.get(a.postId) ?? [];
        arr.push(a);
        pendingRepliesByPost.set(a.postId, arr);
        break;
      }
      case 'delete_post':
        hiddenPostIds.add(a.postId);
        break;
      case 'delete_reply':
        hiddenCommentIds.add(a.commentId);
        break;
      case 'cheer':
        if (a.dayKey === today) optimisticCheeredIds.add(a.targetUserId);
        break;
    }
  }

  return {
    reactionOverrides,
    pendingRepliesByPost,
    hiddenPostIds,
    hiddenCommentIds,
    optimisticCheeredIds,
    pendingCount: pendingList.length,
  };
}

/**
 * Lightweight boolean hook for App.tsx: ONLY re-renders when `pendingCount > 0` flips
 * false <-> true (prevents full-App re-renders on every emoji tap!).
 */
export function useHasPendingOptimistic(roomId: string): boolean {
  const cleanRoom = normalizeRoomId(roomId);
  const [hasPending, setHasPending] = useState<boolean>(
    () => (cleanRoom ? (actionsByRoom.get(cleanRoom)?.length ?? 0) > 0 : false),
  );

  useEffect(() => {
    const check = () => {
      const next = cleanRoom ? (actionsByRoom.get(cleanRoom)?.length ?? 0) > 0 : false;
      setHasPending(prev => (prev === next ? prev : next));
    };
    listeners.add(check);
    check();
    if (cleanRoom) {
      hydrateRoom(cleanRoom).catch(() => {});
    }
    return () => {
      listeners.delete(check);
    };
  }, [cleanRoom]);

  return hasPending;
}

/**
 * Targeted per-post reaction override hook: ONLY re-renders the single tapped post's
 * reaction bar (instead of re-rendering all 50-500 chat cards in the ScrollView!).
 */
export function usePostReactionOverrides(roomId: string, postId: string): Record<string, boolean> {
  const cleanRoom = normalizeRoomId(roomId);
  const computeForPost = (): Record<string, boolean> => {
    if (!cleanRoom || !postId) return {};
    const now = Date.now();
    const out: Record<string, boolean> = {};
    for (const h of settledHoldByRoom.get(cleanRoom) ?? []) {
      if (h.expiresAtMs > now && h.action.kind === 'reaction' && h.action.postId === postId) {
        out[h.action.emoji] = h.action.desired;
      }
    }
    for (const a of actionsByRoom.get(cleanRoom) ?? []) {
      if (a.kind === 'reaction' && a.postId === postId) {
        out[a.emoji] = a.desired;
      }
    }
    return out;
  };

  const [overrides, setOverrides] = useState<Record<string, boolean>>(computeForPost);

  useEffect(() => {
    const key = `${cleanRoom}|${postId}`;
    const update = () => {
      const next = computeForPost();
      setOverrides(prev => {
        const pKeys = Object.keys(prev);
        const nKeys = Object.keys(next);
        if (pKeys.length === nKeys.length && nKeys.every(k => prev[k] === next[k])) {
          return prev;
        }
        return next;
      });
    };
    let bucket = reactionListenersByKey.get(key);
    if (!bucket) {
      bucket = new Set();
      reactionListenersByKey.set(key, bucket);
    }
    bucket.add(update);
    update();
    return () => {
      bucket?.delete(update);
      if (bucket && bucket.size === 0) {
        reactionListenersByKey.delete(key);
      }
    };
  }, [cleanRoom, postId]);

  return overrides;
}

/**
 * Reactive hook returning instant 0ms optimistic overlays for the current room
 * (reactions, replies, deleted posts/replies, daily cheers, and total pending count).
 */
export function useOptimisticOverlay(
  roomId: string,
  options?: { includeReactions?: boolean },
): OptimisticOverlay {
  const cleanRoom = normalizeRoomId(roomId);
  const includeReactions = options?.includeReactions !== false;

  const computeSig = (): string => {
    if (!cleanRoom) return '';
    const now = Date.now();
    const parts: string[] = [];
    for (const h of settledHoldByRoom.get(cleanRoom) ?? []) {
      if (h.expiresAtMs <= now) continue;
      if (!includeReactions && h.action.kind === 'reaction') continue;
      parts.push(`s:${h.action.id}`);
    }
    for (const a of actionsByRoom.get(cleanRoom) ?? []) {
      if (!includeReactions && a.kind === 'reaction') continue;
      parts.push(`p:${a.id}`);
    }
    return parts.join(',');
  };

  const [, setSig] = useState<string>(computeSig);

  useEffect(() => {
    const bump = () => {
      const next = computeSig();
      setSig(prev => (prev === next ? prev : next));
    };
    listeners.add(bump);
    bump();
    if (cleanRoom) {
      hydrateRoom(cleanRoom).catch(() => {});
    }
    return () => {
      listeners.delete(bump);
    };
  }, [cleanRoom, includeReactions]);

  const list = cleanRoom ? actionsByRoom.get(cleanRoom) ?? EMPTY_ACTIONS : EMPTY_ACTIONS;
  const settled = cleanRoom ? settledHoldByRoom.get(cleanRoom) ?? [] : [];
  return computeOverlay(list, settled);
}

/**
 * Single unified source of truth for today's cheered user IDs across PartyTab & FriendVisitDialog.
 * Combines native `state.cheeredTodayIds`, KV-persisted OTA cheers, and pending optimistic cheers,
 * and ONLY re-renders on cheer changes (never on unrelated emoji reactions or chat replies).
 */
export function useCheeredTodayIds(state: PawPartyState): Set<string> {
  const cleanRoom = normalizeRoomId(state.profile.roomId || '');
  const otaCheeredIds = useOtaCheeredIds();
  const [cheerTick, setCheerTick] = useState(0);

  useEffect(() => {
    const bump = () => setCheerTick(t => t + 1);
    cheerOnlyListeners.add(bump);
    if (cleanRoom) {
      hydrateRoom(cleanRoom).catch(() => {});
    }
    return () => {
      cheerOnlyListeners.delete(bump);
    };
  }, [cleanRoom]);

  return useMemo(() => {
    const out = new Set<string>(state.cheeredTodayIds);
    otaCheeredIds.forEach(id => out.add(id));
    if (cleanRoom) {
      const today = todayTwKey();
      const now = Date.now();
      for (const h of settledHoldByRoom.get(cleanRoom) ?? []) {
        if (h.expiresAtMs > now && h.action.kind === 'cheer' && h.action.dayKey === today) {
          out.add(h.action.targetUserId);
        }
      }
      for (const a of actionsByRoom.get(cleanRoom) ?? []) {
        if (a.kind === 'cheer' && a.dayKey === today) {
          out.add(a.targetUserId);
        }
      }
    }
    return out;
  }, [state.cheeredTodayIds, otaCheeredIds, cleanRoom, cheerTick]);
}

export const OptimisticSync = {
  /**
   * Echo-based convergence: immediately prunes any settled-hold entries once the
   * incoming native `PawPartyState` snapshot reflects them (zero flicker on slow networks,
   * immediate convergence on fast networks).
   */
  reconcileWithState(state: PawPartyState): void {
    const cleanRoom = normalizeRoomId(state.profile.roomId || '');
    if (!cleanRoom) return;
    const holds = settledHoldByRoom.get(cleanRoom);
    if (!holds || holds.length === 0) return;

    const now = Date.now();
    const myUid = state.profile.userId;
    const kept: SettledHoldEntry[] = [];
    const changedReactionPosts = new Set<string>();
    let changedOther = false;
    let changedCheer = false;

    for (const h of holds) {
      if (h.expiresAtMs <= now) {
        if (h.action.kind === 'reaction') changedReactionPosts.add(h.action.postId);
        else if (h.action.kind === 'cheer') {
          changedCheer = true;
          changedOther = true;
        } else changedOther = true;
        continue;
      }
      const a = h.action;
      let echoed = false;
      if (a.kind === 'reaction') {
        const livePost = state.bulletinPosts.find(p => p.id === a.postId);
        if (!livePost) {
          echoed = true;
        } else {
          const users = livePost.reactions?.[a.emoji] ?? (a.emoji === '❤️' ? livePost.likedBy : []);
          echoed = users.includes(myUid) === a.desired;
        }
      } else if (a.kind === 'reply') {
        const livePost = state.bulletinPosts.find(p => p.id === a.postId);
        if (!livePost) {
          echoed = true;
        } else {
          const matchCount = (livePost.comments ?? []).filter(
            c =>
              c.authorUserId === a.authorUserId &&
              c.text === a.text &&
              Math.abs((c.createdAtMs || 0) - a.createdAtMs) < 60_000,
          ).length;
          echoed = matchCount > (h.baselineReplyMatches ?? 0);
        }
      } else if (a.kind === 'delete_reply') {
        const livePost = state.bulletinPosts.find(p => p.id === a.postId);
        echoed = !livePost || !(livePost.comments ?? []).some(c => c.id === a.commentId);
      } else if (a.kind === 'delete_post') {
        echoed = !state.bulletinPosts.some(p => p.id === a.postId);
      } else if (a.kind === 'cheer') {
        echoed = state.cheeredTodayIds.includes(a.targetUserId);
      }

      if (echoed) {
        if (a.kind === 'reaction') changedReactionPosts.add(a.postId);
        else if (a.kind === 'cheer') {
          changedCheer = true;
          changedOther = true;
        } else changedOther = true;
      } else {
        kept.push(h);
      }
    }

    if (kept.length !== holds.length) {
      if (kept.length === 0) settledHoldByRoom.delete(cleanRoom);
      else settledHoldByRoom.set(cleanRoom, kept);
      changedReactionPosts.forEach(pid => notifyReactionPost(cleanRoom, pid));
      if (changedCheer) notifyCheerOnlyListeners();
      if (changedOther) notifyListeners();
    }
  },

  getPendingCount(roomId: string): number {
    const clean = normalizeRoomId(roomId);
    return clean ? (actionsByRoom.get(clean)?.length ?? 0) : 0;
  },

  /**
   * Instantly toggles a reaction in the UI (0ms) and queues the async Firestore sync.
   * Coalesces repeated taps on the same (postId, emoji) so only the latest desired state is kept.
   */
  enqueueReaction(
    stateOrGetter: PawPartyState | (() => PawPartyState | null),
    postId: string,
    emoji: string,
    desired: boolean,
  ): void {
    const state = typeof stateOrGetter === 'function' ? stateOrGetter() : stateOrGetter;
    const cleanRoom = normalizeRoomId(state?.profile.roomId || '');
    if (!state || !cleanRoom || !postId || !emoji) return;
    if (PlatformBridge.isAvailable()) {
      PlatformBridge.haptics.trigger('light').catch(() => {});
    }
    const cur = actionsByRoom.get(cleanRoom) ?? [];
    const filtered = cur.filter(
      a => !(a.kind === 'reaction' && a.postId === postId && a.emoji === emoji),
    );
    const entry: OptimisticAction = {
      id: makeId('rx'),
      kind: 'reaction',
      postId,
      emoji,
      desired,
      createdAtMs: Date.now(),
    };
    actionsByRoom.set(cleanRoom, [...filtered, entry].slice(-MAX_ACTIONS_PER_ROOM));
    notifyReactionPost(cleanRoom, postId);
    notifyListeners();
    persistRoom(cleanRoom).catch(() => {});
    OptimisticSync.flush(stateOrGetter).catch(() => {});
  },

  /** Instantly displays a 1-line reply (0ms) and queues the async Firestore sync. */
  enqueueReply(
    stateOrGetter: PawPartyState | (() => PawPartyState | null),
    post: BulletinPost,
    rawText: string,
  ): boolean {
    const state = typeof stateOrGetter === 'function' ? stateOrGetter() : stateOrGetter;
    const cleanRoom = normalizeRoomId(state?.profile.roomId || '');
    const text = rawText.trim().slice(0, 80);
    if (!state || !cleanRoom || !post.id || !text || !state.profile.userId) return false;
    if (PlatformBridge.isAvailable()) {
      PlatformBridge.haptics.trigger('light').catch(() => {});
    }
    const cur = actionsByRoom.get(cleanRoom) ?? [];
    const entry: OptimisticAction = {
      id: makeId('rep'),
      kind: 'reply',
      postId: post.id,
      text,
      authorUserId: state.profile.userId,
      authorDisplayName: (state.profile.displayName || 'Friend').trim() || 'Friend',
      postAuthorUserId: post.authorUserId,
      postMentionedUserIds: post.mentionedUserIds ?? [],
      postCommentAuthorIds: (post.comments ?? []).map(c => c.authorUserId).filter(Boolean),
      createdAtMs: Date.now(),
    };
    actionsByRoom.set(cleanRoom, [...cur, entry].slice(-MAX_ACTIONS_PER_ROOM));
    notifyListeners();
    persistRoom(cleanRoom).catch(() => {});
    OptimisticSync.flush(stateOrGetter).catch(() => {});
    return true;
  },

  /**
   * Instantly hides a deleted reply (0ms) and queues the async Firestore delete.
   * Returns `false` if the target is a local optimistic reply currently in-flight to Firestore
   * (prevents a zombie reply reappearing once the in-flight write finishes).
   */
  enqueueDeleteReply(
    stateOrGetter: PawPartyState | (() => PawPartyState | null),
    postId: string,
    commentId: string,
  ): boolean {
    const state = typeof stateOrGetter === 'function' ? stateOrGetter() : stateOrGetter;
    const cleanRoom = normalizeRoomId(state?.profile.roomId || '');
    if (!state || !cleanRoom || !postId || !commentId) return false;
    const cur = actionsByRoom.get(cleanRoom) ?? [];
    // If deleting a still-pending local optimistic reply, only drop it if not already in-flight!
    const pendingIdx = cur.findIndex(a => a.kind === 'reply' && a.id === commentId);
    if (pendingIdx >= 0) {
      if (inFlightActionIdByRoom.get(cleanRoom) === commentId) {
        return false;
      }
      actionsByRoom.set(cleanRoom, cur.filter((_, i) => i !== pendingIdx));
      notifyListeners();
      persistRoom(cleanRoom).catch(() => {});
      return true;
    }
    // Never enqueue a Firestore delete_reply with a synthetic local `rep_...` ID (e.g. settled-hold window)
    if (commentId.startsWith('rep_')) {
      return false;
    }
    const entry: OptimisticAction = {
      id: makeId('drep'),
      kind: 'delete_reply',
      postId,
      commentId,
      createdAtMs: Date.now(),
    };
    actionsByRoom.set(cleanRoom, [...cur, entry].slice(-MAX_ACTIONS_PER_ROOM));
    notifyListeners();
    persistRoom(cleanRoom).catch(() => {});
    OptimisticSync.flush(stateOrGetter).catch(() => {});
    return true;
  },

  /** Instantly hides a deleted post (0ms) and queues the async Firestore delete. */
  enqueueDeletePost(
    stateOrGetter: PawPartyState | (() => PawPartyState | null),
    post: BulletinPost,
  ): void {
    const state = typeof stateOrGetter === 'function' ? stateOrGetter() : stateOrGetter;
    const cleanRoom = normalizeRoomId(state?.profile.roomId || '');
    if (!state || !cleanRoom || !post.id) return;
    const cur = actionsByRoom.get(cleanRoom) ?? [];
    // Drop any pending reactions/replies for the post being deleted
    const cleaned = cur.filter(
      a =>
        !(
          (a.kind === 'reaction' || a.kind === 'reply' || a.kind === 'delete_reply') &&
          a.postId === post.id
        ),
    );
    const entry: OptimisticAction = {
      id: makeId('dpost'),
      kind: 'delete_post',
      postId: post.id,
      authorUserId: post.authorUserId,
      createdAtMs: Date.now(),
    };
    actionsByRoom.set(cleanRoom, [...cleaned, entry].slice(-MAX_ACTIONS_PER_ROOM));
    notifyReactionPost(cleanRoom, post.id);
    notifyListeners();
    persistRoom(cleanRoom).catch(() => {});
    OptimisticSync.flush(stateOrGetter).catch(() => {});
  },

  /** Instantly marks a friend cheered today (0ms) and queues the async Firestore cheer + push. */
  enqueueCheer(
    stateOrGetter: PawPartyState | (() => PawPartyState | null),
    targetUserId: string,
    targetDisplayName: string,
  ): boolean {
    const state = typeof stateOrGetter === 'function' ? stateOrGetter() : stateOrGetter;
    const cleanRoom = normalizeRoomId(state?.profile.roomId || '');
    if (!state || !cleanRoom || !targetUserId || targetUserId === state.profile.userId) return false;
    const today = todayTwKey();
    const cur = actionsByRoom.get(cleanRoom) ?? [];
    if (cur.some(a => a.kind === 'cheer' && a.targetUserId === targetUserId && a.dayKey === today)) {
      return false;
    }
    if (PlatformBridge.isAvailable()) {
      PlatformBridge.haptics.trigger('light').catch(() => {});
    }
    const entry: OptimisticAction = {
      id: makeId('chr'),
      kind: 'cheer',
      targetUserId,
      targetDisplayName,
      dayKey: today,
      createdAtMs: Date.now(),
    };
    actionsByRoom.set(cleanRoom, [...cur, entry].slice(-MAX_ACTIONS_PER_ROOM));
    notifyCheerOnlyListeners();
    notifyListeners();
    persistRoom(cleanRoom).catch(() => {});
    OptimisticSync.flush(stateOrGetter).catch(() => {});
    return true;
  },

  /**
   * Drains queued optimistic actions in FIFO order against Firestore.
   * Safe to call concurrently (guarded per room by `flushingRooms`).
   */
  async flush(
    stateOrGetter: PawPartyState | (() => PawPartyState | null),
    options?: { ignoreIsOfflineFlag?: boolean },
  ): Promise<number> {
    const readState = () => (typeof stateOrGetter === 'function' ? stateOrGetter() : stateOrGetter);
    const initial = readState();
    const cleanRoom = normalizeRoomId(initial?.profile.roomId || '');
    if (
      !initial ||
      !cleanRoom ||
      !initial.profile.userId ||
      (!options?.ignoreIsOfflineFlag && ConnectivityService.isOffline(initial))
    ) {
      return 0;
    }
    if (flushingRooms.has(cleanRoom)) return 0;
    flushingRooms.add(cleanRoom);

    let appliedCount = 0;
    // Track reactions we already mutated during this flush so rapid follow-up taps never read stale serverReacted
    const appliedReactions = new Map<string, boolean>();
    try {
      const hydrated = await hydrateRoom(cleanRoom);
      if (hydrated.length === 0) return 0;

      if (options?.ignoreIsOfflineFlag) {
        const online = await probeReachability(2000);
        if (!online) return 0;
      }

      while (true) {
        const curState = readState();
        if (
          !curState ||
          (!options?.ignoreIsOfflineFlag && ConnectivityService.isOffline(curState)) ||
          !curState.profile.userId ||
          normalizeRoomId(curState.profile.roomId || '') !== cleanRoom
        ) {
          break;
        }
        const queue = actionsByRoom.get(cleanRoom) ?? [];
        if (queue.length === 0) break;
        const action = queue[0];
        const effectiveState = options?.ignoreIsOfflineFlag
          ? { ...curState, isOffline: false }
          : curState;
        inFlightActionIdByRoom.set(cleanRoom, action.id);

        let baselineReplyMatches: number | undefined;
        try {
          if (action.kind === 'reaction') {
            const rxKey = `${action.postId}|${action.emoji}`;
            const livePost = curState.bulletinPosts.find(p => p.id === action.postId);
            const serverUsers = livePost
              ? livePost.reactions?.[action.emoji] ??
                (action.emoji === '❤️' ? livePost.likedBy : [])
              : null;
            const snapshotReacted = serverUsers ? serverUsers.includes(curState.profile.userId) : null;
            const nowMs = Date.now();
            let settledReacted: boolean | null = null;
            for (const h of settledHoldByRoom.get(cleanRoom) ?? []) {
              if (
                h.expiresAtMs > nowMs &&
                h.action.kind === 'reaction' &&
                h.action.postId === action.postId &&
                h.action.emoji === action.emoji
              ) {
                settledReacted = h.action.desired;
              }
            }
            const knownReacted = appliedReactions.has(rxKey)
              ? appliedReactions.get(rxKey)!
              : settledReacted !== null
                ? settledReacted
                : snapshotReacted;
            if (knownReacted === null || knownReacted !== action.desired) {
              await ChatService.toggleReaction(effectiveState, action.postId, action.emoji);
              appliedReactions.set(rxKey, action.desired);
            }
          } else if (action.kind === 'reply') {
            const livePost = curState.bulletinPosts.find(p => p.id === action.postId);
            baselineReplyMatches = livePost
              ? (livePost.comments ?? []).filter(
                  c =>
                    c.authorUserId === action.authorUserId &&
                    c.text === action.text &&
                    Math.abs((c.createdAtMs || 0) - action.createdAtMs) < 60_000,
                ).length
              : 0;
            const syntheticPost: BulletinPost = livePost ?? {
              id: action.postId,
              authorUserId: action.postAuthorUserId,
              authorDisplayName: '',
              authorAvatarType: 'preset',
              authorAvatarId: 'shiba',
              authorAvatarBase64: null,
              authorFrame1Url: null,
              authorFrame2Url: null,
              text: '',
              attachedPostcard: null,
              likedBy: [],
              reactions: {},
              comments: action.postCommentAuthorIds.map((uid, idx) => ({
                id: `s_${idx}`,
                authorUserId: uid,
                authorDisplayName: '',
                text: '',
                createdAtMs: 0,
              })),
              mentionedUserIds: action.postMentionedUserIds,
              createdAtMs: 0,
            };
            await ChatService.addReply(effectiveState, syntheticPost, action.text);
          } else if (action.kind === 'delete_reply') {
            await ChatService.deleteReply(effectiveState, action.postId, action.commentId);
          } else if (action.kind === 'delete_post') {
            const livePost = curState.bulletinPosts.find(p => p.id === action.postId);
            const syntheticPost: BulletinPost = livePost ?? {
              id: action.postId,
              authorUserId: action.authorUserId,
              authorDisplayName: '',
              authorAvatarType: 'preset',
              authorAvatarId: 'shiba',
              authorAvatarBase64: null,
              authorFrame1Url: null,
              authorFrame2Url: null,
              text: '',
              attachedPostcard: null,
              likedBy: [],
              reactions: {},
              comments: [],
              mentionedUserIds: [],
              createdAtMs: 0,
            };
            await ChatService.deletePost(effectiveState, syntheticPost);
          } else if (action.kind === 'cheer') {
            // Only deliver cheers queued for today's TW date; discard stale prior-day cheers
            if (action.dayKey === todayTwKey()) {
              await SocialService.cheerFriend(
                effectiveState,
                action.targetUserId,
                action.targetDisplayName,
              );
            }
          }

          // Remove ONLY if this exact action.id is still present (preserves newer coalesced taps!)
          const after = (actionsByRoom.get(cleanRoom) ?? []).filter(a => a.id !== action.id);
          actionsByRoom.set(cleanRoom, after);
          addSettledHold(cleanRoom, action, 8000, baselineReplyMatches);
          appliedCount += 1;
          if (action.kind === 'reaction') {
            notifyReactionPost(cleanRoom, action.postId);
          } else if (action.kind === 'cheer') {
            notifyCheerOnlyListeners();
          }
          notifyListeners();
          await persistRoom(cleanRoom);
        } catch {
          // Network drop / timeout — leave queued in KV and stop draining until next retry
          break;
        } finally {
          inFlightActionIdByRoom.delete(cleanRoom);
        }
      }
      return appliedCount;
    } finally {
      inFlightActionIdByRoom.delete(cleanRoom);
      flushingRooms.delete(cleanRoom);
    }
  },
};
