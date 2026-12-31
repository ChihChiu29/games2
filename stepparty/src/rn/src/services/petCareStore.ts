import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { PawPartyBridge } from '../nativeBridge';
import { PlatformBridge } from '../platformBridge';
import type { GachaSkin, PawPartyState } from '../types';
import { computeEffectivePetBoostPercent, MAX_HEARTS } from '../utils/petBoost';

const KV_KEY = 'pet_care_overlay_v1';
const POKE_GAIN = 0.02;
const POKE_DAILY_CAP = 0.25;
const STABLE_HEARTS = 3.0;
const OVERRIDE_TTL_MS = 24 * 60 * 60 * 1000;

export interface LocalPetHeartOverride {
  hearts: number;
  pokedTodayDate: string;
  pokedTodayGain: number;
  updatedAtMs: number;
  dirty?: boolean;
}

interface LocalFoodPending {
  consumed: number;
  baseNativeCount: number;
  updatedAtMs: number;
}

interface PersistedOverlay {
  pets: Record<string, LocalPetHeartOverride>;
  foods: Record<string, LocalFoodPending>;
}

let overlay: PersistedOverlay = { pets: {}, foods: {} };
let hydrated = false;
let hydratePromise: Promise<void> | null = null;
let version = 0;
let lastKnownUid = '';
const listeners = new Set<() => void>();
const inFlightSyncByPet = new Map<string, Promise<unknown>>();
let syncTimer: ReturnType<typeof setTimeout> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
const SYNC_DEBOUNCE_MS = 350;
const PERSIST_DEBOUNCE_MS = 350;

/**
 * Flush all dirty (unsynced) pet heart states as a SINGLE coalesced Firestore `updateDoc`
 * call (never replaying N individual `pokePet` bridge calls), then refresh native's
 * in-memory `gachaState` once via `loadGachaData()` (which also claims any 5♥ souvenir).
 */
export async function flushDirtyPetHearts(
  uidOverride?: string,
  targetPetId?: string,
): Promise<boolean> {
  if (syncTimer && !targetPetId) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  const uid = (uidOverride || lastKnownUid || '').trim();
  if (!uid || !PlatformBridge.isAvailable()) return false;
  lastKnownUid = uid;

  // Ensure any persisted `dirty: true` pokes from a prior offline/killed session are hydrated first
  await ensureHydrated();

  const dirtyEntries: [string, LocalPetHeartOverride][] = [];
  if (targetPetId) {
    const ov = overlay.pets[targetPetId];
    if (ov?.dirty && !inFlightSyncByPet.has(targetPetId)) {
      dirtyEntries.push([targetPetId, ov]);
    }
  } else {
    for (const [id, ov] of Object.entries(overlay.pets)) {
      if (ov?.dirty && !inFlightSyncByPet.has(id)) {
        dirtyEntries.push([id, ov]);
      }
    }
  }
  if (dirtyEntries.length === 0) return false;

  const nowMs = Date.now();
  const updates: Record<string, unknown> = { updatedAt: nowMs };
  const snapshotByPet: Record<string, LocalPetHeartOverride> = {};
  for (const [id, ov] of dirtyEntries) {
    snapshotByPet[id] = ov;
    updates[`petHearts.${id}`] = {
      hearts: ov.hearts,
      lastUpdatedMs: ov.updatedAtMs,
      pokedTodayDate: ov.pokedTodayDate,
      pokedTodayGain: ov.pokedTodayGain,
    };
  }

  let needsReschedule = false;
  let runSync!: Promise<boolean>;
  runSync = (async (): Promise<boolean> => {
    try {
      await PlatformBridge.fs.updateDoc(`users/${uid}/gacha/state`, updates);
      const nextPets = { ...overlay.pets };
      let changed = false;
      for (const [id, snap] of Object.entries(snapshotByPet)) {
        const cur = nextPets[id];
        if (cur === snap) {
          nextPets[id] = { ...cur, dirty: false };
          changed = true;
        } else if (cur?.dirty) {
          // User tapped again while the write was in flight -> schedule one more coalesced write
          needsReschedule = true;
        }
      }
      if (changed) {
        overlay = { ...overlay, pets: nextPets };
        persistSoon();
      }
      // Refresh native in-memory gachaState ONCE (also claims 5♥ souvenirs automatically)
      PawPartyBridge.loadGachaData();
      return true;
    } catch {
      // Offline or transient network error: keep `dirty: true` in KV for reconnect flush
      return false;
    } finally {
      for (const id of Object.keys(snapshotByPet)) {
        if (inFlightSyncByPet.get(id) === runSync) {
          inFlightSyncByPet.delete(id);
        }
      }
      if (needsReschedule) {
        scheduleCoalescedSync();
      }
    }
  })();

  for (const id of Object.keys(snapshotByPet)) {
    inFlightSyncByPet.set(id, runSync);
  }
  return runSync;
}

function scheduleCoalescedSync(): void {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    flushDirtyPetHearts().catch(() => {});
  }, SYNC_DEBOUNCE_MS);
}

/**
 * Compatibility helper called on dialog unmount to immediately fire a single
 * coalesced sync without blocking UI or replaying N bridge calls.
 */
export function flushPendingPokes(petId?: string): void {
  flushDirtyPetHearts(undefined, petId).catch(() => {});
}

function notifyAll() {
  version += 1;
  listeners.forEach(fn => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

/** Taiwan date string YYYY-MM-DD (UTC+8), matching native TwTimeUtils.todayTw(). */
export function todayTwString(nowMs: number = Date.now()): string {
  const tw = new Date(nowMs + 8 * 3600 * 1000);
  const y = tw.getUTCFullYear();
  const m = String(tw.getUTCMonth() + 1).padStart(2, '0');
  const d = String(tw.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function persistNow() {
  if (!PlatformBridge.isAvailable()) return;
  try {
    const now = Date.now();
    const prunedPets: Record<string, LocalPetHeartOverride> = {};
    for (const [id, ov] of Object.entries(overlay.pets)) {
      if (now - ov.updatedAtMs < OVERRIDE_TTL_MS) {
        prunedPets[id] = ov;
      }
    }
    const prunedFoods: Record<string, LocalFoodPending> = {};
    for (const [id, fp] of Object.entries(overlay.foods)) {
      if (now - fp.updatedAtMs < OVERRIDE_TTL_MS && fp.consumed > 0) {
        prunedFoods[id] = fp;
      }
    }
    overlay = { pets: prunedPets, foods: prunedFoods };
    PlatformBridge.kv.set(KV_KEY, JSON.stringify(overlay)).catch(() => {});
  } catch {
    // ignore storage errors
  }
}

function flushPersistNow() {
  if (!persistTimer) return;
  clearTimeout(persistTimer);
  persistTimer = null;
  persistNow();
}

function persistSoon() {
  if (!PlatformBridge.isAvailable()) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistNow();
  }, PERSIST_DEBOUNCE_MS);
}

// Flush debounced KV overlay & trigger a single coalesced Firestore write if the app
// backgrounds or goes inactive so no rapid-tap hearts are ever lost on swipe-close.
AppState?.addEventListener?.('change', nextState => {
  if (nextState !== 'active') {
    flushPersistNow();
    flushDirtyPetHearts().catch(() => {});
  }
});

async function ensureHydrated(): Promise<void> {
  if (hydrated) return;
  if (hydratePromise) return hydratePromise;
  if (!PlatformBridge.isAvailable()) {
    hydrated = true;
    return;
  }
  hydratePromise = (async () => {
    try {
      const raw = await PlatformBridge.kv.get(KV_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedOverlay>;
        const now = Date.now();
        const nextPets: Record<string, LocalPetHeartOverride> = { ...overlay.pets };
        if (parsed.pets && typeof parsed.pets === 'object') {
          for (const [id, ov] of Object.entries(parsed.pets)) {
            if (ov && typeof ov.hearts === 'number' && now - (ov.updatedAtMs || 0) < OVERRIDE_TTL_MS) {
              const cur = nextPets[id];
              if (!cur || ov.hearts > cur.hearts) {
                nextPets[id] = ov;
              }
            }
          }
        }
        const nextFoods: Record<string, LocalFoodPending> = { ...overlay.foods };
        if (parsed.foods && typeof parsed.foods === 'object') {
          for (const [id, fp] of Object.entries(parsed.foods)) {
            if (fp && typeof fp.consumed === 'number' && fp.consumed > 0 && now - (fp.updatedAtMs || 0) < OVERRIDE_TTL_MS) {
              if (!nextFoods[id]) {
                nextFoods[id] = fp;
              }
            }
          }
        }
        overlay = { pets: nextPets, foods: nextFoods };
        notifyAll();
      }
    } catch {
      // ignore corrupt kv
    } finally {
      hydrated = true;
      hydratePromise = null;
    }
  })();
  return hydratePromise;
}

/**
 * Subscribe any component/tab/dialog to the unified client-side Pet Care store.
 * Calling this hook guarantees instant 0ms re-renders across ALL tabs (Party, Pets,
 * Pet Park, PetCareDialog, GachaResultDialog) whenever any pet is poked or fed.
 */
export function usePetCareVersion(): number {
  const [v, setV] = useState(version);
  useEffect(() => {
    const onChange = () => setV(version);
    listeners.add(onChange);
    ensureHydrated();
    if (v !== version) setV(version);
    return () => {
      listeners.delete(onChange);
    };
  }, []);
  return v;
}

export interface EffectivePetHeart {
  hearts: number;
  boostPercent: number;
  inCurrentBanner: boolean;
  pokeCapReached: boolean;
}

/**
 * Single source of truth for any pet's hearts across ALL tabs and dialogs.
 * Merges native Firestore state with the local 0ms optimistic overlay so offline
 * pokes/feeds NEVER lag, stall on native gachaMutex, or revert on tab switches.
 */
export function getEffectivePetHeart(
  state: PawPartyState,
  petId: string,
  opts?: { isStarter?: boolean; rarity?: GachaSkin['rarity'] },
): EffectivePetHeart {
  const nativePh = state.gachaState.petHearts[petId];
  const isStarter =
    opts?.isStarter ?? state.starterPresets.some(p => p.id === petId);
  const nativeHearts = nativePh?.hearts ?? (isStarter ? STABLE_HEARTS : 0);
  const inCurrentBanner =
    nativePh?.inCurrentBanner ??
    state.gachaSeason.skins.some(s => s.id === petId);

  const ov = overlay.pets[petId];
  const today = todayTwString();

  let hearts = nativeHearts;
  let pokeCapReached = !!nativePh?.pokeCapReached;

  if (ov) {
    if (ov.hearts > nativeHearts + 1e-4) {
      hearts = ov.hearts;
    }
    if (ov.pokedTodayDate === today && ov.pokedTodayGain >= POKE_DAILY_CAP - 1e-6) {
      pokeCapReached = true;
    }
  }

  hearts = Math.max(0, Math.min(MAX_HEARTS, hearts));

  // If local hearts are ahead of native hearts, recompute boostPercent deterministically
  let boostPercent = nativePh?.boostPercent ?? 0;
  if (Math.abs(hearts - nativeHearts) > 1e-4) {
    const rarity: GachaSkin['rarity'] =
      opts?.rarity ??
      state.gachaSeason.skins.find(s => s.id === petId)?.rarity ??
      state.gachaState.unlockedSkinsMeta[petId]?.rarity ??
      'common';
    boostPercent = computeEffectivePetBoostPercent(hearts, rarity, inCurrentBanner, false);
  }

  return {
    hearts,
    boostPercent,
    inCurrentBanner,
    pokeCapReached,
  };
}

/**
 * Single source of truth for food inventory counts (reflects instant 0ms offline feeds).
 * Automatically prunes settled deductions once native catches up so newly gained snacks
 * (foraging, gifts, co-op rewards) are never mistakenly re-deducted.
 */
export function getEffectiveFoodCount(state: PawPartyState, foodId: string): number {
  const nativeCount = state.gachaState.foodInventory[foodId] ?? 0;
  const fp = overlay.foods[foodId];
  if (!fp || fp.consumed <= 0) return nativeCount;
  // Native already caught up and deducted at least fp.consumed items -> prune settled entry
  if (nativeCount <= fp.baseNativeCount - fp.consumed) {
    const nextFoods = { ...overlay.foods };
    delete nextFoods[foodId];
    overlay = { ...overlay, foods: nextFoods };
    persistSoon();
    return nativeCount;
  }
  return Math.max(0, fp.baseNativeCount - fp.consumed);
}

/**
 * Instant 0ms poke across all tabs & dialogs, backed by KV + background native sync.
 */
export function pokePetUnified(
  state: PawPartyState,
  petId: string,
  opts?: { isStarter?: boolean },
): { gained: number; nextHearts: number; hitDailyCap: boolean; isMax: boolean } {
  const eff = getEffectivePetHeart(state, petId, opts);
  const base = eff.hearts;
  if (base >= 4.995) {
    return { gained: 0, nextHearts: MAX_HEARTS, hitDailyCap: false, isMax: true };
  }
  const today = todayTwString();
  const prevOv = overlay.pets[petId];
  const priorTodayGain =
    prevOv && prevOv.pokedTodayDate === today ? Math.max(0, prevOv.pokedTodayGain) : 0;

  if (eff.pokeCapReached || priorTodayGain >= POKE_DAILY_CAP - 1e-6) {
    return { gained: 0, nextHearts: base, hitDailyCap: true, isMax: false };
  }

  const remainingCap = Math.max(0, POKE_DAILY_CAP - priorTodayGain);
  const rawGain = Math.min(POKE_GAIN, remainingCap, Math.max(0, MAX_HEARTS - base));
  const gained = Math.round(rawGain * 1000) / 1000;
  const nextHearts = Math.max(0, Math.min(MAX_HEARTS, Math.round((base + gained) * 1000) / 1000));
  const nextTodayGain = Math.round((priorTodayGain + gained) * 1000) / 1000;

  const uid = (state.profile.userId || '').trim();
  if (uid) lastKnownUid = uid;
  const useCoalescedFs = PlatformBridge.isAvailable() && Boolean(uid);

  overlay = {
    ...overlay,
    pets: {
      ...overlay.pets,
      [petId]: {
        hearts: nextHearts,
        pokedTodayDate: today,
        pokedTodayGain: nextTodayGain,
        updatedAtMs: Date.now(),
        dirty: useCoalescedFs,
      },
    },
  };
  notifyAll();
  persistSoon();

  // Coalesce into ONE Firestore updateDoc after tapping pauses (zero replay queue).
  // Fallback to direct native pokePet only on legacy pre-v4.31 shells without PlatformBridge.
  if (useCoalescedFs) {
    scheduleCoalescedSync();
  } else {
    PawPartyBridge.pokePet(petId);
  }

  return {
    gained,
    nextHearts,
    hitDailyCap: nextTodayGain >= POKE_DAILY_CAP - 1e-6 && nextHearts < MAX_HEARTS - 1e-6,
    isMax: nextHearts >= 4.995,
  };
}

/**
 * Instant 0ms snack feed across all tabs & dialogs, backed by KV + background native sync.
 */
export function feedPetUnified(
  state: PawPartyState,
  petId: string,
  foodId: string,
  heartGain: number,
  opts?: { isStarter?: boolean },
): { nextHearts: number } {
  const eff = getEffectivePetHeart(state, petId, opts);
  const nextHearts = Math.max(
    0,
    Math.min(MAX_HEARTS, Math.round((eff.hearts + Math.max(0, heartGain)) * 1000) / 1000),
  );
  const today = todayTwString();
  const prevOv = overlay.pets[petId];
  const prevFood = overlay.foods[foodId];
  const nativeCount = state.gachaState.foodInventory[foodId] ?? 0;

  const baseNativeCount =
    prevFood && nativeCount > prevFood.baseNativeCount - prevFood.consumed
      ? prevFood.baseNativeCount
      : nativeCount;
  const nextConsumed =
    prevFood && nativeCount > prevFood.baseNativeCount - prevFood.consumed
      ? prevFood.consumed + 1
      : 1;

  const uid = (state.profile.userId || '').trim();
  if (uid) lastKnownUid = uid;
  const preFeedDirty = prevOv?.dirty ? prevOv : null;
  const fedEntry: LocalPetHeartOverride = {
    hearts: nextHearts,
    pokedTodayDate: prevOv?.pokedTodayDate ?? today,
    pokedTodayGain: prevOv?.pokedTodayDate === today ? prevOv.pokedTodayGain : 0,
    updatedAtMs: Date.now(),
    // Keep dirty=true if unsynced pokes existed until pre-feed sync succeeds (prevents
    // losing poke hearts when offline or if pre-feed updateDoc fails).
    dirty: Boolean(preFeedDirty),
  };

  overlay = {
    pets: {
      ...overlay.pets,
      [petId]: fedEntry,
    },
    foods: {
      ...overlay.foods,
      [foodId]: {
        consumed: nextConsumed,
        baseNativeCount,
        updatedAtMs: Date.now(),
      },
    },
  };
  notifyAll();
  persistSoon();

  // Serialize behind any in-flight coalesced sync for this pet so an older updateDoc
  // can never overwrite the post-feed heart count backwards.
  const priorSync = inFlightSyncByPet.get(petId);
  if (priorSync || (preFeedDirty && uid && PlatformBridge.isAvailable() && !state.isOffline)) {
    let feedChain!: Promise<void>;
    feedChain = (async () => {
      if (priorSync) {
        await priorSync.catch(() => {});
      }
      if (preFeedDirty && uid && PlatformBridge.isAvailable() && !state.isOffline) {
        try {
          await PlatformBridge.fs.updateDoc(`users/${uid}/gacha/state`, {
            [`petHearts.${petId}`]: {
              hearts: preFeedDirty.hearts,
              lastUpdatedMs: preFeedDirty.updatedAtMs,
              pokedTodayDate: preFeedDirty.pokedTodayDate,
              pokedTodayGain: preFeedDirty.pokedTodayGain,
            },
            updatedAt: Date.now(),
          });
          if (overlay.pets[petId] === fedEntry) {
            overlay = {
              ...overlay,
              pets: { ...overlay.pets, [petId]: { ...fedEntry, dirty: false } },
            };
            persistSoon();
          }
          PawPartyBridge.loadGachaData();
        } catch {
          // Keep dirty=true on fedEntry so reconnect flush reconciles the higher heart count
        }
      }
      PawPartyBridge.feedPet(petId, foodId);
    })().finally(() => {
      if (inFlightSyncByPet.get(petId) === feedChain) {
        inFlightSyncByPet.delete(petId);
      }
    });
    inFlightSyncByPet.set(petId, feedChain);
  } else {
    // Fire native persistence in background (never blocks UI)
    PawPartyBridge.feedPet(petId, foodId);
  }

  return { nextHearts };
}
