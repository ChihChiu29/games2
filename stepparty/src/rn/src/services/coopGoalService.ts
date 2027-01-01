import { useEffect, useState } from 'react';
import { PawPartyBridge, waitForNativeGachaSettle } from '../nativeBridge';
import { PlatformBridge } from '../platformBridge';
import type { FoodItem, PawPartyState } from '../types';
import { ConnectivityService } from './connectivityService';

export const FIXED_ROOM_COOP_TARGET = 150_000;
const COOP_BONUS_TICKETS = 1;
const COOP_BONUS_SNACKS = 2;
const PLAYER_TTL_MS = 180 * 86_400_000;
const KV_PREFIX = 'coop_claimed_week_v1:';

const claimedWeeksCache = new Set<string>();
const inFlightWeeks = new Set<string>();
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach(fn => fn());
}

export function computeRoomCoopProgress(totalRawSteps: number): number {
  const safe = Math.max(0, totalRawSteps || 0);
  return Math.min(1, safe / FIXED_ROOM_COOP_TARGET);
}

/** Reactive hook indicating whether `weekStart` has been claimed via OTA in this session/device. */
export function useOtaCoopClaimed(weekStart: string): boolean {
  const [, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick(t => t + 1);
    listeners.add(bump);
    if (weekStart && PlatformBridge.isAvailable() && !claimedWeeksCache.has(weekStart)) {
      PlatformBridge.kv
        .get(`${KV_PREFIX}${weekStart}`)
        .then(v => {
          if (v === '1') {
            claimedWeeksCache.add(weekStart);
            notifyListeners();
          }
        })
        .catch(() => {});
    }
    return () => {
      listeners.delete(bump);
    };
  }, [weekStart]);

  return !!weekStart && claimedWeeksCache.has(weekStart);
}

function pickBonusSnacks(catalog: FoodItem[]): FoodItem[] {
  const pool = catalog.filter(f => f.rarity === 'rare' || f.rarity === 'epic');
  const source = pool.length > 0 ? pool : catalog;
  if (source.length === 0) return [];
  const out: FoodItem[] = [];
  for (let i = 0; i < COOP_BONUS_SNACKS; i++) {
    out.push(source[Math.floor(Math.random() * source.length)]);
  }
  return out;
}

export const CoopGoalService = {
  /**
   * Checks if the room reached the fixed 150,000 raw-step weekly goal and claims
   * +1 bonus pull + 2 Rare/Epic snacks once per `weekStart` via `PlatformBridge.fs`.
   * Returns the awarded snacks if newly claimed, or `null` if already claimed / not reached.
   */
  async checkAndClaimIfReached(state: PawPartyState): Promise<FoodItem[] | null> {
    const room = state.roomCurrent;
    const uid = state.profile.userId;
    if (
      !room ||
      !room.weekStart ||
      !uid ||
      ConnectivityService.isOffline(state) ||
      state.isSyncing ||
      !state.foodCatalog ||
      state.foodCatalog.length === 0 ||
      !PlatformBridge.isAvailable()
    ) {
      return null;
    }
    const weekStart = room.weekStart;
    if (room.coopClaimedThisWeek || claimedWeeksCache.has(weekStart)) return null;
    const totalRaw = room.coopTotalRawSteps || 0;
    if (totalRaw < FIXED_ROOM_COOP_TARGET) return null;
    // Let native's transactional CoopGoalEngine handle thresholds it already triggers
    // (1-3 player rooms or 4+ player rooms >= players*50k) to prevent native-vs-OTA double-claims.
    const nativeTarget = Math.max(100_000, Math.max(1, room.players?.length ?? 1) * 50_000);
    if (totalRaw >= nativeTarget) return null;
    if (inFlightWeeks.has(weekStart)) return null;

    inFlightWeeks.add(weekStart);
    try {
      await waitForNativeGachaSettle(1200);
      const kvHit = await PlatformBridge.kv.get(`${KV_PREFIX}${weekStart}`).catch(() => null);
      if (kvHit === '1') {
        claimedWeeksCache.add(weekStart);
        notifyListeners();
        return null;
      }

      const docPath = `users/${uid}/gacha/state`;
      const doc = await PlatformBridge.fs.getDoc<{
        claimedCoopWeeks?: unknown;
        spentSteps?: unknown;
      }>(docPath);
      if (!doc.exists || !doc.data || typeof doc.data.spentSteps !== 'number') {
        // Wait for native gacha state initialization & spentSteps migration before mutating
        return null;
      }
      const claimedRaw = Array.isArray(doc.data.claimedCoopWeeks) ? doc.data.claimedCoopWeeks : [];
      if (claimedRaw.includes(weekStart)) {
        claimedWeeksCache.add(weekStart);
        await PlatformBridge.kv.set(`${KV_PREFIX}${weekStart}`, '1').catch(() => {});
        notifyListeners();
        return null;
      }

      const picked = pickBonusSnacks(state.foodCatalog);
      const snackCounts = new Map<string, number>();
      for (const s of picked) {
        snackCounts.set(s.id, (snackCounts.get(s.id) ?? 0) + 1);
      }

      const nowMs = Date.now();
      const updates: Record<string, unknown> = {
        claimedCoopWeeks: PlatformBridge.fs.arrayUnion(weekStart),
        bonusTickets: PlatformBridge.fs.increment(COOP_BONUS_TICKETS),
        updatedAt: nowMs,
        expireAt: PlatformBridge.fs.timestampMs(nowMs + PLAYER_TTL_MS),
      };
      snackCounts.forEach((cnt, foodId) => {
        updates[`foodInventory.${foodId}`] = PlatformBridge.fs.increment(cnt);
      });

      await PlatformBridge.fs.updateDoc(docPath, updates);
      claimedWeeksCache.add(weekStart);
      await PlatformBridge.kv.set(`${KV_PREFIX}${weekStart}`, '1').catch(() => {});
      notifyListeners();
      PawPartyBridge.loadGachaData();
      return picked;
    } catch {
      return null;
    } finally {
      inFlightWeeks.delete(weekStart);
    }
  },
};
