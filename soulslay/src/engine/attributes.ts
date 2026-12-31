import type { AttributeKey, Attributes, GameState } from './types';

export interface AttributeMeta {
  key: AttributeKey;
  name: string;
  short: string;
  description: string;
  costMultiplier: number;
  color: string;
}

export const ATTRIBUTE_META: Record<AttributeKey, AttributeMeta> = {
  vitality: {
    key: 'vitality',
    name: 'Vitality',
    short: 'VIT',
    description: 'Increases Max HP (+6/pt up to 15, +3/pt after).',
    costMultiplier: 1.0,
    color: '#c94a4a',
  },
  endurance: {
    key: 'endurance',
    name: 'Endurance',
    short: 'END',
    description: 'Grants +1 starting Block per point & +1 Block on cards every 4 pts.',
    costMultiplier: 1.0,
    color: '#5fa876',
  },
  might: {
    key: 'might',
    name: 'Might',
    short: 'MGT',
    description: 'Grants +1 innate Strength at battle start every 3 pts.',
    costMultiplier: 1.1,
    color: '#d97736',
  },
  arcana: {
    key: 'arcana',
    name: 'Arcana',
    short: 'ARC',
    description: 'Boosts Poison, Bleed, Doom & Arcane card potency (+1 every 3 pts).',
    costMultiplier: 1.1,
    color: '#8a5cf6',
  },
  insight: {
    key: 'insight',
    name: 'Insight',
    short: 'INS',
    description: 'Chance to draw +1 extra card each turn (+6%/pt up to 48%, +2%/pt after).',
    costMultiplier: 1.15,
    color: '#4ecdc4',
  },
  focus: {
    key: 'focus',
    name: 'Focus',
    short: 'FOC',
    description: 'Controls starting Energy (+1 Energy at 10, +2 at 22). Very costly to raise.',
    costMultiplier: 2.25,
    color: '#f2c14e',
  },
  ward: {
    key: 'ward',
    name: 'Ward',
    short: 'WRD',
    description: 'Reduces Poison, Bleed, Doom & Curse damage (-4%/pt up to 60%).',
    costMultiplier: 1.0,
    color: '#6b9bd2',
  },
  luck: {
    key: 'luck',
    name: 'Luck',
    short: 'LCK',
    description: 'Boosts Minion card/relic drop rates, rare weight & Souls gained (+5%/pt).',
    costMultiplier: 1.0,
    color: '#d8b26e',
  },
};

export const ATTRIBUTE_ORDER: AttributeKey[] = [
  'vitality',
  'endurance',
  'might',
  'arcana',
  'insight',
  'focus',
  'ward',
  'luck',
];

export function computeMaxHp(baseHp: number, attrs: Attributes): number {
  const v = Math.max(0, attrs.vitality);
  const preSoftCap = Math.min(v, 15) * 6;
  const postSoftCap = Math.max(0, v - 15) * 3;
  return baseHp + preSoftCap + postSoftCap;
}

export function computeStartingBlock(attrs: Attributes): number {
  return Math.max(0, attrs.endurance);
}

export function computeCardBlockBonus(attrs: Attributes): number {
  return Math.floor(Math.max(0, attrs.endurance) / 4);
}

export function computeInnateStrength(attrs: Attributes): number {
  return Math.floor(Math.max(0, attrs.might) / 3);
}

export function computeArcanaBonus(attrs: Attributes): number {
  return Math.floor(Math.max(0, attrs.arcana) / 3);
}

export function computeExtraDrawChance(attrs: Attributes): number {
  const i = Math.max(0, attrs.insight);
  const pre = Math.min(i, 8) * 0.06;
  const post = Math.max(0, i - 8) * 0.02;
  return Math.min(0.85, pre + post);
}

export function computeBaseEnergy(attrs: Attributes): number {
  let energy = 3;
  if (attrs.focus >= 10) energy += 1;
  if (attrs.focus >= 22) energy += 1;
  return energy;
}

export function computeStatusDamageReduction(attrs: Attributes): number {
  return Math.min(0.6, Math.max(0, attrs.ward) * 0.04);
}

export function computeSoulsMultiplier(attrs: Attributes): number {
  return 1 + Math.max(0, attrs.luck) * 0.05;
}

export function computeMinionCardDropChance(attrs: Attributes): number {
  return Math.min(0.85, 0.25 + Math.max(0, attrs.luck) * 0.03);
}

export function computeMinionRelicDropChance(attrs: Attributes): number {
  return Math.min(0.45, 0.08 + Math.max(0, attrs.luck) * 0.015);
}

/**
 * Dark Souls-style soul cost curve for leveling up an attribute.
 * Focus has a steep 2.25x multiplier + milestone tax to keep extra Energy rare.
 */
export function getAttributeLevelUpCost(
  playerLevel: number,
  attr: AttributeKey,
  currentAttrValue: number,
): number {
  const meta = ATTRIBUTE_META[attr];
  const base = 35 + playerLevel * 18 + Math.floor(playerLevel * playerLevel * 1.4);
  const attrTax = attr === 'focus' ? currentAttrValue * 24 : currentAttrValue * 4;
  return Math.round((base + attrTax) * meta.costMultiplier);
}

/**
 * Canonical "Souls required to +1 level" baseline for the player's current level.
 */
export function getBaseLevelUpSouls(
  stateOrLevel: Pick<GameState, 'level' | 'attributes'> | number,
): number {
  if (typeof stateOrLevel === 'number') {
    return getAttributeLevelUpCost(Math.max(1, stateOrLevel), 'vitality', 0);
  }
  return getAttributeLevelUpCost(
    Math.max(1, stateOrLevel.level),
    'vitality',
    stateOrLevel.attributes?.vitality ?? 0,
  );
}

/**
 * Scales a Soul reward proportionally to the player's current +1 level Soul requirement,
 * rounded cleanly to the nearest 5.
 */
export function computeLevelScaledSouls(
  stateOrLevel: Pick<GameState, 'level' | 'attributes'> | number,
  levelFraction: number,
  minSouls = 5,
): number {
  const levelCost = getBaseLevelUpSouls(stateOrLevel);
  const raw = Math.round((levelCost * levelFraction) / 5) * 5;
  return Math.max(minSouls, raw);
}
