import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { PlatformBridge } from '../platformBridge';
import type { BulletinPost } from '../types';

const STORAGE_KEY_PREFIX = 'pawparty_chat_seen_v1_';
const MAX_SEEN_IDS = 1200;
const PERSIST_DEBOUNCE_MS = 350;

interface RoomSeenState {
  hydrated: boolean;
  initialized: boolean;
  seen: Set<string>;
  hydrating?: Promise<void>;
  persistTimer?: ReturnType<typeof setTimeout> | null;
}

const roomStates = new Map<string, RoomSeenState>();
const listeners = new Set<() => void>();
let globalVersion = 0;

function emitChange() {
  globalVersion += 1;
  listeners.forEach(fn => {
    try {
      fn();
    } catch {
      // ignore listener error
    }
  });
}

function getOrCreateRoom(roomId: string): RoomSeenState {
  let rs = roomStates.get(roomId);
  if (!rs) {
    rs = { hydrated: false, initialized: false, seen: new Set<string>() };
    roomStates.set(roomId, rs);
  }
  return rs;
}

export function postSeenKey(postId: string): string {
  return `p:${postId}`;
}

export function commentSeenKey(postId: string, commentId: string): string {
  return `c:${postId}:${commentId}`;
}

async function readStorage(key: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    }
    return await PlatformBridge.kv.get(key);
  } catch {
    return null;
  }
}

async function writeStorage(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
      return;
    }
    await PlatformBridge.kv.set(key, value);
  } catch {
    // non-fatal
  }
}

function schedulePersist(roomId: string, rs: RoomSeenState) {
  if (rs.persistTimer) clearTimeout(rs.persistTimer);
  rs.persistTimer = setTimeout(() => {
    rs.persistTimer = null;
    // Keep newest MAX_SEEN_IDS entries in insertion order
    const arr = Array.from(rs.seen);
    const trimmed = arr.length > MAX_SEEN_IDS ? arr.slice(arr.length - MAX_SEEN_IDS) : arr;
    if (trimmed.length !== arr.length) {
      rs.seen = new Set(trimmed);
    }
    writeStorage(`${STORAGE_KEY_PREFIX}${roomId}`, JSON.stringify(trimmed)).catch(() => {});
  }, PERSIST_DEBOUNCE_MS);
}

export function hydrateRoomSeen(roomId: string): Promise<void> {
  if (!roomId) return Promise.resolve();
  const rs = getOrCreateRoom(roomId);
  if (rs.hydrated) return Promise.resolve();
  if (rs.hydrating) return rs.hydrating;

  rs.hydrating = (async () => {
    const raw = await readStorage(`${STORAGE_KEY_PREFIX}${roomId}`);
    if (raw !== null) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const k of parsed) {
            if (typeof k === 'string') rs.seen.add(k);
          }
          rs.initialized = true;
        }
      } catch {
        // corrupt payload -> treat as uninitialized and re-seed
      }
    }
    rs.hydrated = true;
    rs.hydrating = undefined;
    emitChange();
  })();

  return rs.hydrating;
}

/**
 * One-time seed on first launch after upgrade so historical posts/replies
 * already in the room don't flood the user with a fake unread backlog.
 */
export function seedInitialIfNeeded(roomId: string, posts: BulletinPost[]): boolean {
  if (!roomId || posts.length === 0) return false;
  const rs = getOrCreateRoom(roomId);
  if (!rs.hydrated || rs.initialized) return false;
  for (const p of posts) {
    rs.seen.add(postSeenKey(p.id));
    for (const c of p.comments ?? []) {
      rs.seen.add(commentSeenKey(p.id, c.id));
    }
  }
  rs.initialized = true;
  schedulePersist(roomId, rs);
  emitChange();
  return true;
}

export function isRoomSeenInitialized(roomId: string): boolean {
  if (!roomId) return false;
  const rs = roomStates.get(roomId);
  return Boolean(rs?.hydrated && rs.initialized);
}

export interface PostUnreadInfo {
  postUnread: boolean;
  unreadCommentIds: string[];
  unreadCommentKey: string;
  total: number;
}

const EMPTY_UNREAD: PostUnreadInfo = {
  postUnread: false,
  unreadCommentIds: [],
  unreadCommentKey: '',
  total: 0,
};

export function getPostUnreadInfo(
  roomId: string,
  post: BulletinPost,
  myUserId: string,
  hiddenCommentIds?: ReadonlySet<string>,
): PostUnreadInfo {
  if (!roomId) return EMPTY_UNREAD;
  const rs = roomStates.get(roomId);
  if (!rs || !rs.hydrated || !rs.initialized) return EMPTY_UNREAD;

  const postUnread =
    Boolean(post.authorUserId) &&
    post.authorUserId !== myUserId &&
    !rs.seen.has(postSeenKey(post.id));

  const unreadCommentIds: string[] = [];
  for (const c of post.comments ?? []) {
    if (hiddenCommentIds?.has(c.id)) continue;
    if (c.authorUserId && c.authorUserId !== myUserId && !rs.seen.has(commentSeenKey(post.id, c.id))) {
      unreadCommentIds.push(c.id);
    }
  }

  const total = (postUnread ? 1 : 0) + unreadCommentIds.length;
  if (total === 0) return EMPTY_UNREAD;
  return {
    postUnread,
    unreadCommentIds,
    unreadCommentKey: unreadCommentIds.join(','),
    total,
  };
}

export function getTotalUnreadChatCount(
  roomId: string,
  posts: BulletinPost[],
  myUserId: string,
): number {
  if (!roomId || posts.length === 0) return 0;
  const rs = roomStates.get(roomId);
  if (!rs || !rs.hydrated || !rs.initialized) return 0;

  let total = 0;
  for (const p of posts) {
    if (p.authorUserId && p.authorUserId !== myUserId && !rs.seen.has(postSeenKey(p.id))) {
      total += 1;
    }
    for (const c of p.comments ?? []) {
      if (c.authorUserId && c.authorUserId !== myUserId && !rs.seen.has(commentSeenKey(p.id, c.id))) {
        total += 1;
      }
    }
  }
  return total;
}

export function markPostCardSeen(roomId: string, post: BulletinPost, myUserId: string): boolean {
  if (!roomId) return false;
  const rs = getOrCreateRoom(roomId);
  if (!rs.hydrated) return false;
  let changed = false;

  if (!rs.initialized) {
    rs.initialized = true;
    changed = true;
  }

  const pk = postSeenKey(post.id);
  if (post.authorUserId !== myUserId && !rs.seen.has(pk)) {
    rs.seen.add(pk);
    changed = true;
  }

  for (const c of post.comments ?? []) {
    if (c.authorUserId === myUserId) continue;
    const ck = commentSeenKey(post.id, c.id);
    if (!rs.seen.has(ck)) {
      rs.seen.add(ck);
      changed = true;
    }
  }

  if (changed) {
    schedulePersist(roomId, rs);
    emitChange();
  }
  return changed;
}

export function useChatSeenVersion(roomId: string): number {
  const [ver, setVer] = useState(globalVersion);

  useEffect(() => {
    const onChange = () => setVer(globalVersion);
    listeners.add(onChange);
    if (roomId) {
      hydrateRoomSeen(roomId).catch(() => {});
    }
    return () => {
      listeners.delete(onChange);
    };
  }, [roomId]);

  return ver;
}
