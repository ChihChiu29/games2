import { computeLevelScaledSouls } from './attributes';
import type { Archetype, CardDef, CardInstance, EffectStep, GameState } from './types';

export const CLASS_ARCHETYPE_MAP: Record<string, Archetype> = {
  ironclad: 'vanguard',
  silent: 'shadow',
  defect: 'arcane',
  watcher: 'oath',
  necrobinder: 'blight',
  regent: 'sovereign',
};

export function getClassArchetype(classId: string): Archetype {
  return CLASS_ARCHETYPE_MAP[classId] ?? 'vanguard';
}

export function isCardInClassPool(classId: string, card: CardDef): boolean {
  if (card.excludeFromRewards) return false;
  if (card.rarity === 'starter' || card.rarity === 'special') return false;
  if (card.type === 'curse' || card.type === 'status') return false;
  const arch = getClassArchetype(classId);
  return card.archetype === arch || card.archetype === 'colorless';
}

export const ANCIENT_STAT_BOOST = 6;
export const ANCIENT_UTILITY_BOOST = 3;

export interface ResolvedCard {
  uid: string;
  defId: string;
  name: string;
  upgrades: number;
  maxUpgrades: number;
  ancientEmpowered?: boolean;
  type: CardDef['type'];
  rarity: CardDef['rarity'];
  archetype: CardDef['archetype'];
  cost: number;
  starCost: number;
  target: CardDef['target'];
  description: string;
  effects: EffectStep[];
  exhaust: boolean;
  ethereal: boolean;
  innate: boolean;
  retain: boolean;
  sly: boolean;
  unplayable: boolean;
  isXCost: boolean;
  requireAllAttacks: boolean;
  requireOnlyAttackInHand: boolean;
  requireEmptyDraw: boolean;
  artGlyph: string;
}

export function canUpgradeCard(card: CardInstance, def: CardDef): boolean {
  if (def.type === 'curse' || def.type === 'status') return false;
  const maxUpg = def.maxUpgrades ?? 1;
  return card.upgrades < maxUpg;
}

export function resolveCard(card: CardInstance, def: CardDef): ResolvedCard {
  const maxUpgrades = def.maxUpgrades ?? 1;
  const upg = card.upgrades;

  let cost = def.cost;
  let starCost = def.starCost ?? 0;
  let target = def.target;
  let description = def.description;
  let effects: EffectStep[] = def.effects.map((e) => ({ ...e }));
  let exhaust = Boolean(def.exhaust);
  let ethereal = Boolean(def.ethereal);
  let retain = Boolean(def.retain);
  let innate = Boolean(def.innate);

  if (upg > 0 && def.upgraded) {
    if (def.upgraded.cost !== undefined) cost = def.upgraded.cost;
    if (def.upgraded.starCost !== undefined) starCost = def.upgraded.starCost;
    if (def.upgraded.target !== undefined) target = def.upgraded.target;
    if (def.upgraded.description !== undefined) description = def.upgraded.description;
    if (def.upgraded.effects !== undefined) {
      effects = def.upgraded.effects.map((e) => ({ ...e }));
    }
    if (def.upgraded.exhaust !== undefined) exhaust = def.upgraded.exhaust;
    if (def.upgraded.ethereal !== undefined) ethereal = def.upgraded.ethereal;
    if (def.upgraded.retain !== undefined) retain = def.upgraded.retain;
    if (def.upgraded.innate !== undefined) innate = def.upgraded.innate;
  }

  // Multi-upgrade scaling (e.g. Searing Greatsword +1, +2, +3...)
  if (upg > 0 && (def.perUpgradeDamage || def.perUpgradeBlock)) {
    const extraDmg = (def.perUpgradeDamage ?? 0) * upg;
    const extraBlk = (def.perUpgradeBlock ?? 0) * upg;
    effects = effects.map((step) => {
      if (step.kind === 'damage' && extraDmg > 0) {
        return { ...step, amount: step.amount + extraDmg };
      }
      if (step.kind === 'block' && extraBlk > 0) {
        return { ...step, amount: step.amount + extraBlk };
      }
      return step;
    });

    if (extraDmg > 0) {
      const dmgStep = effects.find((e) => e.kind === 'damage');
      if (dmgStep && dmgStep.kind === 'damage') {
        description = description.replace(/\{dmg\}/g, String(dmgStep.amount));
      }
    }
    if (extraBlk > 0) {
      const blkStep = effects.find((e) => e.kind === 'block');
      if (blkStep && blkStep.kind === 'block') {
        description = description.replace(/\{blk\}/g, String(blkStep.amount));
      }
    }
  } else {
    // Replace {dmg} / {blk} placeholders for level 0 too
    const dmgStep = effects.find((e) => e.kind === 'damage');
    if (dmgStep && dmgStep.kind === 'damage') {
      description = description.replace(/\{dmg\}/g, String(dmgStep.amount));
    }
    const blkStep = effects.find((e) => e.kind === 'block');
    if (blkStep && blkStep.kind === 'block') {
      description = description.replace(/\{blk\}/g, String(blkStep.amount));
    }
  }

  const suffix = upg === 0 ? '' : upg === 1 ? '+' : `+${upg}`;

  if (card.ancientEmpowered) {
    let evokedBoosted = false;
    effects = effects.map((step) => {
      if (step.kind === 'damage') {
        const nextAmt = step.amount + ANCIENT_STAT_BOOST;
        description = description.replace(
          new RegExp(`\\b${step.amount}\\b(?=\\s+(?:(?:arcane|unblockable)\\s+)?damage)`),
          String(nextAmt),
        );
        return { ...step, amount: nextAmt };
      }
      if (step.kind === 'block') {
        const nextAmt = step.amount + ANCIENT_STAT_BOOST;
        description = description.replace(
          new RegExp(`\\b${step.amount}\\b(?=\\s+Block)`),
          String(nextAmt),
        );
        return { ...step, amount: nextAmt };
      }
      if (step.kind === 'osty_attack') {
        const prevBonus = step.bonus ?? 0;
        const nextBonus = prevBonus + ANCIENT_STAT_BOOST;
        description = description.replace(`(+${prevBonus})`, `(+${nextBonus})`);
        return { ...step, bonus: nextBonus };
      }
      if (step.kind === 'summon_osty') {
        const nextAmt = step.amount + ANCIENT_STAT_BOOST;
        description = description.replace(`+${step.amount}`, `+${nextAmt}`);
        return { ...step, amount: nextAmt };
      }
      if (step.kind === 'gain_stars') {
        const nextAmt = step.amount + ANCIENT_UTILITY_BOOST;
        description = description.replace(
          new RegExp(`\\b${step.amount}\\b(?=\\s+Stars?)`),
          String(nextAmt),
        );
        return { ...step, amount: nextAmt };
      }
      if (step.kind === 'channel_orb') {
        const prevCount = step.count ?? 1;
        const nextCount = prevCount + 1;
        description = description.replace(
          new RegExp(`\\b${prevCount}\\b(?=\\s+(?:Lightning|Frost|Dark|Plasma))`),
          String(nextCount),
        );
        return { ...step, count: nextCount };
      }
      return step;
    });

    if (effects.some((s) => s.kind === 'evoke_orb') && !evokedBoosted) {
      evokedBoosted = true;
      effects = [{ kind: 'evoke_orb', count: 1, keep: true }, ...effects];
      description = description.replace(/\btwice\b/, '3 times');
    }
  }

  return {
    uid: card.uid,
    defId: card.defId,
    name: `${def.name}${suffix}`,
    upgrades: upg,
    maxUpgrades,
    ...(card.ancientEmpowered ? { ancientEmpowered: true } : {}),
    type: def.type,
    rarity: def.rarity,
    archetype: def.archetype,
    cost,
    starCost,
    target,
    description,
    effects,
    exhaust,
    ethereal,
    innate,
    retain,
    sly: Boolean(def.sly),
    unplayable: Boolean(def.unplayable),
    isXCost: Boolean(def.isXCost),
    requireAllAttacks: Boolean(def.requireAllAttacks),
    requireOnlyAttackInHand: Boolean(def.requireOnlyAttackInHand),
    requireEmptyDraw: Boolean(def.requireEmptyDraw),
    artGlyph: def.artGlyph ?? '⚔',
  };
}

/**
 * Finds the level-scaled Soul reward metadata for a card's resolved effect steps
 * (handles direct `gain_souls`, Fatal `damage_on_kill.onKill`, and `wish_choice`).
 */
export function getCardScaledSoulReward(
  effects: EffectStep[],
  state?: Pick<GameState, 'level' | 'attributes'> | null,
): { base: number; scaled: number; levelScale: number } | null {
  for (const step of effects) {
    if (step.kind === 'gain_souls' && step.levelScale) {
      const scaled = state
        ? computeLevelScaledSouls(state, step.levelScale, step.amount)
        : step.amount;
      return { base: step.amount, scaled, levelScale: step.levelScale };
    }
    if (step.kind === 'damage_on_kill' && step.onKill) {
      for (const sub of step.onKill) {
        if (sub.kind === 'gain_souls' && sub.levelScale) {
          const scaled = state
            ? computeLevelScaledSouls(state, sub.levelScale, sub.amount)
            : sub.amount;
          return { base: sub.amount, scaled, levelScale: sub.levelScale };
        }
      }
    }
    if (step.kind === 'wish_choice') {
      const base = step.upgraded ? 215 : 160;
      const levelScale = step.upgraded ? 4.0 : 3.0;
      const scaled = state ? computeLevelScaledSouls(state, levelScale, base) : base;
      return { base, scaled, levelScale };
    }
  }
  return null;
}

/**
 * Replaces the base Soul number in a card's description with the player's
 * current level-scaled Soul amount (e.g., "55 Souls (1× Lv)" -> "385 Souls (1× Lv)").
 */
export function formatCardSoulsDescription(
  description: string,
  effects: EffectStep[],
  state?: Pick<GameState, 'level' | 'attributes'> | null,
): string {
  if (!state) return description;
  const info = getCardScaledSoulReward(effects, state);
  if (!info || info.scaled === info.base) return description;
  return description.replace(new RegExp(`\\b${info.base}\\s+Souls\\b`), `${info.scaled} Souls`);
}
