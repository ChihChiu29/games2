import { useEffect, useState } from 'react';
import { PlatformBridge } from '../platformBridge';
import { onAppResume } from '../utils/appLifecycle';
import { createKeyedHydrator } from '../utils/asyncQueue';
import { ConnectivityService } from './connectivityService';

/**
 * Single owner for Pet Awakening / Constellation levels (`★1` .. `★5 MAX`),
 * backed by `users/${uid}/gacha/state` (`petCopies.<skinId>`) + local KV cache.
 *
 * Data channel: Bidirectional / Server-owned (`petCopies.<skinId>` incremented
 * atomically in `drawFromBanner`), with 0ms local optimistic updates on pull.
 */

export const MAX_AWAKENING_LEVEL = 5;

export interface AwakeningPerks {
  /** Raw copy count (1 = base owned, 2+ = dupes pulled). */
  copies: number;
  /** Effective awakening tier (1..5). */
  level: number;
  isAwakened: boolean;
  isMax: boolean;
  /** Per-tap poke heart gain (base 0.02 -> 0.06 at ★5). */
  pokeGain: number;
  /** Daily poke cap in hearts (base 0.25 -> 0.70 at ★5). */
  pokeDailyCap: number;
  /** Extra % heart gain when feeding snacks (0 -> +60% at ★5). */
  snackBonusPct: number;
  /** Compact badge label for tiles/park (null when ★1). */
  badgeText: string | null;
}

const KV_PREFIX = 'pet_awakening_copies_v1:';
const SERVER_SYNC_MIN_MS = 20_000;

export interface ServerPetHeartEntry {
  hearts?: unknown;
  pokedTodayDate?: unknown;
  pokedTodayGain?: unknown;
}

let activeUid = '';
let copiesByPet: Record<string, number> = {};
let lastServerSyncMs = 0;
let version = 0;
const listeners = new Set<() => void>();
const serverHeartsObservers = new Set<(petHearts: Record<string, ServerPetHeartEntry>) => void>();

function notifyAll() {
  version += 1;
  listeners.forEach(fn => fn());
}

function normalizeMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 1) {
      out[k] = Math.floor(v);
    }
  }
  return out;
}

function mergeMonotonic(base: Record<string, number>, incoming: Record<string, number>): boolean {
  let changed = false;
  const next = { ...base };
  for (const [k, v] of Object.entries(incoming)) {
    if ((next[k] ?? 0) < v) {
      next[k] = v;
      changed = true;
    }
  }
  if (changed) {
    copiesByPet = next;
  }
  return changed;
}

async function persistKv(uid: string): Promise<void> {
  if (!uid || !PlatformBridge.isAvailable()) return;
  try {
    await PlatformBridge.kv.set(`${KV_PREFIX}${uid}`, JSON.stringify(copiesByPet));
  } catch {
    // Non-fatal local cache write
  }
}

const uidHydrator = createKeyedHydrator(async (uid: string) => {
  if (!PlatformBridge.isAvailable()) return;
  // 1) Instant local KV cache hydration
  try {
    const raw = await PlatformBridge.kv.get(`${KV_PREFIX}${uid}`);
    if (raw) {
      const parsed = normalizeMap(JSON.parse(raw));
      if (uid === activeUid && mergeMonotonic(copiesByPet, parsed)) {
        notifyAll();
      }
    }
  } catch {
    // Ignore corrupt KV
  }
  // 2) Authoritative Firestore read
  await refreshFromServer(uid, true);
});

async function refreshFromServer(uid: string, force = false): Promise<void> {
  const cleanUid = uid.trim();
  if (!cleanUid || !PlatformBridge.isAvailable()) return;
  if (ConnectivityService.isOffline()) return;
  const now = Date.now();
  if (!force && now - lastServerSyncMs < SERVER_SYNC_MIN_MS) return;
  lastServerSyncMs = now;
  try {
    const doc = await PlatformBridge.fs.getDoc<{
      petCopies?: unknown;
      petHearts?: Record<string, ServerPetHeartEntry>;
    }>(`users/${cleanUid}/gacha/state`);
    if (!doc.exists || !doc.data || cleanUid !== activeUid) return;
    if (doc.data.petHearts && typeof doc.data.petHearts === 'object') {
      const serverHearts = doc.data.petHearts;
      serverHeartsObservers.forEach(fn => {
        try {
          fn(serverHearts);
        } catch {
          // ignore observer errors
        }
      });
    }
    const serverMap = normalizeMap(doc.data.petCopies);
    // Replace with server truth merged monotonically with any just-pulled optimistic copy
    let changed = false;
    const next: Record<string, number> = { ...serverMap };
    for (const [k, v] of Object.entries(copiesByPet)) {
      if ((next[k] ?? 0) < v) next[k] = v;
    }
    const prevKeys = Object.keys(copiesByPet);
    const nextKeys = Object.keys(next);
    if (prevKeys.length !== nextKeys.length) {
      changed = true;
    } else {
      for (const k of nextKeys) {
        if (copiesByPet[k] !== next[k]) {
          changed = true;
          break;
        }
      }
    }
    if (changed) {
      copiesByPet = next;
      notifyAll();
      await persistKv(cleanUid);
    }
  } catch {
    // Keep last-known-good cache on offline/network error
  }
}

// Refresh on foreground resume (throttled by SERVER_SYNC_MIN_MS)
onAppResume(() => {
  if (activeUid) {
    refreshFromServer(activeUid, false).catch(() => {});
  }
});

export const PetAwakeningStore = {
  /** Subscribe to server petHearts snapshots piggybacked on gacha/state reads (avoids circular imports). */
  onServerPetHearts(fn: (petHearts: Record<string, ServerPetHeartEntry>) => void): () => void {
    serverHeartsObservers.add(fn);
    return () => {
      serverHeartsObservers.delete(fn);
    };
  },

  /** Clear in-memory state on sign-out so previous user data & resume refreshes stop cleanly. */
  reset(): void {
    const prevUid = activeUid;
    const hadState = Boolean(prevUid) || Object.keys(copiesByPet).length > 0;
    activeUid = '';
    copiesByPet = {};
    lastServerSyncMs = 0;
    if (prevUid) {
      uidHydrator.reset(prevUid);
    }
    if (hadState) {
      notifyAll();
    }
  },

  /** Single entry point for userId / connectivity changes (resets on sign-out, avoids duplicate reads). */
  syncForUser(uid: string | null | undefined, isOffline: boolean): Promise<void> {
    const cleanUid = (uid || '').trim();
    if (!cleanUid) {
      this.reset();
      return Promise.resolve();
    }
    if (cleanUid !== activeUid) {
      return this.ensureHydrated(cleanUid);
    }
    if (!isOffline) {
      return refreshFromServer(cleanUid, false);
    }
    return Promise.resolve();
  },

  /** Bind store to the signed-in userId and hydrate KV + Firestore. */
  ensureHydrated(uid: string): Promise<void> {
    const cleanUid = (uid || '').trim();
    if (!cleanUid) {
      this.reset();
      return Promise.resolve();
    }
    if (cleanUid !== activeUid) {
      activeUid = cleanUid;
      copiesByPet = {};
      lastServerSyncMs = 0;
      uidHydrator.reset(cleanUid);
      notifyAll();
    }
    return uidHydrator.ensure(cleanUid);
  },

  /** Refresh from Firestore (e.g. after reconnect or pull). */
  refresh(uid?: string, force = false): Promise<void> {
    const target = (uid || activeUid || '').trim();
    if (!target) return Promise.resolve();
    if (target !== activeUid) {
      return this.ensureHydrated(target);
    }
    return refreshFromServer(target, force);
  },

  /** 0ms optimistic update after a duplicate gacha pull succeeds. */
  recordCopies(uid: string, skinId: string, nextCopies: number): void {
    const cleanUid = (uid || '').trim();
    if (!cleanUid || !skinId) return;
    if (cleanUid !== activeUid) {
      activeUid = cleanUid;
      copiesByPet = {};
    }
    const clamped = Math.max(1, Math.floor(nextCopies));
    if ((copiesByPet[skinId] ?? 0) < clamped) {
      copiesByPet = { ...copiesByPet, [skinId]: clamped };
      notifyAll();
      persistKv(cleanUid).catch(() => {});
    }
  },

  /** Raw copy count for a pet (returns 1 if not awakened). */
  getCopies(skinId: string): number {
    return Math.max(1, copiesByPet[skinId] ?? 1);
  },

  /** Awakening level (1..5) for a pet. */
  getLevel(skinId: string): number {
    return Math.min(MAX_AWAKENING_LEVEL, this.getCopies(skinId));
  },

  /** Pure perk table for a given copy count or petId. */
  getPerksForCopies(copies: number): AwakeningPerks {
    const c = Math.max(1, Math.floor(copies || 1));
    const level = Math.min(MAX_AWAKENING_LEVEL, c);
    switch (level) {
      case 5:
        return {
          copies: c,
          level: 5,
          isAwakened: true,
          isMax: true,
          pokeGain: 0.06,
          pokeDailyCap: 0.7,
          snackBonusPct: 60,
          badgeText: '👑MAX',
        };
      case 4:
        return {
          copies: c,
          level: 4,
          isAwakened: true,
          isMax: false,
          pokeGain: 0.05,
          pokeDailyCap: 0.55,
          snackBonusPct: 45,
          badgeText: '✦4',
        };
      case 3:
        return {
          copies: c,
          level: 3,
          isAwakened: true,
          isMax: false,
          pokeGain: 0.04,
          pokeDailyCap: 0.45,
          snackBonusPct: 30,
          badgeText: '✦3',
        };
      case 2:
        return {
          copies: c,
          level: 2,
          isAwakened: true,
          isMax: false,
          pokeGain: 0.03,
          pokeDailyCap: 0.35,
          snackBonusPct: 15,
          badgeText: '✦2',
        };
      default:
        return {
          copies: 1,
          level: 1,
          isAwakened: false,
          isMax: false,
          pokeGain: 0.02,
          pokeDailyCap: 0.25,
          snackBonusPct: 0,
          badgeText: null,
        };
    }
  },

  getPerks(skinId: string): AwakeningPerks {
    return this.getPerksForCopies(this.getCopies(skinId));
  },

  /** Compute effective snack heart gain including awakening bonus. */
  applySnackBonus(baseHeartGain: number, skinId: string): number {
    const perks = this.getPerks(skinId);
    if (perks.snackBonusPct <= 0) return baseHeartGain;
    return Math.round(baseHeartGain * (1 + perks.snackBonusPct / 100) * 1000) / 1000;
  },
};

export function usePetAwakeningVersion(): number {
  const [v, setV] = useState(version);
  useEffect(() => {
    const onChange = () => setV(version);
    listeners.add(onChange);
    if (v !== version) setV(version);
    return () => {
      listeners.delete(onChange);
    };
  }, []);
  return v;
}
