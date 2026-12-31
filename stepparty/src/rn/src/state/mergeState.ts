import type { PawPartyState } from '../types';

/**
 * Fast recursive deep-equality check for JSON-serializable state slices.
 * Exits on first mismatch with zero string allocations, enabling structural
 * sharing across native bridge state snapshots so unchanged slices keep the
 * exact same JS object reference and `React.memo` / `useMemo` stay warm.
 */
function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (typeof a !== typeof b) return false;
  if (typeof a !== 'object') return false;

  const isArrA = Array.isArray(a);
  const isArrB = Array.isArray(b);
  if (isArrA !== isArrB) return false;

  if (isArrA) {
    const arrA = a as unknown[];
    const arrB = b as unknown[];
    if (arrA.length !== arrB.length) return false;
    for (let i = 0; i < arrA.length; i++) {
      if (!deepEqual(arrA[i], arrB[i])) return false;
    }
    return true;
  }

  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  const keysA = Object.keys(objA);
  const keysB = Object.keys(objB);
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    const k = keysA[i];
    if (!Object.prototype.hasOwnProperty.call(objB, k)) return false;
    if (!deepEqual(objA[k], objB[k])) return false;
  }
  return true;
}

const SLICE_KEYS: ReadonlyArray<keyof PawPartyState> = [
  'profile',
  'roomCurrent',
  'gachaSeason',
  'gachaState',
  'foodCatalog',
  'starterPresets',
  'bulletinPosts',
  'receivedPostcards',
  'sentPostcards',
  'deliveringPostcard',
  'roomHistory',
  'dailyHistory',
  'cheeredTodayIds',
  'kickVotesByTarget',
  'incomingSocialEvents',
  'recentForageDrops',
  'weeklyRecap',
  'lastGachaRoll',
  'nativeUpdate',
  'availableOtaUpdate',
];

/**
 * Merges a freshly JSON-parsed `next` snapshot against `prev`, preserving
 * referential identity for every unchanged top-level slice (and returning
 * `prev` itself if nothing in the entire snapshot changed).
 */
export function mergeStructuralState(
  prev: PawPartyState | null,
  next: PawPartyState,
): PawPartyState {
  if (!prev) return next;

  const merged: PawPartyState = { ...next };
  for (let i = 0; i < SLICE_KEYS.length; i++) {
    const key = SLICE_KEYS[i];
    if (deepEqual(prev[key], next[key])) {
      (merged as unknown as Record<string, unknown>)[key as string] = prev[key];
    }
  }

  // If every single top-level key is now referentially identical to prev, skip setState re-render entirely
  const allKeys = Object.keys(merged) as Array<keyof PawPartyState>;
  const prevKeys = Object.keys(prev);
  if (allKeys.length === prevKeys.length) {
    let identical = true;
    for (let i = 0; i < allKeys.length; i++) {
      const k = allKeys[i];
      if (prev[k] !== merged[k]) {
        identical = false;
        break;
      }
    }
    if (identical) return prev;
  }

  return merged;
}
