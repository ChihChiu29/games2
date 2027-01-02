import { PawPartyBridge } from '../nativeBridge';
import { PlatformBridge } from '../platformBridge';
import type { GachaSkin } from '../types';
import { ConnectivityService } from './connectivityService';

/**
 * Single owner for the per-user Gift Box (`users/${uid}/gacha/pendingGift`).
 *
 * Data channel: Server-owned gift document -> atomic client claim into
 * `users/${uid}/gacha/state` + `claimed: true` mark on `pendingGift`.
 */

export interface PendingGiftPet {
  id: string;
  nameEn: string;
  nameZh: string;
  nameKo?: string;
  rarity: GachaSkin['rarity'];
  seasonId?: string;
  frame1Url?: string;
  frame2Url?: string;
  souvenirPostcardUrl?: string;
}

export interface PendingGiftDoc {
  id: string;
  claimed?: boolean;
  claimedAtMs?: number;
  expiresAtMs?: number;
  icon?: string;
  titleEn?: string;
  titleZh?: string;
  titleKo?: string;
  subtitleEn?: string;
  subtitleZh?: string;
  subtitleKo?: string;
  bodyEn?: string;
  bodyZh?: string;
  bodyKo?: string;
  ctaEn?: string;
  ctaZh?: string;
  ctaKo?: string;
  pets?: PendingGiftPet[];
  bonusTickets?: number;
  snacks?: Record<string, number>;
  createdAtMs?: number;
}

const VALID_RARITIES = new Set<GachaSkin['rarity']>(['common', 'rare', 'epic', 'legend']);
let claimInFlight = false;

function normalizePet(raw: unknown): PendingGiftPet | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === 'string' ? o.id.trim() : '';
  if (!id) return null;
  const nameEn = typeof o.nameEn === 'string' && o.nameEn.trim() ? o.nameEn.trim() : id;
  const nameZh = typeof o.nameZh === 'string' && o.nameZh.trim() ? o.nameZh.trim() : nameEn;
  const nameKo = typeof o.nameKo === 'string' && o.nameKo.trim() ? o.nameKo.trim() : undefined;
  const rawRarity = typeof o.rarity === 'string' ? (o.rarity.trim().toLowerCase() as GachaSkin['rarity']) : 'rare';
  const rarity: GachaSkin['rarity'] = VALID_RARITIES.has(rawRarity) ? rawRarity : 'rare';
  return {
    id,
    nameEn,
    nameZh,
    nameKo,
    rarity,
    seasonId: typeof o.seasonId === 'string' && o.seasonId.trim() ? o.seasonId.trim() : 'exclusive',
    frame1Url: typeof o.frame1Url === 'string' && o.frame1Url.trim() ? o.frame1Url.trim() : undefined,
    frame2Url: typeof o.frame2Url === 'string' && o.frame2Url.trim() ? o.frame2Url.trim() : undefined,
    souvenirPostcardUrl:
      typeof o.souvenirPostcardUrl === 'string' && o.souvenirPostcardUrl.trim()
        ? o.souvenirPostcardUrl.trim()
        : undefined,
  };
}

export async function fetchPendingGift(uid: string): Promise<PendingGiftDoc | null> {
  const cleanUid = (uid || '').trim();
  if (!cleanUid || !PlatformBridge.isAvailable() || ConnectivityService.isOffline()) return null;
  try {
    const res = await PlatformBridge.fs.getDoc<Record<string, unknown>>(
      `users/${cleanUid}/gacha/pendingGift`,
    );
    if (!res.exists || !res.data) return null;
    const d = res.data;
    const id = typeof d.id === 'string' ? d.id.trim() : '';
    if (!id || d.claimed === true) return null;
    if (typeof d.expiresAtMs === 'number' && d.expiresAtMs > 0 && Date.now() > d.expiresAtMs) {
      return null;
    }

    const pets: PendingGiftPet[] = Array.isArray(d.pets)
      ? d.pets.map(normalizePet).filter((p): p is PendingGiftPet => p !== null)
      : [];

    const bonusTickets =
      typeof d.bonusTickets === 'number' && Number.isFinite(d.bonusTickets) && d.bonusTickets > 0
        ? Math.floor(d.bonusTickets)
        : 0;

    const snacks: Record<string, number> = {};
    if (d.snacks && typeof d.snacks === 'object') {
      for (const [k, v] of Object.entries(d.snacks as Record<string, unknown>)) {
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
          snacks[k] = Math.floor(v);
        }
      }
    }

    if (pets.length === 0 && bonusTickets <= 0 && Object.keys(snacks).length === 0) {
      return null;
    }

    return {
      id,
      claimed: false,
      expiresAtMs: typeof d.expiresAtMs === 'number' ? d.expiresAtMs : undefined,
      icon: typeof d.icon === 'string' ? d.icon : undefined,
      titleEn: typeof d.titleEn === 'string' ? d.titleEn : undefined,
      titleZh: typeof d.titleZh === 'string' ? d.titleZh : undefined,
      titleKo: typeof d.titleKo === 'string' ? d.titleKo : undefined,
      subtitleEn: typeof d.subtitleEn === 'string' ? d.subtitleEn : undefined,
      subtitleZh: typeof d.subtitleZh === 'string' ? d.subtitleZh : undefined,
      subtitleKo: typeof d.subtitleKo === 'string' ? d.subtitleKo : undefined,
      bodyEn: typeof d.bodyEn === 'string' ? d.bodyEn : undefined,
      bodyZh: typeof d.bodyZh === 'string' ? d.bodyZh : undefined,
      bodyKo: typeof d.bodyKo === 'string' ? d.bodyKo : undefined,
      ctaEn: typeof d.ctaEn === 'string' ? d.ctaEn : undefined,
      ctaZh: typeof d.ctaZh === 'string' ? d.ctaZh : undefined,
      ctaKo: typeof d.ctaKo === 'string' ? d.ctaKo : undefined,
      pets,
      bonusTickets: bonusTickets > 0 ? bonusTickets : undefined,
      snacks: Object.keys(snacks).length > 0 ? snacks : undefined,
      createdAtMs: typeof d.createdAtMs === 'number' ? d.createdAtMs : undefined,
    };
  } catch {
    return null;
  }
}

export async function claimPendingGift(
  uid: string,
  gift: PendingGiftDoc,
): Promise<{ ok: boolean; error?: string }> {
  const cleanUid = (uid || '').trim();
  if (!cleanUid || !PlatformBridge.isAvailable()) {
    return { ok: false, error: 'Bridge unavailable' };
  }
  if (ConnectivityService.isOffline()) {
    return { ok: false, error: 'Offline' };
  }
  if (claimInFlight) {
    return { ok: false, error: 'Claim already in progress' };
  }

  claimInFlight = true;
  try {
    const giftPath = `users/${cleanUid}/gacha/pendingGift`;
    const statePath = `users/${cleanUid}/gacha/state`;

    // Re-verify gift hasn't already been claimed (e.g. from another device)
    const freshGift = await PlatformBridge.fs.getDoc<{ claimed?: unknown; id?: unknown }>(giftPath);
    if (!freshGift.exists || !freshGift.data || freshGift.data.claimed === true || freshGift.data.id !== gift.id) {
      PawPartyBridge.loadGachaData();
      return { ok: true };
    }

    const nowMs = Date.now();
    const pets = gift.pets ?? [];
    const petIds = pets.map(p => p.id);

    const stateDoc = await PlatformBridge.fs.getDoc<Record<string, unknown>>(statePath);
    const alreadyCredited =
      stateDoc.exists &&
      Array.isArray(stateDoc.data?.claimedGiftIds) &&
      (stateDoc.data?.claimedGiftIds as unknown[]).includes(gift.id);

    if (!alreadyCredited) {
      if (stateDoc.exists) {
        const updates: Record<string, unknown> = {
          updatedAt: nowMs,
          claimedGiftIds: PlatformBridge.fs.arrayUnion(gift.id),
        };
        if (petIds.length > 0) {
          updates.unlockedSkinIds = PlatformBridge.fs.arrayUnion(...petIds);
          for (const p of pets) {
            const meta: Record<string, unknown> = {
              id: p.id,
              nameEn: p.nameEn,
              nameZh: p.nameZh,
              rarity: p.rarity,
              seasonId: p.seasonId || 'exclusive',
            };
            if (p.nameKo) meta.nameKo = p.nameKo;
            if (p.frame1Url) meta.frame1Url = p.frame1Url;
            if (p.frame2Url) meta.frame2Url = p.frame2Url;
            if (p.souvenirPostcardUrl) meta.souvenirPostcardUrl = p.souvenirPostcardUrl;
            updates[`unlockedSkinsMeta.${p.id}`] = meta;
          }
        }
        if (gift.bonusTickets && gift.bonusTickets > 0) {
          updates.bonusTickets = PlatformBridge.fs.increment(gift.bonusTickets);
        }
        if (gift.snacks) {
          for (const [foodId, qty] of Object.entries(gift.snacks)) {
            if (qty > 0) {
              updates[`foodInventory.${foodId}`] = PlatformBridge.fs.increment(qty);
            }
          }
        }
        await PlatformBridge.fs.updateDoc(statePath, updates);
      } else {
        const unlockedSkinsMeta: Record<string, unknown> = {};
        for (const p of pets) {
          const meta: Record<string, unknown> = {
            id: p.id,
            nameEn: p.nameEn,
            nameZh: p.nameZh,
            rarity: p.rarity,
            seasonId: p.seasonId || 'exclusive',
          };
          if (p.nameKo) meta.nameKo = p.nameKo;
          if (p.frame1Url) meta.frame1Url = p.frame1Url;
          if (p.frame2Url) meta.frame2Url = p.frame2Url;
          if (p.souvenirPostcardUrl) meta.souvenirPostcardUrl = p.souvenirPostcardUrl;
          unlockedSkinsMeta[p.id] = meta;
        }
        const payload: Record<string, unknown> = {
          spentSteps: 0,
          unlockedSkinIds: petIds,
          unlockedSkinsMeta,
          claimedGiftIds: [gift.id],
          updatedAt: nowMs,
        };
        if (gift.bonusTickets && gift.bonusTickets > 0) {
          payload.bonusTickets = gift.bonusTickets;
        }
        if (gift.snacks && Object.keys(gift.snacks).length > 0) {
          payload.foodInventory = gift.snacks;
        }
        await PlatformBridge.fs.setDoc(statePath, payload, true);
      }
    }

    await PlatformBridge.fs.updateDoc(giftPath, {
      claimed: true,
      claimedAtMs: nowMs,
    });

    PawPartyBridge.loadGachaData();
    return { ok: true };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Failed to claim gift';
    return { ok: false, error: msg };
  } finally {
    claimInFlight = false;
  }
}
