import { useEffect, useState } from 'react';
import { PawPartyBridge, waitForNativeGachaSettle } from '../nativeBridge';
import { PlatformBridge } from '../platformBridge';
import type { GachaSeason, GachaSkin, PawPartyState } from '../types';
import { onAppResume } from '../utils/appLifecycle';
import { ConnectivityService, useIsOffline } from './connectivityService';
import { MAX_AWAKENING_LEVEL, PetAwakeningStore } from './petAwakeningStore';
import { flushDirtyPetHearts, mirrorServerHeartGrant } from './petCareStore';
import { MAX_HEARTS } from '../utils/petBoost';

type GachaRollData = NonNullable<PawPartyState['lastGachaRoll']>;

export type OverrideGachaSkin = GachaSkin & { weight: number };
export type OverrideGachaSeason = Omit<GachaSeason, 'skins'> & { skins: OverrideGachaSkin[] };

const PLAYER_TTL_MS = 180 * 86_400_000;

interface BannerOverridesDoc {
  byUserId?: Record<string, string>;
  byDisplayName?: Record<string, string>;
  byRoom?: Record<string, string>;
}

function starsForRarity(rarity: string): string {
  switch (rarity) {
    case 'legend':
      return '★★★';
    case 'epic':
      return '★★';
    case 'rare':
      return '★';
    default:
      return '';
  }
}

function parseFirestoreSeason(
  seasonId: string,
  raw: Record<string, any>,
): OverrideGachaSeason | null {
  const rawSkins = Array.isArray(raw.skins) ? raw.skins : [];
  if (rawSkins.length === 0) return null;
  const skins: OverrideGachaSkin[] = rawSkins
    .filter((s: any) => s && typeof s.id === 'string')
    .map((s: any) => {
      const rarity: GachaSkin['rarity'] =
        s.rarity === 'legend' || s.rarity === 'epic' || s.rarity === 'rare' || s.rarity === 'common'
          ? s.rarity
          : 'common';
      return {
        id: String(s.id),
        nameEn: String(s.nameEn || s.id),
        nameZh: String(s.nameZh || s.nameEn || s.id),
        nameKo: s.nameKo ? String(s.nameKo) : undefined,
        rarity,
        stars: starsForRarity(rarity),
        weight: typeof s.weight === 'number' && s.weight > 0 ? s.weight : 1,
        hasBundledDrawable: false,
        seasonId: String(raw.seasonId || seasonId),
        frame1Url: s.frame1Url ? String(s.frame1Url) : null,
        frame2Url: s.frame2Url ? String(s.frame2Url) : null,
        souvenirPostcardUrl: s.souvenirPostcardUrl ? String(s.souvenirPostcardUrl) : null,
      };
    });
  if (skins.length === 0) return null;
  return {
    seasonId: String(raw.seasonId || seasonId),
    themeIcon: String(raw.themeIcon || '✨'),
    titleEn: String(raw.titleEn || seasonId),
    titleZh: String(raw.titleZh || raw.titleEn || seasonId),
    titleKo: raw.titleKo ? String(raw.titleKo) : undefined,
    stepsPerDraw: typeof raw.stepsPerDraw === 'number' && raw.stepsPerDraw > 0 ? raw.stepsPerDraw : 10_000,
    pityThreshold: typeof raw.pityThreshold === 'number' && raw.pityThreshold > 0 ? raw.pityThreshold : 3,
    skins,
  };
}

let cachedKey = '';
let cachedSeason: OverrideGachaSeason | null = null;
let cachedAtMs = 0;

// Shared optimistic spend store so App.tsx (bottom nav badge) and PetsTab.tsx stay 100% synced
let spendBaseSig = '';
let pendingBonusSpent = 0;
let pendingStepCostSpent = 0;
const spendListeners = new Set<() => void>();

function notifySpendListeners() {
  spendListeners.forEach(fn => fn());
}

export function recordOptimisticDrawSpend(
  baseBonusTickets: number,
  baseSpentSteps: number,
  spentBonus: boolean,
  spentCost: number,
): void {
  const sig = `${baseBonusTickets}|${baseSpentSteps}`;
  if (sig !== spendBaseSig) {
    spendBaseSig = sig;
    pendingBonusSpent = 0;
    pendingStepCostSpent = 0;
  }
  if (spentBonus) {
    pendingBonusSpent += 1;
  } else if (spentCost > 0) {
    pendingStepCostSpent += spentCost;
  }
  notifySpendListeners();
}

/**
 * Resolves a per-user or per-room gacha banner override from Firestore `appConfig/bannerOverrides`
 * (100% Pure OTA — zero APK update required).
 * Priority: `byUserId[uid]` -> `byDisplayName[name.toLowerCase()]` -> `byRoom[roomId.toUpperCase()]`.
 */
export async function fetchBannerOverrideForUser(
  state: PawPartyState,
): Promise<OverrideGachaSeason | null> {
  const uid = (state.profile.userId || '').trim();
  const displayName = (state.profile.displayName || '').trim().toLowerCase();
  const roomId = (state.profile.roomId || '').trim().toUpperCase();
  if (!uid || ConnectivityService.isOffline(state) || !PlatformBridge.isAvailable()) return null;

  const key = `${uid}|${displayName}|${roomId}`;
  if (key === cachedKey && Date.now() - cachedAtMs < 60_000) {
    return cachedSeason;
  }

  try {
    const ovDoc = await PlatformBridge.fs.getDoc<BannerOverridesDoc>('appConfig/bannerOverrides');
    if (!ovDoc.exists || !ovDoc.data) {
      cachedKey = key;
      cachedSeason = null;
      cachedAtMs = Date.now();
      return null;
    }
    const d = ovDoc.data;
    let targetSeasonId: string | null = null;
    if (d.byUserId && typeof d.byUserId[uid] === 'string' && d.byUserId[uid].trim()) {
      targetSeasonId = d.byUserId[uid].trim();
    } else if (d.byDisplayName && displayName) {
      const matchKey = Object.keys(d.byDisplayName).find(
        k => k.trim().toLowerCase() === displayName,
      );
      if (matchKey && typeof d.byDisplayName[matchKey] === 'string' && d.byDisplayName[matchKey].trim()) {
        targetSeasonId = d.byDisplayName[matchKey].trim();
      }
    }
    if (!targetSeasonId && d.byRoom && roomId) {
      const matchRoom = Object.keys(d.byRoom).find(k => k.trim().toUpperCase() === roomId);
      if (matchRoom && typeof d.byRoom[matchRoom] === 'string' && d.byRoom[matchRoom].trim()) {
        targetSeasonId = d.byRoom[matchRoom].trim();
      }
    }

    if (!targetSeasonId || targetSeasonId === state.gachaSeason.seasonId) {
      cachedKey = key;
      cachedSeason = null;
      cachedAtMs = Date.now();
      return null;
    }

    const seasonDoc = await PlatformBridge.fs.getDoc<Record<string, any>>(
      `gachaSeasons/${targetSeasonId}`,
    );
    const parsed =
      seasonDoc.exists && seasonDoc.data
        ? parseFirestoreSeason(targetSeasonId, seasonDoc.data)
        : null;
    cachedKey = key;
    cachedSeason = parsed;
    cachedAtMs = Date.now();
    return parsed;
  } catch {
    return cachedKey === key ? cachedSeason : null;
  }
}

export function useBannerOverride(state: PawPartyState | null): OverrideGachaSeason | null {
  const uid = (state?.profile.userId || '').trim();
  const displayName = (state?.profile.displayName || '').trim().toLowerCase();
  const roomId = (state?.profile.roomId || '').trim().toUpperCase();
  const isOffline = useIsOffline(state);
  const globalSeasonId = state?.gachaSeason.seasonId || '';

  const [overrideSeason, setOverrideSeason] = useState<OverrideGachaSeason | null>(() => {
    const key = `${uid}|${displayName}|${roomId}`;
    return key === cachedKey ? cachedSeason : null;
  });

  useEffect(() => {
    if (!state || !uid) {
      setOverrideSeason(null);
      return;
    }
    let active = true;
    const load = () => {
      fetchBannerOverrideForUser(state)
        .then(res => {
          if (active) setOverrideSeason(res);
        })
        .catch(() => {});
    };
    load();
    const unsubResume = onAppResume(() => {
      cachedAtMs = 0; // force fresh check on resume
      load();
    });
    return () => {
      active = false;
      unsubResume();
    };
  }, [uid, displayName, roomId, isOffline, globalSeasonId]);

  return overrideSeason;
}

/**
 * Single source of truth for active banner + ticket counts across `App.tsx` bottom nav badge
 * and `PetsTab.tsx` (accounting for override season `stepsPerDraw`, per-user `stepsPerDrawOverride`,
 * and optimistic pending draws before native `loadGachaData()` emits).
 */
export function useActiveGachaSummary(state: PawPartyState | null): {
  overrideSeason: OverrideGachaSeason | null;
  activeSeason: GachaSeason | OverrideGachaSeason | null;
  activeStepsPerDraw: number;
  activeAvailableTickets: number;
  activeStepsIntoTicket: number;
} {
  const overrideSeason = useBannerOverride(state);
  const [, setTick] = useState(0);

  useEffect(() => {
    const bump = () => setTick(t => t + 1);
    spendListeners.add(bump);
    return () => {
      spendListeners.delete(bump);
    };
  }, []);

  if (!state) {
    return {
      overrideSeason: null,
      activeSeason: null,
      activeStepsPerDraw: 10_000,
      activeAvailableTickets: 0,
      activeStepsIntoTicket: 0,
    };
  }

  const curSig = `${state.gachaState.bonusTickets}|${state.gachaState.spentSteps}`;
  if (spendBaseSig && curSig !== spendBaseSig) {
    spendBaseSig = '';
    pendingBonusSpent = 0;
    pendingStepCostSpent = 0;
  }

  const activeSeason = overrideSeason ?? state.gachaSeason;
  const hasUserStepOverride =
    state.gachaState.effectiveStepsPerDraw > 0 &&
    state.gachaState.effectiveStepsPerDraw !== state.gachaSeason.stepsPerDraw;
  const activeStepsPerDraw = Math.max(
    1,
    hasUserStepOverride ? state.gachaState.effectiveStepsPerDraw : activeSeason.stepsPerDraw,
  );
  const effectiveSpentSteps = state.gachaState.spentSteps + pendingStepCostSpent;
  const effectiveBonusTickets = Math.max(0, state.gachaState.bonusTickets - pendingBonusSpent);
  const remainingSteps = Math.max(0, state.gachaState.lifetimeSteps - effectiveSpentSteps);
  const activeAvailableTickets =
    Math.floor(remainingSteps / activeStepsPerDraw) + effectiveBonusTickets;
  const activeStepsIntoTicket = remainingSteps % activeStepsPerDraw;

  return {
    overrideSeason,
    activeSeason,
    activeStepsPerDraw,
    activeAvailableTickets,
    activeStepsIntoTicket,
  };
}

function weightForSkin(sk: GachaSkin & { weight?: number }): number {
  if (typeof sk.weight === 'number' && sk.weight > 0) return sk.weight;
  switch (sk.rarity) {
    case 'legend':
      return 3;
    case 'epic':
      return 5;
    case 'rare':
      return 8;
    default:
      return 12;
  }
}

let drawInFlight = false;

/**
 * Performs a 100% Pure-OTA Gacha draw against any `GachaSeason` (global or overridden)
 * via `PlatformBridge.fs` using pure weighted RNG (no Star Dust / no pity guarantee).
 * Guarded by an in-flight mutex and `waitForNativeGachaSettle` so rapid taps or recent
 * native poke/feed/pin writes cannot cause overdraws or clobbered state.
 */
export async function drawFromBanner(
  state: PawPartyState,
  season: GachaSeason | OverrideGachaSeason,
): Promise<
  | { ok: true; roll: GachaRollData; spentBonus: boolean; spentCost: number }
  | { ok: false; error: string; fallbackNative?: boolean }
> {
  if (drawInFlight) {
    return { ok: false, error: 'Draw already in progress' };
  }
  const uid = (state.profile.userId || '').trim();
  if (!uid || !PlatformBridge.isAvailable()) {
    return { ok: false, error: 'Bridge unavailable', fallbackNative: true };
  }
  if (ConnectivityService.isOffline(state)) {
    return { ok: false, error: 'Offline' };
  }
  if (state.isSyncing) {
    return { ok: false, error: 'Syncing steps — try again in a moment' };
  }
  if (season.skins.length === 0) {
    return { ok: false, error: 'Empty banner' };
  }

  drawInFlight = true;
  try {
    // Wait only if a native-only gacha mutation (giftSnack/pin) fired in the last 1.2s;
    // flush any pending coalesced pokes/feeds first so duplicate +0.50♥ never races stale hearts.
    await waitForNativeGachaSettle(1200);
    await flushDirtyPetHearts(uid);

    const docPath = `users/${uid}/gacha/state`;
    const doc = await PlatformBridge.fs.getDoc<{
      spentSteps?: unknown;
      bonusTickets?: unknown;
      unlockedSkinIds?: unknown;
      stepsPerDrawOverride?: unknown;
      petCopies?: Record<string, unknown>;
      petHearts?: Record<string, { hearts?: unknown; pokedTodayDate?: unknown; pokedTodayGain?: unknown }>;
    }>(docPath);

    if (!doc.exists || !doc.data || typeof doc.data.spentSteps !== 'number') {
      return { ok: false, error: 'Gacha state not initialized yet', fallbackNative: true };
    }

    const serverSpentSteps = Math.max(0, Math.floor(doc.data.spentSteps));
    const serverBonusTickets =
      typeof doc.data.bonusTickets === 'number' ? Math.max(0, Math.floor(doc.data.bonusTickets)) : 0;
    const serverUnlocked = new Set<string>(
      Array.isArray(doc.data.unlockedSkinIds)
        ? doc.data.unlockedSkinIds.filter((x): x is string => typeof x === 'string')
        : state.gachaState.unlockedSkinIds,
    );
    const stepsPerDrawOverride =
      typeof doc.data.stepsPerDrawOverride === 'number' && doc.data.stepsPerDrawOverride > 0
        ? Math.floor(doc.data.stepsPerDrawOverride)
        : null;

    const cost = Math.max(1, stepsPerDrawOverride ?? season.stepsPerDraw);
    const remainingSteps = Math.max(0, state.gachaState.lifetimeSteps - serverSpentSteps);
    const stepTickets = Math.floor(remainingSteps / cost);
    if (serverBonusTickets + stepTickets <= 0) {
      return { ok: false, error: 'Not enough tickets' };
    }

    // Pure weighted RNG across all skins in the banner (no pity / no Star Dust)
    const pool = season.skins;
    const totalWeight = pool.reduce((sum, sk) => sum + weightForSkin(sk), 0);
    let pick = Math.floor(Math.random() * totalWeight);
    let chosen = pool[pool.length - 1];
    for (const sk of pool) {
      const w = weightForSkin(sk);
      if (pick < w) {
        chosen = sk;
        break;
      }
      pick -= w;
    }

    const isNew = !serverUnlocked.has(chosen.id);
    const useBonus = serverBonusTickets > 0;
    const nowMs = Date.now();

    const skinMetaPayload: Record<string, unknown> = {
      id: chosen.id,
      nameEn: chosen.nameEn,
      nameZh: chosen.nameZh,
      rarity: chosen.rarity,
      seasonId: season.seasonId,
    };
    if (chosen.nameKo) skinMetaPayload.nameKo = chosen.nameKo;
    if (chosen.frame1Url) skinMetaPayload.frame1Url = chosen.frame1Url;
    if (chosen.frame2Url) skinMetaPayload.frame2Url = chosen.frame2Url;
    if (chosen.souvenirPostcardUrl) skinMetaPayload.souvenirPostcardUrl = chosen.souvenirPostcardUrl;

    const updates: Record<string, unknown> = {
      unlockedSkinIds: PlatformBridge.fs.arrayUnion(chosen.id),
      [`unlockedSkinsMeta.${chosen.id}`]: skinMetaPayload,
      updatedAt: nowMs,
      expireAt: PlatformBridge.fs.timestampMs(nowMs + PLAYER_TTL_MS),
    };
    if (useBonus) {
      updates.bonusTickets = PlatformBridge.fs.increment(-1);
    } else {
      updates.spentSteps = PlatformBridge.fs.increment(cost);
    }

    // Duplicate Star / Awakening compensation (#4):
    // - Tracks petCopies.<skinId> (★1 -> ★5 MAX)
    // - Grants +0.50♥ instant affection on level-up (if < 5♥), or a rarity-matched bonus snack when 5♥ / ★5 MAX
    let awakeningFrom: number | undefined;
    let awakeningTo: number | undefined;
    let totalCopies: number | undefined;
    let heartBonus = 0;
    let nextHeartValue: number | null = null;
    let bonusFoodId: string | null = null;

    if (!isNew) {
      const rawCopiesMap =
        doc.data.petCopies && typeof doc.data.petCopies === 'object' ? doc.data.petCopies : {};
      const serverCopyRaw = rawCopiesMap[chosen.id];
      const hasServerCopy =
        typeof serverCopyRaw === 'number' && Number.isFinite(serverCopyRaw) && serverCopyRaw >= 1;
      const prevCopies = hasServerCopy ? Math.floor(serverCopyRaw) : 1;
      const nextCopies = prevCopies + 1;
      awakeningFrom = Math.min(MAX_AWAKENING_LEVEL, prevCopies);
      awakeningTo = Math.min(MAX_AWAKENING_LEVEL, nextCopies);
      totalCopies = nextCopies;

      updates[`petCopies.${chosen.id}`] = hasServerCopy
        ? PlatformBridge.fs.increment(1)
        : 2;

      const serverPh =
        doc.data.petHearts && typeof doc.data.petHearts === 'object'
          ? doc.data.petHearts[chosen.id]
          : undefined;
      const currentHearts =
        typeof serverPh?.hearts === 'number' && Number.isFinite(serverPh.hearts)
          ? Math.max(0, Math.min(MAX_HEARTS, serverPh.hearts))
          : Math.max(0, Math.min(MAX_HEARTS, state.gachaState.petHearts[chosen.id]?.hearts ?? 0));

      if (currentHearts < 4.995 && prevCopies < MAX_AWAKENING_LEVEL) {
        const nextH = Math.min(MAX_HEARTS, Math.round((currentHearts + 0.5) * 1000) / 1000);
        heartBonus = Math.max(0, Math.round((nextH - currentHearts) * 1000) / 1000);
        nextHeartValue = nextH;
        updates[`petHearts.${chosen.id}`] = {
          hearts: nextH,
          lastUpdatedMs: nowMs,
          pokedTodayDate: typeof serverPh?.pokedTodayDate === 'string' ? serverPh.pokedTodayDate : '',
          pokedTodayGain:
            typeof serverPh?.pokedTodayGain === 'number' && Number.isFinite(serverPh.pokedTodayGain)
              ? serverPh.pokedTodayGain
              : 0,
        };
      } else {
        const targetRarity = chosen.rarity === 'common' ? 'rare' : chosen.rarity;
        const candidates = state.foodCatalog.filter(f => f.rarity === targetRarity);
        const poolFoods = candidates.length > 0 ? candidates : state.foodCatalog;
        if (poolFoods.length > 0) {
          bonusFoodId = poolFoods[Math.floor(Math.random() * poolFoods.length)].id;
        } else {
          bonusFoodId = 'boba';
        }
        updates[`foodInventory.${bonusFoodId}`] = PlatformBridge.fs.increment(1);
      }
    }

    await PlatformBridge.fs.updateDoc(docPath, updates);
    if (!isNew && totalCopies !== undefined) {
      PetAwakeningStore.recordCopies(uid, chosen.id, totalCopies);
    }
    if (nextHeartValue !== null && heartBonus > 0) {
      mirrorServerHeartGrant(chosen.id, nextHeartValue);
      const squad =
        state.profile.equippedPetIds ??
        (state.profile.avatarType === 'preset' ? [state.profile.avatarId] : []);
      if (squad.includes(chosen.id)) {
        PawPartyBridge.syncSteps();
      }
    }
    PawPartyBridge.loadGachaData();
    return {
      ok: true,
      roll: {
        skin: chosen,
        isNew,
        guaranteedByPity: false,
        awakeningFrom,
        awakeningTo,
        totalCopies,
        heartBonus: heartBonus > 0 ? heartBonus : undefined,
        bonusFoodId,
      },
      spentBonus: useBonus,
      spentCost: useBonus ? 0 : cost,
    };
  } finally {
    drawInFlight = false;
  }
}
