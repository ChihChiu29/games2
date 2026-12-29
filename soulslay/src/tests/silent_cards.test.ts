import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CONTENT_REGISTRY } from '../data/registry';
import { canUpgradeCard, isCardInClassPool, resolveCard } from '../engine/cards';
import {
  computeLiveCardMetrics,
  getEffectiveCardCost,
  isCardPlayableInCombat,
  previewCardDamage,
} from '../engine/combat';
import {
  beginEnemyTurnAction,
  createNewRun,
  endTurnAction,
  finishEnemyTurnAction,
  moveToNode,
  playCardAction,
  resolveCombatChoiceAction,
  resolveEnemyStepAction,
} from '../engine/game';
import type { ContentRegistry } from '../engine/registry';
import type { CardDef, CardInstance, StatusId } from '../engine/types';
import { CARD_ART_MAP, getCardArt } from '../ui/artMap';
import { CardView, getCardDescSizeClass, getCardTagHints } from '../ui/components/CardView';
import { KEYWORD_GLOSSARY, STATUS_GLOSSARY, getCardKeywords } from '../ui/glossary';

function findAdjacentMinionNode(run: ReturnType<typeof createNewRun>): string {
  const start = run.map.nodes[run.currentNodeId];
  const adj = start.connections.find((cid) => run.map.nodes[cid]?.type === 'minion');
  if (adj) return adj;
  const visited = new Set<string>([start.id]);
  const q = [start.id];
  while (q.length > 0) {
    const cur = q.shift()!;
    if (run.map.nodes[cur].type === 'minion') return cur;
    for (const nxt of run.map.nodes[cur].connections) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        q.push(nxt);
      }
    }
  }
  throw new Error('No minion node found in map');
}

function makeDummyCards(prefix: string, count: number, defId = 'si_strike'): CardInstance[] {
  return Array.from({ length: count }, (_, i) => ({
    uid: `${prefix}_${i}`,
    defId,
    upgrades: 0,
  }));
}

function startSilentCombat(seed = 77001) {
  let run = createNewRun('silent', seed, CONTENT_REGISTRY);
  run.hp = 999;
  run.maxHp = 999;
  run.attributes.might = 0;
  run.attributes.arcana = 0;
  run.attributes.endurance = 0;
  run.attributes.ward = 0;
  run.attributes.insight = 0;
  run.attributes.focus = 0;
  run.attributes.luck = 0;
  run.deck = makeDummyCards('si_dk', 15, 'si_defend');
  run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
  for (const e of run.combat!.enemies) {
    e.maxHp = 500;
    e.hp = 500;
    e.block = 0;
  }
  run.combat!.block = 0;
  run.combat!.energy = 5;
  return run;
}

describe('Silent Section 0 Engine Foundations', () => {
  it('excludes legacy shadow cards from Silent reward pool via excludeFromRewards', () => {
    const legacyShadowIds = [
      'venom_shiv',
      'shadow_step',
      'blight_flask',
      'dagger_flurry',
      'serpent_fangs',
      'plague_burst',
      'toxic_harvest',
      'night_veil',
      'thrown_dagger',
    ];
    for (const id of legacyShadowIds) {
      const def = CONTENT_REGISTRY.cards[id];
      expect(def, `Missing legacy card ${id}`).toBeDefined();
      expect(def.excludeFromRewards).toBe(true);
      expect(isCardInClassPool('silent', def)).toBe(false);
    }

    expect(isCardInClassPool('silent', CONTENT_REGISTRY.cards['si_acrobatics'])).toBe(true);
    expect(isCardInClassPool('silent', CONTENT_REGISTRY.cards['si_adrenaline'])).toBe(true);
    expect(isCardInClassPool('silent', CONTENT_REGISTRY.cards['si_fan_of_knives'])).toBe(true);
    expect(isCardInClassPool('ironclad', CONTENT_REGISTRY.cards['si_acrobatics'])).toBe(false);
    expect(isCardInClassPool('silent', CONTENT_REGISTRY.cards['si_strike'])).toBe(false);
    expect(isCardInClassPool('silent', CONTENT_REGISTRY.cards['shiv'])).toBe(false);
  });

  it('enforces getEffectiveCardCost precedence (X-cost, Corruption, turnCostOverride, freeUntilPlayed, Snecko + dynamic modifiers)', () => {
    let run = startSilentCombat(77002);
    const combat = run.combat!;

    // 1. isXCost -> 0 even with combatCostOverride
    const skewer: CardInstance = { uid: 'x1', defId: 'si_skewer', upgrades: 0, combatCostOverride: 3 };
    expect(getEffectiveCardCost(combat, skewer, CONTENT_REGISTRY.cards['si_skewer'], run)).toBe(0);

    // 2. Corruption on Skill -> 0 even with turnCostOverride & combatCostOverride
    combat.playerStatuses.corruption = 1;
    const defend: CardInstance = {
      uid: 'd1',
      defId: 'si_defend',
      upgrades: 0,
      turnCostOverride: 2,
      combatCostOverride: 3,
    };
    expect(getEffectiveCardCost(combat, defend, CONTENT_REGISTRY.cards['si_defend'], run)).toBe(0);
    delete combat.playerStatuses.corruption;

    // 3. turnCostOverride holds at 0 even if HP is lost later or Snecko randomized it
    const stabDef: CardDef = {
      ...CONTENT_REGISTRY.cards['si_slice'],
      id: 'test_masterful_stab',
      name: 'Masterful Stab',
      cost: 0,
      costIncreasePerHpLoss: true,
    };
    const pinpointDef: CardDef = {
      ...CONTENT_REGISTRY.cards['si_slice'],
      id: 'test_pinpoint',
      name: 'Pinpoint',
      cost: 3,
      costReductionPerSkillThisTurn: true,
    };
    combat.hpLostCountThisCombat = 3;
    const stabTurnOverride: CardInstance = {
      uid: 'ms_turn',
      defId: 'test_masterful_stab',
      upgrades: 0,
      turnCostOverride: 0,
      combatCostOverride: 2,
    };
    expect(getEffectiveCardCost(combat, stabTurnOverride, stabDef, run)).toBe(0);

    // 4. freeUntilPlayed (Setup) overrides Snecko Eye & Masterful Stab until played, then clears
    const stabSetup: CardInstance = {
      uid: 'ms_setup',
      defId: 'test_masterful_stab',
      upgrades: 0,
      freeUntilPlayed: true,
      combatCostOverride: 3,
    };
    expect(getEffectiveCardCost(combat, stabSetup, stabDef, run)).toBe(0);

    // Verify playing a card clears freeUntilPlayed
    const setupStrike: CardInstance = {
      uid: 'setup_strike',
      defId: 'si_strike',
      upgrades: 0,
      freeUntilPlayed: true,
      combatCostOverride: 2,
    };
    combat.hand = [setupStrike];
    combat.energy = 0;
    run = playCardAction(run, 'setup_strike', combat.enemies[0].uid, CONTENT_REGISTRY);
    const playedFromDiscard = run.combat!.discardPile.find((c) => c.uid === 'setup_strike')!;
    expect(playedFromDiscard.freeUntilPlayed).toBeUndefined();
    expect(getEffectiveCardCost(run.combat!, playedFromDiscard, CONTENT_REGISTRY.cards['si_strike'], run)).toBe(2);

    // 5. Snecko Eye (combatCostOverride) still combines with dynamic cost modifiers
    const c = run.combat!;
    c.hpLostCountThisCombat = 2;
    c.discardedThisTurn = 2;
    c.skillsPlayedThisTurn = 2;
    c.exhaustedCountThisCombat = 2;

    const bfb: CardInstance = { uid: 'bfb', defId: 'ic_blood_for_blood', upgrades: 0, combatCostOverride: 3 };
    expect(getEffectiveCardCost(c, bfb, CONTENT_REGISTRY.cards['ic_blood_for_blood'], run)).toBe(1);

    const evis: CardInstance = { uid: 'ev', defId: 'si_eviscerate', upgrades: 0, combatCostOverride: 3 };
    expect(getEffectiveCardCost(c, evis, CONTENT_REGISTRY.cards['si_eviscerate'], run)).toBe(1);

    const pp: CardInstance = { uid: 'pp', defId: 'test_pinpoint', upgrades: 0, combatCostOverride: 3 };
    expect(getEffectiveCardCost(c, pp, pinpointDef, run)).toBe(1);

    const stab: CardInstance = { uid: 'ms', defId: 'test_masterful_stab', upgrades: 0, combatCostOverride: 1 };
    expect(getEffectiveCardCost(c, stab, stabDef, run)).toBe(3);

    const midnight: CardInstance = { uid: 'md', defId: 'nb_midnight', upgrades: 0, combatCostOverride: 3 };
    if (CONTENT_REGISTRY.cards['nb_midnight']) {
      expect(getEffectiveCardCost(c, midnight, CONTENT_REGISTRY.cards['nb_midnight'], run)).toBe(1);
    }
  });

  it('snapshots multi-discards safely, excludes Scry & end_turn from discard triggers, and drains Sly queue safely', () => {
    const slySkillDef: CardDef = {
      id: 'test_sly_skill',
      name: 'Test Untouchable',
      type: 'skill',
      rarity: 'common',
      archetype: 'shadow',
      cost: 2,
      target: 'self',
      description: 'Sly. Gain 9 Block.',
      effects: [{ kind: 'block', amount: 9 }],
      sly: true,
    };
    const slyAtkDef: CardDef = {
      id: 'test_sly_atk',
      name: 'Test Flick-Flack',
      type: 'attack',
      rarity: 'common',
      archetype: 'shadow',
      cost: 1,
      target: 'all_enemies',
      description: 'Sly. Deal 7 damage to ALL enemies.',
      effects: [{ kind: 'damage', amount: 7 }],
      sly: true,
    };
    const unloadTestDef: CardDef = {
      id: 'test_unload',
      name: 'Test Unload',
      type: 'attack',
      rarity: 'rare',
      archetype: 'shadow',
      cost: 1,
      target: 'single_enemy',
      description: 'Deal 14 damage. Discard all non-Attack cards in your hand.',
      effects: [{ kind: 'damage', amount: 14 }, { kind: 'discard_non_attacks' }],
    };
    const testRegistry: ContentRegistry = {
      ...CONTENT_REGISTRY,
      cards: {
        ...CONTENT_REGISTRY.cards,
        test_sly_skill: slySkillDef,
        test_sly_atk: slyAtkDef,
        test_unload: unloadTestDef,
      },
    };

    // 1. Scry passes source: 'scry' -> does NOT increment discardedThisTurn or trigger Tough Bandages
    let runScry = startSilentCombat(77003);
    runScry.relics = [{ defId: 'tough_bandages', copies: 1, equipped: true }];
    runScry.combat!.block = 0;
    runScry.combat!.discardedThisTurn = 0;
    runScry.combat!.drawPile = [
      { uid: 'sc_keep', defId: 'si_strike', upgrades: 0 },
      { uid: 'sc_dump', defId: 'si_defend', upgrades: 0 },
    ];
    runScry.combat!.hand = [{ uid: 'ctf', defId: 'wa_cut_through_fate', upgrades: 0 }];
    runScry = playCardAction(runScry, 'ctf', runScry.combat!.enemies[0].uid, testRegistry);
    runScry = resolveCombatChoiceAction(runScry, ['sc_dump'], testRegistry);
    expect(runScry.combat!.discardedThisTurn).toBe(0);
    expect(runScry.combat!.block).toBe(0);

    // 2. end_turn passes source: 'end_turn' -> does NOT trigger Tough Bandages or Sly
    let runEnd = startSilentCombat(77004);
    runEnd.relics = [{ defId: 'tough_bandages', copies: 1, equipped: true }];
    runEnd.combat!.hand = [{ uid: 'sly_end', defId: 'test_sly_skill', upgrades: 0 }];
    runEnd.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    runEnd = beginEnemyTurnAction(runEnd, testRegistry);
    expect(runEnd.combat!.block).toBe(0);
    expect(runEnd.combat!.discardPile.some((c) => c.uid === 'sly_end')).toBe(true);

    // 3. Calculated Gamble snapshots hand + triggers Sly (including After Image & Velvet Choker safety)
    let runGamble = startSilentCombat(77005);
    runGamble.relics = [{ defId: 'tough_bandages', copies: 1, equipped: true }];
    runGamble.combat!.playerStatuses.after_image = 1;
    runGamble.combat!.drawPile = [
      { uid: 'cg_d1', defId: 'si_strike', upgrades: 0 },
      { uid: 'cg_d2', defId: 'si_defend', upgrades: 0 },
    ];
    runGamble.combat!.hand = [
      { uid: 'cg_play', defId: 'si_calculated_gamble', upgrades: 0 },
      { uid: 'cg_sly', defId: 'test_sly_skill', upgrades: 0 },
      { uid: 'cg_norm', defId: 'si_strike', upgrades: 0 },
    ];
    const hpBefore = runGamble.combat!.enemies[0].hp;
    runGamble = playCardAction(runGamble, 'cg_play', undefined, testRegistry);
    // Calculated Gamble After Image (+1) + 2 discards * Tough Bandages (+6) + Sly Untouchable After Image (+1) + Block (+9) = 17
    expect(runGamble.combat!.block).toBe(17);
    expect(runGamble.combat!.discardedThisTurn).toBe(2);
    expect(runGamble.combat!.skillsPlayedThisTurn).toBe(2);
    expect(runGamble.combat!.hand.map((c) => c.uid)).toEqual(['cg_d2', 'cg_d1']);
    expect(runGamble.combat!.discardPile.some((c) => c.uid === 'cg_sly')).toBe(true);
    expect(runGamble.combat!.slyQueue).toEqual([]);
    expect(runGamble.combat!.enemies[0].hp).toBe(hpBefore);

    // 4. Unload (discard_non_attacks) snapshots and drains Sly without discarding Attacks
    let runUnload = startSilentCombat(77006);
    runUnload.combat!.hand = [
      { uid: 'ul_play', defId: 'test_unload', upgrades: 0 },
      { uid: 'ul_atk', defId: 'si_strike', upgrades: 0 },
      { uid: 'ul_sly_atk', defId: 'test_sly_atk', upgrades: 0 },
      { uid: 'ul_sly_skl', defId: 'test_sly_skill', upgrades: 0 },
    ];
    const enemyHpBeforeUnload = runUnload.combat!.enemies[0].hp;
    runUnload = playCardAction(runUnload, 'ul_play', runUnload.combat!.enemies[0].uid, testRegistry);
    // Keeps Attack (ul_atk), discards & triggers test_sly_skill (+9 Block), does NOT discard test_sly_atk (it's an Attack)
    expect(runUnload.combat!.hand.map((c) => c.uid)).toEqual(['ul_atk', 'ul_sly_atk']);
    expect(runUnload.combat!.block).toBe(9);
    expect(runUnload.combat!.enemies[0].hp).toBe(enemyHpBeforeUnload - 14);

    // 5. Velvet Choker 6/6 aborts remaining slyQueue safely into discardPile
    let runChoker = startSilentCombat(77007);
    runChoker.relics = [{ defId: 'velvet_choker', copies: 1, equipped: true }];
    runChoker.combat!.cardsPlayedThisTurn = 4; // Calculated Gamble = 5th, Sly1 = 6th, Sly2 aborted!
    runChoker.combat!.drawPile = makeDummyCards('vc_d', 5, 'si_defend');
    runChoker.combat!.hand = [
      { uid: 'vc_cg', defId: 'si_calculated_gamble', upgrades: 0 },
      { uid: 'vc_sly1', defId: 'test_sly_skill', upgrades: 0 },
      { uid: 'vc_sly2', defId: 'test_sly_skill', upgrades: 0 },
    ];
    runChoker = playCardAction(runChoker, 'vc_cg', undefined, testRegistry);
    expect(runChoker.combat!.cardsPlayedThisTurn).toBe(6);
    expect(runChoker.combat!.block).toBe(9); // Only 1 Sly skill played
    expect(runChoker.combat!.slyQueue).toEqual([]);
    expect(runChoker.combat!.discardPile.some((c) => c.uid === 'vc_sly1')).toBe(true);
    expect(runChoker.combat!.discardPile.some((c) => c.uid === 'vc_sly2')).toBe(true);

    // 6. Time Eater 12/12 forceEndTurn aborts remaining slyQueue safely into discardPile
    let runTe = startSilentCombat(77008);
    runTe.combat!.enemies[0].defId = 'boss_time_eater';
    runTe.combat!.timeEaterCounter = 11; // Sly1 hits 12 -> forceEndTurn, Sly2 aborted!
    runTe.combat!.drawPile = makeDummyCards('te_d', 5, 'si_defend');
    runTe.combat!.hand = [
      { uid: 'te_cg', defId: 'si_calculated_gamble', upgrades: 0 },
      { uid: 'te_sly1', defId: 'test_sly_skill', upgrades: 0 },
      { uid: 'te_sly2', defId: 'test_sly_skill', upgrades: 0 },
    ];
    runTe = playCardAction(runTe, 'te_cg', undefined, testRegistry);
    expect(runTe.combat!.forceEndTurn).toBe(true);
    expect(runTe.combat!.block).toBe(9);
    expect(runTe.combat!.slyQueue).toEqual([]);
    expect(runTe.combat!.discardPile.some((c) => c.uid === 'te_sly2')).toBe(true);
  });

  it('splits Well-Laid Plans retain_from_hand cleanly without double end-of-turn triggers and respects skip conditions', () => {
    // 1. No double Metallicize / no double Burn when retain_from_hand opens and resolves
    let run = startSilentCombat(77009);
    run.combat!.playerStatuses.well_laid_plans = 1;
    run.combat!.playerStatuses.metallicize = 4;
    run.combat!.hand = [
      { uid: 'keep_sot', defId: 'wa_sands_of_time', upgrades: 0 },
      { uid: 'eth_dazed', defId: 'dazed', upgrades: 0 },
      { uid: 'dump_stk', defId: 'si_strike', upgrades: 0 },
    ];
    run = beginEnemyTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice?.kind).toBe('retain_from_hand');
    // Metallicize must NOT have fired before retain choice resolved
    expect(run.combat!.block).toBe(0);
    // Ethereal cards excluded from retain candidates
    expect(run.combat!.pendingChoice?.candidates.map((c) => c.uid)).toEqual(['keep_sot', 'dump_stk']);

    run = resolveCombatChoiceAction(run, ['keep_sot'], CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    // Metallicize fired ONCE (+4 Block)
    expect(run.combat!.block).toBe(4);
    // Sands of Time retained via retainThisTurn, got -1 cost discount, and retainThisTurn cleared
    const kept = run.combat!.hand.find((c) => c.uid === 'keep_sot')!;
    expect(kept).toBeDefined();
    expect(kept.combatCostDelta).toBe(-1);
    expect(kept.retainThisTurn).toBeUndefined();
    // Ethereal card exhausted, non-retained Strike discarded
    expect(run.combat!.exhaustPile.some((c) => c.uid === 'eth_dazed')).toBe(true);
    expect(run.combat!.discardPile.some((c) => c.uid === 'dump_stk')).toBe(true);

    // Finish enemy turn sequentially cleanly
    run = resolveEnemyStepAction(run, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    run = finishEnemyTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);

    // 2. Skip conditions: all-ethereal, Equilibrium, Runic Pyramid, Vault
    for (const caseName of ['all_ethereal', 'equilibrium', 'runic_pyramid', 'vault'] as const) {
      let r = startSilentCombat(77010);
      r.combat!.playerStatuses.well_laid_plans = 1;
      if (caseName === 'all_ethereal') {
        r.combat!.hand = [{ uid: 'only_eth', defId: 'dazed', upgrades: 0 }];
      } else if (caseName === 'equilibrium') {
        r.combat!.playerStatuses.retain_hand = 1;
        r.combat!.hand = [{ uid: 'c1', defId: 'si_strike', upgrades: 0 }];
      } else if (caseName === 'runic_pyramid') {
        r.relics = [{ defId: 'runic_pyramid', copies: 1, equipped: true }];
        r.combat!.hand = [{ uid: 'c1', defId: 'si_strike', upgrades: 0 }];
      } else {
        r.combat!.hand = [{ uid: 'v1', defId: 'wa_vault', upgrades: 0 }];
        r = playCardAction(r, 'v1', undefined, CONTENT_REGISTRY);
        expect(r.combat!.pendingChoice).toBeNull();
        expect(r.combat!.turn).toBe(2);
        continue;
      }
      r = endTurnAction(r, CONTENT_REGISTRY);
      expect(r.combat!.pendingChoice).toBeNull();
      expect(r.combat!.turn).toBe(2);
    }

    // 3. Ethereal still exhausts even if retainThisTurn is manually set
    let rEth = startSilentCombat(77011);
    rEth.combat!.hand = [{ uid: 'eth_ret', defId: 'dazed', upgrades: 0, retainThisTurn: true }];
    rEth = beginEnemyTurnAction(rEth, CONTENT_REGISTRY);
    expect(rEth.combat!.exhaustPile.some((c) => c.uid === 'eth_ret')).toBe(true);
    expect(rEth.combat!.hand.some((c) => c.uid === 'eth_ret')).toBe(false);
  });

  it('supports nightmareQueue pre-draw flush, phantasmal->double_damage, tools_of_the_trade, and next_turn X-cost', () => {
    // 1. nightmareQueue flushes BEFORE drawCards and overflows >= 10 to discardPile
    let runNm = startSilentCombat(77012);
    runNm.relics = [{ defId: 'ceramic_fish', copies: 1, equipped: true }];
    runNm.combat!.drawPile = makeDummyCards('nm_draw', 10, 'si_defend');
    runNm.combat!.hand = makeDummyCards('nm_ret', 8, 'wa_protect'); // 8 retained -> 2 fit in hand, 1 overflows!
    runNm.combat!.nightmareQueue = [
      {
        defId: 'shiv',
        upgrades: 1,
        count: 3,
        freeUntilPlayed: true,
        combatDamageDelta: 2,
      },
    ];
    runNm = endTurnAction(runNm, CONTENT_REGISTRY);
    expect(runNm.combat!.nightmareQueue).toEqual([]);
    expect(runNm.combat!.hand.filter((c) => c.defId === 'shiv')).toHaveLength(2);
    expect(runNm.combat!.discardPile.filter((c) => c.defId === 'shiv')).toHaveLength(1);
    const spawnedShiv = runNm.combat!.hand.find((c) => c.defId === 'shiv')!;
    expect(spawnedShiv.upgrades).toBe(1);
    expect(spawnedShiv.freeUntilPlayed).toBe(true);
    expect(spawnedShiv.combatDamageDelta).toBe(2);

    // 2. phantasmal -> double_damage (boolean 2x per turn, NOT 4x; Attacks only; cleared at end of turn)
    let runPk = startSilentCombat(77013);
    runPk.combat!.playerStatuses.phantasmal = 2;
    runPk = endTurnAction(runPk, CONTENT_REGISTRY);
    expect(runPk.combat!.playerStatuses.phantasmal).toBe(1);
    expect(runPk.combat!.playerStatuses.double_damage).toBe(1);
    const enemy = runPk.combat!.enemies[0];
    expect(previewCardDamage(runPk, runPk.combat!, 6, enemy, false, false, 1, true, true, false, true)).toBe(12);
    expect(previewCardDamage(runPk, runPk.combat!, 6, enemy, false, false, 1, false, false, false, false)).toBe(6);

    const strikeCard: CardInstance = { uid: 'pk_stk', defId: 'si_strike', upgrades: 0 };
    runPk.combat!.hand = [strikeCard];
    const metrics = computeLiveCardMetrics(runPk, runPk.combat!, strikeCard, CONTENT_REGISTRY.cards['si_strike'], enemy);
    expect(metrics.liveDamage).toBe(12);

    const hpBeforePk = enemy.hp;
    runPk = playCardAction(runPk, 'pk_stk', enemy.uid, CONTENT_REGISTRY);
    expect(runPk.combat!.enemies[0].hp).toBe(hpBeforePk - 12);

    // Turn 3: phantasmal decrements 1 -> 0, double_damage still 1 (NOT stacked to 2)
    runPk = endTurnAction(runPk, CONTENT_REGISTRY);
    expect(runPk.combat!.playerStatuses.phantasmal).toBeUndefined();
    expect(runPk.combat!.playerStatuses.double_damage).toBe(1);

    // Turn 4: double_damage cleared at end of Turn 3
    runPk = endTurnAction(runPk, CONTENT_REGISTRY);
    expect(runPk.combat!.playerStatuses.double_damage).toBeUndefined();

    // 3. tools_of_the_trade draws post-draw and prompts discard even when hand is full (10)
    let runTot = startSilentCombat(77014);
    runTot.combat!.playerStatuses.tools_of_the_trade = 1;
    runTot.combat!.hand = makeDummyCards('tot_ret', 10, 'wa_protect');
    runTot.combat!.drawPile = [{ uid: 'tot_top', defId: 'si_strike', upgrades: 0 }];
    runTot = endTurnAction(runTot, CONTENT_REGISTRY);
    expect(runTot.combat!.hand).toHaveLength(10);
    expect(runTot.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    expect(runTot.combat!.pendingChoice?.minSelect).toBe(1);
    expect(runTot.combat!.pendingChoice?.maxSelect).toBe(1);

    // 4. next_turn_draw & next_turn_energy xTimes/xBonus + Chemical X preview
    const doppelDef: CardDef = {
      id: 'test_doppelganger',
      name: 'Doppelganger',
      type: 'skill',
      rarity: 'rare',
      archetype: 'shadow',
      cost: 0,
      target: 'self',
      description: 'Next turn, draw X+1 cards and gain X+1 Energy. Exhaust.',
      effects: [
        { kind: 'next_turn_draw', amount: 1, xTimes: true, xBonus: 1 },
        { kind: 'next_turn_energy', amount: 1, xTimes: true, xBonus: 1 },
      ],
      isXCost: true,
      exhaust: true,
    };
    const doppReg: ContentRegistry = {
      ...CONTENT_REGISTRY,
      cards: { ...CONTENT_REGISTRY.cards, test_doppelganger: doppelDef },
    };
    let runDop = startSilentCombat(77015);
    runDop.relics = [{ defId: 'chemical_x', copies: 1, equipped: true }];
    runDop.combat!.energy = 2;
    const doppCard: CardInstance = { uid: 'dop1', defId: 'test_doppelganger', upgrades: 0 };
    runDop.combat!.hand = [doppCard];
    const doppMetrics = computeLiveCardMetrics(runDop, runDop.combat!, doppCard, doppelDef, null);
    expect(doppMetrics.description).toContain('(X=4)');
    runDop = playCardAction(runDop, 'dop1', undefined, doppReg);
    expect(runDop.combat!.nextTurnDraw).toBe(5);
    expect(runDop.combat!.nextTurnEnergy).toBe(5);
  });

  it('fixes si_endless_agony UID generation and preserves freeUntilPlayed/ancientEmpowered without infinite recursion', () => {
    let run = startSilentCombat(77016);
    run.combat!.hand = [];
    run.combat!.drawPile = [
      {
        uid: 'ea_orig',
        defId: 'si_endless_agony',
        upgrades: 1,
        freeUntilPlayed: true,
        ancientEmpowered: true,
      },
    ];
    run.combat!.hand = [{ uid: 'qs1', defId: 'si_quick_slash', upgrades: 0 }];
    run = playCardAction(run, 'qs1', run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    const agonies = run.combat!.hand.filter((c) => c.defId === 'si_endless_agony');
    expect(agonies).toHaveLength(2);
    const copy = agonies.find((c) => c.uid !== 'ea_orig')!;
    expect(copy.uid).toMatch(/^tmpcard_\d+$/);
    expect(copy.upgrades).toBe(1);
    expect(copy.freeUntilPlayed).toBe(true);
    expect(copy.ancientEmpowered).toBe(true);

    // Respects MAX_HAND = 10 when drawn as 10th card
    let runFull = startSilentCombat(77017);
    runFull.combat!.hand = [
      { uid: 'qs_full', defId: 'si_quick_slash', upgrades: 0 },
      ...makeDummyCards('fill', 9, 'si_defend'),
    ];
    runFull.combat!.drawPile = [{ uid: 'ea_10th', defId: 'si_endless_agony', upgrades: 0 }];
    runFull = playCardAction(runFull, 'qs_full', runFull.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runFull.combat!.hand).toHaveLength(10);
    expect(runFull.combat!.hand.filter((c) => c.defId === 'si_endless_agony')).toHaveLength(1);
  });

  it('registers all 8 new StatusId glossary entries and Sly keyword/tag hints', () => {
    const newStatuses: StatusId[] = [
      'well_laid_plans',
      'phantasmal',
      'double_damage',
      'a_thousand_cuts',
      'envenom',
      'infinite_blades',
      'tools_of_the_trade',
      'accelerant',
    ];
    for (const s of newStatuses) {
      expect(STATUS_GLOSSARY[s], `Missing STATUS_GLOSSARY entry for ${s}`).toBeDefined();
      expect(STATUS_GLOSSARY[s].title.length).toBeGreaterThan(0);
      expect(STATUS_GLOSSARY[s].body.length).toBeGreaterThan(0);
    }
    expect(KEYWORD_GLOSSARY.Sly).toBeDefined();
    const slyDef: CardDef = {
      id: 'sly_hint_test',
      name: 'Sly Hint Test',
      type: 'skill',
      rarity: 'common',
      archetype: 'shadow',
      cost: 1,
      target: 'self',
      description: 'Sly. Gain 5 Block.',
      effects: [{ kind: 'block', amount: 5 }],
      sly: true,
    };
    expect(getCardKeywords(slyDef).some((k) => k.title === 'Sleight')).toBe(true);
    const resolved = resolveCard({ uid: 'sh1', defId: 'sly_hint_test', upgrades: 0 }, slyDef);
    expect(getCardTagHints(resolved)).toContain('SLY');
  });
});

describe('si_leg_sweep (Leg Sweep)', () => {
  function setupTwoEnemyCombat(seed = 77101) {
    const run = startSilentCombat(seed);
    const first = run.combat!.enemies[0];
    first.statuses = {};
    const second = {
      ...first,
      uid: 'leg_sweep_enemy_2',
      name: `${first.name} B`,
      hp: 500,
      maxHp: 500,
      block: 0,
      statuses: {},
    };
    run.combat!.enemies = [first, second];
    return run;
  }

  it('defines single_enemy targeting, cost, rarity, and canonical effects for base and upgraded', () => {
    const def = CONTENT_REGISTRY.cards['si_leg_sweep'];
    expect(def).toBeDefined();
    expect(def.rarity).toBe('uncommon');
    expect(def.type).toBe('skill');
    expect(def.cost).toBe(2);
    expect(def.target).toBe('single_enemy');
    expect(def.description).toBe('Apply 2 Weak. Gain 11 Block.');
    expect(def.effects).toEqual([
      { kind: 'apply_status', status: 'weak', amount: 2, target: 'target' },
      { kind: 'block', amount: 11 },
    ]);

    const baseResolved = resolveCard({ uid: 'ls_base', defId: 'si_leg_sweep', upgrades: 0 }, def);
    expect(baseResolved.target).toBe('single_enemy');
    expect(baseResolved.cost).toBe(2);

    const upgResolved = resolveCard({ uid: 'ls_upg', defId: 'si_leg_sweep', upgrades: 1 }, def);
    expect(upgResolved.target).toBe('single_enemy');
    expect(upgResolved.cost).toBe(2);
    expect(upgResolved.description).toBe('Apply 3 Weak. Gain 14 Block.');
    expect(upgResolved.effects).toEqual([
      { kind: 'apply_status', status: 'weak', amount: 3, target: 'target' },
      { kind: 'block', amount: 14 },
    ]);
  });

  it('applies 2 Weak only to the targeted enemy and grants 11 Block to player (base)', () => {
    let run = setupTwoEnemyCombat(77102);
    const e0 = run.combat!.enemies[0];
    const e1 = run.combat!.enemies[1];
    run.combat!.hand = [{ uid: 'ls1', defId: 'si_leg_sweep', upgrades: 0 }];
    run.combat!.energy = 3;
    run.combat!.block = 0;

    run = playCardAction(run, 'ls1', e1.uid, CONTENT_REGISTRY);

    expect(run.combat!.energy).toBe(1);
    expect(run.combat!.block).toBe(11);
    expect(run.combat!.enemies[0].statuses.weak).toBeUndefined();
    expect(run.combat!.enemies[1].statuses.weak).toBe(2);
    expect(run.combat!.discardPile.some((c) => c.uid === 'ls1')).toBe(true);
    expect(run.combat!.exhaustPile.some((c) => c.uid === 'ls1')).toBe(false);
    expect(e0.uid).not.toBe(e1.uid);
  });

  it('applies 3 Weak only to the targeted enemy and grants 14 Block to player (upgraded)', () => {
    let run = setupTwoEnemyCombat(77103);
    const e0 = run.combat!.enemies[0];
    run.combat!.hand = [{ uid: 'ls_u1', defId: 'si_leg_sweep', upgrades: 1 }];
    run.combat!.energy = 2;
    run.combat!.block = 4;

    run = playCardAction(run, 'ls_u1', e0.uid, CONTENT_REGISTRY);

    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.block).toBe(18);
    expect(run.combat!.enemies[0].statuses.weak).toBe(3);
    expect(run.combat!.enemies[1].statuses.weak).toBeUndefined();
  });

  it('scales Block with Dexterity and Frail, respects Artifact, and works with Burst and Weak damage reduction', () => {
    // 1. Dexterity (+2) and Frail (0.75x floored): floor((11 + 2) * 0.75) = 9
    let runScaled = setupTwoEnemyCombat(77104);
    runScaled.combat!.playerStatuses.dexterity = 2;
    runScaled.combat!.playerStatuses.frail = 1;
    const lsInst: CardInstance = { uid: 'ls_sc', defId: 'si_leg_sweep', upgrades: 0 };
    runScaled.combat!.hand = [lsInst];
    const metrics = computeLiveCardMetrics(
      runScaled,
      runScaled.combat!,
      lsInst,
      CONTENT_REGISTRY.cards['si_leg_sweep'],
      runScaled.combat!.enemies[0],
    );
    expect(metrics.liveBlock).toBe(9);
    runScaled = playCardAction(runScaled, 'ls_sc', runScaled.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runScaled.combat!.block).toBe(9);
    expect(runScaled.combat!.enemies[0].statuses.weak).toBe(2);

    // 2. Artifact on target negates Weak, but player still gains 11 Block
    let runArt = setupTwoEnemyCombat(77105);
    runArt.combat!.enemies[1].statuses.artifact = 1;
    runArt.combat!.hand = [{ uid: 'ls_art', defId: 'si_leg_sweep', upgrades: 0 }];
    runArt = playCardAction(runArt, 'ls_art', runArt.combat!.enemies[1].uid, CONTENT_REGISTRY);
    expect(runArt.combat!.enemies[1].statuses.artifact).toBeUndefined();
    expect(runArt.combat!.enemies[1].statuses.weak).toBeUndefined();
    expect(runArt.combat!.enemies[0].statuses.weak).toBeUndefined();
    expect(runArt.combat!.block).toBe(11);

    // 3. Burst duplicates Leg Sweep (Skill): targeted enemy gets 4 Weak, player gets 22 Block
    let runBurst = setupTwoEnemyCombat(77106);
    runBurst.combat!.playerStatuses.burst = 1;
    runBurst.combat!.hand = [{ uid: 'ls_burst', defId: 'si_leg_sweep', upgrades: 0 }];
    runBurst = playCardAction(runBurst, 'ls_burst', runBurst.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runBurst.combat!.enemies[0].statuses.weak).toBe(4);
    expect(runBurst.combat!.enemies[1].statuses.weak).toBeUndefined();
    expect(runBurst.combat!.block).toBe(22);

    // 4. Applied Weak reduces targeted enemy's attack by 25% while untargeted enemy hits for full damage
    let runDmg = setupTwoEnemyCombat(77107);
    runDmg.combat!.enemies[0].currentIntent = { type: 'attack', damage: 20, label: 'Attack' };
    runDmg.combat!.enemies[1].currentIntent = { type: 'attack', damage: 20, label: 'Attack' };
    runDmg.combat!.hand = [{ uid: 'ls_dmg', defId: 'si_leg_sweep', upgrades: 0 }];
    runDmg = playCardAction(runDmg, 'ls_dmg', runDmg.combat!.enemies[0].uid, CONTENT_REGISTRY);
    // Player has 11 Block; enemy 0 deals floor(20 * 0.75) = 15, enemy 1 deals 20 => total 35, 24 HP lost
    const hpBefore = runDmg.hp;
    runDmg = beginEnemyTurnAction(runDmg, CONTENT_REGISTRY);
    runDmg = resolveEnemyStepAction(runDmg, runDmg.combat!.enemies[0].uid, CONTENT_REGISTRY);
    runDmg = resolveEnemyStepAction(runDmg, runDmg.combat!.enemies[1].uid, CONTENT_REGISTRY);
    runDmg = finishEnemyTurnAction(runDmg, CONTENT_REGISTRY);
    expect(runDmg.hp).toBe(hpBefore - (15 + 20 - 11));
  });
});

describe('si_leading_strike (Leading Strike)', () => {
  it('defines canonical metadata, reward pool membership, and base/upgraded effects', () => {
    const def = CONTENT_REGISTRY.cards['si_leading_strike'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Opening Strike');
    expect(def.type).toBe('attack');
    expect(def.rarity).toBe('common');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(1);
    expect(def.target).toBe('single_enemy');
    expect(def.description).toBe('Deal 7 damage. Add 1 Shiv to your hand.');
    expect(def.effects).toEqual([
      { kind: 'damage', amount: 7 },
      { kind: 'add_card_to_hand', cardId: 'shiv', count: 1 },
    ]);

    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);

    const baseResolved = resolveCard({ uid: 'ls_b', defId: 'si_leading_strike', upgrades: 0 }, def);
    expect(baseResolved.cost).toBe(1);
    expect(baseResolved.target).toBe('single_enemy');
    expect(baseResolved.effects).toEqual([
      { kind: 'damage', amount: 7 },
      { kind: 'add_card_to_hand', cardId: 'shiv', count: 1 },
    ]);

    const upgResolved = resolveCard({ uid: 'ls_u', defId: 'si_leading_strike', upgrades: 1 }, def);
    expect(upgResolved.cost).toBe(1);
    expect(upgResolved.target).toBe('single_enemy');
    expect(upgResolved.description).toBe('Deal 10 damage. Add 1 Shiv to your hand.');
    expect(upgResolved.effects).toEqual([
      { kind: 'damage', amount: 10 },
      { kind: 'add_card_to_hand', cardId: 'shiv', count: 1 },
    ]);
  });

  it('deals 7 damage to the targeted enemy and adds 1 base Shiv to hand (base)', () => {
    let run = startSilentCombat(77201);
    const e0 = run.combat!.enemies[0];
    const e1 = { ...e0, uid: 'lead_enemy_2', name: `${e0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    run.combat!.enemies = [e0, e1];
    run.combat!.hand = [{ uid: 'lead_1', defId: 'si_leading_strike', upgrades: 0 }];
    run.combat!.energy = 3;
    run.combat!.attacksPlayedThisTurn = 0;

    run = playCardAction(run, 'lead_1', e0.uid, CONTENT_REGISTRY);

    expect(run.combat!.energy).toBe(2);
    expect(run.combat!.enemies[0].hp).toBe(493);
    expect(run.combat!.enemies[1].hp).toBe(500);
    expect(run.combat!.attacksPlayedThisTurn).toBe(1);
    expect(run.combat!.discardPile.some((c) => c.uid === 'lead_1')).toBe(true);

    const shivs = run.combat!.hand.filter((c) => c.defId === 'shiv');
    expect(shivs).toHaveLength(1);
    expect(shivs[0].upgrades).toBe(0);

    // Generated Shiv can immediately be played for 0 Energy to deal 4 damage and exhaust
    run = playCardAction(run, shivs[0].uid, e1.uid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(2);
    expect(run.combat!.enemies[1].hp).toBe(496);
    expect(run.combat!.attacksPlayedThisTurn).toBe(2);
    expect(run.combat!.exhaustPile.some((c) => c.uid === shivs[0].uid)).toBe(true);
  });

  it('deals 10 damage and still adds 1 un-upgraded Shiv to hand (upgraded)', () => {
    let run = startSilentCombat(77202);
    const target = run.combat!.enemies[0];
    run.combat!.hand = [{ uid: 'lead_u1', defId: 'si_leading_strike', upgrades: 1 }];
    run.combat!.energy = 2;

    run = playCardAction(run, 'lead_u1', target.uid, CONTENT_REGISTRY);

    expect(run.combat!.energy).toBe(1);
    expect(run.combat!.enemies[0].hp).toBe(490);
    const shivs = run.combat!.hand.filter((c) => c.defId === 'shiv');
    expect(shivs).toHaveLength(1);
    expect(shivs[0].upgrades).toBe(0);
  });

  it('synergizes with Strike Dummy, Strength/Vulnerable/Weak, Accuracy, Fan of Knives, and live metrics', () => {
    let run = startSilentCombat(77203);
    run.relics = [{ defId: 'strike_dummy', copies: 1, equipped: true }];
    const e0 = run.combat!.enemies[0];
    const e1 = { ...e0, uid: 'lead_syn_2', name: `${e0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    run.combat!.enemies = [e0, e1];
    run.combat!.playerStatuses.strength = 2;
    run.combat!.playerStatuses.accuracy = 4;
    run.combat!.playerStatuses.fan_of_knives = 1;
    e0.statuses.vulnerable = 1;

    const leadInst: CardInstance = { uid: 'lead_syn', defId: 'si_leading_strike', upgrades: 0 };
    run.combat!.hand = [leadInst];
    run.combat!.energy = 2;

    // Leading Strike: base 7 + 3 (Strike Dummy) + 2 (Strength) = 12, * 1.5 (Vulnerable) = 18
    const metrics = computeLiveCardMetrics(
      run,
      run.combat!,
      leadInst,
      CONTENT_REGISTRY.cards['si_leading_strike'],
      e0,
    );
    expect(metrics.liveDamage).toBe(18);
    expect(metrics.description).toContain('Deal 18 damage.');

    run = playCardAction(run, 'lead_syn', e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(482);

    // Generated Shiv: base 4 + 4 (Accuracy) + 2 (Strength) = 10; hits ALL due to Fan of Knives (15 on vuln e0, 10 on e1)
    const shiv = run.combat!.hand.find((c) => c.defId === 'shiv')!;
    expect(shiv).toBeDefined();
    run = playCardAction(run, shiv.uid, e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(482 - 15);
    expect(run.combat!.enemies[1].hp).toBe(500 - 10);
  });

  it('respects MAX_HAND = 10 and still adds Shiv after killing one enemy in a multi-enemy fight', () => {
    // 1. Hand at 10 cards including Leading Strike -> removing Leading Strike leaves 9, so 1 Shiv fits (= 10).
    // With Double Tap, the second replay sees 10 cards in hand and caps safely without exceeding 10.
    let runFull = startSilentCombat(77204);
    runFull.combat!.playerStatuses.double_tap = 1;
    const filler = makeDummyCards('full', 9, 'si_defend');
    runFull.combat!.hand = [{ uid: 'lead_dt', defId: 'si_leading_strike', upgrades: 0 }, ...filler];
    runFull.combat!.energy = 3;

    runFull = playCardAction(runFull, 'lead_dt', runFull.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runFull.combat!.enemies[0].hp).toBe(486); // 7 + 7 from Double Tap
    expect(runFull.combat!.hand).toHaveLength(10);
    expect(runFull.combat!.hand.filter((c) => c.defId === 'shiv')).toHaveLength(1);

    // 2. Killing enemy 0 in a 2-enemy encounter still adds 1 Shiv to hand for enemy 1
    let runKill = startSilentCombat(77205);
    const k0 = runKill.combat!.enemies[0];
    k0.hp = 5;
    const k1 = { ...k0, uid: 'lead_kill_2', name: `${k0.name} B`, hp: 50, maxHp: 50, block: 0, statuses: {} };
    runKill.combat!.enemies = [k0, k1];
    runKill.combat!.hand = [{ uid: 'lead_k', defId: 'si_leading_strike', upgrades: 0 }];
    runKill.combat!.energy = 2;

    runKill = playCardAction(runKill, 'lead_k', k0.uid, CONTENT_REGISTRY);
    expect(runKill.combat!.result).toBe('ongoing');
    expect(runKill.combat!.enemies[0].hp).toBe(0);
    expect(runKill.combat!.hand.filter((c) => c.defId === 'shiv')).toHaveLength(1);
  });
});

describe('si_untouchable (Untouchable)', () => {
  it('defines canonical metadata, Sly flags, reward pool membership, keywords/tag hints, and base/upgraded resolution', () => {
    const def = CONTENT_REGISTRY.cards['si_untouchable'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Untouchable');
    expect(def.type).toBe('skill');
    expect(def.rarity).toBe('common');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(2);
    expect(def.target).toBe('self');
    expect(def.sly).toBe(true);
    expect(def.unplayable).toBe(false);
    expect(def.description).toBe('Sleight. Gain 9 Block.');
    expect(def.effects).toEqual([{ kind: 'block', amount: 9 }]);

    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);
    expect(getCardKeywords(def).some((k) => k.title === 'Sleight')).toBe(true);

    const baseResolved = resolveCard({ uid: 'ut_b', defId: 'si_untouchable', upgrades: 0 }, def);
    expect(baseResolved.sly).toBe(true);
    expect(baseResolved.unplayable).toBe(false);
    expect(baseResolved.cost).toBe(2);
    expect(baseResolved.target).toBe('self');
    expect(baseResolved.effects).toEqual([{ kind: 'block', amount: 9 }]);
    expect(getCardTagHints(baseResolved)).toContain('SLY');

    const upgResolved = resolveCard({ uid: 'ut_u', defId: 'si_untouchable', upgrades: 1 }, def);
    expect(upgResolved.sly).toBe(true);
    expect(upgResolved.unplayable).toBe(false);
    expect(upgResolved.cost).toBe(2);
    expect(upgResolved.description).toBe('Sleight. Gain 12 Block.');
    expect(upgResolved.effects).toEqual([{ kind: 'block', amount: 12 }]);
    expect(getCardTagHints(upgResolved)).toContain('SLY');
  });

  it('can be played normally from hand for 2 Energy (base 9 Block, upgraded 12 Block) and requires 2 Energy', () => {
    let runBase = startSilentCombat(77301);
    const utBase: CardInstance = { uid: 'ut_play_b', defId: 'si_untouchable', upgrades: 0 };
    runBase.combat!.hand = [utBase];
    runBase.combat!.energy = 1;

    // Cannot play with only 1 Energy
    const runBlocked = playCardAction(runBase, 'ut_play_b', undefined, CONTENT_REGISTRY);
    expect(runBlocked.combat!.hand.some((c) => c.uid === 'ut_play_b')).toBe(true);
    expect(runBlocked.combat!.block).toBe(0);
    expect(runBlocked.combat!.energy).toBe(1);

    // Plays cleanly at 2 Energy for 9 Block
    runBase.combat!.energy = 3;
    runBase = playCardAction(runBase, 'ut_play_b', undefined, CONTENT_REGISTRY);
    expect(runBase.combat!.energy).toBe(1);
    expect(runBase.combat!.block).toBe(9);
    expect(runBase.combat!.skillsPlayedThisTurn).toBe(1);
    expect(runBase.combat!.discardPile.some((c) => c.uid === 'ut_play_b')).toBe(true);

    // Upgraded grants 12 Block for 2 Energy
    let runUpg = startSilentCombat(77302);
    const utUpg: CardInstance = { uid: 'ut_play_u', defId: 'si_untouchable', upgrades: 1 };
    runUpg.combat!.hand = [utUpg];
    runUpg.combat!.energy = 2;
    runUpg = playCardAction(runUpg, 'ut_play_u', undefined, CONTENT_REGISTRY);
    expect(runUpg.combat!.energy).toBe(0);
    expect(runUpg.combat!.block).toBe(12);
    expect(runUpg.combat!.discardPile.some((c) => c.uid === 'ut_play_u')).toBe(true);
  });

  it('plays automatically for 0 Energy via slyQueue when discarded by cards (Survivor, Calculated Gamble, All-Out Attack) and relics (Gambling Chip)', () => {
    // 1. Choose-discard via Survivor (base Untouchable -> +8 Survivor +9 Untouchable = 17 Block)
    let runSurv = startSilentCombat(77303);
    runSurv.combat!.hand = [
      { uid: 'surv_1', defId: 'si_survivor', upgrades: 0 },
      { uid: 'ut_surv', defId: 'si_untouchable', upgrades: 0 },
      { uid: 'surv_keep', defId: 'si_strike', upgrades: 0 },
    ];
    runSurv.combat!.energy = 1; // Not enough to cast Untouchable normally
    runSurv = playCardAction(runSurv, 'surv_1', undefined, CONTENT_REGISTRY);
    expect(runSurv.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    runSurv = resolveCombatChoiceAction(runSurv, ['ut_surv'], CONTENT_REGISTRY);
    expect(runSurv.combat!.energy).toBe(0);
    expect(runSurv.combat!.block).toBe(17);
    expect(runSurv.combat!.discardedThisTurn).toBe(1);
    expect(runSurv.combat!.skillsPlayedThisTurn).toBe(2);
    expect(runSurv.combat!.slyQueue).toEqual([]);
    expect(runSurv.combat!.discardPile.some((c) => c.uid === 'ut_surv')).toBe(true);
    expect(runSurv.combat!.hand.map((c) => c.uid)).toEqual(['surv_keep']);

    // 2. Calculated Gamble discards upgraded Untouchable -> plays for 0 Energy (+12 Block), does not re-discard drawn cards
    let runCg = startSilentCombat(77304);
    runCg.combat!.drawPile = [{ uid: 'cg_drawn', defId: 'si_strike', upgrades: 0 }];
    runCg.combat!.hand = [
      { uid: 'cg_play', defId: 'si_calculated_gamble', upgrades: 0 },
      { uid: 'ut_cg', defId: 'si_untouchable', upgrades: 1 },
    ];
    runCg.combat!.energy = 0;
    runCg = playCardAction(runCg, 'cg_play', undefined, CONTENT_REGISTRY);
    expect(runCg.combat!.block).toBe(12);
    expect(runCg.combat!.discardedThisTurn).toBe(1);
    expect(runCg.combat!.skillsPlayedThisTurn).toBe(2);
    expect(runCg.combat!.hand.map((c) => c.uid)).toEqual(['cg_drawn']);
    expect(runCg.combat!.discardPile.some((c) => c.uid === 'ut_cg')).toBe(true);
    expect(runCg.combat!.slyQueue).toEqual([]);

    // 3. Random discard via All-Out Attack when Untouchable is the only other card in hand
    let runAoa = startSilentCombat(77305);
    runAoa.combat!.hand = [
      { uid: 'aoa_1', defId: 'si_all_out_attack', upgrades: 0 },
      { uid: 'ut_aoa', defId: 'si_untouchable', upgrades: 0 },
    ];
    runAoa.combat!.energy = 1;
    runAoa = playCardAction(runAoa, 'aoa_1', undefined, CONTENT_REGISTRY);
    expect(runAoa.combat!.energy).toBe(0);
    expect(runAoa.combat!.block).toBe(9);
    expect(runAoa.combat!.skillsPlayedThisTurn).toBe(1);
    expect(runAoa.combat!.discardPile.some((c) => c.uid === 'ut_aoa')).toBe(true);

    // 4. Relic discard (Gambling Chip -> source: 'relic') triggers Sly Untouchable for 0 Energy
    let runChip = createNewRun('silent', 77306, CONTENT_REGISTRY);
    runChip.hp = 999;
    runChip.maxHp = 999;
    runChip.attributes.endurance = 0;
    runChip.attributes.ward = 0;
    runChip.relics = [{ defId: 'gambling_chip', copies: 1, equipped: true }];
    runChip.deck = [
      { uid: 'chip_ut', defId: 'si_untouchable', upgrades: 0 },
      ...makeDummyCards('chip_f', 9, 'si_strike'),
    ];
    runChip = moveToNode(runChip, findAdjacentMinionNode(runChip), CONTENT_REGISTRY);
    // Ensure chip_ut is in opening hand (or put it in hand + pendingChoice candidates for deterministic Gambling Chip test)
    if (!runChip.combat!.hand.some((c) => c.uid === 'chip_ut')) {
      runChip.combat!.hand[0] = { uid: 'chip_ut', defId: 'si_untouchable', upgrades: 0 };
      runChip.combat!.pendingChoice!.candidates[0] = { uid: 'chip_ut', defId: 'si_untouchable', upgrades: 0 };
    }
    runChip.combat!.block = 0;
    const energyBeforeChip = runChip.combat!.energy;
    runChip = resolveCombatChoiceAction(runChip, ['chip_ut'], CONTENT_REGISTRY);
    expect(runChip.combat!.energy).toBe(energyBeforeChip);
    expect(runChip.combat!.block).toBe(9);
    expect(runChip.combat!.discardedThisTurn).toBe(1);
    expect(runChip.combat!.skillsPlayedThisTurn).toBe(1);
    expect(runChip.combat!.discardPile.some((c) => c.uid === 'chip_ut')).toBe(true);
  });

  it('scales with Dexterity/Frail and triggers After Image, Tough Bandages, Letter Opener, Burst, and card-play limits', () => {
    // 1. Dexterity (+3) + Frail (0.75x) + After Image (+1) + Tough Bandages (+3) + Letter Opener (3rd Skill -> 5 AoE dmg)
    let run = startSilentCombat(77307);
    run.relics = [
      { defId: 'tough_bandages', copies: 1, equipped: true },
      { defId: 'letter_opener', copies: 1, equipped: true },
    ];
    run.combat!.playerStatuses.dexterity = 3;
    run.combat!.playerStatuses.frail = 1;
    run.combat!.playerStatuses.after_image = 1;

    const utInst: CardInstance = { uid: 'ut_syn', defId: 'si_untouchable', upgrades: 1 };
    // Live metrics for Untouchable+: floor((12 + 3) * 0.75) = 11 Block
    const metrics = computeLiveCardMetrics(
      run,
      run.combat!,
      utInst,
      CONTENT_REGISTRY.cards['si_untouchable'],
      null,
    );
    expect(metrics.liveBlock).toBe(11);

    run.combat!.hand = [
      { uid: 'def_1', defId: 'si_defend', upgrades: 0 }, // Skill 1: floor((5+3)*0.75)=6 + After Image 1 = 7
      { uid: 'cg_syn', defId: 'si_calculated_gamble', upgrades: 0 }, // Skill 2: After Image +1
      utInst, // Discarded -> Tough Bandages +3 -> Skill 3 (Sly): After Image +1, Block +11, Letter Opener 5 dmg!
    ];
    run.combat!.drawPile = makeDummyCards('syn_d', 4, 'si_strike');
    const enemyHpBefore = run.combat!.enemies[0].hp;

    run = playCardAction(run, 'def_1', undefined, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(7);

    run = playCardAction(run, 'cg_syn', undefined, CONTENT_REGISTRY);
    // 7 + 1 (CG After Image) + 3 (Tough Bandages) + 1 (Sly After Image) + 11 (Sly Untouchable+) = 23
    expect(run.combat!.block).toBe(23);
    expect(run.combat!.skillsPlayedThisTurn).toBe(3);
    expect(run.combat!.enemies[0].hp).toBe(enemyHpBefore - 5);

    // 2. Burst duplicates Sly-played Untouchable (gains 18 Block instead of 9)
    let runBurst = startSilentCombat(77308);
    runBurst.combat!.playerStatuses.burst = 1;
    runBurst.combat!.hand = [
      { uid: 'aoa_b', defId: 'si_all_out_attack', upgrades: 0 },
      { uid: 'ut_b_sly', defId: 'si_untouchable', upgrades: 0 },
    ];
    runBurst = playCardAction(runBurst, 'aoa_b', undefined, CONTENT_REGISTRY);
    expect(runBurst.combat!.block).toBe(18);
    expect(runBurst.combat!.playerStatuses.burst).toBeUndefined();

    // 3. Velvet Choker 6/6 aborts queued Sly Untouchable safely into discardPile without gaining Block
    let runChoker = startSilentCombat(77309);
    runChoker.relics = [{ defId: 'velvet_choker', copies: 1, equipped: true }];
    runChoker.combat!.cardsPlayedThisTurn = 5; // Calculated Gamble is card 6; Sly Untouchable is blocked
    runChoker.combat!.drawPile = makeDummyCards('vc_ut_d', 3, 'si_strike');
    runChoker.combat!.hand = [
      { uid: 'vc_ut_cg', defId: 'si_calculated_gamble', upgrades: 0 },
      { uid: 'vc_ut', defId: 'si_untouchable', upgrades: 0 },
    ];
    runChoker = playCardAction(runChoker, 'vc_ut_cg', undefined, CONTENT_REGISTRY);
    expect(runChoker.combat!.cardsPlayedThisTurn).toBe(6);
    expect(runChoker.combat!.block).toBe(0);
    expect(runChoker.combat!.slyQueue).toEqual([]);
    expect(runChoker.combat!.discardPile.some((c) => c.uid === 'vc_ut')).toBe(true);
  });

  it('does NOT trigger Sly on end-of-turn cleanup or Scry', () => {
    // 1. End-of-turn hand discard passes source: 'end_turn' -> no Block, no After Image
    let runEnd = startSilentCombat(77310);
    runEnd.combat!.playerStatuses.after_image = 2;
    runEnd.combat!.hand = [{ uid: 'ut_eot', defId: 'si_untouchable', upgrades: 1 }];
    runEnd.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    runEnd = beginEnemyTurnAction(runEnd, CONTENT_REGISTRY);
    expect(runEnd.combat!.block).toBe(0);
    expect(runEnd.combat!.discardedThisTurn).toBe(0);
    expect(runEnd.combat!.slyQueue).toEqual([]);
    expect(runEnd.combat!.discardPile.some((c) => c.uid === 'ut_eot')).toBe(true);

    // 2. Scry discard from drawPile passes source: 'scry' -> no Block, no discardedThisTurn
    let runScry = startSilentCombat(77311);
    runScry.combat!.playerStatuses.after_image = 1;
    runScry.combat!.drawPile = [
      { uid: 'ut_scry', defId: 'si_untouchable', upgrades: 1 },
      { uid: 'scry_keep', defId: 'si_strike', upgrades: 0 },
    ];
    runScry.combat!.hand = [{ uid: 'ctf_ut', defId: 'wa_cut_through_fate', upgrades: 0 }];
    runScry = playCardAction(runScry, 'ctf_ut', runScry.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runScry.combat!.pendingChoice?.kind).toBe('scry');
    runScry = resolveCombatChoiceAction(runScry, ['ut_scry'], CONTENT_REGISTRY);
    // Only Cut Through Fate's After Image (+1) triggered; Untouchable+ did NOT trigger Sly (+12)
    expect(runScry.combat!.block).toBe(1);
    expect(runScry.combat!.discardedThisTurn).toBe(0);
    expect(runScry.combat!.slyQueue).toEqual([]);
    expect(runScry.combat!.discardPile.some((c) => c.uid === 'ut_scry')).toBe(true);
  });
});

describe('si_flick_flack (Flick-Flack)', () => {
  it('defines canonical metadata, Sly flags, reward pool membership, keywords/tag hints, and base/upgraded resolution', () => {
    const def = CONTENT_REGISTRY.cards['si_flick_flack'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Feint & Slash');
    expect(def.type).toBe('attack');
    expect(def.rarity).toBe('common');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(1);
    expect(def.target).toBe('all_enemies');
    expect(def.sly).toBe(true);
    expect(def.unplayable).toBe(false);
    expect(def.vfxStyle).toBe('cleave');
    expect(def.description).toBe('Sleight. Deal 7 damage to ALL enemies.');
    expect(def.effects).toEqual([{ kind: 'damage', amount: 7 }]);

    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);
    expect(getCardKeywords(def).some((k) => k.title === 'Sleight')).toBe(true);

    const baseResolved = resolveCard({ uid: 'ff_b', defId: 'si_flick_flack', upgrades: 0 }, def);
    expect(baseResolved.sly).toBe(true);
    expect(baseResolved.unplayable).toBe(false);
    expect(baseResolved.cost).toBe(1);
    expect(baseResolved.target).toBe('all_enemies');
    expect(baseResolved.effects).toEqual([{ kind: 'damage', amount: 7 }]);
    expect(getCardTagHints(baseResolved)).toContain('SLY');

    const upgResolved = resolveCard({ uid: 'ff_u', defId: 'si_flick_flack', upgrades: 1 }, def);
    expect(upgResolved.sly).toBe(true);
    expect(upgResolved.unplayable).toBe(false);
    expect(upgResolved.cost).toBe(1);
    expect(upgResolved.target).toBe('all_enemies');
    expect(upgResolved.description).toBe('Sleight. Deal 9 damage to ALL enemies.');
    expect(upgResolved.effects).toEqual([{ kind: 'damage', amount: 9 }]);
    expect(getCardTagHints(upgResolved)).toContain('SLY');
  });

  it('can be played normally from hand for 1 Energy hitting ALL living enemies (base 7, upgraded 9) and requires 1 Energy', () => {
    let runBase = startSilentCombat(77401);
    const e0 = runBase.combat!.enemies[0];
    const e1 = { ...e0, uid: 'ff_e1', name: `${e0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    const eDead = { ...e0, uid: 'ff_dead', name: `${e0.name} Dead`, hp: 0, maxHp: 50, block: 0, statuses: {} };
    runBase.combat!.enemies = [e0, e1, eDead];
    runBase.combat!.hand = [{ uid: 'ff_play_b', defId: 'si_flick_flack', upgrades: 0 }];
    runBase.combat!.energy = 0;

    // Cannot play normally with 0 Energy
    const runBlocked = playCardAction(runBase, 'ff_play_b', undefined, CONTENT_REGISTRY);
    expect(runBlocked.combat!.hand.some((c) => c.uid === 'ff_play_b')).toBe(true);
    expect(runBlocked.combat!.enemies[0].hp).toBe(500);
    expect(runBlocked.combat!.enemies[1].hp).toBe(500);

    // Plays cleanly at 1 Energy dealing 7 to ALL living enemies
    runBase.combat!.energy = 2;
    runBase.combat!.attacksPlayedThisTurn = 0;
    runBase = playCardAction(runBase, 'ff_play_b', undefined, CONTENT_REGISTRY);
    expect(runBase.combat!.energy).toBe(1);
    expect(runBase.combat!.enemies[0].hp).toBe(493);
    expect(runBase.combat!.enemies[1].hp).toBe(493);
    expect(runBase.combat!.enemies[2].hp).toBe(0);
    expect(runBase.combat!.attacksPlayedThisTurn).toBe(1);
    expect(runBase.combat!.discardPile.some((c) => c.uid === 'ff_play_b')).toBe(true);

    // Upgraded deals 9 damage to ALL living enemies for 1 Energy
    let runUpg = startSilentCombat(77402);
    const u0 = runUpg.combat!.enemies[0];
    const u1 = { ...u0, uid: 'ff_u_e1', name: `${u0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    runUpg.combat!.enemies = [u0, u1];
    runUpg.combat!.hand = [{ uid: 'ff_play_u', defId: 'si_flick_flack', upgrades: 1 }];
    runUpg.combat!.energy = 1;
    runUpg = playCardAction(runUpg, 'ff_play_u', undefined, CONTENT_REGISTRY);
    expect(runUpg.combat!.energy).toBe(0);
    expect(runUpg.combat!.enemies[0].hp).toBe(491);
    expect(runUpg.combat!.enemies[1].hp).toBe(491);
    expect(runUpg.combat!.discardPile.some((c) => c.uid === 'ff_play_u')).toBe(true);
  });

  it('plays automatically for 0 Energy via slyQueue hitting ALL living enemies when discarded by cards and relics', () => {
    // 1. Choose-discard via Survivor with 0 remaining Energy -> Sly Flick-Flack deals 7 to ALL living enemies
    let runSurv = startSilentCombat(77403);
    const s0 = runSurv.combat!.enemies[0];
    const s1 = { ...s0, uid: 'ff_s1', name: `${s0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    runSurv.combat!.enemies = [s0, s1];
    runSurv.combat!.hand = [
      { uid: 'surv_ff', defId: 'si_survivor', upgrades: 0 },
      { uid: 'ff_surv', defId: 'si_flick_flack', upgrades: 0 },
      { uid: 'ff_keep', defId: 'si_defend', upgrades: 0 },
    ];
    runSurv.combat!.energy = 1;
    runSurv.combat!.attacksPlayedThisTurn = 0;
    runSurv = playCardAction(runSurv, 'surv_ff', undefined, CONTENT_REGISTRY);
    expect(runSurv.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    runSurv = resolveCombatChoiceAction(runSurv, ['ff_surv'], CONTENT_REGISTRY);
    expect(runSurv.combat!.energy).toBe(0);
    expect(runSurv.combat!.block).toBe(8);
    expect(runSurv.combat!.enemies[0].hp).toBe(493);
    expect(runSurv.combat!.enemies[1].hp).toBe(493);
    expect(runSurv.combat!.discardedThisTurn).toBe(1);
    expect(runSurv.combat!.attacksPlayedThisTurn).toBe(1);
    expect(runSurv.combat!.slyQueue).toEqual([]);
    expect(runSurv.combat!.discardPile.some((c) => c.uid === 'ff_surv')).toBe(true);
    expect(runSurv.combat!.hand.map((c) => c.uid)).toEqual(['ff_keep']);

    // 2. Calculated Gamble discards upgraded Flick-Flack + Reflex -> Reflex draws safely, Flick-Flack hits ALL for 9
    let runCg = startSilentCombat(77404);
    const c0 = runCg.combat!.enemies[0];
    const c1 = { ...c0, uid: 'ff_c1', name: `${c0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    runCg.combat!.enemies = [c0, c1];
    runCg.combat!.drawPile = makeDummyCards('cg_ff_d', 5, 'si_defend');
    runCg.combat!.hand = [
      { uid: 'cg_ff_play', defId: 'si_calculated_gamble', upgrades: 0 },
      { uid: 'ff_cg', defId: 'si_flick_flack', upgrades: 1 },
      { uid: 'rfx_cg', defId: 'si_reflex', upgrades: 0 },
    ];
    runCg.combat!.energy = 0;
    runCg = playCardAction(runCg, 'cg_ff_play', undefined, CONTENT_REGISTRY);
    expect(runCg.combat!.energy).toBe(0);
    expect(runCg.combat!.enemies[0].hp).toBe(491);
    expect(runCg.combat!.enemies[1].hp).toBe(491);
    expect(runCg.combat!.discardedThisTurn).toBe(2);
    expect(runCg.combat!.attacksPlayedThisTurn).toBe(1);
    // 2 cards drawn by Reflex + 2 cards drawn by Calculated Gamble = 4 cards in hand
    expect(runCg.combat!.hand).toHaveLength(4);
    expect(runCg.combat!.discardPile.some((c) => c.uid === 'ff_cg')).toBe(true);
    expect(runCg.combat!.slyQueue).toEqual([]);

    // 3. Random discard via All-Out Attack skips enemy killed by All-Out Attack and hits survivor with Sly Flick-Flack
    let runAoa = startSilentCombat(77405);
    const a0 = runAoa.combat!.enemies[0];
    a0.hp = 8; // Dies to All-Out Attack (10 dmg)
    const a1 = { ...a0, uid: 'ff_a1', name: `${a0.name} B`, hp: 50, maxHp: 50, block: 0, statuses: {} };
    runAoa.combat!.enemies = [a0, a1];
    runAoa.combat!.hand = [
      { uid: 'aoa_ff', defId: 'si_all_out_attack', upgrades: 0 },
      { uid: 'ff_aoa', defId: 'si_flick_flack', upgrades: 0 },
    ];
    runAoa.combat!.energy = 1;
    runAoa = playCardAction(runAoa, 'aoa_ff', undefined, CONTENT_REGISTRY);
    expect(runAoa.combat!.result).toBe('ongoing');
    expect(runAoa.combat!.enemies[0].hp).toBe(0);
    expect(runAoa.combat!.enemies[1].hp).toBe(50 - 10 - 7);
    expect(runAoa.combat!.attacksPlayedThisTurn).toBe(2);
    expect(runAoa.combat!.discardPile.some((c) => c.uid === 'ff_aoa')).toBe(true);

    // 4. Relic discard (Gambling Chip -> source: 'relic') triggers Sly Flick-Flack for 0 Energy hitting ALL enemies
    let runChip = createNewRun('silent', 77406, CONTENT_REGISTRY);
    runChip.hp = 999;
    runChip.maxHp = 999;
    runChip.attributes.might = 0;
    runChip.attributes.endurance = 0;
    runChip.attributes.ward = 0;
    runChip.relics = [{ defId: 'gambling_chip', copies: 1, equipped: true }];
    runChip.deck = [
      { uid: 'chip_ff', defId: 'si_flick_flack', upgrades: 0 },
      ...makeDummyCards('chip_ff_d', 9, 'si_defend'),
    ];
    runChip = moveToNode(runChip, findAdjacentMinionNode(runChip), CONTENT_REGISTRY);
    const ch0 = runChip.combat!.enemies[0];
    ch0.maxHp = 500;
    ch0.hp = 500;
    const ch1 = { ...ch0, uid: 'chip_ff_e1', name: `${ch0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    runChip.combat!.enemies = [ch0, ch1];
    if (!runChip.combat!.hand.some((c) => c.uid === 'chip_ff')) {
      runChip.combat!.hand[0] = { uid: 'chip_ff', defId: 'si_flick_flack', upgrades: 0 };
      runChip.combat!.pendingChoice!.candidates[0] = { uid: 'chip_ff', defId: 'si_flick_flack', upgrades: 0 };
    }
    const energyBeforeChip = runChip.combat!.energy;
    runChip = resolveCombatChoiceAction(runChip, ['chip_ff'], CONTENT_REGISTRY);
    expect(runChip.combat!.energy).toBe(energyBeforeChip);
    expect(runChip.combat!.enemies[0].hp).toBe(493);
    expect(runChip.combat!.enemies[1].hp).toBe(493);
    expect(runChip.combat!.discardedThisTurn).toBe(1);
    expect(runChip.combat!.attacksPlayedThisTurn).toBe(1);
    expect(runChip.combat!.discardPile.some((c) => c.uid === 'chip_ff')).toBe(true);
  });

  it('scales with Strength, Vulnerable, Weak, Vigor, Double Tap, After Image, Shuriken, and live metrics; aborts cleanly on Choker cap or combat end', () => {
    // 1. Live metrics + Strength (+3) + Vigor (+4) + Weak (0.75x) + Vulnerable (1.5x on enemy 0 only)
    // Raw per hit = 7 + 3 + 4 = 14; Weak => floor(14 * 0.75) = 10; Vulnerable on e0 => floor(10 * 1.5) = 15
    let run = startSilentCombat(77407);
    const e0 = run.combat!.enemies[0];
    const e1 = { ...e0, uid: 'ff_syn_e1', name: `${e0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    run.combat!.enemies = [e0, e1];
    run.combat!.playerStatuses.strength = 3;
    run.combat!.playerStatuses.vigor = 4;
    run.combat!.playerStatuses.weak = 1;
    run.combat!.playerStatuses.after_image = 1;
    e0.statuses.vulnerable = 1;
    run.relics = [{ defId: 'shuriken', copies: 1, equipped: true }];

    const ffInst: CardInstance = { uid: 'ff_syn', defId: 'si_flick_flack', upgrades: 0 };
    const metrics = computeLiveCardMetrics(
      run,
      run.combat!,
      ffInst,
      CONTENT_REGISTRY.cards['si_flick_flack'],
      e0,
    );
    expect(metrics.baseDamage).toBe(7);
    expect(metrics.liveDamage).toBe(15);
    expect(metrics.description).toBe('Sleight. Deal 15 damage to ALL enemies.');
    expect(metrics.isLethal).toBe(false);
    e0.hp = 15;
    const lethalMetrics = computeLiveCardMetrics(
      run,
      run.combat!,
      ffInst,
      CONTENT_REGISTRY.cards['si_flick_flack'],
      e0,
    );
    expect(lethalMetrics.isLethal).toBe(true);
    e0.hp = 500;

    // Play 2 attacks first so Sly Flick-Flack is Attack #3 -> triggers Shuriken (+1 Strength) after Sly hit
    run.combat!.attacksPlayedThisTurn = 2;
    run.combat!.hand = [
      { uid: 'cg_syn_ff', defId: 'si_calculated_gamble', upgrades: 0 },
      ffInst,
    ];
    run.combat!.drawPile = makeDummyCards('syn_ff_d', 3, 'si_defend');
    run = playCardAction(run, 'cg_syn_ff', undefined, CONTENT_REGISTRY);
    // After Image triggered twice (Calculated Gamble + Sly Flick-Flack = 2 Block)
    expect(run.combat!.block).toBe(2);
    // e0 took 15, e1 took 10; Vigor consumed; Shuriken proc raised Strength from 3 to 4
    expect(run.combat!.enemies[0].hp).toBe(485);
    expect(run.combat!.enemies[1].hp).toBe(490);
    expect(run.combat!.playerStatuses.vigor).toBeUndefined();
    expect(run.combat!.playerStatuses.strength).toBe(4);
    expect(run.combat!.attacksPlayedThisTurn).toBe(3);

    // 2. Double Tap duplicates Sly-played Flick-Flack (deals 7 + 7 = 14 to ALL enemies)
    let runDt = startSilentCombat(77408);
    const dt0 = runDt.combat!.enemies[0];
    const dt1 = { ...dt0, uid: 'ff_dt_1', name: `${dt0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    runDt.combat!.enemies = [dt0, dt1];
    runDt.combat!.playerStatuses.double_tap = 1;
    runDt.combat!.drawPile = makeDummyCards('dt_ff_d', 3, 'si_defend');
    runDt.combat!.hand = [
      { uid: 'cg_dt', defId: 'si_calculated_gamble', upgrades: 0 },
      { uid: 'ff_dt', defId: 'si_flick_flack', upgrades: 0 },
    ];
    runDt = playCardAction(runDt, 'cg_dt', undefined, CONTENT_REGISTRY);
    expect(runDt.combat!.enemies[0].hp).toBe(486);
    expect(runDt.combat!.enemies[1].hp).toBe(486);
    expect(runDt.combat!.playerStatuses.double_tap).toBeUndefined();

    // 3. Velvet Choker 6/6 aborts queued Sly Flick-Flack safely into discardPile without dealing damage
    let runChoker = startSilentCombat(77409);
    runChoker.relics = [{ defId: 'velvet_choker', copies: 1, equipped: true }];
    runChoker.combat!.cardsPlayedThisTurn = 5;
    runChoker.combat!.drawPile = makeDummyCards('vc_ff_d', 3, 'si_defend');
    runChoker.combat!.hand = [
      { uid: 'vc_ff_cg', defId: 'si_calculated_gamble', upgrades: 0 },
      { uid: 'vc_ff', defId: 'si_flick_flack', upgrades: 0 },
    ];
    runChoker = playCardAction(runChoker, 'vc_ff_cg', undefined, CONTENT_REGISTRY);
    expect(runChoker.combat!.cardsPlayedThisTurn).toBe(6);
    expect(runChoker.combat!.enemies[0].hp).toBe(500);
    expect(runChoker.combat!.slyQueue).toEqual([]);
    expect(runChoker.combat!.discardPile.some((c) => c.uid === 'vc_ff')).toBe(true);

    // 4. Two Sly Flick-Flacks discarded together: first wins combat -> second aborts cleanly without error
    let runWin = startSilentCombat(77410);
    for (const e of runWin.combat!.enemies) {
      e.hp = 7;
    }
    runWin.combat!.drawPile = makeDummyCards('win_ff_d', 3, 'si_defend');
    runWin.combat!.hand = [
      { uid: 'cg_win', defId: 'si_calculated_gamble', upgrades: 0 },
      { uid: 'ff_win_1', defId: 'si_flick_flack', upgrades: 0 },
      { uid: 'ff_win_2', defId: 'si_flick_flack', upgrades: 0 },
    ];
    runWin = playCardAction(runWin, 'cg_win', undefined, CONTENT_REGISTRY);
    expect(runWin.combat!.result).toBe('victory');
    expect(runWin.combat!.enemies.every((e) => e.hp === 0)).toBe(true);
    expect(runWin.combat!.attacksPlayedThisTurn).toBe(1);
    expect(runWin.combat!.slyQueue).toEqual([]);
  });

  it('does NOT trigger Sly on end-of-turn cleanup or Scry', () => {
    // 1. End-of-turn hand discard passes source: 'end_turn' -> no damage, no After Image
    let runEnd = startSilentCombat(77411);
    runEnd.combat!.playerStatuses.after_image = 2;
    runEnd.combat!.hand = [{ uid: 'ff_eot', defId: 'si_flick_flack', upgrades: 1 }];
    runEnd.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    runEnd = beginEnemyTurnAction(runEnd, CONTENT_REGISTRY);
    expect(runEnd.combat!.enemies[0].hp).toBe(500);
    expect(runEnd.combat!.block).toBe(0);
    expect(runEnd.combat!.discardedThisTurn).toBe(0);
    expect(runEnd.combat!.slyQueue).toEqual([]);
    expect(runEnd.combat!.discardPile.some((c) => c.uid === 'ff_eot')).toBe(true);

    // 2. Scry discard from drawPile passes source: 'scry' -> no extra damage from Flick-Flack+
    let runScry = startSilentCombat(77412);
    runScry.combat!.drawPile = [
      { uid: 'ff_scry', defId: 'si_flick_flack', upgrades: 1 },
      { uid: 'ff_scry_keep', defId: 'si_defend', upgrades: 0 },
    ];
    runScry.combat!.hand = [{ uid: 'ctf_ff', defId: 'wa_cut_through_fate', upgrades: 0 }];
    runScry = playCardAction(runScry, 'ctf_ff', runScry.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runScry.combat!.pendingChoice?.kind).toBe('scry');
    const hpAfterCtf = runScry.combat!.enemies[0].hp;
    runScry = resolveCombatChoiceAction(runScry, ['ff_scry'], CONTENT_REGISTRY);
    expect(runScry.combat!.enemies[0].hp).toBe(hpAfterCtf);
    expect(runScry.combat!.discardedThisTurn).toBe(0);
    expect(runScry.combat!.slyQueue).toEqual([]);
    expect(runScry.combat!.discardPile.some((c) => c.uid === 'ff_scry')).toBe(true);
  });
});

describe('si_concentrate (Concentrate)', () => {
  it('defines base and upgraded Concentrate metadata, pool eligibility, and live metrics cleanly', () => {
    const def = CONTENT_REGISTRY.cards['si_concentrate'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Concentrate');
    expect(def.type).toBe('skill');
    expect(def.rarity).toBe('uncommon');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(0);
    expect(def.target).toBe('self');
    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);

    const baseResolved = resolveCard({ uid: 'c_base', defId: 'si_concentrate', upgrades: 0 }, def);
    expect(baseResolved.cost).toBe(0);
    expect(baseResolved.description).toBe('Discard 3 cards. Gain 2 Energy.');
    expect(baseResolved.effects).toEqual([
      { kind: 'choose_discard', count: 3 },
      { kind: 'gain_energy', amount: 2 },
    ]);

    const upgResolved = resolveCard({ uid: 'c_upg', defId: 'si_concentrate', upgrades: 1 }, def);
    expect(upgResolved.cost).toBe(0);
    expect(upgResolved.description).toBe('Discard 2 cards. Gain 2 Energy.');
    expect(upgResolved.effects).toEqual([
      { kind: 'choose_discard', count: 2 },
      { kind: 'gain_energy', amount: 2 },
    ]);

    const run = startSilentCombat(77501);
    const metricsBase = computeLiveCardMetrics(
      run,
      run.combat!,
      { uid: 'c_base', defId: 'si_concentrate', upgrades: 0 },
      def,
      null,
    );
    expect(metricsBase.liveCost).toBe(0);
    expect(metricsBase.description).toBe('Discard 3 cards. Gain 2 Energy.');
  });

  it('base discards 3 chosen cards then grants +2 Energy; upgraded discards 2 chosen cards then grants +2 Energy', () => {
    // 1. Base: 4 other cards in hand -> opens discard_from_hand (min=3, max=3), grants +2 Energy after resolution
    let run = startSilentCombat(77502);
    run.combat!.energy = 0;
    run.combat!.discardedThisTurn = 0;
    run.combat!.hand = [
      { uid: 'conc_base', defId: 'si_concentrate', upgrades: 0 },
      { uid: 'h1', defId: 'si_strike', upgrades: 0 },
      { uid: 'h2', defId: 'si_defend', upgrades: 0 },
      { uid: 'h3', defId: 'si_slice', upgrades: 0 },
      { uid: 'h4', defId: 'si_deflect', upgrades: 0 },
    ];
    run = playCardAction(run, 'conc_base', undefined, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    expect(run.combat!.pendingChoice?.minSelect).toBe(3);
    expect(run.combat!.pendingChoice?.maxSelect).toBe(3);
    expect(run.combat!.pendingChoice?.candidates.map((c) => c.uid)).toEqual(['h1', 'h2', 'h3', 'h4']);
    // Energy is NOT granted until discard choice resolves
    expect(run.combat!.energy).toBe(0);

    run = resolveCombatChoiceAction(run, ['h1', 'h2', 'h4'], CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.energy).toBe(2);
    expect(run.combat!.discardedThisTurn).toBe(3);
    expect(run.combat!.skillsPlayedThisTurn).toBe(1);
    expect(run.combat!.hand.map((c) => c.uid)).toEqual(['h3']);
    expect(run.combat!.discardPile.map((c) => c.uid)).toEqual(
      expect.arrayContaining(['h1', 'h2', 'h4', 'conc_base']),
    );

    // 2. Upgraded: 3 other cards in hand -> opens discard_from_hand (min=2, max=2), grants +2 Energy after resolution
    let runUpg = startSilentCombat(77503);
    runUpg.combat!.energy = 1;
    runUpg.combat!.discardedThisTurn = 0;
    runUpg.combat!.hand = [
      { uid: 'conc_upg', defId: 'si_concentrate', upgrades: 1 },
      { uid: 'u1', defId: 'si_strike', upgrades: 0 },
      { uid: 'u2', defId: 'si_defend', upgrades: 0 },
      { uid: 'u3', defId: 'si_slice', upgrades: 0 },
    ];
    runUpg = playCardAction(runUpg, 'conc_upg', undefined, CONTENT_REGISTRY);
    expect(runUpg.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    expect(runUpg.combat!.pendingChoice?.minSelect).toBe(2);
    expect(runUpg.combat!.pendingChoice?.maxSelect).toBe(2);
    expect(runUpg.combat!.energy).toBe(1);

    runUpg = resolveCombatChoiceAction(runUpg, ['u1', 'u3'], CONTENT_REGISTRY);
    expect(runUpg.combat!.pendingChoice).toBeNull();
    expect(runUpg.combat!.energy).toBe(3);
    expect(runUpg.combat!.discardedThisTurn).toBe(2);
    expect(runUpg.combat!.hand.map((c) => c.uid)).toEqual(['u2']);
    expect(runUpg.combat!.discardPile.map((c) => c.uid)).toEqual(
      expect.arrayContaining(['u1', 'u3', 'conc_upg']),
    );
  });

  it('is playable with fewer than 3 (including 0) other cards in hand, snapshots before onCardDiscarded, and still grants +2 Energy', () => {
    // 1. 0 other cards in hand -> no pendingChoice, still grants +2 Energy
    let runZero = startSilentCombat(77504);
    runZero.combat!.energy = 0;
    runZero.combat!.discardedThisTurn = 0;
    runZero.combat!.hand = [{ uid: 'conc_0', defId: 'si_concentrate', upgrades: 0 }];
    runZero = playCardAction(runZero, 'conc_0', undefined, CONTENT_REGISTRY);
    expect(runZero.combat!.pendingChoice).toBeNull();
    expect(runZero.combat!.energy).toBe(2);
    expect(runZero.combat!.discardedThisTurn).toBe(0);
    expect(runZero.combat!.hand).toHaveLength(0);
    expect(runZero.combat!.discardPile.map((c) => c.uid)).toEqual(['conc_0']);

    // 2. 2 other cards in hand for base (fewer than 3) -> auto-discards both, grants +2 Energy
    let runTwo = startSilentCombat(77505);
    runTwo.combat!.energy = 0;
    runTwo.combat!.discardedThisTurn = 0;
    runTwo.combat!.hand = [
      { uid: 'conc_2', defId: 'si_concentrate', upgrades: 0 },
      { uid: 't1', defId: 'si_strike', upgrades: 0 },
      { uid: 't2', defId: 'si_defend', upgrades: 0 },
    ];
    runTwo = playCardAction(runTwo, 'conc_2', undefined, CONTENT_REGISTRY);
    expect(runTwo.combat!.pendingChoice).toBeNull();
    expect(runTwo.combat!.energy).toBe(2);
    expect(runTwo.combat!.discardedThisTurn).toBe(2);
    expect(runTwo.combat!.hand).toHaveLength(0);
    expect(runTwo.combat!.discardPile.map((c) => c.uid)).toEqual(
      expect.arrayContaining(['t1', 't2', 'conc_2']),
    );

    // 3. 1 other card in hand for upgraded (fewer than 2) -> auto-discards 1, grants +2 Energy
    let runOneUpg = startSilentCombat(77506);
    runOneUpg.combat!.energy = 0;
    runOneUpg.combat!.hand = [
      { uid: 'conc_1u', defId: 'si_concentrate', upgrades: 1 },
      { uid: 'o1', defId: 'si_strike', upgrades: 0 },
    ];
    runOneUpg = playCardAction(runOneUpg, 'conc_1u', undefined, CONTENT_REGISTRY);
    expect(runOneUpg.combat!.pendingChoice).toBeNull();
    expect(runOneUpg.combat!.energy).toBe(2);
    expect(runOneUpg.combat!.discardedThisTurn).toBe(1);
    expect(runOneUpg.combat!.hand).toHaveLength(0);
    expect(runOneUpg.combat!.discardPile.map((c) => c.uid)).toEqual(
      expect.arrayContaining(['o1', 'conc_1u']),
    );

    // 4. Snapshot safety when hand.length <= count and Reflex is discarded:
    // Newly drawn cards by Reflex must stay in hand and NOT be re-discarded!
    let runSnap = startSilentCombat(77507);
    runSnap.combat!.energy = 0;
    runSnap.combat!.discardedThisTurn = 0;
    runSnap.combat!.drawPile = [
      { uid: 'snap_d1', defId: 'si_strike', upgrades: 0 },
      { uid: 'snap_d2', defId: 'si_defend', upgrades: 0 },
      { uid: 'snap_d3', defId: 'si_slice', upgrades: 0 },
    ];
    runSnap.combat!.hand = [
      { uid: 'conc_snap', defId: 'si_concentrate', upgrades: 0 },
      { uid: 'snap_rfx', defId: 'si_reflex', upgrades: 0 },
      { uid: 'snap_tac', defId: 'si_tactician', upgrades: 0 },
    ];
    runSnap = playCardAction(runSnap, 'conc_snap', undefined, CONTENT_REGISTRY);
    expect(runSnap.combat!.pendingChoice).toBeNull();
    // +1 Energy from Tactician + 2 Energy from Concentrate = 3 Energy
    expect(runSnap.combat!.energy).toBe(3);
    expect(runSnap.combat!.discardedThisTurn).toBe(2);
    // Reflex drew 2 cards from top of drawPile (snap_d3, snap_d2) and they remained safely in hand
    expect(runSnap.combat!.hand.map((c) => c.uid)).toEqual(['snap_d3', 'snap_d2']);
    expect(runSnap.combat!.discardPile.map((c) => c.uid)).toEqual(
      expect.arrayContaining(['snap_rfx', 'snap_tac', 'conc_snap']),
    );
  });

  it('triggers Reflex, Tactician, Sly (Untouchable & Flick-Flack), Tough Bandages, Sneaky Strike, and Burst cleanly', () => {
    // 1. Choice discard of Reflex+ (+3 draw), Tactician+ (+2 Energy), and Sly Untouchable (+9 Block)
    // alongside Tough Bandages (+3 Block per discard) and After Image (+1 Block per card play)
    let run = startSilentCombat(77508);
    run.relics = [{ defId: 'tough_bandages', copies: 1, equipped: true }];
    run.combat!.playerStatuses.after_image = 1;
    run.combat!.energy = 0;
    run.combat!.block = 0;
    run.combat!.drawPile = [
      { uid: 'cd1', defId: 'si_strike', upgrades: 0 },
      { uid: 'cd2', defId: 'si_defend', upgrades: 0 },
      { uid: 'cd3', defId: 'si_slice', upgrades: 0 },
    ];
    run.combat!.hand = [
      { uid: 'conc_syn', defId: 'si_concentrate', upgrades: 0 },
      { uid: 'rfx_plus', defId: 'si_reflex', upgrades: 1 },
      { uid: 'tac_plus', defId: 'si_tactician', upgrades: 1 },
      { uid: 'sly_unt', defId: 'si_untouchable', upgrades: 0 },
      { uid: 'keep_sneaky', defId: 'si_sneaky_strike', upgrades: 0 },
    ];
    run = playCardAction(run, 'conc_syn', undefined, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    run = resolveCombatChoiceAction(run, ['rfx_plus', 'tac_plus', 'sly_unt'], CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    // Energy: +2 (Tactician+) + 2 (Concentrate) = 4
    expect(run.combat!.energy).toBe(4);
    // Block: 1 (Concentrate After Image) + 3*3 (Tough Bandages) + 1 (Sly Untouchable After Image) + 9 (Untouchable) = 20
    expect(run.combat!.block).toBe(20);
    expect(run.combat!.discardedThisTurn).toBe(3);
    expect(run.combat!.skillsPlayedThisTurn).toBe(2);
    expect(run.combat!.slyQueue).toEqual([]);
    // Hand has kept Sneaky Strike + 3 cards drawn by Reflex+
    expect(run.combat!.hand.map((c) => c.uid)).toEqual(['keep_sneaky', 'cd3', 'cd2', 'cd1']);
    expect(run.combat!.discardPile.map((c) => c.uid)).toEqual(
      expect.arrayContaining(['rfx_plus', 'tac_plus', 'sly_unt', 'conc_syn']),
    );

    // Sneaky Strike now refunds +2 Energy (4 - 2 + 2 = 4) because Concentrate discarded cards this turn
    run = playCardAction(run, 'keep_sneaky', run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(4);

    // 2. Auto-discard (hand <= count) with Sly Flick-Flack hits ALL enemies cleanly + grants +2 Energy
    let runSlyAtk = startSilentCombat(77509);
    const e0 = runSlyAtk.combat!.enemies[0];
    const e1 = { ...e0, uid: 'conc_e1', name: `${e0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    runSlyAtk.combat!.enemies = [e0, e1];
    runSlyAtk.combat!.energy = 0;
    runSlyAtk.combat!.hand = [
      { uid: 'conc_ff', defId: 'si_concentrate', upgrades: 0 },
      { uid: 'sly_ff', defId: 'si_flick_flack', upgrades: 0 },
      { uid: 'sly_tac', defId: 'si_tactician', upgrades: 0 },
    ];
    runSlyAtk = playCardAction(runSlyAtk, 'conc_ff', undefined, CONTENT_REGISTRY);
    expect(runSlyAtk.combat!.pendingChoice).toBeNull();
    expect(runSlyAtk.combat!.energy).toBe(3); // +1 Tactician + 2 Concentrate
    expect(runSlyAtk.combat!.enemies[0].hp).toBe(493);
    expect(runSlyAtk.combat!.enemies[1].hp).toBe(493);
    expect(runSlyAtk.combat!.attacksPlayedThisTurn).toBe(1);
    expect(runSlyAtk.combat!.slyQueue).toEqual([]);
    expect(runSlyAtk.combat!.discardPile.map((c) => c.uid)).toEqual(
      expect.arrayContaining(['sly_ff', 'sly_tac', 'conc_ff']),
    );

    // 3. Burst + Concentrate duplicates both discard and +2 Energy (+4 Energy total)
    let runBurst = startSilentCombat(77510);
    runBurst.combat!.playerStatuses.burst = 1;
    runBurst.combat!.energy = 0;
    runBurst.combat!.hand = [
      { uid: 'conc_burst', defId: 'si_concentrate', upgrades: 0 },
      { uid: 'b1', defId: 'si_strike', upgrades: 0 },
      { uid: 'b2', defId: 'si_defend', upgrades: 0 },
      { uid: 'b3', defId: 'si_slice', upgrades: 0 },
      { uid: 'b4', defId: 'si_deflect', upgrades: 0 },
    ];
    runBurst = playCardAction(runBurst, 'conc_burst', undefined, CONTENT_REGISTRY);
    expect(runBurst.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    runBurst = resolveCombatChoiceAction(runBurst, ['b1', 'b2', 'b3'], CONTENT_REGISTRY);
    expect(runBurst.combat!.pendingChoice).toBeNull();
    expect(runBurst.combat!.energy).toBe(4);
    expect(runBurst.combat!.discardedThisTurn).toBe(4);
    expect(runBurst.combat!.hand).toHaveLength(0);
    expect(runBurst.combat!.playerStatuses.burst).toBeUndefined();
    expect(runBurst.combat!.discardPile.map((c) => c.uid)).toEqual(
      expect.arrayContaining(['b1', 'b2', 'b3', 'b4', 'conc_burst']),
    );
  });
});

describe('si_distraction (Distraction)', () => {
  it('defines base and upgraded Distraction metadata, pool eligibility, keywords, and live metrics cleanly', () => {
    const def = CONTENT_REGISTRY.cards['si_distraction'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Distraction');
    expect(def.type).toBe('skill');
    expect(def.rarity).toBe('uncommon');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(1);
    expect(def.target).toBe('self');
    expect(def.exhaust).toBe(true);
    expect(def.description).toBe(
      'Add a random Hollow Thief Skill into your hand. It costs 0 this turn. Exhaust.',
    );
    expect(def.effects).toEqual([
      {
        kind: 'add_random_card_to_hand',
        cardType: 'skill',
        archetype: 'shadow',
        zeroCostThisTurn: true,
      },
    ]);
    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);

    const baseCard: CardInstance = { uid: 'dist_base', defId: 'si_distraction', upgrades: 0 };
    expect(canUpgradeCard(baseCard, def)).toBe(true);
    const baseResolved = resolveCard(baseCard, def);
    expect(baseResolved.cost).toBe(1);
    expect(baseResolved.exhaust).toBe(true);
    expect(baseResolved.description).toBe(
      'Add a random Hollow Thief Skill into your hand. It costs 0 this turn. Exhaust.',
    );

    const upgCard: CardInstance = { uid: 'dist_upg', defId: 'si_distraction', upgrades: 1 };
    expect(canUpgradeCard(upgCard, def)).toBe(false);
    const upgResolved = resolveCard(upgCard, def);
    expect(upgResolved.cost).toBe(0);
    expect(upgResolved.exhaust).toBe(true);
    expect(upgResolved.description).toBe(
      'Add a random Hollow Thief Skill into your hand. It costs 0 this turn. Exhaust.',
    );
    expect(upgResolved.effects).toEqual(baseResolved.effects);

    expect(getCardKeywords(def).some((k) => k.title === 'Exhaust')).toBe(true);
    expect(getCardTagHints(baseResolved)).toContain('EXH');
    expect(getCardTagHints(upgResolved)).toContain('EXH');

    const run = startSilentCombat(77601);
    const metricsBase = computeLiveCardMetrics(run, run.combat!, baseCard, def, null);
    const metricsUpg = computeLiveCardMetrics(run, run.combat!, upgCard, def, null);
    expect(metricsBase.liveCost).toBe(1);
    expect(metricsUpg.liveCost).toBe(0);
  });

  it('plays base (1 Energy) and upgraded (0 Energy), exhausts itself, and adds a 0-cost-this-turn Silent Skill', () => {
    let run = startSilentCombat(77602);
    run.combat!.energy = 1;
    const distBase: CardInstance = { uid: 'dist_b1', defId: 'si_distraction', upgrades: 0 };
    run.combat!.hand = [distBase];
    run.combat!.discardPile = [];
    run.combat!.exhaustPile = [];

    run = playCardAction(run, distBase.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.skillsPlayedThisTurn).toBe(1);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toContain(distBase.uid);
    expect(run.combat!.discardPile.map((c) => c.uid)).not.toContain(distBase.uid);
    expect(run.combat!.hand).toHaveLength(1);

    const generated = run.combat!.hand[0];
    const genDef = CONTENT_REGISTRY.cards[generated.defId]!;
    expect(genDef.type).toBe('skill');
    expect(genDef.archetype).toBe('shadow');
    expect(generated.upgrades).toBe(0);
    expect(generated.turnCostOverride).toBe(0);
    expect(getEffectiveCardCost(run.combat!, generated, genDef, run)).toBe(0);
    expect(
      computeLiveCardMetrics(run, run.combat!, generated, genDef, run.combat!.enemies[0]).liveCost,
    ).toBe(0);
    if (!genDef.unplayable) {
      expect(isCardPlayableInCombat(run.combat!, generated, CONTENT_REGISTRY, run)).toBe(true);
    }

    // Upgraded Distraction+ costs 0 Energy and is playable at 0 Energy
    const distPlus: CardInstance = { uid: 'dist_u1', defId: 'si_distraction', upgrades: 1 };
    run.combat!.hand = [distPlus];
    run.combat!.energy = 0;
    expect(isCardPlayableInCombat(run.combat!, distPlus, CONTENT_REGISTRY, run)).toBe(true);

    run = playCardAction(run, distPlus.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toContain(distPlus.uid);
    expect(run.combat!.hand).toHaveLength(1);
    expect(run.combat!.hand[0].turnCostOverride).toBe(0);
  });

  it('strictly filters eligible Silent Skills (excludes si_distraction, starter, special, excludeFromRewards, and other archetypes)', () => {
    for (let s = 0; s < 50; s++) {
      let run = startSilentCombat(77650 + s);
      run.combat!.energy = 3;
      const dist: CardInstance = { uid: `dist_pool_${s}`, defId: 'si_distraction', upgrades: 0 };
      run.combat!.hand = [dist];

      run = playCardAction(run, dist.uid, undefined, CONTENT_REGISTRY);
      const added = run.combat!.hand[0];
      const def = CONTENT_REGISTRY.cards[added.defId]!;
      expect(def.type).toBe('skill');
      expect(def.archetype).toBe('shadow');
      expect(def.rarity).not.toBe('starter');
      expect(def.rarity).not.toBe('special');
      expect(def.excludeFromRewards).toBeFalsy();
      expect(def.id).not.toBe('si_distraction');
    }

    // Isolated registry: only si_crippling_cloud is eligible when all others are si_distraction / starter / special / excludeFromRewards / Attack / Power / non-shadow
    const isolatedRegistry: ContentRegistry = {
      ...CONTENT_REGISTRY,
      cards: {
        si_distraction: CONTENT_REGISTRY.cards['si_distraction'],
        si_defend: CONTENT_REGISTRY.cards['si_defend'],
        si_survivor: CONTENT_REGISTRY.cards['si_survivor'],
        si_strike: CONTENT_REGISTRY.cards['si_strike'],
        si_accuracy: CONTENT_REGISTRY.cards['si_accuracy'],
        shadow_step: CONTENT_REGISTRY.cards['shadow_step'], // excludeFromRewards: true
        ic_shrug_it_off: CONTENT_REGISTRY.cards['ic_shrug_it_off'], // wrong archetype
        si_special_skill: {
          ...CONTENT_REGISTRY.cards['si_deflect'],
          id: 'si_special_skill',
          rarity: 'special',
        },
        si_excluded_skill: {
          ...CONTENT_REGISTRY.cards['si_backflip'],
          id: 'si_excluded_skill',
          excludeFromRewards: true,
        },
        si_crippling_cloud: CONTENT_REGISTRY.cards['si_crippling_cloud'],
      },
    };

    let isoRun = startSilentCombat(77604);
    isoRun.combat!.energy = 1;
    isoRun.combat!.hand = [{ uid: 'dist_iso', defId: 'si_distraction', upgrades: 0 }];

    isoRun = playCardAction(isoRun, 'dist_iso', undefined, isolatedRegistry);
    expect(isoRun.combat!.hand).toHaveLength(1);
    const cloud = isoRun.combat!.hand[0];
    expect(cloud.defId).toBe('si_crippling_cloud');
    expect(cloud.turnCostOverride).toBe(0);
    expect(getEffectiveCardCost(isoRun.combat!, cloud, isolatedRegistry.cards['si_crippling_cloud'], isoRun)).toBe(0);

    // Playing the generated 2-cost Crippling Cloud costs 0 Energy this turn
    isoRun = playCardAction(isoRun, cloud.uid, undefined, isolatedRegistry);
    expect(isoRun.combat!.energy).toBe(0);
    expect(isoRun.combat!.enemies[0].statuses.poison).toBe(4);
    expect(isoRun.combat!.enemies[0].statuses.weak).toBe(2);

    // Unplayable Skills with turnCostOverride = 0 stay unplayable
    const unplayableSkill: CardDef = {
      ...CONTENT_REGISTRY.cards['si_deflect'],
      id: 'test_unplayable_skill',
      unplayable: true,
    };
    const unplayableRegistry: ContentRegistry = {
      ...CONTENT_REGISTRY,
      cards: {
        si_distraction: CONTENT_REGISTRY.cards['si_distraction'],
        test_unplayable_skill: unplayableSkill,
      },
    };
    let unpRun = startSilentCombat(77605);
    unpRun.combat!.energy = 3;
    unpRun.combat!.hand = [{ uid: 'dist_unp', defId: 'si_distraction', upgrades: 0 }];
    unpRun = playCardAction(unpRun, 'dist_unp', undefined, unplayableRegistry);
    const genUnp = unpRun.combat!.hand[0];
    expect(genUnp.defId).toBe('test_unplayable_skill');
    expect(genUnp.turnCostOverride).toBe(0);
    expect(isCardPlayableInCombat(unpRun.combat!, genUnp, unplayableRegistry, unpRun)).toBe(false);
  });

  it('ignores no_draw, respects MAX_HAND = 10 (Burst overflow goes to discardPile with turnCostOverride = 0), and clears turnCostOverride at end of turn', () => {
    // 1. no_draw + Burst + MAX_HAND = 10 overflow
    let run = startSilentCombat(77606);
    run.combat!.energy = 3;
    run.combat!.playerStatuses.no_draw = 1;
    run.combat!.playerStatuses.burst = 1;
    run.combat!.playerStatuses.after_image = 1;
    run.combat!.block = 0;

    // 10 cards in hand: playing Distraction leaves 9, Burst copy 1 fills slot 10, copy 2 overflows to discardPile
    const dist: CardInstance = { uid: 'dist_burst', defId: 'si_distraction', upgrades: 0 };
    const fillers = makeDummyCards('dist_fill', 9, 'si_defend');
    run.combat!.hand = [dist, ...fillers];
    run.combat!.discardPile = [];
    run.combat!.exhaustPile = [];

    run = playCardAction(run, dist.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.hand).toHaveLength(10);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toContain(dist.uid);
    expect(run.combat!.discardPile).toHaveLength(1);
    expect(run.combat!.block).toBe(2); // After Image triggered twice (base + Burst duplicate play)

    const inHandAdded = run.combat!.hand.find((c) => !c.uid.startsWith('dist_fill'))!;
    const overflowAdded = run.combat!.discardPile[0];
    expect(inHandAdded).toBeDefined();
    expect(inHandAdded.turnCostOverride).toBe(0);
    expect(overflowAdded.turnCostOverride).toBe(0);
    expect(CONTENT_REGISTRY.cards[overflowAdded.defId]?.type).toBe('skill');
    expect(CONTENT_REGISTRY.cards[overflowAdded.defId]?.archetype).toBe('shadow');

    // 2. turnCostOverride = 0 overrides Snecko combatCostOverride during the turn, then clears on endTurnAction
    let runTurn = startSilentCombat(77607);
    runTurn.combat!.energy = 3;
    runTurn.combat!.playerStatuses.retain_hand = 1;
    const retainedFlask: CardInstance = {
      uid: 'dist_ret_flask',
      defId: 'si_bouncing_flask',
      upgrades: 0,
      turnCostOverride: 0,
      combatCostOverride: 3,
    };
    const discardCloud: CardInstance = {
      uid: 'dist_disc_cloud',
      defId: 'si_crippling_cloud',
      upgrades: 0,
      turnCostOverride: 0,
    };
    const drawSweep: CardInstance = {
      uid: 'dist_draw_sweep',
      defId: 'si_leg_sweep',
      upgrades: 0,
      turnCostOverride: 0,
    };
    runTurn.combat!.hand = [retainedFlask];
    runTurn.combat!.discardPile = [discardCloud];
    runTurn.combat!.drawPile = [drawSweep];

    expect(
      getEffectiveCardCost(
        runTurn.combat!,
        retainedFlask,
        CONTENT_REGISTRY.cards['si_bouncing_flask'],
        runTurn,
      ),
    ).toBe(0);

    runTurn = endTurnAction(runTurn, CONTENT_REGISTRY);
    const nextCombat = runTurn.combat!;
    const allCards = [...nextCombat.hand, ...nextCombat.drawPile, ...nextCombat.discardPile];

    const foundFlask = allCards.find((c) => c.uid === retainedFlask.uid)!;
    expect(foundFlask.turnCostOverride).toBeUndefined();
    expect(
      getEffectiveCardCost(
        nextCombat,
        foundFlask,
        CONTENT_REGISTRY.cards['si_bouncing_flask'],
        runTurn,
      ),
    ).toBe(3); // Snecko combatCostOverride restored once turnCostOverride clears

    const foundSweep = allCards.find((c) => c.uid === drawSweep.uid)!;
    expect(foundSweep.turnCostOverride).toBeUndefined();
    expect(
      getEffectiveCardCost(
        nextCombat,
        foundSweep,
        CONTENT_REGISTRY.cards['si_leg_sweep'],
        runTurn,
      ),
    ).toBe(2);

    const foundCloud = allCards.find((c) => c.uid === discardCloud.uid)!;
    expect(foundCloud.turnCostOverride).toBeUndefined();
  });
});

describe('si_expertise (Expertise)', () => {
  it('defines base and upgraded Expertise metadata, pool eligibility, and live metrics cleanly', () => {
    const def = CONTENT_REGISTRY.cards['si_expertise'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Expertise');
    expect(def.type).toBe('skill');
    expect(def.rarity).toBe('uncommon');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(1);
    expect(def.target).toBe('self');
    expect(def.exhaust).toBeFalsy();
    expect(def.description).toBe('Draw cards until you have 6 in your hand.');
    expect(def.effects).toEqual([{ kind: 'draw_until_hand_size', targetSize: 6 }]);
    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);

    const baseCard: CardInstance = { uid: 'exp_base', defId: 'si_expertise', upgrades: 0 };
    expect(canUpgradeCard(baseCard, def)).toBe(true);
    const baseResolved = resolveCard(baseCard, def);
    expect(baseResolved.cost).toBe(1);
    expect(baseResolved.exhaust).toBe(false);
    expect(baseResolved.description).toBe('Draw cards until you have 6 in your hand.');
    expect(baseResolved.effects).toEqual([{ kind: 'draw_until_hand_size', targetSize: 6 }]);

    const upgCard: CardInstance = { uid: 'exp_upg', defId: 'si_expertise', upgrades: 1 };
    expect(canUpgradeCard(upgCard, def)).toBe(false);
    const upgResolved = resolveCard(upgCard, def);
    expect(upgResolved.cost).toBe(1);
    expect(upgResolved.exhaust).toBe(false);
    expect(upgResolved.description).toBe('Draw cards until you have 7 in your hand.');
    expect(upgResolved.effects).toEqual([{ kind: 'draw_until_hand_size', targetSize: 7 }]);

    const run = startSilentCombat(77701);
    expect(computeLiveCardMetrics(run, run.combat!, baseCard, def, null).liveCost).toBe(1);
    expect(computeLiveCardMetrics(run, run.combat!, upgCard, def, null).liveCost).toBe(1);
  });

  it('removes Expertise from hand first, then draws up to 6 (base) or 7 (upgraded)', () => {
    // Base from empty remaining hand (1 card in hand -> 0 after removing Expertise -> draws 6)
    let run = startSilentCombat(77702);
    run.combat!.energy = 3;
    const expOnly: CardInstance = { uid: 'exp_only', defId: 'si_expertise', upgrades: 0 };
    run.combat!.hand = [expOnly];
    run.combat!.drawPile = makeDummyCards('exp_dp1', 8, 'si_defend');
    run.combat!.discardPile = [];

    run = playCardAction(run, expOnly.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(2);
    expect(run.combat!.skillsPlayedThisTurn).toBe(1);
    expect(run.combat!.hand).toHaveLength(6);
    expect(run.combat!.drawPile).toHaveLength(2);
    expect(run.combat!.discardPile.map((c) => c.uid)).toEqual([expOnly.uid]);

    // Base with 3 other cards in hand (4 total -> 3 after removing Expertise -> draws 3)
    let runPartial = startSilentCombat(77703);
    runPartial.combat!.energy = 2;
    const expBase: CardInstance = { uid: 'exp_b3', defId: 'si_expertise', upgrades: 0 };
    runPartial.combat!.hand = [expBase, ...makeDummyCards('exp_h3', 3, 'si_strike')];
    runPartial.combat!.drawPile = makeDummyCards('exp_dp2', 6, 'si_defend');
    runPartial.combat!.discardPile = [];

    runPartial = playCardAction(runPartial, expBase.uid, undefined, CONTENT_REGISTRY);
    expect(runPartial.combat!.energy).toBe(1);
    expect(runPartial.combat!.hand).toHaveLength(6);
    expect(runPartial.combat!.drawPile).toHaveLength(3);
    expect(runPartial.combat!.discardPile.map((c) => c.uid)).toEqual([expBase.uid]);

    // Boundary: 6 cards in hand including Expertise (5 remaining after removal) -> draws 1 to reach 6
    let runBoundary = startSilentCombat(77704);
    runBoundary.combat!.energy = 2;
    const expBound: CardInstance = { uid: 'exp_bnd', defId: 'si_expertise', upgrades: 0 };
    runBoundary.combat!.hand = [expBound, ...makeDummyCards('exp_hb', 5, 'si_strike')];
    runBoundary.combat!.drawPile = makeDummyCards('exp_dpb', 4, 'si_defend');
    runBoundary.combat!.discardPile = [];

    runBoundary = playCardAction(runBoundary, expBound.uid, undefined, CONTENT_REGISTRY);
    expect(runBoundary.combat!.hand).toHaveLength(6);
    expect(runBoundary.combat!.drawPile).toHaveLength(3);

    // Upgraded Expertise+ with 3 other cards -> draws 4 to reach 7; from 0 remaining -> draws 7
    let runUpg = startSilentCombat(77705);
    runUpg.combat!.energy = 2;
    const expUpg: CardInstance = { uid: 'exp_u3', defId: 'si_expertise', upgrades: 1 };
    runUpg.combat!.hand = [expUpg, ...makeDummyCards('exp_hu', 3, 'si_strike')];
    runUpg.combat!.drawPile = makeDummyCards('exp_dpu', 10, 'si_defend');
    runUpg.combat!.discardPile = [];

    runUpg = playCardAction(runUpg, expUpg.uid, undefined, CONTENT_REGISTRY);
    expect(runUpg.combat!.energy).toBe(1);
    expect(runUpg.combat!.hand).toHaveLength(7);
    expect(runUpg.combat!.drawPile).toHaveLength(6);

    let runUpgEmpty = startSilentCombat(77706);
    runUpgEmpty.combat!.energy = 2;
    const expUpgOnly: CardInstance = { uid: 'exp_u0', defId: 'si_expertise', upgrades: 1 };
    runUpgEmpty.combat!.hand = [expUpgOnly];
    runUpgEmpty.combat!.drawPile = makeDummyCards('exp_dpu0', 9, 'si_defend');
    runUpgEmpty.combat!.discardPile = [];

    runUpgEmpty = playCardAction(runUpgEmpty, expUpgOnly.uid, undefined, CONTENT_REGISTRY);
    expect(runUpgEmpty.combat!.hand).toHaveLength(7);
    expect(runUpgEmpty.combat!.drawPile).toHaveLength(2);
  });

  it('draws 0 cards without reshuffling when already at or above targetSize after removing Expertise', () => {
    // Base: 6 other cards + Expertise (7 in hand -> 6 remaining -> needed = 0)
    let runAt = startSilentCombat(77707);
    runAt.combat!.energy = 2;
    const expAt: CardInstance = { uid: 'exp_at6', defId: 'si_expertise', upgrades: 0 };
    runAt.combat!.hand = [expAt, ...makeDummyCards('exp_hat6', 6, 'si_strike')];
    runAt.combat!.drawPile = [];
    runAt.combat!.discardPile = makeDummyCards('exp_disc_keep', 3, 'si_defend');

    runAt = playCardAction(runAt, expAt.uid, undefined, CONTENT_REGISTRY);
    expect(runAt.combat!.energy).toBe(1);
    expect(runAt.combat!.hand).toHaveLength(6);
    expect(runAt.combat!.drawPile).toHaveLength(0); // Must not trigger discard reshuffle
    expect(runAt.combat!.discardPile).toHaveLength(4);
    expect(runAt.combat!.discardPile.map((c) => c.uid)).toContain(expAt.uid);

    // Base: 8 other cards + Expertise (9 in hand -> 8 remaining -> needed = 0)
    let runAbove = startSilentCombat(77708);
    runAbove.combat!.energy = 2;
    const expAbove: CardInstance = { uid: 'exp_above', defId: 'si_expertise', upgrades: 0 };
    runAbove.combat!.hand = [expAbove, ...makeDummyCards('exp_hab', 8, 'si_strike')];
    runAbove.combat!.drawPile = makeDummyCards('exp_dpab', 5, 'si_defend');
    runAbove.combat!.discardPile = [];

    runAbove = playCardAction(runAbove, expAbove.uid, undefined, CONTENT_REGISTRY);
    expect(runAbove.combat!.hand).toHaveLength(8);
    expect(runAbove.combat!.drawPile).toHaveLength(5);

    // Upgraded: 7 other cards + Expertise+ (8 in hand -> 7 remaining -> needed = 0)
    let runUpgAt = startSilentCombat(77709);
    runUpgAt.combat!.energy = 2;
    const expUpgAt: CardInstance = { uid: 'exp_uat7', defId: 'si_expertise', upgrades: 1 };
    runUpgAt.combat!.hand = [expUpgAt, ...makeDummyCards('exp_huat7', 7, 'si_strike')];
    runUpgAt.combat!.drawPile = makeDummyCards('exp_dpuat7', 4, 'si_defend');
    runUpgAt.combat!.discardPile = [];

    runUpgAt = playCardAction(runUpgAt, expUpgAt.uid, undefined, CONTENT_REGISTRY);
    expect(runUpgAt.combat!.hand).toHaveLength(7);
    expect(runUpgAt.combat!.drawPile).toHaveLength(4);
  });

  it('respects no_draw, reshuffles discardPile cleanly without drawing itself, and respects MAX_HAND = 10 & Burst', () => {
    // 1. no_draw blocks all drawing from Expertise
    let runNoDraw = startSilentCombat(77710);
    runNoDraw.combat!.energy = 2;
    runNoDraw.combat!.playerStatuses.no_draw = 1;
    const expNoDraw: CardInstance = { uid: 'exp_nd', defId: 'si_expertise', upgrades: 1 };
    runNoDraw.combat!.hand = [expNoDraw, ...makeDummyCards('exp_hnd', 2, 'si_strike')];
    runNoDraw.combat!.drawPile = makeDummyCards('exp_dpnd', 6, 'si_defend');
    runNoDraw.combat!.discardPile = [];

    runNoDraw = playCardAction(runNoDraw, expNoDraw.uid, undefined, CONTENT_REGISTRY);
    expect(runNoDraw.combat!.energy).toBe(1);
    expect(runNoDraw.combat!.hand).toHaveLength(2);
    expect(runNoDraw.combat!.drawPile).toHaveLength(6);
    expect(runNoDraw.combat!.discardPile.map((c) => c.uid)).toEqual([expNoDraw.uid]);

    // 2. Reshuffles discardPile when drawPile runs short and stops cleanly when both piles empty (never draws itself)
    let runReshuffle = startSilentCombat(77711);
    runReshuffle.combat!.energy = 2;
    const expResh: CardInstance = { uid: 'exp_resh', defId: 'si_expertise', upgrades: 0 };
    runReshuffle.combat!.hand = [expResh];
    runReshuffle.combat!.drawPile = makeDummyCards('exp_dprs', 2, 'si_strike');
    runReshuffle.combat!.discardPile = makeDummyCards('exp_dcrs', 2, 'si_defend');

    runReshuffle = playCardAction(runReshuffle, expResh.uid, undefined, CONTENT_REGISTRY);
    expect(runReshuffle.combat!.hand).toHaveLength(4);
    expect(runReshuffle.combat!.hand.map((c) => c.uid)).not.toContain(expResh.uid);
    expect(runReshuffle.combat!.drawPile).toHaveLength(0);
    expect(runReshuffle.combat!.discardPile.map((c) => c.uid)).toEqual([expResh.uid]);

    // 3. Respects MAX_HAND = 10 when Endless Agony duplicates during Expertise draw
    let runCap = startSilentCombat(77712);
    runCap.combat!.energy = 2;
    const expCap: CardInstance = { uid: 'exp_cap', defId: 'si_expertise', upgrades: 1 };
    runCap.combat!.hand = [expCap, ...makeDummyCards('exp_hcap', 1, 'si_strike')]; // 1 remaining -> needed = 6
    runCap.combat!.drawPile = makeDummyCards('exp_agony', 8, 'si_endless_agony');
    runCap.combat!.discardPile = [];

    runCap = playCardAction(runCap, expCap.uid, undefined, CONTENT_REGISTRY);
    expect(runCap.combat!.hand).toHaveLength(10); // Capped at MAX_HAND = 10

    // 4. Burst interaction: 1st copy draws to 6; 2nd copy sees hand.length === 6 and draws 0, After Image triggers twice
    let runBurst = startSilentCombat(77713);
    runBurst.combat!.energy = 2;
    runBurst.combat!.block = 0;
    runBurst.combat!.playerStatuses.burst = 1;
    runBurst.combat!.playerStatuses.after_image = 1;
    const expBurst: CardInstance = { uid: 'exp_burst', defId: 'si_expertise', upgrades: 0 };
    runBurst.combat!.hand = [expBurst, ...makeDummyCards('exp_hbr', 2, 'si_strike')];
    runBurst.combat!.drawPile = makeDummyCards('exp_dpbr', 8, 'si_defend');
    runBurst.combat!.discardPile = [];

    runBurst = playCardAction(runBurst, expBurst.uid, undefined, CONTENT_REGISTRY);
    expect(runBurst.combat!.energy).toBe(1);
    expect(runBurst.combat!.hand).toHaveLength(6);
    expect(runBurst.combat!.drawPile).toHaveLength(4); // 4 drawn on 1st play, 0 on Burst 2nd play
    expect(runBurst.combat!.block).toBe(2); // After Image procced twice
    expect(runBurst.combat!.playerStatuses.burst ?? 0).toBe(0);
  });
});

describe('si_flechettes (Flechettes)', () => {
  it('defines canonical base/upgraded metadata, pool membership, and live metrics with isLethal', () => {
    const def = CONTENT_REGISTRY.cards['si_flechettes'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Flechettes');
    expect(def.type).toBe('attack');
    expect(def.rarity).toBe('uncommon');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(1);
    expect(def.target).toBe('single_enemy');
    expect(def.vfxStyle).toBe('pierce');
    expect(def.exhaust).toBeFalsy();
    expect(def.description).toBe('Deal 4 damage for each Skill in your hand.');
    expect(def.effects).toEqual([{ kind: 'damage_per_skill_in_hand', amount: 4 }]);
    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);

    const baseCard: CardInstance = { uid: 'fl_base', defId: 'si_flechettes', upgrades: 0 };
    expect(canUpgradeCard(baseCard, def)).toBe(true);
    const baseResolved = resolveCard(baseCard, def);
    expect(baseResolved.cost).toBe(1);
    expect(baseResolved.description).toBe('Deal 4 damage for each Skill in your hand.');
    expect(baseResolved.effects).toEqual([{ kind: 'damage_per_skill_in_hand', amount: 4 }]);

    const upgCard: CardInstance = { uid: 'fl_upg', defId: 'si_flechettes', upgrades: 1 };
    expect(canUpgradeCard(upgCard, def)).toBe(false);
    const upgResolved = resolveCard(upgCard, def);
    expect(upgResolved.cost).toBe(1);
    expect(upgResolved.description).toBe('Deal 6 damage for each Skill in your hand.');
    expect(upgResolved.effects).toEqual([{ kind: 'damage_per_skill_in_hand', amount: 6 }]);

    // Live metrics: counts only Skills in hand, formats desc, and computes isLethal via pushProjectedHits
    const run = startSilentCombat(77801);
    const enemy = run.combat!.enemies[0];
    run.combat!.hand = [
      baseCard,
      { uid: 'fl_sk1', defId: 'si_defend', upgrades: 0 },
      { uid: 'fl_sk2', defId: 'si_backflip', upgrades: 0 },
      { uid: 'fl_atk', defId: 'si_strike', upgrades: 0 },
      { uid: 'fl_pow', defId: 'si_accuracy', upgrades: 0 },
      { uid: 'fl_sts', defId: 'dazed', upgrades: 0 },
    ];

    // 5-arg call (without explicit registry) and 6-arg call both match
    const mBase = computeLiveCardMetrics(run, run.combat!, baseCard, def, enemy);
    expect(mBase.baseDamage).toBe(4);
    expect(mBase.liveDamage).toBe(4);
    expect(mBase.liveCost).toBe(1);
    expect(mBase.description).toBe('Deal 4 damage for each Skill in your hand. (4×2)');
    expect(mBase.isLethal).toBe(false);

    const mWithReg = computeLiveCardMetrics(run, run.combat!, baseCard, def, enemy, CONTENT_REGISTRY);
    expect(mWithReg).toEqual(mBase);

    // Strength +2 and Vulnerable -> floor((4 + 2) * 1.5) = 9 per hit, 2 hits = 18 total
    run.combat!.playerStatuses.strength = 2;
    enemy.statuses.vulnerable = 1;
    enemy.hp = 18;
    enemy.block = 0;
    const mLethal = computeLiveCardMetrics(run, run.combat!, baseCard, def, enemy);
    expect(mLethal.baseDamage).toBe(4);
    expect(mLethal.liveDamage).toBe(9);
    expect(mLethal.description).toBe('Deal 9 damage for each Skill in your hand. (9×2)');
    expect(mLethal.isLethal).toBe(true);

    // Enemy Block prevents lethal (18 HP + 1 Block > 18 total)
    enemy.block = 1;
    expect(computeLiveCardMetrics(run, run.combat!, baseCard, def, enemy).isLethal).toBe(false);

    // Upgraded card with 0 Skills -> 0 hits -> not lethal even at 1 HP
    run.combat!.playerStatuses = {};
    enemy.statuses = {};
    enemy.block = 0;
    enemy.hp = 1;
    run.combat!.hand = [upgCard, { uid: 'fl_only_atk', defId: 'si_strike', upgrades: 0 }];
    const mZero = computeLiveCardMetrics(run, run.combat!, upgCard, def, enemy);
    expect(mZero.baseDamage).toBe(6);
    expect(mZero.liveDamage).toBe(6);
    expect(mZero.description).toBe('Deal 6 damage for each Skill in your hand. (6×0)');
    expect(mZero.isLethal).toBe(false);
  });

  it('hits once per Skill in hand for base (4) and upgraded (6), ignoring non-Skills and untargeted enemies', () => {
    // 1. 0 Skills in hand -> 0 hits, 0 damage, still consumes Energy and increments attacksPlayedThisTurn
    let runZero = startSilentCombat(77802);
    runZero.combat!.energy = 3;
    const flZero: CardInstance = { uid: 'fl_z', defId: 'si_flechettes', upgrades: 0 };
    runZero.combat!.hand = [
      flZero,
      { uid: 'z_atk', defId: 'si_strike', upgrades: 0 },
      { uid: 'z_pow', defId: 'si_footwork', upgrades: 0 },
      { uid: 'z_curse', defId: 'pain', upgrades: 0 },
      { uid: 'z_status', defId: 'dazed', upgrades: 0 },
    ];
    const eZero = runZero.combat!.enemies[0];
    const hpZeroBefore = eZero.hp;
    runZero = playCardAction(runZero, flZero.uid, eZero.uid, CONTENT_REGISTRY);
    expect(runZero.combat!.energy).toBe(2);
    expect(runZero.combat!.attacksPlayedThisTurn).toBe(1);
    expect(runZero.combat!.enemies[0].hp).toBe(hpZeroBefore);
    expect(runZero.combat!.discardPile.some((c) => c.uid === flZero.uid)).toBe(true);

    // 2. Base Flechettes with 3 Skills (including upgraded Skill + duplicate Skill) + 2 non-Skills -> 3 * 4 = 12 dmg to target only
    let runBase = startSilentCombat(77803);
    const e0 = runBase.combat!.enemies[0];
    const e1 = { ...e0, uid: 'fl_enemy_2', name: `${e0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    runBase.combat!.enemies = [e0, e1];
    runBase.combat!.energy = 3;
    const flBase: CardInstance = { uid: 'fl_b', defId: 'si_flechettes', upgrades: 0 };
    runBase.combat!.hand = [
      flBase,
      { uid: 'b_sk1', defId: 'si_defend', upgrades: 0 },
      { uid: 'b_sk2', defId: 'si_defend', upgrades: 1 },
      { uid: 'b_sk3', defId: 'si_blade_dance', upgrades: 0 },
      { uid: 'b_atk', defId: 'si_neutralize', upgrades: 0 },
      { uid: 'b_pow', defId: 'si_noxious_fumes', upgrades: 0 },
    ];
    runBase = playCardAction(runBase, flBase.uid, e0.uid, CONTENT_REGISTRY);
    expect(runBase.combat!.energy).toBe(2);
    expect(runBase.combat!.enemies[0].hp).toBe(488);
    expect(runBase.combat!.enemies[1].hp).toBe(500);
    expect(runBase.combat!.hand).toHaveLength(5);

    // 3. Upgraded Flechettes+ with 4 Skills -> 4 * 6 = 24 dmg
    let runUpg = startSilentCombat(77804);
    runUpg.combat!.energy = 2;
    const flUpg: CardInstance = { uid: 'fl_u', defId: 'si_flechettes', upgrades: 1 };
    runUpg.combat!.hand = [
      flUpg,
      { uid: 'u_sk1', defId: 'si_defend', upgrades: 0 },
      { uid: 'u_sk2', defId: 'si_survivor', upgrades: 0 },
      { uid: 'u_sk3', defId: 'si_acrobatics', upgrades: 0 },
      { uid: 'u_sk4', defId: 'si_prepared', upgrades: 0 },
      { uid: 'u_atk', defId: 'si_slice', upgrades: 0 },
    ];
    runUpg = playCardAction(runUpg, flUpg.uid, runUpg.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runUpg.combat!.energy).toBe(1);
    expect(runUpg.combat!.enemies[0].hp).toBe(476);
  });

  it('applies Strength, Weak, Vulnerable, Vigor, Double Damage, Block, Talk to the Hand, and Double Tap per hit', () => {
    // 1. Strength (+3), Weak (0.75x), Vulnerable (1.5x) per hit:
    //    base 4 + 3 Str = 7 -> floor(7 * 0.75) = 5 -> floor(5 * 1.5) = 7 per hit; 3 Skills = 21 dmg
    let runMod = startSilentCombat(77805);
    const target = runMod.combat!.enemies[0];
    runMod.combat!.playerStatuses.strength = 3;
    runMod.combat!.playerStatuses.weak = 1;
    target.statuses.vulnerable = 1;
    target.block = 5;
    const flMod: CardInstance = { uid: 'fl_m', defId: 'si_flechettes', upgrades: 0 };
    runMod.combat!.hand = [
      flMod,
      ...makeDummyCards('m_sk', 3, 'si_defend'),
      { uid: 'm_atk', defId: 'si_strike', upgrades: 0 },
    ];
    runMod = playCardAction(runMod, flMod.uid, target.uid, CONTENT_REGISTRY);
    // 21 total damage - 5 enemy block = 16 HP lost
    expect(runMod.combat!.enemies[0].block).toBe(0);
    expect(runMod.combat!.enemies[0].hp).toBe(484);

    // 2. Vigor (+5) + Talk to the Hand (+2) + Double Tap:
    //    Each hit gets Vigor (+5 -> 9 dmg) and triggers Talk to the Hand (+2 Block).
    //    First play: 2 hits = 18 dmg, +4 Block, then Vigor consumed in post-hooks.
    //    Double Tap 2nd play: 2 hits = 8 dmg, +4 Block. Total = 26 dmg, 8 Block.
    let runSyn = startSilentCombat(77806);
    const synTarget = runSyn.combat!.enemies[0];
    runSyn.combat!.playerStatuses.vigor = 5;
    runSyn.combat!.playerStatuses.double_tap = 1;
    synTarget.statuses.talk_to_the_hand = 2;
    const flSyn: CardInstance = { uid: 'fl_syn', defId: 'si_flechettes', upgrades: 0 };
    runSyn.combat!.hand = [flSyn, ...makeDummyCards('syn_sk', 2, 'si_defend')];
    runSyn = playCardAction(runSyn, flSyn.uid, synTarget.uid, CONTENT_REGISTRY);
    expect(runSyn.combat!.enemies[0].hp).toBe(474);
    expect(runSyn.combat!.block).toBe(8);
    expect(runSyn.combat!.playerStatuses.vigor).toBeUndefined();
    expect(runSyn.combat!.playerStatuses.double_tap).toBeUndefined();
  });

  it('breaks early on enemy.hp <= 0 or state.hp <= 0 for Thorns and Corpse Explosion', () => {
    // 1. Thorns + Corpse Explosion early break on enemy.hp <= 0 (with 2nd living enemy keeping combat ongoing):
    //    Enemy 0 has 7 HP, 3 Thorns, and Corpse Explosion (maxHp: 30).
    //    Enemy 1 has 50 HP. Flechettes has 5 Skills in hand (4 dmg/hit).
    //    Hit 1: Enemy 0 HP 7 -> 3, player takes 3 Thorns.
    //    Hit 2: Enemy 0 HP 3 -> 0 (dies -> Corpse Explosion deals 30 to Enemy 1 -> HP 50 -> 20), player takes 3 Thorns.
    //    Loop breaks immediately — hits 3, 4, 5 MUST NOT fire! Player took only 6 Thorns total, not 15.
    let runCe = startSilentCombat(77807);
    const e0 = runCe.combat!.enemies[0];
    e0.hp = 7;
    e0.maxHp = 30;
    e0.statuses = { thorns: 3, corpse_explosion: 1 };
    const e1 = {
      ...e0,
      uid: 'fl_ce_enemy_2',
      name: `${e0.name} B`,
      hp: 50,
      maxHp: 50,
      block: 0,
      statuses: {},
    };
    runCe.combat!.enemies = [e0, e1];
    runCe.hp = 100;
    runCe.combat!.block = 0;
    const flCe: CardInstance = { uid: 'fl_ce', defId: 'si_flechettes', upgrades: 0 };
    runCe.combat!.hand = [flCe, ...makeDummyCards('ce_sk', 5, 'si_defend')];

    runCe = playCardAction(runCe, flCe.uid, e0.uid, CONTENT_REGISTRY);
    expect(runCe.combat!.result).toBe('ongoing');
    expect(runCe.combat!.enemies[0].hp).toBe(0);
    expect(runCe.combat!.enemies[1].hp).toBe(20);
    expect(runCe.hp).toBe(94); // 2 Thorns procs (6 dmg), NOT 5 procs (15 dmg)

    // 2. Early break on state.hp <= 0 from Thorns:
    //    Player has 5 HP, Enemy has 100 HP & 3 Thorns, Flechettes has 5 Skills in hand.
    //    Hit 1: Enemy 100 -> 96, Player 5 -> 2.
    //    Hit 2: Enemy 96 -> 92, Player 2 -> 0 (defeat!).
    //    Loop breaks immediately — hits 3, 4, 5 do NOT execute, so Enemy HP stops at 92.
    let runDie = startSilentCombat(77808);
    runDie.hp = 5;
    runDie.combat!.block = 0;
    const eDie = runDie.combat!.enemies[0];
    eDie.hp = 100;
    eDie.statuses = { thorns: 3 };
    const flDie: CardInstance = { uid: 'fl_die', defId: 'si_flechettes', upgrades: 0 };
    runDie.combat!.hand = [flDie, ...makeDummyCards('die_sk', 5, 'si_defend')];

    runDie = playCardAction(runDie, flDie.uid, eDie.uid, CONTENT_REGISTRY);
    expect(runDie.hp).toBe(0);
    expect(runDie.combat!.result).toBe('defeat');
    expect(runDie.combat!.enemies[0].hp).toBe(92);
  });
});

describe('si_heel_hook (Heel Hook)', () => {
  it('defines canonical base/upgraded metadata, reward pool membership, and live metrics', () => {
    const def = CONTENT_REGISTRY.cards['si_heel_hook'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Ankle Sweep');
    expect(def.type).toBe('attack');
    expect(def.rarity).toBe('uncommon');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(1);
    expect(def.target).toBe('single_enemy');
    expect(def.exhaust).toBeFalsy();
    expect(def.description).toBe('Deal 5 damage. If the enemy is Weak, gain 1 Energy and draw 1 card.');
    expect(def.effects).toEqual([
      { kind: 'if_target_status', status: 'weak', then: [{ kind: 'gain_energy', amount: 1 }, { kind: 'draw', amount: 1 }] },
      { kind: 'damage', amount: 5 },
    ]);

    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);

    const baseCard: CardInstance = { uid: 'hh_base', defId: 'si_heel_hook', upgrades: 0 };
    expect(canUpgradeCard(baseCard, def)).toBe(true);
    const baseResolved = resolveCard(baseCard, def);
    expect(baseResolved.cost).toBe(1);
    expect(baseResolved.target).toBe('single_enemy');
    expect(baseResolved.description).toBe('Deal 5 damage. If the enemy is Weak, gain 1 Energy and draw 1 card.');
    expect(baseResolved.effects).toEqual([
      { kind: 'if_target_status', status: 'weak', then: [{ kind: 'gain_energy', amount: 1 }, { kind: 'draw', amount: 1 }] },
      { kind: 'damage', amount: 5 },
    ]);

    const upgCard: CardInstance = { uid: 'hh_upg', defId: 'si_heel_hook', upgrades: 1 };
    expect(canUpgradeCard(upgCard, def)).toBe(false);
    const upgResolved = resolveCard(upgCard, def);
    expect(upgResolved.cost).toBe(1);
    expect(upgResolved.target).toBe('single_enemy');
    expect(upgResolved.description).toBe('Deal 8 damage. If the enemy is Weak, gain 1 Energy and draw 1 card.');
    expect(upgResolved.effects).toEqual([
      { kind: 'if_target_status', status: 'weak', then: [{ kind: 'gain_energy', amount: 1 }, { kind: 'draw', amount: 1 }] },
      { kind: 'damage', amount: 8 },
    ]);

    // Live metrics with Strength (+2), Vulnerable (1.5x), and lethal detection
    const run = startSilentCombat(77901);
    const enemy = run.combat!.enemies[0];
    enemy.statuses = { weak: 1, vulnerable: 1 };
    enemy.hp = 15;
    enemy.block = 0;
    run.combat!.playerStatuses.strength = 2;
    run.combat!.hand = [baseCard, upgCard];

    // Base: floor((5 + 2) * 1.5) = 10 -> not lethal against 15 HP
    const mBase = computeLiveCardMetrics(run, run.combat!, baseCard, def, enemy, CONTENT_REGISTRY);
    expect(mBase.baseDamage).toBe(5);
    expect(mBase.liveDamage).toBe(10);
    expect(mBase.liveCost).toBe(1);
    expect(mBase.description).toBe('Deal 10 damage. If the enemy is Weak, gain 1 Energy and draw 1 card.');
    expect(mBase.isLethal).toBe(false);

    // Upgraded: floor((8 + 2) * 1.5) = 15 -> lethal against 15 HP
    const mUpg = computeLiveCardMetrics(run, run.combat!, upgCard, def, enemy, CONTENT_REGISTRY);
    expect(mUpg.baseDamage).toBe(8);
    expect(mUpg.liveDamage).toBe(15);
    expect(mUpg.description).toBe('Deal 15 damage. If the enemy is Weak, gain 1 Energy and draw 1 card.');
    expect(mUpg.isLethal).toBe(true);

    enemy.block = 1;
    expect(computeLiveCardMetrics(run, run.combat!, upgCard, def, enemy, CONTENT_REGISTRY).isLethal).toBe(false);
  });

  it('deals 5 (base) or 8 (upgraded) damage without refunding Energy or drawing when target is not Weak', () => {
    let run = startSilentCombat(77902);
    const e0 = run.combat!.enemies[0];
    e0.statuses = {};
    const e1 = { ...e0, uid: 'hh_e2', name: `${e0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: { weak: 2 } };
    run.combat!.enemies = [e0, e1];
    run.combat!.energy = 3;
    run.combat!.attacksPlayedThisTurn = 0;
    run.combat!.hand = [
      { uid: 'hh_b', defId: 'si_heel_hook', upgrades: 0 },
      { uid: 'hh_u', defId: 'si_heel_hook', upgrades: 1 },
    ];
    run.combat!.drawPile = makeDummyCards('hh_dp_nw', 3, 'si_defend');
    run.combat!.discardPile = [];

    // Target e0 (not Weak), even though e1 IS Weak -> no Energy refund, no draw
    run = playCardAction(run, 'hh_b', e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(2);
    expect(run.combat!.enemies[0].hp).toBe(495);
    expect(run.combat!.enemies[1].hp).toBe(500);
    expect(run.combat!.hand).toHaveLength(1);
    expect(run.combat!.drawPile).toHaveLength(3);
    expect(run.combat!.attacksPlayedThisTurn).toBe(1);
    expect(run.combat!.discardPile.some((c) => c.uid === 'hh_b')).toBe(true);

    // Upgraded Heel Hook+ on non-Weak e0 -> deals 8 damage, still no Energy/draw
    run = playCardAction(run, 'hh_u', e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(1);
    expect(run.combat!.enemies[0].hp).toBe(487);
    expect(run.combat!.hand).toHaveLength(0);
    expect(run.combat!.drawPile).toHaveLength(3);
    expect(run.combat!.attacksPlayedThisTurn).toBe(2);
    expect(run.combat!.discardPile.some((c) => c.uid === 'hh_u')).toBe(true);
  });

  it('gains 1 Energy and draws 1 card for base and upgraded when targeted enemy is Weak', () => {
    let run = startSilentCombat(77903);
    const e0 = run.combat!.enemies[0];
    e0.statuses = { weak: 1 };
    const e1 = { ...e0, uid: 'hh_e_nw', name: `${e0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    run.combat!.enemies = [e0, e1];
    run.combat!.energy = 1; // Minimum 1 energy needed to play; refund keeps it at 1 for chained Heel Hook+
    const hhBase: CardInstance = { uid: 'hh_w_b', defId: 'si_heel_hook', upgrades: 0 };
    const hhUpg: CardInstance = { uid: 'hh_w_u', defId: 'si_heel_hook', upgrades: 1 };
    run.combat!.hand = [hhBase];
    // drawCards pops from the end of drawPile
    run.combat!.drawPile = [
      { uid: 'hh_draw_2', defId: 'si_strike', upgrades: 0 },
      hhUpg,
    ];
    run.combat!.discardPile = [];

    run = playCardAction(run, hhBase.uid, e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(1);
    expect(run.combat!.enemies[0].hp).toBe(495);
    expect(run.combat!.enemies[1].hp).toBe(500);
    expect(run.combat!.hand.map((c) => c.uid)).toEqual([hhUpg.uid]);
    expect(run.combat!.drawPile).toHaveLength(1);

    // Chain into drawn Heel Hook+ with the refunded 1 Energy
    run = playCardAction(run, hhUpg.uid, e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(1);
    expect(run.combat!.enemies[0].hp).toBe(487);
    expect(run.combat!.hand.map((c) => c.uid)).toEqual(['hh_draw_2']);
    expect(run.combat!.drawPile).toHaveLength(0);
  });

  it('triggers +1 Energy and Draw 1 even when the Weak target dies on hit (single and multi-enemy)', () => {
    // 1. Multi-enemy combat: Weak target dies on hit (hp 3 -> 0) -> still refunds Energy and draws 1
    let runMulti = startSilentCombat(77904);
    const m0 = runMulti.combat!.enemies[0];
    m0.hp = 3;
    m0.statuses = { weak: 1 };
    const m1 = { ...m0, uid: 'hh_alive', name: `${m0.name} B`, hp: 50, maxHp: 50, block: 0, statuses: {} };
    runMulti.combat!.enemies = [m0, m1];
    runMulti.combat!.energy = 2;
    runMulti.combat!.hand = [{ uid: 'hh_kill_m', defId: 'si_heel_hook', upgrades: 0 }];
    runMulti.combat!.drawPile = [{ uid: 'hh_drawn_m', defId: 'si_defend', upgrades: 0 }];

    runMulti = playCardAction(runMulti, 'hh_kill_m', m0.uid, CONTENT_REGISTRY);
    expect(runMulti.combat!.result).toBe('ongoing');
    expect(runMulti.combat!.enemies[0].hp).toBe(0);
    expect(runMulti.combat!.energy).toBe(2);
    expect(runMulti.combat!.hand.map((c) => c.uid)).toEqual(['hh_drawn_m']);

    // 2. Single-enemy combat: sole Weak enemy dies on hit (hp 8 -> 0 with Heel Hook+) -> Weak checked before damage so Energy & Draw still trigger
    let runSolo = startSilentCombat(77905);
    const solo = runSolo.combat!.enemies[0];
    solo.hp = 8;
    solo.statuses = { weak: 1 };
    runSolo.combat!.enemies = [solo];
    runSolo.combat!.energy = 1;
    runSolo.combat!.hand = [{ uid: 'hh_kill_s', defId: 'si_heel_hook', upgrades: 1 }];
    runSolo.combat!.drawPile = [{ uid: 'hh_drawn_s', defId: 'si_defend', upgrades: 0 }];

    runSolo = playCardAction(runSolo, 'hh_kill_s', solo.uid, CONTENT_REGISTRY);
    expect(runSolo.combat!.result).toBe('victory');
    expect(runSolo.combat!.enemies[0].hp).toBe(0);
    expect(runSolo.combat!.energy).toBe(1);
    expect(runSolo.combat!.hand.map((c) => c.uid)).toEqual(['hh_drawn_s']);
  });

  it('synergizes with Neutralize and respects Artifact, no_draw, reshuffle, MAX_HAND, and Double Tap', () => {
    // 1. Neutralize -> Heel Hook combo; Artifact blocks Weak so Heel Hook does not trigger refund/draw
    let runCombo = startSilentCombat(77906);
    const c0 = runCombo.combat!.enemies[0];
    c0.statuses = {};
    const c1 = { ...c0, uid: 'hh_art_e', name: `${c0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: { artifact: 1 } };
    runCombo.combat!.enemies = [c0, c1];
    runCombo.combat!.energy = 2;
    runCombo.combat!.hand = [
      { uid: 'hh_n0', defId: 'si_neutralize', upgrades: 0 },
      { uid: 'hh_c0', defId: 'si_heel_hook', upgrades: 0 },
      { uid: 'hh_n1', defId: 'si_neutralize', upgrades: 0 },
      { uid: 'hh_c1', defId: 'si_heel_hook', upgrades: 0 },
    ];
    runCombo.combat!.drawPile = makeDummyCards('hh_dp_c', 2, 'si_defend');

    runCombo = playCardAction(runCombo, 'hh_n0', c0.uid, CONTENT_REGISTRY);
    expect(runCombo.combat!.enemies[0].statuses.weak).toBe(1);
    runCombo = playCardAction(runCombo, 'hh_c0', c0.uid, CONTENT_REGISTRY);
    expect(runCombo.combat!.energy).toBe(2); // Refunded 1 Energy
    expect(runCombo.combat!.drawPile).toHaveLength(1); // Drew 1 card

    runCombo = playCardAction(runCombo, 'hh_n1', c1.uid, CONTENT_REGISTRY);
    expect(runCombo.combat!.enemies[1].statuses.artifact).toBeUndefined();
    expect(runCombo.combat!.enemies[1].statuses.weak).toBeUndefined();
    runCombo = playCardAction(runCombo, 'hh_c1', c1.uid, CONTENT_REGISTRY);
    expect(runCombo.combat!.energy).toBe(1); // No refund because Weak was negated by Artifact
    expect(runCombo.combat!.drawPile).toHaveLength(1); // No draw

    // 2. no_draw still grants +1 Energy while drawing 0 cards
    let runNoDraw = startSilentCombat(77907);
    runNoDraw.combat!.enemies[0].statuses = { weak: 1 };
    runNoDraw.combat!.playerStatuses.no_draw = 1;
    runNoDraw.combat!.energy = 2;
    runNoDraw.combat!.hand = [{ uid: 'hh_nd', defId: 'si_heel_hook', upgrades: 0 }];
    runNoDraw.combat!.drawPile = makeDummyCards('hh_dp_nd', 3, 'si_defend');

    runNoDraw = playCardAction(runNoDraw, 'hh_nd', runNoDraw.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runNoDraw.combat!.energy).toBe(2);
    expect(runNoDraw.combat!.hand).toHaveLength(0);
    expect(runNoDraw.combat!.drawPile).toHaveLength(3);

    // 3. Empty drawPile reshuffles discardPile (without drawing Heel Hook itself) and respects MAX_HAND = 10
    let runReshuffle = startSilentCombat(77908);
    runReshuffle.combat!.enemies[0].statuses = { weak: 1 };
    runReshuffle.combat!.energy = 2;
    runReshuffle.combat!.hand = [
      { uid: 'hh_rs', defId: 'si_heel_hook', upgrades: 0 },
      ...makeDummyCards('hh_keep', 9, 'si_strike'),
    ];
    runReshuffle.combat!.drawPile = [];
    runReshuffle.combat!.discardPile = [{ uid: 'hh_from_disc', defId: 'si_endless_agony', upgrades: 0 }];

    runReshuffle = playCardAction(runReshuffle, 'hh_rs', runReshuffle.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runReshuffle.combat!.energy).toBe(2);
    expect(runReshuffle.combat!.hand).toHaveLength(10); // 9 kept + Endless Agony drawn; copy capped at MAX_HAND = 10
    expect(runReshuffle.combat!.hand.some((c) => c.uid === 'hh_from_disc')).toBe(true);
    expect(runReshuffle.combat!.discardPile.map((c) => c.uid)).toEqual(['hh_rs']);

    // 4. Double Tap + Vigor + Talk to the Hand across two enemies (e0 dies Weak on hit 1 -> retargets e1 non-Weak on hit 2)
    let runDt = startSilentCombat(77909);
    const dt0 = runDt.combat!.enemies[0];
    dt0.hp = 6;
    dt0.statuses = { weak: 1, talk_to_the_hand: 2 };
    const dt1 = { ...dt0, uid: 'hh_dt_e2', name: `${dt0.name} B`, hp: 50, maxHp: 50, block: 0, statuses: { talk_to_the_hand: 3 } };
    runDt.combat!.enemies = [dt0, dt1];
    runDt.combat!.energy = 2;
    runDt.combat!.block = 0;
    runDt.combat!.playerStatuses.double_tap = 1;
    runDt.combat!.playerStatuses.vigor = 4;
    runDt.combat!.hand = [{ uid: 'hh_dt', defId: 'si_heel_hook', upgrades: 0 }];
    runDt.combat!.drawPile = makeDummyCards('hh_dp_dt', 3, 'si_defend');

    runDt = playCardAction(runDt, 'hh_dt', dt0.uid, CONTENT_REGISTRY);
    // Play 1 hits dt0 (Weak, 5+4=9 dmg -> dies), grants +1 Energy, draws 1, +2 Block from TttH
    // Play 2 retargets dt1 (non-Weak, 5 dmg -> 45 HP), no Energy/draw, +3 Block from TttH
    expect(runDt.combat!.enemies[0].hp).toBe(0);
    expect(runDt.combat!.enemies[1].hp).toBe(45);
    expect(runDt.combat!.energy).toBe(2);
    expect(runDt.combat!.hand).toHaveLength(1);
    expect(runDt.combat!.drawPile).toHaveLength(2);
    expect(runDt.combat!.block).toBe(5);
    expect(runDt.combat!.playerStatuses.double_tap).toBeUndefined();
    expect(runDt.combat!.playerStatuses.vigor).toBeUndefined();
  });
});

describe('si_infinite_blades (Infinite Blades)', () => {
  it('defines canonical metadata, reward pool membership, glossary/keywords, tag hints, and base/upgraded resolution', () => {
    const def = CONTENT_REGISTRY.cards['si_infinite_blades'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Endless Knives');
    expect(def.type).toBe('power');
    expect(def.rarity).toBe('uncommon');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(1);
    expect(def.target).toBe('self');

    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);

    const baseInst: CardInstance = { uid: 'ib_b', defId: 'si_infinite_blades', upgrades: 0 };
    const upgInst: CardInstance = { uid: 'ib_u', defId: 'si_infinite_blades', upgrades: 1 };
    expect(canUpgradeCard(baseInst, def)).toBe(true);
    expect(canUpgradeCard(upgInst, def)).toBe(false);

    const baseRes = resolveCard(baseInst, def);
    expect(baseRes.cost).toBe(1);
    expect(baseRes.innate).toBe(false);
    expect(baseRes.description).toBe('At the start of your turn, add a Shiv into your hand.');
    expect(getCardTagHints(baseRes)).not.toContain('INN');

    const upgRes = resolveCard(upgInst, def);
    expect(upgRes.cost).toBe(1);
    expect(upgRes.innate).toBe(true);
    expect(upgRes.description).toBe('Innate. At the start of your turn, add a Shiv into your hand.');
    expect(getCardTagHints(upgRes)).toContain('INN');

    expect(getCardKeywords(def).some((k) => k.title === STATUS_GLOSSARY.infinite_blades.title)).toBe(true);
  });

  it('applies infinite_blades without adding a Shiv on play turn, then adds 1 Shiv at the start of each subsequent turn', () => {
    let run = startSilentCombat(78001);
    run.combat!.energy = 3;
    run.combat!.hand = [{ uid: 'ib_play', defId: 'si_infinite_blades', upgrades: 0 }];
    run.combat!.drawPile = makeDummyCards('ib_dp', 12, 'si_defend');
    run.combat!.discardPile = [];

    // Turn 1: playing Infinite Blades grants status only, no immediate Shiv, Power leaves hand without entering discard/exhaust
    run = playCardAction(run, 'ib_play', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(2);
    expect(run.combat!.playerStatuses.infinite_blades).toBe(1);
    expect(run.combat!.hand).toHaveLength(0);
    expect(run.combat!.discardPile).toHaveLength(0);
    expect(run.combat!.exhaustPile).toHaveLength(0);

    // Turn 2: adds 1 base Shiv (plus 5 drawn cards = 6 total)
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.playerStatuses.infinite_blades).toBe(1);
    const t2Shivs = run.combat!.hand.filter((c) => c.defId === 'shiv');
    expect(t2Shivs).toHaveLength(1);
    expect(t2Shivs[0].upgrades).toBe(0);
    expect(t2Shivs[0].uid).toMatch(/^tmpcard_\d+$/);
    expect(run.combat!.hand).toHaveLength(6);

    // Play the Shiv -> 4 damage and Exhaust
    const hpBefore = run.combat!.enemies[0].hp;
    run = playCardAction(run, t2Shivs[0].uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(hpBefore - 4);
    expect(run.combat!.exhaustPile.some((c) => c.uid === t2Shivs[0].uid)).toBe(true);

    // Turn 3: persists and adds another Shiv
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(3);
    expect(run.combat!.playerStatuses.infinite_blades).toBe(1);
    expect(run.combat!.hand.filter((c) => c.defId === 'shiv')).toHaveLength(1);
  });

  it('starts upgraded Infinite Blades+ in Turn 1 opening hand via Innate', () => {
    let run = createNewRun('silent', 78002, CONTENT_REGISTRY);
    run.deck = [
      ...makeDummyCards('ib_pad', 18, 'si_defend'),
      { uid: 'ib_innate', defId: 'si_infinite_blades', upgrades: 1 },
    ];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(1);
    expect(run.combat!.hand.some((c) => c.uid === 'ib_innate')).toBe(true);
  });

  it('stacks multiple copies, fires onCombatCardCreated (Regalite), ignores no_draw, and synergizes with Accuracy/Fan of Knives/Vault', () => {
    let run = startSilentCombat(78003);
    run.relics = [{ defId: 'regalite', copies: 1, equipped: true }]; // Lv.1 => +2 Block per Special/Colorless created
    const e0 = run.combat!.enemies[0];
    const e1 = { ...e0, uid: 'ib_e2', name: `${e0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    run.combat!.enemies = [e0, e1];
    run.combat!.energy = 5;
    run.combat!.block = 0;
    run.combat!.playerStatuses.accuracy = 4;
    run.combat!.playerStatuses.fan_of_knives = 1;
    run.combat!.playerStatuses.no_draw = 1;
    run.combat!.hand = [
      { uid: 'ib_1', defId: 'si_infinite_blades', upgrades: 0 },
      { uid: 'ib_2', defId: 'si_infinite_blades', upgrades: 1 },
    ];
    run.combat!.drawPile = makeDummyCards('ib_s_dp', 6, 'si_defend');

    run = playCardAction(run, 'ib_1', undefined, CONTENT_REGISTRY);
    run = playCardAction(run, 'ib_2', undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.infinite_blades).toBe(2);

    // End Turn 1 -> no_draw clears at end of turn; set no_draw again or test with Vault extra turn while no_draw is active
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    const shivs = run.combat!.hand.filter((c) => c.defId === 'shiv');
    expect(shivs).toHaveLength(2);
    expect(shivs[0].uid).not.toBe(shivs[1].uid);
    // Regalite fired twice (2 + 2 = 4 Block)
    expect(run.combat!.block).toBe(4);

    // Play generated Shiv -> 4 base + 4 Accuracy = 8 dmg to ALL enemies (Fan of Knives)
    run = playCardAction(run, shivs[0].uid, e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(492);
    expect(run.combat!.enemies[1].hp).toBe(492);

    // Vault extra turn triggers beginPlayerTurn -> adds 2 Shivs and fires Regalite twice
    run.combat!.hand = [{ uid: 'ib_vault', defId: 'wa_vault', upgrades: 0 }];
    run.combat!.drawPile = makeDummyCards('ib_v_dp', 5, 'si_defend');
    run.combat!.discardPile = [];
    run.combat!.energy = 3;
    run.combat!.block = 0;
    run = playCardAction(run, 'ib_vault', undefined, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(3);
    expect(run.combat!.hand.filter((c) => c.defId === 'shiv')).toHaveLength(2);
    expect(run.combat!.hand).toHaveLength(7); // 2 Shivs + 5 drawn
    expect(run.combat!.block).toBe(4); // Regalite fired twice for the 2 Shivs
  });

  it('respects MAX_HAND = 10 without overflowing to discardPile or firing onCombatCardCreated for skipped Shivs, and integrates with Nightmare', () => {
    // 1. Hand retained at 10 cards -> 0 Shivs added, 0 Regalite Block, 0 Shivs in discardPile
    let runFull = startSilentCombat(78004);
    runFull.relics = [{ defId: 'regalite', copies: 1, equipped: true }];
    runFull.combat!.playerStatuses.infinite_blades = 2;
    runFull.combat!.playerStatuses.retain_hand = 1;
    runFull.combat!.hand = makeDummyCards('ib_full', 10, 'si_defend');
    runFull.combat!.drawPile = makeDummyCards('ib_full_dp', 5, 'si_strike');
    runFull.combat!.discardPile = [];

    runFull = endTurnAction(runFull, CONTENT_REGISTRY);
    expect(runFull.combat!.hand).toHaveLength(10);
    expect(runFull.combat!.hand.filter((c) => c.defId === 'shiv')).toHaveLength(0);
    expect(runFull.combat!.discardPile.filter((c) => c.defId === 'shiv')).toHaveLength(0);
    expect(runFull.combat!.block).toBe(0);

    // 2. Hand retained at 9 cards + infinite_blades = 2 -> adds exactly 1 Shiv (hand=10), skips 2nd Shiv (Regalite procs once = +2 Block)
    let runNine = startSilentCombat(78005);
    runNine.relics = [{ defId: 'regalite', copies: 1, equipped: true }];
    runNine.combat!.playerStatuses.infinite_blades = 2;
    runNine.combat!.playerStatuses.retain_hand = 1;
    runNine.combat!.hand = makeDummyCards('ib_nine', 9, 'si_defend');
    runNine.combat!.drawPile = makeDummyCards('ib_nine_dp', 5, 'si_strike');
    runNine.combat!.discardPile = [];

    runNine = endTurnAction(runNine, CONTENT_REGISTRY);
    expect(runNine.combat!.hand).toHaveLength(10);
    expect(runNine.combat!.hand.filter((c) => c.defId === 'shiv')).toHaveLength(1);
    expect(runNine.combat!.discardPile.filter((c) => c.defId === 'shiv')).toHaveLength(0);
    expect(runNine.combat!.block).toBe(2);

    // 3. Nightmare queue flushes before Infinite Blades, then drawCards fills remaining space up to 10
    let runNm = startSilentCombat(78006);
    runNm.combat!.playerStatuses.infinite_blades = 1;
    runNm.combat!.hand = [];
    runNm.combat!.drawPile = makeDummyCards('ib_nm_dp', 10, 'si_defend');
    runNm.combat!.nightmareQueue = [{ defId: 'si_strike', upgrades: 0, count: 3 }];

    runNm = endTurnAction(runNm, CONTENT_REGISTRY);
    expect(runNm.combat!.hand.filter((c) => c.defId === 'si_strike')).toHaveLength(3);
    expect(runNm.combat!.hand.filter((c) => c.defId === 'shiv')).toHaveLength(1);
    expect(runNm.combat!.hand).toHaveLength(9); // 3 Nightmare + 1 Infinite Blades Shiv + 5 drawn
  });
});

describe('si_infinite_blades mid-loop combat end guard', () => {
  it('breaks mid-loop and returns early if Regalite + Juggernaut kills the last enemy during Infinite Blades Shiv creation', () => {
    let run = startSilentCombat(78007);
    run.relics = [{ defId: 'regalite', copies: 1, equipped: true }];
    run.combat!.playerStatuses.infinite_blades = 3;
    run.combat!.playerStatuses.juggernaut = 5;
    run.combat!.enemies = [
      { ...run.combat!.enemies[0], hp: 5, maxHp: 50, block: 0, statuses: {} },
    ];
    run.combat!.hand = [];
    run.combat!.drawPile = makeDummyCards('ib_mid_dp', 5, 'si_defend');
    run.combat!.discardPile = [];

    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.result).toBe('victory');
    expect(run.combat!.enemies[0].hp).toBe(0);
    // Only 1 Shiv created before Juggernaut ended combat; 2nd/3rd Shivs and drawCards skipped
    expect(run.combat!.hand.filter((c) => c.defId === 'shiv')).toHaveLength(1);
    expect(run.combat!.hand).toHaveLength(1);
    expect(run.combat!.drawPile).toHaveLength(5);
  });
});

describe('si_masterful_stab (Masterful Stab)', () => {
  it('registers with accurate metadata, upgrade values, class pool membership, and costIncreasePerHpLoss flag', () => {
    const def = CONTENT_REGISTRY.cards['si_masterful_stab'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Unscathed Thrust');
    expect(def.type).toBe('attack');
    expect(def.rarity).toBe('uncommon');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(0);
    expect(def.target).toBe('single_enemy');
    expect(def.vfxStyle).toBe('pierce');
    expect(def.costIncreasePerHpLoss).toBe(true);
    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);

    const baseInst: CardInstance = { uid: 'ms_base', defId: 'si_masterful_stab', upgrades: 0 };
    expect(canUpgradeCard(baseInst, def)).toBe(true);
    const resolvedBase = resolveCard(baseInst, def);
    expect(resolvedBase.cost).toBe(0);
    expect(resolvedBase.effects).toEqual([{ kind: 'damage', amount: 12 }]);
    expect(resolvedBase.description).toBe(
      'Costs 1 additional Energy for each time you lose HP this combat. Deal 12 damage.',
    );

    const upgInst: CardInstance = { uid: 'ms_upg', defId: 'si_masterful_stab', upgrades: 1 };
    expect(canUpgradeCard(upgInst, def)).toBe(false);
    const resolvedUpg = resolveCard(upgInst, def);
    expect(resolvedUpg.cost).toBe(0);
    expect(resolvedUpg.effects).toEqual([{ kind: 'damage', amount: 16 }]);
    expect(resolvedUpg.description).toBe(
      'Costs 1 additional Energy for each time you lose HP this combat. Deal 16 damage.',
    );
  });

  it('costs 0 and deals 12 (16 upgraded) damage at 0 HP-loss events, and tracks combat.hpLostCountThisCombat symmetrically with ic_blood_for_blood', () => {
    let run = startSilentCombat(79001);
    const def = CONTENT_REGISTRY.cards['si_masterful_stab'];
    const bfbDef = CONTENT_REGISTRY.cards['ic_blood_for_blood'];
    const enemy = run.combat!.enemies[0];
    const stabBase: CardInstance = { uid: 'ms_1', defId: 'si_masterful_stab', upgrades: 0 };
    const stabUpg: CardInstance = { uid: 'ms_2', defId: 'si_masterful_stab', upgrades: 1 };
    const bfb: CardInstance = { uid: 'bfb_1', defId: 'ic_blood_for_blood', upgrades: 0 };

    expect(run.combat!.hpLostCountThisCombat).toBe(0);
    expect(getEffectiveCardCost(run.combat!, stabBase, def, run)).toBe(0);
    expect(getEffectiveCardCost(run.combat!, stabUpg, def, run)).toBe(0);
    expect(getEffectiveCardCost(run.combat!, bfb, bfbDef, run)).toBe(4);

    // Play both base and upgraded at 0 Energy when hpLostCountThisCombat === 0
    run.combat!.energy = 0;
    run.combat!.hand = [stabBase, stabUpg];
    run = playCardAction(run, 'ms_1', enemy.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(500 - 12);
    run = playCardAction(run, 'ms_2', enemy.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(500 - 12 - 16);
    expect(run.combat!.energy).toBe(0);

    // Losing HP via card self-damage (Bloodletting) increments hpLostCountThisCombat by 1
    run.combat!.hand = [{ uid: 'bl_1', defId: 'ic_bloodletting', upgrades: 0 }, stabBase, bfb];
    run = playCardAction(run, 'bl_1', undefined, CONTENT_REGISTRY);
    expect(run.combat!.hpLostCountThisCombat).toBe(1);
    expect(getEffectiveCardCost(run.combat!, stabBase, def, run)).toBe(1);
    expect(getEffectiveCardCost(run.combat!, bfb, bfbDef, run)).toBe(3);

    // Losing HP via enemy attack increments hpLostCountThisCombat once per unblocked HP loss,
    // while fully blocked hits do NOT increment it
    run.combat!.enemies[0].currentIntent = { type: 'attack', damage: 4, hits: 1, label: 'Attack' };
    run.combat!.block = 10; // absorbs all 4 damage -> 0 HP lost
    run = beginEnemyTurnAction(run, CONTENT_REGISTRY);
    run = resolveEnemyStepAction(run, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    run = finishEnemyTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.hpLostCountThisCombat).toBe(1);
    expect(getEffectiveCardCost(run.combat!, stabBase, def, run)).toBe(1);

    // Now take 2 unblocked hits from enemy (no block) -> +2 HP loss events (total 3)
    run.combat!.enemies[0].currentIntent = { type: 'attack', damage: 2, hits: 2, label: 'Multi Attack' };
    run.combat!.block = 0;
    run = beginEnemyTurnAction(run, CONTENT_REGISTRY);
    run = resolveEnemyStepAction(run, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    run = finishEnemyTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.hpLostCountThisCombat).toBe(3);
    expect(getEffectiveCardCost(run.combat!, stabBase, def, run)).toBe(3);
    expect(getEffectiveCardCost(run.combat!, bfb, bfbDef, run)).toBe(1);

    // Playability and Energy deduction enforce the increased cost
    run.combat!.hand = [stabBase];
    run.combat!.energy = 2;
    expect(isCardPlayableInCombat(run.combat!, stabBase, CONTENT_REGISTRY, run)).toBe(false);
    run.combat!.energy = 3;
    expect(isCardPlayableInCombat(run.combat!, stabBase, CONTENT_REGISTRY, run)).toBe(true);
    const hpBefore = run.combat!.enemies[0].hp;
    run = playCardAction(run, 'ms_1', run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.enemies[0].hp).toBe(hpBefore - 12);
  });

  it('does not increase cost when Buffer or Tungsten Rod prevents HP loss, and resets on a new combat', () => {
    let run = startSilentCombat(79002);
    const def = CONTENT_REGISTRY.cards['si_masterful_stab'];
    const stab: CardInstance = { uid: 'ms_buf', defId: 'si_masterful_stab', upgrades: 0 };

    // Buffer prevents self-HP loss
    run.combat!.playerStatuses.buffer = 1;
    run.combat!.hand = [{ uid: 'bl_buf', defId: 'ic_bloodletting', upgrades: 0 }, stab];
    run = playCardAction(run, 'bl_buf', undefined, CONTENT_REGISTRY);
    expect(run.combat!.hpLostCountThisCombat).toBe(0);
    expect(getEffectiveCardCost(run.combat!, stab, def, run)).toBe(0);

    // Take 2 HP loss events -> cost becomes 2
    run.combat!.hand = [
      { uid: 'bl_a', defId: 'ic_bloodletting', upgrades: 0 },
      { uid: 'bl_b', defId: 'ic_bloodletting', upgrades: 0 },
      stab,
    ];
    run = playCardAction(run, 'bl_a', undefined, CONTENT_REGISTRY);
    run = playCardAction(run, 'bl_b', undefined, CONTENT_REGISTRY);
    expect(run.combat!.hpLostCountThisCombat).toBe(2);
    expect(getEffectiveCardCost(run.combat!, stab, def, run)).toBe(2);

    // New combat starts with hpLostCountThisCombat = 0
    const nextNode = run.map.nodes[run.currentNodeId].connections[0];
    if (nextNode) {
      run.combat = null;
      const freshRun = moveToNode(run, nextNode, CONTENT_REGISTRY);
      if (freshRun.combat) {
        expect(freshRun.combat.hpLostCountThisCombat).toBe(0);
        expect(getEffectiveCardCost(freshRun.combat, stab, def, freshRun)).toBe(0);
      }
    }
  });

  it('stacks Snecko Eye (combatCostOverride), bows to Setup (freeUntilPlayed) until played, and bows to Bullet Time (turnCostOverride) for the turn', () => {
    let run = startSilentCombat(79003);
    const def = CONTENT_REGISTRY.cards['si_masterful_stab'];
    const combat = run.combat!;

    // 1. Snecko Eye (Confused) sets combatCostOverride on draw and stacks with hpLostCountThisCombat
    combat.playerStatuses.confused = 1;
    combat.hpLostCountThisCombat = 2;
    const sneckoStab: CardInstance = {
      uid: 'ms_snecko',
      defId: 'si_masterful_stab',
      upgrades: 0,
      combatCostOverride: 3,
    };
    expect(getEffectiveCardCost(combat, sneckoStab, def, run)).toBe(5);

    // Also verify real draw under Confused applies combatCostOverride in [0, 3] and adds hpLostCountThisCombat
    combat.hand = [];
    combat.drawPile = [{ uid: 'ms_drawn', defId: 'si_masterful_stab', upgrades: 0 }];
    combat.hand = [{ uid: 'ms_quick', defId: 'si_quick_slash', upgrades: 0 }];
    combat.energy = 3;
    run = playCardAction(run, 'ms_quick', combat.enemies[0].uid, CONTENT_REGISTRY);
    const drawnStab = run.combat!.hand.find((c) => c.uid === 'ms_drawn')!;
    expect(drawnStab.combatCostOverride).toBeGreaterThanOrEqual(0);
    expect(drawnStab.combatCostOverride).toBeLessThanOrEqual(3);
    expect(getEffectiveCardCost(run.combat!, drawnStab, def, run)).toBe(
      drawnStab.combatCostOverride! + 2,
    );

    // 2. Setup (freeUntilPlayed) overrides both Snecko Eye and hpLostCountThisCombat -> 0 until played, then clears
    const setupStab: CardInstance = {
      uid: 'ms_setup',
      defId: 'si_masterful_stab',
      upgrades: 1,
      combatCostOverride: 2,
      freeUntilPlayed: true,
    };
    expect(getEffectiveCardCost(run.combat!, setupStab, def, run)).toBe(0);
    run.combat!.hand = [setupStab];
    run.combat!.energy = 0;
    const hpBefore = run.combat!.enemies[0].hp;
    run = playCardAction(run, 'ms_setup', run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(hpBefore - 16);
    const playedFromDiscard = run.combat!.discardPile.find((c) => c.uid === 'ms_setup')!;
    expect(playedFromDiscard.freeUntilPlayed).toBeUndefined();
    expect(getEffectiveCardCost(run.combat!, playedFromDiscard, def, run)).toBe(2 + 2);

    // 3. Bullet Time (turnCostOverride = 0) holds at 0 even if HP is lost later in the same turn,
    // and reverts to base + hpLostCountThisCombat once turnCostOverride clears at end of turn
    delete run.combat!.playerStatuses.confused;
    const btStab: CardInstance = {
      uid: 'ms_bt',
      defId: 'si_masterful_stab',
      upgrades: 0,
      turnCostOverride: 0,
    };
    expect(getEffectiveCardCost(run.combat!, btStab, def, run)).toBe(0);
    run.combat!.hand = [btStab, { uid: 'bl_after_bt', defId: 'ic_bloodletting', upgrades: 0 }];
    run = playCardAction(run, 'bl_after_bt', undefined, CONTENT_REGISTRY);
    expect(run.combat!.hpLostCountThisCombat).toBe(3);
    expect(getEffectiveCardCost(run.combat!, btStab, def, run)).toBe(0);

    // End turn clears turnCostOverride without taking enemy HP damage -> cost rises to 3
    run.combat!.block = 200;
    run = endTurnAction(run, CONTENT_REGISTRY);
    const allCards = [
      ...run.combat!.hand,
      ...run.combat!.drawPile,
      ...run.combat!.discardPile,
    ];
    const btAfterTurn = allCards.find((c) => c.uid === 'ms_bt')!;
    expect(btAfterTurn.turnCostOverride).toBeUndefined();
    expect(run.combat!.hpLostCountThisCombat).toBe(3);
    expect(getEffectiveCardCost(run.combat!, btAfterTurn, def, run)).toBe(3);
  });

  it('displays liveCost > base cost with num-nerf styling in CardView.tsx when HP has been lost', () => {
    const run = startSilentCombat(79004);
    const def = CONTENT_REGISTRY.cards['si_masterful_stab'];
    const stab: CardInstance = { uid: 'ms_ui', defId: 'si_masterful_stab', upgrades: 0 };

    // At 0 HP loss: liveCost === 0 === r.cost -> no num-nerf, no num-boost
    const m0 = computeLiveCardMetrics(run, run.combat!, stab, def, run.combat!.enemies[0], CONTENT_REGISTRY);
    expect(m0.liveCost).toBe(0);
    const html0 = renderToStaticMarkup(
      createElement(CardView, { card: stab, def, liveMetrics: m0 }),
    );
    expect(html0).toContain('illus-cost-num');
    expect(html0).not.toContain('num-nerf');

    // After 2 HP losses: liveCost === 2 > r.cost (0) -> CardView applies num-nerf on cost gem
    run.combat!.hpLostCountThisCombat = 2;
    const m2 = computeLiveCardMetrics(run, run.combat!, stab, def, run.combat!.enemies[0], CONTENT_REGISTRY);
    expect(m2.liveCost).toBe(2);
    const html2 = renderToStaticMarkup(
      createElement(CardView, { card: stab, def, liveMetrics: m2 }),
    );
    expect(html2).toContain('class="illus-cost-num num-nerf"');
    expect(html2).toContain('>2<');

    // With Setup (freeUntilPlayed = true) overriding cost back to 0: no num-nerf
    const stabSetup: CardInstance = { ...stab, freeUntilPlayed: true };
    const mSetup = computeLiveCardMetrics(
      run,
      run.combat!,
      stabSetup,
      def,
      run.combat!.enemies[0],
      CONTENT_REGISTRY,
    );
    expect(mSetup.liveCost).toBe(0);
    const htmlSetup = renderToStaticMarkup(
      createElement(CardView, { card: stabSetup, def, liveMetrics: mSetup }),
    );
    expect(htmlSetup).not.toContain('num-nerf');
  });
});

describe('si_reflex (Reflex)', () => {
  it('defines canonical metadata (cost 0, target none, unplayable true), reward pool membership, and CardView rendering', () => {
    const def = CONTENT_REGISTRY.cards['si_reflex'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Reflex');
    expect(def.type).toBe('skill');
    expect(def.rarity).toBe('uncommon');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(0);
    expect(def.target).toBe('none');
    expect(def.unplayable).toBe(true);
    expect(def.effects).toEqual([]);
    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);

    const baseInst: CardInstance = { uid: 'rfx_meta_0', defId: 'si_reflex', upgrades: 0 };
    expect(canUpgradeCard(baseInst, def)).toBe(true);
    const resolvedBase = resolveCard(baseInst, def);
    expect(resolvedBase.name).toBe('Reflex');
    expect(resolvedBase.cost).toBe(0);
    expect(resolvedBase.target).toBe('none');
    expect(resolvedBase.unplayable).toBe(true);
    expect(resolvedBase.description).toBe(
      'Unplayable. If this card is discarded from your hand, draw 2 cards.',
    );

    const upgInst: CardInstance = { uid: 'rfx_meta_1', defId: 'si_reflex', upgrades: 1 };
    expect(canUpgradeCard(upgInst, def)).toBe(false);
    const resolvedUpg = resolveCard(upgInst, def);
    expect(resolvedUpg.name).toBe('Reflex+');
    expect(resolvedUpg.cost).toBe(0);
    expect(resolvedUpg.target).toBe('none');
    expect(resolvedUpg.unplayable).toBe(true);
    expect(resolvedUpg.description).toBe(
      'Unplayable. If this card is discarded from your hand, draw 3 cards.',
    );

    // CardView hides energy orb and marks card as unplayable
    const html = renderToStaticMarkup(createElement(CardView, { card: baseInst, def }));
    expect(html).toContain('unplayable');
    expect(html).not.toContain('illus-cost-gem');
  });

  it('remains unplayable in combat even with Energy, Corruption, Bullet Time, Setup, Medkit, or Blue Candle', () => {
    let run = startSilentCombat(80001);
    const combat = run.combat!;
    const def = CONTENT_REGISTRY.cards['si_reflex'];
    run.relics = [
      { defId: 'medkit', copies: 1, equipped: true },
      { defId: 'blue_candle', copies: 1, equipped: true },
    ];
    combat.energy = 5;
    combat.playerStatuses.corruption = 1;
    const reflex: CardInstance = {
      uid: 'rfx_unplay',
      defId: 'si_reflex',
      upgrades: 0,
      turnCostOverride: 0,
      freeUntilPlayed: true,
    };
    combat.hand = [reflex];
    expect(isCardPlayableInCombat(combat, reflex, CONTENT_REGISTRY, run)).toBe(false);

    const before = run;
    const afterAttempt = playCardAction(before, 'rfx_unplay', undefined, CONTENT_REGISTRY);
    expect(afterAttempt.combat!.hand.map((c) => c.uid)).toEqual(['rfx_unplay']);
    expect(afterAttempt.combat!.discardPile).toHaveLength(0);
    expect(afterAttempt.combat!.cardsPlayedThisTurn).toBe(0);
    expect(def.unplayable).toBe(true);
  });

  it('draws 2 (base) or 3 (upgraded) cards when discarded via Prepared or Concentrate', () => {
    // 1. Prepared (base) + Reflex (base) -> draws 1 from Prepared, discards Reflex -> draws 2 more
    let runPrep = startSilentCombat(80002);
    runPrep.combat!.drawPile = [
      { uid: 'p_d1', defId: 'si_strike', upgrades: 0 },
      { uid: 'p_d2', defId: 'si_defend', upgrades: 0 },
      { uid: 'p_d3', defId: 'si_slice', upgrades: 0 },
    ];
    runPrep.combat!.hand = [
      { uid: 'prep_0', defId: 'si_prepared', upgrades: 0 },
      { uid: 'rfx_b', defId: 'si_reflex', upgrades: 0 },
    ];
    runPrep = playCardAction(runPrep, 'prep_0', undefined, CONTENT_REGISTRY);
    expect(runPrep.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    // Hand currently has [rfx_b, p_d3]
    runPrep = resolveCombatChoiceAction(runPrep, ['rfx_b'], CONTENT_REGISTRY);
    expect(runPrep.combat!.pendingChoice).toBeNull();
    expect(runPrep.combat!.discardedThisTurn).toBe(1);
    expect(runPrep.combat!.hand.map((c) => c.uid)).toEqual(['p_d3', 'p_d2', 'p_d1']);
    expect(runPrep.combat!.discardPile.map((c) => c.uid)).toEqual(
      expect.arrayContaining(['rfx_b', 'prep_0']),
    );

    // 2. Prepared+ (upgraded) + Reflex+ (upgraded) -> draws 2, discards Reflex+ & filler -> draws 3
    let runPrepUpg = startSilentCombat(80003);
    runPrepUpg.combat!.drawPile = [
      { uid: 'pu_d1', defId: 'si_strike', upgrades: 0 },
      { uid: 'pu_d2', defId: 'si_defend', upgrades: 0 },
      { uid: 'pu_d3', defId: 'si_slice', upgrades: 0 },
      { uid: 'pu_d4', defId: 'si_deflect', upgrades: 0 },
      { uid: 'pu_d5', defId: 'si_neutralize', upgrades: 0 },
    ];
    runPrepUpg.combat!.hand = [
      { uid: 'prep_1', defId: 'si_prepared', upgrades: 1 },
      { uid: 'rfx_u', defId: 'si_reflex', upgrades: 1 },
      { uid: 'fill_1', defId: 'si_strike', upgrades: 0 },
    ];
    runPrepUpg = playCardAction(runPrepUpg, 'prep_1', undefined, CONTENT_REGISTRY);
    expect(runPrepUpg.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    runPrepUpg = resolveCombatChoiceAction(runPrepUpg, ['rfx_u', 'fill_1'], CONTENT_REGISTRY);
    expect(runPrepUpg.combat!.pendingChoice).toBeNull();
    expect(runPrepUpg.combat!.discardedThisTurn).toBe(2);
    // Prepared+ drew pu_d5, pu_d4; Reflex+ drew pu_d3, pu_d2, pu_d1
    expect(runPrepUpg.combat!.hand.map((c) => c.uid)).toEqual([
      'pu_d5',
      'pu_d4',
      'pu_d3',
      'pu_d2',
      'pu_d1',
    ]);

    // 3. Concentrate choice discard of Reflex+ -> draws 3 and grants +2 Energy
    let runConc = startSilentCombat(80004);
    runConc.combat!.energy = 0;
    runConc.combat!.drawPile = [
      { uid: 'c_d1', defId: 'si_strike', upgrades: 0 },
      { uid: 'c_d2', defId: 'si_defend', upgrades: 0 },
      { uid: 'c_d3', defId: 'si_slice', upgrades: 0 },
    ];
    runConc.combat!.hand = [
      { uid: 'conc_0', defId: 'si_concentrate', upgrades: 0 },
      { uid: 'rfx_cu', defId: 'si_reflex', upgrades: 1 },
      { uid: 'ck_1', defId: 'si_strike', upgrades: 0 },
      { uid: 'ck_2', defId: 'si_defend', upgrades: 0 },
      { uid: 'ck_3', defId: 'si_slice', upgrades: 0 },
    ];
    runConc = playCardAction(runConc, 'conc_0', undefined, CONTENT_REGISTRY);
    expect(runConc.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    runConc = resolveCombatChoiceAction(
      runConc,
      ['rfx_cu', 'ck_1', 'ck_2'],
      CONTENT_REGISTRY,
    );
    expect(runConc.combat!.energy).toBe(2);
    expect(runConc.combat!.discardedThisTurn).toBe(3);
    expect(runConc.combat!.hand.map((c) => c.uid)).toEqual(['ck_3', 'c_d3', 'c_d2', 'c_d1']);
  });

  it('triggers safely during Calculated Gamble and Storm of Steel without re-discarding drawn cards', () => {
    // 1. Calculated Gamble with base + upgraded Reflex in hand:
    // Snapshots 3 cards (rfx_0, rfx_1, cg_fill): Reflex draws 2 + Reflex+ draws 3 + Calculated Gamble draws 3 = 8 cards!
    let runCg = startSilentCombat(80005);
    runCg.combat!.drawPile = makeDummyCards('cg_draw', 8, 'si_strike');
    runCg.combat!.hand = [
      { uid: 'cg_card', defId: 'si_calculated_gamble', upgrades: 0 },
      { uid: 'rfx_0', defId: 'si_reflex', upgrades: 0 },
      { uid: 'rfx_1', defId: 'si_reflex', upgrades: 1 },
      { uid: 'cg_fill', defId: 'si_defend', upgrades: 0 },
    ];
    runCg = playCardAction(runCg, 'cg_card', undefined, CONTENT_REGISTRY);
    expect(runCg.combat!.pendingChoice).toBeNull();
    expect(runCg.combat!.discardedThisTurn).toBe(3);
    expect(runCg.combat!.hand).toHaveLength(8);
    expect(runCg.combat!.drawPile).toHaveLength(0);
    expect(runCg.combat!.discardPile.map((c) => c.uid)).toEqual(
      expect.arrayContaining(['rfx_0', 'rfx_1', 'cg_fill']),
    );
    expect(runCg.combat!.exhaustPile.map((c) => c.uid)).toEqual(['cg_card']);

    // 2. Storm of Steel with Reflex in hand: Reflex draws 2 cards, then Storm of Steel adds 1 Shiv per discarded card
    let runSos = startSilentCombat(80006);
    runSos.combat!.drawPile = [
      { uid: 'sos_d1', defId: 'si_defend', upgrades: 0 },
      { uid: 'sos_d2', defId: 'si_slice', upgrades: 0 },
    ];
    runSos.combat!.hand = [
      { uid: 'sos_card', defId: 'si_storm_of_steel', upgrades: 1 },
      { uid: 'sos_rfx', defId: 'si_reflex', upgrades: 0 },
      { uid: 'sos_f1', defId: 'si_strike', upgrades: 0 },
      { uid: 'sos_f2', defId: 'si_defend', upgrades: 0 },
    ];
    runSos = playCardAction(runSos, 'sos_card', undefined, CONTENT_REGISTRY);
    expect(runSos.combat!.discardedThisTurn).toBe(3);
    expect(runSos.combat!.hand).toHaveLength(5);
    expect(runSos.combat!.hand.slice(0, 2).map((c) => c.uid)).toEqual(['sos_d2', 'sos_d1']);
    const addedShivs = runSos.combat!.hand.slice(2);
    expect(addedShivs).toHaveLength(3);
    expect(addedShivs.every((c) => c.defId === 'shiv' && c.upgrades === 1)).toBe(true);

    // 3. Storm of Steel + Reflex respects MAX_HAND = 10 when Reflex draws + Shivs exceed 10
    let runSosCap = startSilentCombat(80007);
    runSosCap.combat!.drawPile = makeDummyCards('cap_d', 5, 'si_defend');
    runSosCap.combat!.hand = [
      { uid: 'sos_cap', defId: 'si_storm_of_steel', upgrades: 0 },
      { uid: 'sos_cap_rfx', defId: 'si_reflex', upgrades: 1 },
      ...makeDummyCards('sos_cap_f', 7, 'si_strike'),
    ];
    runSosCap = playCardAction(runSosCap, 'sos_cap', undefined, CONTENT_REGISTRY);
    expect(runSosCap.combat!.discardedThisTurn).toBe(8);
    expect(runSosCap.combat!.hand).toHaveLength(10);
    // 3 cards drawn by Reflex+ + 7 Shivs (8th Shiv skipped at MAX_HAND = 10)
    expect(runSosCap.combat!.hand.filter((c) => c.defId === 'shiv')).toHaveLength(7);
  });

  it('triggers on Gambling Chip (relic) discard, and does NOT trigger on end_turn, Scry, or Havoc exhaust', () => {
    // 1. Gambling Chip (source === 'relic'): discarding Reflex draws 2 (Reflex) + 1 (Gambling Chip) = 3 cards
    let runRelic = createNewRun('silent', 80008, CONTENT_REGISTRY);
    runRelic.hp = 999;
    runRelic.maxHp = 999;
    runRelic.relics = [{ defId: 'gambling_chip', copies: 1, equipped: true }];
    runRelic.deck = [
      { uid: 'gc_rfx', defId: 'si_reflex', upgrades: 0 },
      ...makeDummyCards('gc_dk', 11, 'si_strike'),
    ];
    runRelic = moveToNode(runRelic, findAdjacentMinionNode(runRelic), CONTENT_REGISTRY);
    expect(runRelic.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    if (!runRelic.combat!.hand.some((c) => c.uid === 'gc_rfx')) {
      const idx = runRelic.combat!.drawPile.findIndex((c) => c.uid === 'gc_rfx');
      const [rfx] = runRelic.combat!.drawPile.splice(idx, 1);
      const replaced = runRelic.combat!.hand.pop()!;
      runRelic.combat!.drawPile.push(replaced);
      runRelic.combat!.hand.push(rfx);
      runRelic.combat!.pendingChoice!.candidates = runRelic.combat!.hand.map((c) => ({ ...c }));
    }
    const drawBefore = runRelic.combat!.drawPile.length;
    const handBefore = runRelic.combat!.hand.length;
    runRelic = resolveCombatChoiceAction(runRelic, ['gc_rfx'], CONTENT_REGISTRY);
    expect(runRelic.combat!.pendingChoice).toBeNull();
    expect(runRelic.combat!.discardedThisTurn).toBe(1);
    // Removed 1 (gc_rfx), drew 2 (Reflex) + 1 (Gambling Chip) = net +2 hand size
    expect(runRelic.combat!.hand).toHaveLength(handBefore + 2);
    expect(runRelic.combat!.drawPile).toHaveLength(drawBefore - 3);
    expect(runRelic.combat!.discardPile.map((c) => c.uid)).toEqual(['gc_rfx']);

    // 2. End-of-turn discard (source === 'end_turn') must NOT trigger Reflex
    let runEot = startSilentCombat(80009);
    runEot.combat!.block = 200;
    runEot.combat!.drawPile = makeDummyCards('eot_d', 10, 'si_defend');
    runEot.combat!.hand = [
      { uid: 'eot_rfx', defId: 'si_reflex', upgrades: 1 },
      { uid: 'eot_s', defId: 'si_strike', upgrades: 0 },
    ];
    runEot = endTurnAction(runEot, CONTENT_REGISTRY);
    // Next turn draws normal 5 cards; Reflex+ did NOT draw 3 extra at end of turn
    expect(runEot.combat!.hand).toHaveLength(5);
    expect(runEot.combat!.log.some((l) => l.includes('Reflex drew'))).toBe(false);

    // 3. Scry discard (source === 'scry') from drawPile must NOT trigger Reflex
    let runScry = startSilentCombat(80010);
    runScry.combat!.drawPile = [
      { uid: 'scry_bottom', defId: 'si_strike', upgrades: 0 },
      { uid: 'scry_rfx', defId: 'si_reflex', upgrades: 1 },
    ];
    runScry.combat!.hand = [{ uid: 'scry_card', defId: 'wa_just_lucky', upgrades: 0 }];
    runScry = playCardAction(
      runScry,
      'scry_card',
      runScry.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(runScry.combat!.pendingChoice?.kind).toBe('scry');
    runScry = resolveCombatChoiceAction(runScry, ['scry_rfx'], CONTENT_REGISTRY);
    expect(runScry.combat!.pendingChoice).toBeNull();
    expect(runScry.combat!.hand).toHaveLength(0);
    expect(runScry.combat!.discardedThisTurn).toBe(0);
    expect(runScry.combat!.discardPile.map((c) => c.uid)).toContain('scry_rfx');

    // 4. Havoc exhausting unplayable Reflex from top of drawPile does NOT discard or draw
    let runHavoc = startSilentCombat(80011);
    runHavoc.combat!.drawPile = [
      { uid: 'hav_other', defId: 'si_defend', upgrades: 0 },
      { uid: 'hav_rfx', defId: 'si_reflex', upgrades: 0 },
    ];
    runHavoc.combat!.hand = [{ uid: 'hav_card', defId: 'ic_havoc', upgrades: 0 }];
    runHavoc = playCardAction(runHavoc, 'hav_card', undefined, CONTENT_REGISTRY);
    expect(runHavoc.combat!.hand).toHaveLength(0);
    expect(runHavoc.combat!.discardedThisTurn).toBe(0);
    expect(runHavoc.combat!.exhaustPile.map((c) => c.uid)).toContain('hav_rfx');
  });

  it('respects no_draw, MAX_HAND = 10, and empty drawPile reshuffle edge cases', () => {
    // 1. no_draw prevents Reflex from drawing while still counting the discard and triggering Tough Bandages
    let runNoDraw = startSilentCombat(80012);
    runNoDraw.relics = [{ defId: 'tough_bandages', copies: 1, equipped: true }];
    runNoDraw.combat!.playerStatuses.no_draw = 1;
    runNoDraw.combat!.block = 0;
    runNoDraw.combat!.drawPile = makeDummyCards('nd_d', 5, 'si_strike');
    runNoDraw.combat!.hand = [
      { uid: 'nd_conc', defId: 'si_concentrate', upgrades: 0 },
      { uid: 'nd_rfx', defId: 'si_reflex', upgrades: 1 },
    ];
    runNoDraw = playCardAction(runNoDraw, 'nd_conc', undefined, CONTENT_REGISTRY);
    expect(runNoDraw.combat!.hand).toHaveLength(0);
    expect(runNoDraw.combat!.drawPile).toHaveLength(5);
    expect(runNoDraw.combat!.discardedThisTurn).toBe(1);
    expect(runNoDraw.combat!.block).toBe(3); // Tough Bandages still triggered
    expect(runNoDraw.combat!.energy).toBe(7); // 5 + 2 from Concentrate

    // 2. MAX_HAND = 10 cap: 10 cards in hand -> Survivor played (9) -> Reflex+ discarded (8) -> draws only 2 of 3
    let runCap = startSilentCombat(80013);
    runCap.combat!.drawPile = makeDummyCards('hc_d', 5, 'si_defend');
    runCap.combat!.hand = [
      { uid: 'hc_surv', defId: 'si_survivor', upgrades: 0 },
      { uid: 'hc_rfx', defId: 'si_reflex', upgrades: 1 },
      ...makeDummyCards('hc_fill', 8, 'si_strike'),
    ];
    runCap = playCardAction(runCap, 'hc_surv', undefined, CONTENT_REGISTRY);
    expect(runCap.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    runCap = resolveCombatChoiceAction(runCap, ['hc_rfx'], CONTENT_REGISTRY);
    // 10 - 1 (Survivor) - 1 (Reflex+) = 8 -> Reflex+ tries to draw 3, capped at 10 (only 2 drawn!)
    expect(runCap.combat!.hand).toHaveLength(10);
    expect(runCap.combat!.drawPile).toHaveLength(3);

    // 3. Empty drawPile triggers reshuffle of discardPile (including Reflex if needed) cleanly
    let runReshuffle = startSilentCombat(80014);
    runReshuffle.combat!.drawPile = [];
    runReshuffle.combat!.discardPile = [{ uid: 'rs_d1', defId: 'si_defend', upgrades: 0 }];
    runReshuffle.combat!.hand = [
      { uid: 'rs_conc', defId: 'si_concentrate', upgrades: 0 },
      { uid: 'rs_rfx', defId: 'si_reflex', upgrades: 0 },
    ];
    runReshuffle = playCardAction(runReshuffle, 'rs_conc', undefined, CONTENT_REGISTRY);
    expect(runReshuffle.combat!.hand.map((c) => c.uid)).toEqual(
      expect.arrayContaining(['rs_d1', 'rs_rfx']),
    );
    expect(runReshuffle.combat!.discardPile.map((c) => c.uid)).toEqual(['rs_conc']);
  });
});

describe('si_tactician (Tactician)', () => {
  it('defines canonical metadata (cost 0, target none, unplayable true), reward pool membership, and CardView rendering', () => {
    const def = CONTENT_REGISTRY.cards['si_tactician'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Tactician');
    expect(def.type).toBe('skill');
    expect(def.rarity).toBe('uncommon');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(0);
    expect(def.target).toBe('none');
    expect(def.unplayable).toBe(true);
    expect(def.effects).toEqual([]);
    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);

    const baseInst: CardInstance = { uid: 'tac_meta_0', defId: 'si_tactician', upgrades: 0 };
    expect(canUpgradeCard(baseInst, def)).toBe(true);
    const resolvedBase = resolveCard(baseInst, def);
    expect(resolvedBase.name).toBe('Tactician');
    expect(resolvedBase.cost).toBe(0);
    expect(resolvedBase.target).toBe('none');
    expect(resolvedBase.unplayable).toBe(true);
    expect(resolvedBase.description).toBe(
      'Unplayable. If this card is discarded from your hand, gain 1 Energy.',
    );

    const upgInst: CardInstance = { uid: 'tac_meta_1', defId: 'si_tactician', upgrades: 1 };
    expect(canUpgradeCard(upgInst, def)).toBe(false);
    const resolvedUpg = resolveCard(upgInst, def);
    expect(resolvedUpg.name).toBe('Tactician+');
    expect(resolvedUpg.cost).toBe(0);
    expect(resolvedUpg.target).toBe('none');
    expect(resolvedUpg.unplayable).toBe(true);
    expect(resolvedUpg.description).toBe(
      'Unplayable. If this card is discarded from your hand, gain 2 Energy.',
    );

    const html = renderToStaticMarkup(createElement(CardView, { card: baseInst, def }));
    expect(html).toContain('unplayable');
    expect(html).not.toContain('illus-cost-gem');
  });

  it('remains unplayable in combat even with Energy, Corruption, Bullet Time, Setup, Medkit, or Blue Candle', () => {
    let run = startSilentCombat(81001);
    const combat = run.combat!;
    const def = CONTENT_REGISTRY.cards['si_tactician'];
    run.relics = [
      { defId: 'medkit', copies: 1, equipped: true },
      { defId: 'blue_candle', copies: 1, equipped: true },
    ];
    combat.energy = 5;
    combat.playerStatuses.corruption = 1;
    const tactician: CardInstance = {
      uid: 'tac_unplay',
      defId: 'si_tactician',
      upgrades: 0,
      turnCostOverride: 0,
      freeUntilPlayed: true,
    };
    combat.hand = [tactician];
    expect(isCardPlayableInCombat(combat, tactician, CONTENT_REGISTRY, run)).toBe(false);

    const afterAttempt = playCardAction(run, 'tac_unplay', undefined, CONTENT_REGISTRY);
    expect(afterAttempt.combat!.hand.map((c) => c.uid)).toEqual(['tac_unplay']);
    expect(afterAttempt.combat!.discardPile).toHaveLength(0);
    expect(afterAttempt.combat!.cardsPlayedThisTurn).toBe(0);
    expect(afterAttempt.combat!.energy).toBe(5);
    expect(def.unplayable).toBe(true);
  });

  it('gains 1 (base) or 2 (upgraded) Energy when discarded via Survivor, Prepared, or Dagger Throw', () => {
    // 1. Survivor (1 cost) + base Tactician (0 energy remaining before discard -> 1 energy after discard)
    let runSurv = startSilentCombat(81002);
    runSurv.combat!.energy = 1;
    runSurv.combat!.hand = [
      { uid: 'surv_0', defId: 'si_survivor', upgrades: 0 },
      { uid: 'tac_b', defId: 'si_tactician', upgrades: 0 },
      { uid: 'strike_wait', defId: 'si_strike', upgrades: 0 },
    ];
    runSurv = playCardAction(runSurv, 'surv_0', undefined, CONTENT_REGISTRY);
    expect(runSurv.combat!.energy).toBe(0);
    expect(runSurv.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    runSurv = resolveCombatChoiceAction(runSurv, ['tac_b'], CONTENT_REGISTRY);
    expect(runSurv.combat!.pendingChoice).toBeNull();
    expect(runSurv.combat!.energy).toBe(1);
    expect(runSurv.combat!.discardedThisTurn).toBe(1);
    expect(runSurv.combat!.discardPile.map((c) => c.uid)).toEqual(
      expect.arrayContaining(['tac_b', 'surv_0']),
    );
    expect(runSurv.combat!.log).toContain('Tactician gained +1 Energy!');
    expect(
      isCardPlayableInCombat(
        runSurv.combat!,
        runSurv.combat!.hand.find((c) => c.uid === 'strike_wait')!,
        CONTENT_REGISTRY,
        runSurv,
      ),
    ).toBe(true);

    // 2. Prepared+ discarding both base Tactician and Tactician+ grants +3 Energy total
    let runPrep = startSilentCombat(81003);
    runPrep.combat!.energy = 0;
    runPrep.combat!.drawPile = [
      { uid: 'tp_d1', defId: 'si_strike', upgrades: 0 },
      { uid: 'tp_d2', defId: 'si_dash', upgrades: 0 },
    ];
    runPrep.combat!.hand = [
      { uid: 'prep_u', defId: 'si_prepared', upgrades: 1 },
      { uid: 'tac_0', defId: 'si_tactician', upgrades: 0 },
      { uid: 'tac_1', defId: 'si_tactician', upgrades: 1 },
    ];
    runPrep = playCardAction(runPrep, 'prep_u', undefined, CONTENT_REGISTRY);
    expect(runPrep.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    runPrep = resolveCombatChoiceAction(runPrep, ['tac_0', 'tac_1'], CONTENT_REGISTRY);
    expect(runPrep.combat!.energy).toBe(3);
    expect(runPrep.combat!.discardedThisTurn).toBe(2);
    expect(runPrep.combat!.log).toContain('Tactician gained +1 Energy!');
    expect(runPrep.combat!.log).toContain('Tactician gained +2 Energy!');

    // 3. Dagger Throw discarding Tactician+ grants +2 Energy and makes a 2-cost card playable
    let runDt = startSilentCombat(81004);
    runDt.combat!.energy = 1;
    runDt.combat!.drawPile = [{ uid: 'dt_draw', defId: 'si_dash', upgrades: 0 }];
    runDt.combat!.hand = [
      { uid: 'dt_0', defId: 'si_dagger_throw', upgrades: 0 },
      { uid: 'dt_tac', defId: 'si_tactician', upgrades: 1 },
    ];
    runDt = playCardAction(runDt, 'dt_0', runDt.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runDt.combat!.energy).toBe(0);
    expect(runDt.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    runDt = resolveCombatChoiceAction(runDt, ['dt_tac'], CONTENT_REGISTRY);
    expect(runDt.combat!.energy).toBe(2);
    expect(runDt.combat!.hand.map((c) => c.uid)).toEqual(['dt_draw']);
    expect(
      isCardPlayableInCombat(runDt.combat!, runDt.combat!.hand[0], CONTENT_REGISTRY, runDt),
    ).toBe(true);
  });

  it('triggers on All-Out Attack, Calculated Gamble, and Storm of Steel discards (and pairs with Reflex)', () => {
    // 1. All-Out Attack random discard hitting Tactician+ -> +2 Energy
    let runAoa = startSilentCombat(81005);
    runAoa.combat!.energy = 1;
    runAoa.combat!.hand = [
      { uid: 'aoa_0', defId: 'si_all_out_attack', upgrades: 0 },
      { uid: 'aoa_tac', defId: 'si_tactician', upgrades: 1 },
    ];
    runAoa = playCardAction(runAoa, 'aoa_0', undefined, CONTENT_REGISTRY);
    expect(runAoa.combat!.energy).toBe(2);
    expect(runAoa.combat!.discardedThisTurn).toBe(1);
    expect(runAoa.combat!.discardPile.map((c) => c.uid)).toEqual(
      expect.arrayContaining(['aoa_tac', 'aoa_0']),
    );

    // 2. Calculated Gamble discarding Tactician, Tactician+, and Reflex -> +3 Energy and draws 5 cards total
    let runCg = startSilentCombat(81006);
    runCg.combat!.energy = 0;
    runCg.combat!.drawPile = makeDummyCards('cg_tac_d', 5, 'si_strike');
    runCg.combat!.hand = [
      { uid: 'cg_u', defId: 'si_calculated_gamble', upgrades: 1 },
      { uid: 'cg_t0', defId: 'si_tactician', upgrades: 0 },
      { uid: 'cg_t1', defId: 'si_tactician', upgrades: 1 },
      { uid: 'cg_rfx', defId: 'si_reflex', upgrades: 0 },
    ];
    runCg = playCardAction(runCg, 'cg_u', undefined, CONTENT_REGISTRY);
    expect(runCg.combat!.energy).toBe(3);
    expect(runCg.combat!.discardedThisTurn).toBe(3);
    expect(runCg.combat!.hand).toHaveLength(5);
    expect(runCg.combat!.drawPile).toHaveLength(0);
    expect(runCg.combat!.discardPile.map((c) => c.uid)).toEqual(
      expect.arrayContaining(['cg_t0', 'cg_t1', 'cg_rfx', 'cg_u']),
    );

    // 3. Storm of Steel discarding Tactician+ -> +2 Energy net (+1 after 1-cost Storm) and adds Shivs
    let runSos = startSilentCombat(81007);
    runSos.combat!.energy = 1;
    runSos.combat!.hand = [
      { uid: 'sos_0', defId: 'si_storm_of_steel', upgrades: 0 },
      { uid: 'sos_t1', defId: 'si_tactician', upgrades: 1 },
      { uid: 'sos_fill', defId: 'si_defend', upgrades: 0 },
    ];
    runSos = playCardAction(runSos, 'sos_0', undefined, CONTENT_REGISTRY);
    expect(runSos.combat!.energy).toBe(2);
    expect(runSos.combat!.discardedThisTurn).toBe(2);
    expect(runSos.combat!.hand).toHaveLength(2);
    expect(runSos.combat!.hand.every((c) => c.defId === 'shiv')).toBe(true);
  });

  it('triggers on Gambling Chip (relic) discard with Tough Bandages, and does NOT trigger on end_turn, Scry, or Havoc exhaust', () => {
    // 1. Gambling Chip (source === 'relic'): discarding Tactician+ grants +2 Energy and triggers Tough Bandages
    let runRelic = createNewRun('silent', 81008, CONTENT_REGISTRY);
    runRelic.hp = 999;
    runRelic.maxHp = 999;
    runRelic.relics = [
      { defId: 'gambling_chip', copies: 1, equipped: true },
      { defId: 'tough_bandages', copies: 1, equipped: true },
    ];
    runRelic.deck = [
      { uid: 'gc_tac', defId: 'si_tactician', upgrades: 1 },
      ...makeDummyCards('gc_dk', 11, 'si_strike'),
    ];
    runRelic = moveToNode(runRelic, findAdjacentMinionNode(runRelic), CONTENT_REGISTRY);
    expect(runRelic.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    if (!runRelic.combat!.hand.some((c) => c.uid === 'gc_tac')) {
      const idx = runRelic.combat!.drawPile.findIndex((c) => c.uid === 'gc_tac');
      const [tac] = runRelic.combat!.drawPile.splice(idx, 1);
      const replaced = runRelic.combat!.hand.pop()!;
      runRelic.combat!.drawPile.push(replaced);
      runRelic.combat!.hand.push(tac);
      runRelic.combat!.pendingChoice!.candidates = runRelic.combat!.hand.map((c) => ({ ...c }));
    }
    const energyBefore = runRelic.combat!.energy;
    const blockBefore = runRelic.combat!.block;
    runRelic = resolveCombatChoiceAction(runRelic, ['gc_tac'], CONTENT_REGISTRY);
    expect(runRelic.combat!.pendingChoice).toBeNull();
    expect(runRelic.combat!.energy).toBe(energyBefore + 2);
    expect(runRelic.combat!.block).toBe(blockBefore + 3);
    expect(runRelic.combat!.discardedThisTurn).toBe(1);
    expect(runRelic.combat!.discardPile.map((c) => c.uid)).toEqual(['gc_tac']);

    // 2. End-of-turn discard (source === 'end_turn') must NOT trigger Tactician
    let runEot = startSilentCombat(81009);
    runEot.combat!.block = 200;
    runEot.combat!.drawPile = makeDummyCards('eot_d', 10, 'si_defend');
    runEot.combat!.hand = [
      { uid: 'eot_tac', defId: 'si_tactician', upgrades: 1 },
      { uid: 'eot_s', defId: 'si_strike', upgrades: 0 },
    ];
    runEot = endTurnAction(runEot, CONTENT_REGISTRY);
    expect(runEot.combat!.energy).toBe(3);
    expect(runEot.combat!.log.some((l) => l.includes('Tactician gained'))).toBe(false);

    // 3. Scry discard (source === 'scry') from drawPile must NOT trigger Tactician
    let runScry = startSilentCombat(81010);
    runScry.combat!.energy = 1;
    runScry.combat!.drawPile = [
      { uid: 'scry_bottom', defId: 'si_strike', upgrades: 0 },
      { uid: 'scry_tac', defId: 'si_tactician', upgrades: 1 },
    ];
    runScry.combat!.hand = [{ uid: 'scry_card', defId: 'wa_just_lucky', upgrades: 0 }];
    runScry = playCardAction(
      runScry,
      'scry_card',
      runScry.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(runScry.combat!.pendingChoice?.kind).toBe('scry');
    runScry = resolveCombatChoiceAction(runScry, ['scry_tac'], CONTENT_REGISTRY);
    expect(runScry.combat!.pendingChoice).toBeNull();
    expect(runScry.combat!.energy).toBe(1);
    expect(runScry.combat!.discardedThisTurn).toBe(0);
    expect(runScry.combat!.discardPile.map((c) => c.uid)).toContain('scry_tac');

    // 4. Havoc exhausting unplayable Tactician from top of drawPile does NOT discard or grant Energy
    let runHavoc = startSilentCombat(81011);
    runHavoc.combat!.energy = 2;
    runHavoc.combat!.drawPile = [
      { uid: 'hav_other', defId: 'si_defend', upgrades: 0 },
      { uid: 'hav_tac', defId: 'si_tactician', upgrades: 1 },
    ];
    runHavoc.combat!.hand = [{ uid: 'hav_card', defId: 'ic_havoc', upgrades: 0 }];
    runHavoc = playCardAction(runHavoc, 'hav_card', undefined, CONTENT_REGISTRY);
    expect(runHavoc.combat!.energy).toBe(1);
    expect(runHavoc.combat!.discardedThisTurn).toBe(0);
    expect(runHavoc.combat!.exhaustPile.map((c) => c.uid)).toContain('hav_tac');
  });
});

describe('si_setup (Setup)', () => {
  it('defines canonical metadata (cost 1 -> 0 upgraded, choose_setup_to_draw_top) and reward pool membership', () => {
    const def = CONTENT_REGISTRY.cards['si_setup'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Setup');
    expect(def.type).toBe('skill');
    expect(def.rarity).toBe('uncommon');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(1);
    expect(def.target).toBe('self');
    expect(def.effects).toEqual([{ kind: 'choose_setup_to_draw_top', count: 1 }]);
    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);

    const baseInst: CardInstance = { uid: 'setup_meta_0', defId: 'si_setup', upgrades: 0 };
    expect(canUpgradeCard(baseInst, def)).toBe(true);
    const resolvedBase = resolveCard(baseInst, def);
    expect(resolvedBase.name).toBe('Setup');
    expect(resolvedBase.cost).toBe(1);
    expect(resolvedBase.description).toBe(
      'Place a card in your hand on top of your draw pile. It costs 0 until it is played.',
    );

    const upgInst: CardInstance = { uid: 'setup_meta_1', defId: 'si_setup', upgrades: 1 };
    expect(canUpgradeCard(upgInst, def)).toBe(false);
    const resolvedUpg = resolveCard(upgInst, def);
    expect(resolvedUpg.name).toBe('Setup+');
    expect(resolvedUpg.cost).toBe(0);
    expect(resolvedUpg.effects).toEqual([{ kind: 'choose_setup_to_draw_top', count: 1 }]);
  });

  it('prompts setup_from_hand when hand has >1 other card, places chosen card on top of drawPile with freeUntilPlayed, and upgrades cost to 0', () => {
    // Base Setup (cost 1)
    let run = startSilentCombat(82001);
    run.combat!.energy = 3;
    run.combat!.drawPile = [{ uid: 'under_card', defId: 'si_strike', upgrades: 0 }];
    run.combat!.hand = [
      { uid: 'setup_base', defId: 'si_setup', upgrades: 0 },
      { uid: 'target_wf', defId: 'si_wraith_form', upgrades: 0 },
      { uid: 'other_def', defId: 'si_defend', upgrades: 0 },
    ];

    run = playCardAction(run, 'setup_base', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(2);
    expect(run.combat!.pendingChoice?.kind).toBe('setup_from_hand');
    expect(run.combat!.pendingChoice?.minSelect).toBe(1);
    expect(run.combat!.pendingChoice?.maxSelect).toBe(1);
    expect(run.combat!.pendingChoice?.candidates.map((c) => c.uid)).toEqual([
      'target_wf',
      'other_def',
    ]);

    run = resolveCombatChoiceAction(run, ['target_wf'], CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.hand.map((c) => c.uid)).toEqual(['other_def']);
    expect(run.combat!.discardPile.map((c) => c.uid)).toEqual(['setup_base']);
    // Top of drawPile is the end of the array (popped first by drawCards)
    expect(run.combat!.drawPile.map((c) => c.uid)).toEqual(['under_card', 'target_wf']);
    const topCard = run.combat!.drawPile[run.combat!.drawPile.length - 1];
    expect(topCard.freeUntilPlayed).toBe(true);
    expect(getEffectiveCardCost(run.combat!, topCard, CONTENT_REGISTRY.cards['si_wraith_form'], run)).toBe(0);

    // Upgraded Setup+ costs 0 Energy and draws target card first when drawing
    let runUpg = startSilentCombat(82002);
    runUpg.combat!.energy = 1;
    runUpg.combat!.drawPile = [{ uid: 'upg_under', defId: 'si_defend', upgrades: 0 }];
    runUpg.combat!.hand = [
      { uid: 'setup_upg', defId: 'si_setup', upgrades: 1 },
      { uid: 'upg_dash', defId: 'si_dash', upgrades: 0 },
      { uid: 'upg_qs', defId: 'si_quick_slash', upgrades: 0 },
    ];
    runUpg = playCardAction(runUpg, 'setup_upg', undefined, CONTENT_REGISTRY);
    expect(runUpg.combat!.energy).toBe(1);
    expect(runUpg.combat!.pendingChoice?.kind).toBe('setup_from_hand');
    runUpg = resolveCombatChoiceAction(runUpg, ['upg_dash'], CONTENT_REGISTRY);
    expect(runUpg.combat!.pendingChoice).toBeNull();
    // Quick Slash (1 cost) draws top of drawPile -> upg_dash with cost 0!
    runUpg = playCardAction(
      runUpg,
      'upg_qs',
      runUpg.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(runUpg.combat!.energy).toBe(0);
    const drawnDash = runUpg.combat!.hand.find((c) => c.uid === 'upg_dash')!;
    expect(drawnDash).toBeDefined();
    expect(drawnDash.freeUntilPlayed).toBe(true);
    expect(isCardPlayableInCombat(runUpg.combat!, drawnDash, CONTENT_REGISTRY, runUpg)).toBe(true);
    runUpg = playCardAction(
      runUpg,
      'upg_dash',
      runUpg.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(runUpg.combat!.block).toBe(10);
  });

  it('auto-picks cleanly with 1 remaining card in hand and is a safe no-op when hand is empty', () => {
    // 1 remaining card -> auto-picks without pendingChoice
    let runOne = startSilentCombat(82003);
    runOne.combat!.energy = 2;
    runOne.combat!.drawPile = [{ uid: 'one_under', defId: 'si_strike', upgrades: 0 }];
    runOne.combat!.hand = [
      { uid: 'setup_one', defId: 'si_setup', upgrades: 0 },
      { uid: 'only_card', defId: 'si_predator', upgrades: 0 },
    ];
    runOne = playCardAction(runOne, 'setup_one', undefined, CONTENT_REGISTRY);
    expect(runOne.combat!.pendingChoice).toBeNull();
    expect(runOne.combat!.energy).toBe(1);
    expect(runOne.combat!.hand).toHaveLength(0);
    expect(runOne.combat!.discardPile.map((c) => c.uid)).toEqual(['setup_one']);
    expect(runOne.combat!.drawPile.map((c) => c.uid)).toEqual(['one_under', 'only_card']);
    expect(runOne.combat!.drawPile[1].freeUntilPlayed).toBe(true);

    // Empty hand (only Setup in hand) -> safe no-op
    let runEmpty = startSilentCombat(82004);
    runEmpty.combat!.energy = 2;
    runEmpty.combat!.drawPile = [{ uid: 'empty_under', defId: 'si_strike', upgrades: 0 }];
    runEmpty.combat!.hand = [{ uid: 'setup_empty', defId: 'si_setup', upgrades: 0 }];
    runEmpty = playCardAction(runEmpty, 'setup_empty', undefined, CONTENT_REGISTRY);
    expect(runEmpty.combat!.pendingChoice).toBeNull();
    expect(runEmpty.combat!.energy).toBe(1);
    expect(runEmpty.combat!.hand).toHaveLength(0);
    expect(runEmpty.combat!.drawPile.map((c) => c.uid)).toEqual(['empty_under']);
    expect(runEmpty.combat!.discardPile.map((c) => c.uid)).toEqual(['setup_empty']);
  });

  it('keeps cost at 0 across multiple turns and reshuffles until played, then resets cost after play', () => {
    let run = startSilentCombat(82005);
    run.combat!.block = 200;
    run.combat!.energy = 3;
    // Pad drawPile so drawing 5 next turn still pulls 'setup_pred' (top) first
    run.combat!.drawPile = [
      { uid: 't_d1', defId: 'si_defend', upgrades: 0 },
      { uid: 't_d2', defId: 'si_defend', upgrades: 0 },
      { uid: 't_d3', defId: 'si_defend', upgrades: 0 },
      { uid: 't_d4', defId: 'si_defend', upgrades: 0 },
    ];
    run.combat!.hand = [
      { uid: 'setup_turn', defId: 'si_setup', upgrades: 1 },
      { uid: 'setup_pred', defId: 'si_predator', upgrades: 0 },
    ];

    // Turn 1: Setup+ auto-picks Predator (cost 2) onto top of drawPile
    run = playCardAction(run, 'setup_turn', undefined, CONTENT_REGISTRY);
    expect(run.combat!.drawPile[run.combat!.drawPile.length - 1].uid).toBe('setup_pred');

    // End Turn 1 -> Turn 2 draws setup_pred; verify cost is still 0 (and CardView shows liveCost=0 boost)
    run = endTurnAction(run, CONTENT_REGISTRY);
    let predInHand = run.combat!.hand.find((c) => c.uid === 'setup_pred')!;
    expect(predInHand).toBeDefined();
    expect(predInHand.freeUntilPlayed).toBe(true);
    const predDef = CONTENT_REGISTRY.cards['si_predator'];
    expect(getEffectiveCardCost(run.combat!, predInHand, predDef, run)).toBe(0);
    const live = computeLiveCardMetrics(run, run.combat!, predInHand, predDef, null, CONTENT_REGISTRY);
    expect(live.liveCost).toBe(0);
    const html = renderToStaticMarkup(
      createElement(CardView, { card: predInHand, def: predDef, liveMetrics: live }),
    );
    expect(html).toContain('num-boost');

    // End Turn 2 WITHOUT playing setup_pred: it discards and reshuffles, keeping freeUntilPlayed = true
    run.combat!.block = 200;
    run = endTurnAction(run, CONTENT_REGISTRY);
    const predAnywhere =
      run.combat!.hand.find((c) => c.uid === 'setup_pred') ??
      run.combat!.drawPile.find((c) => c.uid === 'setup_pred') ??
      run.combat!.discardPile.find((c) => c.uid === 'setup_pred')!;
    expect(predAnywhere).toBeDefined();
    expect(predAnywhere.freeUntilPlayed).toBe(true);
    expect(getEffectiveCardCost(run.combat!, predAnywhere, predDef, run)).toBe(0);

    // Move to hand if in pile, play it for 0 Energy, and verify freeUntilPlayed clears and cost resets to 2!
    if (!run.combat!.hand.some((c) => c.uid === 'setup_pred')) {
      for (const pile of [run.combat!.drawPile, run.combat!.discardPile]) {
        const i = pile.findIndex((c) => c.uid === 'setup_pred');
        if (i >= 0) {
          run.combat!.hand.push(pile.splice(i, 1)[0]);
          break;
        }
      }
    }
    const energyBeforePlay = run.combat!.energy;
    run = playCardAction(
      run,
      'setup_pred',
      run.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(run.combat!.energy).toBe(energyBeforePlay);
    const playedPred = run.combat!.discardPile.find((c) => c.uid === 'setup_pred')!;
    expect(playedPred).toBeDefined();
    expect(playedPred.freeUntilPlayed).toBeUndefined();
    expect(getEffectiveCardCost(run.combat!, playedPred, predDef, run)).toBe(2);
  });

  it('overrides Snecko Eye and Masterful Stab until played, and works with Burst and Corruption', () => {
    // 1. Snecko Eye (confused) & Masterful Stab: Setup keeps cost 0 until played, then reverts
    let runSnecko = startSilentCombat(82006);
    runSnecko.combat!.energy = 1;
    runSnecko.combat!.playerStatuses.confused = 1;
    runSnecko.combat!.hpLostCountThisCombat = 3;
    runSnecko.combat!.drawPile = [];
    runSnecko.combat!.hand = [
      { uid: 'snk_setup', defId: 'si_setup', upgrades: 1 },
      { uid: 'snk_stab', defId: 'si_masterful_stab', upgrades: 0, combatCostOverride: 3 },
      { uid: 'snk_draw', defId: 'si_backflip', upgrades: 0, turnCostOverride: 0 },
    ];
    runSnecko = playCardAction(runSnecko, 'snk_setup', undefined, CONTENT_REGISTRY);
    runSnecko = resolveCombatChoiceAction(runSnecko, ['snk_stab'], CONTENT_REGISTRY);
    // Draw snk_stab back via Backflip while Confused is active
    runSnecko = playCardAction(runSnecko, 'snk_draw', undefined, CONTENT_REGISTRY);
    const drawnStab = runSnecko.combat!.hand.find((c) => c.uid === 'snk_stab')!;
    expect(drawnStab.freeUntilPlayed).toBe(true);
    const stabDef = CONTENT_REGISTRY.cards['si_masterful_stab'];
    expect(getEffectiveCardCost(runSnecko.combat!, drawnStab, stabDef, runSnecko)).toBe(0);
    runSnecko = playCardAction(
      runSnecko,
      'snk_stab',
      runSnecko.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    const playedStab = runSnecko.combat!.discardPile.find((c) => c.uid === 'snk_stab')!;
    expect(playedStab.freeUntilPlayed).toBeUndefined();
    expect(getEffectiveCardCost(runSnecko.combat!, playedStab, stabDef, runSnecko)).toBe(
      (playedStab.combatCostOverride ?? 0) + 3,
    );

    // 2. Burst + Setup: plays twice (first prompts, second auto-picks when 2 cards in hand -> LIFO draw order)
    let runBurst = startSilentCombat(82007);
    runBurst.combat!.energy = 3;
    runBurst.combat!.playerStatuses.burst = 1;
    runBurst.combat!.drawPile = [];
    runBurst.combat!.hand = [
      { uid: 'b_setup', defId: 'si_setup', upgrades: 1 },
      { uid: 'b_c1', defId: 'si_dash', upgrades: 0 },
      { uid: 'b_c2', defId: 'si_predator', upgrades: 0 },
    ];
    runBurst = playCardAction(runBurst, 'b_setup', undefined, CONTENT_REGISTRY);
    expect(runBurst.combat!.pendingChoice?.kind).toBe('setup_from_hand');
    runBurst = resolveCombatChoiceAction(runBurst, ['b_c1'], CONTENT_REGISTRY);
    // Second copy auto-picked b_c2 cleanly and finalized Setup
    expect(runBurst.combat!.pendingChoice).toBeNull();
    expect(runBurst.combat!.hand).toHaveLength(0);
    expect(runBurst.combat!.discardPile.map((c) => c.uid)).toEqual(['b_setup']);
    expect(runBurst.combat!.drawPile.map((c) => c.uid)).toEqual(['b_c1', 'b_c2']);
    expect(runBurst.combat!.drawPile[0].freeUntilPlayed).toBe(true);
    expect(runBurst.combat!.drawPile[1].freeUntilPlayed).toBe(true);

    // 3. Corruption: Setup costs 0 and exhausts while still placing chosen card on top with freeUntilPlayed
    let runCorr = startSilentCombat(82008);
    runCorr.combat!.energy = 0;
    runCorr.combat!.playerStatuses.corruption = 1;
    runCorr.combat!.drawPile = [];
    runCorr.combat!.hand = [
      { uid: 'c_setup', defId: 'si_setup', upgrades: 0 },
      { uid: 'c_atk', defId: 'si_eviscerate', upgrades: 0 },
    ];
    expect(
      isCardPlayableInCombat(runCorr.combat!, runCorr.combat!.hand[0], CONTENT_REGISTRY, runCorr),
    ).toBe(true);
    runCorr = playCardAction(runCorr, 'c_setup', undefined, CONTENT_REGISTRY);
    expect(runCorr.combat!.exhaustPile.map((c) => c.uid)).toEqual(['c_setup']);
    expect(runCorr.combat!.drawPile.map((c) => c.uid)).toEqual(['c_atk']);
    expect(runCorr.combat!.drawPile[0].freeUntilPlayed).toBe(true);
  });

  it('clears freeUntilPlayed when Havoc plays a Setup card (direct or sub-choice) before Exhume, but keeps it if restricted', () => {
    // 1. Direct Havoc play of Setup-placed Dash -> clears freeUntilPlayed so Exhume restores cost 2
    let runHavDirect = startSilentCombat(82009);
    runHavDirect.combat!.energy = 3;
    runHavDirect.combat!.drawPile = [];
    runHavDirect.combat!.hand = [
      { uid: 'hd_setup', defId: 'si_setup', upgrades: 1 },
      { uid: 'hd_dash', defId: 'si_dash', upgrades: 0 },
      { uid: 'hd_havoc', defId: 'ic_havoc', upgrades: 0 },
      { uid: 'hd_exhume', defId: 'ic_exhume', upgrades: 0 },
    ];
    runHavDirect = playCardAction(runHavDirect, 'hd_setup', undefined, CONTENT_REGISTRY);
    runHavDirect = resolveCombatChoiceAction(runHavDirect, ['hd_dash'], CONTENT_REGISTRY);
    runHavDirect = playCardAction(runHavDirect, 'hd_havoc', undefined, CONTENT_REGISTRY);
    const exhaustedDash = runHavDirect.combat!.exhaustPile.find((c) => c.uid === 'hd_dash')!;
    expect(exhaustedDash).toBeDefined();
    expect(exhaustedDash.freeUntilPlayed).toBeUndefined();
    runHavDirect = playCardAction(runHavDirect, 'hd_exhume', undefined, CONTENT_REGISTRY);
    if (runHavDirect.combat!.pendingChoice?.kind === 'exhume_from_exhaust') {
      runHavDirect = resolveCombatChoiceAction(runHavDirect, ['hd_dash'], CONTENT_REGISTRY);
    }
    const exhumedDash = runHavDirect.combat!.hand.find((c) => c.uid === 'hd_dash')!;
    expect(exhumedDash).toBeDefined();
    expect(exhumedDash.freeUntilPlayed).toBeUndefined();
    expect(
      getEffectiveCardCost(
        runHavDirect.combat!,
        exhumedDash,
        CONTENT_REGISTRY.cards['si_dash'],
        runHavDirect,
      ),
    ).toBe(2);

    // 2. Havoc playing Setup-placed Survivor (opens sub-choice discard_from_hand & uses exhaust_card_instance)
    let runHavChoice = startSilentCombat(82010);
    runHavChoice.combat!.energy = 3;
    runHavChoice.combat!.drawPile = [];
    runHavChoice.combat!.hand = [
      { uid: 'hc_setup', defId: 'si_setup', upgrades: 1 },
      { uid: 'hc_surv', defId: 'si_survivor', upgrades: 0 },
      { uid: 'hc_havoc', defId: 'ic_havoc', upgrades: 0 },
      { uid: 'hc_fodder1', defId: 'si_defend', upgrades: 0 },
      { uid: 'hc_fodder2', defId: 'si_strike', upgrades: 0 },
    ];
    runHavChoice = playCardAction(runHavChoice, 'hc_setup', undefined, CONTENT_REGISTRY);
    runHavChoice = resolveCombatChoiceAction(runHavChoice, ['hc_surv'], CONTENT_REGISTRY);
    runHavChoice = playCardAction(runHavChoice, 'hc_havoc', undefined, CONTENT_REGISTRY);
    expect(runHavChoice.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    runHavChoice = resolveCombatChoiceAction(runHavChoice, ['hc_fodder1'], CONTENT_REGISTRY);
    const exhaustedSurv = runHavChoice.combat!.exhaustPile.find((c) => c.uid === 'hc_surv')!;
    expect(exhaustedSurv).toBeDefined();
    expect(exhaustedSurv.freeUntilPlayed).toBeUndefined();

    // 3. Havoc exhausting a restricted Setup-placed card without playing it preserves freeUntilPlayed
    let runHavRestricted = startSilentCombat(82011);
    runHavRestricted.combat!.energy = 2;
    runHavRestricted.combat!.drawPile = [{ uid: 'hr_under', defId: 'si_strike', upgrades: 0 }];
    runHavRestricted.combat!.hand = [
      { uid: 'hr_setup', defId: 'si_setup', upgrades: 1 },
      { uid: 'hr_gf', defId: 'si_grand_finale', upgrades: 0 },
      { uid: 'hr_havoc', defId: 'ic_havoc', upgrades: 0 },
    ];
    runHavRestricted = playCardAction(runHavRestricted, 'hr_setup', undefined, CONTENT_REGISTRY);
    runHavRestricted = resolveCombatChoiceAction(runHavRestricted, ['hr_gf'], CONTENT_REGISTRY);
    runHavRestricted = playCardAction(runHavRestricted, 'hr_havoc', undefined, CONTENT_REGISTRY);
    const exhaustedGf = runHavRestricted.combat!.exhaustPile.find((c) => c.uid === 'hr_gf')!;
    expect(exhaustedGf).toBeDefined();
    expect(exhaustedGf.freeUntilPlayed).toBe(true);
  });
});

describe('si_well_laid_plans (Well-Laid Plans)', () => {
  it('defines canonical metadata, reward pool membership, glossary keyword, and base/upgraded effects', () => {
    const def = CONTENT_REGISTRY.cards['si_well_laid_plans'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Careful Scheme');
    expect(def.type).toBe('power');
    expect(def.rarity).toBe('uncommon');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(1);
    expect(def.target).toBe('self');
    expect(def.description).toBe('At the end of your turn, Retain up to 1 card.');
    expect(def.effects).toEqual([
      { kind: 'apply_status', status: 'well_laid_plans', amount: 1, target: 'self' },
    ]);

    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);
    expect(canUpgradeCard({ uid: 'wlp_u', defId: 'si_well_laid_plans', upgrades: 0 }, def)).toBe(true);
    expect(getCardKeywords(def).some((k) => k.title === STATUS_GLOSSARY.well_laid_plans.title)).toBe(
      true,
    );

    const baseResolved = resolveCard({ uid: 'wlp_b', defId: 'si_well_laid_plans', upgrades: 0 }, def);
    expect(baseResolved.cost).toBe(1);
    expect(baseResolved.description).toBe('At the end of your turn, Retain up to 1 card.');
    expect(baseResolved.effects).toEqual([
      { kind: 'apply_status', status: 'well_laid_plans', amount: 1, target: 'self' },
    ]);

    const upgResolved = resolveCard({ uid: 'wlp_u1', defId: 'si_well_laid_plans', upgrades: 1 }, def);
    expect(upgResolved.cost).toBe(1);
    expect(upgResolved.description).toBe('At the end of your turn, Retain up to 2 cards.');
    expect(upgResolved.effects).toEqual([
      { kind: 'apply_status', status: 'well_laid_plans', amount: 2, target: 'self' },
    ]);
  });

  it('plays base and upgraded Well-Laid Plans as Powers, stacks well_laid_plans, and persists across turns', () => {
    let run = startSilentCombat(83001);
    run.combat!.energy = 3;
    run.combat!.hand = [
      { uid: 'wlp_play_base', defId: 'si_well_laid_plans', upgrades: 0 },
      { uid: 'wlp_play_upg', defId: 'si_well_laid_plans', upgrades: 1 },
      { uid: 'wlp_hold_1', defId: 'si_strike', upgrades: 0 },
      { uid: 'wlp_hold_2', defId: 'si_defend', upgrades: 0 },
      { uid: 'wlp_drop', defId: 'si_slice', upgrades: 0 },
    ];
    run.combat!.drawPile = makeDummyCards('wlp_draw', 10, 'si_defend');
    run.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };

    run = playCardAction(run, 'wlp_play_base', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(2);
    expect(run.combat!.playerStatuses.well_laid_plans).toBe(1);
    expect(run.combat!.discardPile.some((c) => c.uid === 'wlp_play_base')).toBe(false);
    expect(run.combat!.exhaustPile.some((c) => c.uid === 'wlp_play_base')).toBe(false);

    run = playCardAction(run, 'wlp_play_upg', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(1);
    expect(run.combat!.playerStatuses.well_laid_plans).toBe(3);

    // End Turn 1: choose 2 of 3 cards
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice?.kind).toBe('retain_from_hand');
    expect(run.combat!.pendingChoice?.minSelect).toBe(0);
    expect(run.combat!.pendingChoice?.maxSelect).toBe(3);
    expect(run.combat!.pendingChoice?.allowZero).toBe(true);

    run = resolveCombatChoiceAction(run, ['wlp_hold_1', 'wlp_hold_2'], CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.hand.map((c) => c.uid)).toEqual(['wlp_hold_1', 'wlp_hold_2']);
    for (const c of run.combat!.hand) {
      expect(c.retainThisTurn).toBeUndefined();
    }
    expect(run.combat!.discardPile.some((c) => c.uid === 'wlp_drop')).toBe(true);

    run = resolveEnemyStepAction(run, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    run = finishEnemyTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.playerStatuses.well_laid_plans).toBe(3);
    expect(run.combat!.hand.some((c) => c.uid === 'wlp_hold_1')).toBe(true);
    expect(run.combat!.hand.some((c) => c.uid === 'wlp_hold_2')).toBe(true);

    // End Turn 2: Well-Laid Plans still prompts on subsequent turns
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice?.kind).toBe('retain_from_hand');
    expect(run.combat!.pendingChoice?.maxSelect).toBe(3);
  });

  it('supports base (0..1) and upgraded (0..2) retain choices, clamps maxSelect, and rejects over-selection', () => {
    // 1. Base Well-Laid Plans choosing 0 cards discards entire hand and finishes turn cleanly
    let runZero = startSilentCombat(83002);
    runZero.combat!.energy = 2;
    runZero.combat!.drawPile = makeDummyCards('z_draw', 6, 'si_defend');
    runZero.combat!.hand = [
      { uid: 'z_wlp', defId: 'si_well_laid_plans', upgrades: 0 },
      { uid: 'z_c1', defId: 'si_strike', upgrades: 0 },
      { uid: 'z_c2', defId: 'si_slice', upgrades: 0 },
    ];
    runZero.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    runZero = playCardAction(runZero, 'z_wlp', undefined, CONTENT_REGISTRY);
    runZero = beginEnemyTurnAction(runZero, CONTENT_REGISTRY);
    expect(runZero.combat!.pendingChoice?.kind).toBe('retain_from_hand');
    expect(runZero.combat!.pendingChoice?.minSelect).toBe(0);
    expect(runZero.combat!.pendingChoice?.maxSelect).toBe(1);

    // Over-selecting 2 cards when maxSelect=1 must be rejected cleanly without closing choice
    const rejectedZero = resolveCombatChoiceAction(runZero, ['z_c1', 'z_c2'], CONTENT_REGISTRY);
    expect(rejectedZero.combat!.pendingChoice?.kind).toBe('retain_from_hand');

    // Selecting 0 cards resolves cleanly and discards both cards
    runZero = resolveCombatChoiceAction(runZero, [], CONTENT_REGISTRY);
    expect(runZero.combat!.pendingChoice).toBeNull();
    expect(runZero.combat!.hand).toHaveLength(0);
    expect(runZero.combat!.discardPile.map((c) => c.uid).sort()).toEqual(['z_c1', 'z_c2']);
    runZero = resolveEnemyStepAction(runZero, runZero.combat!.enemies[0].uid, CONTENT_REGISTRY);
    runZero = finishEnemyTurnAction(runZero, CONTENT_REGISTRY);
    expect(runZero.combat!.turn).toBe(2);
    expect(runZero.combat!.hand).toHaveLength(5);

    // 2. Upgraded Well-Laid Plans choosing 2 of 3 cards keeps both, rejects 3, and clamps to non-ethereal count
    let runUpg = startSilentCombat(83003);
    runUpg.combat!.energy = 2;
    runUpg.combat!.drawPile = makeDummyCards('u_draw', 6, 'si_defend');
    runUpg.combat!.hand = [
      { uid: 'u_wlp', defId: 'si_well_laid_plans', upgrades: 1 },
      { uid: 'u_keep1', defId: 'si_strike', upgrades: 0 },
      { uid: 'u_keep2', defId: 'si_slice', upgrades: 0 },
      { uid: 'u_dump', defId: 'si_defend', upgrades: 0 },
      { uid: 'u_eth', defId: 'dazed', upgrades: 0 },
    ];
    runUpg.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    runUpg = playCardAction(runUpg, 'u_wlp', undefined, CONTENT_REGISTRY);
    expect(runUpg.combat!.playerStatuses.well_laid_plans).toBe(2);

    runUpg = beginEnemyTurnAction(runUpg, CONTENT_REGISTRY);
    expect(runUpg.combat!.pendingChoice?.kind).toBe('retain_from_hand');
    expect(runUpg.combat!.pendingChoice?.maxSelect).toBe(2);
    // Ethereal card is excluded from retain candidates
    expect(runUpg.combat!.pendingChoice?.candidates.map((c) => c.uid)).toEqual([
      'u_keep1',
      'u_keep2',
      'u_dump',
    ]);

    const rejectedThree = resolveCombatChoiceAction(
      runUpg,
      ['u_keep1', 'u_keep2', 'u_dump'],
      CONTENT_REGISTRY,
    );
    expect(rejectedThree.combat!.pendingChoice?.kind).toBe('retain_from_hand');

    runUpg = resolveCombatChoiceAction(runUpg, ['u_keep1', 'u_keep2'], CONTENT_REGISTRY);
    expect(runUpg.combat!.hand.map((c) => c.uid)).toEqual(['u_keep1', 'u_keep2']);
    expect(runUpg.combat!.exhaustPile.some((c) => c.uid === 'u_eth')).toBe(true);
    expect(runUpg.combat!.discardPile.some((c) => c.uid === 'u_dump')).toBe(true);

    runUpg = resolveEnemyStepAction(runUpg, runUpg.combat!.enemies[0].uid, CONTENT_REGISTRY);
    runUpg = finishEnemyTurnAction(runUpg, CONTENT_REGISTRY);
    expect(runUpg.combat!.turn).toBe(2);
    // 2 retained + 5 drawn = 7 cards in hand
    expect(runUpg.combat!.hand).toHaveLength(7);

    // 3. Upgraded Well-Laid Plans (stacks=2) with 1 non-ethereal + 1 ethereal clamps maxSelect to 1
    let runClamp = startSilentCombat(83004);
    runClamp.combat!.playerStatuses.well_laid_plans = 2;
    runClamp.combat!.hand = [
      { uid: 'cl_keep', defId: 'si_strike', upgrades: 0 },
      { uid: 'cl_eth', defId: 'dazed', upgrades: 0 },
    ];
    runClamp = beginEnemyTurnAction(runClamp, CONTENT_REGISTRY);
    expect(runClamp.combat!.pendingChoice?.kind).toBe('retain_from_hand');
    expect(runClamp.combat!.pendingChoice?.maxSelect).toBe(1);
    expect(runClamp.combat!.pendingChoice?.candidates.map((c) => c.uid)).toEqual(['cl_keep']);
  });

  it('does NOT double-trigger Orichalcum, Metallicize, Combust, or Orbs, triggers Sands of Time discount, and completes multi-enemy turns cleanly', () => {
    let run = startSilentCombat(83005);
    const e0 = run.combat!.enemies[0];
    e0.currentIntent = { type: 'attack', damage: 5, label: 'Attack' };
    const e1 = {
      ...e0,
      uid: 'wlp_enemy_2',
      name: `${e0.name} B`,
      hp: 500,
      maxHp: 500,
      block: 0,
      statuses: {},
      currentIntent: { type: 'attack' as const, damage: 4, label: 'Attack' },
    };
    run.combat!.enemies = [e0, e1];
    run.relics = [{ defId: 'orichalcum', copies: 1, equipped: true }];
    run.combat!.playerStatuses.metallicize = 4;
    run.combat!.playerStatuses.combust = 5;
    run.combat!.orbSlots = 2;
    run.combat!.orbs = [
      { type: 'lightning', value: 3 },
      { type: 'frost', value: 2 },
    ];
    run.combat!.block = 0;
    run.combat!.energy = 2;
    run.combat!.drawPile = makeDummyCards('wlp_m_draw', 6, 'si_defend');
    run.combat!.hand = [
      { uid: 'wlp_m_play', defId: 'si_well_laid_plans', upgrades: 1 },
      { uid: 'wlp_sot', defId: 'wa_sands_of_time', upgrades: 0 },
      { uid: 'wlp_eth', defId: 'dazed', upgrades: 0 },
      { uid: 'wlp_disc', defId: 'si_strike', upgrades: 0 },
    ];

    const playerHpBefore = run.hp;
    run = playCardAction(run, 'wlp_m_play', undefined, CONTENT_REGISTRY);
    run = beginEnemyTurnAction(run, CONTENT_REGISTRY);

    // Modal is open: NONE of Orichalcum, Metallicize, Combust, or Orbs may have fired yet
    expect(run.combat!.pendingChoice?.kind).toBe('retain_from_hand');
    expect(run.combat!.block).toBe(0);
    expect(run.hp).toBe(playerHpBefore);
    expect(run.combat!.enemies[0].hp).toBe(500);
    expect(run.combat!.enemies[1].hp).toBe(500);

    // Retain Sands of Time (and skip discarding/retaining Strike)
    run = resolveCombatChoiceAction(run, ['wlp_sot'], CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();

    // End-of-turn triggers fired ONCE:
    // Block: Orichalcum (6) + Metallicize (4) + Frost Orb passive (2) = 12
    expect(run.combat!.block).toBe(12);
    // HP: Combust (-1 HP once)
    expect(run.hp).toBe(playerHpBefore - 1);
    // Enemy damage: Combust (5 to BOTH enemies) + Lightning Orb passive (3 to one random enemy)
    const totalEnemyDmg =
      500 - run.combat!.enemies[0].hp + (500 - run.combat!.enemies[1].hp);
    expect(totalEnemyDmg).toBe(13);
    expect(run.combat!.enemies[0].hp).toBeLessThanOrEqual(495);
    expect(run.combat!.enemies[1].hp).toBeLessThanOrEqual(495);

    // Sands of Time retained with single -1 cost discount and cleared retainThisTurn; Ethereal exhausted; Strike discarded
    const sot = run.combat!.hand.find((c) => c.uid === 'wlp_sot')!;
    expect(sot).toBeDefined();
    expect(sot.combatCostDelta).toBe(-1);
    expect(sot.retainThisTurn).toBeUndefined();
    expect(
      getEffectiveCardCost(run.combat!, sot, CONTENT_REGISTRY.cards['wa_sands_of_time'], run),
    ).toBe(3);
    expect(run.combat!.exhaustPile.some((c) => c.uid === 'wlp_eth')).toBe(true);
    expect(run.combat!.discardPile.some((c) => c.uid === 'wlp_disc')).toBe(true);

    // Enemy steps absorb 5 + 4 = 9 damage into 12 Block, leaving HP unchanged after Combust
    for (const enemy of run.combat!.enemies) {
      run = resolveEnemyStepAction(run, enemy.uid, CONTENT_REGISTRY);
    }
    run = finishEnemyTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.hp).toBe(playerHpBefore - 1);
    expect(run.combat!.hand.some((c) => c.uid === 'wlp_sot')).toBe(true);
  });

  it('skips retain_from_hand when hand is empty, Runic Pyramid is equipped, retain_hand > 0, Vault is played, or hand is all-ethereal', () => {
    // 1. Empty hand
    let runEmpty = startSilentCombat(83006);
    runEmpty.combat!.playerStatuses.well_laid_plans = 1;
    runEmpty.combat!.hand = [];
    runEmpty.combat!.drawPile = makeDummyCards('emp_d', 5, 'si_defend');
    runEmpty.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    runEmpty = endTurnAction(runEmpty, CONTENT_REGISTRY);
    expect(runEmpty.combat!.pendingChoice).toBeNull();
    expect(runEmpty.combat!.turn).toBe(2);

    // 2. Runic Pyramid equipped
    let runPyramid = startSilentCombat(83007);
    runPyramid.relics = [{ defId: 'runic_pyramid', copies: 1, equipped: true }];
    runPyramid.combat!.playerStatuses.well_laid_plans = 1;
    runPyramid.combat!.hand = [
      { uid: 'pyr_1', defId: 'si_strike', upgrades: 0 },
      { uid: 'pyr_2', defId: 'si_defend', upgrades: 0 },
    ];
    runPyramid.combat!.drawPile = makeDummyCards('pyr_d', 5, 'si_slice');
    runPyramid.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    runPyramid = endTurnAction(runPyramid, CONTENT_REGISTRY);
    expect(runPyramid.combat!.pendingChoice).toBeNull();
    expect(runPyramid.combat!.turn).toBe(2);
    expect(runPyramid.combat!.hand.some((c) => c.uid === 'pyr_1')).toBe(true);
    expect(runPyramid.combat!.hand.some((c) => c.uid === 'pyr_2')).toBe(true);

    // 3. retain_hand > 0 (Equilibrium)
    let runEq = startSilentCombat(83008);
    runEq.combat!.playerStatuses.well_laid_plans = 1;
    runEq.combat!.playerStatuses.retain_hand = 1;
    runEq.combat!.hand = [{ uid: 'eq_1', defId: 'si_strike', upgrades: 0 }];
    runEq.combat!.drawPile = makeDummyCards('eq_d', 5, 'si_defend');
    runEq.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    runEq = endTurnAction(runEq, CONTENT_REGISTRY);
    expect(runEq.combat!.pendingChoice).toBeNull();
    expect(runEq.combat!.turn).toBe(2);
    expect(runEq.combat!.playerStatuses.retain_hand).toBeUndefined();
    expect(runEq.combat!.hand.some((c) => c.uid === 'eq_1')).toBe(true);

    // 4. Vault (forceExtraTurn) skips retain_from_hand even with non-ethereal cards in hand
    let runVault = startSilentCombat(83009);
    runVault.combat!.playerStatuses.well_laid_plans = 1;
    runVault.combat!.energy = 3;
    runVault.combat!.hand = [
      { uid: 'v_vault', defId: 'wa_vault', upgrades: 0 },
      { uid: 'v_other', defId: 'si_strike', upgrades: 0 },
    ];
    runVault.combat!.drawPile = makeDummyCards('v_d', 5, 'si_defend');
    runVault = playCardAction(runVault, 'v_vault', undefined, CONTENT_REGISTRY);
    expect(runVault.combat!.pendingChoice).toBeNull();
    expect(runVault.combat!.turn).toBe(2);
    expect(runVault.combat!.discardPile.some((c) => c.uid === 'v_other')).toBe(true);

    // 5. All-ethereal hand skips retain_from_hand and exhausts ethereal cards
    let runEth = startSilentCombat(83010);
    runEth.combat!.playerStatuses.well_laid_plans = 2;
    runEth.combat!.hand = [
      { uid: 'eth_1', defId: 'dazed', upgrades: 0 },
      { uid: 'eth_2', defId: 'dazed', upgrades: 0 },
    ];
    runEth.combat!.drawPile = makeDummyCards('eth_d', 5, 'si_defend');
    runEth.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    runEth = endTurnAction(runEth, CONTENT_REGISTRY);
    expect(runEth.combat!.pendingChoice).toBeNull();
    expect(runEth.combat!.turn).toBe(2);
    expect(runEth.combat!.exhaustPile.map((c) => c.uid).sort()).toEqual(['eth_1', 'eth_2']);
  });
});

describe('si_pinpoint (Pinpoint)', () => {
  it('registers with accurate metadata, upgrade values, class pool membership, and costReductionPerSkillThisTurn flag', () => {
    const def = CONTENT_REGISTRY.cards['si_pinpoint'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Pinpoint');
    expect(def.type).toBe('attack');
    expect(def.rarity).toBe('uncommon');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(3);
    expect(def.target).toBe('single_enemy');
    expect(def.vfxStyle).toBe('pierce');
    expect(def.costReductionPerSkillThisTurn).toBe(true);
    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);

    const baseInst: CardInstance = { uid: 'pp_base', defId: 'si_pinpoint', upgrades: 0 };
    expect(canUpgradeCard(baseInst, def)).toBe(true);
    const resolvedBase = resolveCard(baseInst, def);
    expect(resolvedBase.cost).toBe(3);
    expect(resolvedBase.target).toBe('single_enemy');
    expect(resolvedBase.effects).toEqual([{ kind: 'damage', amount: 17 }]);
    expect(resolvedBase.description).toBe(
      'Costs 1 less Energy for each Skill played this turn. Deal 17 damage.',
    );

    const upgInst: CardInstance = { uid: 'pp_upg', defId: 'si_pinpoint', upgrades: 1 };
    expect(canUpgradeCard(upgInst, def)).toBe(false);
    const resolvedUpg = resolveCard(upgInst, def);
    expect(resolvedUpg.cost).toBe(3);
    expect(resolvedUpg.target).toBe('single_enemy');
    expect(resolvedUpg.effects).toEqual([{ kind: 'damage', amount: 22 }]);
    expect(resolvedUpg.description).toBe(
      'Costs 1 less Energy for each Skill played this turn. Deal 22 damage.',
    );
  });

  it('tracks combat.skillsPlayedThisTurn on Skill plays, reduces Pinpoint cost (floored at 0), ignores Attacks/Powers, and resets at turn start', () => {
    let run = startSilentCombat(84001);
    const def = CONTENT_REGISTRY.cards['si_pinpoint'];
    const e0 = run.combat!.enemies[0];
    e0.currentIntent = { type: 'buff', label: 'Wait' };
    const e1 = {
      ...e0,
      uid: 'pp_enemy_2',
      name: `${e0.name} B`,
      hp: 500,
      maxHp: 500,
      block: 0,
      statuses: {},
    };
    run.combat!.enemies = [e0, e1];

    const ppBase: CardInstance = { uid: 'pp_b1', defId: 'si_pinpoint', upgrades: 0 };
    const ppUpg: CardInstance = { uid: 'pp_u1', defId: 'si_pinpoint', upgrades: 1 };

    expect(run.combat!.skillsPlayedThisTurn).toBe(0);
    expect(getEffectiveCardCost(run.combat!, ppBase, def, run)).toBe(3);
    expect(getEffectiveCardCost(run.combat!, ppUpg, def, run)).toBe(3);

    // Attacks and Powers do NOT increment skillsPlayedThisTurn or reduce Pinpoint's cost
    run.combat!.energy = 2;
    run.combat!.hand = [
      { uid: 'pp_slc', defId: 'si_slice', upgrades: 0 },
      { uid: 'pp_fw', defId: 'si_footwork', upgrades: 0 },
      ppBase,
      ppUpg,
    ];
    run = playCardAction(run, 'pp_slc', e0.uid, CONTENT_REGISTRY);
    run = playCardAction(run, 'pp_fw', undefined, CONTENT_REGISTRY);
    expect(run.combat!.skillsPlayedThisTurn).toBe(0);
    expect(getEffectiveCardCost(run.combat!, ppBase, def, run)).toBe(3);
    expect(isCardPlayableInCombat(run.combat!, ppBase, CONTENT_REGISTRY, run)).toBe(false);

    // 1st Skill (Deflect, 0-cost) -> skillsPlayedThisTurn = 1 -> Pinpoint costs 2
    run.combat!.energy = 2;
    run.combat!.hand.push({ uid: 'pp_sk1', defId: 'si_deflect', upgrades: 0 });
    run = playCardAction(run, 'pp_sk1', undefined, CONTENT_REGISTRY);
    expect(run.combat!.skillsPlayedThisTurn).toBe(1);
    expect(getEffectiveCardCost(run.combat!, ppBase, def, run)).toBe(2);
    expect(getEffectiveCardCost(run.combat!, ppUpg, def, run)).toBe(2);
    expect(isCardPlayableInCombat(run.combat!, ppBase, CONTENT_REGISTRY, run)).toBe(true);

    // 2nd Skill with pendingChoice (Prepared) -> increments after choice resolves -> Pinpoint costs 1
    run.combat!.drawPile = [{ uid: 'pp_draw1', defId: 'si_strike', upgrades: 0 }];
    run.combat!.hand.push({ uid: 'pp_sk2', defId: 'si_prepared', upgrades: 0 });
    run = playCardAction(run, 'pp_sk2', undefined, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    // Choice still open: post-hooks haven't incremented skillsPlayedThisTurn yet
    expect(run.combat!.skillsPlayedThisTurn).toBe(1);
    run = resolveCombatChoiceAction(run, ['pp_draw1'], CONTENT_REGISTRY);
    expect(run.combat!.skillsPlayedThisTurn).toBe(2);
    expect(getEffectiveCardCost(run.combat!, ppBase, def, run)).toBe(1);

    // 3rd & 4th Skills via Burst + Deflect -> skillsPlayedThisTurn = 4 -> Pinpoint floored at 0
    run.combat!.playerStatuses.burst = 1;
    run.combat!.hand.push({ uid: 'pp_sk3', defId: 'si_deflect', upgrades: 0 });
    run = playCardAction(run, 'pp_sk3', undefined, CONTENT_REGISTRY);
    expect(run.combat!.skillsPlayedThisTurn).toBe(4);
    expect(getEffectiveCardCost(run.combat!, ppBase, def, run)).toBe(0);
    expect(getEffectiveCardCost(run.combat!, ppUpg, def, run)).toBe(0);

    // Play both base (17 dmg) and upgraded (22 dmg) at 0 Energy
    run.combat!.energy = 0;
    const e0HpBefore = run.combat!.enemies[0].hp;
    const e1HpBefore = run.combat!.enemies[1].hp;
    run = playCardAction(run, 'pp_b1', e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.enemies[0].hp).toBe(e0HpBefore - 17);
    expect(run.combat!.enemies[1].hp).toBe(e1HpBefore);
    expect(run.combat!.discardPile.some((c) => c.uid === 'pp_b1')).toBe(true);

    run = playCardAction(run, 'pp_u1', e1.uid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.enemies[1].hp).toBe(e1HpBefore - 22);
    expect(run.combat!.discardPile.some((c) => c.uid === 'pp_u1')).toBe(true);

    // Turn reset: skillsPlayedThisTurn resets to 0 and Pinpoint returns to cost 3
    run.combat!.drawPile = makeDummyCards('pp_next', 5, 'si_defend');
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.skillsPlayedThisTurn).toBe(0);
    expect(getEffectiveCardCost(run.combat!, ppBase, def, run)).toBe(3);
    expect(getEffectiveCardCost(run.combat!, ppUpg, def, run)).toBe(3);
  });

  it('works with Snecko Eye (combatCostOverride), Setup (freeUntilPlayed), Bullet Time (turnCostOverride), and Sly Skill triggers', () => {
    let run = startSilentCombat(84002);
    const def = CONTENT_REGISTRY.cards['si_pinpoint'];
    const enemy = run.combat!.enemies[0];

    // 1. Snecko Eye (combatCostOverride) combines with skillsPlayedThisTurn and floors at 0
    const sneckoThree: CardInstance = {
      uid: 'pp_sn3',
      defId: 'si_pinpoint',
      upgrades: 0,
      combatCostOverride: 3,
    };
    const sneckoOne: CardInstance = {
      uid: 'pp_sn1',
      defId: 'si_pinpoint',
      upgrades: 1,
      combatCostOverride: 1,
    };
    expect(getEffectiveCardCost(run.combat!, sneckoThree, def, run)).toBe(3);
    expect(getEffectiveCardCost(run.combat!, sneckoOne, def, run)).toBe(1);

    run.combat!.skillsPlayedThisTurn = 2;
    expect(getEffectiveCardCost(run.combat!, sneckoThree, def, run)).toBe(1);
    expect(getEffectiveCardCost(run.combat!, sneckoOne, def, run)).toBe(0);

    run.combat!.skillsPlayedThisTurn = 5;
    expect(getEffectiveCardCost(run.combat!, sneckoThree, def, run)).toBe(0);

    // 2. Real Confused draw sets combatCostOverride in [0, 3], reduced by skillsPlayedThisTurn
    run.combat!.skillsPlayedThisTurn = 0;
    run.combat!.playerStatuses.confused = 1;
    run.combat!.drawPile = [{ uid: 'pp_drawn', defId: 'si_pinpoint', upgrades: 0 }];
    run.combat!.hand = [{ uid: 'pp_qslash', defId: 'si_quick_slash', upgrades: 0 }];
    run.combat!.energy = 3;
    run = playCardAction(run, 'pp_qslash', enemy.uid, CONTENT_REGISTRY);
    const drawnPp = run.combat!.hand.find((c) => c.uid === 'pp_drawn')!;
    expect(drawnPp.combatCostOverride).toBeGreaterThanOrEqual(0);
    expect(drawnPp.combatCostOverride).toBeLessThanOrEqual(3);
    expect(getEffectiveCardCost(run.combat!, drawnPp, def, run)).toBe(drawnPp.combatCostOverride!);

    // Play a Skill -> drawn Pinpoint drops by 1 (floored at 0)
    run.combat!.hand.push({ uid: 'pp_dfl', defId: 'si_deflect', upgrades: 0 });
    run = playCardAction(run, 'pp_dfl', undefined, CONTENT_REGISTRY);
    expect(run.combat!.skillsPlayedThisTurn).toBe(1);
    expect(getEffectiveCardCost(run.combat!, drawnPp, def, run)).toBe(
      Math.max(0, drawnPp.combatCostOverride! - 1),
    );

    // 3. Setup (freeUntilPlayed) overrides combatCostOverride -> 0 until played, then clears
    delete run.combat!.playerStatuses.confused;
    run.combat!.skillsPlayedThisTurn = 1;
    const setupPp: CardInstance = {
      uid: 'pp_setup',
      defId: 'si_pinpoint',
      upgrades: 1,
      combatCostOverride: 3,
      freeUntilPlayed: true,
    };
    expect(getEffectiveCardCost(run.combat!, setupPp, def, run)).toBe(0);
    run.combat!.hand = [setupPp];
    run.combat!.energy = 0;
    const hpBeforeSetup = run.combat!.enemies[0].hp;
    run = playCardAction(run, 'pp_setup', enemy.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(hpBeforeSetup - 22);
    const playedSetup = run.combat!.discardPile.find((c) => c.uid === 'pp_setup')!;
    expect(playedSetup.freeUntilPlayed).toBeUndefined();
    expect(getEffectiveCardCost(run.combat!, playedSetup, def, run)).toBe(2);

    // 4. turnCostOverride = 0 (Bullet Time / Mummified Hand) holds at 0 for the turn and clears on turn end
    run.combat!.skillsPlayedThisTurn = 0;
    run.combat!.energy = 3;
    run.combat!.drawPile = [];
    const btPp: CardInstance = {
      uid: 'pp_bt_card',
      defId: 'si_pinpoint',
      upgrades: 0,
      turnCostOverride: 0,
    };
    run.combat!.hand = [btPp];
    expect(getEffectiveCardCost(run.combat!, btPp, def, run)).toBe(0);
    run.combat!.drawPile = makeDummyCards('pp_bt_d', 5, 'si_defend');
    run.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    run = endTurnAction(run, CONTENT_REGISTRY);
    // turnCostOverride clears at end of turn
    const btInDiscard = run.combat!.discardPile.find((c) => c.uid === 'pp_bt_card')!;
    expect(btInDiscard.turnCostOverride).toBeUndefined();
    expect(getEffectiveCardCost(run.combat!, btInDiscard, def, run)).toBe(3);

    // 5. Sly Skill (Untouchable) discarded via Survivor increments skillsPlayedThisTurn twice (+2 total)
    let runSly = startSilentCombat(84003);
    const ppSly: CardInstance = { uid: 'pp_sly_watch', defId: 'si_pinpoint', upgrades: 0 };
    runSly.combat!.hand = [
      { uid: 'pp_surv', defId: 'si_survivor', upgrades: 0 },
      { uid: 'pp_untouch', defId: 'si_untouchable', upgrades: 0 },
      ppSly,
    ];
    runSly = playCardAction(runSly, 'pp_surv', undefined, CONTENT_REGISTRY);
    runSly = resolveCombatChoiceAction(runSly, ['pp_untouch'], CONTENT_REGISTRY);
    expect(runSly.combat!.skillsPlayedThisTurn).toBe(2);
    expect(getEffectiveCardCost(runSly.combat!, ppSly, def, runSly)).toBe(1);
  });

  it('updates live metrics, CardView cost/damage display, and Necronomicon threshold based on effective cost', () => {
    let run = startSilentCombat(84004);
    const def = CONTENT_REGISTRY.cards['si_pinpoint'];
    const enemy = run.combat!.enemies[0];
    enemy.statuses.vulnerable = 1;
    run.combat!.playerStatuses.strength = 3;
    run.combat!.skillsPlayedThisTurn = 2;

    const ppInst: CardInstance = { uid: 'pp_live', defId: 'si_pinpoint', upgrades: 0 };
    run.combat!.hand = [ppInst];
    const metrics = computeLiveCardMetrics(run, run.combat!, ppInst, def, enemy);
    // Cost: 3 - 2 = 1; Damage: floor((17 + 3) * 1.5) = 30
    expect(metrics.liveCost).toBe(1);
    expect(metrics.liveDamage).toBe(30);
    expect(metrics.description).toContain('Deal 30 damage.');

    const html = renderToStaticMarkup(
      createElement(CardView, {
        card: ppInst,
        def,
        liveMetrics: metrics,
      }),
    );
    expect(html).toContain('Pinpoint');
    expect(html).toContain('>1<');
    expect(html).toContain('30');

    // Necronomicon (>=2 Energy spent): triggers at 1 Skill played (cost 2), skips at 2 Skills played (cost 1)
    run.relics = [{ defId: 'necronomicon', copies: 1, equipped: true }];
    run.combat!.playerStatuses = {};
    enemy.statuses = {};
    run.combat!.skillsPlayedThisTurn = 1; // cost 2 >= 2
    run.combat!.energy = 5;
    const hpBeforeNecro = enemy.hp;
    run = playCardAction(run, 'pp_live', enemy.uid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(3);
    expect(run.combat!.enemies[0].hp).toBe(hpBeforeNecro - 34); // played twice: 17 * 2

    let runCheap = startSilentCombat(84005);
    runCheap.relics = [{ defId: 'necronomicon', copies: 1, equipped: true }];
    runCheap.combat!.skillsPlayedThisTurn = 2; // cost 1 < 2 -> Necronomicon does NOT trigger
    runCheap.combat!.energy = 5;
    const ppCheap: CardInstance = { uid: 'pp_cheap', defId: 'si_pinpoint', upgrades: 0 };
    runCheap.combat!.hand = [ppCheap];
    const hpBeforeCheap = runCheap.combat!.enemies[0].hp;
    runCheap = playCardAction(runCheap, 'pp_cheap', runCheap.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runCheap.combat!.energy).toBe(4);
    expect(runCheap.combat!.enemies[0].hp).toBe(hpBeforeCheap - 17);
    expect(runCheap.combat!.necronomiconUsedThisTurn).toBe(false);
  });
});

describe('si_haze (Haze)', () => {
  it('defines canonical metadata, Sly flags, reward pool membership, keywords/tag hints, and base/upgraded resolution', () => {
    const def = CONTENT_REGISTRY.cards['si_haze'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Haze');
    expect(def.type).toBe('skill');
    expect(def.rarity).toBe('uncommon');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(3);
    expect(def.target).toBe('all_enemies');
    expect(def.sly).toBe(true);
    expect(def.unplayable).toBe(false);
    expect(def.vfxStyle).toBe('venom');
    expect(def.description).toBe('Sleight. Apply 4 Poison to ALL enemies.');
    expect(def.effects).toEqual([
      { kind: 'apply_status', status: 'poison', amount: 4, target: 'all_enemies', scaleArcana: true },
    ]);

    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);
    expect(getCardKeywords(def).some((k) => k.title === 'Sleight')).toBe(true);
    expect(getCardKeywords(def).some((k) => k.title === 'Poison')).toBe(true);

    const baseInst: CardInstance = { uid: 'hz_b', defId: 'si_haze', upgrades: 0 };
    expect(canUpgradeCard(baseInst, def)).toBe(true);
    const baseResolved = resolveCard(baseInst, def);
    expect(baseResolved.sly).toBe(true);
    expect(baseResolved.unplayable).toBe(false);
    expect(baseResolved.cost).toBe(3);
    expect(baseResolved.target).toBe('all_enemies');
    expect(baseResolved.effects).toEqual([
      { kind: 'apply_status', status: 'poison', amount: 4, target: 'all_enemies', scaleArcana: true },
    ]);
    expect(getCardTagHints(baseResolved)).toContain('SLY');

    const upgInst: CardInstance = { uid: 'hz_u', defId: 'si_haze', upgrades: 1 };
    expect(canUpgradeCard(upgInst, def)).toBe(false);
    const upgResolved = resolveCard(upgInst, def);
    expect(upgResolved.sly).toBe(true);
    expect(upgResolved.unplayable).toBe(false);
    expect(upgResolved.cost).toBe(3);
    expect(upgResolved.target).toBe('all_enemies');
    expect(upgResolved.description).toBe('Sleight. Apply 6 Poison to ALL enemies.');
    expect(upgResolved.effects).toEqual([
      { kind: 'apply_status', status: 'poison', amount: 6, target: 'all_enemies', scaleArcana: true },
    ]);
    expect(getCardTagHints(upgResolved)).toContain('SLY');
  });

  it('can be played normally from hand for 3 Energy applying 4 (6) Poison to ALL living enemies and respects Artifact and Arcana', () => {
    let runBase = startSilentCombat(85001);
    const e0 = runBase.combat!.enemies[0];
    const e1 = { ...e0, uid: 'hz_e1', name: `${e0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    const eDead = { ...e0, uid: 'hz_dead', name: `${e0.name} Dead`, hp: 0, maxHp: 50, block: 0, statuses: {} };
    runBase.combat!.enemies = [e0, e1, eDead];
    runBase.combat!.hand = [{ uid: 'hz_play_b', defId: 'si_haze', upgrades: 0 }];
    runBase.combat!.energy = 2;

    // Cannot play normally with only 2 Energy
    expect(
      isCardPlayableInCombat(runBase.combat!, runBase.combat!.hand[0], CONTENT_REGISTRY, runBase),
    ).toBe(false);
    const runBlocked = playCardAction(runBase, 'hz_play_b', undefined, CONTENT_REGISTRY);
    expect(runBlocked.combat!.hand.some((c) => c.uid === 'hz_play_b')).toBe(true);
    expect(runBlocked.combat!.enemies[0].statuses.poison).toBeUndefined();
    expect(runBlocked.combat!.energy).toBe(2);

    // Plays cleanly at 3 Energy applying 4 Poison to ALL living enemies
    runBase.combat!.energy = 4;
    runBase = playCardAction(runBase, 'hz_play_b', undefined, CONTENT_REGISTRY);
    expect(runBase.combat!.energy).toBe(1);
    expect(runBase.combat!.enemies[0].statuses.poison).toBe(4);
    expect(runBase.combat!.enemies[1].statuses.poison).toBe(4);
    expect(runBase.combat!.enemies[2].statuses.poison).toBeUndefined();
    expect(runBase.combat!.skillsPlayedThisTurn).toBe(1);
    expect(runBase.combat!.discardPile.some((c) => c.uid === 'hz_play_b')).toBe(true);

    // Upgraded applies 6 Poison + Arcana scaling (+2 at 6 Arcana = 8) and respects Artifact per enemy
    let runUpg = startSilentCombat(85002);
    runUpg.attributes.arcana = 6; // +2 Arcana bonus
    const u0 = runUpg.combat!.enemies[0];
    u0.statuses = { artifact: 1 };
    const u1 = { ...u0, uid: 'hz_u1', name: `${u0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    runUpg.combat!.enemies = [u0, u1];
    runUpg.combat!.hand = [{ uid: 'hz_play_u', defId: 'si_haze', upgrades: 1 }];
    runUpg.combat!.energy = 3;
    runUpg = playCardAction(runUpg, 'hz_play_u', undefined, CONTENT_REGISTRY);
    expect(runUpg.combat!.energy).toBe(0);
    expect(runUpg.combat!.enemies[0].statuses.artifact).toBeUndefined();
    expect(runUpg.combat!.enemies[0].statuses.poison).toBeUndefined();
    expect(runUpg.combat!.enemies[1].statuses.poison).toBe(8);
    expect(runUpg.combat!.discardPile.some((c) => c.uid === 'hz_play_u')).toBe(true);
  });

  it('auto-plays for 0 Energy via slyQueue when discarded by cards (Survivor, Calculated Gamble, All-Out Attack, Storm of Steel) and relics (Gambling Chip)', () => {
    // 1. Choose-discard via Survivor with 0 remaining Energy -> Sly Haze applies 4 Poison to ALL living enemies
    let runSurv = startSilentCombat(85003);
    const s0 = runSurv.combat!.enemies[0];
    const s1 = { ...s0, uid: 'hz_s1', name: `${s0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    runSurv.combat!.enemies = [s0, s1];
    runSurv.combat!.hand = [
      { uid: 'surv_hz', defId: 'si_survivor', upgrades: 0 },
      { uid: 'hz_surv', defId: 'si_haze', upgrades: 0 },
      { uid: 'hz_keep', defId: 'si_strike', upgrades: 0 },
    ];
    runSurv.combat!.energy = 1; // Cannot pay 3 Energy normally
    runSurv = playCardAction(runSurv, 'surv_hz', undefined, CONTENT_REGISTRY);
    expect(runSurv.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    runSurv = resolveCombatChoiceAction(runSurv, ['hz_surv'], CONTENT_REGISTRY);
    expect(runSurv.combat!.energy).toBe(0);
    expect(runSurv.combat!.block).toBe(8);
    expect(runSurv.combat!.enemies[0].statuses.poison).toBe(4);
    expect(runSurv.combat!.enemies[1].statuses.poison).toBe(4);
    expect(runSurv.combat!.discardedThisTurn).toBe(1);
    expect(runSurv.combat!.skillsPlayedThisTurn).toBe(2);
    expect(runSurv.combat!.slyQueue).toEqual([]);
    expect(runSurv.combat!.discardPile.some((c) => c.uid === 'hz_surv')).toBe(true);
    expect(runSurv.combat!.hand.map((c) => c.uid)).toEqual(['hz_keep']);

    // 2. Calculated Gamble discards upgraded Haze + Reflex with empty drawPile (reshuffle safety) -> no duplicate/loss
    let runCg = startSilentCombat(85004);
    const c0 = runCg.combat!.enemies[0];
    const c1 = { ...c0, uid: 'hz_c1', name: `${c0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    runCg.combat!.enemies = [c0, c1];
    runCg.combat!.drawPile = [];
    runCg.combat!.discardPile = makeDummyCards('cg_hz_res', 5, 'si_defend');
    runCg.combat!.hand = [
      { uid: 'cg_hz_play', defId: 'si_calculated_gamble', upgrades: 0 },
      { uid: 'hz_cg', defId: 'si_haze', upgrades: 1 },
      { uid: 'rfx_hz', defId: 'si_reflex', upgrades: 0 },
    ];
    runCg.combat!.energy = 0;
    runCg = playCardAction(runCg, 'cg_hz_play', undefined, CONTENT_REGISTRY);
    expect(runCg.combat!.energy).toBe(0);
    expect(runCg.combat!.enemies[0].statuses.poison).toBe(6);
    expect(runCg.combat!.enemies[1].statuses.poison).toBe(6);
    expect(runCg.combat!.discardedThisTurn).toBe(2);
    expect(runCg.combat!.skillsPlayedThisTurn).toBe(2);
    expect(runCg.combat!.hand).toHaveLength(4);
    expect(runCg.combat!.hand.some((c) => c.uid === 'hz_cg')).toBe(false);
    expect(runCg.combat!.discardPile.filter((c) => c.uid === 'hz_cg')).toHaveLength(1);
    expect(runCg.combat!.slyQueue).toEqual([]);

    // 3. Random discard via All-Out Attack discards Haze -> applies 4 Poison to surviving enemies
    let runAoa = startSilentCombat(85005);
    const a0 = runAoa.combat!.enemies[0];
    a0.hp = 8; // Dies to All-Out Attack (10 dmg)
    const a1 = { ...a0, uid: 'hz_a1', name: `${a0.name} B`, hp: 50, maxHp: 50, block: 0, statuses: {} };
    runAoa.combat!.enemies = [a0, a1];
    runAoa.combat!.hand = [
      { uid: 'aoa_hz', defId: 'si_all_out_attack', upgrades: 0 },
      { uid: 'hz_aoa', defId: 'si_haze', upgrades: 0 },
    ];
    runAoa.combat!.energy = 1;
    runAoa = playCardAction(runAoa, 'aoa_hz', undefined, CONTENT_REGISTRY);
    expect(runAoa.combat!.enemies[0].hp).toBe(0);
    expect(runAoa.combat!.enemies[1].statuses.poison).toBe(4);
    expect(runAoa.combat!.discardPile.some((c) => c.uid === 'hz_aoa')).toBe(true);

    // 4. Storm of Steel discards Haze+ and other hand cards -> adds 2 Shivs and auto-plays Haze+ for 6 Poison to ALL enemies
    let runStorm = startSilentCombat(85006);
    const st0 = runStorm.combat!.enemies[0];
    const st1 = { ...st0, uid: 'hz_st_1', name: `${st0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    runStorm.combat!.enemies = [st0, st1];
    runStorm.combat!.hand = [
      { uid: 'st_hz', defId: 'si_storm_of_steel', upgrades: 0 },
      { uid: 'hz_st', defId: 'si_haze', upgrades: 1 },
      { uid: 'st_keep_filler', defId: 'si_strike', upgrades: 0 },
    ];
    runStorm.combat!.energy = 1;
    runStorm = playCardAction(runStorm, 'st_hz', undefined, CONTENT_REGISTRY);
    expect(runStorm.combat!.enemies[0].statuses.poison).toBe(6);
    expect(runStorm.combat!.enemies[1].statuses.poison).toBe(6);
    expect(runStorm.combat!.hand.filter((c) => c.defId === 'shiv')).toHaveLength(2);
    expect(runStorm.combat!.discardPile.some((c) => c.uid === 'hz_st')).toBe(true);
    expect(runStorm.combat!.slyQueue).toEqual([]);

    // 5. Relic discard (Gambling Chip -> source: 'relic') triggers Sly Haze for 0 Energy
    let runChip = createNewRun('silent', 85007, CONTENT_REGISTRY);
    runChip.hp = 999;
    runChip.maxHp = 999;
    runChip.attributes.arcana = 0;
    runChip.attributes.endurance = 0;
    runChip.attributes.ward = 0;
    runChip.relics = [{ defId: 'gambling_chip', copies: 1, equipped: true }];
    runChip.deck = [
      { uid: 'chip_hz', defId: 'si_haze', upgrades: 0 },
      ...makeDummyCards('chip_hz_d', 9, 'si_defend'),
    ];
    runChip = moveToNode(runChip, findAdjacentMinionNode(runChip), CONTENT_REGISTRY);
    const ch0 = runChip.combat!.enemies[0];
    ch0.maxHp = 500;
    ch0.hp = 500;
    const ch1 = { ...ch0, uid: 'chip_hz_e1', name: `${ch0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    runChip.combat!.enemies = [ch0, ch1];
    if (!runChip.combat!.hand.some((c) => c.uid === 'chip_hz')) {
      runChip.combat!.hand[0] = { uid: 'chip_hz', defId: 'si_haze', upgrades: 0 };
      runChip.combat!.pendingChoice!.candidates[0] = { uid: 'chip_hz', defId: 'si_haze', upgrades: 0 };
    }
    const energyBeforeChip = runChip.combat!.energy;
    runChip = resolveCombatChoiceAction(runChip, ['chip_hz'], CONTENT_REGISTRY);
    expect(runChip.combat!.energy).toBe(energyBeforeChip);
    expect(runChip.combat!.enemies[0].statuses.poison).toBe(4);
    expect(runChip.combat!.enemies[1].statuses.poison).toBe(4);
    expect(runChip.combat!.discardedThisTurn).toBe(1);
    expect(runChip.combat!.skillsPlayedThisTurn).toBe(1);
    expect(runChip.combat!.discardPile.some((c) => c.uid === 'chip_hz')).toBe(true);
  });

  it('synergizes with Burst, Corruption, After Image, Tough Bandages, Letter Opener, Pinpoint, and aborts cleanly on Velvet Choker cap', () => {
    // 1. Burst + After Image + Tough Bandages + Letter Opener (3rd Skill) + Pinpoint cost drop
    let run = startSilentCombat(85008);
    run.relics = [
      { defId: 'tough_bandages', copies: 1, equipped: true },
      { defId: 'letter_opener', copies: 1, equipped: true },
    ];
    run.combat!.playerStatuses.after_image = 1;
    const e0 = run.combat!.enemies[0];
    const e1 = { ...e0, uid: 'hz_syn_1', name: `${e0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    run.combat!.enemies = [e0, e1];
    const ppWatch: CardInstance = { uid: 'hz_pp', defId: 'si_pinpoint', upgrades: 0 };

    run.combat!.hand = [
      { uid: 'hz_dfl', defId: 'si_deflect', upgrades: 0 }, // Skill 1 (+4 Block +1 After Image = 5)
      { uid: 'hz_dt', defId: 'si_dagger_throw', upgrades: 0 }, // Attack (does NOT consume Burst; deals 9 to e0, draws 1, discards Haze+)
      { uid: 'hz_syn', defId: 'si_haze', upgrades: 1 }, // Discarded -> Tough Bandages +3 -> Skill 2 & 3 (Sly + Burst): +2 After Image, 6+6 Poison AoE, Letter Opener 5 AoE!
      ppWatch,
    ];
    run.combat!.drawPile = makeDummyCards('hz_syn_d', 5, 'si_strike');
    run = playCardAction(run, 'hz_dfl', undefined, CONTENT_REGISTRY); // +5 Block
    run.combat!.playerStatuses.burst = 1;
    run = playCardAction(run, 'hz_dt', e0.uid, CONTENT_REGISTRY); // +1 After Image = 6 Block, e0 HP = 491
    run = resolveCombatChoiceAction(run, ['hz_syn'], CONTENT_REGISTRY);
    // +3 Tough Bandages + 2 After Image (Sly Haze+ Bursted: 2 plays) = 11 Block; Poison 6+6 = 12; Letter Opener = 5 AoE dmg
    expect(run.combat!.block).toBe(11);
    expect(run.combat!.enemies[0].statuses.poison).toBe(12);
    expect(run.combat!.enemies[1].statuses.poison).toBe(12);
    expect(run.combat!.enemies[0].hp).toBe(486); // 500 - 9 (Dagger Throw) - 5 (Letter Opener)
    expect(run.combat!.enemies[1].hp).toBe(495); // 500 - 5 (Letter Opener)
    expect(run.combat!.playerStatuses.burst).toBeUndefined();
    expect(run.combat!.skillsPlayedThisTurn).toBe(3);
    expect(getEffectiveCardCost(run.combat!, ppWatch, CONTENT_REGISTRY.cards['si_pinpoint'], run)).toBe(0);

    // 2. Corruption makes Haze cost 0 normally and exhausts it even when Sly-played
    let runCorr = startSilentCombat(85009);
    runCorr.combat!.playerStatuses.corruption = 1;
    const hzNormal: CardInstance = { uid: 'hz_corr_norm', defId: 'si_haze', upgrades: 0 };
    const hzSly: CardInstance = { uid: 'hz_corr_sly', defId: 'si_haze', upgrades: 1 };
    expect(getEffectiveCardCost(runCorr.combat!, hzNormal, CONTENT_REGISTRY.cards['si_haze'], runCorr)).toBe(0);
    runCorr.combat!.energy = 0;
    runCorr.combat!.hand = [
      hzNormal,
      { uid: 'hz_corr_cg', defId: 'si_calculated_gamble', upgrades: 0 },
      hzSly,
    ];
    runCorr.combat!.drawPile = makeDummyCards('hz_corr_d', 3, 'si_strike');
    runCorr = playCardAction(runCorr, 'hz_corr_norm', undefined, CONTENT_REGISTRY);
    expect(runCorr.combat!.enemies[0].statuses.poison).toBe(4);
    expect(runCorr.combat!.exhaustPile.some((c) => c.uid === 'hz_corr_norm')).toBe(true);

    runCorr = playCardAction(runCorr, 'hz_corr_cg', undefined, CONTENT_REGISTRY);
    expect(runCorr.combat!.enemies[0].statuses.poison).toBe(10);
    expect(runCorr.combat!.exhaustPile.some((c) => c.uid === 'hz_corr_sly')).toBe(true);

    // 3. Velvet Choker 6/6 aborts queued Sly Haze safely into discardPile without applying Poison
    let runChoker = startSilentCombat(85010);
    runChoker.relics = [{ defId: 'velvet_choker', copies: 1, equipped: true }];
    runChoker.combat!.cardsPlayedThisTurn = 5;
    runChoker.combat!.drawPile = makeDummyCards('vc_hz_d', 3, 'si_strike');
    runChoker.combat!.hand = [
      { uid: 'vc_hz_cg', defId: 'si_calculated_gamble', upgrades: 0 },
      { uid: 'vc_hz', defId: 'si_haze', upgrades: 0 },
    ];
    runChoker = playCardAction(runChoker, 'vc_hz_cg', undefined, CONTENT_REGISTRY);
    expect(runChoker.combat!.cardsPlayedThisTurn).toBe(6);
    expect(runChoker.combat!.enemies[0].statuses.poison).toBeUndefined();
    expect(runChoker.combat!.slyQueue).toEqual([]);
    expect(runChoker.combat!.discardPile.some((c) => c.uid === 'vc_hz')).toBe(true);
  });

  it('does NOT trigger Sly on end-of-turn cleanup or Scry', () => {
    // 1. End-of-turn hand discard passes source: 'end_turn' -> no Poison, no After Image
    let runEnd = startSilentCombat(85011);
    runEnd.combat!.playerStatuses.after_image = 2;
    runEnd.combat!.hand = [{ uid: 'hz_eot', defId: 'si_haze', upgrades: 1 }];
    runEnd.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    runEnd = beginEnemyTurnAction(runEnd, CONTENT_REGISTRY);
    expect(runEnd.combat!.enemies[0].statuses.poison).toBeUndefined();
    expect(runEnd.combat!.block).toBe(0);
    expect(runEnd.combat!.discardedThisTurn).toBe(0);
    expect(runEnd.combat!.slyQueue).toEqual([]);
    expect(runEnd.combat!.discardPile.some((c) => c.uid === 'hz_eot')).toBe(true);

    // 2. Scry discard from drawPile passes source: 'scry' -> no Poison, no discardedThisTurn
    let runScry = startSilentCombat(85012);
    runScry.combat!.playerStatuses.after_image = 1;
    runScry.combat!.drawPile = [
      { uid: 'hz_scry', defId: 'si_haze', upgrades: 1 },
      { uid: 'hz_scry_keep', defId: 'si_strike', upgrades: 0 },
    ];
    runScry.combat!.hand = [{ uid: 'ctf_hz', defId: 'wa_cut_through_fate', upgrades: 0 }];
    runScry = playCardAction(runScry, 'ctf_hz', runScry.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runScry.combat!.pendingChoice?.kind).toBe('scry');
    runScry = resolveCombatChoiceAction(runScry, ['hz_scry'], CONTENT_REGISTRY);
    expect(runScry.combat!.enemies[0].statuses.poison).toBeUndefined();
    expect(runScry.combat!.block).toBe(1); // Only Cut Through Fate's After Image
    expect(runScry.combat!.discardedThisTurn).toBe(0);
    expect(runScry.combat!.slyQueue).toEqual([]);
    expect(runScry.combat!.discardPile.some((c) => c.uid === 'hz_scry')).toBe(true);
  });
});

describe('si_a_thousand_cuts (A Thousand Cuts)', () => {
  it('defines base and upgraded A Thousand Cuts in Silent rare pool with glossary support', () => {
    const def = CONTENT_REGISTRY.cards['si_a_thousand_cuts'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Paper Cuts');
    expect(def.type).toBe('power');
    expect(def.rarity).toBe('rare');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(2);
    expect(def.target).toBe('self');
    expect(def.excludeFromRewards).toBeUndefined();
    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);

    const base = resolveCard({ uid: 'atc_b', defId: 'si_a_thousand_cuts', upgrades: 0 }, def);
    expect(base.cost).toBe(2);
    expect(base.effects).toEqual([{ kind: 'apply_status', status: 'a_thousand_cuts', amount: 1, target: 'self' }]);
    expect(base.description).toBe('Whenever you play a card, deal 1 damage to ALL enemies.');

    const upg = resolveCard({ uid: 'atc_u', defId: 'si_a_thousand_cuts', upgrades: 1 }, def);
    expect(upg.cost).toBe(2);
    expect(upg.effects).toEqual([{ kind: 'apply_status', status: 'a_thousand_cuts', amount: 2, target: 'self' }]);
    expect(upg.description).toBe('Whenever you play a card, deal 2 damage to ALL enemies.');

    expect(canUpgradeCard({ uid: 'atc_b', defId: 'si_a_thousand_cuts', upgrades: 0 }, def)).toBe(true);
    expect(canUpgradeCard({ uid: 'atc_u', defId: 'si_a_thousand_cuts', upgrades: 1 }, def)).toBe(false);
    expect(STATUS_GLOSSARY.a_thousand_cuts).toBeDefined();
    expect(getCardKeywords(def).some((k) => k.sigilKey === 'a_thousand_cuts')).toBe(true);
  });

  it('applies a_thousand_cuts (1 base / 2 upgraded) and does NOT trigger on itself when played', () => {
    // Base A Thousand Cuts
    let run = startSilentCombat(86001);
    const e0 = run.combat!.enemies[0];
    const e1 = { ...e0, uid: 'atc_e1', name: `${e0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    run.combat!.enemies = [e0, e1];
    run.combat!.hand = [{ uid: 'atc_1', defId: 'si_a_thousand_cuts', upgrades: 0 }];
    run.combat!.energy = 5;

    run = playCardAction(run, 'atc_1', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(3);
    expect(run.combat!.playerStatuses.a_thousand_cuts).toBe(1);
    expect(run.combat!.enemies[0].hp).toBe(500);
    expect(run.combat!.enemies[1].hp).toBe(500);
    expect(run.combat!.discardPile.some((c) => c.uid === 'atc_1')).toBe(false);
    expect(run.combat!.exhaustPile.some((c) => c.uid === 'atc_1')).toBe(false);

    // Upgraded A Thousand Cuts played while base is NOT yet active (or fresh combat) does NOT trigger on itself
    let runUpg = startSilentCombat(86002);
    runUpg.combat!.enemies[0].hp = 500;
    runUpg.combat!.hand = [{ uid: 'atc_2', defId: 'si_a_thousand_cuts', upgrades: 1 }];
    runUpg = playCardAction(runUpg, 'atc_2', undefined, CONTENT_REGISTRY);
    expect(runUpg.combat!.playerStatuses.a_thousand_cuts).toBe(2);
    expect(runUpg.combat!.enemies[0].hp).toBe(500);

    // Playing a second A Thousand Cuts DOES trigger the first stack before adding the second stack
    runUpg.combat!.hand = [{ uid: 'atc_3', defId: 'si_a_thousand_cuts', upgrades: 0 }];
    runUpg = playCardAction(runUpg, 'atc_3', undefined, CONTENT_REGISTRY);
    expect(runUpg.combat!.enemies[0].hp).toBe(498);
    expect(runUpg.combat!.playerStatuses.a_thousand_cuts).toBe(3);
  });

  it('deals 1 (base) or 2 (upgraded) damage to ALL living enemies on every card type played, including stacked/Echo Form/Sly plays', () => {
    let run = startSilentCombat(86003);
    const e0 = run.combat!.enemies[0];
    const e1 = { ...e0, uid: 'atc_m1', name: `${e0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    const eDead = { ...e0, uid: 'atc_dead', name: 'Dead Enemy', hp: 0, maxHp: 100, block: 0, statuses: {} };
    run.combat!.enemies = [e0, e1, eDead];
    run.combat!.hand = [
      { uid: 'atc_u', defId: 'si_a_thousand_cuts', upgrades: 1 },
      { uid: 'def_1', defId: 'si_defend', upgrades: 0 },
      { uid: 'shiv_1', defId: 'shiv', upgrades: 0 },
      { uid: 'cal_1', defId: 'si_caltrops', upgrades: 0 },
    ];
    run.combat!.energy = 5;

    // Play A Thousand Cuts+ (no self-trigger)
    run = playCardAction(run, 'atc_u', undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(500);
    expect(run.combat!.enemies[1].hp).toBe(500);

    // Play Skill (Defend) -> 2 dmg to ALL living enemies
    run = playCardAction(run, 'def_1', undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(498);
    expect(run.combat!.enemies[1].hp).toBe(498);
    expect(run.combat!.enemies[2].hp).toBe(0);

    // Play Attack (Shiv: 4 dmg to e0) -> 2 dmg to e0 & e1 BEFORE Shiv hits e0 for 4
    run = playCardAction(run, 'shiv_1', e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(492); // 498 - 2 (ATC) - 4 (Shiv)
    expect(run.combat!.enemies[1].hp).toBe(496); // 498 - 2 (ATC)

    // Play Power (Caltrops) -> 2 dmg to e0 & e1
    run = playCardAction(run, 'cal_1', undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(490);
    expect(run.combat!.enemies[1].hp).toBe(494);

    // Echo Form duplicates A Thousand Cuts+ itself -> 2nd copy triggers 1st copy's 2 dmg before adding +2 (total 4)
    let runEcho = startSilentCombat(86004);
    runEcho.combat!.playerStatuses.echo_form = 1;
    runEcho.combat!.enemies[0].hp = 500;
    runEcho.combat!.hand = [{ uid: 'atc_echo', defId: 'si_a_thousand_cuts', upgrades: 1 }];
    runEcho = playCardAction(runEcho, 'atc_echo', undefined, CONTENT_REGISTRY);
    expect(runEcho.combat!.enemies[0].hp).toBe(498);
    expect(runEcho.combat!.playerStatuses.a_thousand_cuts).toBe(4);

    // Sly auto-play (e.g. Haze discarded by Calculated Gamble) triggers A Thousand Cuts for both cards!
    let runSly = startSilentCombat(86005);
    const s0 = runSly.combat!.enemies[0];
    const s1 = { ...s0, uid: 'atc_s1', name: `${s0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    runSly.combat!.enemies = [s0, s1];
    runSly.combat!.playerStatuses.a_thousand_cuts = 1;
    runSly.combat!.drawPile = makeDummyCards('atc_sly_d', 3, 'si_defend');
    runSly.combat!.hand = [
      { uid: 'atc_cg', defId: 'si_calculated_gamble', upgrades: 0 },
      { uid: 'atc_hz', defId: 'si_haze', upgrades: 0 },
    ];
    runSly = playCardAction(runSly, 'atc_cg', undefined, CONTENT_REGISTRY);
    expect(runSly.combat!.enemies[0].hp).toBe(498); // 1 from Calculated Gamble + 1 from Sly Haze
    expect(runSly.combat!.enemies[1].hp).toBe(498);
  });

  it('deals non-attack damage: ignores Strength/Weak/Vulnerable/Thorns/The Boot/Talk to the Hand, respects enemy Block & Heart 200 cap', () => {
    let run = startSilentCombat(86006);
    run.combat!.playerStatuses.a_thousand_cuts = 2;
    run.combat!.playerStatuses.strength = 10;
    run.combat!.playerStatuses.weak = 2;
    run.combat!.playerStatuses.vigor = 5;

    const e0 = run.combat!.enemies[0];
    e0.hp = 500;
    e0.block = 1; // Partially blocks 2 damage -> 1 HP loss
    e0.statuses.vulnerable = 3;
    e0.statuses.thorns = 6; // Must NOT retaliate
    e0.statuses.talk_to_the_hand = 4; // Must NOT grant Block

    const e1 = {
      ...e0,
      uid: 'atc_blk',
      name: `${e0.name} B`,
      hp: 500,
      maxHp: 500,
      block: 5, // Fully absorbs 2 damage
      statuses: { thorns: 6, talk_to_the_hand: 4, vulnerable: 2 },
    };
    run.combat!.enemies = [e0, e1];
    run.relics = [{ defId: 'the_boot', copies: 1, equipped: true }]; // Must NOT boost non-attack damage to 5
    run.combat!.hand = [{ uid: 'atc_def', defId: 'si_defend', upgrades: 0 }];
    const hpBefore = run.hp;

    run = playCardAction(run, 'atc_def', undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].block).toBe(0);
    expect(run.combat!.enemies[0].hp).toBe(499); // 2 - 1 block = 1 (not boosted by Str/Vuln/Vigor/Boot)
    expect(run.combat!.enemies[1].block).toBe(3);
    expect(run.combat!.enemies[1].hp).toBe(500);
    expect(run.hp).toBe(hpBefore); // No Thorns retaliation
    expect(run.combat!.block).toBe(5); // Only Defend's 5 Block, no Talk to the Hand Block
    expect(run.combat!.playerStatuses.vigor).toBe(5); // Vigor not consumed by Skill/non-attack

    // Corrupt Heart 200 HP/turn Invincible cap is respected
    let runHeart = startSilentCombat(86007);
    runHeart.combat!.enemies[0].defId = 'boss_corrupt_heart';
    runHeart.combat!.enemies[0].hp = 300;
    runHeart.combat!.enemies[0].maxHp = 800;
    runHeart.combat!.heartDamageThisTurn = 199;
    runHeart.combat!.playerStatuses.a_thousand_cuts = 2;
    runHeart.combat!.hand = [{ uid: 'atc_hrt_def', defId: 'si_defend', upgrades: 0 }];
    runHeart = playCardAction(runHeart, 'atc_hrt_def', undefined, CONTENT_REGISTRY);
    expect(runHeart.combat!.heartDamageThisTurn).toBe(200);
    expect(runHeart.combat!.enemies[0].hp).toBe(299);
  });

  it('triggers after After Image in applyCardPlayPreHooks and returns false if checkCombatEnd ends combat', () => {
    // Enemy at 2 HP with A Thousand Cuts+ active: playing Survivor (which normally opens discard_from_hand choice)
    // kills enemy in applyCardPlayPreHooks -> returns false -> combat ends in victory without opening pendingChoice or executing Survivor!
    let run = startSilentCombat(86008);
    run.combat!.playerStatuses.after_image = 1;
    run.combat!.playerStatuses.a_thousand_cuts = 2;
    run.combat!.enemies[0].hp = 2;
    run.combat!.hand = [
      { uid: 'atc_surv', defId: 'si_survivor', upgrades: 0 },
      { uid: 'atc_other', defId: 'si_strike', upgrades: 0 },
    ];

    run = playCardAction(run, 'atc_surv', undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(0);
    expect(run.combat!.result).toBe('victory');
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.block).toBe(1); // After Image granted +1 Block right before A Thousand Cuts ended combat; Survivor's +8 Block was skipped
    expect(run.combat!.discardPile.some((c) => c.uid === 'atc_surv')).toBe(true);
    expect(run.combat!.hand.map((c) => c.uid)).toEqual(['atc_other']);

    // Corpse Explosion on 1 HP enemy killed by A Thousand Cuts chains to kill remaining enemies and end combat
    let runCe = startSilentCombat(86009);
    runCe.combat!.playerStatuses.a_thousand_cuts = 1;
    const ce0 = runCe.combat!.enemies[0];
    ce0.hp = 1;
    ce0.maxHp = 50;
    ce0.statuses.corpse_explosion = 1;
    const ce1 = { ...ce0, uid: 'atc_ce1', name: `${ce0.name} B`, hp: 40, maxHp: 40, block: 0, statuses: {} };
    runCe.combat!.enemies = [ce0, ce1];
    runCe.combat!.hand = [{ uid: 'atc_ce_atk', defId: 'si_strike', upgrades: 0 }];

    runCe = playCardAction(runCe, 'atc_ce_atk', ce1.uid, CONTENT_REGISTRY);
    expect(runCe.combat!.enemies[0].hp).toBe(0);
    expect(runCe.combat!.enemies[1].hp).toBe(0);
    expect(runCe.combat!.result).toBe('victory');
  });
});

describe('si_bullet_time (Bullet Time)', () => {
  it('defines canonical metadata, reward pool membership, upgrade cost reduction, and CardView rendering', () => {
    const def = CONTENT_REGISTRY.cards['si_bullet_time'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Stopped Heartbeat');
    expect(def.type).toBe('skill');
    expect(def.rarity).toBe('rare');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(3);
    expect(def.target).toBe('self');
    expect(def.exhaust).toBeFalsy();
    expect(def.description).toBe(
      'You cannot draw more cards this turn. Cards in your hand cost 0 this turn.',
    );
    expect(def.description.length).toBeLessThan(85);
    expect(def.effects).toEqual([
      { kind: 'apply_status', status: 'no_draw', amount: 1, target: 'self' },
      { kind: 'reduce_hand_cost_zero_this_turn' },
    ]);

    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);
    expect(canUpgradeCard({ uid: 'bt_u0', defId: 'si_bullet_time', upgrades: 0 }, def)).toBe(true);
    expect(canUpgradeCard({ uid: 'bt_u1', defId: 'si_bullet_time', upgrades: 1 }, def)).toBe(false);

    const baseResolved = resolveCard({ uid: 'bt_b', defId: 'si_bullet_time', upgrades: 0 }, def);
    expect(baseResolved.cost).toBe(3);
    expect(baseResolved.effects).toEqual(def.effects);

    const upgResolved = resolveCard({ uid: 'bt_u', defId: 'si_bullet_time', upgrades: 1 }, def);
    expect(upgResolved.name).toBe('Stopped Heartbeat+');
    expect(upgResolved.cost).toBe(2);
    expect(upgResolved.description).toBe(def.description);
    expect(upgResolved.effects).toEqual(def.effects);

    const html = renderToStaticMarkup(
      createElement(CardView, {
        card: { uid: 'bt_view', defId: 'si_bullet_time', upgrades: 0 },
        def,
        playable: true,
      }),
    );
    expect(html).toContain('data-testid="card-si_bullet_time"');
    expect(html).toContain('Stopped Heartbeat');
  });

  it('reduces all non-X-cost, playable-type cards in hand to 0 (including Grand Finale and expensive/modified cards) and applies no_draw', () => {
    let run = startSilentCombat(87001);
    run.combat!.energy = 3;
    run.combat!.hpLostCountThisCombat = 4; // Masterful Stab would normally cost 4
    run.combat!.drawPile = makeDummyCards('bt_draw', 3, 'si_defend'); // Grand Finale is NOT playable yet!

    const wraithForm: CardInstance = { uid: 'bt_wf', defId: 'si_wraith_form', upgrades: 0 };
    const predator: CardInstance = {
      uid: 'bt_pred',
      defId: 'si_predator',
      upgrades: 0,
      combatCostOverride: 3, // Snecko Eye cost override
      combatCostDelta: 1,
    };
    const masterfulStab: CardInstance = { uid: 'bt_ms', defId: 'si_masterful_stab', upgrades: 0 };
    const grandFinale: CardInstance = { uid: 'bt_gf', defId: 'si_grand_finale', upgrades: 0 };
    const skewer: CardInstance = { uid: 'bt_skw', defId: 'si_skewer', upgrades: 0 };
    const reflex: CardInstance = { uid: 'bt_ref', defId: 'si_reflex', upgrades: 0 };
    const bulletTime: CardInstance = { uid: 'bt_card', defId: 'si_bullet_time', upgrades: 0 };

    run.combat!.hand = [
      bulletTime,
      wraithForm,
      predator,
      masterfulStab,
      grandFinale,
      skewer,
      reflex,
    ];

    expect(isCardPlayableInCombat(run.combat!, grandFinale, CONTENT_REGISTRY, run)).toBe(false);
    expect(
      getEffectiveCardCost(run.combat!, masterfulStab, CONTENT_REGISTRY.cards['si_masterful_stab'], run),
    ).toBe(4);
    expect(
      getEffectiveCardCost(run.combat!, predator, CONTENT_REGISTRY.cards['si_predator'], run),
    ).toBe(4);

    run = playCardAction(run, 'bt_card', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.playerStatuses.no_draw).toBe(1);
    expect(run.combat!.discardPile.some((c) => c.uid === 'bt_card')).toBe(true);
    expect(run.combat!.exhaustPile.some((c) => c.uid === 'bt_card')).toBe(false);

    // Every non-X-cost, non-unplayable card in hand got turnCostOverride = 0 (even Grand Finale with non-empty drawPile)
    const findHand = (uid: string) => run.combat!.hand.find((c) => c.uid === uid)!;
    expect(findHand('bt_wf').turnCostOverride).toBe(0);
    expect(findHand('bt_pred').turnCostOverride).toBe(0);
    expect(findHand('bt_ms').turnCostOverride).toBe(0);
    expect(findHand('bt_gf').turnCostOverride).toBe(0);

    // X-cost and unplayable cards are NOT given turnCostOverride
    expect(findHand('bt_skw').turnCostOverride).toBeUndefined();
    expect(findHand('bt_ref').turnCostOverride).toBeUndefined();

    // Effective cost and live metrics reflect 0 cost
    expect(
      getEffectiveCardCost(run.combat!, findHand('bt_wf'), CONTENT_REGISTRY.cards['si_wraith_form'], run),
    ).toBe(0);
    expect(
      getEffectiveCardCost(run.combat!, findHand('bt_pred'), CONTENT_REGISTRY.cards['si_predator'], run),
    ).toBe(0);
    expect(
      getEffectiveCardCost(run.combat!, findHand('bt_ms'), CONTENT_REGISTRY.cards['si_masterful_stab'], run),
    ).toBe(0);
    expect(
      getEffectiveCardCost(run.combat!, findHand('bt_gf'), CONTENT_REGISTRY.cards['si_grand_finale'], run),
    ).toBe(0);
    expect(
      computeLiveCardMetrics(
        run,
        run.combat!,
        findHand('bt_wf'),
        CONTENT_REGISTRY.cards['si_wraith_form'],
        run.combat!.enemies[0],
        CONTENT_REGISTRY,
      ).liveCost,
    ).toBe(0);

    // Grand Finale still enforces empty draw pile, while Wraith Form & Predator & Masterful Stab are playable at 0 Energy!
    expect(isCardPlayableInCombat(run.combat!, findHand('bt_gf'), CONTENT_REGISTRY, run)).toBe(false);
    expect(isCardPlayableInCombat(run.combat!, findHand('bt_wf'), CONTENT_REGISTRY, run)).toBe(true);
    expect(isCardPlayableInCombat(run.combat!, findHand('bt_pred'), CONTENT_REGISTRY, run)).toBe(true);
    expect(isCardPlayableInCombat(run.combat!, findHand('bt_ms'), CONTENT_REGISTRY, run)).toBe(true);

    // Play expensive cards for 0 Energy; Masterful Stab stays 0 even if HP is lost later this turn
    const enemyUid = run.combat!.enemies[0].uid;
    run = playCardAction(run, 'bt_wf', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.playerStatuses.intangible).toBe(2);

    run = playCardAction(run, 'bt_pred', enemyUid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.enemies[0].hp).toBe(485); // 500 - 15

    // Even if enemy had thorns / player lost HP, turnCostOverride = 0 beats costIncreasePerHpLoss
    run.combat!.hpLostCountThisCombat = 10;
    expect(
      getEffectiveCardCost(run.combat!, findHand('bt_ms'), CONTENT_REGISTRY.cards['si_masterful_stab'], run),
    ).toBe(0);
    run = playCardAction(run, 'bt_ms', enemyUid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.enemies[0].hp).toBe(473); // 485 - 12

    // If drawPile becomes empty later this turn, Grand Finale can still be played for 0
    run.combat!.drawPile = [];
    expect(isCardPlayableInCombat(run.combat!, findHand('bt_gf'), CONTENT_REGISTRY, run)).toBe(true);
    run = playCardAction(run, 'bt_gf', undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(423); // 473 - 50
  });

  it('upgraded Bullet Time+ costs 2 Energy and blocks subsequent card draws while allowing generated cards', () => {
    let run = startSilentCombat(87002);
    run.combat!.energy = 3;
    run.combat!.drawPile = makeDummyCards('bt_upg_d', 5, 'si_strike');
    run.combat!.hand = [
      { uid: 'bt_upg', defId: 'si_bullet_time', upgrades: 1 },
      { uid: 'bt_qs', defId: 'si_quick_slash', upgrades: 0 },
      { uid: 'bt_bd', defId: 'si_blade_dance', upgrades: 0 },
      { uid: 'bt_skw_upg', defId: 'si_skewer', upgrades: 0 },
    ];

    run = playCardAction(run, 'bt_upg', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(1);
    expect(run.combat!.playerStatuses.no_draw).toBe(1);

    // Quick Slash deals damage for 0 Energy, but its draw is blocked by no_draw
    const handBeforeDraw = run.combat!.hand.length;
    const drawPileBefore = run.combat!.drawPile.length;
    run = playCardAction(run, 'bt_qs', run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(492);
    expect(run.combat!.hand.length).toBe(handBeforeDraw - 1);
    expect(run.combat!.drawPile.length).toBe(drawPileBefore);

    // Blade Dance still adds 3 Shivs to hand (adding cards != drawing)
    run = playCardAction(run, 'bt_bd', undefined, CONTENT_REGISTRY);
    expect(run.combat!.hand.filter((c) => c.defId === 'shiv').length).toBe(3);

    // Skewer (X-cost) still spends remaining 1 Energy as X=1
    run = playCardAction(run, 'bt_skw_upg', run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.enemies[0].hp).toBe(485); // 492 - 7
  });

  it('clears turnCostOverride and no_draw at end of turn across all piles (including Retained cards)', () => {
    let run = startSilentCombat(87003);
    run.combat!.energy = 4;
    run.combat!.playerStatuses.well_laid_plans = 1;
    run.combat!.drawPile = makeDummyCards('bt_eot_d', 8, 'si_defend');
    run.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };

    const keptExpensive: CardInstance = { uid: 'bt_keep', defId: 'si_wraith_form', upgrades: 0 };
    const setupTarget: CardInstance = { uid: 'bt_setup_t', defId: 'si_predator', upgrades: 0 };
    const exhaustedTarget: CardInstance = { uid: 'bt_exh_t', defId: 'si_die_die_die', upgrades: 0 };
    const discardedTarget: CardInstance = { uid: 'bt_disc_t', defId: 'si_dash', upgrades: 0 };

    run.combat!.hand = [
      { uid: 'bt_eot', defId: 'si_bullet_time', upgrades: 0 },
      { uid: 'bt_setup', defId: 'si_setup', upgrades: 0 },
      keptExpensive,
      setupTarget,
      exhaustedTarget,
      discardedTarget,
    ];

    run = playCardAction(run, 'bt_eot', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(1);
    expect(run.combat!.playerStatuses.no_draw).toBe(1);
    const findInHand = (uid: string) => run.combat!.hand.find((c) => c.uid === uid)!;
    expect(findInHand('bt_keep').turnCostOverride).toBe(0);
    expect(findInHand('bt_setup_t').turnCostOverride).toBe(0);
    expect(findInHand('bt_exh_t').turnCostOverride).toBe(0);
    expect(findInHand('bt_disc_t').turnCostOverride).toBe(0);

    // Exhaust Die Die Die for 0, and Setup Predator onto drawPile
    run = playCardAction(run, 'bt_exh_t', undefined, CONTENT_REGISTRY);
    expect(run.combat!.exhaustPile.some((c) => c.uid === 'bt_exh_t')).toBe(true);

    run = playCardAction(run, 'bt_setup', undefined, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice?.kind).toBe('setup_from_hand');
    run = resolveCombatChoiceAction(run, ['bt_setup_t'], CONTENT_REGISTRY);
    const topDraw = run.combat!.drawPile[run.combat!.drawPile.length - 1];
    expect(topDraw.uid).toBe('bt_setup_t');
    expect(topDraw.freeUntilPlayed).toBe(true);

    // End turn -> Retain Wraith Form via Well-Laid Plans, discard Dash
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice?.kind).toBe('retain_from_hand');
    run = resolveCombatChoiceAction(run, ['bt_keep'], CONTENT_REGISTRY);
    run = resolveEnemyStepAction(run, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    run = finishEnemyTurnAction(run, CONTENT_REGISTRY);

    // Turn 2: no_draw is cleared so normal draws happen (including Setup's Predator!)
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.playerStatuses.no_draw).toBeUndefined();
    expect(run.combat!.hand.some((c) => c.uid === 'bt_keep')).toBe(true);
    expect(run.combat!.hand.some((c) => c.uid === 'bt_setup_t')).toBe(true);

    // turnCostOverride was cleared on EVERY pile:
    // - Retained Wraith Form reverts to cost 3
    const keptCard = findInHand('bt_keep');
    expect(keptCard.turnCostOverride).toBeUndefined();
    expect(
      getEffectiveCardCost(run.combat!, keptCard, CONTENT_REGISTRY.cards['si_wraith_form'], run),
    ).toBe(3);
    // - Discarded Dash has turnCostOverride cleared
    const discardedCard = run.combat!.discardPile.find((c) => c.uid === 'bt_disc_t')!;
    expect(discardedCard.turnCostOverride).toBeUndefined();
    // - Exhausted Die Die Die has turnCostOverride cleared
    const exhaustedCard = run.combat!.exhaustPile.find((c) => c.uid === 'bt_exh_t')!;
    expect(exhaustedCard.turnCostOverride).toBeUndefined();
    // - Setup's Predator has turnCostOverride cleared, while freeUntilPlayed keeps it 0 until played
    const setupCard = findInHand('bt_setup_t');
    expect(setupCard.turnCostOverride).toBeUndefined();
    expect(setupCard.freeUntilPlayed).toBe(true);
    expect(
      getEffectiveCardCost(run.combat!, setupCard, CONTENT_REGISTRY.cards['si_predator'], run),
    ).toBe(0);
  });

  it('allows Artifact to negate no_draw while still reducing hand costs, and handles Burst safely', () => {
    let run = startSilentCombat(87004);
    run.combat!.energy = 5;
    run.combat!.playerStatuses.artifact = 1;
    run.combat!.playerStatuses.burst = 1;
    run.combat!.drawPile = makeDummyCards('bt_art_d', 5, 'si_defend');
    run.combat!.hand = [
      { uid: 'bt_art', defId: 'si_bullet_time', upgrades: 0 },
      { uid: 'bt_art_qs', defId: 'si_quick_slash', upgrades: 0 },
      { uid: 'bt_art_dash', defId: 'si_dash', upgrades: 0 },
    ];

    // Burst plays Bullet Time twice:
    // 1st play: Artifact negates no_draw (0 Artifact left), reduces hand to 0
    // 2nd play: applies no_draw: 1 cleanly, reduces hand to 0 again
    run = playCardAction(run, 'bt_art', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(2);
    expect(run.combat!.playerStatuses.artifact).toBeUndefined();
    expect(run.combat!.playerStatuses.no_draw).toBe(1);
    expect(
      getEffectiveCardCost(run.combat!, run.combat!.hand[0], CONTENT_REGISTRY.cards['si_quick_slash'], run),
    ).toBe(0);
    expect(
      getEffectiveCardCost(run.combat!, run.combat!.hand[1], CONTENT_REGISTRY.cards['si_dash'], run),
    ).toBe(0);

    // Single Bullet Time with 1 Artifact: no_draw is negated, draws still work!
    let runArtOnly = startSilentCombat(87005);
    runArtOnly.combat!.energy = 3;
    runArtOnly.combat!.playerStatuses.artifact = 1;
    runArtOnly.combat!.drawPile = makeDummyCards('bt_ao_d', 3, 'si_defend');
    runArtOnly.combat!.hand = [
      { uid: 'bt_ao', defId: 'si_bullet_time', upgrades: 0 },
      { uid: 'bt_ao_qs', defId: 'si_quick_slash', upgrades: 0 },
    ];

    runArtOnly = playCardAction(runArtOnly, 'bt_ao', undefined, CONTENT_REGISTRY);
    expect(runArtOnly.combat!.playerStatuses.artifact).toBeUndefined();
    expect(runArtOnly.combat!.playerStatuses.no_draw).toBeUndefined();
    expect(runArtOnly.combat!.hand[0].turnCostOverride).toBe(0);

    runArtOnly = playCardAction(
      runArtOnly,
      'bt_ao_qs',
      runArtOnly.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(runArtOnly.combat!.hand.length).toBe(1); // Drew 1 card since Artifact blocked no_draw!
  });
});

describe('si_doppelganger (Doppelganger)', () => {
  it('defines canonical metadata, reward pool membership, upgrade behavior, and CardView rendering', () => {
    const def = CONTENT_REGISTRY.cards['si_doppelganger'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Doppelganger');
    expect(def.type).toBe('skill');
    expect(def.rarity).toBe('rare');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(0);
    expect(def.target).toBe('self');
    expect(def.isXCost).toBe(true);
    expect(def.exhaust).toBe(true);
    expect(def.description).toBe('Next turn, draw X cards and gain X Energy. Exhaust.');
    expect(def.description.length).toBeLessThan(85);
    expect(def.effects).toEqual([
      { kind: 'next_turn_draw', amount: 1, xTimes: true },
      { kind: 'next_turn_energy', amount: 1, xTimes: true },
    ]);

    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);
    expect(canUpgradeCard({ uid: 'dop_u0', defId: 'si_doppelganger', upgrades: 0 }, def)).toBe(true);
    expect(canUpgradeCard({ uid: 'dop_u1', defId: 'si_doppelganger', upgrades: 1 }, def)).toBe(false);

    const baseResolved = resolveCard({ uid: 'dop_b', defId: 'si_doppelganger', upgrades: 0 }, def);
    expect(baseResolved.isXCost).toBe(true);
    expect(baseResolved.exhaust).toBe(true);
    expect(baseResolved.effects).toEqual([
      { kind: 'next_turn_draw', amount: 1, xTimes: true },
      { kind: 'next_turn_energy', amount: 1, xTimes: true },
    ]);

    const upgResolved = resolveCard({ uid: 'dop_u', defId: 'si_doppelganger', upgrades: 1 }, def);
    expect(upgResolved.name).toBe('Doppelganger+');
    expect(upgResolved.isXCost).toBe(true);
    expect(upgResolved.exhaust).toBe(true);
    expect(upgResolved.description).toBe('Next turn, draw X+1 cards and gain X+1 Energy. Exhaust.');
    expect(upgResolved.description.length).toBeLessThan(85);
    expect(upgResolved.effects).toEqual([
      { kind: 'next_turn_draw', amount: 1, xTimes: true, xBonus: 1 },
      { kind: 'next_turn_energy', amount: 1, xTimes: true, xBonus: 1 },
    ]);

    const html = renderToStaticMarkup(
      createElement(CardView, {
        card: { uid: 'dop_view', defId: 'si_doppelganger', upgrades: 0 },
        def,
        playable: true,
      }),
    );
    expect(html).toContain('data-testid="card-si_doppelganger"');
    expect(html).toContain('Doppelganger');
    expect(html).toContain('>X<');
    expect(html).toContain('EXH');
  });

  it('handles base X=0 and X=3 in both computeLiveCardMetrics() and next-turn execution', () => {
    const def = CONTENT_REGISTRY.cards['si_doppelganger'];

    // X = 0
    let run0 = startSilentCombat(88001);
    run0.combat!.energy = 0;
    run0.combat!.drawPile = makeDummyCards('dop0_d', 12, 'si_defend');
    run0.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    const card0: CardInstance = {
      uid: 'dop_x0',
      defId: 'si_doppelganger',
      upgrades: 0,
      combatCostOverride: 3, // Snecko Eye does not override X-cost to 3
    };
    run0.combat!.hand = [card0];

    expect(getEffectiveCardCost(run0.combat!, card0, def, run0)).toBe(0);
    expect(isCardPlayableInCombat(run0.combat!, card0, CONTENT_REGISTRY, run0)).toBe(true);
    const metrics0 = computeLiveCardMetrics(run0, run0.combat!, card0, def, null, CONTENT_REGISTRY);
    expect(metrics0.liveCost).toBeUndefined();
    expect(metrics0.description).toBe('Next turn, draw X cards and gain X Energy. Exhaust.');

    run0 = playCardAction(run0, 'dop_x0', undefined, CONTENT_REGISTRY);
    expect(run0.combat!.energy).toBe(0);
    expect(run0.combat!.nextTurnDraw).toBe(0);
    expect(run0.combat!.nextTurnEnergy).toBe(0);
    expect(run0.combat!.exhaustPile.some((c) => c.uid === 'dop_x0')).toBe(true);
    expect(run0.combat!.discardPile.some((c) => c.uid === 'dop_x0')).toBe(false);

    run0 = endTurnAction(run0, CONTENT_REGISTRY);
    expect(run0.combat!.turn).toBe(2);
    expect(run0.combat!.hand).toHaveLength(5);
    expect(run0.combat!.energy).toBe(3);

    // X = 3
    let run3 = startSilentCombat(88002);
    run3.combat!.energy = 3;
    run3.combat!.drawPile = makeDummyCards('dop3_d', 12, 'si_defend');
    run3.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    const card3: CardInstance = { uid: 'dop_x3', defId: 'si_doppelganger', upgrades: 0 };
    run3.combat!.hand = [card3];

    const metrics3 = computeLiveCardMetrics(run3, run3.combat!, card3, def, null, CONTENT_REGISTRY);
    expect(metrics3.liveCost).toBeUndefined();
    expect(metrics3.description).toBe('Next turn, draw X cards and gain X Energy. Exhaust.');

    run3 = playCardAction(run3, 'dop_x3', undefined, CONTENT_REGISTRY);
    expect(run3.combat!.energy).toBe(0);
    expect(run3.combat!.nextTurnDraw).toBe(3);
    expect(run3.combat!.nextTurnEnergy).toBe(3);
    expect(run3.combat!.exhaustPile.some((c) => c.uid === 'dop_x3')).toBe(true);

    run3 = endTurnAction(run3, CONTENT_REGISTRY);
    expect(run3.combat!.turn).toBe(2);
    expect(run3.combat!.hand).toHaveLength(8); // 5 base + 3 from Doppelganger
    expect(run3.combat!.energy).toBe(6); // 3 base + 3 from Doppelganger
    expect(run3.combat!.nextTurnDraw).toBe(0);
    expect(run3.combat!.nextTurnEnergy).toBe(0);
  });

  it('handles Upgraded (+1) X=0 and X=3 in both computeLiveCardMetrics() and next-turn execution', () => {
    const def = CONTENT_REGISTRY.cards['si_doppelganger'];

    // Upgraded, X = 0 -> draw 1, gain 1 Energy next turn
    let runU0 = startSilentCombat(88003);
    runU0.combat!.energy = 0;
    runU0.combat!.drawPile = makeDummyCards('dopu0_d', 12, 'si_defend');
    runU0.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    const cardU0: CardInstance = { uid: 'dop_ux0', defId: 'si_doppelganger', upgrades: 1 };
    runU0.combat!.hand = [cardU0];

    const metricsU0 = computeLiveCardMetrics(runU0, runU0.combat!, cardU0, def, null, CONTENT_REGISTRY);
    expect(metricsU0.liveCost).toBeUndefined();
    expect(metricsU0.description).toBe('Next turn, draw X+1 cards and gain X+1 Energy. Exhaust.');

    runU0 = playCardAction(runU0, 'dop_ux0', undefined, CONTENT_REGISTRY);
    expect(runU0.combat!.energy).toBe(0);
    expect(runU0.combat!.nextTurnDraw).toBe(1);
    expect(runU0.combat!.nextTurnEnergy).toBe(1);
    expect(runU0.combat!.exhaustPile.some((c) => c.uid === 'dop_ux0')).toBe(true);

    runU0 = endTurnAction(runU0, CONTENT_REGISTRY);
    expect(runU0.combat!.turn).toBe(2);
    expect(runU0.combat!.hand).toHaveLength(6); // 5 + 1
    expect(runU0.combat!.energy).toBe(4); // 3 + 1

    // Upgraded, X = 3 -> draw 4, gain 4 Energy next turn
    let runU3 = startSilentCombat(88004);
    runU3.combat!.energy = 3;
    runU3.combat!.drawPile = makeDummyCards('dopu3_d', 12, 'si_defend');
    runU3.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    const cardU3: CardInstance = { uid: 'dop_ux3', defId: 'si_doppelganger', upgrades: 1 };
    runU3.combat!.hand = [cardU3];

    const metricsU3 = computeLiveCardMetrics(runU3, runU3.combat!, cardU3, def, null, CONTENT_REGISTRY);
    expect(metricsU3.liveCost).toBeUndefined();
    expect(metricsU3.description).toBe('Next turn, draw X+1 cards and gain X+1 Energy. Exhaust.');

    runU3 = playCardAction(runU3, 'dop_ux3', undefined, CONTENT_REGISTRY);
    expect(runU3.combat!.energy).toBe(0);
    expect(runU3.combat!.nextTurnDraw).toBe(4);
    expect(runU3.combat!.nextTurnEnergy).toBe(4);
    expect(runU3.combat!.exhaustPile.some((c) => c.uid === 'dop_ux3')).toBe(true);

    runU3 = endTurnAction(runU3, CONTENT_REGISTRY);
    expect(runU3.combat!.turn).toBe(2);
    expect(runU3.combat!.hand).toHaveLength(9); // 5 + 4
    expect(runU3.combat!.energy).toBe(7); // 3 + 4
  });

  it('applies Chemical X (+2) to both computeLiveCardMetrics() and execution for base and upgraded at X=0 and X=3', () => {
    const def = CONTENT_REGISTRY.cards['si_doppelganger'];

    // 1. Base, 0 Energy + Chemical X (+2) -> X=2 preview and +2/+2 next turn
    let runB0 = startSilentCombat(88005);
    runB0.relics = [{ defId: 'chemical_x', copies: 1, equipped: true }];
    runB0.combat!.energy = 0;
    runB0.combat!.drawPile = makeDummyCards('dchb0_d', 15, 'si_defend');
    runB0.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    const cB0: CardInstance = { uid: 'dch_b0', defId: 'si_doppelganger', upgrades: 0 };
    runB0.combat!.hand = [cB0];

    const mB0 = computeLiveCardMetrics(runB0, runB0.combat!, cB0, def, null, CONTENT_REGISTRY);
    expect(mB0.liveCost).toBeUndefined();
    expect(mB0.description).toBe('Next turn, draw X cards and gain X Energy. Exhaust. (X=2)');

    runB0 = playCardAction(runB0, 'dch_b0', undefined, CONTENT_REGISTRY);
    expect(runB0.combat!.energy).toBe(0);
    expect(runB0.combat!.nextTurnDraw).toBe(2);
    expect(runB0.combat!.nextTurnEnergy).toBe(2);

    runB0 = endTurnAction(runB0, CONTENT_REGISTRY);
    expect(runB0.combat!.hand).toHaveLength(7); // 5 + 2
    expect(runB0.combat!.energy).toBe(5); // 3 + 2

    // 2. Base, 3 Energy + Chemical X (+2) -> X=5 preview and +5/+5 next turn (hand capped at 10)
    let runB3 = startSilentCombat(88006);
    runB3.relics = [{ defId: 'chemical_x', copies: 1, equipped: true }];
    runB3.combat!.energy = 3;
    runB3.combat!.drawPile = makeDummyCards('dchb3_d', 15, 'si_defend');
    runB3.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    const cB3: CardInstance = { uid: 'dch_b3', defId: 'si_doppelganger', upgrades: 0 };
    runB3.combat!.hand = [cB3];

    const mB3 = computeLiveCardMetrics(runB3, runB3.combat!, cB3, def, null, CONTENT_REGISTRY);
    expect(mB3.description).toBe('Next turn, draw X cards and gain X Energy. Exhaust. (X=5)');

    runB3 = playCardAction(runB3, 'dch_b3', undefined, CONTENT_REGISTRY);
    expect(runB3.combat!.energy).toBe(0);
    expect(runB3.combat!.nextTurnDraw).toBe(5);
    expect(runB3.combat!.nextTurnEnergy).toBe(5);

    runB3 = endTurnAction(runB3, CONTENT_REGISTRY);
    expect(runB3.combat!.hand).toHaveLength(10); // 5 + 5 = 10 (MAX_HAND = 10)
    expect(runB3.combat!.energy).toBe(8); // 3 + 5

    // 3. Upgraded (+1), 0 Energy + Chemical X (+2) -> X=2 preview, executes X+1 = 3
    let runU0 = startSilentCombat(88007);
    runU0.relics = [{ defId: 'chemical_x', copies: 1, equipped: true }];
    runU0.combat!.energy = 0;
    runU0.combat!.drawPile = makeDummyCards('dchu0_d', 15, 'si_defend');
    runU0.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    const cU0: CardInstance = { uid: 'dch_u0', defId: 'si_doppelganger', upgrades: 1 };
    runU0.combat!.hand = [cU0];

    const mU0 = computeLiveCardMetrics(runU0, runU0.combat!, cU0, def, null, CONTENT_REGISTRY);
    expect(mU0.description).toBe('Next turn, draw X+1 cards and gain X+1 Energy. Exhaust. (X=2)');

    runU0 = playCardAction(runU0, 'dch_u0', undefined, CONTENT_REGISTRY);
    expect(runU0.combat!.nextTurnDraw).toBe(3); // (0 + 2) + 1
    expect(runU0.combat!.nextTurnEnergy).toBe(3);

    runU0 = endTurnAction(runU0, CONTENT_REGISTRY);
    expect(runU0.combat!.hand).toHaveLength(8); // 5 + 3
    expect(runU0.combat!.energy).toBe(6); // 3 + 3

    // 4. Upgraded (+1), 3 Energy + Chemical X (+2) -> X=5 preview, executes X+1 = 6
    let runU3 = startSilentCombat(88008);
    runU3.relics = [{ defId: 'chemical_x', copies: 1, equipped: true }];
    runU3.combat!.energy = 3;
    runU3.combat!.drawPile = makeDummyCards('dchu3_d', 15, 'si_defend');
    runU3.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    const cU3: CardInstance = { uid: 'dch_u3', defId: 'si_doppelganger', upgrades: 1 };
    runU3.combat!.hand = [cU3];

    const mU3 = computeLiveCardMetrics(runU3, runU3.combat!, cU3, def, null, CONTENT_REGISTRY);
    expect(mU3.description).toBe('Next turn, draw X+1 cards and gain X+1 Energy. Exhaust. (X=5)');

    runU3 = playCardAction(runU3, 'dch_u3', undefined, CONTENT_REGISTRY);
    expect(runU3.combat!.energy).toBe(0);
    expect(runU3.combat!.nextTurnDraw).toBe(6); // (3 + 2) + 1
    expect(runU3.combat!.nextTurnEnergy).toBe(6);

    runU3 = endTurnAction(runU3, CONTENT_REGISTRY);
    expect(runU3.combat!.hand).toHaveLength(10); // 5 + 6 capped at MAX_HAND = 10
    expect(runU3.combat!.energy).toBe(9); // 3 + 6

    // 5. Unequipped Chemical X grants +0 in preview and execution
    let runUnequip = startSilentCombat(88009);
    runUnequip.relics = [{ defId: 'chemical_x', copies: 1, equipped: false }];
    runUnequip.combat!.energy = 0;
    const cUn: CardInstance = { uid: 'dch_un', defId: 'si_doppelganger', upgrades: 0 };
    runUnequip.combat!.hand = [cUn];
    const mUn = computeLiveCardMetrics(runUnequip, runUnequip.combat!, cUn, def, null, CONTENT_REGISTRY);
    expect(mUn.description).toBe('Next turn, draw X cards and gain X Energy. Exhaust.');
    runUnequip = playCardAction(runUnequip, 'dch_un', undefined, CONTENT_REGISTRY);
    expect(runUnequip.combat!.nextTurnDraw).toBe(0);
    expect(runUnequip.combat!.nextTurnEnergy).toBe(0);
  });

  it('duplicates cleanly with Burst, stacks with Outmaneuver/Predator, and triggers After Image, Dark Embrace, and Feel No Pain', () => {
    let run = startSilentCombat(88010);
    run.combat!.energy = 2;
    run.combat!.block = 0;
    run.combat!.playerStatuses.burst = 1;
    run.combat!.playerStatuses.after_image = 1;
    run.combat!.playerStatuses.dark_embrace = 1;
    run.combat!.playerStatuses.feel_no_pain = 3;
    run.combat!.nextTurnDraw = 2; // e.g. from Predator
    run.combat!.nextTurnEnergy = 2; // e.g. from Outmaneuver
    run.combat!.drawPile = [{ uid: 'de_draw', defId: 'si_strike', upgrades: 0 }];
    run.combat!.hand = [{ uid: 'dop_syn', defId: 'si_doppelganger', upgrades: 1 }];

    run = playCardAction(run, 'dop_syn', undefined, CONTENT_REGISTRY);

    // Burst plays Doppelganger+ twice with X=2: each copy adds X+1 = 3 -> +6 draw, +6 energy on top of +2/+2 = 8/8
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.playerStatuses.burst).toBeUndefined();
    expect(run.combat!.nextTurnDraw).toBe(8);
    expect(run.combat!.nextTurnEnergy).toBe(8);
    // After Image fires twice (+2 Block), Feel No Pain fires once on Exhaust (+3 Block) = 5 Block
    expect(run.combat!.block).toBe(5);
    // Dark Embrace draws 1 card when Doppelganger exhausts
    expect(run.combat!.hand.map((c) => c.uid)).toEqual(['de_draw']);
    expect(run.combat!.exhaustPile.some((c) => c.uid === 'dop_syn')).toBe(true);
  });
});

describe('si_envenom (Envenom)', () => {
  it('defines base (2 cost) and upgraded (1 cost) Envenom in Silent rare pool with glossary support', () => {
    const def = CONTENT_REGISTRY.cards['si_envenom'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Envenom');
    expect(def.type).toBe('power');
    expect(def.rarity).toBe('rare');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(2);
    expect(def.target).toBe('self');
    expect(def.excludeFromRewards).toBeUndefined();
    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);

    const base = resolveCard({ uid: 'env_b', defId: 'si_envenom', upgrades: 0 }, def);
    expect(base.cost).toBe(2);
    expect(base.effects).toEqual([{ kind: 'apply_status', status: 'envenom', amount: 1, target: 'self' }]);
    expect(base.description).toBe('Whenever an Attack deals unblocked damage, apply 1 Poison.');

    const upg = resolveCard({ uid: 'env_u', defId: 'si_envenom', upgrades: 1 }, def);
    expect(upg.cost).toBe(1);
    expect(upg.effects).toEqual([{ kind: 'apply_status', status: 'envenom', amount: 1, target: 'self' }]);
    expect(upg.description).toBe('Whenever an Attack deals unblocked damage, apply 1 Poison.');

    expect(canUpgradeCard({ uid: 'env_b', defId: 'si_envenom', upgrades: 0 }, def)).toBe(true);
    expect(canUpgradeCard({ uid: 'env_u', defId: 'si_envenom', upgrades: 1 }, def)).toBe(false);
    expect(STATUS_GLOSSARY.envenom).toBeDefined();
    expect(getCardKeywords(def).some((k) => k.sigilKey === 'envenom')).toBe(true);
  });

  it('applies envenom: 1 (2 base / 1 upgraded cost), stacks across multiple plays and Echo Form, and consumes as a Power', () => {
    // Base Envenom costs 2 Energy
    let run = startSilentCombat(89001);
    run.combat!.energy = 5;
    run.combat!.hand = [{ uid: 'env_1', defId: 'si_envenom', upgrades: 0 }];
    run = playCardAction(run, 'env_1', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(3);
    expect(run.combat!.playerStatuses.envenom).toBe(1);
    expect(run.combat!.discardPile.some((c) => c.uid === 'env_1')).toBe(false);
    expect(run.combat!.exhaustPile.some((c) => c.uid === 'env_1')).toBe(false);

    // Upgraded Envenom costs 1 Energy and stacks to 2
    run.combat!.hand = [{ uid: 'env_2', defId: 'si_envenom', upgrades: 1 }];
    run = playCardAction(run, 'env_2', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(2);
    expect(run.combat!.playerStatuses.envenom).toBe(2);

    // Unblocked Strike now applies 2 Poison
    const e0 = run.combat!.enemies[0];
    e0.hp = 500;
    e0.block = 0;
    e0.statuses = {};
    run.combat!.hand = [{ uid: 'str_1', defId: 'si_strike', upgrades: 0 }];
    run = playCardAction(run, 'str_1', e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(494);
    expect(run.combat!.enemies[0].statuses.poison).toBe(2);

    // Echo Form duplicates Envenom+ -> envenom: 2
    let runEcho = startSilentCombat(89002);
    runEcho.combat!.energy = 3;
    runEcho.combat!.playerStatuses.echo_form = 1;
    runEcho.combat!.hand = [{ uid: 'env_echo', defId: 'si_envenom', upgrades: 1 }];
    runEcho = playCardAction(runEcho, 'env_echo', undefined, CONTENT_REGISTRY);
    expect(runEcho.combat!.energy).toBe(2);
    expect(runEcho.combat!.playerStatuses.envenom).toBe(2);
  });

  it('applies Poison on unblocked or partially blocked Attack damage, NOT on fully blocked or 0-damage Attacks, and respects The Boot & Heart cap', () => {
    // 1. Unblocked Attack applies Poison and emits poison VFX
    let run = startSilentCombat(89003);
    run.combat!.playerStatuses.envenom = 1;
    const e0 = run.combat!.enemies[0];
    e0.hp = 500;
    e0.block = 0;
    e0.statuses = {};
    run.combat!.hand = [{ uid: 'env_atk1', defId: 'si_strike', upgrades: 0 }];
    run = playCardAction(run, 'env_atk1', e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(494);
    expect(run.combat!.enemies[0].statuses.poison).toBe(1);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'poison' && v.targetId === e0.uid && v.value === 1,
      ),
    ).toBe(true);

    // 2. Partially blocked Attack (Block 4 vs 6 dmg -> 2 HP loss) STILL triggers Envenom
    run.combat!.enemies[0].block = 4;
    run.combat!.hand = [{ uid: 'env_atk2', defId: 'si_strike', upgrades: 0 }];
    run = playCardAction(run, 'env_atk2', e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].block).toBe(0);
    expect(run.combat!.enemies[0].hp).toBe(492);
    expect(run.combat!.enemies[0].statuses.poison).toBe(2);

    // 3. Fully blocked Attack (Block 10 vs 6 dmg -> 0 HP loss) does NOT trigger Envenom
    run.combat!.enemies[0].block = 10;
    run.combat!.hand = [{ uid: 'env_atk3', defId: 'si_strike', upgrades: 0 }];
    run = playCardAction(run, 'env_atk3', e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].block).toBe(4);
    expect(run.combat!.enemies[0].hp).toBe(492);
    expect(run.combat!.enemies[0].statuses.poison).toBe(2);

    // 4. Exact block (Block 6 vs 6 dmg -> 0 HP loss) does NOT trigger Envenom
    run.combat!.enemies[0].block = 6;
    run.combat!.hand = [{ uid: 'env_atk4', defId: 'si_strike', upgrades: 0 }];
    run = playCardAction(run, 'env_atk4', e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].block).toBe(0);
    expect(run.combat!.enemies[0].hp).toBe(492);
    expect(run.combat!.enemies[0].statuses.poison).toBe(2);

    // 5. 0-damage Attack (e.g. Strength -4 on Neutralize 3 dmg -> 0 dmg) does NOT trigger Envenom
    let runZero = startSilentCombat(89004);
    runZero.combat!.playerStatuses.envenom = 1;
    runZero.combat!.playerStatuses.strength = -4;
    runZero.combat!.enemies[0].hp = 500;
    runZero.combat!.enemies[0].block = 0;
    runZero.combat!.enemies[0].statuses = {};
    runZero.combat!.hand = [{ uid: 'env_z', defId: 'si_neutralize', upgrades: 0 }];
    runZero = playCardAction(runZero, 'env_z', runZero.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runZero.combat!.enemies[0].hp).toBe(500);
    expect(runZero.combat!.enemies[0].statuses.poison).toBeUndefined();

    // 6. The Boot increases 1 unblocked Attack dmg to 5 -> triggers Envenom; if blocked to 0, does not
    let runBoot = startSilentCombat(89005);
    runBoot.relics = [{ defId: 'the_boot', copies: 1, equipped: true }];
    runBoot.combat!.playerStatuses.envenom = 1;
    runBoot.combat!.playerStatuses.strength = -2; // Neutralize 3 - 2 = 1 dmg
    runBoot.combat!.enemies[0].hp = 500;
    runBoot.combat!.enemies[0].block = 0;
    runBoot.combat!.enemies[0].statuses = {};
    runBoot.combat!.hand = [{ uid: 'env_boot', defId: 'si_neutralize', upgrades: 0 }];
    runBoot = playCardAction(runBoot, 'env_boot', runBoot.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runBoot.combat!.enemies[0].hp).toBe(495); // The Boot boosted 1 -> 5
    expect(runBoot.combat!.enemies[0].statuses.poison).toBe(1);

    // 7. Corrupt Heart Invincible cap already reached (0 HP lost) -> does NOT trigger Envenom
    let runHeart = startSilentCombat(89006);
    runHeart.combat!.playerStatuses.envenom = 1;
    runHeart.combat!.enemies[0].defId = 'boss_corrupt_heart';
    runHeart.combat!.enemies[0].hp = 600;
    runHeart.combat!.enemies[0].block = 0;
    runHeart.combat!.enemies[0].statuses = {};
    runHeart.combat!.heartDamageThisTurn = 200;
    runHeart.combat!.hand = [{ uid: 'env_hrt', defId: 'si_strike', upgrades: 0 }];
    runHeart = playCardAction(runHeart, 'env_hrt', runHeart.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runHeart.combat!.enemies[0].hp).toBe(600);
    expect(runHeart.combat!.enemies[0].statuses.poison).toBeUndefined();
  });

  it('triggers once per unblocked hit on multi-hit and AoE Attacks (Shivs, Riddle with Holes, Flechettes, Dagger Spray, Bane)', () => {
    // 1. Multiple Shivs
    let run = startSilentCombat(89007);
    run.combat!.playerStatuses.envenom = 1;
    const e0 = run.combat!.enemies[0];
    e0.hp = 500;
    e0.block = 0;
    e0.statuses = {};
    run.combat!.hand = [
      { uid: 'env_s1', defId: 'shiv', upgrades: 0 },
      { uid: 'env_s2', defId: 'shiv', upgrades: 0 },
      { uid: 'env_s3', defId: 'shiv', upgrades: 0 },
    ];
    run = playCardAction(run, 'env_s1', e0.uid, CONTENT_REGISTRY);
    run = playCardAction(run, 'env_s2', e0.uid, CONTENT_REGISTRY);
    run = playCardAction(run, 'env_s3', e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(488); // 500 - 12
    expect(run.combat!.enemies[0].statuses.poison).toBe(3);

    // 2. Riddle with Holes (3 dmg x 5) against 4 Block: Hit 1 blocked, Hit 2 breaks Block + deals 2 HP, Hits 3-5 deal 3 HP each -> 4 Poison
    run.combat!.enemies[0].hp = 500;
    run.combat!.enemies[0].block = 4;
    run.combat!.enemies[0].statuses = {};
    run.combat!.hand = [{ uid: 'env_rwh', defId: 'si_riddle_with_holes', upgrades: 0 }];
    run = playCardAction(run, 'env_rwh', e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].block).toBe(0);
    expect(run.combat!.enemies[0].hp).toBe(489); // 500 - (15 - 4)
    expect(run.combat!.enemies[0].statuses.poison).toBe(4);

    // 3. Flechettes with 3 Skills in hand -> 3 hits -> 3 Poison
    run.combat!.enemies[0].hp = 500;
    run.combat!.enemies[0].block = 0;
    run.combat!.enemies[0].statuses = {};
    run.combat!.hand = [
      { uid: 'env_fl', defId: 'si_flechettes', upgrades: 0 },
      { uid: 'env_fl_sk1', defId: 'si_defend', upgrades: 0 },
      { uid: 'env_fl_sk2', defId: 'si_defend', upgrades: 0 },
      { uid: 'env_fl_sk3', defId: 'si_defend', upgrades: 0 },
    ];
    run = playCardAction(run, 'env_fl', e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(488); // 500 - 4*3
    expect(run.combat!.enemies[0].statuses.poison).toBe(3);

    // 4. Dagger Spray (4 dmg x 2 to ALL enemies): Enemy A (0 Block) -> 2 Poison; Enemy B (5 Block) -> 1 Poison
    let runAoE = startSilentCombat(89008);
    runAoE.combat!.playerStatuses.envenom = 1;
    const a0 = runAoE.combat!.enemies[0];
    a0.hp = 500;
    a0.block = 0;
    a0.statuses = {};
    const a1 = { ...a0, uid: 'env_a1', name: `${a0.name} B`, hp: 500, maxHp: 500, block: 5, statuses: {} };
    runAoE.combat!.enemies = [a0, a1];
    runAoE.combat!.hand = [{ uid: 'env_ds', defId: 'si_dagger_spray', upgrades: 0 }];
    runAoE = playCardAction(runAoE, 'env_ds', undefined, CONTENT_REGISTRY);
    expect(runAoE.combat!.enemies[0].hp).toBe(492);
    expect(runAoE.combat!.enemies[0].statuses.poison).toBe(2);
    expect(runAoE.combat!.enemies[1].hp).toBe(497);
    expect(runAoE.combat!.enemies[1].statuses.poison).toBe(1);

    // 5. Bane synergy: target starts with 0 Poison; first hit deals unblocked dmg -> Envenom applies 1 Poison -> Bane triggers its second hit -> 2 Poison total
    let runBane = startSilentCombat(89009);
    runBane.combat!.playerStatuses.envenom = 1;
    const b0 = runBane.combat!.enemies[0];
    b0.hp = 500;
    b0.block = 0;
    b0.statuses = {};
    runBane.combat!.hand = [{ uid: 'env_bane', defId: 'si_bane', upgrades: 0 }];
    runBane = playCardAction(runBane, 'env_bane', b0.uid, CONTENT_REGISTRY);
    expect(runBane.combat!.enemies[0].hp).toBe(486); // 500 - 7 - 7
    expect(runBane.combat!.enemies[0].statuses.poison).toBe(2);
  });

  it('does NOT trigger on non-attack damage (A Thousand Cuts, Thorns, Combust, Corpse Explosion)', () => {
    // 1. A Thousand Cuts damage on Skill / Power play does NOT trigger Envenom
    let run = startSilentCombat(89010);
    run.combat!.playerStatuses.envenom = 2;
    run.combat!.playerStatuses.a_thousand_cuts = 3;
    const e0 = run.combat!.enemies[0];
    e0.hp = 500;
    e0.block = 0;
    e0.statuses = {};
    run.combat!.hand = [{ uid: 'env_def', defId: 'si_defend', upgrades: 0 }];
    run = playCardAction(run, 'env_def', undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(497); // 3 dmg from A Thousand Cuts
    expect(run.combat!.enemies[0].statuses.poison).toBeUndefined();

    // 2. Player Thorns retaliation on enemy attack does NOT trigger Envenom
    run.combat!.playerStatuses.thorns = 5;
    run.combat!.enemies[0].currentIntent = { type: 'attack', damage: 4, hits: 1, label: 'Hit' };
    run = beginEnemyTurnAction(run, CONTENT_REGISTRY);
    run = resolveEnemyStepAction(run, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    run = finishEnemyTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(492); // 497 - 5 Thorns
    expect(run.combat!.enemies[0].statuses.poison).toBeUndefined();

    // 3. Combust end-of-turn damage does NOT trigger Envenom
    run.combat!.playerStatuses.thorns = 0;
    run.combat!.playerStatuses.combust = 5;
    run.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(487); // 492 - 5 Combust
    expect(run.combat!.enemies[0].statuses.poison).toBeUndefined();

    // 4. Corpse Explosion detonation does NOT trigger Envenom on surviving enemies
    let runCe = startSilentCombat(89011);
    runCe.combat!.playerStatuses.envenom = 2;
    const c0 = runCe.combat!.enemies[0];
    c0.hp = 5;
    c0.maxHp = 20;
    c0.block = 0;
    c0.statuses = { corpse_explosion: 1 };
    const c1 = { ...c0, uid: 'env_ce1', name: `${c0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    runCe.combat!.enemies = [c0, c1];
    runCe.combat!.hand = [{ uid: 'env_ce_str', defId: 'si_strike', upgrades: 0 }];
    runCe = playCardAction(runCe, 'env_ce_str', c0.uid, CONTENT_REGISTRY);
    expect(runCe.combat!.enemies[0].hp).toBe(0);
    expect(runCe.combat!.enemies[1].hp).toBe(480); // 500 - 20 Corpse Explosion
    expect(runCe.combat!.enemies[1].statuses.poison).toBeUndefined();
  });

  it('respects enemy Artifact and skips Poison application when the Attack kills the enemy', () => {
    // 1. Single Attack vs Artifact 1 -> Artifact negates Envenom Poison
    let run = startSilentCombat(89012);
    run.combat!.playerStatuses.envenom = 1;
    const e0 = run.combat!.enemies[0];
    e0.hp = 500;
    e0.block = 0;
    e0.statuses = { artifact: 1 };
    run.combat!.hand = [{ uid: 'env_art1', defId: 'si_strike', upgrades: 0 }];
    run = playCardAction(run, 'env_art1', e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(494);
    expect(run.combat!.enemies[0].statuses.artifact).toBeUndefined();
    expect(run.combat!.enemies[0].statuses.poison).toBeUndefined();

    // 2. Multi-hit Attack (Riddle with Holes, 5 hits) vs Artifact 1 -> Hit 1 strips Artifact, Hits 2-5 apply 4 Poison
    run.combat!.enemies[0].statuses = { artifact: 1 };
    run.combat!.hand = [{ uid: 'env_art_rwh', defId: 'si_riddle_with_holes', upgrades: 0 }];
    run = playCardAction(run, 'env_art_rwh', e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(479);
    expect(run.combat!.enemies[0].statuses.artifact).toBeUndefined();
    expect(run.combat!.enemies[0].statuses.poison).toBe(4);

    // 3. Lethal Attack (enemy hp <= 0 after hit) does NOT apply Poison or strip Artifact
    let runKill = startSilentCombat(89013);
    runKill.combat!.playerStatuses.envenom = 1;
    const k0 = runKill.combat!.enemies[0];
    k0.hp = 4;
    k0.block = 0;
    k0.statuses = { artifact: 1 };
    const k1 = { ...k0, uid: 'env_k1', name: `${k0.name} B`, hp: 500, maxHp: 500, block: 0, statuses: {} };
    runKill.combat!.enemies = [k0, k1];
    runKill.combat!.hand = [{ uid: 'env_kill_str', defId: 'si_strike', upgrades: 0 }];
    runKill = playCardAction(runKill, 'env_kill_str', k0.uid, CONTENT_REGISTRY);
    expect(runKill.combat!.enemies[0].hp).toBe(0);
    expect(runKill.combat!.enemies[0].statuses.poison).toBeUndefined();
    expect(runKill.combat!.enemies[0].statuses.artifact).toBe(1);
    expect(
      runKill.combat!.vfxQueue.some((v) => v.kind === 'poison' && v.targetId === k0.uid),
    ).toBe(false);
  });
});

describe('si_nightmare (Nightmare)', () => {
  it('defines canonical metadata (Rare, cost 3 -> 2 upgraded, Exhaust, choose_nightmare: 3), reward pool, tags, and CardView render', () => {
    const def = CONTENT_REGISTRY.cards['si_nightmare'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Nightmare');
    expect(def.type).toBe('skill');
    expect(def.rarity).toBe('rare');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(3);
    expect(def.target).toBe('self');
    expect(def.exhaust).toBe(true);
    expect(def.effects).toEqual([{ kind: 'choose_nightmare', count: 3 }]);
    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);

    const baseInst: CardInstance = { uid: 'nm_meta_0', defId: 'si_nightmare', upgrades: 0 };
    expect(canUpgradeCard(baseInst, def)).toBe(true);
    const resolvedBase = resolveCard(baseInst, def);
    expect(resolvedBase.name).toBe('Nightmare');
    expect(resolvedBase.cost).toBe(3);
    expect(resolvedBase.exhaust).toBe(true);
    expect(resolvedBase.description).toBe(
      'Choose a card in your hand. Next turn, add 3 copies of it into your hand. Exhaust.',
    );
    expect(def.description.length).toBeLessThan(85);

    const upgInst: CardInstance = { uid: 'nm_meta_1', defId: 'si_nightmare', upgrades: 1 };
    expect(canUpgradeCard(upgInst, def)).toBe(false);
    const resolvedUpg = resolveCard(upgInst, def);
    expect(resolvedUpg.name).toBe('Nightmare+');
    expect(resolvedUpg.cost).toBe(2);
    expect(resolvedUpg.exhaust).toBe(true);
    expect(resolvedUpg.effects).toEqual([{ kind: 'choose_nightmare', count: 3 }]);

    expect(getCardTagHints(resolvedBase)).toContain('EXH');
    expect(getCardKeywords(def).some((k) => k.title === 'Exhaust')).toBe(true);

    const html = renderToStaticMarkup(
      createElement(CardView, {
        card: baseInst,
        def,
        playable: true,
      }),
    );
    expect(html).toContain('data-testid="card-si_nightmare"');
    expect(html).toContain('Nightmare');
  });

  it('prompts nightmare_from_hand on multi-card hand, exhausts Nightmare, and flushes 3 copies BEFORE normal drawCards() next turn', () => {
    // Base Nightmare (cost 3)
    let run = startSilentCombat(90001);
    run.combat!.block = 200;
    run.combat!.energy = 4;
    run.combat!.playerStatuses.feel_no_pain = 4;
    run.combat!.drawPile = makeDummyCards('nm_draw', 9, 'si_defend');
    run.combat!.hand = [
      { uid: 'nm_base', defId: 'si_nightmare', upgrades: 0 },
      { uid: 'nm_pick', defId: 'si_adrenaline', upgrades: 1 },
      { uid: 'nm_other', defId: 'si_strike', upgrades: 0 },
    ];

    run = playCardAction(run, 'nm_base', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(1);
    expect(run.combat!.pendingChoice?.kind).toBe('nightmare_from_hand');
    expect(run.combat!.pendingChoice?.minSelect).toBe(1);
    expect(run.combat!.pendingChoice?.maxSelect).toBe(1);
    expect(run.combat!.pendingChoice?.nightmareCount).toBe(3);
    expect(run.combat!.pendingChoice?.candidates.map((c) => c.uid)).toEqual([
      'nm_pick',
      'nm_other',
    ]);

    run = resolveCombatChoiceAction(run, ['nm_pick'], CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    // Chosen card remains in hand; Nightmare moves to exhaustPile (triggering Feel No Pain)
    expect(run.combat!.hand.map((c) => c.uid)).toEqual(['nm_pick', 'nm_other']);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toEqual(['nm_base']);
    expect(run.combat!.discardPile).toHaveLength(0);
    expect(run.combat!.block).toBe(204);
    expect(run.combat!.nightmareQueue).toEqual([
      { defId: 'si_adrenaline', upgrades: 1, count: 3 },
    ]);

    // End turn -> next turn flushes 3 Nightmare copies BEFORE drawCards(5) (total 8 cards: 3 Adrenaline+ + 5 Defends, leaving 4 in drawPile)
    run.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.nightmareQueue).toEqual([]);
    // First 3 cards in hand are the Nightmare copies (added before normal drawCards!)
    expect(run.combat!.hand.slice(0, 3).map((c) => [c.defId, c.upgrades])).toEqual([
      ['si_adrenaline', 1],
      ['si_adrenaline', 1],
      ['si_adrenaline', 1],
    ]);
    // Remaining 5 cards are drawn from drawPile (9 - 5 = 4 remaining)
    expect(run.combat!.hand.slice(3).map((c) => c.defId)).toEqual([
      'si_defend',
      'si_defend',
      'si_defend',
      'si_defend',
      'si_defend',
    ]);
    expect(run.combat!.hand).toHaveLength(8);
    expect(run.combat!.drawPile).toHaveLength(4);
    // All 3 copies have unique UIDs distinct from the original
    const copyUids = run.combat!.hand.slice(0, 3).map((c) => c.uid);
    expect(new Set(copyUids).size).toBe(3);
    expect(copyUids).not.toContain('nm_pick');

    // Upgraded Nightmare+ costs 2 Energy
    let runUpg = startSilentCombat(90002);
    runUpg.combat!.block = 200;
    runUpg.combat!.energy = 2;
    runUpg.combat!.drawPile = makeDummyCards('nm_udraw', 5, 'si_defend');
    runUpg.combat!.hand = [
      { uid: 'nm_upg', defId: 'si_nightmare', upgrades: 1 },
      { uid: 'nm_u1', defId: 'si_catalyst', upgrades: 0 },
      { uid: 'nm_u2', defId: 'si_backflip', upgrades: 0 },
    ];
    expect(
      isCardPlayableInCombat(runUpg.combat!, runUpg.combat!.hand[0], CONTENT_REGISTRY, runUpg),
    ).toBe(true);
    runUpg = playCardAction(runUpg, 'nm_upg', undefined, CONTENT_REGISTRY);
    expect(runUpg.combat!.energy).toBe(0);
    expect(runUpg.combat!.pendingChoice?.kind).toBe('nightmare_from_hand');
    runUpg = resolveCombatChoiceAction(runUpg, ['nm_u1'], CONTENT_REGISTRY);
    expect(runUpg.combat!.exhaustPile.map((c) => c.uid)).toEqual(['nm_upg']);
    runUpg.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    runUpg = endTurnAction(runUpg, CONTENT_REGISTRY);
    expect(runUpg.combat!.hand.slice(0, 3).map((c) => c.defId)).toEqual([
      'si_catalyst',
      'si_catalyst',
      'si_catalyst',
    ]);
  });

  it('auto-picks when hand.length === 1 and is a safe no-op when hand is empty', () => {
    // hand.length === 1 after Nightmare is spliced -> auto-pick without pendingChoice
    let runOne = startSilentCombat(90003);
    runOne.combat!.block = 200;
    runOne.combat!.energy = 3;
    runOne.combat!.drawPile = makeDummyCards('nm_odraw', 5, 'si_defend');
    runOne.combat!.hand = [
      { uid: 'nm_one', defId: 'si_nightmare', upgrades: 0 },
      { uid: 'nm_solo', defId: 'si_blade_dance', upgrades: 1 },
    ];
    runOne = playCardAction(runOne, 'nm_one', undefined, CONTENT_REGISTRY);
    expect(runOne.combat!.pendingChoice).toBeNull();
    expect(runOne.combat!.energy).toBe(0);
    expect(runOne.combat!.hand.map((c) => c.uid)).toEqual(['nm_solo']);
    expect(runOne.combat!.exhaustPile.map((c) => c.uid)).toEqual(['nm_one']);
    expect(runOne.combat!.nightmareQueue).toEqual([
      { defId: 'si_blade_dance', upgrades: 1, count: 3 },
    ]);
    runOne.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    runOne = endTurnAction(runOne, CONTENT_REGISTRY);
    expect(runOne.combat!.hand.slice(0, 3).map((c) => [c.defId, c.upgrades])).toEqual([
      ['si_blade_dance', 1],
      ['si_blade_dance', 1],
      ['si_blade_dance', 1],
    ]);

    // Empty hand (only Nightmare in hand) -> safe no-op, still exhausts Nightmare
    let runEmpty = startSilentCombat(90004);
    runEmpty.combat!.block = 200;
    runEmpty.combat!.energy = 3;
    runEmpty.combat!.drawPile = makeDummyCards('nm_edraw', 5, 'si_defend');
    runEmpty.combat!.hand = [{ uid: 'nm_empty', defId: 'si_nightmare', upgrades: 0 }];
    runEmpty = playCardAction(runEmpty, 'nm_empty', undefined, CONTENT_REGISTRY);
    expect(runEmpty.combat!.pendingChoice).toBeNull();
    expect(runEmpty.combat!.energy).toBe(0);
    expect(runEmpty.combat!.hand).toHaveLength(0);
    expect(runEmpty.combat!.exhaustPile.map((c) => c.uid)).toEqual(['nm_empty']);
    expect(runEmpty.combat!.nightmareQueue).toEqual([]);
    runEmpty.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    runEmpty = endTurnAction(runEmpty, CONTENT_REGISTRY);
    expect(runEmpty.combat!.hand).toHaveLength(5);
    expect(runEmpty.combat!.hand.every((c) => c.defId === 'si_defend')).toBe(true);
  });

  it('preserves upgrades, ancientEmpowered, freeUntilPlayed, combatCostOverride, and combatDamageDelta (without leaking turnCostOverride)', () => {
    let run = startSilentCombat(90005);
    run.combat!.block = 200;
    run.combat!.energy = 3;
    run.combat!.drawPile = makeDummyCards('nm_pdraw', 5, 'si_defend');
    run.combat!.hand = [
      { uid: 'nm_pres', defId: 'si_nightmare', upgrades: 0 },
      {
        uid: 'nm_gk',
        defId: 'si_glass_knife',
        upgrades: 1,
        ancientEmpowered: true,
        freeUntilPlayed: true,
        combatCostOverride: 2,
        combatDamageDelta: -2,
        turnCostOverride: 0,
      },
      { uid: 'nm_pad', defId: 'si_strike', upgrades: 0 },
    ];

    run = playCardAction(run, 'nm_pres', undefined, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice?.kind).toBe('nightmare_from_hand');
    run = resolveCombatChoiceAction(run, ['nm_gk'], CONTENT_REGISTRY);

    expect(run.combat!.nightmareQueue).toEqual([
      {
        defId: 'si_glass_knife',
        upgrades: 1,
        count: 3,
        ancientEmpowered: true,
        freeUntilPlayed: true,
        combatCostOverride: 2,
        combatDamageDelta: -2,
      },
    ]);

    run.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    run = endTurnAction(run, CONTENT_REGISTRY);

    const copies = run.combat!.hand.slice(0, 3);
    expect(copies).toHaveLength(3);
    const gkDef = CONTENT_REGISTRY.cards['si_glass_knife'];
    for (const copy of copies) {
      expect(copy.defId).toBe('si_glass_knife');
      expect(copy.upgrades).toBe(1);
      expect(copy.ancientEmpowered).toBe(true);
      expect(copy.freeUntilPlayed).toBe(true);
      expect(copy.combatCostOverride).toBe(2);
      expect(copy.combatDamageDelta).toBe(-2);
      expect(copy.turnCostOverride).toBeUndefined();
      // freeUntilPlayed overrides combatCostOverride until played
      expect(getEffectiveCardCost(run.combat!, copy, gkDef, run)).toBe(0);
    }

    // Playing one copy deals (12 + 6 [ancientEmpowered] - 2 [combatDamageDelta]) * 2 = 32 dmg, and clears freeUntilPlayed without affecting the other copies
    const hpBefore = run.combat!.enemies[0].hp;
    run = playCardAction(run, copies[0].uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(hpBefore - run.combat!.enemies[0].hp).toBe(32);
    expect(getEffectiveCardCost(run.combat!, copies[1], gkDef, run)).toBe(0);
  });

  it('overflows hand.length >= 10 into discardPile and fires onCombatCardCreated for every spawned copy before normal drawCards()', () => {
    let run = startSilentCombat(90006);
    run.relics = [
      { defId: 'runic_pyramid', copies: 1, equipped: true },
      { defId: 'regalite', copies: 1, equipped: true }, // Lv.1 => +2 Block per Colorless/Special card created
    ];
    run.combat!.block = 200;
    run.combat!.energy = 3;
    run.combat!.drawPile = makeDummyCards('nm_ovdraw', 5, 'si_defend');
    // After Nightmare exhausts, 8 cards remain retained in hand by Runic Pyramid
    run.combat!.hand = [
      { uid: 'nm_ov', defId: 'si_nightmare', upgrades: 0 },
      { uid: 'nm_shiv', defId: 'shiv', upgrades: 1 },
      ...makeDummyCards('nm_ret', 7, 'si_strike'),
    ];

    run = playCardAction(run, 'nm_ov', undefined, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice?.kind).toBe('nightmare_from_hand');
    run = resolveCombatChoiceAction(run, ['nm_shiv'], CONTENT_REGISTRY);
    expect(run.combat!.hand).toHaveLength(8);

    run.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    run = endTurnAction(run, CONTENT_REGISTRY);

    // 8 retained + 2 Shiv+ fit into hand (10 max); 3rd Shiv+ overflows to discardPile; drawCards(5) draws 0
    expect(run.combat!.hand).toHaveLength(10);
    expect(
      run.combat!.hand.slice(8).map((c) => [c.defId, c.upgrades]),
    ).toEqual([
      ['shiv', 1],
      ['shiv', 1],
    ]);
    expect(run.combat!.discardPile).toHaveLength(1);
    expect(run.combat!.discardPile[0].defId).toBe('shiv');
    expect(run.combat!.discardPile[0].upgrades).toBe(1);
    // drawCards(5) did not draw any of the 5 Defends because Nightmare already filled hand to 10
    expect(run.combat!.drawPile).toHaveLength(5);
    // Regalite fired onCombatCardCreated for all 3 created Shiv+ copies (2 in hand + 1 overflow in discardPile) => 6 Block
    expect(run.combat!.block).toBe(6);
  });

  it('supports Burst + Nightmare (auto-pick when 1 card remains, double prompt when >=2 cards remain) and Nightmare copying Nightmare', () => {
    // 1. Burst + Nightmare with 1 remaining card -> auto-picks twice without pendingChoice, adds 6 copies next turn
    let runBurstAuto = startSilentCombat(90007);
    runBurstAuto.combat!.block = 200;
    runBurstAuto.combat!.energy = 5;
    runBurstAuto.combat!.drawPile = makeDummyCards('nm_bdraw1', 8, 'si_defend');
    runBurstAuto.combat!.hand = [
      { uid: 'nm_burst1', defId: 'si_burst', upgrades: 0 },
      { uid: 'nm_nm1', defId: 'si_nightmare', upgrades: 1 },
      { uid: 'nm_claw1', defId: 'si_deflect', upgrades: 1 },
    ];
    runBurstAuto = playCardAction(runBurstAuto, 'nm_burst1', undefined, CONTENT_REGISTRY);
    runBurstAuto = playCardAction(runBurstAuto, 'nm_nm1', undefined, CONTENT_REGISTRY);
    expect(runBurstAuto.combat!.pendingChoice).toBeNull();
    expect(runBurstAuto.combat!.exhaustPile.map((c) => c.uid)).toEqual(['nm_nm1']);
    expect(runBurstAuto.combat!.nightmareQueue).toEqual([
      { defId: 'si_deflect', upgrades: 1, count: 3 },
      { defId: 'si_deflect', upgrades: 1, count: 3 },
    ]);
    runBurstAuto.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    runBurstAuto = endTurnAction(runBurstAuto, CONTENT_REGISTRY);
    // 6 copies added before normal drawCards(5): 6 Deflect+ + 4 Defend = 10 in hand, 4 remaining in drawPile
    expect(runBurstAuto.combat!.hand).toHaveLength(10);
    expect(
      runBurstAuto.combat!.hand.slice(0, 6).every((c) => c.defId === 'si_deflect' && c.upgrades === 1),
    ).toBe(true);
    expect(runBurstAuto.combat!.drawPile).toHaveLength(4);

    // 2. Burst + Nightmare with >=2 remaining cards -> prompts twice sequentially, can pick different cards
    let runBurstPick = startSilentCombat(90008);
    runBurstPick.combat!.block = 200;
    runBurstPick.combat!.energy = 5;
    runBurstPick.combat!.drawPile = makeDummyCards('nm_bdraw2', 5, 'si_defend');
    runBurstPick.combat!.hand = [
      { uid: 'nm_burst2', defId: 'si_burst', upgrades: 0 },
      { uid: 'nm_nm2', defId: 'si_nightmare', upgrades: 1 },
      { uid: 'nm_c1', defId: 'si_slice', upgrades: 0 },
      { uid: 'nm_c2', defId: 'si_prepared', upgrades: 1 },
    ];
    runBurstPick = playCardAction(runBurstPick, 'nm_burst2', undefined, CONTENT_REGISTRY);
    runBurstPick = playCardAction(runBurstPick, 'nm_nm2', undefined, CONTENT_REGISTRY);
    expect(runBurstPick.combat!.pendingChoice?.kind).toBe('nightmare_from_hand');
    runBurstPick = resolveCombatChoiceAction(runBurstPick, ['nm_c1'], CONTENT_REGISTRY);
    // Second Burst copy opens choice again before exhausting Nightmare
    expect(runBurstPick.combat!.pendingChoice?.kind).toBe('nightmare_from_hand');
    expect(runBurstPick.combat!.exhaustPile).toHaveLength(0);
    runBurstPick = resolveCombatChoiceAction(runBurstPick, ['nm_c2'], CONTENT_REGISTRY);
    expect(runBurstPick.combat!.pendingChoice).toBeNull();
    expect(runBurstPick.combat!.exhaustPile.map((c) => c.uid)).toEqual(['nm_nm2']);
    expect(runBurstPick.combat!.nightmareQueue).toEqual([
      { defId: 'si_slice', upgrades: 0, count: 3 },
      { defId: 'si_prepared', upgrades: 1, count: 3 },
    ]);
    runBurstPick.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    runBurstPick = endTurnAction(runBurstPick, CONTENT_REGISTRY);
    expect(runBurstPick.combat!.hand.slice(0, 3).every((c) => c.defId === 'si_slice')).toBe(true);
    expect(
      runBurstPick.combat!.hand.slice(3, 6).every((c) => c.defId === 'si_prepared' && c.upgrades === 1),
    ).toBe(true);
    expect(runBurstPick.combat!.hand).toHaveLength(10);

    // 3. Nightmare copying another Nightmare+ in hand
    let runChain = startSilentCombat(90009);
    runChain.combat!.block = 200;
    runChain.combat!.energy = 3;
    runChain.combat!.drawPile = makeDummyCards('nm_cdraw', 5, 'si_defend');
    runChain.combat!.hand = [
      { uid: 'nm_src', defId: 'si_nightmare', upgrades: 0 },
      { uid: 'nm_copy_target', defId: 'si_nightmare', upgrades: 1 },
    ];
    runChain = playCardAction(runChain, 'nm_src', undefined, CONTENT_REGISTRY);
    expect(runChain.combat!.pendingChoice).toBeNull();
    runChain.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    runChain = endTurnAction(runChain, CONTENT_REGISTRY);
    expect(
      runChain.combat!.hand.slice(0, 3).map((c) => [c.defId, c.upgrades]),
    ).toEqual([
      ['si_nightmare', 1],
      ['si_nightmare', 1],
      ['si_nightmare', 1],
    ]);
  });

  it('aborts nightmareQueue flush and skips Infinite Blades, drawCards, and onTurnStart relics when onCombatCardCreated ends combat mid-loop', () => {
    let run = startSilentCombat(90010);
    run.relics = [
      { defId: 'regalite', copies: 1, equipped: true }, // +2 Block per Colorless/Special card created
    ];
    run.combat!.block = 200;
    run.combat!.energy = 5;
    run.combat!.playerStatuses.juggernaut = 10;
    run.combat!.playerStatuses.infinite_blades = 2;
    // Leave a single enemy with 10 HP so 1st Nightmare Shiv -> Regalite -> Juggernaut kills it!
    run.combat!.enemies = [
      {
        ...run.combat!.enemies[0],
        hp: 10,
        maxHp: 50,
        block: 0,
        currentIntent: { type: 'buff', label: 'Wait' },
      },
    ];
    run.combat!.drawPile = makeDummyCards('nm_kdraw', 5, 'si_defend');
    run.combat!.hand = [
      { uid: 'nm_burst_k', defId: 'si_burst', upgrades: 0 },
      { uid: 'nm_kill', defId: 'si_nightmare', upgrades: 1 },
      { uid: 'nm_kshiv', defId: 'shiv', upgrades: 0 },
    ];

    run = playCardAction(run, 'nm_burst_k', undefined, CONTENT_REGISTRY);
    run = playCardAction(run, 'nm_kill', undefined, CONTENT_REGISTRY);
    expect(run.combat!.nightmareQueue).toHaveLength(2);

    run = endTurnAction(run, CONTENT_REGISTRY);
    // Victory occurred on the very 1st flushed Shiv; remaining copies, 2nd queue entry, Infinite Blades, and drawCards(5) were all skipped
    expect(run.combat!.result).toBe('victory');
    expect(run.combat!.enemies[0].hp).toBe(0);
    expect(run.combat!.hand.map((c) => c.defId)).toEqual(['shiv']);
    expect(run.combat!.hand[0].uid).not.toBe('nm_kshiv');
    expect(run.combat!.discardPile.map((c) => c.uid)).toEqual(['nm_burst_k', 'nm_kshiv']);
    expect(run.combat!.drawPile).toHaveLength(5);
  });
});

describe('si_phantasmal_killer (Phantasmal Killer)', () => {
  it('defines canonical metadata (Rare, cost 1 -> 0 upgraded, Skill, self, non-exhaust), reward pool, glossary, and CardView render', () => {
    const def = CONTENT_REGISTRY.cards['si_phantasmal_killer'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Lethal Shadow');
    expect(def.type).toBe('skill');
    expect(def.rarity).toBe('rare');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(1);
    expect(def.target).toBe('self');
    expect(def.exhaust).toBeFalsy();
    expect(def.effects).toEqual([{ kind: 'apply_status', status: 'phantasmal', amount: 1, target: 'self' }]);
    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);

    const baseInst: CardInstance = { uid: 'pk_meta_0', defId: 'si_phantasmal_killer', upgrades: 0 };
    expect(canUpgradeCard(baseInst, def)).toBe(true);
    const resolvedBase = resolveCard(baseInst, def);
    expect(resolvedBase.name).toBe('Lethal Shadow');
    expect(resolvedBase.cost).toBe(1);
    expect(resolvedBase.exhaust).toBeFalsy();
    expect(resolvedBase.description).toBe('On your next turn, your Attacks deal double damage.');

    const upgInst: CardInstance = { uid: 'pk_meta_1', defId: 'si_phantasmal_killer', upgrades: 1 };
    expect(canUpgradeCard(upgInst, def)).toBe(false);
    const resolvedUpg = resolveCard(upgInst, def);
    expect(resolvedUpg.name).toBe('Lethal Shadow+');
    expect(resolvedUpg.cost).toBe(0);
    expect(resolvedUpg.description).toBe('On your next turn, your Attacks deal double damage.');
    expect(resolvedUpg.effects).toEqual([
      { kind: 'apply_status', status: 'phantasmal', amount: 1, target: 'self' },
    ]);

    expect(STATUS_GLOSSARY['phantasmal']).toBeDefined();
    expect(STATUS_GLOSSARY['double_damage']).toBeDefined();
    expect(getCardKeywords(def).some((k) => k.title === 'Lethal Shadow')).toBe(true);

    const html = renderToStaticMarkup(
      createElement(CardView, {
        card: baseInst,
        def,
        playable: true,
      }),
    );
    expect(html).toContain('data-testid="card-si_phantasmal_killer"');
    expect(html).toContain('Lethal Shadow');
  });

  it('base applies phantasmal: 1 (not active same turn), activates double_damage = 1 next turn, doubles Attack preview/damage, and clears at end of turn', () => {
    let run = startSilentCombat(91001);
    run.combat!.block = 200;
    run.combat!.energy = 3;
    run.combat!.drawPile = [
      ...makeDummyCards('pk_pad', 10, 'si_defend'),
      { uid: 'pk_d2', defId: 'si_dagger_spray', upgrades: 0 },
      { uid: 'pk_d1', defId: 'si_strike', upgrades: 0 },
    ];
    run.combat!.hand = [
      { uid: 'pk_base', defId: 'si_phantasmal_killer', upgrades: 0 },
      { uid: 'pk_atk_t1', defId: 'si_strike', upgrades: 0 },
    ];

    const enemy = run.combat!.enemies[0];
    enemy.currentIntent = { type: 'buff', label: 'Wait' };

    // Play base Phantasmal Killer (costs 1 Energy, goes to discardPile, does NOT activate double_damage this turn)
    run = playCardAction(run, 'pk_base', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(2);
    expect(run.combat!.playerStatuses.phantasmal).toBe(1);
    expect(run.combat!.playerStatuses.double_damage).toBeUndefined();
    expect(run.combat!.discardPile.map((c) => c.uid)).toContain('pk_base');
    expect(run.combat!.exhaustPile).toHaveLength(0);

    // Same-turn Attack deals normal 6 damage
    const t1Strike = run.combat!.hand.find((c) => c.uid === 'pk_atk_t1')!;
    expect(
      computeLiveCardMetrics(run, run.combat!, t1Strike, CONTENT_REGISTRY.cards['si_strike'], enemy)
        .liveDamage,
    ).toBe(6);
    const hpBeforeT1 = enemy.hp;
    run = playCardAction(run, 'pk_atk_t1', enemy.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(hpBeforeT1 - 6);

    // End Turn 1 -> start Turn 2: phantasmal 1 -> 0 (deleted), double_damage = 1
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.phantasmal).toBeUndefined();
    expect(run.combat!.playerStatuses.double_damage).toBe(1);

    const enemyT2 = run.combat!.enemies[0];
    enemyT2.currentIntent = { type: 'buff', label: 'Wait' };
    const t2Strike = run.combat!.hand.find((c) => c.uid === 'pk_d1')!;
    const t2Spray = run.combat!.hand.find((c) => c.uid === 'pk_d2')!;

    // Live preview and actual damage both doubled: Strike 6 -> 12, Dagger Spray 4x2 -> 8x2 (16)
    expect(
      computeLiveCardMetrics(run, run.combat!, t2Strike, CONTENT_REGISTRY.cards['si_strike'], enemyT2)
        .liveDamage,
    ).toBe(12);
    expect(
      computeLiveCardMetrics(
        run,
        run.combat!,
        t2Spray,
        CONTENT_REGISTRY.cards['si_dagger_spray'],
        enemyT2,
      ).liveDamage,
    ).toBe(8);

    const hpBeforeT2Strike = enemyT2.hp;
    run = playCardAction(run, 'pk_d1', enemyT2.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(hpBeforeT2Strike - 12);

    const hpBeforeT2Spray = run.combat!.enemies[0].hp;
    run = playCardAction(run, 'pk_d2', undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(hpBeforeT2Spray - 16);

    // End Turn 2 -> double_damage cleared, Turn 3 returns to normal 1x damage
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.double_damage).toBeUndefined();
    expect(run.combat!.playerStatuses.phantasmal).toBeUndefined();
    expect(previewCardDamage(run, run.combat!, 6, run.combat!.enemies[0])).toBe(6);
  });

  it('upgraded costs 0, and stacking two Phantasmal Killers (or Burst) grants 2 turns of 2x (NOT 4x)', () => {
    let run = startSilentCombat(91002);
    run.combat!.block = 200;
    run.combat!.energy = 1;
    run.combat!.drawPile = makeDummyCards('pk2_draw', 15, 'si_strike');
    run.combat!.hand = [
      { uid: 'pk_burst', defId: 'si_burst', upgrades: 0 }, // costs 1
      { uid: 'pk_upg', defId: 'si_phantasmal_killer', upgrades: 1 }, // costs 0
    ];
    run.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };

    run = playCardAction(run, 'pk_burst', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    run = playCardAction(run, 'pk_upg', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.playerStatuses.phantasmal).toBe(2);
    expect(run.combat!.playerStatuses.double_damage).toBeUndefined();

    // Turn 2: phantasmal 2 -> 1, double_damage = 1 (2x, NOT 4x)
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.phantasmal).toBe(1);
    expect(run.combat!.playerStatuses.double_damage).toBe(1);
    const t2Strike = run.combat!.hand[0];
    expect(
      computeLiveCardMetrics(
        run,
        run.combat!,
        t2Strike,
        CONTENT_REGISTRY.cards['si_strike'],
        run.combat!.enemies[0],
      ).liveDamage,
    ).toBe(12);
    const hpT2 = run.combat!.enemies[0].hp;
    run = playCardAction(run, t2Strike.uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(hpT2 - 12);

    // Also test replaying Phantasmal Killer while double_damage is already active on Turn 2
    run.combat!.hand.push({ uid: 'pk_reapply', defId: 'si_phantasmal_killer', upgrades: 1 });
    run = playCardAction(run, 'pk_reapply', undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.phantasmal).toBe(2);
    expect(run.combat!.playerStatuses.double_damage).toBe(1);

    // Turn 3: double_damage cleared at end of Turn 2, then re-activated (phantasmal 2 -> 1, double_damage = 1)
    run.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.phantasmal).toBe(1);
    expect(run.combat!.playerStatuses.double_damage).toBe(1);
    const t3Strike = run.combat!.hand[0];
    const hpT3 = run.combat!.enemies[0].hp;
    run = playCardAction(run, t3Strike.uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(hpT3 - 12);

    // Turn 4: phantasmal 1 -> 0, double_damage = 1
    run.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.phantasmal).toBeUndefined();
    expect(run.combat!.playerStatuses.double_damage).toBe(1);

    // Turn 5: expired
    run.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.double_damage).toBeUndefined();
    expect(previewCardDamage(run, run.combat!, 6, run.combat!.enemies[0])).toBe(6);
  });

  it('guards non-Attack damage in previewCardDamage & computeLiveCardMetrics, while stacking properly with Strength/Weak/Vulnerable for Attacks', () => {
    let run = startSilentCombat(91003);
    run.combat!.block = 200;
    run.combat!.energy = 5;
    run.combat!.drawPile = makeDummyCards('pk3_draw', 10, 'si_defend');
    run.combat!.hand = [{ uid: 'pk_g', defId: 'si_phantasmal_killer', upgrades: 1 }];
    run.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };

    run = playCardAction(run, 'pk_g', undefined, CONTENT_REGISTRY);
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.double_damage).toBe(1);

    const enemy = run.combat!.enemies[0];

    // Non-Attack card with a damage step: isAttack=false must NOT double
    const skillDamageDef: CardDef = {
      id: 'test_skill_dmg_pk',
      name: 'Arcane Pulse',
      type: 'skill',
      rarity: 'common',
      archetype: 'shadow',
      cost: 1,
      target: 'single_enemy',
      description: 'Deal 6 damage.',
      effects: [{ kind: 'damage', amount: 6 }],
    };
    const skillInst: CardInstance = { uid: 'pk_skill_dmg', defId: 'test_skill_dmg_pk', upgrades: 0 };
    const skillMetrics = computeLiveCardMetrics(run, run.combat!, skillInst, skillDamageDef, enemy);
    expect(skillMetrics.liveDamage).toBe(6);
    expect(
      previewCardDamage(run, run.combat!, 6, enemy, false, false, 1, false, false, false, false),
    ).toBe(6);

    // Passive non-attack damage (A Thousand Cuts) must NOT double under double_damage
    run.combat!.playerStatuses.a_thousand_cuts = 3;
    run.combat!.hand = [{ uid: 'pk_def', defId: 'si_defend', upgrades: 0 }];
    const hpBeforeSkill = enemy.hp;
    run = playCardAction(run, 'pk_def', undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(hpBeforeSkill - 3);
    delete run.combat!.playerStatuses.a_thousand_cuts;

    // Attack modifiers order: (base 6 + Strength 2) * 2 (double_damage) = 16 -> Weak 0.75 = 12 -> Vulnerable 1.5 = 18
    const enemyMod = run.combat!.enemies[0];
    run.combat!.playerStatuses.strength = 2;
    run.combat!.playerStatuses.weak = 1;
    enemyMod.statuses.vulnerable = 1;
    const atkInst: CardInstance = { uid: 'pk_mod_stk', defId: 'si_strike', upgrades: 0 };
    run.combat!.hand = [atkInst];
    expect(
      computeLiveCardMetrics(run, run.combat!, atkInst, CONTENT_REGISTRY.cards['si_strike'], enemyMod)
        .liveDamage,
    ).toBe(18);
    expect(previewCardDamage(run, run.combat!, 6, enemyMod)).toBe(18);

    const hpBeforeModAtk = enemyMod.hp;
    run = playCardAction(run, 'pk_mod_stk', enemyMod.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(hpBeforeModAtk - 18);
  });
});

describe('si_tools_of_the_trade (Tools of the Trade)', () => {
  it('defines canonical metadata (Rare, cost 1 -> 0 upgraded, Power, self), reward pool, glossary, and CardView render', () => {
    const def = CONTENT_REGISTRY.cards['si_tools_of_the_trade'];
    expect(def).toBeDefined();
    expect(def.name).toBe("Thief's Kit");
    expect(def.type).toBe('power');
    expect(def.rarity).toBe('rare');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(1);
    expect(def.target).toBe('self');
    expect(def.exhaust).toBeFalsy();
    expect(def.effects).toEqual([
      { kind: 'apply_status', status: 'tools_of_the_trade', amount: 1, target: 'self' },
    ]);
    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);

    const baseInst: CardInstance = { uid: 'tot_meta_0', defId: 'si_tools_of_the_trade', upgrades: 0 };
    expect(canUpgradeCard(baseInst, def)).toBe(true);
    const resolvedBase = resolveCard(baseInst, def);
    expect(resolvedBase.name).toBe("Thief's Kit");
    expect(resolvedBase.cost).toBe(1);
    expect(resolvedBase.description).toBe('At the start of your turn, draw 1 card and discard 1 card.');

    const upgInst: CardInstance = { uid: 'tot_meta_1', defId: 'si_tools_of_the_trade', upgrades: 1 };
    expect(canUpgradeCard(upgInst, def)).toBe(false);
    const resolvedUpg = resolveCard(upgInst, def);
    expect(resolvedUpg.name).toBe("Thief's Kit+");
    expect(resolvedUpg.cost).toBe(0);
    expect(resolvedUpg.description).toBe('At the start of your turn, draw 1 card and discard 1 card.');
    expect(resolvedUpg.effects).toEqual([
      { kind: 'apply_status', status: 'tools_of_the_trade', amount: 1, target: 'self' },
    ]);

    expect(STATUS_GLOSSARY['tools_of_the_trade']).toBeDefined();
    expect(getCardKeywords(def).some((k) => k.title === "Thief's Kit")).toBe(true);

    const html = renderToStaticMarkup(
      createElement(CardView, {
        card: baseInst,
        def,
        playable: true,
      }),
    );
    expect(html).toContain('data-testid="card-si_tools_of_the_trade"');
    expect(html).toContain("Thief&#x27;s Kit");
  });

  it('base costs 1, upgraded costs 0, runs AFTER drawCards & onTurnStart relics, and triggers discard synergies (discardedThisTurn, Tough Bandages, Reflex, Tactician, Sly)', () => {
    let run = startSilentCombat(92001);
    run.relics = [{ defId: 'tough_bandages', copies: 1, equipped: true }];
    run.combat!.block = 200;
    run.combat!.energy = 3;
    // Draw pile top (popped from end): 5 cards for normal draw + 1 card ('tot_drawn_6') for Tools of the Trade + 2 for Reflex
    run.combat!.drawPile = [
      { uid: 'tot_ref_d2', defId: 'si_strike', upgrades: 0 },
      { uid: 'tot_ref_d1', defId: 'si_defend', upgrades: 0 },
      { uid: 'tot_drawn_6', defId: 'si_reflex', upgrades: 0 },
      { uid: 'tot_d5', defId: 'si_sneaky_strike', upgrades: 0 },
      { uid: 'tot_d4', defId: 'si_untouchable', upgrades: 0 },
      { uid: 'tot_d3', defId: 'si_tactician', upgrades: 1 },
      { uid: 'tot_d2', defId: 'si_strike', upgrades: 0 },
      { uid: 'tot_d1', defId: 'si_defend', upgrades: 0 },
    ];
    run.combat!.hand = [
      { uid: 'tot_base', defId: 'si_tools_of_the_trade', upgrades: 0 },
      { uid: 'tot_upg', defId: 'si_tools_of_the_trade', upgrades: 1 },
    ];
    run.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };

    // Play base (1 Energy) -> does NOT trigger immediately on play, Power leaves play
    run = playCardAction(run, 'tot_base', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(2);
    expect(run.combat!.playerStatuses.tools_of_the_trade).toBe(1);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.discardPile.map((c) => c.uid)).not.toContain('tot_base');
    expect(run.combat!.exhaustPile.map((c) => c.uid)).not.toContain('tot_base');

    // Verify upgraded Tools of the Trade+ costs 0 Energy and stacks tools_of_the_trade to 2
    run = playCardAction(run, 'tot_upg', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(2);
    expect(run.combat!.playerStatuses.tools_of_the_trade).toBe(2);

    // End Turn 1 -> Turn 2: drawCards(5) draws tot_d1..tot_d5, THEN Tools of the Trade draws 2 (tot_drawn_6, tot_ref_d1)
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.hand).toHaveLength(7);
    expect(run.combat!.hand.map((c) => c.uid)).toContain('tot_drawn_6');
    expect(run.combat!.hand.map((c) => c.uid)).toContain('tot_ref_d1');
    expect(run.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    expect(run.combat!.pendingChoice?.minSelect).toBe(2);
    expect(run.combat!.pendingChoice?.maxSelect).toBe(2);
    expect(run.combat!.pendingChoice?.candidates).toHaveLength(7);

    // Discard Tactician+ (+2 Energy) and Untouchable (Sly -> +9 Block) -> Tough Bandages triggers twice (+6 Block at Lv.1)
    const blockBefore = run.combat!.block;
    const energyBefore = run.combat!.energy;
    run = resolveCombatChoiceAction(run, ['tot_d3', 'tot_d4'], CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.discardedThisTurn).toBe(2);
    expect(run.combat!.energy).toBe(energyBefore + 2);
    // Tough Bandages Lv.1 = 3 Block * 2 discards = 6, plus Untouchable Sly = 9 Block -> +15 Block
    expect(run.combat!.block).toBe(blockBefore + 15);
    expect(run.combat!.discardPile.map((c) => c.uid)).toEqual(
      expect.arrayContaining(['tot_d3', 'tot_d4']),
    );

    // Verify Sneaky Strike now refunds +2 Energy thanks to Tools of the Trade discard!
    const energyPreSneaky = run.combat!.energy;
    run = playCardAction(run, 'tot_d5', run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(energyPreSneaky - 2 + 2);
  });

  it('triggers Reflex draw on Tools of the Trade discard and runs AFTER onTurnStart relics', () => {
    let run = startSilentCombat(92002);
    run.relics = [{ defId: 'ring_of_the_serpent', copies: 1, equipped: true }]; // onTurnStart: +1 draw
    run.combat!.block = 200;
    run.combat!.energy = 3;
    run.combat!.playerStatuses.tools_of_the_trade = 1;
    // Draw pile (popped from end): 5 normal + 1 Ring of the Serpent + 1 Tools of the Trade + 2 Reflex draws
    run.combat!.drawPile = [
      { uid: 'r2_ref2', defId: 'si_strike', upgrades: 0 },
      { uid: 'r2_ref1', defId: 'si_defend', upgrades: 0 },
      { uid: 'r2_tot', defId: 'si_reflex', upgrades: 0 },
      { uid: 'r2_serpent', defId: 'si_slice', upgrades: 0 },
      { uid: 'r2_n5', defId: 'si_defend', upgrades: 0 },
      { uid: 'r2_n4', defId: 'si_defend', upgrades: 0 },
      { uid: 'r2_n3', defId: 'si_defend', upgrades: 0 },
      { uid: 'r2_n2', defId: 'si_defend', upgrades: 0 },
      { uid: 'r2_n1', defId: 'si_defend', upgrades: 0 },
    ];
    run.combat!.hand = [];
    run.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };

    run = endTurnAction(run, CONTENT_REGISTRY);
    // 5 normal + 1 Ring of the Serpent + 1 Tools of the Trade = 7 cards in hand before discard
    expect(run.combat!.hand).toHaveLength(7);
    expect(run.combat!.hand.map((c) => c.uid)).toContain('r2_serpent');
    expect(run.combat!.hand.map((c) => c.uid)).toContain('r2_tot');
    expect(run.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    expect(run.combat!.pendingChoice?.minSelect).toBe(1);

    // Discard Reflex -> draws 2 cards (r2_ref1, r2_ref2), final hand = 7 - 1 + 2 = 8
    run = resolveCombatChoiceAction(run, ['r2_tot'], CONTENT_REGISTRY);
    expect(run.combat!.hand).toHaveLength(8);
    expect(run.combat!.hand.map((c) => c.uid)).toEqual(
      expect.arrayContaining(['r2_ref1', 'r2_ref2']),
    );
  });

  it('draws 0 if hand is already 10 (MAX_HAND), handles <= discardCount auto-discard & 0-card hand safely, and queues behind Gambling Chip', () => {
    // 1. Full hand (10 cards) -> draws 0, still prompts discard 1
    let runFull = startSilentCombat(92003);
    runFull.combat!.block = 200;
    runFull.combat!.playerStatuses.tools_of_the_trade = 1;
    runFull.combat!.hand = makeDummyCards('tot_full', 10, 'wa_protect');
    runFull.combat!.drawPile = [{ uid: 'tot_top_stay', defId: 'si_strike', upgrades: 0 }];
    runFull.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };

    runFull = endTurnAction(runFull, CONTENT_REGISTRY);
    expect(runFull.combat!.hand).toHaveLength(10);
    expect(runFull.combat!.drawPile.map((c) => c.uid)).toEqual(['tot_top_stay']);
    expect(runFull.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    expect(runFull.combat!.pendingChoice?.minSelect).toBe(1);

    runFull = resolveCombatChoiceAction(runFull, ['tot_full_0'], CONTENT_REGISTRY);
    expect(runFull.combat!.hand).toHaveLength(9);
    expect(runFull.combat!.discardPile.map((c) => c.uid)).toContain('tot_full_0');

    // 2. Hand size <= discardCount (1 retained card, empty draw+discard) -> auto-discards 1 with Sly/onCardDiscarded and no modal
    let runAuto = startSilentCombat(92004);
    runAuto.combat!.block = 0;
    runAuto.combat!.playerStatuses.tools_of_the_trade = 1;
    runAuto.combat!.drawPile = [];
    runAuto.combat!.discardPile = [];
    runAuto.combat!.hand = [{ uid: 'tot_sly_last', defId: 'si_untouchable', upgrades: 0 }];
    // Retain via Well-Laid Plans / Equilibrium so it survives end of Turn 1
    runAuto.combat!.playerStatuses.retain_hand = 1;
    runAuto.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };

    runAuto = endTurnAction(runAuto, CONTENT_REGISTRY);
    expect(runAuto.combat!.pendingChoice).toBeNull();
    expect(runAuto.combat!.hand).toHaveLength(0);
    expect(runAuto.combat!.discardedThisTurn).toBe(1);
    expect(runAuto.combat!.block).toBe(9); // Untouchable Sly auto-played!
    expect(runAuto.combat!.discardPile.map((c) => c.uid)).toEqual(['tot_sly_last']);

    // 3. 0 cards in hand, draw, and discard -> safe no-op without opening pendingChoice
    let runEmpty = startSilentCombat(92005);
    runEmpty.combat!.block = 200;
    runEmpty.combat!.playerStatuses.tools_of_the_trade = 1;
    runEmpty.combat!.drawPile = [];
    runEmpty.combat!.discardPile = [];
    runEmpty.combat!.hand = [];
    runEmpty.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };

    runEmpty = endTurnAction(runEmpty, CONTENT_REGISTRY);
    expect(runEmpty.combat!.pendingChoice).toBeNull();
    expect(runEmpty.combat!.hand).toHaveLength(0);

    // 4. Gambling Chip priority on Turn 1 -> queues pendingToolsOfTheTrade until Gambling Chip resolves
    let runChip = startSilentCombat(92006);
    runChip.relics = [{ defId: 'gambling_chip', copies: 1, equipped: true }];
    runChip.combat!.block = 200;
    runChip.combat!.turn = 0; // simulate fresh Turn 1 start via finishEnemyTurnAction
    runChip.combat!.playerStatuses.tools_of_the_trade = 1;
    runChip.combat!.drawPile = [
      { uid: 'gc_t6', defId: 'si_slice', upgrades: 0 },
      { uid: 'gc_t5', defId: 'si_defend', upgrades: 0 },
      { uid: 'gc_t4', defId: 'si_defend', upgrades: 0 },
      { uid: 'gc_t3', defId: 'si_defend', upgrades: 0 },
      { uid: 'gc_t2', defId: 'si_defend', upgrades: 0 },
      { uid: 'gc_t1', defId: 'si_strike', upgrades: 0 },
    ];
    runChip.combat!.hand = [];
    runChip = finishEnemyTurnAction(runChip, CONTENT_REGISTRY);
    // Gambling Chip opened first (allowZero + drawDiscardedCount), Tools of the Trade queued
    expect(runChip.combat!.turn).toBe(1);
    expect(runChip.combat!.hand).toHaveLength(5);
    expect(runChip.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    expect(runChip.combat!.pendingChoice?.drawDiscardedCount).toBe(true);
    expect(runChip.combat!.pendingToolsOfTheTrade).toBe(1);

    // Resolve Gambling Chip (keep opening hand with []) -> now Tools of the Trade draws gc_t6 and prompts discard 1
    runChip = resolveCombatChoiceAction(runChip, [], CONTENT_REGISTRY);
    expect(runChip.combat!.pendingToolsOfTheTrade).toBe(0);
    expect(runChip.combat!.hand).toHaveLength(6);
    expect(runChip.combat!.hand.map((c) => c.uid)).toContain('gc_t6');
    expect(runChip.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    expect(runChip.combat!.pendingChoice?.drawDiscardedCount).toBeUndefined();
    expect(runChip.combat!.pendingChoice?.minSelect).toBe(1);
    expect(runChip.combat!.pendingChoice?.maxSelect).toBe(1);

    runChip = resolveCombatChoiceAction(runChip, ['gc_t1'], CONTENT_REGISTRY);
    expect(runChip.combat!.pendingChoice).toBeNull();
    expect(runChip.combat!.hand).toHaveLength(5);
    expect(runChip.combat!.discardPile.map((c) => c.uid)).toContain('gc_t1');
  });

  it('interoperates cleanly with Well-Laid Plans end-of-turn retain modal before next turn Tools of the Trade', () => {
    let run = startSilentCombat(92007);
    run.combat!.block = 200;
    run.combat!.energy = 5;
    run.combat!.drawPile = makeDummyCards('wlp_tot_draw', 10, 'si_defend');
    run.combat!.hand = [
      { uid: 'wlp_c', defId: 'si_well_laid_plans', upgrades: 0 },
      { uid: 'tot_c', defId: 'si_tools_of_the_trade', upgrades: 1 },
      { uid: 'keep_me', defId: 'si_grand_finale', upgrades: 0 },
      { uid: 'drop_me', defId: 'si_strike', upgrades: 0 },
    ];
    run.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };

    run = playCardAction(run, 'wlp_c', undefined, CONTENT_REGISTRY);
    run = playCardAction(run, 'tot_c', undefined, CONTENT_REGISTRY);

    // End turn -> opens retain_from_hand first
    run = beginEnemyTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice?.kind).toBe('retain_from_hand');
    run = resolveCombatChoiceAction(run, ['keep_me'], CONTENT_REGISTRY);
    expect(run.combat!.hand.map((c) => c.uid)).toEqual(['keep_me']);

    // Resolve enemy turn + start Turn 2 -> retains keep_me + draws 5 + draws 1 (Tools of the Trade) = 7 cards, then prompts discard_from_hand
    run = resolveEnemyStepAction(run, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    run = finishEnemyTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.hand).toHaveLength(7);
    expect(run.combat!.hand.map((c) => c.uid)).toContain('keep_me');
    expect(run.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    expect(run.combat!.pendingChoice?.minSelect).toBe(1);
    expect(run.combat!.pendingChoice?.maxSelect).toBe(1);
  });
});

describe('si_unload (Unload)', () => {
  it('defines canonical metadata (Rare, cost 1, Attack, single_enemy), reward pool, live metrics, and CardView render', () => {
    const def = CONTENT_REGISTRY.cards['si_unload'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Unload');
    expect(def.type).toBe('attack');
    expect(def.rarity).toBe('rare');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(1);
    expect(def.target).toBe('single_enemy');
    expect(def.exhaust).toBeFalsy();
    expect(def.effects).toEqual([
      { kind: 'damage', amount: 14 },
      { kind: 'discard_non_attacks' },
    ]);
    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);

    const baseInst: CardInstance = { uid: 'ul_meta_0', defId: 'si_unload', upgrades: 0 };
    expect(canUpgradeCard(baseInst, def)).toBe(true);
    const resolvedBase = resolveCard(baseInst, def);
    expect(resolvedBase.name).toBe('Unload');
    expect(resolvedBase.cost).toBe(1);
    expect(resolvedBase.description).toBe('Deal 14 damage. Discard all non-Attack cards in your hand.');
    expect(resolvedBase.effects).toEqual([
      { kind: 'damage', amount: 14 },
      { kind: 'discard_non_attacks' },
    ]);

    const upgInst: CardInstance = { uid: 'ul_meta_1', defId: 'si_unload', upgrades: 1 };
    expect(canUpgradeCard(upgInst, def)).toBe(false);
    const resolvedUpg = resolveCard(upgInst, def);
    expect(resolvedUpg.name).toBe('Unload+');
    expect(resolvedUpg.cost).toBe(1);
    expect(resolvedUpg.description).toBe('Deal 18 damage. Discard all non-Attack cards in your hand.');
    expect(resolvedUpg.effects).toEqual([
      { kind: 'damage', amount: 18 },
      { kind: 'discard_non_attacks' },
    ]);

    const run = startSilentCombat(93001);
    const enemy = run.combat!.enemies[0];
    enemy.hp = 18;
    const baseMetrics = computeLiveCardMetrics(run, run.combat!, baseInst, def, enemy, CONTENT_REGISTRY);
    expect(baseMetrics.baseDamage).toBe(14);
    expect(baseMetrics.liveDamage).toBe(14);
    expect(baseMetrics.isLethal).toBe(false);
    const upgMetrics = computeLiveCardMetrics(run, run.combat!, upgInst, def, enemy, CONTENT_REGISTRY);
    expect(upgMetrics.baseDamage).toBe(18);
    expect(upgMetrics.liveDamage).toBe(18);
    expect(upgMetrics.isLethal).toBe(true);

    const html = renderToStaticMarkup(
      createElement(CardView, {
        card: baseInst,
        def,
        playable: true,
        liveMetrics: baseMetrics,
      }),
    );
    expect(html).toContain('data-testid="card-si_unload"');
    expect(html).toContain('Unload');
  });

  it('deals 14 (18 upgraded) damage, discards Skills/Powers/Curses/Statuses, and keeps all Attacks in hand', () => {
    let run = startSilentCombat(93002);
    run.combat!.enemies[0].defId = 'cultist';
    run.combat!.enemies[0].hp = 100;
    const targetUid = run.combat!.enemies[0].uid;
    run.combat!.energy = 4;
    run.combat!.hand = [
      { uid: 'ul_base', defId: 'si_unload', upgrades: 0 },
      { uid: 'ul_atk_1', defId: 'si_strike', upgrades: 0 },
      { uid: 'ul_atk_2', defId: 'si_neutralize', upgrades: 0 },
      { uid: 'ul_skl', defId: 'si_defend', upgrades: 0 },
      { uid: 'ul_pwr', defId: 'si_footwork', upgrades: 0 },
      { uid: 'ul_cur', defId: 'curse_clumsy', upgrades: 0 },
      { uid: 'ul_sts', defId: 'status_wound', upgrades: 0 },
    ];

    run = playCardAction(run, 'ul_base', targetUid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(86);
    expect(run.combat!.energy).toBe(3);
    expect(run.combat!.discardedThisTurn).toBe(4);
    expect(run.combat!.hand.map((c) => c.uid)).toEqual(['ul_atk_1', 'ul_atk_2']);
    expect(run.combat!.discardPile.map((c) => c.uid)).toEqual(
      expect.arrayContaining(['ul_skl', 'ul_pwr', 'ul_cur', 'ul_sts', 'ul_base']),
    );

    // Upgraded Unload+ deals 18 damage and also discards remaining non-Attacks while keeping Attacks
    run.combat!.hand.push(
      { uid: 'ul_upg', defId: 'si_unload', upgrades: 1 },
      { uid: 'ul_skl2', defId: 'si_backflip', upgrades: 0 },
    );
    run = playCardAction(run, 'ul_upg', targetUid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(68);
    expect(run.combat!.energy).toBe(2);
    expect(run.combat!.discardedThisTurn).toBe(5);
    expect(run.combat!.hand.map((c) => c.uid)).toEqual(['ul_atk_1', 'ul_atk_2']);
    expect(run.combat!.discardPile.map((c) => c.uid)).toEqual(
      expect.arrayContaining(['ul_skl2', 'ul_upg']),
    );
  });

  it('snapshots non-Attack cards before onCardDiscarded so Reflex draws of Skills/Powers are NOT re-discarded, while Tactician, non-Attack Sly (Untouchable/Haze), and Tough Bandages trigger and Attack Sly (Flick-Flack) is kept', () => {
    let run = startSilentCombat(93003);
    run.relics = [{ defId: 'tough_bandages', copies: 1, equipped: true }]; // +3 Block per discard
    // Ensure two enemies exist so Haze (Skill, Sly AoE Poison) hits all living enemies
    const baseEnemy = run.combat!.enemies[0];
    run.combat!.enemies = [
      {
        ...baseEnemy,
        uid: 'e1',
        defId: 'cultist',
        name: 'Enemy 1',
        hp: 100,
        maxHp: 100,
        block: 0,
        statuses: {},
        currentIntent: { type: 'buff', label: 'Wait' },
      },
      {
        ...baseEnemy,
        uid: 'e2',
        defId: 'cultist',
        name: 'Enemy 2',
        hp: 100,
        maxHp: 100,
        block: 0,
        statuses: {},
        currentIntent: { type: 'buff', label: 'Wait' },
      },
    ];
    run.combat!.energy = 3;
    run.combat!.block = 0;
    // Draw pile top (popped from end): Skill, Power, Attack drawn by Reflex+
    run.combat!.drawPile = [
      { uid: 'ul_draw_atk', defId: 'si_slice', upgrades: 0 },
      { uid: 'ul_draw_pwr', defId: 'si_accuracy', upgrades: 0 },
      { uid: 'ul_draw_skl', defId: 'si_defend', upgrades: 0 },
    ];
    run.combat!.hand = [
      { uid: 'ul_card', defId: 'si_unload', upgrades: 0 },
      { uid: 'ul_keep_sneaky', defId: 'si_sneaky_strike', upgrades: 0 },
      { uid: 'ul_keep_sly_atk', defId: 'si_flick_flack', upgrades: 0 }, // Attack + Sly -> KEPT in hand, NOT discarded!
      { uid: 'ul_reflex', defId: 'si_reflex', upgrades: 1 }, // draws 3
      { uid: 'ul_tactician', defId: 'si_tactician', upgrades: 1 }, // +2 Energy
      { uid: 'ul_sly_blk', defId: 'si_untouchable', upgrades: 0 }, // Skill + Sly -> +9 Block
      { uid: 'ul_sly_psn', defId: 'si_haze', upgrades: 0 }, // Skill + Sly -> 4 Poison ALL
    ];

    run = playCardAction(run, 'ul_card', 'e1', CONTENT_REGISTRY);

    // Energy: 3 - 1 (Unload) + 2 (Tactician+) = 4
    expect(run.combat!.energy).toBe(4);
    // Damage & Poison: e1 took 14 (Unload), and both e1 & e2 received 4 Poison from Sly Haze
    expect(run.combat!.enemies[0].hp).toBe(86);
    expect(run.combat!.enemies[1].hp).toBe(100);
    expect(run.combat!.enemies[0].statuses.poison).toBe(4);
    expect(run.combat!.enemies[1].statuses.poison).toBe(4);
    // Block: 4 non-Attack discards * 3 (Tough Bandages) = 12, + 9 (Untouchable Sly) = 21
    expect(run.combat!.block).toBe(21);
    expect(run.combat!.discardedThisTurn).toBe(4);
    expect(run.combat!.pendingChoice).toBeNull();

    // Hand keeps Attacks (ul_keep_sneaky, ul_keep_sly_atk) + all 3 cards drawn by Reflex+ (including Skill & Power!)
    expect(run.combat!.hand.map((c) => c.uid)).toEqual([
      'ul_keep_sneaky',
      'ul_keep_sly_atk',
      'ul_draw_skl',
      'ul_draw_pwr',
      'ul_draw_atk',
    ]);
    expect(run.combat!.discardPile.map((c) => c.uid)).toEqual(
      expect.arrayContaining([
        'ul_reflex',
        'ul_tactician',
        'ul_sly_blk',
        'ul_sly_psn',
        'ul_card',
      ]),
    );

    // Sneaky Strike sees discardedThisTurn > 0 and refunds +2 Energy
    run = playCardAction(run, 'ul_keep_sneaky', 'e1', CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(4); // 4 - 2 + 2
    expect(run.combat!.enemies[0].hp).toBe(74);
  });

  it('handles all-Attack hands, empty-after-discard with Unceasing Top, lethal hit, and Double Tap', () => {
    // 1. All-Attack hand: 0 discards, Attacks preserved
    let runAtkOnly = startSilentCombat(93004);
    runAtkOnly.relics = [{ defId: 'tough_bandages', copies: 1, equipped: true }];
    runAtkOnly.combat!.block = 0;
    runAtkOnly.combat!.enemies[0].hp = 50;
    runAtkOnly.combat!.hand = [
      { uid: 'ul_only', defId: 'si_unload', upgrades: 0 },
      { uid: 'ul_other_atk', defId: 'si_slice', upgrades: 0 },
    ];
    runAtkOnly = playCardAction(runAtkOnly, 'ul_only', runAtkOnly.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runAtkOnly.combat!.enemies[0].hp).toBe(36);
    expect(runAtkOnly.combat!.discardedThisTurn).toBe(0);
    expect(runAtkOnly.combat!.block).toBe(0);
    expect(runAtkOnly.combat!.hand.map((c) => c.uid)).toEqual(['ul_other_atk']);

    // 2. Discarding all remaining non-Attacks empties hand -> Unceasing Top draws 1
    let runTop = startSilentCombat(93005);
    runTop.relics = [{ defId: 'unceasing_top', copies: 1, equipped: true }];
    runTop.combat!.drawPile = [{ uid: 'top_drawn', defId: 'si_defend', upgrades: 0 }];
    runTop.combat!.hand = [
      { uid: 'ul_top', defId: 'si_unload', upgrades: 0 },
      { uid: 'ul_nonatk_1', defId: 'si_defend', upgrades: 0 },
    ];
    runTop = playCardAction(runTop, 'ul_top', runTop.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runTop.combat!.discardedThisTurn).toBe(1);
    expect(runTop.combat!.hand.map((c) => c.uid)).toEqual(['top_drawn']);

    // 3. Lethal damage ends combat cleanly
    let runLethal = startSilentCombat(93006);
    runLethal.combat!.enemies = [runLethal.combat!.enemies[0]];
    runLethal.combat!.enemies[0].hp = 14;
    runLethal.combat!.hand = [
      { uid: 'ul_kill', defId: 'si_unload', upgrades: 0 },
      { uid: 'ul_left_skl', defId: 'si_defend', upgrades: 0 },
    ];
    runLethal = playCardAction(runLethal, 'ul_kill', runLethal.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runLethal.combat!.result).toBe('victory');

    // 4. Double Tap plays Unload twice: deals 28 dmg, second copy discards newly drawn non-Attacks from first copy's Reflex
    let runDouble = startSilentCombat(93007);
    runDouble.combat!.enemies[0].hp = 100;
    runDouble.combat!.playerStatuses.double_tap = 1;
    runDouble.combat!.drawPile = [
      { uid: 'dt_draw_atk', defId: 'si_strike', upgrades: 0 },
      { uid: 'dt_draw_skl', defId: 'si_defend', upgrades: 0 },
    ];
    runDouble.combat!.hand = [
      { uid: 'ul_dt', defId: 'si_unload', upgrades: 0 },
      { uid: 'ul_dt_ref', defId: 'si_reflex', upgrades: 0 },
    ];
    runDouble = playCardAction(runDouble, 'ul_dt', runDouble.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runDouble.combat!.enemies[0].hp).toBe(72); // 100 - 14 - 14
    expect(runDouble.combat!.discardedThisTurn).toBe(2); // ul_dt_ref on copy 1, dt_draw_skl on copy 2
    expect(runDouble.combat!.hand.map((c) => c.uid)).toEqual(['dt_draw_atk']);
    expect(runDouble.combat!.discardPile.map((c) => c.uid)).toEqual(
      expect.arrayContaining(['ul_dt_ref', 'dt_draw_skl', 'ul_dt']),
    );
  });
});

describe('si_accelerant (Accelerant)', () => {
  it('defines canonical metadata (Rare, cost 1, Power, self), reward pool, glossary, and CardView render', () => {
    const def = CONTENT_REGISTRY.cards['si_accelerant'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Accelerant');
    expect(def.type).toBe('power');
    expect(def.rarity).toBe('rare');
    expect(def.archetype).toBe('shadow');
    expect(def.cost).toBe(1);
    expect(def.target).toBe('self');
    expect(def.exhaust).toBeFalsy();
    expect(def.effects).toEqual([
      { kind: 'apply_status', status: 'accelerant', amount: 1, target: 'self' },
    ]);
    expect(isCardInClassPool('silent', def)).toBe(true);
    expect(isCardInClassPool('ironclad', def)).toBe(false);

    const baseInst: CardInstance = { uid: 'acc_meta_0', defId: 'si_accelerant', upgrades: 0 };
    expect(canUpgradeCard(baseInst, def)).toBe(true);
    const resolvedBase = resolveCard(baseInst, def);
    expect(resolvedBase.name).toBe('Accelerant');
    expect(resolvedBase.cost).toBe(1);
    expect(resolvedBase.description).toBe(
      "Poison triggers 1 additional time at the start of each enemy's turn.",
    );
    expect(resolvedBase.effects).toEqual([
      { kind: 'apply_status', status: 'accelerant', amount: 1, target: 'self' },
    ]);

    const upgInst: CardInstance = { uid: 'acc_meta_1', defId: 'si_accelerant', upgrades: 1 };
    expect(canUpgradeCard(upgInst, def)).toBe(false);
    const resolvedUpg = resolveCard(upgInst, def);
    expect(resolvedUpg.name).toBe('Accelerant+');
    expect(resolvedUpg.cost).toBe(1);
    expect(resolvedUpg.description).toBe(
      "Poison triggers 2 additional times at the start of each enemy's turn.",
    );
    expect(resolvedUpg.effects).toEqual([
      { kind: 'apply_status', status: 'accelerant', amount: 2, target: 'self' },
    ]);

    expect(STATUS_GLOSSARY['accelerant']).toBeDefined();
    expect(getCardKeywords(def).some((k) => k.title === 'Accelerant')).toBe(true);

    const html = renderToStaticMarkup(
      createElement(CardView, {
        card: baseInst,
        def,
        playable: true,
      }),
    );
    expect(html).toContain('data-testid="card-si_accelerant"');
    expect(html).toContain('Accelerant');
  });

  it('base triggers Poison 2 times (5+4=9, ignores Block), upgraded triggers 3 times (5+4+3=12), stacks with multiple plays and Echo Form, and persists across turns', () => {
    // 1. Base Accelerant: 1 + 1 = 2 Poison ticks at start of enemy turn
    let run = startSilentCombat(94001);
    run.combat!.enemies = [
      {
        ...run.combat!.enemies[0],
        uid: 'acc_e1',
        defId: 'cultist',
        hp: 50,
        maxHp: 50,
        block: 10,
        statuses: { poison: 5 },
        currentIntent: { type: 'attack', damage: 6, label: 'Slash' },
      },
    ];
    run.combat!.energy = 3;
    run.combat!.block = 0;
    run.combat!.hand = [{ uid: 'acc_base', defId: 'si_accelerant', upgrades: 0 }];

    run = playCardAction(run, 'acc_base', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(2);
    expect(run.combat!.playerStatuses.accelerant).toBe(1);
    expect(run.combat!.discardPile.map((c) => c.uid)).not.toContain('acc_base');
    expect(run.combat!.exhaustPile.map((c) => c.uid)).not.toContain('acc_base');
    // Poison has not ticked yet on play
    expect(run.combat!.enemies[0].hp).toBe(50);

    const hpBeforeTurn = run.hp;
    run = endTurnAction(run, CONTENT_REGISTRY);
    // Tick 1: 5 dmg (poison->4), Tick 2: 4 dmg (poison->3); Block ignored; enemy alive -> executes 6 dmg intent
    expect(run.combat!.enemies[0].hp).toBe(41);
    expect(run.combat!.enemies[0].statuses.poison).toBe(3);
    expect(run.hp).toBe(hpBeforeTurn - 6);
    // Power persists into Turn 2
    expect(run.combat!.playerStatuses.accelerant).toBe(1);

    // Turn 2: stack an upgraded Accelerant+ (+2) -> total accelerant = 3 -> 4 ticks (3+2+1 = 6, stops after 3rd tick when poison hits 0)
    run.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    run.combat!.hand = [{ uid: 'acc_upg_stack', defId: 'si_accelerant', upgrades: 1 }];
    run = playCardAction(run, 'acc_upg_stack', undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.accelerant).toBe(3);
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(35); // 41 - (3 + 2 + 1)
    expect(run.combat!.enemies[0].statuses.poison).toBeUndefined();

    // 2. Fresh combat with single upgraded Accelerant+: 1 + 2 = 3 ticks (5 + 4 + 3 = 12)
    let runUpg = startSilentCombat(94002);
    runUpg.combat!.enemies = [
      {
        ...runUpg.combat!.enemies[0],
        uid: 'acc_e_upg',
        defId: 'cultist',
        hp: 40,
        maxHp: 40,
        block: 0,
        statuses: { poison: 5 },
        currentIntent: { type: 'buff', label: 'Wait' },
      },
    ];
    runUpg.combat!.hand = [{ uid: 'acc_upg_only', defId: 'si_accelerant', upgrades: 1 }];
    runUpg = playCardAction(runUpg, 'acc_upg_only', undefined, CONTENT_REGISTRY);
    expect(runUpg.combat!.playerStatuses.accelerant).toBe(2);
    runUpg = endTurnAction(runUpg, CONTENT_REGISTRY);
    expect(runUpg.combat!.enemies[0].hp).toBe(28); // 40 - 12
    expect(runUpg.combat!.enemies[0].statuses.poison).toBe(2);

    // 3. Echo Form doubles Accelerant play (1 -> 2 stacks)
    let runEcho = startSilentCombat(94003);
    runEcho.combat!.playerStatuses.echo_form = 1;
    runEcho.combat!.hand = [{ uid: 'acc_echo', defId: 'si_accelerant', upgrades: 0 }];
    runEcho = playCardAction(runEcho, 'acc_echo', undefined, CONTENT_REGISTRY);
    expect(runEcho.combat!.playerStatuses.accelerant).toBe(2);
  });

  it('stops cleanly when Poison reaches 0 mid-sequence, skips Bleed/intent on mid-tick death, and does not multiply player Poison', () => {
    // 1. Poison = 1 with accelerant = 2 -> ticks only once (no 0/negative poison ticks), living enemy still acts
    let runLow = startSilentCombat(94004);
    runLow.combat!.playerStatuses.accelerant = 2;
    runLow.combat!.enemies = [
      {
        ...runLow.combat!.enemies[0],
        uid: 'acc_low_e',
        defId: 'cultist',
        hp: 20,
        maxHp: 20,
        block: 0,
        statuses: { poison: 1 },
        currentIntent: { type: 'attack', damage: 7, label: 'Hit' },
      },
    ];
    const hpLowBefore = runLow.hp;
    runLow = endTurnAction(runLow, CONTENT_REGISTRY);
    expect(runLow.combat!.enemies[0].hp).toBe(19);
    expect(runLow.combat!.enemies[0].statuses.poison).toBeUndefined();
    expect(runLow.hp).toBe(hpLowBefore - 7);

    // 2. Mid-tick death on tick 2 (hp 8, poison 5, bleed 4, accelerant 2): stops before tick 3, skips Bleed & intent
    let runMidDeath = startSilentCombat(94005);
    runMidDeath.combat!.playerStatuses.accelerant = 2;
    runMidDeath.combat!.enemies = [
      {
        ...runMidDeath.combat!.enemies[0],
        uid: 'acc_mid_e1',
        defId: 'cultist',
        hp: 8,
        maxHp: 30,
        block: 0,
        statuses: { poison: 5, bleed: 4 },
        currentIntent: { type: 'attack', damage: 25, label: 'Big Hit' },
      },
      {
        ...runMidDeath.combat!.enemies[0],
        uid: 'acc_mid_e2',
        defId: 'cultist',
        hp: 50,
        maxHp: 50,
        block: 0,
        statuses: {},
        currentIntent: { type: 'buff', label: 'Wait' },
      },
    ];
    const hpMidBefore = runMidDeath.hp;
    runMidDeath = endTurnAction(runMidDeath, CONTENT_REGISTRY);
    expect(runMidDeath.combat!.enemies[0].hp).toBe(0);
    // Stopped after tick 2: poison went 5 -> 4 -> 3 (never ran tick 3), bleed stayed 4, intent skipped
    expect(runMidDeath.combat!.enemies[0].statuses.poison).toBe(3);
    expect(runMidDeath.combat!.enemies[0].statuses.bleed).toBe(4);
    expect(runMidDeath.hp).toBe(hpMidBefore);

    // 3. Player's own Poison ticks only once even with accelerant active
    let runPlayerPsn = startSilentCombat(94006);
    runPlayerPsn.combat!.playerStatuses.accelerant = 2;
    runPlayerPsn.combat!.playerStatuses.poison = 4;
    runPlayerPsn.combat!.enemies[0].currentIntent = { type: 'buff', label: 'Wait' };
    const hpPsnBefore = runPlayerPsn.hp;
    runPlayerPsn = endTurnAction(runPlayerPsn, CONTENT_REGISTRY);
    expect(runPlayerPsn.hp).toBe(hpPsnBefore - 4);
    expect(runPlayerPsn.combat!.playerStatuses.poison).toBe(3);
  });

  it('handles mid-tick death + Corpse Explosion cleanly: never ticks enemies killed by Corpse Explosion or executes dead enemy intents', () => {
    // Case A: e1 dies on tick 2 -> Corpse Explosion kills e2 -> combat ends immediately in victory
    let runCeAll = startSilentCombat(94007);
    runCeAll.combat!.playerStatuses.accelerant = 1;
    const baseEnemy = runCeAll.combat!.enemies[0];
    runCeAll.combat!.enemies = [
      {
        ...baseEnemy,
        uid: 'ce_e1',
        defId: 'cultist',
        name: 'Carrier',
        hp: 8,
        maxHp: 40,
        block: 0,
        statuses: { poison: 5, corpse_explosion: 1 },
        currentIntent: { type: 'attack', damage: 18, label: 'Slash' },
      },
      {
        ...baseEnemy,
        uid: 'ce_e2',
        defId: 'cultist',
        name: 'Bystander',
        hp: 35,
        maxHp: 50,
        block: 0,
        statuses: { poison: 6 },
        currentIntent: { type: 'attack', damage: 22, label: 'Smash' },
      },
    ];
    const hpCeAllBefore = runCeAll.hp;

    // Step through UI phases: beginEnemyTurnAction -> resolveEnemyStepAction(ce_e1) -> resolveEnemyStepAction(ce_e2)
    runCeAll = beginEnemyTurnAction(runCeAll, CONTENT_REGISTRY);
    runCeAll = resolveEnemyStepAction(runCeAll, 'ce_e1', CONTENT_REGISTRY);

    expect(runCeAll.combat!.enemies[0].hp).toBe(0);
    expect(runCeAll.combat!.enemies[1].hp).toBe(0);
    expect(runCeAll.combat!.result).toBe('victory');
    // Dead bystander was NEVER Poison-ticked (poison remained 6) and NEVER executed its intent
    expect(runCeAll.combat!.enemies[1].statuses.poison).toBe(6);
    expect(runCeAll.hp).toBe(hpCeAllBefore);

    // Attempting to step dead ce_e2 after victory is a safe no-op
    runCeAll = resolveEnemyStepAction(runCeAll, 'ce_e2', CONTENT_REGISTRY);
    runCeAll = finishEnemyTurnAction(runCeAll, CONTENT_REGISTRY);
    expect(runCeAll.combat!.enemies[1].statuses.poison).toBe(6);
    expect(runCeAll.hp).toBe(hpCeAllBefore);

    // Case B: e1 dies on tick 2 -> Corpse Explosion damages e2 without killing it -> e2 still ticks Poison & acts
    let runCeSurvive = startSilentCombat(94008);
    runCeSurvive.combat!.playerStatuses.accelerant = 1;
    runCeSurvive.combat!.enemies = [
      {
        ...baseEnemy,
        uid: 'ce_s1',
        defId: 'cultist',
        hp: 8,
        maxHp: 30,
        block: 0,
        statuses: { poison: 5, corpse_explosion: 1 },
        currentIntent: { type: 'attack', damage: 18, label: 'Slash' },
      },
      {
        ...baseEnemy,
        uid: 'ce_s2',
        defId: 'cultist',
        hp: 50,
        maxHp: 50,
        block: 0,
        statuses: { poison: 4 },
        currentIntent: { type: 'attack', damage: 11, label: 'Strike' },
      },
    ];
    const hpCeSurviveBefore = runCeSurvive.hp;
    runCeSurvive = endTurnAction(runCeSurvive, CONTENT_REGISTRY);
    expect(runCeSurvive.combat!.result).toBe('ongoing');
    expect(runCeSurvive.combat!.enemies[0].hp).toBe(0);
    // e2 took 30 from Corpse Explosion (50 -> 20), then 4 + 3 = 7 from 2 Poison ticks (20 -> 13)
    expect(runCeSurvive.combat!.enemies[1].hp).toBe(13);
    expect(runCeSurvive.combat!.enemies[1].statuses.poison).toBe(2);
    // Only living e2 executed its intent (11 dmg), e1 did not
    expect(runCeSurvive.hp).toBe(hpCeSurviveBefore - 11);
  });
});

describe('Silent bespoke card art mapping & CardView copy audit (all 83 cards)', () => {
  it('maps every one of the 83 Silent si_* cards in CARD_ART_MAP to a unique bespoke ./art/card_<defId>.webp path', () => {
    const silentCards = Object.values(CONTENT_REGISTRY.cards).filter((c) => c.id.startsWith('si_'));
    expect(silentCards.length).toBe(83);

    const resolvedPaths = new Set<string>();
    for (const def of silentCards) {
      const expectedPath = `./art/card_${def.id}.webp`;
      expect(CARD_ART_MAP[def.id], `${def.id} missing from CARD_ART_MAP`).toBe(expectedPath);
      const art = getCardArt(def.id, def.archetype, def.type);
      expect(art, `${def.id} resolved to wrong art path`).toBe(expectedPath);
      resolvedPaths.add(art);
    }

    expect(resolvedPaths.size).toBe(83);
    // Regression check: si_crippling_cloud must never match Defect claw fallback
    expect(getCardArt('si_crippling_cloud', 'shadow', 'skill')).toBe('./art/card_si_crippling_cloud.webp');
  });

  it('keeps all 83 Silent base and upgraded descriptions within CardView scroll bounds (<= 95 chars)', () => {
    const silentCards = Object.values(CONTENT_REGISTRY.cards).filter((c) => c.id.startsWith('si_'));
    expect(silentCards.length).toBe(83);

    for (const def of silentCards) {
      const base = resolveCard({ uid: `${def.id}_0`, defId: def.id, upgrades: 0 }, def);
      const upg = resolveCard({ uid: `${def.id}_1`, defId: def.id, upgrades: 1 }, def);
      expect(base.description.length, `${def.id} base description too long`).toBeLessThanOrEqual(95);
      expect(upg.description.length, `${def.id}+ upgraded description too long`).toBeLessThanOrEqual(95);
      // Confirm CardView size helper handles them cleanly without overflowing past desc-long
      expect(['', 'desc-med', 'desc-long']).toContain(getCardDescSizeClass(base.description));
      expect(['', 'desc-med', 'desc-long']).toContain(getCardDescSizeClass(upg.description));
    }
  });
});
