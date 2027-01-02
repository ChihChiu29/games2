import { CARDS } from '../data/cards';
import {
  computeArcanaBonus,
  computeBaseEnergy,
  computeCardBlockBonus,
  computeExtraDrawChance,
  computeInnateStrength,
  computeLevelScaledSouls,
  computeMinionCardDropChance,
  computeMinionRelicDropChance,
  computeSoulsMultiplier,
  computeStartingBlock,
  computeStatusDamageReduction,
} from './attributes';
import { canUpgradeCard, formatCardSoulsDescription, getClassArchetype, isCardInClassPool, resolveCard } from './cards';
import { GATE_BOSS_UNLOCK_LABELS } from './mapGen';
import {
  getBeatingRemnantCap,
  getCalipersMaxBlockLoss,
  getCardRewardChoiceCount,
  getChemicalXBonus,
  getEliteRelicDropCount,
  getEternalFeatherHeal,
  getEquippedRelics,
  getGoldPlatedCablesExtraTriggers,
  getMagicFlowerHealPercent,
  getOddMushroomVulnerablePercent,
  getPaperKraneWeakPercent,
  getPaperPhrogVulnerablePercent,
  getPenNibDamagePercent,
  getRelicLevel,
  getRelicValue,
  getStrangeSpoonDiscardChancePercent,
  getStrikeDummyBonus,
  getTheBootMinDamage,
  getVelvetChokerCardLimit,
  isStrikeCardName,
} from './relics';
import type { ContentRegistry } from './registry';
import { SeededRng } from './rng';
import type {
  AttackVfxStyle,
  CardDef,
  CardInstance,
  CardType,
  CombatState,
  EffectStep,
  EnemyInstance,
  GameState,
  MapNode,
  OrbInstance,
  OrbType,
  RelicDef,
  RelicHook,
  RelicInstance,
  RewardRelicDrop,
  RewardState,
  StatusId,
  StatusMap,
  TargetType,
  VfxEvent,
} from './types';

function nextUid(state: GameState, prefix: string): string {
  state.uidCounter += 1;
  return `${prefix}_${state.uidCounter}`;
}

function pushVfx(state: GameState, combat: CombatState, ev: Omit<VfxEvent, 'id'>): void {
  state.vfxCounter += 1;
  combat.vfxQueue.push({ id: state.vfxCounter, ...ev });
  if (combat.vfxQueue.length > 64) {
    combat.vfxQueue.shift();
  }
}

const DEBUFF_STATUSES = new Set<StatusId>([
  'weak',
  'vulnerable',
  'frail',
  'poison',
  'bleed',
  'doom',
  'mark',
  'strength_down',
  'dexterity_down',
  'bias',
  'wraith_form',
  'no_draw',
  'fasting',
  'choked',
  'talk_to_the_hand',
  'corpse_explosion',
  'confused',
]);

const STAT_DEBUFFABLE = new Set<StatusId>(['strength', 'dexterity', 'focus_orb']);

function cleansePlayerDebuffs(combat: CombatState): StatusId[] {
  const cleansed: StatusId[] = [];
  for (const status of DEBUFF_STATUSES) {
    if ((combat.playerStatuses[status] ?? 0) > 0) {
      delete combat.playerStatuses[status];
      cleansed.push(status);
    }
  }
  for (const stat of STAT_DEBUFFABLE) {
    if ((combat.playerStatuses[stat] ?? 0) < 0) {
      delete combat.playerStatuses[stat];
      cleansed.push(stat);
    }
  }
  if (cleansed.includes('vulnerable')) {
    combat.playerVulnerableJustApplied = false;
  }
  return cleansed;
}

function addStatus(
  map: StatusMap,
  status: StatusId,
  amount: number,
  bypassArtifact = false,
): boolean {
  if (amount === 0) return false;
  const isDebuff =
    (amount > 0 && DEBUFF_STATUSES.has(status)) ||
    (amount < 0 && STAT_DEBUFFABLE.has(status));
  if (!bypassArtifact && isDebuff && (map.artifact ?? 0) > 0) {
    map.artifact = (map.artifact ?? 1) - 1;
    if (map.artifact <= 0) delete map.artifact;
    return false;
  }
  const next = (map[status] ?? 0) + amount;
  if (next === 0 || (next < 0 && !STAT_DEBUFFABLE.has(status))) {
    delete map[status];
  } else if (status === 'colossus' || status === 'unmovable' || status === 'double_damage') {
    map[status] = 1;
  } else {
    map[status] = next;
  }
  return true;
}

interface ApplyPlayerStatusResult {
  applied: boolean;
  blockedBy: 'ginger' | 'turnip' | 'artifact' | null;
}

function applyPlayerStatus(
  state: GameState,
  combat: CombatState,
  status: StatusId,
  amount: number,
  bypassArtifact = false,
): ApplyPlayerStatusResult {
  if (amount === 0) return { applied: false, blockedBy: null };
  if (status === 'weak' && amount > 0) {
    const ginger = getEquippedRelics(state).find((r) => r.defId === 'ginger');
    if (ginger) {
      pushVfx(state, combat, { kind: 'relic_proc', relicId: ginger.defId });
      return { applied: false, blockedBy: 'ginger' };
    }
  }
  if (status === 'frail' && amount > 0) {
    const turnip = getEquippedRelics(state).find((r) => r.defId === 'turnip');
    if (turnip) {
      pushVfx(state, combat, { kind: 'relic_proc', relicId: turnip.defId });
      return { applied: false, blockedBy: 'turnip' };
    }
  }
  const applied = addStatus(combat.playerStatuses, status, amount, bypassArtifact);
  return {
    applied,
    blockedBy: applied ? null : 'artifact',
  };
}

function applyEnemyStatus(
  state: GameState,
  combat: CombatState,
  enemy: EnemyInstance,
  status: StatusId,
  amount: number,
  registry: ContentRegistry,
  rng: SeededRng,
): boolean {
  const applied = addStatus(enemy.statuses, status, amount);
  if (applied && status === 'vulnerable' && amount > 0) {
    const vicious = combat.playerStatuses.vicious ?? 0;
    if (vicious > 0) {
      const drawn = drawCards(state, combat, registry, rng, vicious);
      if (drawn.length > 0) {
        combat.log.push(`Vicious drew ${drawn.length} card(s)!`);
      }
    }
    if (enemy.hp > 0) {
      const belt = getEquippedRelics(state).find((r) => r.defId === 'champion_belt');
      const beltDef = belt ? registry.relics[belt.defId] : undefined;
      if (belt && beltDef) {
        const weakAmt = getRelicValue(beltDef, belt.copies);
        if (weakAmt > 0) {
          const weakApplied = applyEnemyStatus(state, combat, enemy, 'weak', weakAmt, registry, rng);
          if (weakApplied) {
            pushVfx(state, combat, { kind: 'relic_proc', relicId: beltDef.id });
            pushVfx(state, combat, {
              kind: 'status_applied',
              targetId: enemy.uid,
              status: 'weak',
              value: weakAmt,
            });
            combat.log.push(`${beltDef.name}: Applied ${weakAmt} Weak to ${enemy.name}.`);
          } else {
            combat.log.push(`${beltDef.name}: ${enemy.name}'s Artifact negated Weak!`);
          }
        }
      }
    }
  }
  return applied;
}

function isColorlessOrForgedCard(def: CardDef | undefined): boolean {
  if (!def) return false;
  if (def.type === 'curse' || def.type === 'status') return false;
  return def.archetype === 'colorless' || def.rarity === 'special' || def.id === 'sovereign_blade';
}

function onCombatCardCreated(
  state: GameState,
  combat: CombatState,
  cardDefId: string,
  registry: ContentRegistry,
  rng: SeededRng,
): void {
  if (combat.result !== 'ongoing' || state.hp <= 0) return;
  if (!isColorlessOrForgedCard(registry.cards[cardDefId])) return;
  triggerRelics(state, combat, registry, rng, 'onCombatCardCreated');
}

function gainPlayerBlock(
  state: GameState,
  combat: CombatState,
  amount: number,
  registry: ContentRegistry,
  rng: SeededRng,
  source: 'card' | 'other' = 'other',
): void {
  if (amount <= 0) return;
  let finalAmount = amount;
  if (
    source === 'card' &&
    (combat.playerStatuses.unmovable ?? 0) > 0 &&
    !combat.firstCardBlockUsedThisTurn
  ) {
    finalAmount = amount * 2;
    combat.firstCardBlockUsedThisTurn = true;
  }
  combat.block += finalAmount;
  pushVfx(state, combat, { kind: 'block', value: finalAmount });
  const jugg = combat.playerStatuses.juggernaut ?? 0;
  if (jugg > 0) {
    const living = combat.enemies.filter((e) => e.hp > 0);
    if (living.length > 0) {
      applyDamageToEnemy(state, combat, rng.pick(living), jugg, false, registry, rng);
      checkCombatEnd(state, combat, registry, rng);
    }
  }
}

function onCardExhausted(
  state: GameState,
  combat: CombatState,
  card: CardInstance,
  registry: ContentRegistry,
  rng: SeededRng,
): void {
  combat.exhaustPile.push(card);
  combat.exhaustedCountThisCombat = (combat.exhaustedCountThisCombat ?? 0) + 1;
  // Necronomicurse: if Exhausted during combat, immediately returns a copy to hand!
  if (card.defId === 'necronomicurse' && combat.result === 'ongoing' && state.hp > 0) {
    const copy: CardInstance = {
      uid: nextUid(state, 'tmpcard'),
      defId: 'necronomicurse',
      upgrades: 0,
    };
    if (combat.hand.length < 10) {
      combat.hand.push(copy);
      combat.log.push('Ashbound Curse returned a copy to your hand!');
    } else {
      combat.discardPile.push(copy);
      combat.log.push('Ashbound Curse returned a copy to your discard pile (hand full)!');
    }
  }
  const fnp = combat.playerStatuses.feel_no_pain ?? 0;
  if (fnp > 0) {
    gainPlayerBlock(state, combat, fnp, registry, rng);
  }
  const de = combat.playerStatuses.dark_embrace ?? 0;
  if (de > 0) {
    drawCards(state, combat, registry, rng, de);
  }
  // Ironclad Sentinel: if Exhausted, gain 2 (3) Energy!
  if (card.defId === 'ic_sentinel') {
    const gain = card.upgrades > 0 ? 3 : 2;
    combat.energy += gain;
    combat.log.push(`Sentinel exhausted: +${gain} Energy!`);
  }
  if (combat.result === 'ongoing') {
    triggerRelics(state, combat, registry, rng, 'onCardExhausted');
  }
}

/** Places a played exhausting card into discardPile when Strange Spoon triggers; otherwise exhausts it. */
function disposePlayedExhaustCard(
  state: GameState,
  combat: CombatState,
  card: CardInstance,
  registry: ContentRegistry,
  rng: SeededRng,
): void {
  const spoon = getEquippedRelics(state).find((r) => r.defId === 'strange_spoon');
  if (spoon) {
    const def = registry.relics[spoon.defId];
    const chancePct = def ? getRelicValue(def, spoon.copies) : getStrangeSpoonDiscardChancePercent(spoon.copies);
    if (rng.chance(chancePct / 100)) {
      combat.discardPile.push(card);
      pushVfx(state, combat, { kind: 'relic_proc', relicId: spoon.defId });
      const cardName = registry.cards[card.defId]?.name ?? card.defId;
      combat.log.push(`${def?.name ?? 'Warped Ladle'}: ${cardName} was discarded instead of Exhausted.`);
      return;
    }
  }
  onCardExhausted(state, combat, card, registry, rng);
}

function evokeOrb(
  state: GameState,
  combat: CombatState,
  registry: ContentRegistry,
  rng: SeededRng,
  keep = false,
): OrbInstance | null {
  if (combat.orbs.length === 0) return null;
  const orb: OrbInstance = keep ? combat.orbs[0] : combat.orbs.shift()!;
  const focus = combat.playerStatuses.focus_orb ?? 0;
  const living = combat.enemies.filter((e) => e.hp > 0);
  if (orb.type === 'lightning') {
    const dmg = Math.max(0, 8 + focus);
    if (living.length > 0 && dmg > 0) {
      if ((combat.playerStatuses.electro ?? 0) > 0) {
        for (const e of living) {
          applyDamageToEnemy(state, combat, e, dmg, false, registry, rng, 'oath');
        }
      } else {
        applyDamageToEnemy(state, combat, rng.pick(living), dmg, false, registry, rng, 'oath');
      }
    }
  } else if (orb.type === 'frost') {
    gainPlayerBlock(state, combat, Math.max(0, 5 + focus), registry, rng);
  } else if (orb.type === 'dark') {
    if (living.length > 0 && orb.value > 0) {
      const lowest = [...living].sort((a, b) => a.hp - b.hp)[0];
      applyDamageToEnemy(state, combat, lowest, orb.value, false, registry, rng, 'doom');
    }
  } else if (orb.type === 'plasma') {
    combat.energy += 2;
  }
  return orb;
}

function channelOrb(
  state: GameState,
  combat: CombatState,
  orbType: OrbType,
  registry: ContentRegistry,
  rng: SeededRng,
  overrideValue?: number,
): void {
  if (combat.orbSlots <= 0) {
    return;
  }
  if (combat.orbs.length >= combat.orbSlots) {
    evokeOrb(state, combat, registry, rng, false);
  }
  combat.orbs.push({
    type: orbType,
    value: overrideValue !== undefined ? overrideValue : orbType === 'dark' ? 6 : 0,
  });
  if (orbType === 'frost') combat.frostChanneledThisCombat += 1;
  if (orbType === 'lightning') combat.lightningChanneledThisCombat += 1;
}

export function previewCardDamage(
  state: GameState,
  combat: CombatState,
  baseDamage: number,
  target: EnemyInstance | null,
  scaleArcana?: boolean,
  isShiv?: boolean,
  strengthMult = 1,
  includeVigor = true,
  includePenNib = includeVigor,
  isStrike = false,
  isAttack = includeVigor,
): number {
  let dmg = baseDamage;
  dmg += (combat.playerStatuses.strength ?? 0) * strengthMult;
  if (includeVigor) {
    dmg += combat.playerStatuses.vigor ?? 0;
  }
  if (isShiv) {
    dmg += combat.playerStatuses.accuracy ?? 0;
  }
  if (isStrike) {
    const strikeDummy = getEquippedRelics(state).find((r) => r.defId === 'strike_dummy');
    if (strikeDummy) {
      dmg += getStrikeDummyBonus(strikeDummy.copies);
    }
  }
  if (scaleArcana) {
    dmg += computeArcanaBonus(state.attributes);
  }
  if (combat.stance === 'divinity') {
    dmg = Math.floor(dmg * 3);
  } else if (combat.stance === 'wrath') {
    dmg = Math.floor(dmg * 2);
  }
  if (isAttack && (combat.playerStatuses.double_damage ?? 0) > 0) {
    dmg = Math.floor(dmg * 2);
  }
  if (includePenNib) {
    const penNib = getEquippedRelics(state).find((r) => r.defId === 'pen_nib');
    if (penNib && (penNib.counter ?? 0) === 9) {
      const pct = getPenNibDamagePercent(penNib.copies);
      dmg = Math.floor((dmg * pct) / 100);
    }
  }
  if ((combat.playerStatuses.weak ?? 0) > 0) {
    dmg = Math.floor(dmg * 0.75);
  }
  if (target && (target.statuses.vulnerable ?? 0) > 0) {
    const phrog = getEquippedRelics(state).find((r) => r.defId === 'paper_phrog');
    if (phrog) {
      const multPct = 100 + getPaperPhrogVulnerablePercent(phrog.copies);
      dmg = Math.floor((dmg * multPct) / 100);
    } else {
      dmg = Math.floor(dmg * 1.5);
    }
  }
  return Math.max(0, dmg);
}

function hasMedkitEquipped(state?: GameState): boolean {
  return Boolean(state && getEquippedRelics(state).some((r) => r.defId === 'medkit'));
}

function isMedkitPlayableStatus(
  state: GameState | undefined,
  def: import('./types').CardDef,
  resolved: ReturnType<typeof resolveCard>,
): boolean {
  return def.type === 'status' && resolved.unplayable && hasMedkitEquipped(state);
}

function hasBlueCandleEquipped(state?: GameState): boolean {
  return Boolean(state && getEquippedRelics(state).some((r) => r.defId === 'blue_candle'));
}

function isBlueCandlePlayableCurse(
  state: GameState | undefined,
  def: import('./types').CardDef,
  resolved: ReturnType<typeof resolveCard>,
): boolean {
  return def.type === 'curse' && resolved.unplayable && hasBlueCandleEquipped(state);
}

export function getEquippedChemicalXBonus(state?: GameState, registry?: ContentRegistry): number {
  if (!state) return 0;
  const chem = getEquippedRelics(state).find((r) => r.defId === 'chemical_x');
  if (!chem) return 0;
  const def = registry?.relics[chem.defId];
  return def ? getRelicValue(def, chem.copies) : getChemicalXBonus(chem.copies);
}

function getVelvetChokerLimitInCombat(
  state?: GameState,
  registry?: ContentRegistry,
): number | null {
  if (!state) return null;
  const choker = getEquippedRelics(state).find((r) => r.defId === 'velvet_choker');
  if (!choker) return null;
  const def = registry?.relics?.[choker.defId];
  return def ? getRelicValue(def, choker.copies) : getVelvetChokerCardLimit(choker.copies);
}

function isVelvetChokerCardLimitReached(
  combat: CombatState,
  state?: GameState,
  registry?: ContentRegistry,
): boolean {
  const limit = getVelvetChokerLimitInCombat(state, registry);
  return limit !== null && combat.cardsPlayedThisTurn >= limit;
}

export function getEffectiveCardCost(
  combat: CombatState,
  card: CardInstance,
  def: import('./types').CardDef,
  state?: GameState,
): number {
  const r = resolveCard(card, def);
  if (r.isXCost) return 0;
  if (isMedkitPlayableStatus(state, def, r)) return 0;
  if (isBlueCandlePlayableCurse(state, def, r)) return 0;
  if ((combat.playerStatuses.corruption ?? 0) > 0 && r.type === 'skill') {
    return 0;
  }
  if (card.turnCostOverride !== undefined) {
    return Math.max(0, card.turnCostOverride);
  }
  if (card.freeUntilPlayed) {
    return 0;
  }
  let cost = (card.combatCostOverride ?? r.cost) + (card.combatCostDelta ?? 0);
  if (card.defId === 'ic_blood_for_blood') {
    cost -= combat.hpLostCountThisCombat ?? 0;
  } else if (card.defId === 'si_eviscerate') {
    cost -= combat.discardedThisTurn ?? 0;
  }
  if (def.costReductionPerSkillThisTurn) {
    cost -= combat.skillsPlayedThisTurn ?? 0;
  }
  if (def.costReductionPerExhaust) {
    cost -= combat.exhaustedCountThisCombat ?? 0;
  }
  if (def.costIncreasePerHpLoss) {
    cost += combat.hpLostCountThisCombat ?? 0;
  }
  return Math.max(0, cost);
}

export function isCardPlayableInCombat(
  combat: CombatState,
  card: CardInstance,
  registry: ContentRegistry,
  state?: GameState,
): boolean {
  if (combat.pendingChoice || combat.forceEndTurn) return false;
  if (isVelvetChokerCardLimitReached(combat, state, registry)) return false;
  const def = registry.cards[card.defId];
  if (!def) return false;
  const r = resolveCard(card, def);
  const medkitPlayable = isMedkitPlayableStatus(state, def, r);
  const blueCandlePlayable = isBlueCandlePlayableCurse(state, def, r);
  if (r.unplayable && !medkitPlayable && !blueCandlePlayable) return false;
  if (!r.isXCost && getEffectiveCardCost(combat, card, def, state) > combat.energy) return false;
  if (r.starCost > 0 && r.starCost > combat.stars) return false;
  if (r.requireAllAttacks) {
    const allAtk = combat.hand.every((c) => registry.cards[c.defId]?.type === 'attack');
    if (!allAtk) return false;
  }
  if (r.requireOnlyAttackInHand) {
    const otherAttacks = combat.hand.some(
      (c) => c.uid !== card.uid && registry.cards[c.defId]?.type === 'attack',
    );
    if (otherAttacks) return false;
  }
  if (r.requireEmptyDraw && combat.drawPile.length > 0) {
    return false;
  }
  return true;
}

function computeBaseCardBlock(state: GameState, combat: CombatState, baseBlock: number): number {
  let blk = baseBlock + computeCardBlockBonus(state.attributes) + (combat.playerStatuses.dexterity ?? 0);
  if ((combat.playerStatuses.frail ?? 0) > 0) {
    blk = Math.floor(blk * 0.75);
  }
  return Math.max(0, blk);
}

export function previewCardBlock(
  state: GameState,
  combat: CombatState,
  baseBlock: number,
  includeUnmovable = true,
): number {
  let blk = computeBaseCardBlock(state, combat, baseBlock);
  if (
    includeUnmovable &&
    blk > 0 &&
    (combat.playerStatuses.unmovable ?? 0) > 0 &&
    !combat.firstCardBlockUsedThisTurn
  ) {
    blk *= 2;
  }
  return blk;
}

function applyEnemyWeakDamageReduction(dmg: number, state?: GameState): number {
  const krane = state
    ? getEquippedRelics(state).find((r) => r.defId === 'paper_krane')
    : undefined;
  if (krane) {
    const multPct = Math.max(0, 100 - getPaperKraneWeakPercent(krane.copies));
    return Math.floor((dmg * multPct) / 100);
  }
  return Math.floor(dmg * 0.75);
}

function applyPlayerVulnerableDamageIncrease(
  dmg: number,
  state?: GameState,
  registry?: ContentRegistry,
): number {
  const mushroom = state
    ? getEquippedRelics(state).find((r) => r.defId === 'odd_mushroom')
    : undefined;
  if (mushroom) {
    const resolvedRegistry = registry ?? ((state as any)?.registry as ContentRegistry | undefined);
    const def = resolvedRegistry?.relics?.['odd_mushroom'];
    const extraPct = def
      ? getRelicValue(def, mushroom.copies)
      : getOddMushroomVulnerablePercent(mushroom.copies);
    return Math.floor((dmg * (100 + extraPct)) / 100);
  }
  return Math.floor(dmg * 1.5);
}

/**
 * Canonical enemy incoming attack damage calculation (single source of truth
 * for both UI intent previews and actual Enemy Turn attack execution).
 * See docs/gen_effect_order.md Section 3.
 */
export function previewEnemyIntentDamage(
  combat: CombatState,
  enemy: EnemyInstance,
  state?: GameState,
): { base: number; effective: number; hits: number } | null {
  const intent = enemy.currentIntent;
  if (!intent.damage) return null;
  const base = intent.damage;
  const hits = intent.hits ?? 1;
  let dmg = Math.max(0, base + (enemy.statuses.strength ?? 0));
  if ((enemy.statuses.weak ?? 0) > 0) {
    dmg = applyEnemyWeakDamageReduction(dmg, state);
  }
  if (combat.stance === 'wrath') {
    dmg = Math.floor(dmg * 2);
  }
  if ((combat.playerStatuses.vulnerable ?? 0) > 0) {
    dmg = applyPlayerVulnerableDamageIncrease(dmg, state);
  }
  if ((combat.playerStatuses.colossus ?? 0) > 0 && (enemy.statuses.vulnerable ?? 0) > 0) {
    dmg = Math.floor(dmg * 0.5);
  }
  if ((combat.playerStatuses.intangible ?? 0) > 0 && dmg > 1) {
    dmg = 1;
  }
  return { base, effective: Math.max(0, dmg), hits };
}

export interface LiveCardMetrics {
  description: string;
  baseDamage?: number;
  liveDamage?: number;
  baseBlock?: number;
  liveBlock?: number;
  baseHeal?: number;
  liveHeal?: number;
  liveCost?: number;
  isLethal?: boolean;
}

/**
 * Computes live effective damage/block/heal numbers AND whether this card will slay `target`.
 */
export function computeLiveCardMetrics(
  state: GameState,
  combat: CombatState,
  card: CardInstance,
  def: import('./types').CardDef,
  target: EnemyInstance | null,
  registry?: ContentRegistry,
): LiveCardMetrics {
  const r = resolveCard(card, def);
  const includeVigor = r.type === 'attack';
  const isStrike = isStrikeCardName(r.name);
  let desc = r.description;
  let baseDamage: number | undefined;
  let liveDamage: number | undefined;
  let baseBlock: number | undefined;
  let liveBlock: number | undefined;
  let baseHeal: number | undefined;
  let liveHeal: number | undefined;
  const liveCost = r.isXCost ? undefined : getEffectiveCardCost(combat, card, def, state);
  const chemXBonus = r.isXCost ? getEquippedChemicalXBonus(state) : 0;
  const xPreviewValue = r.isXCost ? combat.energy + chemXBonus : 0;
  let xPreviewAnnotated = false;
  const projectedHits: Array<{ amount: number; ignoreBlock: boolean; isAttack: boolean }> = [];
  const pushProjectedHits = (
    amount: number,
    count = 1,
    ignoreBlock = false,
    isAttack = r.type === 'attack',
  ) => {
    const clamped = Math.max(0, amount);
    for (let i = 0; i < count; i++) {
      projectedHits.push({ amount: clamped, ignoreBlock, isAttack });
    }
  };
  let isJudgmentLethal = false;
  let pendingMarkOnTarget = 0;
  let unmovableConsumedInPreview = false;

  for (const step of r.effects) {
    if (step.kind === 'damage') {
      const scaledAmt = Math.max(0, step.amount + (card.combatDamageDelta ?? 0));
      const live = previewCardDamage(
        state,
        combat,
        scaledAmt,
        target,
        step.scaleArcana,
        step.isShiv,
        step.strengthMult ?? 1,
        includeVigor,
        includeVigor,
        isStrike,
        includeVigor,
      );
      if (baseDamage === undefined) {
        baseDamage = step.amount;
        liveDamage = live;
        if (live !== step.amount) {
          desc = desc.replace(
            new RegExp(`\\b${step.amount}\\b(?=\\s+(?:(?:arcane|unblockable)\\s+)?damage)`),
            `${live}`,
          );
        }
      }
      const mult = step.xTimes ? xPreviewValue : (step.times ?? 1);
      if (step.xTimes) {
        desc = `${desc} (${live}×${mult})`;
        xPreviewAnnotated = true;
      }
      pushProjectedHits(live, mult, Boolean(step.ignoreBlock));
    } else if (step.kind === 'damage_per_enemy') {
      const livingCount = combat.enemies.filter((e) => e.hp > 0).length;
      const perHit = previewCardDamage(state, combat, step.amount, target, false, false, 1, includeVigor, includeVigor, isStrike, includeVigor);
      if (baseDamage === undefined) {
        baseDamage = step.amount;
        liveDamage = perHit;
        if (perHit !== step.amount) {
          desc = desc.replace(new RegExp(`\\b${step.amount}\\b(?=\\s+damage)`), `${perHit}`);
        }
      }
      pushProjectedHits(perHit, livingCount);
      if (livingCount > 0) desc = `${desc} (${perHit}×${livingCount})`;
    } else if (step.kind === 'damage_per_strike') {
      const allCards = [...combat.hand, ...combat.drawPile, ...combat.discardPile];
      const strikeCount = allCards.filter((c) => c.defId.toLowerCase().includes('strike')).length;
      const raw = step.base + strikeCount * step.perStrike;
      const live = previewCardDamage(state, combat, raw, target, false, false, 1, includeVigor, includeVigor, isStrike, includeVigor);
      baseDamage = step.base;
      liveDamage = live;
      pushProjectedHits(live);
      desc = `${desc} (${live} dmg)`;
    } else if (step.kind === 'damage_per_frost_channeled') {
      const raw = combat.frostChanneledThisCombat * step.multiplier;
      const live = raw > 0 ? previewCardDamage(state, combat, raw, target, false, false, 1, includeVigor, includeVigor, isStrike, includeVigor) : 0;
      pushProjectedHits(live);
      desc = `${desc} (${live} dmg)`;
    } else if (step.kind === 'damage_per_lightning_channeled') {
      const hits = combat.lightningChanneledThisCombat;
      const perHit = previewCardDamage(state, combat, step.perHit, target, false, false, 1, includeVigor, includeVigor, isStrike, includeVigor);
      pushProjectedHits(perHit, hits);
      desc = `${desc} (${perHit}×${hits})`;
    } else if (step.kind === 'damage_equal_block') {
      const live = previewCardDamage(state, combat, combat.block, target, false, false, 1, includeVigor, includeVigor, isStrike, includeVigor);
      baseDamage = combat.block;
      liveDamage = live;
      pushProjectedHits(live);
      desc = `${desc} (${live} dmg)`;
    } else if (step.kind === 'damage_claw') {
      const base = step.base + combat.clawBonus;
      const live = previewCardDamage(state, combat, base, target, false, false, 1, includeVigor, includeVigor, isStrike, includeVigor);
      baseDamage = step.base;
      liveDamage = live;
      pushProjectedHits(live);
      if (live !== step.base) {
        desc = desc.replace(new RegExp(`\\b${step.base}\\b(?=\\s+damage)`), `${live}`);
      }
    } else if (step.kind === 'damage_sovereign_blade') {
      const base = step.base + (combat.playerStatuses.forge ?? 0);
      const live = previewCardDamage(state, combat, base, target, true, false, 1, includeVigor, includeVigor, isStrike, includeVigor);
      baseDamage = step.base;
      liveDamage = live;
      pushProjectedHits(live);
      desc = `Retain. Deal ${live} damage.`;
    } else if (step.kind === 'damage_per_orb') {
      const perHit = previewCardDamage(state, combat, step.amount, target, false, false, 1, includeVigor, includeVigor, isStrike, includeVigor);
      const total = perHit * combat.orbs.length;
      pushProjectedHits(perHit, combat.orbs.length);
      if (combat.orbs.length > 0) desc = `${desc} (${total} total)`;
    } else if (step.kind === 'damage_per_attack_played') {
      const hits = combat.attacksPlayedThisTurn;
      const perHit = previewCardDamage(state, combat, step.amount, target, false, false, 1, includeVigor, includeVigor, isStrike, includeVigor);
      pushProjectedHits(perHit, hits);
      desc = `${desc} (${perHit}×${hits})`;
    } else if (step.kind === 'damage_per_skill_in_hand') {
      const cardDefs = registry?.cards ?? CARDS;
      const skillCount = combat.hand.filter((c) => {
        if (c.uid === card.uid) return false;
        const d = cardDefs[c.defId];
        return d ? resolveCard(c, d).type === 'skill' : false;
      }).length;
      const scaledAmt = Math.max(0, step.amount + (card.combatDamageDelta ?? 0));
      const perHit = previewCardDamage(
        state,
        combat,
        scaledAmt,
        target,
        false,
        false,
        1,
        includeVigor,
        includeVigor,
        isStrike,
        includeVigor,
      );
      if (baseDamage === undefined) {
        baseDamage = step.amount;
        liveDamage = perHit;
        if (perHit !== step.amount) {
          desc = desc.replace(new RegExp(`\\b${step.amount}\\b(?=\\s+damage)`), `${perHit}`);
        }
      }
      pushProjectedHits(perHit, skillCount);
      desc = `${desc} (${perHit}×${skillCount})`;
    } else if (step.kind === 'osty_attack') {
      const raw = combat.ostyHp + (step.bonus ?? 0);
      const live = raw > 0 ? previewCardDamage(state, combat, raw, target, false, false, 1, includeVigor, includeVigor, isStrike, includeVigor) : 0;
      pushProjectedHits(live);
      desc = `${desc} (${live} dmg)`;
    } else if (step.kind === 'damage_brilliance') {
      const raw = step.base + combat.mantraGainedThisCombat;
      const live = previewCardDamage(state, combat, raw, target, false, false, 1, includeVigor, includeVigor, isStrike, includeVigor);
      if (baseDamage === undefined) {
        baseDamage = step.base;
        liveDamage = live;
      }
      pushProjectedHits(live);
      desc = `${desc} (${live} dmg)`;
    } else if (step.kind === 'damage_on_kill') {
      const live = previewCardDamage(state, combat, step.amount, target, step.scaleArcana, false, 1, includeVigor, includeVigor, isStrike, includeVigor);
      if (baseDamage === undefined) {
        baseDamage = step.amount;
        liveDamage = live;
      }
      pushProjectedHits(live);
      if (live !== step.amount) {
        desc = desc.replace(new RegExp(`\\b${step.amount}\\b(?=\\s+damage)`), `${live}`);
      }
    } else if (step.kind === 'damage_gain_unblocked_block') {
      const live = previewCardDamage(state, combat, step.amount, target, false, false, 1, includeVigor, includeVigor, isStrike, includeVigor);
      if (baseDamage === undefined) {
        baseDamage = step.amount;
        liveDamage = live;
        if (live !== step.amount) {
          desc = desc.replace(new RegExp(`\\b${step.amount}\\b(?=\\s+damage)`), `${live}`);
        }
      }
      pushProjectedHits(live);
    } else if (step.kind === 'damage_if_status') {
      const live = previewCardDamage(state, combat, step.amount, target, false, false, 1, includeVigor, includeVigor, isStrike, includeVigor);
      if (live !== step.amount) {
        desc = desc.replace(new RegExp(`\\b${step.amount}\\b(?=\\s+damage)`), `${live}`);
      }
      if (target && (target.statuses[step.status] ?? 0) > 0) {
        pushProjectedHits(live);
      }
    } else if (step.kind === 'damage_plus_per_status') {
      const stacks = target ? Math.max(0, target.statuses[step.status] ?? 0) : 0;
      const raw = Math.max(0, step.base + stacks * step.perStack + (card.combatDamageDelta ?? 0));
      const live = previewCardDamage(state, combat, raw, target, false, false, 1, includeVigor, includeVigor, isStrike, includeVigor);
      if (baseDamage === undefined) {
        baseDamage = step.base;
        liveDamage = live;
      }
      pushProjectedHits(live);
      if (target) {
        desc = `${desc} (${live} dmg)`;
      } else if (live !== step.base) {
        desc = desc.replace(new RegExp(`\\b${step.base}\\b(?=\\s+damage)`), `${live}`);
      }
    } else if (step.kind === 'strength_per_target_status') {
      if (target) {
        const stacks = Math.max(0, target.statuses[step.status] ?? 0);
        const gain = stacks * step.perStack;
        desc = `${desc} (+${gain} Str)`;
      }
    } else if (step.kind === 'draw_and_block_if_skill') {
      const canDraw =
        (combat.playerStatuses.no_draw ?? 0) <= 0 &&
        (combat.drawPile.length > 0 || combat.discardPile.length > 0);
      const live = previewCardBlock(
        state,
        combat,
        step.amount,
        canDraw && !unmovableConsumedInPreview,
      );
      if (baseBlock === undefined) {
        baseBlock = step.amount;
        liveBlock = live;
        if (live !== step.amount) {
          desc = desc.replace(new RegExp(`\\b${step.amount}\\b(?=\\s+Block)`), `${live}`);
        }
      }
    } else if (step.kind === 'block_per_hand_card') {
      const otherCards = combat.hand.filter((c) => c.uid !== card.uid).length;
      const total =
        otherCards > 0
          ? previewCardBlock(state, combat, otherCards * step.amount, !unmovableConsumedInPreview)
          : 0;
      if (total > 0) {
        unmovableConsumedInPreview = true;
      }
      desc = `${desc} (${total} Block)`;
    } else if (step.kind === 'spend_stars_damage') {
      const raw = combat.stars >= step.minStars ? combat.stars * step.damagePerStar : 0;
      const live = raw > 0 ? previewCardDamage(state, combat, raw, target, true, false, 1, includeVigor, includeVigor, isStrike, includeVigor) : 0;
      pushProjectedHits(live);
      desc = `${desc} (${live} dmg)`;
    } else if (step.kind === 'damage_per_status') {
      const stacks = target ? (target.statuses[step.status] ?? 0) : 0;
      const live = stacks > 0 ? previewCardDamage(state, combat, stacks * step.multiplier, target, true, false, 1, includeVigor, includeVigor, isStrike, includeVigor) : 0;
      pushProjectedHits(live);
      if (target) desc = `${desc} (${live} dmg)`;
    } else if (step.kind === 'random_enemy_damage') {
      const live = previewCardDamage(state, combat, step.amount, target, false, false, 1, includeVigor, includeVigor, isStrike, includeVigor);
      if (baseDamage === undefined) {
        baseDamage = step.amount;
        liveDamage = live;
        if (live !== step.amount) {
          desc = desc.replace(new RegExp(`\\b${step.amount}\\b(?=\\s+damage)`), `${live}`);
        }
      }
      const livingCount = combat.enemies.filter((e) => e.hp > 0).length;
      if (livingCount <= 1) {
        pushProjectedHits(live, step.times);
      }
    } else if (step.kind === 'exhaust_hand_damage') {
      const otherCards = combat.hand.filter((c) => c.uid !== card.uid).length;
      const perCardLive = previewCardDamage(state, combat, step.perCard, target, false, false, 1, includeVigor, includeVigor, isStrike, includeVigor);
      if (baseDamage === undefined) {
        baseDamage = step.perCard;
        liveDamage = perCardLive;
        if (perCardLive !== step.perCard) {
          desc = desc.replace(new RegExp(`\\b${step.perCard}\\b(?=\\s+damage)`), `${perCardLive}`);
        }
      }
      pushProjectedHits(perCardLive, otherCards);
      desc = `${desc} (${perCardLive}×${otherCards})`;
    } else if (step.kind === 'second_wind') {
      const perCardBlk = previewCardBlock(state, combat, step.blockPerCard, false);
      if (baseBlock === undefined) {
        baseBlock = step.blockPerCard;
        liveBlock = perCardBlk;
      }
      if (perCardBlk !== step.blockPerCard) {
        desc = desc.replace(new RegExp(`\\b${step.blockPerCard}\\b(?=\\s+Block)`), `${perCardBlk}`);
      }
      if (
        perCardBlk > 0 &&
        (combat.playerStatuses.unmovable ?? 0) > 0 &&
        !combat.firstCardBlockUsedThisTurn &&
        !unmovableConsumedInPreview
      ) {
        desc = `${desc} (+${perCardBlk} on 1st)`;
        unmovableConsumedInPreview = true;
      }
    } else if (step.kind === 'if_stance') {
      const activeBranch = combat.stance === step.stance ? step.then : (step.elseSteps ?? []);
      for (const sub of step.then) {
        if (sub.kind === 'block') {
          const live = previewCardBlock(state, combat, sub.amount, !unmovableConsumedInPreview);
          if (live !== sub.amount) {
            desc = desc.replace(new RegExp(`\\b${sub.amount}\\b(?=\\s+(?:additional\\s+)?Block)`), `${live}`);
          }
          if (baseBlock === undefined) {
            baseBlock = sub.amount;
            liveBlock = live;
          }
          if (activeBranch.includes(sub) && live > 0) {
            unmovableConsumedInPreview = true;
          }
        } else if (sub.kind === 'damage') {
          const live = previewCardDamage(
            state,
            combat,
            sub.amount,
            target,
            sub.scaleArcana,
            sub.isShiv,
            sub.strengthMult ?? 1,
            includeVigor,
            includeVigor,
            isStrike,
            includeVigor,
          );
          if (live !== sub.amount) {
            desc = desc.replace(
              new RegExp(`\\b${sub.amount}\\b(?=\\s+(?:(?:arcane|unblockable)\\s+)?damage)`),
              `${live}`,
            );
          }
          if (activeBranch.includes(sub)) {
            pushProjectedHits(live, 1, Boolean(sub.ignoreBlock));
          }
        }
      }
    } else if (step.kind === 'damage_per_exhaust') {
      const raw = combat.exhaustPile.length * step.multiplier;
      const live = raw > 0 ? previewCardDamage(state, combat, raw, target, false, false, 1, includeVigor, includeVigor, isStrike, includeVigor) : 0;
      pushProjectedHits(live);
      if (raw > 0) desc = `${desc} (${live} dmg)`;
    } else if (step.kind === 'block' || step.kind === 'block_if_no_block') {
      const scaledAmt = Math.max(0, step.amount + (card.combatBlockDelta ?? 0));
      if (step.kind === 'block' && step.xTimes) {
        const perHitBase = previewCardBlock(state, combat, scaledAmt, false);
        if (perHitBase !== step.amount) {
          desc = desc.replace(new RegExp(`\\b${step.amount}\\b(?=\\s+Block)`), `${perHitBase}`);
        }
        const xHits = xPreviewValue;
        const willDoubleFirst =
          xHits > 0 &&
          perHitBase > 0 &&
          (combat.playerStatuses.unmovable ?? 0) > 0 &&
          !combat.firstCardBlockUsedThisTurn &&
          !unmovableConsumedInPreview;
        const total =
          xHits > 0 ? (willDoubleFirst ? perHitBase * 2 : perHitBase) + perHitBase * (xHits - 1) : 0;
        if (willDoubleFirst) {
          unmovableConsumedInPreview = true;
        }
        desc = `${desc} (${total} Block)`;
        xPreviewAnnotated = true;
        if (baseBlock === undefined) {
          baseBlock = step.amount;
          liveBlock = total;
        }
      } else {
        const canTrigger = step.kind === 'block' || combat.block === 0;
        const live = previewCardBlock(
          state,
          combat,
          scaledAmt,
          canTrigger && !unmovableConsumedInPreview,
        );
        if (canTrigger && live > 0) {
          unmovableConsumedInPreview = true;
        }
        if (live !== step.amount) {
          desc = desc.replace(new RegExp(`\\b${step.amount}\\b(?=\\s+Block)`), `${live}`);
        }
        if (baseBlock === undefined) {
          baseBlock = step.amount;
          liveBlock = live;
        }
      }
    } else if (step.kind === 'next_turn_block') {
      const live = previewCardBlock(state, combat, step.amount, false);
      if (live !== step.amount) {
        desc = desc.replace(new RegExp(`\\b${step.amount}\\b(?=\\s+Block)`), `${live}`);
      }
      if (baseBlock === undefined) {
        baseBlock = step.amount;
        liveBlock = live;
      }
    } else if (step.kind === 'apply_status' && step.status === 'mark' && step.target !== 'self') {
      if (target && (target.statuses.artifact ?? 0) <= 0) {
        pendingMarkOnTarget += step.amount;
      }
    } else if (step.kind === 'damage_per_mark') {
      if (target && target.hp > 0) {
        const projectedMarks = (target.statuses.mark ?? 0) + pendingMarkOnTarget;
        if (projectedMarks > 0) {
          pushProjectedHits(projectedMarks, 1, true, false);
          desc = `${desc} (${projectedMarks} dmg)`;
        }
      }
    } else if (step.kind === 'heal') {
      const live = computeCombatHealAmount(state, step.amount).amount;
      if (baseHeal === undefined) {
        baseHeal = step.amount;
        liveHeal = live;
        if (live !== step.amount) {
          desc = desc.replace(new RegExp(`\\b${step.amount}\\b(?=\\s+HP)`), `${live}`);
        }
      }
    } else if (step.kind === 'judgment_execute') {
      if (target && target.hp > 0 && target.hp <= step.threshold) {
        isJudgmentLethal = true;
      }
    } else if (
      chemXBonus > 0 &&
      !xPreviewAnnotated &&
      ((step.kind === 'apply_status' && step.xTimes) ||
        (step.kind === 'channel_orb' && step.xTimes) ||
        ((step.kind === 'next_turn_draw' || step.kind === 'next_turn_energy') && step.xTimes))
    ) {
      desc = `${desc} (X=${xPreviewValue})`;
      xPreviewAnnotated = true;
    }
  }

  let isLethal = false;
  if (target && target.hp > 0) {
    if (isJudgmentLethal) {
      isLethal = true;
    } else if (projectedHits.some((h) => h.amount > 0)) {
      const bootInst = getEquippedRelics(state).find((rel) => rel.defId === 'the_boot');
      const bootMin = bootInst ? getTheBootMinDamage(bootInst.copies) : 0;
      let simBlock = target.block;
      let simHeartDmg = combat.heartDamageThisTurn;
      let effectiveHpLoss = 0;

      for (const hit of projectedHits) {
        let remaining = Math.max(0, hit.amount);
        if (!hit.ignoreBlock && simBlock > 0) {
          const blocked = Math.min(simBlock, remaining);
          simBlock -= blocked;
          remaining -= blocked;
        }
        if (
          hit.isAttack &&
          bootMin > 0 &&
          remaining > 0 &&
          remaining < bootMin &&
          !(target.defId === 'boss_corrupt_heart' && simHeartDmg >= 200)
        ) {
          remaining = bootMin;
        }
        if (target.defId === 'boss_corrupt_heart' && remaining > 0) {
          const allowed = Math.max(0, 200 - simHeartDmg);
          remaining = Math.min(remaining, allowed);
          simHeartDmg += remaining;
        }
        effectiveHpLoss += remaining;
      }

      const remainingHp = target.hp - effectiveHpLoss;
      const doom = target.statuses.doom ?? 0;
      isLethal = effectiveHpLoss > 0 && (remainingHp <= 0 || (doom > 0 && doom >= remainingHp));
    }
  }

  desc = formatCardSoulsDescription(desc, r.effects, state);

  return {
    description: desc,
    baseDamage,
    liveDamage,
    baseBlock,
    liveBlock,
    baseHeal,
    liveHeal,
    liveCost,
    isLethal,
  };
}

/**
 * Formats a card's description with live effective damage/block numbers in combat.
 */
export function formatLiveCardDescription(
  state: GameState,
  combat: CombatState,
  card: CardInstance,
  def: import('./types').CardDef,
  target: EnemyInstance | null,
  registry?: ContentRegistry,
): string {
  return computeLiveCardMetrics(state, combat, card, def, target, registry).description;
}

function drawCards(
  state: GameState,
  combat: CombatState,
  registry: ContentRegistry,
  rng: SeededRng,
  count: number,
): CardInstance[] {
  const drawn: CardInstance[] = [];
  if (combat.result !== 'ongoing') return drawn;
  if ((combat.playerStatuses.no_draw ?? 0) > 0) return drawn;
  const MAX_HAND = 10;
  const MAX_ITERATIONS = 20;
  let remaining = Math.max(0, count);
  let iterations = 0;
  while (remaining > 0 && iterations < MAX_ITERATIONS) {
    remaining--;
    iterations++;
    if (combat.result !== 'ongoing') break;
    if (combat.hand.length >= MAX_HAND) break;
    if ((combat.playerStatuses.no_draw ?? 0) > 0) break;
    if (combat.drawPile.length === 0) {
      if (combat.discardPile.length === 0) break;
      shuffleDiscardIntoDrawPile(state, combat, registry, rng);
    }
    const card = combat.drawPile.pop();
    if (card) {
      combat.hand.push(card);
      drawn.push(card);
      const def = registry.cards[card.defId];
      const resolved = def ? resolveCard(card, def) : null;
      // Confused (Snecko Eye): randomize drawn card's cost to 0..3 (skip X-cost and Unplayable cards)
      if (
        (combat.playerStatuses.confused ?? 0) > 0 &&
        resolved &&
        !resolved.isXCost &&
        !resolved.unplayable
      ) {
        card.combatCostOverride = rng.int(0, 3);
      }
      // StS Void Status: lose 1 Energy when drawn!
      if (card.defId === 'void_status' || card.defId === 'void') {
        combat.energy = Math.max(0, combat.energy - 1);
        combat.log.push('Void drawn: -1 Energy!');
      }
      // StS Endless Agony: whenever you draw this card, add a copy of it to your hand!
      if (card.defId === 'si_endless_agony' && combat.hand.length < MAX_HAND) {
        combat.hand.push({
          uid: nextUid(state, 'tmpcard'),
          defId: card.defId,
          upgrades: card.upgrades,
          ...(card.combatCostOverride !== undefined
            ? { combatCostOverride: card.combatCostOverride }
            : {}),
          ...(card.freeUntilPlayed ? { freeUntilPlayed: true } : {}),
          ...(card.ancientEmpowered ? { ancientEmpowered: true } : {}),
        });
        combat.log.push('Endless Agony duplicated into your hand!');
      }
      // Ironclad Evolve: whenever you draw a Status card, draw Evolve extra card(s)
      const evolve = combat.playerStatuses.evolve ?? 0;
      if (def?.type === 'status' && evolve > 0 && (combat.playerStatuses.no_draw ?? 0) <= 0) {
        remaining += evolve;
        combat.log.push(`Evolve triggered on ${def.name}: +${evolve} draw(s)!`);
      }
      // Ironclad Fire Breathing: whenever you draw a Status or Curse card, deal AoE damage to ALL living enemies
      const fireBreathing = combat.playerStatuses.fire_breathing ?? 0;
      if (
        (def?.type === 'status' || def?.type === 'curse') &&
        fireBreathing > 0 &&
        combat.result === 'ongoing'
      ) {
        let hitAny = false;
        for (const enemy of combat.enemies) {
          if (enemy.hp > 0) {
            hitAny = true;
            applyDamageToEnemy(state, combat, enemy, fireBreathing, false, registry, rng, 'fire', false);
          }
        }
        if (hitAny) {
          combat.log.push(`Fire Breathing dealt ${fireBreathing} damage to ALL enemies!`);
          checkCombatEnd(state, combat, registry, rng);
          if ((combat.result as string) !== 'ongoing') break;
        }
      }
    }
  }
  return drawn;
}

export function syncRedSkull(
  state: GameState,
  combat: CombatState,
  registry: ContentRegistry,
): boolean {
  if (combat.result !== 'ongoing' || state.hp <= 0) return false;
  const inst = getEquippedRelics(state).find((r) => r.defId === 'red_skull');
  if (!inst) return false;
  const def = registry.relics[inst.defId];
  if (!def) return false;
  const val = getRelicValue(def, inst.copies);
  const shouldBeActive = state.hp <= Math.floor(state.maxHp / 2);
  const isActive = Boolean(combat.redSkullActive);
  if (shouldBeActive && !isActive) {
    combat.redSkullActive = true;
    addStatus(combat.playerStatuses, 'strength', val, true);
    pushVfx(state, combat, { kind: 'relic_proc', relicId: def.id });
    combat.log.push(`${def.name}: HP <= 50% — +${val} Strength.`);
    return true;
  }
  if (!shouldBeActive && isActive) {
    combat.redSkullActive = false;
    addStatus(combat.playerStatuses, 'strength', -val, true);
    combat.log.push(`${def.name}: HP > 50% — -${val} Strength.`);
    return true;
  }
  return false;
}

/**
 * Computes effective healing after Magic Flower while combat is active (state.combat != null).
 */
export function computeCombatHealAmount(
  state: GameState,
  rawAmount: number,
  registry?: ContentRegistry,
): { amount: number; magicFlowerDef?: RelicDef } {
  if (rawAmount <= 0) return { amount: 0 };
  if (state.combat == null) return { amount: rawAmount };
  const mf = getEquippedRelics(state).find((r) => r.defId === 'magic_flower');
  if (!mf) return { amount: rawAmount };
  const mfDef = registry?.relics[mf.defId];
  const val = mfDef ? getRelicValue(mfDef, mf.copies) : getMagicFlowerHealPercent(mf.copies);
  return {
    amount: Math.floor(rawAmount * (1 + val / 100)),
    magicFlowerDef: mfDef,
  };
}

/**
 * Applies combat healing to the player (amplified by Magic Flower when active) and syncs Red Skull.
 */
export function healPlayerInCombat(
  state: GameState,
  combat: CombatState,
  rawAmount: number,
  registry: ContentRegistry,
  opts?: { targetId?: string; syncSkull?: boolean },
): number {
  if (rawAmount <= 0 || state.hp <= 0) return 0;
  const { amount, magicFlowerDef } = computeCombatHealAmount(state, rawAmount, registry);
  const healed = Math.min(state.maxHp - state.hp, amount);
  if (healed <= 0) return 0;
  state.hp += healed;
  if (magicFlowerDef) {
    pushVfx(state, combat, { kind: 'relic_proc', relicId: magicFlowerDef.id });
  }
  pushVfx(
    state,
    combat,
    opts?.targetId
      ? { kind: 'heal', targetId: opts.targetId, value: healed }
      : { kind: 'heal', value: healed },
  );
  if (opts?.syncSkull !== false) {
    syncRedSkull(state, combat, registry);
  }
  return healed;
}

function applyPenNibCounterStep(
  combat: CombatState,
  def: RelicDef,
  inst: RelicInstance,
): boolean {
  const prev = Math.max(0, inst.counter ?? 0);
  if (prev >= 9) {
    inst.counter = 0;
    const val = getRelicValue(def, inst.copies);
    combat.log.push(`${def.name}: Empowered Attack dealt ${val}% damage! Counter reset.`);
    return true;
  }
  inst.counter = prev + 1;
  return false;
}

function applyHappyFlowerCounterStep(
  combat: CombatState,
  def: RelicDef,
  inst: RelicInstance,
): boolean {
  const next = Math.max(0, inst.counter ?? 0) + 1;
  if (next >= 3) {
    inst.counter = 0;
    const val = getRelicValue(def, inst.copies);
    combat.energy += val;
    combat.log.push(`${def.name}: +${val} Energy.`);
    return true;
  }
  inst.counter = next;
  return false;
}

function applyIncenseBurnerCounterStep(
  combat: CombatState,
  def: RelicDef,
  inst: RelicInstance,
): boolean {
  const threshold = Math.max(1, getRelicValue(def, inst.copies));
  const next = Math.max(0, inst.counter ?? 0) + 1;
  if (next >= threshold) {
    inst.counter = 0;
    addStatus(combat.playerStatuses, 'intangible', 1);
    combat.log.push(`${def.name}: Gained 1 Intangible.`);
    return true;
  }
  inst.counter = next;
  return false;
}

function applyNunchakuCounterStep(
  combat: CombatState,
  def: RelicDef,
  inst: RelicInstance,
): boolean {
  const next = Math.max(0, inst.counter ?? 0) + 1;
  if (next >= 10) {
    inst.counter = 0;
    const val = getRelicValue(def, inst.copies);
    combat.energy += val;
    combat.log.push(`${def.name}: +${val} Energy.`);
    return true;
  }
  inst.counter = next;
  return false;
}

function shuffleDiscardIntoDrawPile(
  state: GameState,
  combat: CombatState,
  registry: ContentRegistry,
  rng: SeededRng,
): void {
  combat.drawPile = rng.shuffle(combat.discardPile);
  combat.discardPile = [];
  triggerRelics(state, combat, registry, rng, 'onDrawPileShuffled');
}

function applySundialCounterStep(
  combat: CombatState,
  def: RelicDef,
  inst: RelicInstance,
): boolean {
  const next = Math.max(0, inst.counter ?? 0) + 1;
  if (next >= 3) {
    inst.counter = 0;
    const val = getRelicValue(def, inst.copies);
    combat.energy += val;
    combat.log.push(`${def.name}: +${val} Energy.`);
    return true;
  }
  inst.counter = next;
  return false;
}

function applyInkBottleCounterStep(
  state: GameState,
  combat: CombatState,
  def: RelicDef,
  inst: RelicInstance,
  registry: ContentRegistry,
  rng: SeededRng,
): boolean {
  const next = Math.max(0, inst.counter ?? 0) + 1;
  if (next >= 10) {
    inst.counter = 0;
    if (
      combat.result === 'ongoing' &&
      state.hp > 0 &&
      combat.enemies.some((e) => e.hp > 0)
    ) {
      const val = getRelicValue(def, inst.copies);
      const drawn = drawCards(state, combat, registry, rng, val);
      combat.log.push(
        drawn.length > 0
          ? `${def.name}: Drew ${drawn.length} card(s).`
          : `${def.name}: Triggered (0 cards drawn).`,
      );
      checkCombatEnd(state, combat, registry, rng);
    }
    return true;
  }
  inst.counter = next;
  return false;
}

function triggerRelics(
  state: GameState,
  combat: CombatState,
  registry: ContentRegistry,
  rng: SeededRng,
  hook: RelicHook,
): void {
  const equipped = getEquippedRelics(state);
  const getHookPriority = (effectKind: RelicDef['effectKind'] | undefined): number => {
    if (hook === 'onTurnStart') {
      if (effectKind === 'turn1_upgrade_hand') return 1;
      if (effectKind === 'turn1_discard_draw') return 2;
    } else if (hook === 'onBattleStart') {
      if (effectKind === 'start_temp_strength') return 1;
    }
    return 0;
  };
  const ordered =
    hook === 'onTurnStart' || hook === 'onBattleStart'
      ? [...equipped].sort(
          (a, b) =>
            getHookPriority(registry.relics[a.defId]?.effectKind) -
            getHookPriority(registry.relics[b.defId]?.effectKind),
        )
      : equipped;
  for (const inst of ordered) {
    const def = registry.relics[inst.defId];
    if (!def || def.hook !== hook) continue;
    const val = getRelicValue(def, inst.copies);
    let fired = true;

    switch (def.effectKind) {
      case 'start_energy':
        combat.energy += val;
        combat.log.push(`${def.name}: +${val} Energy.`);
        break;
      case 'start_energy_and_block': {
        combat.energy += val;
        const blk = getRelicLevel(inst.copies) * 6;
        gainPlayerBlock(state, combat, blk, registry, rng);
        combat.log.push(`${def.name}: +${val} Energy, +${blk} Block.`);
        break;
      }
      case 'turn_start_energy':
        combat.energy += val;
        break;
      case 'turn_start_energy_card_cap':
      case 'turn_start_energy_fewer_card_choices':
        combat.energy += 1;
        break;
      case 'elite_boss_turn_energy':
        if (combat.isBoss || combat.isElite) {
          combat.energy += val;
          combat.log.push(`${def.name}: +${val} Energy.`);
        } else {
          fired = false;
        }
        break;
      case 'start_block':
        gainPlayerBlock(state, combat, val, registry, rng);
        combat.log.push(`${def.name}: +${val} Block.`);
        break;
      case 'battle_start_heal': {
        const healed = healPlayerInCombat(state, combat, val, registry);
        gainPlayerBlock(state, combat, val, registry, rng);
        combat.log.push(
          healed > 0
            ? `${def.name}: Healed ${healed} HP and gained +${val} Block.`
            : `${def.name}: +${val} Block.`,
        );
        break;
      }
      case 'boss_battle_start_heal': {
        if (combat.isBoss || combat.isElite) {
          const healed = healPlayerInCombat(state, combat, val, registry);
          gainPlayerBlock(state, combat, 18, registry, rng);
          addStatus(combat.playerStatuses, 'strength', 2);
          combat.log.push(
            healed > 0
              ? `${def.name}: Healed ${healed} HP, +18 Block, +2 Strength.`
              : `${def.name}: +18 Block, +2 Strength.`,
          );
        } else {
          fired = false;
        }
        break;
      }
      case 'elite_enemy_hp_reduction': {
        if (combat.isElite && !combat.isBoss) {
          let reducedAny = false;
          for (const enemy of combat.enemies) {
            if (enemy.hp > 0) {
              enemy.hp = Math.max(1, Math.floor(enemy.maxHp * (1 - val / 100)));
              reducedAny = true;
            }
          }
          if (reducedAny) {
            combat.log.push(`${def.name}: Elite enemies start with ${val}% less HP.`);
          } else {
            fired = false;
          }
        } else {
          fired = false;
        }
        break;
      }
      case 'start_strength':
        addStatus(combat.playerStatuses, 'strength', val);
        combat.log.push(`${def.name}: +${val} Strength.`);
        break;
      case 'start_temp_strength':
        if (combat.result === 'ongoing' && state.hp > 0) {
          addStatus(combat.playerStatuses, 'strength', val);
          const strDownRes = applyPlayerStatus(state, combat, 'strength_down', val);
          if (strDownRes.applied) {
            combat.log.push(`${def.name}: +${val} temporary Strength this turn.`);
          } else {
            combat.log.push(
              `${def.name}: +${val} Strength (Artifact negated end-of-turn loss).`,
            );
          }
        } else {
          fired = false;
        }
        break;
      case 'elite_start_strength':
        if (combat.isElite && !combat.isBoss) {
          addStatus(combat.playerStatuses, 'strength', val);
          combat.log.push(`${def.name}: +${val} Strength.`);
        } else {
          fired = false;
        }
        break;
      case 'curse_strength': {
        const curseCount = state.deck.filter((c) => registry.cards[c.defId]?.type === 'curse').length;
        const totalStr = val * curseCount;
        if (totalStr > 0) {
          addStatus(combat.playerStatuses, 'strength', totalStr);
          combat.log.push(`${def.name}: Found ${curseCount} curse(s), gained +${totalStr} Strength.`);
        } else {
          fired = false;
        }
        break;
      }
      case 'start_dexterity':
        addStatus(combat.playerStatuses, 'dexterity', val);
        combat.log.push(`${def.name}: +${val} Dexterity.`);
        break;
      case 'start_regen':
        addStatus(combat.playerStatuses, 'regen', val);
        combat.log.push(`${def.name}: +${val} Regen.`);
        break;
      case 'start_metallicize':
        addStatus(combat.playerStatuses, 'metallicize', val);
        combat.log.push(`${def.name}: +${val} Metallicize.`);
        break;
      case 'start_bleed_all':
        for (const enemy of combat.enemies) {
          if (enemy.hp > 0) addStatus(enemy.statuses, 'bleed', val);
        }
        combat.log.push(`${def.name}: Applied ${val} Bleed to ALL enemies.`);
        break;
      case 'start_focus_orb':
        addStatus(combat.playerStatuses, 'focus_orb', val);
        combat.log.push(`${def.name}: +${val} Focus.`);
        break;
      case 'start_plated_armor':
        addStatus(combat.playerStatuses, 'plated_armor', val);
        combat.log.push(`${def.name}: +${val} Plated Armor.`);
        break;
      case 'start_thorns':
        addStatus(combat.playerStatuses, 'thorns', val);
        combat.log.push(`${def.name}: +${val} Thorns.`);
        break;
      case 'start_vigor':
        addStatus(combat.playerStatuses, 'vigor', val);
        combat.log.push(`${def.name}: +${val} Vigor.`);
        break;
      case 'start_buffer':
        addStatus(combat.playerStatuses, 'buffer', val);
        combat.log.push(`${def.name}: +${val} Buffer.`);
        break;
      case 'first_hp_loss_draw':
        if (!combat.centennialPuzzleTriggered && state.hp > 0 && combat.result === 'ongoing') {
          combat.centennialPuzzleTriggered = true;
          const drawn = drawCards(state, combat, registry, rng, val);
          combat.log.push(`${def.name}: Drew ${drawn.length} card(s).`);
        } else {
          fired = false;
        }
        break;
      case 'hp_loss_draw':
        if (state.hp > 0 && combat.result === 'ongoing') {
          const drawn = drawCards(state, combat, registry, rng, val);
          if (drawn.length > 0) {
            combat.log.push(`${def.name}: Drew ${drawn.length} card(s).`);
          } else {
            fired = false;
          }
        } else {
          fired = false;
        }
        break;
      case 'hp_loss_next_turn_block':
        if (state.hp > 0 && combat.result === 'ongoing') {
          combat.nextTurnBlock += val;
          combat.log.push(`${def.name}: Gain ${val} Block next turn.`);
        } else {
          fired = false;
        }
        break;
      case 'low_hp_strength':
        syncRedSkull(state, combat, registry);
        fired = false;
        break;
      case 'end_turn_zero_block':
        if (combat.block === 0) {
          gainPlayerBlock(state, combat, val, registry, rng, 'other');
          combat.log.push(`${def.name}: +${val} Block.`);
        } else {
          fired = false;
        }
        break;
      case 'end_turn_few_cards_next_turn_draw':
        if (combat.result === 'ongoing' && state.hp > 0 && combat.cardsPlayedThisTurn <= 3) {
          combat.nextTurnDraw += val;
          combat.log.push(`${def.name}: Draw ${val} additional card(s) next turn.`);
        } else {
          fired = false;
        }
        break;
      case 'end_turn_channel_frost': {
        if (combat.result !== 'ongoing' || state.hp <= 0) {
          fired = false;
          break;
        }
        const emptySlots = Math.max(0, combat.orbSlots - combat.orbs.length);
        const toChannel = Math.min(val, emptySlots);
        if (toChannel <= 0) {
          fired = false;
          break;
        }
        for (let i = 0; i < toChannel; i++) {
          channelOrb(state, combat, 'frost', registry, rng);
        }
        combat.log.push(`${def.name}: Channeled ${toChannel} Frost orb(s).`);
        break;
      }
      case 'stone_calendar_damage': {
        if (combat.result === 'ongoing' && state.hp > 0 && combat.turn === 7) {
          const living = combat.enemies.filter((e) => e.hp > 0);
          if (living.length > 0) {
            for (const enemy of living) {
              if (enemy.hp > 0 && combat.result === 'ongoing' && state.hp > 0) {
                applyDamageToEnemy(state, combat, enemy, val, false, registry, rng, 'slash', false);
              }
            }
            combat.log.push(`${def.name}: Dealt ${val} non-attack damage to ALL enemies.`);
            checkCombatEnd(state, combat, registry, rng);
          } else {
            fired = false;
          }
        } else {
          fired = false;
        }
        break;
      }
      case 'channel_lightning_start':
        for (let i = 0; i < val; i++) {
          channelOrb(state, combat, 'lightning', registry, rng);
        }
        combat.log.push(`${def.name}: Channeled ${val} Lightning.`);
        break;
      case 'start_stars':
        combat.stars += val;
        combat.log.push(`${def.name}: +${val} Stars.`);
        break;
      case 'turn_start_stars':
        if (combat.result !== 'ongoing' || state.hp <= 0) {
          fired = false;
          break;
        }
        combat.stars += val;
        combat.log.push(`${def.name}: +${val} Star(s).`);
        break;
      case 'start_bone_armor':
      case 'turn_start_bone_armor':
        if (combat.result !== 'ongoing' || state.hp <= 0) {
          fired = false;
          break;
        }
        combat.ostyHp += val;
        addStatus(combat.playerStatuses, 'bone_armor', val);
        combat.log.push(
          def.effectKind === 'turn_start_bone_armor'
            ? `${def.name}: Bolstered Marrow (+${val} Bone Armor).`
            : `${def.name}: Summoned Marrow (+${val} HP).`,
        );
        break;
      case 'add_miracle_start': {
        const MAX_HAND = 10;
        let added = 0;
        for (let i = 0; i < val; i++) {
          if (combat.hand.length < MAX_HAND) {
            combat.hand.push({ uid: nextUid(state, 'miracle'), defId: 'miracle', upgrades: 0 });
            added += 1;
            onCombatCardCreated(state, combat, 'miracle', registry, rng);
          }
        }
        if (added > 0) {
          combat.log.push(`${def.name}: Added ${added} Miracle(s) to hand.`);
        } else {
          fired = false;
        }
        break;
      }
      case 'combat_colorless_or_forged_block':
        if (combat.result === 'ongoing' && state.hp > 0) {
          gainPlayerBlock(state, combat, val, registry, rng, 'other');
          combat.log.push(`${def.name}: +${val} Block.`);
        } else {
          fired = false;
        }
        break;
      case 'discard_gain_block':
        if (combat.result === 'ongoing' && state.hp > 0) {
          gainPlayerBlock(state, combat, val, registry, rng, 'other');
          combat.log.push(`${def.name}: +${val} Block.`);
        } else {
          fired = false;
        }
        break;
      case 'every_3_attacks_str':
        if (combat.attacksPlayedThisTurn > 0 && combat.attacksPlayedThisTurn % 3 === 0) {
          addStatus(combat.playerStatuses, 'strength', val);
        } else {
          fired = false;
        }
        break;
      case 'every_3_attacks_dex':
        if (combat.attacksPlayedThisTurn > 0 && combat.attacksPlayedThisTurn % 3 === 0) {
          addStatus(combat.playerStatuses, 'dexterity', val);
        } else {
          fired = false;
        }
        break;
      case 'attack_temp_dexterity':
        if (combat.result === 'ongoing' && state.hp > 0) {
          addStatus(combat.playerStatuses, 'dexterity', val);
          const dexDownRes = applyPlayerStatus(state, combat, 'dexterity_down', val);
          if (dexDownRes.applied) {
            combat.log.push(`${def.name}: +${val} temporary Dexterity this turn.`);
          } else {
            combat.log.push(`${def.name}: +${val} Dexterity (Artifact negated end-of-turn loss).`);
          }
        } else {
          fired = false;
        }
        break;
      case 'every_3_attacks_block':
        if (combat.attacksPlayedThisTurn > 0 && combat.attacksPlayedThisTurn % 3 === 0) {
          gainPlayerBlock(state, combat, val, registry, rng);
        } else {
          fired = false;
        }
        break;
      case 'every_10_attacks_damage_mult':
        fired = applyPenNibCounterStep(combat, def, inst);
        break;
      case 'every_10_attacks_energy':
        fired = applyNunchakuCounterStep(combat, def, inst);
        break;
      case 'every_10_cards_draw':
        fired = applyInkBottleCounterStep(state, combat, def, inst, registry, rng);
        break;
      case 'every_3_turns_energy':
        if (combat.result === 'ongoing') {
          fired = applyHappyFlowerCounterStep(combat, def, inst);
        } else {
          fired = false;
        }
        break;
      case 'every_n_turns_intangible':
        if (combat.result === 'ongoing') {
          fired = applyIncenseBurnerCounterStep(combat, def, inst);
        } else {
          fired = false;
        }
        break;
      case 'every_3_shuffles_energy':
        if (combat.result === 'ongoing' && state.hp > 0) {
          fired = applySundialCounterStep(combat, def, inst);
        } else {
          fired = false;
        }
        break;
      case 'shuffle_gain_block':
        if (combat.result === 'ongoing' && state.hp > 0) {
          gainPlayerBlock(state, combat, val, registry, rng, 'other');
          combat.log.push(`${def.name}: +${val} Block.`);
        } else {
          fired = false;
        }
        break;
      case 'cleanse_debuffs_on_asp': {
        const played = combat.playedTypesThisTurn;
        if (
          combat.result === 'ongoing' &&
          state.hp > 0 &&
          played?.attack &&
          played?.skill &&
          played?.power
        ) {
          combat.playedTypesThisTurn = { attack: false, skill: false, power: false };
          const cleansed = cleansePlayerDebuffs(combat);
          if (cleansed.length > 0) {
            combat.log.push(`${def.name}: Cleansed all debuffs.`);
          } else {
            fired = false;
          }
        } else {
          fired = false;
        }
        break;
      }
      case 'start_vulnerable_all':
        for (const enemy of combat.enemies) {
          if (enemy.hp > 0) applyEnemyStatus(state, combat, enemy, 'vulnerable', val, registry, rng);
        }
        break;
      case 'start_weak_all':
        for (const enemy of combat.enemies) {
          if (enemy.hp > 0) addStatus(enemy.statuses, 'weak', val);
        }
        break;
      case 'battle_end_heal': {
        const pct = def.id === 'black_blood' ? 0.3 : 0.15;
        const healAmt = Math.max(val, Math.round(state.maxHp * pct));
        const healed = healPlayerInCombat(state, combat, healAmt, registry, { syncSkull: false });
        if (healed > 0) {
          combat.log.push(`${def.name}: Healed ${healed} HP.`);
        } else {
          fired = false;
        }
        break;
      }
      case 'meat_on_the_bone_heal': {
        if (state.hp > 0 && state.hp <= Math.floor(state.maxHp / 2)) {
          const healAmt = Math.max(val, Math.round(state.maxHp * 0.35));
          const healed = healPlayerInCombat(state, combat, healAmt, registry, { syncSkull: false });
          state.nextCombatBonusBlock = Math.max(state.nextCombatBonusBlock ?? 0, 12);
          combat.log.push(
            healed > 0
              ? `${def.name}: Healed ${healed} HP and +12 Block next combat.`
              : `${def.name}: +12 Block next combat.`,
          );
        } else {
          fired = false;
        }
        break;
      }
      case 'eternal_feather_heal': {
        const healAmt = getEternalFeatherHeal(inst.copies, state.deck.length);
        if (healAmt > 0) {
          const healed = healPlayerInCombat(state, combat, healAmt, registry, { syncSkull: false });
          if (healed > 0) {
            combat.log.push(`${def.name}: Healed ${healed} HP (${state.deck.length} cards in deck).`);
          } else {
            fired = false;
          }
        } else {
          fired = false;
        }
        break;
      }
      case 'kill_souls_bonus': {
        const soulsBonus = computeLevelScaledSouls(state, val / 100, Math.max(20, Math.round(val * 0.5)));
        state.souls += soulsBonus;
        state.stats.soulsEarned += soulsBonus;
        pushVfx(state, combat, { kind: 'soul_burst', value: soulsBonus });
        combat.log.push(`${def.name}: +${soulsBonus} bonus Souls.`);
        break;
      }
      case 'kill_energy_and_draw': {
        if (combat.result !== 'ongoing' || state.hp <= 0 || !combat.enemies.some((e) => e.hp > 0)) {
          fired = false;
          break;
        }
        combat.energy += 1;
        const drawn = drawCards(state, combat, registry, rng, val);
        combat.log.push(
          drawn.length > 0
            ? `${def.name}: +1 Energy, drew ${drawn.length} card(s).`
            : `${def.name}: +1 Energy.`,
        );
        break;
      }
      case 'turn1_draw':
        if (combat.turn === 1) {
          drawCards(state, combat, registry, rng, val);
          combat.log.push(`${def.name}: Drew ${val} extra card(s).`);
        } else {
          fired = false;
        }
        break;
      case 'turn1_upgrade_hand': {
        if (combat.turn !== 1 || combat.result !== 'ongoing' || state.hp <= 0) {
          fired = false;
          break;
        }
        let upgradedCount = 0;
        for (const card of combat.hand) {
          const cardDef = registry.cards[card.defId];
          if (cardDef && canUpgradeCard(card, cardDef)) {
            card.upgrades += 1;
            upgradedCount += 1;
          }
        }
        if (upgradedCount > 0) {
          combat.log.push(`${def.name}: Upgraded ${upgradedCount} card(s) in your opening hand.`);
        } else {
          fired = false;
        }
        break;
      }
      case 'turn1_discard_draw':
        if (
          combat.turn === 1 &&
          combat.result === 'ongoing' &&
          state.hp > 0 &&
          combat.hand.length > 0 &&
          !combat.pendingChoice
        ) {
          combat.pendingChoice = {
            kind: 'discard_from_hand',
            title: def.name,
            subtitle: 'Choose any number of cards to discard and draw that many.',
            candidates: combat.hand.map((c) => ({ ...c })),
            minSelect: 0,
            maxSelect: combat.hand.length,
            allowZero: true,
            drawDiscardedCount: true,
          };
          combat.log.push(`${def.name}: Choose any number of cards to discard.`);
        } else {
          fired = false;
        }
        break;
      case 'turn_start_draw': {
        if (combat.result !== 'ongoing' || state.hp <= 0) {
          fired = false;
          break;
        }
        const drawn = drawCards(state, combat, registry, rng, val);
        if (drawn.length > 0) {
          combat.log.push(`${def.name}: Drew ${drawn.length} additional card(s).`);
        } else {
          fired = false;
        }
        break;
      }
      case 'turn_start_lose_hp_draw': {
        if (combat.result !== 'ongoing' || state.hp <= 0) {
          fired = false;
          break;
        }
        const hpBefore = state.hp;
        const lost = losePlayerHp(state, combat, val, registry, rng, { source: 'card' });
        const actualHpLost = lost ? (state.hp < hpBefore ? hpBefore - state.hp : val) : 0;
        if (combat.result !== 'ongoing' || state.hp <= 0) {
          if (!lost) {
            fired = false;
          } else {
            combat.log.push(`${def.name}: Lost ${actualHpLost} HP.`);
          }
          break;
        }
        const drawn = drawCards(state, combat, registry, rng, val);
        if (lost || drawn.length > 0) {
          combat.log.push(
            `${def.name}: Lost ${actualHpLost} HP, drew ${drawn.length} additional card(s).`,
          );
        } else {
          fired = false;
        }
        break;
      }
      case 'turn2_block':
        if (combat.turn === 2) {
          gainPlayerBlock(state, combat, val, registry, rng, 'other');
          combat.log.push(`${def.name}: Gain ${val} Block.`);
        } else {
          fired = false;
        }
        break;
      case 'turn3_block':
        if (combat.result === 'ongoing' && combat.turn === 3) {
          gainPlayerBlock(state, combat, val, registry, rng, 'other');
          combat.log.push(`${def.name}: +${val} Block.`);
        } else {
          fired = false;
        }
        break;
      case 'every_3_attacks_damage_all':
        if (combat.attacksPlayedThisTurn > 0 && combat.attacksPlayedThisTurn % 3 === 0) {
          for (const enemy of combat.enemies) {
            if (enemy.hp > 0) {
              applyDamageToEnemy(state, combat, enemy, val, false, registry, rng);
            }
          }
          combat.log.push(`${def.name}: Dealt ${val} damage to all enemies.`);
        } else {
          fired = false;
        }
        break;
      case 'every_3_skills_damage_all': {
        if (
          combat.result === 'ongoing' &&
          combat.skillsPlayedThisTurn > 0 &&
          combat.skillsPlayedThisTurn % 3 === 0
        ) {
          const living = combat.enemies.filter((e) => e.hp > 0);
          if (living.length > 0) {
            for (const enemy of living) {
              applyDamageToEnemy(state, combat, enemy, val, false, registry, rng, 'slash', false);
            }
            combat.log.push(`${def.name}: Dealt ${val} damage to ALL enemies.`);
            checkCombatEnd(state, combat, registry, rng);
          } else {
            fired = false;
          }
        } else {
          fired = false;
        }
        break;
      }
      case 'skill_gain_block':
        gainPlayerBlock(state, combat, val, registry, rng);
        break;
      case 'start_poison_all':
        for (const enemy of combat.enemies) {
          if (enemy.hp > 0) {
            addStatus(enemy.statuses, 'poison', val);
            pushVfx(state, combat, { kind: 'poison', targetId: enemy.uid, value: val });
          }
        }
        combat.log.push(`${def.name}: Applied ${val} Poison to all enemies.`);
        break;
      case 'mercury_hourglass_damage': {
        const living = combat.enemies.filter((e) => e.hp > 0);
        if (combat.result === 'ongoing' && living.length > 0) {
          for (const enemy of living) {
            applyDamageToEnemy(state, combat, enemy, val, false, registry, rng, 'slash', false);
          }
          combat.log.push(`${def.name}: Dealt ${val} non-attack damage to ALL enemies.`);
          checkCombatEnd(state, combat, registry, rng);
        } else {
          fired = false;
        }
        break;
      }
      case 'exhaust_damage_all': {
        if (combat.result !== 'ongoing') {
          fired = false;
          break;
        }
        const living = combat.enemies.filter((e) => e.hp > 0);
        if (living.length > 0) {
          for (const enemy of living) {
            applyDamageToEnemy(state, combat, enemy, val, false, registry, rng, 'fire', false);
          }
          combat.log.push(`${def.name}: Dealt ${val} damage to ALL enemies.`);
          checkCombatEnd(state, combat, registry, rng);
        } else {
          fired = false;
        }
        break;
      }
      case 'exhaust_add_random_card': {
        if (combat.result !== 'ongoing' || state.hp <= 0 || combat.hand.length >= 10) {
          fired = false;
          break;
        }
        const playerArch = getClassArchetype(state.classId);
        const pool = Object.values(registry.cards).filter(
          (c) =>
            c.archetype === playerArch &&
            c.rarity !== 'starter' &&
            c.rarity !== 'special' &&
            !c.excludeFromRewards &&
            c.type !== 'curse' &&
            c.type !== 'status',
        );
        if (pool.length === 0) {
          fired = false;
          break;
        }
        const chosen = rng.pick(pool);
        combat.hand.push({
          uid: nextUid(state, 'tmpcard'),
          defId: chosen.id,
          upgrades: 0,
        });
        combat.log.push(`${def.name}: Added ${chosen.name} to your hand.`);
        onCombatCardCreated(state, combat, chosen.id, registry, rng);
        break;
      }
      case 'turn_start_strength_and_enemy_str':
        if (combat.result !== 'ongoing') {
          fired = false;
          break;
        }
        addStatus(combat.playerStatuses, 'strength', val);
        for (const enemy of combat.enemies) {
          if (enemy.hp > 0) {
            addStatus(enemy.statuses, 'strength', 1);
          }
        }
        combat.log.push(`${def.name}: +${val} Strength, ALL living enemies +1 Strength.`);
        break;
      case 'power_zero_cost_hand': {
        if (combat.result !== 'ongoing' || state.hp <= 0) {
          fired = false;
          break;
        }
        const eligible = combat.hand.filter((c) => {
          const cardDef = registry.cards[c.defId];
          if (!cardDef) return false;
          const resolved = resolveCard(c, cardDef);
          if (resolved.isXCost || resolved.unplayable) return false;
          return getEffectiveCardCost(combat, c, cardDef, state) > 0;
        });
        if (eligible.length === 0) {
          fired = false;
          break;
        }
        const chosen = rng.pick(eligible);
        chosen.turnCostOverride = 0;
        const chosenDef = registry.cards[chosen.defId];
        const chosenName = chosenDef ? resolveCard(chosen, chosenDef).name : chosen.defId;
        combat.log.push(`${def.name}: ${chosenName} costs 0 this turn.`);
        break;
      }
      case 'power_heal': {
        if (combat.result !== 'ongoing' || state.hp <= 0) {
          fired = false;
          break;
        }
        const healed = healPlayerInCombat(state, combat, val, registry);
        gainPlayerBlock(state, combat, val, registry, rng);
        combat.log.push(
          healed > 0
            ? `${def.name}: Healed ${healed} HP and gained +${val} Block.`
            : `${def.name}: +${val} Block.`,
        );
        break;
      }
    }
    if (fired) {
      pushVfx(state, combat, { kind: 'relic_proc', relicId: def.id });
    }
  }
}

function handleEnemyDeath(
  state: GameState,
  combat: CombatState,
  enemy: EnemyInstance,
  registry: ContentRegistry,
  rng: SeededRng,
): void {
  combat.log.push(`${enemy.name} was slain!`);
  triggerRelics(state, combat, registry, rng, 'onEnemyKilled');
  // Silent Corpse Explosion: when this enemy dies (including via Doom/Poison!), deal its Max HP to ALL other living enemies!
  const ce = enemy.statuses.corpse_explosion ?? 0;
  if (ce > 0) {
    delete enemy.statuses.corpse_explosion;
    const blast = enemy.maxHp * ce;
    combat.log.push(`Corpse Explosion detonated for ${blast} damage!`);
    for (const other of combat.enemies) {
      if (other.hp > 0 && other.uid !== enemy.uid) {
        applyDamageToEnemy(state, combat, other, blast, false, registry, rng, 'venom', false);
      }
    }
  }
}

function applyDamageToEnemy(
  state: GameState,
  combat: CombatState,
  enemy: EnemyInstance,
  rawDamage: number,
  ignoreBlock: boolean,
  registry: ContentRegistry,
  rng: SeededRng,
  vfxStyle: AttackVfxStyle = 'slash',
  isAttack = false,
): number {
  if (enemy.hp <= 0) return 0;
  let remaining = Math.max(0, rawDamage);
  let blocked = 0;
  if (!ignoreBlock && enemy.block > 0) {
    blocked = Math.min(enemy.block, remaining);
    enemy.block -= blocked;
    remaining -= blocked;
  }
  let bootBoosted = false;
  if (
    isAttack &&
    remaining > 0 &&
    !(enemy.defId === 'boss_corrupt_heart' && combat.heartDamageThisTurn >= 200)
  ) {
    const bootInst = getEquippedRelics(state).find((r) => r.defId === 'the_boot');
    if (bootInst) {
      const bootDef = registry.relics[bootInst.defId];
      if (bootDef) {
        const bootVal = getTheBootMinDamage(bootInst.copies);
        if (remaining < bootVal) {
          const prevRemaining = remaining;
          remaining = bootVal;
          bootBoosted = true;
          pushVfx(state, combat, { kind: 'relic_proc', relicId: bootDef.id });
          combat.log.push(
            `${bootDef.name}: Increased unblocked Attack damage from ${prevRemaining} to ${bootVal}.`,
          );
        }
      }
    }
  }
  // Corrupt Heart Invincible Cap: max 200 HP damage taken per turn!
  if (enemy.defId === 'boss_corrupt_heart' && remaining > 0) {
    const allowed = Math.max(0, 200 - combat.heartDamageThisTurn);
    remaining = Math.min(remaining, allowed);
    combat.heartDamageThisTurn += remaining;
  }
  const actualHpLoss = Math.min(enemy.hp, remaining);
  enemy.hp -= actualHpLoss;
  const diedFromHit = enemy.hp <= 0;
  pushVfx(state, combat, {
    kind: 'slash',
    sourceId: 'player',
    targetId: enemy.uid,
    vfxStyle,
    value: bootBoosted ? blocked + remaining : rawDamage,
  });

  // Watcher Talk to the Hand: gain Block on every Attack hit (even if blocked by enemy Block)!
  const tth = enemy.statuses.talk_to_the_hand ?? 0;
  if (tth > 0 && isAttack) {
    gainPlayerBlock(state, combat, tth, registry, rng);
  }

  // Silent Envenom: apply Poison whenever an Attack deals unblocked HP damage to a living enemy
  const envenomStacks = combat.playerStatuses.envenom ?? 0;
  if (isAttack && actualHpLoss > 0 && enemy.hp > 0 && envenomStacks > 0) {
    const applied = applyEnemyStatus(state, combat, enemy, 'poison', envenomStacks, registry, rng);
    if (applied) {
      pushVfx(state, combat, { kind: 'poison', targetId: enemy.uid, value: envenomStacks });
    } else {
      combat.log.push(`${enemy.name}'s Artifact blocked Envenom's Poison!`);
    }
  }

  // Handle enemy death BEFORE Thorns->Inferno can kill remaining enemies and end combat
  if (diedFromHit) {
    handleEnemyDeath(state, combat, enemy, registry, rng);
  }

  // Enemy Thorns: attacking a thorny enemy (e.g., Guardian, Doormaker, Spiny Toad) retaliates!
  const enemyThorns = enemy.statuses.thorns ?? 0;
  if (isAttack && enemyThorns > 0 && state.hp > 0 && combat.result === 'ongoing') {
    applyDamageToPlayer(
      state,
      combat,
      enemyThorns,
      { isThorns: true, attackerEnemy: enemy },
      registry,
      rng,
    );
  }

  return actualHpLoss;
}

function triggerInferno(
  state: GameState,
  combat: CombatState,
  registry: ContentRegistry,
  rng: SeededRng,
): void {
  const infernoDmg = combat.playerStatuses.inferno ?? 0;
  if (infernoDmg <= 0 || combat.result !== 'ongoing') return;
  let hitAny = false;
  for (const enemy of combat.enemies) {
    if (enemy.hp > 0) {
      hitAny = true;
      applyDamageToEnemy(state, combat, enemy, infernoDmg, false, registry, rng, 'fire', false);
    }
  }
  if (hitAny) {
    combat.log.push(`Inferno dealt ${infernoDmg} damage to ALL enemies!`);
    checkCombatEnd(state, combat, registry, rng);
  }
}

function applyTungstenRodReduction(
  state: GameState,
  combat: CombatState,
  amount: number,
  registry: ContentRegistry,
): number {
  if (amount <= 0) return 0;
  const tungstenInst = getEquippedRelics(state).find((r) => r.defId === 'tungsten_rod');
  if (!tungstenInst) return amount;
  const tungstenDef = registry.relics[tungstenInst.defId];
  const reduction = tungstenDef ? getRelicValue(tungstenDef, tungstenInst.copies) : 1;
  if (reduction <= 0) return amount;
  const reduced = Math.max(0, amount - reduction);
  pushVfx(state, combat, { kind: 'relic_proc', relicId: tungstenInst.defId });
  combat.log.push(
    `${tungstenDef?.name ?? 'Tungsten Rod'}: Reduced HP loss from ${amount} to ${reduced}.`,
  );
  return reduced;
}

function applyBeatingRemnantCap(
  state: GameState,
  combat: CombatState,
  amount: number,
  registry: ContentRegistry,
): number {
  if (amount <= 0) return 0;
  const remnantInst = getEquippedRelics(state).find((r) => r.defId === 'beating_remnant');
  if (!remnantInst) return amount;
  const remnantDef = registry.relics[remnantInst.defId];
  const turnCap = remnantDef
    ? getRelicValue(remnantDef, remnantInst.copies)
    : getBeatingRemnantCap(remnantInst.copies);
  const lostSoFar = combat.hpLostThisTurn ?? 0;
  const remainingCap = Math.max(0, turnCap - lostSoFar);
  if (amount <= remainingCap) return amount;
  const capped = remainingCap;
  pushVfx(state, combat, { kind: 'relic_proc', relicId: remnantInst.defId });
  combat.log.push(
    `${remnantDef?.name ?? 'Beating Remnant'}: Capped HP loss from ${amount} to ${capped} (turn limit ${turnCap}).`,
  );
  return capped;
}

function applyDamageToPlayer(
  state: GameState,
  combat: CombatState,
  rawDamage: number,
  opts: {
    isStatusDamage?: boolean;
    isThorns?: boolean;
    isBurn?: boolean;
    isBeatOfDeath?: boolean;
    attackerEnemy?: EnemyInstance;
  },
  registry: ContentRegistry,
  rng: SeededRng,
): number {
  const isNonAttack = Boolean(opts.isThorns || opts.isBurn || opts.isBeatOfDeath);
  let dmg = Math.max(0, rawDamage);
  let blocked = 0;
  if (opts.isStatusDamage) {
    const wardRed = computeStatusDamageReduction(state.attributes);
    dmg = Math.max(0, Math.floor(dmg * (1 - wardRed)));
  } else {
    if (!isNonAttack) {
      if (combat.stance === 'wrath') {
        dmg = Math.floor(dmg * 2);
      }
      if ((combat.playerStatuses.vulnerable ?? 0) > 0) {
        dmg = applyPlayerVulnerableDamageIncrease(dmg, state, registry);
      }
      if ((combat.playerStatuses.colossus ?? 0) > 0 && (opts.attackerEnemy?.statuses.vulnerable ?? 0) > 0) {
        dmg = Math.floor(dmg * 0.5);
      }
    }
    if ((combat.playerStatuses.intangible ?? 0) > 0 && dmg > 1) {
      dmg = 1;
    }
    if (combat.block > 0) {
      blocked = Math.min(combat.block, dmg);
      combat.block -= blocked;
      dmg -= blocked;
    }
    // Necrobinder Osty Companion (synced with bone_armor) intercepts remaining enemy attack damage before HP!
    const ostyPool = Math.max(combat.ostyHp, combat.playerStatuses.bone_armor ?? 0);
    if (dmg > 0 && ostyPool > 0) {
      const absorbed = Math.min(ostyPool, dmg);
      combat.ostyHp = Math.max(0, ostyPool - absorbed);
      if (combat.ostyHp > 0) {
        combat.playerStatuses.bone_armor = combat.ostyHp;
      } else {
        delete combat.playerStatuses.bone_armor;
      }
      blocked += absorbed;
      dmg -= absorbed;
      combat.log.push(`Marrow intercepted ${absorbed} damage (${combat.ostyHp} Marrow HP left).`);
    }
    // Torii: reduce 2..5 unblocked Attack damage (after Block/Osty/Intangible) to 1 (before Buffer / Tungsten Rod).
    if (!isNonAttack && dmg >= 2) {
      const toriiInst = getEquippedRelics(state).find((r) => r.defId === 'torii');
      if (toriiInst) {
        const toriiDef = registry.relics[toriiInst.defId];
        const maxToriiDmg = toriiDef ? getRelicValue(toriiDef, toriiInst.copies) : 5;
        if (dmg <= maxToriiDmg) {
          const prevDmg = dmg;
          dmg = 1;
          pushVfx(state, combat, { kind: 'relic_proc', relicId: toriiInst.defId });
          combat.log.push(
            `${toriiDef?.name ?? 'Torii'}: Reduced unblocked Attack damage from ${prevDmg} to 1.`,
          );
        }
      }
    }
  }

  const attackerName = opts.isBurn
    ? 'Burn'
    : opts.isBeatOfDeath
      ? 'Beat of Death'
      : opts.attackerEnemy?.name ?? 'Enemy';
  if (blocked > 0 && dmg === 0) {
    pushVfx(state, combat, {
      kind: 'blocked_hit',
      sourceId: opts.attackerEnemy?.uid,
      targetId: 'player',
      blocked,
      value: 0,
    });
    combat.log.push(
      opts.isBurn || opts.isBeatOfDeath
        ? `Blocked ${attackerName} (${blocked} dmg absorbed)!`
        : `Blocked ${attackerName}'s attack (${blocked} dmg absorbed)!`,
    );
  } else if (dmg > 0) {
    // Defect Buffer: prevent the next time you would lose HP!
    if ((combat.playerStatuses.buffer ?? 0) > 0) {
      addStatus(combat.playerStatuses, 'buffer', -1);
      pushVfx(state, combat, {
        kind: 'blocked_hit',
        sourceId: opts.attackerEnemy?.uid,
        targetId: 'player',
        blocked: dmg,
        value: 0,
      });
      combat.log.push(`Buffer prevented ${dmg} HP loss!`);
      dmg = 0;
    } else {
      dmg = applyTungstenRodReduction(state, combat, dmg, registry);
      dmg = applyBeatingRemnantCap(state, combat, dmg, registry);
      const prevHp = state.hp;
      if (dmg > 0) {
        state.hp = Math.max(0, state.hp - dmg);
      }
      const actualLost = prevHp - state.hp;
      if (actualLost > 0) {
        combat.hpLostCountThisCombat = (combat.hpLostCountThisCombat ?? 0) + 1;
        combat.hpLostThisTurn = (combat.hpLostThisTurn ?? 0) + actualLost;
        // Plated Armor loses 1 stack when taking unblocked attack HP damage (not status/thorns/burn)!
        if (!opts.isStatusDamage && !isNonAttack && (combat.playerStatuses.plated_armor ?? 0) > 0) {
          addStatus(combat.playerStatuses, 'plated_armor', -1);
        }
      }
      if (opts.isBurn && actualLost > 0 && (combat.playerStatuses.rupture ?? 0) > 0) {
        const rup = combat.playerStatuses.rupture!;
        addStatus(combat.playerStatuses, 'strength', rup);
        combat.log.push(`Rupture granted +${rup} Strength!`);
      }
      if (blocked > 0) {
        pushVfx(state, combat, {
          kind: 'block_break',
          sourceId: opts.attackerEnemy?.uid,
          targetId: 'player',
          blocked,
        });
      }
      if (dmg > 0) {
        pushVfx(state, combat, {
          kind: 'hit_player',
          sourceId: opts.attackerEnemy?.uid,
          targetId: 'player',
          value: dmg,
          blocked,
        });
        if (!opts.isStatusDamage) {
          if (opts.isThorns) {
            combat.log.push(
              blocked > 0
                ? `${attackerName}'s Thorns dealt ${dmg} HP (blocked ${blocked}).`
                : `${attackerName}'s Thorns dealt ${dmg} damage!`,
            );
          } else {
            combat.log.push(
              blocked > 0
                ? `${attackerName} hit for ${dmg} HP (blocked ${blocked}).`
                : `${attackerName} dealt ${dmg} damage!`,
            );
          }
        }
      }
      if (state.hp <= 0) {
        checkCombatEnd(state, combat, registry, rng);
      }
      if (actualLost > 0 && state.hp > 0 && combat.result === 'ongoing') {
        syncRedSkull(state, combat, registry);
        triggerRelics(state, combat, registry, rng, 'onHpLost');
      }
      const isPlayerTurnDamage = Boolean(
        opts.isBurn || opts.isThorns || opts.isBeatOfDeath || opts.isStatusDamage,
      );
      if (isPlayerTurnDamage && actualLost > 0 && state.hp > 0 && (combat.playerStatuses.inferno ?? 0) > 0) {
        triggerInferno(state, combat, registry, rng);
      }
    }
  }

  // Thorns and Flame Barrier retaliate on ALL enemy attacks (never on Thorns/Burn/Beat of Death!)
  if (opts.attackerEnemy && !opts.isStatusDamage && !isNonAttack && opts.attackerEnemy.hp > 0 && state.hp > 0 && combat.result === 'ongoing') {
    triggerRelics(state, combat, registry, rng, 'onTakeDamage');
    const thorns = (combat.playerStatuses.thorns ?? 0) + (combat.playerStatuses.flame_barrier ?? 0);
    if (thorns > 0 && opts.attackerEnemy.hp > 0) {
      applyDamageToEnemy(state, combat, opts.attackerEnemy, thorns, false, registry, rng, 'fire', false);
    }
  }
  return dmg;
}

const OPTIONAL_BOSS_SOUL_SCALES = [3.5, 4.0, 4.5, 5.0, 6.0, 6.5] as const;
const GATE_BOSS_SOUL_SCALES = [4.5, 5.0, 6.0, 7.0, 8.0, 9.0] as const;

/**
 * Computes the level-scaled Soul payout multiplier (in multiples of current +1 level cost)
 * for any combat node so rewards stay monotonically ordered in every region:
 * Minion < Dense Elite < Soul-Bounty Elite < Optional Boss < Gatekeeper Boss < Final Boss.
 */
export function getCombatSoulScale(
  nodeId: string,
  areaIndex: number,
  isBoss: boolean,
  isElite: boolean,
  nodeSoulBountyScale?: number,
): number {
  const clamped = Math.max(0, Math.min(5, areaIndex));
  if (isBoss) {
    if (nodeId === 'gl_corrupt_heart') return 12.0;
    if (GATE_BOSS_UNLOCK_LABELS[nodeId]) return GATE_BOSS_SOUL_SCALES[clamped];
    return OPTIONAL_BOSS_SOUL_SCALES[clamped];
  }
  if (nodeSoulBountyScale && nodeSoulBountyScale > 0) {
    return nodeSoulBountyScale;
  }
  if (isElite) {
    return Number((1.8 + clamped * 0.25).toFixed(2));
  }
  return Number((0.45 + clamped * 0.08).toFixed(2));
}

function checkCombatEnd(
  state: GameState,
  combat: CombatState,
  registry: ContentRegistry,
  rng: SeededRng,
): void {
  if (combat.result !== 'ongoing') return;

  if (state.hp <= 0) {
    const lizardTail = getEquippedRelics(state).find(
      (r) => r.defId === 'lizard_tail' && r.used !== true,
    );
    if (lizardTail) {
      lizardTail.used = true;
      state.hp = Math.max(1, Math.floor(state.maxHp * 0.5));
      const def = registry.relics[lizardTail.defId];
      pushVfx(state, combat, { kind: 'relic_proc', relicId: lizardTail.defId });
      pushVfx(state, combat, { kind: 'heal', targetId: 'player', value: state.hp });
      combat.log.push(`${def?.name ?? 'Shedded Tail'}: Revived with ${state.hp} HP!`);
      syncRedSkull(state, combat, registry);
    }
  }

  if (state.hp <= 0) {
    combat.result = 'defeat';
    state.stats.deaths += 1;
    // Classic Dark Souls Bloodstain: drop all unspent souls at death node (replaces previous bloodstain)
    if (state.souls > 0) {
      state.bloodstain = {
        nodeId: combat.nodeId,
        souls: state.souls,
      };
      state.souls = 0;
    } else {
      state.bloodstain = null;
    }
    state.screen = 'death';
    return;
  }

  const allDead = combat.enemies.every((e) => e.hp <= 0);
  if (allDead) {
    combat.result = 'victory';
    state.stats.battlesWon += 1;
    triggerRelics(state, combat, registry, rng, 'onBattleEnd');
    // Defect Self Repair: heal at end of combat!
    const selfRepair = combat.playerStatuses.self_repair ?? 0;
    if (selfRepair > 0) {
      const healed = healPlayerInCombat(state, combat, selfRepair, registry, { syncSkull: false });
      if (healed > 0) {
        combat.log.push(`Self Repair restored ${healed} HP.`);
      }
    }

    const node = state.map.nodes[combat.nodeId];
    const alreadyCleared = Boolean(node?.cleared);
    const areaIndex = Math.max(0, Math.min(5, node?.areaIndex ?? 0));
    const ngMult = 1 + state.ngPlus * 0.4;
    const luckMult = computeSoulsMultiplier(state.attributes);
    const rawEnemySouls = combat.enemies.reduce((acc, e) => acc + e.soulsReward, 0);
    const soulScale = getCombatSoulScale(
      combat.nodeId,
      areaIndex,
      combat.isBoss,
      combat.isElite,
      node?.soulBountyScale,
    );
    const baseSouls = Math.max(
      rawEnemySouls,
      computeLevelScaledSouls(state, soulScale, rawEnemySouls),
    );
    const soulsGained = Math.round(baseSouls * ngMult * luckMult);
    state.souls += soulsGained;
    state.stats.soulsEarned += soulsGained;

    // Recover bloodstain if this was the death node!
    let recoveredBloodstainSouls = 0;
    if (state.bloodstain && state.bloodstain.nodeId === combat.nodeId) {
      recoveredBloodstainSouls = state.bloodstain.souls;
      state.souls += recoveredBloodstainSouls;
      state.bloodstain = null;
    }

    // Mark node cleared & inactive
    if (node) {
      node.cleared = true;
      node.active = false;
    }

    // Check if defeating this gate boss unseals the next region or final sanctum
    const regionUnlockedLabel = GATE_BOSS_UNLOCK_LABELS[combat.nodeId];

    // Generate card reward choices strictly from the selected character's class pool (+ colorless),
    // prioritizing class-matching cards from the defeated enemies' fixed drop tables!
    const enemyDropSet = new Set<string>();
    for (const enemy of combat.enemies) {
      for (const cid of enemy.dropCardIds ?? []) {
        const cdef = registry.cards[cid];
        if (cdef && isCardInClassPool(state.classId, cdef)) enemyDropSet.add(cid);
      }
    }
    const classPoolAll = Object.values(registry.cards).filter((c) =>
      isCardInClassPool(state.classId, c),
    );
    const tierFiltered = classPoolAll.filter((c) => {
      if (combat.isBoss) return c.rarity === 'rare' || c.rarity === 'uncommon';
      if (combat.isElite) return c.rarity === 'uncommon' || c.rarity === 'rare';
      return c.rarity === 'common' || c.rarity === 'uncommon';
    });
    const cardChoiceCount = getCardRewardChoiceCount(state, registry);
    const fallbackPool = (tierFiltered.length >= cardChoiceCount ? tierFiltered : classPoolAll)
      .map((c) => c.id)
      .filter((id) => !enemyDropSet.has(id));

    const cardChance =
      combat.isBoss || combat.isElite ? 1.0 : computeMinionCardDropChance(state.attributes);
    const cardChoices: string[] = [];
    if (rng.chance(cardChance) && (enemyDropSet.size > 0 || fallbackPool.length > 0)) {
      const primaryShuffled = rng.shuffle(Array.from(enemyDropSet));
      for (const cid of primaryShuffled) {
        if (cardChoices.length >= cardChoiceCount) break;
        cardChoices.push(cid);
      }
      if (cardChoices.length < cardChoiceCount) {
        const extraShuffled = rng.shuffle(fallbackPool);
        for (const cid of extraShuffled) {
          if (cardChoices.length >= cardChoiceCount) break;
          cardChoices.push(cid);
        }
      }
    }

    // Relic drop check (duplicates allowed — they upgrade owned relics!)
    const relicPool = Object.values(registry.relics).filter(
      (r) =>
        r.rarity !== 'starter' &&
        (combat.isBoss || r.rarity !== 'boss') &&
        (!r.classId || r.classId === state.classId) &&
        (!r.pool || r.pool === 'standard' || (combat.isBoss && r.pool === 'boss')) &&
        (!r.replacesRelicId || state.relics.some((x) => x.defId === r.replacesRelicId)),
    );
    const isRepeatBountyElite = combat.isElite && !combat.isBoss && alreadyCleared;
    const relicChance = combat.isBoss
      ? 1.0
      : combat.isElite
        ? isRepeatBountyElite
          ? 0.2
          : 1.0
        : computeMinionRelicDropChance(state.attributes);
    const dropCount =
      combat.isElite && !combat.isBoss && !isRepeatBountyElite
        ? getEliteRelicDropCount(state, registry)
        : 1;
    let relicDropId: string | null = null;
    const extraRelicDrops: RewardRelicDrop[] = [];
    if (rng.chance(relicChance) && relicPool.length > 0) {
      const filtered = combat.isBoss
        ? relicPool.filter((r) => r.rarity === 'boss' || r.rarity === 'rare')
        : relicPool;
      const candidatePool = filtered.length > 0 ? filtered : relicPool;
      const remaining = [...candidatePool];
      for (let i = 0; i < dropCount && remaining.length > 0; i++) {
        const picked = rng.pick(remaining);
        if (i === 0) {
          relicDropId = picked.id;
        } else {
          extraRelicDrops.push({
            relicDropId: picked.id,
            relicClaimed: false,
          });
        }
        const idx = remaining.findIndex((r) => r.id === picked.id);
        if (idx !== -1) remaining.splice(idx, 1);
      }
      if (dropCount > 1 && extraRelicDrops.length > 0) {
        const blackStarDef = registry.relics['black_star'];
        pushVfx(state, combat, { kind: 'relic_proc', relicId: 'black_star' });
        combat.log.push(
          `${blackStarDef?.name ?? 'Black Star'}: Elite dropped ${1 + extraRelicDrops.length} Relics!`,
        );
      }
    }

    // Boss grants +1 Relic Equip slot!
    let relicPouchGained = false;
    if (combat.isBoss) {
      state.stats.bossesSlain += 1;
      if (state.maxRelicEquip < 8) {
        state.maxRelicEquip += 1;
        relicPouchGained = true;
      }
    }

    const reward: RewardState = {
      sourceNodeId: combat.nodeId,
      soulsGained,
      recoveredBloodstainSouls,
      cardChoices,
      cardClaimed: cardChoices.length === 0,
      relicDropId,
      relicClaimed: relicDropId === null,
      ...(extraRelicDrops.length > 0 ? { extraRelicDrops } : {}),
      relicPouchGained,
      regionUnlockedLabel,
      isBoss: combat.isBoss,
    };

    state.reward = reward;
    state.screen = 'reward';
  }
}

export function startCombat(
  state: GameState,
  node: MapNode,
  registry: ContentRegistry,
): GameState {
  const rng = new SeededRng(state.rngState);
  const ngScale = 1 + state.ngPlus * 0.35;

  const enemyIds = node.enemyIds && node.enemyIds.length > 0 ? node.enemyIds : ['hollow_soldier'];
  const enemies: EnemyInstance[] = enemyIds.map((eid) => {
    const def = registry.enemies[eid] ?? Object.values(registry.enemies)[0];
    const scaledHp = Math.round(def.maxHp * ngScale);
    return {
      uid: nextUid(state, 'enemy'),
      defId: def.id,
      name: def.name,
      tier: def.tier,
      hp: scaledHp,
      maxHp: scaledHp,
      block: 0,
      statuses: def.startStatuses ? { ...def.startStatuses } : {},
      intentIndex: 0,
      currentIntent: { ...def.pattern[0] },
      soulsReward: def.soulsReward,
      dropCardIds: [...(def.dropCardIds ?? [])],
      glyph: def.glyph,
    };
  });

  // Clone deck into draw pile, checking RESOLVED innate (fixes upgraded After Image+ and Chill+!)
  // Also treat cards pinned by equipped Bottled relics as Innate.
  const deckCopy: CardInstance[] = state.deck.map((c) => ({ ...c }));
  const equippedBottledRelics = getEquippedRelics(state).filter((r) => Boolean(r.bottledCardUid));
  const bottledUids = new Set(
    equippedBottledRelics
      .map((r) => r.bottledCardUid)
      .filter((uid): uid is string => Boolean(uid)),
  );
  const isCardInnate = (c: CardInstance) => {
    if (bottledUids.has(c.uid)) return true;
    const d = registry.cards[c.defId];
    return d ? resolveCard(c, d).innate : false;
  };
  const innateCards = deckCopy.filter(isCardInnate);
  const normalCards = deckCopy.filter((c) => !isCardInnate(c));
  const drawPile = [...rng.shuffle(normalCards), ...rng.shuffle(innateCards)];

  const maxEnergy = computeBaseEnergy(state.attributes);
  const combat: CombatState = {
    nodeId: node.id,
    isElite: node.type === 'elite',
    isBoss: node.type === 'boss',
    turn: 0,
    energy: maxEnergy,
    maxEnergy,
    block: computeStartingBlock(state.attributes),
    stance: 'none',
    playerStatuses: state.classId === 'necrobinder' ? { bone_armor: 10 } : {},
    // Class-locked mechanics: only Defect uses Arcane Orb conduits (3 slots); other classes have 0.
    orbSlots: state.classId === 'defect' ? 3 : 0,
    orbs: [],
    stars: 0,
    ostyHp: state.classId === 'necrobinder' ? 10 : 0,
    clawBonus: 0,
    frostChanneledThisCombat: 0,
    lightningChanneledThisCombat: 0,
    echoFormUsedThisTurn: false,
    necronomiconUsedThisTurn: false,
    firstCardBlockUsedThisTurn: false,
    timeEaterCounter: 0,
    heartDamageThisTurn: 0,
    drawPile,
    hand: [],
    discardPile: [],
    exhaustPile: [],
    enemies,
    attacksPlayedThisTurn: 0,
    skillsPlayedThisTurn: 0,
    cardsPlayedThisTurn: 0,
    playedTypesThisTurn: { attack: false, skill: false, power: false },
    discardedThisTurn: 0,
    lastCardType: null,
    mantraGainedThisCombat: 0,
    nextTurnEnergy: 0,
    nextTurnDraw: 0,
    nextTurnBlock: 0,
    extraDrawTriggered: false,
    centennialPuzzleTriggered: false,
    redSkullActive: false,
    hpLostCountThisCombat: 0,
    hpLostThisTurn: 0,
    exhaustedCountThisCombat: 0,
    pendingChoice: null,
    slyQueue: [],
    nightmareQueue: [],
    log: [`Entered combat at ${node.name}.`],
    vfxQueue: [],
    result: 'ongoing',
  };

  const innateStr = computeInnateStrength(state.attributes);
  if (innateStr > 0) {
    addStatus(combat.playerStatuses, 'strength', innateStr);
  }

  state.combat = combat;
  state.screen = 'combat';

  // Philosopher's Stone authentic StS Boss Relic drawback: ALL enemies start combat with +1 Strength!
  if (getEquippedRelics(state).some((r) => r.defId === 'philosophers_stone')) {
    for (const enemy of combat.enemies) {
      addStatus(enemy.statuses, 'strength', 1);
    }
    combat.log.push("Philosopher's Stone: All enemies gained +1 Strength!");
  }

  // Mark of Pain authentic StS Boss Relic drawback: shuffle 2 Wounds into draw pile at combat start!
  if (getEquippedRelics(state).some((r) => r.defId === 'mark_of_pain')) {
    const maxInsertIdx = Math.max(0, combat.drawPile.length - innateCards.length);
    for (let i = 0; i < 2; i++) {
      const idx = rng.int(0, maxInsertIdx);
      combat.drawPile.splice(idx, 0, {
        uid: nextUid(state, 'tmpcard'),
        defId: 'wound',
        upgrades: 0,
      });
    }
    pushVfx(state, combat, { kind: 'relic_proc', relicId: 'mark_of_pain' });
    combat.log.push('Mark of Pain: Shuffled 2 Wounds into your draw pile!');
  }

  if ((state.nextCombatBonusBlock ?? 0) > 0) {
    const bonusBlock = state.nextCombatBonusBlock ?? 0;
    state.nextCombatBonusBlock = 0;
    gainPlayerBlock(state, combat, bonusBlock, registry, rng);
    pushVfx(state, combat, { kind: 'relic_proc', relicId: 'regal_pillow' });
    combat.log.push(`Regal Pillow: +${bonusBlock} Block.`);
  }

  // Divine Destiny: gain 4 Stars at the start of combat (+val turn-start Stars fires in onTurnStart)
  if (getEquippedRelics(state).some((r) => r.defId === 'divine_destiny')) {
    combat.stars += 4;
    pushVfx(state, combat, { kind: 'relic_proc', relicId: 'divine_destiny' });
    combat.log.push('Sovereign Mandate: +4 Stars.');
  }

  // Snecko Eye authentic StS Boss Relic: start each combat Confused (before Turn 1 draw!)
  if (getEquippedRelics(state).some((r) => r.defId === 'snecko_eye')) {
    addStatus(combat.playerStatuses, 'confused', 1, true);
    pushVfx(state, combat, { kind: 'relic_proc', relicId: 'snecko_eye' });
    pushVfx(state, combat, {
      kind: 'status_applied',
      targetId: 'player',
      status: 'confused',
      value: 1,
    });
    combat.log.push('Basilisk Lens: You are Confused!');
  }

  triggerRelics(state, combat, registry, rng, 'onBattleStart');
  // Combat-start sustain bonuses for upgraded post-combat healing relics
  for (const inst of getEquippedRelics(state)) {
    const def = registry.relics[inst.defId];
    if (!def) continue;
    if (inst.defId === 'burning_blood') {
      gainPlayerBlock(state, combat, 6, registry, rng);
      pushVfx(state, combat, { kind: 'relic_proc', relicId: inst.defId });
      combat.log.push(`${def.name}: +6 Block.`);
    } else if (inst.defId === 'black_blood') {
      addStatus(combat.playerStatuses, 'strength', 2);
      pushVfx(state, combat, { kind: 'relic_proc', relicId: inst.defId });
      combat.log.push(`${def.name}: +2 Strength.`);
    } else if (inst.defId === 'eternal_feather') {
      const featherBlock = getEternalFeatherHeal(inst.copies, state.deck.length);
      if (featherBlock > 0) {
        gainPlayerBlock(state, combat, featherBlock, registry, rng);
        pushVfx(state, combat, { kind: 'relic_proc', relicId: inst.defId });
        combat.log.push(`${def.name}: +${featherBlock} Block (${state.deck.length} cards in deck).`);
      }
    }
  }
  beginPlayerTurn(state, combat, registry, rng, innateCards.length);

  for (const inst of equippedBottledRelics) {
    const bottledInHand = combat.hand.find((c) => c.uid === inst.bottledCardUid);
    if (bottledInHand) {
      const relicDef = registry.relics[inst.defId];
      const cardDef = registry.cards[bottledInHand.defId];
      pushVfx(state, combat, { kind: 'relic_proc', relicId: inst.defId });
      combat.log.push(
        `${relicDef?.name ?? 'Bottled Relic'}: ${cardDef?.name ?? bottledInHand.defId} started in your opening hand.`,
      );
    }
  }

  state.rngState = rng.getState();
  return state;
}

function beginPlayerTurn(
  state: GameState,
  combat: CombatState,
  registry: ContentRegistry,
  rng: SeededRng,
  minTurn1Draw = 0,
): void {
  combat.turn += 1;
  // Preserve Turn 1 onBattleStart Energy (e.g. Ember Prism) and starting Block (Endurance / Iron Bulwark)
  if (combat.turn > 1) {
    // Flame Barrier & Colossus expire at start of next player turn
    delete combat.playerStatuses.flame_barrier;
    delete combat.playerStatuses.colossus;

    // Blasphemy: die at start of next turn!
    if ((combat.playerStatuses.blasphemy ?? 0) > 0) {
      delete combat.playerStatuses.blasphemy;
      state.hp = 0;
      combat.log.push('Blasphemy claimed your life!');
      checkCombatEnd(state, combat, registry, rng);
      if (combat.result !== 'ongoing') return;
    }

    const baseEnergy = Math.max(0, combat.maxEnergy - (combat.playerStatuses.fasting ?? 0));
    const iceCream = getEquippedRelics(state).find((r) => r.defId === 'ice_cream');
    if (iceCream) {
      const conserved = combat.energy;
      combat.energy += baseEnergy;
      if (conserved > 0) {
        const iceCreamDef = registry.relics[iceCream.defId];
        pushVfx(state, combat, { kind: 'relic_proc', relicId: iceCream.defId });
        combat.log.push(`${iceCreamDef?.name ?? 'Frost Chalice'}: Conserved ${conserved} Energy.`);
      }
    } else {
      combat.energy = baseEnergy;
    }
    // Ironclad Berserk: +1 Energy at start of each turn
    const berserk = combat.playerStatuses.berserk ?? 0;
    if (berserk > 0) {
      combat.energy += berserk;
    }
    // Defect innate core: auto-channel 1 Lightning orb at start of Turn 2+ (Turn 1 handled by Cracked Core)
    if (state.classId === 'defect' && combat.orbSlots > 0) {
      channelOrb(state, combat, 'lightning', registry, rng);
      combat.log.push('Core Surge: Auto-channeled 1 Lightning orb.');
    }
    // Defect Tesla Coil: Channel Lightning at start of each turn
    const tesla = combat.playerStatuses.tesla_coil ?? 0;
    for (let ti = 0; ti < tesla; ti++) {
      channelOrb(state, combat, 'lightning', registry, rng);
    }
    // Plasma orbs grant +1 Energy at start of each turn
    for (const orb of combat.orbs) {
      if (orb.type === 'plasma') combat.energy += 1;
    }
    if ((combat.playerStatuses.barricade ?? 0) <= 0 && (combat.playerStatuses.blur ?? 0) <= 0) {
      const calipers = getEquippedRelics(state).find((r) => r.defId === 'calipers');
      if (calipers && combat.block > 0) {
        const calipersDef = registry.relics[calipers.defId];
        const maxLoss = calipersDef
          ? getRelicValue(calipersDef, calipers.copies)
          : getCalipersMaxBlockLoss(calipers.copies);
        const retained = Math.max(0, combat.block - maxLoss);
        if (retained > 0) {
          const lost = combat.block - retained;
          combat.block = retained;
          pushVfx(state, combat, { kind: 'relic_proc', relicId: calipers.defId });
          combat.log.push(
            `${calipersDef?.name ?? 'Calipers'}: Retained ${retained} Block (lost ${lost}).`,
          );
        } else {
          combat.block = 0;
        }
      } else {
        combat.block = 0;
      }
    }
    if ((combat.playerStatuses.blur ?? 0) > 0) {
      addStatus(combat.playerStatuses, 'blur', -1);
    }
    // Biased Cognition: lose Focus each turn; Wraith Form: lose Dexterity each turn
    const bias = combat.playerStatuses.bias ?? 0;
    if (bias > 0) {
      addStatus(combat.playerStatuses, 'focus_orb', -bias, true);
    }
    const wf = combat.playerStatuses.wraith_form ?? 0;
    if (wf > 0) {
      addStatus(combat.playerStatuses, 'dexterity', -wf, true);
    }
    // Apply delayed Next-Turn Energy & Block (Flying Knee, Outmaneuver, Charge Battery, Dodge and Roll)
    if (combat.nextTurnEnergy > 0) {
      combat.energy += combat.nextTurnEnergy;
      combat.log.push(`Next-turn surge: +${combat.nextTurnEnergy} Energy!`);
      combat.nextTurnEnergy = 0;
    }
    if (combat.nextTurnBlock > 0) {
      gainPlayerBlock(state, combat, combat.nextTurnBlock, registry, rng);
      combat.nextTurnBlock = 0;
    }
  }
  combat.attacksPlayedThisTurn = 0;
  combat.skillsPlayedThisTurn = 0;
  combat.cardsPlayedThisTurn = 0;
  combat.playedTypesThisTurn = { attack: false, skill: false, power: false };
  combat.discardedThisTurn = 0;
  combat.lastCardType = null;
  combat.extraDrawTriggered = false;
  combat.echoFormUsedThisTurn = false;
  combat.necronomiconUsedThisTurn = false;
  combat.firstCardBlockUsedThisTurn = false;
  combat.heartDamageThisTurn = 0;
  combat.hpLostThisTurn = 0;

  // Watcher Devotion: gain Mantra at start of turn (Turn 2+)!
  const devotion = combat.playerStatuses.devotion ?? 0;
  if (devotion > 0 && combat.turn > 1) {
    addStatus(combat.playerStatuses, 'mantra', devotion);
    combat.mantraGainedThisCombat += devotion;
    if ((combat.playerStatuses.mantra ?? 0) >= 10) {
      combat.playerStatuses.mantra = (combat.playerStatuses.mantra ?? 10) - 10;
      if (combat.playerStatuses.mantra <= 0) delete combat.playerStatuses.mantra;
      const prevStance = combat.stance;
      if (prevStance === 'calm') combat.energy += 2;
      combat.stance = 'divinity';
      combat.energy += 3;
      if (prevStance !== 'divinity') {
        const mf = combat.playerStatuses.mental_fortress ?? 0;
        if (mf > 0) gainPlayerBlock(state, combat, mf, registry, rng);
        for (let i = combat.discardPile.length - 1; i >= 0; i--) {
          if (combat.hand.length >= 10) break;
          if (combat.discardPile[i].defId === 'wa_flurry_of_blows') {
            const [flurry] = combat.discardPile.splice(i, 1);
            combat.hand.push(flurry);
          }
        }
      }
      combat.log.push('Devotion Canticle reached 10: Entered DIVINITY!');
    }
  }

  // Watcher Deva Form: gain escalating Energy each turn!
  const deva = combat.playerStatuses.deva ?? 0;
  if (deva > 0 && combat.turn > 1) {
    combat.energy += deva;
    addStatus(combat.playerStatuses, 'deva', 1);
  }

  // Player turn-start statuses
  const ritual = combat.playerStatuses.ritual ?? 0;
  if (ritual > 0 && combat.turn > 1) {
    addStatus(combat.playerStatuses, 'strength', ritual);
  }
  const noxious = combat.playerStatuses.noxious ?? 0;
  if (noxious > 0) {
    for (const enemy of combat.enemies) {
      if (enemy.hp > 0) addStatus(enemy.statuses, 'poison', noxious);
    }
  }
  if ((combat.playerStatuses.intangible ?? 0) > 0 && combat.turn > 1) {
    addStatus(combat.playerStatuses, 'intangible', -1);
  }
  const regen = combat.playerStatuses.regen ?? 0;
  if (regen > 0 && (combat.turn > 1 || state.hp < state.maxHp)) {
    const healed = healPlayerInCombat(state, combat, regen, registry, { targetId: 'player' });
    addStatus(combat.playerStatuses, 'regen', -1);
    if (healed > 0) {
      combat.log.push(`Regen restored ${healed} HP.`);
    }
  }

  // Player Poison/Bleed tick (mitigated by Ward!)
  const pPoison = combat.playerStatuses.poison ?? 0;
  if (pPoison > 0) {
    const taken = applyDamageToPlayer(state, combat, pPoison, { isStatusDamage: true }, registry, rng);
    addStatus(combat.playerStatuses, 'poison', -1);
    combat.log.push(`Poison dealt ${taken} damage (mitigated by Ward).`);
    checkCombatEnd(state, combat, registry, rng);
    if (combat.result !== 'ongoing') return;
  }
  const pBleed = combat.playerStatuses.bleed ?? 0;
  if (pBleed > 0) {
    const taken = applyDamageToPlayer(state, combat, pBleed, { isStatusDamage: true }, registry, rng);
    addStatus(combat.playerStatuses, 'bleed', -Math.ceil(pBleed / 2));
    combat.log.push(`Bleed dealt ${taken} damage.`);
    checkCombatEnd(state, combat, registry, rng);
    if (combat.result !== 'ongoing') return;
  }

  // Ironclad Brutality: at the start of your turn (Turn 2+), for each stack lose 1 HP and draw 1 card
  const brutality = combat.playerStatuses.brutality ?? 0;
  if (brutality > 0 && combat.turn > 1) {
    for (let bi = 0; bi < brutality; bi++) {
      const hpBefore = state.hp;
      const lost = losePlayerHp(state, combat, 1, registry, rng, { source: 'card' });
      if (combat.result !== 'ongoing') return;
      const actualHpLost = lost ? hpBefore - state.hp : 0;
      drawCards(state, combat, registry, rng, 1);
      combat.log.push(`Brutality: Lost ${actualHpLost} HP, drew 1 card.`);
      if (combat.result !== 'ongoing') return;
    }
  }

  // Ironclad Crimson Mantle: at the start of your turn (Turn 2+), lose crimson_mantle_stacks HP and gain crimson_mantle Block
  const crimsonMantle = combat.playerStatuses.crimson_mantle ?? 0;
  const crimsonMantleStacks = combat.playerStatuses.crimson_mantle_stacks ?? 0;
  if ((crimsonMantle > 0 || crimsonMantleStacks > 0) && combat.turn > 1) {
    let actualHpLost = 0;
    if (crimsonMantleStacks > 0) {
      const hpBefore = state.hp;
      const lost = losePlayerHp(state, combat, crimsonMantleStacks, registry, rng, { source: 'card' });
      if (combat.result !== 'ongoing') return;
      if (lost) {
        actualHpLost = hpBefore - state.hp;
      }
    }
    if (crimsonMantle > 0) {
      gainPlayerBlock(state, combat, crimsonMantle, registry, rng);
    }
    combat.log.push(`Crimson Mantle: Lost ${actualHpLost} HP, gained ${crimsonMantle} Block.`);
    checkCombatEnd(state, combat, registry, rng);
    if (combat.result !== 'ongoing') return;
  }

  // Ironclad Inferno: at the start of your turn (Turn 2+), lose inferno_stacks HP (triggers Inferno & Rupture)
  const infernoStacks = combat.playerStatuses.inferno_stacks ?? 0;
  if (infernoStacks > 0 && combat.turn > 1) {
    losePlayerHp(state, combat, infernoStacks, registry, rng, { source: 'card' });
    if (combat.result !== 'ongoing') return;
  }

  // Phantasmal Killer: if phantasmal > 0, decrement by 1 and activate double_damage = 1 for this turn
  if ((combat.playerStatuses.phantasmal ?? 0) > 0) {
    addStatus(combat.playerStatuses, 'phantasmal', -1);
    combat.playerStatuses.double_damage = 1;
    combat.log.push('Phantasmal Killer: Your Attacks deal double damage this turn!');
  }

  // Nightmare: flush queued copies BEFORE normal drawCards() (overflow >= 10 goes to discardPile)
  if (combat.nightmareQueue && combat.nightmareQueue.length > 0) {
    const entries = combat.nightmareQueue.splice(0);
    for (const entry of entries) {
      if (combat.result !== 'ongoing' || state.hp <= 0) break;
      let toHand = 0;
      let toDiscard = 0;
      for (let i = 0; i < entry.count; i++) {
        if (combat.result !== 'ongoing' || state.hp <= 0) break;
        const copy: CardInstance = {
          uid: nextUid(state, 'tmpcard'),
          defId: entry.defId,
          upgrades: entry.upgrades,
          ...(entry.ancientEmpowered ? { ancientEmpowered: true } : {}),
          ...(entry.freeUntilPlayed ? { freeUntilPlayed: true } : {}),
          ...(entry.combatCostOverride !== undefined
            ? { combatCostOverride: entry.combatCostOverride }
            : {}),
          ...(entry.combatDamageDelta !== undefined
            ? { combatDamageDelta: entry.combatDamageDelta }
            : {}),
        };
        if (combat.hand.length < 10) {
          combat.hand.push(copy);
          toHand += 1;
        } else {
          combat.discardPile.push(copy);
          toDiscard += 1;
        }
        onCombatCardCreated(state, combat, entry.defId, registry, rng);
        if (combat.result !== 'ongoing' || state.hp <= 0) break;
      }
      const cardName = registry.cards[entry.defId]?.name ?? entry.defId;
      if (toDiscard > 0) {
        combat.log.push(
          `Nightmare added ${toHand} ${cardName} to hand and ${toDiscard} to discard pile.`,
        );
      } else if (toHand > 0) {
        combat.log.push(`Nightmare added ${toHand} ${cardName} to your hand.`);
      }
      if (combat.result !== 'ongoing' || state.hp <= 0) break;
    }
    if (combat.result !== 'ongoing' || state.hp <= 0) return;
  }

  // Infinite Blades: at the start of your turn, add infinite_blades Shivs to hand (respecting MAX_HAND = 10)
  const infiniteBlades = combat.playerStatuses.infinite_blades ?? 0;
  if (infiniteBlades > 0) {
    let added = 0;
    for (let i = 0; i < infiniteBlades; i++) {
      if (combat.hand.length >= 10 || combat.result !== 'ongoing' || state.hp <= 0) break;
      combat.hand.push({
        uid: nextUid(state, 'tmpcard'),
        defId: 'shiv',
        upgrades: 0,
      });
      added += 1;
      onCombatCardCreated(state, combat, 'shiv', registry, rng);
      if (combat.result !== 'ongoing' || state.hp <= 0) break;
    }
    if (added > 0) {
      combat.log.push(
        `Infinite Blades added ${added} Shiv${added > 1 ? 's' : ''} to your hand.`,
      );
    }
    if (combat.result !== 'ongoing' || state.hp <= 0) return;
  }

  // Draw 5 (or up to MAX_HAND = 10 Innate cards on Turn 1) + Insight extra draw chance + delayed Next-Turn Draw (Predator)
  let drawCount = combat.turn === 1 ? Math.max(5, Math.min(10, minTurn1Draw)) : 5;
  if (combat.nextTurnDraw > 0) {
    drawCount += combat.nextTurnDraw;
    combat.nextTurnDraw = 0;
  }
  if (rng.chance(computeExtraDrawChance(state.attributes))) {
    drawCount += 1;
    combat.extraDrawTriggered = true;
    combat.log.push('Insight triggered: +1 extra card drawn!');
  }
  drawCards(state, combat, registry, rng, drawCount);
  if (combat.result !== 'ongoing') return;
  triggerRelics(state, combat, registry, rng, 'onTurnStart');
  checkCombatEnd(state, combat, registry, rng);
  if (combat.result !== 'ongoing') return;
  triggerToolsOfTheTrade(state, combat, registry, rng);
  checkCombatEnd(state, combat, registry, rng);
}

function triggerToolsOfTheTrade(
  state: GameState,
  combat: CombatState,
  registry: ContentRegistry,
  rng: SeededRng,
): void {
  const stacks = combat.playerStatuses.tools_of_the_trade ?? 0;
  if (stacks <= 0 || combat.result !== 'ongoing' || state.hp <= 0) return;
  if (combat.pendingChoice) {
    combat.pendingToolsOfTheTrade = stacks;
    return;
  }
  const drawn = drawCards(state, combat, registry, rng, stacks);
  combat.log.push(`Tools of the Trade: Drew ${drawn.length} card(s).`);
  if (combat.result !== 'ongoing' || combat.hand.length === 0) return;
  const discardCount = Math.min(stacks, combat.hand.length);
  if (combat.hand.length <= discardCount) {
    const toDiscard = combat.hand.splice(0);
    for (const c of toDiscard) {
      onCardDiscarded(state, combat, c, registry, rng, 'card');
    }
    combat.log.push(`Tools of the Trade: Discarded ${toDiscard.length} card(s).`);
    drainSlyQueue(state, combat, registry, rng);
    triggerUnceasingTopIfHandEmpty(state, combat, registry, rng);
  } else {
    combat.pendingChoice = {
      kind: 'discard_from_hand',
      title:
        discardCount === 1
          ? 'Tools of the Trade: Discard 1 Card'
          : `Tools of the Trade: Discard ${discardCount} Cards`,
      subtitle: `Choose ${discardCount} card${discardCount > 1 ? 's' : ''} from your hand to discard.`,
      candidates: combat.hand.map((c) => ({ ...c })),
      minSelect: discardCount,
      maxSelect: discardCount,
    };
  }
}

function onCardDiscarded(
  state: GameState,
  combat: CombatState,
  card: CardInstance,
  registry: ContentRegistry,
  rng: SeededRng,
  source: 'card' | 'relic' | 'scry' | 'end_turn' = 'card',
): void {
  if (source === 'scry' || source === 'end_turn') {
    combat.discardPile.push(card);
    return;
  }
  const def = registry.cards[card.defId];
  combat.discardedThisTurn += 1;
  if (def?.sly) {
    (combat.slyQueue ??= []).push(card);
  } else {
    combat.discardPile.push(card);
  }
  if (combat.result === 'ongoing' && state.hp > 0) {
    triggerRelics(state, combat, registry, rng, 'onCardDiscarded');
    if (combat.result === 'ongoing' && state.hp > 0) {
      if (card.defId === 'si_reflex') {
        const drawAmt = card.upgrades > 0 ? 3 : 2;
        const drawn = drawCards(state, combat, registry, rng, drawAmt);
        if (drawn.length > 0) {
          combat.log.push(`Reflex drew ${drawn.length} card(s)!`);
        }
      } else if (card.defId === 'si_tactician') {
        const energyGain = card.upgrades > 0 ? 2 : 1;
        combat.energy += energyGain;
        combat.log.push(`Tactician gained +${energyGain} Energy!`);
      }
    }
  }
}

function drainSlyQueue(
  state: GameState,
  combat: CombatState,
  registry: ContentRegistry,
  rng: SeededRng,
): void {
  if (!combat.slyQueue || combat.slyQueue.length === 0) return;
  while (combat.slyQueue.length > 0) {
    if (
      combat.result !== 'ongoing' ||
      state.hp <= 0 ||
      combat.forceEndTurn ||
      combat.pendingChoice ||
      isVelvetChokerCardLimitReached(combat, state, registry)
    ) {
      if (!combat.pendingChoice) {
        while (combat.slyQueue.length > 0) {
          combat.discardPile.push(combat.slyQueue.shift()!);
        }
      }
      break;
    }
    const cardInst = combat.slyQueue.shift()!;
    const def = registry.cards[cardInst.defId];
    if (!def) {
      combat.discardPile.push(cardInst);
      continue;
    }
    const resolved = resolveCard(cardInst, def);
    let targetEnemy: EnemyInstance | null = null;
    if (resolved.target === 'single_enemy') {
      const living = combat.enemies.filter((e) => e.hp > 0);
      if (living.length === 0) {
        combat.discardPile.push(cardInst);
        continue;
      }
      targetEnemy = rng.pick(living);
    }

    const chemXBonus = resolved.isXCost ? getEquippedChemicalXBonus(state, registry) : 0;
    const xValue = resolved.isXCost ? combat.energy + chemXBonus : 0;
    if (resolved.isXCost) {
      combat.energy = 0;
    }
    combat.log.push(`Sleight played ${resolved.name} for free!`);

    let playTimes = 1;
    if ((combat.playerStatuses.echo_form ?? 0) > 0 && !combat.echoFormUsedThisTurn) {
      combat.echoFormUsedThisTurn = true;
      playTimes = 2;
      combat.log.push(`Resonant Aspect duplicated ${resolved.name}!`);
    } else if (resolved.type === 'attack' && (combat.playerStatuses.double_tap ?? 0) > 0) {
      addStatus(combat.playerStatuses, 'double_tap', -1);
      playTimes = 2;
      combat.log.push(`Double Tap duplicated ${resolved.name}!`);
    } else if (resolved.type === 'skill' && (combat.playerStatuses.burst ?? 0) > 0) {
      addStatus(combat.playerStatuses, 'burst', -1);
      playTimes = 2;
      combat.log.push(`Burst duplicated ${resolved.name}!`);
    }

    const cardVfxStyle: AttackVfxStyle = def.vfxStyle ?? 'slash';
    const forceExhaust =
      resolved.exhaust ||
      (resolved.type === 'skill' && (combat.playerStatuses.corruption ?? 0) > 0);
    const isStrikeCard = isStrikeCardName(resolved.name);
    let pausedForChoice = false;
    let finishedEarly = false;

    for (let p = 0; p < playTimes; p++) {
      if (p > 0 && isVelvetChokerCardLimitReached(combat, state, registry)) {
        finalizePlayedCard(state, combat, cardInst, resolved.type, forceExhaust, registry, rng, true);
        finishedEarly = true;
        break;
      }
      if (!applyCardPlayPreHooks(state, combat, resolved.type, registry, rng)) {
        finalizePlayedCard(state, combat, cardInst, resolved.type, forceExhaust, registry, rng, false);
        finishedEarly = true;
        break;
      }
      if (resolved.target === 'single_enemy' && (!targetEnemy || targetEnemy.hp <= 0)) {
        const living = combat.enemies.filter((e) => e.hp > 0);
        targetEnemy = living.length > 0 ? rng.pick(living) : null;
      }
      const steps = resolved.effects;
      for (let idx = 0; idx < steps.length; idx++) {
        executeEffectStep(
          state,
          combat,
          steps[idx],
          resolved.target,
          targetEnemy,
          registry,
          rng,
          cardVfxStyle,
          xValue,
          cardInst.combatDamageDelta ?? 0,
          cardInst.combatBlockDelta ?? 0,
          resolved.type === 'attack',
          isStrikeCard,
        );
        if (combat.enemies.every((e) => e.hp <= 0) || state.hp <= 0) {
          checkCombatEnd(state, combat, registry, rng);
          if (combat.result !== 'ongoing') {
            combat.pendingChoice = null;
            break;
          }
        }
        const openedChoice = (combat as CombatState).pendingChoice;
        if (openedChoice) {
          const remainingForThisCopy: EffectStep[] = [...steps.slice(idx + 1)];
          if (!openedChoice.remainingSteps) {
            openedChoice.remainingSteps = remainingForThisCopy;
            openedChoice.remainingTargetType = resolved.target;
            openedChoice.remainingTargetUid = targetEnemy?.uid;
            openedChoice.remainingVfxStyle = cardVfxStyle;
            openedChoice.remainingXValue = xValue;
            openedChoice.remainingCardDamageDelta = cardInst.combatDamageDelta ?? 0;
            openedChoice.remainingCardBlockDelta = cardInst.combatBlockDelta ?? 0;
            openedChoice.remainingIsStrikeCard = isStrikeCard;
          } else if (remainingForThisCopy.length > 0) {
            openedChoice.remainingSteps = [...openedChoice.remainingSteps, ...remainingForThisCopy];
          }
          const extraCopies = playTimes - 1 - p;
          if (extraCopies > 0) {
            openedChoice.remainingDuplicatePlays = {
              remainingCopies: extraCopies,
              card: cardInst,
              cardType: resolved.type,
              fullSteps: resolved.effects,
            };
          }
          openedChoice.pendingCardToDispose = {
            card: cardInst,
            type: resolved.type,
            exhaust: forceExhaust,
          };
          pausedForChoice = true;
          break;
        }
        if (combat.result !== 'ongoing') break;
      }
      if (pausedForChoice || combat.result !== 'ongoing') break;
      applyPerPlayCardScaling(cardInst);
      if (p < playTimes - 1) {
        applyCardPlayPostHooks(state, combat, resolved.type, registry, rng);
        if (combat.result !== 'ongoing' || combat.forceEndTurn) {
          finalizePlayedCard(state, combat, cardInst, resolved.type, forceExhaust, registry, rng, true);
          finishedEarly = true;
          break;
        }
      }
    }

    if (pausedForChoice) break;
    if (!finishedEarly) {
      finalizePlayedCard(state, combat, cardInst, resolved.type, forceExhaust, registry, rng);
    }
  }
}

function applyPerPlayCardScaling(cardInst: CardInstance): void {
  if (cardInst.defId === 'ic_rampage') {
    cardInst.combatDamageDelta = (cardInst.combatDamageDelta ?? 0) + (cardInst.upgrades > 0 ? 8 : 5);
  } else if (cardInst.defId === 'si_glass_knife') {
    cardInst.combatDamageDelta = (cardInst.combatDamageDelta ?? 0) - 2;
  } else if (cardInst.defId === 'df_streamline') {
    cardInst.combatCostDelta = (cardInst.combatCostDelta ?? 0) - 1;
  } else if (cardInst.defId === 'df_steam_barrier') {
    cardInst.combatBlockDelta = (cardInst.combatBlockDelta ?? 0) - 1;
  }
}

function applyCardPlayPreHooks(
  state: GameState,
  combat: CombatState,
  cardType: CardType,
  registry: ContentRegistry,
  rng: SeededRng,
): boolean {
  combat.cardsPlayedThisTurn += 1;
  state.stats.cardsPlayed += 1;

  // Silent Choke debuff: whenever a card is played this turn, choked enemies lose HP (respects Corrupt Heart 200 cap!)
  for (const enemy of combat.enemies) {
    const choked = enemy.statuses.choked ?? 0;
    if (enemy.hp > 0 && choked > 0) {
      const dealt = applyDamageToEnemy(state, combat, enemy, choked, true, registry, rng, 'venom', false);
      if (dealt > 0) {
        combat.log.push(`Choke dealt ${dealt} HP loss to ${enemy.name}!`);
      }
    }
  }
  checkCombatEnd(state, combat, registry, rng);
  if (combat.result !== 'ongoing') return false;

  if (cardType === 'attack') {
    combat.attacksPlayedThisTurn += 1;
    const rage = combat.playerStatuses.rage ?? 0;
    if (rage > 0) {
      gainPlayerBlock(state, combat, rage, registry, rng);
    }
  }

  // StS Pain Curse: while Pain is in hand, lose 1 HP whenever another card is played!
  const painCount = combat.hand.filter((c) => c.defId === 'pain').length;
  if (painCount > 0) {
    for (let pi = 0; pi < painCount; pi++) {
      if (losePlayerHp(state, combat, 1, registry, rng, { source: 'card' })) {
        combat.log.push('Pain curse dealt 1 HP!');
      }
      if (combat.result !== 'ongoing') return false;
    }
  }

  // Penance stance: +2 Block whenever you play a card; After Image: +Block per card played
  if (combat.stance === 'penance') {
    gainPlayerBlock(state, combat, 2, registry, rng);
  }
  const afterImg = combat.playerStatuses.after_image ?? 0;
  if (afterImg > 0) {
    gainPlayerBlock(state, combat, afterImg, registry, rng);
  }
  const thousandCuts = combat.playerStatuses.a_thousand_cuts ?? 0;
  if (thousandCuts > 0 && combat.result === 'ongoing') {
    let hitAny = false;
    for (const enemy of combat.enemies) {
      if (enemy.hp > 0) {
        hitAny = true;
        applyDamageToEnemy(state, combat, enemy, thousandCuts, false, registry, rng, 'slash', false);
      }
    }
    if (hitAny) {
      combat.log.push(`A Thousand Cuts dealt ${thousandCuts} damage to ALL enemies!`);
      checkCombatEnd(state, combat, registry, rng);
      if (combat.result !== 'ongoing') return false;
    }
  }
  if (combat.result !== 'ongoing') return false;
  return true;
}

function applyCardPlayPostHooks(
  state: GameState,
  combat: CombatState,
  cardType: CardType,
  registry: ContentRegistry,
  rng: SeededRng,
): void {
  // Vigor applies to every hit of the next Attack, then is consumed once that Attack finishes.
  if (cardType === 'attack' && (combat.playerStatuses.vigor ?? 0) > 0) {
    delete combat.playerStatuses.vigor;
  }

  // Boss Signature Reactions when player plays a card!
  if (combat.result === 'ongoing') {
    for (const enemy of combat.enemies) {
      if (enemy.hp <= 0) continue;
      if (cardType === 'power' && (enemy.statuses.curiosity ?? 0) > 0) {
        addStatus(enemy.statuses, 'strength', enemy.statuses.curiosity!);
        combat.log.push(`${enemy.name}'s Curiosity triggered (+${enemy.statuses.curiosity} Str)!`);
      }
      if ((enemy.statuses.beat_of_death ?? 0) > 0) {
        applyDamageToPlayer(
          state,
          combat,
          enemy.statuses.beat_of_death!,
          { isBeatOfDeath: true, attackerEnemy: enemy },
          registry,
          rng,
        );
        if (state.hp <= 0) {
          checkCombatEnd(state, combat, registry, rng);
          if (combat.result !== 'ongoing') break;
        }
      }
      if (enemy.defId === 'boss_time_eater') {
        combat.timeEaterCounter += 1;
        if (combat.timeEaterCounter >= 12) {
          combat.timeEaterCounter = 0;
          addStatus(enemy.statuses, 'strength', 2);
          combat.forceEndTurn = true;
          combat.log.push('TIME WARP! Hourglass Devourer gained +2 Strength and ended your turn!');
        }
      }
    }
  }

  // Trigger card-play relics
  if (combat.result === 'ongoing') {
    combat.lastCardType = cardType;
    if (cardType === 'attack' || cardType === 'skill' || cardType === 'power') {
      combat.playedTypesThisTurn ??= { attack: false, skill: false, power: false };
      combat.playedTypesThisTurn[cardType] = true;
    }
    triggerRelics(state, combat, registry, rng, 'onCardPlayed');
    if (cardType === 'attack') {
      triggerRelics(state, combat, registry, rng, 'onAttackPlayed');
    } else if (cardType === 'skill') {
      combat.skillsPlayedThisTurn += 1;
      triggerRelics(state, combat, registry, rng, 'onSkillPlayed');
    } else if (cardType === 'power') {
      triggerRelics(state, combat, registry, rng, 'onPowerPlayed');
    }
    checkCombatEnd(state, combat, registry, rng);
  } else {
    // Persistent card/attack-counter relics (Ink Bottle, Pen Nib, Nunchaku) still advance/reset if this card ended combat
    for (const inst of getEquippedRelics(state)) {
      const def = registry.relics[inst.defId];
      if (!def) continue;
      let procced = false;
      if (def.hook === 'onCardPlayed' && def.effectKind === 'every_10_cards_draw') {
        procced = applyInkBottleCounterStep(state, combat, def, inst, registry, rng);
      } else if (cardType === 'attack' && def.hook === 'onAttackPlayed') {
        procced =
          def.effectKind === 'every_10_attacks_damage_mult'
            ? applyPenNibCounterStep(combat, def, inst)
            : def.effectKind === 'every_10_attacks_energy'
              ? applyNunchakuCounterStep(combat, def, inst)
              : false;
      }
      if (procced) {
        pushVfx(state, combat, { kind: 'relic_proc', relicId: def.id });
      }
    }
  }
}

function triggerUnceasingTopIfHandEmpty(
  state: GameState,
  combat: CombatState,
  registry: ContentRegistry,
  rng: SeededRng,
): void {
  if (
    combat.result !== 'ongoing' ||
    state.hp <= 0 ||
    combat.forceEndTurn ||
    combat.forceExtraTurn ||
    combat.pendingChoice ||
    combat.hand.length !== 0 ||
    (combat.playerStatuses.no_draw ?? 0) > 0 ||
    (combat.drawPile.length === 0 && combat.discardPile.length === 0)
  ) {
    return;
  }
  const inst = getEquippedRelics(state).find((r) => r.defId === 'unceasing_top');
  if (!inst) return;
  const def = registry.relics[inst.defId];
  if (!def) return;
  const drawCount = getRelicValue(def, inst.copies);
  const drawn = drawCards(state, combat, registry, rng, drawCount);
  if (drawn.length > 0) {
    pushVfx(state, combat, { kind: 'relic_proc', relicId: def.id });
    combat.log.push(`${def.name}: Hand empty — drew ${drawn.length} card(s).`);
    checkCombatEnd(state, combat, registry, rng);
  }
}

function finalizePlayedCard(
  state: GameState,
  combat: CombatState,
  cardInst: CardInstance,
  cardType: CardType,
  cardExhaust: boolean,
  registry: ContentRegistry,
  rng: SeededRng,
  skipPostHooks = false,
): GameState {
  if (cardInst.freeUntilPlayed) {
    delete cardInst.freeUntilPlayed;
  }
  const shouldExhaust =
    cardExhaust || (cardType === 'skill' && (combat.playerStatuses.corruption ?? 0) > 0);
  // Move card to exhaust or discard (Played Powers leave play — they do NOT enter exhaustPile!)
  if (cardType === 'power') {
    // Removed from combat deck cleanly without inflating exhaustPile
  } else if (shouldExhaust) {
    disposePlayedExhaustCard(state, combat, cardInst, registry, rng);
  } else {
    combat.discardPile.push(cardInst);
  }

  if (!skipPostHooks) {
    applyCardPlayPostHooks(state, combat, cardType, registry, rng);
  }

  state.rngState = rng.getState();
  if (combat.result === 'ongoing' && combat.forceExtraTurn) {
    beginEnemyTurnPhase(state, registry);
    combat.forceExtraTurn = false;
    if (state.combat?.result === 'ongoing') {
      return finishEnemyTurnPhase(state, registry);
    }
    return state;
  }
  if (combat.result !== 'ongoing' && combat.forceEndTurn) {
    combat.forceEndTurn = false;
  }
  if (!combat.pendingChoice && combat.result === 'ongoing' && (combat.slyQueue?.length ?? 0) > 0) {
    drainSlyQueue(state, combat, registry, rng);
  }
  if (
    !combat.pendingChoice &&
    combat.result === 'ongoing' &&
    (combat.pendingToolsOfTheTrade ?? 0) > 0
  ) {
    combat.pendingToolsOfTheTrade = 0;
    triggerToolsOfTheTrade(state, combat, registry, rng);
    checkCombatEnd(state, combat, registry, rng);
  }
  triggerUnceasingTopIfHandEmpty(state, combat, registry, rng);
  state.rngState = rng.getState();
  return state;
}

function losePlayerHp(
  state: GameState,
  combat: CombatState,
  amount: number,
  registry: ContentRegistry,
  rng: SeededRng,
  opts?: { source?: 'card' | 'other' },
): boolean {
  if (amount <= 0) return false;
  if ((combat.playerStatuses.buffer ?? 0) > 0) {
    addStatus(combat.playerStatuses, 'buffer', -1);
    pushVfx(state, combat, { kind: 'blocked_hit', targetId: 'player', blocked: amount, value: 0 });
    combat.log.push(`Buffer prevented ${amount} HP loss!`);
    return false;
  }
  const reducedAmount = applyTungstenRodReduction(state, combat, amount, registry);
  const cappedAmount = applyBeatingRemnantCap(state, combat, reducedAmount, registry);
  if (cappedAmount <= 0) {
    return false;
  }
  const source = opts?.source ?? 'card';
  const prevHp = state.hp;
  state.hp = Math.max(0, state.hp - cappedAmount);
  const actualLost = prevHp - state.hp;
  if (actualLost > 0) {
    combat.hpLostCountThisCombat = (combat.hpLostCountThisCombat ?? 0) + 1;
    combat.hpLostThisTurn = (combat.hpLostThisTurn ?? 0) + actualLost;
    pushVfx(state, combat, { kind: 'hit_player', value: cappedAmount });
  }
  if (actualLost > 0 && source === 'card' && (combat.playerStatuses.rupture ?? 0) > 0) {
    const rup = combat.playerStatuses.rupture!;
    addStatus(combat.playerStatuses, 'strength', rup);
    combat.log.push(`Rupture granted +${rup} Strength!`);
  }
  checkCombatEnd(state, combat, registry, rng);
  if (actualLost > 0 && state.hp > 0 && combat.result === 'ongoing') {
    syncRedSkull(state, combat, registry);
    triggerRelics(state, combat, registry, rng, 'onHpLost');
  }
  if (actualLost > 0 && combat.result === 'ongoing' && (combat.playerStatuses.inferno ?? 0) > 0) {
    triggerInferno(state, combat, registry, rng);
  }
  return actualLost > 0;
}

export function playCardInCombat(
  state: GameState,
  cardUid: string,
  targetEnemyUid: string | undefined,
  registry: ContentRegistry,
): GameState {
  const combat = state.combat;
  if (!combat || combat.result !== 'ongoing' || combat.pendingChoice || combat.forceEndTurn) return state;

  const handIdx = combat.hand.findIndex((c) => c.uid === cardUid);
  if (handIdx === -1) return state;

  const cardInst = combat.hand[handIdx];
  const def = registry.cards[cardInst.defId];
  if (!def) return state;
  const resolved = resolveCard(cardInst, def);

  if (!isCardPlayableInCombat(combat, cardInst, registry, state)) {
    return state;
  }

  let targetEnemy: EnemyInstance | null = null;
  if (resolved.target === 'single_enemy') {
    targetEnemy =
      combat.enemies.find((e) => e.uid === targetEnemyUid && e.hp > 0) ??
      combat.enemies.find((e) => e.hp > 0) ??
      null;
    if (!targetEnemy) return state;
  }

  const rng = new SeededRng(state.rngState);

  // Spend energy & Stars (X-cost consumes ALL remaining energy!)
  const chemXBonus = resolved.isXCost ? getEquippedChemicalXBonus(state, registry) : 0;
  const xValue = resolved.isXCost ? combat.energy + chemXBonus : 0;
  if (chemXBonus > 0) {
    pushVfx(state, combat, { kind: 'relic_proc', relicId: 'chemical_x' });
    combat.log.push(`Alchemist's Reagent: +${chemXBonus} to X (X = ${xValue}).`);
  }
  const medkitStatus = isMedkitPlayableStatus(state, def, resolved);
  const blueCandleCurse = isBlueCandlePlayableCurse(state, def, resolved);
  const effectiveCost = getEffectiveCardCost(combat, cardInst, def, state);
  const energySpent = resolved.isXCost ? combat.energy : effectiveCost;
  combat.energy -= energySpent;
  if (resolved.starCost > 0) {
    combat.stars = Math.max(0, combat.stars - resolved.starCost);
  }
  combat.hand.splice(handIdx, 1);

  // Check Double-Play effects: Echo Form (first card each turn), Double Tap (next Attack), Burst (next Skill), Necronomicon (first >=2-cost Attack)
  const necroInst = getEquippedRelics(state).find((r) => r.defId === 'necronomicon');
  const necroDef = necroInst ? registry.relics[necroInst.defId] : undefined;
  const necroMinCost = necroDef ? getRelicValue(necroDef, necroInst!.copies) : 2;
  let playTimes = 1;
  if ((combat.playerStatuses.echo_form ?? 0) > 0 && !combat.echoFormUsedThisTurn) {
    combat.echoFormUsedThisTurn = true;
    playTimes = 2;
    combat.log.push(`Echo Form duplicated ${resolved.name}!`);
  } else if (resolved.type === 'attack' && (combat.playerStatuses.double_tap ?? 0) > 0) {
    addStatus(combat.playerStatuses, 'double_tap', -1);
    playTimes = 2;
    combat.log.push(`Double Tap duplicated ${resolved.name}!`);
  } else if (resolved.type === 'skill' && (combat.playerStatuses.burst ?? 0) > 0) {
    addStatus(combat.playerStatuses, 'burst', -1);
    playTimes = 2;
    combat.log.push(`Burst duplicated ${resolved.name}!`);
  } else if (
    necroInst &&
    !combat.necronomiconUsedThisTurn &&
    resolved.type === 'attack' &&
    energySpent >= necroMinCost
  ) {
    combat.necronomiconUsedThisTurn = true;
    playTimes = 2;
    pushVfx(state, combat, { kind: 'relic_proc', relicId: necroInst.defId });
    combat.log.push(`${necroDef?.name ?? 'Grimoire of Ash'}: Played ${resolved.name} twice!`);
  }

  // Resolve effects (1 or 2 times if duplicated), firing pre/post hooks per copy and pausing cleanly if a choice opens
  const cardVfxStyle: AttackVfxStyle = def.vfxStyle ?? 'slash';
  const forceExhaust =
    resolved.exhaust ||
    medkitStatus ||
    blueCandleCurse ||
    (resolved.type === 'skill' && (combat.playerStatuses.corruption ?? 0) > 0);
  if (medkitStatus) {
    pushVfx(state, combat, { kind: 'relic_proc', relicId: 'medkit' });
    combat.log.push(`Medkit: Played and Exhausted ${resolved.name}.`);
  }
  if (blueCandleCurse) {
    pushVfx(state, combat, { kind: 'relic_proc', relicId: 'blue_candle' });
    combat.log.push(`Wraith Tallow: Played and Exhausted ${resolved.name} (-1 HP).`);
  }
  for (let p = 0; p < playTimes; p++) {
    if (p > 0 && isVelvetChokerCardLimitReached(combat, state, registry)) {
      return finalizePlayedCard(
        state,
        combat,
        cardInst,
        resolved.type,
        forceExhaust,
        registry,
        rng,
        true,
      );
    }
    if (!applyCardPlayPreHooks(state, combat, resolved.type, registry, rng)) {
      return finalizePlayedCard(state, combat, cardInst, resolved.type, forceExhaust, registry, rng, false);
    }
    if (blueCandleCurse) {
      losePlayerHp(state, combat, 1, registry, rng, { source: 'card' });
      if (combat.result !== 'ongoing') break;
    }
    if (resolved.target === 'single_enemy' && (!targetEnemy || targetEnemy.hp <= 0)) {
      targetEnemy = combat.enemies.find((e) => e.hp > 0) ?? null;
    }
    const isStrikeCard = isStrikeCardName(resolved.name);
    const steps = resolved.effects;
    for (let idx = 0; idx < steps.length; idx++) {
      executeEffectStep(
        state,
        combat,
        steps[idx],
        resolved.target,
        targetEnemy,
        registry,
        rng,
        cardVfxStyle,
        xValue,
        cardInst.combatDamageDelta ?? 0,
        cardInst.combatBlockDelta ?? 0,
        resolved.type === 'attack',
        isStrikeCard,
      );
      if (combat.enemies.every((e) => e.hp <= 0) || state.hp <= 0) {
        checkCombatEnd(state, combat, registry, rng);
        if (combat.result !== 'ongoing') {
          combat.pendingChoice = null;
          break;
        }
      }
      const openedChoice = (combat as CombatState).pendingChoice;
      if (openedChoice) {
        const remainingForThisCopy: EffectStep[] = [...steps.slice(idx + 1)];
        if (!openedChoice.remainingSteps) {
          openedChoice.remainingSteps = remainingForThisCopy;
          openedChoice.remainingTargetType = resolved.target;
          openedChoice.remainingTargetUid = targetEnemy?.uid;
          openedChoice.remainingVfxStyle = cardVfxStyle;
          openedChoice.remainingXValue = xValue;
          openedChoice.remainingCardDamageDelta = cardInst.combatDamageDelta ?? 0;
          openedChoice.remainingCardBlockDelta = cardInst.combatBlockDelta ?? 0;
          openedChoice.remainingIsStrikeCard = isStrikeCard;
        } else if (remainingForThisCopy.length > 0) {
          openedChoice.remainingSteps = [...openedChoice.remainingSteps, ...remainingForThisCopy];
        }
        const extraCopies = playTimes - 1 - p;
        if (extraCopies > 0) {
          openedChoice.remainingDuplicatePlays = {
            remainingCopies: extraCopies,
            card: cardInst,
            cardType: resolved.type,
            fullSteps: resolved.effects,
          };
        }
        openedChoice.pendingCardToDispose = {
          card: cardInst,
          type: resolved.type,
          exhaust: forceExhaust,
        };
        state.rngState = rng.getState();
        return state;
      }
      if (combat.result !== 'ongoing') break;
    }
    if (combat.result !== 'ongoing') break;
    applyPerPlayCardScaling(cardInst);
    if (p < playTimes - 1) {
      applyCardPlayPostHooks(state, combat, resolved.type, registry, rng);
      if (combat.result !== 'ongoing' || combat.forceEndTurn) {
        return finalizePlayedCard(state, combat, cardInst, resolved.type, forceExhaust, registry, rng, true);
      }
    }
  }

  return finalizePlayedCard(state, combat, cardInst, resolved.type, forceExhaust, registry, rng);
}

function addDualWieldCopies(
  state: GameState,
  combat: CombatState,
  source: CardInstance,
  copies: number,
  registry: ContentRegistry,
  rng: SeededRng,
): void {
  const MAX_HAND = 10;
  let addedToHand = 0;
  let overflowToDiscard = 0;
  for (let i = 0; i < copies; i++) {
    const copy: CardInstance = {
      uid: nextUid(state, 'dw'),
      defId: source.defId,
      upgrades: source.upgrades,
      ...(source.combatCostDelta !== undefined ? { combatCostDelta: source.combatCostDelta } : {}),
      ...(source.turnCostOverride !== undefined ? { turnCostOverride: source.turnCostOverride } : {}),
      ...(source.combatCostOverride !== undefined ? { combatCostOverride: source.combatCostOverride } : {}),
      ...(source.combatDamageDelta !== undefined ? { combatDamageDelta: source.combatDamageDelta } : {}),
      ...(source.combatBlockDelta !== undefined ? { combatBlockDelta: source.combatBlockDelta } : {}),
      ...(source.freeUntilPlayed ? { freeUntilPlayed: true } : {}),
      ...(source.ancientEmpowered ? { ancientEmpowered: true } : {}),
    };
    if (combat.hand.length < MAX_HAND) {
      combat.hand.push(copy);
      addedToHand += 1;
    } else {
      combat.discardPile.push(copy);
      overflowToDiscard += 1;
    }
    onCombatCardCreated(state, combat, source.defId, registry, rng);
  }
  const cardName = registry.cards[source.defId]?.name ?? source.defId;
  if (overflowToDiscard > 0) {
    combat.log.push(
      `Dual Wield copied ${cardName} (${addedToHand} to hand, ${overflowToDiscard} to discard pile).`,
    );
  } else {
    combat.log.push(
      `Dual Wield added ${addedToHand} cop${addedToHand === 1 ? 'y' : 'ies'} of ${cardName} to your hand.`,
    );
  }
}

function queueNightmareCard(
  combat: CombatState,
  picked: CardInstance,
  count: number,
  registry: ContentRegistry,
): void {
  const safeCount = Math.max(1, count);
  (combat.nightmareQueue ??= []).push({
    defId: picked.defId,
    upgrades: picked.upgrades,
    count: safeCount,
    ...(picked.ancientEmpowered ? { ancientEmpowered: true } : {}),
    ...(picked.freeUntilPlayed ? { freeUntilPlayed: true } : {}),
    ...(picked.combatCostOverride !== undefined
      ? { combatCostOverride: picked.combatCostOverride }
      : {}),
    ...(picked.combatDamageDelta !== undefined
      ? { combatDamageDelta: picked.combatDamageDelta }
      : {}),
  });
  const cardName = registry.cards[picked.defId]?.name ?? picked.defId;
  combat.log.push(`Nightmare: Next turn, add ${safeCount} copies of ${cardName} to your hand.`);
}

/**
 * Resolve an active interactive CombatChoice (Discard, Exhaust, Upgrade, Scry, Fetch, Put-on-Draw)
 * and resume any remaining card effect steps & finalization.
 */
export function resolveCombatChoice(
  state: GameState,
  selectedUids: string[],
  registry: ContentRegistry,
): GameState {
  const combat = state.combat;
  if (!combat || combat.result !== 'ongoing' || !combat.pendingChoice) return state;

  const choice = combat.pendingChoice;
  const candidateUidSet = new Set(choice.candidates.map((c) => c.uid));
  const uniqueSelected = Array.from(new Set(selectedUids)).filter((uid) => candidateUidSet.has(uid));

  if (uniqueSelected.length < choice.minSelect || uniqueSelected.length > choice.maxSelect) {
    return state;
  }

  const rng = new SeededRng(state.rngState);
  combat.pendingChoice = null;
  const pickedSet = new Set(uniqueSelected);

  switch (choice.kind) {
    case 'discard_from_hand': {
      const toDiscard: CardInstance[] = [];
      for (const uid of uniqueSelected) {
        const idx = combat.hand.findIndex((c) => c.uid === uid);
        if (idx >= 0) {
          toDiscard.push(combat.hand.splice(idx, 1)[0]);
        }
      }
      const discardSource = choice.drawDiscardedCount ? 'relic' : 'card';
      for (const c of toDiscard) {
        onCardDiscarded(state, combat, c, registry, rng, discardSource);
      }
      if (toDiscard.length > 0) {
        combat.log.push(`Discarded ${toDiscard.length} card(s).`);
        if (choice.drawDiscardedCount) {
          const drawn = drawCards(state, combat, registry, rng, toDiscard.length);
          if (drawn.length > 0) {
            combat.log.push(`Ivory Wager: Drew ${drawn.length} card(s).`);
          }
        }
      } else if (choice.drawDiscardedCount) {
        combat.log.push('Ivory Wager: Kept opening hand.');
      }
      drainSlyQueue(state, combat, registry, rng);
      break;
    }
    case 'exhaust_from_hand': {
      for (const uid of uniqueSelected) {
        const idx = combat.hand.findIndex((c) => c.uid === uid);
        if (idx >= 0) {
          const [c] = combat.hand.splice(idx, 1);
          onCardExhausted(state, combat, c, registry, rng);
        }
      }
      break;
    }
    case 'exhume_from_exhaust': {
      for (const uid of uniqueSelected) {
        if (combat.hand.length >= 10) break;
        const idx = combat.exhaustPile.findIndex((c) => c.uid === uid);
        if (idx >= 0) {
          const [c] = combat.exhaustPile.splice(idx, 1);
          combat.hand.push(c);
          const cardName = registry.cards[c.defId]?.name ?? c.defId;
          combat.log.push(`Exhume returned ${cardName} from Exhaust pile to hand.`);
        }
      }
      break;
    }
    case 'dual_wield_from_hand': {
      const picked =
        combat.hand.find((c) => c.uid === uniqueSelected[0]) ??
        choice.candidates.find((c) => c.uid === uniqueSelected[0]);
      if (picked) {
        const copies = Math.max(1, choice.dualWieldCopies ?? 1);
        addDualWieldCopies(state, combat, picked, copies, registry, rng);
      }
      break;
    }
    case 'upgrade_in_hand': {
      for (const uid of uniqueSelected) {
        const card = combat.hand.find((c) => c.uid === uid);
        if (card) {
          const d = registry.cards[card.defId];
          if (d && card.upgrades < (d.maxUpgrades ?? 1)) {
            card.upgrades += 1;
            combat.log.push(`Upgraded ${d.name} for this combat.`);
          }
        }
      }
      break;
    }
    case 'put_on_draw_from_hand': {
      for (const uid of uniqueSelected) {
        const idx = combat.hand.findIndex((c) => c.uid === uid);
        if (idx >= 0) {
          const [c] = combat.hand.splice(idx, 1);
          combat.drawPile.push(c);
        }
      }
      break;
    }
    case 'put_on_draw_from_discard': {
      for (const uid of uniqueSelected) {
        const idx = combat.discardPile.findIndex((c) => c.uid === uid);
        if (idx >= 0) {
          const [c] = combat.discardPile.splice(idx, 1);
          combat.drawPile.push(c);
        }
      }
      break;
    }
    case 'scry': {
      for (const uid of uniqueSelected) {
        const idx = combat.drawPile.findIndex((c) => c.uid === uid);
        if (idx >= 0) {
          const [c] = combat.drawPile.splice(idx, 1);
          onCardDiscarded(state, combat, c, registry, rng, 'scry');
        }
      }
      combat.log.push(`Scry discarded ${uniqueSelected.length} card(s).`);
      break;
    }
    case 'fetch_from_draw': {
      for (const uid of uniqueSelected) {
        if (combat.hand.length >= 10) break;
        const idx = combat.drawPile.findIndex((c) => c.uid === uid);
        if (idx >= 0) {
          const [c] = combat.drawPile.splice(idx, 1);
          combat.hand.push(c);
        }
      }
      break;
    }
    case 'fetch_from_discard': {
      for (const uid of uniqueSelected) {
        if (combat.hand.length >= 10) break;
        const idx = combat.discardPile.findIndex((c) => c.uid === uid);
        if (idx >= 0) {
          const [c] = combat.discardPile.splice(idx, 1);
          combat.hand.push(c);
        }
      }
      break;
    }
    case 'wish_choice': {
      const picked = choice.candidates.find((c) => c.uid === uniqueSelected[0]);
      if (picked) {
        const upg = picked.upgrades > 0;
        if (picked.defId === 'wish_plated_armor') {
          const amt = upg ? 8 : 6;
          addStatus(combat.playerStatuses, 'plated_armor', amt);
          combat.log.push(`Wish: Gained ${amt} Plated Armor!`);
        } else if (picked.defId === 'wish_strength') {
          const amt = upg ? 4 : 3;
          addStatus(combat.playerStatuses, 'strength', amt);
          combat.log.push(`Wish: Gained ${amt} Strength!`);
        } else if (picked.defId === 'wish_souls') {
          const amt = computeLevelScaledSouls(state, upg ? 4.0 : 3.0, upg ? 215 : 160);
          state.souls += amt;
          state.stats.soulsEarned += amt;
          pushVfx(state, combat, { kind: 'soul_burst', value: amt });
          combat.log.push(`Wish: Gained ${amt} Souls!`);
        }
      }
      break;
    }
    case 'retain_from_hand': {
      const selectedSet = new Set(uniqueSelected);
      for (const c of combat.hand) {
        if (selectedSet.has(c.uid)) {
          c.retainThisTurn = true;
        }
      }
      if (uniqueSelected.length > 0) {
        combat.log.push(`Well-Laid Plans: Retained ${uniqueSelected.length} card(s).`);
      } else {
        combat.log.push('Well-Laid Plans: Chose not to Retain any cards.');
      }
      if (choice.endTurnAfterResolve) {
        state.rngState = rng.getState();
        return continueEnemyTurnPhase(state, registry);
      }
      break;
    }
    case 'setup_from_hand': {
      for (const uid of uniqueSelected) {
        const idx = combat.hand.findIndex((c) => c.uid === uid);
        if (idx >= 0) {
          const [c] = combat.hand.splice(idx, 1);
          c.freeUntilPlayed = true;
          combat.drawPile.push(c);
          const cardName = registry.cards[c.defId]?.name ?? c.defId;
          combat.log.push(
            `Setup placed ${cardName} on top of your draw pile (costs 0 until played).`,
          );
        }
      }
      break;
    }
    case 'nightmare_from_hand': {
      const picked =
        combat.hand.find((c) => c.uid === uniqueSelected[0]) ??
        choice.candidates.find((c) => c.uid === uniqueSelected[0]);
      if (picked) {
        queueNightmareCard(combat, picked, choice.nightmareCount ?? 3, registry);
      }
      break;
    }
  }
  void pickedSet;

  // Resume remaining effect steps from the card that opened this choice
  const remaining = choice.remainingSteps ?? [];
  const targetType: TargetType = choice.remainingTargetType ?? 'none';
  let targetEnemy =
    (choice.remainingTargetUid
      ? combat.enemies.find((e) => e.uid === choice.remainingTargetUid && e.hp > 0)
      : null) ?? combat.enemies.find((e) => e.hp > 0) ?? null;
  const vfxStyle: AttackVfxStyle = choice.remainingVfxStyle ?? 'slash';
  const xValue = choice.remainingXValue ?? 0;
  const cardDamageDelta = choice.remainingCardDamageDelta ?? 0;
  const cardBlockDelta = choice.remainingCardBlockDelta ?? 0;
  const resumedIsAttack =
    (choice.deferredPostHooks?.at(-1)?.cardType ?? choice.pendingCardToDispose?.type ?? 'attack') ===
    'attack';
  const resumedIsStrike =
    choice.remainingIsStrikeCard ??
    isStrikeCardName(
      choice.pendingCardToDispose ? registry.cards[choice.pendingCardToDispose.card.defId]?.name : undefined,
    );

  for (let idx = 0; idx < remaining.length; idx++) {
    if (combat.result !== 'ongoing') break;
    executeEffectStep(
      state,
      combat,
      remaining[idx],
      targetType,
      targetEnemy,
      registry,
      rng,
      vfxStyle,
      xValue,
      cardDamageDelta,
      cardBlockDelta,
      resumedIsAttack,
      resumedIsStrike,
    );
    if (combat.enemies.every((e) => e.hp <= 0) || state.hp <= 0) {
      checkCombatEnd(state, combat, registry, rng);
      if (combat.result !== 'ongoing') {
        combat.pendingChoice = null;
        break;
      }
    }
    const nextChoice = (combat as CombatState).pendingChoice;
    if (nextChoice) {
      const rest = remaining.slice(idx + 1);
      if (!nextChoice.remainingSteps) {
        nextChoice.remainingSteps = rest;
        nextChoice.remainingTargetType = targetType;
        nextChoice.remainingTargetUid = targetEnemy?.uid;
        nextChoice.remainingVfxStyle = vfxStyle;
        nextChoice.remainingXValue = xValue;
        nextChoice.remainingCardDamageDelta = cardDamageDelta;
        nextChoice.remainingCardBlockDelta = cardBlockDelta;
        nextChoice.remainingIsStrikeCard = resumedIsStrike;
      } else if (rest.length > 0) {
        nextChoice.remainingSteps = [...nextChoice.remainingSteps, ...rest];
      }
      if (choice.deferredPostHooks?.length) {
        nextChoice.deferredPostHooks = [
          ...(nextChoice.deferredPostHooks ?? []),
          ...choice.deferredPostHooks,
        ];
      }
      if (choice.remainingDuplicatePlays) {
        nextChoice.remainingDuplicatePlays = choice.remainingDuplicatePlays;
      }
      nextChoice.pendingCardToDispose = choice.pendingCardToDispose;
      state.rngState = rng.getState();
      return state;
    }
  }

  // Fire any deferred Havoc-played card scaling & post-hooks now that its choice has resolved
  if (choice.deferredPostHooks?.length) {
    for (const deferred of choice.deferredPostHooks) {
      applyPerPlayCardScaling(deferred.card);
      applyCardPlayPostHooks(state, combat, deferred.cardType, registry, rng);
    }
  }

  if (choice.pendingCardToDispose) {
    applyPerPlayCardScaling(choice.pendingCardToDispose.card);

    const dup = choice.remainingDuplicatePlays;
    if (dup && dup.remainingCopies > 0 && combat.result === 'ongoing') {
      // Complete post-hooks for the copy that just finished before starting duplicated copy
      applyCardPlayPostHooks(state, combat, choice.pendingCardToDispose.type, registry, rng);
      if (combat.result !== 'ongoing' || combat.forceEndTurn) {
        return finalizePlayedCard(
          state,
          combat,
          choice.pendingCardToDispose.card,
          choice.pendingCardToDispose.type,
          choice.pendingCardToDispose.exhaust,
          registry,
          rng,
          true,
        );
      }
      for (let c = 0; c < dup.remainingCopies; c++) {
        if (isVelvetChokerCardLimitReached(combat, state, registry)) {
          return finalizePlayedCard(
            state,
            combat,
            choice.pendingCardToDispose.card,
            choice.pendingCardToDispose.type,
            choice.pendingCardToDispose.exhaust,
            registry,
            rng,
            true,
          );
        }
        if (!applyCardPlayPreHooks(state, combat, dup.cardType, registry, rng)) {
          return finalizePlayedCard(
            state,
            combat,
            choice.pendingCardToDispose.card,
            choice.pendingCardToDispose.type,
            choice.pendingCardToDispose.exhaust,
            registry,
            rng,
            false,
          );
        }
        if (targetType === 'single_enemy' && (!targetEnemy || targetEnemy.hp <= 0)) {
          targetEnemy = combat.enemies.find((e) => e.hp > 0) ?? null;
        }
        const dupIsStrike = isStrikeCardName(registry.cards[dup.card.defId]?.name);
        for (let si = 0; si < dup.fullSteps.length; si++) {
          executeEffectStep(
            state,
            combat,
            dup.fullSteps[si],
            targetType,
            targetEnemy,
            registry,
            rng,
            vfxStyle,
            xValue,
            dup.card.combatDamageDelta ?? 0,
            dup.card.combatBlockDelta ?? 0,
            dup.cardType === 'attack',
            dupIsStrike,
          );
          if (combat.enemies.every((e) => e.hp <= 0) || state.hp <= 0) {
            checkCombatEnd(state, combat, registry, rng);
            if (combat.result !== 'ongoing') {
              combat.pendingChoice = null;
              break;
            }
          }
          const nextChoice = (combat as CombatState).pendingChoice;
          if (nextChoice) {
            const rest = dup.fullSteps.slice(si + 1);
            if (!nextChoice.remainingSteps) {
              nextChoice.remainingSteps = rest;
              nextChoice.remainingTargetType = targetType;
              nextChoice.remainingTargetUid = targetEnemy?.uid;
              nextChoice.remainingVfxStyle = vfxStyle;
              nextChoice.remainingXValue = xValue;
              nextChoice.remainingCardDamageDelta = dup.card.combatDamageDelta ?? 0;
              nextChoice.remainingCardBlockDelta = dup.card.combatBlockDelta ?? 0;
              nextChoice.remainingIsStrikeCard = dupIsStrike;
            } else if (rest.length > 0) {
              nextChoice.remainingSteps = [...nextChoice.remainingSteps, ...rest];
            }
            const moreCopies = dup.remainingCopies - 1 - c;
            if (moreCopies > 0) {
              nextChoice.remainingDuplicatePlays = {
                ...dup,
                remainingCopies: moreCopies,
              };
            }
            nextChoice.pendingCardToDispose = choice.pendingCardToDispose;
            state.rngState = rng.getState();
            return state;
          }
          if (combat.result !== 'ongoing') break;
        }
        if (combat.result !== 'ongoing') break;
        applyPerPlayCardScaling(dup.card);
        if (c < dup.remainingCopies - 1) {
          applyCardPlayPostHooks(state, combat, dup.cardType, registry, rng);
          if (combat.result !== 'ongoing' || combat.forceEndTurn) {
            return finalizePlayedCard(
              state,
              combat,
              choice.pendingCardToDispose.card,
              choice.pendingCardToDispose.type,
              choice.pendingCardToDispose.exhaust,
              registry,
              rng,
              true,
            );
          }
        }
      }
    }

    return finalizePlayedCard(
      state,
      combat,
      choice.pendingCardToDispose.card,
      choice.pendingCardToDispose.type,
      choice.pendingCardToDispose.exhaust,
      registry,
      rng,
    );
  }

  if (!combat.pendingChoice && combat.result === 'ongoing' && (combat.slyQueue?.length ?? 0) > 0) {
    drainSlyQueue(state, combat, registry, rng);
  }
  if (
    !combat.pendingChoice &&
    combat.result === 'ongoing' &&
    (combat.pendingToolsOfTheTrade ?? 0) > 0
  ) {
    combat.pendingToolsOfTheTrade = 0;
    triggerToolsOfTheTrade(state, combat, registry, rng);
    checkCombatEnd(state, combat, registry, rng);
  }
  triggerUnceasingTopIfHandEmpty(state, combat, registry, rng);
  state.rngState = rng.getState();
  return state;
}

function executeEffectStep(
  state: GameState,
  combat: CombatState,
  step: EffectStep,
  cardTarget: 'single_enemy' | 'all_enemies' | 'self' | 'none',
  targetEnemy: EnemyInstance | null,
  registry: ContentRegistry,
  rng: SeededRng,
  vfxStyle: AttackVfxStyle = 'slash',
  xValue = 0,
  cardDamageDelta = 0,
  cardBlockDelta = 0,
  isAttackCard = true,
  isStrikeCard = false,
): void {
  const livingEnemies = combat.enemies.filter((e) => e.hp > 0);
  const targets =
    cardTarget === 'all_enemies'
      ? livingEnemies
      : targetEnemy && targetEnemy.hp > 0
        ? [targetEnemy]
        : [];

  switch (step.kind) {
    case 'damage': {
      const times = step.xTimes ? xValue : (step.times ?? 1);
      const hitTargets =
        step.isShiv && (combat.playerStatuses.fan_of_knives ?? 0) > 0
          ? livingEnemies
          : targets;
      const baseAmt = Math.max(0, step.amount + cardDamageDelta);
      let lifestealTotal = 0;
      for (let t = 0; t < times; t++) {
        if (state.hp <= 0) break;
        for (const enemy of hitTargets) {
          if (enemy.hp <= 0 || state.hp <= 0) continue;
          const dmg = previewCardDamage(
            state,
            combat,
            baseAmt,
            enemy,
            step.scaleArcana,
            step.isShiv,
            step.strengthMult ?? 1,
            isAttackCard,
            isAttackCard,
            isStrikeCard,
            isAttackCard,
          );
          const dealt = applyDamageToEnemy(
            state,
            combat,
            enemy,
            dmg,
            Boolean(step.ignoreBlock),
            registry,
            rng,
            vfxStyle,
            isAttackCard,
          );
          if (step.lifesteal && dealt > 0 && state.hp > 0) {
            lifestealTotal += dealt;
          }
        }
      }
      if (lifestealTotal > 0 && state.hp > 0) {
        healPlayerInCombat(state, combat, lifestealTotal, registry);
      }
      break;
    }
    case 'block': {
      const times = step.xTimes ? xValue : 1;
      const baseAmt = Math.max(0, step.amount + cardBlockDelta);
      for (let t = 0; t < times; t++) {
        const blk = computeBaseCardBlock(state, combat, baseAmt);
        gainPlayerBlock(state, combat, blk, registry, rng, 'card');
      }
      break;
    }
    case 'apply_status': {
      const arcanaBonus = step.scaleArcana ? computeArcanaBonus(state.attributes) : 0;
      const baseAmt = step.xTimes ? step.amount * (xValue + (step.xBonus ?? 0)) : step.amount;
      const amt = baseAmt === 0 ? 0 : baseAmt + (baseAmt > 0 ? arcanaBonus : 0);
      if (amt === 0) break;
      if (step.target === 'self') {
        const statusRes = applyPlayerStatus(state, combat, step.status, amt);
        if (statusRes.applied) {
          pushVfx(state, combat, {
            kind: 'status_applied',
            targetId: 'player',
            status: step.status,
            value: amt,
          });
        } else if (statusRes.blockedBy === 'ginger') {
          const gingerDef = registry.relics['ginger'];
          combat.log.push(`${gingerDef?.name ?? 'Ginger'}: Prevented Weak!`);
        } else if (statusRes.blockedBy === 'turnip') {
          const turnipDef = registry.relics['turnip'];
          combat.log.push(`${turnipDef?.name ?? 'Turnip'}: Prevented Frail!`);
        }
        // Keep Necrobinder Osty HP synced whenever bone_armor is modified directly
        if (step.status === 'bone_armor') {
          combat.ostyHp = Math.max(0, combat.playerStatuses.bone_armor ?? 0);
        }
        // Track total Mantra gained this combat (for Brilliance)
        if (step.status === 'mantra' && amt > 0) {
          combat.mantraGainedThisCombat += amt;
        }
        // Mantra >= 10 automatically enters Divinity (+3 Energy, 3x damage)!
        if (step.status === 'mantra' && (combat.playerStatuses.mantra ?? 0) >= 10) {
          combat.playerStatuses.mantra = (combat.playerStatuses.mantra ?? 10) - 10;
          if (combat.playerStatuses.mantra <= 0) delete combat.playerStatuses.mantra;
          const prevStance = combat.stance;
          if (prevStance === 'calm') combat.energy += 2;
          combat.stance = 'divinity';
          combat.energy += 3;
          if (prevStance !== 'divinity') {
            const mf = combat.playerStatuses.mental_fortress ?? 0;
            if (mf > 0) gainPlayerBlock(state, combat, mf, registry, rng);
            for (let i = combat.discardPile.length - 1; i >= 0; i--) {
              if (combat.hand.length >= 10) break;
              if (combat.discardPile[i].defId === 'wa_flurry_of_blows') {
                const [flurry] = combat.discardPile.splice(i, 1);
                combat.hand.push(flurry);
              }
            }
          }
          combat.log.push('Canticle reached 10: Entered DIVINITY (+3 Energy, 3× Damage)!');
        }
      } else if (step.target === 'all_enemies') {
        for (const enemy of livingEnemies) {
          applyEnemyStatus(state, combat, enemy, step.status, amt, registry, rng);
          if (step.status === 'poison') {
            pushVfx(state, combat, { kind: 'poison', targetId: enemy.uid, value: amt });
          } else if (step.status === 'doom') {
            pushVfx(state, combat, { kind: 'doom', targetId: enemy.uid, value: amt });
          } else {
            pushVfx(state, combat, {
              kind: 'status_applied',
              targetId: enemy.uid,
              status: step.status,
              value: amt,
            });
          }
        }
      } else if (targetEnemy && targetEnemy.hp > 0) {
        applyEnemyStatus(state, combat, targetEnemy, step.status, amt, registry, rng);
        if (step.status === 'poison') {
          pushVfx(state, combat, { kind: 'poison', targetId: targetEnemy.uid, value: amt });
        } else if (step.status === 'doom') {
          pushVfx(state, combat, { kind: 'doom', targetId: targetEnemy.uid, value: amt });
        } else {
          pushVfx(state, combat, {
            kind: 'status_applied',
            targetId: targetEnemy.uid,
            status: step.status,
            value: amt,
          });
        }
      }
      break;
    }
    case 'draw':
      drawCards(state, combat, registry, rng, step.amount);
      break;
    case 'draw_until_hand_size': {
      const needed = Math.max(0, step.targetSize - combat.hand.length);
      if (needed > 0) {
        drawCards(state, combat, registry, rng, needed);
      }
      break;
    }
    case 'gain_energy':
      if (!step.ifDiscardedThisTurn || combat.discardedThisTurn > 0) {
        combat.energy += step.amount;
      }
      break;
    case 'gain_souls': {
      const amt = step.levelScale
        ? computeLevelScaledSouls(state, step.levelScale, step.amount)
        : step.amount;
      state.souls += amt;
      state.stats.soulsEarned += amt;
      pushVfx(state, combat, { kind: 'soul_burst', value: amt });
      break;
    }
    case 'heal': {
      healPlayerInCombat(state, combat, step.amount, registry);
      break;
    }
    case 'lose_hp':
      losePlayerHp(state, combat, step.amount, registry, rng, { source: 'card' });
      break;
    case 'set_stance': {
      const prevStance = combat.stance;
      if (prevStance === 'calm' && step.stance !== 'calm') {
        combat.energy += 2;
        combat.log.push('Left Calm stance: +2 Energy!');
      }
      if (step.stance === 'divinity' && prevStance !== 'divinity') {
        combat.energy += 3;
      }
      combat.stance = step.stance;
      if (step.stance !== prevStance) {
        // Watcher Mental Fortress: gain Block whenever you change Stances!
        const mf = combat.playerStatuses.mental_fortress ?? 0;
        if (mf > 0) {
          gainPlayerBlock(state, combat, mf, registry, rng);
        }
        // Watcher Flurry of Blows: return from discard pile to hand whenever you change stances!
        for (let i = combat.discardPile.length - 1; i >= 0; i--) {
          if (combat.hand.length >= 10) break;
          if (combat.discardPile[i].defId === 'wa_flurry_of_blows') {
            const [flurry] = combat.discardPile.splice(i, 1);
            combat.hand.push(flurry);
          }
        }
      }
      if (step.stance === 'wrath' && prevStance !== 'wrath') {
        const rd = combat.playerStatuses.rushdown ?? 0;
        if (rd > 0) drawCards(state, combat, registry, rng, rd);
      }
      combat.log.push(`Entered ${step.stance.toUpperCase()} stance.`);
      break;
    }
    case 'add_card_to_hand': {
      const count = step.count ?? 1;
      for (let i = 0; i < count; i++) {
        if (combat.hand.length >= 10) break;
        combat.hand.push({
          uid: nextUid(state, 'tmpcard'),
          defId: step.cardId,
          upgrades: step.upgraded ?? 0,
        });
        onCombatCardCreated(state, combat, step.cardId, registry, rng);
      }
      break;
    }
    case 'add_random_card_to_hand': {
      const MAX_HAND = 10;
      const count = step.count ?? 1;
      const pool = Object.values(registry.cards).filter(
        (c) =>
          c.type === step.cardType &&
          (!step.archetype || c.archetype === step.archetype) &&
          c.rarity !== 'starter' &&
          c.rarity !== 'special' &&
          !c.excludeFromRewards &&
          c.id !== 'ic_feed' &&
          c.id !== 'ic_reaper' &&
          c.id !== 'si_distraction',
      );
      if (pool.length === 0) break;
      for (let i = 0; i < count; i++) {
        const chosen = rng.pick(pool);
        const created: CardInstance = {
          uid: nextUid(state, 'tmpcard'),
          defId: chosen.id,
          upgrades: 0,
          ...(step.zeroCostThisTurn ? { turnCostOverride: 0 } : {}),
        };
        if (combat.hand.length < MAX_HAND) {
          combat.hand.push(created);
          combat.log.push(
            `Added ${chosen.name}${step.zeroCostThisTurn ? ' (costs 0 this turn)' : ''} to your hand.`,
          );
        } else {
          combat.discardPile.push(created);
          combat.log.push(
            `Hand full — ${chosen.name}${step.zeroCostThisTurn ? ' (costs 0 this turn)' : ''} went to discard pile.`,
          );
        }
        onCombatCardCreated(state, combat, chosen.id, registry, rng);
      }
      break;
    }
    case 'add_card_to_discard': {
      const count = step.count ?? 1;
      for (let i = 0; i < count; i++) {
        combat.discardPile.push({
          uid: nextUid(state, 'tmpcard'),
          defId: step.cardId,
          upgrades: step.upgraded ?? 0,
        });
        onCombatCardCreated(state, combat, step.cardId, registry, rng);
      }
      break;
    }
    case 'add_card_to_draw': {
      const count = step.count ?? 1;
      for (let i = 0; i < count; i++) {
        const idx = rng.int(0, combat.drawPile.length);
        combat.drawPile.splice(idx, 0, {
          uid: nextUid(state, 'tmpcard'),
          defId: step.cardId,
          upgrades: 0,
        });
        onCombatCardCreated(state, combat, step.cardId, registry, rng);
      }
      break;
    }
    case 'exhaust_random': {
      for (let i = 0; i < step.count; i++) {
        if (combat.hand.length === 0) break;
        const idx = rng.int(0, combat.hand.length - 1);
        const [removed] = combat.hand.splice(idx, 1);
        onCardExhausted(state, combat, removed, registry, rng);
      }
      break;
    }
    case 'double_status': {
      const mult = step.multiplier ?? 2;
      if (step.target === 'self') {
        const cur = combat.playerStatuses[step.status] ?? 0;
        if (cur > 0) {
          const statusRes = applyPlayerStatus(state, combat, step.status, cur * (mult - 1));
          if (statusRes.blockedBy === 'ginger') {
            const gingerDef = registry.relics['ginger'];
            combat.log.push(`${gingerDef?.name ?? 'Ginger'}: Prevented Weak!`);
          } else if (statusRes.blockedBy === 'turnip') {
            const turnipDef = registry.relics['turnip'];
            combat.log.push(`${turnipDef?.name ?? 'Turnip'}: Prevented Frail!`);
          }
        }
      } else {
        const list = step.target === 'all_enemies' ? livingEnemies : targets;
        for (const enemy of list) {
          const cur = enemy.statuses[step.status] ?? 0;
          if (cur > 0) {
            applyEnemyStatus(state, combat, enemy, step.status, cur * (mult - 1), registry, rng);
          }
        }
      }
      break;
    }
    case 'damage_per_status': {
      for (const enemy of targets) {
        const stacks = enemy.statuses[step.status] ?? 0;
        if (stacks > 0) {
          const dmg = previewCardDamage(state, combat, stacks * step.multiplier, enemy, true, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, isAttackCard);
        }
      }
      break;
    }
    case 'damage_per_exhaust': {
      const count = combat.exhaustPile.length;
      if (count > 0) {
        for (const enemy of targets) {
          const dmg = previewCardDamage(state, combat, count * step.multiplier, enemy, false, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, isAttackCard);
        }
      }
      break;
    }
    case 'channel_orb': {
      const count = step.xTimes ? xValue : (step.count ?? 1);
      for (let i = 0; i < count; i++) {
        channelOrb(state, combat, step.orb, registry, rng);
      }
      break;
    }
    case 'evoke_orb': {
      const count = step.count ?? 1;
      for (let i = 0; i < count; i++) {
        evokeOrb(state, combat, registry, rng, Boolean(step.keep));
      }
      break;
    }
    case 'gain_orb_slot': {
      combat.orbSlots = Math.max(0, Math.min(10, combat.orbSlots + step.amount));
      while (combat.orbs.length > combat.orbSlots) {
        evokeOrb(state, combat, registry, rng, false);
      }
      break;
    }
    case 'recursion_orb': {
      const evoked = evokeOrb(state, combat, registry, rng, false);
      if (evoked) {
        channelOrb(state, combat, evoked.type, registry, rng, evoked.value);
      }
      break;
    }
    case 'summon_osty': {
      combat.ostyHp = Math.max(combat.ostyHp, combat.playerStatuses.bone_armor ?? 0) + step.amount;
      combat.playerStatuses.bone_armor = combat.ostyHp;
      combat.log.push(`Marrow grew stronger (+${step.amount} HP → ${combat.ostyHp}).`);
      break;
    }
    case 'osty_attack': {
      const base = combat.ostyHp + (step.bonus ?? 0);
      if (base > 0) {
        for (const enemy of targets) {
          const dmg = previewCardDamage(state, combat, base, enemy, false, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, 'doom', isAttackCard);
        }
      }
      break;
    }
    case 'end_turn': {
      combat.forceEndTurn = true;
      break;
    }
    case 'gain_stars':
      combat.stars += step.amount;
      break;
    case 'spend_stars_damage': {
      const spent = Math.max(0, combat.stars);
      if (spent >= step.minStars) {
        combat.stars = 0;
        const list = step.target === 'all_enemies' ? livingEnemies : targets;
        for (const enemy of list) {
          if (enemy.hp <= 0 || state.hp <= 0) continue;
          const dmg = previewCardDamage(state, combat, spent * step.damagePerStar, enemy, true, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, isAttackCard);
        }
      }
      break;
    }
    case 'forge_blade': {
      addStatus(combat.playerStatuses, 'forge', step.amount);
      const hasBlade =
        combat.hand.some((c) => c.defId === 'sovereign_blade') ||
        combat.drawPile.some((c) => c.defId === 'sovereign_blade') ||
        combat.discardPile.some((c) => c.defId === 'sovereign_blade');
      if (!hasBlade && combat.hand.length < 10) {
        combat.hand.push({ uid: nextUid(state, 'sblade'), defId: 'sovereign_blade', upgrades: 0 });
        onCombatCardCreated(state, combat, 'sovereign_blade', registry, rng);
      }
      break;
    }
    case 'damage_sovereign_blade': {
      const base = step.base + (combat.playerStatuses.forge ?? 0);
      for (const enemy of targets) {
        const dmg = previewCardDamage(state, combat, base, enemy, true, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
        applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, isAttackCard);
      }
      break;
    }
    case 'damage_equal_block': {
      for (const enemy of targets) {
        const dmg = previewCardDamage(state, combat, combat.block, enemy, false, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
        applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, isAttackCard);
      }
      break;
    }
    case 'damage_per_attack_played': {
      // Finisher does NOT count itself (attacksPlayedThisTurn was just incremented for Finisher)
      const hits = Math.max(0, combat.attacksPlayedThisTurn - 1);
      for (let i = 0; i < hits; i++) {
        if (state.hp <= 0) break;
        for (const enemy of targets) {
          if (enemy.hp <= 0 || state.hp <= 0) continue;
          const dmg = previewCardDamage(state, combat, step.amount, enemy, false, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, isAttackCard);
        }
      }
      break;
    }
    case 'damage_per_skill_in_hand': {
      const hits = combat.hand.filter((c) => {
        const d = registry.cards[c.defId];
        return d ? resolveCard(c, d).type === 'skill' : false;
      }).length;
      const baseAmt = Math.max(0, step.amount + cardDamageDelta);
      for (let i = 0; i < hits; i++) {
        if (state.hp <= 0 || combat.result !== 'ongoing') break;
        for (const enemy of targets) {
          if (enemy.hp <= 0 || state.hp <= 0 || combat.result !== 'ongoing') break;
          const dmg = previewCardDamage(
            state,
            combat,
            baseAmt,
            enemy,
            false,
            false,
            1,
            isAttackCard,
            isAttackCard,
            isStrikeCard,
            isAttackCard,
          );
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, isAttackCard);
        }
        if (targets.every((e) => e.hp <= 0) || state.hp <= 0 || combat.result !== 'ongoing') break;
      }
      break;
    }
    case 'damage_per_orb': {
      const hits = combat.orbs.length;
      for (let i = 0; i < hits; i++) {
        if (state.hp <= 0) break;
        for (const enemy of targets) {
          if (enemy.hp <= 0 || state.hp <= 0) continue;
          const dmg = previewCardDamage(state, combat, step.amount, enemy, false, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, isAttackCard);
        }
      }
      break;
    }
    case 'damage_claw': {
      const base = step.base + combat.clawBonus;
      for (const enemy of targets) {
        const dmg = previewCardDamage(state, combat, base, enemy, false, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
        applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, isAttackCard);
      }
      combat.clawBonus += step.scale;
      break;
    }
    case 'damage_per_mark': {
      for (const enemy of livingEnemies) {
        const marks = enemy.statuses.mark ?? 0;
        if (marks > 0) {
          applyDamageToEnemy(state, combat, enemy, marks, true, registry, rng, 'oath');
        }
      }
      break;
    }
    case 'gain_max_hp':
      state.bonusMaxHp = (state.bonusMaxHp ?? 0) + step.amount;
      state.maxHp += step.amount;
      state.hp = Math.min(state.maxHp, state.hp + step.amount);
      pushVfx(state, combat, { kind: 'heal', value: step.amount });
      syncRedSkull(state, combat, registry);
      break;
    case 'cleanse_debuffs': {
      const cleansed = cleansePlayerDebuffs(combat);
      if (cleansed.length > 0) {
        combat.log.push(`Cleansed ${cleansed.length} debuff(s).`);
      }
      break;
    }
    case 'double_block':
      if (combat.block > 0) {
        gainPlayerBlock(state, combat, combat.block, registry, rng);
      }
      break;
    case 'exhaust_hand_damage': {
      const toExhaust = combat.hand.splice(0);
      const count = toExhaust.length;
      for (const c of toExhaust) {
        onCardExhausted(state, combat, c, registry, rng);
      }
      for (let i = 0; i < count; i++) {
        if (state.hp <= 0) break;
        for (const enemy of targets) {
          if (enemy.hp <= 0 || state.hp <= 0) continue;
          const dmg = previewCardDamage(state, combat, step.perCard, enemy, false, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, 'fire', isAttackCard);
        }
      }
      break;
    }
    case 'discard_hand_draw': {
      const toDiscard = combat.hand.splice(0);
      const count = toDiscard.length;
      for (const c of toDiscard) {
        onCardDiscarded(state, combat, c, registry, rng, 'card');
      }
      drawCards(state, combat, registry, rng, count);
      drainSlyQueue(state, combat, registry, rng);
      break;
    }
    case 'choose_discard': {
      if (combat.hand.length === 0) break;
      const count = Math.min(step.count, combat.hand.length);
      if (combat.hand.length <= count) {
        const toDiscard = combat.hand.splice(0);
        for (const c of toDiscard) {
          onCardDiscarded(state, combat, c, registry, rng, 'card');
        }
        combat.log.push(`Discarded ${toDiscard.length} card(s).`);
        drainSlyQueue(state, combat, registry, rng);
      } else {
        combat.pendingChoice = {
          kind: 'discard_from_hand',
          title: count === 1 ? 'Discard a Card' : `Discard ${count} Cards`,
          subtitle: `Choose ${count} card${count > 1 ? 's' : ''} from your hand to discard.`,
          candidates: combat.hand.map((c) => ({ ...c })),
          minSelect: count,
          maxSelect: count,
        };
      }
      break;
    }
    case 'discard_random': {
      const toDiscard: CardInstance[] = [];
      for (let i = 0; i < step.count; i++) {
        if (combat.hand.length === 0) break;
        const idx = rng.int(0, combat.hand.length - 1);
        toDiscard.push(combat.hand.splice(idx, 1)[0]);
      }
      for (const removed of toDiscard) {
        onCardDiscarded(state, combat, removed, registry, rng, 'card');
      }
      drainSlyQueue(state, combat, registry, rng);
      break;
    }
    case 'discard_non_attacks': {
      const kept: CardInstance[] = [];
      const toDiscard: CardInstance[] = [];
      for (const c of combat.hand) {
        if (registry.cards[c.defId]?.type !== 'attack') {
          toDiscard.push(c);
        } else {
          kept.push(c);
        }
      }
      combat.hand = kept;
      for (const dc of toDiscard) {
        onCardDiscarded(state, combat, dc, registry, rng, 'card');
      }
      drainSlyQueue(state, combat, registry, rng);
      break;
    }
    case 'choose_exhaust': {
      if (combat.hand.length === 0) break;
      const count = Math.min(step.count, combat.hand.length);
      if (combat.hand.length <= count) {
        const toExhaust = combat.hand.splice(0, combat.hand.length);
        for (const c of toExhaust) {
          onCardExhausted(state, combat, c, registry, rng);
        }
      } else {
        combat.pendingChoice = {
          kind: 'exhaust_from_hand',
          title: count === 1 ? 'Exhaust a Card' : `Exhaust ${count} Cards`,
          subtitle: `Choose ${count} card${count > 1 ? 's' : ''} from your hand to Exhaust.`,
          candidates: combat.hand.map((c) => ({ ...c })),
          minSelect: count,
          maxSelect: count,
        };
      }
      break;
    }
    case 'choose_exhume': {
      if (combat.hand.length >= 10) {
        combat.log.push('Exhume had no room in hand (max 10 cards).');
        break;
      }
      const candidates = combat.exhaustPile.filter((c) => c.defId !== 'ic_exhume');
      if (candidates.length === 0) {
        combat.log.push('Exhume had no eligible cards in the Exhaust pile.');
        break;
      }
      const count = Math.min(step.count, candidates.length, 10 - combat.hand.length);
      if (candidates.length <= count) {
        for (let i = 0; i < count; i++) {
          const picked = candidates[i];
          const idx = combat.exhaustPile.findIndex((c) => c.uid === picked.uid);
          if (idx >= 0) {
            const [moved] = combat.exhaustPile.splice(idx, 1);
            combat.hand.push(moved);
            const cardName = registry.cards[moved.defId]?.name ?? moved.defId;
            combat.log.push(`Exhume returned ${cardName} from Exhaust pile to hand.`);
          }
        }
      } else {
        combat.pendingChoice = {
          kind: 'exhume_from_exhaust',
          title: count === 1 ? 'Exhume a Card' : `Exhume ${count} Cards`,
          subtitle: `Choose ${count} card${count > 1 ? 's' : ''} from your Exhaust pile to put into your hand.`,
          candidates: candidates.map((c) => ({ ...c })),
          minSelect: count,
          maxSelect: count,
        };
      }
      break;
    }
    case 'choose_dual_wield': {
      const copies = Math.max(1, step.copies);
      const candidates = combat.hand.filter((c) => {
        const d = registry.cards[c.defId];
        return d && (d.type === 'attack' || d.type === 'power');
      });
      if (candidates.length === 0) {
        combat.log.push('Dual Wield had no Attack or Power cards in hand to copy.');
      } else if (candidates.length === 1) {
        addDualWieldCopies(state, combat, candidates[0], copies, registry, rng);
      } else {
        combat.pendingChoice = {
          kind: 'dual_wield_from_hand',
          title: copies > 1 ? `Dual Wield (${copies} Copies)` : 'Dual Wield',
          subtitle: `Choose an Attack or Power in your hand to add ${copies} cop${copies === 1 ? 'y' : 'ies'} to your hand.`,
          candidates: candidates.map((c) => ({ ...c })),
          minSelect: 1,
          maxSelect: 1,
          dualWieldCopies: copies,
        };
      }
      break;
    }
    case 'choose_put_on_draw': {
      const source = step.from === 'hand' ? combat.hand : combat.discardPile;
      if (source.length === 0) break;
      const count = Math.min(step.count, source.length);
      if (source.length <= count) {
        while (source.length > 0) {
          combat.drawPile.push(source.pop()!);
        }
      } else {
        combat.pendingChoice = {
          kind: step.from === 'hand' ? 'put_on_draw_from_hand' : 'put_on_draw_from_discard',
          title: 'Place on Top of Draw Pile',
          subtitle: `Choose ${count} card${count > 1 ? 's' : ''} from your ${step.from === 'hand' ? 'hand' : 'discard pile'}.`,
          candidates: source.map((c) => ({ ...c })),
          minSelect: count,
          maxSelect: count,
        };
      }
      break;
    }
    case 'choose_setup_to_draw_top': {
      if (combat.hand.length === 0) break;
      const count = Math.min(step.count, combat.hand.length);
      if (combat.hand.length <= count) {
        while (combat.hand.length > 0) {
          const c = combat.hand.pop()!;
          c.freeUntilPlayed = true;
          combat.drawPile.push(c);
          const cardName = registry.cards[c.defId]?.name ?? c.defId;
          combat.log.push(
            `Setup placed ${cardName} on top of your draw pile (costs 0 until played).`,
          );
        }
      } else {
        combat.pendingChoice = {
          kind: 'setup_from_hand',
          title: 'Setup',
          subtitle:
            count === 1
              ? 'Choose a card in your hand to place on top of your draw pile (it costs 0 until played).'
              : `Choose ${count} cards in your hand to place on top of your draw pile (they cost 0 until played).`,
          candidates: combat.hand.map((c) => ({ ...c })),
          minSelect: count,
          maxSelect: count,
        };
      }
      break;
    }
    case 'choose_nightmare': {
      if (combat.hand.length === 0) {
        combat.log.push('Nightmare had no cards in hand to copy.');
        break;
      }
      const count = Math.max(1, step.count);
      if (combat.hand.length === 1) {
        queueNightmareCard(combat, combat.hand[0], count, registry);
      } else {
        combat.pendingChoice = {
          kind: 'nightmare_from_hand',
          title: 'Nightmare',
          subtitle: `Choose a card in your hand. Next turn, add ${count} copies of it into your hand.`,
          candidates: combat.hand.map((c) => ({ ...c })),
          minSelect: 1,
          maxSelect: 1,
          nightmareCount: count,
        };
      }
      break;
    }
    case 'scry': {
      const n = Math.min(step.count, combat.drawPile.length);
      if (n <= 0) break;
      // Top of drawPile is at the end of the array (drawCards pops from end)
      const topCards = combat.drawPile.slice(combat.drawPile.length - n).reverse();
      combat.pendingChoice = {
        kind: 'scry',
        title: `Scry ${n}`,
        subtitle: 'Select any cards to discard. Unselected cards remain on top of your Draw Pile.',
        candidates: topCards.map((c) => ({ ...c })),
        minSelect: 0,
        maxSelect: n,
        allowZero: true,
      };
      break;
    }
    case 'fetch_card': {
      const source = step.from === 'draw' ? combat.drawPile : combat.discardPile;
      if (source.length === 0 || combat.hand.length >= 10) break;
      const count = Math.min(step.count, source.length, 10 - combat.hand.length);
      if (source.length <= count) {
        for (let i = 0; i < count; i++) {
          combat.hand.push(source.pop()!);
        }
      } else {
        combat.pendingChoice = {
          kind: step.from === 'draw' ? 'fetch_from_draw' : 'fetch_from_discard',
          title: step.from === 'draw' ? 'Seek from Draw Pile' : 'Fetch from Discard Pile',
          subtitle: `Choose ${count} card${count > 1 ? 's' : ''} to put into your hand.`,
          candidates: source.map((c) => ({ ...c })),
          minSelect: count,
          maxSelect: count,
        };
      }
      break;
    }
    case 'fetch_zero_cost_discard': {
      for (let i = combat.discardPile.length - 1; i >= 0; i--) {
        if (combat.hand.length >= 10) break;
        const c = combat.discardPile[i];
        const d = registry.cards[c.defId];
        if (!d) continue;
        const rc = resolveCard(c, d);
        if (!rc.isXCost && getEffectiveCardCost(combat, c, d) === 0 && !rc.unplayable) {
          combat.discardPile.splice(i, 1);
          combat.hand.push(c);
        }
      }
      break;
    }
    case 'storm_of_steel': {
      const toDiscard = combat.hand.splice(0);
      const count = toDiscard.length;
      for (const c of toDiscard) {
        onCardDiscarded(state, combat, c, registry, rng, 'card');
      }
      for (let i = 0; i < count; i++) {
        if (combat.hand.length >= 10) break;
        combat.hand.push({
          uid: nextUid(state, 'shiv'),
          defId: 'shiv',
          upgrades: step.upgraded ?? 0,
        });
        onCombatCardCreated(state, combat, 'shiv', registry, rng);
      }
      drainSlyQueue(state, combat, registry, rng);
      break;
    }
    case 'next_turn_energy': {
      const amt = step.xTimes
        ? step.amount * (xValue + (step.xBonus ?? 0))
        : step.amount;
      combat.nextTurnEnergy += amt;
      break;
    }
    case 'next_turn_draw': {
      const amt = step.xTimes
        ? step.amount * (xValue + (step.xBonus ?? 0))
        : step.amount;
      combat.nextTurnDraw += amt;
      break;
    }
    case 'next_turn_block':
      combat.nextTurnBlock += computeBaseCardBlock(state, combat, step.amount);
      break;
    case 'if_target_status': {
      if (targetEnemy && (targetEnemy.statuses[step.status] ?? 0) > 0) {
        for (const sub of step.then) {
          executeEffectStep(state, combat, sub, cardTarget, targetEnemy, registry, rng, vfxStyle, xValue, cardDamageDelta, cardBlockDelta, isAttackCard, isStrikeCard);
        }
      }
      break;
    }
    case 'if_enemy_attacking': {
      const attacking =
        targetEnemy
          ? Boolean(targetEnemy.currentIntent.damage && targetEnemy.currentIntent.damage > 0)
          : livingEnemies.some((e) => Boolean(e.currentIntent.damage && e.currentIntent.damage > 0));
      if (attacking) {
        for (const sub of step.then) {
          executeEffectStep(state, combat, sub, cardTarget, targetEnemy, registry, rng, vfxStyle, xValue, cardDamageDelta, cardBlockDelta, isAttackCard, isStrikeCard);
        }
      }
      break;
    }
    case 'if_last_card_type': {
      if (combat.lastCardType === step.cardType) {
        for (const sub of step.then) {
          executeEffectStep(state, combat, sub, cardTarget, targetEnemy, registry, rng, vfxStyle, xValue, cardDamageDelta, cardBlockDelta, isAttackCard, isStrikeCard);
        }
      }
      break;
    }
    case 'if_stance': {
      const branch = combat.stance === step.stance ? step.then : (step.elseSteps ?? []);
      for (const sub of branch) {
        executeEffectStep(state, combat, sub, cardTarget, targetEnemy, registry, rng, vfxStyle, xValue, cardDamageDelta, cardBlockDelta, isAttackCard, isStrikeCard);
      }
      break;
    }
    case 'if_cards_played_lt': {
      // cardsPlayedThisTurn was just incremented for the current card; < maxCount means played BEFORE this card < maxCount
      if (combat.cardsPlayedThisTurn <= step.maxCount) {
        for (const sub of step.then) {
          executeEffectStep(state, combat, sub, cardTarget, targetEnemy, registry, rng, vfxStyle, xValue, cardDamageDelta, cardBlockDelta, isAttackCard, isStrikeCard);
        }
      }
      break;
    }
    case 'block_if_no_block': {
      if (combat.block === 0) {
        const blk = computeBaseCardBlock(state, combat, step.amount);
        gainPlayerBlock(state, combat, blk, registry, rng, 'card');
      }
      break;
    }
    case 'damage_on_kill': {
      for (const enemy of targets) {
        if (enemy.hp <= 0 || state.hp <= 0) continue;
        const dmg = previewCardDamage(state, combat, step.amount, enemy, step.scaleArcana, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
        applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, isAttackCard);
        if (enemy.hp <= 0 && state.hp > 0) {
          for (const sub of step.onKill) {
            executeEffectStep(state, combat, sub, cardTarget, enemy, registry, rng, vfxStyle, xValue, 0, 0, isAttackCard, isStrikeCard);
          }
        }
      }
      break;
    }
    case 'damage_brilliance': {
      const raw = step.base + combat.mantraGainedThisCombat;
      for (const enemy of targets) {
        if (enemy.hp <= 0 || state.hp <= 0) continue;
        const dmg = previewCardDamage(state, combat, raw, enemy, false, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
        applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, isAttackCard);
      }
      break;
    }
    case 'random_enemy_damage': {
      for (let i = 0; i < step.times; i++) {
        if (state.hp <= 0) break;
        const alive = combat.enemies.filter((e) => e.hp > 0);
        if (alive.length === 0) break;
        const enemy = rng.pick(alive);
        const dmg = previewCardDamage(state, combat, step.amount, enemy, false, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
        applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, isAttackCard);
      }
      break;
    }
    case 'upgrade_hand': {
      const upgradable = combat.hand.filter((c) => {
        const d = registry.cards[c.defId];
        return d && d.type !== 'curse' && d.type !== 'status' && c.upgrades < (d.maxUpgrades ?? 1);
      });
      if (step.all) {
        for (const c of upgradable) c.upgrades += 1;
      } else if (upgradable.length === 1) {
        upgradable[0].upgrades += 1;
      } else if (upgradable.length > 1) {
        combat.pendingChoice = {
          kind: 'upgrade_in_hand',
          title: 'Reinforce a Card',
          subtitle: 'Choose 1 card in your hand to Upgrade for this combat.',
          candidates: upgradable.map((c) => ({ ...c })),
          minSelect: 1,
          maxSelect: 1,
        };
      }
      break;
    }
    case 'upgrade_all_cards': {
      for (const pile of [combat.hand, combat.drawPile, combat.discardPile]) {
        for (const c of pile) {
          const d = registry.cards[c.defId];
          if (d && d.type !== 'curse' && d.type !== 'status' && c.upgrades < (d.maxUpgrades ?? 1)) {
            c.upgrades += 1;
          }
        }
      }
      combat.log.push('Apotheosis upgraded ALL cards for this combat!');
      break;
    }
    case 'damage_per_strike': {
      // +1 accounts for Perfected Strike itself, which was just spliced out of hand during play
      const allCards = [...combat.hand, ...combat.drawPile, ...combat.discardPile];
      const strikes = allCards.filter((c) => c.defId.toLowerCase().includes('strike')).length + 1;
      const raw = step.base + strikes * step.perStrike;
      for (const enemy of targets) {
        const dmg = previewCardDamage(state, combat, raw, enemy, false, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
        applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, isAttackCard);
      }
      break;
    }
    case 'damage_per_frost_channeled': {
      const raw = combat.frostChanneledThisCombat * step.multiplier;
      if (raw > 0) {
        for (const enemy of livingEnemies) {
          if (enemy.hp <= 0 || state.hp <= 0) continue;
          const dmg = previewCardDamage(state, combat, raw, enemy, false, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, 'oath', isAttackCard);
        }
      }
      break;
    }
    case 'damage_per_lightning_channeled': {
      const hits = combat.lightningChanneledThisCombat;
      for (let i = 0; i < hits; i++) {
        if (state.hp <= 0) break;
        const alive = combat.enemies.filter((e) => e.hp > 0);
        if (alive.length === 0) break;
        const enemy = rng.pick(alive);
        const dmg = previewCardDamage(state, combat, step.perHit, enemy, false, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
        applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, 'oath', isAttackCard);
      }
      break;
    }
    case 'play_top_draw_and_exhaust': {
      if (combat.drawPile.length === 0 && combat.discardPile.length > 0) {
        shuffleDiscardIntoDrawPile(state, combat, registry, rng);
      }
      const topCard = combat.drawPile.pop();
      if (!topCard) break;
      const topDef = registry.cards[topCard.defId];
      if (!topDef) {
        onCardExhausted(state, combat, topCard, registry, rng);
        break;
      }
      const topResolved = resolveCard(topCard, topDef);
      const medkitTop = isMedkitPlayableStatus(state, topDef, topResolved);
      const blueCandleTop = isBlueCandlePlayableCurse(state, topDef, topResolved);
      const restricted =
        isVelvetChokerCardLimitReached(combat, state, registry) ||
        (topResolved.unplayable && !medkitTop && !blueCandleTop) ||
        (topResolved.requireAllAttacks &&
          !combat.hand.every((c) => registry.cards[c.defId]?.type === 'attack')) ||
        (topResolved.requireOnlyAttackInHand &&
          combat.hand.some((c) => registry.cards[c.defId]?.type === 'attack')) ||
        (topResolved.requireEmptyDraw && combat.drawPile.length > 0);
      if (!restricted) {
        if (topCard.freeUntilPlayed) {
          delete topCard.freeUntilPlayed;
        }
        if (!applyCardPlayPreHooks(state, combat, topResolved.type, registry, rng)) {
          applyCardPlayPostHooks(state, combat, topResolved.type, registry, rng);
          if (topResolved.type !== 'power') {
            disposePlayedExhaustCard(state, combat, topCard, registry, rng);
          }
          break;
        }
        const liveTargets = combat.enemies.filter((e) => e.hp > 0);
        const randTarget = liveTargets.length > 0 ? rng.pick(liveTargets) : null;
        const topVfx: AttackVfxStyle = topDef.vfxStyle ?? 'slash';
        const topChemX = topResolved.isXCost ? getEquippedChemicalXBonus(state, registry) : 0;
        const topX = topResolved.isXCost ? combat.energy + topChemX : 0;
        combat.log.push(`Havoc played ${topResolved.name} and Exhausted it!`);
        if (topChemX > 0) {
          pushVfx(state, combat, { kind: 'relic_proc', relicId: 'chemical_x' });
          combat.log.push(`Alchemist's Reagent: +${topChemX} to X (X = ${topX}).`);
        }
        if (blueCandleTop) {
          pushVfx(state, combat, { kind: 'relic_proc', relicId: 'blue_candle' });
          losePlayerHp(state, combat, 1, registry, rng, { source: 'card' });
        }
        const topIsStrike = isStrikeCardName(topResolved.name);
        for (let si = 0; si < topResolved.effects.length; si++) {
          if (combat.result !== 'ongoing') break;
          executeEffectStep(
            state,
            combat,
            topResolved.effects[si],
            topResolved.target,
            randTarget,
            registry,
            rng,
            topVfx,
            topX,
            topCard.combatDamageDelta ?? 0,
            topCard.combatBlockDelta ?? 0,
            topResolved.type === 'attack',
            topIsStrike,
          );
          if (combat.enemies.every((e) => e.hp <= 0) || state.hp <= 0) {
            checkCombatEnd(state, combat, registry, rng);
            if (combat.result !== 'ongoing') {
              combat.pendingChoice = null;
              break;
            }
          }
          const openedSubChoice = (combat as CombatState).pendingChoice;
          if (openedSubChoice) {
            const subRemaining: EffectStep[] = [...topResolved.effects.slice(si + 1)];
            if (topResolved.type !== 'power') {
              subRemaining.push({ kind: 'exhaust_card_instance', card: topCard });
            }
            openedSubChoice.remainingSteps = subRemaining;
            openedSubChoice.remainingTargetType = topResolved.target;
            openedSubChoice.remainingTargetUid = randTarget?.uid;
            openedSubChoice.remainingVfxStyle = topVfx;
            openedSubChoice.remainingXValue = topX;
            openedSubChoice.remainingCardDamageDelta = topCard.combatDamageDelta ?? 0;
            openedSubChoice.remainingCardBlockDelta = topCard.combatBlockDelta ?? 0;
            openedSubChoice.remainingIsStrikeCard = topIsStrike;
            openedSubChoice.deferredPostHooks = [
              ...(openedSubChoice.deferredPostHooks ?? []),
              { card: topCard, cardType: topResolved.type },
            ];
            return;
          }
        }
        applyPerPlayCardScaling(topCard);
        applyCardPlayPostHooks(state, combat, topResolved.type, registry, rng);
      } else {
        combat.log.push(`Havoc exhausted ${topResolved.name} (cannot be played)!`);
      }
      if (restricted) {
        onCardExhausted(state, combat, topCard, registry, rng);
      } else if (topResolved.type !== 'power') {
        disposePlayedExhaustCard(state, combat, topCard, registry, rng);
      }
      break;
    }
    case 'second_wind': {
      const toExhaust: CardInstance[] = [];
      const kept: CardInstance[] = [];
      for (const c of combat.hand) {
        const d = registry.cards[c.defId];
        if (d && d.type !== 'attack') {
          toExhaust.push(c);
        } else {
          kept.push(c);
        }
      }
      combat.hand = kept;
      for (const c of toExhaust) {
        onCardExhausted(state, combat, c, registry, rng);
        const blk = computeBaseCardBlock(state, combat, step.blockPerCard);
        gainPlayerBlock(state, combat, blk, registry, rng, 'card');
      }
      if (toExhaust.length > 0) {
        combat.log.push(`Second Wind exhausted ${toExhaust.length} non-Attack card(s)!`);
      }
      break;
    }
    case 'draw_per_unique_orb': {
      const uniqueTypes = new Set(combat.orbs.map((o) => o.type)).size;
      if (uniqueTypes > 0) {
        drawCards(state, combat, registry, rng, uniqueTypes);
      }
      break;
    }
    case 'channel_random_orb': {
      const orbPool: OrbType[] = ['lightning', 'frost', 'dark', 'plasma'];
      for (let i = 0; i < step.count; i++) {
        channelOrb(state, combat, rng.pick(orbPool), registry, rng);
      }
      break;
    }
    case 'damage_per_enemy': {
      const count = livingEnemies.length;
      for (let i = 0; i < count; i++) {
        if (state.hp <= 0) break;
        for (const enemy of targets) {
          if (enemy.hp <= 0 || state.hp <= 0) continue;
          const dmg = previewCardDamage(state, combat, step.amount, enemy, false, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, isAttackCard);
        }
      }
      break;
    }
    case 'vault_extra_turn': {
      combat.forceExtraTurn = true;
      combat.log.push('Vault: Taking an extra turn!');
      break;
    }
    case 'wish_choice': {
      const upg = step.upgraded ? 1 : 0;
      combat.pendingChoice = {
        kind: 'wish_choice',
        title: 'Make a Wish',
        subtitle: 'Choose 1 blessing to manifest.',
        candidates: [
          { uid: `wish_pa_${++state.uidCounter}`, defId: 'wish_plated_armor', upgrades: upg },
          { uid: `wish_str_${++state.uidCounter}`, defId: 'wish_strength', upgrades: upg },
          { uid: `wish_souls_${++state.uidCounter}`, defId: 'wish_souls', upgrades: upg },
        ],
        minSelect: 1,
        maxSelect: 1,
      };
      break;
    }
    case 'judgment_execute': {
      for (const enemy of targets) {
        if (enemy.hp > 0 && enemy.hp <= step.threshold) {
          const prevHp = enemy.hp;
          enemy.hp = 0;
          pushVfx(state, combat, { kind: 'doom', targetId: enemy.uid, value: prevHp });
          combat.log.push(`Judgment condemned ${enemy.name}!`);
          handleEnemyDeath(state, combat, enemy, registry, rng);
        }
      }
      break;
    }
    case 'exhaust_card_instance': {
      disposePlayedExhaustCard(state, combat, step.card, registry, rng);
      break;
    }
    case 'temp_strength_down': {
      const list = step.target === 'all_enemies' ? livingEnemies : targets;
      for (const enemy of list) {
        if (enemy.hp <= 0) continue;
        const applied = addStatus(enemy.statuses, 'strength', -step.amount);
        if (applied) {
          addStatus(enemy.statuses, 'gain_strength', step.amount, true);
          pushVfx(state, combat, {
            kind: 'status_applied',
            targetId: enemy.uid,
            status: 'strength',
            value: -step.amount,
          });
        } else {
          combat.log.push(`${enemy.name}'s Artifact blocked Strength loss!`);
        }
      }
      break;
    }
    case 'damage_gain_unblocked_block': {
      for (const enemy of targets) {
        if (enemy.hp <= 0 || state.hp <= 0) continue;
        const dmg = previewCardDamage(state, combat, step.amount, enemy, false, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
        const hpBefore = enemy.hp;
        applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, isAttackCard);
        const unblocked = Math.max(0, hpBefore - enemy.hp);
        if (unblocked > 0 && state.hp > 0) {
          gainPlayerBlock(state, combat, unblocked, registry, rng, 'card');
        }
      }
      break;
    }
    case 'block_per_hand_card': {
      const handCount = combat.hand.length;
      if (handCount > 0) {
        const blk = computeBaseCardBlock(state, combat, handCount * step.amount);
        gainPlayerBlock(state, combat, blk, registry, rng, 'card');
      }
      break;
    }
    case 'exhaust_non_attacks': {
      const kept: CardInstance[] = [];
      const toExhaust: CardInstance[] = [];
      for (const c of combat.hand) {
        if (registry.cards[c.defId]?.type !== 'attack') {
          toExhaust.push(c);
        } else {
          kept.push(c);
        }
      }
      combat.hand = kept;
      for (const ex of toExhaust) {
        onCardExhausted(state, combat, ex, registry, rng);
      }
      break;
    }
    case 'draw_and_block_if_skill': {
      const drawn = drawCards(state, combat, registry, rng, 1);
      if (drawn.length > 0 && registry.cards[drawn[0].defId]?.type === 'skill') {
        const blk = computeBaseCardBlock(state, combat, step.amount);
        gainPlayerBlock(state, combat, blk, registry, rng, 'card');
      }
      break;
    }
    case 'damage_if_status': {
      for (const enemy of targets) {
        if (enemy.hp <= 0 || state.hp <= 0) continue;
        if ((enemy.statuses[step.status] ?? 0) > 0) {
          const dmg = previewCardDamage(state, combat, step.amount, enemy, false, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, isAttackCard);
        }
      }
      break;
    }
    case 'damage_plus_per_status': {
      for (const enemy of targets) {
        if (enemy.hp <= 0 || state.hp <= 0) continue;
        const stacks = Math.max(0, enemy.statuses[step.status] ?? 0);
        const raw = Math.max(0, step.base + stacks * step.perStack + cardDamageDelta);
        const dmg = previewCardDamage(state, combat, raw, enemy, false, false, 1, isAttackCard, isAttackCard, isStrikeCard, isAttackCard);
        applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, isAttackCard);
      }
      break;
    }
    case 'strength_per_target_status': {
      if (targetEnemy && targetEnemy.hp > 0) {
        const stacks = Math.max(0, targetEnemy.statuses[step.status] ?? 0);
        const gain = stacks * step.perStack;
        if (gain > 0) {
          addStatus(combat.playerStatuses, 'strength', gain);
          pushVfx(state, combat, {
            kind: 'status_applied',
            targetId: 'player',
            status: 'strength',
            value: gain,
          });
        }
      }
      break;
    }
    case 'apply_status_random_bounces': {
      const arcanaBonus = step.scaleArcana ? computeArcanaBonus(state.attributes) : 0;
      const amt = step.amount + arcanaBonus;
      for (let b = 0; b < step.bounces; b++) {
        const alive = combat.enemies.filter((e) => e.hp > 0);
        if (alive.length === 0) break;
        const enemy = rng.pick(alive);
        const applied = applyEnemyStatus(state, combat, enemy, step.status, amt, registry, rng);
        if (applied) {
          pushVfx(state, combat, {
            kind: 'status_applied',
            targetId: enemy.uid,
            status: step.status,
            value: amt,
          });
        } else {
          combat.log.push(`${enemy.name}'s Artifact negated ${step.status}!`);
        }
      }
      break;
    }
    case 'reduce_hand_cost_zero_this_turn': {
      let reducedCount = 0;
      for (const c of combat.hand) {
        const cardDef = registry.cards[c.defId];
        if (!cardDef) continue;
        const resolved = resolveCard(c, cardDef);
        if (!resolved.isXCost && !resolved.unplayable) {
          c.turnCostOverride = 0;
          reducedCount += 1;
        }
      }
      combat.log.push(`Reduced the cost of ${reducedCount} card(s) in hand to 0 this turn.`);
      break;
    }
  }
}

/** Trigger one end-of-turn passive pulse for a single Defect Orb; returns true if an effect occurred. */
function triggerOrbEndOfTurnPassive(
  state: GameState,
  combat: CombatState,
  orb: OrbInstance,
  focus: number,
  registry: ContentRegistry,
  rng: SeededRng,
): boolean {
  if (orb.type === 'lightning') {
    const alive = combat.enemies.filter((e) => e.hp > 0);
    const dmg = Math.max(0, 3 + focus);
    if (alive.length > 0 && dmg > 0) {
      if ((combat.playerStatuses.electro ?? 0) > 0) {
        for (const e of alive) {
          applyDamageToEnemy(state, combat, e, dmg, false, registry, rng, 'oath');
        }
      } else {
        applyDamageToEnemy(state, combat, rng.pick(alive), dmg, false, registry, rng, 'oath');
      }
      return true;
    }
    return false;
  }
  if (orb.type === 'frost') {
    const blk = Math.max(0, 2 + focus);
    if (blk > 0) {
      gainPlayerBlock(state, combat, blk, registry, rng);
      return true;
    }
    return false;
  }
  if (orb.type === 'dark') {
    const gain = Math.max(0, 6 + focus);
    if (gain > 0) {
      orb.value += gain;
      return true;
    }
    return false;
  }
  return false;
}

/**
 * Phase D (Part 1): Checks Well-Laid Plans retain prompt before running end-of-turn triggers.
 * If retain_from_hand opens, returns immediately; continueEnemyTurnPhase runs once resolved.
 */
export function beginEnemyTurnPhase(state: GameState, registry: ContentRegistry): GameState {
  const combat = state.combat;
  if (!combat || combat.result !== 'ongoing' || combat.pendingChoice) return state;
  combat.forceEndTurn = false;

  const wlp = combat.playerStatuses.well_laid_plans ?? 0;
  const retainAll = (combat.playerStatuses.retain_hand ?? 0) > 0;
  const runicPyramid = getEquippedRelics(state).find((r) => r.defId === 'runic_pyramid');
  const nonEtherealHand = combat.hand.filter((c) => {
    const d = registry.cards[c.defId];
    return !(d && resolveCard(c, d).ethereal);
  });
  if (
    wlp > 0 &&
    combat.hand.length > 0 &&
    !runicPyramid &&
    !retainAll &&
    !combat.forceExtraTurn &&
    nonEtherealHand.length > 0
  ) {
    const maxSelect = Math.min(wlp, nonEtherealHand.length);
    combat.pendingChoice = {
      kind: 'retain_from_hand',
      title:
        maxSelect === 1
          ? 'Well-Laid Plans: Retain a Card'
          : `Well-Laid Plans: Retain up to ${maxSelect} Cards`,
      subtitle: `Choose up to ${maxSelect} card${maxSelect > 1 ? 's' : ''} to Retain until next turn.`,
      candidates: nonEtherealHand.map((c) => ({ ...c })),
      minSelect: 0,
      maxSelect,
      allowZero: true,
      endTurnAfterResolve: true,
    };
    combat.log.push(`Well-Laid Plans: Choose up to ${maxSelect} card(s) to Retain.`);
    return state;
  }

  return continueEnemyTurnPhase(state, registry);
}

/**
 * Phase D (Part 2): End player's turn (Orbs passive, Metallicize, Plated Armor, Retain/Ethereal/Discard, Divinity exit).
 * Pure & synchronous — UI calls this via beginEnemyTurnAction (or after retain_from_hand resolves), then calls resolveSingleEnemyTurn per enemy.
 */
export function continueEnemyTurnPhase(state: GameState, registry: ContentRegistry): GameState {
  const combat = state.combat;
  if (!combat || combat.result !== 'ongoing' || combat.pendingChoice) return state;
  combat.forceEndTurn = false;
  const rng = new SeededRng(state.rngState);

  // End-of-turn relics (e.g. Orichalcum) fire BEFORE Metallicize and Plated Armor
  triggerRelics(state, combat, registry, rng, 'onTurnEnd');
  checkCombatEnd(state, combat, registry, rng);
  if (combat.result !== 'ongoing') {
    state.rngState = rng.getState();
    return state;
  }

  // End-of-turn player statuses
  const metallicize = combat.playerStatuses.metallicize ?? 0;
  if (metallicize > 0) {
    gainPlayerBlock(state, combat, metallicize, registry, rng);
  }
  const plated = combat.playerStatuses.plated_armor ?? 0;
  if (plated > 0) {
    gainPlayerBlock(state, combat, plated, registry, rng);
  }
  // Watcher Like Water: if in Calm at end of turn, gain Block!
  const likeWater = combat.playerStatuses.like_water ?? 0;
  if (likeWater > 0 && combat.stance === 'calm') {
    gainPlayerBlock(state, combat, likeWater, registry, rng);
  }
  // Ironclad Combust: at end of turn, lose 1 HP and deal damage to ALL enemies!
  const combust = combat.playerStatuses.combust ?? 0;
  if (combust > 0) {
    losePlayerHp(state, combat, 1, registry, rng, { source: 'card' });
    if (combat.result !== 'ongoing') {
      state.rngState = rng.getState();
      return state;
    }
    for (const e of combat.enemies) {
      if (e.hp > 0) {
        applyDamageToEnemy(state, combat, e, combust, false, registry, rng, 'fire', false);
      }
    }
    combat.log.push(`Combust dealt ${combust} damage to ALL enemies!`);
    checkCombatEnd(state, combat, registry, rng);
    if (combat.result !== 'ongoing') {
      state.rngState = rng.getState();
      return state;
    }
  }

  // Defect Orbs end-of-turn passive triggers
  const focus = combat.playerStatuses.focus_orb ?? 0;
  const cablesInst = getEquippedRelics(state).find((r) => r.defId === 'gold_plated_cables');
  const cablesDef = cablesInst ? registry.relics[cablesInst.defId] : undefined;
  const extraFrontTriggers = cablesInst
    ? cablesDef
      ? getRelicValue(cablesDef, cablesInst.copies)
      : getGoldPlatedCablesExtraTriggers(cablesInst.copies)
    : 0;
  for (let i = 0; i < combat.orbs.length; i++) {
    const orb = combat.orbs[i];
    triggerOrbEndOfTurnPassive(state, combat, orb, focus, registry, rng);
    if (i === 0 && cablesInst && extraFrontTriggers > 0) {
      let extraFired = 0;
      for (let t = 0; t < extraFrontTriggers; t++) {
        if (triggerOrbEndOfTurnPassive(state, combat, orb, focus, registry, rng)) {
          extraFired += 1;
        }
      }
      if (extraFired > 0) {
        pushVfx(state, combat, {
          kind: 'relic_proc',
          relicId: cablesDef?.id ?? cablesInst.defId,
        });
        combat.log.push(
          `${cablesDef?.name ?? 'Gold-Plated Cables'}: Triggered frontmost ${orb.type} orb passive ${extraFired} additional time(s).`,
        );
      }
    }
  }
  checkCombatEnd(state, combat, registry, rng);
  if (combat.result !== 'ongoing') {
    state.rngState = rng.getState();
    return state;
  }

  // End-of-turn Status & Curse penalties in hand (Burn, Regret, Doubt!)
  const handCountAtEnd = combat.hand.length;
  let doubtWeakToApply = 0;
  for (const card of [...combat.hand]) {
    if (state.hp <= 0 || combat.result !== 'ongoing') break;
    if (card.defId === 'burn') {
      const burnDmg = card.upgrades > 0 ? 4 : 2;
      applyDamageToPlayer(state, combat, burnDmg, { isBurn: true }, registry, rng);
      if (state.hp <= 0) {
        checkCombatEnd(state, combat, registry, rng);
      }
    } else if (card.defId === 'regret') {
      if (losePlayerHp(state, combat, handCountAtEnd, registry, rng, { source: 'card' })) {
        combat.log.push(`Regret caused -${handCountAtEnd} HP loss!`);
      }
    } else if (card.defId === 'doubt') {
      doubtWeakToApply += 1;
    }
  }
  checkCombatEnd(state, combat, registry, rng);
  if (combat.result !== 'ongoing') {
    state.rngState = rng.getState();
    return state;
  }

  // Divinity exits at end of turn (triggers Mental Fortress & Flurry of Blows!)
  if (combat.stance === 'divinity') {
    combat.stance = 'none';
    const mf = combat.playerStatuses.mental_fortress ?? 0;
    if (mf > 0) gainPlayerBlock(state, combat, mf, registry, rng);
    for (let i = combat.discardPile.length - 1; i >= 0; i--) {
      if (combat.discardPile[i].defId === 'wa_flurry_of_blows' && combat.hand.length < 10) {
        const [flurry] = combat.discardPile.splice(i, 1);
        combat.hand.push(flurry);
      }
    }
  }

  // Handle hand: Retain (or retainThisTurn, Equilibrium retain_hand, or Runic Pyramid) stays, Ethereal exhausts, rest discarded
  const retainAll = (combat.playerStatuses.retain_hand ?? 0) > 0;
  const runicPyramid = getEquippedRelics(state).find((r) => r.defId === 'runic_pyramid');
  const remainingHand: CardInstance[] = [];
  const etherealToExhaust: CardInstance[] = [];
  let keptByPyramid = 0;
  for (const card of combat.hand.splice(0)) {
    const def = registry.cards[card.defId];
    const resolved = def ? resolveCard(card, def) : null;
    const retainedThisTurn = Boolean(card.retainThisTurn);
    delete card.retainThisTurn;
    if (resolved?.ethereal) {
      etherealToExhaust.push(card);
    } else if (resolved?.retain || retainedThisTurn || retainAll || runicPyramid) {
      // Watcher Sands of Time: when Retained, lower its cost by 1 this combat!
      if (card.defId === 'wa_sands_of_time' && (resolved?.retain || retainedThisTurn || retainAll)) {
        card.combatCostDelta = (card.combatCostDelta ?? 0) - 1;
      }
      if (!resolved?.retain && !retainedThisTurn && !retainAll && runicPyramid) {
        keptByPyramid += 1;
      }
      remainingHand.push(card);
    } else {
      onCardDiscarded(state, combat, card, registry, rng, 'end_turn');
    }
  }
  combat.hand = remainingHand;
  if (runicPyramid && keptByPyramid > 0) {
    const pyramidDef = registry.relics[runicPyramid.defId];
    pushVfx(state, combat, { kind: 'relic_proc', relicId: runicPyramid.defId });
    combat.log.push(
      `${pyramidDef?.name ?? 'Runic Pyramid'}: Kept ${keptByPyramid} card(s) in hand.`,
    );
  }
  for (const card of etherealToExhaust) {
    onCardExhausted(state, combat, card, registry, rng);
    if (combat.result !== 'ongoing') break;
  }
  if (combat.result !== 'ongoing') {
    state.rngState = rng.getState();
    return state;
  }

  // Clear turn-only cost overrides (Infernal Blade, Mummified Hand) across all combat piles
  for (const pile of [combat.hand, combat.drawPile, combat.discardPile, combat.exhaustPile]) {
    for (const c of pile) {
      if (c.turnCostOverride !== undefined) {
        delete c.turnCostOverride;
      }
    }
  }

  // Flex temporary Strength loss expires at end of turn
  const strDown = combat.playerStatuses.strength_down ?? 0;
  if (strDown > 0) {
    addStatus(combat.playerStatuses, 'strength', -strDown, true);
    delete combat.playerStatuses.strength_down;
  }

  // Duality temporary Dexterity loss expires at end of turn
  const dexDown = combat.playerStatuses.dexterity_down ?? 0;
  if (dexDown > 0) {
    addStatus(combat.playerStatuses, 'dexterity', -dexDown, true);
    delete combat.playerStatuses.dexterity_down;
  }

  // Clear turn-only buffs (Double Tap, Burst, Rage, Double Damage, No Draw, Retain Hand) and enemy Choked
  delete combat.playerStatuses.double_tap;
  delete combat.playerStatuses.burst;
  delete combat.playerStatuses.rage;
  delete combat.playerStatuses.double_damage;
  delete combat.playerStatuses.no_draw;
  delete combat.playerStatuses.retain_hand;
  for (const e of combat.enemies) {
    delete e.statuses.choked;
  }

  // Phase D: Decrement player-turn temporary debuffs (Weak & Frail affect player's turn;
  // Vulnerable affects incoming enemy attacks and decrements in Phase F after enemies act).
  for (const s of ['weak', 'frail'] as const) {
    if ((combat.playerStatuses[s] ?? 0) > 0) {
      addStatus(combat.playerStatuses, s, -1);
    }
  }
  // Apply Doubt Weak AFTER end-of-turn Weak decrement so it persists into the player's next turn!
  if (doubtWeakToApply > 0) {
    const statusRes = applyPlayerStatus(state, combat, 'weak', doubtWeakToApply);
    if (statusRes.applied) {
      combat.log.push(`Doubt applied ${doubtWeakToApply} Weak!`);
    } else if (statusRes.blockedBy === 'ginger') {
      const gingerDef = registry.relics['ginger'];
      combat.log.push(`${gingerDef?.name ?? 'Ginger'}: Negated Doubt's Weak!`);
    } else if (statusRes.blockedBy === 'turnip') {
      const turnipDef = registry.relics['turnip'];
      combat.log.push(`${turnipDef?.name ?? 'Turnip'}: Prevented Frail!`);
    } else if (statusRes.blockedBy === 'artifact') {
      combat.log.push(`Artifact negated Doubt's Weak!`);
    }
  }

  // StS 2 Doom on Player (e.g., Soul Nexus Soul Drain): executes at end of player turn when Doom >= remaining HP!
  const playerDoom = combat.playerStatuses.doom ?? 0;
  if (state.hp > 0 && playerDoom > 0 && playerDoom >= state.hp) {
    const prevHp = state.hp;
    state.hp = 0;
    pushVfx(state, combat, { kind: 'doom', targetId: 'player', value: playerDoom });
    combat.log.push(`You succumbed to Doom (${playerDoom} ≥ ${prevHp} HP)!`);
    checkCombatEnd(state, combat, registry, rng);
  }

  combat.playerVulnerableJustApplied = false;
  state.rngState = rng.getState();
  return state;
}

/**
 * Phase E (Single Enemy): Resolve one living enemy's DoTs, intent, debuff decrement, and intent advance.
 */
export function resolveSingleEnemyTurn(
  state: GameState,
  enemyUid: string,
  registry: ContentRegistry,
): GameState {
  const combat = state.combat;
  if (!combat || combat.result !== 'ongoing' || combat.pendingChoice) return state;

  const enemy = combat.enemies.find((e) => e.uid === enemyUid);
  if (!enemy || enemy.hp <= 0) return state;

  const rng = new SeededRng(state.rngState);
  enemy.block = 0;

  // Enemy Poison / Bleed tick
  if ((enemy.statuses.poison ?? 0) > 0) {
    const poisonTicks = 1 + Math.max(0, combat.playerStatuses.accelerant ?? 0);
    for (let t = 0; t < poisonTicks; t++) {
      const poison = enemy.statuses.poison ?? 0;
      if (poison <= 0) break;
      applyDamageToEnemy(state, combat, enemy, poison, true, registry, rng);
      addStatus(enemy.statuses, 'poison', -1);
      checkCombatEnd(state, combat, registry, rng);
      if ((enemy.statuses.poison ?? 0) <= 0 || enemy.hp <= 0 || combat.result !== 'ongoing') break;
    }
    if (enemy.hp <= 0 || combat.result !== 'ongoing') {
      state.rngState = rng.getState();
      return state;
    }
  }
  const bleed = enemy.statuses.bleed ?? 0;
  if (bleed > 0) {
    applyDamageToEnemy(state, combat, enemy, bleed, true, registry, rng);
    addStatus(enemy.statuses, 'bleed', -Math.ceil(bleed / 2));
    checkCombatEnd(state, combat, registry, rng);
    if (enemy.hp <= 0 || combat.result !== 'ongoing') {
      state.rngState = rng.getState();
      return state;
    }
  }

  // Execute intent (using canonical enemy damage calculation)
  const intent = enemy.currentIntent;
  if (intent.block) {
    enemy.block += intent.block;
    pushVfx(state, combat, {
      kind: 'enemy_block',
      targetId: enemy.uid,
      value: intent.block,
    });
    combat.log.push(`${enemy.name} gained ${intent.block} Block.`);
  }
  if (intent.damage) {
    const hits = intent.hits ?? 1;
    const str = enemy.statuses.strength ?? 0;
    let perHit = Math.max(0, intent.damage + str);
    if ((enemy.statuses.weak ?? 0) > 0) {
      perHit = applyEnemyWeakDamageReduction(perHit, state);
    }
    // Note: Wrath & player Vulnerable are applied inside applyDamageToPlayer
    for (let h = 0; h < hits; h++) {
      applyDamageToPlayer(state, combat, perHit, { attackerEnemy: enemy }, registry, rng);
      if (state.hp <= 0) {
        checkCombatEnd(state, combat, registry, rng);
      }
      if (combat.result !== 'ongoing' || state.hp <= 0 || enemy.hp <= 0) break;
    }
    if (enemy.hp <= 0 || combat.result !== 'ongoing') {
      checkCombatEnd(state, combat, registry, rng);
      state.rngState = rng.getState();
      return state;
    }
  }
  if (intent.status && intent.statusAmount) {
    if (intent.status === 'vulnerable' && (combat.playerStatuses.vulnerable ?? 0) === 0) {
      combat.playerVulnerableJustApplied = true;
    }
    const statusRes = applyPlayerStatus(state, combat, intent.status, intent.statusAmount);
    if (statusRes.applied) {
      if (intent.status === 'doom') {
        pushVfx(state, combat, { kind: 'doom', targetId: 'player', value: intent.statusAmount });
      } else {
        pushVfx(state, combat, {
          kind: 'status_applied',
          targetId: 'player',
          status: intent.status,
          value: intent.statusAmount,
        });
      }
      combat.log.push(`${enemy.name} inflicted ${intent.statusAmount} ${intent.status}.`);
    } else if (statusRes.blockedBy === 'ginger') {
      const gingerDef = registry.relics['ginger'];
      combat.log.push(`${gingerDef?.name ?? 'Ginger'}: Negated ${enemy.name}'s Weak!`);
    } else if (statusRes.blockedBy === 'turnip') {
      const turnipDef = registry.relics['turnip'];
      combat.log.push(`${turnipDef?.name ?? 'Turnip'}: Negated ${enemy.name}'s Frail!`);
    } else {
      combat.log.push(`Artifact negated ${enemy.name}'s ${intent.status}!`);
    }
  }
  if (intent.selfStatus && intent.selfStatusAmount) {
    addStatus(enemy.statuses, intent.selfStatus, intent.selfStatusAmount);
    pushVfx(state, combat, {
      kind: 'status_applied',
      targetId: enemy.uid,
      status: intent.selfStatus,
      value: intent.selfStatusAmount,
    });
    combat.log.push(`${enemy.name} gained +${intent.selfStatusAmount} ${intent.selfStatus}.`);
  }

  // Decrement enemy temporary debuffs
  for (const s of ['weak', 'vulnerable', 'frail'] as const) {
    if ((enemy.statuses[s] ?? 0) > 0) {
      addStatus(enemy.statuses, s, -1);
    }
  }

  // Restore temporary Strength loss (Piercing Wail / Dark Shackles) at end of enemy turn
  const gainStr = enemy.statuses.gain_strength ?? 0;
  if (gainStr > 0) {
    addStatus(enemy.statuses, 'strength', gainStr);
    delete enemy.statuses.gain_strength;
  }

  // StS 2 Necrobinder Doom: executes at end of enemy turn when Doom >= remaining HP!
  const doom = enemy.statuses.doom ?? 0;
  if (enemy.hp > 0 && doom > 0 && doom >= enemy.hp) {
    enemy.hp = 0;
    pushVfx(state, combat, { kind: 'doom', targetId: enemy.uid, value: doom });
    combat.log.push(`${enemy.name} succumbed to Doom!`);
    handleEnemyDeath(state, combat, enemy, registry, rng);
  }

  // Advance enemy intent pattern
  const def = registry.enemies[enemy.defId];
  if (def && def.pattern.length > 0) {
    enemy.intentIndex = (enemy.intentIndex + 1) % def.pattern.length;
    enemy.currentIntent = { ...def.pattern[enemy.intentIndex] };
  }

  checkCombatEnd(state, combat, registry, rng);
  state.rngState = rng.getState();
  return state;
}

/**
 * Phase F: End of round — decrement player Vulnerable (unless just applied), then begin next Player Turn.
 */
export function finishEnemyTurnPhase(state: GameState, registry: ContentRegistry): GameState {
  const combat = state.combat;
  if (!combat || combat.result !== 'ongoing' || combat.pendingChoice) return state;

  const rng = new SeededRng(state.rngState);

  if (!combat.playerVulnerableJustApplied && (combat.playerStatuses.vulnerable ?? 0) > 0) {
    addStatus(combat.playerStatuses, 'vulnerable', -1);
  }
  combat.playerVulnerableJustApplied = false;

  checkCombatEnd(state, combat, registry, rng);
  if (combat.result === 'ongoing') {
    beginPlayerTurn(state, combat, registry, rng);
  }

  state.rngState = rng.getState();
  return state;
}

/**
 * Synchronous full Enemy Turn (Phases D -> E -> F) used by headless tests & simulations.
 */
export function endPlayerTurn(state: GameState, registry: ContentRegistry): GameState {
  const combat = state.combat;
  if (!combat || combat.result !== 'ongoing' || combat.pendingChoice) return state;

  beginEnemyTurnPhase(state, registry);
  if (combat.pendingChoice) {
    return state;
  }
  const livingIds = combat.enemies.filter((e) => e.hp > 0).map((e) => e.uid);
  for (const eid of livingIds) {
    if (state.combat?.result !== 'ongoing') break;
    resolveSingleEnemyTurn(state, eid, registry);
  }
  if (state.combat?.result === 'ongoing') {
    finishEnemyTurnPhase(state, registry);
  }
  return state;
}
