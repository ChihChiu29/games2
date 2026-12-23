import { describe, expect, it } from 'vitest';
import { CONTENT_REGISTRY } from '../data/registry';
import { CARD_ART_MAP } from '../ui/artMap';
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
  upgradeCardAtBonfire,
} from '../engine/game';
import { addRelicToState, getRelicLevel, getRelicValue } from '../engine/relics';

describe('Soulslay Engine Core', () => {
  it('creates deterministic runs and reachable hybrid maps across seeds', () => {
    const run1 = createNewRun('ashen_knight', 12345, CONTENT_REGISTRY);
    const run2 = createNewRun('ashen_knight', 12345, CONTENT_REGISTRY);
    expect(run1.map.nodes).toEqual(run2.map.nodes);
    expect(run1.hp).toBe(computeMaxHp(62, run1.attributes));

    // BFS reachability from startNodeId to boss node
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
    expect(visited.has('crypt_sanctum')).toBe(true);
    expect(visited.size).toBe(Object.keys(run1.map.nodes).length);
  });

  it('supports Focus energy milestones and steep cost curve', () => {
    const run = createNewRun('ashen_knight', 42, CONTENT_REGISTRY);
    const vitCost = getAttributeLevelUpCost(run.level, 'vitality', run.attributes.vitality);
    const focCost = getAttributeLevelUpCost(run.level, 'focus', run.attributes.focus);
    expect(focCost).toBeGreaterThan(vitCost * 2);

    expect(computeBaseEnergy({ ...run.attributes, focus: 9 })).toBe(3);
    expect(computeBaseEnergy({ ...run.attributes, focus: 10 })).toBe(4);
    expect(computeBaseEnergy({ ...run.attributes, focus: 22 })).toBe(5);
  });

  it('handles multi-upgrade cards (Searing Greatsword +1..+5)', () => {
    let run = createNewRun('ashen_knight', 99, CONTENT_REGISTRY);
    run.souls = 5000;
    const gs = run.deck.find((c) => c.defId === 'searing_greatsword')!;
    const def = CONTENT_REGISTRY.cards[gs.defId];

    expect(resolveCard(gs, def).description).toContain('12');
    for (let i = 1; i <= 5; i++) {
      expect(canUpgradeCard(run.deck.find((c) => c.uid === gs.uid)!, def)).toBe(true);
      run = upgradeCardAtBonfire(run, gs.uid, CONTENT_REGISTRY);
      const updated = run.deck.find((c) => c.uid === gs.uid)!;
      expect(updated.upgrades).toBe(i);
      expect(resolveCard(updated, def).description).toContain(String(12 + i * 4));
    }
    expect(canUpgradeCard(run.deck.find((c) => c.uid === gs.uid)!, def)).toBe(false);
  });

  it('merges duplicate relics and scales Lv.1 -> Lv.5', () => {
    const run = createNewRun('ashen_knight', 77, CONTENT_REGISTRY);
    const prism = CONTENT_REGISTRY.relics.ember_prism;

    let res = addRelicToState(run, 'ember_prism');
    expect(res.merged).toBe(false);
    expect(getRelicLevel(1)).toBe(1);
    expect(getRelicValue(prism, 1)).toBe(1);

    // Add 10 more copies -> total 11 copies -> Lv.5 -> +2 Energy!
    for (let i = 0; i < 10; i++) {
      res = addRelicToState(run, 'ember_prism');
    }
    expect(res.merged).toBe(true);
    expect(res.newLevel).toBe(5);
    const inst = run.relics.find((r) => r.defId === 'ember_prism')!;
    expect(inst.copies).toBe(11);
    expect(getRelicValue(prism, inst.copies)).toBe(2);

    // Equip cap enforcement & dismantle
    const r2 = toggleEquipRelicAction(run, 'ember_prism');
    expect(r2.relics.find((r) => r.defId === 'ember_prism')?.equipped).toBe(false);
    const r3 = dismantleRelicAction(r2, 'ember_prism');
    expect(r3.relics.find((r) => r.defId === 'ember_prism')).toBeUndefined();
    expect(r3.souls).toBeGreaterThan(run.souls);
  });

  it('executes full combat, victory reward, bonfire rest & minion respawn', () => {
    let run = createNewRun('ashen_knight', 101, CONTENT_REGISTRY);
    run = moveToNode(run, 'outskirts_gate', CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(run.combat).not.toBeNull();

    // Play turns until combat resolves (win or lose)
    let safety = 0;
    while (run.screen === 'combat' && safety < 40) {
      safety += 1;
      const hand = run.combat!.hand.slice();
      for (const c of hand) {
        if (run.screen !== 'combat') break;
        const target = run.combat!.enemies.find((e) => e.hp > 0)?.uid;
        run = playCardAction(run, c.uid, target, CONTENT_REGISTRY);
      }
      if (run.screen === 'combat') {
        run = endTurnAction(run, CONTENT_REGISTRY);
      }
    }

    expect(run.screen).toBe('reward');
    expect(run.map.nodes.outskirts_gate.active).toBe(false);
    if (run.reward?.cardChoices.length) {
      run = claimCardReward(run, run.reward.cardChoices[0]);
    }
    if (run.reward?.relicDropId) {
      run = claimRelicReward(run);
    }
    run = finishReward(run);
    expect(run.screen).toBe('map');

    // Return to bonfire & rest -> minion reactivates
    run = moveToNode(run, 'outskirts_bonfire', CONTENT_REGISTRY);
    expect(run.screen).toBe('bonfire');
    run = restAtBonfire(run);
    expect(run.hp).toBe(run.maxHp);
    expect(run.map.nodes.outskirts_gate.active).toBe(true);
  });

  it('executes classic Dark Souls corpse-run Bloodstain drop and recovery', () => {
    let run = createNewRun('hollow_thief', 202, CONTENT_REGISTRY);
    run.souls = 250;
    run = moveToNode(run, 'outskirts_gate', CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');

    // Force low HP and end turn so enemies kill the player
    run.hp = 1;
    run.combat!.block = 0;
    run = endTurnAction(run, CONTENT_REGISTRY);

    expect(run.screen).toBe('death');
    expect(run.souls).toBe(0);
    expect(run.bloodstain).toEqual({ nodeId: 'outskirts_gate', souls: 250 });

    // Respawn at bonfire
    run = respawnAtBonfire(run);
    expect(run.screen).toBe('bonfire');
    expect(run.hp).toBe(run.maxHp);
    expect(run.currentNodeId).toBe('outskirts_bonfire');

    // Go back to death node and win -> recover 250 Bloodstain souls!
    run = moveToNode(run, 'outskirts_gate', CONTENT_REGISTRY);
    // Boost strength so we guarantee quick win
    run.combat!.playerStatuses.strength = 40;
    let guard = 0;
    while (run.screen === 'combat' && guard < 10) {
      guard += 1;
      for (const c of run.combat!.hand.slice()) {
        if (run.screen !== 'combat') break;
        const t = run.combat!.enemies.find((e) => e.hp > 0)?.uid;
        run = playCardAction(run, c.uid, t, CONTENT_REGISTRY);
      }
      if (run.screen === 'combat') run = endTurnAction(run, CONTENT_REGISTRY);
    }

    expect(run.screen).toBe('reward');
    expect(run.reward?.recoveredBloodstainSouls).toBe(250);
    expect(run.bloodstain).toBeNull();
    expect(run.souls).toBeGreaterThanOrEqual(250);
  });

  it('plays every card in the registry cleanly without NaN or exceptions', () => {
    const allCardIds = Object.keys(CONTENT_REGISTRY.cards);
    expect(allCardIds.length).toBeGreaterThanOrEqual(25);

    for (const cid of allCardIds) {
      let run = createNewRun('ashen_knight', 303, CONTENT_REGISTRY);
      run = moveToNode(run, 'outskirts_gate', CONTENT_REGISTRY);
      run.combat!.energy = 10;
      const uid = `test_${cid}`;
      run.combat!.hand = [{ uid, defId: cid, upgrades: 0 }];
      const target = run.combat!.enemies[0].uid;
      run = playCardAction(run, uid, target, CONTENT_REGISTRY);
      expect(Number.isNaN(run.hp)).toBe(false);
      expect(Number.isNaN(run.souls)).toBe(false);
      if (run.combat) {
        expect(Number.isNaN(run.combat.block)).toBe(false);
      }
    }
  });

  it('supports Bonfire level-up, purify, save/load, and NG+', () => {
    let run = createNewRun('ashen_knight', 404, CONTENT_REGISTRY);
    run.souls = 1000;
    const beforeHp = run.maxHp;
    run = levelUpAttribute(run, 'vitality', CONTENT_REGISTRY);
    expect(run.maxHp).toBe(beforeHp + 6);

    const beforeDeck = run.deck.length;
    run = purifyCardAtBonfire(run, run.deck[0].uid);
    expect(run.deck.length).toBe(beforeDeck - 1);

    const json = serializeSave(run);
    const loaded = deserializeSave(json);
    expect(loaded).not.toBeNull();
    expect(loaded!.level).toBe(run.level);
    expect(loaded!.deck.length).toBe(run.deck.length);

    const ng1 = startNextNgPlus(loaded!, CONTENT_REGISTRY);
    expect(ng1.ngPlus).toBe(1);
    expect(ng1.currentNodeId).toBe(ng1.map.startNodeId);
  });

  it('enforces gen_effect_order: Weak immediately reduces intent & actual damage, Vulnerable 1 lasts into next enemy attack, Ember Prism preserves Turn 1 energy', () => {
    // 1. Weak immediately updates previewEnemyIntentDamage and actual damage dealt
    let run = createNewRun('hollow_thief', 505, CONTENT_REGISTRY);
    run = moveToNode(run, 'outskirts_gate', CONTENT_REGISTRY);
    const enemy = run.combat!.enemies[0];
    enemy.currentIntent = { type: 'attack', damage: 8, label: 'Test Slash' };
    // Ensure only 1 living enemy so damage calculation is isolated
    for (let i = 1; i < run.combat!.enemies.length; i++) {
      run.combat!.enemies[i].hp = 0;
    }

    expect(previewEnemyIntentDamage(run.combat!, enemy)?.effective).toBe(8);

    // Play Blight Flask (applies Poison + Weak 1) on enemy
    run.combat!.energy = 5;
    run.combat!.hand = [{ uid: 'bf_1', defId: 'blight_flask', upgrades: 0 }];
    run = playCardAction(run, 'bf_1', enemy.uid, CONTENT_REGISTRY);

    const weakenedEnemy = run.combat!.enemies[0];
    expect(weakenedEnemy.statuses.weak).toBe(1);
    // 8 * 0.75 = 6 immediately shown in preview!
    expect(previewEnemyIntentDamage(run.combat!, weakenedEnemy)?.effective).toBe(6);

    // End turn and confirm actual HP loss matches preview (6, with 0 block)
    run.combat!.block = 0;
    const hpBefore = run.hp;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(hpBefore - run.hp).toBe(6);
    // Weak 1 expired at end of enemy's turn
    expect(run.combat!.enemies[0].statuses.weak).toBeUndefined();

    // 2. Player Vulnerable 1 applied on Enemy Turn persists into next Enemy Turn
    run.combat!.enemies[0].currentIntent = {
      type: 'debuff',
      status: 'vulnerable',
      statusAmount: 1,
      label: 'Mark',
    };
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.vulnerable).toBe(1);
    // Enemy's next attack (damage 8) previews as 8 * 1.5 = 12!
    run.combat!.enemies[0].currentIntent = { type: 'attack', damage: 8, label: 'Strike' };
    expect(previewEnemyIntentDamage(run.combat!, run.combat!.enemies[0])?.effective).toBe(12);
    run.combat!.block = 0;
    const hpBeforeVuln = run.hp;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(hpBeforeVuln - run.hp).toBe(12);
    // Now Vulnerable 1 expires at end of round
    expect(run.combat!.playerStatuses.vulnerable).toBeUndefined();

    // 3. Ember Prism preserves Turn 1 bonus energy
    let prismRun = createNewRun('ashen_knight', 606, CONTENT_REGISTRY);
    addRelicToState(prismRun, 'ember_prism');
    prismRun = moveToNode(prismRun, 'outskirts_gate', CONTENT_REGISTRY);
    expect(prismRun.combat!.energy).toBe(4); // 3 base + 1 Ember Prism

    // 4. Live card description reflects Strength & Vulnerable
    prismRun.combat!.playerStatuses.strength = 3;
    const strikeInst = { uid: 's1', defId: 'ashen_strike', upgrades: 0 };
    const desc = formatLiveCardDescription(
      prismRun,
      prismRun.combat!,
      strikeInst,
      CONTENT_REGISTRY.cards.ashen_strike,
      prismRun.combat!.enemies[0],
    );
    expect(desc).toContain('9'); // 6 base + 3 strength
  });

  it('step-by-step enemy turn matches synchronous endTurnAction identically', () => {
    const base = moveToNode(
      createNewRun('ashen_knight', 707, CONTENT_REGISTRY),
      'outskirts_gate',
      CONTENT_REGISTRY,
    );
    const syncEnd = endTurnAction(base, CONTENT_REGISTRY);

    let stepRun = beginEnemyTurnAction(base, CONTENT_REGISTRY);
    const living = stepRun.combat!.enemies.filter((e) => e.hp > 0).map((e) => e.uid);
    expect(living.length).toBeGreaterThanOrEqual(2);
    for (const eid of living) {
      stepRun = resolveEnemyStepAction(stepRun, eid, CONTENT_REGISTRY);
    }
    stepRun = finishEnemyTurnAction(stepRun, CONTENT_REGISTRY);

    expect(stepRun.hp).toBe(syncEnd.hp);
    expect(stepRun.combat!.turn).toBe(syncEnd.combat!.turn);
    expect(stepRun.combat!.hand.length).toBe(syncEnd.combat!.hand.length);
  });

  it('guarantees every card has unique artwork and every enemy drops strictly from its fixed card table', () => {
    // 1. Every card has a unique art path (zero reuse!)
    const allCardIds = Object.keys(CONTENT_REGISTRY.cards);
    const seenArt = new Set<string>();
    for (const cid of allCardIds) {
      const art = CARD_ART_MAP[cid];
      expect(art, `Missing CARD_ART_MAP entry for ${cid}`).toBeTruthy();
      expect(seenArt.has(art), `Duplicate card art "${art}" reused by ${cid}`).toBe(false);
      seenArt.add(art);
    }

    // 2. Every enemy has fixed dropCardIds pointing to valid cards
    for (const enemy of Object.values(CONTENT_REGISTRY.enemies)) {
      expect(enemy.dropCardIds.length).toBeGreaterThanOrEqual(2);
      for (const cid of enemy.dropCardIds) {
        expect(CONTENT_REGISTRY.cards[cid], `Invalid drop ${cid} on ${enemy.id}`).toBeTruthy();
      }
    }

    // 3. Defeating enemies only ever offers cards from those enemies' fixed drop tables
    let run = createNewRun('hollow_thief', 808, CONTENT_REGISTRY);
    run.attributes.luck = 30; // guarantee card drop roll
    run = moveToNode(run, 'outskirts_gate', CONTENT_REGISTRY);
    const allowedDrops = new Set<string>();
    for (const e of run.combat!.enemies) {
      for (const cid of e.dropCardIds) allowedDrops.add(cid);
    }
    run.combat!.playerStatuses.strength = 80;
    let guard = 0;
    while (run.screen === 'combat' && guard < 10) {
      guard += 1;
      for (const c of run.combat!.hand.slice()) {
        if (run.screen !== 'combat') break;
        const t = run.combat!.enemies.find((e) => e.hp > 0)?.uid;
        run = playCardAction(run, c.uid, t, CONTENT_REGISTRY);
      }
      if (run.screen === 'combat') run = endTurnAction(run, CONTENT_REGISTRY);
    }
    expect(run.screen).toBe('reward');
    expect(run.reward!.cardChoices.length).toBeGreaterThan(0);
    for (const offered of run.reward!.cardChoices) {
      expect(allowedDrops.has(offered)).toBe(true);
    }
  });
});
