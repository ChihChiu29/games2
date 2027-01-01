import { describe, expect, it } from 'vitest';
import { CONTENT_REGISTRY } from '../data/registry';
import {
  createNewRun,
  claimRelicReward,
  finishReward,
  moveToNode,
  endTurnAction,
  beginEnemyTurnAction,
  interactWithNodeAction,
  chooseEventOption,
  playCardAction,
  resolveCombatChoiceAction,
  toggleEquipRelicAction,
  dismantleRelicAction,
  restAtBonfire,
  levelUpAttribute,
} from '../engine/game';
import {
  computeCombatHealAmount,
  computeLiveCardMetrics,
  getEffectiveCardCost,
  healPlayerInCombat,
  isCardPlayableInCombat,
  previewCardDamage,
  previewEnemyIntentDamage,
} from '../engine/combat';
import { addRelicToState, formatRelicDescription, getRelicLevel, getRelicValue } from '../engine/relics';
import { tokenizeCardDescription } from '../ui/components/CardView';
import type { GameState } from '../engine/types';

function findAdjacentMinionNode(run: GameState): string {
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
  return start.connections[0] ?? start.id;
}

describe('Black Blood Relic (Ironclad Boss Rework)', () => {
  it('has correct def properties, descriptionTemplate, and formatRelicDescription', () => {
    const def = CONTENT_REGISTRY.relics['black_blood'];
    expect(def).toBeDefined();
    expect(def.classId).toBe('ironclad');
    expect(def.replacesRelicId).toBe('burning_blood');
    expect(def.rarity).toBe('boss');
    expect(def.hook).toBe('onBattleEnd');
    expect(def.effectKind).toBe('battle_end_heal');
    expect(def.valuesByLevel).toEqual([24, 34, 46, 60, 78]);
    expect(def.descriptionTemplate).toBe(
      'Replaces Ember Heart. Start each combat with +2 Strength. At the end of combat, heal 30% of Max HP (min {val}).',
    );
    expect(formatRelicDescription(def, 1)).toBe(
      'Replaces Ember Heart. Start each combat with +2 Strength. At the end of combat, heal 30% of Max HP (min 24).',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Replaces Ember Heart. Start each combat with +2 Strength. At the end of combat, heal 30% of Max HP (min 78).',
    );
  });

  it('replaces Burning Blood when added with def via addRelicToState or claimRelicReward', () => {
    const run = createNewRun('ironclad', 12345, CONTENT_REGISTRY);
    expect(run.relics.some((r) => r.defId === 'burning_blood')).toBe(true);
    expect(run.relics.some((r) => r.defId === 'black_blood')).toBe(false);

    const blackBloodDef = CONTENT_REGISTRY.relics['black_blood'];
    const res = addRelicToState(run, 'black_blood', blackBloodDef);

    expect(res.merged).toBe(true);
    expect(run.relics.some((r) => r.defId === 'burning_blood')).toBe(false);
    expect(run.relics.some((r) => r.defId === 'black_blood')).toBe(true);
    const bbInst = run.relics.find((r) => r.defId === 'black_blood');
    expect(bbInst?.equipped).toBe(true);

    // Test end-to-end via claimRelicReward
    let run2 = createNewRun('ironclad', 54321, CONTENT_REGISTRY);
    run2.reward = {
      sourceNodeId: 'node_1',
      soulsGained: 10,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'black_blood',
      relicClaimed: false,
      relicPouchGained: false,
      isBoss: true,
    };
    run2 = claimRelicReward(run2, CONTENT_REGISTRY);
    expect(run2.relics.some((r) => r.defId === 'burning_blood')).toBe(false);
    expect(run2.relics.some((r) => r.defId === 'black_blood')).toBe(true);
  });

  it('scales correctly from Lv.1 to Lv.5', () => {
    const def = CONTENT_REGISTRY.relics['black_blood'];
    expect(getRelicLevel(1)).toBe(1);
    expect(getRelicValue(def, 1)).toBe(24);

    expect(getRelicLevel(2)).toBe(2);
    expect(getRelicValue(def, 2)).toBe(34);

    expect(getRelicLevel(4)).toBe(3);
    expect(getRelicValue(def, 4)).toBe(46);

    expect(getRelicLevel(7)).toBe(4);
    expect(getRelicValue(def, 7)).toBe(60);

    expect(getRelicLevel(11)).toBe(5);
    expect(getRelicValue(def, 11)).toBe(78);
  });

  it('grants +2 Strength at start and heals max(val, 30% maxHp) at battle end, caps at maxHp, and ignores unequipped', () => {
    // 1. Equipped Black Blood (Lv.1) healing & +2 Strength
    let run = createNewRun('ironclad', 123, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run.hp = 50; // maxHp = 98, round(98 * 0.30) = 29 > 24
    run.relics = [{ defId: 'black_blood', copies: 1, equipped: true }];

    const minionNodeId = findAdjacentMinionNode(run);
    run = moveToNode(run, minionNodeId, CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(run.combat?.playerStatuses.strength).toBe(2);
    if (run.combat) {
      for (const e of run.combat.enemies) {
        e.hp = 0;
      }
      run = endTurnAction(run, CONTENT_REGISTRY);
    }
    expect(run.hp).toBe(79); // 50 + max(24, round(98 * 0.30) = 29) = 79

    // 2. Equipped Black Blood (Lv.5, copies: 11) healing massive amount capped at maxHp
    let runLv5 = createNewRun('ironclad', 124, CONTENT_REGISTRY);
    runLv5.hp = 70;
    runLv5.relics = [{ defId: 'black_blood', copies: 11, equipped: true }];
    const minionNodeId2 = findAdjacentMinionNode(runLv5);
    runLv5 = moveToNode(runLv5, minionNodeId2, CONTENT_REGISTRY);
    if (runLv5.combat) {
      for (const e of runLv5.combat.enemies) {
        e.hp = 0;
      }
      runLv5 = endTurnAction(runLv5, CONTENT_REGISTRY);
    }
    expect(runLv5.hp).toBe(runLv5.maxHp);

    // 3. Unequipped Black Blood does NOT heal or grant Strength
    let runUnequipped = createNewRun('ironclad', 125, CONTENT_REGISTRY);
    runUnequipped.attributes.might = 0;
    runUnequipped.hp = 50;
    runUnequipped.relics = [{ defId: 'black_blood', copies: 1, equipped: false }];
    const minionNodeId3 = findAdjacentMinionNode(runUnequipped);
    runUnequipped = moveToNode(runUnequipped, minionNodeId3, CONTENT_REGISTRY);
    expect(runUnequipped.combat?.playerStatuses.strength).toBeUndefined();
    if (runUnequipped.combat) {
      for (const e of runUnequipped.combat.enemies) {
        e.hp = 0;
      }
      runUnequipped = endTurnAction(runUnequipped, CONTENT_REGISTRY);
    }
    expect(runUnequipped.hp).toBe(50);
  });
});

describe('Bronze Scales Relic (Common StS Rework)', () => {
  it('has correct def properties, descriptionTemplate, and formatRelicDescription', () => {
    const def = CONTENT_REGISTRY.relics['bronze_scales'];
    expect(def).toBeDefined();
    expect(def.rarity).toBe('common');
    expect(def.hook).toBe('onBattleStart');
    expect(def.effectKind).toBe('start_thorns');
    expect(def.valuesByLevel).toEqual([3, 6, 9, 13, 18]);
    expect(def.descriptionTemplate).toBe('At the start of combat, gain {val} Thorns.');
    expect(formatRelicDescription(def, 1)).toBe('At the start of combat, gain 3 Thorns.');
    expect(formatRelicDescription(def, 11)).toBe('At the start of combat, gain 18 Thorns.');
  });

  it('applies {val} thorns status at start of combat and triggers retaliation on enemy attacks but NOT on non-attack/burn', () => {
    // Level 1: 3 Thorns
    let run = createNewRun('ironclad', 999, CONTENT_REGISTRY);
    run.relics = [{ defId: 'bronze_scales', copies: 1, equipped: true }];
    const minionNodeId = findAdjacentMinionNode(run);
    run = moveToNode(run, minionNodeId, CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(run.combat).toBeDefined();
    if (run.combat) {
      expect(run.combat.playerStatuses.thorns).toBe(3);

      // 1. Enemy Attack triggers Thorns retaliation
      const enemy = run.combat.enemies[0];
      enemy.hp = 50;
      enemy.currentIntent = { type: 'attack', damage: 10, label: 'Attack 10' };
      const enemyHpBefore = enemy.hp;
      run = endTurnAction(run, CONTENT_REGISTRY);
      expect(run.combat!.enemies[0].hp).toBe(enemyHpBefore - 3);

      // 2. Burn, Beat of Death, or Status damage do NOT trigger Thorns retaliation
      // Start next combat with Burn in hand and Beat of Death / Burn check
      let runNonAtk = createNewRun('ironclad', 998, CONTENT_REGISTRY);
      runNonAtk.relics = [{ defId: 'bronze_scales', copies: 1, equipped: true }];
      runNonAtk = moveToNode(runNonAtk, findAdjacentMinionNode(runNonAtk), CONTENT_REGISTRY);
      expect(runNonAtk.combat).toBeDefined();
      if (runNonAtk.combat) {
        runNonAtk.combat.hand = [{ uid: 'b_1', defId: 'burn', upgrades: 0 }];
        runNonAtk.combat.enemies[0].hp = 50;
        runNonAtk.combat.enemies[0].currentIntent = { type: 'defend', block: 0, label: 'Idle' };
        runNonAtk.combat.enemies[0].statuses.beat_of_death = 2;
        const enemyHpBeforeBurn = runNonAtk.combat.enemies[0].hp;
        runNonAtk = endTurnAction(runNonAtk, CONTENT_REGISTRY);
        // Burn and Beat of Death deal damage to player but should NOT trigger Thorns retaliation against enemy
        expect(runNonAtk.combat!.enemies[0].hp).toBe(enemyHpBeforeBurn);
      }
    }
  });

  it('handles edge cases: unequipped relic, Buffer & Block, multi-hit kills, scaled combat potency, and cross-combat reset', () => {
    // 1. Unequipped bronze_scales (equipped: false) does NOT grant thorns or retaliate
    let runUnequipped = createNewRun('ironclad', 1230, CONTENT_REGISTRY);
    runUnequipped.relics = [{ defId: 'bronze_scales', copies: 1, equipped: false }];
    runUnequipped = moveToNode(runUnequipped, findAdjacentMinionNode(runUnequipped), CONTENT_REGISTRY);
    expect(runUnequipped.combat!.playerStatuses.thorns).toBeUndefined();

    // 2. Buffer & full Block still reflect Thorns on enemy attacks
    let runBlock = createNewRun('ironclad', 1231, CONTENT_REGISTRY);
    runBlock.relics = [{ defId: 'bronze_scales', copies: 11, equipped: true }]; // 18 thorns
    runBlock = moveToNode(runBlock, findAdjacentMinionNode(runBlock), CONTENT_REGISTRY);
    runBlock.combat!.block = 100; // full block
    const enemyBlock = runBlock.combat!.enemies[0];
    enemyBlock.hp = 50;
    enemyBlock.currentIntent = { type: 'attack', damage: 5, label: 'Attack 5' };
    const eHpBeforeBlock = enemyBlock.hp;
    runBlock = endTurnAction(runBlock, CONTENT_REGISTRY);
    expect(runBlock.combat!.enemies[0].hp).toBe(eHpBeforeBlock - 18);

    // 3. Multi-hit enemy attacks trigger Thorns per hit and stop remaining hits if Thorns kills the enemy
    let runMulti = createNewRun('ironclad', 1232, CONTENT_REGISTRY);
    runMulti.relics = [{ defId: 'bronze_scales', copies: 11, equipped: true }]; // 18 thorns
    runMulti = moveToNode(runMulti, findAdjacentMinionNode(runMulti), CONTENT_REGISTRY);
    const enemyMulti = runMulti.combat!.enemies[0];
    enemyMulti.hp = 10; // Low HP, dies on first hit retaliation (18 damage >= 10 HP)
    enemyMulti.currentIntent = { type: 'attack', damage: 5, hits: 3, label: 'Attack 5x3' };
    const playerHpBeforeMulti = runMulti.hp;
    runMulti = endTurnAction(runMulti, CONTENT_REGISTRY);
    expect(runMulti.combat!.enemies[0].hp).toBe(0);
    // Enemy died on first hit retaliation, so remaining hits do not execute against player
    expect(runMulti.hp).toBe(playerHpBeforeMulti - 1);

    // 4. Scaled Lv.2-Lv.5 potency in actual combat (e.g. copies: 11 -> 18 thorns)
    let runLv5 = createNewRun('ironclad', 1233, CONTENT_REGISTRY);
    runLv5.relics = [{ defId: 'bronze_scales', copies: 11, equipped: true }];
    runLv5 = moveToNode(runLv5, findAdjacentMinionNode(runLv5), CONTENT_REGISTRY);
    expect(runLv5.combat!.playerStatuses.thorns).toBe(18);

    // 5. Cross-combat lifecycle: thorns does not persist/accumulate across separate combats
    let runLifecycle = createNewRun('ironclad', 1234, CONTENT_REGISTRY);
    runLifecycle.relics = [{ defId: 'bronze_scales', copies: 1, equipped: true }];
    runLifecycle = moveToNode(runLifecycle, findAdjacentMinionNode(runLifecycle), CONTENT_REGISTRY);
    expect(runLifecycle.combat!.playerStatuses.thorns).toBe(3);
    for (const e of runLifecycle.combat!.enemies) e.hp = 0;
    runLifecycle = endTurnAction(runLifecycle, CONTENT_REGISTRY); // Victory -> exit combat
    // Move to next combat node
    const nextMinionNodeId = findAdjacentMinionNode(runLifecycle);
    runLifecycle = moveToNode(runLifecycle, nextMinionNodeId, CONTENT_REGISTRY);
    // Thorns resets to 3 for the new combat, does not accumulate from previous combat
    expect(runLifecycle.combat!.playerStatuses.thorns).toBe(3);

    // Also verify unequipped relic stops applying thorns in subsequent combat
    let runUnequippedSub = createNewRun('ironclad', 1235, CONTENT_REGISTRY);
    runUnequippedSub.relics = [{ defId: 'bronze_scales', copies: 1, equipped: false }];
    const unequippedNodeId = findAdjacentMinionNode(runUnequippedSub);
    runUnequippedSub = moveToNode(runUnequippedSub, unequippedNodeId, CONTENT_REGISTRY);
    expect(runUnequippedSub.combat!.playerStatuses.thorns).toBeUndefined();
  });

  it('scales correctly from Lv.1 to Lv.5 ([3, 6, 9, 13, 18])', () => {
    const def = CONTENT_REGISTRY.relics['bronze_scales'];
    expect(getRelicValue(def, 1)).toBe(3);
    expect(getRelicValue(def, 2)).toBe(6);
    expect(getRelicValue(def, 4)).toBe(9);
    expect(getRelicValue(def, 7)).toBe(13);
    expect(getRelicValue(def, 11)).toBe(18);
  });
});

describe("Slaver's Collar Relic (Boss StS Rework)", () => {
  it('has correct def properties, nonScalable flag, valuesByLevel, and descriptionTemplate', () => {
    const def = CONTENT_REGISTRY.relics['slavers_collar'];
    expect(def).toBeDefined();
    expect(def.rarity).toBe('boss');
    expect(def.nonScalable).toBe(true);
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('elite_boss_turn_energy');
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(def.descriptionTemplate).toBe(
      'During Boss and Elite combats, gain +{val} Energy at the start of each turn.',
    );
    expect(formatRelicDescription(def, 1)).toBe(
      'During Boss and Elite combats, gain +1 Energy at the start of each turn.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'During Boss and Elite combats, gain +1 Energy at the start of each turn.',
    );
  });

  it('auto-salvages duplicate pickups for +75 Souls instead of merging levels (nonScalable: true)', () => {
    const def = CONTENT_REGISTRY.relics['slavers_collar'];
    let run = createNewRun('ironclad', 4100, CONTENT_REGISTRY);
    const first = addRelicToState(run, 'slavers_collar', def);
    expect(first.merged).toBe(false);
    expect(first.newLevel).toBe(1);
    expect(first.dismantledForSouls).toBeUndefined();

    const soulsBeforeDup = run.souls;
    const dup = addRelicToState(run, 'slavers_collar', def);
    expect(dup.merged).toBe(false);
    expect(dup.oldLevel).toBe(1);
    expect(dup.newLevel).toBe(1);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBeforeDup + 75);
    expect(run.relics.find((r) => r.defId === 'slavers_collar')?.copies).toBe(1);

    // End-to-end via claimRelicReward with CONTENT_REGISTRY
    run.reward = {
      sourceNodeId: 'boss_1',
      soulsGained: 50,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'slavers_collar',
      relicClaimed: false,
      relicPouchGained: false,
      isBoss: true,
    };
    const soulsBeforeClaim = run.souls;
    run = claimRelicReward(run, CONTENT_REGISTRY);
    expect(run.souls).toBe(soulsBeforeClaim + 75);
    expect(run.reward?.relicMergeInfo?.dismantledForSouls).toBe(75);
    expect(run.reward?.relicMergeInfo?.merged).toBe(false);
    expect(run.relics.find((r) => r.defId === 'slavers_collar')?.copies).toBe(1);
  });

  it('grants +1 Energy at start of every turn during Elite and Boss combats', () => {
    // 1. Elite combat (Turn 1 and Turn 2)
    let runElite = createNewRun('ironclad', 4101, CONTENT_REGISTRY, 0, 'dev');
    runElite.relics = [{ defId: 'slavers_collar', copies: 1, equipped: true }];
    const eliteNode = Object.values(runElite.map.nodes).find((n) => n.type === 'elite' && n.active)!;
    expect(eliteNode).toBeDefined();
    runElite.playerX = eliteNode.x;
    runElite.playerY = eliteNode.y;
    runElite = interactWithNodeAction(runElite, eliteNode.id, CONTENT_REGISTRY);
    expect(runElite.screen).toBe('combat');
    expect(runElite.combat!.isElite).toBe(true);
    expect(runElite.combat!.isBoss).toBe(false);
    expect(runElite.combat!.turn).toBe(1);
    expect(runElite.combat!.energy).toBe(runElite.combat!.maxEnergy + 1);
    expect(
      runElite.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'slavers_collar',
      ),
    ).toBe(true);

    // Spend energy and advance to Turn 2 -> still gains +1 Energy
    runElite.combat!.energy = 0;
    for (const e of runElite.combat!.enemies) {
      e.hp = 100;
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }
    runElite = endTurnAction(runElite, CONTENT_REGISTRY);
    expect(runElite.combat!.turn).toBe(2);
    expect(runElite.combat!.energy).toBe(runElite.combat!.maxEnergy + 1);

    // 2. Boss combat (Turn 1 and Turn 2)
    let runBoss = createNewRun('ironclad', 4102, CONTENT_REGISTRY, 0, 'dev');
    runBoss.relics = [{ defId: 'slavers_collar', copies: 1, equipped: true }];
    const bossNode = Object.values(runBoss.map.nodes).find((n) => n.type === 'boss' && n.active)!;
    expect(bossNode).toBeDefined();
    runBoss.playerX = bossNode.x;
    runBoss.playerY = bossNode.y;
    runBoss = interactWithNodeAction(runBoss, bossNode.id, CONTENT_REGISTRY);
    expect(runBoss.screen).toBe('combat');
    expect(runBoss.combat!.isBoss).toBe(true);
    expect(runBoss.combat!.turn).toBe(1);
    expect(runBoss.combat!.energy).toBe(runBoss.combat!.maxEnergy + 1);

    runBoss.combat!.energy = 0;
    for (const e of runBoss.combat!.enemies) {
      e.hp = 200;
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }
    runBoss = endTurnAction(runBoss, CONTENT_REGISTRY);
    expect(runBoss.combat!.turn).toBe(2);
    expect(runBoss.combat!.energy).toBe(runBoss.combat!.maxEnergy + 1);
  });

  it('grants 0 bonus Energy in normal minion combats, when unequipped, and stacks with other Energy relics', () => {
    // 1. Normal minion combat gets 0 bonus Energy and no relic_proc VFX
    let runMinion = createNewRun('ironclad', 4103, CONTENT_REGISTRY);
    runMinion.relics = [{ defId: 'slavers_collar', copies: 1, equipped: true }];
    runMinion = moveToNode(runMinion, findAdjacentMinionNode(runMinion), CONTENT_REGISTRY);
    expect(runMinion.combat!.isElite).toBe(false);
    expect(runMinion.combat!.isBoss).toBe(false);
    expect(runMinion.combat!.energy).toBe(runMinion.combat!.maxEnergy);
    expect(
      runMinion.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'slavers_collar',
      ),
    ).toBe(false);
    runMinion.combat!.energy = 0;
    for (const e of runMinion.combat!.enemies) {
      e.hp = 50;
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }
    runMinion = endTurnAction(runMinion, CONTENT_REGISTRY);
    expect(runMinion.combat!.turn).toBe(2);
    expect(runMinion.combat!.energy).toBe(runMinion.combat!.maxEnergy);

    // 2. Unequipped slavers_collar grants 0 bonus Energy even in Elite combat
    let runUnequipped = createNewRun('ironclad', 4104, CONTENT_REGISTRY, 0, 'dev');
    runUnequipped.relics = [{ defId: 'slavers_collar', copies: 1, equipped: false }];
    const eliteNode = Object.values(runUnequipped.map.nodes).find((n) => n.type === 'elite' && n.active)!;
    runUnequipped.playerX = eliteNode.x;
    runUnequipped.playerY = eliteNode.y;
    runUnequipped = interactWithNodeAction(runUnequipped, eliteNode.id, CONTENT_REGISTRY);
    expect(runUnequipped.combat!.isElite).toBe(true);
    expect(runUnequipped.combat!.energy).toBe(runUnequipped.combat!.maxEnergy);

    // 3. Stacks with Philosopher's Stone in Boss combat (+2 Energy/turn total)
    let runStacked = createNewRun('ironclad', 4105, CONTENT_REGISTRY, 0, 'dev');
    runStacked.relics = [
      { defId: 'philosophers_stone', copies: 1, equipped: true },
      { defId: 'slavers_collar', copies: 1, equipped: true },
    ];
    const bossNode = Object.values(runStacked.map.nodes).find((n) => n.type === 'boss' && n.active)!;
    runStacked.playerX = bossNode.x;
    runStacked.playerY = bossNode.y;
    runStacked = interactWithNodeAction(runStacked, bossNode.id, CONTENT_REGISTRY);
    expect(runStacked.combat!.isBoss).toBe(true);
    expect(runStacked.combat!.energy).toBe(runStacked.combat!.maxEnergy + 2);
  });

  it('maintains cross-combat lifecycle on a single run (Elite -> Minion -> unequip -> Boss -> re-equip -> Elite)', () => {
    let run = createNewRun('ironclad', 4106, CONTENT_REGISTRY, 0, 'dev');
    run.relics = [{ defId: 'slavers_collar', copies: 1, equipped: true }];

    const elites = Object.values(run.map.nodes).filter((n) => n.type === 'elite' && n.active);
    const minion = Object.values(run.map.nodes).find((n) => n.type === 'minion' && n.active)!;
    const boss = Object.values(run.map.nodes).find(
      (n) => n.type === 'boss' && n.active && n.id !== run.map.finalBossNodeId,
    ) ?? Object.values(run.map.nodes).find((n) => n.type === 'boss' && n.active)!;
    expect(elites.length).toBeGreaterThanOrEqual(2);
    expect(minion).toBeDefined();
    expect(boss).toBeDefined();

    // 1. Win an Elite combat where +1 Energy applies and relic_proc VFX fires
    run.playerX = elites[0].x;
    run.playerY = elites[0].y;
    run = interactWithNodeAction(run, elites[0].id, CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(run.combat!.isElite).toBe(true);
    expect(run.combat!.energy).toBe(run.combat!.maxEnergy + 1);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'slavers_collar',
      ),
    ).toBe(true);
    for (const e of run.combat!.enemies) e.hp = 0;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.screen).toBe('reward');
    run = finishReward(run);
    expect(run.screen).toBe('map');

    // 2. Enter a normal Minion combat on the SAME run -> 0 bonus Energy & no relic_proc VFX
    run.playerX = minion.x;
    run.playerY = minion.y;
    run = interactWithNodeAction(run, minion.id, CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(run.combat!.isElite).toBe(false);
    expect(run.combat!.isBoss).toBe(false);
    expect(run.combat!.energy).toBe(run.combat!.maxEnergy);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'slavers_collar',
      ),
    ).toBe(false);
    for (const e of run.combat!.enemies) e.hp = 0;
    run = endTurnAction(run, CONTENT_REGISTRY);
    run = finishReward(run);
    expect(run.screen).toBe('map');

    // 3. Toggle Slaver's Collar OFF between combats, then enter Boss combat -> 0 bonus Energy
    run = toggleEquipRelicAction(run, 'slavers_collar');
    expect(run.relics.find((r) => r.defId === 'slavers_collar')?.equipped).toBe(false);
    run.playerX = boss.x;
    run.playerY = boss.y;
    run = interactWithNodeAction(run, boss.id, CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(run.combat!.isBoss).toBe(true);
    expect(run.combat!.energy).toBe(run.combat!.maxEnergy);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'slavers_collar',
      ),
    ).toBe(false);
    for (const e of run.combat!.enemies) e.hp = 0;
    run = endTurnAction(run, CONTENT_REGISTRY);
    run = finishReward(run);

    // 4. Toggle Slaver's Collar back ON and enter a second Elite combat -> +1 Energy resumes
    if (run.screen === 'map') {
      run = toggleEquipRelicAction(run, 'slavers_collar');
      expect(run.relics.find((r) => r.defId === 'slavers_collar')?.equipped).toBe(true);
      run.playerX = elites[1].x;
      run.playerY = elites[1].y;
      run = interactWithNodeAction(run, elites[1].id, CONTENT_REGISTRY);
      expect(run.screen).toBe('combat');
      expect(run.combat!.isElite).toBe(true);
      expect(run.combat!.energy).toBe(run.combat!.maxEnergy + 1);
      expect(
        run.combat!.vfxQueue.some(
          (v) => v.kind === 'relic_proc' && v.relicId === 'slavers_collar',
        ),
      ).toBe(true);
    }
  });
});

describe('Akabeko Relic (Common StS 1+2)', () => {
  it('has correct def properties, Lv.1->5 scaling, and formatRelicDescription', () => {
    const def = CONTENT_REGISTRY.relics['akabeko'];
    expect(def).toBeDefined();
    expect(def.rarity).toBe('common');
    expect(def.hook).toBe('onBattleStart');
    expect(def.effectKind).toBe('start_vigor');
    expect(def.valuesByLevel).toEqual([8, 12, 17, 23, 30]);
    expect(def.descriptionTemplate).toBe(
      'Your first Attack each combat deals +{val} additional damage.',
    );
    expect(formatRelicDescription(def, 1)).toBe(
      'Your first Attack each combat deals +8 additional damage.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Your first Attack each combat deals +30 additional damage.',
    );

    expect(getRelicLevel(1)).toBe(1);
    expect(getRelicValue(def, 1)).toBe(8);
    expect(getRelicLevel(2)).toBe(2);
    expect(getRelicValue(def, 2)).toBe(12);
    expect(getRelicLevel(4)).toBe(3);
    expect(getRelicValue(def, 4)).toBe(17);
    expect(getRelicLevel(7)).toBe(4);
    expect(getRelicValue(def, 7)).toBe(23);
    expect(getRelicLevel(11)).toBe(5);
    expect(getRelicValue(def, 11)).toBe(30);
  });

  it('grants Vigor at combat start, updates previewCardDamage/computeLiveCardMetrics, and persists through Skills/Powers/turns until an Attack finishes', () => {
    let run = createNewRun('ironclad', 5101, CONTENT_REGISTRY);
    run.relics = [{ defId: 'akabeko', copies: 1, equipped: true }];
    const nodeId = findAdjacentMinionNode(run);
    run = moveToNode(run, nodeId, CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(run.combat!.playerStatuses.vigor).toBe(8);
    expect(
      run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'akabeko'),
    ).toBe(true);

    const enemy = run.combat!.enemies[0];
    enemy.hp = 100;
    enemy.maxHp = 100;
    enemy.block = 0;
    enemy.statuses = {};
    delete run.combat!.playerStatuses.strength;

    const strike = { uid: 'test_strike_1', defId: 'ic_strike', upgrades: 0 };
    const twin = { uid: 'test_twin_1', defId: 'ic_twin_strike', upgrades: 0 };
    const heavy = { uid: 'test_heavy_1', defId: 'ic_heavy_blade', upgrades: 0 };
    const defend = { uid: 'test_defend_1', defId: 'ic_defend', upgrades: 0 };
    const inflame = { uid: 'test_inflame_1', defId: 'ic_inflame', upgrades: 0 };

    // previewCardDamage & computeLiveCardMetrics reflect Vigor (+8) for Attacks
    expect(previewCardDamage(run, run.combat!, 6, enemy)).toBe(14);
    const strikeMetrics = computeLiveCardMetrics(
      run,
      run.combat!,
      strike,
      CONTENT_REGISTRY.cards['ic_strike'],
      enemy,
    );
    expect(strikeMetrics.liveDamage).toBe(14);
    expect(strikeMetrics.description).toContain('14');

    const twinMetrics = computeLiveCardMetrics(
      run,
      run.combat!,
      twin,
      CONTENT_REGISTRY.cards['ic_twin_strike'],
      enemy,
    );
    expect(twinMetrics.liveDamage).toBe(13); // 5 + 8 per hit

    // Heavy Blade: Strength applies 3x, Vigor applies 1x (+8)
    run.combat!.playerStatuses.strength = 2;
    const heavyMetrics = computeLiveCardMetrics(
      run,
      run.combat!,
      heavy,
      CONTENT_REGISTRY.cards['ic_heavy_blade'],
      enemy,
    );
    expect(heavyMetrics.liveDamage).toBe(14 + 2 * 3 + 8);
    delete run.combat!.playerStatuses.strength;

    // Lethal detection includes Vigor
    enemy.hp = 14;
    expect(
      computeLiveCardMetrics(run, run.combat!, strike, CONTENT_REGISTRY.cards['ic_strike'], enemy)
        .isLethal,
    ).toBe(true);
    enemy.hp = 15;
    expect(
      computeLiveCardMetrics(run, run.combat!, strike, CONTENT_REGISTRY.cards['ic_strike'], enemy)
        .isLethal,
    ).toBe(false);
    enemy.hp = 100;

    // Skill & Power do not consume Vigor
    run.combat!.energy = 5;
    run.combat!.hand = [defend, inflame, strike];
    run = playCardAction(run, defend.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.vigor).toBe(8);
    run = playCardAction(run, inflame.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.vigor).toBe(8);
    expect(run.combat!.playerStatuses.strength).toBe(2);

    // End turn without playing an Attack: Vigor persists into Turn 2
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.playerStatuses.vigor).toBe(8);

    // Playing first Attack deals base + Strength(2) + Vigor(8) = 16 and consumes Vigor
    const strike2 = { uid: 'test_strike_2', defId: 'ic_strike', upgrades: 0 };
    const strike3 = { uid: 'test_strike_3', defId: 'ic_strike', upgrades: 0 };
    run.combat!.hand = [strike2, strike3];
    run.combat!.energy = 3;
    const hpBefore = run.combat!.enemies[0].hp;
    run = playCardAction(run, strike2.uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(hpBefore - run.combat!.enemies[0].hp).toBe(16);
    expect(run.combat!.playerStatuses.vigor).toBeUndefined();

    // Subsequent Attack does NOT receive Vigor (6 + Strength(2) = 8)
    const afterMetrics = computeLiveCardMetrics(
      run,
      run.combat!,
      strike3,
      CONTENT_REGISTRY.cards['ic_strike'],
      run.combat!.enemies[0],
    );
    expect(afterMetrics.liveDamage).toBe(8);
    const hpBefore2 = run.combat!.enemies[0].hp;
    run = playCardAction(run, strike3.uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(hpBefore2 - run.combat!.enemies[0].hp).toBe(8);
  });

  it('applies Vigor to every hit of multi-hit Attacks (Twin Strike, Pummel, Whirlwind) then consumes it, and scales at Lv.5', () => {
    // 1. Twin Strike (5 dmg x 2) with Lv.1 Akabeko (+8) -> (5 + 8) * 2 = 26
    let runTwin = createNewRun('ironclad', 5102, CONTENT_REGISTRY);
    runTwin.relics = [{ defId: 'akabeko', copies: 1, equipped: true }];
    runTwin = moveToNode(runTwin, findAdjacentMinionNode(runTwin), CONTENT_REGISTRY);
    const e1 = runTwin.combat!.enemies[0];
    e1.hp = 100;
    e1.maxHp = 100;
    e1.block = 0;
    e1.statuses = {};
    delete runTwin.combat!.playerStatuses.strength;
    const twin = { uid: 'ak_twin', defId: 'ic_twin_strike', upgrades: 0 };
    runTwin.combat!.hand = [twin];
    runTwin.combat!.energy = 3;
    runTwin = playCardAction(runTwin, twin.uid, e1.uid, CONTENT_REGISTRY);
    expect(100 - runTwin.combat!.enemies[0].hp).toBe(26);
    expect(runTwin.combat!.playerStatuses.vigor).toBeUndefined();

    // 2. Pummel (2 dmg x 4) with Lv.5 Akabeko (copies: 11 -> +30) -> (2 + 30) * 4 = 128
    let runPummel = createNewRun('ironclad', 5103, CONTENT_REGISTRY);
    runPummel.relics = [{ defId: 'akabeko', copies: 11, equipped: true }];
    runPummel = moveToNode(runPummel, findAdjacentMinionNode(runPummel), CONTENT_REGISTRY);
    const e2 = runPummel.combat!.enemies[0];
    e2.hp = 200;
    e2.maxHp = 200;
    e2.block = 0;
    e2.statuses = {};
    delete runPummel.combat!.playerStatuses.strength;
    expect(runPummel.combat!.playerStatuses.vigor).toBe(30);
    const pummel = { uid: 'ak_pummel', defId: 'ic_pummel', upgrades: 0 };
    runPummel.combat!.hand = [pummel];
    runPummel.combat!.energy = 3;
    runPummel = playCardAction(runPummel, pummel.uid, e2.uid, CONTENT_REGISTRY);
    expect(200 - runPummel.combat!.enemies[0].hp).toBe(128);
    expect(runPummel.combat!.playerStatuses.vigor).toBeUndefined();

    // 3. Whirlwind (5 dmg X times to ALL enemies) with 2 Energy -> (5 + 8) * 2 = 26
    let runWhirl = createNewRun('ironclad', 5104, CONTENT_REGISTRY);
    runWhirl.relics = [{ defId: 'akabeko', copies: 1, equipped: true }];
    runWhirl = moveToNode(runWhirl, findAdjacentMinionNode(runWhirl), CONTENT_REGISTRY);
    for (const e of runWhirl.combat!.enemies) {
      e.hp = 100;
      e.maxHp = 100;
      e.block = 0;
      e.statuses = {};
    }
    delete runWhirl.combat!.playerStatuses.strength;
    const whirl = { uid: 'ak_whirl', defId: 'ic_whirlwind', upgrades: 0 };
    runWhirl.combat!.hand = [whirl];
    runWhirl.combat!.energy = 2;
    runWhirl = playCardAction(runWhirl, whirl.uid, undefined, CONTENT_REGISTRY);
    for (const e of runWhirl.combat!.enemies) {
      expect(100 - e.hp).toBe(26);
    }
    expect(runWhirl.combat!.playerStatuses.vigor).toBeUndefined();
  });

  it('handles edge cases: unequipped Akabeko, X=0 Whirlwind, and Double Tap replay', () => {
    // 1. Unequipped Akabeko does not grant Vigor
    let runUnequipped = createNewRun('ironclad', 5105, CONTENT_REGISTRY);
    runUnequipped.relics = [{ defId: 'akabeko', copies: 1, equipped: false }];
    runUnequipped = moveToNode(
      runUnequipped,
      findAdjacentMinionNode(runUnequipped),
      CONTENT_REGISTRY,
    );
    expect(runUnequipped.combat!.playerStatuses.vigor).toBeUndefined();

    // 2. Whirlwind at 0 Energy still counts as an Attack and consumes Vigor
    let runZeroX = createNewRun('ironclad', 5106, CONTENT_REGISTRY);
    runZeroX.relics = [{ defId: 'akabeko', copies: 1, equipped: true }];
    runZeroX = moveToNode(runZeroX, findAdjacentMinionNode(runZeroX), CONTENT_REGISTRY);
    const whirl0 = { uid: 'ak_whirl0', defId: 'ic_whirlwind', upgrades: 0 };
    runZeroX.combat!.hand = [whirl0];
    runZeroX.combat!.energy = 0;
    runZeroX = playCardAction(runZeroX, whirl0.uid, undefined, CONTENT_REGISTRY);
    expect(runZeroX.combat!.playerStatuses.vigor).toBeUndefined();

    // 3. Double Tap: first copy gets +8 Vigor (6+8=14), second copy does not (6) -> total 20
    let runDup = createNewRun('ironclad', 5107, CONTENT_REGISTRY);
    runDup.relics = [{ defId: 'akabeko', copies: 1, equipped: true }];
    runDup = moveToNode(runDup, findAdjacentMinionNode(runDup), CONTENT_REGISTRY);
    const enemy = runDup.combat!.enemies[0];
    enemy.hp = 100;
    enemy.maxHp = 100;
    enemy.block = 0;
    enemy.statuses = {};
    delete runDup.combat!.playerStatuses.strength;
    const dtap = { uid: 'ak_dtap', defId: 'ic_double_tap', upgrades: 0 };
    const strike = { uid: 'ak_strike_dt', defId: 'ic_strike', upgrades: 0 };
    runDup.combat!.hand = [dtap, strike];
    runDup.combat!.energy = 3;
    runDup = playCardAction(runDup, dtap.uid, undefined, CONTENT_REGISTRY);
    expect(runDup.combat!.playerStatuses.vigor).toBe(8);
    runDup = playCardAction(runDup, strike.uid, enemy.uid, CONTENT_REGISTRY);
    expect(100 - runDup.combat!.enemies[0].hp).toBe(20);
    expect(runDup.combat!.playerStatuses.vigor).toBeUndefined();
  });
});

describe('Centennial Puzzle Relic (Common StS 1+2)', () => {
  it('has correct def properties, Lv.1->5 scaling, and formatRelicDescription', () => {
    const def = CONTENT_REGISTRY.relics['centennial_puzzle'];
    expect(def).toBeDefined();
    expect(def.id).toBe('centennial_puzzle');
    expect(def.name).toBe('Ivory Labyrinth');
    expect(def.rarity).toBe('common');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onHpLost');
    expect(def.effectKind).toBe('first_hp_loss_draw');
    expect(def.valuesByLevel).toEqual([3, 4, 4, 5, 6]);
    expect(formatRelicDescription(def, 1)).toBe(
      'The first time you lose HP each combat, draw 3 cards.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'The first time you lose HP each combat, draw 6 cards.',
    );

    expect(getRelicLevel(1)).toBe(1);
    expect(getRelicValue(def, 1)).toBe(3);
    expect(getRelicLevel(2)).toBe(2);
    expect(getRelicValue(def, 2)).toBe(4);
    expect(getRelicLevel(4)).toBe(3);
    expect(getRelicValue(def, 4)).toBe(4);
    expect(getRelicLevel(7)).toBe(4);
    expect(getRelicValue(def, 7)).toBe(5);
    expect(getRelicLevel(11)).toBe(5);
    expect(getRelicValue(def, 11)).toBe(6);
  });

  it('triggers once per combat on self-harm cards (Bloodletting, Hemokinesis, Offering) and scales at Lv.5', () => {
    // 1. Lv.1: Bloodletting loses 3 HP -> draws 3 cards; subsequent Hemokinesis does NOT trigger again
    let run = createNewRun('ironclad', 6101, CONTENT_REGISTRY);
    run.relics = [{ defId: 'centennial_puzzle', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.combat!.centennialPuzzleTriggered).toBe(false);

    const enemy = run.combat!.enemies[0];
    enemy.hp = 100;
    enemy.maxHp = 100;
    const bloodletting = { uid: 'cp_bl', defId: 'ic_bloodletting', upgrades: 0 };
    const hemokinesis = { uid: 'cp_hk', defId: 'ic_hemokinesis', upgrades: 0 };
    run.combat!.hand = [bloodletting, hemokinesis];
    run.combat!.drawPile = [
      { uid: 'cp_d1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'cp_d2', defId: 'ic_strike', upgrades: 0 },
      { uid: 'cp_d3', defId: 'ic_strike', upgrades: 0 },
      { uid: 'cp_d4', defId: 'ic_defend', upgrades: 0 },
      { uid: 'cp_d5', defId: 'ic_defend', upgrades: 0 },
    ];
    run.combat!.discardPile = [];
    run.combat!.energy = 3;
    const hpBefore = run.hp;

    run = playCardAction(run, bloodletting.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(hpBefore - 3);
    expect(run.combat!.centennialPuzzleTriggered).toBe(true);
    // Had [hemokinesis] left after playing bloodletting, plus 3 drawn = 4
    expect(run.combat!.hand.length).toBe(4);
    expect(run.combat!.drawPile.length).toBe(2);

    // Second HP loss in same combat (Hemokinesis) does NOT draw additional cards
    run = playCardAction(run, hemokinesis.uid, enemy.uid, CONTENT_REGISTRY);
    expect(run.hp).toBe(hpBefore - 5);
    expect(run.combat!.hand.length).toBe(3);
    expect(run.combat!.drawPile.length).toBe(2);

    // 2. Lv.5 (copies: 11 -> draw 6) with Offering (lose 6 HP, draw 3)
    let runLv5 = createNewRun('ironclad', 6102, CONTENT_REGISTRY);
    runLv5.relics = [{ defId: 'centennial_puzzle', copies: 11, equipped: true }];
    runLv5 = moveToNode(runLv5, findAdjacentMinionNode(runLv5), CONTENT_REGISTRY);
    const offering = { uid: 'cp_off', defId: 'ic_offering', upgrades: 0 };
    runLv5.combat!.hand = [offering];
    runLv5.combat!.drawPile = Array.from({ length: 12 }, (_, idx) => ({
      uid: `cp_lv5_${idx}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    runLv5.combat!.discardPile = [];
    runLv5 = playCardAction(runLv5, offering.uid, undefined, CONTENT_REGISTRY);
    expect(runLv5.combat!.centennialPuzzleTriggered).toBe(true);
    // 6 from Centennial Puzzle Lv.5 + 3 from Offering = 9 cards
    expect(runLv5.combat!.hand.length).toBe(9);
    expect(runLv5.combat!.drawPile.length).toBe(3);
  });

  it('triggers on unblocked enemy attack HP loss, ignores Block/Buffer, and resets next combat', () => {
    let run = createNewRun('ironclad', 6103, CONTENT_REGISTRY);
    run.attributes.insight = 0; // Prevent random +1 Insight turn-start draw in deterministic hand-count assertions
    run.relics = [{ defId: 'centennial_puzzle', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);

    const enemy = run.combat!.enemies[0];
    enemy.hp = 80;
    enemy.maxHp = 80;
    enemy.statuses = {};
    run.combat!.enemies = [enemy];

    // 1. Fully blocked enemy attack does NOT trigger Centennial Puzzle
    run.combat!.block = 20;
    run.combat!.hand = [];
    run.combat!.drawPile = Array.from({ length: 10 }, (_, idx) => ({
      uid: `cp_atk_${idx}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    run.combat!.discardPile = [];
    enemy.currentIntent = { type: 'attack', damage: 10, label: 'Attack 10' };
    const hpAfterBlock = run.hp;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.hp).toBe(hpAfterBlock);
    expect(run.combat!.centennialPuzzleTriggered).toBe(false);
    // Only normal 5-card turn start draw happened
    expect(run.combat!.hand.length).toBe(5);

    // 2. Buffer prevents HP loss and does NOT trigger Centennial Puzzle
    run.combat!.block = 0;
    run.combat!.playerStatuses.buffer = 1;
    run.combat!.hand = [];
    run.combat!.drawPile = Array.from({ length: 10 }, (_, idx) => ({
      uid: `cp_buf_${idx}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    run.combat!.discardPile = [];
    run.combat!.enemies[0].currentIntent = { type: 'attack', damage: 12, label: 'Attack 12' };
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.hp).toBe(hpAfterBlock);
    expect(run.combat!.playerStatuses.buffer).toBeUndefined();
    expect(run.combat!.centennialPuzzleTriggered).toBe(false);
    expect(run.combat!.hand.length).toBe(5);

    // 3. Unblocked enemy attack triggers Centennial Puzzle (3 cards) + turn start draw (5 cards) = 8 cards
    run.combat!.block = 0;
    run.combat!.hand = [];
    run.combat!.drawPile = Array.from({ length: 10 }, (_, idx) => ({
      uid: `cp_hit_${idx}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    run.combat!.discardPile = [];
    run.combat!.enemies[0].currentIntent = { type: 'attack', damage: 8, label: 'Attack 8' };
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.hp).toBe(hpAfterBlock - 8);
    expect(run.combat!.centennialPuzzleTriggered).toBe(true);
    expect(run.combat!.hand.length).toBe(8);

    // 4. Subsequent enemy attack in same combat does NOT trigger again
    run.combat!.hand = [];
    run.combat!.drawPile = Array.from({ length: 10 }, (_, idx) => ({
      uid: `cp_hit2_${idx}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    run.combat!.discardPile = [];
    run.combat!.enemies[0].currentIntent = { type: 'attack', damage: 5, label: 'Attack 5' };
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.hp).toBe(hpAfterBlock - 13);
    expect(run.combat!.hand.length).toBe(5);

    // 5. Cross-combat reset: winning combat and entering next combat resets flag
    for (const e of run.combat!.enemies) e.hp = 0;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.screen).not.toBe('combat');
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(run.combat!.centennialPuzzleTriggered).toBe(false);
    const blNext = { uid: 'cp_bl_next', defId: 'ic_bloodletting', upgrades: 0 };
    run.combat!.hand = [blNext];
    run.combat!.drawPile = Array.from({ length: 5 }, (_, idx) => ({
      uid: `cp_next_${idx}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    run = playCardAction(run, blNext.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.centennialPuzzleTriggered).toBe(true);
    expect(run.combat!.hand.length).toBe(3);
  });

  it('respects no_draw, MAX_HAND=10, unequipped state, and lethal HP loss', () => {
    // 1. no_draw prevents drawing (Battle Trance -> Bloodletting)
    let runNoDraw = createNewRun('ironclad', 6104, CONTENT_REGISTRY);
    runNoDraw.relics = [{ defId: 'centennial_puzzle', copies: 1, equipped: true }];
    runNoDraw = moveToNode(runNoDraw, findAdjacentMinionNode(runNoDraw), CONTENT_REGISTRY);
    const trance = { uid: 'cp_trance', defId: 'ic_battle_trance', upgrades: 0 };
    const bl = { uid: 'cp_bl_nd', defId: 'ic_bloodletting', upgrades: 0 };
    runNoDraw.combat!.hand = [trance, bl];
    runNoDraw.combat!.drawPile = Array.from({ length: 6 }, (_, idx) => ({
      uid: `cp_nd_${idx}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    runNoDraw.combat!.discardPile = [];
    runNoDraw.combat!.energy = 3;
    runNoDraw = playCardAction(runNoDraw, trance.uid, undefined, CONTENT_REGISTRY);
    expect(runNoDraw.combat!.playerStatuses.no_draw).toBe(1);
    const handCountAfterTrance = runNoDraw.combat!.hand.length;
    runNoDraw = playCardAction(runNoDraw, bl.uid, undefined, CONTENT_REGISTRY);
    expect(runNoDraw.combat!.centennialPuzzleTriggered).toBe(true);
    // Bloodletting left hand, no cards drawn due to no_draw
    expect(runNoDraw.combat!.hand.length).toBe(handCountAfterTrance - 1);

    // 2. MAX_HAND = 10 cap
    let runMaxHand = createNewRun('ironclad', 6105, CONTENT_REGISTRY);
    runMaxHand.relics = [{ defId: 'centennial_puzzle', copies: 11, equipped: true }]; // Lv.5 = draw 6
    runMaxHand = moveToNode(runMaxHand, findAdjacentMinionNode(runMaxHand), CONTENT_REGISTRY);
    const blMax = { uid: 'cp_bl_max', defId: 'ic_bloodletting', upgrades: 0 };
    const fillers = Array.from({ length: 8 }, (_, idx) => ({
      uid: `cp_fill_${idx}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    runMaxHand.combat!.hand = [blMax, ...fillers]; // 9 cards; after playing blMax -> 8 cards
    runMaxHand.combat!.drawPile = Array.from({ length: 6 }, (_, idx) => ({
      uid: `cp_mh_${idx}`,
      defId: 'ic_defend',
      upgrades: 0,
    }));
    runMaxHand.combat!.discardPile = [];
    runMaxHand = playCardAction(runMaxHand, blMax.uid, undefined, CONTENT_REGISTRY);
    expect(runMaxHand.combat!.hand.length).toBe(10);
    expect(runMaxHand.combat!.drawPile.length).toBe(4);

    // 3. Unequipped Centennial Puzzle does NOT trigger
    let runUnequipped = createNewRun('ironclad', 6106, CONTENT_REGISTRY);
    runUnequipped.relics = [{ defId: 'centennial_puzzle', copies: 1, equipped: false }];
    runUnequipped = moveToNode(
      runUnequipped,
      findAdjacentMinionNode(runUnequipped),
      CONTENT_REGISTRY,
    );
    const blUnequip = { uid: 'cp_bl_un', defId: 'ic_bloodletting', upgrades: 0 };
    runUnequipped.combat!.hand = [blUnequip];
    runUnequipped.combat!.drawPile = Array.from({ length: 5 }, (_, idx) => ({
      uid: `cp_un_${idx}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    runUnequipped = playCardAction(runUnequipped, blUnequip.uid, undefined, CONTENT_REGISTRY);
    expect(runUnequipped.combat!.centennialPuzzleTriggered).toBe(false);
    expect(runUnequipped.combat!.hand.length).toBe(0);

    // 4. Lethal HP loss (state.hp -> 0) does NOT draw cards
    let runLethal = createNewRun('ironclad', 6107, CONTENT_REGISTRY);
    runLethal.relics = [{ defId: 'centennial_puzzle', copies: 1, equipped: true }];
    runLethal = moveToNode(runLethal, findAdjacentMinionNode(runLethal), CONTENT_REGISTRY);
    runLethal.hp = 2;
    const blLethal = { uid: 'cp_bl_dead', defId: 'ic_bloodletting', upgrades: 0 };
    runLethal.combat!.hand = [blLethal];
    runLethal.combat!.drawPile = Array.from({ length: 5 }, (_, idx) => ({
      uid: `cp_dead_${idx}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    runLethal = playCardAction(runLethal, blLethal.uid, undefined, CONTENT_REGISTRY);
    expect(runLethal.hp).toBe(0);
    expect(runLethal.combat!.result).toBe('defeat');
    expect(runLethal.combat!.drawPile.length).toBe(5);
  });
});

describe('Red Skull Relic (Ironclad Common StS 1+2)', () => {
  it('has correct def properties, Lv.1->5 scaling, and formatRelicDescription', () => {
    const def = CONTENT_REGISTRY.relics['red_skull'];
    expect(def).toBeDefined();
    expect(def.id).toBe('red_skull');
    expect(def.name).toBe('Bloodstained Cranium');
    expect(def.rarity).toBe('common');
    expect(def.classId).toBe('ironclad');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onBattleStart');
    expect(def.effectKind).toBe('low_hp_strength');
    expect(def.valuesByLevel).toEqual([3, 5, 7, 10, 14]);
    expect(formatRelicDescription(def, 1)).toBe(
      'While your HP is at or below 50%, you have +3 Strength in combat.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'While your HP is at or below 50%, you have +14 Strength in combat.',
    );

    expect(getRelicLevel(1)).toBe(1);
    expect(getRelicValue(def, 1)).toBe(3);
    expect(getRelicLevel(2)).toBe(2);
    expect(getRelicValue(def, 2)).toBe(5);
    expect(getRelicLevel(4)).toBe(3);
    expect(getRelicValue(def, 4)).toBe(7);
    expect(getRelicLevel(7)).toBe(4);
    expect(getRelicValue(def, 7)).toBe(10);
    expect(getRelicLevel(11)).toBe(5);
    expect(getRelicValue(def, 11)).toBe(14);
  });

  it('activates at combat start when HP <= Math.floor(maxHp / 2), stays inactive above 50%, and respects odd/even maxHp', () => {
    // 1. Even maxHp=80: hp=41 -> inactive; hp=40 -> active (+3 Str)
    let runAbove = createNewRun('ironclad', 7101, CONTENT_REGISTRY);
    runAbove.attributes.might = 0; // Keep innate strength deterministic (0)
    runAbove.maxHp = 80;
    runAbove.hp = 41;
    runAbove.relics = [{ defId: 'red_skull', copies: 1, equipped: true }];
    runAbove = moveToNode(runAbove, findAdjacentMinionNode(runAbove), CONTENT_REGISTRY);
    expect(runAbove.combat!.redSkullActive).toBe(false);
    expect(runAbove.combat!.playerStatuses.strength).toBeUndefined();
    expect(
      runAbove.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'red_skull'),
    ).toBe(false);

    let runExact = createNewRun('ironclad', 7102, CONTENT_REGISTRY);
    runExact.attributes.might = 0;
    runExact.maxHp = 80;
    runExact.hp = 40;
    runExact.relics = [{ defId: 'red_skull', copies: 1, equipped: true }];
    runExact = moveToNode(runExact, findAdjacentMinionNode(runExact), CONTENT_REGISTRY);
    expect(runExact.combat!.redSkullActive).toBe(true);
    expect(runExact.combat!.playerStatuses.strength).toBe(3);
    expect(
      runExact.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'red_skull'),
    ).toBe(true);

    // 2. Odd maxHp=79: floor(79/2) = 39 -> hp=40 inactive, hp=39 active
    let runOddAbove = createNewRun('ironclad', 7103, CONTENT_REGISTRY);
    runOddAbove.attributes.might = 0;
    runOddAbove.maxHp = 79;
    runOddAbove.hp = 40;
    runOddAbove.relics = [{ defId: 'red_skull', copies: 1, equipped: true }];
    runOddAbove = moveToNode(runOddAbove, findAdjacentMinionNode(runOddAbove), CONTENT_REGISTRY);
    expect(runOddAbove.combat!.redSkullActive).toBe(false);
    expect(runOddAbove.combat!.playerStatuses.strength).toBeUndefined();

    let runOddExact = createNewRun('ironclad', 7104, CONTENT_REGISTRY);
    runOddExact.attributes.might = 0;
    runOddExact.maxHp = 79;
    runOddExact.hp = 39;
    runOddExact.relics = [{ defId: 'red_skull', copies: 1, equipped: true }];
    runOddExact = moveToNode(runOddExact, findAdjacentMinionNode(runOddExact), CONTENT_REGISTRY);
    expect(runOddExact.combat!.redSkullActive).toBe(true);
    expect(runOddExact.combat!.playerStatuses.strength).toBe(3);
  });

  it('dynamically activates on enemy hit or self-harm without double-applying, and deactivates when healed above 50% (even with Artifact)', () => {
    let run = createNewRun('ironclad', 7105, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run.maxHp = 80;
    run.hp = 43;
    run.relics = [{ defId: 'red_skull', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.combat!.redSkullActive).toBe(false);
    expect(run.combat!.playerStatuses.strength).toBeUndefined();

    const enemy = run.combat!.enemies[0];
    enemy.hp = 200;
    enemy.maxHp = 200;
    enemy.block = 0;
    enemy.statuses = {};
    run.combat!.enemies = [enemy];

    // 1. Self-harm (Bloodletting -3 HP -> 40/80) dynamically activates Red Skull (+3 Str)
    const bl = { uid: 'rs_bl', defId: 'ic_bloodletting', upgrades: 0 };
    const strike = { uid: 'rs_strike_1', defId: 'ic_strike', upgrades: 0 };
    run.combat!.hand = [bl, strike];
    run.combat!.energy = 3;
    run = playCardAction(run, bl.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(40);
    expect(run.combat!.redSkullActive).toBe(true);
    expect(run.combat!.playerStatuses.strength).toBe(3);

    // Strike deals 6 + 3 = 9 damage
    const eHpBefore = run.combat!.enemies[0].hp;
    run = playCardAction(run, strike.uid, enemy.uid, CONTENT_REGISTRY);
    expect(eHpBefore - run.combat!.enemies[0].hp).toBe(9);

    // 2. Subsequent enemy attack while still <=50% does NOT double-apply Strength
    run.combat!.block = 0;
    run.combat!.enemies[0].currentIntent = { type: 'attack', damage: 5, hits: 2, label: 'Attack 5x2' };
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.hp).toBe(30);
    expect(run.combat!.redSkullActive).toBe(true);
    expect(run.combat!.playerStatuses.strength).toBe(3);

    // 3. Heal above 50% (Reaper lifesteal + Bandage Up) deactivates Red Skull, even if player has Artifact!
    run.combat!.playerStatuses.artifact = 1;
    const reaper = { uid: 'rs_reaper', defId: 'ic_reaper', upgrades: 0 }; // 4 + 3 = 7 damage -> heal 7 -> 37/80
    const bandage1 = { uid: 'rs_band1', defId: 'cl_bandage_up', upgrades: 0 }; // heal 10 -> 47/80 (>40)
    run.combat!.hand = [reaper, bandage1];
    run.combat!.energy = 5;
    run = playCardAction(run, reaper.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(37);
    expect(run.combat!.redSkullActive).toBe(true);
    expect(run.combat!.playerStatuses.strength).toBe(3);

    run = playCardAction(run, bandage1.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(47);
    expect(run.combat!.redSkullActive).toBe(false);
    expect(run.combat!.playerStatuses.strength).toBeUndefined();
    // Artifact must NOT have been consumed by Red Skull deactivation
    expect(run.combat!.playerStatuses.artifact).toBe(1);

    // 4. Dropping back to <=50% via enemy hit re-activates Red Skull cleanly
    run.combat!.block = 0;
    run.combat!.enemies[0].currentIntent = { type: 'attack', damage: 11, label: 'Attack 11' };
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.hp).toBe(36);
    expect(run.combat!.redSkullActive).toBe(true);
    expect(run.combat!.playerStatuses.strength).toBe(3);

    // 5. Regen tick at turn start healing above 50% deactivates Red Skull
    run.hp = 39;
    run.combat!.playerStatuses.regen = 4;
    run.combat!.enemies[0].currentIntent = { type: 'defend', block: 0, label: 'Idle' };
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.hp).toBe(43);
    expect(run.combat!.redSkullActive).toBe(false);
    expect(run.combat!.playerStatuses.strength).toBeUndefined();
  });

  it('handles Lv.5 scaling, Feed maxHp boundary, unequipped state, cross-combat reset, and Ironclad pool restriction', () => {
    // 1. Lv.5 scaling (copies: 11 -> +14 Strength) + Feed maxHp boundary
    let runLv5 = createNewRun('ironclad', 7106, CONTENT_REGISTRY);
    runLv5.attributes.might = 0;
    runLv5.maxHp = 80;
    runLv5.hp = 39; // <= 40, active (+14 Str)
    runLv5.relics = [{ defId: 'red_skull', copies: 11, equipped: true }];
    runLv5 = moveToNode(runLv5, findAdjacentMinionNode(runLv5), CONTENT_REGISTRY);
    expect(runLv5.combat!.redSkullActive).toBe(true);
    expect(runLv5.combat!.playerStatuses.strength).toBe(14);

    // Feed kills an enemy -> maxHp 80->83 (floor 41), hp 39->42 (>41) -> deactivates!
    const e0 = runLv5.combat!.enemies[0];
    e0.hp = 5;
    e0.block = 0;
    const e1 = { ...e0, uid: 'rs_dummy_2', hp: 50, maxHp: 50 };
    runLv5.combat!.enemies = [e0, e1];
    const feed = { uid: 'rs_feed', defId: 'ic_feed', upgrades: 0 };
    runLv5.combat!.hand = [feed];
    runLv5.combat!.energy = 3;
    runLv5 = playCardAction(runLv5, feed.uid, e0.uid, CONTENT_REGISTRY);
    expect(runLv5.maxHp).toBe(83);
    expect(runLv5.hp).toBe(42);
    expect(runLv5.combat!.redSkullActive).toBe(false);
    expect(runLv5.combat!.playerStatuses.strength).toBeUndefined();

    // 2. Cross-combat reset when ending combat active and starting next combat above 50%
    runLv5.hp = 30; // reactivates? Wait, let's test direct next combat
    for (const e of runLv5.combat!.enemies) e.hp = 0;
    runLv5 = endTurnAction(runLv5, CONTENT_REGISTRY);
    expect(runLv5.screen).not.toBe('combat');
    runLv5.hp = runLv5.maxHp;
    runLv5 = moveToNode(runLv5, findAdjacentMinionNode(runLv5), CONTENT_REGISTRY);
    expect(runLv5.combat!.redSkullActive).toBe(false);
    expect(runLv5.combat!.playerStatuses.strength).toBeUndefined();

    // 3. Unequipped Red Skull does not activate at start or mid-combat
    let runUnequipped = createNewRun('ironclad', 7107, CONTENT_REGISTRY);
    runUnequipped.attributes.might = 0;
    runUnequipped.maxHp = 80;
    runUnequipped.hp = 30;
    runUnequipped.relics = [{ defId: 'red_skull', copies: 1, equipped: false }];
    runUnequipped = moveToNode(
      runUnequipped,
      findAdjacentMinionNode(runUnequipped),
      CONTENT_REGISTRY,
    );
    expect(runUnequipped.combat!.redSkullActive).toBe(false);
    expect(runUnequipped.combat!.playerStatuses.strength).toBeUndefined();

    // 4. Class restriction: red_skull belongs to ironclad and is excluded from other classes' shops
    let runSilent = createNewRun('silent', 7108, CONTENT_REGISTRY);
    const shopNode = Object.values(runSilent.map.nodes).find((n) => n.type === 'shop')!;
    runSilent.playerX = shopNode.x;
    runSilent.playerY = shopNode.y;
    runSilent = interactWithNodeAction(runSilent, shopNode.id, CONTENT_REGISTRY);
    expect(
      runSilent.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'red_skull'),
    ).toBe(false);
  });
});

describe('Orichalcum Relic (Common StS)', () => {
  it('has correct def properties, descriptionTemplate, and Lv.1->5 scaling [6, 9, 12, 16, 21]', () => {
    const def = CONTENT_REGISTRY.relics['orichalcum'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Orichalcum');
    expect(def.rarity).toBe('common');
    expect(def.hook).toBe('onTurnEnd');
    expect(def.effectKind).toBe('end_turn_zero_block');
    expect(def.valuesByLevel).toEqual([6, 9, 12, 16, 21]);
    expect(def.descriptionTemplate).toBe('If you end your turn with 0 Block, gain {val} Block.');

    expect(formatRelicDescription(def, 1)).toBe('If you end your turn with 0 Block, gain 6 Block.');
    expect(getRelicValue(def, 1)).toBe(6);
    expect(getRelicValue(def, 2)).toBe(9);
    expect(getRelicValue(def, 4)).toBe(12);
    expect(getRelicValue(def, 7)).toBe(16);
    expect(getRelicValue(def, 11)).toBe(21);
    expect(formatRelicDescription(def, 11)).toBe('If you end your turn with 0 Block, gain 21 Block.');
  });

  it('grants {val} Block at end of turn when Block is 0, blocks enemy attacks, and does NOT fire when Block > 0', () => {
    // 1. Lv.1 with 0 Block -> gains 6 Block and absorbs 8-dmg attack down to 2 HP lost
    let run = createNewRun('ironclad', 8100, CONTENT_REGISTRY);
    run.hp = 80;
    run.relics = [{ defId: 'orichalcum', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.combat).toBeDefined();

    run.combat!.block = 0;
    run.combat!.enemies[0].currentIntent = { type: 'attack', damage: 8, label: 'Attack 8' };
    const afterBeginEnemy = beginEnemyTurnAction(run, CONTENT_REGISTRY);
    expect(afterBeginEnemy.combat!.block).toBe(6);
    expect(
      afterBeginEnemy.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'orichalcum',
      ),
    ).toBe(true);

    const afterTurn = endTurnAction(run, CONTENT_REGISTRY);
    expect(afterTurn.hp).toBe(78);

    // 2. Lv.5 (copies: 11 -> 21 Block) with 0 Block
    let runLv5 = createNewRun('ironclad', 8101, CONTENT_REGISTRY);
    runLv5.relics = [{ defId: 'orichalcum', copies: 11, equipped: true }];
    runLv5 = moveToNode(runLv5, findAdjacentMinionNode(runLv5), CONTENT_REGISTRY);
    runLv5.combat!.block = 0;
    const afterLv5 = beginEnemyTurnAction(runLv5, CONTENT_REGISTRY);
    expect(afterLv5.combat!.block).toBe(21);

    // 3. Ending turn with Block > 0 (even 1 Block) does NOT trigger Orichalcum
    let runWithBlock = createNewRun('ironclad', 8102, CONTENT_REGISTRY);
    runWithBlock.relics = [{ defId: 'orichalcum', copies: 1, equipped: true }];
    runWithBlock = moveToNode(runWithBlock, findAdjacentMinionNode(runWithBlock), CONTENT_REGISTRY);
    runWithBlock.combat!.block = 1;
    const vfxLenBefore = runWithBlock.combat!.vfxQueue.length;
    const afterWithBlock = beginEnemyTurnAction(runWithBlock, CONTENT_REGISTRY);
    expect(afterWithBlock.combat!.block).toBe(1);
    const newVfx = afterWithBlock.combat!.vfxQueue.slice(vfxLenBefore);
    expect(newVfx.some((v) => v.kind === 'relic_proc' && v.relicId === 'orichalcum')).toBe(false);
  });

  it('fires BEFORE Metallicize and Plated Armor so neither prevents Orichalcum from triggering at 0 Block', () => {
    // 1. 0 Block + Orichalcum (6) + Metallicize (3) + Plated Armor (4) -> 6 + 3 + 4 = 13 Block
    let run = createNewRun('ironclad', 8103, CONTENT_REGISTRY);
    run.relics = [{ defId: 'orichalcum', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    run.combat!.block = 0;
    run.combat!.playerStatuses.metallicize = 3;
    run.combat!.playerStatuses.plated_armor = 4;

    const afterBegin = beginEnemyTurnAction(run, CONTENT_REGISTRY);
    expect(afterBegin.combat!.block).toBe(13);
    expect(
      afterBegin.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'orichalcum',
      ),
    ).toBe(true);

    // 2. 2 Block + Metallicize (3) + Plated Armor (4) -> Orichalcum skipped, total = 2 + 3 + 4 = 9 Block
    let runNonZero = createNewRun('ironclad', 8104, CONTENT_REGISTRY);
    runNonZero.relics = [{ defId: 'orichalcum', copies: 1, equipped: true }];
    runNonZero = moveToNode(runNonZero, findAdjacentMinionNode(runNonZero), CONTENT_REGISTRY);
    runNonZero.combat!.block = 2;
    runNonZero.combat!.playerStatuses.metallicize = 3;
    runNonZero.combat!.playerStatuses.plated_armor = 4;

    const afterNonZero = beginEnemyTurnAction(runNonZero, CONTENT_REGISTRY);
    expect(afterNonZero.combat!.block).toBe(9);
  });

  it('triggers Juggernaut via gainPlayerBlock(..., "other") and ignores Dexterity/Frail/Unmovable/unequipped', () => {
    // 1. Juggernaut triggers when Orichalcum grants Block (and kills low-HP enemy cleanly)
    let runJugg = createNewRun('ironclad', 8105, CONTENT_REGISTRY);
    runJugg.relics = [{ defId: 'orichalcum', copies: 1, equipped: true }];
    runJugg = moveToNode(runJugg, findAdjacentMinionNode(runJugg), CONTENT_REGISTRY);
    runJugg.combat!.block = 0;
    runJugg.combat!.playerStatuses.juggernaut = 5;
    runJugg.combat!.enemies = [runJugg.combat!.enemies[0]];
    runJugg.combat!.enemies[0].hp = 5;
    runJugg.combat!.enemies[0].block = 0;
    runJugg.combat!.hand = [{ uid: 'ori_burn', defId: 'burn', upgrades: 0 }];

    const hpBefore = runJugg.hp;
    const afterJugg = endTurnAction(runJugg, CONTENT_REGISTRY);
    expect(afterJugg.combat!.enemies[0].hp).toBe(0);
    expect(afterJugg.combat!.result).toBe('victory');
    // Victory occurred before end-of-turn Burn could hit player
    expect(afterJugg.hp).toBe(hpBefore);

    // 2. Ignores Dexterity, Frail, and Unmovable (source: 'other')
    let runMods = createNewRun('ironclad', 8106, CONTENT_REGISTRY);
    runMods.relics = [{ defId: 'orichalcum', copies: 1, equipped: true }];
    runMods = moveToNode(runMods, findAdjacentMinionNode(runMods), CONTENT_REGISTRY);
    runMods.combat!.block = 0;
    runMods.combat!.playerStatuses.dexterity = 4;
    runMods.combat!.playerStatuses.frail = 2;
    runMods.combat!.playerStatuses.unmovable = 1;
    runMods.combat!.firstCardBlockUsedThisTurn = false;

    const afterMods = beginEnemyTurnAction(runMods, CONTENT_REGISTRY);
    expect(afterMods.combat!.block).toBe(6);
    expect(afterMods.combat!.firstCardBlockUsedThisTurn).toBe(false);

    // 3. Unequipped Orichalcum does NOT grant Block
    let runUnequipped = createNewRun('ironclad', 8107, CONTENT_REGISTRY);
    runUnequipped.relics = [{ defId: 'orichalcum', copies: 1, equipped: false }];
    runUnequipped = moveToNode(runUnequipped, findAdjacentMinionNode(runUnequipped), CONTENT_REGISTRY);
    runUnequipped.combat!.block = 0;

    const afterUnequipped = beginEnemyTurnAction(runUnequipped, CONTENT_REGISTRY);
    expect(afterUnequipped.combat!.block).toBe(0);
  });
});

describe('Pen Nib Relic (Common StS 1+2)', () => {
  it('has correct def properties, Lv.1->5 scaling, and formatRelicDescription', () => {
    const def = CONTENT_REGISTRY.relics['pen_nib'];
    expect(def).toBeDefined();
    expect(def.id).toBe('pen_nib');
    expect(def.name).toBe('Iron Quill');
    expect(def.rarity).toBe('common');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onAttackPlayed');
    expect(def.effectKind).toBe('every_10_attacks_damage_mult');
    expect(def.valuesByLevel).toEqual([200, 225, 250, 275, 300]);
    expect(def.descriptionTemplate).toBe('Every 10th Attack you play deals {val}% damage.');
    expect(formatRelicDescription(def, 1)).toBe('Every 10th Attack you play deals 200% damage.');
    expect(formatRelicDescription(def, 11)).toBe('Every 10th Attack you play deals 300% damage.');

    expect(getRelicLevel(1)).toBe(1);
    expect(getRelicValue(def, 1)).toBe(200);
    expect(getRelicLevel(2)).toBe(2);
    expect(getRelicValue(def, 2)).toBe(225);
    expect(getRelicLevel(4)).toBe(3);
    expect(getRelicValue(def, 4)).toBe(250);
    expect(getRelicLevel(7)).toBe(4);
    expect(getRelicValue(def, 7)).toBe(275);
    expect(getRelicLevel(11)).toBe(5);
    expect(getRelicValue(def, 11)).toBe(300);
  });

  it('tracks counter 0..9 across Attacks, ignores Skills/Powers, updates previewCardDamage/computeLiveCardMetrics at counter === 9, and resets on the 10th Attack', () => {
    let run = createNewRun('ironclad', 9101, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run.relics = [{ defId: 'pen_nib', copies: 1, equipped: true, counter: 0 }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const enemy = run.combat!.enemies[0];
    enemy.hp = 200;
    enemy.maxHp = 200;
    enemy.block = 0;
    enemy.statuses = {};
    delete run.combat!.playerStatuses.strength;

    const strikeDef = CONTENT_REGISTRY.cards['ic_strike'];
    const defendDef = CONTENT_REGISTRY.cards['ic_defend'];

    // Play 1 Skill and 1 Power first: counter remains 0
    const defend = { uid: 'pn_def1', defId: 'ic_defend', upgrades: 0 };
    const inflame = { uid: 'pn_inf1', defId: 'ic_inflame', upgrades: 0 };
    run.combat!.hand = [defend, inflame];
    run.combat!.energy = 5;
    run = playCardAction(run, defend.uid, undefined, CONTENT_REGISTRY);
    run = playCardAction(run, inflame.uid, undefined, CONTENT_REGISTRY);
    expect(run.relics.find((r) => r.defId === 'pen_nib')!.counter).toBe(0);
    delete run.combat!.playerStatuses.strength;

    // Play 9 Attacks (counter 0 -> 9): each deals normal 6 damage
    for (let i = 0; i < 9; i++) {
      const s = { uid: `pn_s_${i}`, defId: 'ic_strike', upgrades: 0 };
      const target = run.combat!.enemies[0];
      run.combat!.hand = [s];
      run.combat!.energy = 3;
      expect(previewCardDamage(run, run.combat!, 6, target)).toBe(6);
      const hpBefore = target.hp;
      run = playCardAction(run, s.uid, target.uid, CONTENT_REGISTRY);
      expect(hpBefore - run.combat!.enemies[0].hp).toBe(6);
      expect(run.relics.find((r) => r.defId === 'pen_nib')!.counter).toBe(i + 1);
    }
    expect(run.relics.find((r) => r.defId === 'pen_nib')!.counter).toBe(9);

    // At counter === 9, previewCardDamage and computeLiveCardMetrics reflect 200% (6 -> 12)
    const curEnemy = run.combat!.enemies[0];
    const previewStrike = { uid: 'pn_prev', defId: 'ic_strike', upgrades: 0 };
    const previewDefend = { uid: 'pn_prev_def', defId: 'ic_defend', upgrades: 0 };
    expect(previewCardDamage(run, run.combat!, 6, curEnemy)).toBe(12);
    expect(previewCardDamage(run, run.combat!, 6, curEnemy, false, false, 1, false)).toBe(6);

    const liveStrike = computeLiveCardMetrics(run, run.combat!, previewStrike, strikeDef, curEnemy);
    expect(liveStrike.liveDamage).toBe(12);
    expect(liveStrike.description).toContain('12');

    // Non-attack computeLiveCardMetrics is unaffected
    const liveDefend = computeLiveCardMetrics(run, run.combat!, previewDefend, defendDef, curEnemy);
    expect(liveDefend.liveDamage).toBeUndefined();

    // Lethal detection at counter === 9 includes Pen Nib multiplier
    curEnemy.hp = 12;
    expect(computeLiveCardMetrics(run, run.combat!, previewStrike, strikeDef, curEnemy).isLethal).toBe(true);
    curEnemy.hp = 13;
    expect(computeLiveCardMetrics(run, run.combat!, previewStrike, strikeDef, curEnemy).isLethal).toBe(false);
    curEnemy.hp = 200;

    // Playing a Skill at counter === 9 does NOT consume or reset Pen Nib
    const defend2 = { uid: 'pn_def2', defId: 'ic_defend', upgrades: 0 };
    run.combat!.hand = [defend2];
    run.combat!.energy = 3;
    run = playCardAction(run, defend2.uid, undefined, CONTENT_REGISTRY);
    expect(run.relics.find((r) => r.defId === 'pen_nib')!.counter).toBe(9);

    // 10th Attack deals 12 damage, fires relic_proc VFX, and resets counter to 0
    const vfxLenBefore = run.combat!.vfxQueue.length;
    const tenth = { uid: 'pn_s_10', defId: 'ic_strike', upgrades: 0 };
    run.combat!.hand = [tenth];
    run.combat!.energy = 3;
    const hpBefore10th = run.combat!.enemies[0].hp;
    run = playCardAction(run, tenth.uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(hpBefore10th - run.combat!.enemies[0].hp).toBe(12);
    expect(run.relics.find((r) => r.defId === 'pen_nib')!.counter).toBe(0);
    expect(
      run.combat!.vfxQueue
        .slice(vfxLenBefore)
        .some((v) => v.kind === 'relic_proc' && v.relicId === 'pen_nib'),
    ).toBe(true);

    // Next Attack after reset deals normal 6 damage and sets counter to 1
    expect(previewCardDamage(run, run.combat!, 6, run.combat!.enemies[0])).toBe(6);
    const eleventh = { uid: 'pn_s_11', defId: 'ic_strike', upgrades: 0 };
    run.combat!.hand = [eleventh];
    run.combat!.energy = 3;
    const hpBefore11th = run.combat!.enemies[0].hp;
    run = playCardAction(run, eleventh.uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(hpBefore11th - run.combat!.enemies[0].hp).toBe(6);
    expect(run.relics.find((r) => r.defId === 'pen_nib')!.counter).toBe(1);
  });

  it('scales Lv.1->Lv.5 multipliers (200%/225%/250%/275%/300%) and multiplies multi-hit, Vigor, Stance, Weak, Vulnerable, and Double Tap cleanly', () => {
    const expectedByCopies: Array<[number, number]> = [
      [1, 12], // 200% of 6 = 12
      [2, 13], // 225% of 6 = 13.5 -> 13
      [4, 15], // 250% of 6 = 15
      [7, 16], // 275% of 6 = 16.5 -> 16
      [11, 18], // 300% of 6 = 18
    ];
    for (const [copies, expectedDmg] of expectedByCopies) {
      let r = createNewRun('ironclad', 9102 + copies, CONTENT_REGISTRY);
      r.attributes.might = 0;
      r.relics = [{ defId: 'pen_nib', copies, equipped: true, counter: 9 }];
      r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
      const e = r.combat!.enemies[0];
      e.hp = 100;
      e.maxHp = 100;
      e.block = 0;
      e.statuses = {};
      delete r.combat!.playerStatuses.strength;
      const strike = { uid: `pn_lvl_${copies}`, defId: 'ic_strike', upgrades: 0 };
      r.combat!.hand = [strike];
      r.combat!.energy = 3;
      expect(previewCardDamage(r, r.combat!, 6, e)).toBe(expectedDmg);
      r = playCardAction(r, strike.uid, e.uid, CONTENT_REGISTRY);
      expect(100 - r.combat!.enemies[0].hp).toBe(expectedDmg);
      expect(r.relics.find((x) => x.defId === 'pen_nib')!.counter).toBe(0);
    }

    // Multi-hit Attack (Twin Strike 5x2) + Akabeko (+8 Vigor) at Lv.1 Pen Nib (200%):
    // (5 + 8) * 2 = 26 per hit * 2 hits = 52 total, then both Vigor and Pen Nib reset
    let runMulti = createNewRun('ironclad', 9110, CONTENT_REGISTRY);
    runMulti.attributes.might = 0;
    runMulti.relics = [
      { defId: 'pen_nib', copies: 1, equipped: true, counter: 9 },
      { defId: 'akabeko', copies: 1, equipped: true },
    ];
    runMulti = moveToNode(runMulti, findAdjacentMinionNode(runMulti), CONTENT_REGISTRY);
    const eMulti = runMulti.combat!.enemies[0];
    eMulti.hp = 100;
    eMulti.maxHp = 100;
    eMulti.block = 0;
    eMulti.statuses = {};
    delete runMulti.combat!.playerStatuses.strength;
    const twin = { uid: 'pn_twin', defId: 'ic_twin_strike', upgrades: 0 };
    runMulti.combat!.hand = [twin];
    runMulti.combat!.energy = 3;
    runMulti = playCardAction(runMulti, twin.uid, eMulti.uid, CONTENT_REGISTRY);
    expect(100 - runMulti.combat!.enemies[0].hp).toBe(52);
    expect(runMulti.combat!.playerStatuses.vigor).toBeUndefined();
    expect(runMulti.relics.find((x) => x.defId === 'pen_nib')!.counter).toBe(0);

    // Modifier order: Strike (6) + Str (3) = 9 -> Wrath (x2 = 18) -> Pen Nib (200% = 36) -> Weak (0.75 = 27) -> Vulnerable (1.5 = 40)
    let runMods = createNewRun('ironclad', 9111, CONTENT_REGISTRY);
    runMods.attributes.might = 0;
    runMods.relics = [{ defId: 'pen_nib', copies: 1, equipped: true, counter: 9 }];
    runMods = moveToNode(runMods, findAdjacentMinionNode(runMods), CONTENT_REGISTRY);
    const eMods = runMods.combat!.enemies[0];
    eMods.hp = 100;
    eMods.maxHp = 100;
    eMods.block = 0;
    eMods.statuses = { vulnerable: 1 };
    runMods.combat!.stance = 'wrath';
    runMods.combat!.playerStatuses.strength = 3;
    runMods.combat!.playerStatuses.weak = 1;
    expect(previewCardDamage(runMods, runMods.combat!, 6, eMods)).toBe(40);

    // Double Tap at counter === 9: copy 1 gets 200% (12) & resets to 0; copy 2 gets normal (6) & becomes 1 -> total 18
    let runDt9 = createNewRun('ironclad', 9112, CONTENT_REGISTRY);
    runDt9.attributes.might = 0;
    runDt9.relics = [{ defId: 'pen_nib', copies: 1, equipped: true, counter: 9 }];
    runDt9 = moveToNode(runDt9, findAdjacentMinionNode(runDt9), CONTENT_REGISTRY);
    const eDt9 = runDt9.combat!.enemies[0];
    eDt9.hp = 100;
    eDt9.maxHp = 100;
    eDt9.block = 0;
    eDt9.statuses = {};
    delete runDt9.combat!.playerStatuses.strength;
    const dt9 = { uid: 'pn_dt9', defId: 'ic_double_tap', upgrades: 0 };
    const sDt9 = { uid: 'pn_sdt9', defId: 'ic_strike', upgrades: 0 };
    runDt9.combat!.hand = [dt9, sDt9];
    runDt9.combat!.energy = 3;
    runDt9 = playCardAction(runDt9, dt9.uid, undefined, CONTENT_REGISTRY);
    runDt9 = playCardAction(runDt9, sDt9.uid, eDt9.uid, CONTENT_REGISTRY);
    expect(100 - runDt9.combat!.enemies[0].hp).toBe(18);
    expect(runDt9.relics.find((x) => x.defId === 'pen_nib')!.counter).toBe(1);

    // Double Tap at counter === 8: copy 1 deals normal (6) & becomes 9; copy 2 gets 200% (12) & resets to 0 -> total 18
    let runDt8 = createNewRun('ironclad', 9113, CONTENT_REGISTRY);
    runDt8.attributes.might = 0;
    runDt8.relics = [{ defId: 'pen_nib', copies: 1, equipped: true, counter: 8 }];
    runDt8 = moveToNode(runDt8, findAdjacentMinionNode(runDt8), CONTENT_REGISTRY);
    const eDt8 = runDt8.combat!.enemies[0];
    eDt8.hp = 100;
    eDt8.maxHp = 100;
    eDt8.block = 0;
    eDt8.statuses = {};
    delete runDt8.combat!.playerStatuses.strength;
    const dt8 = { uid: 'pn_dt8', defId: 'ic_double_tap', upgrades: 0 };
    const sDt8 = { uid: 'pn_sdt8', defId: 'ic_strike', upgrades: 0 };
    runDt8.combat!.hand = [dt8, sDt8];
    runDt8.combat!.energy = 3;
    runDt8 = playCardAction(runDt8, dt8.uid, undefined, CONTENT_REGISTRY);
    runDt8 = playCardAction(runDt8, sDt8.uid, eDt8.uid, CONTENT_REGISTRY);
    expect(100 - runDt8.combat!.enemies[0].hp).toBe(18);
    expect(runDt8.relics.find((x) => x.defId === 'pen_nib')!.counter).toBe(0);
  });

  it('persists counter across combats (including killing blows) and handles unequipped, X=0 Whirlwind, and addRelicToState edge cases', () => {
    // 1. Cross-combat persistence + killing blow advancing 8 -> 9 and 9 -> 0
    let run = createNewRun('ironclad', 9120, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run.relics = [{ defId: 'pen_nib', copies: 1, equipped: true, counter: 7 }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);

    // Combat 1: play 1 non-lethal Strike (counter 7 -> 8), then 1 killing Strike (counter 8 -> 9)
    run.combat!.enemies = [run.combat!.enemies[0]];
    const e1 = run.combat!.enemies[0];
    e1.hp = 10;
    e1.maxHp = 10;
    e1.block = 0;
    e1.statuses = {};
    delete run.combat!.playerStatuses.strength;
    const c1s1 = { uid: 'pn_c1_s1', defId: 'ic_strike', upgrades: 0 };
    const c1s2 = { uid: 'pn_c1_s2', defId: 'ic_strike', upgrades: 0 };
    run.combat!.hand = [c1s1, c1s2];
    run.combat!.energy = 3;
    run = playCardAction(run, c1s1.uid, e1.uid, CONTENT_REGISTRY);
    expect(run.relics.find((x) => x.defId === 'pen_nib')!.counter).toBe(8);
    run = playCardAction(run, c1s2.uid, e1.uid, CONTENT_REGISTRY);
    expect(run.combat!.result).toBe('victory');
    expect(run.relics.find((x) => x.defId === 'pen_nib')!.counter).toBe(9);
    run = finishReward(run);

    // Combat 2: counter === 9 persists into new combat! Killing blow deals 12 damage and resets counter 9 -> 0
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(run.relics.find((x) => x.defId === 'pen_nib')!.counter).toBe(9);
    run.combat!.enemies = [run.combat!.enemies[0]];
    const e2 = run.combat!.enemies[0];
    e2.hp = 12;
    e2.maxHp = 12;
    e2.block = 0;
    e2.statuses = {};
    delete run.combat!.playerStatuses.strength;
    const c2s1 = { uid: 'pn_c2_s1', defId: 'ic_strike', upgrades: 0 };
    run.combat!.hand = [c2s1];
    run.combat!.energy = 3;
    expect(previewCardDamage(run, run.combat!, 6, e2)).toBe(12);
    run = playCardAction(run, c2s1.uid, e2.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(0);
    expect(run.combat!.result).toBe('victory');
    expect(run.relics.find((x) => x.defId === 'pen_nib')!.counter).toBe(0);

    // 2. Whirlwind at X=0 Energy still counts as an Attack and increments/resets counter
    let runZeroX = createNewRun('ironclad', 9121, CONTENT_REGISTRY);
    runZeroX.relics = [{ defId: 'pen_nib', copies: 1, equipped: true, counter: 9 }];
    runZeroX = moveToNode(runZeroX, findAdjacentMinionNode(runZeroX), CONTENT_REGISTRY);
    const whirl0 = { uid: 'pn_whirl0', defId: 'ic_whirlwind', upgrades: 0 };
    runZeroX.combat!.hand = [whirl0];
    runZeroX.combat!.energy = 0;
    runZeroX = playCardAction(runZeroX, whirl0.uid, undefined, CONTENT_REGISTRY);
    expect(runZeroX.relics.find((x) => x.defId === 'pen_nib')!.counter).toBe(0);

    // 3. Unequipped Pen Nib does not multiply damage or advance/reset counter
    let runUnequip = createNewRun('ironclad', 9122, CONTENT_REGISTRY);
    runUnequip.attributes.might = 0;
    runUnequip.relics = [{ defId: 'pen_nib', copies: 1, equipped: false, counter: 9 }];
    runUnequip = moveToNode(runUnequip, findAdjacentMinionNode(runUnequip), CONTENT_REGISTRY);
    const eUn = runUnequip.combat!.enemies[0];
    eUn.hp = 100;
    eUn.block = 0;
    eUn.statuses = {};
    delete runUnequip.combat!.playerStatuses.strength;
    expect(previewCardDamage(runUnequip, runUnequip.combat!, 6, eUn)).toBe(6);
    const sUn = { uid: 'pn_s_un', defId: 'ic_strike', upgrades: 0 };
    runUnequip.combat!.hand = [sUn];
    runUnequip.combat!.energy = 3;
    runUnequip = playCardAction(runUnequip, sUn.uid, eUn.uid, CONTENT_REGISTRY);
    expect(100 - runUnequip.combat!.enemies[0].hp).toBe(6);
    expect(runUnequip.relics.find((x) => x.defId === 'pen_nib')!.counter).toBe(9);

    // 4. addRelicToState initializes counter: 0 and preserves counter when merging duplicate copies
    const penDef = CONTENT_REGISTRY.relics['pen_nib'];
    const runAdd = createNewRun('ironclad', 9123, CONTENT_REGISTRY);
    addRelicToState(runAdd, 'pen_nib', penDef);
    const added = runAdd.relics.find((r) => r.defId === 'pen_nib')!;
    expect(added.counter).toBe(0);
    added.counter = 7;
    addRelicToState(runAdd, 'pen_nib', penDef);
    expect(added.copies).toBe(2);
    expect(added.counter).toBe(7);
  });
});

describe('Paper Phrog Relic (Ironclad Uncommon StS 1+2)', () => {
  it('has correct def properties, Lv.1->5 scaling [75, 85, 95, 110, 125], and formatRelicDescription', () => {
    const def = CONTENT_REGISTRY.relics['paper_phrog'];
    expect(def).toBeDefined();
    expect(def.id).toBe('paper_phrog');
    expect(def.name).toBe('Folded Toad');
    expect(def.rarity).toBe('uncommon');
    expect(def.classId).toBe('ironclad');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('vulnerable_damage_mult');
    expect(def.valuesByLevel).toEqual([75, 85, 95, 110, 125]);
    expect(formatRelicDescription(def, 1)).toBe(
      'Enemies with Vulnerable take 75% more damage instead of 50%.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Enemies with Vulnerable take 125% more damage instead of 50%.',
    );

    expect(getRelicLevel(1)).toBe(1);
    expect(getRelicValue(def, 1)).toBe(75);
    expect(getRelicLevel(2)).toBe(2);
    expect(getRelicValue(def, 2)).toBe(85);
    expect(getRelicLevel(4)).toBe(3);
    expect(getRelicValue(def, 4)).toBe(95);
    expect(getRelicLevel(7)).toBe(4);
    expect(getRelicValue(def, 7)).toBe(110);
    expect(getRelicLevel(11)).toBe(5);
    expect(getRelicValue(def, 11)).toBe(125);
  });

  it('matches previewCardDamage, computeLiveCardMetrics, and actual damage dealt (1.75x at Lv.1) including AoE, multi-hit, and Bash -> Strike flow', () => {
    // 1. Baseline without Paper Phrog: Vulnerable = 1.5x (Strike 6 -> 9)
    let runBase = createNewRun('ironclad', 8201, CONTENT_REGISTRY);
    runBase.attributes.might = 0;
    runBase.relics = [];
    runBase = moveToNode(runBase, findAdjacentMinionNode(runBase), CONTENT_REGISTRY);
    const eBase = runBase.combat!.enemies[0];
    eBase.hp = 10;
    eBase.maxHp = 100;
    eBase.block = 0;
    eBase.statuses = { vulnerable: 2 };
    delete runBase.combat!.playerStatuses.strength;
    const strikeDef = CONTENT_REGISTRY.cards['ic_strike'];
    const strikeBase = { uid: 'pp_base_s', defId: 'ic_strike', upgrades: 0 };
    expect(previewCardDamage(runBase, runBase.combat!, 6, eBase)).toBe(9);
    const metricsBase = computeLiveCardMetrics(runBase, runBase.combat!, strikeBase, strikeDef, eBase);
    expect(metricsBase.liveDamage).toBe(9);
    expect(metricsBase.isLethal).toBe(false);

    // 2. With Paper Phrog Lv.1 (1.75x): Strike 6 -> 10 (lethal against 10 HP!), Bash -> Strike, AoE Cleave, Twin Strike
    let run = createNewRun('ironclad', 8202, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run.relics = [{ defId: 'paper_phrog', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const e1 = run.combat!.enemies[0];
    e1.hp = 100;
    e1.maxHp = 100;
    e1.block = 0;
    e1.statuses = {};
    const e2 = { ...e1, uid: 'pp_enemy_2', hp: 100, maxHp: 100, block: 0, statuses: {} };
    run.combat!.enemies = [e1, e2];
    delete run.combat!.playerStatuses.strength;

    const bash = { uid: 'pp_bash', defId: 'ic_bash', upgrades: 0 }; // 8 dmg, apply 2 Vulnerable
    const strike = { uid: 'pp_strike', defId: 'ic_strike', upgrades: 0 }; // 6 dmg
    const cleave = { uid: 'pp_cleave', defId: 'ic_cleave', upgrades: 0 }; // 8 dmg ALL
    const twin = { uid: 'pp_twin', defId: 'ic_twin_strike', upgrades: 0 }; // 5 dmg x2
    run.combat!.hand = [bash, strike, cleave, twin];
    run.combat!.energy = 10;

    // Before Vulnerable: Bash previews 8 and deals 8, then applies 2 Vulnerable to e1
    expect(previewCardDamage(run, run.combat!, 8, e1)).toBe(8);
    run = playCardAction(run, bash.uid, e1.uid, CONTENT_REGISTRY);
    expect(100 - run.combat!.enemies[0].hp).toBe(8);
    expect(run.combat!.enemies[0].statuses.vulnerable).toBe(2);

    // After Vulnerable: Strike previews 10 (computeLiveCardMetrics + previewCardDamage) and deals 10
    const targetE1 = run.combat!.enemies[0];
    expect(previewCardDamage(run, run.combat!, 6, targetE1)).toBe(10);
    const metricsPhrog = computeLiveCardMetrics(run, run.combat!, strike, strikeDef, targetE1);
    expect(metricsPhrog.liveDamage).toBe(10);
    expect(metricsPhrog.description).toContain('10');

    // Verify isLethal flips true when enemy HP === 10
    targetE1.hp = 10;
    expect(computeLiveCardMetrics(run, run.combat!, strike, strikeDef, targetE1).isLethal).toBe(true);
    targetE1.hp = 92;

    const hpBeforeStrike = targetE1.hp;
    run = playCardAction(run, strike.uid, targetE1.uid, CONTENT_REGISTRY);
    expect(hpBeforeStrike - run.combat!.enemies[0].hp).toBe(10);

    // AoE Cleave (8 dmg): e1 (Vulnerable) takes floor(8 * 1.75) = 14, e2 (not Vulnerable) takes 8
    const e1BeforeCleave = run.combat!.enemies[0].hp;
    const e2BeforeCleave = run.combat!.enemies[1].hp;
    expect(previewCardDamage(run, run.combat!, 8, run.combat!.enemies[0])).toBe(14);
    expect(previewCardDamage(run, run.combat!, 8, run.combat!.enemies[1])).toBe(8);
    run = playCardAction(run, cleave.uid, undefined, CONTENT_REGISTRY);
    expect(e1BeforeCleave - run.combat!.enemies[0].hp).toBe(14);
    expect(e2BeforeCleave - run.combat!.enemies[1].hp).toBe(8);

    // Multi-hit Twin Strike (5 dmg x2): floor(5 * 1.75) = 8 per hit -> 16 total
    const e1BeforeTwin = run.combat!.enemies[0].hp;
    expect(previewCardDamage(run, run.combat!, 5, run.combat!.enemies[0])).toBe(8);
    run = playCardAction(run, twin.uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(e1BeforeTwin - run.combat!.enemies[0].hp).toBe(16);
  });

  it('scales Lv.1->Lv.5 [75, 85, 95, 110, 125]% and combines with Weak and Pen Nib', () => {
    const cases: Array<{ copies: number; expectedPer100: number }> = [
      { copies: 1, expectedPer100: 175 },
      { copies: 2, expectedPer100: 185 },
      { copies: 4, expectedPer100: 195 },
      { copies: 7, expectedPer100: 210 },
      { copies: 11, expectedPer100: 225 },
    ];

    for (const { copies, expectedPer100 } of cases) {
      let r = createNewRun('ironclad', 8210 + copies, CONTENT_REGISTRY);
      r.attributes.might = 0;
      r.relics = [{ defId: 'paper_phrog', copies, equipped: true }];
      r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
      const enemy = r.combat!.enemies[0];
      enemy.hp = 500;
      enemy.maxHp = 500;
      enemy.block = 0;
      enemy.statuses = { vulnerable: 2 };
      delete r.combat!.playerStatuses.strength;

      // Test exact integer scaling with Strength +94 on Strike (6 + 94 = 100 base)
      r.combat!.playerStatuses.strength = 94;
      expect(previewCardDamage(r, r.combat!, 6, enemy)).toBe(expectedPer100);
      const s = { uid: `pp_lv_${copies}`, defId: 'ic_strike', upgrades: 0 };
      r.combat!.hand = [s];
      r.combat!.energy = 3;
      r = playCardAction(r, s.uid, enemy.uid, CONTENT_REGISTRY);
      expect(500 - r.combat!.enemies[0].hp).toBe(expectedPer100);
    }

    // Weak + Paper Phrog Lv.1 + Pen Nib (200%):
    // 1) Weak alone on 10 dmg: floor(10 * 0.75) = 7 -> Paper Phrog Lv.1: floor(7 * 175 / 100) = 12
    // 2) Pen Nib (counter 9, 200%) on 6 dmg: 6 * 2 = 12 -> Paper Phrog Lv.1: floor(12 * 175 / 100) = 21
    let rCombo = createNewRun('ironclad', 8230, CONTENT_REGISTRY);
    rCombo.attributes.might = 0;
    rCombo.relics = [
      { defId: 'paper_phrog', copies: 1, equipped: true },
      { defId: 'pen_nib', copies: 1, equipped: true, counter: 9 },
    ];
    rCombo = moveToNode(rCombo, findAdjacentMinionNode(rCombo), CONTENT_REGISTRY);
    const eCombo = rCombo.combat!.enemies[0];
    eCombo.hp = 200;
    eCombo.maxHp = 200;
    eCombo.block = 0;
    eCombo.statuses = { vulnerable: 2 };
    delete rCombo.combat!.playerStatuses.strength;

    expect(previewCardDamage(rCombo, rCombo.combat!, 6, eCombo)).toBe(21);
    const sPen = { uid: 'pp_combo_pen', defId: 'ic_strike', upgrades: 0 };
    rCombo.combat!.hand = [sPen];
    rCombo.combat!.energy = 3;
    rCombo = playCardAction(rCombo, sPen.uid, eCombo.uid, CONTENT_REGISTRY);
    expect(200 - rCombo.combat!.enemies[0].hp).toBe(21);

    // Now Pen Nib counter reset to 0; test Weak (10 -> 7 -> 12)
    rCombo.combat!.playerStatuses.weak = 1;
    const eHpAfterPen = rCombo.combat!.enemies[0].hp;
    expect(previewCardDamage(rCombo, rCombo.combat!, 10, rCombo.combat!.enemies[0])).toBe(12);
    const pomp = { uid: 'pp_combo_weak', defId: 'ic_pommel_strike', upgrades: 1 }; // 10 dmg
    rCombo.combat!.hand = [pomp];
    rCombo = playCardAction(rCombo, pomp.uid, rCombo.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(eHpAfterPen - rCombo.combat!.enemies[0].hp).toBe(12);
  });

  it('handles edge cases: unequipped state, non-vulnerable enemy, player vulnerable stays 1.5x, and Ironclad pool restriction', () => {
    // 1. Unequipped Paper Phrog falls back to 1.5x (6 -> 9)
    let runUnequip = createNewRun('ironclad', 8240, CONTENT_REGISTRY);
    runUnequip.attributes.might = 0;
    runUnequip.relics = [{ defId: 'paper_phrog', copies: 1, equipped: false }];
    runUnequip = moveToNode(runUnequip, findAdjacentMinionNode(runUnequip), CONTENT_REGISTRY);
    const eUn = runUnequip.combat!.enemies[0];
    eUn.hp = 100;
    eUn.block = 0;
    eUn.statuses = { vulnerable: 2 };
    delete runUnequip.combat!.playerStatuses.strength;
    expect(previewCardDamage(runUnequip, runUnequip.combat!, 6, eUn)).toBe(9);
    const sUn = { uid: 'pp_un_s', defId: 'ic_strike', upgrades: 0 };
    runUnequip.combat!.hand = [sUn];
    runUnequip.combat!.energy = 3;
    runUnequip = playCardAction(runUnequip, sUn.uid, eUn.uid, CONTENT_REGISTRY);
    expect(100 - runUnequip.combat!.enemies[0].hp).toBe(9);

    // 2. Player with Vulnerable taking enemy attack still takes 1.5x (NOT 1.75x)
    let runPlayerVuln = createNewRun('ironclad', 8241, CONTENT_REGISTRY);
    runPlayerVuln.maxHp = 80;
    runPlayerVuln.hp = 80;
    runPlayerVuln.relics = [{ defId: 'paper_phrog', copies: 1, equipped: true }];
    runPlayerVuln = moveToNode(runPlayerVuln, findAdjacentMinionNode(runPlayerVuln), CONTENT_REGISTRY);
    runPlayerVuln.combat!.enemies = [runPlayerVuln.combat!.enemies[0]];
    const attacker = runPlayerVuln.combat!.enemies[0];
    attacker.statuses = {};
    attacker.currentIntent = { type: 'attack', damage: 8, label: 'Attack 8' };
    runPlayerVuln.combat!.block = 0;
    runPlayerVuln.combat!.playerStatuses.vulnerable = 2;
    runPlayerVuln = endTurnAction(runPlayerVuln, CONTENT_REGISTRY);
    // 8 * 1.5 = 12 damage (would be 14 if Paper Phrog wrongly affected player Vulnerable)
    expect(80 - runPlayerVuln.hp).toBe(12);

    // 3. Class restriction: paper_phrog belongs to ironclad and is excluded from non-Ironclad shops
    let runSilent = createNewRun('silent', 8242, CONTENT_REGISTRY);
    const shopNode = Object.values(runSilent.map.nodes).find((n) => n.type === 'shop')!;
    runSilent.playerX = shopNode.x;
    runSilent.playerY = shopNode.y;
    runSilent = interactWithNodeAction(runSilent, shopNode.id, CONTENT_REGISTRY);
    expect(
      runSilent.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'paper_phrog'),
    ).toBe(false);
  });
});

describe('Self-Forming Clay Relic (Ironclad Uncommon StS 1+2)', () => {
  it('has correct def properties, Lv.1->5 scaling [3, 5, 7, 10, 14], duplicate merging, and formatRelicDescription', () => {
    const def = CONTENT_REGISTRY.relics['self_forming_clay'];
    expect(def).toBeDefined();
    expect(def.id).toBe('self_forming_clay');
    expect(def.name).toBe('Living Loam');
    expect(def.rarity).toBe('uncommon');
    expect(def.classId).toBe('ironclad');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onHpLost');
    expect(def.effectKind).toBe('hp_loss_next_turn_block');
    expect(def.valuesByLevel).toEqual([3, 5, 7, 10, 14]);
    expect(formatRelicDescription(def, 1)).toBe(
      'Whenever you lose HP in combat, gain 3 Block next turn.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Whenever you lose HP in combat, gain 14 Block next turn.',
    );

    expect(getRelicLevel(1)).toBe(1);
    expect(getRelicValue(def, 1)).toBe(3);
    expect(getRelicLevel(2)).toBe(2);
    expect(getRelicValue(def, 2)).toBe(5);
    expect(getRelicLevel(4)).toBe(3);
    expect(getRelicValue(def, 4)).toBe(7);
    expect(getRelicLevel(7)).toBe(4);
    expect(getRelicValue(def, 7)).toBe(10);
    expect(getRelicLevel(11)).toBe(5);
    expect(getRelicValue(def, 11)).toBe(14);

    // Duplicate pickups merge and scale level instead of auto-salvaging
    const runMerge = createNewRun('ironclad', 8300, CONTENT_REGISTRY);
    addRelicToState(runMerge, 'self_forming_clay', def);
    const res2 = addRelicToState(runMerge, 'self_forming_clay', def);
    expect(res2.merged).toBe(true);
    expect(res2.oldLevel).toBe(1);
    expect(res2.newLevel).toBe(2);
    expect(res2.dismantledForSouls).toBeUndefined();
    expect(runMerge.relics.find((r) => r.defId === 'self_forming_clay')?.copies).toBe(2);
  });

  it('queues nextTurnBlock on enemy attack HP loss, stacks on multiple hits, and applies at next turn start', () => {
    let run = createNewRun('ironclad', 8301, CONTENT_REGISTRY);
    run.maxHp = 80;
    run.hp = 80;
    run.attributes.endurance = 0;
    run.relics = [{ defId: 'self_forming_clay', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);

    const e1 = run.combat!.enemies[0];
    e1.hp = 100;
    e1.maxHp = 100;
    e1.statuses = {};
    e1.currentIntent = { type: 'attack', damage: 4, hits: 2, label: 'Attack 4x2' };
    run.combat!.enemies = [e1];
    run.combat!.block = 0;
    run.combat!.nextTurnBlock = 0;

    const vfxBefore = run.combat!.vfxQueue.length;
    // Two unblocked hits (4 + 4 = 8 HP lost) -> triggers twice -> 3 + 3 = 6 Block on Turn 2
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.hp).toBe(72);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.block).toBe(6);
    expect(run.combat!.nextTurnBlock).toBe(0);
    expect(
      run.combat!.vfxQueue
        .slice(vfxBefore)
        .filter((v) => v.kind === 'relic_proc' && v.relicId === 'self_forming_clay').length,
    ).toBe(2);

    // Next enemy turn with a non-attack intent: Turn 2's Block does not persist to Turn 3
    run.combat!.enemies[0].currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(3);
    expect(run.combat!.block).toBe(0);
    expect(run.combat!.nextTurnBlock).toBe(0);
  });

  it('triggers and stacks on self-harm cards (Bloodletting + Hemokinesis) and Burn damage at end of turn', () => {
    let run = createNewRun('ironclad', 8302, CONTENT_REGISTRY);
    run.maxHp = 80;
    run.hp = 80;
    run.attributes.endurance = 0;
    run.relics = [{ defId: 'self_forming_clay', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);

    const enemy = run.combat!.enemies[0];
    enemy.hp = 120;
    enemy.maxHp = 120;
    enemy.statuses = {};
    enemy.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    run.combat!.enemies = [enemy];
    run.combat!.block = 0;

    const bloodletting = { uid: 'sfc_bl', defId: 'ic_bloodletting', upgrades: 0 }; // lose 3 HP
    const hemokinesis = { uid: 'sfc_hk', defId: 'ic_hemokinesis', upgrades: 0 }; // lose 2 HP
    const burn = { uid: 'sfc_burn', defId: 'burn', upgrades: 0 }; // 2 dmg at end of turn
    run.combat!.hand = [bloodletting, hemokinesis, burn];
    run.combat!.energy = 3;

    // Self-harm cards queue nextTurnBlock without granting immediate Block
    run = playCardAction(run, bloodletting.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(77);
    expect(run.combat!.block).toBe(0);
    expect(run.combat!.nextTurnBlock).toBe(3);

    run = playCardAction(run, hemokinesis.uid, enemy.uid, CONTENT_REGISTRY);
    expect(run.hp).toBe(75);
    expect(run.combat!.block).toBe(0);
    expect(run.combat!.nextTurnBlock).toBe(6);

    // End turn: Burn deals 2 unblocked HP damage -> stacks another +3 -> 9 Block granted at Turn 2 start
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.hp).toBe(73);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.block).toBe(9);
    expect(run.combat!.nextTurnBlock).toBe(0);
  });

  it('scales Lv.1->Lv.5 [3, 5, 7, 10, 14] Block in combat', () => {
    const cases: Array<[number, number]> = [
      [1, 3],
      [2, 5],
      [4, 7],
      [7, 10],
      [11, 14],
    ];
    for (const [copies, expectedBlock] of cases) {
      let r = createNewRun('ironclad', 8310 + copies, CONTENT_REGISTRY);
      r.maxHp = 80;
      r.hp = 80;
      r.attributes.endurance = 0;
      r.relics = [{ defId: 'self_forming_clay', copies, equipped: true }];
      r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
      r.combat!.enemies = [r.combat!.enemies[0]];
      r.combat!.enemies[0].statuses = {};
      r.combat!.enemies[0].currentIntent = { type: 'attack', damage: 5, label: 'Attack 5' };
      r.combat!.block = 0;
      r = endTurnAction(r, CONTENT_REGISTRY);
      expect(r.hp).toBe(75);
      expect(r.combat!.turn).toBe(2);
      expect(r.combat!.block).toBe(expectedBlock);
    }
  });

  it('does not trigger when blocked by Block/Buffer, on 0 damage, on lethal HP loss, when unequipped, and is Ironclad-only', () => {
    // 1. Blocked by Block (0 HP lost) -> no nextTurnBlock
    let runBlock = createNewRun('ironclad', 8320, CONTENT_REGISTRY);
    runBlock.maxHp = 80;
    runBlock.hp = 80;
    runBlock.relics = [{ defId: 'self_forming_clay', copies: 1, equipped: true }];
    runBlock = moveToNode(runBlock, findAdjacentMinionNode(runBlock), CONTENT_REGISTRY);
    runBlock.combat!.enemies = [runBlock.combat!.enemies[0]];
    runBlock.combat!.enemies[0].statuses = {};
    runBlock.combat!.enemies[0].currentIntent = { type: 'attack', damage: 8, label: 'Attack 8' };
    runBlock.combat!.block = 10;
    runBlock = endTurnAction(runBlock, CONTENT_REGISTRY);
    expect(runBlock.hp).toBe(80);
    expect(runBlock.combat!.block).toBe(0);
    expect(runBlock.combat!.nextTurnBlock).toBe(0);

    // 2. Prevented by Buffer (0 HP lost) -> no nextTurnBlock
    let runBuffer = createNewRun('ironclad', 8321, CONTENT_REGISTRY);
    runBuffer.maxHp = 80;
    runBuffer.hp = 80;
    runBuffer.relics = [{ defId: 'self_forming_clay', copies: 1, equipped: true }];
    runBuffer = moveToNode(runBuffer, findAdjacentMinionNode(runBuffer), CONTENT_REGISTRY);
    runBuffer.combat!.enemies = [runBuffer.combat!.enemies[0]];
    runBuffer.combat!.enemies[0].statuses = {};
    runBuffer.combat!.enemies[0].currentIntent = { type: 'attack', damage: 12, label: 'Attack 12' };
    runBuffer.combat!.block = 0;
    runBuffer.combat!.playerStatuses.buffer = 1;
    runBuffer = endTurnAction(runBuffer, CONTENT_REGISTRY);
    expect(runBuffer.hp).toBe(80);
    expect(runBuffer.combat!.playerStatuses.buffer).toBeUndefined();
    expect(runBuffer.combat!.block).toBe(0);
    expect(runBuffer.combat!.nextTurnBlock).toBe(0);

    // 3. Burn fully absorbed by Block -> no nextTurnBlock
    let runBurnBlocked = createNewRun('ironclad', 8322, CONTENT_REGISTRY);
    runBurnBlocked.maxHp = 80;
    runBurnBlocked.hp = 80;
    runBurnBlocked.relics = [{ defId: 'self_forming_clay', copies: 1, equipped: true }];
    runBurnBlocked = moveToNode(runBurnBlocked, findAdjacentMinionNode(runBurnBlocked), CONTENT_REGISTRY);
    runBurnBlocked.combat!.enemies = [runBurnBlocked.combat!.enemies[0]];
    runBurnBlocked.combat!.enemies[0].statuses = {};
    runBurnBlocked.combat!.enemies[0].currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    runBurnBlocked.combat!.block = 5;
    runBurnBlocked.combat!.hand = [{ uid: 'sfc_burn_blk', defId: 'burn', upgrades: 0 }];
    runBurnBlocked = endTurnAction(runBurnBlocked, CONTENT_REGISTRY);
    expect(runBurnBlocked.hp).toBe(80);
    expect(runBurnBlocked.combat!.block).toBe(0);
    expect(runBurnBlocked.combat!.nextTurnBlock).toBe(0);

    // 4. Unequipped Self-Forming Clay does not trigger
    let runUnequip = createNewRun('ironclad', 8323, CONTENT_REGISTRY);
    runUnequip.maxHp = 80;
    runUnequip.hp = 80;
    runUnequip.relics = [{ defId: 'self_forming_clay', copies: 1, equipped: false }];
    runUnequip = moveToNode(runUnequip, findAdjacentMinionNode(runUnequip), CONTENT_REGISTRY);
    runUnequip.combat!.enemies = [runUnequip.combat!.enemies[0]];
    runUnequip.combat!.enemies[0].statuses = {};
    runUnequip.combat!.enemies[0].currentIntent = { type: 'attack', damage: 6, label: 'Attack 6' };
    runUnequip.combat!.block = 0;
    runUnequip = endTurnAction(runUnequip, CONTENT_REGISTRY);
    expect(runUnequip.hp).toBe(74);
    expect(runUnequip.combat!.block).toBe(0);
    expect(runUnequip.combat!.nextTurnBlock).toBe(0);

    // 5. Lethal HP loss does not trigger
    let runLethal = createNewRun('ironclad', 8324, CONTENT_REGISTRY);
    runLethal.hp = 2;
    runLethal.relics = [{ defId: 'self_forming_clay', copies: 1, equipped: true }];
    runLethal = moveToNode(runLethal, findAdjacentMinionNode(runLethal), CONTENT_REGISTRY);
    const blLethal = { uid: 'sfc_bl_dead', defId: 'ic_bloodletting', upgrades: 0 };
    runLethal.combat!.hand = [blLethal];
    runLethal = playCardAction(runLethal, blLethal.uid, undefined, CONTENT_REGISTRY);
    expect(runLethal.hp).toBe(0);
    expect(runLethal.combat!.result).toBe('defeat');
    expect(runLethal.combat!.nextTurnBlock).toBe(0);

    // 6. Ironclad class restriction: excluded from non-Ironclad shops
    let runSilent = createNewRun('silent', 8325, CONTENT_REGISTRY);
    const shopNode = Object.values(runSilent.map.nodes).find((n) => n.type === 'shop')!;
    runSilent.playerX = shopNode.x;
    runSilent.playerY = shopNode.y;
    runSilent = interactWithNodeAction(runSilent, shopNode.id, CONTENT_REGISTRY);
    expect(
      runSilent.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'self_forming_clay'),
    ).toBe(false);
  });
});

describe("Charon's Ashes Relic (Ironclad Rare StS 1+2)", () => {
  it('has correct def properties, Lv.1->5 scaling [3, 5, 7, 10, 14], duplicate merging, and formatRelicDescription', () => {
    const def = CONTENT_REGISTRY.relics['charons_ashes'];
    expect(def).toBeDefined();
    expect(def.id).toBe('charons_ashes');
    expect(def.name).toBe("Ferryman's Cinders");
    expect(def.rarity).toBe('rare');
    expect(def.classId).toBe('ironclad');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onCardExhausted');
    expect(def.effectKind).toBe('exhaust_damage_all');
    expect(def.valuesByLevel).toEqual([3, 5, 7, 10, 14]);
    expect(formatRelicDescription(def, 1)).toBe(
      'Whenever you Exhaust a card, deal 3 damage to ALL enemies.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Whenever you Exhaust a card, deal 14 damage to ALL enemies.',
    );

    expect(getRelicLevel(1)).toBe(1);
    expect(getRelicValue(def, 1)).toBe(3);
    expect(getRelicLevel(2)).toBe(2);
    expect(getRelicValue(def, 2)).toBe(5);
    expect(getRelicLevel(4)).toBe(3);
    expect(getRelicValue(def, 4)).toBe(7);
    expect(getRelicLevel(7)).toBe(4);
    expect(getRelicValue(def, 7)).toBe(10);
    expect(getRelicLevel(11)).toBe(5);
    expect(getRelicValue(def, 11)).toBe(14);

    // Duplicate pickups merge and scale level instead of auto-salvaging
    const runMerge = createNewRun('ironclad', 8400, CONTENT_REGISTRY);
    addRelicToState(runMerge, 'charons_ashes', def);
    const res2 = addRelicToState(runMerge, 'charons_ashes', def);
    expect(res2.merged).toBe(true);
    expect(res2.oldLevel).toBe(1);
    expect(res2.newLevel).toBe(2);
    expect(res2.dismantledForSouls).toBeUndefined();
    expect(runMerge.relics.find((r) => r.defId === 'charons_ashes')?.copies).toBe(2);
  });

  it('deals non-attack AoE damage on Exhaust via True Grit, Second Wind, Corruption, Fiend Fire, and Ethereal', () => {
    // 1. True Grit (unupgraded random exhaust) + non-attack damage properties (ignores Str/Vuln/Vigor/Pen Nib/Thorns, hits Block)
    let run = createNewRun('ironclad', 8401, CONTENT_REGISTRY);
    run.relics = [
      { defId: 'charons_ashes', copies: 1, equipped: true },
      { defId: 'pen_nib', copies: 1, equipped: true, counter: 9 },
    ];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);

    const e1 = { ...run.combat!.enemies[0], uid: 'ca_e1', hp: 30, maxHp: 30, block: 0, statuses: { vulnerable: 2, thorns: 5 } };
    const e2 = { ...run.combat!.enemies[0], uid: 'ca_e2', hp: 30, maxHp: 30, block: 2, statuses: {} };
    run.combat!.enemies = [e1, e2];
    run.combat!.playerStatuses.strength = 4;
    run.combat!.playerStatuses.vigor = 5;
    run.combat!.energy = 5;

    const trueGrit = { uid: 'ca_tg', defId: 'ic_true_grit', upgrades: 0 };
    const strike = { uid: 'ca_stk', defId: 'ic_strike', upgrades: 0 };
    run.combat!.hand = [trueGrit, strike];
    const hpBefore = run.hp;
    const vfxBefore = run.combat!.vfxQueue.length;

    run = playCardAction(run, trueGrit.uid, undefined, CONTENT_REGISTRY);
    // e1 had 0 Block -> takes flat 3 (NOT boosted by Str/Vuln/Vigor/Pen Nib)
    expect(run.combat!.enemies[0].hp).toBe(27);
    // e2 had 2 Block -> 2 absorbed, 1 HP lost
    expect(run.combat!.enemies[1].block).toBe(0);
    expect(run.combat!.enemies[1].hp).toBe(29);
    // Non-attack damage does NOT trigger enemy Thorns, consume Vigor, or advance Pen Nib
    expect(run.hp).toBe(hpBefore);
    expect(run.combat!.playerStatuses.vigor).toBe(5);
    expect(run.relics.find((r) => r.defId === 'pen_nib')!.counter).toBe(9);
    expect(
      run.combat!.vfxQueue
        .slice(vfxBefore)
        .filter((v) => v.kind === 'relic_proc' && v.relicId === 'charons_ashes').length,
    ).toBe(1);

    // 2. Second Wind exhausts all non-Attacks -> triggers once per exhausted card
    const defend = { uid: 'ca_def', defId: 'ic_defend', upgrades: 0 };
    const wound = { uid: 'ca_wnd', defId: 'wound', upgrades: 0 };
    const secondWind = { uid: 'ca_sw', defId: 'ic_second_wind', upgrades: 0 };
    const strike2 = { uid: 'ca_stk2', defId: 'ic_strike', upgrades: 0 };
    run.combat!.hand = [secondWind, defend, wound, strike2];
    run = playCardAction(run, secondWind.uid, undefined, CONTENT_REGISTRY);
    // 2 non-Attacks exhausted (defend + wound) -> 2 * 3 = 6 AoE damage
    expect(run.combat!.enemies[0].hp).toBe(21);
    expect(run.combat!.enemies[1].hp).toBe(23);

    // 3. Corruption exhausts played Skills -> triggers on each Skill
    const corruption = { uid: 'ca_corr', defId: 'ic_corruption', upgrades: 0 };
    const shrug = { uid: 'ca_shrug', defId: 'ic_shrug_it_off', upgrades: 0 };
    run.combat!.hand = [corruption, shrug];
    run.combat!.energy = 3;
    run = playCardAction(run, corruption.uid, undefined, CONTENT_REGISTRY);
    // Playing a Power does NOT exhaust or trigger Charon's Ashes
    expect(run.combat!.enemies[0].hp).toBe(21);
    expect(run.combat!.enemies[1].hp).toBe(23);
    run = playCardAction(run, shrug.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(18);
    expect(run.combat!.enemies[1].hp).toBe(20);

    // 4. Fiend Fire exhausts hand (2 cards) + itself (exhaust: true) = 3 exhausts = 9 AoE damage
    const fiendFire = { uid: 'ca_ff', defId: 'ic_fiend_fire', upgrades: 0 };
    const s1 = { uid: 'ca_s1', defId: 'ic_strike', upgrades: 0 };
    const s2 = { uid: 'ca_s2', defId: 'ic_strike', upgrades: 0 };
    run.combat!.hand = [fiendFire, s1, s2];
    run.combat!.energy = 2;
    run.combat!.playerStatuses.strength = 0;
    run.combat!.playerStatuses.vigor = 0;
    run.combat!.enemies[0].statuses = {};
    // Target e1 with Fiend Fire (7*2 = 14 attack dmg + 9 Charon's Ashes = 23 total -> e1 dies from 18 HP), e2 takes 9 AoE
    run = playCardAction(run, fiendFire.uid, e1.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(0);
    expect(run.combat!.enemies[1].hp).toBe(11);

    // 5. Ethereal card in hand exhausts at end of turn -> triggers Charon's Ashes
    run.combat!.enemies[1].currentIntent = { type: 'defend', block: 0, label: 'Idle' };
    run.combat!.hand = [{ uid: 'ca_dazed', defId: 'dazed', upgrades: 0 }];
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.enemies[1].hp).toBe(8);
  });

  it('triggers checkCombatEnd immediately on lethal exhaust (both True Grit+ choice and Ethereal end-of-turn)', () => {
    // 1. Upgraded True Grit+ interactive choice killing the last enemy via Charon's Ashes
    let runChoice = createNewRun('ironclad', 8402, CONTENT_REGISTRY);
    runChoice.relics = [{ defId: 'charons_ashes', copies: 1, equipped: true }];
    runChoice = moveToNode(runChoice, findAdjacentMinionNode(runChoice), CONTENT_REGISTRY);
    runChoice.combat!.enemies = [{ ...runChoice.combat!.enemies[0], hp: 3, maxHp: 10, block: 0, statuses: {} }];
    const tgPlus = { uid: 'ca_tgp', defId: 'ic_true_grit', upgrades: 1 };
    const cardA = { uid: 'ca_a', defId: 'ic_strike', upgrades: 0 };
    const cardB = { uid: 'ca_b', defId: 'ic_defend', upgrades: 0 };
    runChoice.combat!.hand = [tgPlus, cardA, cardB];
    runChoice.combat!.energy = 2;

    runChoice = playCardAction(runChoice, tgPlus.uid, undefined, CONTENT_REGISTRY);
    expect(runChoice.combat!.pendingChoice?.kind).toBe('exhaust_from_hand');
    runChoice = resolveCombatChoiceAction(runChoice, [cardA.uid], CONTENT_REGISTRY);
    expect(runChoice.combat!.enemies[0].hp).toBe(0);
    expect(runChoice.combat!.result).toBe('victory');
    expect(runChoice.screen).toBe('reward');

    // 2. End-of-turn Ethereal exhaust killing the last enemy without letting enemy attack or double-proccing
    let runEth = createNewRun('ironclad', 8403, CONTENT_REGISTRY);
    runEth.maxHp = 80;
    runEth.hp = 60;
    runEth.relics = [{ defId: 'charons_ashes', copies: 1, equipped: true }];
    runEth = moveToNode(runEth, findAdjacentMinionNode(runEth), CONTENT_REGISTRY);
    runEth.combat!.enemies = [
      {
        ...runEth.combat!.enemies[0],
        hp: 3,
        maxHp: 10,
        block: 0,
        statuses: {},
        currentIntent: { type: 'attack', damage: 25, label: 'Attack 25' },
      },
    ];
    runEth.combat!.block = 0;
    runEth.combat!.hand = [
      { uid: 'ca_eth1', defId: 'dazed', upgrades: 0 },
      { uid: 'ca_eth2', defId: 'void_status', upgrades: 0 },
    ];
    const vfxBeforeEth = runEth.combat!.vfxQueue.length;
    runEth = endTurnAction(runEth, CONTENT_REGISTRY);
    expect(runEth.combat!.enemies[0].hp).toBe(0);
    expect(runEth.combat!.result).toBe('victory');
    expect(runEth.screen).toBe('reward');
    expect(runEth.hp).toBe(60); // Enemy never got to attack
    expect(
      runEth.combat!.vfxQueue
        .slice(vfxBeforeEth)
        .filter((v) => v.kind === 'relic_proc' && v.relicId === 'charons_ashes').length,
    ).toBe(1);
  });

  it('scales Lv.1->Lv.5 [3, 5, 7, 10, 14] damage in combat', () => {
    const cases: Array<[number, number]> = [
      [1, 3],
      [2, 5],
      [4, 7],
      [7, 10],
      [11, 14],
    ];
    for (const [copies, expectedDmg] of cases) {
      let r = createNewRun('ironclad', 8410 + copies, CONTENT_REGISTRY);
      r.relics = [{ defId: 'charons_ashes', copies, equipped: true }];
      r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
      r.combat!.enemies = [{ ...r.combat!.enemies[0], hp: 50, maxHp: 50, block: 0, statuses: {} }];
      r.combat!.hand = [
        { uid: 'ca_scale_tg', defId: 'ic_true_grit', upgrades: 0 },
        { uid: 'ca_scale_s', defId: 'ic_strike', upgrades: 0 },
      ];
      r.combat!.energy = 2;
      r = playCardAction(r, 'ca_scale_tg', undefined, CONTENT_REGISTRY);
      expect(r.combat!.enemies[0].hp).toBe(50 - expectedDmg);
    }
  });

  it('ignores unequipped relic, does not trigger on discard/non-exhaust, and is Ironclad-only', () => {
    // 1. Unequipped Charon's Ashes does not trigger
    let runUnequip = createNewRun('ironclad', 8420, CONTENT_REGISTRY);
    runUnequip.relics = [{ defId: 'charons_ashes', copies: 1, equipped: false }];
    runUnequip = moveToNode(runUnequip, findAdjacentMinionNode(runUnequip), CONTENT_REGISTRY);
    runUnequip.combat!.enemies = [{ ...runUnequip.combat!.enemies[0], hp: 40, maxHp: 40, block: 0, statuses: {} }];
    runUnequip.combat!.hand = [
      { uid: 'ca_uq_tg', defId: 'ic_true_grit', upgrades: 0 },
      { uid: 'ca_uq_s', defId: 'ic_strike', upgrades: 0 },
    ];
    runUnequip.combat!.energy = 2;
    runUnequip = playCardAction(runUnequip, 'ca_uq_tg', undefined, CONTENT_REGISTRY);
    expect(runUnequip.combat!.enemies[0].hp).toBe(40);

    // 2. Discarding cards (e.g. non-Ethereal end of turn or Gambling) does NOT trigger Charon's Ashes
    let runDisc = createNewRun('ironclad', 8421, CONTENT_REGISTRY);
    runDisc.relics = [{ defId: 'charons_ashes', copies: 1, equipped: true }];
    runDisc = moveToNode(runDisc, findAdjacentMinionNode(runDisc), CONTENT_REGISTRY);
    runDisc.combat!.enemies = [
      {
        ...runDisc.combat!.enemies[0],
        hp: 40,
        maxHp: 40,
        block: 0,
        statuses: {},
        currentIntent: { type: 'defend', block: 0, label: 'Idle' },
      },
    ];
    runDisc.combat!.hand = [
      { uid: 'ca_disc_s', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ca_disc_d', defId: 'ic_defend', upgrades: 0 },
    ];
    runDisc = endTurnAction(runDisc, CONTENT_REGISTRY);
    expect(runDisc.combat!.enemies[0].hp).toBe(40);

    // 3. Ironclad class restriction: excluded from non-Ironclad shops
    let runSilent = createNewRun('silent', 8422, CONTENT_REGISTRY);
    const shopNode = Object.values(runSilent.map.nodes).find((n) => n.type === 'shop')!;
    runSilent.playerX = shopNode.x;
    runSilent.playerY = shopNode.y;
    runSilent = interactWithNodeAction(runSilent, shopNode.id, CONTENT_REGISTRY);
    expect(
      runSilent.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'charons_ashes'),
    ).toBe(false);
  });
});

describe('Champion Belt Relic (Ironclad Rare StS 1+2)', () => {
  it('has correct def properties, Lv.1->5 scaling [1, 1, 2, 2, 3], and merges duplicate pickups', () => {
    const def = CONTENT_REGISTRY.relics['champion_belt'];
    expect(def).toBeDefined();
    expect(def.id).toBe('champion_belt');
    expect(def.name).toBe("Gladiator's Sash");
    expect(def.rarity).toBe('rare');
    expect(def.classId).toBe('ironclad');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('vulnerable_apply_weak');
    expect(def.valuesByLevel).toEqual([1, 1, 2, 2, 3]);
    expect(formatRelicDescription(def, 1)).toBe('Whenever you apply Vulnerable to an enemy, also apply 1 Weak.');
    expect(formatRelicDescription(def, 2)).toBe('Whenever you apply Vulnerable to an enemy, also apply 1 Weak.');
    expect(formatRelicDescription(def, 4)).toBe('Whenever you apply Vulnerable to an enemy, also apply 2 Weak.');
    expect(formatRelicDescription(def, 7)).toBe('Whenever you apply Vulnerable to an enemy, also apply 2 Weak.');
    expect(formatRelicDescription(def, 11)).toBe('Whenever you apply Vulnerable to an enemy, also apply 3 Weak.');

    expect(getRelicValue(def, 1)).toBe(1);
    expect(getRelicValue(def, 2)).toBe(1);
    expect(getRelicValue(def, 4)).toBe(2);
    expect(getRelicValue(def, 7)).toBe(2);
    expect(getRelicValue(def, 11)).toBe(3);

    const runMerge = createNewRun('ironclad', 8500, CONTENT_REGISTRY);
    addRelicToState(runMerge, 'champion_belt', def);
    const res2 = addRelicToState(runMerge, 'champion_belt', def);
    expect(res2.merged).toBe(true);
    expect(res2.oldLevel).toBe(1);
    expect(res2.newLevel).toBe(2);
    expect(res2.dismantledForSouls).toBeUndefined();
    expect(runMerge.relics.find((r) => r.defId === 'champion_belt')?.copies).toBe(2);
  });

  it('applies Weak whenever Vulnerable is applied via Bash, Thunderclap, Shockwave, Tremble, Uppercut, Molten Fist, and Bag of Marbles', () => {
    // 1. Bag of Marbles on combat start (tested with Champion Belt listed before Bag of Marbles)
    let runBom = createNewRun('ironclad', 8501, CONTENT_REGISTRY);
    runBom.relics = [
      { defId: 'champion_belt', copies: 1, equipped: true },
      { defId: 'bag_of_marbles', copies: 1, equipped: true },
    ];
    runBom = moveToNode(runBom, findAdjacentMinionNode(runBom), CONTENT_REGISTRY);
    expect(runBom.combat!.enemies.length).toBeGreaterThan(0);
    for (const enemy of runBom.combat!.enemies) {
      expect(enemy.statuses.vulnerable).toBe(1);
      expect(enemy.statuses.weak).toBe(1);
    }
    expect(
      runBom.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'champion_belt'),
    ).toBe(true);

    // 2. Bash, Tremble, Uppercut, Thunderclap, Shockwave, Molten Fist in combat
    let run = createNewRun('ironclad', 8502, CONTENT_REGISTRY);
    run.relics = [{ defId: 'champion_belt', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const baseEnemy = run.combat!.enemies[0];
    run.combat!.enemies = [
      { ...baseEnemy, uid: 'cb_e1', hp: 200, maxHp: 200, block: 0, statuses: {} },
      { ...baseEnemy, uid: 'cb_e2', hp: 200, maxHp: 200, block: 0, statuses: {} },
    ];

    // Bash -> 2 Vulnerable + 1 Weak on cb_e1
    run.combat!.hand = [{ uid: 'cb_bash', defId: 'ic_bash', upgrades: 0 }];
    run.combat!.energy = 5;
    run = playCardAction(run, 'cb_bash', 'cb_e1', CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].statuses.vulnerable).toBe(2);
    expect(run.combat!.enemies[0].statuses.weak).toBe(1);
    expect(run.combat!.enemies[1].statuses.weak).toBeUndefined();

    // Tremble -> +3 Vulnerable + 1 Weak on cb_e2
    run.combat!.hand = [{ uid: 'cb_tremble', defId: 'ic_tremble', upgrades: 0 }];
    run.combat!.energy = 5;
    run = playCardAction(run, 'cb_tremble', 'cb_e2', CONTENT_REGISTRY);
    expect(run.combat!.enemies[1].statuses.vulnerable).toBe(3);
    expect(run.combat!.enemies[1].statuses.weak).toBe(1);

    // Uppercut -> card applies 1 Weak + 1 Vulnerable, Champion Belt adds +1 Weak (= 2 total added Weak on cb_e1)
    run.combat!.hand = [{ uid: 'cb_upper', defId: 'ic_uppercut', upgrades: 0 }];
    run.combat!.energy = 5;
    run = playCardAction(run, 'cb_upper', 'cb_e1', CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].statuses.vulnerable).toBe(3);
    expect(run.combat!.enemies[0].statuses.weak).toBe(3);

    // Thunderclap -> +1 Vulnerable and +1 Weak to ALL enemies
    run.combat!.hand = [{ uid: 'cb_tclap', defId: 'ic_thunderclap', upgrades: 0 }];
    run.combat!.energy = 5;
    run = playCardAction(run, 'cb_tclap', undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].statuses.vulnerable).toBe(4);
    expect(run.combat!.enemies[0].statuses.weak).toBe(4);
    expect(run.combat!.enemies[1].statuses.vulnerable).toBe(4);
    expect(run.combat!.enemies[1].statuses.weak).toBe(2);

    // Shockwave -> card applies +3 Weak and +3 Vulnerable, Champion Belt adds +1 Weak to ALL (= +4 Weak each)
    run.combat!.hand = [{ uid: 'cb_shock', defId: 'ic_shockwave', upgrades: 0 }];
    run.combat!.energy = 5;
    run = playCardAction(run, 'cb_shock', undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].statuses.vulnerable).toBe(7);
    expect(run.combat!.enemies[0].statuses.weak).toBe(8);
    expect(run.combat!.enemies[1].statuses.vulnerable).toBe(7);
    expect(run.combat!.enemies[1].statuses.weak).toBe(6);

    // Molten Fist (double_status vulnerable) -> doubles Vulnerable and triggers Champion Belt (+1 Weak)
    run.combat!.hand = [{ uid: 'cb_mf', defId: 'ic_molten_fist', upgrades: 0 }];
    run.combat!.energy = 5;
    run = playCardAction(run, 'cb_mf', 'cb_e2', CONTENT_REGISTRY);
    expect(run.combat!.enemies[1].statuses.vulnerable).toBe(14);
    expect(run.combat!.enemies[1].statuses.weak).toBe(7);
  });

  it('does NOT trigger when Vulnerable is blocked by Artifact, and handles Shockwave/Bag of Marbles with Artifact', () => {
    // 1. Bash / Tremble blocked by 1 Artifact -> Artifact consumed, 0 Vulnerable, 0 Weak, no Champion Belt proc
    let runArt = createNewRun('ironclad', 8510, CONTENT_REGISTRY);
    runArt.relics = [{ defId: 'champion_belt', copies: 1, equipped: true }];
    runArt = moveToNode(runArt, findAdjacentMinionNode(runArt), CONTENT_REGISTRY);
    const eTemplate = runArt.combat!.enemies[0];
    runArt.combat!.enemies = [
      { ...eTemplate, uid: 'cb_art_1', hp: 100, maxHp: 100, block: 0, statuses: { artifact: 1 } },
      { ...eTemplate, uid: 'cb_art_2', hp: 100, maxHp: 100, block: 0, statuses: {} },
    ];
    runArt.combat!.hand = [{ uid: 'cb_art_bash', defId: 'ic_bash', upgrades: 0 }];
    runArt.combat!.energy = 5;
    const vfxBefore = runArt.combat!.vfxQueue.length;
    runArt = playCardAction(runArt, 'cb_art_bash', 'cb_art_1', CONTENT_REGISTRY);
    expect(runArt.combat!.enemies[0].statuses.artifact).toBeUndefined();
    expect(runArt.combat!.enemies[0].statuses.vulnerable).toBeUndefined();
    expect(runArt.combat!.enemies[0].statuses.weak).toBeUndefined();
    expect(
      runArt.combat!.vfxQueue
        .slice(vfxBefore)
        .some((v) => v.kind === 'relic_proc' && v.relicId === 'champion_belt'),
    ).toBe(false);

    // 2. Thunderclap across 2 enemies (one with 1 Artifact, one without)
    runArt.combat!.enemies[0].statuses = { artifact: 1 };
    runArt.combat!.enemies[1].statuses = {};
    runArt.combat!.hand = [{ uid: 'cb_art_tc', defId: 'ic_thunderclap', upgrades: 0 }];
    runArt.combat!.energy = 5;
    runArt = playCardAction(runArt, 'cb_art_tc', undefined, CONTENT_REGISTRY);
    expect(runArt.combat!.enemies[0].statuses.artifact).toBeUndefined();
    expect(runArt.combat!.enemies[0].statuses.vulnerable).toBeUndefined();
    expect(runArt.combat!.enemies[0].statuses.weak).toBeUndefined();
    expect(runArt.combat!.enemies[1].statuses.vulnerable).toBe(1);
    expect(runArt.combat!.enemies[1].statuses.weak).toBe(1);

    // 3. Shockwave against enemy with 1 Artifact: Weak strips Artifact, then Vulnerable succeeds -> Champion Belt applies 1 Weak!
    runArt.combat!.enemies[0].statuses = { artifact: 1 };
    runArt.combat!.hand = [{ uid: 'cb_art_sw', defId: 'ic_shockwave', upgrades: 0 }];
    runArt.combat!.energy = 5;
    runArt = playCardAction(runArt, 'cb_art_sw', undefined, CONTENT_REGISTRY);
    expect(runArt.combat!.enemies[0].statuses.artifact).toBeUndefined();
    expect(runArt.combat!.enemies[0].statuses.vulnerable).toBe(3);
    expect(runArt.combat!.enemies[0].statuses.weak).toBe(1);

    // 4. Bag of Marbles on combat start with Artifact (via enemy start or direct start check)
    let runBomArt = createNewRun('ironclad', 8511, CONTENT_REGISTRY);
    runBomArt.relics = [
      { defId: 'bag_of_marbles', copies: 1, equipped: true },
      { defId: 'champion_belt', copies: 1, equipped: true },
    ];
    // Test startCombat with clockwork-like enemy having artifact by checking a normal enemy and verifying non-artifact still gets it
    // Also verify Tremble on enemy with 2 Artifact leaves 1 Artifact and 0 Weak
    runBomArt = moveToNode(runBomArt, findAdjacentMinionNode(runBomArt), CONTENT_REGISTRY);
    runBomArt.combat!.enemies[0].statuses = { artifact: 2 };
    runBomArt.combat!.hand = [{ uid: 'cb_art_tr', defId: 'ic_tremble', upgrades: 0 }];
    runBomArt.combat!.energy = 5;
    runBomArt = playCardAction(runBomArt, 'cb_art_tr', runBomArt.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runBomArt.combat!.enemies[0].statuses.artifact).toBe(1);
    expect(runBomArt.combat!.enemies[0].statuses.vulnerable).toBeUndefined();
    expect(runBomArt.combat!.enemies[0].statuses.weak).toBeUndefined();
  });

  it('scales Lv.1->Lv.5 [1, 1, 2, 2, 3] Weak applied in combat', () => {
    const cases: Array<[number, number]> = [
      [1, 1],
      [2, 1],
      [4, 2],
      [7, 2],
      [11, 3],
    ];
    for (const [copies, expectedWeak] of cases) {
      let r = createNewRun('ironclad', 8520 + copies, CONTENT_REGISTRY);
      r.relics = [{ defId: 'champion_belt', copies, equipped: true }];
      r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
      r.combat!.enemies = [{ ...r.combat!.enemies[0], hp: 100, maxHp: 100, block: 0, statuses: {} }];
      r.combat!.hand = [{ uid: 'cb_scale_tr', defId: 'ic_tremble', upgrades: 0 }];
      r.combat!.energy = 5;
      r = playCardAction(r, 'cb_scale_tr', r.combat!.enemies[0].uid, CONTENT_REGISTRY);
      expect(r.combat!.enemies[0].statuses.vulnerable).toBe(3);
      expect(r.combat!.enemies[0].statuses.weak).toBe(expectedWeak);
    }
  });

  it('does NOT trigger on self-Vulnerable (Berserk), enemy debuffs on player, unequipped relic, and is Ironclad-only', () => {
    // 1. Berserk applies Vulnerable to self -> must NOT apply Weak to self or enemies, and must NOT proc Champion Belt
    let runBerserk = createNewRun('ironclad', 8530, CONTENT_REGISTRY);
    runBerserk.relics = [{ defId: 'champion_belt', copies: 1, equipped: true }];
    runBerserk = moveToNode(runBerserk, findAdjacentMinionNode(runBerserk), CONTENT_REGISTRY);
    runBerserk.combat!.enemies = [{ ...runBerserk.combat!.enemies[0], hp: 100, maxHp: 100, statuses: {} }];
    runBerserk.combat!.hand = [{ uid: 'cb_berserk', defId: 'ic_berserk', upgrades: 0 }];
    runBerserk.combat!.energy = 5;
    const vfxBefore = runBerserk.combat!.vfxQueue.length;
    runBerserk = playCardAction(runBerserk, 'cb_berserk', undefined, CONTENT_REGISTRY);
    expect(runBerserk.combat!.playerStatuses.vulnerable).toBe(2);
    expect(runBerserk.combat!.playerStatuses.weak).toBeUndefined();
    expect(runBerserk.combat!.enemies[0].statuses.weak).toBeUndefined();
    expect(
      runBerserk.combat!.vfxQueue
        .slice(vfxBefore)
        .some((v) => v.kind === 'relic_proc' && v.relicId === 'champion_belt'),
    ).toBe(false);

    // 2. Enemy intent applying Vulnerable to player does NOT trigger Champion Belt
    runBerserk.combat!.enemies[0].currentIntent = {
      type: 'debuff',
      status: 'vulnerable',
      statusAmount: 2,
      label: 'Hex',
    };
    runBerserk = endTurnAction(runBerserk, CONTENT_REGISTRY);
    expect(runBerserk.combat!.playerStatuses.weak).toBeUndefined();
    expect(runBerserk.combat!.enemies[0].statuses.weak).toBeUndefined();

    // 3. Unequipped Champion Belt does NOT trigger
    let runUnequip = createNewRun('ironclad', 8531, CONTENT_REGISTRY);
    runUnequip.relics = [{ defId: 'champion_belt', copies: 1, equipped: false }];
    runUnequip = moveToNode(runUnequip, findAdjacentMinionNode(runUnequip), CONTENT_REGISTRY);
    runUnequip.combat!.enemies = [{ ...runUnequip.combat!.enemies[0], hp: 100, maxHp: 100, statuses: {} }];
    runUnequip.combat!.hand = [{ uid: 'cb_uq_tr', defId: 'ic_tremble', upgrades: 0 }];
    runUnequip.combat!.energy = 5;
    runUnequip = playCardAction(runUnequip, 'cb_uq_tr', runUnequip.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runUnequip.combat!.enemies[0].statuses.vulnerable).toBe(3);
    expect(runUnequip.combat!.enemies[0].statuses.weak).toBeUndefined();

    // 4. Ironclad class restriction: excluded from non-Ironclad shops
    let runSilent = createNewRun('silent', 8532, CONTENT_REGISTRY);
    const shopNode = Object.values(runSilent.map.nodes).find((n) => n.type === 'shop')!;
    runSilent.playerX = shopNode.x;
    runSilent.playerY = shopNode.y;
    runSilent = interactWithNodeAction(runSilent, shopNode.id, CONTENT_REGISTRY);
    expect(
      runSilent.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'champion_belt'),
    ).toBe(false);
  });
});

describe('Magic Flower Relic (Rare Ironclad StS 1+2)', () => {
  it('has correct def properties, formatting, and duplicate merging', () => {
    const def = CONTENT_REGISTRY.relics['magic_flower'];
    expect(def).toBeDefined();
    expect(def.id).toBe('magic_flower');
    expect(def.name).toBe('Crimson Lotus');
    expect(def.rarity).toBe('rare');
    expect(def.classId).toBe('ironclad');
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('combat_heal_mult');
    expect(def.nonScalable).toBeFalsy();
    expect(def.valuesByLevel).toEqual([50, 65, 80, 100, 125]);
    expect(def.descriptionTemplate).toBe('Healing during combat is {val}% more effective.');
    expect(formatRelicDescription(def, 1)).toBe('Healing during combat is 50% more effective.');
    expect(formatRelicDescription(def, 2)).toBe('Healing during combat is 65% more effective.');
    expect(formatRelicDescription(def, 4)).toBe('Healing during combat is 80% more effective.');
    expect(formatRelicDescription(def, 7)).toBe('Healing during combat is 100% more effective.');
    expect(formatRelicDescription(def, 11)).toBe('Healing during combat is 125% more effective.');

    const run = createNewRun('ironclad', 8601, CONTENT_REGISTRY);
    run.relics = [];
    const r1 = addRelicToState(run, 'magic_flower', def);
    expect(r1.merged).toBe(false);
    expect(r1.newLevel).toBe(1);
    const r2 = addRelicToState(run, 'magic_flower', def);
    expect(r2.merged).toBe(true);
    expect(r2.oldLevel).toBe(1);
    expect(r2.newLevel).toBe(2);
    expect(r2.dismantledForSouls).toBeUndefined();
    expect(run.relics.find((r) => r.defId === 'magic_flower')?.copies).toBe(2);
  });

  it('amplifies card heals, Reaper lifesteal (single & multi-enemy), Regen ticks, and Burning/Black Blood end-of-combat heals', () => {
    // 1. Card heals (Bandage Up: 10 -> 15; Bandage Up+: 15 -> 22) and Red Skull sync
    let run = createNewRun('ironclad', 8610, CONTENT_REGISTRY);
    run.maxHp = 120;
    run.hp = 30;
    run.relics = [
      { defId: 'magic_flower', copies: 1, equipped: true },
      { defId: 'red_skull', copies: 1, equipped: true },
    ];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.combat!.redSkullActive).toBe(true);

    run.combat!.hand = [
      { uid: 'mf_b1', defId: 'cl_bandage_up', upgrades: 0 },
      { uid: 'mf_b2', defId: 'cl_bandage_up', upgrades: 1 },
    ];
    run.combat!.energy = 5;
    run = playCardAction(run, 'mf_b1', undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(45); // 30 + floor(10 * 1.5) = 45 (<= 60 -> Red Skull still active)
    expect(run.combat!.redSkullActive).toBe(true);
    expect(
      run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'magic_flower'),
    ).toBe(true);

    run = playCardAction(run, 'mf_b2', undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(67); // 45 + floor(15 * 1.5) = 67 (> 60 -> deactivates Red Skull)
    expect(run.combat!.redSkullActive).toBe(false);

    // 2. Reaper lifesteal: single enemy & multi-enemy & blocked damage
    let runReap = createNewRun('ironclad', 8611, CONTENT_REGISTRY);
    runReap.hp = 20;
    runReap.relics = [{ defId: 'magic_flower', copies: 1, equipped: true }];
    runReap = moveToNode(runReap, findAdjacentMinionNode(runReap), CONTENT_REGISTRY);
    delete runReap.combat!.playerStatuses.strength;
    const baseEnemy = runReap.combat!.enemies[0];
    runReap.combat!.enemies = [
      { ...baseEnemy, uid: 'mf_e1', hp: 50, maxHp: 50, block: 0, statuses: {} },
      { ...baseEnemy, uid: 'mf_e2', hp: 50, maxHp: 50, block: 0, statuses: {} },
    ];
    // Upgraded Reaper deals 5 to each enemy (total 10 unblocked) -> floor(10 * 1.5) = 15
    runReap.combat!.hand = [{ uid: 'mf_reap1', defId: 'ic_reaper', upgrades: 1 }];
    runReap.combat!.energy = 5;
    runReap = playCardAction(runReap, 'mf_reap1', undefined, CONTENT_REGISTRY);
    expect(runReap.hp).toBe(35);

    // Single enemy Reaper+: 5 unblocked -> floor(5 * 1.5) = 7
    runReap.combat!.enemies = [
      { ...baseEnemy, uid: 'mf_e1b', hp: 50, maxHp: 50, block: 0, statuses: {} },
    ];
    runReap.combat!.hand = [{ uid: 'mf_reap1b', defId: 'ic_reaper', upgrades: 1 }];
    runReap = playCardAction(runReap, 'mf_reap1b', undefined, CONTENT_REGISTRY);
    expect(runReap.hp).toBe(42);

    // Fully blocked Reaper (0 unblocked) heals 0
    runReap.combat!.enemies = [
      { ...baseEnemy, uid: 'mf_e3', hp: 50, maxHp: 50, block: 20, statuses: {} },
    ];
    runReap.combat!.hand = [{ uid: 'mf_reap2', defId: 'ic_reaper', upgrades: 0 }];
    runReap = playCardAction(runReap, 'mf_reap2', undefined, CONTENT_REGISTRY);
    expect(runReap.hp).toBe(42);

    // 3. Regen tick at start of turn (3 Regen -> floor(3 * 1.5) = 4 HP)
    runReap.combat!.playerStatuses.regen = 3;
    runReap.combat!.enemies[0].currentIntent = { type: 'defend', block: 0, label: 'Idle' };
    runReap = endTurnAction(runReap, CONTENT_REGISTRY);
    expect(runReap.hp).toBe(46);
    expect(runReap.combat!.playerStatuses.regen).toBe(2);

    // 4. Burning Blood end-of-combat heal (max(12, round(98 * 0.15)) = 15 -> floor(15 * 1.5) = 22)
    let runBB = createNewRun('ironclad', 8612, CONTENT_REGISTRY);
    runBB.hp = 50;
    runBB.relics = [
      { defId: 'burning_blood', copies: 1, equipped: true },
      { defId: 'magic_flower', copies: 1, equipped: true },
    ];
    runBB = moveToNode(runBB, findAdjacentMinionNode(runBB), CONTENT_REGISTRY);
    for (const e of runBB.combat!.enemies) e.hp = 0;
    runBB = endTurnAction(runBB, CONTENT_REGISTRY);
    expect(runBB.hp).toBe(72);

    // 5. Black Blood end-of-combat heal (max(24, round(98 * 0.30)) = 29 -> floor(29 * 1.5) = 43)
    let runBlkB = createNewRun('ironclad', 8613, CONTENT_REGISTRY);
    runBlkB.hp = 50;
    runBlkB.relics = [
      { defId: 'black_blood', copies: 1, equipped: true },
      { defId: 'magic_flower', copies: 1, equipped: true },
    ];
    runBlkB = moveToNode(runBlkB, findAdjacentMinionNode(runBlkB), CONTENT_REGISTRY);
    for (const e of runBlkB.combat!.enemies) e.hp = 0;
    runBlkB = endTurnAction(runBlkB, CONTENT_REGISTRY);
    expect(runBlkB.hp).toBe(93);
  });

  it('scales Lv.1->Lv.5 [50, 65, 80, 100, 125]% with floor rounding', () => {
    const cases: Array<[number, number, number, number]> = [
      // [copies, expectedVal, heal10Result, bandagePlusResult (base 15)]
      [1, 50, 15, 22],
      [2, 65, 16, 24],
      [4, 80, 18, 27],
      [7, 100, 20, 30],
      [11, 125, 22, 33],
    ];
    const def = CONTENT_REGISTRY.relics['magic_flower'];
    for (const [copies, expectedVal, expectedHeal10, expectedBandagePlus] of cases) {
      expect(getRelicValue(def, copies)).toBe(expectedVal);

      let run = createNewRun('ironclad', 8620 + copies, CONTENT_REGISTRY);
      run.hp = 20;
      run.relics = [{ defId: 'magic_flower', copies, equipped: true }];
      run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);

      const computed = computeCombatHealAmount(run, 10, CONTENT_REGISTRY);
      expect(computed.amount).toBe(expectedHeal10);

      run.combat!.hand = [{ uid: 'mf_scale_b', defId: 'cl_bandage_up', upgrades: 1 }];
      run.combat!.energy = 5;
      run = playCardAction(run, 'mf_scale_b', undefined, CONTENT_REGISTRY);
      expect(run.hp).toBe(20 + expectedBandagePlus);
    }
  });

  it('does NOT affect Max HP gain (Feed / Vitality), Bonfire rest, out-of-combat state, unequipped relic, and is Ironclad-only', () => {
    // 1. Feed Max HP gain (+3 Max HP, +3 HP) is NOT amplified by Magic Flower
    let runFeed = createNewRun('ironclad', 8630, CONTENT_REGISTRY);
    runFeed.hp = 50;
    const baseMaxHp = runFeed.maxHp;
    runFeed.relics = [{ defId: 'magic_flower', copies: 1, equipped: true }];
    runFeed = moveToNode(runFeed, findAdjacentMinionNode(runFeed), CONTENT_REGISTRY);
    runFeed.combat!.enemies = [
      { ...runFeed.combat!.enemies[0], hp: 5, maxHp: 5, block: 0, statuses: {} },
    ];
    runFeed.combat!.hand = [{ uid: 'mf_feed', defId: 'ic_feed', upgrades: 0 }];
    runFeed.combat!.energy = 5;
    runFeed = playCardAction(runFeed, 'mf_feed', runFeed.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runFeed.maxHp).toBe(baseMaxHp + 3);
    expect(runFeed.hp).toBe(53); // NOT 54

    // 2. Outside combat (state.combat === null), computeCombatHealAmount does NOT boost, Bonfire rest & Vitality level-up unaffected
    let runOoc = createNewRun('ironclad', 8631, CONTENT_REGISTRY);
    runOoc.relics = [{ defId: 'magic_flower', copies: 11, equipped: true }];
    expect(runOoc.combat).toBeNull();
    expect(computeCombatHealAmount(runOoc, 10, CONTENT_REGISTRY).amount).toBe(10);

    runOoc.hp = 40;
    runOoc = restAtBonfire(runOoc);
    expect(runOoc.hp).toBe(runOoc.maxHp);

    runOoc.souls = 10000;
    const maxBeforeLvl = runOoc.maxHp;
    runOoc.hp = 50;
    runOoc = levelUpAttribute(runOoc, 'vitality', CONTENT_REGISTRY);
    const maxDelta = runOoc.maxHp - maxBeforeLvl;
    expect(maxDelta).toBeGreaterThan(0);
    expect(runOoc.hp).toBe(50 + maxDelta);

    // 3. Active combat helper healPlayerInCombat works when state.combat != null (e.g. Blood Vial / Bird-Faced Urn callers)
    let runHelper = createNewRun('ironclad', 8632, CONTENT_REGISTRY);
    runHelper.hp = 50;
    runHelper.relics = [{ defId: 'magic_flower', copies: 1, equipped: true }];
    runHelper = moveToNode(runHelper, findAdjacentMinionNode(runHelper), CONTENT_REGISTRY);
    const healedViaHelper = healPlayerInCombat(runHelper, runHelper.combat!, 2, CONTENT_REGISTRY);
    expect(healedViaHelper).toBe(3); // Blood Vial Lv.1 (2) -> floor(2 * 1.5) = 3
    expect(runHelper.hp).toBe(53);

    // 4. Unequipped Magic Flower does NOT boost healing
    let runUq = createNewRun('ironclad', 8633, CONTENT_REGISTRY);
    runUq.hp = 50;
    runUq.relics = [{ defId: 'magic_flower', copies: 11, equipped: false }];
    runUq = moveToNode(runUq, findAdjacentMinionNode(runUq), CONTENT_REGISTRY);
    runUq.combat!.hand = [{ uid: 'mf_uq_b', defId: 'cl_bandage_up', upgrades: 0 }];
    runUq.combat!.energy = 5;
    runUq = playCardAction(runUq, 'mf_uq_b', undefined, CONTENT_REGISTRY);
    expect(runUq.hp).toBe(60);

    // 5. Ironclad class restriction: excluded from non-Ironclad shops
    let runSilent = createNewRun('silent', 8634, CONTENT_REGISTRY);
    const shopNode = Object.values(runSilent.map.nodes).find((n) => n.type === 'shop')!;
    runSilent.playerX = shopNode.x;
    runSilent.playerY = shopNode.y;
    runSilent = interactWithNodeAction(runSilent, shopNode.id, CONTENT_REGISTRY);
    expect(
      runSilent.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'magic_flower'),
    ).toBe(false);
  });

  it('amplifies df_self_repair at combat end, clamps overheals without emitting relic_proc at full HP, and supports cross-combat toggle lifecycle', () => {
    // 1. Self Repair end-of-combat heal amplification (base 14 -> floor(14 * 1.5) = 21 at Lv.1)
    let runSr = createNewRun('ironclad', 8640, CONTENT_REGISTRY);
    runSr.hp = 40;
    runSr.relics = [{ defId: 'magic_flower', copies: 1, equipped: true }];
    runSr = moveToNode(runSr, findAdjacentMinionNode(runSr), CONTENT_REGISTRY);
    runSr.combat!.hand = [{ uid: 'mf_sr', defId: 'df_self_repair', upgrades: 0 }];
    runSr.combat!.energy = 5;
    runSr = playCardAction(runSr, 'mf_sr', undefined, CONTENT_REGISTRY);
    expect(runSr.combat!.playerStatuses.self_repair).toBe(14);
    for (const e of runSr.combat!.enemies) e.hp = 0;
    runSr = endTurnAction(runSr, CONTENT_REGISTRY);
    expect(runSr.screen).toBe('reward');
    expect(runSr.hp).toBe(61); // 40 + 21 = 61

    // Self Repair+ (20 -> floor(20 * 1.5) = 30 at Lv.1)
    let runSrPlus = createNewRun('ironclad', 8641, CONTENT_REGISTRY);
    runSrPlus.hp = 40;
    runSrPlus.relics = [{ defId: 'magic_flower', copies: 1, equipped: true }];
    runSrPlus = moveToNode(runSrPlus, findAdjacentMinionNode(runSrPlus), CONTENT_REGISTRY);
    runSrPlus.combat!.hand = [{ uid: 'mf_sr_p', defId: 'df_self_repair', upgrades: 1 }];
    runSrPlus.combat!.energy = 5;
    runSrPlus = playCardAction(runSrPlus, 'mf_sr_p', undefined, CONTENT_REGISTRY);
    for (const e of runSrPlus.combat!.enemies) e.hp = 0;
    runSrPlus = endTurnAction(runSrPlus, CONTENT_REGISTRY);
    expect(runSrPlus.hp).toBe(70); // 40 + 30 = 70

    // 2. Overheal clamping at maxHp AND no relic_proc VFX when already at full HP (healed === 0)
    let runClamp = createNewRun('ironclad', 8642, CONTENT_REGISTRY);
    runClamp.hp = runClamp.maxHp - 3;
    runClamp.relics = [{ defId: 'magic_flower', copies: 1, equipped: true }];
    runClamp = moveToNode(runClamp, findAdjacentMinionNode(runClamp), CONTENT_REGISTRY);
    const vfxBeforeClamp = runClamp.combat!.vfxQueue.length;
    runClamp.combat!.hand = [{ uid: 'mf_clamp_b', defId: 'cl_bandage_up', upgrades: 0 }]; // 10 -> 15, clamped to 3
    runClamp.combat!.energy = 5;
    runClamp = playCardAction(runClamp, 'mf_clamp_b', undefined, CONTENT_REGISTRY);
    expect(runClamp.hp).toBe(runClamp.maxHp);
    const clampEvents = runClamp.combat!.vfxQueue.slice(vfxBeforeClamp);
    expect(clampEvents.some((v) => v.kind === 'heal' && v.value === 3)).toBe(true);
    expect(clampEvents.some((v) => v.kind === 'relic_proc' && v.relicId === 'magic_flower')).toBe(true);

    // At full HP: Bandage Up heals 0 and must NOT emit relic_proc or heal VFX
    const vfxAtFull = runClamp.combat!.vfxQueue.length;
    runClamp.combat!.hand = [{ uid: 'mf_full_b', defId: 'cl_bandage_up', upgrades: 0 }];
    runClamp = playCardAction(runClamp, 'mf_full_b', undefined, CONTENT_REGISTRY);
    expect(runClamp.hp).toBe(runClamp.maxHp);
    const fullEvents = runClamp.combat!.vfxQueue.slice(vfxAtFull);
    expect(fullEvents.some((v) => v.kind === 'heal')).toBe(false);
    expect(fullEvents.some((v) => v.kind === 'relic_proc' && v.relicId === 'magic_flower')).toBe(false);

    // At full HP with Burning Blood at combat end: heals 0 and must NOT emit magic_flower relic_proc
    runClamp.relics = [
      { defId: 'burning_blood', copies: 1, equipped: true },
      { defId: 'magic_flower', copies: 1, equipped: true },
    ];
    const vfxBeforeEnd = runClamp.combat!.vfxQueue.length;
    for (const e of runClamp.combat!.enemies) e.hp = 0;
    runClamp = endTurnAction(runClamp, CONTENT_REGISTRY);
    const endEvents = runClamp.combat!.vfxQueue.slice(vfxBeforeEnd);
    expect(endEvents.some((v) => v.kind === 'heal')).toBe(false);
    expect(endEvents.some((v) => v.kind === 'relic_proc' && v.relicId === 'magic_flower')).toBe(false);

    // 3. Single-run cross-combat lifecycle: Combat 1 ON -> finishReward -> toggle OFF -> Combat 2 OFF -> toggle ON -> Combat 3 ON
    let runLife = createNewRun('ironclad', 8643, CONTENT_REGISTRY, 0, 'dev');
    runLife.relics = [{ defId: 'magic_flower', copies: 1, equipped: true }];
    const minionIds = Object.values(runLife.map.nodes)
      .filter((n) => n.type === 'minion')
      .map((n) => n.id);
    expect(minionIds.length).toBeGreaterThanOrEqual(3);

    // Combat 1 (equipped): Bandage Up 10 -> +15
    runLife.hp = 40;
    runLife = moveToNode(runLife, minionIds[0], CONTENT_REGISTRY);
    runLife.combat!.hand = [{ uid: 'mf_l1', defId: 'cl_bandage_up', upgrades: 0 }];
    runLife.combat!.energy = 5;
    runLife = playCardAction(runLife, 'mf_l1', undefined, CONTENT_REGISTRY);
    expect(runLife.hp).toBe(55);
    for (const e of runLife.combat!.enemies) e.hp = 0;
    runLife = endTurnAction(runLife, CONTENT_REGISTRY);
    runLife = finishReward(runLife);
    expect(runLife.combat).toBeNull();

    // Toggle OFF
    runLife = toggleEquipRelicAction(runLife, 'magic_flower');
    expect(runLife.relics.find((r) => r.defId === 'magic_flower')?.equipped).toBe(false);

    // Combat 2 (unequipped): Bandage Up 10 -> +10
    runLife.hp = 40;
    runLife = moveToNode(runLife, minionIds[1], CONTENT_REGISTRY);
    runLife.combat!.hand = [{ uid: 'mf_l2', defId: 'cl_bandage_up', upgrades: 0 }];
    runLife.combat!.energy = 5;
    runLife = playCardAction(runLife, 'mf_l2', undefined, CONTENT_REGISTRY);
    expect(runLife.hp).toBe(50);
    for (const e of runLife.combat!.enemies) e.hp = 0;
    runLife = endTurnAction(runLife, CONTENT_REGISTRY);
    runLife = finishReward(runLife);

    // Toggle ON
    runLife = toggleEquipRelicAction(runLife, 'magic_flower');
    expect(runLife.relics.find((r) => r.defId === 'magic_flower')?.equipped).toBe(true);

    // Combat 3 (re-equipped): Bandage Up 10 -> +15
    runLife.hp = 40;
    runLife = moveToNode(runLife, minionIds[2], CONTENT_REGISTRY);
    runLife.combat!.hand = [{ uid: 'mf_l3', defId: 'cl_bandage_up', upgrades: 0 }];
    runLife.combat!.energy = 5;
    runLife = playCardAction(runLife, 'mf_l3', undefined, CONTENT_REGISTRY);
    expect(runLife.hp).toBe(55);
  });

  it('updates computeLiveCardMetrics and tokenizeCardDescription for heal cards while Magic Flower is equipped', () => {
    let run = createNewRun('ironclad', 8650, CONTENT_REGISTRY);
    run.attributes.endurance = 0;
    run.relics = [{ defId: 'magic_flower', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    delete run.combat!.playerStatuses.strength;
    const enemy = run.combat!.enemies[0];

    // 1. cl_bandage_up (base 10 -> live 15) & cl_bandage_up+ (base 15 -> live 22)
    const bandageInst = { uid: 'mf_p_b1', defId: 'cl_bandage_up', upgrades: 0 };
    const bandageDef = CONTENT_REGISTRY.cards['cl_bandage_up'];
    const mBandage = computeLiveCardMetrics(run, run.combat!, bandageInst, bandageDef, null);
    expect(mBandage.baseHeal).toBe(10);
    expect(mBandage.liveHeal).toBe(15);
    expect(mBandage.description).toBe('Heal 15 HP and gain 6 Block. Exhaust.');
    const segsBandage = tokenizeCardDescription(mBandage.description, mBandage);
    expect(segsBandage.filter((s) => s.kind)).toEqual([{ text: '15', kind: 'boost' }]);

    const bandagePlusInst = { uid: 'mf_p_b2', defId: 'cl_bandage_up', upgrades: 1 };
    const mBandagePlus = computeLiveCardMetrics(run, run.combat!, bandagePlusInst, bandageDef, null);
    expect(mBandagePlus.baseHeal).toBe(15);
    expect(mBandagePlus.liveHeal).toBe(22);
    expect(mBandagePlus.description).toBe('Heal 22 HP and gain 9 Block. Exhaust.');

    // 2. nb_siphon (Deal 10 damage. Heal 8 HP.) -> damage & heal both highlighted cleanly
    const siphonInst = { uid: 'mf_p_s1', defId: 'nb_siphon', upgrades: 0 };
    const siphonDef = CONTENT_REGISTRY.cards['nb_siphon'];
    const mSiphon = computeLiveCardMetrics(run, run.combat!, siphonInst, siphonDef, enemy);
    expect(mSiphon.baseDamage).toBe(10);
    expect(mSiphon.liveDamage).toBe(10);
    expect(mSiphon.baseHeal).toBe(8);
    expect(mSiphon.liveHeal).toBe(12);
    expect(mSiphon.description).toBe('Deal 10 damage. Heal 12 HP.');
    const segsSiphon = tokenizeCardDescription(mSiphon.description, mSiphon);
    expect(segsSiphon.filter((s) => s.kind)).toEqual([{ text: '12', kind: 'boost' }]);

    // 3. estus_sip (base 20 -> live 30)
    const estusInst = { uid: 'mf_p_e1', defId: 'estus_sip', upgrades: 0 };
    const estusDef = CONTENT_REGISTRY.cards['estus_sip'];
    const mEstus = computeLiveCardMetrics(run, run.combat!, estusInst, estusDef, null);
    expect(mEstus.baseHeal).toBe(20);
    expect(mEstus.liveHeal).toBe(30);
    expect(mEstus.description).toBe('Heal 30 HP and cleanse all debuffs. Retain. Exhaust.');

    // 4. Unequipped Magic Flower reverts liveHeal back to baseHeal with no boost token
    run = toggleEquipRelicAction(run, 'magic_flower');
    const mUnboosted = computeLiveCardMetrics(run, run.combat!, bandageInst, bandageDef, null);
    expect(mUnboosted.baseHeal).toBe(10);
    expect(mUnboosted.liveHeal).toBe(10);
    expect(mUnboosted.description).toBe('Heal 10 HP and gain 6 Block. Exhaust.');
    expect(tokenizeCardDescription(mUnboosted.description, mUnboosted).filter((s) => s.kind)).toEqual([]);
  });
});

describe('Runic Cube Relic (Ironclad Rare StS 1)', () => {
  it('has correct def properties, Lv.1->5 scaling [1, 1, 2, 2, 2], duplicate merging, and formatRelicDescription', () => {
    const def = CONTENT_REGISTRY.relics['runic_cube'];
    expect(def).toBeDefined();
    expect(def.id).toBe('runic_cube');
    expect(def.name).toBe('Etched Die');
    expect(def.rarity).toBe('rare');
    expect(def.classId).toBe('ironclad');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onHpLost');
    expect(def.effectKind).toBe('hp_loss_draw');
    expect(def.valuesByLevel).toEqual([1, 1, 2, 2, 2]);
    expect(formatRelicDescription(def, 1)).toBe(
      'Whenever you lose HP in combat, draw 1 card(s).',
    );
    expect(formatRelicDescription(def, 4)).toBe(
      'Whenever you lose HP in combat, draw 2 card(s).',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Whenever you lose HP in combat, draw 2 card(s).',
    );

    const expected: Array<[number, number, number]> = [
      [1, 1, 1],
      [2, 2, 1],
      [4, 3, 2],
      [7, 4, 2],
      [11, 5, 2],
    ];
    for (const [copies, lvl, val] of expected) {
      expect(getRelicLevel(copies)).toBe(lvl);
      expect(getRelicValue(def, copies)).toBe(val);
    }

    const runMerge = createNewRun('ironclad', 8700, CONTENT_REGISTRY);
    addRelicToState(runMerge, 'runic_cube', def);
    const res2 = addRelicToState(runMerge, 'runic_cube', def);
    expect(res2.merged).toBe(true);
    expect(res2.oldLevel).toBe(1);
    expect(res2.newLevel).toBe(2);
    expect(res2.dismantledForSouls).toBeUndefined();
    expect(runMerge.relics.find((r) => r.defId === 'runic_cube')?.copies).toBe(2);
  });

  it('triggers on every self-harm HP loss (Bloodletting + Hemokinesis) and enemy hits (including multi-hit)', () => {
    let run = createNewRun('ironclad', 8701, CONTENT_REGISTRY);
    run.maxHp = 80;
    run.hp = 80;
    run.attributes.insight = 0;
    run.attributes.endurance = 0;
    run.relics = [{ defId: 'runic_cube', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);

    const enemy = run.combat!.enemies[0];
    enemy.hp = 120;
    enemy.maxHp = 120;
    enemy.statuses = {};
    enemy.currentIntent = { type: 'attack', damage: 4, hits: 2, label: 'Attack 4x2' };
    run.combat!.enemies = [enemy];

    const bloodletting = { uid: 'rc_bl', defId: 'ic_bloodletting', upgrades: 0 };
    const hemokinesis = { uid: 'rc_hk', defId: 'ic_hemokinesis', upgrades: 0 };
    run.combat!.hand = [bloodletting, hemokinesis];
    run.combat!.drawPile = Array.from({ length: 12 }, (_, idx) => ({
      uid: `rc_d_${idx}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    run.combat!.discardPile = [];
    run.combat!.energy = 3;

    // 1. Bloodletting (-3 HP) -> draws 1 card (hand: [hk, drawn1] = 2)
    run = playCardAction(run, bloodletting.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(77);
    expect(run.combat!.hand.length).toBe(2);
    expect(run.combat!.drawPile.length).toBe(11);

    // 2. Hemokinesis (-2 HP) -> triggers AGAIN (not once-per-combat) -> draws 1 card (hand: [drawn1, drawn2] = 2)
    run = playCardAction(run, hemokinesis.uid, enemy.uid, CONTENT_REGISTRY);
    expect(run.hp).toBe(75);
    expect(run.combat!.hand.length).toBe(2);
    expect(run.combat!.drawPile.length).toBe(10);

    // 3. Enemy multi-hit 4x2 -> 2 separate HP losses -> draws 2 + 5 turn-start draw = 7 cards on Turn 2
    run.combat!.block = 0;
    const vfxBefore = run.combat!.vfxQueue.length;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.hp).toBe(67);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.hand.length).toBe(7);
    expect(run.combat!.drawPile.length).toBe(3);
    expect(
      run.combat!.vfxQueue
        .slice(vfxBefore)
        .filter((v) => v.kind === 'relic_proc' && v.relicId === 'runic_cube').length,
    ).toBe(2);
  });

  it('triggers on unblocked Burn damage at end of turn (and ignores blocked Burn)', () => {
    // Unblocked Burn -> Runic Cube draws 1 card (with retain_hand, drawn card remains visible in hand)
    let run = createNewRun('ironclad', 8702, CONTENT_REGISTRY);
    run.maxHp = 80;
    run.hp = 80;
    run.attributes.insight = 0;
    run.relics = [{ defId: 'runic_cube', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    run.combat!.enemies = [run.combat!.enemies[0]];
    run.combat!.enemies[0].statuses = {};
    run.combat!.enemies[0].currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    run.combat!.block = 0;
    run.combat!.playerStatuses.retain_hand = 1;
    const burn = { uid: 'rc_burn', defId: 'burn', upgrades: 0 };
    const topCard = { uid: 'rc_burn_drawn', defId: 'ic_bash', upgrades: 0 };
    run.combat!.hand = [burn];
    run.combat!.drawPile = [
      ...Array.from({ length: 5 }, (_, idx) => ({
        uid: `rc_t2_${idx}`,
        defId: 'ic_strike',
        upgrades: 0,
      })),
      topCard, // top of drawPile (popped first by Runic Cube on Burn)
    ];
    run.combat!.discardPile = [];

    const vfxBefore = run.combat!.vfxQueue.length;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.hp).toBe(78);
    expect(run.combat!.turn).toBe(2);
    // Hand retained Burn + Runic Cube drawn topCard + 5 Turn 2 start cards = 7
    expect(run.combat!.hand.some((c) => c.uid === topCard.uid)).toBe(true);
    expect(run.combat!.hand.length).toBe(7);
    expect(run.combat!.drawPile.length).toBe(0);
    expect(
      run.combat!.vfxQueue
        .slice(vfxBefore)
        .filter((v) => v.kind === 'relic_proc' && v.relicId === 'runic_cube').length,
    ).toBe(1);

    // Burn blocked by Block -> 0 HP lost -> Runic Cube does NOT draw
    let runBlocked = createNewRun('ironclad', 8703, CONTENT_REGISTRY);
    runBlocked.maxHp = 80;
    runBlocked.hp = 80;
    runBlocked.attributes.insight = 0;
    runBlocked.relics = [{ defId: 'runic_cube', copies: 1, equipped: true }];
    runBlocked = moveToNode(runBlocked, findAdjacentMinionNode(runBlocked), CONTENT_REGISTRY);
    runBlocked.combat!.enemies = [runBlocked.combat!.enemies[0]];
    runBlocked.combat!.enemies[0].statuses = {};
    runBlocked.combat!.enemies[0].currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    runBlocked.combat!.block = 5;
    runBlocked.combat!.hand = [{ uid: 'rc_burn_blk', defId: 'burn', upgrades: 0 }];
    runBlocked.combat!.drawPile = Array.from({ length: 6 }, (_, idx) => ({
      uid: `rc_b_${idx}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    runBlocked.combat!.discardPile = [];
    const vfxBlockedBefore = runBlocked.combat!.vfxQueue.length;
    runBlocked = endTurnAction(runBlocked, CONTENT_REGISTRY);
    expect(runBlocked.hp).toBe(80);
    expect(runBlocked.combat!.hand.length).toBe(5);
    expect(runBlocked.combat!.drawPile.length).toBe(1);
    expect(
      runBlocked.combat!.vfxQueue
        .slice(vfxBlockedBefore)
        .filter((v) => v.kind === 'relic_proc' && v.relicId === 'runic_cube').length,
    ).toBe(0);
  });

  it('scales Lv.1->Lv.5 [1, 1, 2, 2, 2] card draws in combat', () => {
    const cases: Array<[number, number]> = [
      [1, 1],
      [2, 1],
      [4, 2],
      [7, 2],
      [11, 2],
    ];
    for (const [copies, expectedDraws] of cases) {
      let r = createNewRun('ironclad', 8710 + copies, CONTENT_REGISTRY);
      r.maxHp = 80;
      r.hp = 80;
      r.relics = [{ defId: 'runic_cube', copies, equipped: true }];
      r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
      const bl = { uid: `rc_sc_bl_${copies}`, defId: 'ic_bloodletting', upgrades: 0 };
      r.combat!.hand = [bl];
      r.combat!.drawPile = Array.from({ length: 5 }, (_, idx) => ({
        uid: `rc_sc_d_${copies}_${idx}`,
        defId: 'ic_strike',
        upgrades: 0,
      }));
      r.combat!.discardPile = [];
      r = playCardAction(r, bl.uid, undefined, CONTENT_REGISTRY);
      expect(r.hp).toBe(77);
      expect(r.combat!.hand.length).toBe(expectedDraws);
      expect(r.combat!.drawPile.length).toBe(5 - expectedDraws);
    }
  });

  it('does not trigger on Block/Buffer, respects no_draw & MAX_HAND=10, aborts on death, skips when unequipped, and is Ironclad-only', () => {
    // 1. Blocked by Block (0 HP lost) -> no draw
    let runBlock = createNewRun('ironclad', 8720, CONTENT_REGISTRY);
    runBlock.maxHp = 80;
    runBlock.hp = 80;
    runBlock.attributes.insight = 0;
    runBlock.relics = [{ defId: 'runic_cube', copies: 1, equipped: true }];
    runBlock = moveToNode(runBlock, findAdjacentMinionNode(runBlock), CONTENT_REGISTRY);
    runBlock.combat!.enemies = [runBlock.combat!.enemies[0]];
    runBlock.combat!.enemies[0].statuses = {};
    runBlock.combat!.enemies[0].currentIntent = { type: 'attack', damage: 8, label: 'Attack 8' };
    runBlock.combat!.block = 10;
    runBlock.combat!.hand = [];
    runBlock.combat!.drawPile = Array.from({ length: 6 }, (_, idx) => ({
      uid: `rc_blk_${idx}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    runBlock.combat!.discardPile = [];
    runBlock = endTurnAction(runBlock, CONTENT_REGISTRY);
    expect(runBlock.hp).toBe(80);
    expect(runBlock.combat!.hand.length).toBe(5);
    expect(runBlock.combat!.drawPile.length).toBe(1);

    // 2. Prevented by Buffer (0 HP lost) -> no draw
    let runBuffer = createNewRun('ironclad', 8721, CONTENT_REGISTRY);
    runBuffer.maxHp = 80;
    runBuffer.hp = 80;
    runBuffer.attributes.insight = 0;
    runBuffer.relics = [{ defId: 'runic_cube', copies: 1, equipped: true }];
    runBuffer = moveToNode(runBuffer, findAdjacentMinionNode(runBuffer), CONTENT_REGISTRY);
    runBuffer.combat!.enemies = [runBuffer.combat!.enemies[0]];
    runBuffer.combat!.enemies[0].statuses = {};
    runBuffer.combat!.enemies[0].currentIntent = { type: 'attack', damage: 12, label: 'Attack 12' };
    runBuffer.combat!.block = 0;
    runBuffer.combat!.playerStatuses.buffer = 1;
    runBuffer.combat!.hand = [];
    runBuffer.combat!.drawPile = Array.from({ length: 6 }, (_, idx) => ({
      uid: `rc_buf_${idx}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    runBuffer.combat!.discardPile = [];
    runBuffer = endTurnAction(runBuffer, CONTENT_REGISTRY);
    expect(runBuffer.hp).toBe(80);
    expect(runBuffer.combat!.playerStatuses.buffer).toBeUndefined();
    expect(runBuffer.combat!.hand.length).toBe(5);
    expect(runBuffer.combat!.drawPile.length).toBe(1);

    // 3. no_draw prevents drawing on self-harm HP loss
    let runNoDraw = createNewRun('ironclad', 8722, CONTENT_REGISTRY);
    runNoDraw.relics = [{ defId: 'runic_cube', copies: 1, equipped: true }];
    runNoDraw = moveToNode(runNoDraw, findAdjacentMinionNode(runNoDraw), CONTENT_REGISTRY);
    const trance = { uid: 'rc_trance', defId: 'ic_battle_trance', upgrades: 0 };
    const blNoDraw = { uid: 'rc_bl_nd', defId: 'ic_bloodletting', upgrades: 0 };
    runNoDraw.combat!.hand = [trance, blNoDraw];
    runNoDraw.combat!.drawPile = Array.from({ length: 6 }, (_, idx) => ({
      uid: `rc_nd_${idx}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    runNoDraw.combat!.discardPile = [];
    runNoDraw = playCardAction(runNoDraw, trance.uid, undefined, CONTENT_REGISTRY);
    expect(runNoDraw.combat!.playerStatuses.no_draw).toBe(1);
    const handAfterTrance = runNoDraw.combat!.hand.length;
    const drawAfterTrance = runNoDraw.combat!.drawPile.length;
    const vfxNoDrawBefore = runNoDraw.combat!.vfxQueue.length;
    runNoDraw = playCardAction(runNoDraw, blNoDraw.uid, undefined, CONTENT_REGISTRY);
    expect(runNoDraw.combat!.hand.length).toBe(handAfterTrance - 1);
    expect(runNoDraw.combat!.drawPile.length).toBe(drawAfterTrance);
    expect(
      runNoDraw.combat!.vfxQueue
        .slice(vfxNoDrawBefore)
        .filter((v) => v.kind === 'relic_proc' && v.relicId === 'runic_cube').length,
    ).toBe(0);

    // 4. MAX_HAND = 10 cap (Lv.3+ draws 2, but with 9 cards left in hand only 1 is drawn)
    let runMaxHand = createNewRun('ironclad', 8723, CONTENT_REGISTRY);
    runMaxHand.relics = [{ defId: 'runic_cube', copies: 4, equipped: true }]; // Lv.3 = draw 2
    runMaxHand = moveToNode(runMaxHand, findAdjacentMinionNode(runMaxHand), CONTENT_REGISTRY);
    const blMax = { uid: 'rc_bl_max', defId: 'ic_bloodletting', upgrades: 0 };
    const fillers = Array.from({ length: 9 }, (_, idx) => ({
      uid: `rc_fill_${idx}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    runMaxHand.combat!.hand = [blMax, ...fillers]; // 10 cards -> 9 after playing Bloodletting
    runMaxHand.combat!.drawPile = Array.from({ length: 4 }, (_, idx) => ({
      uid: `rc_mh_${idx}`,
      defId: 'ic_defend',
      upgrades: 0,
    }));
    runMaxHand.combat!.discardPile = [];
    runMaxHand = playCardAction(runMaxHand, blMax.uid, undefined, CONTENT_REGISTRY);
    expect(runMaxHand.combat!.hand.length).toBe(10);
    expect(runMaxHand.combat!.drawPile.length).toBe(3);

    // 5. Lethal HP loss (self-harm and enemy attack) aborts and does NOT draw
    let runLethalSelf = createNewRun('ironclad', 8724, CONTENT_REGISTRY);
    runLethalSelf.relics = [{ defId: 'runic_cube', copies: 1, equipped: true }];
    runLethalSelf = moveToNode(runLethalSelf, findAdjacentMinionNode(runLethalSelf), CONTENT_REGISTRY);
    runLethalSelf.hp = 2;
    const blLethal = { uid: 'rc_bl_dead', defId: 'ic_bloodletting', upgrades: 0 };
    runLethalSelf.combat!.hand = [blLethal];
    runLethalSelf.combat!.drawPile = Array.from({ length: 5 }, (_, idx) => ({
      uid: `rc_dead_s_${idx}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    runLethalSelf = playCardAction(runLethalSelf, blLethal.uid, undefined, CONTENT_REGISTRY);
    expect(runLethalSelf.hp).toBe(0);
    expect(runLethalSelf.combat!.result).toBe('defeat');
    expect(runLethalSelf.combat!.hand.length).toBe(0);
    expect(runLethalSelf.combat!.drawPile.length).toBe(5);

    let runLethalEnemy = createNewRun('ironclad', 8725, CONTENT_REGISTRY);
    runLethalEnemy.relics = [{ defId: 'runic_cube', copies: 1, equipped: true }];
    runLethalEnemy = moveToNode(runLethalEnemy, findAdjacentMinionNode(runLethalEnemy), CONTENT_REGISTRY);
    runLethalEnemy.hp = 5;
    runLethalEnemy.combat!.block = 0;
    runLethalEnemy.combat!.enemies = [runLethalEnemy.combat!.enemies[0]];
    runLethalEnemy.combat!.enemies[0].statuses = {};
    runLethalEnemy.combat!.enemies[0].currentIntent = { type: 'attack', damage: 10, label: 'Attack 10' };
    runLethalEnemy.combat!.hand = [];
    runLethalEnemy.combat!.drawPile = Array.from({ length: 5 }, (_, idx) => ({
      uid: `rc_dead_e_${idx}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    runLethalEnemy = endTurnAction(runLethalEnemy, CONTENT_REGISTRY);
    expect(runLethalEnemy.hp).toBe(0);
    expect(runLethalEnemy.combat!.result).toBe('defeat');
    expect(runLethalEnemy.combat!.hand.length).toBe(0);
    expect(runLethalEnemy.combat!.drawPile.length).toBe(5);

    // 6. Unequipped Runic Cube does NOT trigger
    let runUnequip = createNewRun('ironclad', 8726, CONTENT_REGISTRY);
    runUnequip.relics = [{ defId: 'runic_cube', copies: 1, equipped: false }];
    runUnequip = moveToNode(runUnequip, findAdjacentMinionNode(runUnequip), CONTENT_REGISTRY);
    const blUnequip = { uid: 'rc_bl_un', defId: 'ic_bloodletting', upgrades: 0 };
    runUnequip.combat!.hand = [blUnequip];
    runUnequip.combat!.drawPile = Array.from({ length: 5 }, (_, idx) => ({
      uid: `rc_un_${idx}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    runUnequip = playCardAction(runUnequip, blUnequip.uid, undefined, CONTENT_REGISTRY);
    expect(runUnequip.combat!.hand.length).toBe(0);
    expect(runUnequip.combat!.drawPile.length).toBe(5);

    // 7. Ironclad class restriction: excluded from non-Ironclad shops
    let runSilent = createNewRun('silent', 8727, CONTENT_REGISTRY);
    const shopNode = Object.values(runSilent.map.nodes).find((n) => n.type === 'shop')!;
    runSilent.playerX = shopNode.x;
    runSilent.playerY = shopNode.y;
    runSilent = interactWithNodeAction(runSilent, shopNode.id, CONTENT_REGISTRY);
    expect(
      runSilent.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'runic_cube'),
    ).toBe(false);
  });
});

describe('Mark of Pain Relic (Ironclad Boss StS 1+2)', () => {
  it('has correct def properties, lockedEquip, nonScalable, valuesByLevel, and descriptionTemplate', () => {
    const def = CONTENT_REGISTRY.relics['mark_of_pain'];
    expect(def).toBeDefined();
    expect(def.id).toBe('mark_of_pain');
    expect(def.name).toBe('Brand of Torment');
    expect(def.rarity).toBe('boss');
    expect(def.classId).toBe('ironclad');
    expect(def.lockedEquip).toBe(true);
    expect(def.nonScalable).toBe(true);
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('turn_start_energy');
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(formatRelicDescription(def, 1)).toBe(
      'Gain +1 Energy at the start of EVERY turn. At the start of combat, shuffle 2 Wounds into your draw pile.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Gain +1 Energy at the start of EVERY turn. At the start of combat, shuffle 2 Wounds into your draw pile.',
    );
  });

  it('auto-salvages duplicate pickups for +75 Souls instead of merging (nonScalable: true)', () => {
    const def = CONTENT_REGISTRY.relics['mark_of_pain'];
    let run = createNewRun('ironclad', 9100, CONTENT_REGISTRY);
    const first = addRelicToState(run, 'mark_of_pain', def);
    expect(first.merged).toBe(false);
    expect(first.newLevel).toBe(1);
    expect(first.autoEquipped).toBe(true);
    expect(first.dismantledForSouls).toBeUndefined();

    const soulsBeforeDup = run.souls;
    const dup = addRelicToState(run, 'mark_of_pain', def);
    expect(dup.merged).toBe(false);
    expect(dup.oldLevel).toBe(1);
    expect(dup.newLevel).toBe(1);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBeforeDup + 75);
    expect(run.relics.find((r) => r.defId === 'mark_of_pain')?.copies).toBe(1);

    run.reward = {
      sourceNodeId: 'boss_1',
      soulsGained: 50,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'mark_of_pain',
      relicClaimed: false,
      relicPouchGained: false,
      isBoss: true,
    };
    const soulsBeforeClaim = run.souls;
    run = claimRelicReward(run, CONTENT_REGISTRY);
    expect(run.souls).toBe(soulsBeforeClaim + 75);
    expect(run.reward?.relicMergeInfo?.dismantledForSouls).toBe(75);
    expect(run.reward?.relicMergeInfo?.merged).toBe(false);
  });

  it('prevents unequip and dismantle and auto-equips even when maxRelicEquip slots are full (lockedEquip: true)', () => {
    const def = CONTENT_REGISTRY.relics['mark_of_pain'];
    let run = createNewRun('ironclad', 9101, CONTENT_REGISTRY);
    run.maxRelicEquip = 2;
    run.relics = [
      { defId: 'burning_blood', copies: 1, equipped: true },
      { defId: 'vajra', copies: 1, equipped: true },
    ];
    const added = addRelicToState(run, 'mark_of_pain', def);
    expect(added.autoEquipped).toBe(true);
    expect(run.relics.find((r) => r.defId === 'mark_of_pain')?.equipped).toBe(true);

    // Unequip is blocked (with and without passing registry)
    const afterToggle = toggleEquipRelicAction(run, 'mark_of_pain');
    expect(afterToggle.relics.find((r) => r.defId === 'mark_of_pain')?.equipped).toBe(true);
    expect(afterToggle.toast).toContain('cannot be unequipped');

    const afterToggleReg = toggleEquipRelicAction(run, 'mark_of_pain', CONTENT_REGISTRY);
    expect(afterToggleReg.relics.find((r) => r.defId === 'mark_of_pain')?.equipped).toBe(true);

    // Dismantle is blocked even if equipped were false
    const soulsBefore = afterToggle.souls;
    const afterDismantle = dismantleRelicAction(afterToggle, 'mark_of_pain', CONTENT_REGISTRY);
    expect(afterDismantle.relics.some((r) => r.defId === 'mark_of_pain')).toBe(true);
    expect(afterDismantle.souls).toBe(soulsBefore);

    afterDismantle.relics.find((r) => r.defId === 'mark_of_pain')!.equipped = false;
    const afterForcedDismantle = dismantleRelicAction(afterDismantle, 'mark_of_pain');
    expect(afterForcedDismantle.relics.some((r) => r.defId === 'mark_of_pain')).toBe(true);
    expect(afterForcedDismantle.souls).toBe(soulsBefore);
  });

  it('grants +1 Energy on Turn 1 and every subsequent turn and shuffles 2 temporary Wounds into draw pile at combat start', () => {
    let run = createNewRun('ironclad', 9102, CONTENT_REGISTRY);
    run.attributes.insight = 0;
    run.relics = [{ defId: 'mark_of_pain', copies: 1, equipped: true }];
    const deckLenBefore = run.deck.length;

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(run.combat!.turn).toBe(1);
    expect(run.combat!.energy).toBe(run.combat!.maxEnergy + 1);

    const allCombatCards = [
      ...run.combat!.drawPile,
      ...run.combat!.hand,
      ...run.combat!.discardPile,
      ...run.combat!.exhaustPile,
    ];
    const wounds = allCombatCards.filter((c) => c.defId === 'wound');
    expect(wounds.length).toBe(2);
    expect(allCombatCards.length).toBe(deckLenBefore + 2);
    // Permanent deck is untouched
    expect(run.deck.length).toBe(deckLenBefore);
    expect(run.deck.some((c) => c.defId === 'wound')).toBe(false);
    expect(
      run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'mark_of_pain'),
    ).toBe(true);

    // Spend energy & advance to Turn 2 -> still gains +1 Energy
    run.combat!.energy = 0;
    for (const e of run.combat!.enemies) {
      e.hp = 80;
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.energy).toBe(run.combat!.maxEnergy + 1);

    // Win combat -> Wounds do not persist to next combat and next combat adds fresh 2 Wounds
    for (const e of run.combat!.enemies) e.hp = 0;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.screen).toBe('reward');
    run = finishReward(run);
    expect(run.deck.length).toBe(deckLenBefore);

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const nextCombatCards = [
      ...run.combat!.drawPile,
      ...run.combat!.hand,
      ...run.combat!.discardPile,
    ];
    expect(nextCombatCards.filter((c) => c.defId === 'wound').length).toBe(2);
  });

  it('preserves Innate cards in Turn 1 hand, skips when unequipped, stacks with Philosopher Stone, and is Ironclad boss-only', () => {
    // 1. Preserves Innate card in Turn 1 hand when shuffling 2 Wounds
    let runInnate = createNewRun('ironclad', 9103, CONTENT_REGISTRY);
    runInnate.attributes.insight = 0;
    runInnate.relics = [{ defId: 'mark_of_pain', copies: 1, equipped: true }];
    runInnate.deck.push({ uid: 'innate_test_1', defId: 'dramatic_entrance', upgrades: 0 });
    runInnate = moveToNode(runInnate, findAdjacentMinionNode(runInnate), CONTENT_REGISTRY);
    expect(runInnate.combat!.hand.some((c) => c.defId === 'dramatic_entrance')).toBe(true);

    // 2. Unequipped Mark of Pain grants no Energy and adds no Wounds
    let runUnequipped = createNewRun('ironclad', 9104, CONTENT_REGISTRY);
    runUnequipped.relics = [{ defId: 'mark_of_pain', copies: 1, equipped: false }];
    const baseDeckLen = runUnequipped.deck.length;
    runUnequipped = moveToNode(runUnequipped, findAdjacentMinionNode(runUnequipped), CONTENT_REGISTRY);
    expect(runUnequipped.combat!.energy).toBe(runUnequipped.combat!.maxEnergy);
    expect(
      [...runUnequipped.combat!.drawPile, ...runUnequipped.combat!.hand].length,
    ).toBe(baseDeckLen);
    expect(
      runUnequipped.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'mark_of_pain',
      ),
    ).toBe(false);

    // 3. Stacks with Philosopher's Stone (+2 Energy on Turn 1 and Turn 2)
    let runStacked = createNewRun('ironclad', 9105, CONTENT_REGISTRY);
    runStacked.relics = [
      { defId: 'philosophers_stone', copies: 1, equipped: true },
      { defId: 'mark_of_pain', copies: 1, equipped: true },
    ];
    runStacked = moveToNode(runStacked, findAdjacentMinionNode(runStacked), CONTENT_REGISTRY);
    expect(runStacked.combat!.energy).toBe(runStacked.combat!.maxEnergy + 2);
    runStacked.combat!.energy = 0;
    for (const e of runStacked.combat!.enemies) {
      e.hp = 80;
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }
    runStacked = endTurnAction(runStacked, CONTENT_REGISTRY);
    expect(runStacked.combat!.energy).toBe(runStacked.combat!.maxEnergy + 2);

    // 4. Excluded from non-Ironclad drops/shops and Ironclad shops
    let runSilent = createNewRun('silent', 9106, CONTENT_REGISTRY);
    const shopSilent = Object.values(runSilent.map.nodes).find((n) => n.type === 'shop')!;
    runSilent.playerX = shopSilent.x;
    runSilent.playerY = shopSilent.y;
    runSilent = interactWithNodeAction(runSilent, shopSilent.id, CONTENT_REGISTRY);
    expect(
      runSilent.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'mark_of_pain'),
    ).toBe(false);

    let runIronShop = createNewRun('ironclad', 9107, CONTENT_REGISTRY);
    const shopIron = Object.values(runIronShop.map.nodes).find((n) => n.type === 'shop')!;
    runIronShop.playerX = shopIron.x;
    runIronShop.playerY = shopIron.y;
    runIronShop = interactWithNodeAction(runIronShop, shopIron.id, CONTENT_REGISTRY);
    expect(
      runIronShop.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'mark_of_pain'),
    ).toBe(false);
  });
});

describe('Brimstone Relic (Ironclad Rare Shop Relic)', () => {
  it('has correct def properties, pool, scaling values, and formatRelicDescription', () => {
    const def = CONTENT_REGISTRY.relics['brimstone'];
    expect(def).toBeDefined();
    expect(def.id).toBe('brimstone');
    expect(def.name).toBe('Brimstone');
    expect(def.rarity).toBe('rare');
    expect(def.pool).toBe('shop');
    expect(def.classId).toBe('ironclad');
    expect(def.nonScalable).toBeFalsy();
    expect(def.lockedEquip).toBeFalsy();
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('turn_start_strength_and_enemy_str');
    expect(def.valuesByLevel).toEqual([2, 3, 4, 5, 6]);
    expect(def.descriptionTemplate).toBe(
      'At the start of your turn, gain {val} Strength and ALL living enemies gain 1 Strength.',
    );
    expect(formatRelicDescription(def, 1)).toBe(
      'At the start of your turn, gain 2 Strength and ALL living enemies gain 1 Strength.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'At the start of your turn, gain 6 Strength and ALL living enemies gain 1 Strength.',
    );
  });

  it('grants player {val} Strength and ALL living enemies +1 Strength on Turn 1 and each subsequent turn', () => {
    let run = createNewRun('ironclad', 9201, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run.attributes.insight = 0;
    run.attributes.endurance = 0;
    run.relics = [{ defId: 'brimstone', copies: 1, equipped: true }];

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(run.combat!.turn).toBe(1);

    // Turn 1: +2 Strength to player, +1 Strength to every living enemy
    expect(run.combat!.playerStatuses.strength).toBe(2);
    for (const enemy of run.combat!.enemies) {
      const baseStr = CONTENT_REGISTRY.enemies[enemy.defId]?.startStatuses?.strength ?? 0;
      expect(enemy.statuses.strength).toBe(baseStr + 1);
    }
    expect(
      run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'brimstone'),
    ).toBe(true);

    // Verify player Strike damage benefits from +2 Strength on Turn 1 (6 + 2 = 8)
    const e0 = run.combat!.enemies[0];
    e0.hp = 120;
    e0.maxHp = 120;
    e0.block = 0;
    e0.statuses = { strength: 1 };
    e0.currentIntent = { type: 'attack', damage: 5, label: 'Attack 5' };
    run.combat!.enemies = [e0];
    run.combat!.hand = [{ uid: 'brim_strike_1', defId: 'ic_strike', upgrades: 0 }];
    run.combat!.energy = 3;
    run = playCardAction(run, 'brim_strike_1', e0.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(120 - 8);

    // Enemy attacks with base 5 + 1 Strength = 6 damage, then Turn 2 begins -> +4 player Str, +2 enemy Str
    run.combat!.block = 0;
    const hpBeforeEnd = run.hp;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.hp).toBe(hpBeforeEnd - 6);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.playerStatuses.strength).toBe(4);
    expect(run.combat!.enemies[0].statuses.strength).toBe(2);

    // Turn 3 -> +6 player Str, +3 enemy Str
    run.combat!.enemies[0].currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(3);
    expect(run.combat!.playerStatuses.strength).toBe(6);
    expect(run.combat!.enemies[0].statuses.strength).toBe(3);
  });

  it('scales Lv.1->Lv.5 [2, 3, 4, 5, 6] player Strength per turn while enemies always gain 1 Strength', () => {
    const def = CONTENT_REGISTRY.relics['brimstone'];
    const cases: Array<[number, number, number]> = [
      [1, 1, 2],
      [2, 2, 3],
      [4, 3, 4],
      [7, 4, 5],
      [11, 5, 6],
    ];
    for (const [copies, expectedLevel, expectedStr] of cases) {
      expect(getRelicLevel(copies)).toBe(expectedLevel);
      expect(getRelicValue(def, copies)).toBe(expectedStr);

      let r = createNewRun('ironclad', 9210 + copies, CONTENT_REGISTRY);
      r.attributes.might = 0;
      r.relics = [{ defId: 'brimstone', copies, equipped: true }];
      r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
      expect(r.combat!.playerStatuses.strength).toBe(expectedStr);
      for (const enemy of r.combat!.enemies) {
        const baseStr = CONTENT_REGISTRY.enemies[enemy.defId]?.startStatuses?.strength ?? 0;
        expect(enemy.statuses.strength).toBe(baseStr + 1);
      }

      // Turn 2 adds another expectedStr to player and +1 to enemy
      r.combat!.enemies[0].hp = 100;
      r.combat!.enemies[0].currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
      r.combat!.enemies = [r.combat!.enemies[0]];
      const enemyStrAfterT1 = r.combat!.enemies[0].statuses.strength ?? 0;
      r = endTurnAction(r, CONTENT_REGISTRY);
      expect(r.combat!.playerStatuses.strength).toBe(expectedStr * 2);
      expect(r.combat!.enemies[0].statuses.strength).toBe(enemyStrAfterT1 + 1);
    }

    // Duplicate merge increments copies and upgrades level
    const mergeRun = createNewRun('ironclad', 9225, CONTENT_REGISTRY);
    const res1 = addRelicToState(mergeRun, 'brimstone', def);
    expect(res1.merged).toBe(false);
    expect(res1.newLevel).toBe(1);
    const res2 = addRelicToState(mergeRun, 'brimstone', def);
    expect(res2.merged).toBe(true);
    expect(res2.oldLevel).toBe(1);
    expect(res2.newLevel).toBe(2);
    expect(res2.dismantledForSouls).toBeUndefined();
    expect(mergeRun.relics.find((r) => r.defId === 'brimstone')?.copies).toBe(2);
  });

  it('skips dead enemies in multi-enemy combat, skips when unequipped, and stacks with Philosopher Stone & Artifact', () => {
    // 1. Multi-enemy: dead enemy (hp <= 0) does NOT gain Strength on Turn 2; living enemies all do
    let runMulti = createNewRun('ironclad', 9230, CONTENT_REGISTRY);
    runMulti.attributes.might = 0;
    runMulti.relics = [{ defId: 'brimstone', copies: 1, equipped: true }];
    runMulti = moveToNode(runMulti, findAdjacentMinionNode(runMulti), CONTENT_REGISTRY);
    const tpl = runMulti.combat!.enemies[0];
    runMulti.combat!.enemies = [
      { ...tpl, uid: 'br_alive_1', hp: 80, maxHp: 80, block: 0, statuses: { strength: 1, artifact: 1 }, currentIntent: { type: 'defend', block: 3, label: 'Defend 3' } },
      { ...tpl, uid: 'br_dead_2', hp: 0, maxHp: 80, block: 0, statuses: { strength: 1 }, currentIntent: { type: 'defend', block: 3, label: 'Defend 3' } },
      { ...tpl, uid: 'br_alive_3', hp: 80, maxHp: 80, block: 0, statuses: { strength: -2 }, currentIntent: { type: 'defend', block: 3, label: 'Defend 3' } },
    ];
    runMulti = endTurnAction(runMulti, CONTENT_REGISTRY);
    expect(runMulti.combat!.turn).toBe(2);
    expect(runMulti.combat!.playerStatuses.strength).toBe(4);
    // Living enemy with Artifact still gains +1 Strength without consuming Artifact
    expect(runMulti.combat!.enemies[0].statuses.strength).toBe(2);
    expect(runMulti.combat!.enemies[0].statuses.artifact).toBe(1);
    // Dead enemy stays at 1 Strength
    expect(runMulti.combat!.enemies[1].statuses.strength).toBe(1);
    // Negative Strength increments cleanly (-2 -> -1)
    expect(runMulti.combat!.enemies[2].statuses.strength).toBe(-1);

    // 2. Unequipped Brimstone does NOT trigger on Turn 1 or Turn 2
    let runUnequipped = createNewRun('ironclad', 9231, CONTENT_REGISTRY);
    runUnequipped.attributes.might = 0;
    runUnequipped.relics = [{ defId: 'brimstone', copies: 1, equipped: false }];
    runUnequipped = moveToNode(runUnequipped, findAdjacentMinionNode(runUnequipped), CONTENT_REGISTRY);
    expect(runUnequipped.combat!.turn).toBe(1);
    expect(runUnequipped.combat!.playerStatuses.strength).toBeUndefined();
    for (const enemy of runUnequipped.combat!.enemies) {
      const baseStr = CONTENT_REGISTRY.enemies[enemy.defId]?.startStatuses?.strength ?? 0;
      expect(enemy.statuses.strength ?? 0).toBe(baseStr);
    }
    expect(
      runUnequipped.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'brimstone',
      ),
    ).toBe(false);

    runUnequipped.combat!.enemies = [runUnequipped.combat!.enemies[0]];
    runUnequipped.combat!.enemies[0].hp = 80;
    runUnequipped.combat!.enemies[0].currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    const baseStrT2 =
      CONTENT_REGISTRY.enemies[runUnequipped.combat!.enemies[0].defId]?.startStatuses?.strength ?? 0;
    runUnequipped = endTurnAction(runUnequipped, CONTENT_REGISTRY);
    expect(runUnequipped.combat!.turn).toBe(2);
    expect(runUnequipped.combat!.playerStatuses.strength).toBeUndefined();
    expect(runUnequipped.combat!.enemies[0].statuses.strength ?? 0).toBe(baseStrT2);
    expect(
      runUnequipped.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'brimstone',
      ),
    ).toBe(false);

    // 3. Stacks with Philosopher's Stone (+1 enemy Str at combat start, +1 enemy Str on Turn 1) and Vajra (+1 player Str)
    let runCombo = createNewRun('ironclad', 9232, CONTENT_REGISTRY);
    runCombo.attributes.might = 0;
    runCombo.relics = [
      { defId: 'philosophers_stone', copies: 1, equipped: true },
      { defId: 'vajra', copies: 1, equipped: true },
      { defId: 'brimstone', copies: 1, equipped: true },
    ];
    runCombo = moveToNode(runCombo, findAdjacentMinionNode(runCombo), CONTENT_REGISTRY);
    expect(runCombo.combat!.playerStatuses.strength).toBe(3); // 1 Vajra + 2 Brimstone
    for (const enemy of runCombo.combat!.enemies) {
      const baseStr = CONTENT_REGISTRY.enemies[enemy.defId]?.startStatuses?.strength ?? 0;
      expect(enemy.statuses.strength).toBe(baseStr + 2); // 1 Philosopher's Stone + 1 Brimstone
    }
  });

  it('is Ironclad shop-only (excluded from non-Ironclad shops, combat drops, chests, and random event pool)', () => {
    // 1. Excluded from Silent shop
    let runSilent = createNewRun('silent', 9240, CONTENT_REGISTRY);
    const shopSilent = Object.values(runSilent.map.nodes).find((n) => n.type === 'shop')!;
    runSilent.playerX = shopSilent.x;
    runSilent.playerY = shopSilent.y;
    runSilent = interactWithNodeAction(runSilent, shopSilent.id, CONTENT_REGISTRY);
    expect(
      runSilent.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'brimstone'),
    ).toBe(false);

    // 2. Excluded from combat relic rewards across multiple seeds
    for (let s = 0; s < 15; s++) {
      let runCombat = createNewRun('ironclad', 9250 + s, CONTENT_REGISTRY);
      runCombat = moveToNode(runCombat, findAdjacentMinionNode(runCombat), CONTENT_REGISTRY);
      for (const e of runCombat.combat!.enemies) e.hp = 0;
      runCombat = endTurnAction(runCombat, CONTENT_REGISTRY);
      expect(runCombat.reward?.relicDropId).not.toBe('brimstone');
    }

    // 3. Excluded from Treasure chest drops
    for (let s = 0; s < 15; s++) {
      let runTreasure = createNewRun('ironclad', 9270 + s, CONTENT_REGISTRY);
      const treasureNode = Object.values(runTreasure.map.nodes).find((n) => n.type === 'treasure');
      if (!treasureNode) continue;
      runTreasure.playerX = treasureNode.x;
      runTreasure.playerY = treasureNode.y;
      runTreasure = interactWithNodeAction(runTreasure, treasureNode.id, CONTENT_REGISTRY);
      expect(runTreasure.reward?.relicDropId).not.toBe('brimstone');
    }

    // 4. Excluded from random event gain_relic_curse pool across multiple seeds
    for (let s = 0; s < 25; s++) {
      let runEv = createNewRun('ironclad', 9285 + s, CONTENT_REGISTRY);
      const evNode = Object.values(runEv.map.nodes).find((n) => n.type === 'event')!;
      runEv.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      runEv.screen = 'event';
      runEv = chooseEventOption(runEv, 'take_relic', CONTENT_REGISTRY);
      expect(runEv.event?.resolved).toBe(true);
      expect(runEv.event?.outcomeDetails?.gainedRelicId).not.toBe('brimstone');
      expect(runEv.relics.some((r) => r.defId === 'brimstone')).toBe(false);
    }

    // 5. Eligible for Ironclad shop (check across seeds until Brimstone appears at rare price 210)
    let foundInIroncladShop = false;
    for (let s = 0; s < 200; s++) {
      let runIronShop = createNewRun('ironclad', 9300 + s, CONTENT_REGISTRY);
      const shopIron = Object.values(runIronShop.map.nodes).find((n) => n.type === 'shop')!;
      runIronShop.playerX = shopIron.x;
      runIronShop.playerY = shopIron.y;
      runIronShop = interactWithNodeAction(runIronShop, shopIron.id, CONTENT_REGISTRY);
      const item = runIronShop.shop!.items.find(
        (it) => it.kind === 'relic' && it.defId === 'brimstone',
      );
      if (item) {
        foundInIroncladShop = true;
        expect(item.price).toBe(210);
        break;
      }
    }
    expect(foundInIroncladShop).toBe(true);
  });

  it('interacts accurately with Block, Buffer, and multi-hit player and enemy Attacks', () => {
    // 1. Full Block and Partial Block absorb Brimstone-boosted enemy attacks; Buffer prevents HP loss
    let runDef = createNewRun('ironclad', 9390, CONTENT_REGISTRY);
    runDef.attributes.might = 0;
    runDef.attributes.endurance = 0;
    runDef.attributes.ward = 0;
    runDef.maxHp = 80;
    runDef.hp = 80;
    runDef.relics = [{ defId: 'brimstone', copies: 1, equipped: true }];
    runDef = moveToNode(runDef, findAdjacentMinionNode(runDef), CONTENT_REGISTRY);
    const enemyDef = runDef.combat!.enemies[0];
    enemyDef.hp = 100;
    enemyDef.maxHp = 100;
    enemyDef.statuses = { strength: 1 };
    enemyDef.currentIntent = { type: 'attack', damage: 5, label: 'Attack 5' };
    runDef.combat!.enemies = [enemyDef];

    // Turn 1: 5 + 1 = 6 incoming damage vs 6 Block -> 0 HP lost
    runDef.combat!.block = 6;
    runDef = endTurnAction(runDef, CONTENT_REGISTRY);
    expect(runDef.hp).toBe(80);
    expect(runDef.combat!.turn).toBe(2);
    expect(runDef.combat!.enemies[0].statuses.strength).toBe(2);

    // Turn 2: 5 + 2 = 7 incoming damage vs 4 partial Block -> 3 HP lost
    runDef.combat!.enemies[0].currentIntent = { type: 'attack', damage: 5, label: 'Attack 5' };
    runDef.combat!.block = 4;
    runDef = endTurnAction(runDef, CONTENT_REGISTRY);
    expect(runDef.hp).toBe(77);
    expect(runDef.combat!.turn).toBe(3);
    expect(runDef.combat!.enemies[0].statuses.strength).toBe(3);

    // Turn 3: 5 + 3 = 8 incoming damage with 0 Block and 1 Buffer -> 0 HP lost, Buffer consumed
    runDef.combat!.enemies[0].currentIntent = { type: 'attack', damage: 5, label: 'Attack 5' };
    runDef.combat!.block = 0;
    runDef.combat!.playerStatuses.buffer = 1;
    runDef = endTurnAction(runDef, CONTENT_REGISTRY);
    expect(runDef.hp).toBe(77);
    expect(runDef.combat!.playerStatuses.buffer).toBeUndefined();

    // 2. Multi-hit player Attacks (Twin Strike & Heavy Blade) and multi-hit enemy Attacks (hits > 1)
    let runMultiAtk = createNewRun('ironclad', 9391, CONTENT_REGISTRY);
    runMultiAtk.attributes.might = 0;
    runMultiAtk.attributes.endurance = 0;
    runMultiAtk.maxHp = 80;
    runMultiAtk.hp = 80;
    runMultiAtk.relics = [{ defId: 'brimstone', copies: 1, equipped: true }];
    runMultiAtk = moveToNode(runMultiAtk, findAdjacentMinionNode(runMultiAtk), CONTENT_REGISTRY);
    const eMulti = runMultiAtk.combat!.enemies[0];
    eMulti.hp = 200;
    eMulti.maxHp = 200;
    eMulti.block = 0;
    eMulti.statuses = { strength: 1 };
    eMulti.currentIntent = { type: 'attack', damage: 4, hits: 2, label: 'Attack 4x2' };
    runMultiAtk.combat!.enemies = [eMulti];

    // Turn 1 (+2 player Str): Twin Strike (5+2)*2 = 14; Heavy Blade 14+(2*3) = 20
    runMultiAtk.combat!.hand = [
      { uid: 'br_twin_1', defId: 'ic_twin_strike', upgrades: 0 },
      { uid: 'br_hb_1', defId: 'ic_heavy_blade', upgrades: 0 },
    ];
    runMultiAtk.combat!.energy = 5;
    runMultiAtk = playCardAction(runMultiAtk, 'br_twin_1', eMulti.uid, CONTENT_REGISTRY);
    expect(runMultiAtk.combat!.enemies[0].hp).toBe(200 - 14);
    runMultiAtk = playCardAction(runMultiAtk, 'br_hb_1', eMulti.uid, CONTENT_REGISTRY);
    expect(runMultiAtk.combat!.enemies[0].hp).toBe(200 - 14 - 20);

    // Enemy Turn 1 multi-hit 4x2 with +1 Str -> (4+1)*2 = 10 damage; Turn 2 begins (+4 player Str, +2 enemy Str)
    runMultiAtk.combat!.block = 0;
    runMultiAtk = endTurnAction(runMultiAtk, CONTENT_REGISTRY);
    expect(runMultiAtk.hp).toBe(70);
    expect(runMultiAtk.combat!.turn).toBe(2);
    expect(runMultiAtk.combat!.playerStatuses.strength).toBe(4);
    expect(runMultiAtk.combat!.enemies[0].statuses.strength).toBe(2);

    // Turn 2 (+4 player Str): Twin Strike deals (5+4)*2 = 18; enemy 4x2 with +2 Str deals (4+2)*2 = 12
    const hpEnemyT2 = runMultiAtk.combat!.enemies[0].hp;
    runMultiAtk.combat!.hand = [{ uid: 'br_twin_2', defId: 'ic_twin_strike', upgrades: 0 }];
    runMultiAtk.combat!.energy = 3;
    runMultiAtk = playCardAction(runMultiAtk, 'br_twin_2', eMulti.uid, CONTENT_REGISTRY);
    expect(runMultiAtk.combat!.enemies[0].hp).toBe(hpEnemyT2 - 18);

    runMultiAtk.combat!.enemies[0].currentIntent = { type: 'attack', damage: 4, hits: 2, label: 'Attack 4x2' };
    runMultiAtk.combat!.block = 0;
    runMultiAtk = endTurnAction(runMultiAtk, CONTENT_REGISTRY);
    expect(runMultiAtk.hp).toBe(58);
  });

  it('resets Brimstone Strength cleanly across sequential combats and stops triggering when toggled off', () => {
    let run = createNewRun('ironclad', 9392, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run.attributes.insight = 0;
    run.relics = [{ defId: 'brimstone', copies: 1, equipped: true }];

    // Combat 1: reaches Turn 2 (+4 player Str, +2 enemy Str)
    const node1 = findAdjacentMinionNode(run);
    run = moveToNode(run, node1, CONTENT_REGISTRY);
    run.combat!.enemies = [run.combat!.enemies[0]];
    run.combat!.enemies[0].hp = 100;
    run.combat!.enemies[0].statuses = { strength: 1 };
    run.combat!.enemies[0].currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.playerStatuses.strength).toBe(4);
    expect(run.combat!.enemies[0].statuses.strength).toBe(2);

    // Win Combat 1
    run.combat!.enemies[0].hp = 0;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.screen).toBe('reward');
    run = finishReward(run);
    expect(run.combat).toBeNull();

    // Combat 2: Brimstone Strength resets to fresh Turn 1 values (+2 player, +1 enemy)
    const node2 = Object.values(run.map.nodes).find(
      (n) => n.type === 'minion' && n.id !== node1 && n.active,
    )?.id ?? findAdjacentMinionNode(run);
    run = moveToNode(run, node2, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(1);
    expect(run.combat!.playerStatuses.strength).toBe(2);
    for (const enemy of run.combat!.enemies) {
      const baseStr = CONTENT_REGISTRY.enemies[enemy.defId]?.startStatuses?.strength ?? 0;
      expect(enemy.statuses.strength).toBe(baseStr + 1);
    }

    // Win Combat 2, then toggle Brimstone off between combats via toggleEquipRelicAction
    for (const e of run.combat!.enemies) e.hp = 0;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.screen).toBe('reward');
    run = finishReward(run);
    run = toggleEquipRelicAction(run, 'brimstone', CONTENT_REGISTRY);
    expect(run.relics.find((r) => r.defId === 'brimstone')?.equipped).toBe(false);

    // Combat 3: Brimstone is unequipped -> does not trigger on Turn 1 or Turn 2
    const node3 = Object.values(run.map.nodes).find(
      (n) => n.type === 'minion' && n.id !== node1 && n.id !== node2 && n.active,
    )?.id ?? findAdjacentMinionNode(run);
    run = moveToNode(run, node3, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(1);
    expect(run.combat!.playerStatuses.strength).toBeUndefined();
    for (const enemy of run.combat!.enemies) {
      const baseStr = CONTENT_REGISTRY.enemies[enemy.defId]?.startStatuses?.strength ?? 0;
      expect(enemy.statuses.strength ?? 0).toBe(baseStr);
    }
    expect(
      run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'brimstone'),
    ).toBe(false);
  });

  it('updates previewCardDamage, computeLiveCardMetrics, and previewEnemyIntentDamage on Turn 1 and Turn 2', () => {
    let run = createNewRun('ironclad', 9393, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run.attributes.insight = 0;
    run.relics = [{ defId: 'brimstone', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);

    const strikeCard = { uid: 'br_prev_strike', defId: 'ic_strike', upgrades: 0 };
    const strikeDef = CONTENT_REGISTRY.cards['ic_strike'];
    const enemy = run.combat!.enemies[0];
    enemy.statuses = { strength: 1 };
    enemy.currentIntent = { type: 'attack', damage: 5, hits: 2, label: 'Attack 5x2' };
    run.combat!.enemies = [enemy];

    // Turn 1 (+2 player Str, +1 enemy Str)
    enemy.hp = 8;
    expect(previewCardDamage(run, run.combat!, 6, enemy)).toBe(8);
    const mT1Lethal = computeLiveCardMetrics(run, run.combat!, strikeCard, strikeDef, enemy);
    expect(mT1Lethal.liveDamage).toBe(8);
    expect(mT1Lethal.description).toContain('8');
    expect(mT1Lethal.isLethal).toBe(true);

    enemy.hp = 9;
    const mT1NonLethal = computeLiveCardMetrics(run, run.combat!, strikeCard, strikeDef, enemy);
    expect(mT1NonLethal.liveDamage).toBe(8);
    expect(mT1NonLethal.isLethal).toBe(false);

    expect(previewEnemyIntentDamage(run.combat!, enemy)).toEqual({
      base: 5,
      effective: 6,
      hits: 2,
    });

    // Advance to Turn 2 (+4 player Str, +2 enemy Str)
    enemy.hp = 100;
    enemy.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);

    const enemyT2 = run.combat!.enemies[0];
    enemyT2.block = 0;
    enemyT2.currentIntent = { type: 'attack', damage: 5, hits: 2, label: 'Attack 5x2' };
    enemyT2.hp = 10;
    expect(previewCardDamage(run, run.combat!, 6, enemyT2)).toBe(10);
    const mT2Lethal = computeLiveCardMetrics(run, run.combat!, strikeCard, strikeDef, enemyT2);
    expect(mT2Lethal.liveDamage).toBe(10);
    expect(mT2Lethal.description).toContain('10');
    expect(mT2Lethal.isLethal).toBe(true);

    enemyT2.hp = 11;
    const mT2NonLethal = computeLiveCardMetrics(run, run.combat!, strikeCard, strikeDef, enemyT2);
    expect(mT2NonLethal.liveDamage).toBe(10);
    expect(mT2NonLethal.isLethal).toBe(false);

    expect(previewEnemyIntentDamage(run.combat!, enemyT2)).toEqual({
      base: 5,
      effective: 7,
      hits: 2,
    });
  });
});

describe('Medkit Relic (Uncommon Shop · StS 1+2)', () => {
  it('has correct def properties, pool, nonScalable flag, and valuesByLevel', () => {
    const def = CONTENT_REGISTRY.relics['medkit'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Medkit');
    expect(def.rarity).toBe('uncommon');
    expect(def.pool).toBe('shop');
    expect(def.classId).toBeUndefined();
    expect(def.nonScalable).toBe(true);
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('play_status_exhaust');
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(formatRelicDescription(def, 1)).toBe(formatRelicDescription(def, 11));
  });

  it('auto-salvages duplicate pickups for +75 Souls instead of merging levels (nonScalable: true)', () => {
    const def = CONTENT_REGISTRY.relics['medkit'];
    const run = createNewRun('ironclad', 9501, CONTENT_REGISTRY);

    const first = addRelicToState(run, 'medkit', def);
    expect(first.merged).toBe(false);
    expect(first.newLevel).toBe(1);
    expect(first.dismantledForSouls).toBeUndefined();

    const soulsBefore = run.souls;
    const dup = addRelicToState(run, 'medkit', def);
    expect(dup.merged).toBe(false);
    expect(dup.oldLevel).toBe(1);
    expect(dup.newLevel).toBe(1);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBefore + 75);
    expect(run.relics.find((r) => r.defId === 'medkit')?.copies).toBe(1);
  });

  it('allows playing unplayable Status cards (Wound, Dazed, Burn, Void) for 0 Energy and Exhausts them, triggering Exhaust synergies', () => {
    let run = createNewRun('ironclad', 9502, CONTENT_REGISTRY);
    run.attributes.endurance = 0;
    run.attributes.ward = 0;
    run.relics = [
      { defId: 'medkit', copies: 1, equipped: true },
      { defId: 'charons_ashes', copies: 1, equipped: true },
    ];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;

    // Set up Exhaust synergies: Feel No Pain (+3 Block), Dark Embrace (draw 1), Charon's Ashes (3 dmg ALL)
    cb.energy = 0;
    cb.block = 0;
    cb.playerStatuses.feel_no_pain = 3;
    cb.playerStatuses.dark_embrace = 1;
    cb.drawPile = [
      { uid: 'draw_1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'draw_2', defId: 'ic_defend', upgrades: 0 },
      { uid: 'draw_3', defId: 'ic_strike', upgrades: 0 },
      { uid: 'draw_4', defId: 'ic_defend', upgrades: 0 },
    ];
    cb.discardPile = [];
    cb.exhaustPile = [];
    cb.exhaustedCountThisCombat = 0;

    const wound = { uid: 'st_wound', defId: 'wound', upgrades: 0 };
    const dazed = { uid: 'st_dazed', defId: 'dazed', upgrades: 0 };
    const burn = { uid: 'st_burn', defId: 'burn', upgrades: 0 };
    const voidCard = { uid: 'st_void', defId: 'void_status', upgrades: 0 };
    cb.hand = [wound, dazed, burn, voidCard];

    for (const enemy of cb.enemies) {
      enemy.hp = 50;
      enemy.maxHp = 50;
      enemy.block = 0;
    }
    const enemyHpBefore = cb.enemies[0].hp;

    for (const card of [wound, dazed, burn, voidCard]) {
      expect(isCardPlayableInCombat(run.combat!, card, CONTENT_REGISTRY, run)).toBe(true);
      expect(getEffectiveCardCost(run.combat!, card, CONTENT_REGISTRY.cards[card.defId], run)).toBe(0);
    }

    // Play Wound at 0 Energy
    run = playCardAction(run, wound.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toContain(wound.uid);
    expect(run.combat!.discardPile).toHaveLength(0);
    expect(run.combat!.exhaustedCountThisCombat).toBe(1);
    expect(run.combat!.block).toBe(3); // Feel No Pain +3
    expect(run.combat!.enemies[0].hp).toBe(enemyHpBefore - 3); // Charon's Ashes 3 dmg
    expect(run.combat!.hand.some((c) => c.uid === 'draw_4')).toBe(true); // Dark Embrace drew 1
    expect(
      run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'medkit'),
    ).toBe(true);

    // Play Dazed, Burn, Void at 0 Energy
    run = playCardAction(run, dazed.uid, undefined, CONTENT_REGISTRY);
    run = playCardAction(run, burn.uid, undefined, CONTENT_REGISTRY);
    run = playCardAction(run, voidCard.uid, undefined, CONTENT_REGISTRY);

    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toEqual([
      wound.uid,
      dazed.uid,
      burn.uid,
      voidCard.uid,
    ]);
    expect(run.combat!.exhaustedCountThisCombat).toBe(4);
    expect(run.combat!.block).toBe(12); // 4 * 3 Feel No Pain
    expect(run.combat!.enemies[0].hp).toBe(enemyHpBefore - 12); // 4 * 3 Charon's Ashes
  });

  it('respects equipped state, ignores Curses and already-playable Slimed, and overrides cost deltas to 0', () => {
    let run = createNewRun('ironclad', 9503, CONTENT_REGISTRY);
    run.relics = [{ defId: 'medkit', copies: 1, equipped: false }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;

    const wound = { uid: 'mk_wound', defId: 'wound', upgrades: 0, combatCostDelta: 2 };
    const slimed = { uid: 'mk_slimed', defId: 'slimed', upgrades: 0 };
    const pain = { uid: 'mk_pain', defId: 'pain', upgrades: 0 };
    const regret = { uid: 'mk_regret', defId: 'regret', upgrades: 0 };
    cb.hand = [wound, slimed, pain, regret];
    cb.energy = 1;

    // 1. Medkit unequipped: Wound is unplayable
    expect(isCardPlayableInCombat(cb, wound, CONTENT_REGISTRY, run)).toBe(false);
    expect(isCardPlayableInCombat(cb, wound, CONTENT_REGISTRY)).toBe(false);
    run = playCardAction(run, wound.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.hand.some((c) => c.uid === wound.uid)).toBe(true);
    expect(run.combat!.exhaustPile).toHaveLength(0);

    // 2. Equip Medkit: Wound (even with combatCostDelta: 2) costs 0 and is playable;
    //    Curses remain unplayable; Slimed still costs 1 Energy
    run.relics[0].equipped = true;
    const cb2 = run.combat!;
    cb2.energy = 0;
    expect(isCardPlayableInCombat(cb2, wound, CONTENT_REGISTRY, run)).toBe(true);
    expect(getEffectiveCardCost(cb2, wound, CONTENT_REGISTRY.cards['wound'], run)).toBe(0);
    expect(isCardPlayableInCombat(cb2, pain, CONTENT_REGISTRY, run)).toBe(false);
    expect(isCardPlayableInCombat(cb2, regret, CONTENT_REGISTRY, run)).toBe(false);
    expect(getEffectiveCardCost(cb2, slimed, CONTENT_REGISTRY.cards['slimed'], run)).toBe(1);
    expect(isCardPlayableInCombat(cb2, slimed, CONTENT_REGISTRY, run)).toBe(false);

    // Attempt to play Pain fails cleanly
    run = playCardAction(run, pain.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.hand.some((c) => c.uid === pain.uid)).toBe(true);

    // Play Slimed with 1 Energy still spends 1 Energy (not 0)
    run.combat!.energy = 1;
    expect(isCardPlayableInCombat(run.combat!, slimed, CONTENT_REGISTRY, run)).toBe(true);
    run = playCardAction(run, slimed.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toContain(slimed.uid);
  });
});

describe('Blue Candle Relic (Uncommon StS 1+2)', () => {
  it('has correct def properties, nonScalable flag, and valuesByLevel', () => {
    const def = CONTENT_REGISTRY.relics['blue_candle'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Wraith Tallow');
    expect(def.rarity).toBe('uncommon');
    expect(def.classId).toBeUndefined();
    expect(def.nonScalable).toBe(true);
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('play_curse_lose_hp_exhaust');
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(formatRelicDescription(def, 1)).toBe(formatRelicDescription(def, 11));
  });

  it('auto-salvages duplicate pickups for +75 Souls instead of merging levels (nonScalable: true)', () => {
    const def = CONTENT_REGISTRY.relics['blue_candle'];
    const run = createNewRun('ironclad', 9601, CONTENT_REGISTRY);

    const first = addRelicToState(run, 'blue_candle', def);
    expect(first.merged).toBe(false);
    expect(first.newLevel).toBe(1);
    expect(first.dismantledForSouls).toBeUndefined();

    const soulsBefore = run.souls;
    const dup = addRelicToState(run, 'blue_candle', def);
    expect(dup.merged).toBe(false);
    expect(dup.oldLevel).toBe(1);
    expect(dup.newLevel).toBe(1);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBefore + 75);
    expect(run.relics.find((r) => r.defId === 'blue_candle')?.copies).toBe(1);
  });

  it('allows playing unplayable Curse cards for 0 Energy, loses 1 HP (source: card), Exhausts them, and triggers Rupture/Inferno/Runic Cube/Self-Forming Clay/Exhaust synergies', () => {
    let run = createNewRun('ironclad', 9602, CONTENT_REGISTRY);
    run.attributes.endurance = 0;
    run.attributes.ward = 0;
    run.hp = 60;
    run.maxHp = 80;
    run.relics = [
      { defId: 'blue_candle', copies: 1, equipped: true },
      { defId: 'runic_cube', copies: 1, equipped: true },
      { defId: 'self_forming_clay', copies: 1, equipped: true },
      { defId: 'charons_ashes', copies: 1, equipped: true },
    ];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;

    cb.energy = 0;
    cb.block = 10; // Block must NOT absorb Blue Candle's direct HP loss
    cb.nextTurnBlock = 0;
    delete cb.playerStatuses.strength;
    cb.playerStatuses.rupture = 2;
    cb.playerStatuses.inferno = 5;
    cb.playerStatuses.feel_no_pain = 3;
    cb.playerStatuses.dark_embrace = 1;
    cb.drawPile = [
      { uid: 'bc_draw_1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'bc_draw_2', defId: 'ic_defend', upgrades: 0 },
      { uid: 'bc_draw_3', defId: 'ic_strike', upgrades: 0 },
      { uid: 'bc_draw_4', defId: 'ic_defend', upgrades: 0 },
    ];
    cb.discardPile = [];
    cb.exhaustPile = [];
    cb.exhaustedCountThisCombat = 0;

    const bane = { uid: 'bc_bane', defId: 'ascenders_bane', upgrades: 0 };
    const regret = { uid: 'bc_regret', defId: 'regret', upgrades: 0 };
    const doubt = { uid: 'bc_doubt', defId: 'doubt', upgrades: 0 };
    const pain = { uid: 'bc_pain', defId: 'pain', upgrades: 0 };
    const hollowing = { uid: 'bc_hollow', defId: 'hollowing_curse', upgrades: 0 };
    cb.hand = [bane, regret, doubt, pain, hollowing];

    for (const enemy of cb.enemies) {
      enemy.hp = 80;
      enemy.maxHp = 80;
      enemy.block = 0;
    }
    const enemyHpBefore = cb.enemies[0].hp;

    for (const curse of [bane, regret, doubt, pain, hollowing]) {
      expect(isCardPlayableInCombat(run.combat!, curse, CONTENT_REGISTRY, run)).toBe(true);
      expect(getEffectiveCardCost(run.combat!, curse, CONTENT_REGISTRY.cards[curse.defId], run)).toBe(0);
    }

    // Play Pain itself first: Pain is spliced from hand so its own passive doesn't double-hit;
    // Blue Candle deals 1 HP loss (source: 'card') and Exhausts it.
    run = playCardAction(run, pain.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(59);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.playerStatuses.strength).toBe(2); // Rupture +2 Str
    expect(run.combat!.nextTurnBlock).toBe(3); // Self-Forming Clay +3 next turn block
    expect(run.combat!.block).toBe(13); // 10 starting block (untouched by HP loss) + 3 Feel No Pain
    expect(run.combat!.enemies[0].hp).toBe(enemyHpBefore - 5 - 3); // Inferno (5) + Charon's Ashes (3)
    // Runic Cube drew 1 (bc_draw_4) and Dark Embrace drew 1 (bc_draw_3)
    expect(run.combat!.hand.some((c) => c.uid === 'bc_draw_4')).toBe(true);
    expect(run.combat!.hand.some((c) => c.uid === 'bc_draw_3')).toBe(true);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toEqual([pain.uid]);
    expect(run.combat!.discardPile).toHaveLength(0);
    expect(run.combat!.exhaustedCountThisCombat).toBe(1);
    expect(
      run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'blue_candle'),
    ).toBe(true);

    // Play the remaining 4 Curses at 0 Energy
    run = playCardAction(run, bane.uid, undefined, CONTENT_REGISTRY);
    run = playCardAction(run, regret.uid, undefined, CONTENT_REGISTRY);
    run = playCardAction(run, doubt.uid, undefined, CONTENT_REGISTRY);
    run = playCardAction(run, hollowing.uid, undefined, CONTENT_REGISTRY);

    expect(run.hp).toBe(55); // 60 - 5 total
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.playerStatuses.strength).toBe(10); // 5 * 2 Rupture
    expect(run.combat!.nextTurnBlock).toBe(15); // 5 * 3 Self-Forming Clay
    expect(run.combat!.exhaustedCountThisCombat).toBe(5);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toEqual([
      pain.uid,
      bane.uid,
      regret.uid,
      doubt.uid,
      hollowing.uid,
    ]);
  });

  it('respects equipped state, ignores Status cards, overrides cost deltas, handles Buffer, and handles lethal 1 HP loss cleanly', () => {
    let run = createNewRun('ironclad', 9603, CONTENT_REGISTRY);
    run.relics = [{ defId: 'blue_candle', copies: 1, equipped: false }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;

    const curse = { uid: 'bc_doubt_2', defId: 'doubt', upgrades: 0, combatCostDelta: 2 };
    const wound = { uid: 'bc_wound', defId: 'wound', upgrades: 0 };
    cb.hand = [curse, wound];
    cb.energy = 1;

    // 1. Unequipped Blue Candle: Curse is unplayable
    expect(isCardPlayableInCombat(cb, curse, CONTENT_REGISTRY, run)).toBe(false);
    expect(isCardPlayableInCombat(cb, curse, CONTENT_REGISTRY)).toBe(false);
    run = playCardAction(run, curse.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.hand.some((c) => c.uid === curse.uid)).toBe(true);
    expect(run.combat!.exhaustPile).toHaveLength(0);

    // 2. Equip Blue Candle: Curse (even with combatCostDelta: 2) costs 0 and is playable;
    //    Status cards (Wound) remain unplayable
    run.relics[0].equipped = true;
    run.combat!.energy = 0;
    expect(isCardPlayableInCombat(run.combat!, curse, CONTENT_REGISTRY, run)).toBe(true);
    expect(
      getEffectiveCardCost(run.combat!, curse, CONTENT_REGISTRY.cards['doubt'], run),
    ).toBe(0);
    expect(isCardPlayableInCombat(run.combat!, wound, CONTENT_REGISTRY, run)).toBe(false);

    // 3. Buffer prevents the 1 HP loss while still exhausting the Curse
    run.hp = 10;
    delete run.combat!.playerStatuses.strength;
    run.combat!.playerStatuses.buffer = 1;
    run.combat!.playerStatuses.rupture = 2;
    run = playCardAction(run, curse.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(10);
    expect(run.combat!.playerStatuses.buffer).toBeUndefined();
    expect(run.combat!.playerStatuses.strength ?? 0).toBe(0);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toContain(curse.uid);

    // 4. Playing an unplayable Curse at 1 HP causes defeat cleanly and still exhausts the Curse
    const lethalCurse = { uid: 'bc_regret_lethal', defId: 'regret', upgrades: 0 };
    run.hp = 1;
    run.combat!.hand.push(lethalCurse);
    run = playCardAction(run, lethalCurse.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(0);
    expect(run.combat!.result).toBe('defeat');
    expect(run.screen).toBe('death');
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toContain(lethalCurse.uid);
  });

  it('plays unplayable Curses via Havoc (play_top_draw_and_exhaust) when equipped and skips HP loss when unequipped', () => {
    // 1. Equipped Blue Candle + Havoc plays top-draw Curse, loses 1 HP (source: card), emits relic_proc VFX, and triggers Exhaust synergies
    let run = createNewRun('ironclad', 9604, CONTENT_REGISTRY);
    run.attributes.endurance = 0;
    run.attributes.ward = 0;
    run.hp = 50;
    run.maxHp = 80;
    run.relics = [
      { defId: 'blue_candle', copies: 1, equipped: true },
      { defId: 'charons_ashes', copies: 1, equipped: true },
    ];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    cb.energy = 1;
    cb.block = 0;
    delete cb.playerStatuses.strength;
    cb.playerStatuses.rupture = 2;
    cb.playerStatuses.feel_no_pain = 3;
    cb.enemies[0].hp = 60;
    cb.enemies[0].maxHp = 60;
    cb.enemies[0].block = 0;
    const enemyHpBefore = cb.enemies[0].hp;

    const havocEquipped = { uid: 'bc_hav_1', defId: 'ic_havoc', upgrades: 0 };
    const topCurseEq = { uid: 'bc_top_regret', defId: 'regret', upgrades: 0 };
    cb.hand = [havocEquipped];
    cb.drawPile = [topCurseEq];
    cb.discardPile = [];
    cb.exhaustPile = [];

    run = playCardAction(run, havocEquipped.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(49);
    expect(run.combat!.playerStatuses.strength).toBe(2); // Rupture +2 Str from source: 'card'
    expect(run.combat!.block).toBe(3); // Feel No Pain +3 (top Curse exhausted)
    expect(run.combat!.enemies[0].hp).toBe(enemyHpBefore - 3); // Charon's Ashes 3 (top Curse exhausted)
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toEqual([topCurseEq.uid]);
    expect(run.combat!.discardPile.map((c) => c.uid)).toEqual([havocEquipped.uid]);
    expect(
      run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'blue_candle'),
    ).toBe(true);

    // 2. Unequipped Blue Candle + Havoc exhausts the Curse without playing it or losing HP
    let run2 = createNewRun('ironclad', 9605, CONTENT_REGISTRY);
    run2.hp = 50;
    run2.maxHp = 80;
    run2.relics = [{ defId: 'blue_candle', copies: 1, equipped: false }];
    run2 = moveToNode(run2, findAdjacentMinionNode(run2), CONTENT_REGISTRY);
    const cb2 = run2.combat!;
    cb2.energy = 1;
    delete cb2.playerStatuses.strength;
    cb2.playerStatuses.rupture = 2;

    const havocUnequipped = { uid: 'bc_hav_2', defId: 'ic_havoc', upgrades: 0 };
    const topCurseUneq = { uid: 'bc_top_doubt', defId: 'doubt', upgrades: 0 };
    cb2.hand = [havocUnequipped];
    cb2.drawPile = [topCurseUneq];
    cb2.discardPile = [];
    cb2.exhaustPile = [];

    run2 = playCardAction(run2, havocUnequipped.uid, undefined, CONTENT_REGISTRY);
    expect(run2.hp).toBe(50);
    expect(run2.combat!.playerStatuses.strength).toBeUndefined();
    expect(run2.combat!.exhaustPile.map((c) => c.uid)).toEqual([topCurseUneq.uid]);
    expect(run2.combat!.discardPile.map((c) => c.uid)).toEqual([havocUnequipped.uid]);
    expect(
      run2.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'blue_candle'),
    ).toBe(false);
  });

  it('maintains cross-combat persistence and toggleEquipRelicAction lifecycle across sequential combats', () => {
    const findReachableMinion = (s: GameState): string => {
      const start = s.map.nodes[s.currentNodeId];
      const visited = new Set<string>([start.id]);
      const q = [start.id];
      while (q.length > 0) {
        const cur = q.shift()!;
        const node = s.map.nodes[cur];
        if (node && node.type === 'minion' && node.active && !node.lockedByBossId) {
          return cur;
        }
        for (const nxt of node?.connections ?? []) {
          const nextNode = s.map.nodes[nxt];
          if (!visited.has(nxt) && nextNode && !nextNode.lockedByBossId) {
            visited.add(nxt);
            q.push(nxt);
          }
        }
      }
      return findAdjacentMinionNode(s);
    };

    let run = createNewRun('ironclad', 9606, CONTENT_REGISTRY);
    run.hp = 70;
    run.maxHp = 80;
    run.relics = [{ defId: 'blue_candle', copies: 1, equipped: true }];

    // Combat 1 (equipped): Curse is playable for 0 Energy, loses 1 HP, Exhausts
    run = moveToNode(run, findReachableMinion(run), CONTENT_REGISTRY);
    const c1Curse = { uid: 'bc_c1_curse', defId: 'doubt', upgrades: 0 };
    run.combat!.hand = [c1Curse];
    run.combat!.energy = 0;
    expect(isCardPlayableInCombat(run.combat!, c1Curse, CONTENT_REGISTRY, run)).toBe(true);
    run = playCardAction(run, c1Curse.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(69);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toContain(c1Curse.uid);

    // Win Combat 1, then toggle Blue Candle off
    for (const e of run.combat!.enemies) e.hp = 0;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.screen).toBe('reward');
    run = finishReward(run);
    run = toggleEquipRelicAction(run, 'blue_candle', CONTENT_REGISTRY);
    expect(run.relics.find((r) => r.defId === 'blue_candle')?.equipped).toBe(false);

    // Combat 2 (unequipped): Curse is unplayable and playCardAction leaves it in hand
    run = moveToNode(run, findReachableMinion(run), CONTENT_REGISTRY);
    const c2Curse = { uid: 'bc_c2_curse', defId: 'regret', upgrades: 0 };
    run.combat!.hand = [c2Curse];
    run.combat!.energy = 1;
    expect(isCardPlayableInCombat(run.combat!, c2Curse, CONTENT_REGISTRY, run)).toBe(false);
    run = playCardAction(run, c2Curse.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(69);
    expect(run.combat!.hand.map((c) => c.uid)).toContain(c2Curse.uid);
    expect(run.combat!.exhaustPile).toHaveLength(0);

    // Win Combat 2, then toggle Blue Candle back on
    for (const e of run.combat!.enemies) e.hp = 0;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.screen).toBe('reward');
    run = finishReward(run);
    run = toggleEquipRelicAction(run, 'blue_candle', CONTENT_REGISTRY);
    expect(run.relics.find((r) => r.defId === 'blue_candle')?.equipped).toBe(true);

    // Combat 3 (re-equipped): Curse is playable again for 0 Energy, loses 1 HP, Exhausts
    run = moveToNode(run, findReachableMinion(run), CONTENT_REGISTRY);
    const c3Curse = { uid: 'bc_c3_curse', defId: 'pain', upgrades: 0 };
    run.combat!.hand = [c3Curse];
    run.combat!.energy = 0;
    expect(isCardPlayableInCombat(run.combat!, c3Curse, CONTENT_REGISTRY, run)).toBe(true);
    run = playCardAction(run, c3Curse.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(68);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toContain(c3Curse.uid);
  });

  it('ignores player Artifact, scales multi-hit Attacks via Rupture Strength, and updates computeLiveCardMetrics liveCost to 0', () => {
    let run = createNewRun('ironclad', 9607, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run.attributes.insight = 0;
    run.hp = 50;
    run.maxHp = 80;
    run.relics = [{ defId: 'blue_candle', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;

    delete cb.playerStatuses.strength;
    cb.playerStatuses.artifact = 2;
    cb.playerStatuses.rupture = 2;
    cb.energy = 2;
    cb.enemies[0].hp = 100;
    cb.enemies[0].maxHp = 100;
    cb.enemies[0].block = 0;

    const doubt = { uid: 'bc_art_doubt', defId: 'doubt', upgrades: 0, combatCostDelta: 2 };
    const twin = { uid: 'bc_twin', defId: 'ic_twin_strike', upgrades: 0 }; // 5 dmg x 2
    const pummel = { uid: 'bc_pummel', defId: 'ic_pummel', upgrades: 0 }; // 2 dmg x 4
    cb.hand = [doubt, twin, pummel];

    // computeLiveCardMetrics returns liveCost: 0 for unplayable Curses when Blue Candle is equipped
    const metrics = computeLiveCardMetrics(run, cb, doubt, CONTENT_REGISTRY.cards['doubt'], null);
    expect(metrics.liveCost).toBe(0);

    // Playing Doubt loses 1 HP without blocking or consuming player Artifact, and grants +2 Strength via Rupture
    run = playCardAction(run, doubt.uid, undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(49);
    expect(run.combat!.playerStatuses.artifact).toBe(2);
    expect(run.combat!.playerStatuses.strength).toBe(2);

    // Twin Strike (5 x 2 -> 7 x 2 = 14) and Pummel (2 x 4 -> 4 x 4 = 16) each hit scale with Rupture Strength
    const hpBeforeTwin = run.combat!.enemies[0].hp;
    run = playCardAction(run, twin.uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(hpBeforeTwin - run.combat!.enemies[0].hp).toBe(14);

    const hpBeforePummel = run.combat!.enemies[0].hp;
    run = playCardAction(run, pummel.uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(hpBeforePummel - run.combat!.enemies[0].hp).toBe(16);
  });
});

describe('Chemical X Relic (Rare Shop · StS 1+2)', () => {
  it('has correct def properties, pool, scaling values, and formatRelicDescription', () => {
    const def = CONTENT_REGISTRY.relics['chemical_x'];
    expect(def).toBeDefined();
    expect(def.name).toBe("Alchemist's Reagent");
    expect(def.rarity).toBe('rare');
    expect(def.pool).toBe('shop');
    expect(def.classId).toBeUndefined();
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('x_cost_bonus');
    expect(def.valuesByLevel).toEqual([2, 3, 4, 5, 6]);
    expect(formatRelicDescription(def, 1)).toBe(
      'The effects of your Cost-X cards are increased by +2.',
    );
    expect(formatRelicDescription(def, 2)).toBe(
      'The effects of your Cost-X cards are increased by +3.',
    );
    expect(formatRelicDescription(def, 4)).toBe(
      'The effects of your Cost-X cards are increased by +4.',
    );
    expect(formatRelicDescription(def, 7)).toBe(
      'The effects of your Cost-X cards are increased by +5.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'The effects of your Cost-X cards are increased by +6.',
    );
  });

  it('increases Cost-X card effects by +val at both 0 Energy and >0 Energy across Whirlwind, Skewer, Malaise, Tempest, and Reinforced Body', () => {
    let run = createNewRun('ironclad', 9701, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run.attributes.endurance = 0;
    run.attributes.arcana = 0;
    run.relics = [{ defId: 'chemical_x', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    delete cb.playerStatuses.strength;
    delete cb.playerStatuses.dexterity;
    for (const enemy of cb.enemies) {
      enemy.hp = 100;
      enemy.maxHp = 100;
      enemy.block = 0;
      enemy.statuses = {};
    }

    // 1. Whirlwind at 0 Energy -> X = 0 + 2 = 2 hits (10 dmg to ALL enemies)
    const whirl0 = { uid: 'cx_whirl_0', defId: 'ic_whirlwind', upgrades: 0 };
    cb.hand = [whirl0];
    cb.energy = 0;
    run = playCardAction(run, whirl0.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    for (const enemy of run.combat!.enemies) {
      expect(enemy.hp).toBe(90);
    }
    expect(
      run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'chemical_x'),
    ).toBe(true);

    // 2. Whirlwind at 3 Energy -> X = 3 + 2 = 5 hits (25 dmg to ALL enemies)
    const whirl3 = { uid: 'cx_whirl_3', defId: 'ic_whirlwind', upgrades: 0 };
    run.combat!.hand = [whirl3];
    run.combat!.energy = 3;
    run = playCardAction(run, whirl3.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    for (const enemy of run.combat!.enemies) {
      expect(enemy.hp).toBe(65);
    }

    // 3. Skewer at 0 Energy -> X = 0 + 2 = 2 hits (14 dmg)
    const skewer = { uid: 'cx_skewer', defId: 'si_skewer', upgrades: 0 };
    run.combat!.hand = [skewer];
    run.combat!.energy = 0;
    run = playCardAction(run, skewer.uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(51);

    // 4. Malaise at 0 Energy (-2 Str, +2 Weak) and Malaise+ at 1 Energy (-4 Str, +4 Weak)
    const malaise = { uid: 'cx_mal_0', defId: 'si_malaise', upgrades: 0 };
    run.combat!.hand = [malaise];
    run.combat!.energy = 0;
    run = playCardAction(run, malaise.uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].statuses.strength).toBe(-2);
    expect(run.combat!.enemies[0].statuses.weak).toBe(2);

    const malaisePlus = { uid: 'cx_mal_1', defId: 'si_malaise', upgrades: 1 };
    run.combat!.hand = [malaisePlus];
    run.combat!.energy = 1;
    run = playCardAction(run, malaisePlus.uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.enemies[0].statuses.strength).toBe(-6); // -2 + -(1+2+1)
    expect(run.combat!.enemies[0].statuses.weak).toBe(6); // 2 + (1+2+1)

    // 5. Tempest at 0 Energy -> 2 Lightning orbs; Tempest+ at 1 Energy -> 4 Lightning orbs
    run.combat!.orbSlots = 6;
    run.combat!.orbs = [];
    const tempest = { uid: 'cx_temp_0', defId: 'df_tempest', upgrades: 0 };
    run.combat!.hand = [tempest];
    run.combat!.energy = 0;
    run = playCardAction(run, tempest.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.orbs).toHaveLength(2);
    expect(run.combat!.orbs.every((o) => o.type === 'lightning')).toBe(true);

    run.combat!.orbs = [];
    const tempestPlus = { uid: 'cx_temp_1', defId: 'df_tempest', upgrades: 1 };
    run.combat!.hand = [tempestPlus];
    run.combat!.energy = 1;
    run = playCardAction(run, tempestPlus.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.orbs).toHaveLength(4);

    // 6. Reinforced Body at 0 Energy (14 Block) and at 2 Energy (28 Block)
    run.combat!.block = 0;
    const rb0 = { uid: 'cx_rb_0', defId: 'df_reinforced_body', upgrades: 0 };
    run.combat!.hand = [rb0];
    run.combat!.energy = 0;
    run = playCardAction(run, rb0.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(14);

    run.combat!.block = 0;
    const rb2 = { uid: 'cx_rb_2', defId: 'df_reinforced_body', upgrades: 0 };
    run.combat!.hand = [rb2];
    run.combat!.energy = 2;
    run = playCardAction(run, rb2.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.block).toBe(28);
  });

  it('scales Lv.1 -> Lv.5 (+2, +3, +4, +5, +6) via duplicate merges', () => {
    const def = CONTENT_REGISTRY.relics['chemical_x'];
    const cases: Array<[number, number, number]> = [
      [1, 1, 2],
      [2, 2, 3],
      [4, 3, 4],
      [7, 4, 5],
      [11, 5, 6],
    ];

    for (const [copies, expectedLevel, expectedBonus] of cases) {
      let run = createNewRun('ironclad', 9710 + copies, CONTENT_REGISTRY);
      run.attributes.might = 0;
      run.relics = [];
      for (let i = 0; i < copies; i++) {
        addRelicToState(run, 'chemical_x', def);
      }
      const inst = run.relics.find((r) => r.defId === 'chemical_x')!;
      expect(getRelicLevel(inst.copies)).toBe(expectedLevel);
      expect(getRelicValue(def, inst.copies)).toBe(expectedBonus);

      run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
      delete run.combat!.playerStatuses.strength;
      const enemy = run.combat!.enemies[0];
      enemy.hp = 100;
      enemy.maxHp = 100;
      enemy.block = 0;
      enemy.statuses = {};

      const whirl = { uid: `cx_lvl_${copies}`, defId: 'ic_whirlwind', upgrades: 0 };
      run.combat!.hand = [whirl];
      run.combat!.energy = 0;
      run = playCardAction(run, whirl.uid, undefined, CONTENT_REGISTRY);
      expect(100 - run.combat!.enemies[0].hp).toBe(5 * expectedBonus);
    }
  });

  it('updates computeLiveCardMetrics preview for Cost-X cards (lethal, damage, block, unmovable, and X label)', () => {
    let run = createNewRun('ironclad', 9720, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run.attributes.endurance = 0;
    run.relics = [{ defId: 'chemical_x', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    delete cb.playerStatuses.strength;
    delete cb.playerStatuses.dexterity;

    const enemy = cb.enemies[0];
    enemy.hp = 10;
    enemy.maxHp = 10;
    enemy.block = 0;
    enemy.statuses = {};

    const whirl = { uid: 'cx_prev_ww', defId: 'ic_whirlwind', upgrades: 0 };
    const rb = { uid: 'cx_prev_rb', defId: 'df_reinforced_body', upgrades: 0 };
    const malPlus = { uid: 'cx_prev_mal', defId: 'si_malaise', upgrades: 1 };
    const tempest = { uid: 'cx_prev_tmp', defId: 'df_tempest', upgrades: 0 };
    cb.hand = [whirl, rb, malPlus, tempest];

    // At 0 Energy with Chemical X Lv.1 (+2): Whirlwind deals 5*2=10 (lethal on 10 HP enemy!)
    cb.energy = 0;
    const wwM0 = computeLiveCardMetrics(run, cb, whirl, CONTENT_REGISTRY.cards['ic_whirlwind'], enemy);
    expect(wwM0.liveCost).toBeUndefined();
    expect(wwM0.isLethal).toBe(true);
    expect(wwM0.description).toBe('Spend all Energy. Deal 5 damage to ALL enemies X times. (5×2)');

    // Reinforced Body at 0 Energy -> 14 Block; with Unmovable -> 14 + 7 = 21 Block
    const rbM0 = computeLiveCardMetrics(
      run,
      cb,
      rb,
      CONTENT_REGISTRY.cards['df_reinforced_body'],
      null,
    );
    expect(rbM0.liveBlock).toBe(14);
    expect(rbM0.description).toBe('Spend all Energy. Gain 7 Block X times. (14 Block)');

    cb.playerStatuses.unmovable = 1;
    cb.firstCardBlockUsedThisTurn = false;
    const rbMUnm = computeLiveCardMetrics(
      run,
      cb,
      rb,
      CONTENT_REGISTRY.cards['df_reinforced_body'],
      null,
    );
    expect(rbMUnm.liveBlock).toBe(21);
    expect(rbMUnm.description).toBe('Spend all Energy. Gain 7 Block X times. (21 Block)');
    delete cb.playerStatuses.unmovable;

    // Malaise+ & Tempest at 0 Energy annotate (X=2) once
    const malM = computeLiveCardMetrics(run, cb, malPlus, CONTENT_REGISTRY.cards['si_malaise'], enemy);
    expect(malM.description).toBe(
      'Spend all Energy. Enemy loses X+1 Strength and gains X+1 Weak. Exhaust. (X=2)',
    );
    const tmpM = computeLiveCardMetrics(run, cb, tempest, CONTENT_REGISTRY.cards['df_tempest'], null);
    expect(tmpM.description).toBe('Spend all Energy. Channel X Lightning orbs. Exhaust. (X=2)');

    // Lv.5 Chemical X (+6) at 1 Energy -> Whirlwind 5*7=35 lethal, Reinforced Body 7*7=49 Block
    run.relics[0].copies = 11;
    cb.energy = 1;
    enemy.hp = 35;
    const wwMLv5 = computeLiveCardMetrics(run, cb, whirl, CONTENT_REGISTRY.cards['ic_whirlwind'], enemy);
    expect(wwMLv5.isLethal).toBe(true);
    expect(wwMLv5.description).toBe('Spend all Energy. Deal 5 damage to ALL enemies X times. (5×7)');
    const rbMLv5 = computeLiveCardMetrics(
      run,
      cb,
      rb,
      CONTENT_REGISTRY.cards['df_reinforced_body'],
      null,
    );
    expect(rbMLv5.liveBlock).toBe(49);

    // Unequipped Chemical X gives +0 in preview and execution
    run.relics[0].equipped = false;
    cb.energy = 0;
    enemy.hp = 10;
    const wwMOff = computeLiveCardMetrics(run, cb, whirl, CONTENT_REGISTRY.cards['ic_whirlwind'], enemy);
    expect(wwMOff.isLethal).toBe(false);
    expect(wwMOff.description).toBe('Spend all Energy. Deal 5 damage to ALL enemies X times. (5×0)');
  });

  it('handles edge cases: unequipped state, non-X-cost cards unaffected, Burst duplication, Havoc, and universal shop-only pool', () => {
    // 1. Unequipped Chemical X does not boost Whirlwind, and non-X-cost cards are unaffected
    let run = createNewRun('ironclad', 9730, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run.attributes.endurance = 0;
    run.relics = [{ defId: 'chemical_x', copies: 1, equipped: false }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    delete run.combat!.playerStatuses.strength;
    delete run.combat!.playerStatuses.dexterity;
    const enemy = run.combat!.enemies[0];
    enemy.hp = 100;
    enemy.maxHp = 100;
    enemy.block = 0;
    enemy.statuses = {};

    const whirlOff = { uid: 'cx_off_ww', defId: 'ic_whirlwind', upgrades: 0 };
    run.combat!.hand = [whirlOff];
    run.combat!.energy = 0;
    run = playCardAction(run, whirlOff.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(100);

    // Equip Chemical X and play Twin Strike (non-X-cost): still hits 2 times (10 dmg), not 4
    run.relics[0].equipped = true;
    const twin = { uid: 'cx_twin', defId: 'ic_twin_strike', upgrades: 0 };
    run.combat!.hand = [twin];
    run.combat!.energy = 1;
    run = playCardAction(run, twin.uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(90);

    // 2. Burst + Reinforced Body at 1 Energy with Chemical X (+2) -> X=3 played twice = 42 Block
    run.combat!.block = 0;
    run.combat!.playerStatuses.burst = 1;
    const rbBurst = { uid: 'cx_rb_burst', defId: 'df_reinforced_body', upgrades: 0 };
    run.combat!.hand = [rbBurst];
    run.combat!.energy = 1;
    run = playCardAction(run, rbBurst.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(42);

    // 3. Havoc playing Whirlwind from top of draw pile at 0 Energy gets Chemical X +2 bonus
    const havoc = { uid: 'cx_havoc', defId: 'ic_havoc', upgrades: 0 };
    const topWhirl = { uid: 'cx_top_ww', defId: 'ic_whirlwind', upgrades: 0 };
    run.combat!.drawPile = [topWhirl];
    run.combat!.hand = [havoc];
    run.combat!.energy = 1; // Havoc costs 1, leaving 0 Energy when topWhirl resolves
    const hpBeforeHavoc = run.combat!.enemies[0].hp;
    run = playCardAction(run, havoc.uid, undefined, CONTENT_REGISTRY);
    expect(hpBeforeHavoc - run.combat!.enemies[0].hp).toBe(10);

    // 4. Pool checks: excluded from combat drops, treasure chests, and random events; eligible in shops for any class
    for (let s = 0; s < 15; s++) {
      let runCombat = createNewRun('ironclad', 9750 + s, CONTENT_REGISTRY);
      runCombat = moveToNode(runCombat, findAdjacentMinionNode(runCombat), CONTENT_REGISTRY);
      for (const e of runCombat.combat!.enemies) e.hp = 0;
      runCombat = endTurnAction(runCombat, CONTENT_REGISTRY);
      expect(runCombat.reward?.relicDropId).not.toBe('chemical_x');
    }

    for (let s = 0; s < 15; s++) {
      let runTreasure = createNewRun('silent', 9770 + s, CONTENT_REGISTRY);
      const treasureNode = Object.values(runTreasure.map.nodes).find((n) => n.type === 'treasure');
      if (!treasureNode) continue;
      runTreasure.playerX = treasureNode.x;
      runTreasure.playerY = treasureNode.y;
      runTreasure = interactWithNodeAction(runTreasure, treasureNode.id, CONTENT_REGISTRY);
      expect(runTreasure.reward?.relicDropId).not.toBe('chemical_x');
    }

    for (let s = 0; s < 25; s++) {
      let runEv = createNewRun('defect', 9790 + s, CONTENT_REGISTRY);
      const evNode = Object.values(runEv.map.nodes).find((n) => n.type === 'event')!;
      runEv.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      runEv.screen = 'event';
      runEv = chooseEventOption(runEv, 'take_relic', CONTENT_REGISTRY);
      expect(runEv.event?.outcomeDetails?.gainedRelicId).not.toBe('chemical_x');
    }

    let foundInSilentShop = false;
    for (let s = 0; s < 300; s++) {
      let runShop = createNewRun('silent', 9820 + s, CONTENT_REGISTRY);
      const shopNode = Object.values(runShop.map.nodes).find((n) => n.type === 'shop')!;
      runShop.playerX = shopNode.x;
      runShop.playerY = shopNode.y;
      runShop = interactWithNodeAction(runShop, shopNode.id, CONTENT_REGISTRY);
      const item = runShop.shop!.items.find((it) => it.kind === 'relic' && it.defId === 'chemical_x');
      if (item) {
        expect(item.price).toBe(210);
        foundInSilentShop = true;
        break;
      }
    }
    expect(foundInSilentShop).toBe(true);
  });

  it('maintains cross-combat persistence and toggleEquipRelicAction lifecycle across sequential combats', () => {
    const findReachableMinion = (s: GameState): string => {
      const visited = new Set<string>([s.currentNodeId]);
      const q = [s.currentNodeId];
      while (q.length > 0) {
        const cur = q.shift()!;
        const node = s.map.nodes[cur];
        if (node && node.type === 'minion' && node.active && !node.lockedByBossId) {
          return cur;
        }
        for (const nxt of node?.connections ?? []) {
          const nextNode = s.map.nodes[nxt];
          if (!visited.has(nxt) && nextNode && !nextNode.lockedByBossId) {
            visited.add(nxt);
            q.push(nxt);
          }
        }
      }
      return findAdjacentMinionNode(s);
    };

    let run = createNewRun('ironclad', 9850, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run.relics = [{ defId: 'chemical_x', copies: 1, equipped: true }];

    // Combat 1 (equipped): Whirlwind at 0 Energy deals 5*2 = 10 dmg
    run = moveToNode(run, findReachableMinion(run), CONTENT_REGISTRY);
    delete run.combat!.playerStatuses.strength;
    const e1 = run.combat!.enemies[0];
    e1.hp = 50;
    e1.maxHp = 50;
    e1.block = 0;
    e1.statuses = {};
    const ww1 = { uid: 'cx_seq_1', defId: 'ic_whirlwind', upgrades: 0 };
    run.combat!.hand = [ww1];
    run.combat!.energy = 0;
    run = playCardAction(run, ww1.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(40);

    for (const e of run.combat!.enemies) e.hp = 0;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.screen).toBe('reward');
    run = finishReward(run);

    // Toggle Chemical X off
    run = toggleEquipRelicAction(run, 'chemical_x', CONTENT_REGISTRY);
    expect(run.relics.find((r) => r.defId === 'chemical_x')?.equipped).toBe(false);

    // Combat 2 (unequipped): Whirlwind at 0 Energy deals 0 dmg and previews (5x0)
    run = moveToNode(run, findReachableMinion(run), CONTENT_REGISTRY);
    delete run.combat!.playerStatuses.strength;
    const e2 = run.combat!.enemies[0];
    e2.hp = 50;
    e2.maxHp = 50;
    e2.block = 0;
    e2.statuses = {};
    const ww2 = { uid: 'cx_seq_2', defId: 'ic_whirlwind', upgrades: 0 };
    run.combat!.hand = [ww2];
    run.combat!.energy = 0;
    expect(
      computeLiveCardMetrics(run, run.combat!, ww2, CONTENT_REGISTRY.cards['ic_whirlwind'], e2)
        .description,
    ).toBe('Spend all Energy. Deal 5 damage to ALL enemies X times. (5×0)');
    run = playCardAction(run, ww2.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(50);

    for (const e of run.combat!.enemies) e.hp = 0;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.screen).toBe('reward');
    run = finishReward(run);

    // Toggle Chemical X back on
    run = toggleEquipRelicAction(run, 'chemical_x', CONTENT_REGISTRY);
    expect(run.relics.find((r) => r.defId === 'chemical_x')?.equipped).toBe(true);

    // Combat 3 (re-equipped): Whirlwind at 0 Energy restores +2 bonus (10 dmg)
    run = moveToNode(run, findReachableMinion(run), CONTENT_REGISTRY);
    delete run.combat!.playerStatuses.strength;
    const e3 = run.combat!.enemies[0];
    e3.hp = 50;
    e3.maxHp = 50;
    e3.block = 0;
    e3.statuses = {};
    const ww3 = { uid: 'cx_seq_3', defId: 'ic_whirlwind', upgrades: 0 };
    run.combat!.hand = [ww3];
    run.combat!.energy = 0;
    run = playCardAction(run, ww3.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(40);
  });

  it('interacts accurately with enemy Artifact on Malaise (1 Artifact blocks -X Strength while +X Weak applies; 2 Artifact blocks both)', () => {
    let run = createNewRun('silent', 9860, CONTENT_REGISTRY);
    run.relics = [{ defId: 'chemical_x', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;

    // 1. Enemy with 1 Artifact: Malaise at 0 Energy (+2) -> Artifact blocks -2 Strength, +2 Weak still applies
    const enemy1 = cb.enemies[0];
    enemy1.hp = 80;
    enemy1.maxHp = 80;
    enemy1.statuses = { artifact: 1 };
    const mal1 = { uid: 'cx_art_mal1', defId: 'si_malaise', upgrades: 0 };
    cb.hand = [mal1];
    cb.energy = 0;
    run = playCardAction(run, mal1.uid, enemy1.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].statuses.artifact).toBeUndefined();
    expect(run.combat!.enemies[0].statuses.strength).toBeUndefined();
    expect(run.combat!.enemies[0].statuses.weak).toBe(2);

    // 2. Enemy with 2 Artifact: Malaise+ at 1 Energy (+2 -> X+1=4) -> 2 Artifact blocks both -4 Strength and +4 Weak
    const enemy2 = run.combat!.enemies[0];
    enemy2.statuses = { artifact: 2 };
    const mal2 = { uid: 'cx_art_mal2', defId: 'si_malaise', upgrades: 1 };
    run.combat!.hand = [mal2];
    run.combat!.energy = 1;
    run = playCardAction(run, mal2.uid, enemy2.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].statuses.artifact).toBeUndefined();
    expect(run.combat!.enemies[0].statuses.strength).toBeUndefined();
    expect(run.combat!.enemies[0].statuses.weak).toBeUndefined();
  });

  it('handles enemy Block spillover, isLethal with target.block, Unmovable + Reinforced Body execution, and Buffer vs multi-hit Thorns', () => {
    let run = createNewRun('ironclad', 9870, CONTENT_REGISTRY);
    run.attributes.might = 0;
    run.attributes.endurance = 0;
    run.hp = 50;
    run.maxHp = 80;
    run.relics = [{ defId: 'chemical_x', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const cb = run.combat!;
    delete cb.playerStatuses.strength;
    delete cb.playerStatuses.dexterity;

    // 1. computeLiveCardMetrics isLethal accounts for target.block + Chemical X bonus hits
    const enemy = cb.enemies[0];
    enemy.hp = 10;
    enemy.maxHp = 50;
    enemy.block = 10; // 20 effective HP
    enemy.statuses = {};
    const ww = { uid: 'cx_blk_ww', defId: 'ic_whirlwind', upgrades: 0 }; // 5 dmg/hit
    cb.hand = [ww];
    cb.energy = 1; // X = 1 + 2 = 3 hits => 15 total dmg (< 20 effective HP)
    expect(
      computeLiveCardMetrics(run, cb, ww, CONTENT_REGISTRY.cards['ic_whirlwind'], enemy).isLethal,
    ).toBe(false);
    enemy.hp = 5; // 15 effective HP => 15 dmg is lethal
    expect(
      computeLiveCardMetrics(run, cb, ww, CONTENT_REGISTRY.cards['ic_whirlwind'], enemy).isLethal,
    ).toBe(true);

    // 2. Skewer at 0 Energy (+2 = 2 hits of 7 = 14 dmg) strips 10 enemy Block and spills 4 dmg to HP
    enemy.hp = 30;
    enemy.block = 10;
    const skewer = { uid: 'cx_blk_skewer', defId: 'si_skewer', upgrades: 0 };
    cb.hand = [skewer];
    cb.energy = 0;
    run = playCardAction(run, skewer.uid, enemy.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].block).toBe(0);
    expect(run.combat!.enemies[0].hp).toBe(26);

    // 3. Reinforced Body + Unmovable in actual playCardAction execution at 0 Energy (+2 hits -> 14 + 7 = 21 Block)
    run.combat!.block = 0;
    run.combat!.playerStatuses.unmovable = 1;
    run.combat!.firstCardBlockUsedThisTurn = false;
    const rb = { uid: 'cx_unm_rb', defId: 'df_reinforced_body', upgrades: 0 };
    run.combat!.hand = [rb];
    run.combat!.energy = 0;
    run = playCardAction(run, rb.uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(21);
    expect(run.combat!.firstCardBlockUsedThisTurn).toBe(true);
    delete run.combat!.playerStatuses.unmovable;

    // 4. Player Buffer absorbs 1st hit's Thorns retaliation from a 2-hit Skewer (0 Energy + Chemical X +2), 2nd hit deals Thorns HP loss
    run.combat!.block = 0;
    run.combat!.playerStatuses.buffer = 1;
    run.combat!.enemies[0].hp = 50;
    run.combat!.enemies[0].block = 0;
    run.combat!.enemies[0].statuses = { thorns: 2 };
    const skewerThorns = { uid: 'cx_buf_skewer', defId: 'si_skewer', upgrades: 0 };
    run.combat!.hand = [skewerThorns];
    run.combat!.energy = 0;
    run = playCardAction(run, skewerThorns.uid, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(36); // 2 * 7 = 14 dmg
    expect(run.combat!.playerStatuses.buffer).toBeUndefined(); // Consumed by 1st Thorns hit
    expect(run.hp).toBe(48); // Only 2nd Thorns hit (2 dmg) reduces HP
  });
});
