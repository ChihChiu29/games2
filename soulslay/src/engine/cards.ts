import type { Archetype, CardDef, CardInstance, EffectStep } from './types';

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
  if (card.rarity === 'starter' || card.rarity === 'special') return false;
  if (card.type === 'curse' || card.type === 'status') return false;
  const arch = getClassArchetype(classId);
  return card.archetype === arch || card.archetype === 'colorless';
}

export interface ResolvedCard {
  uid: string;
  defId: string;
  name: string;
  upgrades: number;
  maxUpgrades: number;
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

  return {
    uid: card.uid,
    defId: card.defId,
    name: `${def.name}${suffix}`,
    upgrades: upg,
    maxUpgrades,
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
    unplayable: Boolean(def.unplayable),
    isXCost: Boolean(def.isXCost),
    requireAllAttacks: Boolean(def.requireAllAttacks),
    requireOnlyAttackInHand: Boolean(def.requireOnlyAttackInHand),
    requireEmptyDraw: Boolean(def.requireEmptyDraw),
    artGlyph: def.artGlyph ?? '⚔',
  };
}
