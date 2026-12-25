import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { PawPartyBridge } from '../nativeBridge';
import { PlatformBridge } from '../platformBridge';
import type { GachaSeason, GachaSkin, PawPartyState } from '../types';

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
  if (!uid || state.isOffline || !PlatformBridge.isAvailable()) return null;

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

export function useBannerOverride(state: PawPartyState): OverrideGachaSeason | null {
  const [overrideSeason, setOverrideSeason] = useState<OverrideGachaSeason | null>(() => {
    const key = `${(state.profile.userId || '').trim()}|${(state.profile.displayName || '').trim().toLowerCase()}|${(state.profile.roomId || '').trim().toUpperCase()}`;
    return key === cachedKey ? cachedSeason : null;
  });

  useEffect(() => {
    let active = true;
    const load = () => {
      fetchBannerOverrideForUser(state)
        .then(res => {
          if (active) setOverrideSeason(res);
        })
        .catch(() => {});
    };
    load();
    const sub = AppState?.addEventListener?.('change', next => {
      if (next === 'active') {
        cachedAtMs = 0; // force fresh check on resume
        load();
      }
    });
    return () => {
      active = false;
      sub?.remove?.();
    };
  }, [
    state.profile.userId,
    state.profile.displayName,
    state.profile.roomId,
    state.isOffline,
    state.gachaSeason.seasonId,
  ]);

  return overrideSeason;
}

/**
 * Performs a 100% Pure-OTA Gacha draw against an overridden `GachaSeason` via `PlatformBridge.fs`,
 * matching native `GachaEngine.roll` ticket spend, pity, and `unlockedSkinsMeta` schema verbatim.
 */
export async function drawFromOverrideBanner(
  state: PawPartyState,
  season: OverrideGachaSeason,
): Promise<{ ok: true; roll: GachaRollData } | { ok: false; error: string }> {
  const uid = (state.profile.userId || '').trim();
  if (!uid || !PlatformBridge.isAvailable()) {
    return { ok: false, error: 'Bridge unavailable' };
  }
  if (state.isOffline) {
    return { ok: false, error: 'Offline' };
  }
  if (season.skins.length === 0) {
    return { ok: false, error: 'Empty banner' };
  }

  const docPath = `users/${uid}/gacha/state`;
  const doc = await PlatformBridge.fs.getDoc<{
    spentSteps?: unknown;
    bonusTickets?: unknown;
    starDust?: unknown;
    unlockedSkinIds?: unknown;
    stepsPerDrawOverride?: unknown;
  }>(docPath);

  if (!doc.exists || !doc.data || typeof doc.data.spentSteps !== 'number') {
    return { ok: false, error: 'Gacha state not initialized yet' };
  }

  const serverSpentSteps = Math.max(0, Math.floor(doc.data.spentSteps));
  const serverBonusTickets =
    typeof doc.data.bonusTickets === 'number' ? Math.max(0, Math.floor(doc.data.bonusTickets)) : 0;
  const serverStarDust =
    typeof doc.data.starDust === 'number' ? Math.max(0, Math.floor(doc.data.starDust)) : 0;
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

  // Exact GachaEngine.roll logic
  const unowned = season.skins.filter(sk => !serverUnlocked.has(sk.id));
  const guaranteedByPity = serverStarDust >= season.pityThreshold && unowned.length > 0;
  const pool = guaranteedByPity ? unowned : season.skins;
  const totalWeight = pool.reduce((sum, sk) => sum + Math.max(1, sk.weight || 1), 0);
  let pick = Math.floor(Math.random() * totalWeight);
  let chosen = pool[pool.length - 1];
  for (const sk of pool) {
    const w = Math.max(1, sk.weight || 1);
    if (pick < w) {
      chosen = sk;
      break;
    }
    pick -= w;
  }

  const isNew = !serverUnlocked.has(chosen.id);
  const nextDust = guaranteedByPity
    ? 0
    : isNew
      ? serverStarDust
      : Math.min(season.pityThreshold, serverStarDust + 1);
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
    starDust: nextDust,
    updatedAt: nowMs,
    expireAt: PlatformBridge.fs.timestampMs(nowMs + PLAYER_TTL_MS),
  };
  if (useBonus) {
    updates.bonusTickets = PlatformBridge.fs.increment(-1);
  } else {
    updates.spentSteps = PlatformBridge.fs.increment(cost);
  }

  await PlatformBridge.fs.updateDoc(docPath, updates);
  PawPartyBridge.loadGachaData();
  return {
    ok: true,
    roll: {
      skin: chosen,
      isNew,
      guaranteedByPity,
    },
  };
}
