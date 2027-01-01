import { useEffect, useState } from 'react';
import { PawPartyBridge } from '../nativeBridge';
import { PlatformBridge } from '../platformBridge';
import type { PawPartyState, PostcardData } from '../types';
import { ChatService } from './chatService';
import { ConnectivityService, probeReachability } from './connectivityService';
import { PostcardService } from './postcardService';
import { normalizeRoomId } from '../utils/domain';

export interface PendingChatMessage {
  localId: string;
  roomId: string;
  text: string;
  attachedPostcardId: string | null;
  /** Lightweight metadata snapshot (without raw photoBase64) so cold-start flush never loses attachments. */
  attachedCardSnapshot?: PostcardData | null;
  mentionedUserIds: string[];
  createdAtMs: number;
  status: 'pending' | 'sending';
}

function stripHeavyPhoto(card: PostcardData | null | undefined): PostcardData | null {
  if (!card || !card.id) return null;
  // Keep localPhotoPath / souvenirImageUrl so KV stays tiny while preserving full attachment metadata
  return { ...card, photoBase64: null };
}

const MAX_PENDING_PER_ROOM = 25;

function kvKey(roomId: string): string {
  return `chat_outbox:${normalizeRoomId(roomId)}`;
}

// Reactive per-room in-memory cache backed by PlatformBridge.kv
const outboxByRoom = new Map<string, PendingChatMessage[]>();
const hydrationPromises = new Map<string, Promise<void>>();
const flushingRooms = new Map<string, number>();
const pendingFlushAfterLock = new Set<string>();
const FLUSH_LOCK_STALE_MS = 45_000;
const missingCardRetryState = new Map<string, { attempts: number; lastTryMs: number }>();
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

function hydrateRoom(roomId: string): Promise<void> {
  const cleanRoom = normalizeRoomId(roomId);
  if (!cleanRoom) return Promise.resolve();
  const existingPromise = hydrationPromises.get(cleanRoom);
  if (existingPromise) return existingPromise;

  const p = (async (): Promise<void> => {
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
              attachedCardSnapshot:
                m.attachedCardSnapshot && typeof m.attachedCardSnapshot.id === 'string'
                  ? stripHeavyPhoto(m.attachedCardSnapshot as PostcardData)
                  : null,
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
        }
      }
    } catch {
      // ignore corrupted KV entry
    }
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
    attachedCard?: PostcardData | null;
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
      attachedCardSnapshot: stripHeavyPhoto(params.attachedCard),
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
  ): Promise<number> {
    const readState = () => (typeof stateOrGetter === 'function' ? stateOrGetter() : stateOrGetter);
    const initialState = readState();
    const cleanRoom = normalizeRoomId(initialState?.profile.roomId || '');
    if (
      !initialState ||
      !cleanRoom ||
      ConnectivityService.isOffline(initialState) ||
      !initialState.profile.userId
    ) {
      return 0;
    }
    const existingLock = flushingRooms.get(cleanRoom);
    if (existingLock && Date.now() - existingLock <= FLUSH_LOCK_STALE_MS) {
      // Never drop a flush triggered right after enqueue while an earlier flush is finishing
      pendingFlushAfterLock.add(cleanRoom);
      return 0;
    }
    pendingFlushAfterLock.delete(cleanRoom);
    const lockToken = Date.now();
    flushingRooms.set(cleanRoom, lockToken);

    let sentCount = 0;
    let bouncedFirestoreThisFlush = false;
    const consumedCardIdsThisFlush = new Set<string>();
    try {
      await hydrateRoom(cleanRoom);
      if ((outboxByRoom.get(cleanRoom) ?? []).length === 0) return 0;

      // Process FIFO one-by-one, re-reading live state before each item
      while (true) {
        const curState = readState();
        if (
          !curState ||
          ConnectivityService.isOffline(curState) ||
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
        const liveCard: PostcardData | null =
          nextItem.attachedPostcardId && !cardAlreadyConsumed
            ? curState.receivedPostcards.find(p => p.id === nextItem.attachedPostcardId) ??
              curState.sentPostcards.find(p => p.id === nextItem.attachedPostcardId) ??
              null
            : null;
        const attachedCard: PostcardData | null =
          liveCard ?? (nextItem.attachedPostcardId && !cardAlreadyConsumed ? nextItem.attachedCardSnapshot ?? null : null);

        const effectiveAttachedId = cardAlreadyConsumed ? null : nextItem.attachedPostcardId;

        if (!nextItem.text.trim() && !effectiveAttachedId) {
          const pruned = (outboxByRoom.get(cleanRoom) ?? []).filter(
            m => m.localId !== nextItem.localId,
          );
          outboxByRoom.set(cleanRoom, pruned);
          notifyListeners();
          await persistRoom(cleanRoom, pruned);
          continue;
        }

        // Mark as 'sending'
        outboxByRoom.set(
          cleanRoom,
          curList.map(m =>
            m.localId === nextItem.localId ? { ...m, status: 'sending' as const } : m,
          ),
        );
        notifyListeners();

        try {
          // Try sending immediately even if `attachedCard` hasn't echoed into JS state yet
          // (native `createMomentPostcard` already has it in `vm.uiState.value.receivedPostcards`).
          const ok = await ChatService.postBulletin(
            curState,
            nextItem.text,
            attachedCard,
            nextItem.mentionedUserIds,
            effectiveAttachedId,
          );
          if (!ok) {
            if (effectiveAttachedId && !liveCard && (await probeReachability(2000))) {
              // Cold-start race: native `receivedPostcards` may not be loaded yet.
              // Retry `loadPostcards()` up to 2 times before treating the card as deleted on disk.
              const retry = missingCardRetryState.get(nextItem.localId) ?? { attempts: 0, lastTryMs: 0 };
              const nowMs = Date.now();
              if (retry.attempts < 2) {
                missingCardRetryState.set(nextItem.localId, {
                  attempts: retry.attempts + 1,
                  lastTryMs: nowMs,
                });
                const reverted = (outboxByRoom.get(cleanRoom) ?? []).map(m =>
                  m.localId === nextItem.localId ? { ...m, status: 'pending' as const } : m,
                );
                outboxByRoom.set(cleanRoom, reverted);
                notifyListeners();
                await persistRoom(cleanRoom, reverted);
                PawPartyBridge.loadPostcards();
                break;
              }
              missingCardRetryState.delete(nextItem.localId);
              if (!nextItem.text.trim()) {
                const pruned = (outboxByRoom.get(cleanRoom) ?? []).filter(
                  m => m.localId !== nextItem.localId,
                );
                outboxByRoom.set(cleanRoom, pruned);
                notifyListeners();
                await persistRoom(cleanRoom, pruned);
                continue;
              }
              const stripped = (outboxByRoom.get(cleanRoom) ?? []).map(m =>
                m.localId === nextItem.localId
                  ? { ...m, attachedPostcardId: null, attachedCardSnapshot: null, status: 'pending' as const }
                  : m,
              );
              outboxByRoom.set(cleanRoom, stripped);
              notifyListeners();
              await persistRoom(cleanRoom, stripped);
              continue;
            }
            throw new Error('Send returned false');
          }
          missingCardRetryState.delete(nextItem.localId);
          // Physical postcard model: consume posted card from inventory once delivered to chat
          if (attachedCard || effectiveAttachedId) {
            const consumedId = attachedCard?.id ?? effectiveAttachedId!;
            consumedCardIdsThisFlush.add(consumedId);
            PostcardService.consumeOwnedPostcard(curState, attachedCard ?? consumedId, {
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

          // Probe reachability: if offline, `probeReachability` marks ConnectivityService offline
          // across all tabs; if online, delegate a single Firestore gRPC bounce to ConnectivityService.
          if (!bouncedFirestoreThisFlush) {
            const stillOnline = await probeReachability(2000);
            if (stillOnline && PlatformBridge.hasRpc()) {
              bouncedFirestoreThisFlush = true;
              await ConnectivityService.bounceFirestoreNetwork();
              continue;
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
      if (pendingFlushAfterLock.delete(cleanRoom)) {
        ChatOutbox.flush(stateOrGetter, onSentCount).catch(() => {});
      }
    }
  },
};
