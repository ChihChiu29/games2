import {
  computeArcanaBonus,
  computeBaseEnergy,
  computeCardBlockBonus,
  computeExtraDrawChance,
  computeInnateStrength,
  computeMinionCardDropChance,
  computeMinionRelicDropChance,
  computeSoulsMultiplier,
  computeStartingBlock,
  computeStatusDamageReduction,
} from './attributes';
import { isCardInClassPool, resolveCard } from './cards';
import { GATE_BOSS_UNLOCK_LABELS } from './mapGen';
import { getEquippedRelics, getRelicLevel, getRelicValue } from './relics';
import type { ContentRegistry } from './registry';
import { SeededRng } from './rng';
import type {
  AttackVfxStyle,
  CardInstance,
  CardType,
  CombatState,
  EffectStep,
  EnemyInstance,
  GameState,
  MapNode,
  OrbInstance,
  OrbType,
  RelicHook,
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
  if (combat.vfxQueue.length > 24) {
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
  'bias',
  'wraith_form',
  'no_draw',
  'fasting',
  'choked',
  'talk_to_the_hand',
  'corpse_explosion',
]);

const STAT_DEBUFFABLE = new Set<StatusId>(['strength', 'dexterity', 'focus_orb']);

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
  if (next <= 0 && status !== 'strength' && status !== 'dexterity' && status !== 'focus_orb') {
    delete map[status];
  } else {
    map[status] = next;
  }
  return true;
}

function gainPlayerBlock(
  state: GameState,
  combat: CombatState,
  amount: number,
  registry: ContentRegistry,
  rng: SeededRng,
): void {
  if (amount <= 0) return;
  combat.block += amount;
  pushVfx(state, combat, { kind: 'block', value: amount });
  const jugg = combat.playerStatuses.juggernaut ?? 0;
  if (jugg > 0) {
    const living = combat.enemies.filter((e) => e.hp > 0);
    if (living.length > 0) {
      applyDamageToEnemy(state, combat, rng.pick(living), jugg, false, registry, rng);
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
  const fnp = combat.playerStatuses.feel_no_pain ?? 0;
  if (fnp > 0) {
    gainPlayerBlock(state, combat, fnp, registry, rng);
  }
  const de = combat.playerStatuses.dark_embrace ?? 0;
  if (de > 0) {
    drawCards(combat, rng, de);
  }
  // Ironclad Sentinel: if Exhausted, gain 2 (3) Energy!
  if (card.defId === 'ic_sentinel') {
    const gain = card.upgrades > 0 ? 3 : 2;
    combat.energy += gain;
    combat.log.push(`Sentinel exhausted: +${gain} Energy!`);
  }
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
): number {
  let dmg = baseDamage;
  dmg += (combat.playerStatuses.strength ?? 0) * strengthMult;
  if (isShiv) {
    dmg += combat.playerStatuses.accuracy ?? 0;
  }
  if (scaleArcana) {
    dmg += computeArcanaBonus(state.attributes);
  }
  if (combat.stance === 'divinity') {
    dmg = Math.floor(dmg * 3);
  } else if (combat.stance === 'wrath') {
    dmg = Math.floor(dmg * 2);
  }
  if ((combat.playerStatuses.weak ?? 0) > 0) {
    dmg = Math.floor(dmg * 0.75);
  }
  if (target && (target.statuses.vulnerable ?? 0) > 0) {
    dmg = Math.floor(dmg * 1.5);
  }
  return Math.max(0, dmg);
}

export function getEffectiveCardCost(
  combat: CombatState,
  card: CardInstance,
  def: import('./types').CardDef,
): number {
  const r = resolveCard(card, def);
  if (r.isXCost) return 0;
  let cost = r.cost + (card.combatCostDelta ?? 0);
  if (card.defId === 'ic_blood_for_blood') {
    cost -= combat.hpLostCountThisCombat ?? 0;
  } else if (card.defId === 'si_eviscerate') {
    cost -= combat.discardedThisTurn ?? 0;
  }
  return Math.max(0, cost);
}

export function isCardPlayableInCombat(
  combat: CombatState,
  card: CardInstance,
  registry: ContentRegistry,
): boolean {
  if (combat.pendingChoice || combat.forceEndTurn) return false;
  const def = registry.cards[card.defId];
  if (!def) return false;
  const r = resolveCard(card, def);
  if (r.unplayable) return false;
  if (!r.isXCost && getEffectiveCardCost(combat, card, def) > combat.energy) return false;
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

export function previewCardBlock(state: GameState, combat: CombatState, baseBlock: number): number {
  let blk = baseBlock + computeCardBlockBonus(state.attributes) + (combat.playerStatuses.dexterity ?? 0);
  if ((combat.playerStatuses.frail ?? 0) > 0) {
    blk = Math.floor(blk * 0.75);
  }
  return Math.max(0, blk);
}

/**
 * Canonical enemy incoming attack damage calculation (single source of truth
 * for both UI intent previews and actual Enemy Turn attack execution).
 * See docs/gen_effect_order.md Section 3.
 */
export function previewEnemyIntentDamage(
  combat: CombatState,
  enemy: EnemyInstance,
): { base: number; effective: number; hits: number } | null {
  const intent = enemy.currentIntent;
  if (!intent.damage) return null;
  const base = intent.damage;
  const hits = intent.hits ?? 1;
  let dmg = Math.max(0, base + (enemy.statuses.strength ?? 0));
  if ((enemy.statuses.weak ?? 0) > 0) {
    dmg = Math.floor(dmg * 0.75);
  }
  if (combat.stance === 'wrath') {
    dmg = Math.floor(dmg * 2);
  }
  if ((combat.playerStatuses.vulnerable ?? 0) > 0) {
    dmg = Math.floor(dmg * 1.5);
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
  liveCost?: number;
  isLethal?: boolean;
}

/**
 * Computes live effective damage/block numbers AND whether this card will slay `target`.
 */
export function computeLiveCardMetrics(
  state: GameState,
  combat: CombatState,
  card: CardInstance,
  def: import('./types').CardDef,
  target: EnemyInstance | null,
): LiveCardMetrics {
  const r = resolveCard(card, def);
  let desc = r.description;
  let baseDamage: number | undefined;
  let liveDamage: number | undefined;
  let baseBlock: number | undefined;
  let liveBlock: number | undefined;
  const liveCost = r.isXCost ? undefined : getEffectiveCardCost(combat, card, def);
  let totalProjectedDmg = 0;
  let totalUnblockableDmg = 0;
  let isJudgmentLethal = false;
  let pendingMarkOnTarget = 0;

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
      const mult = step.xTimes ? combat.energy : (step.times ?? 1);
      if (step.ignoreBlock) {
        totalUnblockableDmg += live * mult;
      } else {
        totalProjectedDmg += live * mult;
      }
    } else if (step.kind === 'damage_per_enemy') {
      const livingCount = combat.enemies.filter((e) => e.hp > 0).length;
      const perHit = previewCardDamage(state, combat, step.amount, target, false);
      if (baseDamage === undefined) {
        baseDamage = step.amount;
        liveDamage = perHit;
        if (perHit !== step.amount) {
          desc = desc.replace(new RegExp(`\\b${step.amount}\\b(?=\\s+damage)`), `${perHit}`);
        }
      }
      totalProjectedDmg += perHit * livingCount;
      if (livingCount > 0) desc = `${desc} (${perHit}×${livingCount})`;
    } else if (step.kind === 'damage_per_strike') {
      const allCards = [...combat.hand, ...combat.drawPile, ...combat.discardPile];
      const strikeCount = allCards.filter((c) => c.defId.toLowerCase().includes('strike')).length;
      const raw = step.base + strikeCount * step.perStrike;
      const live = previewCardDamage(state, combat, raw, target, false);
      baseDamage = step.base;
      liveDamage = live;
      totalProjectedDmg += live;
      desc = `${desc} (${live} dmg)`;
    } else if (step.kind === 'damage_per_frost_channeled') {
      const raw = combat.frostChanneledThisCombat * step.multiplier;
      const live = raw > 0 ? previewCardDamage(state, combat, raw, target, false) : 0;
      totalProjectedDmg += live;
      desc = `${desc} (${live} dmg)`;
    } else if (step.kind === 'damage_per_lightning_channeled') {
      const hits = combat.lightningChanneledThisCombat;
      const perHit = previewCardDamage(state, combat, step.perHit, target, false);
      totalProjectedDmg += perHit * hits;
      desc = `${desc} (${perHit}×${hits})`;
    } else if (step.kind === 'damage_equal_block') {
      const live = previewCardDamage(state, combat, combat.block, target, false);
      baseDamage = combat.block;
      liveDamage = live;
      totalProjectedDmg += live;
      desc = `${desc} (${live} dmg)`;
    } else if (step.kind === 'damage_claw') {
      const base = step.base + combat.clawBonus;
      const live = previewCardDamage(state, combat, base, target, false);
      baseDamage = step.base;
      liveDamage = live;
      totalProjectedDmg += live;
      if (live !== step.base) {
        desc = desc.replace(new RegExp(`\\b${step.base}\\b(?=\\s+damage)`), `${live}`);
      }
    } else if (step.kind === 'damage_sovereign_blade') {
      const base = step.base + (combat.playerStatuses.forge ?? 0);
      const live = previewCardDamage(state, combat, base, target, true);
      baseDamage = step.base;
      liveDamage = live;
      totalProjectedDmg += live;
      desc = `Retain. Deal ${live} damage.`;
    } else if (step.kind === 'damage_per_orb') {
      const perHit = previewCardDamage(state, combat, step.amount, target, false);
      const total = perHit * combat.orbs.length;
      totalProjectedDmg += total;
      if (combat.orbs.length > 0) desc = `${desc} (${total} total)`;
    } else if (step.kind === 'damage_per_attack_played') {
      const hits = combat.attacksPlayedThisTurn;
      const perHit = previewCardDamage(state, combat, step.amount, target, false);
      totalProjectedDmg += perHit * hits;
      desc = `${desc} (${perHit}×${hits})`;
    } else if (step.kind === 'osty_attack') {
      const raw = combat.ostyHp + (step.bonus ?? 0);
      const live = raw > 0 ? previewCardDamage(state, combat, raw, target, false) : 0;
      totalProjectedDmg += live;
      desc = `${desc} (${live} dmg)`;
    } else if (step.kind === 'damage_brilliance') {
      const raw = step.base + combat.mantraGainedThisCombat;
      const live = previewCardDamage(state, combat, raw, target, false);
      if (baseDamage === undefined) {
        baseDamage = step.base;
        liveDamage = live;
      }
      totalProjectedDmg += live;
      desc = `${desc} (${live} dmg)`;
    } else if (step.kind === 'damage_on_kill') {
      const live = previewCardDamage(state, combat, step.amount, target, step.scaleArcana);
      if (baseDamage === undefined) {
        baseDamage = step.amount;
        liveDamage = live;
      }
      totalProjectedDmg += live;
      if (live !== step.amount) {
        desc = desc.replace(new RegExp(`\\b${step.amount}\\b(?=\\s+damage)`), `${live}`);
      }
    } else if (step.kind === 'damage_gain_unblocked_block') {
      const live = previewCardDamage(state, combat, step.amount, target, false);
      if (baseDamage === undefined) {
        baseDamage = step.amount;
        liveDamage = live;
        if (live !== step.amount) {
          desc = desc.replace(new RegExp(`\\b${step.amount}\\b(?=\\s+damage)`), `${live}`);
        }
      }
      totalProjectedDmg += live;
    } else if (step.kind === 'damage_if_status') {
      const live = previewCardDamage(state, combat, step.amount, target, false);
      if (live !== step.amount) {
        desc = desc.replace(new RegExp(`\\b${step.amount}\\b(?=\\s+damage)`), `${live}`);
      }
      if (target && (target.statuses[step.status] ?? 0) > 0) {
        totalProjectedDmg += live;
      }
    } else if (step.kind === 'draw_and_block_if_skill') {
      const live = previewCardBlock(state, combat, step.amount);
      if (baseBlock === undefined) {
        baseBlock = step.amount;
        liveBlock = live;
        if (live !== step.amount) {
          desc = desc.replace(new RegExp(`\\b${step.amount}\\b(?=\\s+Block)`), `${live}`);
        }
      }
    } else if (step.kind === 'block_per_hand_card') {
      const otherCards = combat.hand.filter((c) => c.uid !== card.uid).length;
      const total = otherCards > 0 ? previewCardBlock(state, combat, otherCards * step.amount) : 0;
      desc = `${desc} (${total} Block)`;
    } else if (step.kind === 'spend_stars_damage') {
      const raw = combat.stars >= step.minStars ? combat.stars * step.damagePerStar : 0;
      const live = raw > 0 ? previewCardDamage(state, combat, raw, target, true) : 0;
      totalProjectedDmg += live;
      desc = `${desc} (${live} dmg)`;
    } else if (step.kind === 'damage_per_status') {
      const stacks = target ? (target.statuses[step.status] ?? 0) : 0;
      const live = stacks > 0 ? previewCardDamage(state, combat, stacks * step.multiplier, target, true) : 0;
      totalProjectedDmg += live;
      if (target) desc = `${desc} (${live} dmg)`;
    } else if (step.kind === 'random_enemy_damage') {
      const live = previewCardDamage(state, combat, step.amount, target, false);
      if (baseDamage === undefined) {
        baseDamage = step.amount;
        liveDamage = live;
        if (live !== step.amount) {
          desc = desc.replace(new RegExp(`\\b${step.amount}\\b(?=\\s+damage)`), `${live}`);
        }
      }
      const livingCount = combat.enemies.filter((e) => e.hp > 0).length;
      if (livingCount <= 1) {
        totalProjectedDmg += live * step.times;
      }
    } else if (step.kind === 'exhaust_hand_damage') {
      const otherCards = combat.hand.filter((c) => c.uid !== card.uid).length;
      const perCardLive = previewCardDamage(state, combat, step.perCard, target, false);
      if (baseDamage === undefined) {
        baseDamage = step.perCard;
        liveDamage = perCardLive;
        if (perCardLive !== step.perCard) {
          desc = desc.replace(new RegExp(`\\b${step.perCard}\\b(?=\\s+damage)`), `${perCardLive}`);
        }
      }
      totalProjectedDmg += perCardLive * otherCards;
      desc = `${desc} (${perCardLive}×${otherCards})`;
    } else if (step.kind === 'second_wind') {
      const perCardBlk = previewCardBlock(state, combat, step.blockPerCard);
      if (baseBlock === undefined) {
        baseBlock = step.blockPerCard;
        liveBlock = perCardBlk;
        if (perCardBlk !== step.blockPerCard) {
          desc = desc.replace(new RegExp(`\\b${step.blockPerCard}\\b(?=\\s+Block)`), `${perCardBlk}`);
        }
      }
    } else if (step.kind === 'if_stance') {
      const activeBranch = combat.stance === step.stance ? step.then : (step.elseSteps ?? []);
      for (const sub of step.then) {
        if (sub.kind === 'block') {
          const live = previewCardBlock(state, combat, sub.amount);
          if (live !== sub.amount) {
            desc = desc.replace(new RegExp(`\\b${sub.amount}\\b(?=\\s+(?:additional\\s+)?Block)`), `${live}`);
          }
          if (baseBlock === undefined) {
            baseBlock = sub.amount;
            liveBlock = live;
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
          );
          if (live !== sub.amount) {
            desc = desc.replace(
              new RegExp(`\\b${sub.amount}\\b(?=\\s+(?:(?:arcane|unblockable)\\s+)?damage)`),
              `${live}`,
            );
          }
          if (activeBranch.includes(sub)) {
            if (sub.ignoreBlock) {
              totalUnblockableDmg += live;
            } else {
              totalProjectedDmg += live;
            }
          }
        }
      }
    } else if (step.kind === 'damage_per_exhaust') {
      const raw = combat.exhaustPile.length * step.multiplier;
      const live = raw > 0 ? previewCardDamage(state, combat, raw, target, false) : 0;
      totalProjectedDmg += live;
      if (raw > 0) desc = `${desc} (${live} dmg)`;
    } else if (step.kind === 'block' || step.kind === 'block_if_no_block') {
      const scaledAmt = Math.max(0, step.amount + (card.combatBlockDelta ?? 0));
      const live = previewCardBlock(state, combat, scaledAmt);
      if (baseBlock === undefined) {
        baseBlock = step.amount;
        liveBlock = live;
        if (live !== step.amount) {
          desc = desc.replace(new RegExp(`\\b${step.amount}\\b(?=\\s+Block)`), `${live}`);
        }
      }
    } else if (step.kind === 'next_turn_block') {
      const live = previewCardBlock(state, combat, step.amount);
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
          totalUnblockableDmg += projectedMarks;
          desc = `${desc} (${projectedMarks} dmg)`;
        }
      }
    } else if (step.kind === 'judgment_execute') {
      if (target && target.hp > 0 && target.hp <= step.threshold) {
        isJudgmentLethal = true;
      }
    }
  }

  let isLethal = false;
  if (target && target.hp > 0) {
    if (isJudgmentLethal) {
      isLethal = true;
    } else if (totalProjectedDmg > 0 || totalUnblockableDmg > 0) {
      const unblocked = Math.max(0, totalProjectedDmg - target.block) + totalUnblockableDmg;
      const effectiveHpLoss =
        target.defId === 'boss_corrupt_heart'
          ? Math.min(unblocked, Math.max(0, 200 - combat.heartDamageThisTurn))
          : unblocked;
      const remainingHp = target.hp - effectiveHpLoss;
      const doom = target.statuses.doom ?? 0;
      isLethal = effectiveHpLoss > 0 && (remainingHp <= 0 || (doom > 0 && doom >= remainingHp));
    }
  }

  return { description: desc, baseDamage, liveDamage, baseBlock, liveBlock, liveCost, isLethal };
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
): string {
  return computeLiveCardMetrics(state, combat, card, def, target).description;
}

function drawCards(combat: CombatState, rng: SeededRng, count: number): CardInstance[] {
  const drawn: CardInstance[] = [];
  if ((combat.playerStatuses.no_draw ?? 0) > 0) return drawn;
  const MAX_HAND = 10;
  for (let i = 0; i < count; i++) {
    if (combat.hand.length >= MAX_HAND) break;
    if (combat.drawPile.length === 0) {
      if (combat.discardPile.length === 0) break;
      combat.drawPile = rng.shuffle(combat.discardPile);
      combat.discardPile = [];
    }
    const card = combat.drawPile.pop();
    if (card) {
      combat.hand.push(card);
      drawn.push(card);
      // StS Void Status: lose 1 Energy when drawn!
      if (card.defId === 'void_status' || card.defId === 'void') {
        combat.energy = Math.max(0, combat.energy - 1);
        combat.log.push('Void drawn: -1 Energy!');
      }
      // StS Endless Agony: whenever you draw this card, add a copy of it to your hand!
      if (card.defId === 'si_endless_agony' && combat.hand.length < MAX_HAND) {
        combat.hand.push({
          uid: `${card.uid}_agony_${combat.turn}_${combat.hand.length}_${rng.int(0, 99999)}`,
          defId: card.defId,
          upgrades: card.upgrades,
        });
        combat.log.push('Endless Agony duplicated into your hand!');
      }
    }
  }
  return drawn;
}

function triggerRelics(
  state: GameState,
  combat: CombatState,
  registry: ContentRegistry,
  rng: SeededRng,
  hook: RelicHook,
  context?: { attackerEnemy?: EnemyInstance },
): void {
  const equipped = getEquippedRelics(state);
  for (const inst of equipped) {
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
      case 'start_block':
        gainPlayerBlock(state, combat, val, registry, rng);
        combat.log.push(`${def.name}: +${val} Block.`);
        break;
      case 'start_strength':
        addStatus(combat.playerStatuses, 'strength', val);
        combat.log.push(`${def.name}: +${val} Strength.`);
        break;
      case 'start_dexterity':
        addStatus(combat.playerStatuses, 'dexterity', val);
        combat.log.push(`${def.name}: +${val} Dexterity.`);
        break;
      case 'start_strength_and_dexterity':
        addStatus(combat.playerStatuses, 'strength', val);
        addStatus(combat.playerStatuses, 'dexterity', val);
        combat.log.push(`${def.name}: +${val} Strength & +${val} Dexterity.`);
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
      case 'start_artifact':
        addStatus(combat.playerStatuses, 'artifact', val);
        combat.log.push(`${def.name}: +${val} Artifact.`);
        break;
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
      case 'start_bone_armor':
        combat.ostyHp += val;
        addStatus(combat.playerStatuses, 'bone_armor', val);
        combat.log.push(`${def.name}: Summoned Osty (+${val} HP).`);
        break;
      case 'add_miracle_start':
        for (let i = 0; i < val; i++) {
          if (combat.hand.length < 10) {
            combat.hand.push({ uid: nextUid(state, 'miracle'), defId: 'miracle', upgrades: 0 });
          }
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
      case 'every_3_attacks_block':
        if (combat.attacksPlayedThisTurn > 0 && combat.attacksPlayedThisTurn % 3 === 0) {
          gainPlayerBlock(state, combat, val, registry, rng);
        } else {
          fired = false;
        }
        break;
      case 'start_vulnerable_all':
        for (const enemy of combat.enemies) {
          if (enemy.hp > 0) addStatus(enemy.statuses, 'vulnerable', val);
        }
        break;
      case 'start_weak_all':
        for (const enemy of combat.enemies) {
          if (enemy.hp > 0) addStatus(enemy.statuses, 'weak', val);
        }
        break;
      case 'battle_end_heal': {
        const healed = Math.min(state.maxHp - state.hp, val);
        if (healed > 0) {
          state.hp += healed;
          pushVfx(state, combat, { kind: 'heal', value: healed });
          combat.log.push(`${def.name}: Healed ${healed} HP.`);
        } else {
          fired = false;
        }
        break;
      }
      case 'kill_souls_bonus':
        state.souls += val;
        state.stats.soulsEarned += val;
        pushVfx(state, combat, { kind: 'soul_burst', value: val });
        combat.log.push(`${def.name}: +${val} bonus Souls.`);
        break;
      case 'turn1_draw':
        if (combat.turn === 1) {
          drawCards(combat, rng, val);
          combat.log.push(`${def.name}: Drew ${val} extra card(s).`);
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
      case 'skill_gain_block':
        gainPlayerBlock(state, combat, val, registry, rng);
        break;
      case 'take_damage_thorns':
        if (context?.attackerEnemy && context.attackerEnemy.hp > 0) {
          applyDamageToEnemy(state, combat, context.attackerEnemy, val, false, registry, rng);
          combat.log.push(`${def.name}: Retaliated for ${val} damage.`);
        } else {
          fired = false;
        }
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
  if (!ignoreBlock && enemy.block > 0) {
    const blocked = Math.min(enemy.block, remaining);
    enemy.block -= blocked;
    remaining -= blocked;
  }
  // Corrupt Heart Invincible Cap: max 200 HP damage taken per turn!
  if (enemy.defId === 'boss_corrupt_heart' && remaining > 0) {
    const allowed = Math.max(0, 200 - combat.heartDamageThisTurn);
    remaining = Math.min(remaining, allowed);
    combat.heartDamageThisTurn += remaining;
  }
  const actualHpLoss = Math.min(enemy.hp, remaining);
  enemy.hp -= actualHpLoss;
  pushVfx(state, combat, {
    kind: 'slash',
    sourceId: 'player',
    targetId: enemy.uid,
    vfxStyle,
    value: rawDamage,
  });

  // Watcher Talk to the Hand: gain Block on every Attack hit (even if blocked by enemy Block)!
  const tth = enemy.statuses.talk_to_the_hand ?? 0;
  if (tth > 0 && isAttack) {
    gainPlayerBlock(state, combat, tth, registry, rng);
  }

  // Enemy Thorns: attacking a thorny enemy (e.g., Guardian, Doormaker, Spiny Toad) retaliates!
  const enemyThorns = enemy.statuses.thorns ?? 0;
  if (isAttack && enemyThorns > 0 && state.hp > 0) {
    applyDamageToPlayer(
      state,
      combat,
      enemyThorns,
      { isThorns: true, attackerEnemy: enemy },
      registry,
      rng,
    );
  }

  if (enemy.hp <= 0) {
    handleEnemyDeath(state, combat, enemy, registry, rng);
  }
  return actualHpLoss;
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
        dmg = Math.floor(dmg * 1.5);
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
      combat.log.push(`Osty intercepted ${absorbed} damage (${combat.ostyHp} Osty HP left).`);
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
      state.hp = Math.max(0, state.hp - dmg);
      combat.hpLostCountThisCombat = (combat.hpLostCountThisCombat ?? 0) + 1;
      // Plated Armor loses 1 stack when taking unblocked attack HP damage (not status/thorns/burn)!
      if (!opts.isStatusDamage && !isNonAttack && (combat.playerStatuses.plated_armor ?? 0) > 0) {
        addStatus(combat.playerStatuses, 'plated_armor', -1);
      }
      if (blocked > 0) {
        pushVfx(state, combat, {
          kind: 'block_break',
          sourceId: opts.attackerEnemy?.uid,
          targetId: 'player',
          blocked,
        });
      }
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
  }

  // Thorns, Bronze Scales, and Flame Barrier retaliate on ALL enemy attacks (never on Thorns/Burn/Beat of Death!)
  if (opts.attackerEnemy && !opts.isStatusDamage && !isNonAttack && opts.attackerEnemy.hp > 0) {
    triggerRelics(state, combat, registry, rng, 'onTakeDamage', {
      attackerEnemy: opts.attackerEnemy,
    });
    const thorns = (combat.playerStatuses.thorns ?? 0) + (combat.playerStatuses.flame_barrier ?? 0);
    if (thorns > 0 && opts.attackerEnemy.hp > 0) {
      applyDamageToEnemy(state, combat, opts.attackerEnemy, thorns, false, registry, rng, 'fire', false);
    }
  }
  return dmg;
}

function checkCombatEnd(
  state: GameState,
  combat: CombatState,
  registry: ContentRegistry,
  rng: SeededRng,
): void {
  if (combat.result !== 'ongoing') return;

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
      const healed = Math.min(state.maxHp - state.hp, selfRepair);
      if (healed > 0) {
        state.hp += healed;
        pushVfx(state, combat, { kind: 'heal', value: healed });
        combat.log.push(`Self Repair restored ${healed} HP.`);
      }
    }

    const node = state.map.nodes[combat.nodeId];
    const ngMult = 1 + state.ngPlus * 0.4;
    const luckMult = computeSoulsMultiplier(state.attributes);
    const baseSouls = combat.enemies.reduce((acc, e) => acc + e.soulsReward, 0);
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
    const fallbackPool = (tierFiltered.length >= 3 ? tierFiltered : classPoolAll)
      .map((c) => c.id)
      .filter((id) => !enemyDropSet.has(id));

    const cardChance =
      combat.isBoss || combat.isElite ? 1.0 : computeMinionCardDropChance(state.attributes);
    const cardChoices: string[] = [];
    if (rng.chance(cardChance) && (enemyDropSet.size > 0 || fallbackPool.length > 0)) {
      const primaryShuffled = rng.shuffle(Array.from(enemyDropSet));
      for (const cid of primaryShuffled) {
        if (cardChoices.length >= 3) break;
        cardChoices.push(cid);
      }
      if (cardChoices.length < 3) {
        const extraShuffled = rng.shuffle(fallbackPool);
        for (const cid of extraShuffled) {
          if (cardChoices.length >= 3) break;
          cardChoices.push(cid);
        }
      }
    }

    // Relic drop check (duplicates allowed — they upgrade owned relics!)
    const relicPool = Object.values(registry.relics).filter(
      (r) => r.rarity !== 'starter' && (combat.isBoss || r.rarity !== 'boss'),
    );
    const relicChance =
      combat.isBoss || combat.isElite ? 1.0 : computeMinionRelicDropChance(state.attributes);
    let relicDropId: string | null = null;
    if (rng.chance(relicChance) && relicPool.length > 0) {
      const filtered = combat.isBoss
        ? relicPool.filter((r) => r.rarity === 'boss' || r.rarity === 'rare')
        : relicPool;
      relicDropId = rng.pick(filtered.length > 0 ? filtered : relicPool).id;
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
  const deckCopy: CardInstance[] = state.deck.map((c) => ({ ...c }));
  const isCardInnate = (c: CardInstance) => {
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
    // All characters start with 1 Orb slot so cross-class Orb cards always work; Defect starts with 3!
    orbSlots: state.classId === 'defect' ? 3 : 1,
    orbs: [],
    stars: 0,
    ostyHp: state.classId === 'necrobinder' ? 10 : 0,
    clawBonus: 0,
    frostChanneledThisCombat: 0,
    lightningChanneledThisCombat: 0,
    echoFormUsedThisTurn: false,
    timeEaterCounter: 0,
    heartDamageThisTurn: 0,
    drawPile,
    hand: [],
    discardPile: [],
    exhaustPile: [],
    enemies,
    attacksPlayedThisTurn: 0,
    cardsPlayedThisTurn: 0,
    discardedThisTurn: 0,
    lastCardType: null,
    mantraGainedThisCombat: 0,
    nextTurnEnergy: 0,
    nextTurnDraw: 0,
    nextTurnBlock: 0,
    extraDrawTriggered: false,
    hpLostCountThisCombat: 0,
    pendingChoice: null,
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

  triggerRelics(state, combat, registry, rng, 'onBattleStart');
  beginPlayerTurn(state, combat, registry, rng);

  state.rngState = rng.getState();
  return state;
}

function beginPlayerTurn(
  state: GameState,
  combat: CombatState,
  registry: ContentRegistry,
  rng: SeededRng,
): void {
  combat.turn += 1;
  // Preserve Turn 1 onBattleStart Energy (e.g. Ember Prism) and starting Block (Endurance / Iron Bulwark)
  if (combat.turn > 1) {
    // Flame Barrier expires at start of next player turn
    delete combat.playerStatuses.flame_barrier;

    // Blasphemy: die at start of next turn!
    if ((combat.playerStatuses.blasphemy ?? 0) > 0) {
      delete combat.playerStatuses.blasphemy;
      state.hp = 0;
      combat.log.push('Blasphemy claimed your life!');
      checkCombatEnd(state, combat, registry, rng);
      return;
    }

    combat.energy = Math.max(0, combat.maxEnergy - (combat.playerStatuses.fasting ?? 0));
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
      combat.block = 0;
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
  combat.cardsPlayedThisTurn = 0;
  combat.discardedThisTurn = 0;
  combat.lastCardType = null;
  combat.extraDrawTriggered = false;
  combat.echoFormUsedThisTurn = false;
  combat.heartDamageThisTurn = 0;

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
      combat.log.push('Devotion Mantra reached 10: Entered DIVINITY!');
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
    const prevHp = state.hp;
    state.hp = Math.min(state.maxHp, state.hp + regen);
    const healed = state.hp - prevHp;
    addStatus(combat.playerStatuses, 'regen', -1);
    if (healed > 0) {
      pushVfx(state, combat, { kind: 'heal', targetId: 'player', value: healed });
      combat.log.push(`Regen restored ${healed} HP.`);
    }
  }

  // Player Poison/Bleed tick (mitigated by Ward!)
  const pPoison = combat.playerStatuses.poison ?? 0;
  if (pPoison > 0) {
    const taken = applyDamageToPlayer(state, combat, pPoison, { isStatusDamage: true }, registry, rng);
    addStatus(combat.playerStatuses, 'poison', -1);
    combat.log.push(`Poison dealt ${taken} damage (mitigated by Ward).`);
  }
  const pBleed = combat.playerStatuses.bleed ?? 0;
  if (pBleed > 0) {
    const taken = applyDamageToPlayer(state, combat, pBleed, { isStatusDamage: true }, registry, rng);
    addStatus(combat.playerStatuses, 'bleed', -Math.ceil(pBleed / 2));
    combat.log.push(`Bleed dealt ${taken} damage.`);
  }

  checkCombatEnd(state, combat, registry, rng);
  if (combat.result !== 'ongoing') return;

  // Draw 5 + Insight extra draw chance + delayed Next-Turn Draw (Predator)
  let drawCount = 5;
  if (combat.nextTurnDraw > 0) {
    drawCount += combat.nextTurnDraw;
    combat.nextTurnDraw = 0;
  }
  if (rng.chance(computeExtraDrawChance(state.attributes))) {
    drawCount += 1;
    combat.extraDrawTriggered = true;
    combat.log.push('Insight triggered: +1 extra card drawn!');
  }
  drawCards(combat, rng, drawCount);
  triggerRelics(state, combat, registry, rng, 'onTurnStart');
}

function onCardDiscarded(combat: CombatState, card: CardInstance): void {
  combat.discardedThisTurn += 1;
  combat.discardPile.push(card);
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
      if (losePlayerHp(state, combat, 1, registry, rng)) {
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
  return true;
}

function applyCardPlayPostHooks(
  state: GameState,
  combat: CombatState,
  cardType: CardType,
  registry: ContentRegistry,
  rng: SeededRng,
): void {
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
          break;
        }
      }
      if (enemy.defId === 'boss_time_eater') {
        combat.timeEaterCounter += 1;
        if (combat.timeEaterCounter >= 12) {
          combat.timeEaterCounter = 0;
          addStatus(enemy.statuses, 'strength', 2);
          combat.forceEndTurn = true;
          combat.log.push('TIME WARP! Time Eater gained +2 Strength and ended your turn!');
        }
      }
    }
  }

  // Trigger card-play relics
  if (combat.result === 'ongoing') {
    combat.lastCardType = cardType;
    triggerRelics(state, combat, registry, rng, 'onCardPlayed');
    if (cardType === 'attack') {
      triggerRelics(state, combat, registry, rng, 'onAttackPlayed');
    } else if (cardType === 'skill') {
      triggerRelics(state, combat, registry, rng, 'onSkillPlayed');
    }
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
  // Move card to exhaust or discard (Played Powers leave play — they do NOT enter exhaustPile!)
  if (cardType === 'power') {
    // Removed from combat deck cleanly without inflating exhaustPile
  } else if (cardExhaust) {
    onCardExhausted(state, combat, cardInst, registry, rng);
  } else {
    combat.discardPile.push(cardInst);
  }

  if (!skipPostHooks) {
    applyCardPlayPostHooks(state, combat, cardType, registry, rng);
  }

  state.rngState = rng.getState();
  if (combat.result === 'ongoing' && combat.forceExtraTurn) {
    combat.forceExtraTurn = false;
    beginEnemyTurnPhase(state, registry);
    if (state.combat?.result === 'ongoing') {
      return finishEnemyTurnPhase(state, registry);
    }
    return state;
  }
  if (combat.result !== 'ongoing' && combat.forceEndTurn) {
    combat.forceEndTurn = false;
  }
  return state;
}

function losePlayerHp(
  state: GameState,
  combat: CombatState,
  amount: number,
  registry: ContentRegistry,
  rng: SeededRng,
): boolean {
  if (amount <= 0) return false;
  if ((combat.playerStatuses.buffer ?? 0) > 0) {
    addStatus(combat.playerStatuses, 'buffer', -1);
    pushVfx(state, combat, { kind: 'blocked_hit', targetId: 'player', blocked: amount, value: 0 });
    combat.log.push(`Buffer prevented ${amount} HP loss!`);
    return false;
  }
  state.hp = Math.max(0, state.hp - amount);
  combat.hpLostCountThisCombat = (combat.hpLostCountThisCombat ?? 0) + 1;
  pushVfx(state, combat, { kind: 'hit_player', value: amount });
  checkCombatEnd(state, combat, registry, rng);
  return true;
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

  if (!isCardPlayableInCombat(combat, cardInst, registry)) {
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
  const xValue = resolved.isXCost ? combat.energy : 0;
  const effectiveCost = getEffectiveCardCost(combat, cardInst, def);
  combat.energy -= resolved.isXCost ? combat.energy : effectiveCost;
  if (resolved.starCost > 0) {
    combat.stars = Math.max(0, combat.stars - resolved.starCost);
  }
  combat.hand.splice(handIdx, 1);

  // Check Double-Play effects: Echo Form (first card each turn), Double Tap (next Attack), Burst (next Skill)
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
  }

  // Resolve effects (1 or 2 times if duplicated), firing pre/post hooks per copy and pausing cleanly if a choice opens
  const cardVfxStyle: AttackVfxStyle = def.vfxStyle ?? 'slash';
  for (let p = 0; p < playTimes; p++) {
    if (!applyCardPlayPreHooks(state, combat, resolved.type, registry, rng)) {
      return finalizePlayedCard(state, combat, cardInst, resolved.type, resolved.exhaust, registry, rng, true);
    }
    if (resolved.target === 'single_enemy' && (!targetEnemy || targetEnemy.hp <= 0)) {
      targetEnemy = combat.enemies.find((e) => e.hp > 0) ?? null;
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
      );
      if (combat.enemies.every((e) => e.hp <= 0) || state.hp <= 0) {
        combat.pendingChoice = null;
        checkCombatEnd(state, combat, registry, rng);
        break;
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
          exhaust: resolved.exhaust,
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
        return finalizePlayedCard(state, combat, cardInst, resolved.type, resolved.exhaust, registry, rng, true);
      }
    }
  }

  return finalizePlayedCard(state, combat, cardInst, resolved.type, resolved.exhaust, registry, rng);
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
      for (const uid of uniqueSelected) {
        const idx = combat.hand.findIndex((c) => c.uid === uid);
        if (idx >= 0) {
          const [c] = combat.hand.splice(idx, 1);
          onCardDiscarded(combat, c);
        }
      }
      if (uniqueSelected.length > 0) {
        combat.log.push(`Discarded ${uniqueSelected.length} card(s).`);
      }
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
          onCardDiscarded(combat, c);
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
          const amt = upg ? 30 : 25;
          state.souls += amt;
          state.stats.soulsEarned += amt;
          combat.log.push(`Wish: Gained ${amt} Souls!`);
        }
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
    );
    if (combat.enemies.every((e) => e.hp <= 0) || state.hp <= 0) {
      combat.pendingChoice = null;
      checkCombatEnd(state, combat, registry, rng);
      break;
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
      if (combat.result === 'ongoing') {
        applyCardPlayPostHooks(state, combat, deferred.cardType, registry, rng);
      }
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
        if (!applyCardPlayPreHooks(state, combat, dup.cardType, registry, rng)) {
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
        if (targetType === 'single_enemy' && (!targetEnemy || targetEnemy.hp <= 0)) {
          targetEnemy = combat.enemies.find((e) => e.hp > 0) ?? null;
        }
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
          );
          if (combat.enemies.every((e) => e.hp <= 0) || state.hp <= 0) {
            combat.pendingChoice = null;
            checkCombatEnd(state, combat, registry, rng);
            break;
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
            true,
          );
          if (step.lifesteal && dealt > 0 && state.hp > 0) {
            state.hp = Math.min(state.maxHp, state.hp + dealt);
            pushVfx(state, combat, { kind: 'heal', value: dealt });
          }
        }
      }
      break;
    }
    case 'block': {
      const times = step.xTimes ? xValue : 1;
      const baseAmt = Math.max(0, step.amount + cardBlockDelta);
      for (let t = 0; t < times; t++) {
        const blk = previewCardBlock(state, combat, baseAmt);
        gainPlayerBlock(state, combat, blk, registry, rng);
      }
      break;
    }
    case 'apply_status': {
      const arcanaBonus = step.scaleArcana ? computeArcanaBonus(state.attributes) : 0;
      const baseAmt = step.xTimes ? step.amount * (xValue + (step.xBonus ?? 0)) : step.amount;
      const amt = baseAmt === 0 ? 0 : baseAmt + (baseAmt > 0 ? arcanaBonus : 0);
      if (amt === 0) break;
      if (step.target === 'self') {
        addStatus(combat.playerStatuses, step.status, amt);
        pushVfx(state, combat, {
          kind: 'status_applied',
          targetId: 'player',
          status: step.status,
          value: amt,
        });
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
          combat.log.push('Mantra reached 10: Entered DIVINITY (+3 Energy, 3× Damage)!');
        }
      } else if (step.target === 'all_enemies') {
        for (const enemy of livingEnemies) {
          addStatus(enemy.statuses, step.status, amt);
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
        addStatus(targetEnemy.statuses, step.status, amt);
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
      drawCards(combat, rng, step.amount);
      break;
    case 'gain_energy':
      if (!step.ifDiscardedThisTurn || combat.discardedThisTurn > 0) {
        combat.energy += step.amount;
      }
      break;
    case 'gain_souls':
      state.souls += step.amount;
      state.stats.soulsEarned += step.amount;
      pushVfx(state, combat, { kind: 'soul_burst', value: step.amount });
      break;
    case 'heal': {
      const healed = Math.min(state.maxHp - state.hp, step.amount);
      if (healed > 0) {
        state.hp += healed;
        pushVfx(state, combat, { kind: 'heal', value: healed });
      }
      break;
    }
    case 'lose_hp':
      losePlayerHp(state, combat, step.amount, registry, rng);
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
        if (rd > 0) drawCards(combat, rng, rd);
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
        if (cur > 0) addStatus(combat.playerStatuses, step.status, cur * (mult - 1));
      } else {
        const list = step.target === 'all_enemies' ? livingEnemies : targets;
        for (const enemy of list) {
          const cur = enemy.statuses[step.status] ?? 0;
          if (cur > 0) {
            addStatus(enemy.statuses, step.status, cur * (mult - 1));
          }
        }
      }
      break;
    }
    case 'damage_per_status': {
      for (const enemy of targets) {
        const stacks = enemy.statuses[step.status] ?? 0;
        if (stacks > 0) {
          const dmg = previewCardDamage(state, combat, stacks * step.multiplier, enemy, true);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, true);
        }
      }
      break;
    }
    case 'damage_per_exhaust': {
      const count = combat.exhaustPile.length;
      if (count > 0) {
        for (const enemy of targets) {
          const dmg = previewCardDamage(state, combat, count * step.multiplier, enemy, false);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, true);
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
      combat.log.push(`Osty grew stronger (+${step.amount} HP → ${combat.ostyHp}).`);
      break;
    }
    case 'osty_attack': {
      const base = combat.ostyHp + (step.bonus ?? 0);
      if (base > 0) {
        for (const enemy of targets) {
          const dmg = previewCardDamage(state, combat, base, enemy, false);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, 'doom', true);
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
          const dmg = previewCardDamage(state, combat, spent * step.damagePerStar, enemy, true);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, true);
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
      }
      break;
    }
    case 'damage_sovereign_blade': {
      const base = step.base + (combat.playerStatuses.forge ?? 0);
      for (const enemy of targets) {
        const dmg = previewCardDamage(state, combat, base, enemy, true);
        applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, true);
      }
      break;
    }
    case 'damage_equal_block': {
      for (const enemy of targets) {
        const dmg = previewCardDamage(state, combat, combat.block, enemy, false);
        applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, true);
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
          const dmg = previewCardDamage(state, combat, step.amount, enemy, false);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, true);
        }
      }
      break;
    }
    case 'damage_per_orb': {
      const hits = combat.orbs.length;
      for (let i = 0; i < hits; i++) {
        if (state.hp <= 0) break;
        for (const enemy of targets) {
          if (enemy.hp <= 0 || state.hp <= 0) continue;
          const dmg = previewCardDamage(state, combat, step.amount, enemy, false);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, true);
        }
      }
      break;
    }
    case 'damage_claw': {
      const base = step.base + combat.clawBonus;
      for (const enemy of targets) {
        const dmg = previewCardDamage(state, combat, base, enemy, false);
        applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, true);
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
      state.maxHp += step.amount;
      state.hp = Math.min(state.maxHp, state.hp + step.amount);
      pushVfx(state, combat, { kind: 'heal', value: step.amount });
      break;
    case 'double_block':
      if (combat.block > 0) {
        gainPlayerBlock(state, combat, combat.block, registry, rng);
      }
      break;
    case 'exhaust_hand_damage': {
      const count = combat.hand.length;
      while (combat.hand.length > 0) {
        const c = combat.hand.pop()!;
        onCardExhausted(state, combat, c, registry, rng);
      }
      for (let i = 0; i < count; i++) {
        if (state.hp <= 0) break;
        for (const enemy of targets) {
          if (enemy.hp <= 0 || state.hp <= 0) continue;
          const dmg = previewCardDamage(state, combat, step.perCard, enemy, false);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, 'fire', true);
        }
      }
      break;
    }
    case 'discard_hand_draw': {
      const count = combat.hand.length;
      while (combat.hand.length > 0) {
        onCardDiscarded(combat, combat.hand.pop()!);
      }
      drawCards(combat, rng, count);
      break;
    }
    case 'choose_discard': {
      if (combat.hand.length === 0) break;
      const count = Math.min(step.count, combat.hand.length);
      if (combat.hand.length <= count) {
        while (combat.hand.length > 0) {
          onCardDiscarded(combat, combat.hand.pop()!);
        }
        combat.log.push(`Discarded ${count} card(s).`);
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
      for (let i = 0; i < step.count; i++) {
        if (combat.hand.length === 0) break;
        const idx = rng.int(0, combat.hand.length - 1);
        const [removed] = combat.hand.splice(idx, 1);
        onCardDiscarded(combat, removed);
      }
      break;
    }
    case 'choose_exhaust': {
      if (combat.hand.length === 0) break;
      const count = Math.min(step.count, combat.hand.length);
      if (combat.hand.length <= count) {
        while (combat.hand.length > 0) {
          onCardExhausted(state, combat, combat.hand.pop()!, registry, rng);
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
      const count = combat.hand.length;
      while (combat.hand.length > 0) {
        onCardDiscarded(combat, combat.hand.pop()!);
      }
      for (let i = 0; i < count; i++) {
        if (combat.hand.length >= 10) break;
        combat.hand.push({
          uid: nextUid(state, 'shiv'),
          defId: 'shiv',
          upgrades: step.upgraded ?? 0,
        });
      }
      break;
    }
    case 'next_turn_energy':
      combat.nextTurnEnergy += step.amount;
      break;
    case 'next_turn_draw':
      combat.nextTurnDraw += step.amount;
      break;
    case 'next_turn_block':
      combat.nextTurnBlock += previewCardBlock(state, combat, step.amount);
      break;
    case 'if_target_status': {
      if (targetEnemy && (targetEnemy.statuses[step.status] ?? 0) > 0) {
        for (const sub of step.then) {
          executeEffectStep(state, combat, sub, cardTarget, targetEnemy, registry, rng, vfxStyle, xValue);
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
          executeEffectStep(state, combat, sub, cardTarget, targetEnemy, registry, rng, vfxStyle, xValue);
        }
      }
      break;
    }
    case 'if_last_card_type': {
      if (combat.lastCardType === step.cardType) {
        for (const sub of step.then) {
          executeEffectStep(state, combat, sub, cardTarget, targetEnemy, registry, rng, vfxStyle, xValue);
        }
      }
      break;
    }
    case 'if_stance': {
      const branch = combat.stance === step.stance ? step.then : (step.elseSteps ?? []);
      for (const sub of branch) {
        executeEffectStep(state, combat, sub, cardTarget, targetEnemy, registry, rng, vfxStyle, xValue);
      }
      break;
    }
    case 'if_cards_played_lt': {
      // cardsPlayedThisTurn was just incremented for the current card; < maxCount means played BEFORE this card < maxCount
      if (combat.cardsPlayedThisTurn <= step.maxCount) {
        for (const sub of step.then) {
          executeEffectStep(state, combat, sub, cardTarget, targetEnemy, registry, rng, vfxStyle, xValue);
        }
      }
      break;
    }
    case 'block_if_no_block': {
      if (combat.block === 0) {
        const blk = previewCardBlock(state, combat, step.amount);
        gainPlayerBlock(state, combat, blk, registry, rng);
      }
      break;
    }
    case 'damage_on_kill': {
      for (const enemy of targets) {
        if (enemy.hp <= 0 || state.hp <= 0) continue;
        const dmg = previewCardDamage(state, combat, step.amount, enemy, step.scaleArcana);
        applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, true);
        if (enemy.hp <= 0 && state.hp > 0) {
          for (const sub of step.onKill) {
            executeEffectStep(state, combat, sub, cardTarget, enemy, registry, rng, vfxStyle, xValue);
          }
        }
      }
      break;
    }
    case 'damage_brilliance': {
      const raw = step.base + combat.mantraGainedThisCombat;
      for (const enemy of targets) {
        if (enemy.hp <= 0 || state.hp <= 0) continue;
        const dmg = previewCardDamage(state, combat, raw, enemy, false);
        applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, true);
      }
      break;
    }
    case 'random_enemy_damage': {
      for (let i = 0; i < step.times; i++) {
        if (state.hp <= 0) break;
        const alive = combat.enemies.filter((e) => e.hp > 0);
        if (alive.length === 0) break;
        const enemy = rng.pick(alive);
        const dmg = previewCardDamage(state, combat, step.amount, enemy, false);
        applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, true);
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
        const dmg = previewCardDamage(state, combat, raw, enemy, false);
        applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, true);
      }
      break;
    }
    case 'damage_per_frost_channeled': {
      const raw = combat.frostChanneledThisCombat * step.multiplier;
      if (raw > 0) {
        for (const enemy of livingEnemies) {
          if (enemy.hp <= 0 || state.hp <= 0) continue;
          const dmg = previewCardDamage(state, combat, raw, enemy, false);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, 'oath', true);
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
        const dmg = previewCardDamage(state, combat, step.perHit, enemy, false);
        applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, 'oath', true);
      }
      break;
    }
    case 'play_top_draw_and_exhaust': {
      if (combat.drawPile.length === 0 && combat.discardPile.length > 0) {
        combat.drawPile = rng.shuffle(combat.discardPile);
        combat.discardPile = [];
      }
      const topCard = combat.drawPile.pop();
      if (!topCard) break;
      const topDef = registry.cards[topCard.defId];
      if (!topDef) {
        onCardExhausted(state, combat, topCard, registry, rng);
        break;
      }
      const topResolved = resolveCard(topCard, topDef);
      const restricted =
        topResolved.unplayable ||
        (topResolved.requireAllAttacks &&
          !combat.hand.every((c) => registry.cards[c.defId]?.type === 'attack')) ||
        (topResolved.requireOnlyAttackInHand &&
          combat.hand.some((c) => registry.cards[c.defId]?.type === 'attack')) ||
        (topResolved.requireEmptyDraw && combat.drawPile.length > 0);
      if (!restricted) {
        if (!applyCardPlayPreHooks(state, combat, topResolved.type, registry, rng)) {
          if (topResolved.type !== 'power') {
            onCardExhausted(state, combat, topCard, registry, rng);
          }
          break;
        }
        const liveTargets = combat.enemies.filter((e) => e.hp > 0);
        const randTarget = liveTargets.length > 0 ? rng.pick(liveTargets) : null;
        const topVfx: AttackVfxStyle = topDef.vfxStyle ?? 'slash';
        const topX = topResolved.isXCost ? combat.energy : 0;
        combat.log.push(`Havoc played ${topResolved.name} and Exhausted it!`);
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
          );
          if (combat.enemies.every((e) => e.hp <= 0) || state.hp <= 0) {
            combat.pendingChoice = null;
            checkCombatEnd(state, combat, registry, rng);
            break;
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
      if (restricted || topResolved.type !== 'power') {
        onCardExhausted(state, combat, topCard, registry, rng);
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
        const blk = previewCardBlock(state, combat, step.blockPerCard);
        gainPlayerBlock(state, combat, blk, registry, rng);
      }
      if (toExhaust.length > 0) {
        combat.log.push(`Second Wind exhausted ${toExhaust.length} non-Attack card(s)!`);
      }
      break;
    }
    case 'draw_per_unique_orb': {
      const uniqueTypes = new Set(combat.orbs.map((o) => o.type)).size;
      if (uniqueTypes > 0) {
        drawCards(combat, rng, uniqueTypes);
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
          const dmg = previewCardDamage(state, combat, step.amount, enemy, false);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, true);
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
      onCardExhausted(state, combat, step.card, registry, rng);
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
        const dmg = previewCardDamage(state, combat, step.amount, enemy, false);
        const hpBefore = enemy.hp;
        applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, true);
        const unblocked = Math.max(0, hpBefore - enemy.hp);
        if (unblocked > 0 && state.hp > 0) {
          gainPlayerBlock(state, combat, unblocked, registry, rng);
        }
      }
      break;
    }
    case 'block_per_hand_card': {
      const handCount = combat.hand.length;
      if (handCount > 0) {
        const blk = previewCardBlock(state, combat, handCount * step.amount);
        gainPlayerBlock(state, combat, blk, registry, rng);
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
      const drawn = drawCards(combat, rng, 1);
      if (drawn.length > 0 && registry.cards[drawn[0].defId]?.type === 'skill') {
        const blk = previewCardBlock(state, combat, step.amount);
        gainPlayerBlock(state, combat, blk, registry, rng);
      }
      break;
    }
    case 'damage_if_status': {
      for (const enemy of targets) {
        if (enemy.hp <= 0 || state.hp <= 0) continue;
        if ((enemy.statuses[step.status] ?? 0) > 0) {
          const dmg = previewCardDamage(state, combat, step.amount, enemy, false);
          applyDamageToEnemy(state, combat, enemy, dmg, false, registry, rng, vfxStyle, true);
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
        const applied = addStatus(enemy.statuses, step.status, amt);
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
  }
}

/**
 * Phase D: End player's turn (Orbs passive, Metallicize, Plated Armor, Retain/Ethereal/Discard, Divinity exit).
 * Pure & synchronous — UI calls this, waits a short beat, then calls resolveSingleEnemyTurn per enemy.
 */
export function beginEnemyTurnPhase(state: GameState, registry: ContentRegistry): GameState {
  const combat = state.combat;
  if (!combat || combat.result !== 'ongoing' || combat.pendingChoice) return state;
  combat.forceEndTurn = false;
  const rng = new SeededRng(state.rngState);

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
    losePlayerHp(state, combat, 1, registry, rng);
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
  for (const orb of combat.orbs) {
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
      }
    } else if (orb.type === 'frost') {
      const blk = Math.max(0, 2 + focus);
      if (blk > 0) gainPlayerBlock(state, combat, blk, registry, rng);
    } else if (orb.type === 'dark') {
      orb.value += Math.max(0, 6 + focus);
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
  for (const card of combat.hand) {
    if (state.hp <= 0) break;
    if (card.defId === 'burn') {
      const burnDmg = card.upgrades > 0 ? 4 : 2;
      applyDamageToPlayer(state, combat, burnDmg, { isBurn: true }, registry, rng);
    } else if (card.defId === 'regret') {
      if (losePlayerHp(state, combat, handCountAtEnd, registry, rng)) {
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

  // Handle hand: Retain (or Equilibrium retain_hand) stays, Ethereal exhausts, rest discarded
  const retainAll = (combat.playerStatuses.retain_hand ?? 0) > 0;
  const remainingHand: CardInstance[] = [];
  for (const card of combat.hand) {
    const def = registry.cards[card.defId];
    const resolved = def ? resolveCard(card, def) : null;
    if (resolved?.ethereal) {
      onCardExhausted(state, combat, card, registry, rng);
    } else if (resolved?.retain || retainAll) {
      // Watcher Sands of Time: when Retained, lower its cost by 1 this combat!
      if (card.defId === 'wa_sands_of_time') {
        card.combatCostDelta = (card.combatCostDelta ?? 0) - 1;
      }
      remainingHand.push(card);
    } else {
      combat.discardPile.push(card);
    }
  }
  combat.hand = remainingHand;

  // Flex temporary Strength loss expires at end of turn
  const strDown = combat.playerStatuses.strength_down ?? 0;
  if (strDown > 0) {
    addStatus(combat.playerStatuses, 'strength', -strDown, true);
    delete combat.playerStatuses.strength_down;
  }

  // Clear turn-only buffs (Double Tap, Burst, Rage, No Draw, Retain Hand) and enemy Choked
  delete combat.playerStatuses.double_tap;
  delete combat.playerStatuses.burst;
  delete combat.playerStatuses.rage;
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
    addStatus(combat.playerStatuses, 'weak', doubtWeakToApply);
    combat.log.push(`Doubt applied ${doubtWeakToApply} Weak!`);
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
  const poison = enemy.statuses.poison ?? 0;
  if (poison > 0) {
    applyDamageToEnemy(state, combat, enemy, poison, true, registry, rng);
    addStatus(enemy.statuses, 'poison', -1);
    checkCombatEnd(state, combat, registry, rng);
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
      perHit = Math.floor(perHit * 0.75);
    }
    // Note: Wrath & player Vulnerable are applied inside applyDamageToPlayer
    for (let h = 0; h < hits; h++) {
      applyDamageToPlayer(state, combat, perHit, { attackerEnemy: enemy }, registry, rng);
      if (state.hp <= 0 || enemy.hp <= 0) break;
    }
    if (enemy.hp <= 0 || state.hp <= 0) {
      checkCombatEnd(state, combat, registry, rng);
      state.rngState = rng.getState();
      return state;
    }
  }
  if (intent.status && intent.statusAmount) {
    if (intent.status === 'vulnerable' && (combat.playerStatuses.vulnerable ?? 0) === 0) {
      combat.playerVulnerableJustApplied = true;
    }
    const applied = addStatus(combat.playerStatuses, intent.status, intent.statusAmount);
    if (applied) {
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
