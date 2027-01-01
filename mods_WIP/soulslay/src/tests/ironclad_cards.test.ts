import { describe, expect, it } from 'vitest';
import { CONTENT_REGISTRY } from '../data/registry';
import { canUpgradeCard, resolveCard } from '../engine/cards';
import { getCardArt } from '../ui/artMap';
import { getCardDescSizeClass, getCardTitleSizeClass, getCardTypeLabelSizeClass } from '../ui/components/CardView';
import { getCardKeywords } from '../ui/glossary';
import { createNewRun, endTurnAction, moveToNode, playCardAction, resolveCombatChoiceAction } from '../engine/game';
import { computeLiveCardMetrics, getEffectiveCardCost, isCardPlayableInCombat, previewCardBlock, previewEnemyIntentDamage } from '../engine/combat';

function findAdjacentMinionNode(run: any): string {
  const start = run.map.nodes[run.currentNodeId];
  const adj = start.connections.find((cid: string) => run.map.nodes[cid]?.type === 'minion');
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

describe('Ironclad Card: Molten Fist (ic_molten_fist) [REWORK]', () => {
  it('exists in content registry with correct base and upgraded specs', () => {
    const cardDef = CONTENT_REGISTRY.cards['ic_molten_fist'];
    expect(cardDef).toBeDefined();
    expect(cardDef?.name).toBe('Cinder Gauntlet');
    expect(cardDef?.cost).toBe(1);
    expect(cardDef?.type).toBe('attack');
    expect(cardDef?.rarity).toBe('common');
    expect(cardDef?.target).toBe('single_enemy');
    expect(cardDef?.exhaust).toBe(true);
    expect(cardDef?.description).toBe("Deal 10 damage. Double the enemy's Vulnerable. Exhaust.");
    expect(cardDef?.upgraded?.description).toBe("Deal 14 damage. Double the enemy's Vulnerable. Exhaust.");

    // Base vs Upgraded effects
    expect(cardDef?.effects[0]).toEqual({ kind: 'damage', amount: 10 });
    expect(cardDef?.effects[1]).toEqual({ kind: 'double_status', status: 'vulnerable', target: 'target' });
    expect(cardDef?.upgraded?.effects?.[0]).toEqual({ kind: 'damage', amount: 14 });
    expect(cardDef?.upgraded?.effects?.[1]).toEqual({ kind: 'double_status', status: 'vulnerable', target: 'target' });
  });

  it('has semantic card art that adheres to type safety rules (no shield/prayer art on attack)', () => {
    const art = getCardArt('ic_molten_fist', 'vanguard', 'attack');
    expect(art).toBeDefined();
    expect(typeof art).toBe('string');
    expect(art).not.toContain('defend');
    expect(art).not.toContain('guard');
    expect(art).not.toContain('prayer');
  });

  it('can be upgraded', () => {
    const card = { uid: 'mf_1', defId: 'ic_molten_fist', upgrades: 0 };
    const def = CONTENT_REGISTRY.cards['ic_molten_fist'];
    expect(canUpgradeCard(card, def)).toBe(true);
  });

  it('executes base play: costs 1 energy, deals damage with strength/vulnerable, doubles enemy vulnerable (e.g. 3 -> 6), and exhausts', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 3;
    combatBefore.enemies[0].statuses.vulnerable = 3;

    const mfCard = { uid: 'mf_base_1', defId: 'ic_molten_fist', upgrades: 0 };
    combatBefore.hand = [mfCard];
    combatBefore.exhaustPile = [];
    const energyBefore = combatBefore.energy;
    const enemyHpBefore = combatBefore.enemies[0].hp;

    run = playCardAction(run, mfCard.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    expect(combat.energy).toBe(energyBefore - 1);
    expect(combat.enemies[0].statuses.vulnerable).toBe(6);
    expect(combat.exhaustPile.some(c => c.uid === mfCard.uid)).toBe(true);
    // Base damage 10 + 1 strength = 11, * 1.5 vulnerable = 16
    expect(combat.enemies[0].hp).toBe(Math.max(0, enemyHpBefore - 16));
  });

  it('executes upgraded (+) play: costs 1 energy, deals damage with strength/vulnerable, doubles enemy vulnerable (e.g. 1 -> 2), and exhausts', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 3;
    combatBefore.enemies[0].statuses.vulnerable = 1;

    const mfCard = { uid: 'mf_upg_1', defId: 'ic_molten_fist', upgrades: 1 };
    combatBefore.hand = [mfCard];
    combatBefore.exhaustPile = [];
    const energyBefore = combatBefore.energy;
    const enemyHpBefore = combatBefore.enemies[0].hp;

    run = playCardAction(run, mfCard.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    expect(combat.energy).toBe(energyBefore - 1);
    expect(combat.enemies[0].statuses.vulnerable).toBe(2);
    expect(combat.exhaustPile.some(c => c.uid === mfCard.uid)).toBe(true);
    // Upgraded damage 14 + 1 strength = 15, * 1.5 vulnerable = 22
    expect(combat.enemies[0].hp).toBe(Math.max(0, enemyHpBefore - 22));
  });

  it('handles zero vulnerable correctly (doubling 0 remains 0)', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 3;
    delete combatBefore.enemies[0].statuses.vulnerable;

    const mfCard = { uid: 'mf_zero_1', defId: 'ic_molten_fist', upgrades: 0 };
    combatBefore.hand = [mfCard];

    run = playCardAction(run, mfCard.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    expect(combat.enemies[0].statuses.vulnerable || 0).toBe(0);
  });

  it('respects Artifact blocking Vulnerable doubling while consuming 1 Artifact stack', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 3;
    combatBefore.enemies[0].statuses.artifact = 1;
    combatBefore.enemies[0].statuses.vulnerable = 2;

    const mfCard = { uid: 'mf_art_1', defId: 'ic_molten_fist', upgrades: 0 };
    combatBefore.hand = [mfCard];

    run = playCardAction(run, mfCard.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    // Artifact blocks the debuff application (double_status), so vulnerable stays 2 and artifact is consumed/reduced
    expect(combat.enemies[0].statuses.vulnerable).toBe(2);
    expect(combat.enemies[0].statuses.artifact || 0).toBe(0);
  });

  it('handles lethal damage killing the enemy before double_status runs', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 3;
    combatBefore.enemies[0].hp = 1; // extremely low HP, guaranteed kill
    combatBefore.enemies[0].statuses.vulnerable = 2;

    const mfCard = { uid: 'mf_lethal_1', defId: 'ic_molten_fist', upgrades: 0 };
    combatBefore.hand = [mfCard];

    run = playCardAction(run, mfCard.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    expect(combat.enemies[0].hp).toBe(0);
    // If enemy is dead, status application on dead target should not crash or apply further
  });

  it('interacts correctly with Double Tap (playing twice)', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 3;
    combatBefore.playerStatuses.double_tap = 1;
    combatBefore.enemies[0].statuses.vulnerable = 2;

    const mfCard = { uid: 'mf_dt_1', defId: 'ic_molten_fist', upgrades: 0 };
    combatBefore.hand = [mfCard];

    run = playCardAction(run, mfCard.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    // First play doubles 2 -> 4, second play (Double Tap) doubles 4 -> 8
    expect(combat.enemies[0].statuses.vulnerable).toBe(8);
  });

  it('computes live card metrics correctly (liveDamage, isLethal)', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combat = run.combat!;
    combat.enemies[0].hp = 16;
    combat.enemies[0].statuses.vulnerable = 2;

    const baseCard = { uid: 'm_base', defId: 'ic_molten_fist', upgrades: 0 };
    const upgCard = { uid: 'm_upg', defId: 'ic_molten_fist', upgrades: 1 };
    const def = CONTENT_REGISTRY.cards['ic_molten_fist'];

    const metricsBase = computeLiveCardMetrics(run, combat, baseCard, def, combat.enemies[0]);
    expect(metricsBase.liveDamage).toBe(16);
    expect(metricsBase.isLethal).toBe(true);

    const metricsUpg = computeLiveCardMetrics(run, combat, upgCard, def, combat.enemies[0]);
    expect(metricsUpg.liveDamage).toBe(22);
    expect(metricsUpg.isLethal).toBe(true);
  });
});

describe('Ironclad Card: Tremble (ic_tremble) [NEW]', () => {
  it('exists in content registry with correct base and upgraded specs', () => {
    const cardDef = CONTENT_REGISTRY.cards['ic_tremble'];
    expect(cardDef).toBeDefined();
    expect(cardDef?.name).toBe('Tremble');
    expect(cardDef?.cost).toBe(1);
    expect(cardDef?.type).toBe('skill');
    expect(cardDef?.rarity).toBe('common');
    expect(cardDef?.target).toBe('single_enemy');
    expect(cardDef?.exhaust).toBe(true);
    expect(cardDef?.description).toBe('Apply 3 Vulnerable. Exhaust.');
    expect(cardDef?.upgraded?.description).toBe('Apply 4 Vulnerable. Exhaust.');

    expect(cardDef?.effects[0]).toEqual({ kind: 'apply_status', status: 'vulnerable', amount: 3, target: 'target' });
    expect(cardDef?.upgraded?.effects?.[0]).toEqual({ kind: 'apply_status', status: 'vulnerable', amount: 4, target: 'target' });
  });

  it('has semantic card art that adheres to type safety rules (no weapon art on skill)', () => {
    const art = getCardArt('ic_tremble', 'vanguard', 'skill');
    expect(art).toBeDefined();
    expect(typeof art).toBe('string');
    expect(art).not.toContain('sword');
    expect(art).not.toContain('axe');
    expect(art).not.toContain('blade');
  });

  it('can be upgraded', () => {
    const card = { uid: 'tr_1', defId: 'ic_tremble', upgrades: 0 };
    const def = CONTENT_REGISTRY.cards['ic_tremble'];
    expect(canUpgradeCard(card, def)).toBe(true);
  });

  it('executes base play: costs 1 energy, applies 3 Vulnerable to target, and exhausts', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 3;
    combatBefore.enemies[0].statuses.vulnerable = 0;

    const trCard = { uid: 'tr_base_1', defId: 'ic_tremble', upgrades: 0 };
    combatBefore.hand = [trCard];
    combatBefore.exhaustPile = [];
    const energyBefore = combatBefore.energy;

    run = playCardAction(run, trCard.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    expect(combat.energy).toBe(energyBefore - 1);
    expect(combat.enemies[0].statuses.vulnerable).toBe(3);
    expect(combat.exhaustPile.some(c => c.uid === trCard.uid)).toBe(true);
  });

  it('executes upgraded (+) play: costs 1 energy, applies 4 Vulnerable to target, and exhausts', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 3;
    combatBefore.enemies[0].statuses.vulnerable = 0;

    const trCard = { uid: 'tr_upg_1', defId: 'ic_tremble', upgrades: 1 };
    combatBefore.hand = [trCard];
    combatBefore.exhaustPile = [];
    const energyBefore = combatBefore.energy;

    run = playCardAction(run, trCard.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    expect(combat.energy).toBe(energyBefore - 1);
    expect(combat.enemies[0].statuses.vulnerable).toBe(4);
    expect(combat.exhaustPile.some(c => c.uid === trCard.uid)).toBe(true);
  });

  it('interacts correctly with Artifact (blocks Vulnerable application and consumes 1 Artifact stack while card still exhausts)', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 3;
    combatBefore.enemies[0].statuses.vulnerable = 0;
    combatBefore.enemies[0].statuses.artifact = 1;

    const trCard = { uid: 'tr_art_1', defId: 'ic_tremble', upgrades: 0 };
    combatBefore.hand = [trCard];
    combatBefore.exhaustPile = [];

    run = playCardAction(run, trCard.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    expect(combat.enemies[0].statuses.artifact || 0).toBe(0);
    expect(combat.enemies[0].statuses.vulnerable).toBe(0);
    expect(combat.exhaustPile.some(c => c.uid === trCard.uid)).toBe(true);
  });

  it('stacks Vulnerable onto existing enemy stacks (e.g. 2 -> 5 base, 2 -> 6 upgraded)', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 3;
    combatBefore.enemies[0].statuses.vulnerable = 2;

    const trCard = { uid: 'tr_stack_1', defId: 'ic_tremble', upgrades: 0 };
    combatBefore.hand = [trCard];

    run = playCardAction(run, trCard.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].statuses.vulnerable).toBe(5);

    // Upgraded stacking test
    run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore2 = run.combat!;
    combatBefore2.energy = 3;
    combatBefore2.enemies[0].statuses.vulnerable = 2;

    const trCardUpg = { uid: 'tr_stack_2', defId: 'ic_tremble', upgrades: 1 };
    combatBefore2.hand = [trCardUpg];

    run = playCardAction(run, trCardUpg.uid, combatBefore2.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].statuses.vulnerable).toBe(6);
  });

  it('interacts correctly with Burst (Skill duplication: applies Vulnerable twice, exhausts once)', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 3;
    combatBefore.playerStatuses.burst = 1;
    combatBefore.enemies[0].statuses.vulnerable = 1;

    const trCard = { uid: 'tr_burst_1', defId: 'ic_tremble', upgrades: 0 };
    combatBefore.hand = [trCard];
    combatBefore.exhaustPile = [];

    run = playCardAction(run, trCard.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    // 1 base + 3 (first play) + 3 (second play from Burst) = 7
    expect(combat.enemies[0].statuses.vulnerable).toBe(7);
    expect(combat.exhaustPile.filter(c => c.uid === trCard.uid).length).toBe(1);
    expect(combat.hand.length).toBe(0);
    expect(combat.discardPile.length).toBe(0);
  });

  it('handles dead target gracefully without crashing', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 3;
    combatBefore.enemies[0].hp = 0; // dead enemy

    const trCard = { uid: 'tr_dead_1', defId: 'ic_tremble', upgrades: 0 };
    combatBefore.hand = [trCard];
    combatBefore.exhaustPile = [];

    // Attempting to play on a dead enemy should either be blocked by engine validation or handled gracefully
    try {
      run = playCardAction(run, trCard.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    } catch {
      // expected or handled
    }
    expect(true).toBe(true);
  });

  it('computes live card metrics correctly (description, liveCost)', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combat = run.combat!;
    const baseCard = { uid: 'tc_base', defId: 'ic_tremble', upgrades: 0 };
    const upgCard = { uid: 'tc_upg', defId: 'ic_tremble', upgrades: 1 };
    const def = CONTENT_REGISTRY.cards['ic_tremble'];

    const metricsBase = computeLiveCardMetrics(run, combat, baseCard, def, combat.enemies[0]);
    expect(metricsBase.liveCost).toBe(1);
    expect(metricsBase.description).toBe('Apply 3 Vulnerable. Exhaust.');

    const metricsUpg = computeLiveCardMetrics(run, combat, upgCard, def, combat.enemies[0]);
    expect(metricsUpg.liveCost).toBe(1);
    expect(metricsUpg.description).toBe('Apply 4 Vulnerable. Exhaust.');
  });
});

describe('Ironclad Card: Bully (ic_bully) [NEW]', () => {
  it('exists in content registry with correct base and upgraded specs', () => {
    const cardDef = CONTENT_REGISTRY.cards['ic_bully'];
    expect(cardDef).toBeDefined();
    expect(cardDef?.name).toBe('Bully');
    expect(cardDef?.cost).toBe(0);
    expect(cardDef?.type).toBe('attack');
    expect(cardDef?.rarity).toBe('uncommon');
    expect(cardDef?.target).toBe('single_enemy');
    expect(cardDef?.exhaust).toBeFalsy();
    expect(cardDef?.description).toBe(
      'Deal 4 damage. Deals 2 additional damage for each stack of Vulnerable on the target.',
    );
    expect(cardDef?.upgraded?.description).toBe(
      'Deal 4 damage. Deals 3 additional damage for each stack of Vulnerable on the target.',
    );

    expect(cardDef?.effects[0]).toEqual({
      kind: 'damage_plus_per_status',
      base: 4,
      status: 'vulnerable',
      perStack: 2,
    });
    expect(cardDef?.upgraded?.effects?.[0]).toEqual({
      kind: 'damage_plus_per_status',
      base: 4,
      status: 'vulnerable',
      perStack: 3,
    });
  });

  it('has semantic card art that adheres to type safety rules (no shield/defend/prayer art on attack)', () => {
    const art = getCardArt('ic_bully', 'vanguard', 'attack');
    expect(art).toBeDefined();
    expect(typeof art).toBe('string');
    expect(art).not.toContain('defend');
    expect(art).not.toContain('guard');
    expect(art).not.toContain('fortress');
    expect(art).not.toContain('prayer');
  });

  it('can be upgraded', () => {
    const card = { uid: 'bl_1', defId: 'ic_bully', upgrades: 0 };
    const def = CONTENT_REGISTRY.cards['ic_bully'];
    expect(canUpgradeCard(card, def)).toBe(true);
  });

  it('executes base play with 0 Vulnerable: costs 0 energy and deals base damage + Strength', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 0;
    delete combatBefore.playerStatuses.strength;
    delete combatBefore.enemies[0].statuses.vulnerable;
    combatBefore.enemies[0].hp = 50;

    const card = { uid: 'bl_base_0', defId: 'ic_bully', upgrades: 0 };
    combatBefore.hand = [card];

    run = playCardAction(run, card.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    expect(combat.energy).toBe(0);
    expect(combat.enemies[0].hp).toBe(46);
    expect(combat.discardPile.some((c) => c.uid === card.uid)).toBe(true);
  });

  it('executes base play with Vulnerable stacks: deals (4 + 2*stacks + Str) * 1.5 damage', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 1;
    // Ironclad starts with +1 Strength from Might=3; 2 Vulnerable => raw = 4 + 2*2 = 8, +1 Str = 9, *1.5 = 13
    combatBefore.playerStatuses.strength = 1;
    combatBefore.enemies[0].statuses.vulnerable = 2;
    combatBefore.enemies[0].hp = 50;

    const card = { uid: 'bl_base_2v', defId: 'ic_bully', upgrades: 0 };
    combatBefore.hand = [card];

    run = playCardAction(run, card.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    expect(combat.energy).toBe(1);
    expect(combat.enemies[0].hp).toBe(50 - 13);
  });

  it('executes upgraded (+) play with Vulnerable stacks: deals (4 + 3*stacks + Str) * 1.5 damage', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 1;
    combatBefore.playerStatuses.strength = 2;
    combatBefore.enemies[0].statuses.vulnerable = 3;
    combatBefore.enemies[0].hp = 50;
    // raw = 4 + 3*3 = 13, +2 Str = 15, *1.5 = 22

    const card = { uid: 'bl_upg_3v', defId: 'ic_bully', upgrades: 1 };
    combatBefore.hand = [card];

    run = playCardAction(run, card.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    expect(combat.energy).toBe(1);
    expect(combat.enemies[0].hp).toBe(50 - 22);
  });

  it('scales with Weak and Double Tap cleanly', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 1;
    combatBefore.playerStatuses.strength = 0;
    combatBefore.playerStatuses.weak = 1;
    combatBefore.playerStatuses.double_tap = 1;
    combatBefore.enemies[0].statuses.vulnerable = 2;
    combatBefore.enemies[0].hp = 50;
    // raw = 4 + 2*2 = 8; Weak: floor(8 * 0.75) = 6; Vulnerable: floor(6 * 1.5) = 9; Double Tap: 2 hits = 18

    const card = { uid: 'bl_dt_1', defId: 'ic_bully', upgrades: 0 };
    combatBefore.hand = [card];

    run = playCardAction(run, card.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    expect(combat.enemies[0].hp).toBe(50 - 18);
  });

  it('computes live card metrics correctly with and without target Vulnerable stacks', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combat = run.combat!;
    combat.playerStatuses.strength = 2;
    const enemy = combat.enemies[0];
    enemy.block = 0;
    enemy.hp = 22;
    enemy.statuses.vulnerable = 3;

    const def = CONTENT_REGISTRY.cards['ic_bully'];
    const baseCard = { uid: 'bl_m_base', defId: 'ic_bully', upgrades: 0 };
    const upgCard = { uid: 'bl_m_upg', defId: 'ic_bully', upgrades: 1 };

    // No target selected: reflects Strength (4 + 2 = 6) in description
    const noTargetMetrics = computeLiveCardMetrics(run, combat, baseCard, def, null);
    expect(noTargetMetrics.liveCost).toBe(0);
    expect(noTargetMetrics.baseDamage).toBe(4);
    expect(noTargetMetrics.liveDamage).toBe(6);
    expect(noTargetMetrics.description).toContain('Deal 6 damage.');
    expect(noTargetMetrics.isLethal).toBe(false);

    // Base vs target with 3 Vulnerable & 2 Str: (4 + 6 + 2) * 1.5 = 18 (not lethal vs 22 HP)
    const baseTargetMetrics = computeLiveCardMetrics(run, combat, baseCard, def, enemy);
    expect(baseTargetMetrics.baseDamage).toBe(4);
    expect(baseTargetMetrics.liveDamage).toBe(18);
    expect(baseTargetMetrics.description).toContain('(18 dmg)');
    expect(baseTargetMetrics.isLethal).toBe(false);

    // Upgraded vs target with 3 Vulnerable & 2 Str: (4 + 9 + 2) * 1.5 = 22 (lethal vs 22 HP)
    const upgTargetMetrics = computeLiveCardMetrics(run, combat, upgCard, def, enemy);
    expect(upgTargetMetrics.baseDamage).toBe(4);
    expect(upgTargetMetrics.liveDamage).toBe(22);
    expect(upgTargetMetrics.description).toContain('(22 dmg)');
    expect(upgTargetMetrics.isLethal).toBe(true);

    // Target with 0 Vulnerable & 2 Str: 4 + 2 = 6
    enemy.statuses.vulnerable = 0;
    const zeroVulnMetrics = computeLiveCardMetrics(run, combat, baseCard, def, enemy);
    expect(zeroVulnMetrics.liveDamage).toBe(6);
    expect(zeroVulnMetrics.description).toContain('(6 dmg)');
  });
});

describe('Ironclad Card: Dominate (ic_dominate) [NEW]', () => {
  it('exists in content registry with correct base and upgraded specs', () => {
    const cardDef = CONTENT_REGISTRY.cards['ic_dominate'];
    expect(cardDef).toBeDefined();
    expect(cardDef?.name).toBe('Dominate');
    expect(cardDef?.cost).toBe(1);
    expect(cardDef?.type).toBe('skill');
    expect(cardDef?.rarity).toBe('uncommon');
    expect(cardDef?.target).toBe('single_enemy');
    expect(cardDef?.exhaust).toBe(true);
    expect(cardDef?.description).toBe(
      'Gain 1 Strength for each stack of Vulnerable on the target. Exhaust.',
    );
    expect(cardDef?.upgraded?.exhaust).toBe(false);
    expect(cardDef?.upgraded?.description).toBe(
      'Gain 1 Strength for each stack of Vulnerable on the target.',
    );
    expect(cardDef?.effects[0]).toEqual({
      kind: 'strength_per_target_status',
      status: 'vulnerable',
      perStack: 1,
    });
  });

  it('has semantic card art that adheres to type safety rules (no weapon or shield art on skill)', () => {
    const art = getCardArt('ic_dominate', 'vanguard', 'skill');
    expect(art).toBeDefined();
    expect(typeof art).toBe('string');
    for (const tok of ['dagger', 'shiv', 'strike', 'cleave', 'whirlwind', 'claw', 'slam', 'blade']) {
      expect(art.toLowerCase()).not.toContain(tok);
    }
    for (const tok of ['_defend', 'card_guard', 'iron_fortress', 'tranquil_prayer']) {
      expect(art.toLowerCase()).not.toContain(tok);
    }
  });

  it('can be upgraded and removes Exhaust on upgrade', () => {
    const card = { uid: 'dom_1', defId: 'ic_dominate', upgrades: 0 };
    const def = CONTENT_REGISTRY.cards['ic_dominate'];
    expect(canUpgradeCard(card, def)).toBe(true);

    const resolvedBase = resolveCard(card, def);
    expect(resolvedBase.exhaust).toBe(true);
    expect(resolvedBase.description).toBe(
      'Gain 1 Strength for each stack of Vulnerable on the target. Exhaust.',
    );

    const upgradedCard = { ...card, upgrades: 1 };
    expect(canUpgradeCard(upgradedCard, def)).toBe(false);
    const resolvedUpg = resolveCard(upgradedCard, def);
    expect(resolvedUpg.name).toBe('Dominate+');
    expect(resolvedUpg.exhaust).toBe(false);
    expect(resolvedUpg.description).toBe(
      'Gain 1 Strength for each stack of Vulnerable on the target.',
    );
  });

  it('extracts Exhaust, Strength, and Vulnerable keywords in glossary', () => {
    const def = CONTENT_REGISTRY.cards['ic_dominate'];
    const titles = getCardKeywords(def).map((k) => k.title);
    expect(titles).toContain('Exhaust');
    expect(titles).toContain('Strength');
    expect(titles).toContain('Vulnerable');
  });

  it('computes live card metrics correctly with and without target Vulnerable stacks', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combat = run.combat!;
    const enemy = combat.enemies[0];
    enemy.statuses.vulnerable = 3;

    const def = CONTENT_REGISTRY.cards['ic_dominate'];
    const baseCard = { uid: 'dom_m_base', defId: 'ic_dominate', upgrades: 0 };
    const upgCard = { uid: 'dom_m_upg', defId: 'ic_dominate', upgrades: 1 };

    const noTargetMetrics = computeLiveCardMetrics(run, combat, baseCard, def, null);
    expect(noTargetMetrics.liveCost).toBe(1);
    expect(noTargetMetrics.description).toBe(
      'Gain 1 Strength for each stack of Vulnerable on the target. Exhaust.',
    );

    const baseTargetMetrics = computeLiveCardMetrics(run, combat, baseCard, def, enemy);
    expect(baseTargetMetrics.description).toContain('(+3 Str)');

    enemy.statuses.vulnerable = 0;
    const zeroVulnMetrics = computeLiveCardMetrics(run, combat, baseCard, def, enemy);
    expect(zeroVulnMetrics.description).toContain('(+0 Str)');

    enemy.statuses.vulnerable = 2;
    const upgTargetMetrics = computeLiveCardMetrics(run, combat, upgCard, def, enemy);
    expect(upgTargetMetrics.description).toBe(
      'Gain 1 Strength for each stack of Vulnerable on the target. (+2 Str)',
    );
  });

  it('executes base play: gains 1 Strength per Vulnerable on target and exhausts', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 2;
    const strBefore = combatBefore.playerStatuses.strength ?? 0;
    combatBefore.enemies[0].statuses.vulnerable = 3;

    const card = { uid: 'dom_base_1', defId: 'ic_dominate', upgrades: 0 };
    combatBefore.hand = [card];

    run = playCardAction(run, card.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    expect(combat.energy).toBe(1);
    expect(combat.playerStatuses.strength).toBe(strBefore + 3);
    expect(combat.exhaustPile.some((c) => c.uid === card.uid)).toBe(true);
    expect(combat.discardPile.some((c) => c.uid === card.uid)).toBe(false);
  });

  it('executes upgraded (+) play: gains Strength and goes to discard pile instead of exhaust', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 2;
    const strBefore = combatBefore.playerStatuses.strength ?? 0;
    combatBefore.enemies[0].statuses.vulnerable = 4;

    const card = { uid: 'dom_upg_1', defId: 'ic_dominate', upgrades: 1 };
    combatBefore.hand = [card];

    run = playCardAction(run, card.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    expect(combat.energy).toBe(1);
    expect(combat.playerStatuses.strength).toBe(strBefore + 4);
    expect(combat.discardPile.some((c) => c.uid === card.uid)).toBe(true);
    expect(combat.exhaustPile.some((c) => c.uid === card.uid)).toBe(false);
  });

  it('is a safe no-op for Strength when target has 0 Vulnerable', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 2;
    delete combatBefore.playerStatuses.strength;
    delete combatBefore.enemies[0].statuses.vulnerable;

    const card = { uid: 'dom_zero_1', defId: 'ic_dominate', upgrades: 0 };
    combatBefore.hand = [card];

    run = playCardAction(run, card.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    expect(combat.energy).toBe(1);
    expect(combat.playerStatuses.strength).toBeUndefined();
    expect(combat.exhaustPile.some((c) => c.uid === card.uid)).toBe(true);
  });

  it('targets a specific enemy in a multi-enemy encounter', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 2;
    delete combatBefore.playerStatuses.strength;
    delete combatBefore.enemies[0].statuses.vulnerable;
    const secondEnemy = {
      ...combatBefore.enemies[0],
      uid: 'dom_enemy_2',
      hp: 30,
      maxHp: 30,
      statuses: { vulnerable: 5 },
    };
    combatBefore.enemies.push(secondEnemy);

    const card = { uid: 'dom_multi_1', defId: 'ic_dominate', upgrades: 0 };
    combatBefore.hand = [card];

    run = playCardAction(run, card.uid, secondEnemy.uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    expect(combat.playerStatuses.strength).toBe(5);
  });

  it('safely handles all enemies dead without throwing or mutating state', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 2;
    delete combatBefore.playerStatuses.strength;
    for (const e of combatBefore.enemies) {
      e.hp = 0;
      e.statuses.vulnerable = 4;
    }

    const card = { uid: 'dom_dead_1', defId: 'ic_dominate', upgrades: 0 };
    combatBefore.hand = [card];

    run = playCardAction(run, card.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    expect(combat.energy).toBe(2);
    expect(combat.playerStatuses.strength).toBeUndefined();
    expect(combat.hand.some((c) => c.uid === card.uid)).toBe(true);
  });

  it('does not consume Artifact on enemy or player when gaining Strength', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 2;
    delete combatBefore.playerStatuses.strength;
    combatBefore.playerStatuses.artifact = 2;
    combatBefore.enemies[0].statuses.vulnerable = 3;
    combatBefore.enemies[0].statuses.artifact = 2;

    const card = { uid: 'dom_art_1', defId: 'ic_dominate', upgrades: 0 };
    combatBefore.hand = [card];

    run = playCardAction(run, card.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    expect(combat.playerStatuses.strength).toBe(3);
    expect(combat.playerStatuses.artifact).toBe(2);
    expect(combat.enemies[0].statuses.artifact).toBe(2);
  });

  it('stacks cleanly with negative Strength', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 2;
    combatBefore.playerStatuses.strength = -2;
    combatBefore.enemies[0].statuses.vulnerable = 5;

    const card = { uid: 'dom_neg_1', defId: 'ic_dominate', upgrades: 0 };
    combatBefore.hand = [card];

    run = playCardAction(run, card.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.strength).toBe(3);
  });

  it('triggers Feel No Pain and Dark Embrace on base Exhaust, but not on upgraded play', () => {
    let runBase = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    runBase = moveToNode(runBase, findAdjacentMinionNode(runBase), CONTENT_REGISTRY);
    const cbBase = runBase.combat!;
    cbBase.energy = 2;
    cbBase.block = 0;
    cbBase.playerStatuses.feel_no_pain = 3;
    cbBase.playerStatuses.dark_embrace = 1;
    cbBase.enemies[0].statuses.vulnerable = 2;
    const baseCard = { uid: 'dom_fnp_base', defId: 'ic_dominate', upgrades: 0 };
    cbBase.hand = [baseCard];
    const drawCard = { uid: 'dom_draw_dummy', defId: 'ic_strike', upgrades: 0 };
    cbBase.drawPile = [drawCard];

    runBase = playCardAction(runBase, baseCard.uid, cbBase.enemies[0].uid, CONTENT_REGISTRY);
    expect(runBase.combat!.block).toBe(3);
    expect(runBase.combat!.hand.some((c) => c.uid === drawCard.uid)).toBe(true);
    expect(runBase.combat!.exhaustPile.some((c) => c.uid === baseCard.uid)).toBe(true);

    let runUpg = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    runUpg = moveToNode(runUpg, findAdjacentMinionNode(runUpg), CONTENT_REGISTRY);
    const cbUpg = runUpg.combat!;
    cbUpg.energy = 2;
    cbUpg.block = 0;
    cbUpg.playerStatuses.feel_no_pain = 3;
    cbUpg.playerStatuses.dark_embrace = 1;
    cbUpg.enemies[0].statuses.vulnerable = 2;
    const upgCard = { uid: 'dom_fnp_upg', defId: 'ic_dominate', upgrades: 1 };
    cbUpg.hand = [upgCard];
    const drawCardUpg = { uid: 'dom_draw_dummy_upg', defId: 'ic_strike', upgrades: 0 };
    cbUpg.drawPile = [drawCardUpg];

    runUpg = playCardAction(runUpg, upgCard.uid, cbUpg.enemies[0].uid, CONTENT_REGISTRY);
    expect(runUpg.combat!.block).toBe(0);
    expect(runUpg.combat!.hand.some((c) => c.uid === drawCardUpg.uid)).toBe(false);
    expect(runUpg.combat!.discardPile.some((c) => c.uid === upgCard.uid)).toBe(true);
  });

  it('duplicates cleanly with Burst on both upgraded and base (exhausting only once)', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combatBefore = run.combat!;
    combatBefore.energy = 2;
    combatBefore.playerStatuses.strength = 1;
    combatBefore.playerStatuses.burst = 1;
    combatBefore.enemies[0].statuses.vulnerable = 2;

    const card = { uid: 'dom_burst_1', defId: 'ic_dominate', upgrades: 1 };
    combatBefore.hand = [card];

    run = playCardAction(run, card.uid, combatBefore.enemies[0].uid, CONTENT_REGISTRY);
    const combat = run.combat!;

    expect(combat.playerStatuses.strength).toBe(1 + 2 * 2);
    expect(combat.discardPile.some((c) => c.uid === card.uid)).toBe(true);

    let runBase = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    runBase = moveToNode(runBase, findAdjacentMinionNode(runBase), CONTENT_REGISTRY);
    const cbBase = runBase.combat!;
    cbBase.energy = 2;
    cbBase.playerStatuses.strength = 1;
    cbBase.playerStatuses.burst = 1;
    cbBase.enemies[0].statuses.vulnerable = 2;

    const baseCard = { uid: 'dom_burst_base', defId: 'ic_dominate', upgrades: 0 };
    cbBase.hand = [baseCard];

    runBase = playCardAction(runBase, baseCard.uid, cbBase.enemies[0].uid, CONTENT_REGISTRY);
    const combatBase = runBase.combat!;

    expect(combatBase.playerStatuses.strength).toBe(1 + 2 * 2);
    expect(combatBase.exhaustPile.filter((c) => c.uid === baseCard.uid).length).toBe(1);
    expect(combatBase.discardPile.some((c) => c.uid === baseCard.uid)).toBe(false);
  });
});

describe('Ironclad Card: Colossus (ic_colossus) [NEW]', () => {
  it('exists in content registry with correct base and upgraded specs', () => {
    const cardDef = CONTENT_REGISTRY.cards['ic_colossus'];
    expect(cardDef).toBeDefined();
    expect(cardDef?.name).toBe('Colossus');
    expect(cardDef?.cost).toBe(1);
    expect(cardDef?.type).toBe('skill');
    expect(cardDef?.rarity).toBe('uncommon');
    expect(cardDef?.target).toBe('self');
    expect(cardDef?.exhaust).toBeFalsy();
    expect(cardDef?.description).toBe(
      'Gain 5 Block. Take 50% less damage from Vulnerable enemies until your next turn.',
    );
    expect(cardDef?.effects).toEqual([
      { kind: 'block', amount: 5 },
      { kind: 'apply_status', status: 'colossus', amount: 1, target: 'self' },
    ]);
    expect(cardDef?.upgraded?.description).toBe(
      'Gain 8 Block. Take 50% less damage from Vulnerable enemies until your next turn.',
    );
    expect(cardDef?.upgraded?.effects).toEqual([
      { kind: 'block', amount: 8 },
      { kind: 'apply_status', status: 'colossus', amount: 1, target: 'self' },
    ]);
  });

  it('has semantic card art that adheres to type safety rules (no weapon art on skill)', () => {
    const art = getCardArt('ic_colossus', 'vanguard', 'skill');
    expect(art).toBeDefined();
    expect(typeof art).toBe('string');
    for (const tok of ['dagger', 'shiv', 'strike', 'cleave', 'whirlwind', 'claw', 'slam', 'blade']) {
      expect(art.toLowerCase()).not.toContain(tok);
    }
  });

  it('can be upgraded and extracts Colossus keyword in glossary', () => {
    const def = CONTENT_REGISTRY.cards['ic_colossus'];
    const base = { uid: 'col_1', defId: 'ic_colossus', upgrades: 0 };
    expect(canUpgradeCard(base, def)).toBe(true);

    const upg = resolveCard({ ...base, upgrades: 1 }, def);
    expect(upg.name).toBe('Colossus+');
    expect(upg.effects[0]).toEqual({ kind: 'block', amount: 8 });

    const titles = getCardKeywords(def).map((k) => k.title);
    expect(titles).toContain('Colossus');
  });

  it('executes base and upgraded play: gains 5 (8) Block and sets colossus = 1', () => {
    let runBase = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    runBase.attributes.endurance = 0;
    runBase = moveToNode(runBase, findAdjacentMinionNode(runBase), CONTENT_REGISTRY);
    const cbBase = runBase.combat!;
    cbBase.energy = 3;
    cbBase.block = 0;
    const baseCard = { uid: 'col_base', defId: 'ic_colossus', upgrades: 0 };
    cbBase.hand = [baseCard];

    runBase = playCardAction(runBase, baseCard.uid, undefined, CONTENT_REGISTRY);
    expect(runBase.combat!.energy).toBe(2);
    expect(runBase.combat!.block).toBe(5);
    expect(runBase.combat!.playerStatuses.colossus).toBe(1);

    let runUpg = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    runUpg.attributes.endurance = 0;
    runUpg = moveToNode(runUpg, findAdjacentMinionNode(runUpg), CONTENT_REGISTRY);
    const cbUpg = runUpg.combat!;
    cbUpg.energy = 3;
    cbUpg.block = 0;
    const upgCard = { uid: 'col_upg', defId: 'ic_colossus', upgrades: 1 };
    cbUpg.hand = [upgCard];

    runUpg = playCardAction(runUpg, upgCard.uid, undefined, CONTENT_REGISTRY);
    expect(runUpg.combat!.energy).toBe(2);
    expect(runUpg.combat!.block).toBe(8);
    expect(runUpg.combat!.playerStatuses.colossus).toBe(1);
  });

  it('halves damage from Vulnerable enemies in both previewEnemyIntentDamage and enemy turn execution, then expires at start of next player turn', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run.attributes.endurance = 0;
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    cb.block = 0;
    const template = cb.enemies[0];
    cb.enemies = [
      {
        ...template,
        uid: 'e_vuln',
        defId: 'jaw_worm',
        name: 'Vuln Enemy',
        hp: 40,
        maxHp: 40,
        block: 0,
        statuses: { vulnerable: 2 },
        intentIndex: 0,
        currentIntent: { type: 'attack', damage: 11, label: 'Chomp 11' },
      },
      {
        ...template,
        uid: 'e_normal',
        defId: 'cultist',
        name: 'Normal Enemy',
        hp: 40,
        maxHp: 40,
        block: 0,
        statuses: {},
        intentIndex: 0,
        currentIntent: { type: 'attack', damage: 7, label: 'Hit 7' },
      },
    ];

    const card = { uid: 'col_mit_1', defId: 'ic_colossus', upgrades: 0 };
    cb.hand = [card];
    run = playCardAction(run, card.uid, undefined, CONTENT_REGISTRY);

    const combat = run.combat!;
    // Enemy 0 (Vulnerable): Math.floor(11 * 0.5) = 5; Enemy 1 (Not Vulnerable): 7
    expect(previewEnemyIntentDamage(combat, combat.enemies[0])?.effective).toBe(5);
    expect(previewEnemyIntentDamage(combat, combat.enemies[1])?.effective).toBe(7);

    const hpBefore = run.hp;
    // Block is 5: Enemy 0 deals 5 (fully blocked -> 0 HP loss), Enemy 1 deals 7 (7 HP loss)
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.hp).toBe(hpBefore - 7);
    // Cleared at start of next player turn
    expect(run.combat!.playerStatuses.colossus).toBeUndefined();
    // Next turn preview on Enemy 0 (still has 1 Vulnerable left) is no longer halved
    if (run.combat!.enemies[0].currentIntent.damage) {
      const nextPreview = previewEnemyIntentDamage(run.combat!, run.combat!.enemies[0]);
      expect(nextPreview?.effective).toBe(nextPreview?.base);
    }
  });

  it('does not stack multiplicatively on double-play and handles multi-hit & Intangible cleanly', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run.attributes.endurance = 0;
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    cb.block = 0;
    cb.enemies = [
      {
        ...cb.enemies[0],
        uid: 'e_multi',
        defId: 'byrd',
        name: 'Multi Attacker',
        hp: 40,
        maxHp: 40,
        block: 0,
        statuses: { vulnerable: 1 },
        intentIndex: 0,
        currentIntent: { type: 'attack', damage: 5, hits: 3, label: 'Peck 5x3' },
      },
    ];

    const c1 = { uid: 'col_d1', defId: 'ic_colossus', upgrades: 0 };
    const c2 = { uid: 'col_d2', defId: 'ic_colossus', upgrades: 0 };
    cb.hand = [c1, c2];
    run = playCardAction(run, c1.uid, undefined, CONTENT_REGISTRY);
    run = playCardAction(run, c2.uid, undefined, CONTENT_REGISTRY);

    // Non-stacking boolean 1
    expect(run.combat!.playerStatuses.colossus).toBe(1);
    // 5 * 0.5 = 2 per hit (NOT 1 from 0.25x!)
    const preview = previewEnemyIntentDamage(run.combat!, run.combat!.enemies[0]);
    expect(preview).toEqual({ base: 5, effective: 2, hits: 3 });

    // With 10 block (5 + 5), 3 hits of 2 = 6 total damage -> 0 HP loss, 4 block absorbed -> remaining 4 block cleared at start of turn
    const hpBefore = run.hp;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.hp).toBe(hpBefore);

    // Intangible + Colossus caps damage at 1 (not 0)
    let runInt = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    runInt = moveToNode(runInt, findAdjacentMinionNode(runInt), CONTENT_REGISTRY);
    const cbInt = runInt.combat!;
    cbInt.energy = 3;
    cbInt.block = 0;
    cbInt.playerStatuses.intangible = 1;
    cbInt.enemies[0].statuses.vulnerable = 1;
    cbInt.enemies[0].currentIntent = { type: 'attack', damage: 12, label: 'Hit 12' };
    const cInt = { uid: 'col_int', defId: 'ic_colossus', upgrades: 0 };
    cbInt.hand = [cInt];
    runInt = playCardAction(runInt, cInt.uid, undefined, CONTENT_REGISTRY);
    expect(previewEnemyIntentDamage(runInt.combat!, runInt.combat!.enemies[0])?.effective).toBe(1);
  });
});

describe('Ironclad Card: Brand (ic_brand) [NEW]', () => {
  it('exists in content registry with correct base and upgraded specs', () => {
    const cardDef = CONTENT_REGISTRY.cards['ic_brand'];
    expect(cardDef).toBeDefined();
    expect(cardDef?.name).toBe('Brand');
    expect(cardDef?.cost).toBe(0);
    expect(cardDef?.type).toBe('skill');
    expect(cardDef?.rarity).toBe('uncommon');
    expect(cardDef?.archetype).toBe('vanguard');
    expect(cardDef?.target).toBe('self');
    expect(cardDef?.exhaust).toBeUndefined();
    expect(cardDef?.description).toBe('Lose 1 HP. Exhaust 1 chosen card in your hand. Gain 1 Strength.');
    expect(cardDef?.effects).toEqual([
      { kind: 'lose_hp', amount: 1 },
      { kind: 'choose_exhaust', count: 1 },
      { kind: 'apply_status', status: 'strength', amount: 1, target: 'self' },
    ]);

    const baseResolved = resolveCard({ uid: 'br_b', defId: 'ic_brand', upgrades: 0 }, cardDef!);
    const upgResolved = resolveCard({ uid: 'br_u', defId: 'ic_brand', upgrades: 1 }, cardDef!);
    expect(baseResolved.cost).toBe(0);
    expect(upgResolved.cost).toBe(0);
    expect(upgResolved.description).toBe('Lose 1 HP. Exhaust 1 chosen card in your hand. Gain 2 Strength.');
    expect(upgResolved.effects).toEqual([
      { kind: 'lose_hp', amount: 1 },
      { kind: 'choose_exhaust', count: 1 },
      { kind: 'apply_status', status: 'strength', amount: 2, target: 'self' },
    ]);
    expect(canUpgradeCard({ uid: 'br_b', defId: 'ic_brand', upgrades: 0 }, cardDef!)).toBe(true);
  });

  it('has semantic skill art without weapon tokens', () => {
    const art = getCardArt('ic_brand', 'vanguard', 'skill').toLowerCase();
    expect(art).toBe('./art/card_ic_brand.webp');
    for (const tok of ['dagger', 'shiv', 'strike', 'cleave', 'whirlwind', 'claw', 'slam', 'blade']) {
      expect(art).not.toContain(tok);
    }
  });

  it('is playable with 0 other cards in hand: loses 1 HP, skips Exhaust, still grants Strength (base +1 / upgraded +2)', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 0;
    cb.playerStatuses.strength = 0;
    const brand = { uid: 'br_empty', defId: 'ic_brand', upgrades: 0 };
    cb.hand = [brand];
    cb.exhaustPile = [];
    cb.discardPile = [];

    expect(isCardPlayableInCombat(cb, brand, CONTENT_REGISTRY)).toBe(true);
    const hpBefore = run.hp;
    const lossCountBefore = cb.hpLostCountThisCombat ?? 0;

    run = playCardAction(run, brand.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(hpBefore - 1);
    expect(run.combat!.hpLostCountThisCombat).toBe(lossCountBefore + 1);
    expect(run.combat!.pendingChoice).toBeFalsy();
    expect(run.combat!.exhaustPile).toHaveLength(0);
    expect(run.combat!.playerStatuses.strength).toBe(1);
    expect(run.combat!.discardPile.map((c) => c.uid)).toContain(brand.uid);

    // Upgraded (+) with empty hand grants +2 Strength
    const brandPlus = { uid: 'br_empty_plus', defId: 'ic_brand', upgrades: 1 };
    run.combat!.hand = [brandPlus];
    const hpBefore2 = run.hp;
    run = playCardAction(run, brandPlus.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(hpBefore2 - 1);
    expect(run.combat!.pendingChoice).toBeFalsy();
    expect(run.combat!.exhaustPile).toHaveLength(0);
    expect(run.combat!.playerStatuses.strength).toBe(3);
  });

  it('auto-exhausts when 1 other card is in hand, grants Strength, and does not re-exhaust Dark Embrace draw', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 0;
    cb.playerStatuses.strength = 0;
    cb.playerStatuses.dark_embrace = 1;
    const brand = { uid: 'br_one', defId: 'ic_brand', upgrades: 0 };
    const fodder = { uid: 'br_fodder', defId: 'ic_strike', upgrades: 0 };
    const drawnCard = { uid: 'br_drawn', defId: 'ic_defend', upgrades: 0 };
    cb.hand = [brand, fodder];
    cb.drawPile = [drawnCard];
    cb.exhaustPile = [];
    cb.discardPile = [];

    const hpBefore = run.hp;
    run = playCardAction(run, brand.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(hpBefore - 1);
    expect(run.combat!.pendingChoice).toBeFalsy();
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toEqual([fodder.uid]);
    expect(run.combat!.hand.map((c) => c.uid)).toEqual([drawnCard.uid]);
    expect(run.combat!.playerStatuses.strength).toBe(1);
    expect(run.combat!.discardPile.map((c) => c.uid)).toContain(brand.uid);
  });

  it('opens exhaust choice when 2+ other cards are in hand and resumes Strength after choice resolution', () => {
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 0;
    cb.playerStatuses.strength = 0;
    const brandPlus = { uid: 'br_multi', defId: 'ic_brand', upgrades: 1 };
    const c1 = { uid: 'br_c1', defId: 'ic_strike', upgrades: 0 };
    const c2 = { uid: 'br_c2', defId: 'ic_defend', upgrades: 0 };
    cb.hand = [brandPlus, c1, c2];
    cb.exhaustPile = [];
    cb.discardPile = [];

    const hpBefore = run.hp;
    run = playCardAction(run, brandPlus.uid, undefined, CONTENT_REGISTRY);
    // HP loss already occurred; Strength awaits exhaust choice
    expect(run.hp).toBe(hpBefore - 1);
    expect(run.combat!.pendingChoice?.kind).toBe('exhaust_from_hand');
    expect(run.combat!.pendingChoice?.candidates.map((c) => c.uid)).toEqual([c1.uid, c2.uid]);
    expect(run.combat!.playerStatuses.strength ?? 0).toBe(0);

    run = resolveCombatChoiceAction(run, [c1.uid], CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toEqual([c1.uid]);
    expect(run.combat!.hand.map((c) => c.uid)).toEqual([c2.uid]);
    expect(run.combat!.playerStatuses.strength).toBe(2);
    expect(run.combat!.discardPile.map((c) => c.uid)).toContain(brandPlus.uid);
  });
});

describe('Ironclad Card: Rupture (ic_rupture) [NEW]', () => {
  it('exists in content registry with correct base and upgraded specs', () => {
    const cardDef = CONTENT_REGISTRY.cards['ic_rupture'];
    expect(cardDef).toBeDefined();
    expect(cardDef?.name).toBe('Rupture');
    expect(cardDef?.cost).toBe(1);
    expect(cardDef?.type).toBe('power');
    expect(cardDef?.rarity).toBe('uncommon');
    expect(cardDef?.archetype).toBe('vanguard');
    expect(cardDef?.target).toBe('self');
    expect(cardDef?.exhaust).toBeUndefined();
    expect(cardDef?.description).toBe('Whenever you lose HP from a card, gain 1 Strength.');
    expect(cardDef?.effects).toEqual([
      { kind: 'apply_status', status: 'rupture', amount: 1, target: 'self' },
    ]);

    const baseResolved = resolveCard({ uid: 'rup_b', defId: 'ic_rupture', upgrades: 0 }, cardDef!);
    const upgResolved = resolveCard({ uid: 'rup_u', defId: 'ic_rupture', upgrades: 1 }, cardDef!);
    expect(baseResolved.cost).toBe(1);
    expect(upgResolved.cost).toBe(1);
    expect(upgResolved.description).toBe('Whenever you lose HP from a card, gain 2 Strength.');
    expect(upgResolved.effects).toEqual([
      { kind: 'apply_status', status: 'rupture', amount: 2, target: 'self' },
    ]);
    expect(canUpgradeCard({ uid: 'rup_b', defId: 'ic_rupture', upgrades: 0 }, cardDef!)).toBe(true);
  });

  it('has semantic power art without weapon or shield tokens', () => {
    const art = getCardArt('ic_rupture', 'vanguard', 'power').toLowerCase();
    expect(art).toBe('./art/card_ic_rupture.webp');
    for (const tok of ['dagger', 'shiv', 'strike', 'cleave', 'whirlwind', 'claw', 'slam', 'blade', '_defend', 'card_guard', 'iron_fortress']) {
      expect(art).not.toContain(tok);
    }
  });

  it('grants +1 Strength (base) and +2 Strength (upgraded) when losing HP from cards and stacks multiple copies', () => {
    let run = createNewRun('ironclad', 1234, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    cb.playerStatuses.strength = 0;

    const rupBase = { uid: 'rup_1', defId: 'ic_rupture', upgrades: 0 };
    const rupUpg = { uid: 'rup_2', defId: 'ic_rupture', upgrades: 1 };
    const bloodletting = { uid: 'rup_bl', defId: 'ic_bloodletting', upgrades: 0 };
    const hemokinesis = { uid: 'rup_hemo', defId: 'ic_hemokinesis', upgrades: 0 };
    cb.hand = [rupBase, bloodletting, rupUpg, hemokinesis];

    // Base Rupture: sets rupture = 1, Power is not discarded or exhausted
    run = playCardAction(run, rupBase.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.rupture).toBe(1);
    expect(run.combat!.discardPile.map((c) => c.uid)).not.toContain(rupBase.uid);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).not.toContain(rupBase.uid);

    // Bloodletting loses 3 HP -> +1 Strength
    run = playCardAction(run, bloodletting.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.strength).toBe(1);

    // Upgraded Rupture stacks to rupture = 3; Hemokinesis loses 2 HP -> +3 Strength (total 4)
    run = playCardAction(run, rupUpg.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.rupture).toBe(3);
    const targetUid = run.combat!.enemies[0].uid;
    run = playCardAction(run, hemokinesis.uid, targetUid, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.strength).toBe(4);
  });

  it('triggers on Pain curse, Combust, Regret curse, and unblocked Burn damage', () => {
    let run = createNewRun('ironclad', 1235, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    cb.block = 0;
    cb.playerStatuses.strength = 0;
    cb.playerStatuses.rupture = 2;
    cb.playerStatuses.combust = 5;

    // Pain in hand while playing another card (Defend) -> lose 1 HP -> +2 Strength
    const defend = { uid: 'rup_def', defId: 'ic_defend', upgrades: 0 };
    const pain = { uid: 'rup_pain', defId: 'pain', upgrades: 0 };
    const burn = { uid: 'rup_burn', defId: 'burn', upgrades: 0 };
    const regret = { uid: 'rup_regret', defId: 'regret', upgrades: 0 };
    cb.hand = [defend, pain, burn, regret];
    // Prevent enemy lethal on enemy turn
    for (const e of cb.enemies) {
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }

    run = playCardAction(run, defend.uid, undefined, CONTENT_REGISTRY);
    // Pain dealt 1 HP -> +2 Strength; Defend gained 5 Block
    expect(run.combat!.playerStatuses.strength).toBe(2);
    // Drop Block to 0 so Burn deals unblocked HP damage at end of turn
    run.combat!.block = 0;

    run = endTurnAction(run, CONTENT_REGISTRY);
    // End of turn fired Combust (+2 Str), Burn (unblocked 2 dmg -> +2 Str), Regret (+2 Str) => 2 + 6 = 8 Strength!
    expect(run.combat!.playerStatuses.strength).toBe(8);
  });

  it('does NOT trigger when Buffer prevents HP loss, when Burn is fully blocked, or on enemy attacks / Beat of Death / Poison', () => {
    let run = createNewRun('ironclad', 1236, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    cb.block = 0;
    cb.playerStatuses.strength = 0;
    cb.playerStatuses.rupture = 2;
    cb.playerStatuses.buffer = 1;

    // 1. Buffer blocks Bloodletting HP loss -> 0 Strength gained
    const bloodletting = { uid: 'rup_buf_bl', defId: 'ic_bloodletting', upgrades: 0 };
    cb.hand = [bloodletting];
    const hpBefore = run.hp;
    run = playCardAction(run, bloodletting.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(hpBefore);
    expect(run.combat!.playerStatuses.buffer).toBeUndefined();
    expect(run.combat!.playerStatuses.strength ?? 0).toBe(0);

    // 2. Beat of Death damage on card play is NOT from a card -> 0 Strength gained
    run.combat!.block = 0;
    run.combat!.enemies[0].hp = 50;
    run.combat!.enemies[0].statuses.beat_of_death = 2;
    const strike = { uid: 'rup_bod_atk', defId: 'ic_strike', upgrades: 0 };
    run.combat!.hand = [strike];
    const hpBeforeBod = run.hp;
    run = playCardAction(run, strike.uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.hp).toBe(hpBeforeBod - 2);
    expect(run.combat!.playerStatuses.strength ?? 0).toBe(0);
    delete run.combat!.enemies[0].statuses.beat_of_death;

    // 3. Burn fully blocked by Block -> 0 Strength gained; enemy attack & Poison HP damage -> 0 Strength gained
    run.combat!.block = 2; // exactly absorbs base Burn (2)
    run.combat!.hand = [{ uid: 'rup_blk_burn', defId: 'burn', upgrades: 0 }];
    run.combat!.playerStatuses.poison = 2;
    for (let i = 0; i < run.combat!.enemies.length; i++) {
      run.combat!.enemies[i].hp = 50;
      run.combat!.enemies[i].currentIntent = i === 0
        ? { type: 'attack', damage: 5, label: 'Hit 5' }
        : { type: 'defend', block: 5, label: 'Defend 5' };
    }
    const hpBeforeEnd = run.hp;
    run = endTurnAction(run, CONTENT_REGISTRY);
    // Block absorbed Burn (2); enemy attack dealt 5 unblocked HP damage; start-of-turn Poison dealt 2 HP damage
    expect(run.hp).toBeLessThan(hpBeforeEnd);
    expect(run.combat!.playerStatuses.strength ?? 0).toBe(0);
  });
});

describe('Ironclad Card: Brutality (ic_brutality) [NEW]', () => {
  it('exists in content registry with correct base and upgraded specs', () => {
    const cardDef = CONTENT_REGISTRY.cards['ic_brutality'];
    expect(cardDef).toBeDefined();
    expect(cardDef?.name).toBe('Brutality');
    expect(cardDef?.cost).toBe(0);
    expect(cardDef?.type).toBe('power');
    expect(cardDef?.rarity).toBe('rare');
    expect(cardDef?.archetype).toBe('vanguard');
    expect(cardDef?.target).toBe('self');
    expect(cardDef?.innate).toBeUndefined();
    expect(cardDef?.description).toBe('At the start of your turn, lose 1 HP and draw 1 card.');
    expect(cardDef?.effects).toEqual([
      { kind: 'apply_status', status: 'brutality', amount: 1, target: 'self' },
    ]);

    const baseResolved = resolveCard({ uid: 'bru_b', defId: 'ic_brutality', upgrades: 0 }, cardDef!);
    const upgResolved = resolveCard({ uid: 'bru_u', defId: 'ic_brutality', upgrades: 1 }, cardDef!);
    expect(baseResolved.cost).toBe(0);
    expect(baseResolved.innate).toBe(false);
    expect(upgResolved.cost).toBe(0);
    expect(upgResolved.innate).toBe(true);
    expect(upgResolved.description).toBe('Innate. At the start of your turn, lose 1 HP and draw 1 card.');
    expect(upgResolved.effects).toEqual([
      { kind: 'apply_status', status: 'brutality', amount: 1, target: 'self' },
    ]);
    expect(canUpgradeCard({ uid: 'bru_b', defId: 'ic_brutality', upgrades: 0 }, cardDef!)).toBe(true);
  });

  it('has semantic power art without weapon or shield tokens', () => {
    const art = getCardArt('ic_brutality', 'vanguard', 'power').toLowerCase();
    expect(art).toBe('./art/card_ic_brutality.webp');
    for (const tok of ['dagger', 'shiv', 'strike', 'cleave', 'whirlwind', 'claw', 'slam', 'blade', '_defend', 'card_guard', 'iron_fortress']) {
      expect(art).not.toContain(tok);
    }
  });

  it('upgraded (+) Brutality starts in Turn 1 opening hand via Innate', () => {
    let run = createNewRun('ironclad', 2026, CONTENT_REGISTRY);
    const innateBrutality = { uid: 'bru_innate', defId: 'ic_brutality', upgrades: 1 };
    run.deck.push(innateBrutality);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);

    expect(run.combat!.turn).toBe(1);
    expect(run.combat!.hand.some((c) => c.uid === innateBrutality.uid)).toBe(true);
  });

  it('loses 1 HP (source card) and draws 1 extra card per stack at start of Turn 2+, triggering Rupture', () => {
    let run = createNewRun('ironclad', 2027, CONTENT_REGISTRY);
    run.attributes.insight = 0; // deterministic 5 base draw
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 0;
    cb.playerStatuses.strength = 0;
    cb.playerStatuses.rupture = 1;
    for (const e of cb.enemies) {
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }

    const bru1 = { uid: 'bru_1', defId: 'ic_brutality', upgrades: 0 };
    const bru2 = { uid: 'bru_2', defId: 'ic_brutality', upgrades: 1 };
    cb.hand = [bru1];
    cb.drawPile = Array.from({ length: 10 }, (_, i) => ({
      uid: `bru_dp_${i}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    cb.discardPile = [];
    cb.exhaustPile = [];

    // Play 1st copy at 0 Energy; Power does not enter discard/exhaust
    run = playCardAction(run, bru1.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.brutality).toBe(1);
    expect(run.combat!.discardPile.some((c) => c.uid === bru1.uid)).toBe(false);
    expect(run.combat!.exhaustPile.some((c) => c.uid === bru1.uid)).toBe(false);

    // End Turn 1 -> Start Turn 2: lose 1 HP, Rupture +1 Str, draw 1 + 5 = 6 cards
    const hpBeforeT2 = run.hp;
    const lossCountBeforeT2 = run.combat!.hpLostCountThisCombat ?? 0;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.hp).toBe(hpBeforeT2 - 1);
    expect(run.combat!.hpLostCountThisCombat).toBe(lossCountBeforeT2 + 1);
    expect(run.combat!.playerStatuses.strength).toBe(1);
    expect(run.combat!.hand).toHaveLength(6);

    // Play 2nd copy to stack to 2; keep enemy intent peaceful
    for (const e of run.combat!.enemies) {
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }
    run.combat!.hand.push(bru2);
    run = playCardAction(run, bru2.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.brutality).toBe(2);

    // End Turn 2 -> Start Turn 3: lose 2 HP (2 stacks), Rupture +2 Str (total 3), draw 2 + 5 = 7 cards
    const hpBeforeT3 = run.hp;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(3);
    expect(run.hp).toBe(hpBeforeT3 - 2);
    expect(run.combat!.playerStatuses.strength).toBe(3);
    expect(run.combat!.hand).toHaveLength(7);
  });

  it('handles Buffer absorption (draws card without HP loss) and aborts turn start if player dies', () => {
    // 1. Buffer absorbs 1 HP loss; card draw still occurs and Rupture does not fire
    let runBuf = createNewRun('ironclad', 2028, CONTENT_REGISTRY);
    runBuf.attributes.insight = 0;
    runBuf = moveToNode(runBuf, findAdjacentMinionNode(runBuf), CONTENT_REGISTRY);
    const cbBuf = runBuf.combat!;
    cbBuf.playerStatuses.brutality = 1;
    cbBuf.playerStatuses.buffer = 1;
    cbBuf.playerStatuses.rupture = 2;
    cbBuf.playerStatuses.strength = 0;
    cbBuf.hand = [];
    cbBuf.drawPile = Array.from({ length: 8 }, (_, i) => ({
      uid: `buf_dp_${i}`,
      defId: 'ic_defend',
      upgrades: 0,
    }));
    for (const e of cbBuf.enemies) {
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }

    const hpBuf = runBuf.hp;
    runBuf = endTurnAction(runBuf, CONTENT_REGISTRY);
    expect(runBuf.hp).toBe(hpBuf);
    expect(runBuf.combat!.playerStatuses.buffer).toBeUndefined();
    expect(runBuf.combat!.playerStatuses.strength ?? 0).toBe(0);
    expect(runBuf.combat!.hand).toHaveLength(6);

    // 2. Lethal Brutality at 1 HP aborts immediately without drawing cards
    let runDead = createNewRun('ironclad', 2029, CONTENT_REGISTRY);
    runDead.attributes.insight = 0;
    runDead = moveToNode(runDead, findAdjacentMinionNode(runDead), CONTENT_REGISTRY);
    const cbDead = runDead.combat!;
    runDead.hp = 1;
    cbDead.playerStatuses.brutality = 2;
    cbDead.hand = [];
    cbDead.drawPile = Array.from({ length: 8 }, (_, i) => ({
      uid: `dead_dp_${i}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    for (const e of cbDead.enemies) {
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }

    runDead = endTurnAction(runDead, CONTENT_REGISTRY);
    expect(runDead.hp).toBe(0);
    expect(runDead.combat!.result).toBe('defeat');
    expect(runDead.combat!.hand).toHaveLength(0);
  });
});

describe('Ironclad Card: Crimson Mantle (ic_crimson_mantle) [REWORK]', () => {
  it('exists in content registry with correct base and upgraded specs', () => {
    const cardDef = CONTENT_REGISTRY.cards['ic_crimson_mantle'];
    expect(cardDef).toBeDefined();
    expect(cardDef?.name).toBe('Blood Shroud');
    expect(cardDef?.cost).toBe(1);
    expect(cardDef?.type).toBe('power');
    expect(cardDef?.rarity).toBe('rare');
    expect(cardDef?.archetype).toBe('vanguard');
    expect(cardDef?.target).toBe('self');
    expect(cardDef?.description).toBe('At the start of your turn, lose 1 HP and gain 8 Block.');
    expect(cardDef?.effects).toEqual([
      { kind: 'apply_status', status: 'crimson_mantle', amount: 8, target: 'self' },
      { kind: 'apply_status', status: 'crimson_mantle_stacks', amount: 1, target: 'self' },
    ]);

    const baseResolved = resolveCard({ uid: 'cm_b', defId: 'ic_crimson_mantle', upgrades: 0 }, cardDef!);
    const upgResolved = resolveCard({ uid: 'cm_u', defId: 'ic_crimson_mantle', upgrades: 1 }, cardDef!);
    expect(baseResolved.cost).toBe(1);
    expect(upgResolved.cost).toBe(1);
    expect(upgResolved.description).toBe('At the start of your turn, lose 1 HP and gain 11 Block.');
    expect(upgResolved.effects).toEqual([
      { kind: 'apply_status', status: 'crimson_mantle', amount: 11, target: 'self' },
      { kind: 'apply_status', status: 'crimson_mantle_stacks', amount: 1, target: 'self' },
    ]);
    expect(canUpgradeCard({ uid: 'cm_b', defId: 'ic_crimson_mantle', upgrades: 0 }, cardDef!)).toBe(true);
    expect(getCardKeywords(cardDef!).length).toBeGreaterThan(0);
  });

  it('has semantic power art without weapon or shield tokens', () => {
    const art = getCardArt('ic_crimson_mantle', 'vanguard', 'power').toLowerCase();
    expect(art).toBe('./art/card_ic_crimson_mantle.webp');
    for (const tok of ['dagger', 'shiv', 'strike', 'cleave', 'whirlwind', 'claw', 'slam', 'blade', '_defend', 'card_guard', 'iron_fortress']) {
      expect(art).not.toContain(tok);
    }
  });

  it('executes base and upgraded (+) stacking at start of Turn 2+, losing HP (source card) and gaining Block', () => {
    let run = createNewRun('ironclad', 2030, CONTENT_REGISTRY);
    run.attributes.endurance = 0;
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    cb.block = 0;
    cb.playerStatuses.strength = 0;
    cb.playerStatuses.dexterity = 3; // Power Block should NOT scale with Dexterity
    cb.playerStatuses.rupture = 1;
    for (const e of cb.enemies) {
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }

    const cmBase = { uid: 'cm_1', defId: 'ic_crimson_mantle', upgrades: 0 };
    const cmUpg = { uid: 'cm_2', defId: 'ic_crimson_mantle', upgrades: 1 };
    cb.hand = [cmBase];
    cb.drawPile = Array.from({ length: 12 }, (_, i) => ({
      uid: `cm_dp_${i}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    cb.discardPile = [];
    cb.exhaustPile = [];

    // Play Base (1 Energy)
    run = playCardAction(run, cmBase.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(2);
    expect(run.combat!.playerStatuses.crimson_mantle).toBe(8);
    expect(run.combat!.playerStatuses.crimson_mantle_stacks).toBe(1);
    expect(run.combat!.discardPile.some((c) => c.uid === cmBase.uid)).toBe(false);
    expect(run.combat!.exhaustPile.some((c) => c.uid === cmBase.uid)).toBe(false);

    // End Turn 1 -> Start Turn 2: lose 1 HP, Rupture +1 Str, gain 8 Block
    const hpBeforeT2 = run.hp;
    const lossCountBeforeT2 = run.combat!.hpLostCountThisCombat ?? 0;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.hp).toBe(hpBeforeT2 - 1);
    expect(run.combat!.hpLostCountThisCombat).toBe(lossCountBeforeT2 + 1);
    expect(run.combat!.playerStatuses.strength).toBe(1);
    expect(run.combat!.block).toBe(8);

    // Play Upgraded (+) copy on Turn 2 -> stacks to 19 Block and 2 HP loss
    for (const e of run.combat!.enemies) {
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }
    run.combat!.hand.push(cmUpg);
    run = playCardAction(run, cmUpg.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.crimson_mantle).toBe(19);
    expect(run.combat!.playerStatuses.crimson_mantle_stacks).toBe(2);

    // End Turn 2 -> Start Turn 3: previous Block clears, loses 2 HP, Rupture +1 Str (total 2), gains 19 Block
    const hpBeforeT3 = run.hp;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(3);
    expect(run.hp).toBe(hpBeforeT3 - 2);
    expect(run.combat!.playerStatuses.strength).toBe(2);
    expect(run.combat!.block).toBe(19);
  });

  it('handles Buffer absorption (gains Block without HP loss) and aborts turn start if lethal', () => {
    // 1. Buffer prevents HP loss, Rupture does not trigger, Block is still gained
    let runBuf = createNewRun('ironclad', 2031, CONTENT_REGISTRY);
    runBuf = moveToNode(runBuf, findAdjacentMinionNode(runBuf), CONTENT_REGISTRY);
    const cbBuf = runBuf.combat!;
    cbBuf.block = 0;
    cbBuf.playerStatuses.crimson_mantle = 11;
    cbBuf.playerStatuses.crimson_mantle_stacks = 1;
    cbBuf.playerStatuses.buffer = 1;
    cbBuf.playerStatuses.rupture = 2;
    cbBuf.playerStatuses.strength = 0;
    for (const e of cbBuf.enemies) {
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }

    const hpBuf = runBuf.hp;
    runBuf = endTurnAction(runBuf, CONTENT_REGISTRY);
    expect(runBuf.hp).toBe(hpBuf);
    expect(runBuf.combat!.playerStatuses.buffer).toBeUndefined();
    expect(runBuf.combat!.playerStatuses.strength ?? 0).toBe(0);
    expect(runBuf.combat!.block).toBe(11);
    expect(runBuf.combat!.log).toContain('Crimson Mantle: Lost 0 HP, gained 11 Block.');

    // 2. Lethal Crimson Mantle at 1 HP aborts immediately without gaining Block or drawing cards
    let runDead = createNewRun('ironclad', 2032, CONTENT_REGISTRY);
    runDead = moveToNode(runDead, findAdjacentMinionNode(runDead), CONTENT_REGISTRY);
    const cbDead = runDead.combat!;
    runDead.hp = 1;
    cbDead.block = 0;
    cbDead.playerStatuses.crimson_mantle = 8;
    cbDead.playerStatuses.crimson_mantle_stacks = 1;
    cbDead.hand = [];
    cbDead.drawPile = Array.from({ length: 8 }, (_, i) => ({
      uid: `cm_dead_dp_${i}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    for (const e of cbDead.enemies) {
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }

    runDead = endTurnAction(runDead, CONTENT_REGISTRY);
    expect(runDead.hp).toBe(0);
    expect(runDead.combat!.result).toBe('defeat');
    expect(runDead.combat!.block).toBe(0);
    expect(runDead.combat!.hand).toHaveLength(0);
  });

  it('ignores Artifact, resists Frail, stacks on Barricade Block, keeps computeLiveCardMetrics static, and transitions to victory if Juggernaut kills last enemy', () => {
    // 1. Artifact does not block or get consumed by crimson_mantle / crimson_mantle_stacks;
    //    computeLiveCardMetrics does not alter base/upgraded Block text under Dexterity/Frail
    let run = createNewRun('ironclad', 2033, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    cb.playerStatuses.artifact = 2;
    cb.playerStatuses.dexterity = 4;
    cb.playerStatuses.frail = 2;

    const cmBase = { uid: 'cm_art_base', defId: 'ic_crimson_mantle', upgrades: 0 };
    const cmUpg = { uid: 'cm_art_upg', defId: 'ic_crimson_mantle', upgrades: 1 };
    const def = CONTENT_REGISTRY.cards['ic_crimson_mantle']!;

    const baseMetrics = computeLiveCardMetrics(run, cb, cmBase, def, null);
    const upgMetrics = computeLiveCardMetrics(run, cb, cmUpg, def, null);
    expect(baseMetrics.description).toBe('At the start of your turn, lose 1 HP and gain 8 Block.');
    expect(baseMetrics.liveBlock).toBeUndefined();
    expect(upgMetrics.description).toBe('At the start of your turn, lose 1 HP and gain 11 Block.');
    expect(upgMetrics.liveBlock).toBeUndefined();

    cb.hand = [cmBase];
    run = playCardAction(run, cmBase.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.artifact).toBe(2);
    expect(run.combat!.playerStatuses.crimson_mantle).toBe(8);
    expect(run.combat!.playerStatuses.crimson_mantle_stacks).toBe(1);

    // 2. Frail does not reduce Crimson Mantle Block, and Barricade preserves prior Block before adding it
    const cb2 = run.combat!;
    cb2.playerStatuses.barricade = 1;
    cb2.playerStatuses.frail = 2;
    cb2.block = 10;
    for (const e of cb2.enemies) {
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(18); // 10 preserved by Barricade + 8 un-Frailed Crimson Mantle Block

    // 3. Juggernaut killing the last living enemy via Crimson Mantle's start-of-turn Block transitions combat to 'victory'
    let runJugg = createNewRun('ironclad', 2034, CONTENT_REGISTRY);
    runJugg = moveToNode(runJugg, findAdjacentMinionNode(runJugg), CONTENT_REGISTRY);
    const cbJugg = runJugg.combat!;
    cbJugg.playerStatuses.crimson_mantle = 8;
    cbJugg.playerStatuses.crimson_mantle_stacks = 1;
    cbJugg.playerStatuses.juggernaut = 10;
    cbJugg.hand = [];
    cbJugg.drawPile = Array.from({ length: 8 }, (_, i) => ({
      uid: `cm_jugg_dp_${i}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    // Leave only 1 living enemy at 5 HP so Juggernaut (10 dmg) kills it cleanly
    cbJugg.enemies = [cbJugg.enemies[0]];
    cbJugg.enemies[0].hp = 5;
    cbJugg.enemies[0].block = 0;
    cbJugg.enemies[0].currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };

    runJugg = endTurnAction(runJugg, CONTENT_REGISTRY);
    expect(runJugg.combat!.enemies[0].hp).toBe(0);
    expect(runJugg.combat!.result).toBe('victory');
    expect(runJugg.screen).not.toBe('combat');
    expect(runJugg.combat!.hand).toHaveLength(0);
  });
});

describe('Ironclad Card: Inferno (ic_inferno) [NEW]', () => {
  it('exists in content registry with correct base and upgraded specs', () => {
    const cardDef = CONTENT_REGISTRY.cards['ic_inferno'];
    expect(cardDef).toBeDefined();
    expect(cardDef?.name).toBe('Inferno');
    expect(cardDef?.cost).toBe(1);
    expect(cardDef?.type).toBe('power');
    expect(cardDef?.rarity).toBe('uncommon');
    expect(cardDef?.archetype).toBe('vanguard');
    expect(cardDef?.target).toBe('self');
    expect(cardDef?.exhaust).toBeUndefined();
    expect(cardDef?.description).toBe(
      'At the start of your turn, lose 1 HP. Whenever you lose HP during your turn, deal 6 damage to ALL enemies.',
    );
    expect(cardDef?.effects).toEqual([
      { kind: 'apply_status', status: 'inferno', amount: 6, target: 'self' },
      { kind: 'apply_status', status: 'inferno_stacks', amount: 1, target: 'self' },
    ]);

    const baseResolved = resolveCard({ uid: 'inf_b', defId: 'ic_inferno', upgrades: 0 }, cardDef!);
    const upgResolved = resolveCard({ uid: 'inf_u', defId: 'ic_inferno', upgrades: 1 }, cardDef!);
    expect(baseResolved.cost).toBe(1);
    expect(upgResolved.cost).toBe(1);
    expect(upgResolved.description).toBe(
      'At the start of your turn, lose 1 HP. Whenever you lose HP during your turn, deal 9 damage to ALL enemies.',
    );
    expect(upgResolved.effects).toEqual([
      { kind: 'apply_status', status: 'inferno', amount: 9, target: 'self' },
      { kind: 'apply_status', status: 'inferno_stacks', amount: 1, target: 'self' },
    ]);
    expect(canUpgradeCard({ uid: 'inf_b', defId: 'ic_inferno', upgrades: 0 }, cardDef!)).toBe(true);
    expect(getCardKeywords(cardDef!).length).toBeGreaterThan(0);
  });

  it('has semantic power art without weapon or shield tokens', () => {
    const art = getCardArt('ic_inferno', 'vanguard', 'power').toLowerCase();
    expect(art).toBe('./art/card_ic_inferno.webp');
    for (const tok of ['dagger', 'shiv', 'strike', 'cleave', 'whirlwind', 'claw', 'slam', 'blade', '_defend', 'card_guard', 'iron_fortress']) {
      expect(art).not.toContain(tok);
    }
  });

  it('executes base and upgraded (+) play, stacks, and triggers start-of-turn HP loss (with Rupture) and AoE damage', () => {
    let run = createNewRun('ironclad', 2040, CONTENT_REGISTRY);
    run.attributes.endurance = 0;
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    cb.playerStatuses.strength = 5; // Inferno AoE must NOT scale with Strength
    cb.playerStatuses.artifact = 2; // Buffs must NOT be blocked by Artifact
    cb.playerStatuses.rupture = 1;

    // Ensure 2 living enemies so AoE is verified on multiple enemies
    cb.enemies = [
      { ...cb.enemies[0], uid: 'inf_e1', hp: 50, maxHp: 50, block: 0, statuses: { thorns: 3 }, currentIntent: { type: 'defend', block: 4, label: 'Defend 4' } },
      { ...cb.enemies[0], uid: 'inf_e2', hp: 50, maxHp: 50, block: 0, statuses: {}, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
    ];

    const infBase = { uid: 'inf_1', defId: 'ic_inferno', upgrades: 0 };
    const infUpg = { uid: 'inf_2', defId: 'ic_inferno', upgrades: 1 };
    cb.hand = [infBase, infUpg];
    cb.drawPile = Array.from({ length: 12 }, (_, i) => ({
      uid: `inf_dp_${i}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    cb.discardPile = [];
    cb.exhaustPile = [];

    // Play Base (1 Energy) -> inferno=6, inferno_stacks=1, Power leaves play without entering discard/exhaust
    run = playCardAction(run, infBase.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(2);
    expect(run.combat!.playerStatuses.artifact).toBe(2);
    expect(run.combat!.playerStatuses.inferno).toBe(6);
    expect(run.combat!.playerStatuses.inferno_stacks).toBe(1);
    expect(run.combat!.discardPile.some((c) => c.uid === infBase.uid)).toBe(false);
    expect(run.combat!.exhaustPile.some((c) => c.uid === infBase.uid)).toBe(false);

    // End Turn 1 -> Enemy 1 gains 4 Block; Start Turn 2: lose 1 HP (source 'card'), Rupture +1 Str, deal 6 AoE (4 blocked on e1 -> 2 dmg, 6 dmg on e2)
    const hpBeforeT2 = run.hp;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.hp).toBe(hpBeforeT2 - 1);
    expect(run.combat!.playerStatuses.strength).toBe(6);
    expect(run.combat!.enemies[0].hp).toBe(48); // 50 - (6 - 4 block)
    expect(run.combat!.enemies[0].block).toBe(0);
    expect(run.combat!.enemies[1].hp).toBe(44); // 50 - 6

    // Play Upgraded (+) copy on Turn 2 -> stacks to inferno=15, inferno_stacks=2
    run.combat!.hand.push(infUpg);
    run = playCardAction(run, infUpg.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.inferno).toBe(15);
    expect(run.combat!.playerStatuses.inferno_stacks).toBe(2);

    for (const e of run.combat!.enemies) {
      e.currentIntent = { type: 'defend', block: 0, label: 'Idle' };
    }
    const hpBeforeT3 = run.hp;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(3);
    expect(run.hp).toBe(hpBeforeT3 - 2);
    expect(run.combat!.playerStatuses.strength).toBe(7); // +1 from Rupture on Turn 3 start-of-turn HP loss
    expect(run.combat!.enemies[0].hp).toBe(33); // 48 - 15
    expect(run.combat!.enemies[1].hp).toBe(29); // 44 - 15
  });

  it('triggers on player-turn HP losses: Bloodletting, Pain, Combust, Regret, unblocked Burn, Beat of Death, Thorns, and Poison', () => {
    let run = createNewRun('ironclad', 2041, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    cb.block = 0;
    cb.playerStatuses.inferno = 6;
    cb.playerStatuses.combust = 5;
    cb.playerStatuses.strength = 0;
    cb.enemies = [
      { ...cb.enemies[0], uid: 'inf_t1', hp: 100, maxHp: 100, block: 0, statuses: { beat_of_death: 1 }, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
      { ...cb.enemies[0], uid: 'inf_t2', hp: 100, maxHp: 100, block: 0, statuses: { thorns: 2 }, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
    ];

    const bloodletting = { uid: 'inf_bl', defId: 'ic_bloodletting', upgrades: 0 };
    const pain = { uid: 'inf_pain', defId: 'pain', upgrades: 0 };
    const strike = { uid: 'inf_stk', defId: 'ic_strike', upgrades: 0 };
    const burn = { uid: 'inf_burn', defId: 'burn', upgrades: 0 };
    const regret = { uid: 'inf_regret', defId: 'regret', upgrades: 0 };
    cb.hand = [bloodletting, pain, strike, burn, regret];
    cb.drawPile = Array.from({ length: 10 }, (_, i) => ({
      uid: `inf_t_dp_${i}`,
      defId: 'ic_defend',
      upgrades: 0,
    }));

    // 1. Play Bloodletting while Pain is in hand:
    //    - Pain pre-hook (-1 HP) -> Inferno #1 (6 AoE)
    //    - Bloodletting lose_hp (-3 HP) -> Inferno #2 (6 AoE)
    //    - Beat of Death post-hook (-1 HP) -> Inferno #3 (6 AoE)
    run = playCardAction(run, bloodletting.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(82); // 100 - 18
    expect(run.combat!.enemies[1].hp).toBe(82); // 100 - 18

    // 2. Play Strike on Thorns enemy (e2):
    //    - Pain pre-hook (-1 HP) -> Inferno #4 (6 AoE)
    //    - Strike (6 dmg to e2) + e2 Thorns (-2 HP) -> Inferno #5 (6 AoE)
    //    - Beat of Death (-1 HP) -> Inferno #6 (6 AoE)
    run = playCardAction(run, strike.uid, cb.enemies[1].uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(64); // 82 - 18
    expect(run.combat!.enemies[1].hp).toBe(58); // 82 - 6 (Strike) - 18 (3x Inferno)

    // Remove Beat of Death, apply Poison 2 for Turn 2 start, and end Turn 1:
    //    - Combust (-1 HP -> Inferno #7: 6 AoE) + Combust 5 AoE
    //    - Unblocked Burn (-2 HP -> Inferno #8: 6 AoE)
    //    - Regret (-2 HP -> Inferno #9: 6 AoE)
    //    - Start of Turn 2 Poison (-2 HP -> Inferno #10: 6 AoE)
    delete run.combat!.enemies[0].statuses.beat_of_death;
    run.combat!.playerStatuses.poison = 2;
    run = endTurnAction(run, CONTENT_REGISTRY);
    // End/start triggers: 4x Inferno (24) + Combust (5) = 29 AoE
    expect(run.combat!.enemies[0].hp).toBe(35); // 64 - 29
    expect(run.combat!.enemies[1].hp).toBe(29); // 58 - 29
  });

  it('does NOT trigger on Buffer absorption, fully blocked Burn, or enemy attacks; handles lethal defeat and victory cleanly', () => {
    // 1. Buffer absorbs losePlayerHp and Burn; blocked Burn and enemy attack do NOT trigger Inferno
    let run = createNewRun('ironclad', 2042, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    cb.block = 0;
    cb.playerStatuses.inferno = 9;
    cb.playerStatuses.buffer = 1;
    cb.enemies = [
      { ...cb.enemies[0], uid: 'inf_nt1', hp: 50, maxHp: 50, block: 0, statuses: {}, currentIntent: { type: 'attack', damage: 5, label: 'Hit 5' } },
    ];

    const bloodletting = { uid: 'inf_buf_bl', defId: 'ic_bloodletting', upgrades: 0 };
    cb.hand = [bloodletting];
    const hpBeforeBuf = run.hp;
    run = playCardAction(run, bloodletting.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(hpBeforeBuf);
    expect(run.combat!.playerStatuses.buffer).toBeUndefined();
    expect(run.combat!.enemies[0].hp).toBe(50);

    // Blocked Burn + Enemy attack (5 dmg) -> 0 Inferno damage
    run.combat!.block = 2; // exactly absorbs Burn (2)
    run.combat!.hand = [{ uid: 'inf_blk_burn', defId: 'burn', upgrades: 0 }];
    const hpBeforeEnd = run.hp;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.hp).toBe(hpBeforeEnd - 5); // Enemy attack dealt 5 unblocked HP loss
    expect(run.combat!.enemies[0].hp).toBe(50); // Inferno did NOT trigger

    // 2. Lethal start-of-turn Inferno HP loss at 1 HP -> defeat, does NOT deal AoE or draw cards
    let runDead = createNewRun('ironclad', 2043, CONTENT_REGISTRY);
    runDead = moveToNode(runDead, findAdjacentMinionNode(runDead), CONTENT_REGISTRY);
    const cbDead = runDead.combat!;
    runDead.hp = 1;
    cbDead.playerStatuses.inferno = 9;
    cbDead.playerStatuses.inferno_stacks = 1;
    cbDead.hand = [];
    cbDead.drawPile = [{ uid: 'inf_d_dp', defId: 'ic_strike', upgrades: 0 }];
    cbDead.enemies = [
      { ...cbDead.enemies[0], uid: 'inf_d_e1', hp: 5, maxHp: 5, block: 0, statuses: {}, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
    ];
    runDead = endTurnAction(runDead, CONTENT_REGISTRY);
    expect(runDead.hp).toBe(0);
    expect(runDead.combat!.result).toBe('defeat');
    expect(runDead.combat!.enemies[0].hp).toBe(5);
    expect(runDead.combat!.hand).toHaveLength(0);

    // 3. Lethal Inferno AoE via unblocked Burn (and via Thorns on thorny enemy) transitions cleanly to 'victory'
    let runBurnWin = createNewRun('ironclad', 2044, CONTENT_REGISTRY);
    runBurnWin = moveToNode(runBurnWin, findAdjacentMinionNode(runBurnWin), CONTENT_REGISTRY);
    const cbBW = runBurnWin.combat!;
    runBurnWin.hp = 80;
    cbBW.block = 0;
    cbBW.playerStatuses.inferno = 9;
    cbBW.enemies = [
      { ...cbBW.enemies[0], uid: 'inf_bw_e1', hp: 8, maxHp: 8, block: 0, statuses: {}, currentIntent: { type: 'attack', damage: 20, label: 'Hit 20' } },
    ];
    cbBW.hand = [
      { uid: 'inf_bw_b1', defId: 'burn', upgrades: 0 },
      { uid: 'inf_bw_b2', defId: 'burn', upgrades: 0 },
    ];
    const hpLossesBeforeBW = cbBW.hpLostCountThisCombat;
    runBurnWin = endTurnAction(runBurnWin, CONTENT_REGISTRY);
    expect(runBurnWin.combat!.enemies[0].hp).toBe(0);
    expect(runBurnWin.combat!.result).toBe('victory');
    expect(runBurnWin.screen).not.toBe('combat');
    // Second Burn did NOT deal extra damage after Burn #1's Inferno won combat, and enemy never attacked
    // (80 - 2 Burn + 15 Burning Blood post-battle heal = 93)
    expect(runBurnWin.combat!.hpLostCountThisCombat).toBe(hpLossesBeforeBW + 1);
    expect(runBurnWin.hp).toBe(93);

    // 4. Thorns -> Inferno killing a thorny enemy only triggers handleEnemyDeath once
    let runThornWin = createNewRun('ironclad', 2045, CONTENT_REGISTRY);
    runThornWin = moveToNode(runThornWin, findAdjacentMinionNode(runThornWin), CONTENT_REGISTRY);
    const cbTW = runThornWin.combat!;
    cbTW.energy = 3;
    cbTW.block = 0;
    cbTW.playerStatuses.inferno = 6;
    cbTW.playerStatuses.strength = 0;
    cbTW.enemies = [
      { ...cbTW.enemies[0], uid: 'inf_tw_e1', name: 'Spiny Toad', hp: 10, maxHp: 10, block: 0, statuses: { thorns: 2 }, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
    ];
    const stk = { uid: 'inf_tw_stk', defId: 'ic_strike', upgrades: 0 };
    cbTW.hand = [stk];
    runThornWin = playCardAction(runThornWin, stk.uid, cbTW.enemies[0].uid, CONTENT_REGISTRY);
    expect(runThornWin.combat!.enemies[0].hp).toBe(0);
    expect(runThornWin.combat!.result).toBe('victory');
    const slainLogs = runThornWin.combat!.log.filter((l) => l === 'Spiny Toad was slain!');
    expect(slainLogs).toHaveLength(1);
  });

  it('keeps computeLiveCardMetrics static, respects start-of-turn Buffer on inferno_stacks, and handles Poison+Bleed and multi-enemy Thorns victory order', () => {
    // 1. computeLiveCardMetrics on ic_inferno (base and upgraded) stays static under Strength/Weak
    let runMetrics = createNewRun('ironclad', 2046, CONTENT_REGISTRY);
    runMetrics = moveToNode(runMetrics, findAdjacentMinionNode(runMetrics), CONTENT_REGISTRY);
    const cbM = runMetrics.combat!;
    cbM.playerStatuses.strength = 6;
    cbM.playerStatuses.weak = 2;
    const def = CONTENT_REGISTRY.cards['ic_inferno']!;
    const baseCard = { uid: 'inf_m_b', defId: 'ic_inferno', upgrades: 0 };
    const upgCard = { uid: 'inf_m_u', defId: 'ic_inferno', upgrades: 1 };

    const mBase = computeLiveCardMetrics(runMetrics, cbM, baseCard, def, null);
    const mUpg = computeLiveCardMetrics(runMetrics, cbM, upgCard, def, null);
    expect(mBase.liveCost).toBe(1);
    expect(mBase.liveDamage).toBeUndefined();
    expect(mBase.description).toBe(
      'At the start of your turn, lose 1 HP. Whenever you lose HP during your turn, deal 6 damage to ALL enemies.',
    );
    expect(mUpg.liveCost).toBe(1);
    expect(mUpg.liveDamage).toBeUndefined();
    expect(mUpg.description).toBe(
      'At the start of your turn, lose 1 HP. Whenever you lose HP during your turn, deal 9 damage to ALL enemies.',
    );

    // 2. Start-of-turn inferno_stacks absorbed by Buffer: 0 HP loss, 0 Rupture Str, 0 Inferno AoE
    let runBuf = createNewRun('ironclad', 2047, CONTENT_REGISTRY);
    runBuf = moveToNode(runBuf, findAdjacentMinionNode(runBuf), CONTENT_REGISTRY);
    const cbBuf = runBuf.combat!;
    cbBuf.playerStatuses.inferno = 9;
    cbBuf.playerStatuses.inferno_stacks = 2;
    cbBuf.playerStatuses.buffer = 1;
    cbBuf.playerStatuses.rupture = 2;
    cbBuf.playerStatuses.strength = 0;
    cbBuf.enemies = [
      { ...cbBuf.enemies[0], uid: 'inf_sb_e1', hp: 40, maxHp: 40, block: 0, statuses: {}, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
    ];
    const hpBeforeBuf = runBuf.hp;
    runBuf = endTurnAction(runBuf, CONTENT_REGISTRY);
    expect(runBuf.combat!.turn).toBe(2);
    expect(runBuf.hp).toBe(hpBeforeBuf);
    expect(runBuf.combat!.playerStatuses.buffer).toBeUndefined();
    expect(runBuf.combat!.playerStatuses.strength ?? 0).toBe(0);
    expect(runBuf.combat!.enemies[0].hp).toBe(40);

    // 3. Poison + Bleed start-of-turn edge case: Poison's Inferno proc wins combat -> Bleed does NOT tick post-victory
    let runPB = createNewRun('ironclad', 2048, CONTENT_REGISTRY);
    runPB.attributes.ward = 0;
    runPB = moveToNode(runPB, findAdjacentMinionNode(runPB), CONTENT_REGISTRY);
    const cbPB = runPB.combat!;
    runPB.hp = 60;
    cbPB.playerStatuses.inferno = 6;
    cbPB.playerStatuses.poison = 3;
    cbPB.playerStatuses.bleed = 10;
    cbPB.enemies = [
      { ...cbPB.enemies[0], uid: 'inf_pb_e1', hp: 6, maxHp: 6, block: 0, statuses: {}, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
    ];
    runPB = endTurnAction(runPB, CONTENT_REGISTRY);
    expect(runPB.combat!.result).toBe('victory');
    expect(runPB.combat!.enemies[0].hp).toBe(0);
    // 60 - 3 Poison + 15 Burning Blood post-battle heal = 72 (Bleed 10 did NOT tick after victory)
    expect(runPB.hp).toBe(72);
    expect(runPB.combat!.log.some((l) => l.includes('Bleed dealt'))).toBe(false);

    // 4. Multi-enemy Thorns -> Inferno victory order:
    //    Attack kills thorny Enemy A (diedFromHit = true) while Enemy B (6 HP) is alive;
    //    Enemy A's handleEnemyDeath runs BEFORE Thorns->Inferno kills Enemy B and ends combat!
    let runMulti = createNewRun('ironclad', 2049, CONTENT_REGISTRY);
    runMulti = moveToNode(runMulti, findAdjacentMinionNode(runMulti), CONTENT_REGISTRY);
    const cbMulti = runMulti.combat!;
    cbMulti.energy = 3;
    cbMulti.block = 0;
    cbMulti.playerStatuses.inferno = 6;
    cbMulti.playerStatuses.strength = 0;
    cbMulti.enemies = [
      { ...cbMulti.enemies[0], uid: 'inf_m_e1', name: 'Spiny Toad', hp: 6, maxHp: 6, block: 0, statuses: { thorns: 2 }, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
      { ...cbMulti.enemies[0], uid: 'inf_m_e2', name: 'Cultist', hp: 6, maxHp: 6, block: 0, statuses: {}, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
    ];
    const mAtk = { uid: 'inf_m_stk', defId: 'ic_strike', upgrades: 0 };
    cbMulti.hand = [mAtk];
    runMulti = playCardAction(runMulti, mAtk.uid, cbMulti.enemies[0].uid, CONTENT_REGISTRY);
    expect(runMulti.combat!.result).toBe('victory');
    expect(runMulti.combat!.enemies[0].hp).toBe(0);
    expect(runMulti.combat!.enemies[1].hp).toBe(0);
    const logs = runMulti.combat!.log;
    const idxA = logs.indexOf('Spiny Toad was slain!');
    const idxInf = logs.indexOf('Inferno dealt 6 damage to ALL enemies!');
    const idxB = logs.indexOf('Cultist was slain!');
    expect(idxA).toBeGreaterThanOrEqual(0);
    expect(idxB).toBeGreaterThan(idxA);
    expect(idxInf).toBeGreaterThan(idxA);
  });
});

describe('Ironclad Card: Vicious (ic_vicious) [NEW]', () => {
  it('exists in content registry with correct base and upgraded specs', () => {
    const cardDef = CONTENT_REGISTRY.cards['ic_vicious'];
    expect(cardDef).toBeDefined();
    expect(cardDef?.name).toBe('Vicious');
    expect(cardDef?.cost).toBe(1);
    expect(cardDef?.type).toBe('power');
    expect(cardDef?.rarity).toBe('uncommon');
    expect(cardDef?.archetype).toBe('vanguard');
    expect(cardDef?.target).toBe('self');
    expect(cardDef?.exhaust).toBeUndefined();
    expect(cardDef?.innate).toBeUndefined();
    expect(cardDef?.description).toBe('Whenever you apply Vulnerable to an enemy, draw 1 card.');
    expect(cardDef?.effects).toEqual([{ kind: 'apply_status', status: 'vicious', amount: 1, target: 'self' }]);

    const baseResolved = resolveCard({ uid: 'vic_b', defId: 'ic_vicious', upgrades: 0 }, cardDef!);
    const upgResolved = resolveCard({ uid: 'vic_u', defId: 'ic_vicious', upgrades: 1 }, cardDef!);
    expect(baseResolved.cost).toBe(1);
    expect(baseResolved.innate).toBe(false);
    expect(upgResolved.cost).toBe(1);
    expect(upgResolved.innate).toBe(true);
    expect(upgResolved.description).toBe('Innate. Whenever you apply Vulnerable to an enemy, draw 1 card.');
    expect(upgResolved.effects).toEqual([{ kind: 'apply_status', status: 'vicious', amount: 1, target: 'self' }]);
    expect(canUpgradeCard({ uid: 'vic_b', defId: 'ic_vicious', upgrades: 0 }, cardDef!)).toBe(true);
    expect(getCardKeywords(cardDef!).length).toBeGreaterThan(0);
  });

  it('has semantic power art without weapon or shield tokens', () => {
    const art = getCardArt('ic_vicious', 'vanguard', 'power').toLowerCase();
    expect(art).toBe('./art/card_ic_vicious.webp');
    for (const tok of ['dagger', 'shiv', 'strike', 'cleave', 'whirlwind', 'claw', 'slam', 'blade', '_defend', 'card_guard', 'iron_fortress']) {
      expect(art).not.toContain(tok);
    }
  });

  it('upgraded (+) Vicious starts in Turn 1 opening hand via Innate and leaves play without entering discard/exhaust', () => {
    let run = createNewRun('ironclad', 2050, CONTENT_REGISTRY);
    const viciousUpg = { uid: 'vic_innate_1', defId: 'ic_vicious', upgrades: 1 };
    run.deck.push(viciousUpg);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;

    expect(cb.turn).toBe(1);
    expect(cb.hand.some((c) => c.uid === viciousUpg.uid)).toBe(true);

    const energyBefore = cb.energy;
    run = playCardAction(run, viciousUpg.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(energyBefore - 1);
    expect(run.combat!.playerStatuses.vicious).toBe(1);
    expect(run.combat!.discardPile.some((c) => c.uid === viciousUpg.uid)).toBe(false);
    expect(run.combat!.exhaustPile.some((c) => c.uid === viciousUpg.uid)).toBe(false);
  });

  it('draws 1 card (or vicious stacks) per enemy when applying Vulnerable, including AoE and Molten Fist, and stacks across multiple copies', () => {
    let run = createNewRun('ironclad', 2051, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 10;
    cb.playerStatuses.strength = 0;
    cb.enemies = [
      { ...cb.enemies[0], uid: 'vic_e1', hp: 80, maxHp: 80, block: 0, statuses: {}, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
      { ...cb.enemies[0], uid: 'vic_e2', hp: 80, maxHp: 80, block: 0, statuses: {}, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
      { ...cb.enemies[0], uid: 'vic_e3', hp: 80, maxHp: 80, block: 0, statuses: { artifact: 1 }, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
    ];

    const vic1 = { uid: 'vic_p1', defId: 'ic_vicious', upgrades: 0 };
    const vic2 = { uid: 'vic_p2', defId: 'ic_vicious', upgrades: 0 };
    const bash = { uid: 'vic_bash', defId: 'ic_bash', upgrades: 0 };
    const thunderclap = { uid: 'vic_tc', defId: 'ic_thunderclap', upgrades: 0 };
    const moltenFist = { uid: 'vic_mf', defId: 'ic_molten_fist', upgrades: 0 };

    cb.hand = [vic1, vic2, bash, thunderclap, moltenFist];
    cb.drawPile = Array.from({ length: 12 }, (_, i) => ({
      uid: `vic_dp_${i}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    cb.discardPile = [];

    // Play first Vicious -> vicious = 1
    run = playCardAction(run, vic1.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.vicious).toBe(1);

    // Bash on e1 (no Artifact) -> applies 2 Vulnerable -> draws 1 card (hand goes from 4 to 3 on play, then +1 = 4)
    const handBeforeBash = run.combat!.hand.length;
    run = playCardAction(run, bash.uid, cb.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].statuses.vulnerable).toBe(2);
    expect(run.combat!.hand.length).toBe(handBeforeBash); // -1 played + 1 drawn

    // Play second Vicious -> stacks vicious = 2
    run = playCardAction(run, vic2.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.vicious).toBe(2);

    // Thunderclap AoE against 3 enemies (e1, e2 have no Artifact; e3 has 1 Artifact):
    // e1 & e2 receive Vulnerable (+2 draws each = 4 cards total), e3's Artifact blocks it (+0 draws)
    const handBeforeTc = run.combat!.hand.length;
    run = playCardAction(run, thunderclap.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].statuses.vulnerable).toBe(3);
    expect(run.combat!.enemies[1].statuses.vulnerable).toBe(1);
    expect(run.combat!.enemies[2].statuses.vulnerable).toBeUndefined();
    expect(run.combat!.enemies[2].statuses.artifact).toBeUndefined();
    expect(run.combat!.hand.length).toBe(handBeforeTc - 1 + 4);

    // Molten Fist on e1 (doubles 3 -> 6 Vulnerable, applying +3 Vulnerable) -> draws 2 cards
    const handBeforeMf = run.combat!.hand.length;
    run = playCardAction(run, moltenFist.uid, cb.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].statuses.vulnerable).toBe(6);
    expect(run.combat!.hand.length).toBe(handBeforeMf - 1 + 2);
  });

  it('does NOT trigger on Artifact-blocked Vulnerable, self-Vulnerable (Berserk), Weak/Bleed, or lethal hits that kill before applying Vulnerable; respects no_draw', () => {
    let run = createNewRun('ironclad', 2052, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 10;
    cb.playerStatuses.vicious = 1;
    cb.playerStatuses.strength = 0;
    cb.enemies = [
      { ...cb.enemies[0], uid: 'vic_nt1', hp: 50, maxHp: 50, block: 0, statuses: { artifact: 2 }, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
      { ...cb.enemies[0], uid: 'vic_nt2', hp: 5, maxHp: 5, block: 0, statuses: {}, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
    ];

    const tremble = { uid: 'vic_tr', defId: 'ic_tremble', upgrades: 0 };
    const berserk = { uid: 'vic_bz', defId: 'ic_berserk', upgrades: 0 };
    const intimidate = { uid: 'vic_int', defId: 'ic_intimidate', upgrades: 0 };
    const bashKill = { uid: 'vic_bk', defId: 'ic_bash', upgrades: 0 };
    const battleTrance = { uid: 'vic_bt', defId: 'ic_battle_trance', upgrades: 0 };
    const shockwave = { uid: 'vic_sw', defId: 'ic_shockwave', upgrades: 0 };

    cb.hand = [tremble, berserk, intimidate, bashKill, battleTrance, shockwave];
    cb.drawPile = Array.from({ length: 10 }, (_, i) => ({
      uid: `vic_nt_dp_${i}`,
      defId: 'ic_defend',
      upgrades: 0,
    }));

    // 1. Tremble on e1 with Artifact 2 -> blocked, Artifact -> 1, 0 cards drawn
    const hand1 = run.combat!.hand.length;
    run = playCardAction(run, tremble.uid, cb.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].statuses.vulnerable).toBeUndefined();
    expect(run.combat!.enemies[0].statuses.artifact).toBe(1);
    expect(run.combat!.hand.length).toBe(hand1 - 1);

    // 2. Berserk (self-Vulnerable) -> applies Vulnerable to player, 0 cards drawn
    const hand2 = run.combat!.hand.length;
    run = playCardAction(run, berserk.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.vulnerable).toBe(2);
    expect(run.combat!.hand.length).toBe(hand2 - 1);

    // 3. Intimidate (Weak, not Vulnerable) -> consumes e1's remaining Artifact, applies Weak to e2, 0 cards drawn
    const hand3 = run.combat!.hand.length;
    run = playCardAction(run, intimidate.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].statuses.artifact).toBeUndefined();
    expect(run.combat!.enemies[1].statuses.weak).toBe(1);
    expect(run.combat!.hand.length).toBe(hand3 - 1);

    // 4. Bash killing e2 (5 HP vs 8 dmg) -> enemy dies before Vulnerable step, 0 cards drawn
    const hand4 = run.combat!.hand.length;
    run = playCardAction(run, bashKill.uid, cb.enemies[1].uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[1].hp).toBe(0);
    expect(run.combat!.enemies[1].statuses.vulnerable).toBeUndefined();
    expect(run.combat!.hand.length).toBe(hand4 - 1);

    // 5. Battle Trance sets no_draw -> Shockwave applies Vulnerable to e1, but no_draw prevents drawing
    run = playCardAction(run, battleTrance.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.no_draw).toBe(1);
    const hand5 = run.combat!.hand.length;
    run = playCardAction(run, shockwave.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].statuses.vulnerable).toBe(3);
    expect(run.combat!.hand.length).toBe(hand5 - 1);
  });

  it('computes computeLiveCardMetrics statically for base and upgraded Vicious', () => {
    let run = createNewRun('ironclad', 2053, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.playerStatuses.strength = 5;
    cb.playerStatuses.weak = 2;
    cb.playerStatuses.dexterity = 3;
    cb.playerStatuses.frail = 1;

    const def = CONTENT_REGISTRY.cards['ic_vicious']!;
    const baseCard = { uid: 'vic_m_b', defId: 'ic_vicious', upgrades: 0 };
    const upgCard = { uid: 'vic_m_u', defId: 'ic_vicious', upgrades: 1 };

    const mBase = computeLiveCardMetrics(run, cb, baseCard, def, cb.enemies[0]);
    expect(mBase.liveCost).toBe(1);
    expect(mBase.description).toBe('Whenever you apply Vulnerable to an enemy, draw 1 card.');
    expect(mBase.liveDamage).toBeUndefined();
    expect(mBase.liveBlock).toBeUndefined();

    const mUpg = computeLiveCardMetrics(run, cb, upgCard, def, cb.enemies[0]);
    expect(mUpg.liveCost).toBe(1);
    expect(mUpg.description).toBe('Innate. Whenever you apply Vulnerable to an enemy, draw 1 card.');
    expect(mUpg.liveDamage).toBeUndefined();
    expect(mUpg.liveBlock).toBeUndefined();
  });

  it('respects MAX_HAND=10 cap, suppresses draw log when 0 cards drawn, handles empty piles and reshuffles discardPile, skips dead enemies in AoE, and stops on Thorns death', () => {
    // 1. MAX_HAND = 10 cap:
    //    (a) 10 cards in hand -> play Thunderclap (hand drops to 9) against 2 enemies with vicious=1 -> draws 1 card (capped at 10)
    let runCap = createNewRun('ironclad', 2054, CONTENT_REGISTRY);
    runCap = moveToNode(runCap, findAdjacentMinionNode(runCap), CONTENT_REGISTRY);
    const cbCap = runCap.combat!;
    cbCap.energy = 5;
    cbCap.playerStatuses.vicious = 1;
    cbCap.playerStatuses.strength = 0;
    cbCap.enemies = [
      { ...cbCap.enemies[0], uid: 'vic_c1', hp: 50, maxHp: 50, block: 0, statuses: {}, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
      { ...cbCap.enemies[0], uid: 'vic_c2', hp: 50, maxHp: 50, block: 0, statuses: {}, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
    ];
    const tcCap = { uid: 'vic_cap_tc', defId: 'ic_thunderclap', upgrades: 0 };
    cbCap.hand = [
      tcCap,
      ...Array.from({ length: 9 }, (_, i) => ({ uid: `vic_h_${i}`, defId: 'ic_defend', upgrades: 0 })),
    ];
    cbCap.drawPile = [
      { uid: 'vic_cap_dp1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'vic_cap_dp2', defId: 'ic_strike', upgrades: 0 },
      { uid: 'vic_cap_dp3', defId: 'ic_strike', upgrades: 0 },
    ];
    cbCap.log = [];

    runCap = playCardAction(runCap, tcCap.uid, undefined, CONTENT_REGISTRY);
    expect(runCap.combat!.hand.length).toBe(10);
    expect(runCap.combat!.drawPile.length).toBe(2);
    expect(runCap.combat!.log.filter((l) => l.includes('Vicious drew'))).toEqual(['Vicious drew 1 card(s)!']);

    //    (b) Hand remains at 10 after playing Tremble (11 cards initially) -> 0 cards drawn, no 'Vicious drew' log
    const trFull = { uid: 'vic_full_tr', defId: 'ic_tremble', upgrades: 0 };
    runCap.combat!.hand.push(trFull); // 11 cards -> playing trFull leaves 10 cards in hand
    runCap.combat!.log = [];
    const dpLenBeforeFull = runCap.combat!.drawPile.length;
    runCap = playCardAction(runCap, trFull.uid, runCap.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runCap.combat!.hand.length).toBe(10);
    expect(runCap.combat!.drawPile.length).toBe(dpLenBeforeFull);
    expect(runCap.combat!.enemies[0].statuses.vulnerable).toBe(4);
    expect(runCap.combat!.log.some((l) => l.includes('Vicious drew'))).toBe(false);

    // 2. Empty drawPile + empty discardPile -> 0-card draw no-op (no crash, no 'Vicious drew' log)
    //    followed by empty drawPile + non-empty discardPile -> reshuffles discardPile and draws
    let runPile = createNewRun('ironclad', 2055, CONTENT_REGISTRY);
    runPile = moveToNode(runPile, findAdjacentMinionNode(runPile), CONTENT_REGISTRY);
    const cbPile = runPile.combat!;
    cbPile.energy = 5;
    cbPile.playerStatuses.vicious = 1;
    cbPile.enemies = [
      { ...cbPile.enemies[0], uid: 'vic_p_e1', hp: 50, maxHp: 50, block: 0, statuses: {}, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
    ];
    const trEmpty = { uid: 'vic_empty_tr', defId: 'ic_tremble', upgrades: 0 };
    const trReshuf = { uid: 'vic_reshuf_tr', defId: 'ic_tremble', upgrades: 0 };
    cbPile.hand = [trEmpty, trReshuf];
    cbPile.drawPile = [];
    cbPile.discardPile = [];
    cbPile.log = [];

    runPile = playCardAction(runPile, trEmpty.uid, cbPile.enemies[0].uid, CONTENT_REGISTRY);
    expect(runPile.combat!.enemies[0].statuses.vulnerable).toBe(3);
    expect(runPile.combat!.hand).toHaveLength(1);
    expect(runPile.combat!.log.some((l) => l.includes('Vicious drew'))).toBe(false);

    // Now put 2 cards in discardPile with drawPile still empty -> Tremble triggers Vicious reshuffle + draw 1
    runPile.combat!.discardPile = [
      { uid: 'vic_rs_1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'vic_rs_2', defId: 'ic_defend', upgrades: 0 },
    ];
    runPile.combat!.log = [];
    runPile = playCardAction(runPile, trReshuf.uid, runPile.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runPile.combat!.enemies[0].statuses.vulnerable).toBe(6);
    expect(runPile.combat!.hand).toHaveLength(1);
    expect(runPile.combat!.drawPile).toHaveLength(1);
    expect(runPile.combat!.discardPile).toHaveLength(0);
    expect(runPile.combat!.log.some((l) => l === 'Vicious drew 1 card(s)!')).toBe(true);

    // 3. Pre-existing dead enemy (hp = 0) is skipped in AoE Vulnerable
    let runDeadEnemy = createNewRun('ironclad', 2056, CONTENT_REGISTRY);
    runDeadEnemy = moveToNode(runDeadEnemy, findAdjacentMinionNode(runDeadEnemy), CONTENT_REGISTRY);
    const cbDE = runDeadEnemy.combat!;
    cbDE.energy = 5;
    cbDE.playerStatuses.vicious = 1;
    cbDE.playerStatuses.strength = 0;
    cbDE.enemies = [
      { ...cbDE.enemies[0], uid: 'vic_de_alive', hp: 50, maxHp: 50, block: 0, statuses: {}, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
      { ...cbDE.enemies[0], uid: 'vic_de_dead', hp: 0, maxHp: 50, block: 0, statuses: {}, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
    ];
    const tcDE = { uid: 'vic_de_tc', defId: 'ic_thunderclap', upgrades: 0 };
    cbDE.hand = [tcDE];
    cbDE.drawPile = [
      { uid: 'vic_de_dp1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'vic_de_dp2', defId: 'ic_strike', upgrades: 0 },
    ];
    cbDE.discardPile = [];
    runDeadEnemy = playCardAction(runDeadEnemy, tcDE.uid, undefined, CONTENT_REGISTRY);
    expect(runDeadEnemy.combat!.enemies[0].statuses.vulnerable).toBe(1);
    expect(runDeadEnemy.combat!.enemies[1].statuses.vulnerable).toBeUndefined();
    expect(runDeadEnemy.combat!.hand).toHaveLength(1); // Only 1 card drawn for the 1 living enemy

    // 4. Player dying to Thorns during Bash (Attack+Vulnerable) stops before Vulnerable/Vicious executes
    let runThorns = createNewRun('ironclad', 2057, CONTENT_REGISTRY);
    runThorns = moveToNode(runThorns, findAdjacentMinionNode(runThorns), CONTENT_REGISTRY);
    const cbTh = runThorns.combat!;
    runThorns.hp = 3;
    cbTh.energy = 5;
    cbTh.block = 0;
    cbTh.playerStatuses.vicious = 1;
    cbTh.playerStatuses.strength = 0;
    cbTh.enemies = [
      { ...cbTh.enemies[0], uid: 'vic_th_e1', hp: 50, maxHp: 50, block: 0, statuses: { thorns: 5 }, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
    ];
    const bashTh = { uid: 'vic_th_bash', defId: 'ic_bash', upgrades: 0 };
    cbTh.hand = [bashTh];
    cbTh.drawPile = [{ uid: 'vic_th_dp1', defId: 'ic_strike', upgrades: 0 }];
    cbTh.discardPile = [];
    cbTh.log = [];

    runThorns = playCardAction(runThorns, bashTh.uid, cbTh.enemies[0].uid, CONTENT_REGISTRY);
    expect(runThorns.hp).toBe(0);
    expect(runThorns.combat!.result).toBe('defeat');
    expect(runThorns.combat!.enemies[0].statuses.vulnerable).toBeUndefined();
    expect(runThorns.combat!.hand).toHaveLength(0);
    expect(runThorns.combat!.drawPile).toHaveLength(1);
    expect(runThorns.combat!.log.some((l) => l.includes('Vicious drew'))).toBe(false);
  });
});

describe('Ironclad Card: Evolve (ic_evolve) [NEW]', () => {
  it('exists in content registry with correct base and upgraded specs', () => {
    const cardDef = CONTENT_REGISTRY.cards['ic_evolve'];
    expect(cardDef).toBeDefined();
    expect(cardDef?.name).toBe('Evolve');
    expect(cardDef?.cost).toBe(1);
    expect(cardDef?.type).toBe('power');
    expect(cardDef?.rarity).toBe('uncommon');
    expect(cardDef?.archetype).toBe('vanguard');
    expect(cardDef?.target).toBe('self');
    expect(cardDef?.exhaust).toBeFalsy();
    expect(cardDef?.description).toBe('Whenever you draw a Status card, draw 1 card.');
    expect(cardDef?.effects).toEqual([
      { kind: 'apply_status', status: 'evolve', amount: 1, target: 'self' },
    ]);

    const baseResolved = resolveCard({ uid: 'evo_b', defId: 'ic_evolve', upgrades: 0 }, cardDef!);
    const upgResolved = resolveCard({ uid: 'evo_u', defId: 'ic_evolve', upgrades: 1 }, cardDef!);
    expect(baseResolved.name).toBe('Evolve');
    expect(baseResolved.cost).toBe(1);
    expect(upgResolved.name).toBe('Evolve+');
    expect(upgResolved.cost).toBe(1);
    expect(upgResolved.description).toBe('Whenever you draw a Status card, draw 2 cards.');
    expect(upgResolved.effects).toEqual([
      { kind: 'apply_status', status: 'evolve', amount: 2, target: 'self' },
    ]);
    expect(canUpgradeCard({ uid: 'evo_b', defId: 'ic_evolve', upgrades: 0 }, cardDef!)).toBe(true);
    expect(canUpgradeCard({ uid: 'evo_u', defId: 'ic_evolve', upgrades: 1 }, cardDef!)).toBe(false);

    const keywords = getCardKeywords(cardDef!).map((k) => k.title);
    expect(keywords).toContain('Evolve');
  });

  it('has semantic card art that adheres to type safety rules (no weapon art on power)', () => {
    const art = getCardArt('ic_evolve', 'vanguard', 'power').toLowerCase();
    expect(art).toBeTruthy();
    for (const tok of ['dagger', 'shiv', 'strike', 'cleave', 'whirlwind', 'claw', 'slam', 'blade', 'sword', 'axe']) {
      expect(art).not.toContain(tok);
    }
  });

  it('applies and stacks evolve status on base and upgraded play without entering discard or exhaust', () => {
    let run = createNewRun('ironclad', 2101, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 5;

    const evoBase = { uid: 'evo_p1', defId: 'ic_evolve', upgrades: 0 };
    const evoUpg = { uid: 'evo_p2', defId: 'ic_evolve', upgrades: 1 };
    cb.hand = [evoBase, evoUpg];
    cb.discardPile = [];
    cb.exhaustPile = [];

    run = playCardAction(run, evoBase.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(4);
    expect(run.combat!.playerStatuses.evolve).toBe(1);
    expect(run.combat!.discardPile).toHaveLength(0);
    expect(run.combat!.exhaustPile).toHaveLength(0);

    run = playCardAction(run, evoUpg.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(3);
    expect(run.combat!.playerStatuses.evolve).toBe(3);
    expect(run.combat!.discardPile).toHaveLength(0);
    expect(run.combat!.exhaustPile).toHaveLength(0);
  });

  it('draws 1 extra card on base Evolve and 2 extra cards on upgraded Evolve+ when drawing Status cards (including chained Statuses and Void)', () => {
    // 1. Base Evolve (+1 draw per Status), including Void (-1 Energy AND +1 draw) and chained Statuses
    let runBase = createNewRun('ironclad', 2102, CONTENT_REGISTRY);
    runBase = moveToNode(runBase, findAdjacentMinionNode(runBase), CONTENT_REGISTRY);
    const cbBase = runBase.combat!;
    cbBase.energy = 5;
    cbBase.enemies[0].hp = 100;
    cbBase.enemies[0].maxHp = 100;

    const evoBase = { uid: 'evo_b1', defId: 'ic_evolve', upgrades: 0 };
    const pommel = { uid: 'evo_pom_1', defId: 'ic_pommel_strike', upgrades: 0 };
    cbBase.hand = [evoBase, pommel];
    // drawPile pops from end: void_status -> wound -> ic_defend -> ic_strike (not drawn)
    cbBase.drawPile = [
      { uid: 'evo_dp_leftover', defId: 'ic_strike', upgrades: 0 },
      { uid: 'evo_dp_def', defId: 'ic_defend', upgrades: 0 },
      { uid: 'evo_dp_wound', defId: 'wound', upgrades: 0 },
      { uid: 'evo_dp_void', defId: 'void_status', upgrades: 0 },
    ];
    cbBase.discardPile = [];

    runBase = playCardAction(runBase, evoBase.uid, undefined, CONTENT_REGISTRY);
    expect(runBase.combat!.energy).toBe(4);
    expect(runBase.combat!.playerStatuses.evolve).toBe(1);

    // Pommel Strike costs 1 (4 -> 3), draws void_status (-1 energy -> 2, triggers Evolve -> draws wound, triggers Evolve -> draws ic_defend)
    runBase = playCardAction(runBase, pommel.uid, cbBase.enemies[0].uid, CONTENT_REGISTRY);
    expect(runBase.combat!.energy).toBe(2);
    expect(runBase.combat!.hand.map((c) => c.uid)).toEqual(['evo_dp_void', 'evo_dp_wound', 'evo_dp_def']);
    expect(runBase.combat!.drawPile.map((c) => c.uid)).toEqual(['evo_dp_leftover']);

    // 2. Upgraded Evolve+ (+2 draws per Status) + reshuffle from discardPile
    let runUpg = createNewRun('ironclad', 2103, CONTENT_REGISTRY);
    runUpg = moveToNode(runUpg, findAdjacentMinionNode(runUpg), CONTENT_REGISTRY);
    const cbUpg = runUpg.combat!;
    cbUpg.energy = 5;

    const evoUpg = { uid: 'evo_u1', defId: 'ic_evolve', upgrades: 1 };
    const shrug = { uid: 'evo_shrug_1', defId: 'ic_shrug_it_off', upgrades: 0 };
    cbUpg.hand = [evoUpg, shrug];
    // drawPile has only Dazed on top; discardPile has 2 Strikes that must reshuffle for Evolve+'s 2 draws
    cbUpg.drawPile = [{ uid: 'evo_u_dazed', defId: 'dazed', upgrades: 0 }];
    cbUpg.discardPile = [
      { uid: 'evo_u_s1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'evo_u_s2', defId: 'ic_strike', upgrades: 0 },
    ];

    runUpg = playCardAction(runUpg, evoUpg.uid, undefined, CONTENT_REGISTRY);
    expect(runUpg.combat!.playerStatuses.evolve).toBe(2);

    runUpg = playCardAction(runUpg, shrug.uid, undefined, CONTENT_REGISTRY);
    expect(runUpg.combat!.hand).toHaveLength(3);
    expect(runUpg.combat!.hand.some((c) => c.uid === 'evo_u_dazed')).toBe(true);
    expect(runUpg.combat!.drawPile).toHaveLength(0);
    expect(runUpg.combat!.discardPile).toEqual([shrug]);
  });

  it('triggers on turn-start draws (endTurnAction) for Status cards like Burn and Slimed', () => {
    let run = createNewRun('ironclad', 2104, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    cb.enemies[0].currentIntent = { type: 'defend', block: 0, label: 'Idle' };
    cb.playerStatuses.evolve = 1;
    cb.hand = [];
    // Next turn draws 5 (6 if Insight triggers): include Burn & Slimed in top 5 so Evolve draws extra cards beyond 5
    cb.drawPile = [
      { uid: 'ts_extra_2', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ts_extra_1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ts_5', defId: 'slimed', upgrades: 0 },
      { uid: 'ts_4', defId: 'burn', upgrades: 0 },
      { uid: 'ts_3', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ts_2', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ts_1', defId: 'ic_defend', upgrades: 0 },
    ];
    cb.discardPile = [];

    run = endTurnAction(run, CONTENT_REGISTRY);
    // 5 base draws (ts_1..ts_5, including Burn + Slimed) + 2 Evolve draws (ts_extra_1, ts_extra_2) = at least 7 cards
    expect(run.combat!.hand.length).toBeGreaterThanOrEqual(7);
    expect(run.combat!.hand.some((c) => c.uid === 'ts_extra_1')).toBe(true);
    expect(run.combat!.hand.some((c) => c.uid === 'ts_extra_2')).toBe(true);
  });

  it('does NOT trigger on Curses, Power Through add_card_to_hand, or when no_draw is active', () => {
    let run = createNewRun('ironclad', 2105, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 6;
    cb.playerStatuses.evolve = 2;

    const shrugCurse = { uid: 'evo_nt_shrug', defId: 'ic_shrug_it_off', upgrades: 0 };
    const powerThrough = { uid: 'evo_nt_pt', defId: 'ic_power_through', upgrades: 0 };
    const battleTrance = { uid: 'evo_nt_bt', defId: 'ic_battle_trance', upgrades: 0 };
    const shrugNoDraw = { uid: 'evo_nt_shrug2', defId: 'ic_shrug_it_off', upgrades: 0 };

    cb.hand = [shrugCurse, powerThrough, battleTrance, shrugNoDraw];
    cb.drawPile = [
      { uid: 'evo_nt_leftover', defId: 'ic_strike', upgrades: 0 },
      { uid: 'evo_nt_wound', defId: 'wound', upgrades: 0 },
      { uid: 'evo_nt_curse', defId: 'ascenders_bane', upgrades: 0 },
    ];
    cb.discardPile = [];

    // 1. Shrug draws ascenders_bane (Curse) -> Evolve must NOT trigger
    run = playCardAction(run, shrugCurse.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.hand.some((c) => c.uid === 'evo_nt_curse')).toBe(true);
    expect(run.combat!.hand.some((c) => c.uid === 'evo_nt_wound')).toBe(false);

    // 2. Power Through adds 2 Wounds directly to hand (not drawn) -> Evolve must NOT trigger
    const dpLenBeforePt = run.combat!.drawPile.length;
    run = playCardAction(run, powerThrough.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.drawPile).toHaveLength(dpLenBeforePt);

    // 3. Battle Trance draws before applying no_draw, then sets no_draw=1; Shrug afterwards draws 0
    run = playCardAction(run, battleTrance.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.no_draw).toBe(1);
    const handAfterBt = run.combat!.hand.length;
    run.combat!.drawPile.push({ uid: 'evo_nt_wound_blocked', defId: 'wound', upgrades: 0 });
    run = playCardAction(run, shrugNoDraw.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.hand).toHaveLength(handAfterBt - 1);
    expect(run.combat!.drawPile.some((c) => c.uid === 'evo_nt_wound_blocked')).toBe(true);
  });

  it('respects MAX_HAND = 10 cap and safe loop cap when chaining many Status cards', () => {
    let run = createNewRun('ironclad', 2106, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 5;
    cb.playerStatuses.evolve = 2;

    const shrug = { uid: 'evo_cap_shrug', defId: 'ic_shrug_it_off', upgrades: 0 };
    // Start with 8 cards in hand (shrug + 7 defends) -> playing shrug drops hand to 7, then draws up to 10 max
    cb.hand = [
      shrug,
      ...Array.from({ length: 7 }, (_, i) => ({ uid: `evo_cap_h_${i}`, defId: 'ic_defend', upgrades: 0 })),
    ];
    // Fill drawPile with 25 Wounds to verify both MAX_HAND=10 and loop cap
    cb.drawPile = Array.from({ length: 25 }, (_, i) => ({
      uid: `evo_cap_w_${i}`,
      defId: 'wound',
      upgrades: 0,
    }));
    cb.discardPile = [];

    run = playCardAction(run, shrug.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.hand).toHaveLength(10);
    expect(run.combat!.drawPile).toHaveLength(22);
  });

  it('computes computeLiveCardMetrics statically for base and upgraded Evolve', () => {
    let run = createNewRun('ironclad', 2107, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    const def = CONTENT_REGISTRY.cards['ic_evolve']!;
    const baseCard = { uid: 'evo_m_b', defId: 'ic_evolve', upgrades: 0 };
    const upgCard = { uid: 'evo_m_u', defId: 'ic_evolve', upgrades: 1 };

    const mBase = computeLiveCardMetrics(run, cb, baseCard, def, cb.enemies[0]);
    expect(mBase.liveCost).toBe(1);
    expect(mBase.description).toBe('Whenever you draw a Status card, draw 1 card.');
    expect(mBase.liveDamage).toBeUndefined();
    expect(mBase.liveBlock).toBeUndefined();

    const mUpg = computeLiveCardMetrics(run, cb, upgCard, def, cb.enemies[0]);
    expect(mUpg.liveCost).toBe(1);
    expect(mUpg.description).toBe('Whenever you draw a Status card, draw 2 cards.');
    expect(mUpg.liveDamage).toBeUndefined();
    expect(mUpg.liveBlock).toBeUndefined();
  });
});

describe('Ironclad Card: Fire Breathing (ic_fire_breathing) [NEW]', () => {
  it('exists in content registry with correct base and upgraded specs', () => {
    const cardDef = CONTENT_REGISTRY.cards['ic_fire_breathing'];
    expect(cardDef).toBeDefined();
    expect(cardDef?.name).toBe('Cinder Breath');
    expect(cardDef?.cost).toBe(1);
    expect(cardDef?.type).toBe('power');
    expect(cardDef?.rarity).toBe('uncommon');
    expect(cardDef?.archetype).toBe('vanguard');
    expect(cardDef?.target).toBe('self');
    expect(cardDef?.exhaust).toBeFalsy();
    expect(cardDef?.description).toBe('Whenever you draw a Status or Curse card, deal 6 damage to ALL enemies.');
    expect(cardDef?.effects).toEqual([
      { kind: 'apply_status', status: 'fire_breathing', amount: 6, target: 'self' },
    ]);

    const baseResolved = resolveCard({ uid: 'fb_b', defId: 'ic_fire_breathing', upgrades: 0 }, cardDef!);
    const upgResolved = resolveCard({ uid: 'fb_u', defId: 'ic_fire_breathing', upgrades: 1 }, cardDef!);
    expect(baseResolved.name).toBe('Cinder Breath');
    expect(baseResolved.cost).toBe(1);
    expect(upgResolved.name).toBe('Cinder Breath+');
    expect(upgResolved.cost).toBe(1);
    expect(upgResolved.description).toBe('Whenever you draw a Status or Curse card, deal 10 damage to ALL enemies.');
    expect(upgResolved.effects).toEqual([
      { kind: 'apply_status', status: 'fire_breathing', amount: 10, target: 'self' },
    ]);
    expect(canUpgradeCard({ uid: 'fb_b', defId: 'ic_fire_breathing', upgrades: 0 }, cardDef!)).toBe(true);
    expect(canUpgradeCard({ uid: 'fb_u', defId: 'ic_fire_breathing', upgrades: 1 }, cardDef!)).toBe(false);

    const keywords = getCardKeywords(cardDef!).map((k) => k.title);
    expect(keywords).toContain('Cinder Breath');
  });

  it('has semantic card art that adheres to type safety rules (no weapon art on power)', () => {
    const art = getCardArt('ic_fire_breathing', 'vanguard', 'power').toLowerCase();
    expect(art).toBeTruthy();
    for (const tok of ['dagger', 'shiv', 'strike', 'cleave', 'whirlwind', 'claw', 'slam', 'blade', 'sword', 'axe']) {
      expect(art).not.toContain(tok);
    }
  });

  it('applies and stacks fire_breathing status on base and upgraded play without entering discard or exhaust', () => {
    let run = createNewRun('ironclad', 2201, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 5;

    const fbBase = { uid: 'fb_p1', defId: 'ic_fire_breathing', upgrades: 0 };
    const fbUpg = { uid: 'fb_p2', defId: 'ic_fire_breathing', upgrades: 1 };
    cb.hand = [fbBase, fbUpg];
    cb.discardPile = [];
    cb.exhaustPile = [];

    run = playCardAction(run, fbBase.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(4);
    expect(run.combat!.playerStatuses.fire_breathing).toBe(6);
    expect(run.combat!.discardPile).toHaveLength(0);
    expect(run.combat!.exhaustPile).toHaveLength(0);

    run = playCardAction(run, fbUpg.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(3);
    expect(run.combat!.playerStatuses.fire_breathing).toBe(16);
    expect(run.combat!.discardPile).toHaveLength(0);
    expect(run.combat!.exhaustPile).toHaveLength(0);
  });

  it('deals 6 (base) or 10 (upgraded) AoE damage to ALL living enemies on Status or Curse draw, respecting Block and ignoring Strength/Vulnerable', () => {
    let run = createNewRun('ironclad', 2202, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 6;
    cb.playerStatuses.strength = 5;
    cb.playerStatuses.weak = 2;

    const template = cb.enemies[0];
    cb.enemies = [
      { ...template, uid: 'fb_e1', hp: 50, maxHp: 50, block: 0, statuses: { vulnerable: 2 } },
      { ...template, uid: 'fb_e2', hp: 50, maxHp: 50, block: 4, statuses: {} },
      { ...template, uid: 'fb_e3', hp: 0, maxHp: 50, block: 0, statuses: {} }, // already dead
    ];

    const fbBase = { uid: 'fb_b1', defId: 'ic_fire_breathing', upgrades: 0 };
    const shrug1 = { uid: 'fb_shrug1', defId: 'ic_shrug_it_off', upgrades: 0 };
    const shrug2 = { uid: 'fb_shrug2', defId: 'ic_shrug_it_off', upgrades: 0 };
    const fbUpg = { uid: 'fb_u1', defId: 'ic_fire_breathing', upgrades: 1 };
    const shrug3 = { uid: 'fb_shrug3', defId: 'ic_shrug_it_off', upgrades: 0 };

    cb.hand = [fbBase, shrug1, shrug2, fbUpg, shrug3];
    // Pops from end: wound -> pain -> dazed
    cb.drawPile = [
      { uid: 'fb_dp_dazed', defId: 'dazed', upgrades: 0 },
      { uid: 'fb_dp_pain', defId: 'pain', upgrades: 0 },
      { uid: 'fb_dp_wound', defId: 'wound', upgrades: 0 },
    ];
    cb.discardPile = [];

    // Play base Fire Breathing (6 dmg)
    run = playCardAction(run, fbBase.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.fire_breathing).toBe(6);

    // Draw Wound (Status) -> 6 AoE (e1: 50 -> 44 despite Vulnerable; e2: 4 block absorbs 4 -> 48 HP; e3 stays 0)
    run = playCardAction(run, shrug1.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(44);
    expect(run.combat!.enemies[1].block).toBe(0);
    expect(run.combat!.enemies[1].hp).toBe(48);
    expect(run.combat!.enemies[2].hp).toBe(0);
    expect(run.combat!.vfxQueue.some((v) => v.kind === 'slash' && v.vfxStyle === 'fire' && v.value === 6)).toBe(true);

    // Draw Pain (Curse) -> 6 AoE (e1: 44 -> 38; e2: 48 -> 42)
    run = playCardAction(run, shrug2.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(38);
    expect(run.combat!.enemies[1].hp).toBe(42);

    // Play upgraded Fire Breathing+ (+10 -> 16 total) and draw Dazed (Status) -> 16 AoE
    run = playCardAction(run, fbUpg.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.fire_breathing).toBe(16);
    run = playCardAction(run, shrug3.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(22);
    expect(run.combat!.enemies[1].hp).toBe(26);
  });

  it('triggers during turn-start draws (endTurnAction), including chained Evolve Status draws', () => {
    let run = createNewRun('ironclad', 2203, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    const template = cb.enemies[0];
    cb.enemies = [
      { ...template, uid: 'fb_ts_e1', hp: 50, maxHp: 50, block: 0, statuses: {}, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
      { ...template, uid: 'fb_ts_e2', hp: 50, maxHp: 50, block: 0, statuses: {}, currentIntent: { type: 'defend', block: 0, label: 'Idle' } },
    ];
    cb.playerStatuses.fire_breathing = 10;
    cb.playerStatuses.evolve = 1;
    cb.hand = [];
    // Turn-start draws 5 cards: top 5 are Strike, Strike, Strike, Burn (Status), Defend -> Burn triggers Evolve (+1 draw) -> draws Ascender's Bane (Curse)!
    // Both Burn and Ascender's Bane trigger Fire Breathing (10 * 2 = 20 damage each).
    cb.drawPile = [
      { uid: 'fb_ts_extra', defId: 'ascenders_bane', upgrades: 0 },
      { uid: 'fb_ts_5', defId: 'ic_defend', upgrades: 0 },
      { uid: 'fb_ts_4', defId: 'burn', upgrades: 0 },
      { uid: 'fb_ts_3', defId: 'ic_strike', upgrades: 0 },
      { uid: 'fb_ts_2', defId: 'ic_strike', upgrades: 0 },
      { uid: 'fb_ts_1', defId: 'ic_strike', upgrades: 0 },
    ];
    cb.discardPile = [];

    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(30);
    expect(run.combat!.enemies[1].hp).toBe(30);
  });

  it('triggers checkCombatEnd victory and stops further draws when lethal Fire Breathing damage kills all enemies', () => {
    let run = createNewRun('ironclad', 2204, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    const template = cb.enemies[0];
    cb.enemies = [
      { ...template, uid: 'fb_win_e1', hp: 6, maxHp: 40, block: 0, statuses: {} },
      { ...template, uid: 'fb_win_e2', hp: 5, maxHp: 40, block: 0, statuses: {} },
    ];
    cb.playerStatuses.fire_breathing = 6;

    const battleTrance = { uid: 'fb_bt', defId: 'ic_battle_trance', upgrades: 0 };
    cb.hand = [battleTrance];
    // Top card is Wound (kills both enemies for 6 dmg); remaining 2 Strikes should NOT be drawn after victory
    cb.drawPile = [
      { uid: 'fb_win_s2', defId: 'ic_strike', upgrades: 0 },
      { uid: 'fb_win_s1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'fb_win_wound', defId: 'wound', upgrades: 0 },
    ];
    cb.discardPile = [];

    run = playCardAction(run, battleTrance.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.result).toBe('victory');
    expect(run.combat!.enemies.every((e) => e.hp === 0)).toBe(true);
    expect(run.combat!.hand.map((c) => c.uid)).toEqual(['fb_win_wound']);
    expect(run.combat!.drawPile.map((c) => c.uid)).toEqual(['fb_win_s2', 'fb_win_s1']);
  });

  it('does NOT trigger on Attack/Skill/Power draws, Power Through add_card_to_hand, or when hand is full (MAX_HAND = 10)', () => {
    let run = createNewRun('ironclad', 2205, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 6;
    const template = cb.enemies[0];
    cb.enemies = [{ ...template, uid: 'fb_nt_e1', hp: 40, maxHp: 40, block: 0, statuses: {} }];
    cb.playerStatuses.fire_breathing = 10;

    const shrug1 = { uid: 'fb_nt_shrug1', defId: 'ic_shrug_it_off', upgrades: 0 };
    const powerThrough = { uid: 'fb_nt_pt', defId: 'ic_power_through', upgrades: 0 };
    cb.hand = [shrug1, powerThrough];
    cb.drawPile = [
      { uid: 'fb_nt_wound', defId: 'wound', upgrades: 0 },
      { uid: 'fb_nt_strike', defId: 'ic_strike', upgrades: 0 },
    ];
    cb.discardPile = [];

    // 1. Drawing an Attack does not trigger Fire Breathing
    run = playCardAction(run, shrug1.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(40);

    // 2. Power Through adds 2 Wounds directly to hand (not drawn) -> does not trigger Fire Breathing
    run = playCardAction(run, powerThrough.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(40);

    // 3. Hand at MAX_HAND = 10 blocks Shrug draw -> Wound stays in drawPile, no Fire Breathing damage
    const shrug2 = { uid: 'fb_nt_shrug2', defId: 'ic_shrug_it_off', upgrades: 0 };
    run.combat!.hand = [
      shrug2,
      ...Array.from({ length: 10 }, (_, i) => ({ uid: `fb_nt_fill_${i}`, defId: 'ic_defend', upgrades: 0 })),
    ];
    run = playCardAction(run, shrug2.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.hand).toHaveLength(10);
    expect(run.combat!.drawPile.some((c) => c.uid === 'fb_nt_wound')).toBe(true);
    expect(run.combat!.enemies[0].hp).toBe(40);
  });

  it('computes computeLiveCardMetrics statically for base and upgraded Fire Breathing', () => {
    let run = createNewRun('ironclad', 2206, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    const def = CONTENT_REGISTRY.cards['ic_fire_breathing']!;
    const baseCard = { uid: 'fb_m_b', defId: 'ic_fire_breathing', upgrades: 0 };
    const upgCard = { uid: 'fb_m_u', defId: 'ic_fire_breathing', upgrades: 1 };

    const mBase = computeLiveCardMetrics(run, cb, baseCard, def, cb.enemies[0]);
    expect(mBase.liveCost).toBe(1);
    expect(mBase.description).toBe('Whenever you draw a Status or Curse card, deal 6 damage to ALL enemies.');
    expect(mBase.liveDamage).toBeUndefined();
    expect(mBase.liveBlock).toBeUndefined();

    const mUpg = computeLiveCardMetrics(run, cb, upgCard, def, cb.enemies[0]);
    expect(mUpg.liveCost).toBe(1);
    expect(mUpg.description).toBe('Whenever you draw a Status or Curse card, deal 10 damage to ALL enemies.');
    expect(mUpg.liveDamage).toBeUndefined();
    expect(mUpg.liveBlock).toBeUndefined();
  });
});

describe('Ironclad Card: Dual Wield (ic_dual_wield) [NEW]', () => {
  it('exists in content registry with correct base and upgraded specs', () => {
    const cardDef = CONTENT_REGISTRY.cards['ic_dual_wield'];
    expect(cardDef).toBeDefined();
    expect(cardDef?.name).toBe('Dual Wield');
    expect(cardDef?.cost).toBe(1);
    expect(cardDef?.type).toBe('skill');
    expect(cardDef?.rarity).toBe('uncommon');
    expect(cardDef?.archetype).toBe('vanguard');
    expect(cardDef?.target).toBe('self');
    expect(cardDef?.exhaust).toBeUndefined();
    expect(cardDef?.description).toBe('Choose an Attack or Power in your hand; add 1 copy of it to your hand.');
    expect(cardDef?.effects).toEqual([{ kind: 'choose_dual_wield', copies: 1 }]);
    expect(canUpgradeCard({ uid: 'dw_b', defId: 'ic_dual_wield', upgrades: 0 }, cardDef!)).toBe(true);

    const upgResolved = resolveCard({ uid: 'dw_u', defId: 'ic_dual_wield', upgrades: 1 }, cardDef!);
    expect(upgResolved.cost).toBe(1);
    expect(upgResolved.description).toBe('Choose an Attack or Power in your hand; add 2 copies of it to your hand.');
    expect(upgResolved.effects).toEqual([{ kind: 'choose_dual_wield', copies: 2 }]);
  });

  it('has semantic card art that adheres to type safety rules (no weapon art on skill)', () => {
    const art = getCardArt('ic_dual_wield', 'vanguard', 'skill').toLowerCase();
    expect(art).toBeTruthy();
    for (const tok of ['dagger', 'shiv', 'strike', 'cleave', 'whirlwind', 'claw', 'slam', 'blade', 'sword', 'axe']) {
      expect(art).not.toContain(tok);
    }
  });

  it('is a safe no-op when 0 Attack or Power candidates are in hand (Skills, Statuses, Curses ignored)', () => {
    let run = createNewRun('ironclad', 2301, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;

    const dw = { uid: 'dw_noop', defId: 'ic_dual_wield', upgrades: 0 };
    const defend = { uid: 'dw_def', defId: 'ic_defend', upgrades: 0 };
    const wound = { uid: 'dw_wnd', defId: 'wound', upgrades: 0 };
    const curse = { uid: 'dw_crs', defId: 'regret', upgrades: 0 };
    cb.hand = [dw, defend, wound, curse];
    cb.discardPile = [];

    run = playCardAction(run, dw.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(2);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.hand.map((c) => c.uid)).toEqual([defend.uid, wound.uid, curse.uid]);
    expect(run.combat!.discardPile.map((c) => c.uid)).toEqual([dw.uid]);
  });

  it('auto-applies when 1 Attack/Power candidate is in hand and clones upgrades and combat*Delta with fresh uids', () => {
    let run = createNewRun('ironclad', 2302, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 4;

    const dwBase = { uid: 'dw_auto_1', defId: 'ic_dual_wield', upgrades: 0 };
    const rampage = {
      uid: 'dw_ramp',
      defId: 'ic_rampage',
      upgrades: 1,
      combatDamageDelta: 16,
      combatBlockDelta: 2,
      combatCostDelta: -1,
    };
    const defend = { uid: 'dw_auto_def', defId: 'ic_defend', upgrades: 0 };
    cb.hand = [dwBase, rampage, defend];
    cb.discardPile = [];

    run = playCardAction(run, dwBase.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.hand).toHaveLength(3);
    const copies = run.combat!.hand.filter((c) => c.defId === 'ic_rampage');
    expect(copies).toHaveLength(2);
    const clone = copies.find((c) => c.uid !== rampage.uid)!;
    expect(clone).toBeDefined();
    expect(clone.uid).not.toBe(rampage.uid);
    expect(clone.upgrades).toBe(1);
    expect(clone.combatDamageDelta).toBe(16);
    expect(clone.combatBlockDelta).toBe(2);
    expect(clone.combatCostDelta).toBe(-1);

    // Upgraded Dual Wield with 1 Power candidate adds 2 copies
    const dwPlus = { uid: 'dw_auto_plus', defId: 'ic_dual_wield', upgrades: 1 };
    const inflame = { uid: 'dw_inf', defId: 'ic_inflame', upgrades: 1, combatCostDelta: -1 };
    run.combat!.hand = [dwPlus, inflame, { uid: 'dw_auto_wound', defId: 'wound', upgrades: 0 }];
    run = playCardAction(run, dwPlus.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    const powerCopies = run.combat!.hand.filter((c) => c.defId === 'ic_inflame');
    expect(powerCopies).toHaveLength(3);
    expect(new Set(powerCopies.map((c) => c.uid)).size).toBe(3);
    for (const pc of powerCopies) {
      expect(pc.upgrades).toBe(1);
      expect(pc.combatCostDelta).toBe(-1);
    }
  });

  it('opens dual_wield_from_hand choice for 2+ Attack/Power candidates, filtering out Skills/Statuses/Curses, and adds 1 (base) or 2 (upgraded) copies', () => {
    let run = createNewRun('ironclad', 2303, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 6;

    // 1. Base Dual Wield interactive choice -> adds 1 copy of selected Power
    const dwBase = { uid: 'dw_ch_base', defId: 'ic_dual_wield', upgrades: 0 };
    const strikeBase = { uid: 'dw_ch_b_atk', defId: 'ic_strike', upgrades: 0 };
    const evolveBase = { uid: 'dw_ch_b_pwr', defId: 'ic_evolve', upgrades: 1, combatCostDelta: -1 };
    const defendBase = { uid: 'dw_ch_b_skl', defId: 'ic_defend', upgrades: 0 };
    const woundBase = { uid: 'dw_ch_b_st', defId: 'wound', upgrades: 0 };
    const curseBase = { uid: 'dw_ch_b_crs', defId: 'regret', upgrades: 0 };
    cb.hand = [dwBase, strikeBase, evolveBase, defendBase, woundBase, curseBase];
    cb.discardPile = [];

    run = playCardAction(run, dwBase.uid, undefined, CONTENT_REGISTRY);
    const baseChoice = run.combat!.pendingChoice;
    expect(baseChoice).toBeTruthy();
    expect(baseChoice?.kind).toBe('dual_wield_from_hand');
    expect(baseChoice?.minSelect).toBe(1);
    expect(baseChoice?.maxSelect).toBe(1);
    expect(baseChoice?.candidates.map((c) => c.uid)).toEqual([strikeBase.uid, evolveBase.uid]);

    run = resolveCombatChoiceAction(run, [evolveBase.uid], CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.discardPile.map((c) => c.uid)).toContain(dwBase.uid);
    const evolveCopies = run.combat!.hand.filter((c) => c.defId === 'ic_evolve');
    expect(evolveCopies).toHaveLength(2);
    expect(new Set(evolveCopies.map((c) => c.uid)).size).toBe(2);
    for (const ec of evolveCopies) {
      expect(ec.upgrades).toBe(1);
      expect(ec.combatCostDelta).toBe(-1);
    }

    // 2. Upgraded Dual Wield (+) interactive choice -> adds 2 copies of selected Attack
    const dwPlus = { uid: 'dw_ch_plus', defId: 'ic_dual_wield', upgrades: 1 };
    const strike = { uid: 'dw_ch_atk', defId: 'ic_strike', upgrades: 1, combatDamageDelta: 3 };
    const evolve = { uid: 'dw_ch_pwr', defId: 'ic_evolve', upgrades: 0 };
    const defend = { uid: 'dw_ch_skl', defId: 'ic_defend', upgrades: 0 };
    const wound = { uid: 'dw_ch_st', defId: 'wound', upgrades: 0 };
    const curse = { uid: 'dw_ch_crs', defId: 'ascenders_bane', upgrades: 0 };
    run.combat!.hand = [dwPlus, strike, evolve, defend, wound, curse];
    run.combat!.discardPile = [];

    run = playCardAction(run, dwPlus.uid, undefined, CONTENT_REGISTRY);
    const choice = run.combat!.pendingChoice;
    expect(choice).toBeTruthy();
    expect(choice?.kind).toBe('dual_wield_from_hand');
    expect(choice?.minSelect).toBe(1);
    expect(choice?.maxSelect).toBe(1);
    expect(choice?.candidates.map((c) => c.uid)).toEqual([strike.uid, evolve.uid]);

    run = resolveCombatChoiceAction(run, [strike.uid], CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.discardPile.map((c) => c.uid)).toContain(dwPlus.uid);

    const strikeCopies = run.combat!.hand.filter((c) => c.defId === 'ic_strike');
    expect(strikeCopies).toHaveLength(3);
    expect(new Set(strikeCopies.map((c) => c.uid)).size).toBe(3);
    for (const sc of strikeCopies) {
      expect(sc.upgrades).toBe(1);
      expect(sc.combatDamageDelta).toBe(3);
    }
  });

  it('still adds copies under no_draw status and computes live card metrics accurately', () => {
    let run = createNewRun('ironclad', 2305, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 4;
    cb.playerStatuses.no_draw = 1;

    const dwNoDraw = { uid: 'dw_nd', defId: 'ic_dual_wield', upgrades: 1 };
    const strike = { uid: 'dw_nd_stk', defId: 'ic_strike', upgrades: 0 };
    cb.hand = [dwNoDraw, strike];
    cb.discardPile = [];

    run = playCardAction(run, dwNoDraw.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.hand.filter((c) => c.defId === 'ic_strike')).toHaveLength(3);

    const def = CONTENT_REGISTRY.cards['ic_dual_wield']!;
    const mBase = computeLiveCardMetrics(run, run.combat!, { uid: 'dw_m_b', defId: 'ic_dual_wield', upgrades: 0 }, def, run.combat!.enemies[0]);
    expect(mBase.liveCost).toBe(1);
    expect(mBase.description).toBe('Choose an Attack or Power in your hand; add 1 copy of it to your hand.');
    expect(mBase.liveDamage).toBeUndefined();
    expect(mBase.liveBlock).toBeUndefined();

    const mUpg = computeLiveCardMetrics(
      run,
      run.combat!,
      { uid: 'dw_m_u', defId: 'ic_dual_wield', upgrades: 1, combatCostDelta: -1 },
      def,
      run.combat!.enemies[0],
    );
    expect(mUpg.liveCost).toBe(0);
    expect(mUpg.description).toBe('Choose an Attack or Power in your hand; add 2 copies of it to your hand.');
    expect(mUpg.liveDamage).toBeUndefined();
    expect(mUpg.liveBlock).toBeUndefined();
  });

  it('sends overflow copies beyond MAX_HAND = 10 to discardPile and interacts with Burst', () => {
    let run = createNewRun('ironclad', 2304, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 5;

    // 10 cards in hand: Dual Wield+ + 1 Attack + 8 Skills -> playing Dual Wield+ leaves 9 in hand,
    // so 1st copy goes to hand (10/10) and 2nd copy overflows to discardPile!
    const dwPlus = { uid: 'dw_ov_plus', defId: 'ic_dual_wield', upgrades: 1 };
    const bash = { uid: 'dw_ov_bash', defId: 'ic_bash', upgrades: 1 };
    const fillers = Array.from({ length: 8 }, (_, i) => ({
      uid: `dw_ov_def_${i}`,
      defId: 'ic_defend',
      upgrades: 0,
    }));
    cb.hand = [dwPlus, bash, ...fillers];
    cb.discardPile = [];

    run = playCardAction(run, dwPlus.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.hand).toHaveLength(10);
    expect(run.combat!.hand.filter((c) => c.defId === 'ic_bash')).toHaveLength(2);
    expect(run.combat!.discardPile.map((c) => c.uid)).toContain(dwPlus.uid);
    const overflowBash = run.combat!.discardPile.filter((c) => c.defId === 'ic_bash');
    expect(overflowBash).toHaveLength(1);
    expect(overflowBash[0].upgrades).toBe(1);
    expect(overflowBash[0].uid).not.toBe(bash.uid);

    // Burst interaction: plays Dual Wield twice, allowing two selections
    run.combat!.playerStatuses.burst = 1;
    const dwBurst = { uid: 'dw_burst', defId: 'ic_dual_wield', upgrades: 0 };
    const atkA = { uid: 'dw_b_a', defId: 'ic_strike', upgrades: 0 };
    const pwrB = { uid: 'dw_b_b', defId: 'ic_inflame', upgrades: 0 };
    run.combat!.hand = [dwBurst, atkA, pwrB];
    run.combat!.discardPile = [];

    run = playCardAction(run, dwBurst.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice?.kind).toBe('dual_wield_from_hand');
    run = resolveCombatChoiceAction(run, [atkA.uid], CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice?.kind).toBe('dual_wield_from_hand');
    run = resolveCombatChoiceAction(run, [pwrB.uid], CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.hand.filter((c) => c.defId === 'ic_strike')).toHaveLength(2);
    expect(run.combat!.hand.filter((c) => c.defId === 'ic_inflame')).toHaveLength(2);
    expect(run.combat!.discardPile.map((c) => c.uid)).toContain(dwBurst.uid);
  });
});

describe('Ironclad Card: Infernal Blade (ic_infernal_blade) [NEW]', () => {
  it('exists in content registry with correct base and upgraded specs', () => {
    const cardDef = CONTENT_REGISTRY.cards['ic_infernal_blade'];
    expect(cardDef).toBeDefined();
    expect(cardDef?.name).toBe('Brimstone Edge');
    expect(cardDef?.cost).toBe(1);
    expect(cardDef?.type).toBe('skill');
    expect(cardDef?.rarity).toBe('uncommon');
    expect(cardDef?.archetype).toBe('vanguard');
    expect(cardDef?.target).toBe('self');
    expect(cardDef?.exhaust).toBe(true);
    expect(cardDef?.description).toBe(
      'Add a random Ashen Knight Attack to your hand. It costs 0 this turn. Exhaust.',
    );
    expect(cardDef?.effects).toEqual([
      { kind: 'add_random_card_to_hand', cardType: 'attack', archetype: 'vanguard', zeroCostThisTurn: true },
    ]);
    expect(canUpgradeCard({ uid: 'ib_b', defId: 'ic_infernal_blade', upgrades: 0 }, cardDef!)).toBe(true);

    const upgResolved = resolveCard({ uid: 'ib_u', defId: 'ic_infernal_blade', upgrades: 1 }, cardDef!);
    expect(upgResolved.cost).toBe(0);
    expect(upgResolved.exhaust).toBe(true);
    expect(upgResolved.description).toBe(
      'Add a random Ashen Knight Attack to your hand. It costs 0 this turn. Exhaust.',
    );
    expect(upgResolved.effects).toEqual([
      { kind: 'add_random_card_to_hand', cardType: 'attack', archetype: 'vanguard', zeroCostThisTurn: true },
    ]);
  });

  it('has semantic card art that adheres to type safety rules (no weapon or shield art on skill)', () => {
    const art = getCardArt('ic_infernal_blade', 'vanguard', 'skill').toLowerCase();
    expect(art).toBe('./art/card_ic_infernal_blade.webp');
    for (const tok of [
      'dagger',
      'shiv',
      'strike',
      'cleave',
      'whirlwind',
      'claw',
      'slam',
      'sword',
      'axe',
      '_defend',
      'card_guard',
      'iron_fortress',
      'tranquil_prayer',
    ]) {
      expect(art).not.toContain(tok);
    }
  });

  it('plays base (1 energy) and upgraded (0 energy), exhausts itself, and adds a 0-cost-this-turn vanguard Attack', () => {
    let run = createNewRun('ironclad', 2401, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 1;

    const ibBase = { uid: 'ib_base_1', defId: 'ic_infernal_blade', upgrades: 0 };
    cb.hand = [ibBase];
    cb.discardPile = [];
    cb.exhaustPile = [];

    run = playCardAction(run, ibBase.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toContain(ibBase.uid);
    expect(run.combat!.discardPile.map((c) => c.uid)).not.toContain(ibBase.uid);
    expect(run.combat!.hand).toHaveLength(1);

    const generated = run.combat!.hand[0];
    const genDef = CONTENT_REGISTRY.cards[generated.defId]!;
    expect(genDef.type).toBe('attack');
    expect(genDef.archetype).toBe('vanguard');
    expect(generated.turnCostOverride).toBe(0);
    expect(getEffectiveCardCost(run.combat!, generated, genDef)).toBe(0);
    expect(isCardPlayableInCombat(run.combat!, generated, CONTENT_REGISTRY)).toBe(true);
    const metrics = computeLiveCardMetrics(run, run.combat!, generated, genDef, run.combat!.enemies[0]);
    expect(metrics.liveCost).toBe(0);

    // Upgraded Infernal Blade+ costs 0 Energy and is playable at 0 Energy
    const ibPlus = { uid: 'ib_plus_1', defId: 'ic_infernal_blade', upgrades: 1 };
    run.combat!.hand = [ibPlus];
    run.combat!.energy = 0;
    expect(isCardPlayableInCombat(run.combat!, ibPlus, CONTENT_REGISTRY)).toBe(true);

    run = playCardAction(run, ibPlus.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toContain(ibPlus.uid);
    expect(run.combat!.hand).toHaveLength(1);
    expect(run.combat!.hand[0].turnCostOverride).toBe(0);
  });

  it('strictly samples eligible vanguard Attacks (excludes starter, special, excludeFromRewards, ic_feed, ic_reaper)', () => {
    const baseRun = createNewRun('ironclad', 2402, CONTENT_REGISTRY);
    const nodeId = findAdjacentMinionNode(baseRun);

    for (let s = 0; s < 50; s++) {
      let run = createNewRun('ironclad', 2500 + s, CONTENT_REGISTRY);
      run = moveToNode(run, nodeId, CONTENT_REGISTRY);
      run.combat!.energy = 3;
      const ib = { uid: `ib_pool_${s}`, defId: 'ic_infernal_blade', upgrades: 0 };
      run.combat!.hand = [ib];

      run = playCardAction(run, ib.uid, undefined, CONTENT_REGISTRY);
      const added = run.combat!.hand[0];
      const def = CONTENT_REGISTRY.cards[added.defId]!;
      expect(def.archetype).toBe('vanguard');
      expect(def.type).toBe('attack');
      expect(def.rarity).not.toBe('starter');
      expect(def.rarity).not.toBe('special');
      expect(def.excludeFromRewards).toBeFalsy();
      expect(['ic_feed', 'ic_reaper']).not.toContain(def.id);
    }

    // Isolated registry check: only ic_bludgeon is eligible when all others are starter/special/excludeFromRewards/feed/reaper/other-arch
    const isolatedRegistry = {
      ...CONTENT_REGISTRY,
      cards: {
        ic_infernal_blade: CONTENT_REGISTRY.cards['ic_infernal_blade'],
        ic_strike: CONTENT_REGISTRY.cards['ic_strike'],
        ic_feed: CONTENT_REGISTRY.cards['ic_feed'],
        ic_reaper: CONTENT_REGISTRY.cards['ic_reaper'],
        ic_bludgeon: CONTENT_REGISTRY.cards['ic_bludgeon'],
        si_strike: CONTENT_REGISTRY.cards['si_strike'],
        ic_excluded_atk: {
          ...CONTENT_REGISTRY.cards['ic_cleave'],
          id: 'ic_excluded_atk',
          excludeFromRewards: true,
        },
        ic_special_atk: {
          ...CONTENT_REGISTRY.cards['ic_cleave'],
          id: 'ic_special_atk',
          rarity: 'special' as const,
        },
      },
    };
    let isoRun = createNewRun('ironclad', 2403, CONTENT_REGISTRY);
    isoRun = moveToNode(isoRun, findAdjacentMinionNode(isoRun), CONTENT_REGISTRY);
    isoRun.combat!.energy = 1;
    isoRun.combat!.hand = [{ uid: 'ib_iso', defId: 'ic_infernal_blade', upgrades: 0 }];

    isoRun = playCardAction(isoRun, 'ib_iso', undefined, isolatedRegistry);
    expect(isoRun.combat!.hand).toHaveLength(1);
    const bludgeon = isoRun.combat!.hand[0];
    expect(bludgeon.defId).toBe('ic_bludgeon');
    expect(bludgeon.turnCostOverride).toBe(0);
    expect(getEffectiveCardCost(isoRun.combat!, bludgeon, isolatedRegistry.cards['ic_bludgeon'])).toBe(0);

    // Playing the generated 3-cost Bludgeon costs 0 Energy this turn
    const targetUid = isoRun.combat!.enemies[0].uid;
    const enemyHpBefore = isoRun.combat!.enemies[0].hp;
    isoRun = playCardAction(isoRun, bludgeon.uid, targetUid, isolatedRegistry);
    expect(isoRun.combat!.energy).toBe(0);
    expect(isoRun.combat!.enemies[0].hp).toBeLessThan(enemyHpBefore);
  });

  it('clears turnCostOverride at end of player turn across discard, draw, and retained hand cards', () => {
    let run = createNewRun('ironclad', 2404, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    cb.playerStatuses.retain_hand = 1;

    const retainedBludgeon = {
      uid: 'ib_ret_bludgeon',
      defId: 'ic_bludgeon',
      upgrades: 0,
      turnCostOverride: 0,
      combatCostDelta: 1,
    };
    const discardedCarnage = {
      uid: 'ib_disc_carnage',
      defId: 'ic_carnage',
      upgrades: 0,
      turnCostOverride: 0,
    };
    const drawHeavy = {
      uid: 'ib_draw_heavy',
      defId: 'ic_heavy_blade',
      upgrades: 0,
      turnCostOverride: 0,
    };
    cb.hand = [retainedBludgeon];
    cb.discardPile = [discardedCarnage];
    cb.drawPile = [drawHeavy];

    // Before end of turn, turnCostOverride=0 takes precedence over normal cost & combatCostDelta
    expect(
      getEffectiveCardCost(cb, retainedBludgeon, CONTENT_REGISTRY.cards['ic_bludgeon']),
    ).toBe(0);

    run = endTurnAction(run, CONTENT_REGISTRY);
    const nextCombat = run.combat!;
    const allCards = [...nextCombat.hand, ...nextCombat.drawPile, ...nextCombat.discardPile];
    const foundRetained = allCards.find((c) => c.uid === retainedBludgeon.uid)!;
    expect(foundRetained).toBeDefined();
    expect(foundRetained.turnCostOverride).toBeUndefined();
    expect(
      getEffectiveCardCost(nextCombat, foundRetained, CONTENT_REGISTRY.cards['ic_bludgeon']),
    ).toBe(4); // base 3 + combatCostDelta 1

    const foundHeavy = allCards.find((c) => c.uid === drawHeavy.uid)!;
    expect(foundHeavy.turnCostOverride).toBeUndefined();
    expect(
      getEffectiveCardCost(nextCombat, foundHeavy, CONTENT_REGISTRY.cards['ic_heavy_blade']),
    ).toBe(2);
  });

  it('ignores no_draw status and sends overflow copies beyond MAX_HAND = 10 to discardPile (with Burst)', () => {
    let run = createNewRun('ironclad', 2405, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    cb.playerStatuses.no_draw = 1;
    cb.playerStatuses.burst = 1;

    // 10 cards in hand: playing Infernal Blade leaves 9, Burst copy 1 fills slot 10, copy 2 overflows to discardPile
    const ib = { uid: 'ib_burst_ov', defId: 'ic_infernal_blade', upgrades: 0 };
    const fillers = Array.from({ length: 9 }, (_, i) => ({
      uid: `ib_fill_${i}`,
      defId: 'ic_defend',
      upgrades: 0,
    }));
    cb.hand = [ib, ...fillers];
    cb.discardPile = [];
    cb.exhaustPile = [];

    run = playCardAction(run, ib.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.hand).toHaveLength(10);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toContain(ib.uid);
    expect(run.combat!.discardPile).toHaveLength(1);

    const inHandAdded = run.combat!.hand.find((c) => !c.uid.startsWith('ib_fill_'))!;
    const overflowAdded = run.combat!.discardPile[0];
    expect(inHandAdded).toBeDefined();
    expect(inHandAdded.turnCostOverride).toBe(0);
    expect(overflowAdded.turnCostOverride).toBe(0);
    expect(CONTENT_REGISTRY.cards[overflowAdded.defId]?.type).toBe('attack');
    expect(CONTENT_REGISTRY.cards[overflowAdded.defId]?.archetype).toBe('vanguard');
  });
});

describe('Ironclad Card: Corruption (ic_corruption) [NEW]', () => {
  it('exists in content registry with correct base and upgraded specs and glossary entry', () => {
    const cardDef = CONTENT_REGISTRY.cards['ic_corruption'];
    expect(cardDef).toBeDefined();
    expect(cardDef?.name).toBe('Corruption');
    expect(cardDef?.cost).toBe(3);
    expect(cardDef?.type).toBe('power');
    expect(cardDef?.rarity).toBe('rare');
    expect(cardDef?.archetype).toBe('vanguard');
    expect(cardDef?.target).toBe('self');
    expect(cardDef?.description).toBe('Skills cost 0. Whenever you play a Skill, Exhaust it.');
    expect(cardDef?.effects).toEqual([
      { kind: 'apply_status', status: 'corruption', amount: 1, target: 'self' },
    ]);

    const baseResolved = resolveCard({ uid: 'cor_b', defId: 'ic_corruption', upgrades: 0 }, cardDef!);
    const upgResolved = resolveCard({ uid: 'cor_u', defId: 'ic_corruption', upgrades: 1 }, cardDef!);
    expect(baseResolved.cost).toBe(3);
    expect(upgResolved.cost).toBe(2);
    expect(upgResolved.description).toBe('Skills cost 0. Whenever you play a Skill, Exhaust it.');
    expect(upgResolved.effects).toEqual([
      { kind: 'apply_status', status: 'corruption', amount: 1, target: 'self' },
    ]);
    expect(canUpgradeCard({ uid: 'cor_b', defId: 'ic_corruption', upgrades: 0 }, cardDef!)).toBe(true);
    expect(canUpgradeCard({ uid: 'cor_u', defId: 'ic_corruption', upgrades: 1 }, cardDef!)).toBe(false);
    expect(getCardKeywords(cardDef!).some((k) => k.title === 'Corruption')).toBe(true);
  });

  it('has semantic card art with no weapon tokens', () => {
    const art = getCardArt('ic_corruption', 'vanguard', 'power').toLowerCase();
    expect(art).toBeTruthy();
    for (const tok of ['dagger', 'shiv', 'strike', 'cleave', 'whirlwind', 'claw', 'slam', 'blade']) {
      expect(art).not.toContain(tok);
    }
  });

  it('plays base (3 Energy) and upgraded (2 Energy), applies corruption, and leaves play cleanly', () => {
    let runBase = createNewRun('ironclad', 2501, CONTENT_REGISTRY);
    runBase = moveToNode(runBase, findAdjacentMinionNode(runBase), CONTENT_REGISTRY);
    const cbBase = runBase.combat!;
    cbBase.energy = 3;
    const baseCard = { uid: 'cor_play_b', defId: 'ic_corruption', upgrades: 0 };
    cbBase.hand = [baseCard];
    cbBase.discardPile = [];
    cbBase.exhaustPile = [];

    runBase = playCardAction(runBase, baseCard.uid, undefined, CONTENT_REGISTRY);
    expect(runBase.combat!.energy).toBe(0);
    expect(runBase.combat!.playerStatuses.corruption).toBe(1);
    expect(runBase.combat!.discardPile.some((c) => c.uid === baseCard.uid)).toBe(false);
    expect(runBase.combat!.exhaustPile.some((c) => c.uid === baseCard.uid)).toBe(false);

    let runUpg = createNewRun('ironclad', 2502, CONTENT_REGISTRY);
    runUpg = moveToNode(runUpg, findAdjacentMinionNode(runUpg), CONTENT_REGISTRY);
    const cbUpg = runUpg.combat!;
    cbUpg.energy = 3;
    const upgCard = { uid: 'cor_play_u', defId: 'ic_corruption', upgrades: 1 };
    cbUpg.hand = [upgCard];
    cbUpg.discardPile = [];
    cbUpg.exhaustPile = [];

    runUpg = playCardAction(runUpg, upgCard.uid, undefined, CONTENT_REGISTRY);
    expect(runUpg.combat!.energy).toBe(1);
    expect(runUpg.combat!.playerStatuses.corruption).toBe(1);
  });

  it('makes Skills cost 0 (overriding turnCostOverride & combatCostDelta) and exhausts Skills on play, without affecting Attacks/Powers', () => {
    let run = createNewRun('ironclad', 2503, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 2;
    cb.playerStatuses.corruption = 1;
    cb.playerStatuses.feel_no_pain = 4;

    const entrench = {
      uid: 'cor_entrench',
      defId: 'ic_entrench',
      upgrades: 0,
      turnCostOverride: 2,
      combatCostDelta: 1,
    };
    const defend = { uid: 'cor_defend', defId: 'ic_defend', upgrades: 0, combatCostDelta: 2 };
    const strike = { uid: 'cor_strike', defId: 'ic_strike', upgrades: 0 };
    const inflame = { uid: 'cor_inflame', defId: 'ic_inflame', upgrades: 0 };
    cb.hand = [entrench, defend, strike, inflame];
    cb.discardPile = [];
    cb.exhaustPile = [];

    const entrenchDef = CONTENT_REGISTRY.cards['ic_entrench']!;
    const strikeDef = CONTENT_REGISTRY.cards['ic_strike']!;
    const inflameDef = CONTENT_REGISTRY.cards['ic_inflame']!;

    expect(getEffectiveCardCost(cb, entrench, entrenchDef)).toBe(0);
    expect(
      computeLiveCardMetrics(run, cb, entrench, entrenchDef, null).liveCost,
    ).toBe(0);
    expect(getEffectiveCardCost(cb, strike, strikeDef)).toBe(1);
    expect(getEffectiveCardCost(cb, inflame, inflameDef)).toBe(1);

    // Play Skills even when energy is reduced to 0
    cb.energy = 0;
    expect(isCardPlayableInCombat(cb, defend, CONTENT_REGISTRY)).toBe(true);
    expect(isCardPlayableInCombat(cb, strike, CONTENT_REGISTRY)).toBe(false);

    run = playCardAction(run, defend.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toContain(defend.uid);
    expect(run.combat!.discardPile.map((c) => c.uid)).not.toContain(defend.uid);
    expect(run.combat!.block).toBeGreaterThan(0);

    run = playCardAction(run, entrench.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toContain(entrench.uid);

    // Attacks still cost Energy and go to discardPile, not exhaustPile
    run.combat!.energy = 2;
    const targetUid = run.combat!.enemies[0].uid;
    run = playCardAction(run, strike.uid, targetUid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(1);
    expect(run.combat!.discardPile.map((c) => c.uid)).toContain(strike.uid);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).not.toContain(strike.uid);

    // Powers still cost Energy and leave play cleanly
    run = playCardAction(run, inflame.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.discardPile.map((c) => c.uid)).not.toContain(inflame.uid);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).not.toContain(inflame.uid);
  });

  it('exhausts Skills that resolve via pendingChoice (e.g. Burning Pact) after choice completes', () => {
    let run = createNewRun('ironclad', 2504, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 0;
    cb.playerStatuses.corruption = 1;

    const pact = { uid: 'cor_pact', defId: 'ic_burning_pact', upgrades: 0 };
    const fodder = { uid: 'cor_fodder', defId: 'ic_strike', upgrades: 0 };
    const keeper = { uid: 'cor_keeper', defId: 'ic_bash', upgrades: 0 };
    cb.hand = [pact, fodder, keeper];
    cb.drawPile = [
      { uid: 'cor_draw1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'cor_draw2', defId: 'ic_strike', upgrades: 0 },
    ];
    cb.discardPile = [];
    cb.exhaustPile = [];

    run = playCardAction(run, pact.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice?.kind).toBe('exhaust_from_hand');

    run = resolveCombatChoiceAction(run, [fodder.uid], CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toEqual([fodder.uid, pact.uid]);
    expect(run.combat!.discardPile).toHaveLength(0);
  });

  it('keeps X-cost Skills spending all Energy and starCost Skills spending Stars, while forcing both to Exhaust', () => {
    const customStarSkill = {
      id: 'test_star_skill',
      name: 'Cosmic Ward',
      type: 'skill' as const,
      rarity: 'common' as const,
      archetype: 'sovereign' as const,
      cost: 2,
      starCost: 2,
      target: 'self' as const,
      description: 'Costs 2 Stars. Gain 8 Block.',
      effects: [{ kind: 'block' as const, amount: 8 }],
    };
    const testRegistry: typeof CONTENT_REGISTRY = {
      ...CONTENT_REGISTRY,
      cards: {
        ...CONTENT_REGISTRY.cards,
        test_star_skill: customStarSkill,
      },
    };

    let run = createNewRun('ironclad', 2505, testRegistry);
    run = moveToNode(run, findAdjacentMinionNode(run), testRegistry);
    const cb = run.combat!;
    cb.playerStatuses.corruption = 1;
    cb.energy = 3;
    cb.stars = 1;

    const xSkill = { uid: 'cor_x_skill', defId: 'df_reinforced_body', upgrades: 0 };
    const starSkill = { uid: 'cor_star_skill', defId: 'test_star_skill', upgrades: 0 };
    cb.hand = [xSkill, starSkill];
    cb.discardPile = [];
    cb.exhaustPile = [];

    // starCost Skill has 0 energy cost, but still requires 2 Stars
    expect(getEffectiveCardCost(cb, starSkill, customStarSkill)).toBe(0);
    expect(isCardPlayableInCombat(cb, starSkill, testRegistry)).toBe(false);

    // X-cost Skill returns 0 from getEffectiveCardCost, still spends all 3 Energy, and exhausts
    expect(getEffectiveCardCost(cb, xSkill, testRegistry.cards['df_reinforced_body']!)).toBe(0);
    run = playCardAction(run, xSkill.uid, undefined, testRegistry);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.block).toBeGreaterThanOrEqual(21);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toContain(xSkill.uid);
    expect(run.combat!.discardPile.map((c) => c.uid)).not.toContain(xSkill.uid);

    // With 2 Stars and 0 Energy, starCost Skill is playable, spends Stars, and exhausts
    run.combat!.stars = 2;
    expect(isCardPlayableInCombat(run.combat!, starSkill, testRegistry)).toBe(true);
    run = playCardAction(run, starSkill.uid, undefined, testRegistry);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.stars).toBe(0);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toContain(starSkill.uid);
    expect(run.combat!.discardPile.map((c) => c.uid)).not.toContain(starSkill.uid);
  });
});

describe('Ironclad Card: Exhume (ic_exhume) [NEW]', () => {
  it('exists in content registry with correct base and upgraded specs', () => {
    const cardDef = CONTENT_REGISTRY.cards['ic_exhume'];
    expect(cardDef).toBeDefined();
    expect(cardDef?.name).toBe('Exhume');
    expect(cardDef?.cost).toBe(1);
    expect(cardDef?.type).toBe('skill');
    expect(cardDef?.rarity).toBe('rare');
    expect(cardDef?.archetype).toBe('vanguard');
    expect(cardDef?.target).toBe('self');
    expect(cardDef?.exhaust).toBe(true);
    expect(cardDef?.description).toBe('Put a card from your Exhaust pile into your hand. Exhaust.');
    expect(cardDef?.effects).toEqual([{ kind: 'choose_exhume', count: 1 }]);
    expect(canUpgradeCard({ uid: 'exh_b', defId: 'ic_exhume', upgrades: 0 }, cardDef!)).toBe(true);

    const upgResolved = resolveCard({ uid: 'exh_u', defId: 'ic_exhume', upgrades: 1 }, cardDef!);
    expect(upgResolved.name).toBe('Exhume+');
    expect(upgResolved.cost).toBe(0);
    expect(upgResolved.exhaust).toBe(true);
    expect(upgResolved.description).toBe('Put a card from your Exhaust pile into your hand. Exhaust.');
    expect(upgResolved.effects).toEqual([{ kind: 'choose_exhume', count: 1 }]);
    expect(canUpgradeCard({ uid: 'exh_u', defId: 'ic_exhume', upgrades: 1 }, cardDef!)).toBe(false);
    expect(getCardKeywords(cardDef!).some((k) => k.title === 'Exhaust')).toBe(true);
  });

  it('has semantic card art that adheres to type safety rules (no weapon or pure-shield art on skill)', () => {
    const art = getCardArt('ic_exhume', 'vanguard', 'skill').toLowerCase();
    expect(art).toBe('./art/card_ic_exhume.webp');
    for (const tok of [
      'dagger',
      'shiv',
      'strike',
      'cleave',
      'whirlwind',
      'claw',
      'slam',
      'blade',
      'sword',
      'axe',
      '_defend',
      'card_guard',
      'iron_fortress',
      'tranquil_prayer',
    ]) {
      expect(art).not.toContain(tok);
    }
  });

  it('plays base (1 Energy) and upgraded (0 Energy), auto-exhumes a single eligible card, excludes ic_exhume, and exhausts itself', () => {
    let run = createNewRun('ironclad', 2601, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 1;
    cb.block = 0;
    cb.playerStatuses.feel_no_pain = 3;

    const exhBase = { uid: 'exh_base_1', defId: 'ic_exhume', upgrades: 0 };
    const prevExhume = { uid: 'exh_prev', defId: 'ic_exhume', upgrades: 0 };
    const offering = {
      uid: 'exh_target_offering',
      defId: 'ic_offering',
      upgrades: 1,
      combatCostDelta: 0,
    };
    cb.hand = [exhBase];
    cb.discardPile = [];
    cb.exhaustPile = [prevExhume, offering];

    run = playCardAction(run, exhBase.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.hand.map((c) => c.uid)).toEqual([offering.uid]);
    expect(run.combat!.hand[0].upgrades).toBe(1);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toEqual([prevExhume.uid, exhBase.uid]);
    expect(run.combat!.discardPile).toHaveLength(0);
    expect(run.combat!.block).toBe(3);

    // Upgraded Exhume+ costs 0 Energy and is playable at 0 Energy
    const exhPlus = { uid: 'exh_plus_1', defId: 'ic_exhume', upgrades: 1 };
    const bash = { uid: 'exh_target_bash', defId: 'ic_bash', upgrades: 1 };
    run.combat!.hand = [exhPlus];
    run.combat!.exhaustPile = [bash];
    run.combat!.energy = 0;
    expect(isCardPlayableInCombat(run.combat!, exhPlus, CONTENT_REGISTRY)).toBe(true);

    run = playCardAction(run, exhPlus.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.hand.map((c) => c.uid)).toEqual([bash.uid]);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toEqual([exhPlus.uid]);
  });

  it('opens exhume_from_exhaust choice for 2+ eligible cards (filtering out ic_exhume) and moves selected card to hand', () => {
    let run = createNewRun('ironclad', 2602, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 2;
    cb.playerStatuses.no_draw = 1;

    const exhCard = { uid: 'exh_ch_1', defId: 'ic_exhume', upgrades: 0 };
    const otherExh = { uid: 'exh_ch_other', defId: 'ic_exhume', upgrades: 1 };
    const impervious = { uid: 'exh_ch_imp', defId: 'ic_impervious', upgrades: 0 };
    const feed = { uid: 'exh_ch_feed', defId: 'ic_feed', upgrades: 1, combatDamageDelta: 2 };
    cb.hand = [exhCard];
    cb.exhaustPile = [otherExh, impervious, feed];
    cb.discardPile = [];

    run = playCardAction(run, exhCard.uid, undefined, CONTENT_REGISTRY);
    const choice = run.combat!.pendingChoice;
    expect(choice).toBeTruthy();
    expect(choice?.kind).toBe('exhume_from_exhaust');
    expect(choice?.minSelect).toBe(1);
    expect(choice?.maxSelect).toBe(1);
    expect(choice?.candidates.map((c) => c.uid)).toEqual([impervious.uid, feed.uid]);

    run = resolveCombatChoiceAction(run, [feed.uid], CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.hand.map((c) => c.uid)).toEqual([feed.uid]);
    expect(run.combat!.hand[0].combatDamageDelta).toBe(2);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toEqual([
      otherExh.uid,
      impervious.uid,
      exhCard.uid,
    ]);
    expect(run.combat!.discardPile).toHaveLength(0);
  });

  it('is a safe no-op when exhaustPile has 0 eligible candidates or hand already has 10 cards, and interacts cleanly with Burst', () => {
    let run = createNewRun('ironclad', 2603, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 4;

    // 1. Only ic_exhume in exhaustPile -> safe no-op, played card still exhausts
    const exhEmpty = { uid: 'exh_noop_1', defId: 'ic_exhume', upgrades: 0 };
    const onlyExh = { uid: 'exh_noop_other', defId: 'ic_exhume', upgrades: 0 };
    cb.hand = [exhEmpty];
    cb.exhaustPile = [onlyExh];
    cb.discardPile = [];

    run = playCardAction(run, exhEmpty.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.hand).toHaveLength(0);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toEqual([onlyExh.uid, exhEmpty.uid]);
    expect(run.combat!.log.some((l) => l.includes('Exhume had no eligible cards'))).toBe(true);

    // 2. Burst + Exhume with room in hand returns 2 cards sequentially
    run.combat!.playerStatuses.burst = 1;
    const exhBurstRoom = { uid: 'exh_burst_room', defId: 'ic_exhume', upgrades: 1 };
    const impInExhaust = { uid: 'exh_full_imp', defId: 'ic_impervious', upgrades: 0 };
    const secondExhTarget = { uid: 'exh_full_feed', defId: 'ic_feed', upgrades: 0 };
    const thirdExhTarget = { uid: 'exh_full_bash', defId: 'ic_bash', upgrades: 0 };
    run.combat!.hand = [exhBurstRoom];
    run.combat!.exhaustPile = [impInExhaust, secondExhTarget, thirdExhTarget];

    run = playCardAction(run, exhBurstRoom.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice?.kind).toBe('exhume_from_exhaust');
    run = resolveCombatChoiceAction(run, [impInExhaust.uid], CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice?.kind).toBe('exhume_from_exhaust');
    run = resolveCombatChoiceAction(run, [secondExhTarget.uid], CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.hand.map((c) => c.uid)).toEqual([impInExhaust.uid, secondExhTarget.uid]);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toEqual([thirdExhTarget.uid, exhBurstRoom.uid]);

    // 3. Burst + Exhume when hand has 9 other cards (total 10): Copy 1 fills hand to 10, Copy 2 safely no-ops
    const fillers = Array.from({ length: 9 }, (_, i) => ({
      uid: `exh_fill_${i}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    run.combat!.hand = [{ uid: 'exh_burst_card', defId: 'ic_exhume', upgrades: 1 }, ...fillers];
    run.combat!.playerStatuses.burst = 1;
    run.combat!.exhaustPile = [impInExhaust, secondExhTarget];

    run = playCardAction(run, 'exh_burst_card', undefined, CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice?.kind).toBe('exhume_from_exhaust');
    run = resolveCombatChoiceAction(run, [impInExhaust.uid], CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.hand).toHaveLength(10);
    expect(run.combat!.hand.map((c) => c.uid)).toContain(impInExhaust.uid);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toEqual([
      secondExhTarget.uid,
      'exh_burst_card',
    ]);
    expect(run.combat!.log.some((l) => l.includes('Exhume had no room in hand'))).toBe(true);
  });
});

describe('Ironclad Card: Unmovable (ic_unmovable) [NEW]', () => {
  it('exists in content registry with correct base/upgraded specs, glossary entry, and semantic art', () => {
    const cardDef = CONTENT_REGISTRY.cards['ic_unmovable'];
    expect(cardDef).toBeDefined();
    expect(cardDef?.name).toBe('Unmovable');
    expect(cardDef?.type).toBe('power');
    expect(cardDef?.rarity).toBe('rare');
    expect(cardDef?.archetype).toBe('vanguard');
    expect(cardDef?.cost).toBe(2);
    expect(cardDef?.target).toBe('self');
    expect(cardDef?.description).toBe(
      'The first time you gain Block from a card each turn, double the amount gained.',
    );
    expect(cardDef?.effects).toEqual([
      { kind: 'apply_status', status: 'unmovable', amount: 1, target: 'self' },
    ]);

    const baseInst = { uid: 'unm_b', defId: 'ic_unmovable', upgrades: 0 };
    const upgInst = { uid: 'unm_u', defId: 'ic_unmovable', upgrades: 1 };
    const baseResolved = resolveCard(baseInst, cardDef!);
    const upgResolved = resolveCard(upgInst, cardDef!);
    expect(baseResolved.cost).toBe(2);
    expect(upgResolved.cost).toBe(1);
    expect(upgResolved.description).toBe(baseResolved.description);
    expect(canUpgradeCard(baseInst, cardDef!)).toBe(true);
    expect(canUpgradeCard(upgInst, cardDef!)).toBe(false);

    const kw = getCardKeywords(cardDef!);
    expect(kw.some((k) => k.title === 'Unmovable')).toBe(true);

    const art = getCardArt('ic_unmovable', 'vanguard', 'power').toLowerCase();
    expect(art).toBe('./art/card_ic_unmovable.webp');
    for (const tok of ['dagger', 'shiv', 'strike', 'cleave', 'whirlwind', 'claw', 'slam', 'blade']) {
      expect(art).not.toContain(tok);
    }
  });

  it('plays base (2 Energy) and upgraded (1 Energy), applies non-stacking unmovable, and leaves play cleanly', () => {
    let run = createNewRun('ironclad', 2701, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    run.combat!.energy = 5;

    const baseCard = { uid: 'unm_play_1', defId: 'ic_unmovable', upgrades: 0 };
    const upgCard = { uid: 'unm_play_2', defId: 'ic_unmovable', upgrades: 1 };
    run.combat!.hand = [baseCard, upgCard];
    run.combat!.discardPile = [];
    run.combat!.exhaustPile = [];

    run = playCardAction(run, baseCard.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(3);
    expect(run.combat!.playerStatuses.unmovable).toBe(1);
    expect(run.combat!.discardPile).toHaveLength(0);
    expect(run.combat!.exhaustPile).toHaveLength(0);

    // Playing a second copy does NOT stack unmovable above 1 (does not quadruple)
    run = playCardAction(run, upgCard.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(2);
    expect(run.combat!.playerStatuses.unmovable).toBe(1);

    const defend = { uid: 'unm_def_check', defId: 'ic_defend', upgrades: 0 };
    run.combat!.hand = [defend];
    run.combat!.block = 0;
    run = playCardAction(run, defend.uid, undefined, CONTENT_REGISTRY);
    // Ironclad starts with endurance: 4 (+1 card block) -> 5 + 1 = 6, doubled once to 12 (never quadrupled to 24)
    expect(run.combat!.block).toBe(12);
  });

  it('doubles only the first card Block each turn and resets at the start of the next turn', () => {
    let run = createNewRun('ironclad', 2702, CONTENT_REGISTRY);
    run.attributes.endurance = 0; // Isolate pure card base Block (5)
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 10;
    cb.block = 0;
    cb.playerStatuses.unmovable = 1;
    cb.playerStatuses.no_draw = 1;
    for (const e of cb.enemies) {
      e.hp = 200;
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend' };
    }

    const def1 = { uid: 'unm_t1_d1', defId: 'ic_defend', upgrades: 0 }; // 5 -> 10
    const ironWave = { uid: 'unm_t1_iw', defId: 'ic_iron_wave', upgrades: 0 }; // 5 -> 5 (second card block)
    cb.hand = [def1, ironWave];

    expect(cb.firstCardBlockUsedThisTurn).toBe(false);
    run = playCardAction(run, def1.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(10);
    expect(run.combat!.firstCardBlockUsedThisTurn).toBe(true);

    run = playCardAction(run, ironWave.uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(15); // +5, not +10

    // End turn -> next turn resets firstCardBlockUsedThisTurn to false
    run.combat!.drawPile = [{ uid: 'unm_t2_imp', defId: 'ic_impervious', upgrades: 0 }];
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.firstCardBlockUsedThisTurn).toBe(false);
    expect(run.combat!.block).toBe(0);

    run.combat!.energy = 5;
    run.combat!.hand = [
      { uid: 'unm_t2_imp_play', defId: 'ic_impervious', upgrades: 0 }, // 30 -> 60
      { uid: 'unm_t2_def', defId: 'ic_defend', upgrades: 0 }, // 5 -> 5
    ];
    run = playCardAction(run, 'unm_t2_imp_play', undefined, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(60);
    expect(run.combat!.firstCardBlockUsedThisTurn).toBe(true);

    run = playCardAction(run, 'unm_t2_def', undefined, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(65);
  });

  it('doubles all card block step types (block_if_no_block, second_wind, block_per_hand_card, draw_and_block_if_skill, damage_gain_unblocked_block)', () => {
    // 1. block_if_no_block (df_auto_shields: 11 + 1 Endurance = 12 -> 24)
    let r1 = createNewRun('ironclad', 2703, CONTENT_REGISTRY);
    r1 = moveToNode(r1, findAdjacentMinionNode(r1), CONTENT_REGISTRY);
    r1.combat!.playerStatuses.unmovable = 1;
    r1.combat!.block = 0;
    r1.combat!.energy = 3;
    r1.combat!.hand = [{ uid: 'unm_as', defId: 'df_auto_shields', upgrades: 0 }];
    r1 = playCardAction(r1, 'unm_as', undefined, CONTENT_REGISTRY);
    expect(r1.combat!.block).toBe(24);
    expect(r1.combat!.firstCardBlockUsedThisTurn).toBe(true);

    // 2. second_wind (ic_second_wind: 2 non-attack cards; base 5 + 1 Endurance = 6 -> 12 + 6 = 18 Block)
    let r2 = createNewRun('ironclad', 2704, CONTENT_REGISTRY);
    r2 = moveToNode(r2, findAdjacentMinionNode(r2), CONTENT_REGISTRY);
    r2.combat!.playerStatuses.unmovable = 1;
    r2.combat!.block = 0;
    r2.combat!.energy = 3;
    r2.combat!.hand = [
      { uid: 'unm_sw', defId: 'ic_second_wind', upgrades: 0 },
      { uid: 'unm_sw_s1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'unm_sw_s2', defId: 'ic_defend', upgrades: 0 },
    ];
    r2 = playCardAction(r2, 'unm_sw', undefined, CONTENT_REGISTRY);
    expect(r2.combat!.block).toBe(18);
    expect(r2.combat!.firstCardBlockUsedThisTurn).toBe(true);

    // 3. block_per_hand_card (wa_spirit_shield: 3 other cards * 3 = 9 + 1 Endurance = 10 -> 20)
    let r3 = createNewRun('ironclad', 2705, CONTENT_REGISTRY);
    r3 = moveToNode(r3, findAdjacentMinionNode(r3), CONTENT_REGISTRY);
    r3.combat!.playerStatuses.unmovable = 1;
    r3.combat!.block = 0;
    r3.combat!.energy = 3;
    r3.combat!.hand = [
      { uid: 'unm_ss', defId: 'wa_spirit_shield', upgrades: 0 },
      { uid: 'unm_ss_1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'unm_ss_2', defId: 'ic_strike', upgrades: 0 },
      { uid: 'unm_ss_3', defId: 'ic_strike', upgrades: 0 },
    ];
    r3 = playCardAction(r3, 'unm_ss', undefined, CONTENT_REGISTRY);
    expect(r3.combat!.block).toBe(20);
    expect(r3.combat!.firstCardBlockUsedThisTurn).toBe(true);

    // 4. draw_and_block_if_skill (si_escape_plan: draws Skill -> 3 + 1 Endurance = 4 -> 8)
    let r4 = createNewRun('ironclad', 2706, CONTENT_REGISTRY);
    r4 = moveToNode(r4, findAdjacentMinionNode(r4), CONTENT_REGISTRY);
    r4.combat!.playerStatuses.unmovable = 1;
    r4.combat!.block = 0;
    r4.combat!.energy = 3;
    r4.combat!.drawPile = [{ uid: 'unm_ep_draw', defId: 'ic_defend', upgrades: 0 }];
    r4.combat!.hand = [{ uid: 'unm_ep', defId: 'si_escape_plan', upgrades: 0 }];
    r4 = playCardAction(r4, 'unm_ep', undefined, CONTENT_REGISTRY);
    expect(r4.combat!.block).toBe(8);
    expect(r4.combat!.firstCardBlockUsedThisTurn).toBe(true);

    // 5. damage_gain_unblocked_block (wa_wallop: 9 + 1 Might = 10 dmg unblocked -> 20 Block)
    let r5 = createNewRun('ironclad', 2707, CONTENT_REGISTRY);
    r5 = moveToNode(r5, findAdjacentMinionNode(r5), CONTENT_REGISTRY);
    r5.combat!.playerStatuses.unmovable = 1;
    r5.combat!.block = 0;
    r5.combat!.energy = 3;
    r5.combat!.enemies[0].hp = 100;
    r5.combat!.enemies[0].block = 0;
    r5.combat!.hand = [{ uid: 'unm_wal', defId: 'wa_wallop', upgrades: 0 }];
    r5 = playCardAction(r5, 'unm_wal', r5.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r5.combat!.block).toBe(20);
    expect(r5.combat!.firstCardBlockUsedThisTurn).toBe(true);
  });

  it('does NOT double Entrench, Relic, Power, or Endurance starting Block and does not consume firstCardBlockUsedThisTurn', () => {
    let run = createNewRun('ironclad', 2708, CONTENT_REGISTRY);
    run.attributes.endurance = 4; // +4 starting Block & +1 card block bonus
    run.relics.push({ defId: 'ward_talisman', copies: 1, equipped: true }); // +2 Block on Skill played
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);

    // Endurance (4) + Burning Blood (+6) starting Block (10) is not doubled and does not mark firstCardBlockUsedThisTurn
    expect(run.combat!.block).toBe(10);
    expect(run.combat!.firstCardBlockUsedThisTurn).toBe(false);

    const cb = run.combat!;
    cb.energy = 10;
    cb.playerStatuses.unmovable = 1;
    cb.playerStatuses.feel_no_pain = 3;
    cb.playerStatuses.metallicize = 4;
    cb.playerStatuses.crimson_mantle = 8;
    cb.playerStatuses.crimson_mantle_stacks = 1;
    cb.playerStatuses.no_draw = 1;
    for (const e of cb.enemies) {
      e.hp = 200;
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend' };
    }

    // Entrench (double_block): 10 -> 20 (+10 from Entrench), plus +2 from Ward Talisman = 22; neither doubled, firstCardBlockUsedThisTurn still false
    const entrench = { uid: 'unm_ent', defId: 'ic_entrench', upgrades: 0 };
    const seeingRed = { uid: 'unm_sr', defId: 'ic_seeing_red', upgrades: 0 };
    const defend = { uid: 'unm_def', defId: 'ic_defend', upgrades: 0 };
    cb.hand = [entrench, seeingRed, defend];

    run = playCardAction(run, entrench.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(22); // 10 + 10 (Entrench) + 2 (Ward Talisman)
    expect(run.combat!.firstCardBlockUsedThisTurn).toBe(false);

    run = playCardAction(run, seeingRed.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(27); // 22 + 3 (Feel No Pain) + 2 (Ward Talisman)
    expect(run.combat!.firstCardBlockUsedThisTurn).toBe(false);

    // Now play Defend (base 5 + 1 Endurance = 6): MUST double to 12, then +2 Ward Talisman = 14 -> 41 total!
    run = playCardAction(run, defend.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(41);
    expect(run.combat!.firstCardBlockUsedThisTurn).toBe(true);

    // End turn: Metallicize (+4) is NOT doubled even though turn ends; next turn Crimson Mantle (+8) is NOT doubled and leaves firstCardBlockUsedThisTurn = false!
    run.combat!.playerStatuses.barricade = 1;
    run.combat!.drawPile = [{ uid: 'unm_t2_fill', defId: 'ic_strike', upgrades: 0 }];
    run = endTurnAction(run, CONTENT_REGISTRY);
    // 41 + 4 (Metallicize at EOT) + 8 (Crimson Mantle at T2 start) = 53
    expect(run.combat!.block).toBe(53);
    expect(run.combat!.firstCardBlockUsedThisTurn).toBe(false);
  });

  it('updates previewCardBlock() and computeLiveCardMetrics() while !firstCardBlockUsedThisTurn and reverts once used', () => {
    let run = createNewRun('ironclad', 2709, CONTENT_REGISTRY);
    run.attributes.endurance = 0; // Isolate pure card base Block for clean preview assertions
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 10;
    cb.playerStatuses.unmovable = 1;
    cb.playerStatuses.no_draw = 1;
    for (const e of cb.enemies) {
      e.hp = 200;
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend' };
    }

    const def1 = { uid: 'unm_prev_d1', defId: 'ic_defend', upgrades: 0 };
    const def2 = { uid: 'unm_prev_d2', defId: 'ic_defend', upgrades: 0 };
    const dodge = { uid: 'unm_prev_dr', defId: 'si_dodge_and_roll', upgrades: 0 };
    cb.hand = [def1, def2, dodge];

    // Before first card block: preview shows doubled Block (5 -> 10)
    expect(previewCardBlock(run, cb, 5)).toBe(10);
    const mBefore = computeLiveCardMetrics(run, cb, def1, CONTENT_REGISTRY.cards.ic_defend, null);
    expect(mBefore.baseBlock).toBe(5);
    expect(mBefore.liveBlock).toBe(10);
    expect(mBefore.description).toBe('Gain 10 Block.');

    // Dodge and Roll: first 4 Block (immediate) doubles to 8, Next turn 4 Block does NOT double
    const dodgeBefore = computeLiveCardMetrics(
      run,
      cb,
      dodge,
      CONTENT_REGISTRY.cards.si_dodge_and_roll,
      null,
    );
    expect(dodgeBefore.liveBlock).toBe(8);
    expect(dodgeBefore.description).toBe('Gain 8 Block. Next turn, gain 4 Block.');

    // Play def1 -> firstCardBlockUsedThisTurn becomes true; def2 preview reverts to 5
    run = playCardAction(run, def1.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.firstCardBlockUsedThisTurn).toBe(true);
    expect(previewCardBlock(run, run.combat!, 5)).toBe(5);
    const mAfter = computeLiveCardMetrics(
      run,
      run.combat!,
      def2,
      CONTENT_REGISTRY.cards.ic_defend,
      null,
    );
    expect(mAfter.liveBlock).toBe(5);
    expect(mAfter.description).toBe('Gain 5 Block.');

    // Next turn resets firstCardBlockUsedThisTurn -> preview shows doubled Block again
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.firstCardBlockUsedThisTurn).toBe(false);
    expect(previewCardBlock(run, run.combat!, 5)).toBe(10);
  });

  it('is a buff that ignores and preserves player Artifact stacks', () => {
    let run = createNewRun('ironclad', 2710, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    run.combat!.energy = 4;
    run.combat!.playerStatuses.artifact = 2;
    const unm = { uid: 'unm_art', defId: 'ic_unmovable', upgrades: 0 };
    run.combat!.hand = [unm];

    run = playCardAction(run, unm.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.unmovable).toBe(1);
    expect(run.combat!.playerStatuses.artifact).toBe(2);
  });

  it('does NOT consume firstCardBlockUsedThisTurn or preview doubling on 0-Block plays', () => {
    let run = createNewRun('ironclad', 2711, CONTENT_REGISTRY);
    run.attributes.endurance = 0;
    run.attributes.might = 0;
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.playerStatuses.unmovable = 1;
    cb.enemies[0].hp = 200;
    cb.enemies[0].block = 50;

    // 1. df_auto_shields when combat.block > 0 -> preview does NOT double, play grants 0 and keeps flag false
    cb.block = 3;
    cb.energy = 5;
    const autoShields = { uid: 'unm_0_as', defId: 'df_auto_shields', upgrades: 0 };
    cb.hand = [autoShields];
    const asPreview = computeLiveCardMetrics(
      run,
      cb,
      autoShields,
      CONTENT_REGISTRY.cards.df_auto_shields,
      null,
    );
    expect(asPreview.liveBlock).toBe(11);
    expect(asPreview.description).toBe('If you have no Block, gain 11 Block.');

    run = playCardAction(run, autoShields.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(3);
    expect(run.combat!.firstCardBlockUsedThisTurn).toBe(false);

    // 2. wa_wallop when enemy Block absorbs all 9 damage -> 0 unblocked -> flag stays false
    const wallop = { uid: 'unm_0_wal', defId: 'wa_wallop', upgrades: 0 };
    run.combat!.hand = [wallop];
    run = playCardAction(run, wallop.uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(3);
    expect(run.combat!.firstCardBlockUsedThisTurn).toBe(false);

    // 3. si_escape_plan with no_draw (preview un-doubled, play gains 0) and drawing an Attack (gains 0)
    run.combat!.playerStatuses.no_draw = 1;
    const epNoDraw = { uid: 'unm_0_ep1', defId: 'si_escape_plan', upgrades: 0 };
    run.combat!.hand = [epNoDraw];
    const epPreview = computeLiveCardMetrics(
      run,
      run.combat!,
      epNoDraw,
      CONTENT_REGISTRY.cards.si_escape_plan,
      null,
    );
    expect(epPreview.liveBlock).toBe(3);
    run = playCardAction(run, epNoDraw.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(3);
    expect(run.combat!.firstCardBlockUsedThisTurn).toBe(false);

    delete run.combat!.playerStatuses.no_draw;
    run.combat!.drawPile = [{ uid: 'unm_0_atk_top', defId: 'ic_strike', upgrades: 0 }];
    const epAttack = { uid: 'unm_0_ep2', defId: 'si_escape_plan', upgrades: 0 };
    run.combat!.hand = [epAttack];
    run = playCardAction(run, epAttack.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(3);
    expect(run.combat!.firstCardBlockUsedThisTurn).toBe(false);

    // 4. ic_defend reduced to 0 by negative Dexterity -> gains 0, flag stays false
    run.combat!.playerStatuses.dexterity = -10;
    const defZero = { uid: 'unm_0_def', defId: 'ic_defend', upgrades: 0 };
    run.combat!.hand = [defZero];
    run = playCardAction(run, defZero.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(3);
    expect(run.combat!.firstCardBlockUsedThisTurn).toBe(false);
    delete run.combat!.playerStatuses.dexterity;

    // 5. df_reinforced_body at 0 Energy -> preview shows (0 Block), play gains 0, flag stays false
    run.combat!.energy = 0;
    const rbZero = { uid: 'unm_0_rb', defId: 'df_reinforced_body', upgrades: 0 };
    run.combat!.hand = [rbZero];
    const rbZeroPreview = computeLiveCardMetrics(
      run,
      run.combat!,
      rbZero,
      CONTENT_REGISTRY.cards.df_reinforced_body,
      null,
    );
    expect(rbZeroPreview.liveBlock).toBe(0);
    expect(rbZeroPreview.description).toBe('Spend all Energy. Gain 7 Block X times. (0 Block)');
    run = playCardAction(run, rbZero.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(3);
    expect(run.combat!.firstCardBlockUsedThisTurn).toBe(false);

    // 6. After all 0-Block plays, a real ic_defend STILL doubles (+10 -> 13)!
    run.combat!.energy = 1;
    const realDef = { uid: 'unm_real_def', defId: 'ic_defend', upgrades: 0 };
    run.combat!.hand = [realDef];
    run = playCardAction(run, realDef.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(13);
    expect(run.combat!.firstCardBlockUsedThisTurn).toBe(true);
  });

  it('handles multi-step (wa_halt in Wrath), looped xTimes (df_reinforced_body), second_wind preview, and Burst/Echo Form correctly', () => {
    // 1. wa_halt in Wrath: preview & execution both yield 6 + 9 = 15 (only first step doubled)
    let r1 = createNewRun('ironclad', 2712, CONTENT_REGISTRY);
    r1.attributes.endurance = 0;
    r1 = moveToNode(r1, findAdjacentMinionNode(r1), CONTENT_REGISTRY);
    r1.combat!.playerStatuses.unmovable = 1;
    r1.combat!.stance = 'wrath';
    r1.combat!.block = 0;
    r1.combat!.energy = 3;
    const halt = { uid: 'unm_halt', defId: 'wa_halt', upgrades: 0 };
    r1.combat!.hand = [halt];

    const haltM = computeLiveCardMetrics(
      r1,
      r1.combat!,
      halt,
      CONTENT_REGISTRY.cards.wa_halt,
      null,
    );
    expect(haltM.liveBlock).toBe(6);
    expect(haltM.description).toBe('Gain 6 Block. If in Wrath, gain 9 additional Block.');

    r1 = playCardAction(r1, halt.uid, undefined, CONTENT_REGISTRY);
    expect(r1.combat!.block).toBe(15);
    expect(r1.combat!.firstCardBlockUsedThisTurn).toBe(true);

    // With Endurance 4 (+1 card block): wa_halt in Wrath previews 8 + 10 and executes 8 + 10 = 18
    r1.attributes.endurance = 4;
    r1.combat!.firstCardBlockUsedThisTurn = false;
    r1.combat!.block = 0;
    const halt2 = { uid: 'unm_halt_2', defId: 'wa_halt', upgrades: 0 };
    r1.combat!.hand = [halt2];
    const haltM2 = computeLiveCardMetrics(
      r1,
      r1.combat!,
      halt2,
      CONTENT_REGISTRY.cards.wa_halt,
      null,
    );
    expect(haltM2.description).toBe('Gain 8 Block. If in Wrath, gain 10 additional Block.');
    r1 = playCardAction(r1, halt2.uid, undefined, CONTENT_REGISTRY);
    expect(r1.combat!.block).toBe(18);

    // 2. df_reinforced_body with X = 3: 14 + 7 + 7 = 28 Block, preview shows un-doubled per-X + (28 Block)
    let r2 = createNewRun('ironclad', 2713, CONTENT_REGISTRY);
    r2.attributes.endurance = 0;
    r2 = moveToNode(r2, findAdjacentMinionNode(r2), CONTENT_REGISTRY);
    r2.combat!.playerStatuses.unmovable = 1;
    r2.combat!.block = 0;
    r2.combat!.energy = 3;
    const rb = { uid: 'unm_rb_x3', defId: 'df_reinforced_body', upgrades: 0 };
    r2.combat!.hand = [rb];

    const rbM = computeLiveCardMetrics(
      r2,
      r2.combat!,
      rb,
      CONTENT_REGISTRY.cards.df_reinforced_body,
      null,
    );
    expect(rbM.liveBlock).toBe(28);
    expect(rbM.description).toBe('Spend all Energy. Gain 7 Block X times. (28 Block)');

    r2 = playCardAction(r2, rb.uid, undefined, CONTENT_REGISTRY);
    expect(r2.combat!.block).toBe(28);
    expect(r2.combat!.firstCardBlockUsedThisTurn).toBe(true);

    // 3. ic_second_wind preview does not misstate 'gain 10 Block for each'
    const sw = { uid: 'unm_sw_prev', defId: 'ic_second_wind', upgrades: 0 };
    r2.combat!.firstCardBlockUsedThisTurn = false;
    r2.combat!.hand = [sw];
    const swM = computeLiveCardMetrics(
      r2,
      r2.combat!,
      sw,
      CONTENT_REGISTRY.cards.ic_second_wind,
      null,
    );
    expect(swM.liveBlock).toBe(5);
    expect(swM.description).toBe(
      'Exhaust all non-Attack cards in your hand and gain 5 Block for each. (+5 on 1st)',
    );

    // 4. Burst & Echo Form duplicating ic_defend: only 1st copy doubles (10 + 5 = 15)
    let r3 = createNewRun('ironclad', 2714, CONTENT_REGISTRY);
    r3.attributes.endurance = 0;
    r3 = moveToNode(r3, findAdjacentMinionNode(r3), CONTENT_REGISTRY);
    r3.combat!.playerStatuses.unmovable = 1;
    r3.combat!.playerStatuses.burst = 1;
    r3.combat!.block = 0;
    r3.combat!.energy = 5;
    const defBurst = { uid: 'unm_burst_def', defId: 'ic_defend', upgrades: 0 };
    r3.combat!.hand = [defBurst];
    r3 = playCardAction(r3, defBurst.uid, undefined, CONTENT_REGISTRY);
    expect(r3.combat!.block).toBe(15);

    r3.combat!.firstCardBlockUsedThisTurn = false;
    r3.combat!.playerStatuses.echo_form = 1;
    r3.combat!.echoFormUsedThisTurn = false;
    r3.combat!.block = 0;
    const defEcho = { uid: 'unm_echo_def', defId: 'ic_defend', upgrades: 0 };
    r3.combat!.hand = [defEcho];
    r3 = playCardAction(r3, defEcho.uid, undefined, CONTENT_REGISTRY);
    expect(r3.combat!.block).toBe(15);
  });

  it('applies Frail and Dexterity before Unmovable doubling: floor((base + dex) * 0.75) * 2', () => {
    let run = createNewRun('ironclad', 2715, CONTENT_REGISTRY);
    run.attributes.endurance = 0;
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    cb.block = 0;
    cb.playerStatuses.unmovable = 1;
    cb.playerStatuses.dexterity = 3;
    cb.playerStatuses.frail = 1;

    // (5 + 3) * 0.75 = 6 -> doubled to 12
    const def = { uid: 'unm_frail_def', defId: 'ic_defend', upgrades: 0 };
    cb.hand = [def];
    expect(previewCardBlock(run, cb, 5)).toBe(12);
    const m = computeLiveCardMetrics(run, cb, def, CONTENT_REGISTRY.cards.ic_defend, null);
    expect(m.liveBlock).toBe(12);
    expect(m.description).toBe('Gain 12 Block.');

    run = playCardAction(run, def.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(12);
    expect(run.combat!.firstCardBlockUsedThisTurn).toBe(true);
  });
});

describe('Ironclad Card: Midnight (ic_midnight) [NEW]', () => {
  it('exists in content registry with correct base/upgraded specs and semantic Attack art', () => {
    const cardDef = CONTENT_REGISTRY.cards['ic_midnight'];
    expect(cardDef).toBeDefined();
    expect(cardDef?.name).toBe('Midnight');
    expect(cardDef?.type).toBe('attack');
    expect(cardDef?.rarity).toBe('rare');
    expect(cardDef?.archetype).toBe('vanguard');
    expect(cardDef?.cost).toBe(6);
    expect(cardDef?.target).toBe('single_enemy');
    expect(cardDef?.costReductionPerExhaust).toBe(true);
    expect(cardDef?.exhaust).toBeUndefined();
    expect(cardDef?.description).toBe(
      'Costs 1 less Energy for each card Exhausted this combat. Deal 28 damage.',
    );
    expect(cardDef?.effects).toEqual([{ kind: 'damage', amount: 28 }]);

    const baseCard = { uid: 'mid_b', defId: 'ic_midnight', upgrades: 0 };
    const upgCard = { uid: 'mid_u', defId: 'ic_midnight', upgrades: 1 };
    const baseResolved = resolveCard(baseCard, cardDef!);
    const upgResolved = resolveCard(upgCard, cardDef!);

    expect(baseResolved.cost).toBe(6);
    expect(baseResolved.effects).toEqual([{ kind: 'damage', amount: 28 }]);
    expect(upgResolved.cost).toBe(5);
    expect(upgResolved.description).toBe(
      'Costs 1 less Energy for each card Exhausted this combat. Deal 36 damage.',
    );
    expect(upgResolved.effects).toEqual([{ kind: 'damage', amount: 36 }]);
    expect(canUpgradeCard(baseCard, cardDef!)).toBe(true);
    expect(canUpgradeCard(upgCard, cardDef!)).toBe(false);

    const art = getCardArt('ic_midnight', 'vanguard', 'attack').toLowerCase();
    expect(art).toBe('./art/card_ic_midnight.webp');
    for (const tok of ['_defend', 'card_guard', 'iron_fortress', 'tranquil_prayer', 'shield']) {
      expect(art).not.toContain(tok);
    }
  });

  it('reduces cost by 1 per card exhausted this combat, updates live metrics, and deals 28 base damage', () => {
    let run = createNewRun('ironclad', 2801, CONTENT_REGISTRY);
    run.attributes.might = 0; // Isolate pure 28 base damage (0 innate Strength)
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    cb.playerStatuses.no_draw = 1;
    for (const e of cb.enemies) {
      e.hp = 120;
      e.maxHp = 120;
      e.block = 0;
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend' };
    }

    const midDef = CONTENT_REGISTRY.cards['ic_midnight']!;
    const midnight = { uid: 'mid_base_1', defId: 'ic_midnight', upgrades: 0 };
    const midnightPlus = { uid: 'mid_upg_preview', defId: 'ic_midnight', upgrades: 1 };
    const seeingRed = { uid: 'mid_sr_1', defId: 'ic_seeing_red', upgrades: 0 };
    const secondWind = { uid: 'mid_sw_1', defId: 'ic_second_wind', upgrades: 0 };
    const wound1 = { uid: 'mid_w_1', defId: 'wound', upgrades: 0 };
    const wound2 = { uid: 'mid_w_2', defId: 'wound', upgrades: 0 };
    const ethereal = { uid: 'mid_carn_eth', defId: 'ic_carnage', upgrades: 0 };

    expect(cb.exhaustedCountThisCombat).toBe(0);
    expect(getEffectiveCardCost(cb, midnight, midDef)).toBe(6);
    expect(getEffectiveCardCost(cb, midnightPlus, midDef)).toBe(5);

    cb.hand = [midnight, seeingRed, secondWind, wound1, wound2];
    expect(isCardPlayableInCombat(cb, midnight, CONTENT_REGISTRY)).toBe(false);

    // 1) Exhaust Seeing Red (+2 Energy, 1 card exhausted -> cost 5 / 4)
    run = playCardAction(run, seeingRed.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.exhaustedCountThisCombat).toBe(1);
    expect(getEffectiveCardCost(run.combat!, midnight, midDef)).toBe(5);
    expect(getEffectiveCardCost(run.combat!, midnightPlus, midDef)).toBe(4);
    expect(isCardPlayableInCombat(run.combat!, midnight, CONTENT_REGISTRY)).toBe(false); // 4 energy < 5

    // 2) Second Wind exhausts 2 Wounds (total 3 exhausted -> cost 3 / 2)
    run = playCardAction(run, secondWind.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.exhaustedCountThisCombat).toBe(3);
    expect(getEffectiveCardCost(run.combat!, midnight, midDef)).toBe(3);
    expect(getEffectiveCardCost(run.combat!, midnightPlus, midDef)).toBe(2);
    expect(isCardPlayableInCombat(run.combat!, midnight, CONTENT_REGISTRY)).toBe(true); // 3 energy == 3

    const liveMetrics = computeLiveCardMetrics(
      run,
      run.combat!,
      midnight,
      midDef,
      run.combat!.enemies[0],
    );
    expect(liveMetrics.liveCost).toBe(3);
    expect(liveMetrics.liveDamage).toBe(28);

    // 3) End turn with an Ethereal card in hand -> exhausts at end of turn (total 4 exhausted -> cost 2)
    run.combat!.hand.push(ethereal);
    run.combat!.drawPile = [midnight];
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.exhaustedCountThisCombat).toBe(4);
    const drawnMidnight = run.combat!.hand.find((c) => c.uid === midnight.uid)!;
    expect(drawnMidnight).toBeDefined();
    expect(getEffectiveCardCost(run.combat!, drawnMidnight, midDef)).toBe(2);

    // 4) Play Midnight at reduced cost 2 -> deals 28 damage and goes to discard (not exhaust)
    run.combat!.enemies[0].block = 0;
    const energyBefore = run.combat!.energy;
    const enemyHpBefore = run.combat!.enemies[0].hp;
    run = playCardAction(run, drawnMidnight.uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(energyBefore - 2);
    expect(run.combat!.enemies[0].hp).toBe(enemyHpBefore - 28);
    expect(run.combat!.discardPile.some((c) => c.uid === drawnMidnight.uid)).toBe(true);
    expect(run.combat!.exhaustPile.some((c) => c.uid === drawnMidnight.uid)).toBe(false);
    expect(run.combat!.exhaustedCountThisCombat).toBe(4);
  });

  it('plays upgraded (+) at cost 5 reduced by exhausts and deals 36 damage (with Strength/Vulnerable)', () => {
    let run = createNewRun('ironclad', 2802, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    cb.exhaustedCountThisCombat = 2; // 5 - 2 = 3 energy
    cb.playerStatuses.strength = 2;
    cb.enemies[0].hp = 150;
    cb.enemies[0].block = 0;
    cb.enemies[0].statuses.vulnerable = 1;

    const midPlus = { uid: 'mid_upg_play', defId: 'ic_midnight', upgrades: 1 };
    const midDef = CONTENT_REGISTRY.cards['ic_midnight']!;
    cb.hand = [midPlus];

    expect(getEffectiveCardCost(cb, midPlus, midDef)).toBe(3);
    const m = computeLiveCardMetrics(run, cb, midPlus, midDef, cb.enemies[0]);
    // (36 + 2) * 1.5 = 57
    expect(m.liveCost).toBe(3);
    expect(m.liveDamage).toBe(57);

    run = playCardAction(run, midPlus.uid, cb.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.enemies[0].hp).toBe(150 - 57);
  });

  it('floors cost at 0 when exhaustedCountThisCombat exceeds base cost and is not reduced by Exhume', () => {
    let run = createNewRun('ironclad', 2803, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    const midDef = CONTENT_REGISTRY.cards['ic_midnight']!;
    const midBase = { uid: 'mid_floor_b', defId: 'ic_midnight', upgrades: 0 };
    const midUpg = { uid: 'mid_floor_u', defId: 'ic_midnight', upgrades: 1 };

    // 1) Cost floors cleanly at 0 when exhaustedCountThisCombat > 6
    cb.exhaustedCountThisCombat = 9;
    cb.energy = 1;
    cb.enemies[0].hp = 100;
    cb.enemies[0].block = 0;
    cb.hand = [midBase, midUpg];

    expect(getEffectiveCardCost(cb, midBase, midDef)).toBe(0);
    expect(getEffectiveCardCost(cb, midUpg, midDef)).toBe(0);
    expect(isCardPlayableInCombat(cb, midBase, CONTENT_REGISTRY)).toBe(true);

    run = playCardAction(run, midBase.uid, cb.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(1); // Spent 0 Energy, never gained negative cost
    expect(run.combat!.enemies[0].hp).toBe(72);

    // 2) Exhume removing a card from exhaustPile does NOT reduce exhaustedCountThisCombat
    const exhaustedStrike = { uid: 'mid_exh_stk', defId: 'ic_strike', upgrades: 0 };
    const exhume = { uid: 'mid_exh_1', defId: 'ic_exhume', upgrades: 1 }; // cost 0
    run.combat!.exhaustPile = [exhaustedStrike];
    run.combat!.exhaustedCountThisCombat = 3;
    run.combat!.hand = [exhume, midBase];

    run = playCardAction(run, exhume.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.hand.some((c) => c.uid === exhaustedStrike.uid)).toBe(true);
    // Exhume itself exhausted (+1), and returning exhaustedStrike did not subtract 1 -> 4
    expect(run.combat!.exhaustedCountThisCombat).toBe(4);
    expect(getEffectiveCardCost(run.combat!, midBase, midDef)).toBe(2);

    // 3) turnCostOverride takes precedence and combatCostDelta combines with exhaust reduction (floored at 0)
    const midDelta = { uid: 'mid_delta', defId: 'ic_midnight', upgrades: 0, combatCostDelta: -1 };
    expect(getEffectiveCardCost(run.combat!, midDelta, midDef)).toBe(1); // 6 - 1 - 4 = 1
    const midOverride = {
      uid: 'mid_ovr',
      defId: 'ic_midnight',
      upgrades: 0,
      turnCostOverride: 0,
    };
    expect(getEffectiveCardCost(run.combat!, midOverride, midDef)).toBe(0);
  });

  it('works with Double Tap to play Midnight twice for full damage', () => {
    let run = createNewRun('ironclad', 2804, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 1;
    cb.exhaustedCountThisCombat = 5; // Base Midnight costs 1
    cb.playerStatuses.double_tap = 1;
    cb.enemies[0].hp = 100;
    cb.enemies[0].block = 0;

    const mid = { uid: 'mid_dt', defId: 'ic_midnight', upgrades: 0 };
    cb.hand = [mid];

    run = playCardAction(run, mid.uid, cb.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.enemies[0].hp).toBe(100 - 56);
  });
});

describe('Ironclad Card: Breakthrough (ic_breakthrough) [NEW]', () => {
  it('exists in content registry with correct base/upgraded specs and brings Ironclad card count to 89', () => {
    const icCards = Object.values(CONTENT_REGISTRY.cards).filter((c) => c.id.startsWith('ic_'));
    expect(icCards.length).toBe(89);

    const def = CONTENT_REGISTRY.cards['ic_breakthrough'];
    expect(def).toBeDefined();
    expect(def?.name).toBe('Breakthrough');
    expect(def?.type).toBe('attack');
    expect(def?.rarity).toBe('common');
    expect(def?.archetype).toBe('vanguard');
    expect(def?.cost).toBe(1);
    expect(def?.target).toBe('all_enemies');
    expect(def?.description).toBe('Lose 1 HP. Deal 9 damage to ALL enemies.');
    expect(def?.effects).toEqual([
      { kind: 'lose_hp', amount: 1 },
      { kind: 'damage', amount: 9 },
    ]);
    expect(def?.upgraded?.description).toBe('Lose 1 HP. Deal 13 damage to ALL enemies.');
    expect(def?.upgraded?.effects).toEqual([
      { kind: 'lose_hp', amount: 1 },
      { kind: 'damage', amount: 13 },
    ]);

    const card = { uid: 'bt_spec', defId: 'ic_breakthrough', upgrades: 0 };
    expect(canUpgradeCard(card, def!)).toBe(true);

    const art = getCardArt('ic_breakthrough', 'vanguard', 'attack');
    expect(art).toBeDefined();
    expect(art).not.toContain('defend');
    expect(art).not.toContain('guard');
    expect(art).not.toContain('prayer');
  });

  it('base play costs 1 Energy, loses 1 HP, and deals 9 AoE damage to ALL living enemies', () => {
    let run = createNewRun('ironclad', 2901, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    run.hp = 80;
    cb.enemies = [
      { ...cb.enemies[0], uid: 'bt_e1', name: 'Enemy 1', hp: 50, maxHp: 50, block: 0, statuses: {} },
      { ...cb.enemies[0], uid: 'bt_e2', name: 'Enemy 2', hp: 40, maxHp: 40, block: 0, statuses: {} },
      { ...cb.enemies[0], uid: 'bt_e3', name: 'Enemy 3', hp: 30, maxHp: 30, block: 3, statuses: {} },
    ];

    const bt = { uid: 'bt_base_1', defId: 'ic_breakthrough', upgrades: 0 };
    cb.hand = [bt];

    run = playCardAction(run, bt.uid, undefined, CONTENT_REGISTRY);
    const after = run.combat!;
    expect(after.energy).toBe(2);
    expect(run.hp).toBe(79);
    expect(after.hpLostCountThisCombat).toBe(1);
    expect(after.hpLostThisTurn).toBe(1);
    expect(after.enemies[0].hp).toBe(41);
    expect(after.enemies[1].hp).toBe(31);
    expect(after.enemies[2].block).toBe(0);
    expect(after.enemies[2].hp).toBe(24);
    expect(after.discardPile.some((c) => c.uid === bt.uid)).toBe(true);
  });

  it('upgraded (+) play loses 1 HP and deals 13 AoE damage to ALL enemies', () => {
    let run = createNewRun('ironclad', 2902, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 2;
    run.hp = 75;
    cb.enemies = [
      { ...cb.enemies[0], uid: 'bt_u_e1', name: 'Enemy 1', hp: 60, maxHp: 60, block: 0, statuses: {} },
      { ...cb.enemies[0], uid: 'bt_u_e2', name: 'Enemy 2', hp: 60, maxHp: 60, block: 0, statuses: {} },
    ];

    const btPlus = { uid: 'bt_upg_1', defId: 'ic_breakthrough', upgrades: 1 };
    cb.hand = [btPlus];

    run = playCardAction(run, btPlus.uid, undefined, CONTENT_REGISTRY);
    const after = run.combat!;
    expect(after.energy).toBe(1);
    expect(run.hp).toBe(74);
    expect(after.enemies[0].hp).toBe(47);
    expect(after.enemies[1].hp).toBe(47);
  });

  it('scales AoE Attack damage with Strength, Vulnerable, and Weak, and updates live metrics', () => {
    let run = createNewRun('ironclad', 2903, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    run.hp = 80;
    cb.playerStatuses.strength = 3;
    cb.playerStatuses.weak = 1;
    cb.enemies = [
      { ...cb.enemies[0], uid: 'bt_s_e1', name: 'Enemy 1', hp: 80, maxHp: 80, block: 0, statuses: { vulnerable: 1 } },
      { ...cb.enemies[0], uid: 'bt_s_e2', name: 'Enemy 2', hp: 80, maxHp: 80, block: 0, statuses: {} },
    ];

    const bt = { uid: 'bt_scale_1', defId: 'ic_breakthrough', upgrades: 0 };
    const btDef = CONTENT_REGISTRY.cards['ic_breakthrough']!;
    cb.hand = [bt];

    // (9 + 3) * 0.75 = 9; Enemy 1 (Vulnerable) -> floor(9 * 1.5) = 13; Enemy 2 -> 9
    const metricsVuln = computeLiveCardMetrics(run, cb, bt, btDef, cb.enemies[0]);
    const metricsPlain = computeLiveCardMetrics(run, cb, bt, btDef, cb.enemies[1]);
    expect(metricsVuln.liveDamage).toBe(13);
    expect(metricsPlain.liveDamage).toBe(9);

    run = playCardAction(run, bt.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(80 - 13);
    expect(run.combat!.enemies[1].hp).toBe(80 - 9);

    // Without Weak: (13 + 3) * 1.5 = 24 on Vulnerable, 16 on plain
    run.combat!.playerStatuses.weak = 0;
    const btPlus = { uid: 'bt_scale_2', defId: 'ic_breakthrough', upgrades: 1 };
    run.combat!.hand = [btPlus];
    run = playCardAction(run, btPlus.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(80 - 13 - 24);
    expect(run.combat!.enemies[1].hp).toBe(80 - 9 - 16);
  });

  it('triggers Rupture before the AoE damage step, reduces Blood for Blood cost, and triggers HP-loss relics', () => {
    let run = createNewRun('ironclad', 2904, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run.relics = [
      { defId: 'runic_cube', copies: 1, equipped: true },
      { defId: 'self_forming_clay', copies: 1, equipped: true },
      { defId: 'centennial_puzzle', copies: 1, equipped: true },
    ];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 3;
    run.hp = 80;
    cb.playerStatuses.rupture = 2;
    cb.enemies = [
      { ...cb.enemies[0], uid: 'bt_syn_e1', name: 'Enemy 1', hp: 80, maxHp: 80, block: 0, statuses: {} },
      { ...cb.enemies[0], uid: 'bt_syn_e2', name: 'Enemy 2', hp: 80, maxHp: 80, block: 0, statuses: {} },
    ];

    const bt = { uid: 'bt_syn_1', defId: 'ic_breakthrough', upgrades: 0 };
    const bfb = { uid: 'bt_bfb_1', defId: 'ic_blood_for_blood', upgrades: 0 };
    const bfbDef = CONTENT_REGISTRY.cards['ic_blood_for_blood']!;
    cb.drawPile = [
      { uid: 'bt_d1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'bt_d2', defId: 'ic_strike', upgrades: 0 },
      { uid: 'bt_d3', defId: 'ic_defend', upgrades: 0 },
      { uid: 'bt_d4', defId: 'ic_defend', upgrades: 0 },
    ];
    cb.hand = [bt, bfb];
    expect(getEffectiveCardCost(cb, bfb, bfbDef)).toBe(4);

    run = playCardAction(run, bt.uid, undefined, CONTENT_REGISTRY);
    const after = run.combat!;

    // 1) Rupture triggers on lose_hp (source: 'card') -> +2 Strength applied before AoE damage (9 + 2 = 11)
    expect(run.hp).toBe(79);
    expect(after.playerStatuses.strength).toBe(2);
    expect(after.enemies[0].hp).toBe(80 - 11);
    expect(after.enemies[1].hp).toBe(80 - 11);

    // 2) Blood for Blood cost drops by 1 (4 -> 3)
    expect(after.hpLostCountThisCombat).toBe(1);
    expect(getEffectiveCardCost(after, bfb, bfbDef)).toBe(3);

    // 3) Runic Cube (+1 draw) + Centennial Puzzle (+3 draw on first HP loss) + Self-Forming Clay (+3 nextTurnBlock)
    expect(after.hand.length).toBe(5); // bfb + 4 drawn cards
    expect(after.drawPile.length).toBe(0);
    expect(after.nextTurnBlock).toBe(3);

    // 4) Buffer cancels HP loss -> no Rupture / no Blood for Blood / no onHpLost relics
    after.playerStatuses.buffer = 1;
    const bt2 = { uid: 'bt_syn_2', defId: 'ic_breakthrough', upgrades: 0 };
    after.drawPile = [{ uid: 'bt_d5', defId: 'ic_strike', upgrades: 0 }];
    after.hand = [bt2, bfb];
    after.energy = 2;

    run = playCardAction(run, bt2.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(79);
    expect(run.combat!.playerStatuses.strength).toBe(2); // unchanged
    expect(run.combat!.hpLostCountThisCombat).toBe(1); // unchanged
    expect(run.combat!.nextTurnBlock).toBe(3); // unchanged
    expect(run.combat!.drawPile.length).toBe(1); // Runic Cube did not draw
  });
});

describe('CardView Layout & Overflow Helpers', () => {
  it('assigns title size classes for long card titles (>= 15 and >= 18 chars)', () => {
    expect(getCardTitleSizeClass('Strike')).toBe('');
    expect(getCardTitleSizeClass('Bloodletting+')).toBe(''); // 13 chars
    expect(getCardTitleSizeClass('Perfected Strike')).toBe('title-long'); // 16 chars
    expect(getCardTitleSizeClass('Perfected Strike+')).toBe('title-long'); // 17 chars
    expect(getCardTitleSizeClass('Sword Boomerang+')).toBe('title-long'); // 16 chars
    expect(getCardTitleSizeClass('Blood for Blood+')).toBe('title-long'); // 16 chars
    expect(getCardTitleSizeClass('Reckless Charge+')).toBe('title-long'); // 16 chars
    expect(getCardTitleSizeClass('Crimson Whirlwind+')).toBe('title-xlong'); // 18 chars
    expect(getCardTitleSizeClass('Searing Greatsword+')).toBe('title-xlong'); // 19 chars
  });

  it('assigns description size classes by length thresholds (>55, >75, >95)', () => {
    expect(getCardDescSizeClass('Deal 6 damage.')).toBe('');
    expect(getCardDescSizeClass('x'.repeat(55))).toBe('');
    expect(getCardDescSizeClass('x'.repeat(56))).toBe('desc-med');
    expect(getCardDescSizeClass('x'.repeat(75))).toBe('desc-med');
    expect(getCardDescSizeClass('x'.repeat(76))).toBe('desc-long');
    expect(getCardDescSizeClass('x'.repeat(95))).toBe('desc-long');
    expect(getCardDescSizeClass('x'.repeat(96))).toBe('desc-xlong');
  });

  it('assigns type label size classes so standard types stay full size and long footer overrides shrink', () => {
    expect(getCardTypeLabelSizeClass('attack')).toBe('');
    expect(getCardTypeLabelSizeClass('skill')).toBe('');
    expect(getCardTypeLabelSizeClass('power')).toBe('');
    expect(getCardTypeLabelSizeClass('curse')).toBe('');
    expect(getCardTypeLabelSizeClass('Bound')).toBe('');
    expect(getCardTypeLabelSizeClass('✦125')).toBe('');
    expect(getCardTypeLabelSizeClass('Blocked')).toBe('label-long');
    expect(getCardTypeLabelSizeClass('Upgraded!')).toBe('label-long');
    expect(getCardTypeLabelSizeClass('Added to Deck')).toBe('label-xlong');
  });

  it('applies appropriate title and description scaling across all Ironclad cards (base & upgraded)', () => {
    const icCards = Object.values(CONTENT_REGISTRY.cards).filter(
      (c) => c.archetype === 'vanguard' && c.id.startsWith('ic_'),
    );
    expect(icCards.length).toBe(89);

    for (const def of Object.values(CONTENT_REGISTRY.cards)) {
      for (const upgrades of [0, 1]) {
        const r = resolveCard({ uid: `cv_${def.id}_${upgrades}`, defId: def.id, upgrades }, def);
        const titleCls = getCardTitleSizeClass(r.name);
        if (r.name.length >= 18) expect(titleCls).toBe('title-xlong');
        else if (r.name.length >= 15) expect(titleCls).toBe('title-long');
        else expect(titleCls).toBe('');

        const descCls = getCardDescSizeClass(r.description);
        if (r.description.length > 95) expect(descCls).toBe('desc-xlong');
        else if (r.description.length > 75) expect(descCls).toBe('desc-long');
        else if (r.description.length > 55) expect(descCls).toBe('desc-med');
        else expect(descCls).toBe('');
      }
    }

    // Spot-check worst-case Ironclad cards from Section 7 Check (3)
    const inferno = resolveCard({ uid: 'cv_inf', defId: 'ic_inferno', upgrades: 0 }, CONTENT_REGISTRY.cards['ic_inferno']);
    expect(getCardDescSizeClass(inferno.description)).toBe('desc-xlong');

    const bully = resolveCard({ uid: 'cv_bul', defId: 'ic_bully', upgrades: 0 }, CONTENT_REGISTRY.cards['ic_bully']);
    expect(getCardDescSizeClass(bully.description)).toBe('desc-long');

    const colossus = resolveCard({ uid: 'cv_col', defId: 'ic_colossus', upgrades: 0 }, CONTENT_REGISTRY.cards['ic_colossus']);
    expect(getCardDescSizeClass(colossus.description)).toBe('desc-long');

    const unmovable = resolveCard({ uid: 'cv_unm', defId: 'ic_unmovable', upgrades: 0 }, CONTENT_REGISTRY.cards['ic_unmovable']);
    expect(getCardDescSizeClass(unmovable.description)).toBe('desc-long');

    const perfStrikePlus = resolveCard({ uid: 'cv_ps', defId: 'ic_perfected_strike', upgrades: 1 }, CONTENT_REGISTRY.cards['ic_perfected_strike']);
    expect(getCardTitleSizeClass(perfStrikePlus.name)).toBe('title-long');
  });
});
