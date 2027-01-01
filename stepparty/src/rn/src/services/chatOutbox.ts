import { useEffect, useState } from 'react';
import { PawPartyBridge } from '../nativeBridge';
import { PlatformBridge } from '../platformBridge';
import type { PawPartyState, PostcardData } from '../types';
import { ChatService } from './chatService';
import { ConnectivityService, probeReachability } from './connectivityService';
import { PostcardService } from './postcardService';

export interface PendingChatMessage {
  localId: string;
  roomId: string;
  text: string;
  attachedPostcardId: string | null;
  mentionedUserIds: string[];
  createdAtMs: number;
  status: 'pending' | 'sending';
}

const MAX_PENDING_PER_ROOM = 25;

function normalizeRoomId(raw: string): string {
  return raw.trim().toUpperCase().replace(/[/\\]/g, '').slice(0, 32);
}

function kvKey(roomId: string): string {
  return `chat_outbox:${normalizeRoomId(roomId)}`;
}

// Reactive per-room in-memory cache backed by PlatformBridge.kv
const outboxByRoom = new Map<string, PendingChatMessage[]>();
const hydrationPromises = new Map<string, Promise<PendingChatMessage[]>>();
const flushingRooms = new Map<string, number>();
const FLUSH_LOCK_STALE_MS = 45_000;
const missingCardRetriedIds = new Set<string>();
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach(fn => fn());
}

async function persistRoom(roomId: string, items: PendingChatMessage[]): Promise<void> {
  const cleanRoom = normalizeRoomId(roomId);
  if (!cleanRoom) return;
  // Always persist with status = 'pending' so a mid-send app kill cleanly retries on next launch
  const serializable = items
    .slice(-MAX_PENDING_PER_ROOM)
    .map(m => ({ ...m, status: 'pending' as const }));
  if (serializable.length === 0) {
    await PlatformBridge.kv.remove(kvKey(cleanRoom)).catch(() => {});
  } else {
    await PlatformBridge.kv.set(kvKey(cleanRoom), JSON.stringify(serializable)).catch(() => {});
  }
}

function hydrateRoom(roomId: string): Promise<PendingChatMessage[]> {
  const cleanRoom = normalizeRoomId(roomId);
  if (!cleanRoom) return Promise.resolve([]);
  const existingPromise = hydrationPromises.get(cleanRoom);
  if (existingPromise) return existingPromise;

  const p = (async (): Promise<PendingChatMessage[]> => {
    try {
      const raw = await PlatformBridge.kv.get(kvKey(cleanRoom));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const clean: PendingChatMessage[] = parsed
            .filter(
              (m: any) =>
                m &&
                typeof m.localId === 'string' &&
                (typeof m.text === 'string' || typeof m.attachedPostcardId === 'string'),
            )
            .slice(-MAX_PENDING_PER_ROOM)
            .map((m: any) => ({
              localId: m.localId,
              roomId: cleanRoom,
              text: typeof m.text === 'string' ? m.text : '',
              attachedPostcardId:
                typeof m.attachedPostcardId === 'string' ? m.attachedPostcardId : null,
              mentionedUserIds: Array.isArray(m.mentionedUserIds)
                ? m.mentionedUserIds.filter((u: any) => typeof u === 'string')
                : [],
              createdAtMs: typeof m.createdAtMs === 'number' ? m.createdAtMs : Date.now(),
              status: 'pending' as const,
            }));
          const inMem = outboxByRoom.get(cleanRoom) ?? [];
          const existingIds = new Set(clean.map(c => c.localId));
          const merged = [...clean, ...inMem.filter(m => !existingIds.has(m.localId))].slice(
            -MAX_PENDING_PER_ROOM,
          );
          outboxByRoom.set(cleanRoom, merged);
          notifyListeners();
          return merged;
        }
      }
    } catch {
      // ignore corrupted KV entry
    }
    return outboxByRoom.get(cleanRoom) ?? [];
  })();

  hydrationPromises.set(cleanRoom, p);
  return p;
}

/** Reactive hook returning pending offline chat messages for `roomId`. */
export function usePendingChatMessages(roomId: string): PendingChatMessage[] {
  const cleanRoom = normalizeRoomId(roomId || '');
  const [, setTick] = useState(0);

  useEffect(() => {
    const fn = () => setTick(t => t + 1);
    listeners.add(fn);
    if (cleanRoom) {
      hydrateRoom(cleanRoom);
    }
    return () => {
      listeners.delete(fn);
    };
  }, [cleanRoom]);

  return cleanRoom ? outboxByRoom.get(cleanRoom) ?? [] : [];
}

/**
 * Offline-first Group Chat Outbox (design_principle.md §1 & §5).
 * Queues text & picture messages locally in `PlatformBridge.kv` while offline
 * and automatically flushes them in FIFO order once connectivity returns.
 */
export const ChatOutbox = {
  getPendingCount(roomId: string): number {
    const clean = normalizeRoomId(roomId || '');
    return clean ? (outboxByRoom.get(clean)?.length ?? 0) : 0;
  },

  async enqueue(params: {
    roomId: string;
    text: string;
    attachedPostcardId: string | null;
    mentionedUserIds: string[];
  }): Promise<PendingChatMessage | null> {
    const cleanRoom = normalizeRoomId(params.roomId || '');
    const trimmed = params.text.trim().slice(0, 280);
    if (!cleanRoom || (!trimmed && !params.attachedPostcardId)) return null;

    await hydrateRoom(cleanRoom);
    const nowMs = Date.now();
    const item: PendingChatMessage = {
      localId: `pending_${nowMs}_${Math.floor(1000 + Math.random() * 9000)}`,
      roomId: cleanRoom,
      text: trimmed,
      attachedPostcardId: params.attachedPostcardId,
      mentionedUserIds: Array.from(new Set(params.mentionedUserIds.filter(Boolean))),
      createdAtMs: nowMs,
      status: 'pending',
    };
    const next = [...(outboxByRoom.get(cleanRoom) ?? []), item].slice(-MAX_PENDING_PER_ROOM);
    outboxByRoom.set(cleanRoom, next);
    notifyListeners();
    await persistRoom(cleanRoom, next);
    return item;
  },

  async remove(roomId: string, localId: string): Promise<void> {
    const cleanRoom = normalizeRoomId(roomId || '');
    if (!cleanRoom || !localId) return;
    await hydrateRoom(cleanRoom);
    const cur = outboxByRoom.get(cleanRoom) ?? [];
    const target = cur.find(m => m.localId === localId);
    // Never remove an item that is actively being sent to Firestore
    if (!target || target.status === 'sending') return;
    const next = cur.filter(m => m.localId !== localId);
    outboxByRoom.set(cleanRoom, next);
    notifyListeners();
    await persistRoom(cleanRoom, next);
  },

  isFlushing(roomId: string): boolean {
    const clean = normalizeRoomId(roomId);
    if (!clean) return false;
    const startedAt = flushingRooms.get(clean);
    if (!startedAt) return false;
    if (Date.now() - startedAt > FLUSH_LOCK_STALE_MS) {
      flushingRooms.delete(clean);
      return false;
    }
    return true;
  },

  async flush(
    stateOrGetter: PawPartyState | (() => PawPartyState | null),
    onSentCount?: (count: number) => void,
    options?: { ignoreIsOfflineFlag?: boolean },
  ): Promise<number> {
    const readState = () => (typeof stateOrGetter === 'function' ? stateOrGetter() : stateOrGetter);
    const initialState = readState();
    const cleanRoom = normalizeRoomId(initialState?.profile.roomId || '');
    if (
      !initialState ||
      !cleanRoom ||
      (!options?.ignoreIsOfflineFlag && ConnectivityService.isOffline(initialState)) ||
      !initialState.profile.userId
    ) {
      return 0;
    }
    const existingLock = flushingRooms.get(cleanRoom);
    if (existingLock && Date.now() - existingLock <= FLUSH_LOCK_STALE_MS) return 0;
    const lockToken = Date.now();
    flushingRooms.set(cleanRoom, lockToken);

    let sentCount = 0;
    let bouncedFirestoreThisFlush = false;
    const consumedCardIdsThisFlush = new Set<string>();
    try {
      const initial = await hydrateRoom(cleanRoom);
      if (initial.length === 0) return 0;

      // If caller asked to ignore stale isOffline flag (e.g. periodic retry or manual Retry tap),
      // confirm real network reachability first so we fail fast if still offline.
      if (options?.ignoreIsOfflineFlag) {
        const online = await probeReachability(2000);
        if (!online) return 0;
      }

      // Process FIFO one-by-one, re-reading live state before each item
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

        const curList = outboxByRoom.get(cleanRoom) ?? [];
        const nextItem = curList.find(m => m.status === 'pending');
        if (!nextItem) break;

        const cardAlreadyConsumed =
          !!nextItem.attachedPostcardId && consumedCardIdsThisFlush.has(nextItem.attachedPostcardId);
        const attachedCard: PostcardData | null =
          nextItem.attachedPostcardId && !cardAlreadyConsumed
            ? curState.receivedPostcards.find(p => p.id === nextItem.attachedPostcardId) ??
              curState.sentPostcards.find(p => p.id === nextItem.attachedPostcardId) ??
              null
            : null;

        // If this queued message has a postcard attachment whose metadata isn't loaded into state yet:
        // - If already consumed during this flush, or still missing after one `loadPostcards()` retry,
        //   drop the stale attachment (sending text-only if text exists, or removing stale card-only item)
        //   so a deleted/mailed physical card never deadlocks the FIFO outbox.
        let effectiveAttachedId = nextItem.attachedPostcardId;
        if (nextItem.attachedPostcardId && !attachedCard) {
          if (!cardAlreadyConsumed && !missingCardRetriedIds.has(nextItem.localId)) {
            missingCardRetriedIds.add(nextItem.localId);
            PawPartyBridge.loadPostcards();
            break;
          }
          missingCardRetriedIds.delete(nextItem.localId);
          if (!nextItem.text.trim()) {
            const pruned = (outboxByRoom.get(cleanRoom) ?? []).filter(
              m => m.localId !== nextItem.localId,
            );
            outboxByRoom.set(cleanRoom, pruned);
            notifyListeners();
            await persistRoom(cleanRoom, pruned);
            continue;
          }
          effectiveAttachedId = null;
        } else {
          missingCardRetriedIds.delete(nextItem.localId);
        }

        // Mark as 'sending'
        outboxByRoom.set(
          cleanRoom,
          curList.map(m =>
            m.localId === nextItem.localId ? { ...m, status: 'sending' as const } : m,
          ),
        );
        notifyListeners();

        const effectiveState = options?.ignoreIsOfflineFlag
          ? { ...curState, isOffline: false }
          : curState;

        try {
          const ok = await ChatService.postBulletin(
            effectiveState,
            nextItem.text,
            attachedCard,
            nextItem.mentionedUserIds,
            effectiveAttachedId,
          );
          if (!ok) {
            throw new Error('Send returned false');
          }
          // Physical postcard model: consume posted card from inventory once delivered to chat
          if (attachedCard) {
            consumedCardIdsThisFlush.add(attachedCard.id);
            PostcardService.consumeOwnedPostcard(effectiveState, attachedCard, {
              silent: true,
            }).catch(() => {});
          }
          const after = (outboxByRoom.get(cleanRoom) ?? []).filter(
            m => m.localId !== nextItem.localId,
          );
          outboxByRoom.set(cleanRoom, after);
          notifyListeners();
          await persistRoom(cleanRoom, after);
          sentCount++;
        } catch {
          const reverted = (outboxByRoom.get(cleanRoom) ?? []).map(m =>
            m.localId === nextItem.localId ? { ...m, status: 'pending' as const } : m,
          );
          outboxByRoom.set(cleanRoom, reverted);
          notifyListeners();
          await persistRoom(cleanRoom, reverted);

          // If the device actually has internet but Firestore's gRPC channel is stuck in UNAVAILABLE
          // after an offline->online transition, bounce disableNetwork -> enableNetwork once and retry.
          if (!bouncedFirestoreThisFlush && PlatformBridge.hasRpc()) {
            const stillOnline = await probeReachability(2000);
            if (stillOnline) {
              bouncedFirestoreThisFlush = true;
              try {
                await PlatformBridge.auth.getIdToken(true);
                await PlatformBridge.call('fs.disableNetwork');
                await new Promise(r => setTimeout(r, 150));
                await PlatformBridge.call('fs.enableNetwork');
                continue;
              } catch {
                // fall through and break
              }
            }
          }
          break;
        }
      }

      if (sentCount > 0) {
        onSentCount?.(sentCount);
      }
      return sentCount;
    } finally {
      if (flushingRooms.get(cleanRoom) === lockToken) {
        flushingRooms.delete(cleanRoom);
      }
    }
  },
};
