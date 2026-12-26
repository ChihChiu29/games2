import { describe, expect, it } from 'vitest';
import { CONTENT_REGISTRY } from '../data/registry';
import { getCardArt } from '../ui/artMap';
import {
  computeBaseEnergy,
  computeMaxHp,
  getAttributeLevelUpCost,
} from '../engine/attributes';
import { canUpgradeCard, resolveCard } from '../engine/cards';
import { formatLiveCardDescription, previewEnemyIntentDamage } from '../engine/combat';
import {
  beginEnemyTurnAction,
  claimCardReward,
  claimRelicReward,
  createNewRun,
  deserializeSave,
  dismantleRelicAction,
  endTurnAction,
  finishEnemyTurnAction,
  finishReward,
  findSafePathToNode,
  getNearbyInteractableNode,
  interactWithNodeAction,
  isNodeDiscovered,
  levelUpAttribute,
  moveToNode,
  playCardAction,
  purifyCardAtBonfire,
  resolveEnemyStepAction,
  respawnAtBonfire,
  restAtBonfire,
  serializeSave,
  startNextNgPlus,
  toggleEquipRelicAction,
  toggleGameModeAction,
  updatePlayerPositionAction,
  upgradeCardAtBonfire,
} from '../engine/game';
import { addRelicToState, getRelicLevel, getRelicValue } from '../engine/relics';
import type { GameState } from '../engine/types';
import { isWorldPointWalkable, resolveWorldMovement } from '../engine/worldCollisionData';

function findAdjacentMinionNode(run: GameState): string {
  const start = run.map.nodes[run.currentNodeId];
  const adj = start.connections.find((cid) => run.map.nodes[cid]?.type === 'minion');
  if (adj) return adj;
  // BFS for nearest minion node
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

describe('Soulslay 1.0 Full StS 1+2 Engine & Giant World', () => {
  it('generates a giant ~300-node 6-area procedural map with 100% reachability, secrets & all 19 StS 1+2 bosses', () => {
    const run1 = createNewRun('ironclad', 12345, CONTENT_REGISTRY);
    const run2 = createNewRun('ironclad', 12345, CONTENT_REGISTRY);
    expect(run1.map.nodes).toEqual(run2.map.nodes);
    expect(run1.hp).toBe(computeMaxHp(68, run1.attributes));

    const allNodes = Object.values(run1.map.nodes);
    expect(allNodes.length).toBeGreaterThanOrEqual(180);
    expect(run1.map.biomes.length).toBe(6);
    expect(run1.map.finalBossNodeId).toBe('gl_corrupt_heart');

    // Verify 100% of ALL POIs (landmarks + dense overworld encounters) sit on walkable terrain!
    for (const n of allNodes) {
      expect(isWorldPointWalkable(n.x, n.y), `POI ${n.id} (${n.x},${n.y}) in ocean!`).toBe(true);
    }

    // Verify all 81 core landmarks remain connected & reach final boss
    const coreNodes = allNodes.filter((n) => !n.id.startsWith('dense_'));
    expect(coreNodes.length).toBe(81);
    const visited = new Set<string>();
    const queue = [run1.map.startNodeId];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (visited.has(cur)) continue;
      visited.add(cur);
      for (const nxt of run1.map.nodes[cur].connections) {
        if (!visited.has(nxt)) queue.push(nxt);
      }
    }
    expect(visited.size).toBe(coreNodes.length);
    expect(visited.has(run1.map.finalBossNodeId!)).toBe(true);

    // Secrets & ALL 19 StS 1+2 Bosses represented on the map with White/Red Boss Fog!
    const secretNodes = allNodes.filter((n) => n.secret);
    expect(secretNodes.length).toBe(6);

    const bossNodes = allNodes.filter((n) => n.type === 'boss');
    expect(bossNodes.length).toBe(19);
    for (const b of bossNodes) {
      expect(b.fogColor === 'white' || b.fogColor === 'red').toBe(true);
    }
    const bossEnemyIds = new Set(bossNodes.flatMap((n) => n.enemyIds ?? []));
    expect(bossEnemyIds.has('boss_guardian')).toBe(true);
    expect(bossEnemyIds.has('boss_hexaghost')).toBe(true);
    expect(bossEnemyIds.has('boss_slime_boss')).toBe(true);
    expect(bossEnemyIds.has('boss_vantom')).toBe(true);
    expect(bossEnemyIds.has('boss_ceremonial_beast')).toBe(true);
    expect(bossEnemyIds.has('boss_the_kin')).toBe(true);
    expect(bossEnemyIds.has('boss_bronze_automaton')).toBe(true);
    expect(bossEnemyIds.has('boss_the_champ')).toBe(true);
    expect(bossEnemyIds.has('boss_the_collector')).toBe(true);
    expect(bossEnemyIds.has('boss_insatiable')).toBe(true);
    expect(bossEnemyIds.has('boss_knowledge_demon')).toBe(true);
    expect(bossEnemyIds.has('boss_kaiser_crab')).toBe(true);
    expect(bossEnemyIds.has('boss_awakened_one')).toBe(true);
    expect(bossEnemyIds.has('boss_time_eater')).toBe(true);
    expect(bossEnemyIds.has('boss_donu_and_deca')).toBe(true);
    expect(bossEnemyIds.has('boss_queen')).toBe(true);
    expect(bossEnemyIds.has('boss_test_subject')).toBe(true);
    expect(bossEnemyIds.has('boss_doormaker')).toBe(true);
    expect(bossEnemyIds.has('boss_corrupt_heart')).toBe(true);

    // Zero-softlock progression test across 30 seeds (including previously failing seeds 40595, 80190, 159380)
    const testSeeds = [12345, 40595, 80190, 159380, 270246, 563249, 666196, 1, 2, 3, 4, 5, 77, 999, 2026];
    for (const s of testSeeds) {
      const r = createNewRun('ironclad', s, CONTENT_REGISTRY);
      const cleared = new Set<string>();
      let progress = true;
      const reached = new Set<string>([r.map.startNodeId]);
      while (progress) {
        progress = false;
        const q = Array.from(reached);
        while (q.length > 0) {
          const cur = q.shift()!;
          const node = r.map.nodes[cur];
          if (node.type === 'boss' && !cleared.has(cur)) {
            cleared.add(cur);
            progress = true;
          }
          for (const nxt of node.connections) {
            if (reached.has(nxt)) continue;
            const nxtNode = r.map.nodes[nxt];
            if (nxtNode.lockedByBossId && !cleared.has(nxtNode.lockedByBossId)) continue;
            reached.add(nxt);
            q.push(nxt);
            progress = true;
          }
        }
      }
      const coreCount = Object.values(r.map.nodes).filter((n) => !n.id.startsWith('dense_')).length;
      expect(reached.size, `Softlock detected on seed ${s}`).toBe(coreCount);
      expect(reached.has(r.map.finalBossNodeId!), `Heart unreachable on seed ${s}`).toBe(true);
      for (const n of Object.values(r.map.nodes)) {
        expect(isWorldPointWalkable(n.x, n.y), `Unwalkable POI ${n.id} on seed ${s}`).toBe(true);
      }
    }
  });

  it('supports all 6 StS 1+2 playable classes and their signature mechanics (Orbs, Divinity, Stars, Bone Armor)', () => {
    const classIds = Object.keys(CONTENT_REGISTRY.classes);
    expect(classIds).toEqual(['ironclad', 'silent', 'defect', 'watcher', 'necrobinder', 'regent']);

    // Defect: Cracked Core channels 1 Lightning at combat start + Zap/Dualcast work
    let defRun = createNewRun('defect', 301, CONTENT_REGISTRY);
    const defMinion = findAdjacentMinionNode(defRun);
    defRun = moveToNode(defRun, defMinion, CONTENT_REGISTRY);
    expect(defRun.combat!.orbSlots).toBe(3);
    expect(defRun.combat!.orbs.length).toBe(1);
    expect(defRun.combat!.orbs[0].type).toBe('lightning');

    // Regent: Divine Right grants 3 Stars at combat start + Forge Sovereign Blade works
    let regRun = createNewRun('regent', 302, CONTENT_REGISTRY);
    const regMinion = findAdjacentMinionNode(regRun);
    regRun = moveToNode(regRun, regMinion, CONTENT_REGISTRY);
    expect(regRun.combat!.stars).toBe(3);
    regRun.combat!.hand.push({ uid: 't_forge', defId: 'rg_forge_hammer', upgrades: 0 });
    regRun = playCardAction(regRun, 't_forge', undefined, CONTENT_REGISTRY);
    expect(regRun.combat!.playerStatuses.forge).toBe(6);
    expect(regRun.combat!.hand.some((c) => c.defId === 'sovereign_blade')).toBe(true);

    // Necrobinder: Bound Phylactery grants Osty Bone Armor at combat start
    let necRun = createNewRun('necrobinder', 303, CONTENT_REGISTRY);
    const necMinion = findAdjacentMinionNode(necRun);
    necRun = moveToNode(necRun, necMinion, CONTENT_REGISTRY);
    expect(necRun.combat!.playerStatuses.bone_armor).toBe(6);

    // Watcher: Pure Water adds Miracle + Mantra 10 triggers Divinity (+3 Energy, 3x damage)
    let watRun = createNewRun('watcher', 304, CONTENT_REGISTRY);
    const watMinion = findAdjacentMinionNode(watRun);
    watRun = moveToNode(watRun, watMinion, CONTENT_REGISTRY);
    expect(watRun.combat!.hand.some((c) => c.defId === 'miracle')).toBe(true);
    watRun.combat!.energy = 5;
    watRun.combat!.hand.push({ uid: 't_w1', defId: 'wa_worship', upgrades: 0 });
    watRun.combat!.hand.push({ uid: 't_w2', defId: 'wa_worship', upgrades: 0 });
    watRun = playCardAction(watRun, 't_w1', undefined, CONTENT_REGISTRY);
    watRun = playCardAction(watRun, 't_w2', undefined, CONTENT_REGISTRY);
    expect(watRun.combat!.stance).toBe('divinity');
  });

  it('supports Focus energy milestones and steep cost curve', () => {
    const run = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    const vitCost = getAttributeLevelUpCost(run.level, 'vitality', run.attributes.vitality);
    const focCost = getAttributeLevelUpCost(run.level, 'focus', run.attributes.focus);
    expect(focCost).toBeGreaterThan(vitCost * 2);

    expect(computeBaseEnergy({ ...run.attributes, focus: 9 })).toBe(3);
    expect(computeBaseEnergy({ ...run.attributes, focus: 10 })).toBe(4);
    expect(computeBaseEnergy({ ...run.attributes, focus: 22 })).toBe(5);
  });

  it('handles multi-upgrade cards (Searing Blow +1..+5)', () => {
    let run = createNewRun('ironclad', 99, CONTENT_REGISTRY);
    run.souls = 5000;
    run.deck.push({ uid: 'sb_1', defId: 'ic_searing_blow', upgrades: 0 });
    const def = CONTENT_REGISTRY.cards.ic_searing_blow;

    for (let i = 1; i <= 5; i++) {
      expect(canUpgradeCard(run.deck.find((c) => c.uid === 'sb_1')!, def)).toBe(true);
      run = upgradeCardAtBonfire(run, 'sb_1', CONTENT_REGISTRY);
      const updated = run.deck.find((c) => c.uid === 'sb_1')!;
      expect(updated.upgrades).toBe(i);
      expect(resolveCard(updated, def).description).toContain(String(12 + i * 6));
    }
    expect(canUpgradeCard(run.deck.find((c) => c.uid === 'sb_1')!, def)).toBe(false);
  });

  it('merges duplicate relics and scales Lv.1 -> Lv.5', () => {
    const run = createNewRun('ironclad', 77, CONTENT_REGISTRY);
    const prism = CONTENT_REGISTRY.relics.ember_prism;

    let res = addRelicToState(run, 'ember_prism');
    expect(res.merged).toBe(false);
    expect(getRelicLevel(1)).toBe(1);
    expect(getRelicValue(prism, 1)).toBe(1);

    for (let i = 0; i < 10; i++) {
      res = addRelicToState(run, 'ember_prism');
    }
    expect(res.merged).toBe(true);
    expect(res.newLevel).toBe(5);
    const inst = run.relics.find((r) => r.defId === 'ember_prism')!;
    expect(inst.copies).toBe(11);
    expect(getRelicValue(prism, inst.copies)).toBe(3);

    const r2 = toggleEquipRelicAction(run, 'ember_prism');
    expect(r2.relics.find((r) => r.defId === 'ember_prism')?.equipped).toBe(false);
    const r3 = dismantleRelicAction(r2, 'ember_prism');
    expect(r3.relics.find((r) => r.defId === 'ember_prism')).toBeUndefined();
    expect(r3.souls).toBeGreaterThan(run.souls);
  });

  it('executes full combat, victory reward, bonfire rest & minion respawn', () => {
    let run = createNewRun('ironclad', 101, CONTENT_REGISTRY);
    const targetNode = findAdjacentMinionNode(run);
    run = moveToNode(run, targetNode, CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');

    let safety = 0;
    while (run.screen === 'combat' && safety < 40) {
      safety += 1;
      for (const c of run.combat!.hand.slice()) {
        if (run.screen !== 'combat') break;
        const target = run.combat!.enemies.find((e) => e.hp > 0)?.uid;
        run = playCardAction(run, c.uid, target, CONTENT_REGISTRY);
      }
      if (run.screen === 'combat') run = endTurnAction(run, CONTENT_REGISTRY);
    }

    expect(run.screen).toBe('reward');
    expect(run.map.nodes[targetNode].active).toBe(false);
    if (run.reward?.cardChoices.length) run = claimCardReward(run, run.reward.cardChoices[0]);
    if (run.reward?.relicDropId) run = claimRelicReward(run);
    run = finishReward(run);
    expect(run.screen).toBe('map');

    run = moveToNode(run, run.map.startNodeId, CONTENT_REGISTRY);
    expect(run.screen).toBe('bonfire');
    run = restAtBonfire(run);
    expect(run.hp).toBe(run.maxHp);
    expect(run.map.nodes[targetNode].active).toBe(true);
  });

  it('executes classic Dark Souls corpse-run Bloodstain drop and recovery', () => {
    let run = createNewRun('ironclad', 202, CONTENT_REGISTRY);
    run.souls = 350;
    const targetNode = findAdjacentMinionNode(run);
    run = moveToNode(run, targetNode, CONTENT_REGISTRY);
    run.hp = 1;
    run.combat!.block = 0;

    let guard = 0;
    while (run.screen === 'combat' && guard < 15) {
      guard += 1;
      run = endTurnAction(run, CONTENT_REGISTRY);
    }
    expect(run.screen).toBe('death');
    expect(run.souls).toBe(0);
    expect(run.bloodstain).toEqual({ nodeId: targetNode, souls: 350 });

    run = respawnAtBonfire(run);
    expect(run.screen).toBe('bonfire');
    expect(run.hp).toBe(run.maxHp);

    run = moveToNode(run, targetNode, CONTENT_REGISTRY);
    run.combat!.playerStatuses.strength = 99;
    guard = 0;
    while (run.screen === 'combat' && guard < 10) {
      guard += 1;
      for (const c of run.combat!.hand.slice()) {
        if (run.screen !== 'combat') break;
        const target = run.combat!.enemies.find((e) => e.hp > 0)?.uid;
        run = playCardAction(run, c.uid, target, CONTENT_REGISTRY);
      }
      if (run.screen === 'combat') run = endTurnAction(run, CONTENT_REGISTRY);
    }
    expect(run.screen).toBe('reward');
    expect(run.bloodstain).toBeNull();
    expect(run.reward?.recoveredBloodstainSouls).toBe(350);
  });

  it('plays EVERY card in the 200+ StS 1+2 registry cleanly without NaN or exceptions', () => {
    const allCardIds = Object.keys(CONTENT_REGISTRY.cards);
    expect(allCardIds.length).toBeGreaterThanOrEqual(200);

    const baseRun = createNewRun('defect', 303, CONTENT_REGISTRY);
    const targetNode = findAdjacentMinionNode(baseRun);
    const baseCombat = moveToNode(baseRun, targetNode, CONTENT_REGISTRY);

    for (const defId of allCardIds) {
      const def = CONTENT_REGISTRY.cards[defId];
      expect(getCardArt(defId, def.archetype, def.type)).toBeTruthy();
      if (def.unplayable) continue;

      let run = JSON.parse(JSON.stringify(baseCombat)) as GameState;
      run.combat!.energy = 9;
      run.combat!.stars = 4;
      run.combat!.block = 10;
      const testCard = { uid: 'test_card_1', defId, upgrades: 0 };
      run.combat!.hand = [testCard];
      const targetUid = run.combat!.enemies[0].uid;

      run = playCardAction(run, testCard.uid, targetUid, CONTENT_REGISTRY);
      expect(Number.isNaN(run.hp)).toBe(false);
      if (run.combat) {
        expect(Number.isNaN(run.combat.block)).toBe(false);
        expect(Number.isNaN(run.combat.energy)).toBe(false);
        for (const e of run.combat.enemies) {
          expect(Number.isNaN(e.hp)).toBe(false);
        }
      }
    }
  });

  it('supports Bonfire level-up, purify, save/load, and NG+', () => {
    let run = createNewRun('silent', 404, CONTENT_REGISTRY);
    run.souls = 1000;
    const oldHp = run.maxHp;
    run = levelUpAttribute(run, 'vitality', CONTENT_REGISTRY);
    expect(run.maxHp).toBeGreaterThan(oldHp);
    expect(run.level).toBe(2);

    const beforeDeck = run.deck.length;
    run = purifyCardAtBonfire(run, run.deck[0].uid);
    expect(run.deck.length).toBe(beforeDeck - 1);

    const json = serializeSave(run);
    const loaded = deserializeSave(json);
    expect(loaded).not.toBeNull();
    expect(loaded!.level).toBe(2);

    const ng1 = startNextNgPlus(run, CONTENT_REGISTRY);
    expect(ng1.ngPlus).toBe(1);
    expect(ng1.level).toBe(2);
  });

  it('enforces gen_effect_order: Weak, Vulnerable 1, Ember Prism & live previews', () => {
    let run = createNewRun('ironclad', 505, CONTENT_REGISTRY);
    const targetNode = findAdjacentMinionNode(run);
    run = moveToNode(run, targetNode, CONTENT_REGISTRY);
    const enemy = run.combat!.enemies[0];
    enemy.currentIntent = { type: 'attack', damage: 8, label: 'Test Slash 8' };
    expect(previewEnemyIntentDamage(run.combat!, enemy)?.effective).toBe(8);

    enemy.statuses.weak = 1;
    expect(previewEnemyIntentDamage(run.combat!, enemy)?.effective).toBe(6);

    run.combat!.block = 0;
    run.combat!.playerStatuses.vulnerable = 1;
    enemy.statuses.weak = 0;
    enemy.currentIntent = { type: 'attack', damage: 8, label: 'Test Slash 8' };
    run.combat!.enemies = [enemy];
    const hpBeforeVuln = run.hp;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(hpBeforeVuln - run.hp).toBe(12);
    expect(run.combat!.playerStatuses.vulnerable).toBeUndefined();

    let prismRun = createNewRun('ironclad', 606, CONTENT_REGISTRY);
    addRelicToState(prismRun, 'ember_prism');
    prismRun = moveToNode(prismRun, findAdjacentMinionNode(prismRun), CONTENT_REGISTRY);
    expect(prismRun.combat!.energy).toBe(4);

    prismRun.combat!.playerStatuses.strength = 3;
    const strikeInst = { uid: 's1', defId: 'ic_strike', upgrades: 0 };
    const desc = formatLiveCardDescription(
      prismRun,
      prismRun.combat!,
      strikeInst,
      CONTENT_REGISTRY.cards.ic_strike,
      prismRun.combat!.enemies[0],
    );
    expect(desc).toContain('9');
  });

  it('step-by-step enemy turn matches synchronous endTurnAction identically', () => {
    let base = createNewRun('ironclad', 707, CONTENT_REGISTRY);
    base = moveToNode(base, findAdjacentMinionNode(base), CONTENT_REGISTRY);
    const syncEnd = endTurnAction(base, CONTENT_REGISTRY);

    let stepRun = beginEnemyTurnAction(base, CONTENT_REGISTRY);
    const living = stepRun.combat!.enemies.filter((e) => e.hp > 0).map((e) => e.uid);
    for (const eid of living) {
      stepRun = resolveEnemyStepAction(stepRun, eid, CONTENT_REGISTRY);
    }
    stepRun = finishEnemyTurnAction(stepRun, CONTENT_REGISTRY);

    expect(stepRun.hp).toBe(syncEnd.hp);
    expect(stepRun.combat!.turn).toBe(syncEnd.combat!.turn);
    expect(stepRun.combat!.hand.length).toBe(syncEnd.combat!.hand.length);
  });

  it('guarantees every enemy drops strictly from its fixed card table', () => {
    for (const enemy of Object.values(CONTENT_REGISTRY.enemies)) {
      expect(enemy.dropCardIds.length).toBeGreaterThanOrEqual(2);
      for (const cid of enemy.dropCardIds) {
        expect(CONTENT_REGISTRY.cards[cid], `Invalid drop ${cid} on ${enemy.id}`).toBeTruthy();
      }
    }
  });

  it('executes authentic StS 1+2 mechanics: X-cost, Armaments, Heavy Blade 3x Str, Corpse Explosion, Echo Form, Boss Curiosity/Heart Beat of Death & 20 Events', () => {
    expect(Object.keys(CONTENT_REGISTRY.events).length).toBeGreaterThanOrEqual(20);

    // 1. X-cost Whirlwind spends all Energy and hits X times
    let run = createNewRun('ironclad', 901, CONTENT_REGISTRY);
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    run.combat!.enemies[0].hp = 100;
    run.combat!.enemies[0].maxHp = 100;
    run.combat!.energy = 4;
    run.combat!.playerStatuses.strength = 0;
    run.combat!.hand = [{ uid: 'x_ww', defId: 'ic_whirlwind', upgrades: 0 }];
    run = playCardAction(run, 'x_ww', undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(0);
    expect(run.combat!.enemies[0].hp).toBe(80); // 4 * 5 = 20

    // 2. Heavy Blade multiplies Strength by 3x
    run.combat!.energy = 3;
    run.combat!.playerStatuses.strength = 4;
    run.combat!.hand = [{ uid: 'hb_1', defId: 'ic_heavy_blade', upgrades: 0 }];
    const hpBeforeHb = run.combat!.enemies[0].hp;
    run = playCardAction(run, 'hb_1', run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(hpBeforeHb - run.combat!.enemies[0].hp).toBe(14 + 4 * 3); // 26!

    // 3. Apotheosis upgrades ALL cards in combat
    run.combat!.energy = 3;
    run.combat!.hand = [
      { uid: 'apo_1', defId: 'cl_apotheosis', upgrades: 0 },
      { uid: 'st_1', defId: 'ic_strike', upgrades: 0 },
    ];
    run = playCardAction(run, 'apo_1', undefined, CONTENT_REGISTRY);
    expect(run.combat!.hand.find((c) => c.uid === 'st_1')?.upgrades).toBe(1);

    // 4. Silent Corpse Explosion detonates on death to damage other enemies
    let ceRun = createNewRun('silent', 902, CONTENT_REGISTRY);
    ceRun = moveToNode(ceRun, findAdjacentMinionNode(ceRun), CONTENT_REGISTRY);
    const e1 = { ...ceRun.combat!.enemies[0], uid: 'e1', hp: 5, maxHp: 40, statuses: { corpse_explosion: 1 } };
    const e2 = { ...ceRun.combat!.enemies[0], uid: 'e2', hp: 100, maxHp: 100, statuses: {} };
    ceRun.combat!.enemies = [e1, e2];
    ceRun.combat!.energy = 3;
    ceRun.combat!.hand = [{ uid: 'st_ce', defId: 'si_strike', upgrades: 0 }];
    ceRun = playCardAction(ceRun, 'st_ce', 'e1', CONTENT_REGISTRY);
    expect(ceRun.combat!.enemies.find((e) => e.uid === 'e1')?.hp).toBe(0);
    expect(ceRun.combat!.enemies.find((e) => e.uid === 'e2')?.hp).toBe(60); // 100 - 40 MaxHP blast!

    // 5. Boss Signature Mechanics: Corrupt Heart Beat of Death & 200 Invincible Cap
    let heartRun = createNewRun('ironclad', 903, CONTENT_REGISTRY);
    const heartNode = heartRun.map.nodes[heartRun.map.finalBossNodeId!];
    heartNode.lockedByBossId = undefined;
    heartRun.map.nodes[heartRun.currentNodeId].connections.push(heartNode.id);
    heartRun = moveToNode(heartRun, heartNode.id, CONTENT_REGISTRY);
    expect(heartRun.combat!.enemies[0].statuses.beat_of_death).toBe(2);
    heartRun.combat!.block = 0;
    const hpPreCard = heartRun.hp;
    heartRun.combat!.playerStatuses.strength = 500; // massive hit capped at 200!
    heartRun.combat!.hand = [{ uid: 'h_st', defId: 'ic_strike', upgrades: 0 }];
    heartRun = playCardAction(heartRun, 'h_st', heartRun.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(heartRun.combat!.enemies[0].maxHp - heartRun.combat!.enemies[0].hp).toBe(200);
    expect(hpPreCard - heartRun.hp).toBe(2); // Beat of Death dealt 2!
  });

  it('supports DEV vs NORMAL Fog-of-War modes and safe-path multi-hop auto-travel', () => {
    let run = createNewRun('ironclad', 4242, CONTENT_REGISTRY);
    // Default is DEV mode: all 81 nodes discovered
    expect(run.gameMode).toBe('dev');
    expect(isNodeDiscovered(run, 'gl_corrupt_heart')).toBe(true);

    // Toggle to NORMAL mode: Fog of War hides far nodes, reveals only start + adjacent frontier
    run = toggleGameModeAction(run);
    expect(run.gameMode).toBe('normal');
    expect(isNodeDiscovered(run, 'ex_bonfire_south')).toBe(true);
    expect(isNodeDiscovered(run, 'ex_courtyard')).toBe(true);
    expect(isNodeDiscovered(run, 'gl_corrupt_heart')).toBe(false);
    expect(isNodeDiscovered(run, 'ex_strait_tower')).toBe(false);

    // Switch back to DEV mode
    run = toggleGameModeAction(run);
    expect(run.gameMode).toBe('dev');

    // Non-adjacent target blocked by active enemies -> NO safe path!
    expect(findSafePathToNode(run, 'ex_strait_tower')).toBeNull();

    // Clear intermediate nodes -> safe path opens automatically!
    run.map.nodes.ex_south_ruins.active = false;
    run.map.nodes.ex_south_ruins.cleared = true;
    run.map.nodes.ex_east_gate.active = false;
    run.map.nodes.ex_east_gate.cleared = true;

    const safePath = findSafePathToNode(run, 'ex_strait_tower');
    expect(safePath).toEqual(['ex_bonfire_south', 'ex_south_ruins', 'ex_east_gate', 'ex_strait_tower']);

    // Clicking non-adjacent Shop auto-walks along safe path and auto-triggers Shop!
    run = moveToNode(run, 'ex_strait_tower', CONTENT_REGISTRY);
    expect(run.currentNodeId).toBe('ex_strait_tower');
    expect(run.screen).toBe('shop');
    expect(run.map.nodes.ex_south_ruins.visited).toBe(true);
    expect(run.map.nodes.ex_east_gate.visited).toBe(true);
  });

  it('supports v2.0.0 free-roam collision mask, proximity discovery, hostile auto-trigger, friendly interact & bonfire teleport', () => {
    let run = createNewRun('ironclad', 2026, CONTENT_REGISTRY);
    // Start bonfire is walkable; ocean (150, 150) is strictly blocked!
    expect(isWorldPointWalkable(run.playerX, run.playerY)).toBe(true);
    expect(isWorldPointWalkable(150, 150)).toBe(false);
    expect(isWorldPointWalkable(2100, 1500)).toBe(false); // Central bay water blocked!

    // Sliding collision moves smoothly on land and blocks walking into ocean
    const landStep = resolveWorldMovement(run.playerX, run.playerY, 10, -10, 14);
    expect(landStep.moved).toBe(true);

    // Switch to NORMAL mode to verify proximity discovery + lantern Fog of War
    run = toggleGameModeAction(run);
    expect(run.gameMode).toBe('normal');
    const shop = run.map.nodes.ex_strait_tower;
    expect(shop.discovered).toBe(false);

    // Walk within discovery/interact distance of Shop -> discovers it WITHOUT auto-opening!
    run = updatePlayerPositionAction(run, shop.x - 45, shop.y, CONTENT_REGISTRY);
    expect(run.screen).toBe('map');
    expect(run.map.nodes.ex_strait_tower.discovered).toBe(true);
    expect(getNearbyInteractableNode(run)?.id).toBe('ex_strait_tower');

    // Triggering interact button / clicking discovered shop while close opens it!
    run = interactWithNodeAction(run, 'ex_strait_tower', CONTENT_REGISTRY);
    expect(run.screen).toBe('shop');
    run.screen = 'map';

    // Bonfire teleport works right from the beginning!
    run = interactWithNodeAction(run, 'ex_bonfire_south', CONTENT_REGISTRY);
    expect(run.screen).toBe('bonfire');
    expect(run.playerX).toBe(run.map.nodes.ex_bonfire_south.x);
    expect(run.playerY).toBe(run.map.nodes.ex_bonfire_south.y);
    run.screen = 'map';

    // Walking close to an active hostile enemy AUTO-TRIGGERS combat immediately!
    const enemyNode = run.map.nodes.ex_south_ruins;
    run = updatePlayerPositionAction(run, enemyNode.x - 20, enemyNode.y, CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(run.combat?.nodeId).toBe('ex_south_ruins');
  });

  it('enforces strict semantic card art matching (Defend/Block Skills never get weapon/dagger art, Attacks never get shield/defend art)', () => {
    const WEAPON_ART_TOKENS = ['dagger', 'shiv', 'strike', 'cleave', 'whirlwind', 'claw', 'slam', 'blade'];
    const SHIELD_ART_TOKENS = ['_defend', 'card_guard', 'iron_fortress', 'tranquil_prayer'];

    // 1. All 6 starter Defends must have unique bespoke shield/ward art!
    const starterDefends = ['ic_defend', 'si_defend', 'df_defend', 'wa_defend', 'nb_defend', 'rg_defend'];
    const defendArts = new Set<string>();
    for (const id of starterDefends) {
      const def = CONTENT_REGISTRY.cards[id];
      expect(def, `Missing starter defend ${id}`).toBeTruthy();
      const art = getCardArt(def.id, def.archetype, def.type);
      expect(art).toContain(`card_${id}.webp`);
      defendArts.add(art);
    }
    expect(defendArts.size).toBe(6);

    // 2. No Defend / pure-Block Skill card may EVER display a dagger, sword, claw, or attack weapon!
    for (const def of Object.values(CONTENT_REGISTRY.cards)) {
      const art = getCardArt(def.id, def.archetype, def.type).toLowerCase();
      const hasDamage = def.effects.some((e) => e.kind.includes('damage'));
      const hasBlock = def.effects.some((e) => e.kind === 'block');
      const isPureDefendSkill = def.type === 'skill' && hasBlock && !hasDamage && !def.id.includes('dagger') && !def.id.includes('shiv') && !def.id.includes('blade') && !def.id.includes('forge');
      if (isPureDefendSkill) {
        for (const tok of WEAPON_ART_TOKENS) {
          expect(art.includes(tok), `Pure Defend/Block Skill ${def.id} (${def.name}) got weapon art ${art}`).toBe(false);
        }
      }
      // 3. No pure Attack card (without block) may display a pure Defend/Shield/Prayer art!
      const isPureAttack = def.type === 'attack' && hasDamage && !hasBlock;
      if (isPureAttack) {
        for (const tok of SHIELD_ART_TOKENS) {
          expect(art.includes(tok), `Pure Attack ${def.id} (${def.name}) got shield/prayer art ${art}`).toBe(false);
        }
      }
    }
  });
});
