import { useEffect, useState } from 'react';
import { PlatformBridge } from '../platformBridge';
import { createKeyedHydrator } from '../utils/asyncQueue';
import { normalizeRoomId } from '../utils/domain';

export interface InteractionEntry {
  count: number;
  lastAt: number;
}

export type InteractionFreqMap = Record<string, InteractionEntry>;

const cacheByRoom = new Map<string, InteractionFreqMap>();
const listeners = new Set<() => void>();

function kvKey(roomId: string): string {
  return `interaction_freq:${normalizeRoomId(roomId)}`;
}

function notify() {
  listeners.forEach(fn => fn());
}

const roomHydrator = createKeyedHydrator(async clean => {
  try {
    const raw = await PlatformBridge.kv.get(kvKey(clean));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const valid: InteractionFreqMap = {};
        for (const [uid, val] of Object.entries(parsed)) {
          if (
            val &&
            typeof val === 'object' &&
            typeof (val as InteractionEntry).count === 'number' &&
            typeof (val as InteractionEntry).lastAt === 'number'
          ) {
            valid[uid] = {
              count: (val as InteractionEntry).count,
              lastAt: (val as InteractionEntry).lastAt,
            };
          }
        }
        cacheByRoom.set(clean, valid);
        notify();
        return;
      }
    }
  } catch {
    // ignore storage errors
  }
  if (!cacheByRoom.has(clean)) cacheByRoom.set(clean, {});
});

function hydrate(roomId: string): Promise<void> {
  const clean = normalizeRoomId(roomId);
  return clean ? roomHydrator.ensure(clean) : Promise.resolve();
}

export async function recordInteractions(
  roomId: string,
  targetUserIds: string[],
  weight = 1,
  selfUserId?: string,
): Promise<void> {
  const clean = normalizeRoomId(roomId);
  if (!clean || targetUserIds.length === 0) return;
  const unique = Array.from(new Set(targetUserIds)).filter(uid => !!uid && uid !== selfUserId);
  if (unique.length === 0) return;

  await hydrate(clean);
  const current = { ...(cacheByRoom.get(clean) ?? {}) };
  const now = Date.now();
  for (const uid of unique) {
    const prev = current[uid];
    current[uid] = {
      count: (prev?.count ?? 0) + weight,
      lastAt: now,
    };
  }
  cacheByRoom.set(clean, current);
  notify();
  await PlatformBridge.kv.set(kvKey(clean), JSON.stringify(current)).catch(() => {});
}

export function sortByInteractionFreq<T extends { userId: string }>(
  members: T[],
  freq: InteractionFreqMap,
): T[] {
  return members
    .map((m, idx) => ({ m, idx }))
    .sort((a, b) => {
      const fa = freq[a.m.userId];
      const fb = freq[b.m.userId];
      const ca = fa?.count ?? 0;
      const cb = fb?.count ?? 0;
      if (cb !== ca) return cb - ca;
      const la = fa?.lastAt ?? 0;
      const lb = fb?.lastAt ?? 0;
      if (lb !== la) return lb - la;
      return a.idx - b.idx;
    })
    .map(x => x.m);
}

export function useInteractionFreq(roomId: string): InteractionFreqMap {
  const clean = normalizeRoomId(roomId);
  const [freq, setFreq] = useState<InteractionFreqMap>(() => cacheByRoom.get(clean) ?? {});

  useEffect(() => {
    if (!clean) {
      setFreq({});
      return;
    }
    let alive = true;
    const sync = () => {
      if (alive) setFreq(cacheByRoom.get(clean) ?? {});
    };
    listeners.add(sync);
    hydrate(clean).then(sync);
    return () => {
      alive = false;
      listeners.delete(sync);
    };
  }, [clean]);

  return freq;
}
