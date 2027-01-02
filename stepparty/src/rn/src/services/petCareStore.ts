import { useEffect, useState } from 'react';
import { PawPartyBridge } from '../nativeBridge';
import { PlatformBridge } from '../platformBridge';
import type { GachaSkin, PawPartyState } from '../types';
import { onAppBackground } from '../utils/appLifecycle';
import { createKeyedHydrator } from '../utils/asyncQueue';
import { normalizeRoomId, todayTwDate } from '../utils/domain';
import { computeEffectivePetBoostPercent, MAX_HEARTS } from '../utils/petBoost';
import { PetAwakeningStore } from './petAwakeningStore';

const KV_KEY = 'pet_care_overlay_v1';
const TRANSIT_TTL_MS = 14 * 86_400_000;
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
  /** True when a walking/lead pet's heart boost % changed so flush triggers room step resync. */
  needsRoomResync?: boolean;
}

interface LocalFoodPending {
  consumed: number;
  baseNativeCount: number;
  updatedAtMs: number;
  /** Number of consumed snacks not yet flushed to Firestore via atomic increment(-delta). */
  unsyncedDelta?: number;
}

interface PersistedOverlay {
  pets: Record<string, LocalPetHeartOverride>;
  foods: Record<string, LocalFoodPending>;
}

let overlay: PersistedOverlay = { pets: {}, foods: {} };
let version = 0;
let lastKnownUid = '';
const listeners = new Set<() => void>();
let activeFlushPromise: Promise<boolean> | null = null;
let flushRescheduleRequested = false;
let syncTimer: ReturnType<typeof setTimeout> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
const SYNC_DEBOUNCE_MS = 350;
const PERSIST_DEBOUNCE_MS = 350;

/**
 * Flush all dirty (unsynced) pet hearts and food deductions as a SINGLE coalesced
 * Firestore `updateDoc` call (single-writer for `petHearts.*` & `foodInventory.*`,
 * zero replay queue, strictly serialized so `increment(-delta)` can never double-fire),
 * then refresh native's in-memory `gachaState` once via `loadGachaData()`.
 */
export async function flushDirtyPetHearts(
  uidOverride?: string,
  _targetPetId?: string,
): Promise<boolean> {
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  const uid = (uidOverride || lastKnownUid || '').trim();
  if (!uid || !PlatformBridge.isAvailable()) return false;
  lastKnownUid = uid;

  // Strictly serialize flushes so atomic food `increment(-delta)` is never double-sent
  if (activeFlushPromise) {
    flushRescheduleRequested = true;
    return activeFlushPromise;
  }

  let runSync!: Promise<boolean>;
  runSync = (async (): Promise<boolean> => {
    // Ensure any persisted dirty pokes/feeds from a prior offline/killed session are hydrated first
    await ensureHydrated();

    const dirtyPets: [string, LocalPetHeartOverride][] = [];
    for (const [id, ov] of Object.entries(overlay.pets)) {
      if (ov?.dirty) dirtyPets.push([id, ov]);
    }
    const dirtyFoods: [string, number][] = [];
    for (const [foodId, fp] of Object.entries(overlay.foods)) {
      const delta = Math.max(0, Math.floor(fp?.unsyncedDelta ?? 0));
      if (delta > 0) dirtyFoods.push([foodId, delta]);
    }
    if (dirtyPets.length === 0 && dirtyFoods.length === 0) return false;

    const nowMs = Date.now();
    const updates: Record<string, unknown> = { updatedAt: nowMs };
    const snapshotByPet: Record<string, LocalPetHeartOverride> = {};
    for (const [id, ov] of dirtyPets) {
      snapshotByPet[id] = ov;
      updates[`petHearts.${id}`] = {
        hearts: ov.hearts,
        lastUpdatedMs: ov.updatedAtMs,
        pokedTodayDate: ov.pokedTodayDate,
        pokedTodayGain: ov.pokedTodayGain,
      };
    }
    const snapshotFoodDelta: Record<string, number> = {};
    for (const [foodId, delta] of dirtyFoods) {
      snapshotFoodDelta[foodId] = delta;
      updates[`foodInventory.${foodId}`] = PlatformBridge.fs.increment(-delta);
    }

    let needsReschedule = false;
    try {
      await PlatformBridge.fs.updateDoc(`users/${uid}/gacha/state`, updates);
      const nextPets = { ...overlay.pets };
      const nextFoods = { ...overlay.foods };
      let changed = false;

      let shouldResyncRoom = false;
      for (const [id, snap] of Object.entries(snapshotByPet)) {
        if (snap.needsRoomResync) shouldResyncRoom = true;
        const cur = nextPets[id];
        if (cur === snap) {
          nextPets[id] = { ...cur, dirty: false, needsRoomResync: false };
          changed = true;
        } else if (cur?.dirty) {
          needsReschedule = true;
        }
      }

      for (const [foodId, sentDelta] of Object.entries(snapshotFoodDelta)) {
        const cur = nextFoods[foodId];
        if (cur) {
          const remaining = Math.max(0, Math.floor((cur.unsyncedDelta ?? 0) - sentDelta));
          nextFoods[foodId] = { ...cur, unsyncedDelta: remaining };
          changed = true;
          if (remaining > 0) {
            needsReschedule = true;
          }
        }
      }

      if (changed) {
        overlay = { pets: nextPets, foods: nextFoods };
        persistSoon();
      }
      // Refresh native in-memory gachaState ONCE (also claims 5♥ souvenirs automatically)
      PawPartyBridge.loadGachaData();
      if (shouldResyncRoom) {
        PawPartyBridge.syncSteps();
      }
      return true;
    } catch {
      // Offline or transient network error: keep dirty flags & unsyncedDelta in KV for reconnect flush
      return false;
    } finally {
      if (activeFlushPromise === runSync) {
        activeFlushPromise = null;
      }
      if (needsReschedule || flushRescheduleRequested) {
        flushRescheduleRequested = false;
        scheduleCoalescedSync();
      }
    }
  })();

  activeFlushPromise = runSync;
  return runSync;
}

function scheduleCoalescedSync(): void {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    flushDirtyPetHearts().catch(() => {});
  }, SYNC_DEBOUNCE_MS);
}

export function hasDirtyPetCare(): boolean {
  for (const ov of Object.values(overlay.pets)) {
    if (ov?.dirty) return true;
  }
  for (const fp of Object.values(overlay.foods)) {
    if ((fp?.unsyncedDelta ?? 0) > 0) return true;
  }
  return false;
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

/** Re-exported from shared `utils/domain.ts`. */
export const todayTwString = todayTwDate;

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
onAppBackground(() => {
  flushPersistNow();
  flushDirtyPetHearts().catch(() => {});
});

const overlayHydrator = createKeyedHydrator(async () => {
  if (!PlatformBridge.isAvailable()) return;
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
            const cur = nextFoods[id];
            if (!cur) {
              nextFoods[id] = fp;
            } else if ((fp.unsyncedDelta ?? 0) > 0) {
              // Preserve any unsynced pre-hydration offline feeds
              nextFoods[id] = {
                ...cur,
                consumed: cur.consumed + (fp.unsyncedDelta ?? 0),
                unsyncedDelta: (cur.unsyncedDelta ?? 0) + (fp.unsyncedDelta ?? 0),
              };
            }
          }
        }
      }
      overlay = { pets: nextPets, foods: nextFoods };
      notifyAll();
    }
  } catch {
    // ignore corrupt kv
  }
});

function ensureHydrated(): Promise<void> {
  return overlayHydrator.ensure('pet_care');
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
  const perks = PetAwakeningStore.getPerks(petId);

  let hearts = nativeHearts;
  let pokeCapReached = false;

  if (ov) {
    if (ov.hearts > nativeHearts + 1e-4) {
      hearts = ov.hearts;
    }
    if (ov.pokedTodayDate === today && ov.pokedTodayGain >= perks.pokeDailyCap - 1e-6) {
      pokeCapReached = true;
    }
  } else if (!perks.isAwakened && nativePh?.pokeCapReached) {
    pokeCapReached = true;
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
  // Never prune while an unsynced food deduction is still waiting to flush to Firestore.
  // Once synced (`unsyncedDelta === 0`) and native caught up, prune settled entry so newly
  // gained snacks (foraging, gifts, co-op rewards) are never mistakenly re-deducted.
  if ((fp.unsyncedDelta ?? 0) <= 0 && nativeCount <= fp.baseNativeCount - fp.consumed) {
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
  const perks = PetAwakeningStore.getPerks(petId);
  const prevOv = overlay.pets[petId];
  const nativePh = state.gachaState.petHearts[petId];
  const priorTodayGain =
    prevOv && prevOv.pokedTodayDate === today
      ? Math.max(0, prevOv.pokedTodayGain)
      : nativePh?.pokeCapReached
        ? POKE_DAILY_CAP
        : 0;

  if (eff.pokeCapReached || priorTodayGain >= perks.pokeDailyCap - 1e-6) {
    return { gained: 0, nextHearts: base, hitDailyCap: true, isMax: false };
  }

  const remainingCap = Math.max(0, perks.pokeDailyCap - priorTodayGain);
  const rawGain = Math.min(perks.pokeGain, remainingCap, Math.max(0, MAX_HEARTS - base));
  const gained = Math.round(rawGain * 1000) / 1000;
  const nextHearts = Math.max(0, Math.min(MAX_HEARTS, Math.round((base + gained) * 1000) / 1000));
  const nextTodayGain = Math.round((priorTodayGain + gained) * 1000) / 1000;

  const uid = (state.profile.userId || '').trim();
  if (uid) lastKnownUid = uid;
  const useCoalescedFs = PlatformBridge.isAvailable() && Boolean(uid);
  const rarity: GachaSkin['rarity'] =
    state.gachaSeason.skins.find(s => s.id === petId)?.rarity ??
    state.gachaState.unlockedSkinsMeta[petId]?.rarity ??
    'common';
  const nextBoost = computeEffectivePetBoostPercent(nextHearts, rarity, eff.inCurrentBanner, false);
  const squad =
    state.profile.equippedPetIds ??
    (state.profile.avatarType === 'preset' ? [state.profile.avatarId] : []);
  const boostChanged = squad.includes(petId) && nextBoost !== eff.boostPercent;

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
        needsRoomResync: Boolean(prevOv?.needsRoomResync) || boostChanged,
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
    hitDailyCap: nextTodayGain >= perks.pokeDailyCap - 1e-6 && nextHearts < MAX_HEARTS - 1e-6,
    isMax: nextHearts >= 4.995,
  };
}

/**
 * Mirror an already-committed server heart grant (e.g. duplicate gacha awakening bonus)
 * into the local overlay at 0ms without marking dirty.
 */
export function mirrorServerHeartGrant(petId: string, nextHearts: number): void {
  const clamped = Math.max(0, Math.min(MAX_HEARTS, Math.round(nextHearts * 1000) / 1000));
  const prev = overlay.pets[petId];
  const today = todayTwString();
  overlay = {
    ...overlay,
    pets: {
      ...overlay.pets,
      [petId]: {
        hearts: Math.max(clamped, prev?.hearts ?? 0),
        pokedTodayDate: prev?.pokedTodayDate ?? today,
        pokedTodayGain: prev?.pokedTodayDate === today ? prev.pokedTodayGain : 0,
        updatedAtMs: Date.now(),
        dirty: prev?.dirty ?? false,
        needsRoomResync: prev?.needsRoomResync ?? false,
      },
    },
  };
  notifyAll();
  persistSoon();
}

// Piggyback on PetAwakeningStore's gacha/state read so cross-device / KV-cleared clients
// hydrate authoritative server `pokedTodayGain` for awakened daily poke caps with 0 extra reads.
PetAwakeningStore.onServerPetHearts(serverHearts => {
  const today = todayTwString();
  let changed = false;
  const nextPets = { ...overlay.pets };
  for (const [petId, entry] of Object.entries(serverHearts)) {
    if (!entry || typeof entry !== 'object') continue;
    const serverDate = typeof entry.pokedTodayDate === 'string' ? entry.pokedTodayDate : '';
    const serverGain =
      serverDate === today && typeof entry.pokedTodayGain === 'number' && Number.isFinite(entry.pokedTodayGain)
        ? Math.max(0, entry.pokedTodayGain)
        : 0;
    if (serverGain <= 0) continue;
    const serverH =
      typeof entry.hearts === 'number' && Number.isFinite(entry.hearts)
        ? Math.max(0, Math.min(MAX_HEARTS, entry.hearts))
        : 0;
    const prev = nextPets[petId];
    const prevGain = prev && prev.pokedTodayDate === today ? prev.pokedTodayGain : 0;
    const prevH = prev?.hearts ?? 0;
    if (!prev || serverGain > prevGain + 1e-6 || serverH > prevH + 1e-4) {
      nextPets[petId] = {
        hearts: Math.max(serverH, prevH),
        pokedTodayDate: today,
        pokedTodayGain: Math.max(serverGain, prevGain),
        updatedAtMs: Date.now(),
        dirty: prev?.dirty ?? false,
        needsRoomResync: prev?.needsRoomResync ?? false,
      };
      changed = true;
    }
  }
  if (changed) {
    overlay = { ...overlay, pets: nextPets };
    notifyAll();
    persistSoon();
  }
});

/**
 * Instant 0ms snack feed across all tabs & dialogs, backed by KV + background native sync.
 */
export function feedPetUnified(
  state: PawPartyState,
  petId: string,
  foodId: string,
  heartGain: number,
  opts?: { isStarter?: boolean },
): { nextHearts: number; effectiveGain: number } {
  const eff = getEffectivePetHeart(state, petId, opts);
  const boostedGain = PetAwakeningStore.applySnackBonus(Math.max(0, heartGain), petId);
  const nextHearts = Math.max(
    0,
    Math.min(MAX_HEARTS, Math.round((eff.hearts + boostedGain) * 1000) / 1000),
  );
  const effectiveGain = Math.max(0, Math.round((nextHearts - eff.hearts) * 1000) / 1000);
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
  const useCoalescedFs = PlatformBridge.isAvailable() && Boolean(uid);
  const prevUnsynced = Math.max(0, Math.floor(prevFood?.unsyncedDelta ?? 0));
  const rarity: GachaSkin['rarity'] =
    state.gachaSeason.skins.find(s => s.id === petId)?.rarity ??
    state.gachaState.unlockedSkinsMeta[petId]?.rarity ??
    'common';
  const nextBoost = computeEffectivePetBoostPercent(nextHearts, rarity, eff.inCurrentBanner, false);
  const squad =
    state.profile.equippedPetIds ??
    (state.profile.avatarType === 'preset' ? [state.profile.avatarId] : []);
  const boostChanged = squad.includes(petId) && nextBoost !== eff.boostPercent;

  const fedEntry: LocalPetHeartOverride = {
    hearts: nextHearts,
    pokedTodayDate: prevOv?.pokedTodayDate ?? today,
    pokedTodayGain: prevOv?.pokedTodayDate === today ? prevOv.pokedTodayGain : 0,
    updatedAtMs: Date.now(),
    dirty: useCoalescedFs,
    needsRoomResync: Boolean(prevOv?.needsRoomResync) || boostChanged,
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
        unsyncedDelta: useCoalescedFs ? prevUnsynced + 1 : 0,
      },
    },
  };
  notifyAll();
  persistSoon();

  // Single-writer coalesced Firestore update for both hearts & foodInventory (never calls
  // native `feedPet`, so zero native gachaMutex contention and zero 1.2s gacha stall).
  if (useCoalescedFs) {
    scheduleCoalescedSync();
  } else {
    // Legacy fallback for pre-v4.31 shells without PlatformBridge
    PawPartyBridge.feedPet(petId, foodId);
  }

  return { nextHearts, effectiveGain };
}

/**
 * 0ms optimistic snack gift to a friend in the same room via `PlatformBridge.fs` + `PlatformBridge.push`
 * (replaces native `PawPartyBridge.giftSnack` on v4.31+ APKs so gifting never triggers `markNativeGachaMutation`
 * or stalls Gacha draws). Deducts snack count immediately and rolls back cleanly if transit write fails.
 */
export async function giftSnackUnified(
  state: PawPartyState,
  foodId: string,
  toUserId: string,
  toDisplayName: string,
): Promise<boolean> {
  const roomId = normalizeRoomId(state.profile.roomId || '');
  const selfUid = (state.profile.userId || '').trim();
  if (!roomId || !selfUid || !toUserId || toUserId === selfUid || !foodId) return false;

  if (!PlatformBridge.isAvailable()) {
    PawPartyBridge.giftSnack(foodId, toUserId, toDisplayName);
    return true;
  }

  const owned = getEffectiveFoodCount(state, foodId);
  if (owned <= 0) return false;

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
  const prevUnsynced = Math.max(0, Math.floor(prevFood?.unsyncedDelta ?? 0));

  lastKnownUid = selfUid;
  // 0ms optimistic UI deduction (`consumed` only); do NOT increment `unsyncedDelta` until
  // `setDoc` succeeds so a concurrent `flushDirtyPetHearts()` can never decrement Firestore
  // before the gift socialEvent is committed.
  overlay = {
    ...overlay,
    foods: {
      ...overlay.foods,
      [foodId]: {
        consumed: nextConsumed,
        baseNativeCount,
        updatedAtMs: Date.now(),
        unsyncedDelta: prevUnsynced,
      },
    },
  };
  notifyAll();

  const nowMs = Date.now();
  const fromName = (state.profile.displayName || 'Friend').trim().slice(0, 32) || 'Friend';
  const evId = `snack_${nowMs}_${Math.floor(1000 + Math.random() * 9000)}`;

  try {
    await PlatformBridge.fs.setDoc(`rooms/${roomId}/socialEvents/${evId}`, {
      id: evId,
      type: 'snack',
      fromUserId: selfUid,
      fromDisplayName: fromName,
      toUserId,
      foodId,
      createdAtMs: nowMs,
      expireAt: PlatformBridge.fs.timestampMs(nowMs + TRANSIT_TTL_MS),
    });
  } catch {
    // Roll back only the optimistic `consumed` count if transit write failed
    const cur = overlay.foods[foodId];
    if (cur) {
      const rolledConsumed = Math.max(0, cur.consumed - 1);
      const curUnsynced = Math.max(0, cur.unsyncedDelta ?? 0);
      const nextFoods = { ...overlay.foods };
      if (rolledConsumed <= 0 && curUnsynced <= 0) {
        delete nextFoods[foodId];
      } else {
        nextFoods[foodId] = { ...cur, consumed: rolledConsumed };
      }
      overlay = { ...overlay, foods: nextFoods };
      notifyAll();
      persistSoon();
    }
    return false;
  }

  // Gift event committed -> mark 1 unsynced snack deduction and flush via the single coalesced writer
  const curAfter = overlay.foods[foodId];
  overlay = {
    ...overlay,
    foods: {
      ...overlay.foods,
      [foodId]: curAfter
        ? {
            ...curAfter,
            updatedAtMs: Date.now(),
            unsyncedDelta: Math.max(0, Math.floor(curAfter.unsyncedDelta ?? 0)) + 1,
          }
        : {
            consumed: 1,
            baseNativeCount: state.gachaState.foodInventory[foodId] ?? 1,
            updatedAtMs: Date.now(),
            unsyncedDelta: 1,
          },
    },
  };
  persistSoon();
  scheduleCoalescedSync();

  PlatformBridge.push
    .send({
      roomId,
      targets: [{ uid: toUserId, eventId: evId }],
      type: 'snack',
      fromName,
      preview: '',
      openTarget: 'social',
    })
    .catch(() => {});

  return true;
}
