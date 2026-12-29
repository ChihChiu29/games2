import type { Archetype, AttackVfxStyle, CardDef, CardType, EffectStep, Rarity, TargetType } from '../../engine/types';

export function makeCard(
  id: string,
  name: string,
  type: CardType,
  rarity: Rarity,
  archetype: Archetype,
  cost: number,
  target: TargetType,
  description: string,
  effects: EffectStep[],
  opts?: Partial<Pick<CardDef, 'vfxStyle' | 'maxUpgrades' | 'perUpgradeDamage' | 'perUpgradeBlock' | 'upgraded' | 'exhaust' | 'ethereal' | 'innate' | 'retain' | 'sly' | 'unplayable' | 'isXCost' | 'requireAllAttacks' | 'requireOnlyAttackInHand' | 'requireEmptyDraw' | 'costReductionPerExhaust' | 'costIncreasePerHpLoss' | 'costReductionPerSkillThisTurn' | 'excludeFromRewards' | 'starCost'>>,
): CardDef {
  return {
    id,
    name,
    type,
    rarity,
    archetype,
    cost,
    target,
    description,
    effects,
    ...opts,
  };
}

export function simpleAtk(
  id: string,
  name: string,
  rarity: Rarity,
  archetype: Archetype,
  cost: number,
  dmg: number,
  upgDmg: number,
  opts?: {
    times?: number;
    all?: boolean;
    vfx?: AttackVfxStyle;
    extra?: EffectStep[];
    upgExtra?: EffectStep[];
    desc?: string;
    upgDesc?: string;
    upgCost?: number;
    exhaust?: boolean;
    retain?: boolean;
    innate?: boolean;
    ethereal?: boolean;
    lifesteal?: boolean;
    ignoreBlock?: boolean;
    isShiv?: boolean;
    scaleArcana?: boolean;
  },
): CardDef {
  const target: TargetType = opts?.all ? 'all_enemies' : 'single_enemy';
  const times = opts?.times ?? 1;
  const baseStep: EffectStep = {
    kind: 'damage',
    amount: dmg,
    ...(times > 1 ? { times } : {}),
    ...(opts?.lifesteal ? { lifesteal: true } : {}),
    ...(opts?.ignoreBlock ? { ignoreBlock: true } : {}),
    ...(opts?.isShiv ? { isShiv: true } : {}),
    ...(opts?.scaleArcana ? { scaleArcana: true } : {}),
  };
  const upgStep: EffectStep = { ...baseStep, amount: upgDmg };
  const areaTxt = opts?.all ? ' to ALL enemies' : '';
  const timesTxt = times > 1 ? ` ${times} times` : '';
  const desc = opts?.desc ?? `Deal ${dmg} damage${areaTxt}${timesTxt}.`;
  const upgDesc = opts?.upgDesc ?? `Deal ${upgDmg} damage${areaTxt}${timesTxt}.`;

  return {
    id,
    name,
    type: 'attack',
    rarity,
    archetype,
    cost,
    target,
    description: desc,
    effects: [baseStep, ...(opts?.extra ?? [])],
    vfxStyle: opts?.vfx ?? (opts?.all ? 'cleave' : 'slash'),
    exhaust: opts?.exhaust,
    retain: opts?.retain,
    innate: opts?.innate,
    ethereal: opts?.ethereal,
    upgraded: {
      ...(opts?.upgCost !== undefined ? { cost: opts.upgCost } : {}),
      description: upgDesc,
      effects: [upgStep, ...(opts?.upgExtra ?? opts?.extra ?? [])],
    },
  };
}

export function simpleBlock(
  id: string,
  name: string,
  rarity: Rarity,
  archetype: Archetype,
  cost: number,
  blk: number,
  upgBlk: number,
  opts?: {
    extra?: EffectStep[];
    upgExtra?: EffectStep[];
    desc?: string;
    upgDesc?: string;
    upgCost?: number;
    exhaust?: boolean;
    retain?: boolean;
    innate?: boolean;
    ethereal?: boolean;
  },
): CardDef {
  const desc = opts?.desc ?? `Gain ${blk} Block.`;
  const upgDesc = opts?.upgDesc ?? `Gain ${upgBlk} Block.`;
  return {
    id,
    name,
    type: 'skill',
    rarity,
    archetype,
    cost,
    target: 'self',
    description: desc,
    effects: [{ kind: 'block', amount: blk }, ...(opts?.extra ?? [])],
    exhaust: opts?.exhaust,
    retain: opts?.retain,
    innate: opts?.innate,
    ethereal: opts?.ethereal,
    upgraded: {
      ...(opts?.upgCost !== undefined ? { cost: opts.upgCost } : {}),
      description: upgDesc,
      effects: [{ kind: 'block', amount: upgBlk }, ...(opts?.upgExtra ?? opts?.extra ?? [])],
    },
  };
}
