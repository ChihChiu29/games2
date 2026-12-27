import type { GachaSkin } from '../types';

export const STABLE_HEARTS = 3.0;
export const MAX_HEARTS = 5.0;
export const CURRENT_BANNER_BONUS_PERCENT = 5;
export const LEAD_PET_BOOST_MULTIPLIER = 1.5;

/**
 * Exact 1:1 port of native `PetCareEngine.stepBoostPercent` + `applyLeadMultiplier`
 * (`PetCareModels.kt:44-48, 121-149`) so previews and execution always match.
 */
export function computeBasePetBoostPercent(
  hearts: number,
  rarity: GachaSkin['rarity'],
  inCurrentBanner = false,
): number {
  const h = Math.max(0, Math.min(MAX_HEARTS, hearts));
  let base = 0;
  if (h > STABLE_HEARTS + 1e-6) {
    const frac = (h - STABLE_HEARTS) / (MAX_HEARTS - STABLE_HEARTS);
    const maxBoost =
      rarity === 'legend' ? 10 : rarity === 'epic' ? 7 : rarity === 'rare' ? 5 : 3;
    base = Math.round(frac * maxBoost);
  } else if (h < STABLE_HEARTS - 1e-6) {
    const frac = (STABLE_HEARTS - h) / STABLE_HEARTS;
    const maxPenalty =
      rarity === 'common' ? 10 : rarity === 'rare' ? 7 : rarity === 'epic' ? 5 : 3;
    base = -Math.round(frac * maxPenalty);
  }
  return base + (inCurrentBanner ? CURRENT_BANNER_BONUS_PERCENT : 0);
}

export function computeEffectivePetBoostPercent(
  hearts: number,
  rarity: GachaSkin['rarity'],
  inCurrentBanner = false,
  isLead = false,
): number {
  const raw = computeBasePetBoostPercent(hearts, rarity, inCurrentBanner);
  return isLead && raw > 0 ? Math.round(raw * LEAD_PET_BOOST_MULTIPLIER) : raw;
}

export function formatSignedPct(pct: number): string {
  return pct > 0 ? `+${pct}%` : `${pct}%`;
}
