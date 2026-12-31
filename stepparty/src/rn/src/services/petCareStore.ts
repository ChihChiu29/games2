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
let hydrating = false;
let version = 0;
const listeners = new Set<() => void>();
const pendingNativePokes: Record<string, number> = {};
let pokeFlushTimer: ReturnType<typeof setTimeout> | null = null;
let pokeDripTimer: ReturnType<typeof setTimeout> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
const POKE_NATIVE_IDLE_MS = 450;
const POKE_DRIP_INTERVAL_MS = 40;
const PERSIST_DEBOUNCE_MS = 350;

function runDripStep(): void {
  pokeDripTimer = null;
  const ids = Object.keys(pendingNativePokes);
  for (const id of ids) {
    const remaining = pendingNativePokes[id] ?? 0;
    if (remaining <= 0) {
      delete pendingNativePokes[id];
      continue;
    }
    if (remaining === 1) {
      delete pendingNativePokes[id];
    } else {
      pendingNativePokes[id] = remaining - 1;
    }
    PawPartyBridge.pokePet(id);
    // Yield back to the JS event loop between native pokes so closing a dialog
    // or tapping any button NEVER waits behind a burst of native bridge calls.
    if (Object.keys(pendingNativePokes).length > 0) {
      pokeDripTimer = setTimeout(runDripStep, POKE_DRIP_INTERVAL_MS);
    }
    return;
  }
}

/**
 * Flush any queued native pokePet() calls cleanly in the background.
 * - Default (non-blocking): drips one poke per tick so UI touches (e.g. closing
 *   PetCareDialog immediately after rapid taps) are NEVER blocked.
 * - `immediate = true` (used right before feedPet for strict ordering, or on
 *   AppState background/inactive): sends synchronously for `petId` (or all pets
 *   when `petId` is omitted).
 */
export function flushPendingPokes(petId?: string, immediate = false): void {
  if (immediate) {
    const ids = petId
      ? pendingNativePokes[petId]
        ? [petId]
        : []
      : Object.keys(pendingNativePokes);
    for (const id of ids) {
      const count = pendingNativePokes[id] ?? 0;
      if (count <= 0) continue;
      delete pendingNativePokes[id];
      for (let i = 0; i < count; i++) {
        PawPartyBridge.pokePet(id);
      }
    }
    if (Object.keys(pendingNativePokes).length === 0) {
      if (pokeFlushTimer) {
        clearTimeout(pokeFlushTimer);
        pokeFlushTimer = null;
      }
      if (pokeDripTimer) {
        clearTimeout(pokeDripTimer);
        pokeDripTimer = null;
      }
    }
    return;
  }
  if (pokeFlushTimer) {
    clearTimeout(pokeFlushTimer);
    pokeFlushTimer = null;
  }
  if (!pokeDripTimer && Object.keys(pendingNativePokes).length > 0) {
    pokeDripTimer = setTimeout(runDripStep, 60);
  }
}

function schedulePokeFlush(): void {
  if (pokeFlushTimer) clearTimeout(pokeFlushTimer);
  pokeFlushTimer = setTimeout(() => {
    pokeFlushTimer = null;
    if (!pokeDripTimer && Object.keys(pendingNativePokes).length > 0) {
      runDripStep();
    }
  }, POKE_NATIVE_IDLE_MS);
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

// Flush debounced KV overlay & any undripped native pokes immediately if the app
// backgrounds or goes inactive so no rapid-tap hearts are ever lost on swipe-close.
AppState?.addEventListener?.('change', nextState => {
  if (nextState !== 'active') {
    flushPersistNow();
    flushPendingPokes(undefined, true);
  }
});

async function ensureHydrated() {
  if (hydrated || hydrating) return;
  if (!PlatformBridge.isAvailable()) {
    hydrated = true;
    return;
  }
  hydrating = true;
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
    hydrating = false;
  }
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

  overlay = {
    ...overlay,
    pets: {
      ...overlay.pets,
      [petId]: {
        hearts: nextHearts,
        pokedTodayDate: today,
        pokedTodayGain: nextTodayGain,
        updatedAtMs: Date.now(),
      },
    },
  };
  notifyAll();
  persistSoon();

  // Queue native persistence so rapid taps count 100% immediately without mid-tap bridge storms
  pendingNativePokes[petId] = (pendingNativePokes[petId] ?? 0) + 1;
  schedulePokeFlush();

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

  overlay = {
    pets: {
      ...overlay.pets,
      [petId]: {
        hearts: nextHearts,
        pokedTodayDate: prevOv?.pokedTodayDate ?? today,
        pokedTodayGain: prevOv?.pokedTodayDate === today ? prevOv.pokedTodayGain : 0,
        updatedAtMs: Date.now(),
      },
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

  // Flush any queued pokes first so native ordering matches local overlay
  flushPendingPokes(petId, true);
  // Fire native persistence in background (never blocks UI)
  PawPartyBridge.feedPet(petId, foodId);

  return { nextHearts };
}
