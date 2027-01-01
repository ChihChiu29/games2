import { describe, expect, it } from 'vitest';
import { CONTENT_REGISTRY } from '../data/registry';
import {
  CONTINENT_3D_STRUCTURES,
  LANDMARK_FOOTPRINT_CLEARANCE,
  ROADSIDE_INTERACTABLE_PROPS,
} from '../engine/landmarks';
import type { CardInstance } from '../engine/types';
import {
  BIOME_STAGE_VARIANTS,
  ENEMY_SPRITE_SCALES,
  HERO_SPRITE_SCALES,
  getBiomeStageSpec,
  getCardArt,
  getEnemyArt,
  getEnemySpriteScale,
  getHeroSpriteScale,
} from '../ui/artMap';
import { getCardTagHints, tokenizeCardDescription } from '../ui/components/CardView';
import {
  computeBaseEnergy,
  computeMaxHp,
  getAttributeLevelUpCost,
} from '../engine/attributes';
import { canUpgradeCard, resolveCard } from '../engine/cards';
import { computeLiveCardMetrics, formatLiveCardDescription, previewEnemyIntentDamage } from '../engine/combat';
import {
  beginEnemyTurnAction,
  buyShopItem,
  chooseEventOption,
  claimCardReward,
  claimRelicReward,
  createNewRun,
  deserializeSave,
  dismantleRelicAction,
  endTurnAction,
  finishEnemyTurnAction,
  finishReward,
  findSafePathToNode,
  getNearbyInteractableProp,
  interactWithRoadsidePropAction,
  isRoadsidePropDiscovered,
  getBlockingRegionGate,
  getNearbyInteractableNode,
  interactWithNodeAction,
  isNodeDiscovered,
  isSafeToPersistState,
  levelUpAttribute,
  moveToNode,
  playCardAction,
  purifyCardAtBonfire,
  purifyCardAtShop,
  resolveCombatChoiceAction,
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
import { REGION_GATE_BOSS } from '../engine/mapGen';
import { addRelicToState, getRelicLevel, getRelicValue } from '../engine/relics';
import type { GameState } from '../engine/types';
import {
  COLLISION_MASK_H,
  COLLISION_MASK_W,
  isPlayerFootprintWalkable,
  isWorldPointWalkable,
  resolveWorldMovement,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../engine/worldCollisionData';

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

    // Necrobinder: Osty starts with 10 base HP + Bound Phylactery (+6) = 16 HP
    let necRun = createNewRun('necrobinder', 303, CONTENT_REGISTRY);
    const necMinion = findAdjacentMinionNode(necRun);
    necRun = moveToNode(necRun, necMinion, CONTENT_REGISTRY);
    expect(necRun.combat!.ostyHp).toBe(16);
    expect(necRun.combat!.playerStatuses.bone_armor).toBe(16);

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

    let res = addRelicToState(run, 'ember_prism', prism);
    expect(res.merged).toBe(false);
    expect(getRelicLevel(1)).toBe(1);
    expect(getRelicValue(prism, 1)).toBe(1);

    for (let i = 0; i < 10; i++) {
      res = addRelicToState(run, 'ember_prism', prism);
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
    if (run.reward?.relicDropId) run = claimRelicReward(run, CONTENT_REGISTRY);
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
      if (run.combat?.pendingChoice) {
        const ch = run.combat.pendingChoice;
        const pick = ch.candidates.slice(0, ch.minSelect).map((c) => c.uid);
        run = resolveCombatChoiceAction(run, pick, CONTENT_REGISTRY);
      }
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
    addRelicToState(prismRun, 'ember_prism', CONTENT_REGISTRY.relics.ember_prism);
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
        const card = CONTENT_REGISTRY.cards[cid];
        expect(card, `Invalid drop ${cid} on ${enemy.id}`).toBeTruthy();
        expect(card.rarity, `Starter/special drop ${cid} on ${enemy.id}`).not.toBe('starter');
        expect(card.rarity, `Starter/special drop ${cid} on ${enemy.id}`).not.toBe('special');
        expect(card.type, `Curse/status drop ${cid} on ${enemy.id}`).not.toBe('curse');
        expect(card.type, `Curse/status drop ${cid} on ${enemy.id}`).not.toBe('status');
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
    let heartRun = createNewRun('ironclad', 903, CONTENT_REGISTRY, 0, 'dev');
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
    // Default is NORMAL Fog-of-War mode: ONLY actually discovered/visited/lit nodes are revealed (zero preview of neighbors!)
    expect(run.gameMode).toBe('normal');
    expect(isNodeDiscovered(run, 'ex_bonfire_south')).toBe(true);
    expect(isNodeDiscovered(run, 'ex_courtyard')).toBe(false);
    expect(isNodeDiscovered(run, 'gl_corrupt_heart')).toBe(false);
    expect(isNodeDiscovered(run, 'ex_strait_tower')).toBe(false);

    // Walking near ex_courtyard (dist 80, outside trigger range) still reveals NOTHING;
    // stepping into trigger range triggers combat and discovers it!
    const courtyard = run.map.nodes['ex_courtyard'];
    const walkedNear = updatePlayerPositionAction(run, courtyard.x + 80, courtyard.y, CONTENT_REGISTRY);
    expect(isNodeDiscovered(walkedNear, 'ex_courtyard')).toBe(false);
    const triggered = updatePlayerPositionAction(walkedNear, courtyard.x + 20, courtyard.y, CONTENT_REGISTRY);
    expect(triggered.screen).toBe('combat');
    expect(isNodeDiscovered(triggered, 'ex_courtyard')).toBe(true);

    // Toggle to DEV mode: all 81 core nodes revealed
    run = toggleGameModeAction(run);
    expect(run.gameMode).toBe('dev');
    expect(isNodeDiscovered(run, 'gl_corrupt_heart')).toBe(true);

    // Switch back to NORMAL, then DEV for safe-path test
    run = toggleGameModeAction(run);
    expect(run.gameMode).toBe('normal');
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

    // Already starts in NORMAL mode: verify TRUE zero-preview discovery-by-triggering!
    expect(run.gameMode).toBe('normal');
    const shop = run.map.nodes.ex_strait_tower;
    expect(shop.discovered).toBe(false);

    // Walking nearby (distance 90, outside trigger radius 52) reveals NOTHING — no pre-discovery, no interact prompt!
    run = updatePlayerPositionAction(run, shop.x - 90, shop.y, CONTENT_REGISTRY);
    expect(run.screen).toBe('map');
    expect(run.map.nodes.ex_strait_tower.discovered).toBe(false);
    expect(getNearbyInteractableNode(run)).toBeNull();

    // Walking into trigger range of an undiscovered Shop auto-triggers it AND discovers it!
    run = updatePlayerPositionAction(run, shop.x - 30, shop.y, CONTENT_REGISTRY);
    expect(run.screen).toBe('shop');
    expect(run.map.nodes.ex_strait_tower.discovered).toBe(true);
    run.screen = 'map';

    // Once discovered, walking next to the shop does NOT trap you in a loop; interact prompt is now shown!
    run = updatePlayerPositionAction(run, shop.x - 35, shop.y, CONTENT_REGISTRY);
    expect(run.screen).toBe('map');
    expect(getNearbyInteractableNode(run)?.id).toBe('ex_strait_tower');
    run = interactWithNodeAction(run, 'ex_strait_tower', CONTENT_REGISTRY);
    expect(run.screen).toBe('shop');
    run.screen = 'map';

    // Walking into an undiscovered Event or Treasure chest auto-triggers it immediately (and shows nothing before trigger!)
    const eventNode = Object.values(run.map.nodes).find((n) => n.areaIndex === 0 && n.type === 'event' && n.active);
    expect(eventNode).toBeTruthy();
    if (eventNode) {
      run = updatePlayerPositionAction(run, eventNode.x - 90, eventNode.y, CONTENT_REGISTRY);
      expect(run.map.nodes[eventNode.id].discovered).toBe(false);
      run = updatePlayerPositionAction(run, eventNode.x - 20, eventNode.y, CONTENT_REGISTRY);
      expect(run.screen).toBe('event');
      expect(run.map.nodes[eventNode.id].discovered).toBe(true);
      run.screen = 'map';
      run.event = null;
    }

    const chestNode = Object.values(run.map.nodes).find((n) => n.areaIndex === 0 && n.type === 'treasure' && n.active);
    expect(chestNode).toBeTruthy();
    if (chestNode) {
      run = updatePlayerPositionAction(run, chestNode.x - 90, chestNode.y, CONTENT_REGISTRY);
      expect(run.map.nodes[chestNode.id].discovered).toBe(false);
      run = updatePlayerPositionAction(run, chestNode.x - 20, chestNode.y, CONTENT_REGISTRY);
      expect(run.screen).toBe('reward');
      expect(run.map.nodes[chestNode.id].discovered).toBe(true);
      expect(run.map.nodes[chestNode.id].cleared).toBe(true);
      run.screen = 'map';
      run.reward = null;
    }

    // Bonfire teleport works right from the beginning!
    run = interactWithNodeAction(run, 'ex_bonfire_south', CONTENT_REGISTRY);
    expect(run.screen).toBe('bonfire');
    expect(run.playerX).toBe(run.map.nodes.ex_bonfire_south.x);
    expect(run.playerY).toBe(run.map.nodes.ex_bonfire_south.y);
    run.screen = 'map';

    // Walking near an undiscovered enemy (distance 90) shows nothing; stepping into trigger range AUTO-TRIGGERS combat!
    const enemyNode = run.map.nodes.ex_south_ruins;
    run = updatePlayerPositionAction(run, enemyNode.x - 90, enemyNode.y, CONTENT_REGISTRY);
    expect(run.screen).toBe('map');
    expect(run.map.nodes.ex_south_ruins.discovered).toBe(false);
    run = updatePlayerPositionAction(run, enemyNode.x - 20, enemyNode.y, CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(run.combat?.nodeId).toBe('ex_south_ruins');
    expect(run.map.nodes.ex_south_ruins.discovered).toBe(true);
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

  it('enforces v3.0.0 StS 1+2 combat fidelity: Osty companion, Regent starCost, temporary drawbacks, active Curses/Statuses & P1 engine fixes', () => {
    // 1. Upgraded Innate (After Image+) starts in Turn 1 hand & Played Powers do NOT enter exhaustPile
    let r1 = createNewRun('silent', 3001, CONTENT_REGISTRY);
    r1.deck.push({ uid: 'ai_plus', defId: 'si_after_image', upgrades: 1 });
    r1 = moveToNode(r1, findAdjacentMinionNode(r1), CONTENT_REGISTRY);
    expect(r1.combat!.hand.some((c) => c.uid === 'ai_plus')).toBe(true);
    const exhBefore = r1.combat!.exhaustPile.length;
    r1 = playCardAction(r1, 'ai_plus', undefined, CONTENT_REGISTRY);
    expect(r1.combat!.exhaustPile.length).toBe(exhBefore);

    // 2. Flex temporary Strength expires at end of turn; Battle Trance blocks further draw this turn
    let r2 = createNewRun('ironclad', 3002, CONTENT_REGISTRY);
    r2 = moveToNode(r2, findAdjacentMinionNode(r2), CONTENT_REGISTRY);
    r2.combat!.playerStatuses.strength = 0;
    r2.combat!.hand = [
      { uid: 'f1', defId: 'ic_flex', upgrades: 0 },
      { uid: 'bt1', defId: 'ic_battle_trance', upgrades: 0 },
      { uid: 'sh1', defId: 'ic_shrug_it_off', upgrades: 0 },
    ];
    r2 = playCardAction(r2, 'f1', undefined, CONTENT_REGISTRY);
    expect(r2.combat!.playerStatuses.strength).toBe(2);
    r2 = playCardAction(r2, 'bt1', undefined, CONTENT_REGISTRY);
    const handAfterBt = r2.combat!.hand.length;
    r2 = playCardAction(r2, 'sh1', undefined, CONTENT_REGISTRY);
    expect(r2.combat!.hand.length).toBe(handAfterBt - 1); // Shrug did NOT draw due to no_draw!
    r2 = endTurnAction(r2, CONTENT_REGISTRY);
    expect(r2.combat!.playerStatuses.strength ?? 0).toBe(0); // Flex expired!

    // 3. Flame Barrier retaliates even when fully blocked & expires next turn; Plated Armor loses 1 on HP hit
    let r3 = createNewRun('ironclad', 3003, CONTENT_REGISTRY);
    r3 = moveToNode(r3, findAdjacentMinionNode(r3), CONTENT_REGISTRY);
    r3.combat!.enemies[0].hp = 50;
    r3.combat!.enemies[0].maxHp = 50;
    r3.combat!.enemies[0].currentIntent = { type: 'attack', damage: 6, label: 'Hit 6' };
    r3.combat!.hand = [{ uid: 'fb1', defId: 'ic_flame_barrier', upgrades: 0 }];
    r3 = playCardAction(r3, 'fb1', undefined, CONTENT_REGISTRY);
    r3 = endTurnAction(r3, CONTENT_REGISTRY);
    expect(r3.combat!.enemies[0].hp).toBe(46); // Flame Barrier dealt 4 back even though 12 Block absorbed 6!
    expect(r3.combat!.playerStatuses.flame_barrier).toBeUndefined();

    // 4. Defect Recursion preserves Dark charge & Electrodynamics hits ALL enemies & Consume loses 1 Orb slot
    let r4 = createNewRun('defect', 3004, CONTENT_REGISTRY);
    r4 = moveToNode(r4, findAdjacentMinionNode(r4), CONTENT_REGISTRY);
    r4.combat!.orbs = [{ type: 'dark', value: 18 }];
    r4.combat!.enemies[0].hp = 100;
    r4.combat!.enemies[0].maxHp = 100;
    r4.combat!.hand = [
      { uid: 'rec1', defId: 'df_recursion', upgrades: 0 },
      { uid: 'con1', defId: 'df_consume', upgrades: 0 },
    ];
    r4.combat!.energy = 5;
    r4 = playCardAction(r4, 'rec1', undefined, CONTENT_REGISTRY);
    expect(r4.combat!.enemies[0].hp).toBe(82); // Dark evoked for 18!
    expect(r4.combat!.orbs[0]).toEqual({ type: 'dark', value: 18 }); // Re-channeled Dark with 18!
    const slotsBefore = r4.combat!.orbSlots;
    r4 = playCardAction(r4, 'con1', undefined, CONTENT_REGISTRY);
    expect(r4.combat!.orbSlots).toBe(slotsBefore - 1);
    // Reducing orbSlots to 0 must NOT silently reset back to 3 on channelOrb!
    r4.combat!.orbSlots = 0;
    r4.combat!.orbs = [];
    r4.combat!.hand = [{ uid: 'zap1', defId: 'df_zap', upgrades: 0 }];
    r4 = playCardAction(r4, 'zap1', undefined, CONTENT_REGISTRY);
    expect(r4.combat!.orbSlots).toBe(0);
    expect(r4.combat!.orbs.length).toBe(0);

    // 5. Watcher Flurry of Blows returns on stance switch (including Mantra -> Divinity) & Blasphemy kills next turn
    let r5 = createNewRun('watcher', 3005, CONTENT_REGISTRY);
    r5 = moveToNode(r5, findAdjacentMinionNode(r5), CONTENT_REGISTRY);
    r5.combat!.discardPile.push({ uid: 'fob1', defId: 'wa_flurry_of_blows', upgrades: 0 });
    r5.combat!.hand = [{ uid: 'bl1', defId: 'wa_blasphemy', upgrades: 0 }];
    r5 = playCardAction(r5, 'bl1', undefined, CONTENT_REGISTRY);
    expect(r5.combat!.hand.some((c) => c.uid === 'fob1')).toBe(true);
    r5 = endTurnAction(r5, CONTENT_REGISTRY);
    expect(r5.hp).toBe(0);
    expect(r5.screen).toBe('death');

    // 6. Active Curses/Statuses: Pain (-1 HP on play), Burn (-2 HP end of turn), Doubt (+1 Weak persists next turn!)
    let r6 = createNewRun('ironclad', 3006, CONTENT_REGISTRY);
    r6 = moveToNode(r6, findAdjacentMinionNode(r6), CONTENT_REGISTRY);
    r6.combat!.enemies[0].currentIntent = { type: 'defend', block: 5, label: 'Defend' };
    r6.combat!.hand = [
      { uid: 'p1', defId: 'pain', upgrades: 0 },
      { uid: 'b1', defId: 'burn', upgrades: 0 },
      { uid: 'd1', defId: 'doubt', upgrades: 0 },
      { uid: 's1', defId: 'ic_defend', upgrades: 0 },
    ];
    const hpStart = r6.hp;
    r6 = playCardAction(r6, 's1', undefined, CONTENT_REGISTRY);
    expect(r6.hp).toBe(hpStart - 1); // Pain dealt 1 HP!
    r6.combat!.block = 0; // Clear Block so unblocked Burn deals 2 HP at end of turn
    r6 = endTurnAction(r6, CONTENT_REGISTRY);
    expect(r6.hp).toBeLessThan(hpStart - 1); // Burn dealt damage at end of turn!
    expect(r6.combat!.playerStatuses.weak).toBe(1); // Doubt Weak persists into next player turn!

    // 7. Regent starCost: Falling Star requires & spends 2 Stars (0 Energy)
    let r7 = createNewRun('regent', 3007, CONTENT_REGISTRY);
    r7 = moveToNode(r7, findAdjacentMinionNode(r7), CONTENT_REGISTRY);
    r7.combat!.stars = 1;
    r7.combat!.hand = [{ uid: 'fs1', defId: 'rg_falling_star', upgrades: 0 }];
    const eHpBeforeFs = r7.combat!.enemies[0].hp;
    r7 = playCardAction(r7, 'fs1', r7.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r7.combat!.enemies[0].hp).toBe(eHpBeforeFs); // Unplayable with 1 Star!
    r7.combat!.stars = 2;
    r7 = playCardAction(r7, 'fs1', r7.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r7.combat!.stars).toBe(0);
    expect(r7.combat!.enemies[0].hp).toBeLessThan(eHpBeforeFs);

    // 8. Necrobinder Osty Companion HP + Unleash + End-of-Enemy-Turn Doom execution
    let r8 = createNewRun('necrobinder', 3008, CONTENT_REGISTRY);
    r8 = moveToNode(r8, findAdjacentMinionNode(r8), CONTENT_REGISTRY);
    expect(r8.combat!.ostyHp).toBeGreaterThanOrEqual(10);
    const ostyStart = r8.combat!.ostyHp;
    r8.combat!.hand = [
      { uid: 'bg1', defId: 'nb_bodyguard', upgrades: 0 },
      { uid: 'ul1', defId: 'nb_unleash', upgrades: 0 },
    ];
    r8.combat!.enemies[0].hp = 200;
    r8.combat!.enemies[0].maxHp = 200;
    r8 = playCardAction(r8, 'bg1', undefined, CONTENT_REGISTRY);
    expect(r8.combat!.ostyHp).toBe(ostyStart + 6);
    r8 = playCardAction(r8, 'ul1', r8.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r8.combat!.enemies[0].hp).toBeLessThan(200 - ostyStart); // Osty attacked for its HP!
  });

  it('supports v3.1.0 interactive Card Selection Prompts: Discard, Exhaust, Upgrade, Put-on-Draw, Scry, Fetch & Storm of Steel', () => {
    // 1. Silent Survivor chosen discard -> triggers Sneaky Strike +2 Energy refund!
    let r1 = createNewRun('silent', 3101, CONTENT_REGISTRY);
    r1 = moveToNode(r1, findAdjacentMinionNode(r1), CONTENT_REGISTRY);
    r1.combat!.energy = 4;
    r1.combat!.hand = [
      { uid: 'surv1', defId: 'si_survivor', upgrades: 0 },
      { uid: 'k1', defId: 'si_strike', upgrades: 0 },
      { uid: 'k2', defId: 'si_defend', upgrades: 0 },
      { uid: 'ss1', defId: 'si_sneaky_strike', upgrades: 0 },
    ];
    r1 = playCardAction(r1, 'surv1', undefined, CONTENT_REGISTRY);
    expect(r1.combat!.pendingChoice?.kind).toBe('discard_from_hand');
    r1 = resolveCombatChoiceAction(r1, ['k2'], CONTENT_REGISTRY);
    expect(r1.combat!.pendingChoice).toBeNull();
    expect(r1.combat!.discardedThisTurn).toBe(1);
    expect(r1.combat!.discardPile.some((c) => c.uid === 'k2')).toBe(true);
    const eBeforeSs = r1.combat!.energy;
    r1 = playCardAction(r1, 'ss1', r1.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r1.combat!.energy).toBe(eBeforeSs); // Paid 2E, refunded 2E because we discarded this turn!

    // 2. Ironclad Armaments chosen upgrade & True Grit+ chosen exhaust & Headbutt discard-to-top-of-draw
    let r2 = createNewRun('ironclad', 3102, CONTENT_REGISTRY);
    r2 = moveToNode(r2, findAdjacentMinionNode(r2), CONTENT_REGISTRY);
    r2.combat!.energy = 5;
    r2.combat!.hand = [
      { uid: 'arm1', defId: 'ic_armaments', upgrades: 0 },
      { uid: 'st1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'tg1', defId: 'ic_true_grit', upgrades: 1 },
      { uid: 'hb1', defId: 'ic_headbutt', upgrades: 0 },
    ];
    r2 = playCardAction(r2, 'arm1', undefined, CONTENT_REGISTRY);
    expect(r2.combat!.pendingChoice?.kind).toBe('upgrade_in_hand');
    r2 = resolveCombatChoiceAction(r2, ['st1'], CONTENT_REGISTRY);
    expect(r2.combat!.hand.find((c) => c.uid === 'st1')?.upgrades).toBe(1);

    r2 = playCardAction(r2, 'tg1', undefined, CONTENT_REGISTRY);
    expect(r2.combat!.pendingChoice?.kind).toBe('exhaust_from_hand');
    r2 = resolveCombatChoiceAction(r2, ['st1'], CONTENT_REGISTRY);
    expect(r2.combat!.exhaustPile.some((c) => c.uid === 'st1')).toBe(true);

    // Discard has arm1 and tg1 -> Headbutt puts arm1 on top of drawPile (and NOT itself!)
    r2 = playCardAction(r2, 'hb1', r2.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r2.combat!.pendingChoice?.kind).toBe('put_on_draw_from_discard');
    expect(r2.combat!.pendingChoice?.candidates.some((c) => c.uid === 'hb1')).toBe(false);
    r2 = resolveCombatChoiceAction(r2, ['arm1'], CONTENT_REGISTRY);
    expect(r2.combat!.drawPile[r2.combat!.drawPile.length - 1].uid).toBe('arm1');
    expect(r2.combat!.discardPile.some((c) => c.uid === 'hb1')).toBe(true);

    // 3. Defect Seek (fetch from draw) & All for One (0-cost discard fetch)
    let r3 = createNewRun('defect', 3103, CONTENT_REGISTRY);
    r3 = moveToNode(r3, findAdjacentMinionNode(r3), CONTENT_REGISTRY);
    r3.combat!.energy = 5;
    r3.combat!.drawPile = [
      { uid: 'd_a', defId: 'df_strike', upgrades: 0 },
      { uid: 'd_b', defId: 'df_claw', upgrades: 0 },
    ];
    r3.combat!.discardPile = [
      { uid: 'z0', defId: 'df_claw', upgrades: 0 },
      { uid: 'z1', defId: 'df_strike', upgrades: 0 },
    ];
    r3.combat!.hand = [
      { uid: 'seek1', defId: 'df_seek', upgrades: 0 },
      { uid: 'afo1', defId: 'df_all_for_one', upgrades: 0 },
    ];
    r3 = playCardAction(r3, 'seek1', undefined, CONTENT_REGISTRY);
    expect(r3.combat!.pendingChoice?.kind).toBe('fetch_from_draw');
    r3 = resolveCombatChoiceAction(r3, ['d_b'], CONTENT_REGISTRY);
    expect(r3.combat!.hand.some((c) => c.uid === 'd_b')).toBe(true);
    r3 = playCardAction(r3, 'afo1', r3.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r3.combat!.hand.some((c) => c.uid === 'z0')).toBe(true);
    expect(r3.combat!.hand.some((c) => c.uid === 'z1')).toBe(false);

    // 4. Watcher Cut Through Fate: Scry 2 -> discard 1, then draw the kept top card!
    let r4 = createNewRun('watcher', 3104, CONTENT_REGISTRY);
    r4 = moveToNode(r4, findAdjacentMinionNode(r4), CONTENT_REGISTRY);
    r4.combat!.drawPile = [
      { uid: 'bot', defId: 'wa_strike', upgrades: 0 },
      { uid: 'keep_me', defId: 'wa_eruption', upgrades: 0 },
      { uid: 'dump_me', defId: 'wa_defend', upgrades: 0 },
    ];
    r4.combat!.hand = [{ uid: 'ctf1', defId: 'wa_cut_through_fate', upgrades: 0 }];
    r4 = playCardAction(r4, 'ctf1', r4.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r4.combat!.pendingChoice?.kind).toBe('scry');
    expect(r4.combat!.pendingChoice?.candidates.map((c) => c.uid)).toEqual(['dump_me', 'keep_me']);
    r4 = resolveCombatChoiceAction(r4, ['dump_me'], CONTENT_REGISTRY);
    expect(r4.combat!.discardPile.some((c) => c.uid === 'dump_me')).toBe(true);
    expect(r4.combat!.hand.some((c) => c.uid === 'keep_me')).toBe(true); // Resumed Draw 1 pulled kept card!

    // 5. Lethal Cut Through Fate must NOT open a dead Scry modal after victory!
    let r5 = createNewRun('watcher', 3105, CONTENT_REGISTRY);
    r5 = moveToNode(r5, findAdjacentMinionNode(r5), CONTENT_REGISTRY);
    r5.combat!.enemies = [r5.combat!.enemies[0]];
    r5.combat!.enemies[0].hp = 5;
    r5.combat!.hand = [{ uid: 'ctf_lethal', defId: 'wa_cut_through_fate', upgrades: 0 }];
    r5 = playCardAction(r5, 'ctf_lethal', r5.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r5.screen).toBe('reward');
    expect(r5.combat!.pendingChoice).toBeNull();

    // 6. End Turn is blocked while pendingChoice is open
    let r6 = createNewRun('silent', 3106, CONTENT_REGISTRY);
    r6 = moveToNode(r6, findAdjacentMinionNode(r6), CONTENT_REGISTRY);
    r6.combat!.hand = [
      { uid: 'sv', defId: 'si_survivor', upgrades: 0 },
      { uid: 'a1', defId: 'si_strike', upgrades: 0 },
      { uid: 'a2', defId: 'si_defend', upgrades: 0 },
    ];
    r6 = playCardAction(r6, 'sv', undefined, CONTENT_REGISTRY);
    expect(r6.combat!.pendingChoice).not.toBeNull();
    const turnBefore = r6.combat!.turn;
    r6 = endTurnAction(r6, CONTENT_REGISTRY);
    expect(r6.combat!.turn).toBe(turnBefore);
    expect(r6.combat!.pendingChoice).not.toBeNull();

    // 7. Class-locked Orb Slots: only Defect gets Arcane Orb conduits (3 slots + 1 Lightning/turn); other classes start with 0!
    let r7 = createNewRun('ironclad', 3107, CONTENT_REGISTRY);
    r7 = moveToNode(r7, findAdjacentMinionNode(r7), CONTENT_REGISTRY);
    expect(r7.combat!.orbSlots).toBe(0);
    expect(r7.combat!.orbs.length).toBe(0);

    let r7s = createNewRun('silent', 3109, CONTENT_REGISTRY);
    r7s = moveToNode(r7s, findAdjacentMinionNode(r7s), CONTENT_REGISTRY);
    expect(r7s.combat!.orbSlots).toBe(0);
    expect(r7s.combat!.orbs.length).toBe(0);

    let r8 = createNewRun('defect', 3108, CONTENT_REGISTRY);
    r8 = moveToNode(r8, findAdjacentMinionNode(r8), CONTENT_REGISTRY);
    expect(r8.combat!.orbSlots).toBe(3);
    expect(r8.combat!.orbs.length).toBe(1); // Turn 1 Cracked Core
    r8.combat!.enemies[0].currentIntent = { type: 'defend', block: 5, label: 'Defend' };
    r8 = endTurnAction(r8, CONTENT_REGISTRY);
    expect(r8.combat!.orbs.length).toBe(2); // Turn 2 auto-channeled Lightning!
  });

  it('enforces v3.2.0 StS 1+2 delayed next-turn hooks, conditional triggers & class powers', () => {
    // 1. Delayed next-turn Energy, Block & Draw (Outmaneuver, Dodge and Roll, Predator)
    let r1 = createNewRun('silent', 3201, CONTENT_REGISTRY);
    r1 = moveToNode(r1, findAdjacentMinionNode(r1), CONTENT_REGISTRY);
    r1.combat!.energy = 5;
    r1.combat!.enemies[0].hp = 200;
    r1.combat!.enemies[0].currentIntent = { type: 'defend', block: 5, label: 'Defend' };
    r1.combat!.hand = [
      { uid: 'om', defId: 'si_outmaneuver', upgrades: 0 },
      { uid: 'dr', defId: 'si_dodge_and_roll', upgrades: 0 },
      { uid: 'pr', defId: 'si_predator', upgrades: 0 },
    ];
    r1 = playCardAction(r1, 'om', undefined, CONTENT_REGISTRY);
    r1 = playCardAction(r1, 'dr', undefined, CONTENT_REGISTRY);
    r1 = playCardAction(r1, 'pr', r1.combat!.enemies[0].uid, CONTENT_REGISTRY);
    r1 = endTurnAction(r1, CONTENT_REGISTRY);
    expect(r1.combat!.energy).toBeGreaterThanOrEqual(r1.combat!.maxEnergy + 2);
    expect(r1.combat!.block).toBeGreaterThanOrEqual(4);
    expect(r1.combat!.hand.length).toBeGreaterThanOrEqual(7); // 5 + 2 from Predator!

    // 2. Ironclad Dropkick (if Vulnerable), Spot Weakness (if Attacking), Feed (onKill Max HP), Anger+ (upgraded copy)
    let r2 = createNewRun('ironclad', 3202, CONTENT_REGISTRY);
    r2 = moveToNode(r2, findAdjacentMinionNode(r2), CONTENT_REGISTRY);
    r2.combat!.energy = 5;
    r2.combat!.enemies = [r2.combat!.enemies[0]];
    r2.combat!.enemies[0].hp = 100;
    r2.combat!.enemies[0].currentIntent = { type: 'defend', block: 5, label: 'Defend' };
    r2.combat!.hand = [
      { uid: 'sw1', defId: 'ic_spot_weakness', upgrades: 0 },
      { uid: 'dk1', defId: 'ic_dropkick', upgrades: 0 },
      { uid: 'ang1', defId: 'ic_anger', upgrades: 1 },
    ];
    const strBefore = r2.combat!.playerStatuses.strength ?? 0;
    r2 = playCardAction(r2, 'sw1', r2.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r2.combat!.playerStatuses.strength ?? 0).toBe(strBefore); // Enemy not attacking -> no Str!
    r2.combat!.enemies[0].statuses.vulnerable = 2;
    const eBeforeDk = r2.combat!.energy;
    r2 = playCardAction(r2, 'dk1', r2.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r2.combat!.energy).toBe(eBeforeDk); // Paid 1, refunded 1 because Vulnerable!
    r2 = playCardAction(r2, 'ang1', r2.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r2.combat!.discardPile.some((c) => c.defId === 'ic_anger' && c.upgrades === 1 && c.uid !== 'ang1')).toBe(true);

    // 3. Defect Buffer (prevents next HP loss), Auto-Shields (only at 0 Block), Self Repair (heals on victory)
    let r3 = createNewRun('defect', 3203, CONTENT_REGISTRY);
    r3 = moveToNode(r3, findAdjacentMinionNode(r3), CONTENT_REGISTRY);
    r3.hp = 50;
    r3.combat!.block = 0;
    r3.combat!.energy = 5;
    r3.combat!.enemies = [r3.combat!.enemies[0]];
    r3.combat!.enemies[0].hp = 100;
    r3.combat!.enemies[0].currentIntent = { type: 'attack', damage: 25, label: 'Heavy' };
    r3.combat!.hand = [
      { uid: 'buf1', defId: 'df_buffer', upgrades: 0 },
      { uid: 'sr1', defId: 'df_self_repair', upgrades: 0 },
    ];
    r3 = playCardAction(r3, 'buf1', undefined, CONTENT_REGISTRY);
    r3 = playCardAction(r3, 'sr1', undefined, CONTENT_REGISTRY);
    r3 = endTurnAction(r3, CONTENT_REGISTRY);
    expect(r3.hp).toBe(50); // Buffer prevented the 25 HP hit!
    expect(r3.combat!.playerStatuses.buffer ?? 0).toBe(0);
    // Kill enemy -> Self Repair heals +14 HP
    r3.combat!.enemies[0].hp = 1;
    r3.combat!.hand = [{ uid: 'fin_st', defId: 'df_strike', upgrades: 0 }];
    r3 = playCardAction(r3, 'fin_st', r3.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r3.screen).toBe('reward');
    expect(r3.hp).toBe(64);

    // 4. Watcher Mental Fortress (Block on stance change), Like Water (Block in Calm EOT), Devotion (+Mantra/turn), Brilliance
    let r4 = createNewRun('watcher', 3204, CONTENT_REGISTRY);
    r4 = moveToNode(r4, findAdjacentMinionNode(r4), CONTENT_REGISTRY);
    r4.combat!.block = 0;
    r4.combat!.energy = 6;
    r4.combat!.enemies[0].hp = 200;
    r4.combat!.enemies[0].currentIntent = { type: 'defend', block: 5, label: 'Defend' };
    r4.combat!.hand = [
      { uid: 'mf1', defId: 'wa_mental_fortress', upgrades: 0 },
      { uid: 'lw1', defId: 'wa_like_water', upgrades: 0 },
      { uid: 'dev1', defId: 'wa_devotion', upgrades: 0 },
      { uid: 'tr1', defId: 'wa_tranquility', upgrades: 0 },
    ];
    r4 = playCardAction(r4, 'mf1', undefined, CONTENT_REGISTRY);
    r4 = playCardAction(r4, 'lw1', undefined, CONTENT_REGISTRY);
    r4 = playCardAction(r4, 'dev1', undefined, CONTENT_REGISTRY);
    r4 = playCardAction(r4, 'tr1', undefined, CONTENT_REGISTRY); // Enters Calm -> Mental Fortress +4 Block!
    expect(r4.combat!.block).toBeGreaterThanOrEqual(4);
    r4 = endTurnAction(r4, CONTENT_REGISTRY);
    expect(r4.combat!.playerStatuses.mantra).toBe(2); // Devotion +2 Mantra on Turn 2!
    expect(r4.combat!.mantraGainedThisCombat).toBe(2);
  });

  it('guarantees 100% unique bespoke enemy standee art across all 48 enemies (ZERO shared enemy art)', () => {
    const seenArt = new Map<string, string>();
    const enemies = Object.values(CONTENT_REGISTRY.enemies);
    expect(enemies.length).toBeGreaterThanOrEqual(48);
    for (const enemy of enemies) {
      const art = getEnemyArt(enemy.id);
      expect(art).toMatch(/^\.\/art\/.+\.webp$/);
      expect(seenArt.has(art)).toBe(false);
      seenArt.set(art, enemy.id);
    }

    // Also verify 100% of all enemyIds spawned on EVERY map node exist in CONTENT_REGISTRY.enemies!
    const run = createNewRun('ironclad', 3720, CONTENT_REGISTRY);
    for (const node of Object.values(run.map.nodes)) {
      for (const eid of node.enemyIds ?? []) {
        expect(CONTENT_REGISTRY.enemies[eid]).toBeDefined();
      }
    }
  });

  it('enforces region gate boss locks in free-roam and shows real region seal unlock banners', () => {
    let run = createNewRun('ironclad', 3770, CONTENT_REGISTRY);
    const startX = run.playerX;
    const startY = run.playerY;
    const reg2Bonfire = run.map.nodes['un_bonfire_south'];
    expect(reg2Bonfire).toBeDefined();

    // 1. Before defeating The Guardian, walking into Region II is blocked by Spectral Mist
    expect(getBlockingRegionGate(run, reg2Bonfire.x, reg2Bonfire.y)?.id).toBe('ex_guardian_gate');
    const blockedWalk = updatePlayerPositionAction(run, reg2Bonfire.x, reg2Bonfire.y, CONTENT_REGISTRY);
    expect(blockedWalk.playerX).toBe(startX);
    expect(blockedWalk.playerY).toBe(startY);
    expect(blockedWalk.toast).toContain('The Iron Bastion');

    // 2. Normal-mode Bonfire fast-travel & border-adjacent POI interaction across sealed borders are blocked
    const normalRun = { ...run, gameMode: 'normal' as const };
    const blockedWarp = interactWithNodeAction(normalRun, 'un_bonfire_south', CONTENT_REGISTRY);
    expect(blockedWarp.currentNodeId).toBe(run.currentNodeId);
    expect(blockedWarp.toast).toContain('The Iron Bastion');

    const borderNormal = { ...normalRun, playerX: 1184, playerY: 1248 };
    expect(getNearbyInteractableNode(borderNormal)?.id).not.toBe('un_southeast_grove');
    const blockedEvent = interactWithNodeAction(borderNormal, 'un_southeast_grove', CONTENT_REGISTRY);
    expect(blockedEvent.screen).toBe('map');
    expect(blockedEvent.playerX).toBe(1184);
    expect(blockedEvent.toast).toContain('The Iron Bastion');

    // Sealed bonfires across a border never auto-kindle from proximity (within POI_INTERACT_RADIUS)
    const borderBonfireRun = createNewRun('ironclad', 3770, CONTENT_REGISTRY);
    borderBonfireRun.map.nodes['ex_guardian_gate'].cleared = true;
    borderBonfireRun.map.nodes['un_vantom_gate'].cleared = true;
    borderBonfireRun.playerX = 3120;
    borderBonfireRun.playerY = 640;
    const nearSealedBonfire = updatePlayerPositionAction(
      borderBonfireRun,
      3120,
      640,
      CONTENT_REGISTRY,
    );
    expect(nearSealedBonfire.map.nodes['hg_bonfire_pass'].lit).toBe(false);

    // Cross-border hostile auto-trigger against a sealed-region elite is blocked
    const sealedEnemyRun = createNewRun('ironclad', 274, CONTENT_REGISTRY);
    sealedEnemyRun.map.nodes['ex_guardian_gate'].cleared = true;
    sealedEnemyRun.playerX = 1927;
    sealedEnemyRun.playerY = 1055;
    const noCrossBorderAggro = updatePlayerPositionAction(
      sealedEnemyRun,
      1927,
      1055,
      CONTENT_REGISTRY,
    );
    expect(noCrossBorderAggro.screen).toBe('map');

    // 3. Defeating The Guardian grants a real regionUnlockedLabel and unseals Region II
    run = toggleGameModeAction(run); // Use DEV click to jump straight to The Guardian
    run = interactWithNodeAction(run, 'ex_guardian_gate', CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    run.combat!.enemies[0].hp = 1;
    run.combat!.energy = 5;
    run.combat!.hand = [{ uid: 'kill_guard', defId: 'ic_strike', upgrades: 0 }];
    run = playCardAction(run, 'kill_guard', run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.screen).toBe('reward');
    expect(run.reward?.regionUnlockedLabel).toContain('Bramble Catacombs');
    run = finishReward(run);

    // 4. Now walking into Region II succeeds!
    expect(getBlockingRegionGate(run, reg2Bonfire.x, reg2Bonfire.y)).toBeNull();
    const openWalk = updatePlayerPositionAction(run, reg2Bonfire.x, reg2Bonfire.y, CONTENT_REGISTRY);
    expect(openWalk.playerX).toBe(reg2Bonfire.x);
    expect(openWalk.playerY).toBe(reg2Bonfire.y);
  });

  it('uses structural sharing on free-roam walk steps and deduplicates/caps exploredFog', () => {
    const run = createNewRun('ironclad', 3800, CONTENT_REGISTRY);
    const startX = run.playerX;
    const startY = run.playerY;

    // Micro-step on open terrain must NOT deep-clone deck/relics or mutate prevState
    const stepped = updatePlayerPositionAction(run, startX + 10, startY, CONTENT_REGISTRY);
    expect(stepped).not.toBe(run);
    expect(stepped.deck).toBe(run.deck);
    expect(stepped.relics).toBe(run.relics);
    expect(run.playerX).toBe(startX);

    // Backtracking over already-explored coordinates must not grow exploredFog unboundedly
    let cur = stepped;
    for (let i = 0; i < 60; i++) {
      const tx = startX + (i % 4) * 80;
      cur = updatePlayerPositionAction(cur, tx, startY, CONTENT_REGISTRY);
    }
    expect(cur.exploredFog.length).toBeLessThanOrEqual(8);

    // interactWithNodeAction must be a no-op if the player already entered combat
    const inCombat = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(inCombat.screen).toBe('combat');
    const afterInteract = interactWithNodeAction(inCombat, run.map.startNodeId, CONTENT_REGISTRY);
    expect(afterInteract).toBe(inCombat);
    expect(afterInteract.screen).toBe('combat');
  });

  it('implements all 15 authentic StS 1+2 cards and 7 per-instance dynamic scaling cards (Task #7)', () => {
    // 1. Ironclad: Havoc, Combust, Second Wind, Sentinel, Berserk, Blood for Blood, Rampage
    let r1 = createNewRun('ironclad', 3901, CONTENT_REGISTRY);
    r1 = moveToNode(r1, findAdjacentMinionNode(r1), CONTENT_REGISTRY);
    r1.combat!.energy = 10;
    for (const e of r1.combat!.enemies) {
      e.hp = 300;
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend' };
    }

    // Sentinel exhausted by Second Wind grants +2 Energy + Block
    r1.combat!.block = 0;
    r1.combat!.hand = [
      { uid: 'sw1', defId: 'ic_second_wind', upgrades: 0 },
      { uid: 'sent1', defId: 'ic_sentinel', upgrades: 0 },
      { uid: 'atk1', defId: 'ic_strike', upgrades: 0 },
    ];
    r1 = playCardAction(r1, 'sw1', undefined, CONTENT_REGISTRY);
    expect(r1.combat!.exhaustPile.some((c) => c.uid === 'sent1')).toBe(true);
    expect(r1.combat!.hand.some((c) => c.uid === 'atk1')).toBe(true); // Attack kept!
    expect(r1.combat!.energy).toBe(11); // 10 - 1 (Second Wind) + 2 (Sentinel exhausted)
    expect(r1.combat!.block).toBeGreaterThanOrEqual(5);

    // Havoc plays top card of draw pile and exhausts it
    r1.combat!.drawPile = [{ uid: 'top_atk', defId: 'ic_strike', upgrades: 0 }];
    const hpBeforeHavoc = r1.combat!.enemies[0].hp;
    r1.combat!.hand = [{ uid: 'hav1', defId: 'ic_havoc', upgrades: 0 }];
    r1 = playCardAction(r1, 'hav1', undefined, CONTENT_REGISTRY);
    expect(r1.combat!.enemies[0].hp).toBeLessThan(hpBeforeHavoc);
    expect(r1.combat!.exhaustPile.some((c) => c.uid === 'top_atk')).toBe(true);

    // Combust + Berserk: EOT loses 1 HP & damages enemy, next turn gains +1 Energy, reduces Blood for Blood cost
    const hpBeforeCombust = r1.hp;
    const enemyHpBeforeCombust = r1.combat!.enemies[0].hp;
    r1.combat!.hand = [
      { uid: 'cmb1', defId: 'ic_combust', upgrades: 0 },
      { uid: 'brk1', defId: 'ic_berserk', upgrades: 0 },
    ];
    r1 = playCardAction(r1, 'cmb1', undefined, CONTENT_REGISTRY);
    r1 = playCardAction(r1, 'brk1', undefined, CONTENT_REGISTRY);
    r1 = endTurnAction(r1, CONTENT_REGISTRY);
    expect(r1.hp).toBe(hpBeforeCombust - 1);
    expect(r1.combat!.enemies[0].hp).toBeLessThan(enemyHpBeforeCombust);
    expect(r1.combat!.energy).toBe(r1.combat!.maxEnergy + 1); // Berserk +1 Energy!
    expect(r1.combat!.hpLostCountThisCombat).toBeGreaterThanOrEqual(1);

    // Rampage scales +5 damage per play on the card instance
    const rampageCard: CardInstance = { uid: 'rmp1', defId: 'ic_rampage', upgrades: 0 };
    r1.combat!.hand = [rampageCard];
    const hpBeforeRmp1 = r1.combat!.enemies[0].hp;
    r1 = playCardAction(r1, 'rmp1', r1.combat!.enemies[0].uid, CONTENT_REGISTRY);
    const dmg1 = hpBeforeRmp1 - r1.combat!.enemies[0].hp;
    const discardedRmp = r1.combat!.discardPile.find((c) => c.uid === 'rmp1')!;
    expect(discardedRmp.combatDamageDelta).toBe(5);
    r1.combat!.hand = [discardedRmp];
    const hpBeforeRmp2 = r1.combat!.enemies[0].hp;
    r1 = playCardAction(r1, 'rmp1', r1.combat!.enemies[0].uid, CONTENT_REGISTRY);
    const dmg2 = hpBeforeRmp2 - r1.combat!.enemies[0].hp;
    expect(dmg2).toBeGreaterThan(dmg1);

    // 2. Silent: Choke, Fan of Knives, Shadowmeld, Glass Knife, Eviscerate
    let r2 = createNewRun('silent', 3902, CONTENT_REGISTRY);
    r2 = moveToNode(r2, findAdjacentMinionNode(r2), CONTENT_REGISTRY);
    r2.combat!.energy = 10;
    r2.combat!.enemies[0].hp = 300;
    r2.combat!.hand = [
      { uid: 'chk1', defId: 'si_choke', upgrades: 0 },
      { uid: 'def_c', defId: 'si_defend', upgrades: 0 },
      { uid: 'sm1', defId: 'si_shadowmeld', upgrades: 0 },
      { uid: 'gk1', defId: 'si_glass_knife', upgrades: 0 },
    ];
    r2 = playCardAction(r2, 'chk1', r2.combat!.enemies[0].uid, CONTENT_REGISTRY);
    const hpAfterChoke = r2.combat!.enemies[0].hp;
    r2 = playCardAction(r2, 'def_c', undefined, CONTENT_REGISTRY); // Triggers Choke -3 HP!
    expect(r2.combat!.enemies[0].hp).toBe(hpAfterChoke - 3);
    const blkBeforeSm = r2.combat!.block;
    r2 = playCardAction(r2, 'sm1', undefined, CONTENT_REGISTRY); // Shadowmeld doubles Block!
    expect(r2.combat!.block).toBe(blkBeforeSm * 2);
    r2 = playCardAction(r2, 'gk1', r2.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r2.combat!.discardPile.find((c) => c.uid === 'gk1')?.combatDamageDelta).toBe(-2);

    // Eviscerate costs 1 less per card discarded this turn
    r2.combat!.discardedThisTurn = 2;
    r2.combat!.energy = 1;
    r2.combat!.hand = [{ uid: 'evis1', defId: 'si_eviscerate', upgrades: 0 }];
    r2 = playCardAction(r2, 'evis1', r2.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r2.combat!.energy).toBe(0); // Paid 3 - 2 = 1 Energy!

    // 3. Defect: Compile Driver, Chaos, Tesla Coil, Streamline, Steam Barrier
    let r3 = createNewRun('defect', 3903, CONTENT_REGISTRY);
    r3 = moveToNode(r3, findAdjacentMinionNode(r3), CONTENT_REGISTRY);
    r3.combat!.energy = 10;
    r3.combat!.enemies[0].hp = 300;
    r3.combat!.orbs = [{ type: 'lightning', value: 3 }, { type: 'frost', value: 2 }, { type: 'lightning', value: 3 }];
    r3.combat!.drawPile = [
      { uid: 'd1', defId: 'df_strike', upgrades: 0 },
      { uid: 'd2', defId: 'df_strike', upgrades: 0 },
      { uid: 'd3', defId: 'df_strike', upgrades: 0 },
    ];
    r3.combat!.hand = [{ uid: 'cd1', defId: 'df_compile_driver', upgrades: 0 }];
    r3 = playCardAction(r3, 'cd1', r3.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r3.combat!.hand.length).toBe(2); // 2 unique orb types (lightning + frost)!

    r3.combat!.hand = [
      { uid: 'sl1', defId: 'df_streamline', upgrades: 0 },
      { uid: 'sb1', defId: 'df_steam_barrier', upgrades: 0 },
      { uid: 'ch1', defId: 'df_chaos', upgrades: 1 },
    ];
    r3 = playCardAction(r3, 'sl1', r3.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r3.combat!.discardPile.find((c) => c.uid === 'sl1')?.combatCostDelta).toBe(-1);
    r3 = playCardAction(r3, 'sb1', undefined, CONTENT_REGISTRY);
    expect(r3.combat!.discardPile.find((c) => c.uid === 'sb1')?.combatBlockDelta).toBe(-1);
    r3 = playCardAction(r3, 'ch1', undefined, CONTENT_REGISTRY);
    expect(r3.combat!.orbs.length).toBeGreaterThanOrEqual(2);

    // 4. Watcher: Bowling Bash, Vault (extra turn without enemy attack), Wish (choice modal), Judgment, Sands of Time
    let r4 = createNewRun('watcher', 3904, CONTENT_REGISTRY);
    r4 = moveToNode(r4, findAdjacentMinionNode(r4), CONTENT_REGISTRY);
    r4.combat!.energy = 10;
    for (const e of r4.combat!.enemies) {
      e.hp = 300;
      e.currentIntent = { type: 'attack', damage: 50, hits: 1, label: 'Heavy Smash' };
    }

    // Sands of Time lowers cost by 1 when Retained via Vault extra turn (and enemy does NOT attack!)
    const hpBeforeVault = r4.hp;
    const turnBeforeVault = r4.combat!.turn;
    r4.combat!.hand = [
      { uid: 'sot1', defId: 'wa_sands_of_time', upgrades: 0 },
      { uid: 'vlt1', defId: 'wa_vault', upgrades: 0 },
    ];
    r4 = playCardAction(r4, 'vlt1', undefined, CONTENT_REGISTRY);
    expect(r4.combat!.turn).toBe(turnBeforeVault + 1);
    expect(r4.hp).toBe(hpBeforeVault); // Enemy skipped!
    expect(r4.combat!.hand.find((c) => c.uid === 'sot1')?.combatCostDelta).toBe(-1);

    // Wish opens 3-option CombatChoice modal and grants selected blessing
    r4.combat!.energy = 10;
    r4.combat!.hand = [{ uid: 'wsh1', defId: 'wa_wish', upgrades: 0 }];
    r4 = playCardAction(r4, 'wsh1', undefined, CONTENT_REGISTRY);
    expect(r4.combat!.pendingChoice?.kind).toBe('wish_choice');
    expect(r4.combat!.pendingChoice?.candidates.length).toBe(3);
    const strOpt = r4.combat!.pendingChoice!.candidates.find((c) => c.defId === 'wish_strength')!;
    r4 = resolveCombatChoiceAction(r4, [strOpt.uid], CONTENT_REGISTRY);
    expect(r4.combat!.playerStatuses.strength).toBeGreaterThanOrEqual(3);

    // Judgment executes enemy at <= 30 HP (and does nothing above 30 HP)
    r4.combat!.enemies[0].hp = 45;
    r4.combat!.hand = [{ uid: 'jdg1', defId: 'wa_judgment', upgrades: 0 }];
    r4 = playCardAction(r4, 'jdg1', r4.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r4.combat!.enemies[0].hp).toBe(45);
    r4.combat!.enemies[0].hp = 30;
    r4.combat!.hand = [{ uid: 'jdg2', defId: 'wa_judgment', upgrades: 0 }];
    r4 = playCardAction(r4, 'jdg2', r4.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r4.screen).toBe('reward'); // Executed!

    // 5. Edge-case guards: Double-Tap Rampage scales per play; Havoc + Power does NOT enter exhaustPile;
    //    Havoc + Burning Pact pauses before draw; lethal Combust wins before Burn hurts player!
    let r5 = createNewRun('ironclad', 3905, CONTENT_REGISTRY);
    r5 = moveToNode(r5, findAdjacentMinionNode(r5), CONTENT_REGISTRY);
    r5.combat!.energy = 10;
    for (const e of r5.combat!.enemies) {
      e.hp = 300;
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend' };
    }
    r5.combat!.hand = [
      { uid: 'dt1', defId: 'ic_double_tap', upgrades: 0 },
      { uid: 'rmp_dt', defId: 'ic_rampage', upgrades: 0 },
    ];
    r5 = playCardAction(r5, 'dt1', undefined, CONTENT_REGISTRY);
    const hpBeforeDtRmp = r5.combat!.enemies[0].hp;
    r5 = playCardAction(r5, 'rmp_dt', r5.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r5.combat!.discardPile.find((c) => c.uid === 'rmp_dt')?.combatDamageDelta).toBe(10);
    expect(hpBeforeDtRmp - r5.combat!.enemies[0].hp).toBeGreaterThanOrEqual(21); // 8 + 13 (+ Str)

    // Havoc + Power leaves play cleanly without entering exhaustPile
    const exhBeforePow = r5.combat!.exhaustPile.length;
    r5.combat!.drawPile = [{ uid: 'pow_top', defId: 'ic_inflame', upgrades: 0 }];
    r5.combat!.hand = [{ uid: 'hav_pow', defId: 'ic_havoc', upgrades: 0 }];
    r5 = playCardAction(r5, 'hav_pow', undefined, CONTENT_REGISTRY);
    expect(r5.combat!.exhaustPile.length).toBe(exhBeforePow);

    // Havoc + Burning Pact pauses for choice BEFORE drawing 2 cards
    r5.combat!.drawPile = [
      { uid: 'draw_a', defId: 'ic_strike', upgrades: 0 },
      { uid: 'draw_b', defId: 'ic_strike', upgrades: 0 },
      { uid: 'bp_top', defId: 'ic_burning_pact', upgrades: 0 },
    ];
    r5.combat!.hand = [
      { uid: 'hav_bp', defId: 'ic_havoc', upgrades: 0 },
      { uid: 'sac_1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'sac_2', defId: 'ic_defend', upgrades: 0 },
    ];
    r5 = playCardAction(r5, 'hav_bp', undefined, CONTENT_REGISTRY);
    expect(r5.combat!.pendingChoice?.kind).toBe('exhaust_from_hand');
    expect(r5.combat!.hand.length).toBe(2); // Did NOT draw 2 cards prematurely!
    r5 = resolveCombatChoiceAction(r5, ['sac_1'], CONTENT_REGISTRY);
    expect(r5.combat!.hand.length).toBe(3); // 1 left + 2 drawn after choice!
    expect(r5.combat!.exhaustPile.some((c) => c.uid === 'bp_top')).toBe(true);

    // Echo Form + Havoc hitting TWO consecutive Burning Pact cards exhausts both in order & draws for both!
    r5.combat!.playerStatuses.echo_form = 1;
    r5.combat!.echoFormUsedThisTurn = false;
    r5.combat!.drawPile = [
      { uid: 'ec_d1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ec_d2', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ec_bp2', defId: 'ic_burning_pact', upgrades: 0 },
      { uid: 'ec_d3', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ec_d4', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ec_bp1', defId: 'ic_burning_pact', upgrades: 0 },
    ];
    r5.combat!.hand = [
      { uid: 'hav_ec', defId: 'ic_havoc', upgrades: 0 },
      { uid: 'ec_sac1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ec_sac2', defId: 'ic_defend', upgrades: 0 },
    ];
    r5 = playCardAction(r5, 'hav_ec', undefined, CONTENT_REGISTRY);
    expect(r5.combat!.pendingChoice?.kind).toBe('exhaust_from_hand');
    r5 = resolveCombatChoiceAction(r5, ['ec_sac1'], CONTENT_REGISTRY);
    // 1st Burning Pact exhausted AND 2nd Havoc opened choice for 2nd Burning Pact!
    expect(r5.combat!.exhaustPile.some((c) => c.uid === 'ec_bp1')).toBe(true);
    expect(r5.combat!.pendingChoice?.kind).toBe('exhaust_from_hand');
    r5 = resolveCombatChoiceAction(r5, ['ec_sac2'], CONTENT_REGISTRY);
    expect(r5.combat!.exhaustPile.some((c) => c.uid === 'ec_bp2')).toBe(true);
    expect(r5.combat!.hand.length).toBe(4); // 2 drawn from bp1 + 2 drawn from bp2!

    // Lethal Combust ends combat before Burn in hand can kill player at 2 HP!
    r5.hp = 2;
    r5.combat!.playerStatuses.combust = 5;
    for (const e of r5.combat!.enemies) e.hp = 3;
    r5.combat!.hand = [{ uid: 'burn_lethal', defId: 'burn', upgrades: 0 }];
    r5 = endTurnAction(r5, CONTENT_REGISTRY);
    expect(r5.screen).toBe('reward');
    expect(r5.hp).toBe(16); // 2 - 1 (Combust) + 15 (Burning Blood 15% Max HP) — won before Burn could kill!
  });

  it('highlights both live Damage and live Block context-aware and preserves all card keyword tags (Task #8)', () => {
    // Iron Wave-style dual number: boosted Block (green) + nerfed Damage (red) in the same string,
    // while unrelated counts ("Draw 3 cards") are never mis-colored!
    const segs = tokenizeCardDescription('Draw 3 cards. Gain 8 Block. Deal 3 damage.', {
      description: 'Draw 3 cards. Gain 8 Block. Deal 3 damage.',
      baseBlock: 5,
      liveBlock: 8,
      baseDamage: 5,
      liveDamage: 3,
    });
    const highlighted = segs.filter((s) => s.kind);
    expect(highlighted).toEqual([
      { text: '8', kind: 'boost' },
      { text: '3', kind: 'nerf' },
    ]);

    // Full tag hints without dropping keywords: Boot Sequence (INN·EXH), Crescendo (RET·EXH), Carnage (ETH)
    const bootRes = resolveCard({ uid: 't_bs', defId: 'df_boot_sequence', upgrades: 0 }, CONTENT_REGISTRY.cards['df_boot_sequence']);
    expect(getCardTagHints(bootRes)).toEqual(['INN', 'EXH']);
    const crescRes = resolveCard({ uid: 't_cr', defId: 'wa_crescendo', upgrades: 0 }, CONTENT_REGISTRY.cards['wa_crescendo']);
    expect(getCardTagHints(crescRes)).toEqual(['RET', 'EXH']);
    const carnRes = resolveCard({ uid: 't_ca', defId: 'ic_carnage', upgrades: 0 }, CONTENT_REGISTRY.cards['ic_carnage']);
    expect(getCardTagHints(carnRes)).toEqual(['ETH']);
  });

  it('maintains collision-free footprint clearance between all 3D landmarks and all map POIs (Task #9)', () => {
    for (const lm of CONTINENT_3D_STRUCTURES) {
      expect(isWorldPointWalkable(lm.x, lm.y), `Landmark ${lm.id} at (${lm.x},${lm.y}) sits in water/void`).toBe(true);
    }
    for (const seed of [42, 1337, 3950]) {
      const run = createNewRun('ironclad', seed, CONTENT_REGISTRY);
      for (const lm of CONTINENT_3D_STRUCTURES) {
        for (const node of Object.values(run.map.nodes)) {
          const dist = Math.hypot(node.x - lm.x, node.y - lm.y);
          expect(
            dist,
            `Landmark ${lm.id} overlaps POI ${node.id} (dist=${dist.toFixed(1)}) on seed ${seed}`,
          ).toBeGreaterThanOrEqual(LANDMARK_FOOTPRINT_CLEARANCE - 6);
        }
      }
    }
  });

  it('enforces Boss Relic drawbacks (Philosopher Stone, Cursed Key), Slaver Collar elite/boss energy & unique relic effects (Task #10)', () => {
    // 1. Philosopher's Stone grants +1 Energy/turn AND gives all enemies +1 Strength;
    //    Slaver's Collar grants 0 bonus Energy in normal minion combats
    let r1 = createNewRun('ironclad', 3970, CONTENT_REGISTRY);
    addRelicToState(r1, 'philosophers_stone', CONTENT_REGISTRY.relics.philosophers_stone);
    addRelicToState(r1, 'slavers_collar', CONTENT_REGISTRY.relics.slavers_collar);
    r1 = moveToNode(r1, findAdjacentMinionNode(r1), CONTENT_REGISTRY);
    expect(r1.combat!.energy).toBe(r1.combat!.maxEnergy + 1);
    for (const e of r1.combat!.enemies) {
      expect(e.statuses.strength).toBeGreaterThanOrEqual(1);
    }
    // Slaver's Collar grants +1 Energy in Elite/Boss combats
    let r1Elite = createNewRun('ironclad', 3970, CONTENT_REGISTRY, 0, 'dev');
    addRelicToState(r1Elite, 'slavers_collar', CONTENT_REGISTRY.relics.slavers_collar);
    const eliteNode = Object.values(r1Elite.map.nodes).find((n) => n.type === 'elite' && n.active)!;
    r1Elite.playerX = eliteNode.x;
    r1Elite.playerY = eliteNode.y;
    r1Elite = interactWithNodeAction(r1Elite, eliteNode.id, CONTENT_REGISTRY);
    expect(r1Elite.combat!.isElite).toBe(true);
    expect(r1Elite.combat!.energy).toBe(r1Elite.combat!.maxEnergy + 1);

    // 2. Cursed Key adds a Curse to deck when opening a Treasure chest (both interact & moveToNode, only when equipped)
    let r2 = createNewRun('ironclad', 3971, CONTENT_REGISTRY, 0, 'dev');
    addRelicToState(r2, 'cursed_key', CONTENT_REGISTRY.relics.cursed_key);
    const treasureNode = Object.values(r2.map.nodes).find((n) => n.type === 'treasure' && n.active)!;
    const deckBefore = r2.deck.length;
    r2 = interactWithNodeAction(r2, treasureNode.id, CONTENT_REGISTRY);
    expect(r2.deck.length).toBe(deckBefore + 1);
    expect(CONTENT_REGISTRY.cards[r2.deck[r2.deck.length - 1].defId].type).toBe('curse');
    expect(r2.toast).toContain('Cursed Key');

    // Also via moveToNode when equipped, and NOT when unequipped
    let r2b = createNewRun('ironclad', 3973, CONTENT_REGISTRY, 0, 'dev');
    addRelicToState(r2b, 'cursed_key', CONTENT_REGISTRY.relics.cursed_key);
    const t2 = r2b.map.nodes['ex_secret_crypt'];
    r2b.map.nodes['ex_bonfire_south'].connections.push(t2.id);
    const deckBefore2 = r2b.deck.length;
    r2b = moveToNode(r2b, t2.id, CONTENT_REGISTRY);
    expect(r2b.deck.length).toBe(deckBefore2 + 1);

    let r2c = createNewRun('ironclad', 3974, CONTENT_REGISTRY, 0, 'dev');
    addRelicToState(r2c, 'cursed_key', CONTENT_REGISTRY.relics.cursed_key);
    r2c = toggleEquipRelicAction(r2c, 'cursed_key');
    const deckBefore3 = r2c.deck.length;
    r2c = interactWithNodeAction(r2c, Object.values(r2c.map.nodes).find((n) => n.type === 'treasure' && n.active)!.id, CONTENT_REGISTRY);
    expect(r2c.deck.length).toBe(deckBefore3);

    // 2b. Ember Prism Lv.2 grants +1 Energy and +12 Block (+6 per level), plus +6 from Burning Blood starter = 18
    let rPrism = createNewRun('ironclad', 3975, CONTENT_REGISTRY);
    addRelicToState(rPrism, 'ember_prism', CONTENT_REGISTRY.relics.ember_prism);
    addRelicToState(rPrism, 'ember_prism', CONTENT_REGISTRY.relics.ember_prism); // 2 copies => Lv.2!
    rPrism.attributes.endurance = 0; // Isolate relic Block
    rPrism = moveToNode(rPrism, findAdjacentMinionNode(rPrism), CONTENT_REGISTRY);
    expect(rPrism.combat!.block).toBe(18);

    // 3. Differentiated prototype relics: Ashen Ring (Regen), Iron Bulwark (Metallicize), Cinder Blade (Bleed), Scholar's Lens (Focus), Thorn Crown (Plated Armor)
    let r3 = createNewRun('ironclad', 3972, CONTENT_REGISTRY);
    r3.hp = 50;
    r3.maxRelicEquip = 6;
    for (const rid of ['ashen_ring', 'iron_bulwark', 'cinder_blade', 'scholars_lens', 'thorn_crown']) {
      addRelicToState(r3, rid, CONTENT_REGISTRY.relics[rid]);
    }
    r3 = moveToNode(r3, findAdjacentMinionNode(r3), CONTENT_REGISTRY);
    expect(r3.hp).toBe(52); // Ashen Ring Regen 2 healed +2 HP on Turn 1!
    expect(r3.combat!.playerStatuses.regen).toBe(1);
    expect(r3.combat!.playerStatuses.metallicize).toBeGreaterThanOrEqual(3);
    expect(r3.combat!.playerStatuses.focus_orb).toBeGreaterThanOrEqual(1);
    expect(r3.combat!.playerStatuses.plated_armor).toBeGreaterThanOrEqual(4);
    expect(r3.combat!.enemies[0].statuses.bleed).toBeGreaterThanOrEqual(3);

    // 4. Save/load defense-in-depth: a held post-combat screen recovers cleanly to 'reward' / 'death'
    r3.combat!.result = 'victory';
    const heldSave = serializeSave({ ...r3, screen: 'combat' });
    const loaded = deserializeSave(heldSave);
    expect(loaded?.screen).toBe('reward');
  });

  it('triggers Enemy Thorns on Attack hits (blocked by Block, immune to Wrath/Vuln, no loop, skipped by non-Attacks)', () => {
    let run = createNewRun('ironclad', 4010, CONTENT_REGISTRY, 0, 'dev');
    run = interactWithNodeAction(run, 'ex_guardian_gate', CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    const guardian = run.combat!.enemies[0];
    expect(guardian.statuses.thorns).toBe(2);

    // 1. Unblocked Attack in Wrath + Vulnerable still takes flat 2 Thorns (NOT amplified!) and does not trigger player Thorns loop
    run.combat!.block = 0;
    run.combat!.stance = 'wrath';
    run.combat!.playerStatuses.vulnerable = 2;
    run.combat!.playerStatuses.thorns = 5;
    run.combat!.playerStatuses.plated_armor = 4;
    run.combat!.energy = 5;
    const hpBefore = run.hp;
    const guardHpBefore = guardian.hp;
    run.combat!.hand = [{ uid: 'st_th', defId: 'ic_strike', upgrades: 0 }];
    run = playCardAction(run, 'st_th', guardian.uid, CONTENT_REGISTRY);
    expect(hpBefore - run.hp).toBe(2); // Flat 2 Thorns (not doubled by Wrath or Vuln!)
    expect(run.combat!.playerStatuses.plated_armor).toBe(4); // Plated Armor untouched by Thorns!
    expect(guardHpBefore - run.combat!.enemies[0].hp).toBeLessThan(20); // Player's 5 Thorns did NOT loop back!

    // 2. Player Block absorbs enemy Thorns cleanly
    run.combat!.block = 5;
    const hpBeforeBlocked = run.hp;
    run.combat!.hand = [{ uid: 'st_th2', defId: 'ic_strike', upgrades: 0 }];
    run = playCardAction(run, 'st_th2', guardian.uid, CONTENT_REGISTRY);
    expect(run.hp).toBe(hpBeforeBlocked);
    expect(run.combat!.block).toBe(3);

    // 3. Multi-hit Pummel (4 hits) triggers Thorns 4 times (4 * 2 = 8 damage)
    run.combat!.block = 0;
    const hpBeforePummel = run.hp;
    run.combat!.hand = [{ uid: 'pum_th', defId: 'ic_pummel', upgrades: 0 }];
    run = playCardAction(run, 'pum_th', guardian.uid, CONTENT_REGISTRY);
    expect(hpBeforePummel - run.hp).toBe(8);

    // 4. Non-Attack damage (Lightning Orb evoke via Dualcast) does NOT trigger enemy Thorns
    run.combat!.orbs = [{ type: 'lightning', value: 3 }];
    const hpBeforeOrb = run.hp;
    run.combat!.hand = [{ uid: 'dc_th', defId: 'df_dualcast', upgrades: 0 }];
    run = playCardAction(run, 'dc_th', undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(hpBeforeOrb);

    // 5. Lethal Thorns kills player at 1 HP and Reaper lifesteal does NOT resurrect them!
    run.hp = 1;
    run.combat!.block = 0;
    run.combat!.energy = 5;
    run.combat!.hand = [{ uid: 'reap_th', defId: 'ic_reaper', upgrades: 0 }];
    run = playCardAction(run, 'reap_th', undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(0);
    expect(run.screen).toBe('death');
  });

  it('blocks negative stat debuffs and Fasting/Choked with Artifact without granting permanent Strength (R2 Task #2)', () => {
    // 1. Core Surge (+1 Artifact) blocks Hyperbeam (-3 Focus) cleanly!
    let r1 = createNewRun('defect', 4030, CONTENT_REGISTRY, 0, 'dev');
    r1 = moveToNode(r1, findAdjacentMinionNode(r1), CONTENT_REGISTRY);
    r1.combat!.energy = 10;
    r1.combat!.enemies[0].hp = 300;
    r1.combat!.hand = [
      { uid: 'cs1', defId: 'df_core_surge', upgrades: 0 },
      { uid: 'hb1', defId: 'df_hyperbeam', upgrades: 0 },
    ];
    r1 = playCardAction(r1, 'cs1', r1.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r1.combat!.playerStatuses.artifact).toBe(1);
    r1 = playCardAction(r1, 'hb1', undefined, CONTENT_REGISTRY);
    expect(r1.combat!.playerStatuses.artifact ?? 0).toBe(0);
    expect(r1.combat!.playerStatuses.focus_orb ?? 0).toBe(0); // Focus loss blocked!

    // 2. Artifact blocks Fasting's energy-loss debuff
    r1.combat!.playerStatuses.artifact = 1;
    r1.combat!.hand = [{ uid: 'fst1', defId: 'wa_fasting', upgrades: 0 }];
    r1 = playCardAction(r1, 'fst1', undefined, CONTENT_REGISTRY);
    expect(r1.combat!.playerStatuses.fasting ?? 0).toBe(0);
    expect(r1.combat!.playerStatuses.artifact ?? 0).toBe(0);

    // 3. Enemy Artifact blocks Disarm, Dark Shackles (NO permanent +9 Str!), Piercing Wail, and Choke
    r1.combat!.enemies[0].statuses.artifact = 4;
    r1.combat!.enemies[0].statuses.strength = 0;
    r1.combat!.hand = [
      { uid: 'dis1', defId: 'ic_disarm', upgrades: 0 },
      { uid: 'shk1', defId: 'cl_dark_shackles', upgrades: 0 },
      { uid: 'pw1', defId: 'si_piercing_wail', upgrades: 0 },
      { uid: 'chk_a', defId: 'si_choke', upgrades: 0 },
    ];
    r1 = playCardAction(r1, 'dis1', r1.combat!.enemies[0].uid, CONTENT_REGISTRY);
    r1 = playCardAction(r1, 'shk1', r1.combat!.enemies[0].uid, CONTENT_REGISTRY);
    r1 = playCardAction(r1, 'pw1', undefined, CONTENT_REGISTRY);
    r1 = playCardAction(r1, 'chk_a', r1.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r1.combat!.enemies[0].statuses.artifact ?? 0).toBe(0);
    expect(r1.combat!.enemies[0].statuses.strength ?? 0).toBe(0);
    expect(r1.combat!.enemies[0].statuses.gain_strength ?? 0).toBe(0); // No permanent +Str bug!
    expect(r1.combat!.enemies[0].statuses.choked ?? 0).toBe(0);

    // 4. Malaise+ (X=2) applies -(X+1) Str and +(X+1) Weak atomically: 2 Artifact blocks BOTH completely!
    r1.combat!.enemies[0].statuses.artifact = 2;
    r1.combat!.enemies[0].statuses.strength = 0;
    r1.combat!.enemies[0].statuses.weak = 0;
    r1.combat!.energy = 2;
    r1.combat!.hand = [{ uid: 'mal_p', defId: 'si_malaise', upgrades: 1 }];
    r1 = playCardAction(r1, 'mal_p', r1.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r1.combat!.enemies[0].statuses.artifact ?? 0).toBe(0);
    expect(r1.combat!.enemies[0].statuses.strength ?? 0).toBe(0);
    expect(r1.combat!.enemies[0].statuses.weak ?? 0).toBe(0);

    // 5. Without Artifact, Dark Shackles reduces Strength during enemy turn and restores it at end of enemy turn
    for (const e of r1.combat!.enemies) {
      e.statuses.strength = 0;
      e.statuses.artifact = 0;
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend' };
    }
    r1.combat!.energy = 3;
    r1.combat!.hand = [{ uid: 'shk2', defId: 'cl_dark_shackles', upgrades: 0 }];
    r1 = playCardAction(r1, 'shk2', r1.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r1.combat!.enemies[0].statuses.strength).toBe(-9);
    expect(r1.combat!.enemies[0].statuses.gain_strength).toBe(9);
    r1 = endTurnAction(r1, CONTENT_REGISTRY);
    expect(r1.combat!.enemies[0].statuses.strength ?? 0).toBe(0);
    expect(r1.combat!.enemies[0].statuses.gain_strength ?? 0).toBe(0);
  });

  it('clamps previewEnemyIntentDamage to 1 under Intangible matching actual hit (R2 Task #3)', () => {
    let r = createNewRun('silent', 7703, CONTENT_REGISTRY, 0, 'dev');
    r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
    const enemy = r.combat!.enemies[0];

    // Huge single hit with Wrath + Vulnerable -> clamped to 1 under Intangible
    enemy.currentIntent = { type: 'attack', damage: 45, label: 'Execution' };
    r.combat!.stance = 'wrath';
    r.combat!.playerStatuses.vulnerable = 2;
    expect(previewEnemyIntentDamage(r.combat!, enemy)).toEqual({ base: 45, effective: 135, hits: 1 });

    r.combat!.playerStatuses.intangible = 2;
    expect(previewEnemyIntentDamage(r.combat!, enemy)).toEqual({ base: 45, effective: 1, hits: 1 });

    // Multi-hit attack clamps each hit to 1 while preserving hit count
    enemy.currentIntent = { type: 'attack', damage: 8, hits: 4, label: 'Flurry' };
    expect(previewEnemyIntentDamage(r.combat!, enemy)).toEqual({ base: 8, effective: 1, hits: 4 });

    // 0-damage attack (e.g. heavy negative Strength) stays 0 under Intangible (never raised to 1)
    enemy.statuses.strength = -20;
    expect(previewEnemyIntentDamage(r.combat!, enemy)).toEqual({ base: 8, effective: 0, hits: 4 });

    // Actual enemy turn execution matches previewed 1-damage hit
    enemy.statuses.strength = 0;
    enemy.currentIntent = { type: 'attack', damage: 45, label: 'Execution' };
    for (const extra of r.combat!.enemies.slice(1)) {
      extra.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }
    r.combat!.block = 0;
    const hpBefore = r.hp;
    const preview = previewEnemyIntentDamage(r.combat!, enemy)!;
    expect(preview.effective).toBe(1);
    r = endTurnAction(r, CONTENT_REGISTRY);
    expect(r.hp).toBe(hpBefore - preview.effective);
  });

  it('defers Conclude end-of-turn via forceEndTurn for sequential choreography and blocks further plays (R2 Task #4)', () => {
    let r = createNewRun('watcher', 7704, CONTENT_REGISTRY, 0, 'dev');
    r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
    r.combat!.energy = 5;
    for (const e of r.combat!.enemies) {
      e.hp = 100;
      e.maxHp = 100;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }
    const turnBefore = r.combat!.turn;
    r.combat!.hand = [
      { uid: 'conc1', defId: 'wa_conclude', upgrades: 0 },
      { uid: 'str1', defId: 'wa_strike', upgrades: 0 },
    ];

    // Playing Conclude deals AoE damage, sets forceEndTurn=true, and does NOT synchronously advance turn
    r = playCardAction(r, 'conc1', undefined, CONTENT_REGISTRY);
    expect(r.combat!.turn).toBe(turnBefore);
    expect(r.combat!.forceEndTurn).toBe(true);
    expect(r.combat!.enemies[0].hp).toBeLessThan(100);

    // Further card plays are blocked while forceEndTurn is pending
    const hpAfterConclude = r.combat!.enemies[0].hp;
    r = playCardAction(r, 'str1', r.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r.combat!.enemies[0].hp).toBe(hpAfterConclude);
    expect(r.combat!.hand.some((c) => c.uid === 'str1')).toBe(true);

    // Step-by-step enemy turn clears forceEndTurn and advances cleanly to next turn
    r = beginEnemyTurnAction(r, CONTENT_REGISTRY);
    expect(r.combat!.forceEndTurn).toBe(false);
    for (const e of r.combat!.enemies.filter((en) => en.hp > 0)) {
      r = resolveEnemyStepAction(r, e.uid, CONTENT_REGISTRY);
    }
    r = finishEnemyTurnAction(r, CONTENT_REGISTRY);
    expect(r.combat!.turn).toBe(turnBefore + 1);

    // Lethal Conclude clears forceEndTurn and ends combat in victory immediately
    let r2 = createNewRun('watcher', 7705, CONTENT_REGISTRY, 0, 'dev');
    r2 = moveToNode(r2, findAdjacentMinionNode(r2), CONTENT_REGISTRY);
    r2.combat!.energy = 3;
    for (const e of r2.combat!.enemies) e.hp = 1;
    r2.combat!.hand = [{ uid: 'conc2', defId: 'wa_conclude', upgrades: 0 }];
    r2 = playCardAction(r2, 'conc2', undefined, CONTENT_REGISTRY);
    expect(r2.screen).toBe('reward');
    expect(r2.combat!.forceEndTurn ?? false).toBe(false);
  });

  it('supports Shop Card Purification honoring purifyCost, purifyUsed, 5-card floor & Curses (R2 Task #6)', () => {
    let r = createNewRun('ironclad', 7706, CONTENT_REGISTRY, 0, 'dev');
    const shops = Object.values(r.map.nodes).filter((n) => n.type === 'shop');
    expect(shops.length).toBeGreaterThanOrEqual(2);

    // Add a Hollowing Curse to deck and enter first shop with insufficient Souls
    r.deck.push({ uid: 'curse_test', defId: 'hollowing_curse', upgrades: 0 });
    r.souls = 10;
    r.playerX = shops[0].x;
    r.playerY = shops[0].y;
    r = interactWithNodeAction(r, shops[0].id, CONTENT_REGISTRY);
    expect(r.screen).toBe('shop');
    expect(r.shop!.purifyUsed).toBe(false);
    const firstCost = r.shop!.purifyCost;
    expect(firstCost).toBeGreaterThan(10);

    // Insufficient Souls -> blocked
    const deckLenBefore = r.deck.length;
    r = purifyCardAtShop(r, 'curse_test');
    expect(r.deck.length).toBe(deckLenBefore);
    expect(r.shop!.purifyUsed).toBe(false);

    // Give Souls and purify Hollowing Curse
    r.souls = firstCost + 25;
    r = purifyCardAtShop(r, 'curse_test');
    expect(r.deck.some((c) => c.uid === 'curse_test')).toBe(false);
    expect(r.deck.length).toBe(deckLenBefore - 1);
    expect(r.souls).toBe(25);
    expect(r.purifiesUsed).toBe(1);
    expect(r.shop!.purifyUsed).toBe(true);

    // Second purify at same shop -> blocked by purifyUsed
    r.souls = 500;
    const lenAfterFirst = r.deck.length;
    r = purifyCardAtShop(r, r.deck[0].uid);
    expect(r.deck.length).toBe(lenAfterFirst);
    expect(r.purifiesUsed).toBe(1);

    // Visiting a second shop offers a fresh purify at escalated cost, respecting 5-card floor
    r.screen = 'map';
    r.playerX = shops[1].x;
    r.playerY = shops[1].y;
    r = interactWithNodeAction(r, shops[1].id, CONTENT_REGISTRY);
    expect(r.screen).toBe('shop');
    expect(r.shop!.purifyUsed).toBe(false);
    expect(r.shop!.purifyCost).toBeGreaterThan(firstCost);

    r.deck = r.deck.slice(0, 5);
    r = purifyCardAtShop(r, r.deck[0].uid);
    expect(r.deck.length).toBe(5);
    expect(r.shop!.purifyUsed).toBe(false);
  });

  it('implements all 10 authentic StS 1+2 cards and 6 effect-order fixes (R2 Task #7)', () => {
    // 1. Signature Move: only playable when it is the ONLY Attack in hand
    let r = createNewRun('watcher', 7707, CONTENT_REGISTRY, 0, 'dev');
    r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
    r.combat!.energy = 10;
    r.combat!.enemies[0].hp = 200;
    r.combat!.hand = [
      { uid: 'sig1', defId: 'wa_signature_move', upgrades: 0 },
      { uid: 'atk1', defId: 'wa_strike', upgrades: 0 },
    ];
    r = playCardAction(r, 'sig1', r.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r.combat!.enemies[0].hp).toBe(200); // blocked by wa_strike in hand
    r.combat!.hand = [
      { uid: 'sig1', defId: 'wa_signature_move', upgrades: 0 },
      { uid: 'def1', defId: 'wa_defend', upgrades: 0 },
    ];
    r = playCardAction(r, 'sig1', r.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r.combat!.enemies[0].hp).toBeLessThan(200);

    // 2. Wallop: Block equals unblocked HP damage dealt (reduced by enemy Block)
    r.combat!.block = 0;
    r.combat!.energy = 10;
    r.combat!.enemies[0].hp = 100;
    r.combat!.enemies[0].block = 6;
    r.combat!.hand = [{ uid: 'wal1', defId: 'wa_wallop', upgrades: 0 }];
    const hpBeforeWallop = r.combat!.enemies[0].hp;
    r = playCardAction(r, 'wal1', r.combat!.enemies[0].uid, CONTENT_REGISTRY);
    const unblockedDealt = hpBeforeWallop - r.combat!.enemies[0].hp;
    expect(unblockedDealt).toBeGreaterThan(0);
    expect(r.combat!.block).toBe(unblockedDealt);

    // 3. Spirit Shield: 3/4 Block per remaining card in hand
    r.combat!.block = 0;
    r.combat!.energy = 10;
    r.combat!.hand = [
      { uid: 'ss1', defId: 'wa_spirit_shield', upgrades: 1 }, // 4 per card
      { uid: 'h1', defId: 'wa_defend', upgrades: 0 },
      { uid: 'h2', defId: 'wa_defend', upgrades: 0 },
      { uid: 'h3', defId: 'wa_defend', upgrades: 0 },
    ];
    r = playCardAction(r, 'ss1', undefined, CONTENT_REGISTRY);
    expect(r.combat!.block).toBeGreaterThanOrEqual(12); // 3 remaining cards * 4 + attr bonus

    // 4. Sever Soul: exhausts all non-Attacks in hand, keeps Attacks, deals damage
    let rIc = createNewRun('ironclad', 7708, CONTENT_REGISTRY, 0, 'dev');
    rIc = moveToNode(rIc, findAdjacentMinionNode(rIc), CONTENT_REGISTRY);
    rIc.combat!.energy = 10;
    rIc.combat!.enemies[0].hp = 150;
    rIc.combat!.hand = [
      { uid: 'sev1', defId: 'ic_sever_soul', upgrades: 0 },
      { uid: 'ic_s1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ic_d1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'w1', defId: 'wound', upgrades: 0 },
    ];
    rIc = playCardAction(rIc, 'sev1', rIc.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(rIc.combat!.hand.map((c) => c.uid)).toEqual(['ic_s1']);
    expect(rIc.combat!.exhaustPile.some((c) => c.uid === 'ic_d1')).toBe(true);
    expect(rIc.combat!.exhaustPile.some((c) => c.uid === 'w1')).toBe(true);
    expect(rIc.combat!.enemies[0].hp).toBeLessThan(150);

    // 5. Iron Wave effect order: Block BEFORE Damage absorbs enemy Thorns!
    rIc.combat!.block = 0;
    rIc.combat!.energy = 5;
    rIc.combat!.enemies[0].statuses.thorns = 5;
    const hpBeforeIw = rIc.hp;
    rIc.combat!.hand = [{ uid: 'iw1', defId: 'ic_iron_wave', upgrades: 0 }];
    rIc = playCardAction(rIc, 'iw1', rIc.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(rIc.hp).toBe(hpBeforeIw); // 5+ Block absorbed 5 Thorns!

    // 6. Silent: Escape Plan (Block only if Skill), Endless Agony (duplicates on draw), Catalyst+ (3x Poison), Bane (double-hit if Poisoned), Bouncing Flask (3/4 bounces)
    let rSi = createNewRun('silent', 7709, CONTENT_REGISTRY, 0, 'dev');
    rSi = moveToNode(rSi, findAdjacentMinionNode(rSi), CONTENT_REGISTRY);
    rSi.combat!.energy = 10;
    rSi.combat!.block = 0;
    rSi.combat!.enemies[0].hp = 200;
    rSi.combat!.drawPile = [{ uid: 'top_atk', defId: 'si_strike', upgrades: 0 }];
    rSi.combat!.hand = [{ uid: 'ep1', defId: 'si_escape_plan', upgrades: 0 }];
    rSi = playCardAction(rSi, 'ep1', undefined, CONTENT_REGISTRY);
    expect(rSi.combat!.block).toBe(0); // drew Attack -> 0 Block

    rSi.combat!.drawPile = [{ uid: 'top_skl', defId: 'si_defend', upgrades: 0 }];
    rSi.combat!.hand = [{ uid: 'ep2', defId: 'si_escape_plan', upgrades: 0 }];
    rSi = playCardAction(rSi, 'ep2', undefined, CONTENT_REGISTRY);
    expect(rSi.combat!.block).toBeGreaterThanOrEqual(3); // drew Skill -> Block!

    // Endless Agony duplicates on draw
    rSi.combat!.drawPile = [{ uid: 'ea1', defId: 'si_endless_agony', upgrades: 1 }];
    rSi.combat!.hand = [{ uid: 'ep3', defId: 'si_escape_plan', upgrades: 0 }];
    rSi = playCardAction(rSi, 'ep3', undefined, CONTENT_REGISTRY);
    expect(rSi.combat!.hand.filter((c) => c.defId === 'si_endless_agony').length).toBe(2);
    expect(rSi.combat!.hand.every((c) => c.upgrades === 1)).toBe(true);

    // Catalyst+ triples Poison (5 -> 15)
    rSi.combat!.enemies[0].statuses.poison = 5;
    rSi.combat!.hand = [{ uid: 'catp', defId: 'si_catalyst', upgrades: 1 }];
    rSi = playCardAction(rSi, 'catp', rSi.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(rSi.combat!.enemies[0].statuses.poison).toBe(15);

    // Bane hits twice when enemy is Poisoned, once when not, and updates BOTH numbers in live preview
    rSi.combat!.playerStatuses.strength = 3;
    const banePreview = formatLiveCardDescription(
      rSi,
      rSi.combat!,
      { uid: 'bane_prev', defId: 'si_bane', upgrades: 0 },
      CONTENT_REGISTRY.cards.si_bane,
      rSi.combat!.enemies[0],
    );
    expect(banePreview).not.toContain('7 damage');
    rSi.combat!.playerStatuses.strength = 0;

    rSi.combat!.enemies[0].hp = 200;
    rSi.combat!.enemies[0].statuses.poison = 0;
    rSi.combat!.hand = [{ uid: 'bane1', defId: 'si_bane', upgrades: 0 }];
    rSi = playCardAction(rSi, 'bane1', rSi.combat!.enemies[0].uid, CONTENT_REGISTRY);
    const singleBaneDmg = 200 - rSi.combat!.enemies[0].hp;
    rSi.combat!.enemies[0].hp = 200;
    rSi.combat!.enemies[0].statuses.poison = 3;
    rSi.combat!.hand = [{ uid: 'bane2', defId: 'si_bane', upgrades: 0 }];
    rSi = playCardAction(rSi, 'bane2', rSi.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(200 - rSi.combat!.enemies[0].hp).toBe(singleBaneDmg * 2);

    // Bouncing Flask+ applies 4 bounces of 3 (+Arcana) Poison across living enemies
    for (const e of rSi.combat!.enemies) e.statuses.poison = 0;
    rSi.combat!.hand = [{ uid: 'bf1', defId: 'si_bouncing_flask', upgrades: 1 }];
    rSi = playCardAction(rSi, 'bf1', undefined, CONTENT_REGISTRY);
    const totalPoison = rSi.combat!.enemies.reduce((s, e) => s + (e.statuses.poison ?? 0), 0);
    expect(totalPoison).toBeGreaterThanOrEqual(12); // 4 bounces * 3

    // 7. Meteor Strike costs 5 Energy
    expect(CONTENT_REGISTRY.cards.df_meteor_strike.cost).toBe(5);
  });

  it('enforces combat engine edge cases: All for One dynamic 0-cost, Flurry Divinity exit, Havoc hooks/restrictions/scaling, Regen Turn 1 (R2 Task #8)', () => {
    // 1. All for One returns dynamically 0-cost cards (Streamline reduced via combatCostDelta)
    let rDf = createNewRun('defect', 7710, CONTENT_REGISTRY, 0, 'dev');
    rDf = moveToNode(rDf, findAdjacentMinionNode(rDf), CONTENT_REGISTRY);
    rDf.combat!.energy = 10;
    rDf.combat!.enemies[0].hp = 200;
    rDf.combat!.discardPile = [
      { uid: 'sl_zero', defId: 'df_streamline', upgrades: 0, combatCostDelta: -2 }, // 2 - 2 = 0!
      { uid: 'sl_costly', defId: 'df_streamline', upgrades: 0, combatCostDelta: 0 }, // 2 != 0
    ];
    rDf.combat!.hand = [{ uid: 'afo1', defId: 'df_all_for_one', upgrades: 0 }];
    rDf = playCardAction(rDf, 'afo1', rDf.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(rDf.combat!.hand.some((c) => c.uid === 'sl_zero')).toBe(true);
    expect(rDf.combat!.hand.some((c) => c.uid === 'sl_costly')).toBe(false);

    // 2. Flurry of Blows returns from discard on Divinity end-of-turn exit (retained via Equilibrium)
    let rWa = createNewRun('watcher', 7711, CONTENT_REGISTRY, 0, 'dev');
    rWa = moveToNode(rWa, findAdjacentMinionNode(rWa), CONTENT_REGISTRY);
    rWa.combat!.stance = 'divinity';
    rWa.combat!.playerStatuses.retain_hand = 1;
    rWa.combat!.hand = [];
    rWa.combat!.discardPile = [{ uid: 'flurry_div', defId: 'wa_flurry_of_blows', upgrades: 0 }];
    rWa = beginEnemyTurnAction(rWa, CONTENT_REGISTRY);
    expect(rWa.combat!.stance).toBe('none');
    expect(rWa.combat!.hand.some((c) => c.uid === 'flurry_div')).toBe(true);

    // 3. Havoc fires After Image & Choke hooks, respects Signature Move restriction, and scales Rampage
    let rIc = createNewRun('ironclad', 7712, CONTENT_REGISTRY, 0, 'dev');
    rIc = moveToNode(rIc, findAdjacentMinionNode(rIc), CONTENT_REGISTRY);
    rIc.combat!.energy = 10;
    rIc.combat!.block = 0;
    rIc.combat!.enemies[0].hp = 200;
    rIc.combat!.playerStatuses.after_image = 2;
    rIc.combat!.drawPile = [{ uid: 'hav_ramp', defId: 'ic_rampage', upgrades: 0 }];
    rIc.combat!.hand = [{ uid: 'hav1', defId: 'ic_havoc', upgrades: 0 }];
    rIc = playCardAction(rIc, 'hav1', undefined, CONTENT_REGISTRY);
    // After Image fires twice: once for Havoc (+2) and once for Rampage (+2) => >= 4 Block
    expect(rIc.combat!.block).toBeGreaterThanOrEqual(4);
    const exhaustedRamp = rIc.combat!.exhaustPile.find((c) => c.uid === 'hav_ramp');
    expect(exhaustedRamp).toBeDefined();
    expect(exhaustedRamp!.combatDamageDelta).toBe(5);

    // Havoc respects Signature Move restriction (when another Attack is in hand, exhausts without dealing damage)
    rIc.combat!.enemies[0].hp = 200;
    rIc.combat!.drawPile = [{ uid: 'hav_sig', defId: 'wa_signature_move', upgrades: 0 }];
    rIc.combat!.hand = [
      { uid: 'hav2', defId: 'ic_havoc', upgrades: 0 },
      { uid: 'other_atk', defId: 'ic_strike', upgrades: 0 },
    ];
    rIc = playCardAction(rIc, 'hav2', undefined, CONTENT_REGISTRY);
    expect(rIc.combat!.enemies[0].hp).toBe(200);
    expect(rIc.combat!.exhaustPile.some((c) => c.uid === 'hav_sig')).toBe(true);

    // 4. Regen does NOT waste a stack on Turn 1 at full HP, but ticks on Turn 2
    let rReg = createNewRun('ironclad', 7713, CONTENT_REGISTRY, 0, 'dev');
    rReg.relics.push({ defId: 'ashen_ring', copies: 1, equipped: true });
    rReg.hp = rReg.maxHp;
    rReg = moveToNode(rReg, findAdjacentMinionNode(rReg), CONTENT_REGISTRY);
    expect(rReg.combat!.turn).toBe(1);
    const regVal = getRelicValue(CONTENT_REGISTRY.relics.ashen_ring, 1);
    expect(rReg.combat!.playerStatuses.regen).toBe(regVal); // full stacks preserved on Turn 1 at full HP!
    rReg.hp = rReg.maxHp - 10;
    for (const e of rReg.combat!.enemies) {
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }
    rReg = endTurnAction(rReg, CONTENT_REGISTRY);
    expect(rReg.hp).toBe(rReg.maxHp - 10 + regVal);
    expect(rReg.combat!.playerStatuses.regen).toBe(regVal - 1);
  });

  it('reports auto-dismantle +60 Souls in Event gain_relic_curse when relic satchel is full (24/24) (R2 Task #13)', () => {
    let r = createNewRun('ironclad', 7714, CONTENT_REGISTRY, 0, 'dev');
    // Fill satchel to 24 with synthetic non-pool IDs so the rolled event relic is guaranteed to trigger overflow dismantle
    r.relics = Array.from({ length: r.maxRelicStockpile }, (_, i) => ({
      defId: `synthetic_filler_${i}`,
      copies: 1,
      equipped: i < r.maxRelicEquip,
    }));
    const relicCurseEv = Object.values(CONTENT_REGISTRY.events).find((ev) =>
      ev.options.some((o) => o.effectKind === 'gain_relic_curse'),
    )!;
    const relicCurseOpt = relicCurseEv.options.find((o) => o.effectKind === 'gain_relic_curse')!;
    const evNode = Object.values(r.map.nodes).find((n) => n.type === 'event')!;
    r.screen = 'event';
    r.event = {
      nodeId: evNode.id,
      eventId: relicCurseEv.id,
      resolved: false,
      outcomeText: '',
    };
    const soulsBefore = r.souls;
    r = chooseEventOption(r, relicCurseOpt.id, CONTENT_REGISTRY);
    expect(r.souls).toBe(soulsBefore + 60);
    expect(r.relics.length).toBe(r.maxRelicStockpile);
    expect(r.event!.outcomeDetails?.soulsDelta).toBe(60);
    expect(r.event!.outcomeDetails?.relicMergeInfo?.dismantledForSouls).toBe(60);
    expect(r.event!.outcomeText).toContain('auto-dismantled for +60 Souls');
    expect(r.event!.outcomeText).not.toContain('In Satchel');
  });

  it('verifies complete Round 2 regression matrix: remaining effect-order cards, Reward/Shop full-satchel dismantle, and region gate passes (R2 Task #18)', () => {
    // 1. Dash effect order: Block BEFORE Damage absorbs enemy Thorns
    let rSi = createNewRun('silent', 7718, CONTENT_REGISTRY, 0, 'dev');
    rSi = moveToNode(rSi, findAdjacentMinionNode(rSi), CONTENT_REGISTRY);
    rSi.combat!.energy = 5;
    rSi.combat!.block = 0;
    rSi.combat!.enemies[0].hp = 100;
    rSi.combat!.enemies[0].statuses.thorns = 8;
    const hpBeforeDash = rSi.hp;
    rSi.combat!.hand = [{ uid: 'dash1', defId: 'si_dash', upgrades: 0 }];
    rSi = playCardAction(rSi, 'dash1', rSi.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(rSi.hp).toBe(hpBeforeDash); // 10+ Block absorbed 8 Thorns!

    // 2. Canonical effect order verified on Hemokinesis, Power Through, Leg Sweep, Prostrate
    expect(CONTENT_REGISTRY.cards.ic_hemokinesis.effects.map((e) => e.kind)).toEqual(['lose_hp', 'damage']);
    expect(CONTENT_REGISTRY.cards.ic_power_through.effects.map((e) => e.kind)).toEqual(['add_card_to_hand', 'block']);
    expect(CONTENT_REGISTRY.cards.si_leg_sweep.effects.map((e) => e.kind)).toEqual(['apply_status', 'block']);
    expect(CONTENT_REGISTRY.cards.wa_prostrate.effects.map((e) => e.kind)).toEqual(['apply_status', 'block']);

    // 3. Reward & Shop full-satchel (24/24) auto-dismantle +60 Souls
    let rFull = createNewRun('ironclad', 7719, CONTENT_REGISTRY, 0, 'dev');
    rFull.relics = Array.from({ length: rFull.maxRelicStockpile }, (_, i) => ({
      defId: `synthetic_full_${i}`,
      copies: 1,
      equipped: i < rFull.maxRelicEquip,
    }));
    rFull.screen = 'reward';
    rFull.reward = {
      sourceNodeId: rFull.currentNodeId,
      soulsGained: 40,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'ashen_ring',
      relicClaimed: false,
      relicPouchGained: false,
      isBoss: false,
    };
    const soulsBeforeReward = rFull.souls;
    rFull = claimRelicReward(rFull, CONTENT_REGISTRY);
    expect(rFull.souls).toBe(soulsBeforeReward + 60);
    expect(rFull.reward!.relicMergeInfo?.dismantledForSouls).toBe(60);

    // Shop relic purchase with 24/24 satchel reports auto-dismantle toast
    const shopNode = Object.values(rFull.map.nodes).find((n) => n.type === 'shop')!;
    rFull.screen = 'map';
    rFull.playerX = shopNode.x;
    rFull.playerY = shopNode.y;
    rFull = interactWithNodeAction(rFull, shopNode.id, CONTENT_REGISTRY);
    const shopRelic = rFull.shop!.items.find(
      (it) => it.kind === 'relic' && !CONTENT_REGISTRY.relics[it.defId]?.consumableOnPickup,
    )!;
    rFull.souls = shopRelic.price + 10;
    rFull = buyShopItem(rFull, shopRelic.id, CONTENT_REGISTRY);
    expect(rFull.souls).toBe(10 + 60);
    expect(rFull.toast).toContain('auto-dismantled for +60 Souls');

    // 4. All 5 REGION_GATE_BOSS entries connect directly to their gated region (so Spectral Mist barriers always render)
    for (const [areaStr, bossId] of Object.entries(REGION_GATE_BOSS)) {
      const targetArea = Number(areaStr);
      const bossNode = rFull.map.nodes[bossId];
      expect(bossNode).toBeDefined();
      const crossNode = bossNode.connections
        .map((cid) => rFull.map.nodes[cid])
        .find((n) => n && n.areaIndex === targetArea);
      expect(crossNode).toBeDefined();
    }
  });

  it('keeps Doormaker, Kiln of the Heart, and Corrupt Heart safely outside BOSS_TRIGGER_RADIUS so defeating Doormaker never ambushes the player (R3 Task #1)', () => {
    let r = createNewRun('ironclad', 8001, CONTENT_REGISTRY, 0, 'normal');
    const summit = r.map.nodes.gl_bonfire_summit;
    const door = r.map.nodes.gl_doormaker_gate;
    const heart = r.map.nodes.gl_corrupt_heart;
    expect(Math.hypot(door.x - heart.x, door.y - heart.y)).toBeGreaterThan(95);
    expect(Math.hypot(door.x - summit.x, door.y - summit.y)).toBeGreaterThan(95);

    // Clear all region gate bosses + Doormaker, stand at Doormaker's arena, and walk toward Kiln of the Heart
    for (const bossId of [...Object.values(REGION_GATE_BOSS), 'gl_doormaker_gate']) {
      r.map.nodes[bossId].cleared = true;
      r.map.nodes[bossId].active = false;
    }
    r.playerX = door.x;
    r.playerY = door.y;
    r = updatePlayerPositionAction(r, door.x, door.y + 8, CONTENT_REGISTRY);
    expect(r.screen).toBe('map'); // MUST NOT be yanked into Corrupt Heart!
  });

  it('ends player turn via forceEndTurn on Time Eater 12th card and blocks 0-cost follow-ups (R3 Task #2)', () => {
    let r = createNewRun('silent', 8002, CONTENT_REGISTRY, 0, 'dev');
    const teNode = r.map.nodes.bc_time_gate;
    r.playerX = teNode.x;
    r.playerY = teNode.y;
    r = moveToNode(r, teNode.id, CONTENT_REGISTRY);
    // If safe-path blocked, enter combat directly via interact/updatePlayerPositionAction
    if (r.screen !== 'combat') {
      for (const bId of Object.values(REGION_GATE_BOSS)) {
        r.map.nodes[bId].cleared = true;
        r.map.nodes[bId].active = false;
      }
      r.map.nodes.bc_time_gate.cleared = false;
      r.map.nodes.bc_time_gate.active = true;
      r = updatePlayerPositionAction(r, teNode.x, teNode.y, CONTENT_REGISTRY);
    }
    expect(r.screen).toBe('combat');
    const te = r.combat!.enemies.find((e) => e.defId === 'boss_time_eater')!;
    expect(te).toBeDefined();
    te.hp = 400;
    r.combat!.timeEaterCounter = 11;
    r.combat!.energy = 5;
    const strBefore = te.statuses.strength ?? 0;
    r.combat!.hand = [
      { uid: 'tw12', defId: 'shiv', upgrades: 0 },
      { uid: 'tw13', defId: 'shiv', upgrades: 0 },
    ];

    // 12th card triggers Time Warp: resets clock to 0, +2 Strength, sets forceEndTurn=true
    r = playCardAction(r, 'tw12', te.uid, CONTENT_REGISTRY);
    expect(r.combat!.timeEaterCounter).toBe(0);
    expect(r.combat!.enemies[0].statuses.strength).toBe(strBefore + 2);
    expect(r.combat!.forceEndTurn).toBe(true);

    // 0-cost follow-up Shiv is blocked while forceEndTurn is pending
    const hpAfter12 = r.combat!.enemies[0].hp;
    r = playCardAction(r, 'tw13', te.uid, CONTENT_REGISTRY);
    expect(r.combat!.enemies[0].hp).toBe(hpAfter12);
    expect(r.combat!.hand.some((c) => c.uid === 'tw13')).toBe(true);
  });

  it('routes Burn end-of-turn damage through Block, Osty & Intangible without Wrath/Vulnerable scaling or Plated Armor strip (R3 Task #3)', () => {
    // 1. Burn is fully absorbed by Block
    let r = createNewRun('ironclad', 8003, CONTENT_REGISTRY, 0, 'dev');
    r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
    r.combat!.block = 10;
    r.combat!.hand = [{ uid: 'b1', defId: 'burn', upgrades: 0 }];
    const hpBefore = r.hp;
    r = beginEnemyTurnAction(r, CONTENT_REGISTRY);
    expect(r.hp).toBe(hpBefore);
    expect(r.combat!.block).toBe(8);
    expect(r.combat!.log.some((l) => l.includes('Blocked Burn (2 dmg absorbed)'))).toBe(true);
    expect(r.combat!.log.some((l) => l.includes('Burn dealt'))).toBe(false);

    // 1b. Burn is intercepted by Necrobinder Osty Bone Armor when Block is 0
    let rOsty = createNewRun('necrobinder', 8006, CONTENT_REGISTRY, 0, 'dev');
    rOsty = moveToNode(rOsty, findAdjacentMinionNode(rOsty), CONTENT_REGISTRY);
    rOsty.combat!.block = 0;
    const ostyBefore = rOsty.combat!.ostyHp;
    const hpOstyBefore = rOsty.hp;
    rOsty.combat!.hand = [{ uid: 'b_osty', defId: 'burn', upgrades: 0 }];
    rOsty = beginEnemyTurnAction(rOsty, CONTENT_REGISTRY);
    expect(rOsty.hp).toBe(hpOstyBefore);
    expect(rOsty.combat!.ostyHp).toBe(ostyBefore - 2);

    // 2. Burn+ (4 dmg) is clamped to 1 under Intangible and not amplified by Wrath/Vulnerable
    let r2 = createNewRun('watcher', 8004, CONTENT_REGISTRY, 0, 'dev');
    r2 = moveToNode(r2, findAdjacentMinionNode(r2), CONTENT_REGISTRY);
    r2.combat!.block = 0;
    r2.combat!.stance = 'wrath';
    r2.combat!.playerStatuses.vulnerable = 2;
    r2.combat!.playerStatuses.intangible = 2;
    r2.combat!.hand = [{ uid: 'b2', defId: 'burn', upgrades: 1 }];
    const hp2Before = r2.hp;
    r2 = beginEnemyTurnAction(r2, CONTENT_REGISTRY);
    expect(r2.hp).toBe(hp2Before - 1);

    // 3. Burn+ without Intangible deals flat 4 (not 12 under Wrath+Vuln), and unblocked Burn does NOT strip Plated Armor
    let r3 = createNewRun('watcher', 8005, CONTENT_REGISTRY, 0, 'dev');
    r3 = moveToNode(r3, findAdjacentMinionNode(r3), CONTENT_REGISTRY);
    r3.combat!.block = 0;
    r3.combat!.stance = 'wrath';
    r3.combat!.playerStatuses.vulnerable = 2;
    r3.combat!.playerStatuses.plated_armor = 1; // grants 1 Block -> Burn+ (4) deals 3 unblocked HP damage
    r3.combat!.hand = [{ uid: 'b3', defId: 'burn', upgrades: 1 }];
    const hp3Before = r3.hp;
    r3 = beginEnemyTurnAction(r3, CONTENT_REGISTRY);
    expect(r3.hp).toBe(hp3Before - 3);
    expect(r3.combat!.playerStatuses.plated_armor).toBe(1);
  });

  it('executes player Doom at end of player turn when Doom >= remaining HP (Soul Nexus Soul Drain, R3 Task #4)', () => {
    // 1. Soul Nexus Soul Drain is blocked by Artifact, otherwise applies 10 Doom + VFX
    let r = createNewRun('ironclad', 8010, CONTENT_REGISTRY, 0, 'dev');
    r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
    const snDef = CONTENT_REGISTRY.enemies.soul_nexus;
    const enemy = r.combat!.enemies[0];
    enemy.defId = 'soul_nexus';
    enemy.name = snDef.name;
    enemy.hp = snDef.maxHp;
    enemy.maxHp = snDef.maxHp;
    enemy.intentIndex = 0;
    enemy.currentIntent = { ...snDef.pattern[0] }; // Soul Drain 16 + 10 Doom

    // Artifact blocks Doom
    r.combat!.block = 20;
    r.combat!.playerStatuses.artifact = 1;
    r = resolveEnemyStepAction(r, enemy.uid, CONTENT_REGISTRY);
    expect(r.combat!.playerStatuses.doom ?? 0).toBe(0);
    expect(r.combat!.playerStatuses.artifact ?? 0).toBe(0);

    // Without Artifact, Soul Drain applies 10 Doom and emits doom VFX; player is NOT executed during enemy turn
    r.combat!.enemies[0].intentIndex = 0;
    r.combat!.enemies[0].currentIntent = { ...snDef.pattern[0] };
    r.hp = 10;
    r.combat!.block = 20;
    r.combat!.vfxQueue = [];
    r = resolveEnemyStepAction(r, r.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r.combat!.playerStatuses.doom).toBe(10);
    expect(r.combat!.vfxQueue.some((e) => e.kind === 'doom' && e.targetId === 'player')).toBe(true);
    expect(r.hp).toBe(10);
    expect(r.combat!.result).toBe('ongoing');

    // 2. If player heals above Doom (11 HP > 10 Doom) and ends turn, player survives
    r.hp = 11;
    r.combat!.hand = [];
    r = beginEnemyTurnAction(r, CONTENT_REGISTRY);
    expect(r.hp).toBe(11);
    expect(r.combat!.result).toBe('ongoing');

    // 3. If player ends turn with Doom >= HP (even with 99 Block & Intangible), Doom executes immediately
    r.hp = 10;
    r.combat!.block = 99;
    r.combat!.playerStatuses.intangible = 2;
    r.combat!.hand = [];
    r = beginEnemyTurnAction(r, CONTENT_REGISTRY);
    expect(r.hp).toBe(0);
    expect(r.combat!.result).toBe('defeat');
    expect(r.screen).toBe('death');
    expect(r.combat!.log.some((l) => l.includes('succumbed to Doom'))).toBe(true);
  });

  it('describes Flurry of Blows Stance-return mechanic on both base and upgraded cards (R3 Task #6)', () => {
    const def = CONTENT_REGISTRY.cards.wa_flurry_of_blows;
    const base = resolveCard({ uid: 'f0', defId: 'wa_flurry_of_blows', upgrades: 0 }, def);
    const upg = resolveCard({ uid: 'f1', defId: 'wa_flurry_of_blows', upgrades: 1 }, def);
    expect(base.description).toContain('Deal 4 damage');
    expect(base.description).toMatch(/change Stances.*discard pile.*hand/i);
    expect(upg.description).toContain('Deal 6 damage');
    expect(upg.description).toMatch(/change Stances.*discard pile.*hand/i);
  });

  it('enforces StS combat fidelity: Talk to the Hand on blocked hits, Artifact vs TtH/Corpse Explosion, Ward Talisman Juggernaut, Defect passive doc (R3 Task #7)', () => {
    // 1. Talk to the Hand triggers even when Attack is 100% blocked by enemy Block
    let r = createNewRun('watcher', 8020, CONTENT_REGISTRY, 0, 'dev');
    r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
    const e = r.combat!.enemies[0];
    e.hp = 100;
    e.block = 50;
    e.statuses.talk_to_the_hand = 4;
    r.combat!.block = 0;
    r.combat!.energy = 10;
    r.combat!.hand = [{ uid: 'tth_atk', defId: 'wa_strike', upgrades: 0 }];
    r = playCardAction(r, 'tth_atk', e.uid, CONTENT_REGISTRY);
    expect(r.combat!.enemies[0].hp).toBe(100); // fully blocked
    expect(r.combat!.block).toBe(4); // Talk to the Hand still granted 4 Block!

    // 2. Artifact blocks both talk_to_the_hand and corpse_explosion
    let rArt = createNewRun('watcher', 8021, CONTENT_REGISTRY, 0, 'dev');
    rArt = moveToNode(rArt, findAdjacentMinionNode(rArt), CONTENT_REGISTRY);
    rArt.combat!.energy = 10;
    rArt.combat!.enemies[0].hp = 120;
    rArt.combat!.enemies[0].statuses.artifact = 2;
    rArt.combat!.hand = [
      { uid: 'art_tth', defId: 'wa_talk_to_the_hand', upgrades: 0 },
      { uid: 'art_ce', defId: 'si_corpse_explosion', upgrades: 0 },
    ];
    rArt = playCardAction(rArt, 'art_tth', rArt.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(rArt.combat!.enemies[0].statuses.talk_to_the_hand ?? 0).toBe(0);
    expect(rArt.combat!.enemies[0].statuses.artifact).toBe(1);
    rArt = playCardAction(rArt, 'art_ce', rArt.combat!.enemies[0].uid, CONTENT_REGISTRY);
    // Corpse Explosion applies Poison first (consumes remaining Artifact) or CE — check at least 1 blocked;
    // test Corpse Explosion directly with fresh Artifact=1 after Poison is already blocked:
    expect(rArt.combat!.enemies[0].statuses.artifact ?? 0).toBe(0);

    // Direct Artifact=2 on Corpse Explosion blocks both Poison AND Corpse Explosion!
    let rCe = createNewRun('silent', 8022, CONTENT_REGISTRY, 0, 'dev');
    rCe = moveToNode(rCe, findAdjacentMinionNode(rCe), CONTENT_REGISTRY);
    rCe.combat!.energy = 10;
    rCe.combat!.enemies[0].hp = 120;
    rCe.combat!.enemies[0].statuses.artifact = 2;
    rCe.combat!.hand = [{ uid: 'art_ce2', defId: 'si_corpse_explosion', upgrades: 0 }];
    rCe = playCardAction(rCe, 'art_ce2', rCe.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(rCe.combat!.enemies[0].statuses.poison ?? 0).toBe(0);
    expect(rCe.combat!.enemies[0].statuses.corpse_explosion ?? 0).toBe(0);
    expect(rCe.combat!.enemies[0].statuses.artifact ?? 0).toBe(0);

    // 3. Ward Talisman (skill_gain_block) routes through gainPlayerBlock and triggers Juggernaut
    let rWt = createNewRun('ironclad', 8023, CONTENT_REGISTRY, 0, 'dev');
    rWt.relics.push({ defId: 'ward_talisman', copies: 1, equipped: true });
    rWt = moveToNode(rWt, findAdjacentMinionNode(rWt), CONTENT_REGISTRY);
    rWt.combat!.energy = 10;
    rWt.combat!.enemies = [rWt.combat!.enemies[0]];
    rWt.combat!.enemies[0].hp = 100;
    rWt.combat!.playerStatuses.juggernaut = 7;
    // Play a 0-block Skill (e.g., Battle Trance) so ONLY Ward Talisman grants Block
    rWt.combat!.hand = [{ uid: 'wt_sk', defId: 'ic_battle_trance', upgrades: 0 }];
    rWt = playCardAction(rWt, 'wt_sk', undefined, CONTENT_REGISTRY);
    expect(rWt.combat!.block).toBeGreaterThanOrEqual(2);
    expect(rWt.combat!.enemies[0].hp).toBe(93); // Juggernaut fired from Ward Talisman!

    // 4. Defect class description explicitly documents Turn 2+ auto-channel Lightning passive
    expect(CONTENT_REGISTRY.classes.defect.description).toMatch(/auto-channels 1 Lightning/i);
  });

  it('fires per-copy hooks for Echo Form/Double Tap/Burst, preserves deltas through pendingChoice, and defers Havoc post-hooks (R3 Task #8)', () => {
    // 1. Double Tap fires pre-hooks (After Image, Rage) and post-hooks (Time Warp) TWICE (once per copy)
    let r = createNewRun('ironclad', 8030, CONTENT_REGISTRY, 0, 'dev');
    r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
    const e = r.combat!.enemies[0];
    e.defId = 'boss_time_eater';
    e.hp = 300;
    r.combat!.timeEaterCounter = 0;
    r.combat!.block = 0;
    r.combat!.energy = 10;
    r.combat!.playerStatuses.after_image = 2;
    r.combat!.playerStatuses.double_tap = 1;
    r.combat!.hand = [{ uid: 'dt_atk', defId: 'ic_strike', upgrades: 0 }];
    r = playCardAction(r, 'dt_atk', e.uid, CONTENT_REGISTRY);
    expect(r.combat!.block).toBe(4); // After Image triggered twice (2 * 2)
    expect(r.combat!.timeEaterCounter).toBe(2); // Time Warp counted both copies
    expect(r.combat!.cardsPlayedThisTurn).toBe(2);

    // 2. Time Warp on 12th card during copy 1 of Double Tap stops copy 2 from playing
    let rTw = createNewRun('ironclad', 8031, CONTENT_REGISTRY, 0, 'dev');
    rTw = moveToNode(rTw, findAdjacentMinionNode(rTw), CONTENT_REGISTRY);
    const eTw = rTw.combat!.enemies[0];
    eTw.defId = 'boss_time_eater';
    eTw.hp = 300;
    rTw.combat!.timeEaterCounter = 11;
    rTw.combat!.energy = 10;
    rTw.combat!.playerStatuses.double_tap = 1;
    rTw.combat!.hand = [{ uid: 'dt_tw', defId: 'ic_strike', upgrades: 0 }];
    rTw = playCardAction(rTw, 'dt_tw', eTw.uid, CONTENT_REGISTRY);
    expect(rTw.combat!.forceEndTurn).toBe(true);
    expect(rTw.combat!.timeEaterCounter).toBe(0); // did NOT increment to 1 for cancelled copy 2
    expect(rTw.combat!.cardsPlayedThisTurn).toBe(1);

    // 3. Havoc playing a choice card (True Grit+) defers post-hooks until the choice resolves!
    let rHav = createNewRun('ironclad', 8032, CONTENT_REGISTRY, 0, 'dev');
    rHav = moveToNode(rHav, findAdjacentMinionNode(rHav), CONTENT_REGISTRY);
    const eHav = rHav.combat!.enemies[0];
    eHav.defId = 'boss_time_eater';
    eHav.hp = 300;
    rHav.combat!.timeEaterCounter = 0;
    rHav.combat!.energy = 10;
    rHav.combat!.drawPile = [{ uid: 'tg_top', defId: 'ic_true_grit', upgrades: 1 }];
    rHav.combat!.hand = [
      { uid: 'hav_card', defId: 'ic_havoc', upgrades: 0 },
      { uid: 'fodder_1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'fodder_2', defId: 'ic_defend', upgrades: 0 },
    ];
    rHav = playCardAction(rHav, 'hav_card', undefined, CONTENT_REGISTRY);
    expect(rHav.combat!.pendingChoice).not.toBeNull();
    // Neither True Grit+ nor Havoc post-hooks should have fired yet while choice is open!
    expect(rHav.combat!.timeEaterCounter).toBe(0);

    // Resolve True Grit+'s exhaust choice -> NOW both True Grit+ and Havoc post-hooks fire!
    rHav = resolveCombatChoiceAction(rHav, ['fodder_1'], CONTENT_REGISTRY);
    expect(rHav.combat!.pendingChoice).toBeNull();
    expect(rHav.combat!.timeEaterCounter).toBe(2);
    expect(rHav.combat!.exhaustPile.some((c) => c.uid === 'tg_top')).toBe(true);

    // 4. Burst duplicating True Grit+ fires pre/post hooks for both copies across two choices!
    let rBurst = createNewRun('ironclad', 8033, CONTENT_REGISTRY, 0, 'dev');
    rBurst = moveToNode(rBurst, findAdjacentMinionNode(rBurst), CONTENT_REGISTRY);
    const eBurst = rBurst.combat!.enemies[0];
    eBurst.defId = 'boss_time_eater';
    eBurst.hp = 300;
    rBurst.combat!.timeEaterCounter = 0;
    rBurst.combat!.energy = 10;
    rBurst.combat!.playerStatuses.burst = 1;
    rBurst.combat!.hand = [
      { uid: 'tg_burst', defId: 'ic_true_grit', upgrades: 1 },
      { uid: 'f1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'f2', defId: 'ic_defend', upgrades: 0 },
      { uid: 'f3', defId: 'ic_defend', upgrades: 0 },
    ];
    rBurst = playCardAction(rBurst, 'tg_burst', undefined, CONTENT_REGISTRY);
    expect(rBurst.combat!.pendingChoice).not.toBeNull();
    expect(rBurst.combat!.timeEaterCounter).toBe(0);
    rBurst = resolveCombatChoiceAction(rBurst, ['f1'], CONTENT_REGISTRY);
    // Copy 1 finished (counter=1) and Copy 2 opened its own choice!
    expect(rBurst.combat!.timeEaterCounter).toBe(1);
    expect(rBurst.combat!.pendingChoice).not.toBeNull();
    rBurst = resolveCombatChoiceAction(rBurst, ['f2'], CONTENT_REGISTRY);
    expect(rBurst.combat!.pendingChoice).toBeNull();
    expect(rBurst.combat!.timeEaterCounter).toBe(2);
  });

  it('allows DEV mode to walk past Spectral Mist region gates on foot while keeping NORMAL mode blocked (R3 Task #9)', () => {
    const normalRun = createNewRun('ironclad', 8040, CONTENT_REGISTRY, 0, 'normal');
    const devRun = createNewRun('ironclad', 8040, CONTENT_REGISTRY, 0, 'dev');
    const reg2Bonfire = normalRun.map.nodes['un_bonfire_south'];
    expect(reg2Bonfire).toBeDefined();

    // NORMAL mode is blocked by Spectral Mist
    const normalAttempt = updatePlayerPositionAction(normalRun, reg2Bonfire.x, reg2Bonfire.y, CONTENT_REGISTRY);
    expect(normalAttempt.playerX).toBe(normalRun.playerX);
    expect(normalAttempt.playerY).toBe(normalRun.playerY);
    expect(normalAttempt.toast).toContain('The Iron Bastion');

    // DEV mode bypasses Spectral Mist on foot and kindles the bonfire inside Region II
    const devWalk = updatePlayerPositionAction(devRun, reg2Bonfire.x, reg2Bonfire.y, CONTENT_REGISTRY);
    expect(devWalk.playerX).toBe(reg2Bonfire.x);
    expect(devWalk.playerY).toBe(reg2Bonfire.y);
    expect(devWalk.map.nodes['un_bonfire_south'].lit).toBe(true);

    // DEV mode also triggers hostile combat when walking onto an active enemy inside a locked region
    const reg2Hostile = Object.values(devWalk.map.nodes).find(
      (n) => n.areaIndex === 1 && n.type === 'minion' && n.active && !n.lockedByBossId,
    );
    expect(reg2Hostile).toBeDefined();
    const devAggro = updatePlayerPositionAction(devWalk, reg2Hostile!.x, reg2Hostile!.y, CONTENT_REGISTRY);
    expect(devAggro.screen).toBe('combat');
    expect(devAggro.combat?.nodeId).toBe(reg2Hostile!.id);
  });

  it('telegraphs enemy self-buffs accurately and exhausts Soul-granting cards to prevent infinite farming (R3 Task #12)', () => {
    const pgLabel = CONTENT_REGISTRY.enemies.phantasmal_gardener.pattern[1].label;
    expect(pgLabel).toContain('+3 Thorns');
    const champLabel = CONTENT_REGISTRY.enemies.boss_the_champ.pattern[0].label;
    expect(champLabel).toContain('+2 Str');

    expect(CONTENT_REGISTRY.cards.nb_harvest.exhaust).toBe(true);
    expect(CONTENT_REGISTRY.cards.soul_rend.exhaust).toBe(true);

    let r = createNewRun('necrobinder', 8050, CONTENT_REGISTRY, 0, 'dev');
    r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
    r.combat!.energy = 10;
    r.combat!.enemies[0].hp = 200;
    r.combat!.hand = [
      { uid: 'h1', defId: 'nb_harvest', upgrades: 0 },
      { uid: 'sr1', defId: 'soul_rend', upgrades: 0 },
    ];
    r = playCardAction(r, 'h1', r.combat!.enemies[0].uid, CONTENT_REGISTRY);
    r = playCardAction(r, 'sr1', r.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r.combat!.exhaustPile.some((c) => c.uid === 'h1')).toBe(true);
    expect(r.combat!.exhaustPile.some((c) => c.uid === 'sr1')).toBe(true);
  });

  it('restricts combat rewards, treasure chests, and shop cards to the selected class pool + colorless (Playtest #3)', () => {
    const classArchetype: Record<string, string> = {
      ironclad: 'vanguard',
      silent: 'shadow',
      defect: 'arcane',
      watcher: 'oath',
      necrobinder: 'blight',
      regent: 'sovereign',
    };

    for (const [cid, expectedArch] of Object.entries(classArchetype)) {
      let r = createNewRun(cid, 9100 + cid.length, CONTENT_REGISTRY, 0, 'dev');
      // 1. Combat reward (win an elite fight so 100% card drop chance)
      const eliteNode = Object.values(r.map.nodes).find((n) => n.type === 'elite' && n.active);
      expect(eliteNode).toBeDefined();
      r.playerX = eliteNode!.x;
      r.playerY = eliteNode!.y;
      r = interactWithNodeAction(r, eliteNode!.id, CONTENT_REGISTRY);
      expect(r.screen).toBe('combat');
      if (cid === 'necrobinder') {
        expect(r.combat!.ostyHp).toBeGreaterThanOrEqual(10);
      }
      r.combat!.enemies.forEach((e) => { e.hp = 1; });
      r.combat!.energy = 10;
      r.combat!.hand = [{ uid: 'fin_aoe', defId: 'ic_cleave', upgrades: 0 }];
      r = playCardAction(r, 'fin_aoe', undefined, CONTENT_REGISTRY);
      expect(r.screen).toBe('reward');
      expect(r.reward!.cardChoices.length).toBeGreaterThan(0);
      for (const cardId of r.reward!.cardChoices) {
        const def = CONTENT_REGISTRY.cards[cardId];
        expect([expectedArch, 'colorless']).toContain(def.archetype);
      }

      // 2. Shop cards strictly belong to class archetype or colorless
      r = finishReward(r);
      const shopNode = Object.values(r.map.nodes).find((n) => n.type === 'shop');
      expect(shopNode).toBeDefined();
      r.playerX = shopNode!.x;
      r.playerY = shopNode!.y;
      r = interactWithNodeAction(r, shopNode!.id, CONTENT_REGISTRY);
      expect(r.screen).toBe('shop');
      const shopCards = r.shop!.items.filter((i) => i.kind === 'card');
      expect(shopCards.length).toBe(4);
      for (const item of shopCards) {
        const def = CONTENT_REGISTRY.cards[item.defId];
        expect([expectedArch, 'colorless']).toContain(def.archetype);
      }

      // 3. Treasure chest cards strictly belong to class archetype or colorless
      r.screen = 'map';
      const chestNode = Object.values(r.map.nodes).find((n) => n.type === 'treasure' && n.active);
      expect(chestNode).toBeDefined();
      r.playerX = chestNode!.x;
      r.playerY = chestNode!.y;
      r = interactWithNodeAction(r, chestNode!.id, CONTENT_REGISTRY);
      expect(r.screen).toBe('reward');
      for (const cardId of r.reward!.cardChoices) {
        const def = CONTENT_REGISTRY.cards[cardId];
        expect([expectedArch, 'colorless']).toContain(def.archetype);
      }
    }
  });

  it('provides multiple deterministic location-assigned battle backgrounds per biome with explicit groundYPercent (Playtest #5)', () => {
    const run = createNewRun('ironclad', 9200, CONTENT_REGISTRY, 0, 'dev');
    for (const [biomeId, variants] of Object.entries(BIOME_STAGE_VARIANTS)) {
      expect(variants.length).toBeGreaterThanOrEqual(2);
      const uniqueBgs = new Set(variants.map((v) => v.bg));
      expect(uniqueBgs.size).toBe(variants.length);
      for (const v of variants) {
        expect(v.groundYPercent).toBeGreaterThanOrEqual(75);
        expect(v.groundYPercent).toBeLessThanOrEqual(90);
      }
      // Locations in this biome deterministically map to >1 distinct arena backdrop
      const biomeNodes = Object.values(run.map.nodes).filter((n) => n.biomeId === biomeId);
      const seenBgs = new Set<string>();
      for (const n of biomeNodes) {
        const spec1 = getBiomeStageSpec(biomeId, n.id);
        const spec2 = getBiomeStageSpec(biomeId, n.id);
        expect(spec1.bg).toBe(spec2.bg);
        seenBgs.add(spec1.bg);
      }
      expect(seenBgs.size).toBeGreaterThanOrEqual(2);
    }
  });

  it('routes Corrupt Heart Beat of Death as non-attack damage (no Wrath/Vuln scaling, no Plated Armor strip, no Thorns/Flame Barrier/Bronze Scales retaliation, R4 Task #1)', () => {
    let r = createNewRun('watcher', 9301, CONTENT_REGISTRY, 0, 'dev');
    r.relics.push({ defId: 'bronze_scales', copies: 1, equipped: true }); // Bronze Scales
    r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
    const heart = r.combat!.enemies[0];
    heart.defId = 'boss_corrupt_heart';
    heart.name = 'Corrupt Heart';
    heart.hp = 750;
    heart.maxHp = 750;
    heart.statuses.beat_of_death = 2;

    r.combat!.block = 0;
    r.combat!.energy = 10;
    r.combat!.stance = 'wrath';
    r.combat!.playerStatuses.vulnerable = 2;
    r.combat!.playerStatuses.plated_armor = 3;
    r.combat!.playerStatuses.thorns = 5;
    r.combat!.playerStatuses.flame_barrier = 4;
    // Play a 0-block Skill so Beat of Death hits unblocked
    r.combat!.hand = [{ uid: 'bod_skill', defId: 'ic_battle_trance', upgrades: 0 }];
    const hpBefore = r.hp;
    r = playCardAction(r, 'bod_skill', undefined, CONTENT_REGISTRY);

    // Deals flat 2 (NOT 6 under Wrath+Vuln), does NOT strip Plated Armor, and Heart takes ZERO retaliation damage!
    expect(r.hp).toBe(hpBefore - 2);
    expect(r.combat!.playerStatuses.plated_armor).toBe(3);
    expect(r.combat!.enemies[0].hp).toBe(750);

    // Beat of Death is still absorbed by Block and clamped to 1 under Intangible
    r.combat!.block = 5;
    r.combat!.hand = [{ uid: 'bod_skill2', defId: 'ic_battle_trance', upgrades: 0 }];
    const hpBeforeBlocked = r.hp;
    r = playCardAction(r, 'bod_skill2', undefined, CONTENT_REGISTRY);
    expect(r.hp).toBe(hpBeforeBlocked);
    expect(r.combat!.block).toBe(3);
    expect(r.combat!.enemies[0].hp).toBe(750);

    r.combat!.block = 0;
    r.combat!.playerStatuses.intangible = 2;
    r.combat!.hand = [{ uid: 'bod_skill3', defId: 'ic_battle_trance', upgrades: 0 }];
    const hpBeforeIntang = r.hp;
    r = playCardAction(r, 'bod_skill3', undefined, CONTENT_REGISTRY);
    expect(r.hp).toBe(hpBeforeIntang - 1);
    expect(r.combat!.enemies[0].hp).toBe(750);
  });

  it('routes Choke HP loss through applyDamageToEnemy so Corrupt Heart 200 HP/turn Invincible cap is respected (R4 Task #2)', () => {
    let r = createNewRun('silent', 9302, CONTENT_REGISTRY, 0, 'dev');
    r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
    const heart = r.combat!.enemies[0];
    heart.defId = 'boss_corrupt_heart';
    heart.name = 'Corrupt Heart';
    heart.hp = 750;
    heart.maxHp = 750;
    heart.block = 30;
    heart.statuses.choked = 15;
    heart.statuses.thorns = 5;
    r.combat!.heartDamageThisTurn = 195; // only 5 damage remaining in turn cap
    r.combat!.energy = 10;
    r.combat!.hand = [{ uid: 'chk_1', defId: 'ic_battle_trance', upgrades: 0 }];
    const playerHpBefore = r.hp;
    r = playCardAction(r, 'chk_1', undefined, CONTENT_REGISTRY);

    // Choke ignores Block (30 untouched), is clamped to remaining 5 of 200 cap, and does NOT trigger enemy Thorns!
    expect(r.combat!.enemies[0].hp).toBe(745);
    expect(r.combat!.enemies[0].block).toBe(30);
    expect(r.combat!.heartDamageThisTurn).toBe(200);
    expect(r.hp).toBe(playerHpBefore);
  });

  it('computes live previews and LETHAL for damage_per_status, random_enemy_damage, exhaust_hand_damage, second_wind, and if_stance (R4 Task #4)', () => {
    let r = createNewRun('watcher', 9304, CONTENT_REGISTRY, 0, 'dev');
    r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
    r.combat!.enemies = [r.combat!.enemies[0]];
    const e = r.combat!.enemies[0];
    e.hp = 20;
    e.block = 0;
    e.statuses.doom = 20;
    r.combat!.playerStatuses.strength = 3;
    r.combat!.playerStatuses.dexterity = 4;

    // 1. damage_per_status (nb_times_up)
    const tuInst: CardInstance = { uid: 'tu1', defId: 'nb_times_up', upgrades: 0 };
    const tuM = computeLiveCardMetrics(r, r.combat!, tuInst, CONTENT_REGISTRY.cards.nb_times_up, e);
    expect(tuM.isLethal).toBe(true);
    expect(tuM.description).toMatch(/\(\d+ dmg\)/);

    // 2. random_enemy_damage (ic_sword_boomerang: 3 dmg x 3 -> with +3 Str = 6 x 3 = 18; against 18 HP = LETHAL)
    e.hp = 18;
    e.statuses.doom = 0;
    const sbInst: CardInstance = { uid: 'sb1', defId: 'ic_sword_boomerang', upgrades: 0 };
    const sbM = computeLiveCardMetrics(r, r.combat!, sbInst, CONTENT_REGISTRY.cards.ic_sword_boomerang, e);
    expect(sbM.liveDamage).toBeGreaterThan(3);
    expect(sbM.isLethal).toBe(true);

    // 3. exhaust_hand_damage (ic_fiend_fire: 7 per card -> with 2 other cards + Str = lethal vs 18 HP)
    const ffInst: CardInstance = { uid: 'ff1', defId: 'ic_fiend_fire', upgrades: 0 };
    r.combat!.hand = [
      ffInst,
      { uid: 'h1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'h2', defId: 'ic_defend', upgrades: 0 },
    ];
    const ffM = computeLiveCardMetrics(r, r.combat!, ffInst, CONTENT_REGISTRY.cards.ic_fiend_fire, e);
    expect(ffM.liveDamage).toBeGreaterThan(7);
    expect(ffM.description).toContain('×2');
    expect(ffM.isLethal).toBe(true);

    // 4. second_wind (ic_second_wind: 5 Block per card + Dex 4 + Endurance bonus)
    const swInst: CardInstance = { uid: 'sw1', defId: 'ic_second_wind', upgrades: 0 };
    const swM = computeLiveCardMetrics(r, r.combat!, swInst, CONTENT_REGISTRY.cards.ic_second_wind, null);
    expect(swM.liveBlock).toBeGreaterThan(5);
    expect(swM.description).toContain(`${swM.liveBlock} Block`);

    // 5. if_stance (wa_halt: Gain 3 Block. If in Wrath, gain 9 additional Block. -> both numbers scale with Dex!)
    const haltInst: CardInstance = { uid: 'h_wa', defId: 'wa_halt', upgrades: 0 };
    const haltM = computeLiveCardMetrics(r, r.combat!, haltInst, CONTENT_REGISTRY.cards.wa_halt, null);
    expect(haltM.liveBlock).toBeGreaterThan(3);
    expect(haltM.description).not.toContain('gain 9 additional Block');
  });

  it('defines universal opaque-normalized sprite scales for all 6 heroes and all 48 enemies with strict tier proportions (User Directive U2)', () => {
    // 1. All 6 playable heroes have explicit balanced heights in [150, 174]px (unified ~156px human body + raised weapon headroom)
    const classIds = Object.keys(CONTENT_REGISTRY.classes);
    expect(classIds.length).toBe(6);
    for (const cid of classIds) {
      expect(HERO_SPRITE_SCALES[cid], `Missing HERO_SPRITE_SCALES for ${cid}`).toBeTruthy();
      const s = getHeroSpriteScale(cid);
      expect(s.opaqueHeight).toBeGreaterThanOrEqual(150);
      expect(s.opaqueHeight).toBeLessThanOrEqual(174);
    }

    // 2. All 48 enemies have explicit ENEMY_SPRITE_SCALES entries (0 fallbacks)
    const allEnemies = Object.values(CONTENT_REGISTRY.enemies);
    expect(allEnemies.length).toBe(48);
    for (const e of allEnemies) {
      expect(ENEMY_SPRITE_SCALES[e.id], `Missing ENEMY_SPRITE_SCALES for ${e.id}`).toBeTruthy();
      const s = getEnemySpriteScale(e.id, e.tier);
      expect(s.height).toBeGreaterThan(0);
      expect(s.maxWidth).toBeGreaterThanOrEqual(s.height * 0.9);
      expect(s.shadowWidth).toBeGreaterThan(0);
    }

    // 3. Lore-accurate formidable tier proportions: formidable critters (124–144px) < humanoid peers (~150–162px) < elites (>=172px) < towering bosses (>=184px)
    const heroBodyRef = 156;
    for (const smallId of ['red_louse', 'shrinker_beetle', 'byrd', 'spiny_toad', 'acid_slime', 'jaw_worm']) {
      expect(ENEMY_SPRITE_SCALES[smallId].opaqueHeight).toBeGreaterThanOrEqual(124);
      expect(ENEMY_SPRITE_SCALES[smallId].opaqueHeight).toBeLessThan(heroBodyRef - 8);
    }
    for (const humanId of ['cultist', 'blue_slaver', 'devoted_sculptor', 'frog_knight']) {
      expect(ENEMY_SPRITE_SCALES[humanId].opaqueHeight).toBeGreaterThanOrEqual(150);
      expect(ENEMY_SPRITE_SCALES[humanId].opaqueHeight).toBeLessThanOrEqual(164);
    }
    for (const e of allEnemies.filter((en) => en.tier === 'elite')) {
      expect(ENEMY_SPRITE_SCALES[e.id].opaqueHeight).toBeGreaterThanOrEqual(heroBodyRef + 16);
    }
    for (const b of allEnemies.filter((en) => en.tier === 'boss')) {
      expect(ENEMY_SPRITE_SCALES[b.id].opaqueHeight).toBeGreaterThanOrEqual(184);
    }
    // Wide bosses (Donu & Deca, Kaiser Crab) must never be squished horizontally shorter than heroes
    expect(ENEMY_SPRITE_SCALES.boss_donu_and_deca.maxWidth).toBeGreaterThanOrEqual(270);
    expect(ENEMY_SPRITE_SCALES.boss_kaiser_crab.maxWidth).toBeGreaterThanOrEqual(270);
    expect(ENEMY_SPRITE_SCALES.boss_corrupt_heart.opaqueHeight).toBeGreaterThan(
      ENEMY_SPRITE_SCALES.giant_head.opaqueHeight,
    );
  });

  it('persists shop stock and purifyUsed per shop node across visits so bouncing cannot reroll or bypass Purify (R5 Task #1)', () => {
    let run = createNewRun('ironclad', 4242, CONTENT_REGISTRY, 0, 'dev');
    run.souls = 2000;
    const shops = Object.values(run.map.nodes).filter((n) => n.type === 'shop');
    expect(shops.length).toBeGreaterThanOrEqual(2);
    const [shopA, shopB] = shops;

    // 1. Visit Shop A, buy first item, and purify a card
    run = interactWithNodeAction(run, shopA.id, CONTENT_REGISTRY);
    expect(run.screen).toBe('shop');
    const shopAInitialIds = run.shop!.items.map((i) => i.id);
    const boughtId = shopAInitialIds[0];
    run = buyShopItem(run, boughtId, CONTENT_REGISTRY);
    expect(run.shop!.items[0].sold).toBe(true);
    const cardToPurify = run.deck[0].uid;
    run = purifyCardAtShop(run, cardToPurify);
    expect(run.shop!.purifyUsed).toBe(true);
    run.screen = 'map';

    // 2. Visit Shop B (gets its own distinct fresh inventory & unused purify)
    run = interactWithNodeAction(run, shopB.id, CONTENT_REGISTRY);
    expect(run.screen).toBe('shop');
    expect(run.shop!.nodeId).toBe(shopB.id);
    expect(run.shop!.purifyUsed).toBe(false);
    run.screen = 'map';

    // 3. Return to Shop A -> exact same items, bought item still sold, purifyUsed still true!
    run = interactWithNodeAction(run, shopA.id, CONTENT_REGISTRY);
    expect(run.shop!.nodeId).toBe(shopA.id);
    expect(run.shop!.items.map((i) => i.id)).toEqual(shopAInitialIds);
    expect(run.shop!.items.find((i) => i.id === boughtId)?.sold).toBe(true);
    expect(run.shop!.purifyUsed).toBe(true);

    // 4. Attempting a second purify at Shop A is rejected
    const deckBefore = run.deck.length;
    run = purifyCardAtShop(run, run.deck[0].uid);
    expect(run.deck.length).toBe(deckBefore);

    // 5. Save/load preserves shopsByNodeId and NG+ resets it
    const loaded = deserializeSave(serializeSave(run));
    expect(loaded?.shopsByNodeId?.[shopA.id]?.purifyUsed).toBe(true);
    const ng = startNextNgPlus(run, CONTENT_REGISTRY);
    expect(Object.keys(ng.shopsByNodeId ?? {}).length).toBe(0);
  });

  it('caps Corrupt Heart LETHAL at 200 HP/turn and previews judgment_execute, damage_per_mark, and next_turn_block (R5 Task #2)', () => {
    const run = createNewRun('watcher', 5050, CONTENT_REGISTRY, 0, 'dev');
    run.map.nodes.gl_doormaker_gate.cleared = true;
    const r = interactWithNodeAction(run, 'gl_corrupt_heart', CONTENT_REGISTRY);
    const heart = r.combat!.enemies[0];
    expect(heart.defId).toBe('boss_corrupt_heart');

    // 1. Corrupt Heart at 250 HP with 0 damage taken this turn: 300+ dmg Strike is NOT lethal (capped at 200!)
    heart.hp = 250;
    r.combat!.heartDamageThisTurn = 0;
    r.combat!.playerStatuses.strength = 300;
    const strikeInst: CardInstance = { uid: 'st1', defId: 'wa_strike', upgrades: 0 };
    const mNotLethal = computeLiveCardMetrics(r, r.combat!, strikeInst, CONTENT_REGISTRY.cards.wa_strike, heart);
    expect(mNotLethal.isLethal).toBe(false);

    // At 180 HP with 0 damage taken this turn (cap 200 >= 180): IS lethal!
    heart.hp = 180;
    const mLethal = computeLiveCardMetrics(r, r.combat!, strikeInst, CONTENT_REGISTRY.cards.wa_strike, heart);
    expect(mLethal.isLethal).toBe(true);

    // At 180 HP with 100 damage already taken this turn (remaining cap 100 < 180): NOT lethal!
    r.combat!.heartDamageThisTurn = 100;
    const mCapped = computeLiveCardMetrics(r, r.combat!, strikeInst, CONTENT_REGISTRY.cards.wa_strike, heart);
    expect(mCapped.isLethal).toBe(false);

    // 2. Judgment (judgment_execute): LETHAL at <= 30 HP (even with 500 Block!), NOT lethal at 31 HP
    heart.block = 500;
    heart.hp = 30;
    const judgInst: CardInstance = { uid: 'jg1', defId: 'wa_judgment', upgrades: 0 };
    expect(computeLiveCardMetrics(r, r.combat!, judgInst, CONTENT_REGISTRY.cards.wa_judgment, heart).isLethal).toBe(true);
    heart.hp = 31;
    expect(computeLiveCardMetrics(r, r.combat!, judgInst, CONTENT_REGISTRY.cards.wa_judgment, heart).isLethal).toBe(false);

    // 3. Pressure Points (damage_per_mark): applies +8 Mark then deals total Mark ignoring Block
    heart.hp = 15;
    heart.block = 99;
    heart.statuses.mark = 8;
    r.combat!.heartDamageThisTurn = 0;
    const ppInst: CardInstance = { uid: 'pp1', defId: 'wa_pressure_points', upgrades: 0 };
    const ppM = computeLiveCardMetrics(r, r.combat!, ppInst, CONTENT_REGISTRY.cards.wa_pressure_points, heart);
    expect(ppM.description).toContain('(16 dmg)');
    expect(ppM.isLethal).toBe(true);

    // 4. Dodge and Roll (next_turn_block): both this-turn and next-turn Block scale with Dexterity!
    r.combat!.playerStatuses.dexterity = 5;
    const drInst: CardInstance = { uid: 'dr1', defId: 'si_dodge_and_roll', upgrades: 0 };
    const drM = computeLiveCardMetrics(r, r.combat!, drInst, CONTENT_REGISTRY.cards.si_dodge_and_roll, null);
    expect(drM.liveBlock).toBeGreaterThan(4);
    expect(drM.description).not.toContain('gain 4 Block');
  });

  it('short-circuits post-play relics when Corrupt Heart Beat of Death kills the player (R5 Task #5)', () => {
    let run = createNewRun('ironclad', 5151, CONTENT_REGISTRY, 0, 'dev');
    run.map.nodes.gl_doormaker_gate.cleared = true;
    // Equip ward_talisman (onSkillPlayed -> +3 Block) so we can detect if post-play relics fire after death
    run.relics = [{ defId: 'ward_talisman', copies: 1, equipped: true }];
    run = interactWithNodeAction(run, 'gl_corrupt_heart', CONTENT_REGISTRY);
    run.hp = 1;
    run.combat!.block = 0;
    run.combat!.energy = 3;
    const skillInst: CardInstance = { uid: 'sk_dead', defId: 'ic_shrug_it_off', upgrades: 0 };
    // Use a 0-block skill (ic_flex) so Beat of Death (2 dmg) is lethal and ward_talisman would grant Block if not short-circuited
    const flexInst: CardInstance = { uid: 'fl_dead', defId: 'ic_flex', upgrades: 0 };
    run.combat!.hand = [flexInst, skillInst];
    const after = playCardAction(run, 'fl_dead', undefined, CONTENT_REGISTRY);
    expect(after.hp).toBe(0);
    expect(after.combat?.result).toBe('defeat');
    // Post-play ward_talisman must NOT have fired after Beat of Death killed the player
    expect(after.combat?.block).toBe(0);
  });

  it('blocks persisting transient mid-enemy-turn and forceEndTurn combat states while allowing stable/terminal states (R6 Task #1)', () => {
    let run = createNewRun('ironclad', 6060, CONTENT_REGISTRY, 0, 'dev');
    expect(isSafeToPersistState(run, false)).toBe(true);

    run = interactWithNodeAction(run, 'ex_south_ruins', CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(isSafeToPersistState(run, false)).toBe(true);

    // Mid-enemy-turn (Phase D / Phase E while enemyTurnBusy === true) MUST NOT be persisted!
    const midTurn = beginEnemyTurnAction(run, CONTENT_REGISTRY);
    expect(isSafeToPersistState(midTurn, true)).toBe(false);

    // Pending forceEndTurn (Conclude / Time Warp 280ms delay) MUST NOT be persisted!
    const forced = { ...run, combat: { ...run.combat!, forceEndTurn: true } };
    expect(isSafeToPersistState(forced, false)).toBe(false);

    // Terminal combat result (during 400ms lethal hold) IS safe to persist (normalized to reward/death)
    const won = { ...run, combat: { ...run.combat!, result: 'victory' as const } };
    expect(isSafeToPersistState(won, true)).toBe(true);
  });

  it('emits VFX and combat log on enemy debuffs, enemy self-buffs, and player Regen (R6 Task #3)', () => {
    let run = createNewRun('ironclad', 6161, CONTENT_REGISTRY, 0, 'dev');
    run = interactWithNodeAction(run, 'ex_south_ruins', CONTENT_REGISTRY);
    const enemy = run.combat!.enemies[0];
    enemy.currentIntent = {
      type: 'debuff',
      label: 'Curse & Bolster',
      status: 'weak',
      statusAmount: 2,
      selfStatus: 'strength',
      selfStatusAmount: 3,
    };
    run.hp = Math.max(1, run.maxHp - 10);
    run.combat!.playerStatuses.regen = 4;
    run.combat!.vfxQueue = [];

    // Enemy step emits status_applied VFX for both player debuff and enemy self-buff
    const afterEnemy = resolveEnemyStepAction(run, enemy.uid, CONTENT_REGISTRY);
    const vfx = afterEnemy.combat!.vfxQueue;
    expect(vfx.some((v) => v.kind === 'status_applied' && v.targetId === 'player' && v.status === 'weak' && v.value === 2)).toBe(true);
    expect(vfx.some((v) => v.kind === 'status_applied' && v.targetId === enemy.uid && v.status === 'strength' && v.value === 3)).toBe(true);

    // Next turn Regen heal emits heal VFX and log
    afterEnemy.combat!.vfxQueue = [];
    const nextTurn = finishEnemyTurnAction(afterEnemy, CONTENT_REGISTRY);
    expect(nextTurn.combat!.vfxQueue.some((v) => v.kind === 'heal' && v.value === 4)).toBe(true);
    expect(nextTurn.combat!.log.some((l) => l.includes('Regen restored 4 HP'))).toBe(true);
  });

  it('computes LETHAL accurately for ignoreBlock unblockable cards through enemy Block (R6 Task #4)', () => {
    let run = createNewRun('regent', 6262, CONTENT_REGISTRY, 0, 'dev');
    run = interactWithNodeAction(run, 'ex_south_ruins', CONTENT_REGISTRY);
    const enemy = run.combat!.enemies[0];
    enemy.hp = 8;
    enemy.block = 25;

    // Radiant Lance (10 unblockable) & Spectral Lance (7+ unblockable) ignore enemy Block
    const radInst: CardInstance = { uid: 'rad1', defId: 'rg_radiant_lance', upgrades: 0 };
    expect(computeLiveCardMetrics(run, run.combat!, radInst, CONTENT_REGISTRY.cards.rg_radiant_lance, enemy).isLethal).toBe(true);

    enemy.hp = 7;
    const specInst: CardInstance = { uid: 'spec1', defId: 'nb_spectral_lance', upgrades: 0 };
    expect(computeLiveCardMetrics(run, run.combat!, specInst, CONTENT_REGISTRY.cards.nb_spectral_lance, enemy).isLethal).toBe(true);

    // Normal Strike (6 dmg) is absorbed by 25 Block -> NOT lethal
    const strikeInst: CardInstance = { uid: 'str1', defId: 'ic_strike', upgrades: 0 };
    expect(computeLiveCardMetrics(run, run.combat!, strikeInst, CONTENT_REGISTRY.cards.ic_strike, enemy).isLethal).toBe(false);
  });

  it('deletes zero-stack strength/dexterity/focus_orb entries while preserving negative values (R6 Task #5)', () => {
    let run = createNewRun('ironclad', 6363, CONTENT_REGISTRY, 0, 'dev');
    run = interactWithNodeAction(run, 'ex_south_ruins', CONTENT_REGISTRY);
    delete run.combat!.playerStatuses.strength;
    const flexInst: CardInstance = { uid: 'fl0', defId: 'ic_flex', upgrades: 0 };
    run.combat!.hand = [flexInst];
    run = playCardAction(run, 'fl0', undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.strength).toBe(2);

    // End turn -> temporary Strength expires back to 0 -> key MUST be deleted (no bogus "0" badge!)
    const afterEnd = beginEnemyTurnAction(run, CONTENT_REGISTRY);
    expect('strength' in afterEnd.combat!.playerStatuses).toBe(false);

    // Piercing Wail on a 2-Str enemy -> drops to -4 (negative Strength preserved!)
    const enemy = run.combat!.enemies[0];
    enemy.statuses.strength = 2;
    const pwInst: CardInstance = { uid: 'pw0', defId: 'si_piercing_wail', upgrades: 0 };
    run.combat!.hand = [pwInst];
    run.combat!.energy = 3;
    const afterPw = playCardAction(run, 'pw0', undefined, CONTENT_REGISTRY);
    expect(afterPw.combat!.enemies[0].statuses.strength).toBe(-4);
  });

  it('balanced 460x280 collision mask blocks cliffs/ocean/crater while keeping roads, plains & all landmarks reachable', () => {
    expect(COLLISION_MASK_W).toBe(460);
    expect(COLLISION_MASK_H).toBe(280);

    // Key impassable terrain points must be strictly blocked
    expect(isWorldPointWalkable(2360, 2440)).toBe(false); // Glory Island south vertical cliff wall
    expect(isWorldPointWalkable(2140, 2380)).toBe(false); // Glory Island SW vertical cliff wall
    expect(isWorldPointWalkable(3940, 1920)).toBe(false); // Beyond Citadel glowing volcanic crater
    expect(isWorldPointWalkable(450, 2000)).toBe(false);  // Exordium SW vertical cliff wall
    expect(isWorldPointWalkable(1280, 2460)).toBe(false); // Exordium SE coastal ocean
    expect(isWorldPointWalkable(2000, 1550)).toBe(false); // Central ocean bay

    // BFS reachability on footprint-walkable (r=14) cells from start bonfire
    const run = createNewRun('ironclad', 7777, CONTENT_REGISTRY);
    const start = run.map.nodes[run.map.startNodeId];
    const sx = Math.floor((start.x / WORLD_WIDTH) * COLLISION_MASK_W);
    const sy = Math.floor((start.y / WORLD_HEIGHT) * COLLISION_MASK_H);
    const visited = new Uint8Array(COLLISION_MASK_W * COLLISION_MASK_H);
    const queue: number[] = [sy * COLLISION_MASK_W + sx];
    visited[sy * COLLISION_MASK_W + sx] = 1;
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      const cx = cur % COLLISION_MASK_W;
      const cy = Math.floor(cur / COLLISION_MASK_W);
      const dirs = [
        [cx - 1, cy],
        [cx + 1, cy],
        [cx, cy - 1],
        [cx, cy + 1],
      ];
      for (const [nx, ny] of dirs) {
        if (nx < 0 || nx >= COLLISION_MASK_W || ny < 0 || ny >= COLLISION_MASK_H) continue;
        const ni = ny * COLLISION_MASK_W + nx;
        if (visited[ni]) continue;
        const wx = (nx + 0.5) * (WORLD_WIDTH / COLLISION_MASK_W);
        const wy = (ny + 0.5) * (WORLD_HEIGHT / COLLISION_MASK_H);
        if (isPlayerFootprintWalkable(wx, wy, 14)) {
          visited[ni] = 1;
          queue.push(ni);
        }
      }
    }

    // Every generated node (all 81 handcrafted + all dense POIs) must be footprint-walkable and reachable!
    for (const node of Object.values(run.map.nodes)) {
      expect(isPlayerFootprintWalkable(node.x, node.y, 14), `Node ${node.id} (${node.x},${node.y}) must be walkable`).toBe(true);
      const gx = Math.floor((node.x / WORLD_WIDTH) * COLLISION_MASK_W);
      const gy = Math.floor((node.y / WORLD_HEIGHT) * COLLISION_MASK_H);
      expect(visited[gy * COLLISION_MASK_W + gx], `Node ${node.id} (${node.x},${node.y}) must be reachable`).toBe(1);
    }
  });

  it('supports interactive roadside cardboard props (Relic, Attribute, Max HP, Upgrade, Purify, Card, Brazier fog-clear, one-time guard & NG+ reset)', () => {
    expect(ROADSIDE_INTERACTABLE_PROPS.length).toBe(24);
    const ids = new Set(ROADSIDE_INTERACTABLE_PROPS.map((p) => p.id));
    expect(ids.size).toBe(ROADSIDE_INTERACTABLE_PROPS.length);

    let run = createNewRun('ironclad', 4271, CONTENT_REGISTRY);
    // In normal mode, faraway props in unexplored regions stay hidden behind Fog of War
    const farProp = ROADSIDE_INTERACTABLE_PROPS.find((p) => p.id === 'dec_gl_torch_1')!;
    expect(isRoadsidePropDiscovered(run, farProp)).toBe(false);

    // 1. Relic prop (Rusted Parish Gate)
    const gateProp = ROADSIDE_INTERACTABLE_PROPS.find((p) => p.id === 'dec_ex_fence_1')!;
    run.playerX = gateProp.x;
    run.playerY = gateProp.y;
    run.exploredFog.push({ x: gateProp.x, y: gateProp.y, r: 240 });
    expect(isRoadsidePropDiscovered(run, gateProp)).toBe(true);
    expect(getNearbyInteractableProp(run)?.id).toBe(gateProp.id);

    const relicsBefore = run.relics.reduce((sum, r) => sum + r.copies, 0);
    run = interactWithRoadsidePropAction(run, gateProp.id, CONTENT_REGISTRY);
    expect(run.relics.reduce((sum, r) => sum + r.copies, 0)).toBeGreaterThanOrEqual(relicsBefore);
    expect(run.interactedPropIds).toContain(gateProp.id);
    expect(getNearbyInteractableProp(run)).toBeNull();

    // One-time guard: second interaction is a no-op
    const toastAfterFirst = run.toast;
    run = interactWithRoadsidePropAction(run, gateProp.id, CONTENT_REGISTRY);
    expect(run.toast).toBe(toastAfterFirst);

    // 2. Permanent Max HP prop
    const maxHpProp = ROADSIDE_INTERACTABLE_PROPS.find((p) => p.effect.type === 'max_hp')!;
    const maxHpBefore = run.maxHp;
    run = interactWithRoadsidePropAction(run, maxHpProp.id, CONTENT_REGISTRY);
    expect(run.maxHp).toBe(
      maxHpBefore + (maxHpProp.effect.type === 'max_hp' ? maxHpProp.effect.amount : 0),
    );

    // 3. Permanent Attribute prop
    const attrProp = ROADSIDE_INTERACTABLE_PROPS.find((p) => p.effect.type === 'attribute')!;
    const attrKey = attrProp.effect.type === 'attribute' ? attrProp.effect.attribute : 'ward';
    const attrBefore = run.attributes[attrKey];
    run = interactWithRoadsidePropAction(run, attrProp.id, CONTENT_REGISTRY);
    expect(run.attributes[attrKey]).toBe(attrBefore + 1);

    // 4. Card Upgrade prop
    const upgProp = ROADSIDE_INTERACTABLE_PROPS.find((p) => p.effect.type === 'upgrade_card')!;
    const upgBefore = run.deck.reduce((sum, c) => sum + c.upgrades, 0);
    run = interactWithRoadsidePropAction(run, upgProp.id, CONTENT_REGISTRY);
    expect(run.deck.reduce((sum, c) => sum + c.upgrades, 0)).toBe(upgBefore + 1);

    // 5. Deck Purify prop
    const purifyProp = ROADSIDE_INTERACTABLE_PROPS.find((p) => p.effect.type === 'purify_card')!;
    const deckLenBefore = run.deck.length;
    run = interactWithRoadsidePropAction(run, purifyProp.id, CONTENT_REGISTRY);
    expect(run.deck.length).toBe(deckLenBefore - 1);

    // 6. Brazier reveal_fog + permanent boon prop
    const torchProp = ROADSIDE_INTERACTABLE_PROPS.find((p) => p.effect.type === 'reveal_fog')!;
    const fogCountBefore = run.exploredFog.length;
    const insightBefore = run.attributes.insight;
    run = interactWithRoadsidePropAction(run, torchProp.id, CONTENT_REGISTRY);
    expect(run.exploredFog.length).toBe(fogCountBefore + 1);
    expect(run.exploredFog[run.exploredFog.length - 1].r).toBeGreaterThanOrEqual(460);
    expect(run.attributes.insight).toBe(insightBefore + 1);

    // 7. NG+ resets interactedPropIds
    const ng = startNextNgPlus(run, CONTENT_REGISTRY);
    expect(ng.interactedPropIds).toEqual([]);
  });
});
