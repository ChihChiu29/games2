import { describe, expect, it } from 'vitest';
import { CONTENT_REGISTRY } from '../data/registry';
import { getClassArchetype, isCardInClassPool, resolveCard } from '../engine/cards';
import {
  computeLiveCardMetrics,
  getEffectiveCardCost,
  isCardPlayableInCombat,
  playCardInCombat,
  previewEnemyIntentDamage,
} from '../engine/combat';
import {
  beginEnemyTurnAction,
  bottleRelicCardAction,
  chooseEventOption,
  claimRelicReward,
  createNewRun,
  deserializeSave,
  dismantleRelicAction,
  endTurnAction,
  interactWithNodeAction,
  moveToNode,
  playCardAction,
  purifyCardAtBonfire,
  purifyCardAtShop,
  resolveCombatChoiceAction,
  resolveDeckChoiceAction,
  respawnAtBonfire,
  restAtBonfire,
  serializeSave,
  toggleEquipRelicAction,
  upgradeCardAtBonfire,
} from '../engine/game';
import {
  addRelicToState,
  areEnemyIntentsHidden,
  bottleRelicCard,
  formatRelicDescription,
  getCardRewardChoiceCount,
  getEliteRelicDropCount,
  getRelicLevel,
  getRelicValue,
} from '../engine/relics';
import type { ContentRegistry } from '../engine/registry';
import type { CardInstance, GameState } from '../engine/types';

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
  return start.connections[0] ?? '';
}

function makeDummyCards(prefix: string, count: number, defId = 'si_defend'): CardInstance[] {
  return Array.from({ length: count }, (_, i) => ({
    uid: `${prefix}_${i}`,
    defId,
    upgrades: 0,
  }));
}

describe('Ring of the Serpent Relic (`ring_of_the_serpent`)', () => {
  it('has correct metadata, boss/silent pool, scaling [1, 1, 2, 2, 3], and description formatting', () => {
    const def = CONTENT_REGISTRY.relics['ring_of_the_serpent'];
    expect(def).toBeDefined();
    expect(def.id).toBe('ring_of_the_serpent');
    expect(def.name).toBe('Ouroboros Signet');
    expect(def.rarity).toBe('boss');
    expect(def.pool).toBe('boss');
    expect(def.classId).toBe('silent');
    expect(def.replacesRelicId).toBe('ring_of_the_snake');
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('turn_start_draw');
    expect(def.valuesByLevel).toEqual([1, 1, 2, 2, 3]);
    expect(def.descriptionTemplate).toBe(
      'Replaces Viper Signet. At the start of your turn, draw {val} additional card(s).',
    );

    expect(formatRelicDescription(def, 1)).toBe(
      'Replaces Viper Signet. At the start of your turn, draw 1 additional card(s).',
    );
    expect(formatRelicDescription(def, 2)).toBe(
      'Replaces Viper Signet. At the start of your turn, draw 1 additional card(s).',
    );
    expect(formatRelicDescription(def, 4)).toBe(
      'Replaces Viper Signet. At the start of your turn, draw 2 additional card(s).',
    );
    expect(formatRelicDescription(def, 7)).toBe(
      'Replaces Viper Signet. At the start of your turn, draw 2 additional card(s).',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Replaces Viper Signet. At the start of your turn, draw 3 additional card(s).',
    );
  });

  it('replaces Ring of the Snake on pickup (preserving copies and equipped state) and merges duplicates', () => {
    const def = CONTENT_REGISTRY.relics['ring_of_the_serpent'];

    // 1. Direct replacement via addRelicToState preserves copies & equipped state
    const run = createNewRun('silent', 41001, CONTENT_REGISTRY);
    const starter = run.relics.find((r) => r.defId === 'ring_of_the_snake')!;
    expect(starter).toBeDefined();
    starter.copies = 4; // Lv.3

    const res = addRelicToState(run, 'ring_of_the_serpent', def, CONTENT_REGISTRY);
    expect(res.merged).toBe(true);
    expect(res.oldLevel).toBe(3);
    expect(res.newLevel).toBe(3);
    expect(res.autoEquipped).toBe(true);
    expect(run.relics.some((r) => r.defId === 'ring_of_the_snake')).toBe(false);
    const serpent = run.relics.find((r) => r.defId === 'ring_of_the_serpent');
    expect(serpent).toEqual({ defId: 'ring_of_the_serpent', copies: 4, equipped: true });

    // 2. Preserves unequipped state if Ring of the Snake was unequipped
    const runUnequipped = createNewRun('silent', 41002, CONTENT_REGISTRY);
    runUnequipped.relics[0].equipped = false;
    const resUnequipped = addRelicToState(
      runUnequipped,
      'ring_of_the_serpent',
      def,
      CONTENT_REGISTRY,
    );
    expect(resUnequipped.merged).toBe(true);
    expect(resUnequipped.autoEquipped).toBe(false);
    expect(runUnequipped.relics[0]).toEqual({
      defId: 'ring_of_the_serpent',
      copies: 1,
      equipped: false,
    });

    // 3. End-to-end replacement via claimRelicReward, then duplicate merge
    let runReward = createNewRun('silent', 41003, CONTENT_REGISTRY);
    runReward.reward = {
      sourceNodeId: runReward.currentNodeId,
      soulsGained: 50,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'ring_of_the_serpent',
      relicClaimed: false,
      relicPouchGained: false,
      isBoss: true,
    };
    runReward = claimRelicReward(runReward, CONTENT_REGISTRY);
    expect(runReward.relics.some((r) => r.defId === 'ring_of_the_snake')).toBe(false);
    expect(runReward.relics.some((r) => r.defId === 'ring_of_the_serpent')).toBe(true);

    const dupMerge = addRelicToState(runReward, 'ring_of_the_serpent', def, CONTENT_REGISTRY);
    expect(dupMerge.merged).toBe(true);
    expect(dupMerge.oldLevel).toBe(1);
    expect(dupMerge.newLevel).toBe(2);
    expect(runReward.relics.find((r) => r.defId === 'ring_of_the_serpent')?.copies).toBe(2);
  });

  it('draws {val} additional card(s) at the start of EVERY turn (Turn 1, Turn 2, Turn 3) when equipped', () => {
    let run = createNewRun('silent', 41010, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.attributes.insight = 0; // Disable stochastic Insight +1 draw
    run.deck = makeDummyCards('serpent_t1', 24);
    run.relics = [{ defId: 'ring_of_the_serpent', copies: 1, equipped: true }];

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    for (const e of run.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
    }

    // Turn 1: base 5 + 1 = 6 cards
    expect(run.combat!.turn).toBe(1);
    expect(run.combat!.hand.length).toBe(6);
    expect(run.combat!.log.some((l) => l.includes('Ouroboros Signet: Drew 1 additional card(s).'))).toBe(true);
    expect(run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'ring_of_the_serpent')).toBe(true);

    // Turn 2: base 5 + 1 = 6 cards
    run.combat!.vfxQueue = [];
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.hand.length).toBe(6);
    expect(run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'ring_of_the_serpent')).toBe(true);

    // Turn 3: base 5 + 1 = 6 cards
    run.combat!.vfxQueue = [];
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(3);
    expect(run.combat!.hand.length).toBe(6);
    expect(run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'ring_of_the_serpent')).toBe(true);
  });

  it('scales Lv.1->Lv.5 ([1, 1, 2, 2, 3]) across copies 1, 2, 4, 7, 11 on both Turn 1 and Turn 2', () => {
    const def = CONTENT_REGISTRY.relics['ring_of_the_serpent'];
    const cases: Array<{ copies: number; level: number; bonusDraw: number }> = [
      { copies: 1, level: 1, bonusDraw: 1 },
      { copies: 2, level: 2, bonusDraw: 1 },
      { copies: 4, level: 3, bonusDraw: 2 },
      { copies: 7, level: 4, bonusDraw: 2 },
      { copies: 11, level: 5, bonusDraw: 3 },
    ];

    for (const c of cases) {
      expect(getRelicLevel(c.copies)).toBe(c.level);
      expect(getRelicValue(def, c.copies)).toBe(c.bonusDraw);

      let run = createNewRun('silent', 41020 + c.level, CONTENT_REGISTRY);
      run.hp = 999;
      run.maxHp = 999;
      run.attributes.insight = 0;
      run.deck = makeDummyCards(`serpent_lv${c.level}`, 24);
      run.relics = [{ defId: 'ring_of_the_serpent', copies: c.copies, equipped: true }];

      run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
      for (const e of run.combat!.enemies) {
        e.maxHp = 500;
        e.hp = 500;
      }

      expect(run.combat!.turn).toBe(1);
      expect(run.combat!.hand.length).toBe(5 + c.bonusDraw);

      run = endTurnAction(run, CONTENT_REGISTRY);
      expect(run.combat!.turn).toBe(2);
      expect(run.combat!.hand.length).toBe(5 + c.bonusDraw);
    }
  });

  it('does NOT trigger when unequipped, respects 10-card hand cap, and handles empty piles safely', () => {
    // 1. Unequipped non-trigger
    let runUnequipped = createNewRun('silent', 41030, CONTENT_REGISTRY);
    runUnequipped.hp = 999;
    runUnequipped.maxHp = 999;
    runUnequipped.attributes.insight = 0;
    runUnequipped.deck = makeDummyCards('serpent_uneq', 20);
    runUnequipped.relics = [{ defId: 'ring_of_the_serpent', copies: 11, equipped: false }];

    runUnequipped = moveToNode(runUnequipped, findAdjacentMinionNode(runUnequipped), CONTENT_REGISTRY);
    for (const e of runUnequipped.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
    }
    expect(runUnequipped.combat!.hand.length).toBe(5);
    expect(runUnequipped.combat!.log.some((l) => l.includes('Ouroboros Signet'))).toBe(false);
    expect(runUnequipped.combat!.vfxQueue.some((v) => v.relicId === 'ring_of_the_serpent')).toBe(false);

    runUnequipped = endTurnAction(runUnequipped, CONTENT_REGISTRY);
    expect(runUnequipped.combat!.turn).toBe(2);
    expect(runUnequipped.combat!.hand.length).toBe(5);
    expect(runUnequipped.combat!.log.some((l) => l.includes('Ouroboros Signet'))).toBe(false);

    // 2. Hand already full (10 cards) at start of turn 2 -> draws 0, does not emit relic_proc or log
    let runFullHand = createNewRun('silent', 41031, CONTENT_REGISTRY);
    runFullHand.hp = 999;
    runFullHand.maxHp = 999;
    runFullHand.attributes.insight = 0;
    runFullHand.deck = makeDummyCards('serpent_full', 20);
    runFullHand.relics = [{ defId: 'ring_of_the_serpent', copies: 1, equipped: true }];
    runFullHand = moveToNode(runFullHand, findAdjacentMinionNode(runFullHand), CONTENT_REGISTRY);
    for (const e of runFullHand.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
    }
    runFullHand.combat!.nextTurnDraw = 5; // Next turn base 5 + 5 = 10 -> hand cap reached before onTurnStart
    runFullHand.combat!.log = [];
    runFullHand.combat!.vfxQueue = [];
    runFullHand = endTurnAction(runFullHand, CONTENT_REGISTRY);
    expect(runFullHand.combat!.hand.length).toBe(10);
    expect(runFullHand.combat!.log.some((l) => l.includes('Ouroboros Signet'))).toBe(false);
    expect(runFullHand.combat!.vfxQueue.some((v) => v.relicId === 'ring_of_the_serpent')).toBe(false);

    // 3. Empty draw & discard piles -> draws 0 cleanly without throwing
    let runEmpty = createNewRun('silent', 41032, CONTENT_REGISTRY);
    runEmpty.attributes.insight = 0;
    runEmpty.deck = [];
    runEmpty.relics = [{ defId: 'ring_of_the_serpent', copies: 1, equipped: true }];
    runEmpty = moveToNode(runEmpty, findAdjacentMinionNode(runEmpty), CONTENT_REGISTRY);
    expect(runEmpty.combat!.hand.length).toBe(0);
    expect(runEmpty.combat!.log.some((l) => l.includes('Ouroboros Signet'))).toBe(false);
  });

  it('is Silent-only and Boss-only in drop pools (excluded from shops, chests, events, non-boss combat, and non-Silent bosses)', () => {
    // 1. Excluded from Silent and non-Silent shops
    for (const clsId of ['silent', 'ironclad']) {
      let shopRun = createNewRun(clsId, 41040, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopRun.map.nodes).find((n) => n.type === 'shop')!;
      shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopRun.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'ring_of_the_serpent'),
      ).toBe(false);
    }

    // 2. Excluded from Treasure chests and Event relic pool for Silent
    for (let s = 0; s < 15; s++) {
      let chestRun = createNewRun('silent', 41050 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestRun.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestRun = interactWithNodeAction(chestRun, chestNode.id, CONTENT_REGISTRY);
        expect(chestRun.reward?.relicDropId).not.toBe('ring_of_the_serpent');
      }

      let evRun = createNewRun('silent', 41070 + s, CONTENT_REGISTRY, 0, 'dev');
      const evNode = Object.values(evRun.map.nodes).find((n) => n.type === 'event')!;
      evRun.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      evRun.screen = 'event';
      evRun = chooseEventOption(evRun, 'take_relic', CONTENT_REGISTRY);
      expect(evRun.event?.outcomeDetails?.gainedRelicId).not.toBe('ring_of_the_serpent');
    }

    // 3. Excluded from non-boss Silent combat rewards
    for (let s = 0; s < 15; s++) {
      let minionRun = createNewRun('silent', 41090 + s, CONTENT_REGISTRY);
      minionRun = moveToNode(minionRun, findAdjacentMinionNode(minionRun), CONTENT_REGISTRY);
      for (const e of minionRun.combat!.enemies) e.hp = 0;
      minionRun = endTurnAction(minionRun, CONTENT_REGISTRY);
      expect(minionRun.reward?.relicDropId).not.toBe('ring_of_the_serpent');
    }

    // 4. Excluded from non-Silent boss combat rewards
    for (const otherClass of ['ironclad', 'defect', 'watcher', 'necrobinder', 'regent']) {
      for (let s = 0; s < 15; s++) {
        let bossRun = createNewRun(otherClass, 41110 + s, CONTENT_REGISTRY, 0, 'dev');
        const bossNode = Object.values(bossRun.map.nodes).find(
          (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
        )!;
        bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
        expect(bossRun.combat).not.toBeNull();
        for (const e of bossRun.combat!.enemies) e.hp = 0;
        bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
        expect(bossRun.reward?.relicDropId).not.toBe('ring_of_the_serpent');
      }
    }

    // 5. Eligible in Silent boss combat when Ring of the Snake is owned
    let foundInSilentBoss = false;
    for (let s = 0; s < 300; s++) {
      let bossRun = createNewRun('silent', 41200 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossRun.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRun.combat!.enemies) e.hp = 0;
      bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
      if (bossRun.reward?.relicDropId === 'ring_of_the_serpent') {
        foundInSilentBoss = true;
        break;
      }
    }
    expect(foundInSilentBoss).toBe(true);

    // 6. Excluded from Silent boss combat once Ring of the Snake is no longer owned
    for (let s = 0; s < 30; s++) {
      let bossRunNoStarter = createNewRun('silent', 41200 + s, CONTENT_REGISTRY, 0, 'dev');
      bossRunNoStarter.relics = [];
      const bossNode = Object.values(bossRunNoStarter.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRunNoStarter = interactWithNodeAction(bossRunNoStarter, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRunNoStarter.combat!.enemies) e.hp = 0;
      bossRunNoStarter = endTurnAction(bossRunNoStarter, CONTENT_REGISTRY);
      expect(bossRunNoStarter.reward?.relicDropId).not.toBe('ring_of_the_serpent');
    }
  });
});

describe('Frozen Core Relic (`frozen_core`)', () => {
  it('has correct metadata, boss/defect pool, scaling [1, 1, 2, 2, 3], and description formatting', () => {
    const def = CONTENT_REGISTRY.relics['frozen_core'];
    expect(def).toBeDefined();
    expect(def.id).toBe('frozen_core');
    expect(def.name).toBe('Rime Dynamo');
    expect(def.rarity).toBe('boss');
    expect(def.pool).toBe('boss');
    expect(def.classId).toBe('defect');
    expect(def.replacesRelicId).toBe('cracked_core');
    expect(def.hook).toBe('onTurnEnd');
    expect(def.effectKind).toBe('end_turn_channel_frost');
    expect(def.valuesByLevel).toEqual([1, 1, 2, 2, 3]);
    expect(def.descriptionTemplate).toBe(
      'Replaces Fractured Dynamo. At the end of your turn, if you have empty Orb slots, Channel up to {val} Frost orb(s).',
    );

    expect(formatRelicDescription(def, 1)).toBe(
      'Replaces Fractured Dynamo. At the end of your turn, if you have empty Orb slots, Channel up to 1 Frost orb(s).',
    );
    expect(formatRelicDescription(def, 2)).toBe(
      'Replaces Fractured Dynamo. At the end of your turn, if you have empty Orb slots, Channel up to 1 Frost orb(s).',
    );
    expect(formatRelicDescription(def, 4)).toBe(
      'Replaces Fractured Dynamo. At the end of your turn, if you have empty Orb slots, Channel up to 2 Frost orb(s).',
    );
    expect(formatRelicDescription(def, 7)).toBe(
      'Replaces Fractured Dynamo. At the end of your turn, if you have empty Orb slots, Channel up to 2 Frost orb(s).',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Replaces Fractured Dynamo. At the end of your turn, if you have empty Orb slots, Channel up to 3 Frost orb(s).',
    );
  });

  it('replaces Cracked Core on pickup (preserving copies and equipped state) and merges duplicates', () => {
    const def = CONTENT_REGISTRY.relics['frozen_core'];

    // 1. Direct replacement via addRelicToState preserves copies & equipped state
    const run = createNewRun('defect', 42001, CONTENT_REGISTRY);
    const starter = run.relics.find((r) => r.defId === 'cracked_core')!;
    expect(starter).toBeDefined();
    starter.copies = 4; // Lv.3

    const res = addRelicToState(run, 'frozen_core', def, CONTENT_REGISTRY);
    expect(res.merged).toBe(true);
    expect(res.oldLevel).toBe(3);
    expect(res.newLevel).toBe(3);
    expect(res.autoEquipped).toBe(true);
    expect(run.relics.some((r) => r.defId === 'cracked_core')).toBe(false);
    const core = run.relics.find((r) => r.defId === 'frozen_core');
    expect(core).toEqual({ defId: 'frozen_core', copies: 4, equipped: true });

    // 2. Preserves unequipped state if Cracked Core was unequipped
    const runUnequipped = createNewRun('defect', 42002, CONTENT_REGISTRY);
    runUnequipped.relics[0].equipped = false;
    const resUnequipped = addRelicToState(runUnequipped, 'frozen_core', def, CONTENT_REGISTRY);
    expect(resUnequipped.merged).toBe(true);
    expect(resUnequipped.autoEquipped).toBe(false);
    expect(runUnequipped.relics[0]).toEqual({
      defId: 'frozen_core',
      copies: 1,
      equipped: false,
    });

    // 3. End-to-end replacement via claimRelicReward, then duplicate merge
    let runReward = createNewRun('defect', 42003, CONTENT_REGISTRY);
    runReward.reward = {
      sourceNodeId: runReward.currentNodeId,
      soulsGained: 50,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'frozen_core',
      relicClaimed: false,
      relicPouchGained: false,
      isBoss: true,
    };
    runReward = claimRelicReward(runReward, CONTENT_REGISTRY);
    expect(runReward.relics.some((r) => r.defId === 'cracked_core')).toBe(false);
    expect(runReward.relics.some((r) => r.defId === 'frozen_core')).toBe(true);

    const dupMerge = addRelicToState(runReward, 'frozen_core', def, CONTENT_REGISTRY);
    expect(dupMerge.merged).toBe(true);
    expect(dupMerge.oldLevel).toBe(1);
    expect(dupMerge.newLevel).toBe(2);
    expect(runReward.relics.find((r) => r.defId === 'frozen_core')?.copies).toBe(2);
  });

  it('channels 1 Frost orb at end of turn when empty Orb slot exists (and triggers Frost passive Block)', () => {
    let run = createNewRun('defect', 42010, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.deck = makeDummyCards('frozen_t1', 20, 'df_defend');
    run.relics = [{ defId: 'frozen_core', copies: 1, equipped: true }];

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    for (const e of run.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      // Neutralize enemy attack so end-of-turn Frost Block isn't consumed or keep intent harmless
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }

    // Turn 1 start: Cracked Core was replaced, so no Lightning orb channeled on Turn 1
    expect(run.combat!.turn).toBe(1);
    expect(run.combat!.orbSlots).toBe(3);
    expect(run.combat!.orbs).toEqual([]);
    expect(run.combat!.frostChanneledThisCombat).toBe(0);

    // End Turn 1: Frozen Core channels 1 Frost orb, and its passive grants 2 Block during end-of-turn orb phase
    run.combat!.block = 0;
    run.combat!.vfxQueue = [];
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.frostChanneledThisCombat).toBe(1);
    // Turn 2 start also auto-channels 1 Lightning orb (Defect innate core)
    expect(run.combat!.orbs.map((o) => o.type)).toEqual(['frost', 'lightning']);
    expect(run.combat!.log.some((l) => l.includes('Rime Dynamo: Channeled 1 Frost orb(s).'))).toBe(true);
    expect(run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'frozen_core')).toBe(true);

    // Verify Frost passive Block occurred during Phase D (before Turn 3 resets block)
    run.combat!.block = 0;
    run.combat!.playerStatuses.focus_orb = 1;
    for (const e of run.combat!.enemies) {
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }
    const phaseD = beginEnemyTurnAction(run, CONTENT_REGISTRY);
    expect(phaseD.combat!.orbs.map((o) => o.type)).toEqual(['frost', 'lightning', 'frost']);
    expect(phaseD.combat!.block).toBe(6); // 2 Frost orbs × (2 base + 1 focus) = 6 Block

    run = endTurnAction(run, CONTENT_REGISTRY);
    // Turn 2 end: Frozen Core fills 3rd slot with Frost (now [frost, lightning, frost]),
    // then Turn 3 start channels Lightning evoking front Frost
    expect(run.combat!.frostChanneledThisCombat).toBe(2);
    expect(run.combat!.orbs.map((o) => o.type)).toEqual(['lightning', 'frost', 'lightning']);
  });

  it('scales Lv.1->Lv.5 ([1, 1, 2, 2, 3]) across copies 1, 2, 4, 7, 11', () => {
    const def = CONTENT_REGISTRY.relics['frozen_core'];
    const cases: Array<{ copies: number; level: number; expectedFrost: number }> = [
      { copies: 1, level: 1, expectedFrost: 1 },
      { copies: 2, level: 2, expectedFrost: 1 },
      { copies: 4, level: 3, expectedFrost: 2 },
      { copies: 7, level: 4, expectedFrost: 2 },
      { copies: 11, level: 5, expectedFrost: 3 },
    ];

    for (const c of cases) {
      expect(getRelicLevel(c.copies)).toBe(c.level);
      expect(getRelicValue(def, c.copies)).toBe(c.expectedFrost);

      let run = createNewRun('defect', 42020 + c.level, CONTENT_REGISTRY);
      run.hp = 999;
      run.maxHp = 999;
      run.deck = makeDummyCards(`frozen_lv${c.level}`, 20, 'df_defend');
      run.relics = [{ defId: 'frozen_core', copies: c.copies, equipped: true }];

      run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
      for (const e of run.combat!.enemies) {
        e.maxHp = 500;
        e.hp = 500;
        e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
      }

      run = endTurnAction(run, CONTENT_REGISTRY);
      expect(run.combat!.frostChanneledThisCombat).toBe(c.expectedFrost);
      // After Turn 1 end (c.expectedFrost Frost orbs) + Turn 2 start (+1 Lightning orb, capped at 3 slots):
      const frostCountInOrbs = run.combat!.orbs.filter((o) => o.type === 'frost').length;
      const expectedRemainingFrost = c.expectedFrost === 3 ? 2 : c.expectedFrost;
      expect(frostCountInOrbs).toBe(expectedRemainingFrost);
    }
  });

  it('never evokes existing orbs when slots are full or partially full, and handles 0 orb slots & unequipped state', () => {
    // 1. Full slots -> channels 0, never evokes existing Dark/Plasma orbs, emits no log/VFX
    let runFull = createNewRun('defect', 42030, CONTENT_REGISTRY);
    runFull.hp = 999;
    runFull.maxHp = 999;
    runFull.deck = makeDummyCards('frozen_full', 20, 'df_defend');
    runFull.relics = [{ defId: 'frozen_core', copies: 11, equipped: true }];
    runFull = moveToNode(runFull, findAdjacentMinionNode(runFull), CONTENT_REGISTRY);
    for (const e of runFull.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }
    runFull.combat!.orbs = [
      { type: 'dark', value: 18 },
      { type: 'plasma', value: 0 },
      { type: 'lightning', value: 0 },
    ];
    runFull.combat!.log = [];
    runFull.combat!.vfxQueue = [];
    // Use non-defect temporarily for endTurnAction so Turn 2 start innate Lightning doesn't overwrite orbs
    runFull.classId = 'ironclad';
    runFull = endTurnAction(runFull, CONTENT_REGISTRY);
    expect(runFull.combat!.frostChanneledThisCombat).toBe(0);
    expect(runFull.combat!.orbs.map((o) => o.type)).toEqual(['dark', 'plasma', 'lightning']);
    expect(runFull.combat!.orbs[0].value).toBe(24); // Dark orb ticked +6 passively, never evoked
    expect(runFull.combat!.log.some((l) => l.includes('Rime Dynamo'))).toBe(false);
    expect(runFull.combat!.vfxQueue.some((v) => v.relicId === 'frozen_core')).toBe(false);

    // 2. Partial empty slots (Lv.5 val=3, orbSlots=3, 2 existing orbs -> only 1 Frost channeled, no evoke)
    let runPartial = createNewRun('defect', 42031, CONTENT_REGISTRY);
    runPartial.hp = 999;
    runPartial.maxHp = 999;
    runPartial.deck = makeDummyCards('frozen_partial', 20, 'df_defend');
    runPartial.relics = [{ defId: 'frozen_core', copies: 11, equipped: true }];
    runPartial = moveToNode(runPartial, findAdjacentMinionNode(runPartial), CONTENT_REGISTRY);
    for (const e of runPartial.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }
    runPartial.combat!.orbs = [
      { type: 'dark', value: 12 },
      { type: 'lightning', value: 0 },
    ];
    runPartial.classId = 'ironclad'; // Isolate end-of-turn Frozen Core without Turn 2 innate Lightning
    runPartial = endTurnAction(runPartial, CONTENT_REGISTRY);
    expect(runPartial.combat!.frostChanneledThisCombat).toBe(1);
    expect(runPartial.combat!.orbs.map((o) => o.type)).toEqual(['dark', 'lightning', 'frost']);
    expect(runPartial.combat!.orbs[0].value).toBe(18);
    expect(runPartial.combat!.log.some((l) => l.includes('Rime Dynamo: Channeled 1 Frost orb(s).'))).toBe(true);

    // 3. Zero orbSlots (e.g. non-Defect or 0 slots) -> channels 0 cleanly
    let runZeroSlots = createNewRun('ironclad', 42032, CONTENT_REGISTRY);
    runZeroSlots.hp = 999;
    runZeroSlots.maxHp = 999;
    runZeroSlots.deck = makeDummyCards('frozen_zero', 20, 'ic_defend');
    runZeroSlots.relics = [{ defId: 'frozen_core', copies: 11, equipped: true }];
    runZeroSlots = moveToNode(runZeroSlots, findAdjacentMinionNode(runZeroSlots), CONTENT_REGISTRY);
    for (const e of runZeroSlots.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }
    expect(runZeroSlots.combat!.orbSlots).toBe(0);
    runZeroSlots = endTurnAction(runZeroSlots, CONTENT_REGISTRY);
    expect(runZeroSlots.combat!.frostChanneledThisCombat).toBe(0);
    expect(runZeroSlots.combat!.orbs).toEqual([]);
    expect(runZeroSlots.combat!.log.some((l) => l.includes('Rime Dynamo'))).toBe(false);

    // 4. Unequipped non-trigger
    let runUnequipped = createNewRun('defect', 42033, CONTENT_REGISTRY);
    runUnequipped.hp = 999;
    runUnequipped.maxHp = 999;
    runUnequipped.deck = makeDummyCards('frozen_uneq', 20, 'df_defend');
    runUnequipped.relics = [{ defId: 'frozen_core', copies: 11, equipped: false }];
    runUnequipped = moveToNode(runUnequipped, findAdjacentMinionNode(runUnequipped), CONTENT_REGISTRY);
    for (const e of runUnequipped.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }
    runUnequipped = endTurnAction(runUnequipped, CONTENT_REGISTRY);
    expect(runUnequipped.combat!.frostChanneledThisCombat).toBe(0);
    expect(runUnequipped.combat!.log.some((l) => l.includes('Rime Dynamo'))).toBe(false);
    expect(runUnequipped.combat!.vfxQueue.some((v) => v.relicId === 'frozen_core')).toBe(false);
  });

  it('is Defect-only and Boss-only in drop pools (excluded from shops, chests, events, non-boss combat, and non-Defect bosses)', () => {
    // 1. Excluded from Defect and non-Defect shops
    for (const clsId of ['defect', 'ironclad']) {
      let shopRun = createNewRun(clsId, 42040, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopRun.map.nodes).find((n) => n.type === 'shop')!;
      shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopRun.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'frozen_core'),
      ).toBe(false);
    }

    // 2. Excluded from Treasure chests and Event relic pool for Defect
    for (let s = 0; s < 15; s++) {
      let chestRun = createNewRun('defect', 42050 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestRun.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestRun = interactWithNodeAction(chestRun, chestNode.id, CONTENT_REGISTRY);
        expect(chestRun.reward?.relicDropId).not.toBe('frozen_core');
      }

      let evRun = createNewRun('defect', 42070 + s, CONTENT_REGISTRY, 0, 'dev');
      const evNode = Object.values(evRun.map.nodes).find((n) => n.type === 'event')!;
      evRun.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      evRun.screen = 'event';
      evRun = chooseEventOption(evRun, 'take_relic', CONTENT_REGISTRY);
      expect(evRun.event?.outcomeDetails?.gainedRelicId).not.toBe('frozen_core');
    }

    // 3. Excluded from non-boss Defect combat rewards
    for (let s = 0; s < 15; s++) {
      let minionRun = createNewRun('defect', 42090 + s, CONTENT_REGISTRY);
      minionRun = moveToNode(minionRun, findAdjacentMinionNode(minionRun), CONTENT_REGISTRY);
      for (const e of minionRun.combat!.enemies) e.hp = 0;
      minionRun = endTurnAction(minionRun, CONTENT_REGISTRY);
      expect(minionRun.reward?.relicDropId).not.toBe('frozen_core');
    }

    // 4. Excluded from non-Defect boss combat rewards
    for (const otherClass of ['ironclad', 'silent', 'watcher', 'necrobinder', 'regent']) {
      for (let s = 0; s < 15; s++) {
        let bossRun = createNewRun(otherClass, 42110 + s, CONTENT_REGISTRY, 0, 'dev');
        const bossNode = Object.values(bossRun.map.nodes).find(
          (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
        )!;
        bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
        expect(bossRun.combat).not.toBeNull();
        for (const e of bossRun.combat!.enemies) e.hp = 0;
        bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
        expect(bossRun.reward?.relicDropId).not.toBe('frozen_core');
      }
    }

    // 5. Eligible in Defect boss combat when Cracked Core is owned
    let foundInDefectBoss = false;
    for (let s = 0; s < 150; s++) {
      let bossRun = createNewRun('defect', 42200 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossRun.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRun.combat!.enemies) e.hp = 0;
      bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
      if (bossRun.reward?.relicDropId === 'frozen_core') {
        foundInDefectBoss = true;
        break;
      }
    }
    expect(foundInDefectBoss).toBe(true);

    // 6. Excluded from Defect boss combat once Cracked Core is no longer owned
    for (let s = 0; s < 30; s++) {
      let bossRunNoStarter = createNewRun('defect', 42200 + s, CONTENT_REGISTRY, 0, 'dev');
      bossRunNoStarter.relics = [];
      const bossNode = Object.values(bossRunNoStarter.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRunNoStarter = interactWithNodeAction(bossRunNoStarter, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRunNoStarter.combat!.enemies) e.hp = 0;
      bossRunNoStarter = endTurnAction(bossRunNoStarter, CONTENT_REGISTRY);
      expect(bossRunNoStarter.reward?.relicDropId).not.toBe('frozen_core');
    }
  });
});

describe('Holy Water Relic (`holy_water`)', () => {
  it('has correct metadata, boss/watcher pool, scaling [3, 4, 5, 6, 7], and description formatting', () => {
    const def = CONTENT_REGISTRY.relics['holy_water'];
    expect(def).toBeDefined();
    expect(def.id).toBe('holy_water');
    expect(def.name).toBe('Holy Water');
    expect(def.rarity).toBe('boss');
    expect(def.pool).toBe('boss');
    expect(def.classId).toBe('watcher');
    expect(def.replacesRelicId).toBe('pure_water');
    expect(def.hook).toBe('onBattleStart');
    expect(def.effectKind).toBe('add_miracle_start');
    expect(def.valuesByLevel).toEqual([3, 4, 5, 6, 7]);
    expect(def.descriptionTemplate).toBe(
      'Replaces Vesper Vial. At the start of combat, add {val} Miracle(s) to your hand.',
    );

    expect(formatRelicDescription(def, 1)).toBe(
      'Replaces Vesper Vial. At the start of combat, add 3 Miracle(s) to your hand.',
    );
    expect(formatRelicDescription(def, 2)).toBe(
      'Replaces Vesper Vial. At the start of combat, add 4 Miracle(s) to your hand.',
    );
    expect(formatRelicDescription(def, 4)).toBe(
      'Replaces Vesper Vial. At the start of combat, add 5 Miracle(s) to your hand.',
    );
    expect(formatRelicDescription(def, 7)).toBe(
      'Replaces Vesper Vial. At the start of combat, add 6 Miracle(s) to your hand.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Replaces Vesper Vial. At the start of combat, add 7 Miracle(s) to your hand.',
    );
  });

  it('replaces Pure Water on pickup (preserving copies and equipped state) and merges duplicates', () => {
    const def = CONTENT_REGISTRY.relics['holy_water'];

    // 1. Direct replacement via addRelicToState preserves copies & equipped state
    const run = createNewRun('watcher', 43001, CONTENT_REGISTRY);
    const starter = run.relics.find((r) => r.defId === 'pure_water')!;
    expect(starter).toBeDefined();
    starter.copies = 4; // Lv.3

    const res = addRelicToState(run, 'holy_water', def, CONTENT_REGISTRY);
    expect(res.merged).toBe(true);
    expect(res.oldLevel).toBe(3);
    expect(res.newLevel).toBe(3);
    expect(res.autoEquipped).toBe(true);
    expect(run.relics.some((r) => r.defId === 'pure_water')).toBe(false);
    const holyWater = run.relics.find((r) => r.defId === 'holy_water');
    expect(holyWater).toEqual({ defId: 'holy_water', copies: 4, equipped: true });

    // 2. Preserves unequipped state if Pure Water was unequipped
    const runUnequipped = createNewRun('watcher', 43002, CONTENT_REGISTRY);
    runUnequipped.relics[0].equipped = false;
    const resUnequipped = addRelicToState(runUnequipped, 'holy_water', def, CONTENT_REGISTRY);
    expect(resUnequipped.merged).toBe(true);
    expect(resUnequipped.autoEquipped).toBe(false);
    expect(runUnequipped.relics[0]).toEqual({
      defId: 'holy_water',
      copies: 1,
      equipped: false,
    });

    // 3. End-to-end replacement via claimRelicReward, then duplicate merge
    let runReward = createNewRun('watcher', 43003, CONTENT_REGISTRY);
    runReward.reward = {
      sourceNodeId: runReward.currentNodeId,
      soulsGained: 50,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'holy_water',
      relicClaimed: false,
      relicPouchGained: false,
      isBoss: true,
    };
    runReward = claimRelicReward(runReward, CONTENT_REGISTRY);
    expect(runReward.relics.some((r) => r.defId === 'pure_water')).toBe(false);
    expect(runReward.relics.some((r) => r.defId === 'holy_water')).toBe(true);

    const dupMerge = addRelicToState(runReward, 'holy_water', def, CONTENT_REGISTRY);
    expect(dupMerge.merged).toBe(true);
    expect(dupMerge.oldLevel).toBe(1);
    expect(dupMerge.newLevel).toBe(2);
    expect(runReward.relics.find((r) => r.defId === 'holy_water')?.copies).toBe(2);
  });

  it('adds 3 playable Miracles to hand at start of combat (Turn 1 only) and retains unplayed Miracles across turns', () => {
    let run = createNewRun('watcher', 43010, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.attributes.insight = 0;
    run.deck = makeDummyCards('holy_t1', 20, 'wa_defend');
    run.relics = [{ defId: 'holy_water', copies: 1, equipped: true }];

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    for (const e of run.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }

    const miraclesT1 = run.combat!.hand.filter((c) => c.defId === 'miracle');
    expect(miraclesT1.length).toBe(3);
    expect(run.combat!.hand.length).toBe(8); // 3 Miracles + 5 drawn cards
    expect(run.combat!.log.some((l) => l.includes('Holy Water: Added 3 Miracle(s) to hand.'))).toBe(
      true,
    );
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'holy_water',
      ),
    ).toBe(true);

    // Play 1 Miracle -> grants +1 Energy and exhausts
    const energyBefore = run.combat!.energy;
    run = playCardAction(run, miraclesT1[0].uid, undefined, CONTENT_REGISTRY);
    expect(run.combat!.energy).toBe(energyBefore + 1);
    expect(run.combat!.exhaustPile.some((c) => c.uid === miraclesT1[0].uid)).toBe(true);
    expect(run.combat!.hand.filter((c) => c.defId === 'miracle').length).toBe(2);

    // End turn -> remaining 2 Miracles retain, and Holy Water does NOT re-add Miracles on Turn 2
    run.combat!.vfxQueue = [];
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.hand.filter((c) => c.defId === 'miracle').length).toBe(2);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'holy_water',
      ),
    ).toBe(false);
  });

  it('scales Lv.1->Lv.5 ([3, 4, 5, 6, 7]) across copies 1, 2, 4, 7, 11 and respects MAX_HAND = 10', () => {
    const def = CONTENT_REGISTRY.relics['holy_water'];
    const cases: Array<{ copies: number; level: number; miracles: number; expectedHand: number }> = [
      { copies: 1, level: 1, miracles: 3, expectedHand: 8 },
      { copies: 2, level: 2, miracles: 4, expectedHand: 9 },
      { copies: 4, level: 3, miracles: 5, expectedHand: 10 },
      { copies: 7, level: 4, miracles: 6, expectedHand: 10 },
      { copies: 11, level: 5, miracles: 7, expectedHand: 10 },
    ];

    for (const c of cases) {
      expect(getRelicLevel(c.copies)).toBe(c.level);
      expect(getRelicValue(def, c.copies)).toBe(c.miracles);

      let run = createNewRun('watcher', 43020 + c.level, CONTENT_REGISTRY);
      run.hp = 999;
      run.maxHp = 999;
      run.attributes.insight = 0;
      run.deck = makeDummyCards(`holy_lv${c.level}`, 20, 'wa_defend');
      run.relics = [{ defId: 'holy_water', copies: c.copies, equipped: true }];

      run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
      const miracles = run.combat!.hand.filter((card) => card.defId === 'miracle');
      expect(miracles.length).toBe(c.miracles);
      expect(run.combat!.hand.length).toBe(c.expectedHand);
    }
  });

  it('does NOT trigger when unequipped and caps generated Miracles at MAX_HAND = 10', () => {
    // 1. Unequipped non-trigger
    let runUnequipped = createNewRun('watcher', 43030, CONTENT_REGISTRY);
    runUnequipped.hp = 999;
    runUnequipped.maxHp = 999;
    runUnequipped.attributes.insight = 0;
    runUnequipped.deck = makeDummyCards('holy_uneq', 20, 'wa_defend');
    runUnequipped.relics = [{ defId: 'holy_water', copies: 11, equipped: false }];

    runUnequipped = moveToNode(runUnequipped, findAdjacentMinionNode(runUnequipped), CONTENT_REGISTRY);
    expect(runUnequipped.combat!.hand.filter((c) => c.defId === 'miracle').length).toBe(0);
    expect(runUnequipped.combat!.hand.length).toBe(5);
    expect(runUnequipped.combat!.log.some((l) => l.includes('Holy Water'))).toBe(false);
    expect(runUnequipped.combat!.vfxQueue.some((v) => v.relicId === 'holy_water')).toBe(false);

    // 2. Partial MAX_HAND = 10 cap: 2x Lv.5 Pure Water (3 + 3 = 6) + Lv.5 Holy Water (wants 7 -> adds only 4)
    let runPartialCap = createNewRun('watcher', 43031, CONTENT_REGISTRY);
    runPartialCap.attributes.insight = 0;
    runPartialCap.deck = makeDummyCards('holy_cap_partial', 20, 'wa_defend');
    runPartialCap.relics = [
      { defId: 'pure_water', copies: 11, equipped: true },
      { defId: 'pure_water', copies: 11, equipped: true },
      { defId: 'holy_water', copies: 11, equipped: true },
    ];
    runPartialCap = moveToNode(runPartialCap, findAdjacentMinionNode(runPartialCap), CONTENT_REGISTRY);
    expect(runPartialCap.combat!.hand.length).toBe(10);
    expect(runPartialCap.combat!.hand.filter((c) => c.defId === 'miracle').length).toBe(10);
    expect(
      runPartialCap.combat!.log.some((l) => l.includes('Holy Water: Added 4 Miracle(s) to hand.')),
    ).toBe(true);

    // 3. Full MAX_HAND = 10 before Holy Water runs -> adds 0 Miracles and does not emit relic_proc/log
    let runFullCap = createNewRun('watcher', 43032, CONTENT_REGISTRY);
    runFullCap.attributes.insight = 0;
    runFullCap.deck = makeDummyCards('holy_cap_full', 20, 'wa_defend');
    runFullCap.relics = [
      { defId: 'pure_water', copies: 11, equipped: true },
      { defId: 'pure_water', copies: 11, equipped: true },
      { defId: 'pure_water', copies: 11, equipped: true },
      { defId: 'pure_water', copies: 11, equipped: true },
      { defId: 'holy_water', copies: 11, equipped: true },
    ];
    runFullCap = moveToNode(runFullCap, findAdjacentMinionNode(runFullCap), CONTENT_REGISTRY);
    expect(runFullCap.combat!.hand.length).toBe(10);
    expect(runFullCap.combat!.hand.filter((c) => c.defId === 'miracle').length).toBe(10);
    expect(runFullCap.combat!.log.some((l) => l.includes('Holy Water'))).toBe(false);
    expect(runFullCap.combat!.vfxQueue.some((v) => v.relicId === 'holy_water')).toBe(false);
  });

  it('is Watcher-only and Boss-only in drop pools (excluded from shops, chests, events, non-boss combat, and non-Watcher bosses)', () => {
    // 1. Excluded from Watcher and non-Watcher shops
    for (const clsId of ['watcher', 'ironclad']) {
      let shopRun = createNewRun(clsId, 43040, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopRun.map.nodes).find((n) => n.type === 'shop')!;
      shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopRun.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'holy_water'),
      ).toBe(false);
    }

    // 2. Excluded from Treasure chests and Event relic pool for Watcher
    for (let s = 0; s < 15; s++) {
      let chestRun = createNewRun('watcher', 43050 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestRun.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestRun = interactWithNodeAction(chestRun, chestNode.id, CONTENT_REGISTRY);
        expect(chestRun.reward?.relicDropId).not.toBe('holy_water');
      }

      let evRun = createNewRun('watcher', 43070 + s, CONTENT_REGISTRY, 0, 'dev');
      const evNode = Object.values(evRun.map.nodes).find((n) => n.type === 'event')!;
      evRun.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      evRun.screen = 'event';
      evRun = chooseEventOption(evRun, 'take_relic', CONTENT_REGISTRY);
      expect(evRun.event?.outcomeDetails?.gainedRelicId).not.toBe('holy_water');
    }

    // 3. Excluded from non-boss Watcher combat rewards
    for (let s = 0; s < 15; s++) {
      let minionRun = createNewRun('watcher', 43090 + s, CONTENT_REGISTRY);
      minionRun = moveToNode(minionRun, findAdjacentMinionNode(minionRun), CONTENT_REGISTRY);
      for (const e of minionRun.combat!.enemies) e.hp = 0;
      minionRun = endTurnAction(minionRun, CONTENT_REGISTRY);
      expect(minionRun.reward?.relicDropId).not.toBe('holy_water');
    }

    // 4. Excluded from non-Watcher boss combat rewards
    for (const otherClass of ['ironclad', 'silent', 'defect', 'necrobinder', 'regent']) {
      for (let s = 0; s < 15; s++) {
        let bossRun = createNewRun(otherClass, 43110 + s, CONTENT_REGISTRY, 0, 'dev');
        const bossNode = Object.values(bossRun.map.nodes).find(
          (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
        )!;
        bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
        expect(bossRun.combat).not.toBeNull();
        for (const e of bossRun.combat!.enemies) e.hp = 0;
        bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
        expect(bossRun.reward?.relicDropId).not.toBe('holy_water');
      }
    }

    // 5. Eligible in Watcher boss combat when Pure Water is owned
    let foundInWatcherBoss = false;
    for (let s = 0; s < 150; s++) {
      let bossRun = createNewRun('watcher', 43200 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossRun.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRun.combat!.enemies) e.hp = 0;
      bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
      if (bossRun.reward?.relicDropId === 'holy_water') {
        foundInWatcherBoss = true;
        break;
      }
    }
    expect(foundInWatcherBoss).toBe(true);

    // 6. Excluded from Watcher boss combat once Pure Water is no longer owned
    for (let s = 0; s < 30; s++) {
      let bossRunNoStarter = createNewRun('watcher', 43200 + s, CONTENT_REGISTRY, 0, 'dev');
      bossRunNoStarter.relics = [];
      const bossNode = Object.values(bossRunNoStarter.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRunNoStarter = interactWithNodeAction(bossRunNoStarter, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRunNoStarter.combat!.enemies) e.hp = 0;
      bossRunNoStarter = endTurnAction(bossRunNoStarter, CONTENT_REGISTRY);
      expect(bossRunNoStarter.reward?.relicDropId).not.toBe('holy_water');
    }
  });
});


describe('Phylactery Unbound Relic (`phylactery_unbound`)', () => {
  it('has correct metadata, boss/necrobinder pool, scaling [5, 8, 11, 15, 20], and description formatting', () => {
    const def = CONTENT_REGISTRY.relics['phylactery_unbound'];
    expect(def).toBeDefined();
    expect(def.id).toBe('phylactery_unbound');
    expect(def.name).toBe('Unsealed Ossuary');
    expect(def.rarity).toBe('boss');
    expect(def.pool).toBe('boss');
    expect(def.classId).toBe('necrobinder');
    expect(def.replacesRelicId).toBe('bound_phylactery');
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('turn_start_bone_armor');
    expect(def.valuesByLevel).toEqual([5, 8, 11, 15, 20]);
    expect(def.descriptionTemplate).toBe(
      'Replaces Chained Ossuary. At the start of each turn, bolster Marrow with +{val} Bone Armor.',
    );

    expect(formatRelicDescription(def, 1)).toBe(
      'Replaces Chained Ossuary. At the start of each turn, bolster Marrow with +5 Bone Armor.',
    );
    expect(formatRelicDescription(def, 2)).toBe(
      'Replaces Chained Ossuary. At the start of each turn, bolster Marrow with +8 Bone Armor.',
    );
    expect(formatRelicDescription(def, 4)).toBe(
      'Replaces Chained Ossuary. At the start of each turn, bolster Marrow with +11 Bone Armor.',
    );
    expect(formatRelicDescription(def, 7)).toBe(
      'Replaces Chained Ossuary. At the start of each turn, bolster Marrow with +15 Bone Armor.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Replaces Chained Ossuary. At the start of each turn, bolster Marrow with +20 Bone Armor.',
    );
  });

  it('replaces Bound Phylactery on pickup (preserving copies and equipped state) and merges duplicates', () => {
    const def = CONTENT_REGISTRY.relics['phylactery_unbound'];

    // 1. Direct replacement via addRelicToState preserves copies & equipped state
    const run = createNewRun('necrobinder', 44001, CONTENT_REGISTRY);
    const starter = run.relics.find((r) => r.defId === 'bound_phylactery')!;
    expect(starter).toBeDefined();
    starter.copies = 4; // Lv.3

    const res = addRelicToState(run, 'phylactery_unbound', def, CONTENT_REGISTRY);
    expect(res.merged).toBe(true);
    expect(res.oldLevel).toBe(3);
    expect(res.newLevel).toBe(3);
    expect(res.autoEquipped).toBe(true);
    expect(run.relics.some((r) => r.defId === 'bound_phylactery')).toBe(false);
    const unbound = run.relics.find((r) => r.defId === 'phylactery_unbound');
    expect(unbound).toEqual({ defId: 'phylactery_unbound', copies: 4, equipped: true });

    // 2. Preserves unequipped state if Bound Phylactery was unequipped
    const runUnequipped = createNewRun('necrobinder', 44002, CONTENT_REGISTRY);
    runUnequipped.relics[0].equipped = false;
    const resUnequipped = addRelicToState(
      runUnequipped,
      'phylactery_unbound',
      def,
      CONTENT_REGISTRY,
    );
    expect(resUnequipped.merged).toBe(true);
    expect(resUnequipped.autoEquipped).toBe(false);
    expect(runUnequipped.relics[0]).toEqual({
      defId: 'phylactery_unbound',
      copies: 1,
      equipped: false,
    });

    // 3. End-to-end replacement via claimRelicReward, then duplicate merge
    let runReward = createNewRun('necrobinder', 44003, CONTENT_REGISTRY);
    runReward.reward = {
      sourceNodeId: runReward.currentNodeId,
      soulsGained: 50,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'phylactery_unbound',
      relicClaimed: false,
      relicPouchGained: false,
      isBoss: true,
    };
    runReward = claimRelicReward(runReward, CONTENT_REGISTRY);
    expect(runReward.relics.some((r) => r.defId === 'bound_phylactery')).toBe(false);
    expect(runReward.relics.some((r) => r.defId === 'phylactery_unbound')).toBe(true);

    const dupMerge = addRelicToState(runReward, 'phylactery_unbound', def, CONTENT_REGISTRY);
    expect(dupMerge.merged).toBe(true);
    expect(dupMerge.oldLevel).toBe(1);
    expect(dupMerge.newLevel).toBe(2);
    expect(runReward.relics.find((r) => r.defId === 'phylactery_unbound')?.copies).toBe(2);
  });

  it('bolsters Osty +{val} Bone Armor at the start of EVERY turn (Turn 1, Turn 2, Turn 3) and restores Osty after depletion', () => {
    let run = createNewRun('necrobinder', 44010, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.deck = makeDummyCards('phylactery_t1', 20, 'nb_defend');
    run.relics = [{ defId: 'phylactery_unbound', copies: 1, equipped: true }];

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    for (const e of run.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }

    // Turn 1: Necrobinder base 10 + Phylactery Unbound (+5) = 15
    expect(run.combat!.turn).toBe(1);
    expect(run.combat!.ostyHp).toBe(15);
    expect(run.combat!.playerStatuses.bone_armor).toBe(15);
    expect(
      run.combat!.log.some((l) => l.includes('Unsealed Ossuary: Bolstered Marrow (+5 Bone Armor).')),
    ).toBe(true);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'phylactery_unbound',
      ),
    ).toBe(true);

    // Turn 2: +5 more -> 20
    run.combat!.vfxQueue = [];
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.ostyHp).toBe(20);
    expect(run.combat!.playerStatuses.bone_armor).toBe(20);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'phylactery_unbound',
      ),
    ).toBe(true);

    // Turn 3: enemy hits for 25 (breaks Osty completely to 0), then Turn 3 bolsters Osty back to 5
    run.combat!.vfxQueue = [];
    for (const e of run.combat!.enemies) {
      e.currentIntent = { type: 'attack', damage: 25, label: 'Strike' };
    }
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(3);
    expect(run.combat!.ostyHp).toBe(5);
    expect(run.combat!.playerStatuses.bone_armor).toBe(5);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'phylactery_unbound',
      ),
    ).toBe(true);
  });

  it('scales Lv.1->Lv.5 ([5, 8, 11, 15, 20]) across copies 1, 2, 4, 7, 11 on both Turn 1 and Turn 2', () => {
    const def = CONTENT_REGISTRY.relics['phylactery_unbound'];
    const cases: Array<{ copies: number; level: number; bonus: number }> = [
      { copies: 1, level: 1, bonus: 5 },
      { copies: 2, level: 2, bonus: 8 },
      { copies: 4, level: 3, bonus: 11 },
      { copies: 7, level: 4, bonus: 15 },
      { copies: 11, level: 5, bonus: 20 },
    ];

    for (const c of cases) {
      expect(getRelicLevel(c.copies)).toBe(c.level);
      expect(getRelicValue(def, c.copies)).toBe(c.bonus);

      let run = createNewRun('necrobinder', 44020 + c.level, CONTENT_REGISTRY);
      run.hp = 999;
      run.maxHp = 999;
      run.deck = makeDummyCards(`phylactery_lv${c.level}`, 20, 'nb_defend');
      run.relics = [{ defId: 'phylactery_unbound', copies: c.copies, equipped: true }];

      run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
      for (const e of run.combat!.enemies) {
        e.maxHp = 500;
        e.hp = 500;
        e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
      }

      // Turn 1: 10 base + bonus
      expect(run.combat!.ostyHp).toBe(10 + c.bonus);
      expect(run.combat!.playerStatuses.bone_armor).toBe(10 + c.bonus);

      // Turn 2: 10 base + 2 * bonus
      run = endTurnAction(run, CONTENT_REGISTRY);
      expect(run.combat!.turn).toBe(2);
      expect(run.combat!.ostyHp).toBe(10 + c.bonus * 2);
      expect(run.combat!.playerStatuses.bone_armor).toBe(10 + c.bonus * 2);
    }
  });

  it('does NOT trigger when unequipped (Osty remains at base 10 HP across turns)', () => {
    let run = createNewRun('necrobinder', 44030, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.deck = makeDummyCards('phylactery_uneq', 20, 'nb_defend');
    run.relics = [{ defId: 'phylactery_unbound', copies: 11, equipped: false }];

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    for (const e of run.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }

    expect(run.combat!.ostyHp).toBe(10);
    expect(run.combat!.playerStatuses.bone_armor).toBe(10);
    expect(run.combat!.log.some((l) => l.includes('Unsealed Ossuary'))).toBe(false);
    expect(run.combat!.vfxQueue.some((v) => v.relicId === 'phylactery_unbound')).toBe(false);

    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.ostyHp).toBe(10);
    expect(run.combat!.playerStatuses.bone_armor).toBe(10);
    expect(run.combat!.log.some((l) => l.includes('Unsealed Ossuary'))).toBe(false);
    expect(run.combat!.vfxQueue.some((v) => v.relicId === 'phylactery_unbound')).toBe(false);
  });

  it('is Necrobinder-only and Boss-only in drop pools (excluded from shops, chests, events, non-boss combat, and non-Necrobinder bosses)', () => {
    // 1. Excluded from Necrobinder and non-Necrobinder shops
    for (const clsId of ['necrobinder', 'ironclad']) {
      let shopRun = createNewRun(clsId, 44040, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopRun.map.nodes).find((n) => n.type === 'shop')!;
      shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopRun.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'phylactery_unbound'),
      ).toBe(false);
    }

    // 2. Excluded from Treasure chests and Event relic pool for Necrobinder
    for (let s = 0; s < 15; s++) {
      let chestRun = createNewRun('necrobinder', 44050 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestRun.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestRun = interactWithNodeAction(chestRun, chestNode.id, CONTENT_REGISTRY);
        expect(chestRun.reward?.relicDropId).not.toBe('phylactery_unbound');
      }

      let evRun = createNewRun('necrobinder', 44070 + s, CONTENT_REGISTRY, 0, 'dev');
      const evNode = Object.values(evRun.map.nodes).find((n) => n.type === 'event')!;
      evRun.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      evRun.screen = 'event';
      evRun = chooseEventOption(evRun, 'take_relic', CONTENT_REGISTRY);
      expect(evRun.event?.outcomeDetails?.gainedRelicId).not.toBe('phylactery_unbound');
    }

    // 3. Excluded from non-boss Necrobinder combat rewards
    for (let s = 0; s < 15; s++) {
      let minionRun = createNewRun('necrobinder', 44090 + s, CONTENT_REGISTRY);
      minionRun = moveToNode(minionRun, findAdjacentMinionNode(minionRun), CONTENT_REGISTRY);
      for (const e of minionRun.combat!.enemies) e.hp = 0;
      minionRun = endTurnAction(minionRun, CONTENT_REGISTRY);
      expect(minionRun.reward?.relicDropId).not.toBe('phylactery_unbound');
    }

    // 4. Excluded from non-Necrobinder boss combat rewards
    for (const otherClass of ['ironclad', 'silent', 'defect', 'watcher', 'regent']) {
      for (let s = 0; s < 15; s++) {
        let bossRun = createNewRun(otherClass, 44110 + s, CONTENT_REGISTRY, 0, 'dev');
        const bossNode = Object.values(bossRun.map.nodes).find(
          (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
        )!;
        bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
        expect(bossRun.combat).not.toBeNull();
        for (const e of bossRun.combat!.enemies) e.hp = 0;
        bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
        expect(bossRun.reward?.relicDropId).not.toBe('phylactery_unbound');
      }
    }

    // 5. Eligible in Necrobinder boss combat when Bound Phylactery is owned
    let foundInNecroBoss = false;
    for (let s = 0; s < 150; s++) {
      let bossRun = createNewRun('necrobinder', 44200 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossRun.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRun.combat!.enemies) e.hp = 0;
      bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
      if (bossRun.reward?.relicDropId === 'phylactery_unbound') {
        foundInNecroBoss = true;
        break;
      }
    }
    expect(foundInNecroBoss).toBe(true);

    // 6. Excluded from Necrobinder boss combat once Bound Phylactery is no longer owned
    for (let s = 0; s < 30; s++) {
      let bossRunNoStarter = createNewRun('necrobinder', 44200 + s, CONTENT_REGISTRY, 0, 'dev');
      bossRunNoStarter.relics = [];
      const bossNode = Object.values(bossRunNoStarter.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRunNoStarter = interactWithNodeAction(bossRunNoStarter, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRunNoStarter.combat!.enemies) e.hp = 0;
      bossRunNoStarter = endTurnAction(bossRunNoStarter, CONTENT_REGISTRY);
      expect(bossRunNoStarter.reward?.relicDropId).not.toBe('phylactery_unbound');
    }
  });
});

describe('Divine Destiny Relic (`divine_destiny`)', () => {
  it('has correct metadata, boss/regent pool, scaling [1, 1, 2, 2, 3], and description formatting', () => {
    const def = CONTENT_REGISTRY.relics['divine_destiny'];
    expect(def).toBeDefined();
    expect(def.id).toBe('divine_destiny');
    expect(def.name).toBe('Sovereign Mandate');
    expect(def.rarity).toBe('boss');
    expect(def.pool).toBe('boss');
    expect(def.classId).toBe('regent');
    expect(def.replacesRelicId).toBe('divine_right');
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('turn_start_stars');
    expect(def.valuesByLevel).toEqual([1, 1, 2, 2, 3]);
    expect(def.descriptionTemplate).toBe(
      'Replaces Gilded Charter. At the start of combat, gain 4 Stars. At the start of each turn, gain +{val} Star(s).',
    );

    expect(formatRelicDescription(def, 1)).toBe(
      'Replaces Gilded Charter. At the start of combat, gain 4 Stars. At the start of each turn, gain +1 Star(s).',
    );
    expect(formatRelicDescription(def, 2)).toBe(
      'Replaces Gilded Charter. At the start of combat, gain 4 Stars. At the start of each turn, gain +1 Star(s).',
    );
    expect(formatRelicDescription(def, 4)).toBe(
      'Replaces Gilded Charter. At the start of combat, gain 4 Stars. At the start of each turn, gain +2 Star(s).',
    );
    expect(formatRelicDescription(def, 7)).toBe(
      'Replaces Gilded Charter. At the start of combat, gain 4 Stars. At the start of each turn, gain +2 Star(s).',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Replaces Gilded Charter. At the start of combat, gain 4 Stars. At the start of each turn, gain +3 Star(s).',
    );
  });

  it('replaces Divine Right on pickup (preserving copies and equipped state) and merges duplicates', () => {
    const def = CONTENT_REGISTRY.relics['divine_destiny'];

    // 1. Direct replacement via addRelicToState preserves copies & equipped state
    const run = createNewRun('regent', 45001, CONTENT_REGISTRY);
    const starter = run.relics.find((r) => r.defId === 'divine_right')!;
    expect(starter).toBeDefined();
    starter.copies = 4; // Lv.3

    const res = addRelicToState(run, 'divine_destiny', def, CONTENT_REGISTRY);
    expect(res.merged).toBe(true);
    expect(res.oldLevel).toBe(3);
    expect(res.newLevel).toBe(3);
    expect(res.autoEquipped).toBe(true);
    expect(run.relics.some((r) => r.defId === 'divine_right')).toBe(false);
    const destiny = run.relics.find((r) => r.defId === 'divine_destiny');
    expect(destiny).toEqual({ defId: 'divine_destiny', copies: 4, equipped: true });

    // 2. Preserves unequipped state if Divine Right was unequipped
    const runUnequipped = createNewRun('regent', 45002, CONTENT_REGISTRY);
    runUnequipped.relics[0].equipped = false;
    const resUnequipped = addRelicToState(
      runUnequipped,
      'divine_destiny',
      def,
      CONTENT_REGISTRY,
    );
    expect(resUnequipped.merged).toBe(true);
    expect(resUnequipped.autoEquipped).toBe(false);
    expect(runUnequipped.relics[0]).toEqual({
      defId: 'divine_destiny',
      copies: 1,
      equipped: false,
    });

    // 3. End-to-end replacement via claimRelicReward, then duplicate merge
    let runReward = createNewRun('regent', 45003, CONTENT_REGISTRY);
    runReward.reward = {
      sourceNodeId: runReward.currentNodeId,
      soulsGained: 50,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'divine_destiny',
      relicClaimed: false,
      relicPouchGained: false,
      isBoss: true,
    };
    runReward = claimRelicReward(runReward, CONTENT_REGISTRY);
    expect(runReward.relics.some((r) => r.defId === 'divine_right')).toBe(false);
    expect(runReward.relics.some((r) => r.defId === 'divine_destiny')).toBe(true);

    const dupMerge = addRelicToState(runReward, 'divine_destiny', def, CONTENT_REGISTRY);
    expect(dupMerge.merged).toBe(true);
    expect(dupMerge.oldLevel).toBe(1);
    expect(dupMerge.newLevel).toBe(2);
    expect(runReward.relics.find((r) => r.defId === 'divine_destiny')?.copies).toBe(2);
  });

  it('grants 4 combat-start Stars AND +{val} turn-start Star(s) on Turn 1, then +{val} every subsequent turn', () => {
    let run = createNewRun('regent', 45010, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.deck = makeDummyCards('destiny_t1', 20, 'rg_defend');
    run.relics = [{ defId: 'divine_destiny', copies: 1, equipped: true }];

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    for (const e of run.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }

    // Turn 1: 4 combat-start Stars + 1 turn-start Star = 5 Stars
    expect(run.combat!.turn).toBe(1);
    expect(run.combat!.stars).toBe(5);
    expect(run.combat!.log.some((l) => l.includes('Sovereign Mandate: +4 Stars.'))).toBe(true);
    expect(run.combat!.log.some((l) => l.includes('Sovereign Mandate: +1 Star(s).'))).toBe(true);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'divine_destiny',
      ),
    ).toBe(true);

    // Spend 2 Stars via Falling Star -> 3 Stars remaining, then Turn 2 gains +1 -> 4 Stars
    const targetEnemy = run.combat!.enemies[0];
    run.combat!.hand.push({ uid: 'dd_falling_star', defId: 'rg_falling_star', upgrades: 0 });
    run = playCardAction(run, 'dd_falling_star', targetEnemy.uid, CONTENT_REGISTRY);
    expect(run.combat!.stars).toBe(3);

    run.combat!.vfxQueue = [];
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.stars).toBe(4);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'divine_destiny',
      ),
    ).toBe(true);

    // Turn 3: +1 more -> 5 Stars
    run.combat!.vfxQueue = [];
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(3);
    expect(run.combat!.stars).toBe(5);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'divine_destiny',
      ),
    ).toBe(true);
  });

  it('scales Lv.1->Lv.5 ([1, 1, 2, 2, 3]) across copies 1, 2, 4, 7, 11 on both Turn 1 and Turn 2', () => {
    const def = CONTENT_REGISTRY.relics['divine_destiny'];
    const cases: Array<{ copies: number; level: number; bonusPerTurn: number }> = [
      { copies: 1, level: 1, bonusPerTurn: 1 },
      { copies: 2, level: 2, bonusPerTurn: 1 },
      { copies: 4, level: 3, bonusPerTurn: 2 },
      { copies: 7, level: 4, bonusPerTurn: 2 },
      { copies: 11, level: 5, bonusPerTurn: 3 },
    ];

    for (const c of cases) {
      expect(getRelicLevel(c.copies)).toBe(c.level);
      expect(getRelicValue(def, c.copies)).toBe(c.bonusPerTurn);

      let run = createNewRun('regent', 45020 + c.level, CONTENT_REGISTRY);
      run.hp = 999;
      run.maxHp = 999;
      run.deck = makeDummyCards(`destiny_lv${c.level}`, 20, 'rg_defend');
      run.relics = [{ defId: 'divine_destiny', copies: c.copies, equipped: true }];

      run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
      for (const e of run.combat!.enemies) {
        e.maxHp = 500;
        e.hp = 500;
        e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
      }

      // Turn 1: 4 combat-start + bonusPerTurn
      expect(run.combat!.stars).toBe(4 + c.bonusPerTurn);

      // Turn 2: 4 + 2 * bonusPerTurn
      run = endTurnAction(run, CONTENT_REGISTRY);
      expect(run.combat!.turn).toBe(2);
      expect(run.combat!.stars).toBe(4 + c.bonusPerTurn * 2);
    }
  });

  it('does NOT trigger when unequipped (Stars stay at 0 across turns)', () => {
    let run = createNewRun('regent', 45030, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.deck = makeDummyCards('destiny_uneq', 20, 'rg_defend');
    run.relics = [{ defId: 'divine_destiny', copies: 11, equipped: false }];

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    for (const e of run.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }

    expect(run.combat!.stars).toBe(0);
    expect(run.combat!.log.some((l) => l.includes('Sovereign Mandate'))).toBe(false);
    expect(run.combat!.vfxQueue.some((v) => v.relicId === 'divine_destiny')).toBe(false);

    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.stars).toBe(0);
    expect(run.combat!.log.some((l) => l.includes('Sovereign Mandate'))).toBe(false);
    expect(run.combat!.vfxQueue.some((v) => v.relicId === 'divine_destiny')).toBe(false);
  });

  it('is Regent-only and Boss-only in drop pools (excluded from shops, chests, events, non-boss combat, and non-Regent bosses)', () => {
    // 1. Excluded from Regent and non-Regent shops
    for (const clsId of ['regent', 'ironclad']) {
      let shopRun = createNewRun(clsId, 45040, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopRun.map.nodes).find((n) => n.type === 'shop')!;
      shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopRun.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'divine_destiny'),
      ).toBe(false);
    }

    // 2. Excluded from Treasure chests and Event relic pool for Regent
    for (let s = 0; s < 15; s++) {
      let chestRun = createNewRun('regent', 45050 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestRun.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestRun = interactWithNodeAction(chestRun, chestNode.id, CONTENT_REGISTRY);
        expect(chestRun.reward?.relicDropId).not.toBe('divine_destiny');
      }

      let evRun = createNewRun('regent', 45070 + s, CONTENT_REGISTRY, 0, 'dev');
      const evNode = Object.values(evRun.map.nodes).find((n) => n.type === 'event')!;
      evRun.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      evRun.screen = 'event';
      evRun = chooseEventOption(evRun, 'take_relic', CONTENT_REGISTRY);
      expect(evRun.event?.outcomeDetails?.gainedRelicId).not.toBe('divine_destiny');
    }

    // 3. Excluded from non-boss Regent combat rewards
    for (let s = 0; s < 15; s++) {
      let minionRun = createNewRun('regent', 45090 + s, CONTENT_REGISTRY);
      minionRun = moveToNode(minionRun, findAdjacentMinionNode(minionRun), CONTENT_REGISTRY);
      for (const e of minionRun.combat!.enemies) e.hp = 0;
      minionRun = endTurnAction(minionRun, CONTENT_REGISTRY);
      expect(minionRun.reward?.relicDropId).not.toBe('divine_destiny');
    }

    // 4. Excluded from non-Regent boss combat rewards
    for (const otherClass of ['ironclad', 'silent', 'defect', 'watcher', 'necrobinder']) {
      for (let s = 0; s < 15; s++) {
        let bossRun = createNewRun(otherClass, 45110 + s, CONTENT_REGISTRY, 0, 'dev');
        const bossNode = Object.values(bossRun.map.nodes).find(
          (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
        )!;
        bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
        expect(bossRun.combat).not.toBeNull();
        for (const e of bossRun.combat!.enemies) e.hp = 0;
        bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
        expect(bossRun.reward?.relicDropId).not.toBe('divine_destiny');
      }
    }

    // 5. Eligible in Regent boss combat when Divine Right is owned
    let foundInRegentBoss = false;
    for (let s = 0; s < 150; s++) {
      let bossRun = createNewRun('regent', 45200 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossRun.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRun.combat!.enemies) e.hp = 0;
      bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
      if (bossRun.reward?.relicDropId === 'divine_destiny') {
        foundInRegentBoss = true;
        break;
      }
    }
    expect(foundInRegentBoss).toBe(true);

    // 6. Excluded from Regent boss combat once Divine Right is no longer owned
    for (let s = 0; s < 30; s++) {
      let bossRunNoStarter = createNewRun('regent', 45200 + s, CONTENT_REGISTRY, 0, 'dev');
      bossRunNoStarter.relics = [];
      const bossNode = Object.values(bossRunNoStarter.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRunNoStarter = interactWithNodeAction(bossRunNoStarter, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRunNoStarter.combat!.enemies) e.hp = 0;
      bossRunNoStarter = endTurnAction(bossRunNoStarter, CONTENT_REGISTRY);
      expect(bossRunNoStarter.reward?.relicDropId).not.toBe('divine_destiny');
    }
  });
});

describe('Bottled Flame Relic (`bottled_flame`)', () => {
  it('has correct metadata, nonScalable policy, and auto-salvages duplicates for +75 Souls', () => {
    const def = CONTENT_REGISTRY.relics['bottled_flame'];
    expect(def).toBeDefined();
    expect(def.id).toBe('bottled_flame');
    expect(def.name).toBe('Sealed Ember');
    expect(def.rarity).toBe('uncommon');
    expect(def.nonScalable).toBe(true);
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(def.hook).toBe('onPickup');
    expect(def.effectKind).toBe('bottle_attack');
    expect(formatRelicDescription(def, 1)).toBe(
      'Upon pickup, choose an Attack card. Start each combat with this card in your hand.',
    );

    const run = createNewRun('ironclad', 46001, CONTENT_REGISTRY);
    const firstRes = addRelicToState(run, 'bottled_flame', def, CONTENT_REGISTRY);
    expect(firstRes.merged).toBe(false);
    expect(firstRes.newLevel).toBe(1);
    const inst = run.relics.find((r) => r.defId === 'bottled_flame')!;
    expect(inst).toBeDefined();
    expect(inst.bottledCardUid).toBeDefined();
    const initialBottledUid = inst.bottledCardUid;

    const soulsBefore = run.souls;
    const dupRes = addRelicToState(run, 'bottled_flame', def, CONTENT_REGISTRY);
    expect(dupRes.merged).toBe(false);
    expect(dupRes.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBefore + 75);
    expect(inst.copies).toBe(1);
    expect(inst.bottledCardUid).toBe(initialBottledUid);
  });

  it('deterministically picks an eligible non-Innate Attack on pickup and supports bottleRelicCard helper', () => {
    const def = CONTENT_REGISTRY.relics['bottled_flame'];

    // 1. Prefers highest-rarity / upgraded non-Innate Attack, skipping native Innate Attacks & Skills
    const run = createNewRun('silent', 46010, CONTENT_REGISTRY);
    run.deck = [
      { uid: 'sk_1', defId: 'si_defend', upgrades: 0 },
      { uid: 'atk_innate', defId: 'si_backstab', upgrades: 0 }, // native Innate -> ineligible
      { uid: 'atk_starter', defId: 'si_strike', upgrades: 0 },
      { uid: 'atk_uncommon_upg', defId: 'si_eviscerate', upgrades: 1 },
      { uid: 'atk_rare', defId: 'si_glass_knife', upgrades: 0 },
    ];
    addRelicToState(run, 'bottled_flame', def, CONTENT_REGISTRY);
    const inst = run.relics.find((r) => r.defId === 'bottled_flame')!;
    expect(inst.bottledCardUid).toBe('atk_rare');

    // 2. Explicit selection via 3-arg bottleRelicCard(state, relicDefId, cardUid)
    const explicitRes = bottleRelicCard(run, 'bottled_flame', 'atk_starter');
    expect(explicitRes.ok).toBe(true);
    expect(inst.bottledCardUid).toBe('atk_starter');

    // 3. Action wrapper bottleRelicCardAction clones state cleanly
    const updatedRun = bottleRelicCardAction(
      run,
      'bottled_flame',
      'atk_uncommon_upg',
      CONTENT_REGISTRY,
    );
    expect(updatedRun.relics.find((r) => r.defId === 'bottled_flame')?.bottledCardUid).toBe(
      'atk_uncommon_upg',
    );
    expect(run.relics.find((r) => r.defId === 'bottled_flame')?.bottledCardUid).toBe('atk_starter');

    // 4. Validation when registry is provided: rejects Skills, native Innate cards, missing cards/relics
    expect(bottleRelicCard(run, 'bottled_flame', 'sk_1', CONTENT_REGISTRY).ok).toBe(false);
    expect(bottleRelicCard(run, 'bottled_flame', 'atk_innate', CONTENT_REGISTRY).ok).toBe(false);
    expect(bottleRelicCard(run, 'bottled_flame', 'missing_uid', CONTENT_REGISTRY).ok).toBe(false);
    expect(bottleRelicCard(run, 'not_owned', 'atk_starter', CONTENT_REGISTRY).ok).toBe(false);

    // 5. No eligible non-Innate Attack in deck -> bottledCardUid stays undefined without throwing
    const runNoAttack = createNewRun('silent', 46011, CONTENT_REGISTRY);
    runNoAttack.deck = [
      { uid: 'only_skill', defId: 'si_defend', upgrades: 0 },
      { uid: 'only_innate', defId: 'si_backstab', upgrades: 0 },
    ];
    addRelicToState(runNoAttack, 'bottled_flame', def, CONTENT_REGISTRY);
    const noAtkInst = runNoAttack.relics.find((r) => r.defId === 'bottled_flame')!;
    expect(noAtkInst.bottledCardUid).toBeUndefined();
  });

  it('starts the bottled Attack in Turn 1 opening hand across seeds and preserves bottledCardUid in save/load', () => {
    const def = CONTENT_REGISTRY.relics['bottled_flame'];

    for (let i = 0; i < 6; i++) {
      let run = createNewRun('ironclad', 46020 + i, CONTENT_REGISTRY);
      run.hp = 999;
      run.maxHp = 999;
      run.attributes.insight = 0;
      run.deck = [
        ...makeDummyCards(`bf_filler_${i}`, 24, 'ic_defend'),
        { uid: `bf_target_${i}`, defId: 'ic_bash', upgrades: 1 },
      ];
      run.relics = [];
      addRelicToState(run, 'bottled_flame', def, CONTENT_REGISTRY);
      expect(run.relics[0].bottledCardUid).toBe(`bf_target_${i}`);

      // Verify save round-trip preserves bottledCardUid
      const reloaded = deserializeSave(serializeSave(run))!;
      expect(reloaded.relics[0].bottledCardUid).toBe(`bf_target_${i}`);

      run = moveToNode(reloaded, findAdjacentMinionNode(reloaded), CONTENT_REGISTRY);
      expect(run.screen).toBe('combat');
      expect(run.combat!.hand.length).toBe(5);
      expect(run.combat!.hand.some((c) => c.uid === `bf_target_${i}`)).toBe(true);
      expect(
        run.combat!.vfxQueue.some(
          (v) => v.kind === 'relic_proc' && v.relicId === 'bottled_flame',
        ),
      ).toBe(true);
      expect(run.combat!.log.some((l) => l.includes('Sealed Ember:'))).toBe(true);
    }
  });

  it('respects MAX_HAND = 10 when many Innate cards or Miracles fill the opening hand', () => {
    // 1. 5 native Innate cards + 1 bottled Attack -> all 6 start in opening hand (<= 10)
    let runSixInnate = createNewRun('silent', 46030, CONTENT_REGISTRY);
    runSixInnate.attributes.insight = 0;
    runSixInnate.deck = [
      ...Array.from({ length: 5 }, (_, i) => ({
        uid: `inn_${i}`,
        defId: 'si_backstab',
        upgrades: 0,
      })),
      ...makeDummyCards('filler_6', 10, 'si_defend'),
      { uid: 'bottled_slash', defId: 'si_strike', upgrades: 0 },
    ];
    runSixInnate.relics = [
      { defId: 'bottled_flame', copies: 1, equipped: true, bottledCardUid: 'bottled_slash' },
    ];
    runSixInnate = moveToNode(runSixInnate, findAdjacentMinionNode(runSixInnate), CONTENT_REGISTRY);
    expect(runSixInnate.combat!.hand.length).toBe(6);
    expect(runSixInnate.combat!.hand.some((c) => c.uid === 'bottled_slash')).toBe(true);

    // 2. Hand already full at MAX_HAND = 10 from onBattleStart Miracles -> respects MAX_HAND = 10
    let runFullHand = createNewRun('watcher', 46031, CONTENT_REGISTRY);
    runFullHand.attributes.insight = 0;
    runFullHand.deck = [
      ...makeDummyCards('full_filler', 10, 'wa_defend'),
      { uid: 'bottled_wa', defId: 'wa_strike', upgrades: 0 },
    ];
    runFullHand.relics = [
      { defId: 'holy_water', copies: 11, equipped: true }, // 7 Miracles
      { defId: 'pure_water', copies: 11, equipped: true }, // +3 Miracles -> 10 cards in hand before draw
      { defId: 'bottled_flame', copies: 1, equipped: true, bottledCardUid: 'bottled_wa' },
    ];
    runFullHand = moveToNode(runFullHand, findAdjacentMinionNode(runFullHand), CONTENT_REGISTRY);
    expect(runFullHand.combat!.hand.length).toBe(10);
    expect(runFullHand.combat!.hand.some((c) => c.uid === 'bottled_wa')).toBe(false);
    expect(runFullHand.combat!.log.some((l) => l.includes('Sealed Ember:'))).toBe(false);
  });

  it('does NOT trigger when unequipped or when bottledCardUid is no longer in deck', () => {
    // 1. Unequipped Bottled Flame does NOT force bottled card into opening hand
    let runUnequipped = createNewRun('ironclad', 46040, CONTENT_REGISTRY);
    runUnequipped.attributes.insight = 0;
    runUnequipped.deck = [
      ...makeDummyCards('uneq_filler', 40, 'ic_defend'),
      { uid: 'uneq_atk', defId: 'ic_bash', upgrades: 0 },
    ];
    runUnequipped.relics = [
      { defId: 'bottled_flame', copies: 1, equipped: false, bottledCardUid: 'uneq_atk' },
    ];
    runUnequipped = moveToNode(
      runUnequipped,
      findAdjacentMinionNode(runUnequipped),
      CONTENT_REGISTRY,
    );
    expect(runUnequipped.combat!.log.some((l) => l.includes('Sealed Ember:'))).toBe(false);
    expect(
      runUnequipped.combat!.vfxQueue.some((v) => v.relicId === 'bottled_flame'),
    ).toBe(false);

    // 2. Bottled card purged/removed from deck -> does NOT crash or trigger
    let runMissingCard = createNewRun('ironclad', 46041, CONTENT_REGISTRY);
    runMissingCard.attributes.insight = 0;
    runMissingCard.deck = makeDummyCards('purged_filler', 10, 'ic_defend');
    runMissingCard.relics = [
      { defId: 'bottled_flame', copies: 1, equipped: true, bottledCardUid: 'purged_atk_uid' },
    ];
    runMissingCard = moveToNode(
      runMissingCard,
      findAdjacentMinionNode(runMissingCard),
      CONTENT_REGISTRY,
    );
    expect(runMissingCard.combat!.hand.length).toBe(5);
    expect(runMissingCard.combat!.log.some((l) => l.includes('Sealed Ember:'))).toBe(false);
    expect(
      runMissingCard.combat!.vfxQueue.some((v) => v.relicId === 'bottled_flame'),
    ).toBe(false);
  });
});

describe('Bottled Lightning Relic (`bottled_lightning`)', () => {
  it('has correct metadata, nonScalable policy, and auto-salvages duplicates for +75 Souls', () => {
    const def = CONTENT_REGISTRY.relics['bottled_lightning'];
    expect(def).toBeDefined();
    expect(def.id).toBe('bottled_lightning');
    expect(def.name).toBe('Sealed Spark');
    expect(def.rarity).toBe('uncommon');
    expect(def.nonScalable).toBe(true);
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(def.hook).toBe('onPickup');
    expect(def.effectKind).toBe('bottle_skill');
    expect(formatRelicDescription(def, 1)).toBe(
      'Upon pickup, choose a Skill card. Start each combat with this card in your hand.',
    );

    const run = createNewRun('silent', 47001, CONTENT_REGISTRY);
    const firstRes = addRelicToState(run, 'bottled_lightning', def, CONTENT_REGISTRY);
    expect(firstRes.merged).toBe(false);
    expect(firstRes.newLevel).toBe(1);
    const inst = run.relics.find((r) => r.defId === 'bottled_lightning')!;
    expect(inst).toBeDefined();
    expect(inst.bottledCardUid).toBeDefined();
    const initialBottledUid = inst.bottledCardUid;

    const soulsBefore = run.souls;
    const dupRes = addRelicToState(run, 'bottled_lightning', def, CONTENT_REGISTRY);
    expect(dupRes.merged).toBe(false);
    expect(dupRes.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBefore + 75);
    expect(inst.copies).toBe(1);
    expect(inst.bottledCardUid).toBe(initialBottledUid);
  });

  it('deterministically picks an eligible non-Innate Skill on pickup and supports bottleRelicCard helper', () => {
    const def = CONTENT_REGISTRY.relics['bottled_lightning'];

    // 1. Prefers highest-rarity / upgraded non-Innate Skill, skipping Attacks, Powers, native Innate & upgraded-Innate Skills
    const run = createNewRun('defect', 47010, CONTENT_REGISTRY);
    run.deck = [
      { uid: 'atk_1', defId: 'df_strike', upgrades: 0 },
      { uid: 'pwr_1', defId: 'df_capacitor', upgrades: 0 },
      { uid: 'sk_innate', defId: 'df_boot_sequence', upgrades: 0 }, // native Innate -> ineligible
      { uid: 'sk_chill_upg', defId: 'df_chill', upgrades: 1 }, // upgraded Innate -> ineligible
      { uid: 'sk_starter', defId: 'df_defend', upgrades: 0 },
      { uid: 'sk_uncommon_upg', defId: 'df_chaos', upgrades: 1 },
      { uid: 'sk_rare', defId: 'df_seek', upgrades: 0 },
    ];
    addRelicToState(run, 'bottled_lightning', def, CONTENT_REGISTRY);
    const inst = run.relics.find((r) => r.defId === 'bottled_lightning')!;
    expect(inst.bottledCardUid).toBe('sk_rare');

    // 2. Explicit selection via bottleRelicCard(state, relicDefId, cardUid)
    const explicitRes = bottleRelicCard(run, 'bottled_lightning', 'sk_starter');
    expect(explicitRes.ok).toBe(true);
    expect(inst.bottledCardUid).toBe('sk_starter');

    // 3. Action wrapper bottleRelicCardAction clones state cleanly
    const updatedRun = bottleRelicCardAction(
      run,
      'bottled_lightning',
      'sk_uncommon_upg',
      CONTENT_REGISTRY,
    );
    expect(updatedRun.relics.find((r) => r.defId === 'bottled_lightning')?.bottledCardUid).toBe(
      'sk_uncommon_upg',
    );
    expect(run.relics.find((r) => r.defId === 'bottled_lightning')?.bottledCardUid).toBe(
      'sk_starter',
    );

    // 4. Validation when registry is provided: rejects Attacks, Powers, Innate Skills, missing cards/relics
    expect(bottleRelicCard(run, 'bottled_lightning', 'atk_1', CONTENT_REGISTRY).ok).toBe(false);
    expect(bottleRelicCard(run, 'bottled_lightning', 'pwr_1', CONTENT_REGISTRY).ok).toBe(false);
    expect(bottleRelicCard(run, 'bottled_lightning', 'sk_innate', CONTENT_REGISTRY).ok).toBe(
      false,
    );
    expect(bottleRelicCard(run, 'bottled_lightning', 'sk_chill_upg', CONTENT_REGISTRY).ok).toBe(
      false,
    );
    expect(bottleRelicCard(run, 'bottled_lightning', 'missing_uid', CONTENT_REGISTRY).ok).toBe(
      false,
    );
    expect(bottleRelicCard(run, 'not_owned', 'sk_starter', CONTENT_REGISTRY).ok).toBe(false);

    // 5. No eligible non-Innate Skill in deck -> bottledCardUid stays undefined without throwing
    const runNoSkill = createNewRun('defect', 47011, CONTENT_REGISTRY);
    runNoSkill.deck = [
      { uid: 'only_atk', defId: 'df_strike', upgrades: 0 },
      { uid: 'only_innate_sk', defId: 'df_boot_sequence', upgrades: 0 },
    ];
    addRelicToState(runNoSkill, 'bottled_lightning', def, CONTENT_REGISTRY);
    const noSkillInst = runNoSkill.relics.find((r) => r.defId === 'bottled_lightning')!;
    expect(noSkillInst.bottledCardUid).toBeUndefined();
  });

  it('starts the bottled Skill in Turn 1 opening hand across seeds and preserves bottledCardUid in save/load', () => {
    const def = CONTENT_REGISTRY.relics['bottled_lightning'];

    for (let i = 0; i < 6; i++) {
      let run = createNewRun('silent', 47020 + i, CONTENT_REGISTRY);
      run.hp = 999;
      run.maxHp = 999;
      run.attributes.insight = 0;
      run.deck = [
        ...makeDummyCards(`bl_filler_${i}`, 24, 'si_strike'),
        { uid: `bl_target_${i}`, defId: 'si_adrenaline', upgrades: 1 },
      ];
      run.relics = [];
      addRelicToState(run, 'bottled_lightning', def, CONTENT_REGISTRY);
      expect(run.relics[0].bottledCardUid).toBe(`bl_target_${i}`);

      // Verify save round-trip preserves bottledCardUid
      const reloaded = deserializeSave(serializeSave(run))!;
      expect(reloaded.relics[0].bottledCardUid).toBe(`bl_target_${i}`);

      run = moveToNode(reloaded, findAdjacentMinionNode(reloaded), CONTENT_REGISTRY);
      expect(run.screen).toBe('combat');
      expect(run.combat!.hand.length).toBe(5);
      expect(run.combat!.hand.some((c) => c.uid === `bl_target_${i}`)).toBe(true);
      expect(
        run.combat!.vfxQueue.some(
          (v) => v.kind === 'relic_proc' && v.relicId === 'bottled_lightning',
        ),
      ).toBe(true);
      expect(run.combat!.log.some((l) => l.includes('Sealed Spark:'))).toBe(true);
    }
  });

  it('works alongside Bottled Flame and respects MAX_HAND = 10 when hand is full', () => {
    // 1. Bottled Flame + Bottled Lightning together put both pinned cards in Turn 1 opening hand
    let runBoth = createNewRun('silent', 47030, CONTENT_REGISTRY);
    runBoth.attributes.insight = 0;
    runBoth.deck = [
      ...makeDummyCards('both_filler', 20, 'si_defend'),
      { uid: 'both_atk', defId: 'si_glass_knife', upgrades: 0 },
      { uid: 'both_sk', defId: 'si_adrenaline', upgrades: 0 },
    ];
    runBoth.relics = [
      { defId: 'bottled_flame', copies: 1, equipped: true, bottledCardUid: 'both_atk' },
      { defId: 'bottled_lightning', copies: 1, equipped: true, bottledCardUid: 'both_sk' },
    ];
    runBoth = moveToNode(runBoth, findAdjacentMinionNode(runBoth), CONTENT_REGISTRY);
    expect(runBoth.combat!.hand.length).toBe(5);
    expect(runBoth.combat!.hand.some((c) => c.uid === 'both_atk')).toBe(true);
    expect(runBoth.combat!.hand.some((c) => c.uid === 'both_sk')).toBe(true);
    expect(runBoth.combat!.log.some((l) => l.includes('Sealed Ember:'))).toBe(true);
    expect(runBoth.combat!.log.some((l) => l.includes('Sealed Spark:'))).toBe(true);

    // 2. Hand already full at MAX_HAND = 10 from onBattleStart Miracles -> respects MAX_HAND = 10
    let runFullHand = createNewRun('watcher', 47031, CONTENT_REGISTRY);
    runFullHand.attributes.insight = 0;
    runFullHand.deck = [
      ...makeDummyCards('bl_full_filler', 10, 'wa_strike'),
      { uid: 'bottled_wa_sk', defId: 'wa_defend', upgrades: 0 },
    ];
    runFullHand.relics = [
      { defId: 'holy_water', copies: 11, equipped: true }, // 7 Miracles
      { defId: 'pure_water', copies: 11, equipped: true }, // +3 Miracles -> 10 cards in hand before draw
      { defId: 'bottled_lightning', copies: 1, equipped: true, bottledCardUid: 'bottled_wa_sk' },
    ];
    runFullHand = moveToNode(runFullHand, findAdjacentMinionNode(runFullHand), CONTENT_REGISTRY);
    expect(runFullHand.combat!.hand.length).toBe(10);
    expect(runFullHand.combat!.hand.some((c) => c.uid === 'bottled_wa_sk')).toBe(false);
    expect(runFullHand.combat!.log.some((l) => l.includes('Sealed Spark:'))).toBe(false);
  });

  it('does NOT trigger when unequipped or when bottledCardUid is no longer in deck', () => {
    // 1. Unequipped Bottled Lightning does NOT force bottled Skill into opening hand
    let runUnequipped = createNewRun('silent', 47040, CONTENT_REGISTRY);
    runUnequipped.attributes.insight = 0;
    runUnequipped.deck = [
      ...makeDummyCards('uneq_bl_filler', 40, 'si_strike'),
      { uid: 'uneq_sk', defId: 'si_adrenaline', upgrades: 0 },
    ];
    runUnequipped.relics = [
      { defId: 'bottled_lightning', copies: 1, equipped: false, bottledCardUid: 'uneq_sk' },
    ];
    runUnequipped = moveToNode(
      runUnequipped,
      findAdjacentMinionNode(runUnequipped),
      CONTENT_REGISTRY,
    );
    expect(runUnequipped.combat!.log.some((l) => l.includes('Sealed Spark:'))).toBe(false);
    expect(
      runUnequipped.combat!.vfxQueue.some((v) => v.relicId === 'bottled_lightning'),
    ).toBe(false);

    // 2. Bottled card purged/removed from deck -> does NOT crash or trigger
    let runMissingCard = createNewRun('silent', 47041, CONTENT_REGISTRY);
    runMissingCard.attributes.insight = 0;
    runMissingCard.deck = makeDummyCards('purged_bl_filler', 10, 'si_strike');
    runMissingCard.relics = [
      { defId: 'bottled_lightning', copies: 1, equipped: true, bottledCardUid: 'purged_sk_uid' },
    ];
    runMissingCard = moveToNode(
      runMissingCard,
      findAdjacentMinionNode(runMissingCard),
      CONTENT_REGISTRY,
    );
    expect(runMissingCard.combat!.hand.length).toBe(5);
    expect(runMissingCard.combat!.log.some((l) => l.includes('Sealed Spark:'))).toBe(false);
    expect(
      runMissingCard.combat!.vfxQueue.some((v) => v.relicId === 'bottled_lightning'),
    ).toBe(false);
  });
});


describe('Bottled Tornado Relic (`bottled_tornado`)', () => {
  it('has correct metadata, nonScalable policy, and auto-salvages duplicates for +75 Souls', () => {
    const def = CONTENT_REGISTRY.relics['bottled_tornado'];
    expect(def).toBeDefined();
    expect(def.id).toBe('bottled_tornado');
    expect(def.name).toBe('Sealed Gale');
    expect(def.rarity).toBe('uncommon');
    expect(def.nonScalable).toBe(true);
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(def.hook).toBe('onPickup');
    expect(def.effectKind).toBe('bottle_power');
    expect(formatRelicDescription(def, 1)).toBe(
      'Upon pickup, choose a Power card. Start each combat with this card in your hand.',
    );

    const run = createNewRun('ironclad', 48001, CONTENT_REGISTRY);
    run.deck.push({ uid: 'bt_init_pwr', defId: 'ic_demon_form', upgrades: 0 });
    const firstRes = addRelicToState(run, 'bottled_tornado', def, CONTENT_REGISTRY);
    expect(firstRes.merged).toBe(false);
    expect(firstRes.newLevel).toBe(1);
    const inst = run.relics.find((r) => r.defId === 'bottled_tornado')!;
    expect(inst).toBeDefined();
    expect(inst.bottledCardUid).toBe('bt_init_pwr');

    const soulsBefore = run.souls;
    const dupRes = addRelicToState(run, 'bottled_tornado', def, CONTENT_REGISTRY);
    expect(dupRes.merged).toBe(false);
    expect(dupRes.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBefore + 75);
    expect(inst.copies).toBe(1);
    expect(inst.bottledCardUid).toBe('bt_init_pwr');
  });

  it('deterministically picks an eligible non-Innate Power on pickup and supports bottleRelicCard helper', () => {
    const def = CONTENT_REGISTRY.relics['bottled_tornado'];

    // 1. Prefers highest-rarity / upgraded non-Innate Power, skipping Attacks, Skills, and upgraded-Innate Powers
    const run = createNewRun('ironclad', 48010, CONTENT_REGISTRY);
    run.deck = [
      { uid: 'atk_1', defId: 'ic_bludgeon', upgrades: 0 },
      { uid: 'sk_1', defId: 'ic_impervious', upgrades: 0 },
      { uid: 'pwr_innate_upg', defId: 'ic_brutality', upgrades: 1 }, // upgraded Innate -> ineligible
      { uid: 'pwr_vicious_innate', defId: 'ic_vicious', upgrades: 1 }, // upgraded Innate -> ineligible
      { uid: 'pwr_uncommon', defId: 'ic_inferno', upgrades: 0 },
      { uid: 'pwr_uncommon_upg', defId: 'ic_vicious', upgrades: 0 },
      { uid: 'pwr_rare_upg', defId: 'ic_demon_form', upgrades: 1 },
    ];
    addRelicToState(run, 'bottled_tornado', def, CONTENT_REGISTRY);
    const inst = run.relics.find((r) => r.defId === 'bottled_tornado')!;
    expect(inst.bottledCardUid).toBe('pwr_rare_upg');

    // 2. Explicit selection via bottleRelicCard(state, relicDefId, cardUid)
    const explicitRes = bottleRelicCard(run, 'bottled_tornado', 'pwr_uncommon');
    expect(explicitRes.ok).toBe(true);
    expect(inst.bottledCardUid).toBe('pwr_uncommon');

    // 3. Action wrapper bottleRelicCardAction clones state cleanly
    const updatedRun = bottleRelicCardAction(
      run,
      'bottled_tornado',
      'pwr_uncommon_upg',
      CONTENT_REGISTRY,
    );
    expect(updatedRun.relics.find((r) => r.defId === 'bottled_tornado')?.bottledCardUid).toBe(
      'pwr_uncommon_upg',
    );
    expect(run.relics.find((r) => r.defId === 'bottled_tornado')?.bottledCardUid).toBe(
      'pwr_uncommon',
    );

    // 4. Validation when registry is provided: rejects Attacks, Skills, Innate Powers, missing cards/relics
    expect(bottleRelicCard(run, 'bottled_tornado', 'atk_1', CONTENT_REGISTRY).ok).toBe(false);
    expect(bottleRelicCard(run, 'bottled_tornado', 'sk_1', CONTENT_REGISTRY).ok).toBe(false);
    expect(bottleRelicCard(run, 'bottled_tornado', 'pwr_innate_upg', CONTENT_REGISTRY).ok).toBe(
      false,
    );
    expect(
      bottleRelicCard(run, 'bottled_tornado', 'pwr_vicious_innate', CONTENT_REGISTRY).ok,
    ).toBe(false);
    expect(bottleRelicCard(run, 'bottled_tornado', 'missing_uid', CONTENT_REGISTRY).ok).toBe(
      false,
    );
    expect(bottleRelicCard(run, 'not_owned', 'pwr_uncommon', CONTENT_REGISTRY).ok).toBe(false);

    // 5. No eligible non-Innate Power in deck -> bottledCardUid stays undefined without throwing
    const runNoPower = createNewRun('ironclad', 48011, CONTENT_REGISTRY);
    runNoPower.deck = [
      { uid: 'only_atk', defId: 'ic_bludgeon', upgrades: 0 },
      { uid: 'only_sk', defId: 'ic_defend', upgrades: 0 },
      { uid: 'only_innate_pwr', defId: 'ic_brutality', upgrades: 1 },
    ];
    addRelicToState(runNoPower, 'bottled_tornado', def, CONTENT_REGISTRY);
    const noPwrInst = runNoPower.relics.find((r) => r.defId === 'bottled_tornado')!;
    expect(noPwrInst.bottledCardUid).toBeUndefined();
  });

  it('starts the bottled Power in Turn 1 opening hand across seeds and preserves bottledCardUid in save/load', () => {
    const def = CONTENT_REGISTRY.relics['bottled_tornado'];

    for (let i = 0; i < 6; i++) {
      let run = createNewRun('defect', 48020 + i, CONTENT_REGISTRY);
      run.hp = 999;
      run.maxHp = 999;
      run.attributes.insight = 0;
      run.deck = [
        ...makeDummyCards(`bt_filler_${i}`, 24, 'df_defend'),
        { uid: `bt_target_${i}`, defId: 'df_biased_cognition', upgrades: 1 },
      ];
      run.relics = [];
      addRelicToState(run, 'bottled_tornado', def, CONTENT_REGISTRY);
      expect(run.relics[0].bottledCardUid).toBe(`bt_target_${i}`);

      // Verify save round-trip preserves bottledCardUid
      const reloaded = deserializeSave(serializeSave(run))!;
      expect(reloaded.relics[0].bottledCardUid).toBe(`bt_target_${i}`);

      run = moveToNode(reloaded, findAdjacentMinionNode(reloaded), CONTENT_REGISTRY);
      expect(run.screen).toBe('combat');
      expect(run.combat!.hand.length).toBe(5);
      expect(run.combat!.hand.some((c) => c.uid === `bt_target_${i}`)).toBe(true);
      expect(
        run.combat!.vfxQueue.some(
          (v) => v.kind === 'relic_proc' && v.relicId === 'bottled_tornado',
        ),
      ).toBe(true);
      expect(run.combat!.log.some((l) => l.includes('Sealed Gale:'))).toBe(true);
    }
  });

  it('works alongside Bottled Flame & Bottled Lightning and respects MAX_HAND = 10 when hand is full', () => {
    // 1. All three Bottled relics together pin Attack + Skill + Power in Turn 1 opening hand
    let runAllThree = createNewRun('defect', 48030, CONTENT_REGISTRY);
    runAllThree.attributes.insight = 0;
    runAllThree.deck = [
      ...makeDummyCards('all3_filler', 20, 'df_defend'),
      { uid: 'all3_atk', defId: 'df_all_for_one', upgrades: 0 },
      { uid: 'all3_sk', defId: 'df_skim', upgrades: 0 },
      { uid: 'all3_pwr', defId: 'df_defragment', upgrades: 0 },
    ];
    runAllThree.relics = [
      { defId: 'bottled_flame', copies: 1, equipped: true, bottledCardUid: 'all3_atk' },
      { defId: 'bottled_lightning', copies: 1, equipped: true, bottledCardUid: 'all3_sk' },
      { defId: 'bottled_tornado', copies: 1, equipped: true, bottledCardUid: 'all3_pwr' },
    ];
    runAllThree = moveToNode(runAllThree, findAdjacentMinionNode(runAllThree), CONTENT_REGISTRY);
    expect(runAllThree.combat!.hand.length).toBe(5);
    expect(runAllThree.combat!.hand.some((c) => c.uid === 'all3_atk')).toBe(true);
    expect(runAllThree.combat!.hand.some((c) => c.uid === 'all3_sk')).toBe(true);
    expect(runAllThree.combat!.hand.some((c) => c.uid === 'all3_pwr')).toBe(true);
    expect(runAllThree.combat!.log.some((l) => l.includes('Sealed Ember:'))).toBe(true);
    expect(runAllThree.combat!.log.some((l) => l.includes('Sealed Spark:'))).toBe(true);
    expect(runAllThree.combat!.log.some((l) => l.includes('Sealed Gale:'))).toBe(true);

    // 2. Hand already full at MAX_HAND = 10 from onBattleStart Miracles -> respects MAX_HAND = 10
    let runFullHand = createNewRun('watcher', 48031, CONTENT_REGISTRY);
    runFullHand.attributes.insight = 0;
    runFullHand.deck = [
      ...makeDummyCards('bt_full_filler', 10, 'wa_strike'),
      { uid: 'bottled_pwr_full', defId: 'ic_demon_form', upgrades: 0 },
    ];
    runFullHand.relics = [
      { defId: 'holy_water', copies: 11, equipped: true }, // 7 Miracles
      { defId: 'pure_water', copies: 11, equipped: true }, // +3 Miracles -> 10 cards in hand before draw
      { defId: 'bottled_tornado', copies: 1, equipped: true, bottledCardUid: 'bottled_pwr_full' },
    ];
    runFullHand = moveToNode(runFullHand, findAdjacentMinionNode(runFullHand), CONTENT_REGISTRY);
    expect(runFullHand.combat!.hand.length).toBe(10);
    expect(runFullHand.combat!.hand.some((c) => c.uid === 'bottled_pwr_full')).toBe(false);
    expect(runFullHand.combat!.log.some((l) => l.includes('Sealed Gale:'))).toBe(false);
  });

  it('does NOT trigger when unequipped or when bottledCardUid is no longer in deck', () => {
    // 1. Unequipped Bottled Tornado does NOT force bottled Power into opening hand
    let runUnequipped = createNewRun('defect', 48040, CONTENT_REGISTRY);
    runUnequipped.attributes.insight = 0;
    runUnequipped.deck = [
      ...makeDummyCards('uneq_bt_filler', 40, 'df_defend'),
      { uid: 'uneq_pwr', defId: 'df_defragment', upgrades: 0 },
    ];
    runUnequipped.relics = [
      { defId: 'bottled_tornado', copies: 1, equipped: false, bottledCardUid: 'uneq_pwr' },
    ];
    runUnequipped = moveToNode(
      runUnequipped,
      findAdjacentMinionNode(runUnequipped),
      CONTENT_REGISTRY,
    );
    expect(runUnequipped.combat!.log.some((l) => l.includes('Sealed Gale:'))).toBe(false);
    expect(
      runUnequipped.combat!.vfxQueue.some((v) => v.relicId === 'bottled_tornado'),
    ).toBe(false);

    // 2. Bottled card purged/removed from deck -> does NOT crash or trigger
    let runMissingCard = createNewRun('defect', 48041, CONTENT_REGISTRY);
    runMissingCard.attributes.insight = 0;
    runMissingCard.deck = makeDummyCards('purged_bt_filler', 10, 'df_defend');
    runMissingCard.relics = [
      { defId: 'bottled_tornado', copies: 1, equipped: true, bottledCardUid: 'purged_pwr_uid' },
    ];
    runMissingCard = moveToNode(
      runMissingCard,
      findAdjacentMinionNode(runMissingCard),
      CONTENT_REGISTRY,
    );
    expect(runMissingCard.combat!.hand.length).toBe(5);
    expect(runMissingCard.combat!.log.some((l) => l.includes('Sealed Gale:'))).toBe(false);
    expect(
      runMissingCard.combat!.vfxQueue.some((v) => v.relicId === 'bottled_tornado'),
    ).toBe(false);
  });
});

describe('Paper Krane Relic (`paper_krane`)', () => {
  it('has correct metadata, uncommon/silent pool, Lv.1->5 scaling [40, 44, 48, 52, 56], and description formatting', () => {
    const def = CONTENT_REGISTRY.relics['paper_krane'];
    expect(def).toBeDefined();
    expect(def.id).toBe('paper_krane');
    expect(def.name).toBe('Folded Crane');
    expect(def.rarity).toBe('uncommon');
    expect(def.classId).toBe('silent');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('weak_damage_mult');
    expect(def.valuesByLevel).toEqual([40, 44, 48, 52, 56]);

    expect(formatRelicDescription(def, 1)).toBe(
      'Weak enemies deal 40% less damage instead of 25%.',
    );
    expect(formatRelicDescription(def, 2)).toBe(
      'Weak enemies deal 44% less damage instead of 25%.',
    );
    expect(formatRelicDescription(def, 4)).toBe(
      'Weak enemies deal 48% less damage instead of 25%.',
    );
    expect(formatRelicDescription(def, 7)).toBe(
      'Weak enemies deal 52% less damage instead of 25%.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Weak enemies deal 56% less damage instead of 25%.',
    );

    expect(getRelicLevel(1)).toBe(1);
    expect(getRelicValue(def, 1)).toBe(40);
    expect(getRelicLevel(2)).toBe(2);
    expect(getRelicValue(def, 2)).toBe(44);
    expect(getRelicLevel(4)).toBe(3);
    expect(getRelicValue(def, 4)).toBe(48);
    expect(getRelicLevel(7)).toBe(4);
    expect(getRelicValue(def, 7)).toBe(52);
    expect(getRelicLevel(11)).toBe(5);
    expect(getRelicValue(def, 11)).toBe(56);
  });

  it('reduces Weak enemy damage by 40% at Lv.1 (instead of 25%) in both previewEnemyIntentDamage and actual enemy turn execution', () => {
    // 1. Baseline without Paper Krane: Weak enemy attacking for 10 deals floor(10 * 0.75) = 7
    let runBase = createNewRun('silent', 49001, CONTENT_REGISTRY);
    runBase.maxHp = 100;
    runBase.hp = 100;
    runBase.relics = [];
    runBase = moveToNode(runBase, findAdjacentMinionNode(runBase), CONTENT_REGISTRY);
    runBase.combat!.enemies = [runBase.combat!.enemies[0]];
    const eBase = runBase.combat!.enemies[0];
    eBase.statuses = { weak: 2 };
    eBase.currentIntent = { type: 'attack', damage: 10, label: 'Attack 10' };
    runBase.combat!.block = 0;

    expect(previewEnemyIntentDamage(runBase.combat!, eBase, runBase)).toEqual({
      base: 10,
      effective: 7,
      hits: 1,
    });
    runBase = endTurnAction(runBase, CONTENT_REGISTRY);
    expect(100 - runBase.hp).toBe(7);

    // 2. With Paper Krane Lv.1 (40% less): Weak enemy attacking for 10 deals floor(10 * 0.60) = 6
    let runKrane = createNewRun('silent', 49002, CONTENT_REGISTRY);
    runKrane.maxHp = 100;
    runKrane.hp = 100;
    runKrane.relics = [{ defId: 'paper_krane', copies: 1, equipped: true }];
    runKrane = moveToNode(runKrane, findAdjacentMinionNode(runKrane), CONTENT_REGISTRY);
    runKrane.combat!.enemies = [runKrane.combat!.enemies[0]];
    const eKrane = runKrane.combat!.enemies[0];
    eKrane.statuses = { weak: 2 };
    eKrane.currentIntent = { type: 'attack', damage: 10, label: 'Attack 10' };
    runKrane.combat!.block = 0;

    expect(previewEnemyIntentDamage(runKrane.combat!, eKrane, runKrane)).toEqual({
      base: 10,
      effective: 6,
      hits: 1,
    });
    runKrane = endTurnAction(runKrane, CONTENT_REGISTRY);
    expect(100 - runKrane.hp).toBe(6);

    // 3. Multi-hit Weak attack (10 x 2 -> 6 per hit = 12 total)
    let runMulti = createNewRun('silent', 49003, CONTENT_REGISTRY);
    runMulti.maxHp = 100;
    runMulti.hp = 100;
    runMulti.relics = [{ defId: 'paper_krane', copies: 1, equipped: true }];
    runMulti = moveToNode(runMulti, findAdjacentMinionNode(runMulti), CONTENT_REGISTRY);
    runMulti.combat!.enemies = [runMulti.combat!.enemies[0]];
    const eMulti = runMulti.combat!.enemies[0];
    eMulti.statuses = { weak: 2 };
    eMulti.currentIntent = { type: 'attack', damage: 10, hits: 2, label: 'Multi 10x2' };
    runMulti.combat!.block = 0;

    expect(previewEnemyIntentDamage(runMulti.combat!, eMulti, runMulti)).toEqual({
      base: 10,
      effective: 6,
      hits: 2,
    });
    runMulti = endTurnAction(runMulti, CONTENT_REGISTRY);
    expect(100 - runMulti.hp).toBe(12);

    // 4. Non-Weak enemy is unaffected (still deals full 10)
    let runNonWeak = createNewRun('silent', 49004, CONTENT_REGISTRY);
    runNonWeak.maxHp = 100;
    runNonWeak.hp = 100;
    runNonWeak.relics = [{ defId: 'paper_krane', copies: 1, equipped: true }];
    runNonWeak = moveToNode(runNonWeak, findAdjacentMinionNode(runNonWeak), CONTENT_REGISTRY);
    runNonWeak.combat!.enemies = [runNonWeak.combat!.enemies[0]];
    const eNonWeak = runNonWeak.combat!.enemies[0];
    eNonWeak.statuses = {};
    eNonWeak.currentIntent = { type: 'attack', damage: 10, label: 'Attack 10' };
    runNonWeak.combat!.block = 0;

    expect(previewEnemyIntentDamage(runNonWeak.combat!, eNonWeak, runNonWeak)).toEqual({
      base: 10,
      effective: 10,
      hits: 1,
    });
    runNonWeak = endTurnAction(runNonWeak, CONTENT_REGISTRY);
    expect(100 - runNonWeak.hp).toBe(10);
  });

  it('scales Lv.1->Lv.5 [40, 44, 48, 52, 56]% across duplicate merges and matches preview & execution', () => {
    const def = CONTENT_REGISTRY.relics['paper_krane'];
    const cases: Array<{ copies: number; expectedDmgFrom100: number }> = [
      { copies: 1, expectedDmgFrom100: 60 },
      { copies: 2, expectedDmgFrom100: 56 },
      { copies: 4, expectedDmgFrom100: 52 },
      { copies: 7, expectedDmgFrom100: 48 },
      { copies: 11, expectedDmgFrom100: 44 },
    ];

    for (const { copies, expectedDmgFrom100 } of cases) {
      let r = createNewRun('silent', 49010 + copies, CONTENT_REGISTRY);
      r.maxHp = 200;
      r.hp = 200;
      r.relics = [{ defId: 'paper_krane', copies, equipped: true }];
      r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
      r.combat!.enemies = [r.combat!.enemies[0]];
      const enemy = r.combat!.enemies[0];
      enemy.statuses = { weak: 2 };
      enemy.currentIntent = { type: 'attack', damage: 100, label: 'Heavy 100' };
      r.combat!.block = 0;

      expect(previewEnemyIntentDamage(r.combat!, enemy, r)).toEqual({
        base: 100,
        effective: expectedDmgFrom100,
        hits: 1,
      });
      r = endTurnAction(r, CONTENT_REGISTRY);
      expect(200 - r.hp).toBe(expectedDmgFrom100);
    }

    // Verify duplicate pickup merges copies instead of salvaging
    const runMerge = createNewRun('silent', 49025, CONTENT_REGISTRY);
    runMerge.relics = [{ defId: 'paper_krane', copies: 1, equipped: true }];
    const mergeRes = addRelicToState(runMerge, 'paper_krane', def, CONTENT_REGISTRY);
    expect(mergeRes.merged).toBe(true);
    expect(mergeRes.oldLevel).toBe(1);
    expect(mergeRes.newLevel).toBe(2);
    expect(runMerge.relics.find((x) => x.defId === 'paper_krane')?.copies).toBe(2);
  });

  it('does NOT trigger when unequipped, does NOT alter player Weak, combines with Strength/Vulnerable, and restricts to Silent pool', () => {
    // 1. Unequipped Paper Krane falls back to 25% reduction (10 -> 7)
    let runUnequip = createNewRun('silent', 49030, CONTENT_REGISTRY);
    runUnequip.maxHp = 100;
    runUnequip.hp = 100;
    runUnequip.relics = [{ defId: 'paper_krane', copies: 11, equipped: false }];
    runUnequip = moveToNode(runUnequip, findAdjacentMinionNode(runUnequip), CONTENT_REGISTRY);
    runUnequip.combat!.enemies = [runUnequip.combat!.enemies[0]];
    const eUn = runUnequip.combat!.enemies[0];
    eUn.statuses = { weak: 2 };
    eUn.currentIntent = { type: 'attack', damage: 10, label: 'Attack 10' };
    runUnequip.combat!.block = 0;

    expect(previewEnemyIntentDamage(runUnequip.combat!, eUn, runUnequip)).toEqual({
      base: 10,
      effective: 7,
      hits: 1,
    });
    runUnequip = endTurnAction(runUnequip, CONTENT_REGISTRY);
    expect(100 - runUnequip.hp).toBe(7);

    // 2. Player with Weak still deals 0.75x damage (NOT reduced by Paper Krane)
    let runPlayerWeak = createNewRun('silent', 49031, CONTENT_REGISTRY);
    runPlayerWeak.attributes.might = 0;
    runPlayerWeak.relics = [{ defId: 'paper_krane', copies: 11, equipped: true }];
    runPlayerWeak = moveToNode(runPlayerWeak, findAdjacentMinionNode(runPlayerWeak), CONTENT_REGISTRY);
    runPlayerWeak.combat!.enemies = [runPlayerWeak.combat!.enemies[0]];
    const target = runPlayerWeak.combat!.enemies[0];
    target.hp = 100;
    target.maxHp = 100;
    target.block = 0;
    target.statuses = {};
    delete runPlayerWeak.combat!.playerStatuses.strength;
    runPlayerWeak.combat!.playerStatuses.weak = 2;
    const strike = { uid: 'pk_pw_strike', defId: 'si_strike', upgrades: 1 }; // 9 dmg -> floor(9 * 0.75) = 6 (would be floor(9 * 0.44) = 3 if Paper Krane wrongly applied)
    runPlayerWeak.combat!.hand = [strike];
    runPlayerWeak.combat!.energy = 3;
    runPlayerWeak = playCardAction(runPlayerWeak, strike.uid, target.uid, CONTENT_REGISTRY);
    expect(100 - runPlayerWeak.combat!.enemies[0].hp).toBe(6);

    // 3. Combined with Enemy Strength (+2 on 8 base = 10 -> Weak 40% = 6) + Player Vulnerable (1.5x -> 9)
    let runCombo = createNewRun('silent', 49032, CONTENT_REGISTRY);
    runCombo.maxHp = 100;
    runCombo.hp = 100;
    runCombo.relics = [{ defId: 'paper_krane', copies: 1, equipped: true }];
    runCombo = moveToNode(runCombo, findAdjacentMinionNode(runCombo), CONTENT_REGISTRY);
    runCombo.combat!.enemies = [runCombo.combat!.enemies[0]];
    const eCombo = runCombo.combat!.enemies[0];
    eCombo.statuses = { weak: 2, strength: 2 };
    eCombo.currentIntent = { type: 'attack', damage: 8, label: 'Attack 8' };
    runCombo.combat!.block = 0;
    runCombo.combat!.playerStatuses.vulnerable = 2;

    expect(previewEnemyIntentDamage(runCombo.combat!, eCombo, runCombo)).toEqual({
      base: 8,
      effective: 9,
      hits: 1,
    });
    runCombo = endTurnAction(runCombo, CONTENT_REGISTRY);
    expect(100 - runCombo.hp).toBe(9);

    // 4. Class restriction: paper_krane belongs to silent and is excluded from non-Silent shops
    for (const otherClass of ['ironclad', 'defect', 'watcher', 'necrobinder', 'regent']) {
      let runOther = createNewRun(otherClass, 49040, CONTENT_REGISTRY);
      const shopNode = Object.values(runOther.map.nodes).find((n) => n.type === 'shop')!;
      runOther.playerX = shopNode.x;
      runOther.playerY = shopNode.y;
      runOther = interactWithNodeAction(runOther, shopNode.id, CONTENT_REGISTRY);
      expect(
        runOther.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'paper_krane'),
      ).toBe(false);
    }
  });
});


describe('Gold-Plated Cables Relic (`gold_plated_cables`)', () => {
  it('has correct metadata, uncommon/defect pool, Lv.1->5 scaling [1, 1, 2, 2, 3], and description formatting', () => {
    const def = CONTENT_REGISTRY.relics['gold_plated_cables'];
    expect(def).toBeDefined();
    expect(def.id).toBe('gold_plated_cables');
    expect(def.name).toBe('Gilded Filaments');
    expect(def.rarity).toBe('uncommon');
    expect(def.classId).toBe('defect');
    expect(def.pool).toBeUndefined();
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('front_orb_extra_passive');
    expect(def.valuesByLevel).toEqual([1, 1, 2, 2, 3]);

    expect(formatRelicDescription(def, 1)).toBe(
      'Your frontmost Orb triggers its end-of-turn passive 1 additional time(s) each turn.',
    );
    expect(formatRelicDescription(def, 2)).toBe(
      'Your frontmost Orb triggers its end-of-turn passive 1 additional time(s) each turn.',
    );
    expect(formatRelicDescription(def, 4)).toBe(
      'Your frontmost Orb triggers its end-of-turn passive 2 additional time(s) each turn.',
    );
    expect(formatRelicDescription(def, 7)).toBe(
      'Your frontmost Orb triggers its end-of-turn passive 2 additional time(s) each turn.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Your frontmost Orb triggers its end-of-turn passive 3 additional time(s) each turn.',
    );

    const run = createNewRun('defect', 50101, CONTENT_REGISTRY);
    const add1 = addRelicToState(run, 'gold_plated_cables', def, CONTENT_REGISTRY);
    expect(add1.merged).toBe(false);
    expect(add1.newLevel).toBe(1);
    expect(add1.autoEquipped).toBe(true);

    const add2 = addRelicToState(run, 'gold_plated_cables', def, CONTENT_REGISTRY);
    expect(add2.merged).toBe(true);
    expect(add2.oldLevel).toBe(1);
    expect(add2.newLevel).toBe(2);
    expect(run.relics.find((r) => r.defId === 'gold_plated_cables')?.copies).toBe(2);
  });

  it('triggers ONLY the frontmost orb (combat.orbs[0]) additional times for Lightning, Frost, and Dark orbs', () => {
    // 1. Lightning front orb + Frost trailing orb (with Focus + Electro AoE)
    let runLightning = createNewRun('defect', 50102, CONTENT_REGISTRY);
    runLightning.hp = 999;
    runLightning.maxHp = 999;
    runLightning.deck = makeDummyCards('gpc_light', 20, 'df_defend');
    runLightning.relics = [{ defId: 'gold_plated_cables', copies: 1, equipped: true }];
    runLightning = moveToNode(runLightning, findAdjacentMinionNode(runLightning), CONTENT_REGISTRY);
    for (const e of runLightning.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.block = 0;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }
    runLightning.combat!.block = 0;
    runLightning.combat!.playerStatuses.focus_orb = 2; // Lightning = 5, Frost = 4, Dark = +8
    runLightning.combat!.playerStatuses.electro = 1;
    runLightning.combat!.orbs = [
      { type: 'lightning', value: 0 },
      { type: 'frost', value: 0 },
    ];
    runLightning.combat!.vfxQueue = [];
    const enemyHpBefore = runLightning.combat!.enemies.map((e) => e.hp);

    const afterLightning = beginEnemyTurnAction(runLightning, CONTENT_REGISTRY);
    // Front Lightning triggers 1 + 1 = 2 times (2 * 5 = 10 AoE dmg); trailing Frost triggers 1 time (4 Block)
    afterLightning.combat!.enemies.forEach((e, idx) => {
      expect(enemyHpBefore[idx] - e.hp).toBe(10);
    });
    expect(afterLightning.combat!.block).toBe(4);
    expect(
      afterLightning.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'gold_plated_cables',
      ),
    ).toBe(true);

    // 2. Frost front orb + Dark trailing orb
    let runFrost = createNewRun('defect', 50103, CONTENT_REGISTRY);
    runFrost.hp = 999;
    runFrost.maxHp = 999;
    runFrost.deck = makeDummyCards('gpc_frost', 20, 'df_defend');
    runFrost.relics = [{ defId: 'gold_plated_cables', copies: 1, equipped: true }];
    runFrost = moveToNode(runFrost, findAdjacentMinionNode(runFrost), CONTENT_REGISTRY);
    for (const e of runFrost.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }
    runFrost.combat!.block = 0;
    runFrost.combat!.playerStatuses.focus_orb = 1; // Frost = 3, Dark = +7
    runFrost.combat!.orbs = [
      { type: 'frost', value: 0 },
      { type: 'dark', value: 6 },
    ];
    const afterFrost = beginEnemyTurnAction(runFrost, CONTENT_REGISTRY);
    // Front Frost triggers 2 times (2 * 3 = 6 Block); trailing Dark triggers 1 time (6 + 7 = 13)
    expect(afterFrost.combat!.block).toBe(6);
    expect(afterFrost.combat!.orbs[1].value).toBe(13);

    // 3. Dark front orb + Frost trailing orb (channels into full slots also rotates orbs[0] properly)
    let runDark = createNewRun('defect', 50104, CONTENT_REGISTRY);
    runDark.hp = 999;
    runDark.maxHp = 999;
    runDark.deck = makeDummyCards('gpc_dark', 20, 'df_defend');
    runDark.relics = [{ defId: 'gold_plated_cables', copies: 1, equipped: true }];
    runDark = moveToNode(runDark, findAdjacentMinionNode(runDark), CONTENT_REGISTRY);
    for (const e of runDark.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }
    runDark.combat!.block = 0;
    runDark.combat!.orbs = [
      { type: 'dark', value: 6 },
      { type: 'frost', value: 0 },
    ];
    const afterDark = beginEnemyTurnAction(runDark, CONTENT_REGISTRY);
    // Front Dark triggers 2 times (6 + 2 * 6 = 18); trailing Frost triggers 1 time (2 Block)
    expect(afterDark.combat!.orbs[0].value).toBe(18);
    expect(afterDark.combat!.block).toBe(2);
  });

  it('scales Lv.1->Lv.5 ([1, 1, 2, 2, 3]) across copies 1, 2, 4, 7, 11', () => {
    const def = CONTENT_REGISTRY.relics['gold_plated_cables'];
    const cases: Array<{ copies: number; level: number; extra: number; totalTriggers: number }> = [
      { copies: 1, level: 1, extra: 1, totalTriggers: 2 },
      { copies: 2, level: 2, extra: 1, totalTriggers: 2 },
      { copies: 4, level: 3, extra: 2, totalTriggers: 3 },
      { copies: 7, level: 4, extra: 2, totalTriggers: 3 },
      { copies: 11, level: 5, extra: 3, totalTriggers: 4 },
    ];

    for (const c of cases) {
      expect(getRelicLevel(c.copies)).toBe(c.level);
      expect(getRelicValue(def, c.copies)).toBe(c.extra);

      let run = createNewRun('defect', 50110 + c.level, CONTENT_REGISTRY);
      run.hp = 999;
      run.maxHp = 999;
      run.deck = makeDummyCards(`gpc_lv${c.level}`, 20, 'df_defend');
      run.relics = [{ defId: 'gold_plated_cables', copies: c.copies, equipped: true }];
      run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
      for (const e of run.combat!.enemies) {
        e.maxHp = 500;
        e.hp = 500;
        e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
      }
      run.combat!.block = 0;
      run.combat!.orbs = [
        { type: 'frost', value: 0 },
        { type: 'dark', value: 6 },
      ];

      const phaseD = beginEnemyTurnAction(run, CONTENT_REGISTRY);
      // Front Frost (2 Block per trigger) fires 1 + extra times; trailing Dark fires once (+6)
      expect(phaseD.combat!.block).toBe(c.totalTriggers * 2);
      expect(phaseD.combat!.orbs[1].value).toBe(12);
    }
  });

  it('handles edge cases: empty orbs, plasma front orb, negative focus, combat win mid-triggers, unequipped, and Defect-only class pool', () => {
    // 1. Empty orbs -> no proc, no crash
    let runEmpty = createNewRun('defect', 50120, CONTENT_REGISTRY);
    runEmpty.relics = [{ defId: 'gold_plated_cables', copies: 11, equipped: true }];
    runEmpty = moveToNode(runEmpty, findAdjacentMinionNode(runEmpty), CONTENT_REGISTRY);
    for (const e of runEmpty.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }
    runEmpty.combat!.orbs = [];
    runEmpty.combat!.block = 0;
    runEmpty.combat!.vfxQueue = [];
    const afterEmpty = beginEnemyTurnAction(runEmpty, CONTENT_REGISTRY);
    expect(afterEmpty.combat!.block).toBe(0);
    expect(afterEmpty.combat!.vfxQueue.some((v) => v.relicId === 'gold_plated_cables')).toBe(false);

    // 2. Plasma front orb -> has no end-of-turn passive (start-of-turn energy only); does not grant end-of-turn energy or emit relic_proc
    let runPlasma = createNewRun('defect', 50121, CONTENT_REGISTRY);
    runPlasma.relics = [{ defId: 'gold_plated_cables', copies: 11, equipped: true }];
    runPlasma = moveToNode(runPlasma, findAdjacentMinionNode(runPlasma), CONTENT_REGISTRY);
    for (const e of runPlasma.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }
    runPlasma.combat!.orbs = [{ type: 'plasma', value: 0 }];
    runPlasma.combat!.energy = 0;
    runPlasma.combat!.vfxQueue = [];
    const afterPlasma = beginEnemyTurnAction(runPlasma, CONTENT_REGISTRY);
    expect(afterPlasma.combat!.energy).toBe(0);
    expect(afterPlasma.combat!.vfxQueue.some((v) => v.relicId === 'gold_plated_cables')).toBe(false);

    // 3. Negative focus reducing Frost block to 0 -> does not emit relic_proc
    let runNegFocus = createNewRun('defect', 50122, CONTENT_REGISTRY);
    runNegFocus.relics = [{ defId: 'gold_plated_cables', copies: 11, equipped: true }];
    runNegFocus = moveToNode(runNegFocus, findAdjacentMinionNode(runNegFocus), CONTENT_REGISTRY);
    for (const e of runNegFocus.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }
    runNegFocus.combat!.orbs = [{ type: 'frost', value: 0 }];
    runNegFocus.combat!.playerStatuses.focus_orb = -5;
    runNegFocus.combat!.block = 0;
    runNegFocus.combat!.vfxQueue = [];
    const afterNegFocus = beginEnemyTurnAction(runNegFocus, CONTENT_REGISTRY);
    expect(afterNegFocus.combat!.block).toBe(0);
    expect(afterNegFocus.combat!.vfxQueue.some((v) => v.relicId === 'gold_plated_cables')).toBe(false);

    // 4. Lightning kills last enemy on base trigger -> extra triggers stop cleanly without firing
    let runKill = createNewRun('defect', 50123, CONTENT_REGISTRY);
    runKill.relics = [{ defId: 'gold_plated_cables', copies: 11, equipped: true }];
    runKill = moveToNode(runKill, findAdjacentMinionNode(runKill), CONTENT_REGISTRY);
    runKill.combat!.enemies = [runKill.combat!.enemies[0]];
    runKill.combat!.enemies[0].hp = 2;
    runKill.combat!.enemies[0].block = 0;
    runKill.combat!.orbs = [{ type: 'lightning', value: 0 }];
    runKill.combat!.vfxQueue = [];
    const afterKill = beginEnemyTurnAction(runKill, CONTENT_REGISTRY);
    expect(afterKill.combat!.enemies[0].hp).toBe(0);
    expect(afterKill.combat!.result).toBe('victory');
    expect(afterKill.combat!.vfxQueue.some((v) => v.relicId === 'gold_plated_cables')).toBe(false);

    // 5. Unequipped state -> front orb triggers only once
    let runUnequipped = createNewRun('defect', 50124, CONTENT_REGISTRY);
    runUnequipped.relics = [{ defId: 'gold_plated_cables', copies: 11, equipped: false }];
    runUnequipped = moveToNode(runUnequipped, findAdjacentMinionNode(runUnequipped), CONTENT_REGISTRY);
    for (const e of runUnequipped.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }
    runUnequipped.combat!.orbs = [{ type: 'dark', value: 6 }];
    runUnequipped.combat!.vfxQueue = [];
    const afterUnequipped = beginEnemyTurnAction(runUnequipped, CONTENT_REGISTRY);
    expect(afterUnequipped.combat!.orbs[0].value).toBe(12); // +6 once only
    expect(afterUnequipped.combat!.vfxQueue.some((v) => v.relicId === 'gold_plated_cables')).toBe(false);

    // 6. Class restriction: gold_plated_cables belongs to defect and is excluded from non-Defect shops
    for (const otherClass of ['ironclad', 'silent', 'watcher', 'necrobinder', 'regent']) {
      let runOther = createNewRun(otherClass, 50130, CONTENT_REGISTRY);
      const shopNode = Object.values(runOther.map.nodes).find((n) => n.type === 'shop')!;
      runOther.playerX = shopNode.x;
      runOther.playerY = shopNode.y;
      runOther = interactWithNodeAction(runOther, shopNode.id, CONTENT_REGISTRY);
      expect(
        runOther.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'gold_plated_cables'),
      ).toBe(false);
    }
  });
});


describe('Duality Relic (`duality`)', () => {
  it('has correct metadata, uncommon/watcher pool, Lv.1->5 scaling [1, 2, 2, 3, 4], and description formatting', () => {
    const def = CONTENT_REGISTRY.relics['duality'];
    expect(def).toBeDefined();
    expect(def.id).toBe('duality');
    expect(def.name).toBe('Duality');
    expect(def.rarity).toBe('uncommon');
    expect(def.classId).toBe('watcher');
    expect(def.pool).toBeUndefined();
    expect(def.nonScalable).toBeUndefined();
    expect(def.consumableOnPickup).toBeUndefined();
    expect(def.hook).toBe('onAttackPlayed');
    expect(def.effectKind).toBe('attack_temp_dexterity');
    expect(def.valuesByLevel).toEqual([1, 2, 2, 3, 4]);
    expect(def.descriptionTemplate).toBe(
      'Whenever you play an Attack, gain {val} temporary Dexterity this turn.',
    );

    expect(formatRelicDescription(def, 1)).toBe(
      'Whenever you play an Attack, gain 1 temporary Dexterity this turn.',
    );
    expect(formatRelicDescription(def, 2)).toBe(
      'Whenever you play an Attack, gain 2 temporary Dexterity this turn.',
    );
    expect(formatRelicDescription(def, 4)).toBe(
      'Whenever you play an Attack, gain 2 temporary Dexterity this turn.',
    );
    expect(formatRelicDescription(def, 7)).toBe(
      'Whenever you play an Attack, gain 3 temporary Dexterity this turn.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Whenever you play an Attack, gain 4 temporary Dexterity this turn.',
    );

    const run = createNewRun('watcher', 50201, CONTENT_REGISTRY);
    const add1 = addRelicToState(run, 'duality', def, CONTENT_REGISTRY);
    expect(add1.merged).toBe(false);
    expect(add1.newLevel).toBe(1);
    expect(add1.autoEquipped).toBe(true);

    const add2 = addRelicToState(run, 'duality', def, CONTENT_REGISTRY);
    expect(add2.merged).toBe(true);
    expect(add2.oldLevel).toBe(1);
    expect(add2.newLevel).toBe(2);
    expect(run.relics.find((r) => r.defId === 'duality')?.copies).toBe(2);

    const restored = deserializeSave(serializeSave(run));
    expect(
      restored?.relics.some((r) => r.defId === 'duality' && r.copies === 2 && r.equipped),
    ).toBe(true);
  });

  it('grants temporary Dexterity on Attack plays, boosts Block this turn, ignores Skills/Powers, and reverts at end of turn', () => {
    let run = createNewRun('watcher', 50202, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.attributes.ward = 0; // Disable Ward block variance
    run.attributes.endurance = 0;
    run.deck = makeDummyCards('duality_deck', 20, 'wa_defend');
    run.relics = [{ defId: 'duality', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    for (const e of run.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }
    run.combat!.energy = 10;
    run.combat!.block = 0;
    run.combat!.playerStatuses.dexterity = 2; // Pre-existing permanent Dexterity
    run.combat!.hand = [
      { uid: 'du_atk1', defId: 'wa_strike', upgrades: 0 },
      { uid: 'du_atk2', defId: 'wa_strike', upgrades: 0 },
      { uid: 'du_skl1', defId: 'wa_defend', upgrades: 0 },
      { uid: 'du_pwr1', defId: 'wa_mental_fortress', upgrades: 0 },
    ];
    run.combat!.vfxQueue = [];

    // Power should NOT trigger Duality
    run = playCardAction(run, 'du_pwr1', undefined, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.dexterity).toBe(2);
    expect(run.combat!.playerStatuses.dexterity_down).toBeUndefined();

    // Attack 1 -> +1 Dexterity (total 3), +1 dexterity_down
    run = playCardAction(run, 'du_atk1', run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.dexterity).toBe(3);
    expect(run.combat!.playerStatuses.dexterity_down).toBe(1);
    expect(
      run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'duality'),
    ).toBe(true);

    // Attack 2 -> +1 Dexterity (total 4), +1 dexterity_down (total 2)
    run = playCardAction(run, 'du_atk2', run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.playerStatuses.dexterity).toBe(4);
    expect(run.combat!.playerStatuses.dexterity_down).toBe(2);

    // Skill (Defend: base 5 + 4 Dex = 9 Block) should NOT trigger Duality
    run = playCardAction(run, 'du_skl1', undefined, CONTENT_REGISTRY);
    expect(run.combat!.block).toBe(9);
    expect(run.combat!.playerStatuses.dexterity).toBe(4);
    expect(run.combat!.playerStatuses.dexterity_down).toBe(2);

    // End of turn reverts temporary Dexterity while preserving permanent +2 Dexterity
    const afterEndTurn = endTurnAction(run, CONTENT_REGISTRY);
    expect(afterEndTurn.combat!.playerStatuses.dexterity).toBe(2);
    expect(afterEndTurn.combat!.playerStatuses.dexterity_down).toBeUndefined();
  });

  it('scales temporary Dexterity from Lv.1 to Lv.5 ([1, 2, 2, 3, 4])', () => {
    const def = CONTENT_REGISTRY.relics['duality'];
    const cases = [
      { copies: 1, level: 1, expected: 1 },
      { copies: 2, level: 2, expected: 2 },
      { copies: 4, level: 3, expected: 2 },
      { copies: 7, level: 4, expected: 3 },
      { copies: 11, level: 5, expected: 4 },
    ];

    for (const c of cases) {
      expect(getRelicLevel(c.copies)).toBe(c.level);
      expect(getRelicValue(def, c.copies)).toBe(c.expected);

      let run = createNewRun('watcher', 50210 + c.level, CONTENT_REGISTRY);
      run.hp = 999;
      run.maxHp = 999;
      run.deck = makeDummyCards(`du_lv${c.level}`, 20, 'wa_defend');
      run.relics = [{ defId: 'duality', copies: c.copies, equipped: true }];
      run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
      for (const e of run.combat!.enemies) {
        e.maxHp = 500;
        e.hp = 500;
        e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
      }
      run.combat!.energy = 5;
      run.combat!.hand = [{ uid: `du_atk_${c.level}`, defId: 'wa_strike', upgrades: 0 }];

      run = playCardAction(run, `du_atk_${c.level}`, run.combat!.enemies[0].uid, CONTENT_REGISTRY);
      expect(run.combat!.playerStatuses.dexterity).toBe(c.expected);
      expect(run.combat!.playerStatuses.dexterity_down).toBe(c.expected);

      run = endTurnAction(run, CONTENT_REGISTRY);
      expect(run.combat!.playerStatuses.dexterity).toBeUndefined();
      expect(run.combat!.playerStatuses.dexterity_down).toBeUndefined();
    }
  });

  it('handles edge cases: Artifact negation, Orange Pellets cleanse, negative Dexterity restore, unequipped, and Watcher-only pool', () => {
    // 1. Artifact negates dexterity_down so gained Dexterity persists past end of turn
    let runArtifact = createNewRun('watcher', 50220, CONTENT_REGISTRY);
    runArtifact.hp = 999;
    runArtifact.maxHp = 999;
    runArtifact.deck = makeDummyCards('du_art', 20, 'wa_defend');
    runArtifact.relics = [{ defId: 'duality', copies: 2, equipped: true }]; // +2 temp Dex
    runArtifact = moveToNode(runArtifact, findAdjacentMinionNode(runArtifact), CONTENT_REGISTRY);
    for (const e of runArtifact.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }
    runArtifact.combat!.energy = 5;
    runArtifact.combat!.playerStatuses.artifact = 1;
    runArtifact.combat!.hand = [
      { uid: 'du_art_1', defId: 'wa_strike', upgrades: 0 },
      { uid: 'du_art_2', defId: 'wa_strike', upgrades: 0 },
    ];
    runArtifact = playCardAction(
      runArtifact,
      'du_art_1',
      runArtifact.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(runArtifact.combat!.playerStatuses.dexterity).toBe(2);
    expect(runArtifact.combat!.playerStatuses.dexterity_down).toBeUndefined();
    expect(runArtifact.combat!.playerStatuses.artifact).toBeUndefined();

    // Second Attack has no Artifact left, so dexterity_down applies for that +2 only
    runArtifact = playCardAction(
      runArtifact,
      'du_art_2',
      runArtifact.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(runArtifact.combat!.playerStatuses.dexterity).toBe(4);
    expect(runArtifact.combat!.playerStatuses.dexterity_down).toBe(2);

    runArtifact = endTurnAction(runArtifact, CONTENT_REGISTRY);
    expect(runArtifact.combat!.playerStatuses.dexterity).toBe(2);
    expect(runArtifact.combat!.playerStatuses.dexterity_down).toBeUndefined();

    // 2. Orange Pellets cleanses dexterity_down while preserving gained Dexterity
    let runPellets = createNewRun('watcher', 50221, CONTENT_REGISTRY);
    runPellets.hp = 999;
    runPellets.maxHp = 999;
    runPellets.deck = makeDummyCards('du_pel', 20, 'wa_defend');
    runPellets.relics = [
      { defId: 'duality', copies: 1, equipped: true },
      { defId: 'orange_pellets', copies: 1, equipped: true },
    ];
    runPellets = moveToNode(runPellets, findAdjacentMinionNode(runPellets), CONTENT_REGISTRY);
    for (const e of runPellets.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }
    runPellets.combat!.energy = 5;
    runPellets.combat!.hand = [
      { uid: 'du_pel_atk', defId: 'wa_strike', upgrades: 0 },
      { uid: 'du_pel_skl', defId: 'wa_defend', upgrades: 0 },
      { uid: 'du_pel_pwr', defId: 'wa_mental_fortress', upgrades: 0 },
    ];
    runPellets = playCardAction(
      runPellets,
      'du_pel_atk',
      runPellets.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(runPellets.combat!.playerStatuses.dexterity).toBe(1);
    expect(runPellets.combat!.playerStatuses.dexterity_down).toBe(1);
    runPellets = playCardAction(runPellets, 'du_pel_skl', undefined, CONTENT_REGISTRY);
    runPellets = playCardAction(runPellets, 'du_pel_pwr', undefined, CONTENT_REGISTRY);
    expect(runPellets.combat!.playerStatuses.dexterity).toBe(1);
    expect(runPellets.combat!.playerStatuses.dexterity_down).toBeUndefined();

    // 3. Negative starting Dexterity (-1) reverts cleanly back to -1 at end of turn
    let runNegDex = createNewRun('watcher', 50222, CONTENT_REGISTRY);
    runNegDex.hp = 999;
    runNegDex.maxHp = 999;
    runNegDex.deck = makeDummyCards('du_neg', 20, 'wa_defend');
    runNegDex.relics = [{ defId: 'duality', copies: 1, equipped: true }];
    runNegDex = moveToNode(runNegDex, findAdjacentMinionNode(runNegDex), CONTENT_REGISTRY);
    for (const e of runNegDex.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Guard' };
    }
    runNegDex.combat!.energy = 5;
    runNegDex.combat!.playerStatuses.dexterity = -1;
    runNegDex.combat!.hand = [{ uid: 'du_neg_atk', defId: 'wa_strike', upgrades: 0 }];
    runNegDex = playCardAction(
      runNegDex,
      'du_neg_atk',
      runNegDex.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(runNegDex.combat!.playerStatuses.dexterity).toBeUndefined(); // -1 + 1 = 0
    expect(runNegDex.combat!.playerStatuses.dexterity_down).toBe(1);
    runNegDex = endTurnAction(runNegDex, CONTENT_REGISTRY);
    expect(runNegDex.combat!.playerStatuses.dexterity).toBe(-1);
    expect(runNegDex.combat!.playerStatuses.dexterity_down).toBeUndefined();

    // 4. Unequipped Duality does not trigger
    let runUnequipped = createNewRun('watcher', 50223, CONTENT_REGISTRY);
    runUnequipped.hp = 999;
    runUnequipped.maxHp = 999;
    runUnequipped.deck = makeDummyCards('du_un', 20, 'wa_defend');
    runUnequipped.relics = [{ defId: 'duality', copies: 11, equipped: false }];
    runUnequipped = moveToNode(runUnequipped, findAdjacentMinionNode(runUnequipped), CONTENT_REGISTRY);
    runUnequipped.combat!.energy = 5;
    runUnequipped.combat!.hand = [{ uid: 'du_un_atk', defId: 'wa_strike', upgrades: 0 }];
    runUnequipped.combat!.vfxQueue = [];
    runUnequipped = playCardAction(
      runUnequipped,
      'du_un_atk',
      runUnequipped.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(runUnequipped.combat!.playerStatuses.dexterity).toBeUndefined();
    expect(runUnequipped.combat!.playerStatuses.dexterity_down).toBeUndefined();
    expect(runUnequipped.combat!.vfxQueue.some((v) => v.relicId === 'duality')).toBe(false);

    // 5. Class restriction: duality belongs to watcher and is excluded from non-Watcher shops
    for (const otherClass of ['ironclad', 'silent', 'defect', 'necrobinder', 'regent']) {
      let runOther = createNewRun(otherClass, 50230, CONTENT_REGISTRY);
      const shopNode = Object.values(runOther.map.nodes).find((n) => n.type === 'shop')!;
      runOther.playerX = shopNode.x;
      runOther.playerY = shopNode.y;
      runOther = interactWithNodeAction(runOther, shopNode.id, CONTENT_REGISTRY);
      expect(
        runOther.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'duality'),
      ).toBe(false);
    }
  });
});

describe('Regalite Relic (`regalite`)', () => {
  it('has correct metadata, uncommon/regent pool, Lv.1->5 scaling [2, 3, 5, 7, 10], and description formatting', () => {
    const def = CONTENT_REGISTRY.relics['regalite'];
    expect(def).toBeDefined();
    expect(def.id).toBe('regalite');
    expect(def.name).toBe('Crownstone');
    expect(def.rarity).toBe('uncommon');
    expect(def.classId).toBe('regent');
    expect(def.pool).toBeUndefined();
    expect(def.nonScalable).toBeUndefined();
    expect(def.consumableOnPickup).toBeUndefined();
    expect(def.hook).toBe('onCombatCardCreated');
    expect(def.effectKind).toBe('combat_colorless_or_forged_block');
    expect(def.valuesByLevel).toEqual([2, 3, 5, 7, 10]);
    expect(def.descriptionTemplate).toBe(
      'Whenever you create/add a Colorless or Forged card during combat, gain {val} Block.',
    );

    expect(formatRelicDescription(def, 1)).toBe(
      'Whenever you create/add a Colorless or Forged card during combat, gain 2 Block.',
    );
    expect(formatRelicDescription(def, 2)).toBe(
      'Whenever you create/add a Colorless or Forged card during combat, gain 3 Block.',
    );
    expect(formatRelicDescription(def, 4)).toBe(
      'Whenever you create/add a Colorless or Forged card during combat, gain 5 Block.',
    );
    expect(formatRelicDescription(def, 7)).toBe(
      'Whenever you create/add a Colorless or Forged card during combat, gain 7 Block.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Whenever you create/add a Colorless or Forged card during combat, gain 10 Block.',
    );

    const run = createNewRun('regent', 50301, CONTENT_REGISTRY);
    const add1 = addRelicToState(run, 'regalite', def, CONTENT_REGISTRY);
    expect(add1.merged).toBe(false);
    expect(add1.newLevel).toBe(1);
    expect(add1.autoEquipped).toBe(true);

    const add2 = addRelicToState(run, 'regalite', def, CONTENT_REGISTRY);
    expect(add2.merged).toBe(true);
    expect(add2.oldLevel).toBe(1);
    expect(add2.newLevel).toBe(2);

    const reloaded = deserializeSave(serializeSave(run));
    expect(reloaded).not.toBeNull();
    const owned = reloaded!.relics.find((r) => r.defId === 'regalite');
    expect(owned).toEqual({ defId: 'regalite', copies: 2, equipped: true });
    expect(getRelicLevel(owned!.copies)).toBe(2);
    expect(getRelicValue(def, owned!.copies)).toBe(3);
  });

  it('grants Block when Forging Sovereign Blade (only on creation) and scales across Lv.1->5', () => {
    const levelCases: Array<{ copies: number; expected: number }> = [
      { copies: 1, expected: 2 },
      { copies: 2, expected: 3 },
      { copies: 4, expected: 5 },
      { copies: 7, expected: 7 },
      { copies: 11, expected: 10 },
    ];

    for (const { copies, expected } of levelCases) {
      let run = createNewRun('regent', 50310 + copies, CONTENT_REGISTRY);
      run.hp = 999;
      run.maxHp = 999;
      run.attributes.endurance = 0;
      run.attributes.ward = 0;
      run.deck = makeDummyCards(`rg_${copies}`, 20, 'rg_defend');
      run.relics = [{ defId: 'regalite', copies, equipped: true }];

      run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
      for (const e of run.combat!.enemies) {
        e.maxHp = 500;
        e.hp = 500;
      }
      run.combat!.block = 0;
      run.combat!.energy = 5;
      run.combat!.hand = [
        { uid: `rg_fh_${copies}`, defId: 'rg_forge_hammer', upgrades: 0 },
        { uid: `rg_cs_${copies}`, defId: 'rg_crown_strike', upgrades: 0 },
      ];
      run.combat!.vfxQueue = [];

      // 1st Forge creates Sovereign Blade -> triggers Regalite
      run = playCardAction(run, `rg_fh_${copies}`, undefined, CONTENT_REGISTRY);
      expect(run.combat!.hand.some((c) => c.defId === 'sovereign_blade')).toBe(true);
      expect(run.combat!.block).toBe(expected);
      expect(run.combat!.vfxQueue.filter((v) => v.relicId === 'regalite').length).toBe(1);

      // 2nd Forge while Sovereign Blade is already in hand/draw/discard -> empowers only, no new card
      run = playCardAction(
        run,
        `rg_cs_${copies}`,
        run.combat!.enemies[0].uid,
        CONTENT_REGISTRY,
      );
      expect(run.combat!.block).toBe(expected);
      expect(run.combat!.vfxQueue.filter((v) => v.relicId === 'regalite').length).toBe(1);
    }
  });

  it('triggers on Colorless/generated cards (Shivs, Storm of Steel, Insight, Miracles, Dual Wield) and respects hand cap', () => {
    // 1. Blade Dance adds 3 Shivs -> 3 * 2 = 6 Block; capped at 10 hand size -> 2 Shivs = 4 Block
    let runShiv = createNewRun('silent', 50320, CONTENT_REGISTRY);
    runShiv.hp = 999;
    runShiv.maxHp = 999;
    runShiv.attributes.endurance = 0;
    runShiv.attributes.ward = 0;
    runShiv.deck = makeDummyCards('rg_shv', 20, 'si_defend');
    runShiv.relics = [{ defId: 'regalite', copies: 1, equipped: true }];
    runShiv = moveToNode(runShiv, findAdjacentMinionNode(runShiv), CONTENT_REGISTRY);
    runShiv.combat!.block = 0;
    runShiv.combat!.energy = 5;
    runShiv.combat!.hand = [{ uid: 'bd_1', defId: 'si_blade_dance', upgrades: 0 }];
    runShiv = playCardAction(runShiv, 'bd_1', undefined, CONTENT_REGISTRY);
    expect(runShiv.combat!.hand.filter((c) => c.defId === 'shiv').length).toBe(3);
    expect(runShiv.combat!.block).toBe(6);

    // Now hand has 3 Shivs + 6 dummies = 9 cards; playing Blade Dance leaves 8 before adding -> max 2 Shivs added
    runShiv.combat!.block = 0;
    runShiv.combat!.hand = [
      { uid: 'bd_2', defId: 'si_blade_dance', upgrades: 0 },
      ...makeDummyCards('bd_fill', 8, 'si_defend'),
    ];
    runShiv = playCardAction(runShiv, 'bd_2', undefined, CONTENT_REGISTRY);
    expect(runShiv.combat!.hand.length).toBe(10);
    expect(runShiv.combat!.block).toBe(4);

    // 2. Storm of Steel adds Shivs equal to discarded hand size
    runShiv.combat!.block = 0;
    runShiv.combat!.hand = [
      { uid: 'sos_1', defId: 'si_storm_of_steel', upgrades: 0 },
      ...makeDummyCards('sos_fill', 4, 'si_defend'),
    ];
    runShiv = playCardAction(runShiv, 'sos_1', undefined, CONTENT_REGISTRY);
    expect(runShiv.combat!.hand.filter((c) => c.defId === 'shiv').length).toBe(4);
    expect(runShiv.combat!.block).toBe(8);

    // 3. Evaluate shuffles Insight into draw pile -> gains 2 Block on top of Evaluate's Block
    let runInsight = createNewRun('watcher', 50321, CONTENT_REGISTRY);
    runInsight.hp = 999;
    runInsight.maxHp = 999;
    runInsight.attributes.endurance = 0;
    runInsight.attributes.ward = 0;
    runInsight.deck = makeDummyCards('rg_ins', 20, 'wa_defend');
    runInsight.relics = [{ defId: 'regalite', copies: 1, equipped: true }];
    runInsight = moveToNode(runInsight, findAdjacentMinionNode(runInsight), CONTENT_REGISTRY);
    runInsight.combat!.block = 0;
    runInsight.combat!.energy = 5;
    runInsight.combat!.hand = [{ uid: 'eval_1', defId: 'wa_evaluate', upgrades: 0 }];
    runInsight = playCardAction(runInsight, 'eval_1', undefined, CONTENT_REGISTRY);
    expect(runInsight.combat!.drawPile.some((c) => c.defId === 'insight_card')).toBe(true);
    expect(runInsight.combat!.block).toBe(8); // 6 from Evaluate + 2 from Regalite

    // 4. Pure Water / Holy Water adding Miracles at combat start triggers Regalite
    let runMiracle = createNewRun('watcher', 50322, CONTENT_REGISTRY);
    runMiracle.hp = 999;
    runMiracle.maxHp = 999;
    runMiracle.attributes.endurance = 0;
    runMiracle.attributes.ward = 0;
    runMiracle.deck = makeDummyCards('rg_mir', 20, 'wa_defend');
    runMiracle.relics = [
      { defId: 'holy_water', copies: 1, equipped: true },
      { defId: 'regalite', copies: 1, equipped: true },
    ];
    runMiracle = moveToNode(runMiracle, findAdjacentMinionNode(runMiracle), CONTENT_REGISTRY);
    expect(runMiracle.combat!.hand.filter((c) => c.defId === 'miracle').length).toBe(3);
    expect(runMiracle.combat!.block).toBe(6); // 3 Miracles * 2 Block

    // 5. Dual Wield copying Sovereign Blade triggers Regalite
    let runDw = createNewRun('ironclad', 50323, CONTENT_REGISTRY);
    runDw.hp = 999;
    runDw.maxHp = 999;
    runDw.attributes.endurance = 0;
    runDw.attributes.ward = 0;
    runDw.deck = makeDummyCards('rg_dw', 20, 'ic_defend');
    runDw.relics = [{ defId: 'regalite', copies: 1, equipped: true }];
    runDw = moveToNode(runDw, findAdjacentMinionNode(runDw), CONTENT_REGISTRY);
    runDw.combat!.block = 0;
    runDw.combat!.energy = 5;
    runDw.combat!.hand = [
      { uid: 'dw_card', defId: 'ic_dual_wield', upgrades: 0 },
      { uid: 'dw_blade', defId: 'sovereign_blade', upgrades: 0 },
    ];
    runDw = playCardAction(runDw, 'dw_card', undefined, CONTENT_REGISTRY);
    expect(runDw.combat!.hand.filter((c) => c.defId === 'sovereign_blade').length).toBe(2);
    expect(runDw.combat!.block).toBe(2);
  });

  it('uses gainPlayerBlock("other"), ignores Status/class card creation, ignores unequipped state, and restricts to regent', () => {
    // 1. Dexterity/Frail/Unmovable do not alter or get consumed by Regalite's 'other' Block
    let runEdge = createNewRun('regent', 50330, CONTENT_REGISTRY);
    runEdge.hp = 999;
    runEdge.maxHp = 999;
    runEdge.attributes.endurance = 0;
    runEdge.attributes.ward = 0;
    runEdge.deck = makeDummyCards('rg_edg', 20, 'rg_defend');
    runEdge.relics = [{ defId: 'regalite', copies: 1, equipped: true }];
    runEdge = moveToNode(runEdge, findAdjacentMinionNode(runEdge), CONTENT_REGISTRY);
    runEdge.combat!.block = 0;
    runEdge.combat!.energy = 5;
    runEdge.combat!.playerStatuses.dexterity = 4;
    runEdge.combat!.playerStatuses.frail = 2;
    runEdge.combat!.playerStatuses.unmovable = 1;
    runEdge.combat!.firstCardBlockUsedThisTurn = false;
    runEdge.combat!.hand = [
      { uid: 'edg_fh', defId: 'rg_forge_hammer', upgrades: 0 },
      { uid: 'edg_pt', defId: 'ic_power_through', upgrades: 0 },
      { uid: 'edg_ang', defId: 'ic_anger', upgrades: 0 },
    ];
    runEdge.combat!.vfxQueue = [];

    runEdge = playCardAction(runEdge, 'edg_fh', undefined, CONTENT_REGISTRY);
    expect(runEdge.combat!.block).toBe(2); // Exact 2 Block, unaffected by Dexterity/Frail/Unmovable
    expect(runEdge.combat!.firstCardBlockUsedThisTurn).toBe(false);

    // 2. Non-colorless/Status cards (Wound via Power Through, Anger via Anger) do NOT trigger Regalite
    runEdge.combat!.block = 0;
    runEdge.combat!.vfxQueue = [];
    runEdge = playCardAction(runEdge, 'edg_pt', undefined, CONTENT_REGISTRY);
    // Power Through gives 15 card Block (with +4 Dex -> 19, * 0.75 Frail -> 14, * 2 Unmovable -> 28), NO Regalite proc
    expect(runEdge.combat!.hand.filter((c) => c.defId === 'wound').length).toBe(2);
    expect(runEdge.combat!.vfxQueue.some((v) => v.relicId === 'regalite')).toBe(false);

    runEdge.combat!.block = 0;
    runEdge = playCardAction(
      runEdge,
      'edg_ang',
      runEdge.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(runEdge.combat!.discardPile.some((c) => c.defId === 'ic_anger')).toBe(true);
    expect(runEdge.combat!.block).toBe(0);
    expect(runEdge.combat!.vfxQueue.some((v) => v.relicId === 'regalite')).toBe(false);

    // 3. Unequipped Regalite does not trigger
    let runUnequipped = createNewRun('regent', 50331, CONTENT_REGISTRY);
    runUnequipped.hp = 999;
    runUnequipped.maxHp = 999;
    runUnequipped.attributes.endurance = 0;
    runUnequipped.attributes.ward = 0;
    runUnequipped.deck = makeDummyCards('rg_un', 20, 'rg_defend');
    runUnequipped.relics = [{ defId: 'regalite', copies: 11, equipped: false }];
    runUnequipped = moveToNode(runUnequipped, findAdjacentMinionNode(runUnequipped), CONTENT_REGISTRY);
    runUnequipped.combat!.block = 0;
    runUnequipped.combat!.energy = 5;
    runUnequipped.combat!.hand = [{ uid: 'un_fh', defId: 'rg_forge_hammer', upgrades: 0 }];
    runUnequipped.combat!.vfxQueue = [];
    runUnequipped = playCardAction(runUnequipped, 'un_fh', undefined, CONTENT_REGISTRY);
    expect(runUnequipped.combat!.block).toBe(0);
    expect(runUnequipped.combat!.vfxQueue.some((v) => v.relicId === 'regalite')).toBe(false);

    // 4. Class restriction: regalite belongs to regent and is excluded from non-Regent shops
    for (const otherClass of ['ironclad', 'silent', 'defect', 'watcher', 'necrobinder']) {
      let runOther = createNewRun(otherClass, 50340, CONTENT_REGISTRY);
      const shopNode = Object.values(runOther.map.nodes).find((n) => n.type === 'shop')!;
      runOther.playerX = shopNode.x;
      runOther.playerY = shopNode.y;
      runOther = interactWithNodeAction(runOther, shopNode.id, CONTENT_REGISTRY);
      expect(
        runOther.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'regalite'),
      ).toBe(false);
    }
  });
});

describe('Tough Bandages Relic (`tough_bandages`)', () => {
  it('has correct metadata, Silent rare pool, scaling [3, 5, 7, 10, 14], and description formatting', () => {
    const def = CONTENT_REGISTRY.relics['tough_bandages'];
    expect(def).toBeDefined();
    expect(def.id).toBe('tough_bandages');
    expect(def.name).toBe('Linen Wrappings');
    expect(def.rarity).toBe('rare');
    expect(def.classId).toBe('silent');
    expect(def.hook).toBe('onCardDiscarded');
    expect(def.effectKind).toBe('discard_gain_block');
    expect(def.valuesByLevel).toEqual([3, 5, 7, 10, 14]);
    expect(def.descriptionTemplate).toBe(
      'Whenever you discard a card during your turn, gain {val} Block.',
    );

    expect(formatRelicDescription(def, 1)).toBe(
      'Whenever you discard a card during your turn, gain 3 Block.',
    );
    expect(formatRelicDescription(def, 2)).toBe(
      'Whenever you discard a card during your turn, gain 5 Block.',
    );
    expect(formatRelicDescription(def, 4)).toBe(
      'Whenever you discard a card during your turn, gain 7 Block.',
    );
    expect(formatRelicDescription(def, 7)).toBe(
      'Whenever you discard a card during your turn, gain 10 Block.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Whenever you discard a card during your turn, gain 14 Block.',
    );
  });

  it('scales Lv.1->Lv.5 ([3, 5, 7, 10, 14]) across chosen, auto, random, and full-hand discard effects', () => {
    const expectedByCopies: Array<[number, number, number]> = [
      [1, 1, 3],
      [2, 2, 5],
      [4, 3, 7],
      [7, 4, 10],
      [11, 5, 14],
    ];
    const def = CONTENT_REGISTRY.relics['tough_bandages'];

    for (const [copies, expectedLevel, expectedBlock] of expectedByCopies) {
      expect(getRelicLevel(copies)).toBe(expectedLevel);
      expect(getRelicValue(def, copies)).toBe(expectedBlock);

      // 1. Chosen discard via Prepared + resolveCombatChoiceAction
      let run = createNewRun('silent', 50400 + copies, CONTENT_REGISTRY);
      run.hp = 999;
      run.maxHp = 999;
      run.attributes.endurance = 0;
      run.attributes.ward = 0;
      run.deck = makeDummyCards(`tb_dk_${copies}`, 20, 'si_defend');
      run.relics = [{ defId: 'tough_bandages', copies, equipped: true }];
      run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
      run.combat!.block = 0;
      run.combat!.energy = 5;
      run.combat!.drawPile = [{ uid: 'prep_draw', defId: 'si_strike', upgrades: 0 }];
      run.combat!.hand = [
        { uid: 'prep_1', defId: 'si_prepared', upgrades: 0 },
        { uid: 'kept_1', defId: 'si_defend', upgrades: 0 },
      ];
      run.combat!.vfxQueue = [];

      run = playCardAction(run, 'prep_1', undefined, CONTENT_REGISTRY);
      expect(run.combat!.pendingChoice?.kind).toBe('discard_from_hand');
      run = resolveCombatChoiceAction(run, ['kept_1'], CONTENT_REGISTRY);
      expect(run.combat!.block).toBe(expectedBlock);
      expect(run.combat!.vfxQueue.some((v) => v.relicId === 'tough_bandages')).toBe(true);
    }

    // 2. Multi-card discard via Calculated Gamble (3 cards discarded -> 3 * 3 = 9 Block)
    let runGamble = createNewRun('silent', 50420, CONTENT_REGISTRY);
    runGamble.hp = 999;
    runGamble.maxHp = 999;
    runGamble.attributes.endurance = 0;
    runGamble.attributes.ward = 0;
    runGamble.deck = makeDummyCards('tb_gm', 20, 'si_defend');
    runGamble.relics = [{ defId: 'tough_bandages', copies: 1, equipped: true }];
    runGamble = moveToNode(runGamble, findAdjacentMinionNode(runGamble), CONTENT_REGISTRY);
    runGamble.combat!.block = 0;
    runGamble.combat!.energy = 5;
    runGamble.combat!.drawPile = makeDummyCards('tb_gm_d', 6, 'si_strike');
    runGamble.combat!.hand = [
      { uid: 'cg_1', defId: 'si_calculated_gamble', upgrades: 0 },
      { uid: 'cg_a', defId: 'si_strike', upgrades: 0 },
      { uid: 'cg_b', defId: 'si_defend', upgrades: 0 },
      { uid: 'cg_c', defId: 'si_slice', upgrades: 0 },
    ];
    runGamble = playCardAction(runGamble, 'cg_1', undefined, CONTENT_REGISTRY);
    expect(runGamble.combat!.block).toBe(9);

    // 3. Storm of Steel discarding 2 remaining cards -> 2 * 3 = 6 Block
    let runStorm = createNewRun('silent', 50421, CONTENT_REGISTRY);
    runStorm.hp = 999;
    runStorm.maxHp = 999;
    runStorm.attributes.endurance = 0;
    runStorm.attributes.ward = 0;
    runStorm.deck = makeDummyCards('tb_st', 20, 'si_defend');
    runStorm.relics = [{ defId: 'tough_bandages', copies: 1, equipped: true }];
    runStorm = moveToNode(runStorm, findAdjacentMinionNode(runStorm), CONTENT_REGISTRY);
    runStorm.combat!.block = 0;
    runStorm.combat!.energy = 5;
    runStorm.combat!.hand = [
      { uid: 'sos_1', defId: 'si_storm_of_steel', upgrades: 0 },
      { uid: 'sos_a', defId: 'si_strike', upgrades: 0 },
      { uid: 'sos_b', defId: 'si_defend', upgrades: 0 },
    ];
    runStorm = playCardAction(runStorm, 'sos_1', undefined, CONTENT_REGISTRY);
    expect(runStorm.combat!.block).toBe(6);

    // 4. All-Out Attack random discard -> +3 Block
    let runAoa = createNewRun('silent', 50422, CONTENT_REGISTRY);
    runAoa.hp = 999;
    runAoa.maxHp = 999;
    runAoa.attributes.endurance = 0;
    runAoa.attributes.ward = 0;
    runAoa.deck = makeDummyCards('tb_aoa', 20, 'si_defend');
    runAoa.relics = [{ defId: 'tough_bandages', copies: 1, equipped: true }];
    runAoa = moveToNode(runAoa, findAdjacentMinionNode(runAoa), CONTENT_REGISTRY);
    runAoa.combat!.block = 0;
    runAoa.combat!.energy = 5;
    runAoa.combat!.enemies[0].hp = 100;
    runAoa.combat!.hand = [
      { uid: 'aoa_1', defId: 'si_all_out_attack', upgrades: 0 },
      { uid: 'aoa_a', defId: 'si_strike', upgrades: 0 },
    ];
    runAoa = playCardAction(runAoa, 'aoa_1', undefined, CONTENT_REGISTRY);
    expect(runAoa.combat!.block).toBe(3);

    // 5. Survivor auto-discard when hand has 1 remaining card -> 8 card Block + 3 Tough Bandages
    let runSurv = createNewRun('silent', 50423, CONTENT_REGISTRY);
    runSurv.hp = 999;
    runSurv.maxHp = 999;
    runSurv.attributes.endurance = 0;
    runSurv.attributes.ward = 0;
    runSurv.deck = makeDummyCards('tb_sv', 20, 'si_defend');
    runSurv.relics = [{ defId: 'tough_bandages', copies: 1, equipped: true }];
    runSurv = moveToNode(runSurv, findAdjacentMinionNode(runSurv), CONTENT_REGISTRY);
    runSurv.combat!.block = 0;
    runSurv.combat!.energy = 5;
    runSurv.combat!.hand = [
      { uid: 'surv_1', defId: 'si_survivor', upgrades: 0 },
      { uid: 'surv_a', defId: 'si_strike', upgrades: 0 },
    ];
    runSurv = playCardAction(runSurv, 'surv_1', undefined, CONTENT_REGISTRY);
    expect(runSurv.combat!.pendingChoice).toBeNull();
    expect(runSurv.combat!.block).toBe(11);
  });

  it('uses gainPlayerBlock("other"), ignores normal play/Strange Spoon/end-of-turn cleanup, ignores unequipped state, and restricts to silent', () => {
    // 1. Dexterity/Frail/Unmovable do not alter or consume Tough Bandages 'other' Block
    let runEdge = createNewRun('silent', 50430, CONTENT_REGISTRY);
    runEdge.hp = 999;
    runEdge.maxHp = 999;
    runEdge.attributes.endurance = 0;
    runEdge.attributes.ward = 0;
    runEdge.deck = makeDummyCards('tb_edg', 20, 'si_defend');
    runEdge.relics = [
      { defId: 'tough_bandages', copies: 1, equipped: true },
      { defId: 'strange_spoon', copies: 11, equipped: true }, // 90% chance; tested separately below
    ];
    runEdge = moveToNode(runEdge, findAdjacentMinionNode(runEdge), CONTENT_REGISTRY);
    runEdge.combat!.block = 0;
    runEdge.combat!.energy = 5;
    runEdge.combat!.enemies[0].hp = 200;
    runEdge.combat!.playerStatuses.dexterity = 4;
    runEdge.combat!.playerStatuses.frail = 2;
    runEdge.combat!.playerStatuses.unmovable = 1;
    runEdge.combat!.firstCardBlockUsedThisTurn = false;
    runEdge.combat!.drawPile = [{ uid: 'edg_draw', defId: 'si_slice', upgrades: 0 }];
    runEdge.combat!.hand = [
      { uid: 'edg_prep', defId: 'si_prepared', upgrades: 0 },
      { uid: 'edg_disc', defId: 'si_strike', upgrades: 0 },
      { uid: 'edg_play', defId: 'si_strike', upgrades: 0 },
      { uid: 'edg_ang', defId: 'ic_anger', upgrades: 0 },
    ];
    runEdge.combat!.vfxQueue = [];

    runEdge = playCardAction(runEdge, 'edg_prep', undefined, CONTENT_REGISTRY);
    runEdge = resolveCombatChoiceAction(runEdge, ['edg_disc'], CONTENT_REGISTRY);
    expect(runEdge.combat!.block).toBe(3); // Exact 3 Block, unaffected by Dexterity/Frail/Unmovable
    expect(runEdge.combat!.firstCardBlockUsedThisTurn).toBe(false);

    // 2. Normal card play (Strike) & add_card_to_discard (Anger) do NOT trigger Tough Bandages
    runEdge.combat!.block = 0;
    runEdge.combat!.vfxQueue = [];
    runEdge = playCardAction(runEdge, 'edg_play', runEdge.combat!.enemies[0].uid, CONTENT_REGISTRY);
    runEdge = playCardAction(runEdge, 'edg_ang', runEdge.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runEdge.combat!.block).toBe(0);
    expect(runEdge.combat!.vfxQueue.some((v) => v.relicId === 'tough_bandages')).toBe(false);

    // 3. Strange Spoon moving an Exhaust card into discardPile does NOT trigger Tough Bandages
    let spoonTriggered = false;
    for (let s = 0; s < 10; s++) {
      let runSpoon = createNewRun('silent', 50440 + s, CONTENT_REGISTRY);
      runSpoon.hp = 999;
      runSpoon.maxHp = 999;
      runSpoon.attributes.endurance = 0;
      runSpoon.attributes.ward = 0;
      runSpoon.deck = makeDummyCards(`tb_sp_${s}`, 20, 'si_defend');
      runSpoon.relics = [
        { defId: 'tough_bandages', copies: 1, equipped: true },
        { defId: 'strange_spoon', copies: 11, equipped: true },
      ];
      runSpoon = moveToNode(runSpoon, findAdjacentMinionNode(runSpoon), CONTENT_REGISTRY);
      runSpoon.combat!.block = 0;
      runSpoon.combat!.energy = 5;
      runSpoon.combat!.enemies[0].hp = 200;
      runSpoon.combat!.hand = [{ uid: 'sp_bs', defId: 'si_backstab', upgrades: 0 }];
      runSpoon.combat!.vfxQueue = [];
      runSpoon = playCardAction(runSpoon, 'sp_bs', runSpoon.combat!.enemies[0].uid, CONTENT_REGISTRY);
      if (runSpoon.combat!.discardPile.some((c) => c.uid === 'sp_bs')) {
        spoonTriggered = true;
        expect(runSpoon.combat!.block).toBe(0);
        expect(runSpoon.combat!.vfxQueue.some((v) => v.relicId === 'tough_bandages')).toBe(false);
        break;
      }
    }
    expect(spoonTriggered).toBe(true);

    // 4. End-of-turn hand cleanup does NOT trigger Tough Bandages (block resets next turn and vfxQueue has no tough_bandages proc)
    let runEnd = createNewRun('silent', 50460, CONTENT_REGISTRY);
    runEnd.hp = 999;
    runEnd.maxHp = 999;
    runEnd.attributes.endurance = 0;
    runEnd.attributes.ward = 0;
    runEnd.deck = makeDummyCards('tb_end', 20, 'si_defend');
    runEnd.relics = [{ defId: 'tough_bandages', copies: 1, equipped: true }];
    runEnd = moveToNode(runEnd, findAdjacentMinionNode(runEnd), CONTENT_REGISTRY);
    runEnd.combat!.block = 0;
    runEnd.combat!.enemies[0].hp = 200;
    runEnd.combat!.enemies[0].currentIntent = { type: 'buff', status: 'strength', statusAmount: 1, label: 'Buff' };
    runEnd.combat!.hand = makeDummyCards('tb_end_h', 4, 'si_strike');
    runEnd.combat!.vfxQueue = [];
    runEnd = beginEnemyTurnAction(runEnd, CONTENT_REGISTRY);
    expect(runEnd.combat!.discardPile.length).toBe(4);
    expect(runEnd.combat!.block).toBe(0);
    expect(runEnd.combat!.vfxQueue.some((v) => v.relicId === 'tough_bandages')).toBe(false);

    // 5. Unequipped Tough Bandages does not trigger
    let runUnequip = createNewRun('silent', 50470, CONTENT_REGISTRY);
    runUnequip.hp = 999;
    runUnequip.maxHp = 999;
    runUnequip.attributes.endurance = 0;
    runUnequip.attributes.ward = 0;
    runUnequip.deck = makeDummyCards('tb_un', 20, 'si_defend');
    runUnequip.relics = [{ defId: 'tough_bandages', copies: 11, equipped: false }];
    runUnequip = moveToNode(runUnequip, findAdjacentMinionNode(runUnequip), CONTENT_REGISTRY);
    runUnequip.combat!.block = 0;
    runUnequip.combat!.energy = 5;
    runUnequip.combat!.hand = [
      { uid: 'un_cg', defId: 'si_calculated_gamble', upgrades: 0 },
      { uid: 'un_a', defId: 'si_strike', upgrades: 0 },
    ];
    runUnequip.combat!.vfxQueue = [];
    runUnequip = playCardAction(runUnequip, 'un_cg', undefined, CONTENT_REGISTRY);
    expect(runUnequip.combat!.block).toBe(0);
    expect(runUnequip.combat!.vfxQueue.some((v) => v.relicId === 'tough_bandages')).toBe(false);

    // 6. Duplicate pickup merges cleanly
    const def = CONTENT_REGISTRY.relics['tough_bandages'];
    const runMerge = createNewRun('silent', 50471, CONTENT_REGISTRY);
    runMerge.relics = [{ defId: 'tough_bandages', copies: 1, equipped: true }];
    const mergeRes = addRelicToState(runMerge, 'tough_bandages', def, CONTENT_REGISTRY);
    expect(mergeRes.merged).toBe(true);
    expect(mergeRes.oldLevel).toBe(1);
    expect(mergeRes.newLevel).toBe(2);

    // 7. Class restriction: tough_bandages belongs to silent and is excluded from non-Silent shops
    for (const otherClass of ['ironclad', 'defect', 'watcher', 'necrobinder', 'regent']) {
      let runOther = createNewRun(otherClass, 50480, CONTENT_REGISTRY);
      const shopNode = Object.values(runOther.map.nodes).find((n) => n.type === 'shop')!;
      runOther.playerX = shopNode.x;
      runOther.playerY = shopNode.y;
      runOther = interactWithNodeAction(runOther, shopNode.id, CONTENT_REGISTRY);
      expect(
        runOther.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'tough_bandages'),
      ).toBe(false);
    }
  });
});

describe('Gambling Chip Relic (`gambling_chip`)', () => {
  it('has correct metadata and nonScalable duplicate auto-salvage (+75 Souls)', () => {
    const def = CONTENT_REGISTRY.relics['gambling_chip'];
    expect(def).toBeDefined();
    expect(def.id).toBe('gambling_chip');
    expect(def.name).toBe('Ivory Wager');
    expect(def.rarity).toBe('rare');
    expect(def.nonScalable).toBe(true);
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('turn1_discard_draw');

    const run = createNewRun('ironclad', 51001, CONTENT_REGISTRY);
    run.relics = [];
    const first = addRelicToState(run, 'gambling_chip', def, CONTENT_REGISTRY);
    expect(first.merged).toBe(false);
    expect(first.autoEquipped).toBe(true);
    expect(run.relics).toEqual([{ defId: 'gambling_chip', copies: 1, equipped: true }]);

    const soulsBefore = run.souls;
    const dup = addRelicToState(run, 'gambling_chip', def, CONTENT_REGISTRY);
    expect(dup.merged).toBe(false);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBefore + 75);
    expect(run.relics.find((r) => r.defId === 'gambling_chip')?.copies).toBe(1);
  });

  it('opens pendingChoice on Turn 1, discards selected cards (triggering Tough Bandages), and draws that many', () => {
    let run = createNewRun('silent', 51010, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.attributes.endurance = 0;
    run.attributes.ward = 0;
    run.attributes.insight = 0;
    run.deck = makeDummyCards('gc_deck', 12, 'si_defend');
    run.relics = [
      { defId: 'gambling_chip', copies: 1, equipped: true },
      { defId: 'tough_bandages', copies: 1, equipped: true },
    ];

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combat = run.combat!;
    expect(combat.turn).toBe(1);
    expect(combat.hand.length).toBe(5);
    expect(combat.drawPile.length).toBe(7);
    expect(combat.discardPile.length).toBe(0);
    expect(combat.pendingChoice).toBeTruthy();
    expect(combat.pendingChoice!.kind).toBe('discard_from_hand');
    expect(combat.pendingChoice!.minSelect).toBe(0);
    expect(combat.pendingChoice!.maxSelect).toBe(5);
    expect(combat.pendingChoice!.allowZero).toBe(true);
    expect(combat.pendingChoice!.drawDiscardedCount).toBe(true);
    expect(combat.pendingChoice!.candidates.map((c) => c.uid)).toEqual(combat.hand.map((c) => c.uid));
    expect(combat.vfxQueue.some((v) => v.relicId === 'gambling_chip')).toBe(true);

    // Choose 3 cards to discard and draw 3 replacements
    const toDiscard = combat.hand.slice(0, 3).map((c) => c.uid);
    const keptUids = combat.hand.slice(3).map((c) => c.uid);
    const expectedDrawnUids = combat.drawPile.slice(-3).reverse().map((c) => c.uid);
    run = resolveCombatChoiceAction(run, toDiscard, CONTENT_REGISTRY);

    const after = run.combat!;
    expect(after.pendingChoice).toBeNull();
    expect(after.hand.length).toBe(5);
    expect(after.discardPile.map((c) => c.uid)).toEqual(toDiscard);
    expect(after.discardedThisTurn).toBe(3);
    expect(after.drawPile.length).toBe(4);
    expect(after.hand.slice(0, 2).map((c) => c.uid)).toEqual(keptUids);
    expect(after.hand.slice(2).map((c) => c.uid)).toEqual(expectedDrawnUids);
    // Tough Bandages Lv.1 (+3 Block per discarded card) triggered 3 times = 9 Block
    expect(after.block).toBe(9);
  });

  it('cleanly resolves choosing 0 cards with no discard, no draw, and no Tough Bandages trigger', () => {
    let run = createNewRun('silent', 51020, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.attributes.endurance = 0;
    run.attributes.ward = 0;
    run.attributes.insight = 0;
    run.deck = makeDummyCards('gc_zero', 10, 'si_defend');
    run.relics = [
      { defId: 'gambling_chip', copies: 1, equipped: true },
      { defId: 'tough_bandages', copies: 1, equipped: true },
    ];

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const handBefore = run.combat!.hand.map((c) => c.uid);
    const drawBefore = run.combat!.drawPile.map((c) => c.uid);
    expect(run.combat!.pendingChoice).toBeTruthy();

    run = resolveCombatChoiceAction(run, [], CONTENT_REGISTRY);
    const after = run.combat!;
    expect(after.pendingChoice).toBeNull();
    expect(after.hand.map((c) => c.uid)).toEqual(handBefore);
    expect(after.drawPile.map((c) => c.uid)).toEqual(drawBefore);
    expect(after.discardPile.length).toBe(0);
    expect(after.discardedThisTurn).toBe(0);
    expect(after.block).toBe(0);
  });

  it('handles Turn 2+ non-trigger, Turn 1 extra-draw ordering, reshuffle on full discard, and empty hand edge cases', () => {
    // 1. Does NOT trigger on Turn 2+, and runs AFTER Bag of Preparation even if listed first
    let run = createNewRun('ironclad', 51030, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.attributes.endurance = 0;
    run.attributes.ward = 0;
    run.attributes.insight = 0;
    run.deck = makeDummyCards('gc_ord', 15, 'ic_defend');
    run.relics = [
      { defId: 'gambling_chip', copies: 1, equipped: true },
      { defId: 'bag_of_preparation', copies: 1, equipped: true },
    ];

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.combat!.hand.length).toBe(7); // 5 base + 2 Bag of Preparation
    expect(run.combat!.pendingChoice!.candidates.length).toBe(7);
    expect(run.combat!.pendingChoice!.maxSelect).toBe(7);

    run = resolveCombatChoiceAction(run, [], CONTENT_REGISTRY);
    expect(run.combat!.pendingChoice).toBeNull();

    // Advance to Turn 2
    run.combat!.enemies[0].hp = 200;
    run.combat!.enemies[0].currentIntent = { type: 'buff', status: 'strength', statusAmount: 1, label: 'Buff' };
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.pendingChoice).toBeNull();

    // 2. Discarding entire hand when drawPile < hand.length reshuffles discarded cards cleanly
    let runReshuffle = createNewRun('ironclad', 51040, CONTENT_REGISTRY);
    runReshuffle.hp = 999;
    runReshuffle.maxHp = 999;
    runReshuffle.attributes.endurance = 0;
    runReshuffle.attributes.ward = 0;
    runReshuffle.attributes.insight = 0;
    runReshuffle.deck = makeDummyCards('gc_shuf', 7, 'ic_strike');
    runReshuffle.relics = [{ defId: 'gambling_chip', copies: 1, equipped: true }];
    runReshuffle = moveToNode(runReshuffle, findAdjacentMinionNode(runReshuffle), CONTENT_REGISTRY);
    expect(runReshuffle.combat!.hand.length).toBe(5);
    expect(runReshuffle.combat!.drawPile.length).toBe(2);

    const allFive = runReshuffle.combat!.hand.map((c) => c.uid);
    runReshuffle = resolveCombatChoiceAction(runReshuffle, allFive, CONTENT_REGISTRY);
    expect(runReshuffle.combat!.pendingChoice).toBeNull();
    expect(runReshuffle.combat!.hand.length).toBe(5);
    expect(runReshuffle.combat!.discardPile.length).toBe(0);
    expect(runReshuffle.combat!.drawPile.length).toBe(2);

    // 3. Empty opening hand (empty deck) does NOT open pendingChoice
    let runEmpty = createNewRun('ironclad', 51050, CONTENT_REGISTRY);
    runEmpty.deck = [];
    runEmpty.relics = [{ defId: 'gambling_chip', copies: 1, equipped: true }];
    runEmpty = moveToNode(runEmpty, findAdjacentMinionNode(runEmpty), CONTENT_REGISTRY);
    expect(runEmpty.combat!.hand.length).toBe(0);
    expect(runEmpty.combat!.pendingChoice).toBeNull();
  });

  it('does not trigger when Gambling Chip is unequipped', () => {
    let run = createNewRun('ironclad', 51060, CONTENT_REGISTRY);
    run.deck = makeDummyCards('gc_un', 10, 'ic_strike');
    run.relics = [{ defId: 'gambling_chip', copies: 1, equipped: false }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(1);
    expect(run.combat!.pendingChoice).toBeNull();
    expect(run.combat!.vfxQueue.some((v) => v.relicId === 'gambling_chip')).toBe(false);
  });
});


describe('Beating Remnant Relic (`beating_remnant`)', () => {
  function setupRemnantCombat(
    seed = 52000,
    copies = 1,
    equipped = true,
    extraRelics: Array<{ defId: string; copies?: number; equipped?: boolean }> = [],
  ): GameState {
    let run = createNewRun('ironclad', seed, CONTENT_REGISTRY);
    run.hp = 100;
    run.maxHp = 100;
    run.attributes.endurance = 0;
    run.attributes.ward = 0;
    run.attributes.insight = 0;
    run.deck = makeDummyCards('br_deck', 10, 'ic_strike');
    run.relics = [
      { defId: 'beating_remnant', copies, equipped },
      ...extraRelics.map((r) => ({
        defId: r.defId,
        copies: r.copies ?? 1,
        equipped: r.equipped ?? true,
      })),
    ];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combat = run.combat!;
    combat.enemies = [combat.enemies[0]];
    combat.enemies[0].hp = 200;
    combat.enemies[0].maxHp = 200;
    combat.enemies[0].block = 0;
    combat.enemies[0].statuses = {};
    combat.enemies[0].currentIntent = { type: 'defend', block: 0, label: 'Wait' };
    combat.block = 0;
    combat.ostyHp = 0;
    combat.playerStatuses = {};
    combat.stance = 'none';
    combat.energy = 10;
    combat.hand = [];
    combat.vfxQueue = [];
    return run;
  }

  it('has correct metadata, rarity, scaling [20, 17, 14, 11, 8], description, and duplicate merging', () => {
    const def = CONTENT_REGISTRY.relics['beating_remnant'];
    expect(def).toBeDefined();
    expect(def.id).toBe('beating_remnant');
    expect(def.name).toBe('Throbbing Shard');
    expect(def.rarity).toBe('rare');
    expect(def.nonScalable).toBeFalsy();
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('cap_turn_hp_loss');
    expect(def.valuesByLevel).toEqual([20, 17, 14, 11, 8]);

    expect(formatRelicDescription(def, 1)).toBe(
      'You cannot lose more than 20 HP in a single turn.',
    );
    expect(formatRelicDescription(def, 2)).toBe(
      'You cannot lose more than 17 HP in a single turn.',
    );
    expect(formatRelicDescription(def, 4)).toBe(
      'You cannot lose more than 14 HP in a single turn.',
    );
    expect(formatRelicDescription(def, 7)).toBe(
      'You cannot lose more than 11 HP in a single turn.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'You cannot lose more than 8 HP in a single turn.',
    );

    const run = createNewRun('ironclad', 52001, CONTENT_REGISTRY);
    run.relics = [{ defId: 'beating_remnant', copies: 1, equipped: true }];
    for (let i = 0; i < 3; i++) {
      const res = addRelicToState(run, 'beating_remnant', def, CONTENT_REGISTRY);
      expect(res.merged).toBe(true);
    }
    expect(run.relics[0].copies).toBe(4);
    expect(getRelicLevel(run.relics[0].copies)).toBe(3);
    expect(getRelicValue(def, run.relics[0].copies)).toBe(14);
  });

  it('caps total HP loss per turn across Lv.1..Lv.5, emits relic_proc VFX only when capping, and resets on new player turn', () => {
    const thresholds = [1, 2, 4, 7, 11];
    const expectedCaps = [20, 17, 14, 11, 8];

    for (let i = 0; i < thresholds.length; i++) {
      let run = setupRemnantCombat(52010 + i, thresholds[i], true);
      expect(run.combat!.hpLostThisTurn).toBe(0);
      run.combat!.enemies[0].currentIntent = { type: 'attack', damage: 30, label: 'Heavy 30' };
      run = endTurnAction(run, CONTENT_REGISTRY);
      expect(run.hp).toBe(100 - expectedCaps[i]);
      expect(
        run.combat!.vfxQueue.some(
          (v) => v.kind === 'relic_proc' && v.relicId === 'beating_remnant',
        ),
      ).toBe(true);
      // beginPlayerTurn ran for Turn 2, so hpLostThisTurn reset to 0
      expect(run.combat!.turn).toBe(2);
      expect(run.combat!.hpLostThisTurn).toBe(0);

      // Turn 2 can lose up to expectedCaps[i] again
      run.combat!.vfxQueue = [];
      run.combat!.enemies[0].currentIntent = { type: 'attack', damage: 30, label: 'Heavy 30' };
      run = endTurnAction(run, CONTENT_REGISTRY);
      expect(run.hp).toBe(100 - 2 * expectedCaps[i]);
      expect(
        run.combat!.vfxQueue.some(
          (v) => v.kind === 'relic_proc' && v.relicId === 'beating_remnant',
        ),
      ).toBe(true);
    }

    // Damage <= cap does NOT trigger capping or emit relic_proc VFX
    let underCap = setupRemnantCombat(52020, 1, true);
    underCap.combat!.enemies[0].currentIntent = { type: 'attack', damage: 15, label: 'Hit 15' };
    underCap = endTurnAction(underCap, CONTENT_REGISTRY);
    expect(underCap.hp).toBe(85);
    expect(
      underCap.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'beating_remnant',
      ),
    ).toBe(false);
  });

  it('caps cumulative HP loss across self-HP loss, multi-hits, and Burn within one turn', () => {
    let run = setupRemnantCombat(52030, 4, true); // Lv.3 cap = 14
    run.combat!.playerStatuses.plated_armor = 2;
    run.combat!.hand = [
      { uid: 'br_off_1', defId: 'ic_offering', upgrades: 0 }, // lose 6 HP
      { uid: 'br_burn', defId: 'burn', upgrades: 1 }, // 4 Burn+ damage at end of turn (2 absorbed by Plated Armor's 2 Block -> 2 HP lost)
    ];
    run = playCardAction(run, 'br_off_1', undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(94);
    expect(run.combat!.hpLostThisTurn).toBe(6);
    expect(run.combat!.hpLostCountThisCombat).toBe(1);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'beating_remnant',
      ),
    ).toBe(false);

    // Enemy hits 3x 10 (total 30), plus Burn+ (4 - 2 Block = 2). Remaining cap = 14 - 6 = 8.
    // Burn+ deals 2 -> hp = 92 (remaining 6); Hit 1 deals 6 -> hp = 86 (cap reached); Hits 2 & 3 deal 0!
    run.combat!.enemies[0].currentIntent = {
      type: 'attack',
      damage: 10,
      hits: 3,
      label: 'Flurry 10x3',
    };
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.hp).toBe(86); // 100 - 14
    // Only Offering (1) + Burn (1) + Hit 1 (1) actually lost HP; Hits 2 & 3 dealt 0 HP
    expect(run.combat!.hpLostCountThisCombat).toBe(3);
    // Plated Armor only decremented once (Hit 1 lost HP; Hits 2 & 3 lost 0 HP; Burn is non-attack)
    expect(run.combat!.playerStatuses.plated_armor).toBe(1);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'beating_remnant',
      ),
    ).toBe(true);
  });

  it('checks after Block, Buffer, Intangible, Torii, and Tungsten Rod', () => {
    // 1. Block reduces 35 -> 15 (<= 20 cap): no Beating Remnant proc
    let runBlock = setupRemnantCombat(52040, 1, true);
    runBlock.combat!.block = 20;
    runBlock.combat!.enemies[0].currentIntent = { type: 'attack', damage: 35, label: 'Hit 35' };
    runBlock = endTurnAction(runBlock, CONTENT_REGISTRY);
    expect(runBlock.hp).toBe(85);
    expect(
      runBlock.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'beating_remnant',
      ),
    ).toBe(false);

    // 2. Buffer prevents 35 HP loss without touching cap or emitting Beating Remnant VFX
    let runBuffer = setupRemnantCombat(52041, 1, true);
    runBuffer.combat!.playerStatuses.buffer = 1;
    runBuffer.combat!.enemies[0].currentIntent = { type: 'attack', damage: 35, label: 'Hit 35' };
    runBuffer = endTurnAction(runBuffer, CONTENT_REGISTRY);
    expect(runBuffer.hp).toBe(100);
    expect(runBuffer.combat!.playerStatuses.buffer ?? 0).toBe(0);
    expect(
      runBuffer.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'beating_remnant',
      ),
    ).toBe(false);

    // 3. Intangible reduces 35 -> 1 (<= 20 cap): loses 1 HP, no Beating Remnant proc
    let runIntang = setupRemnantCombat(52042, 1, true);
    runIntang.combat!.playerStatuses.intangible = 1;
    runIntang.combat!.enemies[0].currentIntent = { type: 'attack', damage: 35, label: 'Hit 35' };
    runIntang = endTurnAction(runIntang, CONTENT_REGISTRY);
    expect(runIntang.hp).toBe(99);
    expect(
      runIntang.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'beating_remnant',
      ),
    ).toBe(false);

    // 4. Torii reduces 5 -> 1 before Beating Remnant (Lv.5 cap = 8), so 2 hits of 5 lose 2 HP total
    let runTorii = setupRemnantCombat(52043, 11, true, [{ defId: 'torii', copies: 1 }]);
    runTorii.combat!.enemies[0].currentIntent = {
      type: 'attack',
      damage: 5,
      hits: 2,
      label: 'Double 5',
    };
    runTorii = endTurnAction(runTorii, CONTENT_REGISTRY);
    expect(runTorii.hp).toBe(98);
    expect(
      runTorii.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'torii'),
    ).toBe(true);
    expect(
      runTorii.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'beating_remnant',
      ),
    ).toBe(false);

    // 5. Tungsten Rod Lv.3 (-2) reduces 22 -> 20, meeting Beating Remnant Lv.1 (cap 20) without proc
    let runRodExact = setupRemnantCombat(52044, 1, true, [{ defId: 'tungsten_rod', copies: 4 }]);
    runRodExact.combat!.enemies[0].currentIntent = { type: 'attack', damage: 22, label: 'Hit 22' };
    runRodExact = endTurnAction(runRodExact, CONTENT_REGISTRY);
    expect(runRodExact.hp).toBe(80);
    expect(
      runRodExact.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'tungsten_rod',
      ),
    ).toBe(true);
    expect(
      runRodExact.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'beating_remnant',
      ),
    ).toBe(false);

    // 6. Tungsten Rod Lv.1 (-1) reduces 25 -> 24, then Beating Remnant Lv.1 caps 24 -> 20
    let runRodCap = setupRemnantCombat(52045, 1, true, [{ defId: 'tungsten_rod', copies: 1 }]);
    runRodCap.combat!.enemies[0].currentIntent = { type: 'attack', damage: 25, label: 'Hit 25' };
    runRodCap = endTurnAction(runRodCap, CONTENT_REGISTRY);
    expect(runRodCap.hp).toBe(80);
    expect(
      runRodCap.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'tungsten_rod',
      ),
    ).toBe(true);
    expect(
      runRodCap.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'beating_remnant',
      ),
    ).toBe(true);
  });

  it('exempts Blasphemy self-kill and does not trigger when unequipped', () => {
    // 1. Blasphemy still kills at start of next turn even with Lv.5 Beating Remnant (cap 8)
    let runBlasphemy = setupRemnantCombat(52050, 11, true);
    runBlasphemy.combat!.hand = [{ uid: 'br_blasphemy', defId: 'wa_blasphemy', upgrades: 0 }];
    runBlasphemy = playCardAction(runBlasphemy, 'br_blasphemy', undefined, CONTENT_REGISTRY);
    expect(runBlasphemy.combat!.playerStatuses.blasphemy).toBe(1);
    runBlasphemy = endTurnAction(runBlasphemy, CONTENT_REGISTRY);
    expect(runBlasphemy.hp).toBe(0);
    expect(runBlasphemy.combat!.result).toBe('defeat');
    expect(
      runBlasphemy.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'beating_remnant',
      ),
    ).toBe(false);

    // 2. Unequipped Beating Remnant does not cap HP loss or emit relic_proc VFX
    let runUnequipped = setupRemnantCombat(52051, 11, false);
    runUnequipped.combat!.enemies[0].currentIntent = { type: 'attack', damage: 35, label: 'Hit 35' };
    runUnequipped = endTurnAction(runUnequipped, CONTENT_REGISTRY);
    expect(runUnequipped.hp).toBe(65);
    expect(
      runUnequipped.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'beating_remnant',
      ),
    ).toBe(false);
  });
});


describe('Bellows Relic (`bellows`)', () => {
  it('has correct metadata and nonScalable duplicate auto-salvage (+75 Souls)', () => {
    const def = CONTENT_REGISTRY.relics['bellows'];
    expect(def).toBeDefined();
    expect(def.id).toBe('bellows');
    expect(def.name).toBe('Bellows');
    expect(def.rarity).toBe('rare');
    expect(def.nonScalable).toBe(true);
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('turn1_upgrade_hand');

    const run = createNewRun('ironclad', 53001, CONTENT_REGISTRY);
    run.relics = [];
    const first = addRelicToState(run, 'bellows', def, CONTENT_REGISTRY);
    expect(first.merged).toBe(false);
    expect(first.autoEquipped).toBe(true);
    expect(run.relics).toEqual([{ defId: 'bellows', copies: 1, equipped: true }]);

    const soulsBefore = run.souls;
    const dup = addRelicToState(run, 'bellows', def, CONTENT_REGISTRY);
    expect(dup.merged).toBe(false);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBefore + 75);
    expect(run.relics.find((r) => r.defId === 'bellows')?.copies).toBe(1);
  });

  it('upgrades Turn 1 opening hand for the rest of combat without mutating state.deck', () => {
    let run = createNewRun('ironclad', 53010, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.attributes.endurance = 0;
    run.attributes.ward = 0;
    run.attributes.insight = 0;
    run.deck = makeDummyCards('bel_atk', 8, 'ic_strike');
    run.relics = [{ defId: 'bellows', copies: 1, equipped: true }];

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combat = run.combat!;
    expect(combat.turn).toBe(1);
    expect(combat.hand.length).toBe(5);
    expect(combat.drawPile.length).toBe(3);

    // All 5 opening-hand cards are upgraded; drawPile cards remain un-upgraded; state.deck untouched
    expect(combat.hand.every((c) => c.upgrades === 1)).toBe(true);
    expect(combat.drawPile.every((c) => c.upgrades === 0)).toBe(true);
    expect(run.deck.every((c) => c.upgrades === 0)).toBe(true);
    expect(
      combat.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'bellows'),
    ).toBe(true);

    // Play an upgraded Strike (deals 9 damage instead of 6)
    combat.enemies[0].hp = 100;
    combat.enemies[0].maxHp = 100;
    combat.enemies[0].currentIntent = { type: 'buff', status: 'strength', statusAmount: 1, label: 'Buff' };
    const playedStrikeUid = combat.hand[0].uid;
    const expectedDmg = 9 + (combat.playerStatuses.strength ?? 0);
    run = playCardAction(run, playedStrikeUid, combat.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(100 - expectedDmg);

    // End Turn 1 -> Turn 2 draws the 3 un-upgraded drawPile cards + reshuffles remaining 5 upgraded cards
    const openingHandUids = new Set([playedStrikeUid, ...run.combat!.hand.map((c) => c.uid)]);
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);

    const allCombatCards = [
      ...run.combat!.hand,
      ...run.combat!.drawPile,
      ...run.combat!.discardPile,
    ];
    for (const c of allCombatCards) {
      if (openingHandUids.has(c.uid)) {
        expect(c.upgrades).toBe(1);
      } else {
        expect(c.upgrades).toBe(0);
      }
    }
    expect(run.deck.every((c) => c.upgrades === 0)).toBe(true);
  });

  it('skips already-upgraded cards, Curses, and Statuses', () => {
    let run = createNewRun('ironclad', 53020, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.attributes.endurance = 0;
    run.attributes.ward = 0;
    run.attributes.insight = 0;
    run.deck = [
      { uid: 'bel_upg', defId: 'ic_strike', upgrades: 1 },
      { uid: 'bel_curse', defId: 'hollowing_curse', upgrades: 0 },
      { uid: 'bel_regret', defId: 'regret', upgrades: 0 },
      { uid: 'bel_wound', defId: 'wound', upgrades: 0 },
      { uid: 'bel_base', defId: 'ic_defend', upgrades: 0 },
    ];
    run.relics = [{ defId: 'bellows', copies: 1, equipped: true }];

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const hand = run.combat!.hand;
    expect(hand.length).toBe(5);
    expect(hand.find((c) => c.uid === 'bel_upg')?.upgrades).toBe(1);
    expect(hand.find((c) => c.uid === 'bel_curse')?.upgrades).toBe(0);
    expect(hand.find((c) => c.uid === 'bel_regret')?.upgrades).toBe(0);
    expect(hand.find((c) => c.uid === 'bel_wound')?.upgrades).toBe(0);
    expect(hand.find((c) => c.uid === 'bel_base')?.upgrades).toBe(1);
    expect(run.deck.find((c) => c.uid === 'bel_base')?.upgrades).toBe(0);
  });

  it('runs after Turn 1 extra draw relics and before Gambling Chip without upgrading replacements', () => {
    let run = createNewRun('ironclad', 53030, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.attributes.endurance = 0;
    run.attributes.ward = 0;
    run.attributes.insight = 0;
    run.deck = makeDummyCards('bel_ord', 12, 'ic_strike');
    // Put bellows BEFORE bag_of_preparation to verify ordering still upgrades all 7 cards
    run.relics = [
      { defId: 'bellows', copies: 1, equipped: true },
      { defId: 'bag_of_preparation', copies: 1, equipped: true },
      { defId: 'gambling_chip', copies: 1, equipped: true },
    ];

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const combat = run.combat!;
    expect(combat.hand.length).toBe(7); // 5 base + 2 Bag of Preparation
    expect(combat.hand.every((c) => c.upgrades === 1)).toBe(true);
    expect(combat.pendingChoice?.kind).toBe('discard_from_hand');
    expect(combat.pendingChoice?.candidates.every((c) => c.upgrades === 1)).toBe(true);

    // Discard 2 upgraded cards and draw 2 replacements from drawPile; replacements stay upgrades=0
    const toDiscard = combat.hand.slice(0, 2).map((c) => c.uid);
    const keptUids = combat.hand.slice(2).map((c) => c.uid);
    run = resolveCombatChoiceAction(run, toDiscard, CONTENT_REGISTRY);
    expect(run.combat!.hand.length).toBe(7);
    for (const c of run.combat!.hand) {
      if (keptUids.includes(c.uid)) {
        expect(c.upgrades).toBe(1);
      } else {
        expect(c.upgrades).toBe(0);
      }
    }
  });

  it('handles empty/non-upgradeable hands and does not trigger when unequipped', () => {
    // 1. Empty hand does not emit relic_proc VFX
    let runEmpty = createNewRun('ironclad', 53040, CONTENT_REGISTRY);
    runEmpty.deck = [];
    runEmpty.relics = [{ defId: 'bellows', copies: 1, equipped: true }];
    runEmpty = moveToNode(runEmpty, findAdjacentMinionNode(runEmpty), CONTENT_REGISTRY);
    expect(runEmpty.combat!.hand.length).toBe(0);
    expect(
      runEmpty.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'bellows'),
    ).toBe(false);

    // 2. Hand containing only non-upgradeable cards does not emit relic_proc VFX
    let runCurses = createNewRun('ironclad', 53041, CONTENT_REGISTRY);
    runCurses.deck = makeDummyCards('bel_w', 5, 'wound');
    runCurses.relics = [{ defId: 'bellows', copies: 1, equipped: true }];
    runCurses = moveToNode(runCurses, findAdjacentMinionNode(runCurses), CONTENT_REGISTRY);
    expect(runCurses.combat!.hand.every((c) => c.upgrades === 0)).toBe(true);
    expect(
      runCurses.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'bellows'),
    ).toBe(false);

    // 3. Unequipped Bellows does not upgrade opening hand or emit VFX
    let runUnequipped = createNewRun('ironclad', 53042, CONTENT_REGISTRY);
    runUnequipped.deck = makeDummyCards('bel_un', 6, 'ic_strike');
    runUnequipped.relics = [{ defId: 'bellows', copies: 1, equipped: false }];
    runUnequipped = moveToNode(runUnequipped, findAdjacentMinionNode(runUnequipped), CONTENT_REGISTRY);
    expect(runUnequipped.combat!.hand.every((c) => c.upgrades === 0)).toBe(true);
    expect(
      runUnequipped.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'bellows'),
    ).toBe(false);
  });
});

describe('Coffee Dripper Relic (`coffee_dripper`)', () => {
  it('has correct metadata, boss pool, lockedEquip, nonScalable, [1,1,1,1,1], and description', () => {
    const def = CONTENT_REGISTRY.relics['coffee_dripper'];
    expect(def).toBeDefined();
    expect(def.id).toBe('coffee_dripper');
    expect(def.name).toBe('Bitter Alembic');
    expect(def.rarity).toBe('boss');
    expect(def.pool).toBe('boss');
    expect(def.classId).toBeUndefined();
    expect(def.lockedEquip).toBe(true);
    expect(def.nonScalable).toBe(true);
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('turn_start_energy');
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(getRelicValue(def, 1)).toBe(1);
    expect(getRelicValue(def, 11)).toBe(1);
    expect(formatRelicDescription(def, 1)).toBe(
      'Gain +1 Energy at the start of EVERY turn. You can no longer Rest at Bonfires.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Gain +1 Energy at the start of EVERY turn. You can no longer Rest at Bonfires.',
    );
  });

  it('auto-salvages duplicate pickups for +75 Souls instead of merging (nonScalable: true)', () => {
    const def = CONTENT_REGISTRY.relics['coffee_dripper'];
    let run = createNewRun('ironclad', 54001, CONTENT_REGISTRY);
    const first = addRelicToState(run, 'coffee_dripper', def, CONTENT_REGISTRY);
    expect(first.merged).toBe(false);
    expect(first.newLevel).toBe(1);
    expect(first.autoEquipped).toBe(true);
    expect(first.dismantledForSouls).toBeUndefined();

    const soulsBeforeDup = run.souls;
    const dup = addRelicToState(run, 'coffee_dripper', def, CONTENT_REGISTRY);
    expect(dup.merged).toBe(false);
    expect(dup.oldLevel).toBe(1);
    expect(dup.newLevel).toBe(1);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBeforeDup + 75);
    expect(run.relics.find((r) => r.defId === 'coffee_dripper')?.copies).toBe(1);

    run.reward = {
      sourceNodeId: 'boss_1',
      soulsGained: 50,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'coffee_dripper',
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

  it('auto-equips even when equip slots are full and blocks unequip & dismantle (lockedEquip: true)', () => {
    const def = CONTENT_REGISTRY.relics['coffee_dripper'];
    let run = createNewRun('silent', 54002, CONTENT_REGISTRY);
    run.maxRelicEquip = 2;
    run.relics = [
      { defId: 'ring_of_the_snake', copies: 1, equipped: true },
      { defId: 'vajra', copies: 1, equipped: true },
    ];
    const added = addRelicToState(run, 'coffee_dripper', def, CONTENT_REGISTRY);
    expect(added.autoEquipped).toBe(true);
    expect(run.relics.find((r) => r.defId === 'coffee_dripper')?.equipped).toBe(true);

    // Unequip blocked with and without passing registry (matches BonfireScreen/App call site)
    const afterToggleNoReg = toggleEquipRelicAction(run, 'coffee_dripper');
    expect(afterToggleNoReg.relics.find((r) => r.defId === 'coffee_dripper')?.equipped).toBe(true);
    expect(afterToggleNoReg.toast).toContain('cannot be unequipped');

    const afterToggleWithReg = toggleEquipRelicAction(run, 'coffee_dripper', CONTENT_REGISTRY);
    expect(afterToggleWithReg.relics.find((r) => r.defId === 'coffee_dripper')?.equipped).toBe(true);

    // Dismantle blocked with and without registry, even if equipped were forced false
    const soulsBefore = afterToggleNoReg.souls;
    const afterDismantle = dismantleRelicAction(afterToggleNoReg, 'coffee_dripper', CONTENT_REGISTRY);
    expect(afterDismantle.relics.some((r) => r.defId === 'coffee_dripper')).toBe(true);
    expect(afterDismantle.souls).toBe(soulsBefore);

    afterDismantle.relics.find((r) => r.defId === 'coffee_dripper')!.equipped = false;
    const afterForcedDismantle = dismantleRelicAction(afterDismantle, 'coffee_dripper');
    expect(afterForcedDismantle.relics.some((r) => r.defId === 'coffee_dripper')).toBe(true);
    expect(afterForcedDismantle.souls).toBe(soulsBefore);
  });

  it('grants +1 Energy at the start of Turn 1 and every subsequent turn in combat', () => {
    let run = createNewRun('ironclad', 54003, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.attributes.insight = 0;
    run.relics = [{ defId: 'coffee_dripper', copies: 1, equipped: true }];
    run.deck = makeDummyCards('cd_atk', 12, 'ic_strike');

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(run.combat!.turn).toBe(1);
    expect(run.combat!.energy).toBe(run.combat!.maxEnergy + 1);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'coffee_dripper',
      ),
    ).toBe(true);

    // Prevent enemies from dying across multiple turns
    for (const enemy of run.combat!.enemies) {
      enemy.maxHp = 500;
      enemy.hp = 500;
    }

    run.combat!.vfxQueue = [];
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.energy).toBe(run.combat!.maxEnergy + 1);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'coffee_dripper',
      ),
    ).toBe(true);

    run.combat!.vfxQueue = [];
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(3);
    expect(run.combat!.energy).toBe(run.combat!.maxEnergy + 1);
  });

  it('rejects restAtBonfire with a clear message and preserves HP, minion clear state, and bonfire relic hooks', () => {
    let run = createNewRun('ironclad', 54004, CONTENT_REGISTRY);
    run.hp = 22;
    run.maxHp = 80;
    run.relics = [
      { defId: 'coffee_dripper', copies: 1, equipped: true },
      { defId: 'regal_pillow', copies: 1, equipped: true },
      { defId: 'dream_catcher', copies: 1, equipped: true },
    ];
    const minionId = findAdjacentMinionNode(run);
    run.map.nodes[minionId].active = false;
    run.map.nodes[minionId].cleared = true;
    run.screen = 'bonfire';

    const rested = restAtBonfire(run, CONTENT_REGISTRY);
    expect(rested.hp).toBe(22);
    expect(rested.map.nodes[minionId].active).toBe(false);
    expect(rested.nextCombatBonusBlock).toBe(0);
    expect(rested.restedBonfireIds).toEqual([]);
    expect(rested.screen).toBe('bonfire');
    expect(rested.reward).toBeNull();
    expect(rested.toast).toBe('Bitter Alembic: You can no longer Rest at Bonfires.');

    // Death respawn at bonfire still functions normally (no softlock)
    const respawned = respawnAtBonfire(rested);
    expect(respawned.hp).toBe(respawned.maxHp);
    expect(respawned.screen).toBe('bonfire');
  });

  it('does not trigger +1 Energy or block Bonfire rest when unequipped, and persists across save/load', () => {
    let run = createNewRun('ironclad', 54005, CONTENT_REGISTRY);
    run.hp = 30;
    run.maxHp = 80;
    run.relics = [{ defId: 'coffee_dripper', copies: 1, equipped: false }];

    // Bonfire rest succeeds when unequipped
    const afterRest = restAtBonfire(run, CONTENT_REGISTRY);
    expect(afterRest.hp).toBe(afterRest.maxHp);
    expect(afterRest.toast).toContain('Rested at Bonfire');

    // Combat does not grant +1 Energy or emit relic_proc VFX when unequipped
    const combatRun = moveToNode(afterRest, findAdjacentMinionNode(afterRest), CONTENT_REGISTRY);
    expect(combatRun.combat!.energy).toBe(combatRun.combat!.maxEnergy);
    expect(
      combatRun.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'coffee_dripper',
      ),
    ).toBe(false);

    // Save/load round-trip preserves Coffee Dripper and its Rest-blocking behavior
    let equippedRun = createNewRun('defect', 54006, CONTENT_REGISTRY);
    equippedRun.hp = 25;
    equippedRun.maxHp = 75;
    equippedRun.relics = [{ defId: 'coffee_dripper', copies: 1, equipped: true }];
    const reloaded = deserializeSave(serializeSave(equippedRun))!;
    expect(reloaded).not.toBeNull();
    expect(reloaded.relics.find((r) => r.defId === 'coffee_dripper')?.equipped).toBe(true);
    const blockedAfterReload = restAtBonfire(reloaded, CONTENT_REGISTRY);
    expect(blockedAfterReload.hp).toBe(25);
    expect(blockedAfterReload.toast).toContain('Bitter Alembic');
  });

  it('is universal Boss-only in drop pools (excluded from shops, chests, events, and non-boss combat)', () => {
    // 1. Excluded from shops
    for (const clsId of ['ironclad', 'silent']) {
      let shopRun = createNewRun(clsId, 54010, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopRun.map.nodes).find((n) => n.type === 'shop')!;
      shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopRun.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'coffee_dripper'),
      ).toBe(false);
    }

    // 2. Excluded from Treasure chests, Event relic pool, and non-boss combat rewards
    for (let s = 0; s < 15; s++) {
      let chestRun = createNewRun('ironclad', 54020 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestRun.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestRun = interactWithNodeAction(chestRun, chestNode.id, CONTENT_REGISTRY);
        expect(chestRun.reward?.relicDropId).not.toBe('coffee_dripper');
      }

      let evRun = createNewRun('ironclad', 54040 + s, CONTENT_REGISTRY, 0, 'dev');
      const evNode = Object.values(evRun.map.nodes).find((n) => n.type === 'event')!;
      evRun.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      evRun.screen = 'event';
      evRun = chooseEventOption(evRun, 'take_relic', CONTENT_REGISTRY);
      expect(evRun.event?.outcomeDetails?.gainedRelicId).not.toBe('coffee_dripper');

      let minionRun = createNewRun('ironclad', 54060 + s, CONTENT_REGISTRY);
      minionRun = moveToNode(minionRun, findAdjacentMinionNode(minionRun), CONTENT_REGISTRY);
      for (const e of minionRun.combat!.enemies) e.hp = 0;
      minionRun = endTurnAction(minionRun, CONTENT_REGISTRY);
      expect(minionRun.reward?.relicDropId).not.toBe('coffee_dripper');
    }

    // 3. Eligible in Boss combat rewards (universal across classes)
    let foundInBoss = false;
    for (let s = 0; s < 150; s++) {
      let bossRun = createNewRun('ironclad', 54100 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossRun.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRun.combat!.enemies) e.hp = 0;
      bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
      if (bossRun.reward?.relicDropId === 'coffee_dripper') {
        foundInBoss = true;
        break;
      }
    }
    expect(foundInBoss).toBe(true);
  });
});

describe('Fusion Hammer Relic (`fusion_hammer`)', () => {
  it('has correct metadata, boss pool, lockedEquip, nonScalable, [1,1,1,1,1], and description', () => {
    const def = CONTENT_REGISTRY.relics['fusion_hammer'];
    expect(def).toBeDefined();
    expect(def.id).toBe('fusion_hammer');
    expect(def.name).toBe('Sealed Mallet');
    expect(def.rarity).toBe('boss');
    expect(def.pool).toBe('boss');
    expect(def.classId).toBeUndefined();
    expect(def.lockedEquip).toBe(true);
    expect(def.nonScalable).toBe(true);
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('turn_start_energy');
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(getRelicValue(def, 1)).toBe(1);
    expect(getRelicValue(def, 11)).toBe(1);
    expect(formatRelicDescription(def, 1)).toBe(
      'Gain +1 Energy at the start of EVERY turn. You can no longer Reinforce (Upgrade) cards at Bonfires.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Gain +1 Energy at the start of EVERY turn. You can no longer Reinforce (Upgrade) cards at Bonfires.',
    );
  });

  it('auto-salvages duplicate pickups for +75 Souls instead of merging (nonScalable: true)', () => {
    const def = CONTENT_REGISTRY.relics['fusion_hammer'];
    let run = createNewRun('ironclad', 55001, CONTENT_REGISTRY);
    const first = addRelicToState(run, 'fusion_hammer', def, CONTENT_REGISTRY);
    expect(first.merged).toBe(false);
    expect(first.newLevel).toBe(1);
    expect(first.autoEquipped).toBe(true);
    expect(first.dismantledForSouls).toBeUndefined();

    const soulsBeforeDup = run.souls;
    const dup = addRelicToState(run, 'fusion_hammer', def, CONTENT_REGISTRY);
    expect(dup.merged).toBe(false);
    expect(dup.oldLevel).toBe(1);
    expect(dup.newLevel).toBe(1);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBeforeDup + 75);
    expect(run.relics.find((r) => r.defId === 'fusion_hammer')?.copies).toBe(1);

    run.reward = {
      sourceNodeId: 'boss_1',
      soulsGained: 50,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'fusion_hammer',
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

  it('auto-equips even when equip slots are full and blocks unequip & dismantle (lockedEquip: true)', () => {
    const def = CONTENT_REGISTRY.relics['fusion_hammer'];
    const run = createNewRun('silent', 55002, CONTENT_REGISTRY);
    run.maxRelicEquip = 2;
    run.relics = [
      { defId: 'ring_of_the_snake', copies: 1, equipped: true },
      { defId: 'vajra', copies: 1, equipped: true },
    ];
    const added = addRelicToState(run, 'fusion_hammer', def, CONTENT_REGISTRY);
    expect(added.autoEquipped).toBe(true);
    expect(run.relics.find((r) => r.defId === 'fusion_hammer')?.equipped).toBe(true);

    // Unequip blocked with and without passing registry
    const afterToggleNoReg = toggleEquipRelicAction(run, 'fusion_hammer');
    expect(afterToggleNoReg.relics.find((r) => r.defId === 'fusion_hammer')?.equipped).toBe(true);
    expect(afterToggleNoReg.toast).toContain('cannot be unequipped');

    const afterToggleWithReg = toggleEquipRelicAction(run, 'fusion_hammer', CONTENT_REGISTRY);
    expect(afterToggleWithReg.relics.find((r) => r.defId === 'fusion_hammer')?.equipped).toBe(true);

    // Dismantle blocked with and without registry, even if equipped were forced false
    const soulsBefore = afterToggleNoReg.souls;
    const afterDismantle = dismantleRelicAction(afterToggleNoReg, 'fusion_hammer', CONTENT_REGISTRY);
    expect(afterDismantle.relics.some((r) => r.defId === 'fusion_hammer')).toBe(true);
    expect(afterDismantle.souls).toBe(soulsBefore);

    afterDismantle.relics.find((r) => r.defId === 'fusion_hammer')!.equipped = false;
    const afterForcedDismantle = dismantleRelicAction(afterDismantle, 'fusion_hammer');
    expect(afterForcedDismantle.relics.some((r) => r.defId === 'fusion_hammer')).toBe(true);
    expect(afterForcedDismantle.souls).toBe(soulsBefore);
  });

  it('grants +1 Energy at the start of Turn 1 and every subsequent turn in combat', () => {
    let run = createNewRun('ironclad', 55003, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.attributes.insight = 0;
    run.relics = [{ defId: 'fusion_hammer', copies: 1, equipped: true }];
    run.deck = makeDummyCards('fh_atk', 12, 'ic_strike');

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(run.combat!.turn).toBe(1);
    expect(run.combat!.energy).toBe(run.combat!.maxEnergy + 1);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'fusion_hammer',
      ),
    ).toBe(true);

    // Prevent enemies from dying across multiple turns
    for (const enemy of run.combat!.enemies) {
      enemy.maxHp = 500;
      enemy.hp = 500;
    }

    run.combat!.vfxQueue = [];
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.energy).toBe(run.combat!.maxEnergy + 1);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'fusion_hammer',
      ),
    ).toBe(true);

    run.combat!.vfxQueue = [];
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(3);
    expect(run.combat!.energy).toBe(run.combat!.maxEnergy + 1);
  });

  it('blocks upgradeCardAtBonfire with a clear message while allowing Bonfire rest, purify, and non-bonfire upgrades', () => {
    let run = createNewRun('ironclad', 55004, CONTENT_REGISTRY);
    run.hp = 35;
    run.maxHp = 80;
    run.souls = 500;
    run.relics = [{ defId: 'fusion_hammer', copies: 1, equipped: true }];
    run.screen = 'bonfire';

    const targetCard = run.deck.find((c) => c.defId === 'ic_strike')!;
    const beforeUpgrades = targetCard.upgrades;
    const beforeSouls = run.souls;

    const blocked = upgradeCardAtBonfire(run, targetCard.uid, CONTENT_REGISTRY);
    expect(blocked.deck.find((c) => c.uid === targetCard.uid)?.upgrades).toBe(beforeUpgrades);
    expect(blocked.souls).toBe(beforeSouls);
    expect(blocked.toast).toBe('Sealed Mallet: You can no longer Reinforce cards at Bonfires.');

    // Even with 0 Souls, Fusion Hammer still reports the relic block message
    const zeroSoulsRun = { ...run, souls: 0 };
    const blockedZero = upgradeCardAtBonfire(zeroSoulsRun, targetCard.uid, CONTENT_REGISTRY);
    expect(blockedZero.toast).toBe('Sealed Mallet: You can no longer Reinforce cards at Bonfires.');

    // Bonfire Rest and Purify still work normally
    const rested = restAtBonfire(blocked, CONTENT_REGISTRY);
    expect(rested.hp).toBe(rested.maxHp);

    const deckCountBeforePurify = rested.deck.length;
    const purified = purifyCardAtBonfire(rested, targetCard.uid, CONTENT_REGISTRY);
    expect(purified.deck.length).toBe(deckCountBeforePurify - 1);

    // Non-bonfire upgrades (e.g. Whetstone on pickup) are NOT blocked by Fusion Hammer
    const whetstoneRes = addRelicToState(
      purified,
      'whetstone',
      CONTENT_REGISTRY.relics['whetstone'],
      CONTENT_REGISTRY,
    );
    expect(whetstoneRes.consumedOnPickup).toBe(true);
    expect(purified.deck.some((c) => c.upgrades > 0)).toBe(true);
  });

  it('does not trigger +1 Energy or block Bonfire Reinforce when unequipped, and persists across save/load', () => {
    let run = createNewRun('ironclad', 55005, CONTENT_REGISTRY);
    run.souls = 300;
    run.relics = [{ defId: 'fusion_hammer', copies: 1, equipped: false }];
    run.screen = 'bonfire';
    const targetCard = run.deck.find((c) => c.defId === 'ic_strike')!;

    // Bonfire Reinforce succeeds when unequipped
    const afterUpgrade = upgradeCardAtBonfire(run, targetCard.uid, CONTENT_REGISTRY);
    expect(afterUpgrade.deck.find((c) => c.uid === targetCard.uid)?.upgrades).toBe(1);
    expect(afterUpgrade.souls).toBe(300 - 65);

    // Combat does not grant +1 Energy or emit relic_proc VFX when unequipped
    const combatRun = moveToNode(afterUpgrade, findAdjacentMinionNode(afterUpgrade), CONTENT_REGISTRY);
    expect(combatRun.combat!.energy).toBe(combatRun.combat!.maxEnergy);
    expect(
      combatRun.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'fusion_hammer',
      ),
    ).toBe(false);

    // Save/load round-trip preserves Fusion Hammer and its Reinforce-blocking behavior
    const equippedRun = createNewRun('defect', 55006, CONTENT_REGISTRY);
    equippedRun.souls = 300;
    equippedRun.relics = [{ defId: 'fusion_hammer', copies: 1, equipped: true }];
    const reloaded = deserializeSave(serializeSave(equippedRun))!;
    expect(reloaded).not.toBeNull();
    expect(reloaded.relics.find((r) => r.defId === 'fusion_hammer')?.equipped).toBe(true);
    const reloadCard = reloaded.deck[0];
    const blockedAfterReload = upgradeCardAtBonfire(reloaded, reloadCard.uid, CONTENT_REGISTRY);
    expect(blockedAfterReload.deck.find((c) => c.uid === reloadCard.uid)?.upgrades).toBe(0);
    expect(blockedAfterReload.souls).toBe(300);
    expect(blockedAfterReload.toast).toContain('Sealed Mallet');
  });

  it('is universal Boss-only in drop pools (excluded from shops, chests, events, and non-boss combat)', () => {
    // 1. Excluded from shops
    for (const clsId of ['ironclad', 'silent']) {
      let shopRun = createNewRun(clsId, 55010, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopRun.map.nodes).find((n) => n.type === 'shop')!;
      shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopRun.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'fusion_hammer'),
      ).toBe(false);
    }

    // 2. Excluded from Treasure chests, Event relic pool, and non-boss combat rewards
    for (let s = 0; s < 15; s++) {
      let chestRun = createNewRun('ironclad', 55020 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestRun.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestRun = interactWithNodeAction(chestRun, chestNode.id, CONTENT_REGISTRY);
        expect(chestRun.reward?.relicDropId).not.toBe('fusion_hammer');
      }

      let evRun = createNewRun('ironclad', 55040 + s, CONTENT_REGISTRY, 0, 'dev');
      const evNode = Object.values(evRun.map.nodes).find((n) => n.type === 'event')!;
      evRun.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      evRun.screen = 'event';
      evRun = chooseEventOption(evRun, 'take_relic', CONTENT_REGISTRY);
      expect(evRun.event?.outcomeDetails?.gainedRelicId).not.toBe('fusion_hammer');

      let minionRun = createNewRun('ironclad', 55060 + s, CONTENT_REGISTRY);
      minionRun = moveToNode(minionRun, findAdjacentMinionNode(minionRun), CONTENT_REGISTRY);
      for (const e of minionRun.combat!.enemies) e.hp = 0;
      minionRun = endTurnAction(minionRun, CONTENT_REGISTRY);
      expect(minionRun.reward?.relicDropId).not.toBe('fusion_hammer');
    }

    // 3. Eligible in Boss combat rewards (universal across classes)
    let foundInBoss = false;
    for (let s = 0; s < 150; s++) {
      let bossRun = createNewRun('ironclad', 55100 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossRun.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRun.combat!.enemies) e.hp = 0;
      bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
      if (bossRun.reward?.relicDropId === 'fusion_hammer') {
        foundInBoss = true;
        break;
      }
    }
    expect(foundInBoss).toBe(true);
  });
});


describe('Runic Dome Relic (`runic_dome`)', () => {
  it('has correct metadata, boss pool, lockedEquip, nonScalable, [1,1,1,1,1], and description', () => {
    const def = CONTENT_REGISTRY.relics['runic_dome'];
    expect(def).toBeDefined();
    expect(def.id).toBe('runic_dome');
    expect(def.name).toBe('Blindfold Helm');
    expect(def.rarity).toBe('boss');
    expect(def.pool).toBe('boss');
    expect(def.classId).toBeUndefined();
    expect(def.lockedEquip).toBe(true);
    expect(def.nonScalable).toBe(true);
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('turn_start_energy');
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(getRelicValue(def, 1)).toBe(1);
    expect(getRelicValue(def, 11)).toBe(1);
    expect(formatRelicDescription(def, 1)).toBe(
      'Gain +1 Energy at the start of EVERY turn. Enemy intents are hidden.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Gain +1 Energy at the start of EVERY turn. Enemy intents are hidden.',
    );
  });

  it('auto-salvages duplicate pickups for +75 Souls instead of merging (nonScalable: true)', () => {
    const def = CONTENT_REGISTRY.relics['runic_dome'];
    let run = createNewRun('ironclad', 56001, CONTENT_REGISTRY);
    const first = addRelicToState(run, 'runic_dome', def, CONTENT_REGISTRY);
    expect(first.merged).toBe(false);
    expect(first.newLevel).toBe(1);
    expect(first.autoEquipped).toBe(true);
    expect(first.dismantledForSouls).toBeUndefined();

    const soulsBeforeDup = run.souls;
    const dup = addRelicToState(run, 'runic_dome', def, CONTENT_REGISTRY);
    expect(dup.merged).toBe(false);
    expect(dup.oldLevel).toBe(1);
    expect(dup.newLevel).toBe(1);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBeforeDup + 75);
    expect(run.relics.find((r) => r.defId === 'runic_dome')?.copies).toBe(1);

    run.reward = {
      sourceNodeId: 'boss_1',
      soulsGained: 50,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'runic_dome',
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

  it('auto-equips even when equip slots are full and blocks unequip & dismantle (lockedEquip: true)', () => {
    const def = CONTENT_REGISTRY.relics['runic_dome'];
    let run = createNewRun('silent', 56002, CONTENT_REGISTRY);
    run.maxRelicEquip = 2;
    run.relics = [
      { defId: 'ring_of_the_snake', copies: 1, equipped: true },
      { defId: 'vajra', copies: 1, equipped: true },
    ];
    const added = addRelicToState(run, 'runic_dome', def, CONTENT_REGISTRY);
    expect(added.autoEquipped).toBe(true);
    expect(run.relics.find((r) => r.defId === 'runic_dome')?.equipped).toBe(true);

    const afterToggleNoReg = toggleEquipRelicAction(run, 'runic_dome');
    expect(afterToggleNoReg.relics.find((r) => r.defId === 'runic_dome')?.equipped).toBe(true);
    expect(afterToggleNoReg.toast).toContain('cannot be unequipped');

    const afterToggleWithReg = toggleEquipRelicAction(run, 'runic_dome', CONTENT_REGISTRY);
    expect(afterToggleWithReg.relics.find((r) => r.defId === 'runic_dome')?.equipped).toBe(true);

    const soulsBefore = afterToggleNoReg.souls;
    const afterDismantle = dismantleRelicAction(afterToggleNoReg, 'runic_dome', CONTENT_REGISTRY);
    expect(afterDismantle.relics.some((r) => r.defId === 'runic_dome')).toBe(true);
    expect(afterDismantle.souls).toBe(soulsBefore);

    afterDismantle.relics.find((r) => r.defId === 'runic_dome')!.equipped = false;
    const afterForcedDismantle = dismantleRelicAction(afterDismantle, 'runic_dome');
    expect(afterForcedDismantle.relics.some((r) => r.defId === 'runic_dome')).toBe(true);
    expect(afterForcedDismantle.souls).toBe(soulsBefore);
  });

  it('grants +1 Energy every turn and hides enemy intents via areEnemyIntentsHidden while enemy attacks still resolve', () => {
    expect(areEnemyIntentsHidden(undefined)).toBe(false);
    expect(areEnemyIntentsHidden(null)).toBe(false);

    let run = createNewRun('ironclad', 56003, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.attributes.insight = 0;
    run.relics = [{ defId: 'runic_dome', copies: 1, equipped: true }];
    run.deck = makeDummyCards('rd_atk', 12, 'ic_strike');
    expect(areEnemyIntentsHidden(run)).toBe(true);

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(areEnemyIntentsHidden(run)).toBe(true);
    expect(run.combat!.turn).toBe(1);
    expect(run.combat!.energy).toBe(run.combat!.maxEnergy + 1);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'runic_dome',
      ),
    ).toBe(true);

    // Prevent enemies from dying across multiple turns and verify enemy intent still deals damage
    for (const enemy of run.combat!.enemies) {
      enemy.maxHp = 500;
      enemy.hp = 500;
    }
    run.combat!.block = 0;
    const expectedTurn1Dmg = run.combat!.enemies.reduce((sum, e) => {
      const p = previewEnemyIntentDamage(run.combat!, e, run);
      return sum + (p ? p.effective * p.hits : 0);
    }, 0);
    expect(expectedTurn1Dmg).toBeGreaterThan(0);

    run.combat!.vfxQueue = [];
    const hpBeforeTurnEnd = run.hp;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.hp).toBe(hpBeforeTurnEnd - expectedTurn1Dmg);
    expect(run.combat!.energy).toBe(run.combat!.maxEnergy + 1);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'runic_dome',
      ),
    ).toBe(true);

    run.combat!.vfxQueue = [];
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(3);
    expect(run.combat!.energy).toBe(run.combat!.maxEnergy + 1);
  });

  it('does not trigger +1 Energy or hide enemy intents when unequipped, and persists across save/load', () => {
    let run = createNewRun('ironclad', 56005, CONTENT_REGISTRY);
    run.relics = [{ defId: 'runic_dome', copies: 1, equipped: false }];
    expect(areEnemyIntentsHidden(run)).toBe(false);

    const combatRun = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(areEnemyIntentsHidden(combatRun)).toBe(false);
    expect(combatRun.combat!.energy).toBe(combatRun.combat!.maxEnergy);
    expect(
      combatRun.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'runic_dome',
      ),
    ).toBe(false);

    const equippedRun = createNewRun('defect', 56006, CONTENT_REGISTRY);
    equippedRun.relics = [{ defId: 'runic_dome', copies: 1, equipped: true }];
    const reloaded = deserializeSave(serializeSave(equippedRun))!;
    expect(reloaded).not.toBeNull();
    expect(reloaded.relics.find((r) => r.defId === 'runic_dome')?.equipped).toBe(true);
    expect(areEnemyIntentsHidden(reloaded)).toBe(true);
  });

  it('is universal Boss-only in drop pools (excluded from shops, chests, events, and non-boss combat)', () => {
    for (const clsId of ['ironclad', 'silent']) {
      let shopRun = createNewRun(clsId, 56010, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopRun.map.nodes).find((n) => n.type === 'shop')!;
      shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopRun.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'runic_dome'),
      ).toBe(false);
    }

    for (let s = 0; s < 15; s++) {
      let chestRun = createNewRun('ironclad', 56020 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestRun.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestRun = interactWithNodeAction(chestRun, chestNode.id, CONTENT_REGISTRY);
        expect(chestRun.reward?.relicDropId).not.toBe('runic_dome');
      }

      let evRun = createNewRun('ironclad', 56040 + s, CONTENT_REGISTRY, 0, 'dev');
      const evNode = Object.values(evRun.map.nodes).find((n) => n.type === 'event')!;
      evRun.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      evRun.screen = 'event';
      evRun = chooseEventOption(evRun, 'take_relic', CONTENT_REGISTRY);
      expect(evRun.event?.outcomeDetails?.gainedRelicId).not.toBe('runic_dome');

      let minionRun = createNewRun('ironclad', 56060 + s, CONTENT_REGISTRY);
      minionRun = moveToNode(minionRun, findAdjacentMinionNode(minionRun), CONTENT_REGISTRY);
      for (const e of minionRun.combat!.enemies) e.hp = 0;
      minionRun = endTurnAction(minionRun, CONTENT_REGISTRY);
      expect(minionRun.reward?.relicDropId).not.toBe('runic_dome');
    }

    let foundInBoss = false;
    for (let s = 0; s < 150; s++) {
      let bossRun = createNewRun('ironclad', 56100 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossRun.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRun.combat!.enemies) e.hp = 0;
      bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
      if (bossRun.reward?.relicDropId === 'runic_dome') {
        foundInBoss = true;
        break;
      }
    }
    expect(foundInBoss).toBe(true);
  });
});

describe('Velvet Choker Relic (`velvet_choker`)', () => {
  it('has correct metadata, boss pool, lockedEquip, nonScalable, [6,6,6,6,6], and description', () => {
    const def = CONTENT_REGISTRY.relics['velvet_choker'];
    expect(def).toBeDefined();
    expect(def.id).toBe('velvet_choker');
    expect(def.name).toBe('Iron Collar');
    expect(def.rarity).toBe('boss');
    expect(def.pool).toBe('boss');
    expect(def.classId).toBeUndefined();
    expect(def.lockedEquip).toBe(true);
    expect(def.nonScalable).toBe(true);
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('turn_start_energy_card_cap');
    expect(def.valuesByLevel).toEqual([6, 6, 6, 6, 6]);
    expect(getRelicValue(def, 1)).toBe(6);
    expect(getRelicValue(def, 11)).toBe(6);
    expect(formatRelicDescription(def, 1)).toBe(
      'Gain +1 Energy at the start of EVERY turn. You cannot play more than 6 cards per turn.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Gain +1 Energy at the start of EVERY turn. You cannot play more than 6 cards per turn.',
    );
  });

  it('auto-salvages duplicate pickups for +75 Souls instead of merging (nonScalable: true)', () => {
    const def = CONTENT_REGISTRY.relics['velvet_choker'];
    let run = createNewRun('ironclad', 57001, CONTENT_REGISTRY);
    const first = addRelicToState(run, 'velvet_choker', def, CONTENT_REGISTRY);
    expect(first.merged).toBe(false);
    expect(first.newLevel).toBe(1);
    expect(first.autoEquipped).toBe(true);
    expect(first.dismantledForSouls).toBeUndefined();

    const soulsBeforeDup = run.souls;
    const dup = addRelicToState(run, 'velvet_choker', def, CONTENT_REGISTRY);
    expect(dup.merged).toBe(false);
    expect(dup.oldLevel).toBe(1);
    expect(dup.newLevel).toBe(1);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBeforeDup + 75);
    expect(run.relics.find((r) => r.defId === 'velvet_choker')?.copies).toBe(1);

    run.reward = {
      sourceNodeId: 'boss_1',
      soulsGained: 50,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'velvet_choker',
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

  it('auto-equips even when equip slots are full and blocks unequip & dismantle (lockedEquip: true)', () => {
    const def = CONTENT_REGISTRY.relics['velvet_choker'];
    let run = createNewRun('silent', 57002, CONTENT_REGISTRY);
    run.maxRelicEquip = 2;
    run.relics = [
      { defId: 'ring_of_the_snake', copies: 1, equipped: true },
      { defId: 'vajra', copies: 1, equipped: true },
    ];
    const added = addRelicToState(run, 'velvet_choker', def, CONTENT_REGISTRY);
    expect(added.autoEquipped).toBe(true);
    expect(run.relics.find((r) => r.defId === 'velvet_choker')?.equipped).toBe(true);

    const afterToggleNoReg = toggleEquipRelicAction(run, 'velvet_choker');
    expect(afterToggleNoReg.relics.find((r) => r.defId === 'velvet_choker')?.equipped).toBe(true);
    expect(afterToggleNoReg.toast).toContain('cannot be unequipped');

    const afterToggleWithReg = toggleEquipRelicAction(run, 'velvet_choker', CONTENT_REGISTRY);
    expect(afterToggleWithReg.relics.find((r) => r.defId === 'velvet_choker')?.equipped).toBe(true);

    const soulsBefore = afterToggleNoReg.souls;
    const afterDismantle = dismantleRelicAction(afterToggleNoReg, 'velvet_choker', CONTENT_REGISTRY);
    expect(afterDismantle.relics.some((r) => r.defId === 'velvet_choker')).toBe(true);
    expect(afterDismantle.souls).toBe(soulsBefore);

    afterDismantle.relics.find((r) => r.defId === 'velvet_choker')!.equipped = false;
    const afterForcedDismantle = dismantleRelicAction(afterDismantle, 'velvet_choker');
    expect(afterForcedDismantle.relics.some((r) => r.defId === 'velvet_choker')).toBe(true);
    expect(afterForcedDismantle.souls).toBe(soulsBefore);
  });

  it('grants +1 Energy every turn and caps card plays at 6 per turn, rejecting the 7th card in both canPlay and playCard', () => {
    let run = createNewRun('ironclad', 57003, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.attributes.insight = 0;
    run.relics = [{ defId: 'velvet_choker', copies: 1, equipped: true }];
    run.deck = makeDummyCards('vc_atk', 14, 'ic_anger');

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(run.combat!.turn).toBe(1);
    expect(run.combat!.energy).toBe(run.combat!.maxEnergy + 1);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'velvet_choker',
      ),
    ).toBe(true);

    for (const enemy of run.combat!.enemies) {
      enemy.maxHp = 500;
      enemy.hp = 500;
    }
    const targetId = run.combat!.enemies[0].uid;

    // Ensure 8 zero-cost cards are in hand so Energy is not the limiting factor
    run.combat!.hand = makeDummyCards('vc_h1', 8, 'ic_flex');
    for (let i = 0; i < 6; i++) {
      const nextCard = run.combat!.hand[0];
      expect(isCardPlayableInCombat(run.combat!, nextCard, CONTENT_REGISTRY, run)).toBe(true);
      run = playCardAction(run, nextCard.uid, undefined, CONTENT_REGISTRY);
      expect(run.combat!.cardsPlayedThisTurn).toBe(i + 1);
    }

    // 7th card must be rejected by both isCardPlayableInCombat and playCardAction / playCardInCombat
    const seventhCard = run.combat!.hand[0];
    expect(run.combat!.cardsPlayedThisTurn).toBe(6);
    expect(run.combat!.energy).toBe(run.combat!.maxEnergy + 1);
    expect(isCardPlayableInCombat(run.combat!, seventhCard, CONTENT_REGISTRY, run)).toBe(false);

    const handBeforeReject = run.combat!.hand.length;
    const energyBeforeReject = run.combat!.energy;
    const afterRejectedAction = playCardAction(run, seventhCard.uid, targetId, CONTENT_REGISTRY);
    expect(afterRejectedAction.combat!.cardsPlayedThisTurn).toBe(6);
    expect(afterRejectedAction.combat!.hand.length).toBe(handBeforeReject);
    expect(afterRejectedAction.combat!.energy).toBe(energyBeforeReject);

    const directClone = deserializeSave(serializeSave(run))!;
    const afterDirectPlay = playCardInCombat(directClone, seventhCard.uid, targetId, CONTENT_REGISTRY);
    expect(afterDirectPlay.combat!.cardsPlayedThisTurn).toBe(6);
    expect(afterDirectPlay.combat!.hand.length).toBe(handBeforeReject);

    // Next turn resets counter to 0, grants +1 Energy again, and enforces 6-card cap on Turn 2
    run.combat!.vfxQueue = [];
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.cardsPlayedThisTurn).toBe(0);
    expect(run.combat!.energy).toBe(run.combat!.maxEnergy + 1);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'velvet_choker',
      ),
    ).toBe(true);

    run.combat!.hand = makeDummyCards('vc_h2', 7, 'ic_flex');
    for (let i = 0; i < 6; i++) {
      const card = run.combat!.hand[0];
      expect(isCardPlayableInCombat(run.combat!, card, CONTENT_REGISTRY, run)).toBe(true);
      run = playCardAction(run, card.uid, undefined, CONTENT_REGISTRY);
    }
    expect(run.combat!.cardsPlayedThisTurn).toBe(6);
    expect(isCardPlayableInCombat(run.combat!, run.combat!.hand[0], CONTENT_REGISTRY, run)).toBe(
      false,
    );
  });

  it('prevents Havoc and Double Tap from exceeding 6 cards played per turn', () => {
    // Havoc as 6th card must not play the top card of draw pile as a 7th play
    let havocRun = createNewRun('ironclad', 57004, CONTENT_REGISTRY);
    havocRun.hp = 999;
    havocRun.maxHp = 999;
    havocRun.relics = [{ defId: 'velvet_choker', copies: 1, equipped: true }];
    havocRun = moveToNode(havocRun, findAdjacentMinionNode(havocRun), CONTENT_REGISTRY);
    for (const enemy of havocRun.combat!.enemies) {
      enemy.maxHp = 500;
      enemy.hp = 500;
    }
    havocRun.combat!.cardsPlayedThisTurn = 5;
    havocRun.combat!.energy = 3;
    havocRun.combat!.hand = [{ uid: 'vc_havoc', defId: 'ic_havoc', upgrades: 0 }];
    havocRun.combat!.drawPile = [{ uid: 'vc_top_strike', defId: 'ic_strike', upgrades: 0 }];
    const enemyHpBefore = havocRun.combat!.enemies[0].hp;

    havocRun = playCardAction(havocRun, 'vc_havoc', undefined, CONTENT_REGISTRY);
    expect(havocRun.combat!.cardsPlayedThisTurn).toBe(6);
    expect(havocRun.combat!.enemies[0].hp).toBe(enemyHpBefore);
    expect(havocRun.combat!.exhaustPile.some((c) => c.uid === 'vc_top_strike')).toBe(true);

    // Double Tap active on the 6th card must not execute a 7th duplicated play
    let dtRun = createNewRun('ironclad', 57005, CONTENT_REGISTRY);
    dtRun.hp = 999;
    dtRun.maxHp = 999;
    dtRun.attributes.might = 0;
    dtRun.relics = [{ defId: 'velvet_choker', copies: 1, equipped: true }];
    dtRun = moveToNode(dtRun, findAdjacentMinionNode(dtRun), CONTENT_REGISTRY);
    for (const enemy of dtRun.combat!.enemies) {
      enemy.maxHp = 500;
      enemy.hp = 500;
    }
    dtRun.combat!.cardsPlayedThisTurn = 5;
    dtRun.combat!.energy = 3;
    dtRun.combat!.playerStatuses.double_tap = 1;
    dtRun.combat!.hand = [{ uid: 'vc_dt_strike', defId: 'ic_strike', upgrades: 0 }];
    const dtEnemyHpBefore = dtRun.combat!.enemies[0].hp;

    dtRun = playCardAction(
      dtRun,
      'vc_dt_strike',
      dtRun.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(dtRun.combat!.cardsPlayedThisTurn).toBe(6);
    // Only 1 copy of Strike (6 damage) resolved, not 2 copies (12 damage)
    expect(dtEnemyHpBefore - dtRun.combat!.enemies[0].hp).toBe(6);
  });

  it('does not trigger +1 Energy or 6-card cap when unequipped, and persists across save/load', () => {
    let run = createNewRun('ironclad', 57006, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.attributes.insight = 0;
    run.relics = [{ defId: 'velvet_choker', copies: 1, equipped: false }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);

    expect(run.combat!.energy).toBe(run.combat!.maxEnergy);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'velvet_choker',
      ),
    ).toBe(false);

    run.combat!.hand = makeDummyCards('vc_un', 8, 'ic_flex');
    for (let i = 0; i < 7; i++) {
      const card = run.combat!.hand[0];
      expect(isCardPlayableInCombat(run.combat!, card, CONTENT_REGISTRY, run)).toBe(true);
      run = playCardAction(run, card.uid, undefined, CONTENT_REGISTRY);
    }
    expect(run.combat!.cardsPlayedThisTurn).toBe(7);

    const equippedRun = createNewRun('defect', 57007, CONTENT_REGISTRY);
    equippedRun.relics = [{ defId: 'velvet_choker', copies: 1, equipped: true }];
    const reloaded = deserializeSave(serializeSave(equippedRun))!;
    expect(reloaded).not.toBeNull();
    expect(reloaded.relics.find((r) => r.defId === 'velvet_choker')?.equipped).toBe(true);
    const reloadedCombat = moveToNode(reloaded, findAdjacentMinionNode(reloaded), CONTENT_REGISTRY);
    expect(reloadedCombat.combat!.energy).toBe(reloadedCombat.combat!.maxEnergy + 1);
    reloadedCombat.combat!.cardsPlayedThisTurn = 6;
    reloadedCombat.combat!.hand = makeDummyCards('vc_rel', 1, 'ic_flex');
    expect(
      isCardPlayableInCombat(
        reloadedCombat.combat!,
        reloadedCombat.combat!.hand[0],
        CONTENT_REGISTRY,
        reloadedCombat,
      ),
    ).toBe(false);
  });

  it('is universal Boss-only in drop pools (excluded from shops, chests, events, and non-boss combat)', () => {
    for (const clsId of ['ironclad', 'silent']) {
      let shopRun = createNewRun(clsId, 57010, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopRun.map.nodes).find((n) => n.type === 'shop')!;
      shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopRun.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'velvet_choker'),
      ).toBe(false);
    }

    for (let s = 0; s < 15; s++) {
      let chestRun = createNewRun('ironclad', 57020 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestRun.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestRun = interactWithNodeAction(chestRun, chestNode.id, CONTENT_REGISTRY);
        expect(chestRun.reward?.relicDropId).not.toBe('velvet_choker');
      }

      let evRun = createNewRun('ironclad', 57040 + s, CONTENT_REGISTRY, 0, 'dev');
      const evNode = Object.values(evRun.map.nodes).find((n) => n.type === 'event')!;
      evRun.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      evRun.screen = 'event';
      evRun = chooseEventOption(evRun, 'take_relic', CONTENT_REGISTRY);
      expect(evRun.event?.outcomeDetails?.gainedRelicId).not.toBe('velvet_choker');

      let minionRun = createNewRun('ironclad', 57060 + s, CONTENT_REGISTRY);
      minionRun = moveToNode(minionRun, findAdjacentMinionNode(minionRun), CONTENT_REGISTRY);
      for (const e of minionRun.combat!.enemies) e.hp = 0;
      minionRun = endTurnAction(minionRun, CONTENT_REGISTRY);
      expect(minionRun.reward?.relicDropId).not.toBe('velvet_choker');
    }

    let foundInBoss = false;
    for (let s = 0; s < 150; s++) {
      let bossRun = createNewRun('ironclad', 57100 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossRun.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRun.combat!.enemies) e.hp = 0;
      bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
      if (bossRun.reward?.relicDropId === 'velvet_choker') {
        foundInBoss = true;
        break;
      }
    }
    expect(foundInBoss).toBe(true);
  });
});

describe('Busted Crown Relic (`busted_crown`)', () => {
  it('has correct metadata, boss pool, lockedEquip, nonScalable, [2,2,2,2,2], and description', () => {
    const def = CONTENT_REGISTRY.relics['busted_crown'];
    expect(def).toBeDefined();
    expect(def.id).toBe('busted_crown');
    expect(def.name).toBe('Shattered Diadem');
    expect(def.rarity).toBe('boss');
    expect(def.pool).toBe('boss');
    expect(def.classId).toBeUndefined();
    expect(def.lockedEquip).toBe(true);
    expect(def.nonScalable).toBe(true);
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('turn_start_energy_fewer_card_choices');
    expect(def.valuesByLevel).toEqual([2, 2, 2, 2, 2]);
    expect(getRelicValue(def, 1)).toBe(2);
    expect(getRelicValue(def, 11)).toBe(2);
    expect(formatRelicDescription(def, 1)).toBe(
      'Gain +1 Energy at the start of EVERY turn. Card rewards offer 2 fewer choices.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Gain +1 Energy at the start of EVERY turn. Card rewards offer 2 fewer choices.',
    );
  });

  it('auto-salvages duplicate pickups for +75 Souls instead of merging (nonScalable: true)', () => {
    const def = CONTENT_REGISTRY.relics['busted_crown'];
    let run = createNewRun('ironclad', 58001, CONTENT_REGISTRY);
    const first = addRelicToState(run, 'busted_crown', def, CONTENT_REGISTRY);
    expect(first.merged).toBe(false);
    expect(first.newLevel).toBe(1);
    expect(first.autoEquipped).toBe(true);
    expect(first.dismantledForSouls).toBeUndefined();

    const soulsBeforeDup = run.souls;
    const dup = addRelicToState(run, 'busted_crown', def, CONTENT_REGISTRY);
    expect(dup.merged).toBe(false);
    expect(dup.oldLevel).toBe(1);
    expect(dup.newLevel).toBe(1);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBeforeDup + 75);
    expect(run.relics.find((r) => r.defId === 'busted_crown')?.copies).toBe(1);

    run.reward = {
      sourceNodeId: 'boss_1',
      soulsGained: 50,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'busted_crown',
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

  it('auto-equips even when equip slots are full and blocks unequip & dismantle (lockedEquip: true)', () => {
    const def = CONTENT_REGISTRY.relics['busted_crown'];
    let run = createNewRun('silent', 58002, CONTENT_REGISTRY);
    run.maxRelicEquip = 2;
    run.relics = [
      { defId: 'ring_of_the_snake', copies: 1, equipped: true },
      { defId: 'vajra', copies: 1, equipped: true },
    ];
    const added = addRelicToState(run, 'busted_crown', def, CONTENT_REGISTRY);
    expect(added.autoEquipped).toBe(true);
    expect(run.relics.find((r) => r.defId === 'busted_crown')?.equipped).toBe(true);

    const afterToggleNoReg = toggleEquipRelicAction(run, 'busted_crown');
    expect(afterToggleNoReg.relics.find((r) => r.defId === 'busted_crown')?.equipped).toBe(true);
    expect(afterToggleNoReg.toast).toContain('cannot be unequipped');

    const afterToggleWithReg = toggleEquipRelicAction(run, 'busted_crown', CONTENT_REGISTRY);
    expect(afterToggleWithReg.relics.find((r) => r.defId === 'busted_crown')?.equipped).toBe(true);

    const soulsBefore = afterToggleNoReg.souls;
    const afterDismantle = dismantleRelicAction(afterToggleNoReg, 'busted_crown', CONTENT_REGISTRY);
    expect(afterDismantle.relics.some((r) => r.defId === 'busted_crown')).toBe(true);
    expect(afterDismantle.souls).toBe(soulsBefore);

    afterDismantle.relics.find((r) => r.defId === 'busted_crown')!.equipped = false;
    const afterForcedDismantle = dismantleRelicAction(afterDismantle, 'busted_crown');
    expect(afterForcedDismantle.relics.some((r) => r.defId === 'busted_crown')).toBe(true);
    expect(afterForcedDismantle.souls).toBe(soulsBefore);
  });

  it('grants +1 Energy at the start of Turn 1 and subsequent turns in combat', () => {
    let run = createNewRun('ironclad', 58003, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.attributes.insight = 0;
    run.relics = [{ defId: 'busted_crown', copies: 1, equipped: true }];
    run.deck = makeDummyCards('bc_atk', 12, 'ic_strike');

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(run.combat!.turn).toBe(1);
    expect(run.combat!.energy).toBe(run.combat!.maxEnergy + 1);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'busted_crown',
      ),
    ).toBe(true);

    for (const enemy of run.combat!.enemies) {
      enemy.maxHp = 500;
      enemy.hp = 500;
    }

    run.combat!.vfxQueue = [];
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.energy).toBe(run.combat!.maxEnergy + 1);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'busted_crown',
      ),
    ).toBe(true);
  });

  it('reduces card reward choices by 2 (min 1) and composes cleanly with Question Card across combat, chests, and Dream Catcher', () => {
    const baseRun = createNewRun('ironclad', 58004, CONTENT_REGISTRY, 0, 'dev');
    baseRun.relics = [{ defId: 'busted_crown', copies: 1, equipped: true }];
    expect(getCardRewardChoiceCount(baseRun, CONTENT_REGISTRY)).toBe(1);
    expect(getCardRewardChoiceCount(baseRun)).toBe(1);
    // Minimum 1 even when baseChoices is 2 or 1
    expect(getCardRewardChoiceCount(baseRun, CONTENT_REGISTRY, 2)).toBe(1);
    expect(getCardRewardChoiceCount(baseRun, CONTENT_REGISTRY, 1)).toBe(1);

    // Composition with Question Card in either relic order: 3 + 1 - 2 = 2
    baseRun.relics = [
      { defId: 'busted_crown', copies: 1, equipped: true },
      { defId: 'question_card', copies: 1, equipped: true },
    ];
    expect(getCardRewardChoiceCount(baseRun, CONTENT_REGISTRY)).toBe(2);
    baseRun.relics.reverse();
    expect(getCardRewardChoiceCount(baseRun, CONTENT_REGISTRY)).toBe(2);

    // 1. Elite combat reward: 1 choice with Busted Crown alone, 2 with Question Card
    let eliteSolo = createNewRun('ironclad', 58005, CONTENT_REGISTRY, 0, 'dev');
    eliteSolo.relics = [{ defId: 'busted_crown', copies: 1, equipped: true }];
    const eliteNode1 = Object.values(eliteSolo.map.nodes).find((n) => n.type === 'elite')!;
    eliteSolo = interactWithNodeAction(eliteSolo, eliteNode1.id, CONTENT_REGISTRY);
    for (const e of eliteSolo.combat!.enemies) e.hp = 0;
    eliteSolo = endTurnAction(eliteSolo, CONTENT_REGISTRY);
    expect(eliteSolo.reward!.cardChoices).toHaveLength(1);

    let eliteCombo = createNewRun('ironclad', 58006, CONTENT_REGISTRY, 0, 'dev');
    eliteCombo.relics = [
      { defId: 'busted_crown', copies: 1, equipped: true },
      { defId: 'question_card', copies: 1, equipped: true },
    ];
    const eliteNode2 = Object.values(eliteCombo.map.nodes).find((n) => n.type === 'elite')!;
    eliteCombo = interactWithNodeAction(eliteCombo, eliteNode2.id, CONTENT_REGISTRY);
    for (const e of eliteCombo.combat!.enemies) e.hp = 0;
    eliteCombo = endTurnAction(eliteCombo, CONTENT_REGISTRY);
    expect(eliteCombo.reward!.cardChoices).toHaveLength(2);

    // 2. Treasure chest reward: 1 choice alone, 2 with Question Card
    let chestSolo = createNewRun('ironclad', 58007, CONTENT_REGISTRY, 0, 'dev');
    chestSolo.relics = [{ defId: 'busted_crown', copies: 1, equipped: true }];
    const chestNode1 = Object.values(chestSolo.map.nodes).find((n) => n.type === 'treasure')!;
    chestSolo = interactWithNodeAction(chestSolo, chestNode1.id, CONTENT_REGISTRY);
    expect(chestSolo.reward!.cardChoices).toHaveLength(1);

    let chestCombo = createNewRun('ironclad', 58008, CONTENT_REGISTRY, 0, 'dev');
    chestCombo.relics = [
      { defId: 'question_card', copies: 1, equipped: true },
      { defId: 'busted_crown', copies: 1, equipped: true },
    ];
    const chestNode2 = Object.values(chestCombo.map.nodes).find((n) => n.type === 'treasure')!;
    chestCombo = interactWithNodeAction(chestCombo, chestNode2.id, CONTENT_REGISTRY);
    expect(chestCombo.reward!.cardChoices).toHaveLength(2);

    // 3. Dream Catcher Bonfire rest reward: 1 choice alone, 2 with Question Card
    let dcSolo = createNewRun('ironclad', 58009, CONTENT_REGISTRY);
    dcSolo.relics = [
      { defId: 'busted_crown', copies: 1, equipped: true },
      { defId: 'dream_catcher', copies: 1, equipped: true },
    ];
    dcSolo = restAtBonfire(dcSolo, CONTENT_REGISTRY);
    expect(dcSolo.reward!.cardChoices).toHaveLength(1);

    let dcCombo = createNewRun('ironclad', 58010, CONTENT_REGISTRY);
    dcCombo.relics = [
      { defId: 'busted_crown', copies: 1, equipped: true },
      { defId: 'question_card', copies: 1, equipped: true },
      { defId: 'dream_catcher', copies: 1, equipped: true },
    ];
    dcCombo = restAtBonfire(dcCombo, CONTENT_REGISTRY);
    expect(dcCombo.reward!.cardChoices).toHaveLength(2);
  });

  it('does not trigger +1 Energy or reduce card choices when unequipped, and persists across save/load', () => {
    let run = createNewRun('ironclad', 58011, CONTENT_REGISTRY, 0, 'dev');
    run.hp = 999;
    run.maxHp = 999;
    run.attributes.insight = 0;
    run.relics = [{ defId: 'busted_crown', copies: 1, equipped: false }];
    expect(getCardRewardChoiceCount(run, CONTENT_REGISTRY)).toBe(3);

    const chestNode = Object.values(run.map.nodes).find((n) => n.type === 'treasure')!;
    const chestRun = interactWithNodeAction(run, chestNode.id, CONTENT_REGISTRY);
    expect(chestRun.reward!.cardChoices).toHaveLength(3);

    const combatRun = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(combatRun.combat!.energy).toBe(combatRun.combat!.maxEnergy);
    expect(
      combatRun.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'busted_crown',
      ),
    ).toBe(false);

    const equippedRun = createNewRun('defect', 58012, CONTENT_REGISTRY, 0, 'dev');
    equippedRun.relics = [{ defId: 'busted_crown', copies: 1, equipped: true }];
    const reloaded = deserializeSave(serializeSave(equippedRun))!;
    expect(reloaded).not.toBeNull();
    expect(reloaded.relics.find((r) => r.defId === 'busted_crown')?.equipped).toBe(true);
    expect(getCardRewardChoiceCount(reloaded, CONTENT_REGISTRY)).toBe(1);
    const reloadedCombat = moveToNode(reloaded, findAdjacentMinionNode(reloaded), CONTENT_REGISTRY);
    expect(reloadedCombat.combat!.energy).toBe(reloadedCombat.combat!.maxEnergy + 1);
  });

  it('is universal Boss-only in drop pools (excluded from shops, chests, events, and non-boss combat)', () => {
    for (const clsId of ['ironclad', 'silent']) {
      let shopRun = createNewRun(clsId, 58020, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopRun.map.nodes).find((n) => n.type === 'shop')!;
      shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopRun.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'busted_crown'),
      ).toBe(false);
    }

    for (let s = 0; s < 15; s++) {
      let chestRun = createNewRun('ironclad', 58030 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestRun.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestRun = interactWithNodeAction(chestRun, chestNode.id, CONTENT_REGISTRY);
        expect(chestRun.reward?.relicDropId).not.toBe('busted_crown');
      }

      let evRun = createNewRun('ironclad', 58050 + s, CONTENT_REGISTRY, 0, 'dev');
      const evNode = Object.values(evRun.map.nodes).find((n) => n.type === 'event')!;
      evRun.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      evRun.screen = 'event';
      evRun = chooseEventOption(evRun, 'take_relic', CONTENT_REGISTRY);
      expect(evRun.event?.outcomeDetails?.gainedRelicId).not.toBe('busted_crown');

      let minionRun = createNewRun('ironclad', 58070 + s, CONTENT_REGISTRY);
      minionRun = moveToNode(minionRun, findAdjacentMinionNode(minionRun), CONTENT_REGISTRY);
      for (const e of minionRun.combat!.enemies) e.hp = 0;
      minionRun = endTurnAction(minionRun, CONTENT_REGISTRY);
      expect(minionRun.reward?.relicDropId).not.toBe('busted_crown');
    }

    let foundInBoss = false;
    for (let s = 0; s < 150; s++) {
      let bossRun = createNewRun('ironclad', 58100 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossRun.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRun.combat!.enemies) e.hp = 0;
      bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
      if (bossRun.reward?.relicDropId === 'busted_crown') {
        foundInBoss = true;
        break;
      }
    }
    expect(foundInBoss).toBe(true);
  });
});

describe('Snecko Eye Relic (`snecko_eye`)', () => {
  it('has correct metadata, boss pool, lockedEquip, nonScalable, [2,2,2,2,2], and description', () => {
    const def = CONTENT_REGISTRY.relics['snecko_eye'];
    expect(def).toBeDefined();
    expect(def.id).toBe('snecko_eye');
    expect(def.name).toBe('Basilisk Lens');
    expect(def.rarity).toBe('boss');
    expect(def.pool).toBe('boss');
    expect(def.classId).toBeUndefined();
    expect(def.lockedEquip).toBe(true);
    expect(def.nonScalable).toBe(true);
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('turn_start_draw');
    expect(def.valuesByLevel).toEqual([2, 2, 2, 2, 2]);
    expect(def.descriptionTemplate).toBe(
      'Draw +{val} additional cards at the start of each turn. Start each combat Confused.',
    );

    expect(formatRelicDescription(def, 1)).toBe(
      'Draw +2 additional cards at the start of each turn. Start each combat Confused.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Draw +2 additional cards at the start of each turn. Start each combat Confused.',
    );
  });

  it('auto-equips locked, cannot be unequipped or dismantled, and salvages duplicates for +75 Souls (nonScalable)', () => {
    const def = CONTENT_REGISTRY.relics['snecko_eye'];
    let run = createNewRun('ironclad', 59001, CONTENT_REGISTRY);
    run.relics = [
      { defId: 'burning_blood', copies: 1, equipped: true },
      { defId: 'anchor', copies: 1, equipped: true },
      { defId: 'vajra', copies: 1, equipped: true },
    ];
    run.maxRelicEquip = 3;

    const addRes = addRelicToState(run, 'snecko_eye', def, CONTENT_REGISTRY);
    expect(addRes.merged).toBe(false);
    expect(addRes.autoEquipped).toBe(true);
    expect(run.relics.find((r) => r.defId === 'snecko_eye')).toEqual({
      defId: 'snecko_eye',
      copies: 1,
      equipped: true,
    });

    const soulsBeforeDup = run.souls;
    const dupRes = addRelicToState(run, 'snecko_eye', def, CONTENT_REGISTRY);
    expect(dupRes.merged).toBe(false);
    expect(dupRes.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBeforeDup + 75);
    expect(run.relics.find((r) => r.defId === 'snecko_eye')?.copies).toBe(1);
    expect(getRelicValue(def, 11)).toBe(2);

    const unequipAttempt = toggleEquipRelicAction(run, 'snecko_eye', CONTENT_REGISTRY);
    expect(unequipAttempt.relics.find((r) => r.defId === 'snecko_eye')?.equipped).toBe(true);
    expect(unequipAttempt.toast).toContain('cannot be unequipped');

    const soulsBeforeDismantle = unequipAttempt.souls;
    const dismantleAttempt = dismantleRelicAction(unequipAttempt, 'snecko_eye', CONTENT_REGISTRY);
    expect(dismantleAttempt.relics.some((r) => r.defId === 'snecko_eye')).toBe(true);
    expect(dismantleAttempt.souls).toBe(soulsBeforeDismantle);
    expect(dismantleAttempt.toast).toContain('cannot be dismantled');
  });

  it('draws +2 cards each turn, applies Confused at combat start, and randomizes drawn card costs to 0..3', () => {
    const seenCosts = new Set<number>();

    for (let s = 0; s < 6; s++) {
      let run = createNewRun('ironclad', 59010 + s, CONTENT_REGISTRY);
      run.hp = 999;
      run.maxHp = 999;
      run.attributes.insight = 0;
      run.deck = makeDummyCards(`se_d_${s}`, 24, 'ic_strike');
      run.relics = [{ defId: 'snecko_eye', copies: 1, equipped: true }];

      run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
      expect(run.screen).toBe('combat');
      for (const e of run.combat!.enemies) {
        e.maxHp = 500;
        e.hp = 500;
      }

      // Turn 1: Confused active, 5 + 2 = 7 cards drawn, each randomized to 0..3
      expect(run.combat!.turn).toBe(1);
      expect(run.combat!.playerStatuses.confused).toBe(1);
      expect(run.combat!.hand).toHaveLength(7);
      expect(
        run.combat!.vfxQueue.some(
          (v) => v.kind === 'relic_proc' && v.relicId === 'snecko_eye',
        ),
      ).toBe(true);
      expect(run.combat!.log.some((l) => l.includes('Basilisk Lens: You are Confused!'))).toBe(true);

      for (const card of run.combat!.hand) {
        expect(card.combatCostOverride).toBeDefined();
        expect([0, 1, 2, 3]).toContain(card.combatCostOverride);
        const effCost = getEffectiveCardCost(
          run.combat!,
          card,
          CONTENT_REGISTRY.cards[card.defId],
          run,
        );
        expect(effCost).toBe(card.combatCostOverride);
        seenCosts.add(effCost);
      }

      // Playing a card spends its randomized cost rather than base cost (1)
      if (s === 0) {
        const playableCard = run.combat!.hand.find(
          (c) =>
            getEffectiveCardCost(run.combat!, c, CONTENT_REGISTRY.cards[c.defId], run) <=
            run.combat!.energy,
        );
        expect(playableCard).toBeDefined();
        const energyBefore = run.combat!.energy;
        const expectedCost = getEffectiveCardCost(
          run.combat!,
          playableCard!,
          CONTENT_REGISTRY.cards[playableCard!.defId],
          run,
        );
        const targetUid = run.combat!.enemies[0].uid;
        run = playCardAction(run, playableCard!.uid, targetUid, CONTENT_REGISTRY);
        expect(run.combat!.energy).toBe(energyBefore - expectedCost);

        // Turn 2: Confused persists, +2 draw again (7 cards), all randomized to 0..3
        run.combat!.vfxQueue = [];
        run = endTurnAction(run, CONTENT_REGISTRY);
        expect(run.combat!.turn).toBe(2);
        expect(run.combat!.playerStatuses.confused).toBe(1);
        expect(run.combat!.hand).toHaveLength(7);
        expect(
          run.combat!.vfxQueue.some(
            (v) => v.kind === 'relic_proc' && v.relicId === 'snecko_eye',
          ),
        ).toBe(true);
        for (const card of run.combat!.hand) {
          expect([0, 1, 2, 3]).toContain(card.combatCostOverride);
          seenCosts.add(card.combatCostOverride!);
        }
      }
    }

    // Over 42+ drawn cards, all four randomized cost outcomes (0, 1, 2, 3) are produced
    expect(seenCosts).toEqual(new Set([0, 1, 2, 3]));
  });

  it('skips X-cost and Unplayable cards, randomizes mid-turn draws, preserves Retained costs, and interacts cleanly with Orange Pellets', () => {
    // 1. X-cost (ic_whirlwind) and Unplayable (wound, regret) are skipped by Confused cost randomization
    let edgeRun = createNewRun('ironclad', 59020, CONTENT_REGISTRY);
    edgeRun.hp = 999;
    edgeRun.maxHp = 999;
    edgeRun.attributes.insight = 0;
    edgeRun.deck = [
      { uid: 'se_x1', defId: 'ic_whirlwind', upgrades: 0 },
      { uid: 'se_u1', defId: 'wound', upgrades: 0 },
      { uid: 'se_u2', defId: 'regret', upgrades: 0 },
      { uid: 'se_ret', defId: 'wa_protect', upgrades: 0 },
      { uid: 'se_s1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'se_d1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'se_s2', defId: 'ic_strike', upgrades: 0 },
      { uid: 'se_mid_draw', defId: 'ic_pommel_strike', upgrades: 0 },
      { uid: 'se_top_draw', defId: 'ic_defend', upgrades: 0 },
    ];
    edgeRun.relics = [{ defId: 'snecko_eye', copies: 1, equipped: true }];

    edgeRun = moveToNode(edgeRun, findAdjacentMinionNode(edgeRun), CONTENT_REGISTRY);
    for (const e of edgeRun.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
    }

    expect(edgeRun.combat!.playerStatuses.confused).toBe(1);

    // Put deterministic cards into hand & drawPile and force mid-turn draw via Pommel Strike
    edgeRun.combat!.hand = [
      { uid: 'se_x1', defId: 'ic_whirlwind', upgrades: 0 },
      { uid: 'se_u1', defId: 'wound', upgrades: 0 },
      { uid: 'se_u2', defId: 'regret', upgrades: 0 },
      { uid: 'se_ret', defId: 'wa_protect', upgrades: 0, combatCostOverride: 0 },
      { uid: 'se_mid_draw', defId: 'ic_pommel_strike', upgrades: 0, combatCostOverride: 1 },
    ];
    edgeRun.combat!.drawPile = [
      // Bottom of drawPile, popped in order: top is last element
      { uid: 'se_n3', defId: 'ic_strike', upgrades: 0 },
      { uid: 'se_n2', defId: 'ic_defend', upgrades: 0 },
      { uid: 'se_n1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'se_top_u', defId: 'wound', upgrades: 0 },
      { uid: 'se_top_x', defId: 'ic_whirlwind', upgrades: 0 },
      { uid: 'se_top_play', defId: 'ic_defend', upgrades: 0 },
    ];
    edgeRun.combat!.energy = 3;

    // Play Pommel Strike to draw se_top_play mid-turn -> randomized 0..3
    edgeRun = playCardAction(
      edgeRun,
      'se_mid_draw',
      edgeRun.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    const midDrawn = edgeRun.combat!.hand.find((c) => c.uid === 'se_top_play')!;
    expect(midDrawn).toBeDefined();
    expect([0, 1, 2, 3]).toContain(midDrawn.combatCostOverride);

    // Retained wa_protect keeps its randomized cost (0) across endTurnAction into Turn 2
    // while newly drawn X-cost (se_top_x) and Unplayable (se_top_u) on Turn 2 are NOT given combatCostOverride
    edgeRun = endTurnAction(edgeRun, CONTENT_REGISTRY);
    const retained = edgeRun.combat!.hand.find((c) => c.uid === 'se_ret')!;
    expect(retained).toBeDefined();
    expect(retained.combatCostOverride).toBe(0);
    expect(
      getEffectiveCardCost(edgeRun.combat!, retained, CONTENT_REGISTRY.cards['wa_protect'], edgeRun),
    ).toBe(0);

    const drawnX = edgeRun.combat!.hand.find((c) => c.uid === 'se_top_x');
    if (drawnX) {
      expect(drawnX.combatCostOverride).toBeUndefined();
      expect(
        getEffectiveCardCost(edgeRun.combat!, drawnX, CONTENT_REGISTRY.cards['ic_whirlwind'], edgeRun),
      ).toBe(0);
    }
    const drawnUnplayable = edgeRun.combat!.hand.find((c) => c.uid === 'se_top_u');
    if (drawnUnplayable) {
      expect(drawnUnplayable.combatCostOverride).toBeUndefined();
    }

    // 2. Orange Pellets cleanses Confused; Snecko Eye still draws +2 next turn without randomizing new draws
    let pelletsRun = createNewRun('ironclad', 59021, CONTENT_REGISTRY);
    pelletsRun.hp = 999;
    pelletsRun.maxHp = 999;
    pelletsRun.attributes.insight = 0;
    pelletsRun.deck = makeDummyCards('se_pel', 20, 'ic_strike');
    pelletsRun.relics = [
      { defId: 'snecko_eye', copies: 1, equipped: true },
      { defId: 'orange_pellets', copies: 1, equipped: true },
    ];
    pelletsRun = moveToNode(pelletsRun, findAdjacentMinionNode(pelletsRun), CONTENT_REGISTRY);
    for (const e of pelletsRun.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
    }
    expect(pelletsRun.combat!.playerStatuses.confused).toBe(1);
    pelletsRun.combat!.energy = 10;
    pelletsRun.combat!.hand = [
      { uid: 'pel_a', defId: 'ic_strike', upgrades: 0, combatCostOverride: 1 },
      { uid: 'pel_s', defId: 'ic_defend', upgrades: 0, combatCostOverride: 1 },
      { uid: 'pel_p', defId: 'ic_inflame', upgrades: 0, combatCostOverride: 1 },
    ];
    pelletsRun.combat!.drawPile = makeDummyCards('pel_next', 10, 'ic_defend');
    pelletsRun = playCardAction(
      pelletsRun,
      'pel_a',
      pelletsRun.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    pelletsRun = playCardAction(pelletsRun, 'pel_s', undefined, CONTENT_REGISTRY);
    pelletsRun = playCardAction(pelletsRun, 'pel_p', undefined, CONTENT_REGISTRY);

    expect(pelletsRun.combat!.playerStatuses.confused).toBeUndefined();

    // Next turn: Snecko Eye still draws +2 (7 cards total), none newly randomized
    pelletsRun = endTurnAction(pelletsRun, CONTENT_REGISTRY);
    expect(pelletsRun.combat!.hand).toHaveLength(7);
    for (const card of pelletsRun.combat!.hand) {
      expect(card.combatCostOverride).toBeUndefined();
      expect(
        getEffectiveCardCost(
          pelletsRun.combat!,
          card,
          CONTENT_REGISTRY.cards[card.defId],
          pelletsRun,
        ),
      ).toBe(1);
    }
  });

  it('does not trigger when unequipped, respects MAX_HAND=10, and persists across save/load', () => {
    let run = createNewRun('ironclad', 59030, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.attributes.insight = 0;
    run.deck = makeDummyCards('se_un', 20, 'ic_strike');
    run.relics = [{ defId: 'snecko_eye', copies: 1, equipped: false }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);

    expect(run.combat!.playerStatuses.confused).toBeUndefined();
    expect(run.combat!.hand).toHaveLength(5);
    for (const card of run.combat!.hand) {
      expect(card.combatCostOverride).toBeUndefined();
    }
    expect(
      run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'snecko_eye'),
    ).toBe(false);

    // MAX_HAND=10 cap respected when retaining 9 cards into Turn 2 with Snecko Eye
    let capRun = createNewRun('ironclad', 59032, CONTENT_REGISTRY);
    capRun.hp = 999;
    capRun.maxHp = 999;
    capRun.attributes.insight = 0;
    capRun.deck = makeDummyCards('se_cap', 20, 'wa_protect');
    capRun.relics = [{ defId: 'snecko_eye', copies: 1, equipped: true }];
    capRun = moveToNode(capRun, findAdjacentMinionNode(capRun), CONTENT_REGISTRY);
    for (const e of capRun.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
    }
    expect(capRun.combat!.hand).toHaveLength(7);
    capRun = endTurnAction(capRun, CONTENT_REGISTRY);
    expect(capRun.combat!.hand).toHaveLength(10);

    // Save/load preserves equipped Snecko Eye, Confused status, and randomized hand costs
    let equippedRun = createNewRun('defect', 59031, CONTENT_REGISTRY);
    equippedRun.hp = 999;
    equippedRun.maxHp = 999;
    equippedRun.attributes.insight = 0;
    equippedRun.deck = makeDummyCards('se_rel', 20, 'ic_strike');
    equippedRun.relics = [{ defId: 'snecko_eye', copies: 1, equipped: true }];
    equippedRun = moveToNode(equippedRun, findAdjacentMinionNode(equippedRun), CONTENT_REGISTRY);

    const expectedHandCosts = equippedRun.combat!.hand.map((c) => c.combatCostOverride);
    const reloaded = deserializeSave(serializeSave(equippedRun))!;
    expect(reloaded).not.toBeNull();
    expect(reloaded.relics.find((r) => r.defId === 'snecko_eye')?.equipped).toBe(true);
    expect(reloaded.combat!.playerStatuses.confused).toBe(1);
    expect(reloaded.combat!.hand).toHaveLength(7);
    expect(reloaded.combat!.hand.map((c) => c.combatCostOverride)).toEqual(expectedHandCosts);
  });

  it('is universal Boss-only in drop pools (excluded from shops, chests, events, and non-boss combat)', () => {
    for (const clsId of ['ironclad', 'silent']) {
      let shopRun = createNewRun(clsId, 59040, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopRun.map.nodes).find((n) => n.type === 'shop')!;
      shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopRun.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'snecko_eye'),
      ).toBe(false);
    }

    for (let s = 0; s < 15; s++) {
      let chestRun = createNewRun('ironclad', 59050 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestRun.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestRun = interactWithNodeAction(chestRun, chestNode.id, CONTENT_REGISTRY);
        expect(chestRun.reward?.relicDropId).not.toBe('snecko_eye');
      }

      let evRun = createNewRun('ironclad', 59070 + s, CONTENT_REGISTRY, 0, 'dev');
      const evNode = Object.values(evRun.map.nodes).find((n) => n.type === 'event')!;
      evRun.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      evRun.screen = 'event';
      evRun = chooseEventOption(evRun, 'take_relic', CONTENT_REGISTRY);
      expect(evRun.event?.outcomeDetails?.gainedRelicId).not.toBe('snecko_eye');

      let minionRun = createNewRun('ironclad', 59090 + s, CONTENT_REGISTRY);
      minionRun = moveToNode(minionRun, findAdjacentMinionNode(minionRun), CONTENT_REGISTRY);
      for (const e of minionRun.combat!.enemies) e.hp = 0;
      minionRun = endTurnAction(minionRun, CONTENT_REGISTRY);
      expect(minionRun.reward?.relicDropId).not.toBe('snecko_eye');
    }

    let foundInBoss = false;
    for (let s = 0; s < 150; s++) {
      let bossRun = createNewRun('ironclad', 59120 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossRun.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRun.combat!.enemies) e.hp = 0;
      bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
      if (bossRun.reward?.relicDropId === 'snecko_eye') {
        foundInBoss = true;
        break;
      }
    }
    expect(foundInBoss).toBe(true);
  });
});

describe('Runic Pyramid Relic (`runic_pyramid`)', () => {
  it('has correct Boss metadata, nonScalable config, and duplicate auto-salvage (+75 Souls)', () => {
    const def = CONTENT_REGISTRY.relics['runic_pyramid'];
    expect(def).toBeDefined();
    expect(def.id).toBe('runic_pyramid');
    expect(def.name).toBe('Obsidian Tetrahedron');
    expect(def.rarity).toBe('boss');
    expect(def.pool).toBe('boss');
    expect(def.classId).toBeUndefined();
    expect(def.lockedEquip).toBeFalsy();
    expect(def.nonScalable).toBe(true);
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('no_discard_end_of_turn');
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(formatRelicDescription(def, 1)).toBe(
      'At the end of your turn, you no longer discard your hand.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'At the end of your turn, you no longer discard your hand.',
    );

    let run = createNewRun('ironclad', 60001, CONTENT_REGISTRY);
    const soulsBefore = run.souls;
    const first = addRelicToState(run, 'runic_pyramid', def, CONTENT_REGISTRY);
    expect(first.merged).toBe(false);
    expect(first.newLevel).toBe(1);
    expect(first.autoEquipped).toBe(true);

    const dup = addRelicToState(run, 'runic_pyramid', def, CONTENT_REGISTRY);
    expect(dup.merged).toBe(false);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBefore + 75);
    expect(run.relics.find((r) => r.defId === 'runic_pyramid')?.copies).toBe(1);

    // Can be unequipped, re-equipped, and dismantled when unequipped (not lockedEquip)
    run = toggleEquipRelicAction(run, 'runic_pyramid', CONTENT_REGISTRY);
    expect(run.relics.find((r) => r.defId === 'runic_pyramid')?.equipped).toBe(false);
    run = toggleEquipRelicAction(run, 'runic_pyramid', CONTENT_REGISTRY);
    expect(run.relics.find((r) => r.defId === 'runic_pyramid')?.equipped).toBe(true);
    run = toggleEquipRelicAction(run, 'runic_pyramid', CONTENT_REGISTRY);
    run = dismantleRelicAction(run, 'runic_pyramid', CONTENT_REGISTRY);
    expect(run.relics.some((r) => r.defId === 'runic_pyramid')).toBe(false);
  });

  it('keeps non-Ethereal cards in hand at end of turn while Ethereal cards still Exhaust and Burn/Regret/Doubt still fire', () => {
    let run = createNewRun('ironclad', 60010, CONTENT_REGISTRY);
    run.hp = 100;
    run.maxHp = 100;
    run.attributes.insight = 0;
    run.relics = [{ defId: 'runic_pyramid', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    for (const e of run.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
    }

    run.combat!.block = 0;
    run.combat!.drawPile = makeDummyCards('rp_draw', 5, 'ic_defend');
    run.combat!.discardPile = [];
    run.combat!.exhaustPile = [];
    run.combat!.hand = [
      { uid: 'rp_atk', defId: 'ic_strike', upgrades: 0, turnCostOverride: 0 },
      { uid: 'rp_skl', defId: 'ic_defend', upgrades: 0 },
      { uid: 'rp_sot', defId: 'wa_sands_of_time', upgrades: 0 },
      { uid: 'rp_eth_dazed', defId: 'dazed', upgrades: 0 },
      { uid: 'rp_eth_carnage', defId: 'ic_carnage', upgrades: 0 },
      { uid: 'rp_burn', defId: 'burn', upgrades: 0 },
      { uid: 'rp_regret', defId: 'regret', upgrades: 0 },
      { uid: 'rp_doubt', defId: 'doubt', upgrades: 0 },
    ];

    const hpBefore = run.hp;
    // Use beginEnemyTurnAction to verify end-of-turn cleanup directly before enemy attack
    const afterEndCleanup = beginEnemyTurnAction(run, CONTENT_REGISTRY);
    const combat = afterEndCleanup.combat!;

    // Burn (2 dmg) + Regret (8 cards in hand = 8 HP loss) = 10 HP lost
    expect(afterEndCleanup.hp).toBe(hpBefore - 10);
    // Doubt applied 1 Weak
    expect(combat.playerStatuses.weak).toBe(1);

    // Non-Ethereal cards (including Burn, Regret, Doubt, Strike, Defend, Sands of Time) remain in hand
    expect(combat.hand.map((c) => c.uid)).toEqual([
      'rp_atk',
      'rp_skl',
      'rp_sot',
      'rp_burn',
      'rp_regret',
      'rp_doubt',
    ]);
    // Nothing moved to discardPile
    expect(combat.discardPile).toHaveLength(0);
    // Ethereal cards Exhausted
    expect(combat.exhaustPile.map((c) => c.uid)).toEqual(['rp_eth_dazed', 'rp_eth_carnage']);
    // Turn-only cost override cleared even on kept cards
    expect(combat.hand.find((c) => c.uid === 'rp_atk')?.turnCostOverride).toBeUndefined();
    // Sands of Time still lowers cost by 1 via Retain
    expect(combat.hand.find((c) => c.uid === 'rp_sot')?.combatCostDelta).toBe(-1);
    // VFX proc emitted
    expect(
      combat.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'runic_pyramid'),
    ).toBe(true);
  });

  it('respects MAX_HAND=10 cap on Turn 2 draw and keeps Burn firing on subsequent turns', () => {
    let run = createNewRun('ironclad', 60020, CONTENT_REGISTRY);
    run.hp = 200;
    run.maxHp = 200;
    run.attributes.insight = 0;
    run.relics = [{ defId: 'runic_pyramid', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    for (const e of run.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend' };
    }

    run.combat!.block = 0;
    run.combat!.drawPile = makeDummyCards('rp_cap_draw', 6, 'ic_defend');
    run.combat!.discardPile = [];
    run.combat!.hand = [
      ...makeDummyCards('rp_keep', 7, 'ic_strike'),
      { uid: 'rp_burn2', defId: 'burn', upgrades: 0 },
    ]; // 8 non-Ethereal cards in hand

    run = endTurnAction(run, CONTENT_REGISTRY);
    // Burn dealt 2 damage on Turn 1 end; hand had 8 cards -> Turn 2 draws only 2 cards up to MAX_HAND=10
    expect(run.hp).toBe(198);
    expect(run.combat!.hand).toHaveLength(10);
    expect(run.combat!.drawPile).toHaveLength(4);
    expect(run.combat!.discardPile).toHaveLength(0);

    // Ending Turn 2 without playing Burn deals another 2 damage and still keeps hand
    for (const e of run.combat!.enemies) {
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend' };
    }
    run.combat!.block = 0;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.hp).toBe(196);
    expect(run.combat!.hand).toHaveLength(10);
  });

  it('does NOT keep non-Retain cards when unequipped and preserves state across save/load', () => {
    let run = createNewRun('ironclad', 60030, CONTENT_REGISTRY);
    run.hp = 200;
    run.maxHp = 200;
    run.attributes.insight = 0;
    run.relics = [{ defId: 'runic_pyramid', copies: 1, equipped: false }];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    for (const e of run.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
    }

    run.combat!.hand = [
      { uid: 'rp_off_atk', defId: 'ic_strike', upgrades: 0 },
      { uid: 'rp_off_eth', defId: 'dazed', upgrades: 0 },
      { uid: 'rp_off_ret', defId: 'wa_sands_of_time', upgrades: 0 },
    ];
    run.combat!.discardPile = [];
    run.combat!.exhaustPile = [];
    run.combat!.vfxQueue = [];

    run = beginEnemyTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.hand.map((c) => c.uid)).toEqual(['rp_off_ret']);
    expect(run.combat!.discardPile.map((c) => c.uid)).toEqual(['rp_off_atk']);
    expect(run.combat!.exhaustPile.map((c) => c.uid)).toEqual(['rp_off_eth']);
    expect(
      run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'runic_pyramid'),
    ).toBe(false);

    // Save/load preserves equipped Runic Pyramid and retained hand
    let savedRun = createNewRun('silent', 60031, CONTENT_REGISTRY);
    savedRun.hp = 200;
    savedRun.maxHp = 200;
    savedRun.attributes.insight = 0;
    savedRun.relics = [{ defId: 'runic_pyramid', copies: 1, equipped: true }];
    savedRun = moveToNode(savedRun, findAdjacentMinionNode(savedRun), CONTENT_REGISTRY);
    savedRun.combat!.hand = [
      { uid: 'rp_save1', defId: 'si_strike', upgrades: 0 },
      { uid: 'rp_save2', defId: 'si_defend', upgrades: 0 },
    ];
    savedRun = beginEnemyTurnAction(savedRun, CONTENT_REGISTRY);
    const reloaded = deserializeSave(serializeSave(savedRun))!;
    expect(reloaded).not.toBeNull();
    expect(reloaded.relics.find((r) => r.defId === 'runic_pyramid')?.equipped).toBe(true);
    expect(reloaded.combat!.hand.map((c) => c.uid)).toEqual(['rp_save1', 'rp_save2']);
  });

  it('is universal Boss-only in drop pools (excluded from shops, chests, events, and non-boss combat)', () => {
    for (const clsId of ['ironclad', 'silent']) {
      let shopRun = createNewRun(clsId, 60040, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopRun.map.nodes).find((n) => n.type === 'shop')!;
      shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopRun.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'runic_pyramid'),
      ).toBe(false);
    }

    for (let s = 0; s < 15; s++) {
      let chestRun = createNewRun('ironclad', 60050 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestRun.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestRun = interactWithNodeAction(chestRun, chestNode.id, CONTENT_REGISTRY);
        expect(chestRun.reward?.relicDropId).not.toBe('runic_pyramid');
      }

      let evRun = createNewRun('ironclad', 60070 + s, CONTENT_REGISTRY, 0, 'dev');
      const evNode = Object.values(evRun.map.nodes).find((n) => n.type === 'event')!;
      evRun.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      evRun.screen = 'event';
      evRun = chooseEventOption(evRun, 'take_relic', CONTENT_REGISTRY);
      expect(evRun.event?.outcomeDetails?.gainedRelicId).not.toBe('runic_pyramid');

      let minionRun = createNewRun('ironclad', 60090 + s, CONTENT_REGISTRY);
      minionRun = moveToNode(minionRun, findAdjacentMinionNode(minionRun), CONTENT_REGISTRY);
      for (const e of minionRun.combat!.enemies) e.hp = 0;
      minionRun = endTurnAction(minionRun, CONTENT_REGISTRY);
      expect(minionRun.reward?.relicDropId).not.toBe('runic_pyramid');
    }

    let foundInBoss = false;
    for (let s = 0; s < 150; s++) {
      let bossRun = createNewRun('ironclad', 60120 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossRun.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRun.combat!.enemies) e.hp = 0;
      bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
      if (bossRun.reward?.relicDropId === 'runic_pyramid') {
        foundInBoss = true;
        break;
      }
    }
    expect(foundInBoss).toBe(true);
  });
});


describe('Astrolabe Relic (`astrolabe`)', () => {
  it('has correct Boss metadata, consumableOnPickup flag, and flat [3, 3, 3, 3, 3] valuesByLevel', () => {
    const def = CONTENT_REGISTRY.relics['astrolabe'];
    expect(def).toBeDefined();
    expect(def.id).toBe('astrolabe');
    expect(def.name).toBe('Astrolabe');
    expect(def.rarity).toBe('boss');
    expect(def.pool).toBe('boss');
    expect(def.classId).toBeUndefined();
    expect(def.consumableOnPickup).toBe(true);
    expect(def.hook).toBe('onPickup');
    expect(def.effectKind).toBe('pickup_transform_upgrade');
    expect(def.valuesByLevel).toEqual([3, 3, 3, 3, 3]);
    expect(formatRelicDescription(def, 1)).toBe(
      'Upon pickup, choose 3 non-Curse cards in your deck to Transform and Upgrade.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Upon pickup, choose 3 non-Curse cards in your deck to Transform and Upgrade.',
    );
  });

  it('transforms and upgrades 3 random non-Curse cards into different class-pool cards without occupying a satchel slot across all classes', () => {
    const def = CONTENT_REGISTRY.relics['astrolabe'];
    const classes = ['ironclad', 'silent', 'defect', 'watcher', 'necrobinder', 'regent'];

    for (let i = 0; i < classes.length; i++) {
      const classId = classes[i];
      const expectedArch = getClassArchetype(classId);
      const run = createNewRun(classId, 61000 + i, CONTENT_REGISTRY);
      // Include Ceramic Fish & Molten Egg to verify Transform does NOT trigger add-card hooks
      run.relics = [
        { defId: 'ceramic_fish', copies: 1, equipped: true },
        { defId: 'molten_egg', copies: 1, equipped: true },
      ];
      const soulsBefore = run.souls;
      const beforeDeck = run.deck.map((c) => ({ ...c }));

      const res = addRelicToState(run, 'astrolabe', def, CONTENT_REGISTRY);
      expect(res.consumedOnPickup).toBe(true);
      expect(res.merged).toBe(false);
      expect(res.autoEquipped).toBe(false);
      expect(res.dismantledForSouls).toBeUndefined();
      expect(run.relics.some((r) => r.defId === 'astrolabe')).toBe(false);
      expect(run.relics).toHaveLength(2);
      expect(run.souls).toBe(soulsBefore);
      expect(run.deck).toHaveLength(beforeDeck.length);

      const changedIndices: number[] = [];
      for (let idx = 0; idx < run.deck.length; idx++) {
        const prev = beforeDeck[idx];
        const next = run.deck[idx];
        if (next.uid !== prev.uid) {
          changedIndices.push(idx);
          expect(next.defId).not.toBe(prev.defId);
          expect(next.upgrades).toBe(1);
          const nextDef = CONTENT_REGISTRY.cards[next.defId];
          expect(nextDef).toBeDefined();
          expect(nextDef.archetype).toBe(expectedArch);
          expect(isCardInClassPool(classId, nextDef)).toBe(true);
          expect(nextDef.rarity).not.toBe('starter');
          expect(nextDef.rarity).not.toBe('special');
          expect(nextDef.excludeFromRewards).toBeFalsy();
          expect(nextDef.type).not.toBe('curse');
          expect(nextDef.type).not.toBe('status');
        } else {
          expect(next.defId).toBe(prev.defId);
          expect(next.upgrades).toBe(prev.upgrades);
        }
      }
      expect(changedIndices).toHaveLength(3);
    }
  });

  it('works via claimRelicReward even when satchel is completely full and persists through save/load', () => {
    const reg = CONTENT_REGISTRY;
    let run = createNewRun('ironclad', 61020, reg);
    run.relics = Array.from({ length: run.maxRelicStockpile }, (_, idx) => ({
      defId: `dummy_${idx}`,
      copies: 1,
      equipped: idx < run.maxRelicEquip,
    }));
    const beforeUids = run.deck.map((c) => c.uid);
    run.reward = {
      sourceNodeId: run.currentNodeId,
      soulsGained: 100,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'astrolabe',
      relicClaimed: false,
      relicPouchGained: false,
      isBoss: true,
    };

    run = claimRelicReward(run, reg);
    expect(run.reward!.relicClaimed).toBe(true);
    expect(run.reward!.relicMergeInfo?.dismantledForSouls).toBeUndefined();
    expect(run.relics).toHaveLength(run.maxRelicStockpile);
    expect(run.relics.some((r) => r.defId === 'astrolabe')).toBe(false);
    expect(run.pendingDeckChoice?.kind).toBe('transform_upgrade_cards');
    run = resolveDeckChoiceAction(run, run.pendingDeckChoice!.candidateUids.slice(0, 3), reg);
    expect(run.pendingDeckChoice).toBeNull();

    const transformed = run.deck.filter((c, i) => c.uid !== beforeUids[i]);
    expect(transformed).toHaveLength(3);
    for (const c of transformed) {
      expect(c.upgrades).toBe(1);
    }

    const reloaded = deserializeSave(serializeSave(run))!;
    expect(reloaded).not.toBeNull();
    expect(reloaded.deck).toEqual(run.deck);
  });

  it('handles Curses, fewer than 3 non-Curse cards, empty/curse-only decks, bottled links, and limited pools safely', () => {
    const reg = CONTENT_REGISTRY;
    const def = reg.relics['astrolabe'];

    // 1. Deck with 2 non-Curse cards + 3 Curses: transforms only the 2 non-Curse cards, leaves Curses untouched
    const partialRun = createNewRun('silent', 61030, reg);
    partialRun.relics = [{ defId: 'bottled_flame', copies: 1, equipped: true, bottledCardUid: 'ast_atk' }];
    partialRun.deck = [
      { uid: 'ast_curse_1', defId: 'regret', upgrades: 0 },
      { uid: 'ast_atk', defId: 'si_strike', upgrades: 0 },
      { uid: 'ast_curse_2', defId: 'doubt', upgrades: 0 },
      { uid: 'ast_skl', defId: 'si_defend', upgrades: 0 },
      { uid: 'ast_curse_3', defId: 'pain', upgrades: 0 },
    ];
    const partialRes = addRelicToState(partialRun, 'astrolabe', def, reg);
    expect(partialRes.consumedOnPickup).toBe(true);
    expect(partialRun.deck[0]).toEqual({ uid: 'ast_curse_1', defId: 'regret', upgrades: 0 });
    expect(partialRun.deck[2]).toEqual({ uid: 'ast_curse_2', defId: 'doubt', upgrades: 0 });
    expect(partialRun.deck[4]).toEqual({ uid: 'ast_curse_3', defId: 'pain', upgrades: 0 });
    expect(partialRun.deck[1].uid).not.toBe('ast_atk');
    expect(partialRun.deck[1].defId).not.toBe('si_strike');
    expect(partialRun.deck[1].upgrades).toBe(1);
    expect(partialRun.deck[3].uid).not.toBe('ast_skl');
    expect(partialRun.deck[3].defId).not.toBe('si_defend');
    expect(partialRun.deck[3].upgrades).toBe(1);
    expect(partialRun.relics[0].bottledCardUid).toBeUndefined();

    // 2. Curse-only deck: 0 transformations, no crash
    const curseOnlyRun = createNewRun('ironclad', 61031, reg);
    curseOnlyRun.relics = [];
    curseOnlyRun.deck = [
      { uid: 'only_c1', defId: 'regret', upgrades: 0 },
      { uid: 'only_c2', defId: 'pain', upgrades: 0 },
    ];
    const curseOnlyRes = addRelicToState(curseOnlyRun, 'astrolabe', def, reg);
    expect(curseOnlyRes.consumedOnPickup).toBe(true);
    expect(curseOnlyRun.deck).toEqual([
      { uid: 'only_c1', defId: 'regret', upgrades: 0 },
      { uid: 'only_c2', defId: 'pain', upgrades: 0 },
    ]);

    // 3. Empty deck: no crash
    const emptyRun = createNewRun('ironclad', 61032, reg);
    emptyRun.relics = [];
    emptyRun.deck = [];
    addRelicToState(emptyRun, 'astrolabe', def, reg);
    expect(emptyRun.deck).toEqual([]);

    // 4. Isolated registry: always chooses a different defId when >=2 eligible cards exist
    const twoCardRegistry = {
      ...reg,
      cards: {
        ic_pommel_strike: reg.cards['ic_pommel_strike'],
        ic_shrug_it_off: reg.cards['ic_shrug_it_off'],
      },
    };
    const distinctRun = createNewRun('ironclad', 61033, reg);
    distinctRun.relics = [];
    distinctRun.deck = [
      { uid: 'd1', defId: 'ic_pommel_strike', upgrades: 0 },
      { uid: 'd2', defId: 'ic_shrug_it_off', upgrades: 0 },
    ];
    addRelicToState(distinctRun, 'astrolabe', def, twoCardRegistry);
    expect(distinctRun.deck[0].defId).toBe('ic_shrug_it_off');
    expect(distinctRun.deck[0].upgrades).toBe(1);
    expect(distinctRun.deck[1].defId).toBe('ic_pommel_strike');
    expect(distinctRun.deck[1].upgrades).toBe(1);
  });

  it('does NOT trigger passively when unequipped and is Boss-only in drop pools', () => {
    // Synthetic unequipped instance in satchel does not trigger during combat
    let uneqRun = createNewRun('ironclad', 61040, CONTENT_REGISTRY);
    uneqRun.relics = [{ defId: 'astrolabe', copies: 1, equipped: false }];
    const deckSnapshot = uneqRun.deck.map((c) => ({ ...c }));
    uneqRun = moveToNode(uneqRun, findAdjacentMinionNode(uneqRun), CONTENT_REGISTRY);
    expect(uneqRun.deck).toEqual(deckSnapshot);

    // Excluded from shops, chests, events, and non-boss combat
    for (const clsId of ['ironclad', 'silent']) {
      let shopRun = createNewRun(clsId, 61050, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopRun.map.nodes).find((n) => n.type === 'shop')!;
      shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopRun.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'astrolabe'),
      ).toBe(false);
    }

    for (let s = 0; s < 15; s++) {
      let chestRun = createNewRun('ironclad', 61060 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestRun.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestRun = interactWithNodeAction(chestRun, chestNode.id, CONTENT_REGISTRY);
        expect(chestRun.reward?.relicDropId).not.toBe('astrolabe');
      }

      let evRun = createNewRun('ironclad', 61080 + s, CONTENT_REGISTRY, 0, 'dev');
      const evNode = Object.values(evRun.map.nodes).find((n) => n.type === 'event')!;
      evRun.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      evRun.screen = 'event';
      evRun = chooseEventOption(evRun, 'take_relic', CONTENT_REGISTRY);
      expect(evRun.event?.outcomeDetails?.gainedRelicId).not.toBe('astrolabe');

      let minionRun = createNewRun('ironclad', 61100 + s, CONTENT_REGISTRY);
      minionRun = moveToNode(minionRun, findAdjacentMinionNode(minionRun), CONTENT_REGISTRY);
      for (const e of minionRun.combat!.enemies) e.hp = 0;
      minionRun = endTurnAction(minionRun, CONTENT_REGISTRY);
      expect(minionRun.reward?.relicDropId).not.toBe('astrolabe');
    }

    let foundInBoss = false;
    for (let s = 0; s < 150; s++) {
      let bossRun = createNewRun('ironclad', 61130 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossRun.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRun.combat!.enemies) e.hp = 0;
      bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
      if (bossRun.reward?.relicDropId === 'astrolabe') {
        foundInBoss = true;
        break;
      }
    }
    expect(foundInBoss).toBe(true);
  });
});


describe("Pandora's Box Relic (`pandoras_box`)", () => {
  it('has correct Boss metadata, consumableOnPickup flag, and flat [1, 1, 1, 1, 1] valuesByLevel', () => {
    const def = CONTENT_REGISTRY.relics['pandoras_box'];
    expect(def).toBeDefined();
    expect(def.id).toBe('pandoras_box');
    expect(def.name).toBe("Pandora's Box");
    expect(def.rarity).toBe('boss');
    expect(def.pool).toBe('boss');
    expect(def.classId).toBeUndefined();
    expect(def.consumableOnPickup).toBe(true);
    expect(def.hook).toBe('onPickup');
    expect(def.effectKind).toBe('pickup_transform_starters');
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(formatRelicDescription(def, 1)).toBe(
      'Upon pickup, Transform all basic Starter Strikes and Defends in your deck into random class cards.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Upon pickup, Transform all basic Starter Strikes and Defends in your deck into random class cards.',
    );
  });

  it('transforms all starter Strikes & Defends across all classes into unupgraded random class cards without occupying a satchel slot', () => {
    const def = CONTENT_REGISTRY.relics['pandoras_box'];
    const classes = ['ironclad', 'silent', 'defect', 'watcher', 'necrobinder', 'regent'];

    for (let i = 0; i < classes.length; i++) {
      const classId = classes[i];
      const expectedArch = getClassArchetype(classId);
      const run = createNewRun(classId, 62000 + i, CONTENT_REGISTRY);
      // Include Ceramic Fish & Eggs to verify Transform does NOT trigger add-card hooks
      run.relics = [
        { defId: 'ceramic_fish', copies: 1, equipped: true },
        { defId: 'molten_egg', copies: 1, equipped: true },
        { defId: 'toxic_egg', copies: 1, equipped: true },
        { defId: 'frozen_egg', copies: 1, equipped: true },
      ];
      const soulsBefore = run.souls;
      const beforeDeck = run.deck.map((c) => ({ ...c }));
      const expectedBasicStarterCount = beforeDeck.filter((c) => {
        const cd = CONTENT_REGISTRY.cards[c.defId];
        return (
          cd?.rarity === 'starter' &&
          (c.defId.endsWith('_strike') || c.defId.endsWith('_defend'))
        );
      }).length;
      expect(expectedBasicStarterCount).toBeGreaterThanOrEqual(8);

      const res = addRelicToState(run, 'pandoras_box', def, CONTENT_REGISTRY);
      expect(res.consumedOnPickup).toBe(true);
      expect(res.merged).toBe(false);
      expect(res.autoEquipped).toBe(false);
      expect(res.dismantledForSouls).toBeUndefined();
      expect(run.relics.some((r) => r.defId === 'pandoras_box')).toBe(false);
      expect(run.relics).toHaveLength(4);
      expect(run.souls).toBe(soulsBefore);
      expect(run.deck).toHaveLength(beforeDeck.length);

      let transformedCount = 0;
      for (let idx = 0; idx < run.deck.length; idx++) {
        const prev = beforeDeck[idx];
        const next = run.deck[idx];
        const isBasicStarter =
          prev.defId.endsWith('_strike') || prev.defId.endsWith('_defend');
        if (isBasicStarter) {
          transformedCount++;
          expect(next.uid).not.toBe(prev.uid);
          expect(next.defId).not.toBe(prev.defId);
          expect(next.upgrades).toBe(0);
          const nextDef = CONTENT_REGISTRY.cards[next.defId];
          expect(nextDef).toBeDefined();
          expect(nextDef.archetype).toBe(expectedArch);
          expect(isCardInClassPool(classId, nextDef)).toBe(true);
          expect(nextDef.rarity).not.toBe('starter');
          expect(nextDef.rarity).not.toBe('special');
          expect(nextDef.excludeFromRewards).toBeFalsy();
          expect(nextDef.type).not.toBe('curse');
          expect(nextDef.type).not.toBe('status');
        } else {
          // Unique non-Strike/Defend starter cards (Bash, Survivor, Neutralize, Zap, etc.) stay untouched
          expect(next.uid).toBe(prev.uid);
          expect(next.defId).toBe(prev.defId);
          expect(next.upgrades).toBe(prev.upgrades);
        }
      }
      expect(transformedCount).toBe(expectedBasicStarterCount);
    }
  });

  it('works via claimRelicReward even when satchel is completely full and persists through save/load', () => {
    const reg = CONTENT_REGISTRY;
    let run = createNewRun('ironclad', 62020, reg);
    run.relics = Array.from({ length: run.maxRelicStockpile }, (_, idx) => ({
      defId: `dummy_${idx}`,
      copies: 1,
      equipped: idx < run.maxRelicEquip,
    }));
    const beforeDeck = run.deck.map((c) => ({ ...c }));
    run.reward = {
      sourceNodeId: run.currentNodeId,
      soulsGained: 100,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'pandoras_box',
      relicClaimed: false,
      relicPouchGained: false,
      isBoss: true,
    };

    run = claimRelicReward(run, reg);
    expect(run.reward!.relicClaimed).toBe(true);
    expect(run.reward!.relicMergeInfo?.dismantledForSouls).toBeUndefined();
    expect(run.relics).toHaveLength(run.maxRelicStockpile);
    expect(run.relics.some((r) => r.defId === 'pandoras_box')).toBe(false);

    // Ironclad starts with 5 Strikes + 4 Defends = 9 starter Strikes/Defends, plus 1 Bash
    const transformed = run.deck.filter((c, i) => c.uid !== beforeDeck[i].uid);
    expect(transformed).toHaveLength(9);
    for (const c of transformed) {
      expect(c.upgrades).toBe(0);
    }
    expect(run.deck.some((c) => c.defId === 'ic_bash')).toBe(true);

    const reloaded = deserializeSave(serializeSave(run))!;
    expect(reloaded).not.toBeNull();
    expect(reloaded.deck).toEqual(run.deck);
  });

  it('handles upgraded starter Strikes/Defends (becoming unupgraded), non-starter Strikes, Curses, bottled links, and empty/no-starter decks safely', () => {
    const reg = CONTENT_REGISTRY;
    const def = reg.relics['pandoras_box'];

    // 1. Mixed deck: upgraded ic_strike+, ic_defend+, ic_bash+, non-starter ic_pommel_strike+, and Curse
    const mixedRun = createNewRun('ironclad', 62030, reg);
    mixedRun.relics = [
      { defId: 'bottled_flame', copies: 1, equipped: true, bottledCardUid: 'pb_s1' },
    ];
    mixedRun.deck = [
      { uid: 'pb_s1', defId: 'ic_strike', upgrades: 1 },
      { uid: 'pb_d1', defId: 'ic_defend', upgrades: 1 },
      { uid: 'pb_bash', defId: 'ic_bash', upgrades: 1 },
      { uid: 'pb_pommel', defId: 'ic_pommel_strike', upgrades: 1 },
      { uid: 'pb_curse', defId: 'regret', upgrades: 0 },
    ];
    const mixedRes = addRelicToState(mixedRun, 'pandoras_box', def, reg);
    expect(mixedRes.consumedOnPickup).toBe(true);
    // Basic starter Strike & Defend transformed into unupgraded class cards
    expect(mixedRun.deck[0].uid).not.toBe('pb_s1');
    expect(mixedRun.deck[0].defId).not.toBe('ic_strike');
    expect(mixedRun.deck[0].upgrades).toBe(0);
    expect(mixedRun.deck[1].uid).not.toBe('pb_d1');
    expect(mixedRun.deck[1].defId).not.toBe('ic_defend');
    expect(mixedRun.deck[1].upgrades).toBe(0);
    // Bash, non-starter Pommel Strike, and Curse are untouched
    expect(mixedRun.deck[2]).toEqual({ uid: 'pb_bash', defId: 'ic_bash', upgrades: 1 });
    expect(mixedRun.deck[3]).toEqual({ uid: 'pb_pommel', defId: 'ic_pommel_strike', upgrades: 1 });
    expect(mixedRun.deck[4]).toEqual({ uid: 'pb_curse', defId: 'regret', upgrades: 0 });
    expect(mixedRun.relics[0].bottledCardUid).toBeUndefined();

    // 2. Deck with no starter Strikes/Defends: 0 transformations, no crash
    const noStartersRun = createNewRun('silent', 62031, reg);
    noStartersRun.relics = [];
    noStartersRun.deck = [
      { uid: 'ns_1', defId: 'si_survivor', upgrades: 0 },
      { uid: 'ns_2', defId: 'si_sneaky_strike', upgrades: 0 },
      { uid: 'ns_3', defId: 'regret', upgrades: 0 },
    ];
    const noStartersRes = addRelicToState(noStartersRun, 'pandoras_box', def, reg);
    expect(noStartersRes.consumedOnPickup).toBe(true);
    expect(noStartersRun.deck).toEqual([
      { uid: 'ns_1', defId: 'si_survivor', upgrades: 0 },
      { uid: 'ns_2', defId: 'si_sneaky_strike', upgrades: 0 },
      { uid: 'ns_3', defId: 'regret', upgrades: 0 },
    ]);

    // 3. Empty deck: no crash
    const emptyRun = createNewRun('ironclad', 62032, reg);
    emptyRun.relics = [];
    emptyRun.deck = [];
    addRelicToState(emptyRun, 'pandoras_box', def, reg);
    expect(emptyRun.deck).toEqual([]);
  });

  it('does NOT trigger passively when unequipped and is Boss-only in drop pools', () => {
    // Synthetic unequipped instance in satchel does not trigger during combat
    let uneqRun = createNewRun('ironclad', 62040, CONTENT_REGISTRY);
    uneqRun.relics = [{ defId: 'pandoras_box', copies: 1, equipped: false }];
    const deckSnapshot = uneqRun.deck.map((c) => ({ ...c }));
    uneqRun = moveToNode(uneqRun, findAdjacentMinionNode(uneqRun), CONTENT_REGISTRY);
    expect(uneqRun.deck).toEqual(deckSnapshot);

    // Excluded from shops, chests, events, and non-boss combat
    for (const clsId of ['ironclad', 'silent']) {
      let shopRun = createNewRun(clsId, 62050, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopRun.map.nodes).find((n) => n.type === 'shop')!;
      shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopRun.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'pandoras_box'),
      ).toBe(false);
    }

    for (let s = 0; s < 15; s++) {
      let chestRun = createNewRun('ironclad', 62060 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestRun.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestRun = interactWithNodeAction(chestRun, chestNode.id, CONTENT_REGISTRY);
        expect(chestRun.reward?.relicDropId).not.toBe('pandoras_box');
      }

      let evRun = createNewRun('ironclad', 62080 + s, CONTENT_REGISTRY, 0, 'dev');
      const evNode = Object.values(evRun.map.nodes).find((n) => n.type === 'event')!;
      evRun.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      evRun.screen = 'event';
      evRun = chooseEventOption(evRun, 'take_relic', CONTENT_REGISTRY);
      expect(evRun.event?.outcomeDetails?.gainedRelicId).not.toBe('pandoras_box');

      let minionRun = createNewRun('ironclad', 62100 + s, CONTENT_REGISTRY);
      minionRun = moveToNode(minionRun, findAdjacentMinionNode(minionRun), CONTENT_REGISTRY);
      for (const e of minionRun.combat!.enemies) e.hp = 0;
      minionRun = endTurnAction(minionRun, CONTENT_REGISTRY);
      expect(minionRun.reward?.relicDropId).not.toBe('pandoras_box');
    }

    let foundInBoss = false;
    for (let s = 0; s < 150; s++) {
      let bossRun = createNewRun('ironclad', 62130 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossRun.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRun.combat!.enemies) e.hp = 0;
      bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
      if (bossRun.reward?.relicDropId === 'pandoras_box') {
        foundInBoss = true;
        break;
      }
    }
    expect(foundInBoss).toBe(true);
  });
});

describe('Empty Cage Relic (`empty_cage`)', () => {
  it('has correct Boss metadata, consumableOnPickup flag, flat [2, 2, 2, 2, 2] valuesByLevel, and description formatting', () => {
    const def = CONTENT_REGISTRY.relics['empty_cage'];
    expect(def).toBeDefined();
    expect(def.id).toBe('empty_cage');
    expect(def.name).toBe('Broken Birdcage');
    expect(def.rarity).toBe('boss');
    expect(def.pool).toBe('boss');
    expect(def.classId).toBeUndefined();
    expect(def.consumableOnPickup).toBe(true);
    expect(def.hook).toBe('onPickup');
    expect(def.effectKind).toBe('pickup_remove_cards');
    expect(def.valuesByLevel).toEqual([2, 2, 2, 2, 2]);
    expect(formatRelicDescription(def, 1)).toBe(
      'Upon pickup, choose up to 2 cards to remove from your deck.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Upon pickup, choose up to 2 cards to remove from your deck.',
    );
  });

  it('removes up to 2 lowest-rarity cards prioritizing Curses and Starter Strikes/Defends without occupying a satchel slot', () => {
    const def = CONTENT_REGISTRY.relics['empty_cage'];

    // 1. Curse + unupgraded Starter Strike removed before upgraded Strike, Bash, Common, Uncommon, Rare
    const run = createNewRun('ironclad', 63001, CONTENT_REGISTRY);
    run.relics = [{ defId: 'burning_blood', copies: 1, equipped: true }];
    run.deck = [
      { uid: 'rare_1', defId: 'ic_demon_form', upgrades: 0 },
      { uid: 'strike_upg', defId: 'ic_strike', upgrades: 1 },
      { uid: 'starter_bash', defId: 'ic_bash', upgrades: 0 },
      { uid: 'strike_0', defId: 'ic_strike', upgrades: 0 },
      { uid: 'common_1', defId: 'ic_shrug_it_off', upgrades: 0 },
      { uid: 'curse_1', defId: 'regret', upgrades: 0 },
    ];

    const res = addRelicToState(run, 'empty_cage', def, CONTENT_REGISTRY);
    expect(res.consumedOnPickup).toBe(true);
    expect(res.merged).toBe(false);
    expect(res.autoEquipped).toBe(false);
    expect(res.dismantledForSouls).toBeUndefined();
    expect(run.relics).toEqual([{ defId: 'burning_blood', copies: 1, equipped: true }]);
    expect(run.deck.map((c) => c.uid)).toEqual([
      'rare_1',
      'strike_upg',
      'starter_bash',
      'common_1',
    ]);

    // 2. Works via claimRelicReward even when satchel is completely full and persists through save/load
    let fullSatchelRun = createNewRun('silent', 63002, CONTENT_REGISTRY);
    fullSatchelRun.relics = Array.from({ length: fullSatchelRun.maxRelicStockpile }, (_, idx) => ({
      defId: `dummy_${idx}`,
      copies: 1,
      equipped: idx < fullSatchelRun.maxRelicEquip,
    }));
    const startLen = fullSatchelRun.deck.length;
    fullSatchelRun.reward = {
      sourceNodeId: fullSatchelRun.currentNodeId,
      soulsGained: 100,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'empty_cage',
      relicClaimed: false,
      relicPouchGained: false,
      isBoss: true,
    };

    fullSatchelRun = claimRelicReward(fullSatchelRun, CONTENT_REGISTRY);
    expect(fullSatchelRun.reward!.relicClaimed).toBe(true);
    expect(fullSatchelRun.reward!.relicMergeInfo?.dismantledForSouls).toBeUndefined();
    expect(fullSatchelRun.relics).toHaveLength(fullSatchelRun.maxRelicStockpile);
    expect(fullSatchelRun.relics.some((r) => r.defId === 'empty_cage')).toBe(false);
    expect(fullSatchelRun.pendingDeckChoice?.kind).toBe('remove_cards');
    fullSatchelRun = resolveDeckChoiceAction(
      fullSatchelRun,
      fullSatchelRun.pendingDeckChoice!.candidateUids.slice(0, 2),
      CONTENT_REGISTRY,
    );
    expect(fullSatchelRun.pendingDeckChoice).toBeNull();
    expect(fullSatchelRun.deck).toHaveLength(startLen - 2);

    const reloaded = deserializeSave(serializeSave(fullSatchelRun))!;
    expect(reloaded).not.toBeNull();
    expect(reloaded.deck).toEqual(fullSatchelRun.deck);
  });

  it('never removes necronomicurse, avoids bottled cards if avoidable, and never leaves deck empty when deck <= 2', () => {
    const def = CONTENT_REGISTRY.relics['empty_cage'];

    // 1. Never removes necronomicurse even though curses are normally highest priority
    const necroRun = createNewRun('ironclad', 63010, CONTENT_REGISTRY);
    necroRun.relics = [];
    necroRun.deck = [
      { uid: 'necro_1', defId: 'necronomicurse', upgrades: 0 },
      { uid: 'rare_1', defId: 'ic_demon_form', upgrades: 0 },
      { uid: 'common_1', defId: 'ic_shrug_it_off', upgrades: 0 },
    ];
    addRelicToState(necroRun, 'empty_cage', def, CONTENT_REGISTRY);
    expect(necroRun.deck.map((c) => c.uid)).toEqual(['necro_1']);

    // 2. Deck with only necronomicurse cards: removes nothing
    const onlyNecroRun = createNewRun('ironclad', 63011, CONTENT_REGISTRY);
    onlyNecroRun.relics = [];
    onlyNecroRun.deck = [
      { uid: 'necro_a', defId: 'necronomicurse', upgrades: 0 },
      { uid: 'necro_b', defId: 'necronomicurse', upgrades: 0 },
    ];
    addRelicToState(onlyNecroRun, 'empty_cage', def, CONTENT_REGISTRY);
    expect(onlyNecroRun.deck.map((c) => c.uid)).toEqual(['necro_a', 'necro_b']);

    // 3. Avoids bottled cards when non-bottled cards are available (even if bottled card is lower rarity)
    const bottledRun = createNewRun('ironclad', 63012, CONTENT_REGISTRY);
    bottledRun.relics = [
      { defId: 'bottled_flame', copies: 1, equipped: true, bottledCardUid: 'bottled_strike' },
    ];
    bottledRun.deck = [
      { uid: 'bottled_strike', defId: 'ic_strike', upgrades: 0 },
      { uid: 'uncommon_1', defId: 'ic_inflame', upgrades: 0 },
      { uid: 'common_1', defId: 'ic_shrug_it_off', upgrades: 0 },
    ];
    addRelicToState(bottledRun, 'empty_cage', def, CONTENT_REGISTRY);
    expect(bottledRun.deck.map((c) => c.uid)).toEqual(['bottled_strike']);
    expect(bottledRun.relics[0].bottledCardUid).toBe('bottled_strike');

    // 4. Unavoidable bottled removal clears bottledCardUid cleanly
    const unavoidableBottleRun = createNewRun('ironclad', 63013, CONTENT_REGISTRY);
    unavoidableBottleRun.relics = [
      { defId: 'bottled_flame', copies: 1, equipped: true, bottledCardUid: 'b_atk' },
      { defId: 'bottled_lightning', copies: 1, equipped: true, bottledCardUid: 'b_skl' },
    ];
    unavoidableBottleRun.deck = [
      { uid: 'b_atk', defId: 'ic_strike', upgrades: 0 },
      { uid: 'b_skl', defId: 'ic_defend', upgrades: 0 },
      { uid: 'free_card', defId: 'ic_shrug_it_off', upgrades: 0 },
    ];
    addRelicToState(unavoidableBottleRun, 'empty_cage', def, CONTENT_REGISTRY);
    expect(unavoidableBottleRun.deck.map((c) => c.uid)).toEqual(['b_skl']);
    expect(unavoidableBottleRun.relics[0].bottledCardUid).toBeUndefined();
    expect(unavoidableBottleRun.relics[1].bottledCardUid).toBe('b_skl');

    // 5. Deck of size 2 removes only 1 card; size 1 and 0 remove 0 cards
    const twoCardRun = createNewRun('ironclad', 63014, CONTENT_REGISTRY);
    twoCardRun.relics = [];
    twoCardRun.deck = [
      { uid: 'two_rare', defId: 'ic_demon_form', upgrades: 0 },
      { uid: 'two_strike', defId: 'ic_strike', upgrades: 0 },
    ];
    addRelicToState(twoCardRun, 'empty_cage', def, CONTENT_REGISTRY);
    expect(twoCardRun.deck.map((c) => c.uid)).toEqual(['two_rare']);

    const oneCardRun = createNewRun('ironclad', 63015, CONTENT_REGISTRY);
    oneCardRun.relics = [];
    oneCardRun.deck = [{ uid: 'only_one', defId: 'ic_strike', upgrades: 0 }];
    addRelicToState(oneCardRun, 'empty_cage', def, CONTENT_REGISTRY);
    expect(oneCardRun.deck.map((c) => c.uid)).toEqual(['only_one']);

    const emptyRun = createNewRun('ironclad', 63016, CONTENT_REGISTRY);
    emptyRun.relics = [];
    emptyRun.deck = [];
    addRelicToState(emptyRun, 'empty_cage', def, CONTENT_REGISTRY);
    expect(emptyRun.deck).toEqual([]);
  });

  it('does NOT trigger passively when unequipped and is Boss-only in drop pools', () => {
    let uneqRun = createNewRun('ironclad', 63040, CONTENT_REGISTRY);
    uneqRun.relics = [{ defId: 'empty_cage', copies: 1, equipped: false }];
    const deckSnapshot = uneqRun.deck.map((c) => ({ ...c }));
    uneqRun = moveToNode(uneqRun, findAdjacentMinionNode(uneqRun), CONTENT_REGISTRY);
    expect(uneqRun.deck).toEqual(deckSnapshot);

    for (const clsId of ['ironclad', 'silent']) {
      let shopRun = createNewRun(clsId, 63050, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopRun.map.nodes).find((n) => n.type === 'shop')!;
      shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopRun.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'empty_cage'),
      ).toBe(false);
    }

    for (let s = 0; s < 15; s++) {
      let chestRun = createNewRun('ironclad', 63060 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestRun.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestRun = interactWithNodeAction(chestRun, chestNode.id, CONTENT_REGISTRY);
        expect(chestRun.reward?.relicDropId).not.toBe('empty_cage');
      }

      let evRun = createNewRun('ironclad', 63080 + s, CONTENT_REGISTRY, 0, 'dev');
      const evNode = Object.values(evRun.map.nodes).find((n) => n.type === 'event')!;
      evRun.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      evRun.screen = 'event';
      evRun = chooseEventOption(evRun, 'take_relic', CONTENT_REGISTRY);
      expect(evRun.event?.outcomeDetails?.gainedRelicId).not.toBe('empty_cage');

      let minionRun = createNewRun('ironclad', 63100 + s, CONTENT_REGISTRY);
      minionRun = moveToNode(minionRun, findAdjacentMinionNode(minionRun), CONTENT_REGISTRY);
      for (const e of minionRun.combat!.enemies) e.hp = 0;
      minionRun = endTurnAction(minionRun, CONTENT_REGISTRY);
      expect(minionRun.reward?.relicDropId).not.toBe('empty_cage');
    }

    let foundInBoss = false;
    for (let s = 0; s < 150; s++) {
      let bossRun = createNewRun('ironclad', 63130 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossRun.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRun.combat!.enemies) e.hp = 0;
      bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
      if (bossRun.reward?.relicDropId === 'empty_cage') {
        foundInBoss = true;
        break;
      }
    }
    expect(foundInBoss).toBe(true);
  });
});


describe('Black Star Relic (`black_star`)', () => {
  it('has correct metadata, boss pool, nonScalable values [2,2,2,2,2], and description formatting', () => {
    const def = CONTENT_REGISTRY.relics['black_star'];
    expect(def).toBeDefined();
    expect(def.id).toBe('black_star');
    expect(def.name).toBe('Eclipsed Star');
    expect(def.rarity).toBe('boss');
    expect(def.pool).toBe('boss');
    expect(def.nonScalable).toBe(true);
    expect(def.lockedEquip).toBeFalsy();
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('elite_double_relic');
    expect(def.valuesByLevel).toEqual([2, 2, 2, 2, 2]);
    expect(def.descriptionTemplate).toBe('Elites drop {val} Relics when defeated.');

    for (const copies of [1, 2, 4, 7, 11]) {
      expect(getRelicValue(def, copies)).toBe(2);
      expect(formatRelicDescription(def, copies)).toBe('Elites drop 2 Relics when defeated.');
    }

    const baseRun = createNewRun('ironclad', 64001, CONTENT_REGISTRY);
    expect(getEliteRelicDropCount(baseRun, CONTENT_REGISTRY)).toBe(1);

    baseRun.relics.push({ defId: 'black_star', copies: 1, equipped: true });
    expect(getEliteRelicDropCount(baseRun, CONTENT_REGISTRY)).toBe(2);

    baseRun.relics[baseRun.relics.length - 1].equipped = false;
    expect(getEliteRelicDropCount(baseRun, CONTENT_REGISTRY)).toBe(1);
  });

  it('supports nonScalable duplicate salvage (+75 Souls) and unequip/dismantle', () => {
    const def = CONTENT_REGISTRY.relics['black_star'];
    let run = createNewRun('ironclad', 64010, CONTENT_REGISTRY);
    run.relics = [];

    const first = addRelicToState(run, 'black_star', def, CONTENT_REGISTRY);
    expect(first).toEqual({
      merged: false,
      oldLevel: 0,
      newLevel: 1,
      autoEquipped: true,
    });
    expect(run.relics.find((r) => r.defId === 'black_star')).toEqual({
      defId: 'black_star',
      copies: 1,
      equipped: true,
    });

    const soulsBeforeDup = run.souls;
    const dup = addRelicToState(run, 'black_star', def, CONTENT_REGISTRY);
    expect(dup.merged).toBe(false);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBeforeDup + 75);
    expect(run.relics.find((r) => r.defId === 'black_star')?.copies).toBe(1);

    run = toggleEquipRelicAction(run, 'black_star', CONTENT_REGISTRY);
    expect(run.relics.find((r) => r.defId === 'black_star')?.equipped).toBe(false);

    run = dismantleRelicAction(run, 'black_star', CONTENT_REGISTRY);
    expect(run.relics.some((r) => r.defId === 'black_star')).toBe(false);
  });

  it('causes Elites to drop 2 distinct eligible relics and allows claiming both cleanly (sequential, out-of-order, and after save/load)', () => {
    const isEligibleStandardDrop = (state: GameState, relicId: string) => {
      const r = CONTENT_REGISTRY.relics[relicId];
      if (!r) return false;
      if (r.rarity === 'starter' || r.rarity === 'boss') return false;
      if (r.classId && r.classId !== state.classId) return false;
      if (r.pool && r.pool !== 'standard') return false;
      if (r.replacesRelicId && !state.relics.some((x) => x.defId === r.replacesRelicId)) return false;
      return true;
    };

    // Baseline without Black Star: Elite drops 1 relic
    let plainRun = createNewRun('ironclad', 64020, CONTENT_REGISTRY, 0, 'dev');
    const plainElite = Object.values(plainRun.map.nodes).find((n) => n.type === 'elite' && n.active)!;
    plainRun = interactWithNodeAction(plainRun, plainElite.id, CONTENT_REGISTRY);
    for (const e of plainRun.combat!.enemies) e.hp = 0;
    plainRun = endTurnAction(plainRun, CONTENT_REGISTRY);
    expect(plainRun.screen).toBe('reward');
    expect(plainRun.reward?.relicDropId).toBeTruthy();
    expect(plainRun.reward?.extraRelicDrops).toBeUndefined();

    // With Black Star equipped across multiple seeds/classes: Elite drops 2 distinct eligible relics
    for (const [idx, clsId] of ['ironclad', 'silent', 'defect'].entries()) {
      let run = createNewRun(clsId, 64030 + idx, CONTENT_REGISTRY, 0, 'dev');
      run.relics.push({ defId: 'black_star', copies: 1, equipped: true });
      const eliteNode = Object.values(run.map.nodes).find((n) => n.type === 'elite' && n.active)!;
      run = interactWithNodeAction(run, eliteNode.id, CONTENT_REGISTRY);
      for (const e of run.combat!.enemies) e.hp = 0;
      run = endTurnAction(run, CONTENT_REGISTRY);

      expect(run.screen).toBe('reward');
      expect(run.reward?.relicDropId).toBeTruthy();
      expect(run.reward?.relicClaimed).toBe(false);
      expect(run.reward?.extraRelicDrops).toHaveLength(1);
      expect(run.reward?.extraRelicDrops?.[0].relicClaimed).toBe(false);

      const firstId = run.reward!.relicDropId!;
      const secondId = run.reward!.extraRelicDrops![0].relicDropId;
      expect(secondId).not.toBe(firstId);
      expect(isEligibleStandardDrop(run, firstId)).toBe(true);
      expect(isEligibleStandardDrop(run, secondId)).toBe(true);
      expect(
        run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'black_star'),
      ).toBe(true);

      // Claim sequentially without index: primary first, then extra, then no-op
      const claimed1 = claimRelicReward(run, CONTENT_REGISTRY);
      expect(claimed1.reward?.relicClaimed).toBe(true);
      expect(claimed1.reward?.extraRelicDrops?.[0].relicClaimed).toBe(false);

      const claimed2 = claimRelicReward(claimed1, CONTENT_REGISTRY);
      expect(claimed2.reward?.relicClaimed).toBe(true);
      expect(claimed2.reward?.extraRelicDrops?.[0].relicClaimed).toBe(true);

      const claimed3 = claimRelicReward(claimed2, CONTENT_REGISTRY);
      expect(claimed3).toEqual(claimed2);

      // Claim out-of-order with explicit index after save/load roundtrip
      const reloaded = deserializeSave(serializeSave(run))!;
      expect(reloaded.reward?.extraRelicDrops).toHaveLength(1);
      const extraFirst = claimRelicReward(reloaded, CONTENT_REGISTRY, 1);
      expect(extraFirst.reward?.relicClaimed).toBe(false);
      expect(extraFirst.reward?.extraRelicDrops?.[0].relicClaimed).toBe(true);
      const bothClaimed = claimRelicReward(extraFirst, CONTENT_REGISTRY, 0);
      expect(bothClaimed.reward?.relicClaimed).toBe(true);
      expect(bothClaimed.reward?.extraRelicDrops?.[0].relicClaimed).toBe(true);
    }
  });

  it('does not double Boss, Minion, or Treasure drops and handles 0/1 eligible relic edge cases cleanly', () => {
    // Boss combat still drops only 1 relic
    let bossRun = createNewRun('ironclad', 64050, CONTENT_REGISTRY, 0, 'dev');
    bossRun.relics.push({ defId: 'black_star', copies: 1, equipped: true });
    const bossNode = Object.values(bossRun.map.nodes).find(
      (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
    )!;
    bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
    for (const e of bossRun.combat!.enemies) e.hp = 0;
    bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
    expect(bossRun.reward?.relicDropId).toBeTruthy();
    expect(bossRun.reward?.extraRelicDrops).toBeUndefined();

    // Treasure chest still drops only 1 relic
    let chestRun = createNewRun('ironclad', 64051, CONTENT_REGISTRY, 0, 'dev');
    chestRun.relics.push({ defId: 'black_star', copies: 1, equipped: true });
    const chestNode = Object.values(chestRun.map.nodes).find((n) => n.type === 'treasure')!;
    chestRun = interactWithNodeAction(chestRun, chestNode.id, CONTENT_REGISTRY);
    expect(chestRun.reward?.relicDropId).toBeTruthy();
    expect(chestRun.reward?.extraRelicDrops).toBeUndefined();

    // Minion combats still drop at most 1 relic
    for (let s = 0; s < 20; s++) {
      let minionRun = createNewRun('ironclad', 64060 + s, CONTENT_REGISTRY);
      minionRun.relics.push({ defId: 'black_star', copies: 1, equipped: true });
      minionRun = moveToNode(minionRun, findAdjacentMinionNode(minionRun), CONTENT_REGISTRY);
      for (const e of minionRun.combat!.enemies) e.hp = 0;
      minionRun = endTurnAction(minionRun, CONTENT_REGISTRY);
      expect(minionRun.reward?.extraRelicDrops).toBeUndefined();
    }

    // Edge case: only 1 eligible relic in registry -> drops 1 relic without duplicating it
    const oneRelicReg: ContentRegistry = {
      ...CONTENT_REGISTRY,
      relics: {
        black_star: CONTENT_REGISTRY.relics['black_star'],
        vajra: CONTENT_REGISTRY.relics['vajra'],
      },
    };
    let onePoolRun = createNewRun('ironclad', 64090, oneRelicReg, 0, 'dev');
    onePoolRun.relics = [{ defId: 'black_star', copies: 1, equipped: true }];
    const eliteOne = Object.values(onePoolRun.map.nodes).find((n) => n.type === 'elite' && n.active)!;
    onePoolRun = interactWithNodeAction(onePoolRun, eliteOne.id, oneRelicReg);
    for (const e of onePoolRun.combat!.enemies) e.hp = 0;
    onePoolRun = endTurnAction(onePoolRun, oneRelicReg);
    expect(onePoolRun.reward?.relicDropId).toBe('vajra');
    expect(onePoolRun.reward?.extraRelicDrops).toBeUndefined();

    // Edge case: 0 eligible relics in registry -> drops null cleanly
    const zeroRelicReg: ContentRegistry = {
      ...CONTENT_REGISTRY,
      relics: {
        black_star: CONTENT_REGISTRY.relics['black_star'],
      },
    };
    let zeroPoolRun = createNewRun('ironclad', 64091, zeroRelicReg, 0, 'dev');
    zeroPoolRun.relics = [{ defId: 'black_star', copies: 1, equipped: true }];
    const eliteZero = Object.values(zeroPoolRun.map.nodes).find((n) => n.type === 'elite' && n.active)!;
    zeroPoolRun = interactWithNodeAction(zeroPoolRun, eliteZero.id, zeroRelicReg);
    for (const e of zeroPoolRun.combat!.enemies) e.hp = 0;
    zeroPoolRun = endTurnAction(zeroPoolRun, zeroRelicReg);
    expect(zeroPoolRun.reward?.relicDropId).toBeNull();
    expect(zeroPoolRun.reward?.relicClaimed).toBe(true);
    expect(zeroPoolRun.reward?.extraRelicDrops).toBeUndefined();
  });

  it('does NOT trigger when unequipped and is Boss-only in drop pools', () => {
    let uneqRun = createNewRun('ironclad', 64100, CONTENT_REGISTRY, 0, 'dev');
    uneqRun.relics = [{ defId: 'black_star', copies: 1, equipped: false }];
    const eliteNode = Object.values(uneqRun.map.nodes).find((n) => n.type === 'elite' && n.active)!;
    uneqRun = interactWithNodeAction(uneqRun, eliteNode.id, CONTENT_REGISTRY);
    for (const e of uneqRun.combat!.enemies) e.hp = 0;
    uneqRun = endTurnAction(uneqRun, CONTENT_REGISTRY);
    expect(uneqRun.reward?.relicDropId).toBeTruthy();
    expect(uneqRun.reward?.extraRelicDrops).toBeUndefined();
    expect(
      uneqRun.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'black_star'),
    ).toBe(false);

    for (const clsId of ['ironclad', 'silent']) {
      let shopRun = createNewRun(clsId, 64110, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopRun.map.nodes).find((n) => n.type === 'shop')!;
      shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopRun.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'black_star'),
      ).toBe(false);
    }

    for (let s = 0; s < 15; s++) {
      let chestRun = createNewRun('ironclad', 64120 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestRun.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestRun = interactWithNodeAction(chestRun, chestNode.id, CONTENT_REGISTRY);
        expect(chestRun.reward?.relicDropId).not.toBe('black_star');
      }

      let evRun = createNewRun('ironclad', 64140 + s, CONTENT_REGISTRY, 0, 'dev');
      const evNode = Object.values(evRun.map.nodes).find((n) => n.type === 'event')!;
      evRun.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      evRun.screen = 'event';
      evRun = chooseEventOption(evRun, 'take_relic', CONTENT_REGISTRY);
      expect(evRun.event?.outcomeDetails?.gainedRelicId).not.toBe('black_star');

      let minionRun = createNewRun('ironclad', 64160 + s, CONTENT_REGISTRY);
      minionRun = moveToNode(minionRun, findAdjacentMinionNode(minionRun), CONTENT_REGISTRY);
      for (const e of minionRun.combat!.enemies) e.hp = 0;
      minionRun = endTurnAction(minionRun, CONTENT_REGISTRY);
      expect(minionRun.reward?.relicDropId).not.toBe('black_star');

      let eliteRun = createNewRun('ironclad', 64180 + s, CONTENT_REGISTRY, 0, 'dev');
      const eliteN = Object.values(eliteRun.map.nodes).find((n) => n.type === 'elite' && n.active)!;
      eliteRun = interactWithNodeAction(eliteRun, eliteN.id, CONTENT_REGISTRY);
      for (const e of eliteRun.combat!.enemies) e.hp = 0;
      eliteRun = endTurnAction(eliteRun, CONTENT_REGISTRY);
      expect(eliteRun.reward?.relicDropId).not.toBe('black_star');
    }

    let foundInBoss = false;
    for (let s = 0; s < 300; s++) {
      let bossRun = createNewRun('ironclad', 64210 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossRun.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRun.combat!.enemies) e.hp = 0;
      bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
      if (bossRun.reward?.relicDropId === 'black_star') {
        foundInBoss = true;
        break;
      }
    }
    expect(foundInBoss).toBe(true);
  });
});

describe("Pael's Blood Relic (`paels_blood`)", () => {
  it('has correct metadata, ancient pool, lockedEquip, nonScalable, [1,1,1,1,1], and description', () => {
    const def = CONTENT_REGISTRY.relics['paels_blood'];
    expect(def).toBeDefined();
    expect(def.id).toBe('paels_blood');
    expect(def.name).toBe('Ashen Ichor');
    expect(def.rarity).toBe('boss');
    expect(def.pool).toBe('ancient');
    expect(def.classId).toBeUndefined();
    expect(def.lockedEquip).toBe(true);
    expect(def.nonScalable).toBe(true);
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('turn_start_lose_hp_draw');
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(getRelicValue(def, 1)).toBe(1);
    expect(getRelicValue(def, 11)).toBe(1);
    expect(formatRelicDescription(def, 1)).toBe(
      'At the start of every turn, lose 1 HP and draw 1 additional card.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'At the start of every turn, lose 1 HP and draw 1 additional card.',
    );
  });

  it('auto-salvages duplicate pickups for +75 Souls instead of merging (nonScalable: true)', () => {
    const def = CONTENT_REGISTRY.relics['paels_blood'];
    let run = createNewRun('ironclad', 65001, CONTENT_REGISTRY);
    const first = addRelicToState(run, 'paels_blood', def, CONTENT_REGISTRY);
    expect(first.merged).toBe(false);
    expect(first.newLevel).toBe(1);
    expect(first.autoEquipped).toBe(true);
    expect(first.dismantledForSouls).toBeUndefined();

    const soulsBeforeDup = run.souls;
    const dup = addRelicToState(run, 'paels_blood', def, CONTENT_REGISTRY);
    expect(dup.merged).toBe(false);
    expect(dup.oldLevel).toBe(1);
    expect(dup.newLevel).toBe(1);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBeforeDup + 75);
    expect(run.relics.find((r) => r.defId === 'paels_blood')?.copies).toBe(1);

    run.reward = {
      sourceNodeId: 'ancient_1',
      soulsGained: 50,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'paels_blood',
      relicClaimed: false,
      relicPouchGained: false,
      isBoss: false,
    };
    const soulsBeforeClaim = run.souls;
    run = claimRelicReward(run, CONTENT_REGISTRY);
    expect(run.souls).toBe(soulsBeforeClaim + 75);
    expect(run.reward?.relicMergeInfo?.dismantledForSouls).toBe(75);
    expect(run.reward?.relicMergeInfo?.merged).toBe(false);
  });

  it('auto-equips even when equip slots are full and blocks unequip & dismantle (lockedEquip: true)', () => {
    const def = CONTENT_REGISTRY.relics['paels_blood'];
    let run = createNewRun('silent', 65002, CONTENT_REGISTRY);
    run.maxRelicEquip = 2;
    run.relics = [
      { defId: 'ring_of_the_snake', copies: 1, equipped: true },
      { defId: 'vajra', copies: 1, equipped: true },
    ];
    const added = addRelicToState(run, 'paels_blood', def, CONTENT_REGISTRY);
    expect(added.autoEquipped).toBe(true);
    expect(run.relics.find((r) => r.defId === 'paels_blood')?.equipped).toBe(true);

    const afterToggleNoReg = toggleEquipRelicAction(run, 'paels_blood');
    expect(afterToggleNoReg.relics.find((r) => r.defId === 'paels_blood')?.equipped).toBe(true);
    expect(afterToggleNoReg.toast).toContain('cannot be unequipped');

    const afterToggleWithReg = toggleEquipRelicAction(run, 'paels_blood', CONTENT_REGISTRY);
    expect(afterToggleWithReg.relics.find((r) => r.defId === 'paels_blood')?.equipped).toBe(true);

    const soulsBefore = afterToggleNoReg.souls;
    const afterDismantle = dismantleRelicAction(afterToggleNoReg, 'paels_blood', CONTENT_REGISTRY);
    expect(afterDismantle.relics.some((r) => r.defId === 'paels_blood')).toBe(true);
    expect(afterDismantle.souls).toBe(soulsBefore);

    afterDismantle.relics.find((r) => r.defId === 'paels_blood')!.equipped = false;
    const afterForcedDismantle = dismantleRelicAction(afterDismantle, 'paels_blood');
    expect(afterForcedDismantle.relics.some((r) => r.defId === 'paels_blood')).toBe(true);
    expect(afterForcedDismantle.souls).toBe(soulsBefore);
  });

  it('loses 1 HP bypassing Block and draws 1 additional card on Turn 1 and subsequent turns, stacking with Ring of the Serpent', () => {
    let run = createNewRun('ironclad', 65003, CONTENT_REGISTRY);
    run.hp = 60;
    run.maxHp = 80;
    run.attributes.insight = 0;
    run.relics = [{ defId: 'paels_blood', copies: 1, equipped: true }];
    run.deck = makeDummyCards('pb_atk', 18, 'ic_strike');

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    expect(run.combat!.turn).toBe(1);
    expect(run.hp).toBe(59);
    expect(run.combat!.hand.length).toBe(6);
    expect(run.combat!.hpLostCountThisCombat).toBe(1);
    expect(run.combat!.hpLostThisTurn).toBe(1);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'paels_blood',
      ),
    ).toBe(true);

    // Put enemies to 0 attack intent or neutralize damage so only Pael's Blood affects HP,
    // and verify Block does NOT absorb Pael's Blood self-HP-loss on Turn 2.
    for (const enemy of run.combat!.enemies) {
      enemy.maxHp = 500;
      enemy.hp = 500;
      enemy.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }
    run.combat!.nextTurnBlock = 15;
    run.combat!.vfxQueue = [];

    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.block).toBe(15);
    expect(run.hp).toBe(58);
    expect(run.combat!.hand.length).toBe(6);
    expect(run.combat!.hpLostCountThisCombat).toBe(2);
    expect(run.combat!.hpLostThisTurn).toBe(1);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'paels_blood',
      ),
    ).toBe(true);

    // Stacks independently with Silent's Ring of the Serpent (5 base + 1 Ring + 1 Pael's Blood = 7)
    let silentRun = createNewRun('silent', 65004, CONTENT_REGISTRY);
    silentRun.hp = 50;
    silentRun.maxHp = 70;
    silentRun.attributes.insight = 0;
    silentRun.relics = [
      { defId: 'ring_of_the_serpent', copies: 1, equipped: true },
      { defId: 'paels_blood', copies: 1, equipped: true },
    ];
    silentRun.deck = makeDummyCards('pb_si', 20, 'si_defend');
    silentRun = moveToNode(silentRun, findAdjacentMinionNode(silentRun), CONTENT_REGISTRY);
    expect(silentRun.hp).toBe(49);
    expect(silentRun.combat!.hand.length).toBe(7);
  });

  it("triggers Rupture (`source: 'card'`), Runic Cube, and Self-Forming Clay on turn-start HP loss", () => {
    let run = createNewRun('ironclad', 65005, CONTENT_REGISTRY);
    run.hp = 60;
    run.maxHp = 80;
    run.attributes.insight = 0;
    run.relics = [
      { defId: 'paels_blood', copies: 1, equipped: true },
      { defId: 'runic_cube', copies: 1, equipped: true },
      { defId: 'self_forming_clay', copies: 1, equipped: true },
    ];
    run.deck = makeDummyCards('pb_syn', 20, 'ic_strike');

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    for (const enemy of run.combat!.enemies) {
      enemy.maxHp = 500;
      enemy.hp = 500;
      enemy.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }
    // Turn 1: Pael's Blood loses 1 HP -> Runic Cube draws 1 extra (5 base + 1 Pael + 1 Runic Cube = 7)
    // and Self-Forming Clay queues 3 next-turn Block.
    expect(run.hp).toBe(59);
    expect(run.combat!.hand.length).toBe(7);
    expect(run.combat!.nextTurnBlock).toBe(3);

    // Apply Rupture before ending Turn 1 -> Turn 2 Pael's Blood triggers Rupture (+2 Str),
    // Runic Cube (+1 draw), and Self-Forming Clay (+3 nextTurnBlock), plus Turn 1's 3 Block!
    const strBefore = run.combat!.playerStatuses.strength ?? 0;
    run.combat!.playerStatuses.rupture = 2;
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.hp).toBe(58);
    expect(run.combat!.playerStatuses.strength ?? 0).toBe(strBefore + 2);
    expect(run.combat!.hand.length).toBe(7);
    expect(run.combat!.block).toBe(3);
    expect(run.combat!.nextTurnBlock).toBe(3);
  });

  it('handles Buffer, Tungsten Rod, lethal HP loss, Lizard Tail revival, and full hand edge cases', () => {
    // 1. Buffer negates the 1 HP loss (no Rupture/Runic Cube), still draws 1 additional card
    let bufRun = createNewRun('ironclad', 65006, CONTENT_REGISTRY);
    bufRun.hp = 50;
    bufRun.maxHp = 80;
    bufRun.attributes.insight = 0;
    bufRun.relics = [
      { defId: 'paels_blood', copies: 1, equipped: true },
      { defId: 'runic_cube', copies: 1, equipped: true },
    ];
    bufRun.deck = makeDummyCards('pb_buf', 20, 'ic_strike');
    bufRun = moveToNode(bufRun, findAdjacentMinionNode(bufRun), CONTENT_REGISTRY);
    for (const enemy of bufRun.combat!.enemies) {
      enemy.maxHp = 500;
      enemy.hp = 500;
      enemy.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }
    bufRun.combat!.playerStatuses.buffer = 1;
    bufRun.combat!.playerStatuses.rupture = 2;
    const strBeforeBuf = bufRun.combat!.playerStatuses.strength ?? 0;
    const hpBeforeBufTurn2 = bufRun.hp;
    bufRun = endTurnAction(bufRun, CONTENT_REGISTRY);
    expect(bufRun.hp).toBe(hpBeforeBufTurn2);
    expect(bufRun.combat!.playerStatuses.buffer ?? 0).toBe(0);
    expect(bufRun.combat!.playerStatuses.strength ?? 0).toBe(strBeforeBuf);
    // 5 base + 1 Pael's Blood (Runic Cube did NOT proc because 0 HP lost)
    expect(bufRun.combat!.hand.length).toBe(6);

    // 2. Tungsten Rod reduces 1 HP loss to 0, still draws 1 additional card
    let rodRun = createNewRun('ironclad', 65007, CONTENT_REGISTRY);
    rodRun.hp = 50;
    rodRun.maxHp = 80;
    rodRun.attributes.insight = 0;
    rodRun.relics = [
      { defId: 'paels_blood', copies: 1, equipped: true },
      { defId: 'tungsten_rod', copies: 1, equipped: true },
      { defId: 'runic_cube', copies: 1, equipped: true },
    ];
    rodRun.deck = makeDummyCards('pb_rod', 20, 'ic_strike');
    rodRun = moveToNode(rodRun, findAdjacentMinionNode(rodRun), CONTENT_REGISTRY);
    expect(rodRun.hp).toBe(50);
    expect(rodRun.combat!.hand.length).toBe(6);
    expect(rodRun.combat!.hpLostCountThisCombat).toBe(0);

    // 3. Lethal 1 HP loss without Lizard Tail ends combat in defeat cleanly
    let lethalRun = createNewRun('ironclad', 65008, CONTENT_REGISTRY);
    lethalRun.hp = 1;
    lethalRun.maxHp = 80;
    lethalRun.attributes.insight = 0;
    lethalRun.relics = [{ defId: 'paels_blood', copies: 1, equipped: true }];
    lethalRun.deck = makeDummyCards('pb_die', 12, 'ic_strike');
    lethalRun = moveToNode(lethalRun, findAdjacentMinionNode(lethalRun), CONTENT_REGISTRY);
    expect(lethalRun.hp).toBe(0);
    expect(lethalRun.combat!.result).toBe('defeat');
    expect(lethalRun.screen).toBe('death');
    // Did not draw extra card after dying
    expect(lethalRun.combat!.hand.length).toBe(5);

    // 4. Lethal 1 HP loss WITH Lizard Tail revives and still draws 1 additional card
    let lizRun = createNewRun('ironclad', 65009, CONTENT_REGISTRY);
    lizRun.hp = 1;
    lizRun.maxHp = 80;
    lizRun.attributes.insight = 0;
    lizRun.relics = [
      { defId: 'paels_blood', copies: 1, equipped: true },
      { defId: 'lizard_tail', copies: 1, equipped: true, used: false },
    ];
    lizRun.deck = makeDummyCards('pb_liz', 15, 'ic_strike');
    lizRun = moveToNode(lizRun, findAdjacentMinionNode(lizRun), CONTENT_REGISTRY);
    expect(lizRun.hp).toBe(40);
    expect(lizRun.combat!.result).toBe('ongoing');
    expect(lizRun.combat!.hand.length).toBe(6);
    expect(lizRun.relics.find((r) => r.defId === 'lizard_tail')?.used).toBe(true);

    // 5. Full hand (10 cards via Ring of the Snake + Bag of Preparation + innate) still loses 1 HP & procs
    let fullRun = createNewRun('ironclad', 65010, CONTENT_REGISTRY);
    fullRun.hp = 50;
    fullRun.maxHp = 80;
    fullRun.attributes.insight = 0;
    fullRun.relics = [{ defId: 'paels_blood', copies: 1, equipped: true }];
    fullRun.deck = makeDummyCards('pb_full', 15, 'ic_strike');
    fullRun = moveToNode(fullRun, findAdjacentMinionNode(fullRun), CONTENT_REGISTRY);
    for (const enemy of fullRun.combat!.enemies) {
      enemy.maxHp = 500;
      enemy.hp = 500;
      enemy.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }
    fullRun.combat!.nextTurnDraw = 5; // 5 base + 5 nextTurnDraw = 10 cards before Pael's Blood
    fullRun.combat!.vfxQueue = [];
    fullRun = endTurnAction(fullRun, CONTENT_REGISTRY);
    expect(fullRun.combat!.hand.length).toBe(10);
    expect(fullRun.hp).toBe(48);
    expect(
      fullRun.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'paels_blood',
      ),
    ).toBe(true);
  });

  it('does NOT trigger when unequipped and is excluded from standard/shop/chest/event/boss pools', () => {
    let uneqRun = createNewRun('ironclad', 65020, CONTENT_REGISTRY);
    uneqRun.hp = 50;
    uneqRun.maxHp = 80;
    uneqRun.attributes.insight = 0;
    uneqRun.relics = [{ defId: 'paels_blood', copies: 1, equipped: false }];
    uneqRun.deck = makeDummyCards('pb_uneq', 15, 'ic_strike');
    uneqRun = moveToNode(uneqRun, findAdjacentMinionNode(uneqRun), CONTENT_REGISTRY);
    expect(uneqRun.hp).toBe(50);
    expect(uneqRun.combat!.hand.length).toBe(5);
    expect(
      uneqRun.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'paels_blood',
      ),
    ).toBe(false);

    for (const clsId of ['ironclad', 'silent']) {
      let shopRun = createNewRun(clsId, 65030, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopRun.map.nodes).find((n) => n.type === 'shop')!;
      shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopRun.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'paels_blood'),
      ).toBe(false);
    }

    for (let s = 0; s < 15; s++) {
      let chestRun = createNewRun('ironclad', 65040 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestRun.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestRun = interactWithNodeAction(chestRun, chestNode.id, CONTENT_REGISTRY);
        expect(chestRun.reward?.relicDropId).not.toBe('paels_blood');
      }

      let evRun = createNewRun('ironclad', 65060 + s, CONTENT_REGISTRY, 0, 'dev');
      const evNode = Object.values(evRun.map.nodes).find((n) => n.type === 'event')!;
      evRun.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      evRun.screen = 'event';
      evRun = chooseEventOption(evRun, 'take_relic', CONTENT_REGISTRY);
      expect(evRun.event?.outcomeDetails?.gainedRelicId).not.toBe('paels_blood');

      let bossRun = createNewRun('ironclad', 65080 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossRun.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRun.combat!.enemies) e.hp = 0;
      bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
      expect(bossRun.reward?.relicDropId).not.toBe('paels_blood');
    }
  });
});


describe('Archaic Tooth Relic (`archaic_tooth`)', () => {
  it('has correct Ancient metadata, consumableOnPickup flag, [3, 3, 3, 3, 3] valuesByLevel, and description formatting', () => {
    const def = CONTENT_REGISTRY.relics['archaic_tooth'];
    expect(def).toBeDefined();
    expect(def.id).toBe('archaic_tooth');
    expect(def.name).toBe('Fossil Fang');
    expect(def.rarity).toBe('boss');
    expect(def.pool).toBe('ancient');
    expect(def.classId).toBeUndefined();
    expect(def.consumableOnPickup).toBe(true);
    expect(def.hook).toBe('onPickup');
    expect(def.effectKind).toBe('pickup_empower_starter');
    expect(def.valuesByLevel).toEqual([3, 3, 3, 3, 3]);
    expect(getRelicValue(def, 1)).toBe(3);
    expect(getRelicValue(def, 11)).toBe(3);
    expect(formatRelicDescription(def, 1)).toBe(
      'Upon pickup, choose 1 Starter card in your deck to permanently empower (+3 Upgrades / Ancient boost).',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Upon pickup, choose 1 Starter card in your deck to permanently empower (+3 Upgrades / Ancient boost).',
    );
  });

  it('permanently empowers 1 Starter card on pickup without occupying a satchel slot and deals/blocks +6 in combat', () => {
    const def = CONTENT_REGISTRY.relics['archaic_tooth'];
    const run = createNewRun('ironclad', 66001, CONTENT_REGISTRY);
    run.relics = Array.from({ length: run.maxRelicStockpile }, (_, idx) => ({
      defId: `dummy_${idx}`,
      copies: 1,
      equipped: idx < run.maxRelicEquip,
    }));
    const soulsBefore = run.souls;

    const res = addRelicToState(run, 'archaic_tooth', def, CONTENT_REGISTRY);
    expect(res.consumedOnPickup).toBe(true);
    expect(res.merged).toBe(false);
    expect(res.autoEquipped).toBe(false);
    expect(res.dismantledForSouls).toBeUndefined();
    expect(run.relics).toHaveLength(run.maxRelicStockpile);
    expect(run.relics.some((r) => r.defId === 'archaic_tooth')).toBe(false);
    expect(run.souls).toBe(soulsBefore);

    const empowered = run.deck.filter((c) => c.ancientEmpowered);
    expect(empowered).toHaveLength(1);
    const empCard = empowered[0];
    expect(empCard.upgrades).toBe(1);
    expect(CONTENT_REGISTRY.cards[empCard.defId].rarity).toBe('starter');

    // Verify save/load serialization preserves ancientEmpowered cleanly
    const reloaded = deserializeSave(serializeSave(run))!;
    expect(reloaded).not.toBeNull();
    expect(reloaded.deck.find((c) => c.uid === empCard.uid)?.ancientEmpowered).toBe(true);

    // Verify combat damage/block +6 boost on Strike+ and Defend+
    let combatRun = createNewRun('ironclad', 66002, CONTENT_REGISTRY);
    combatRun.hp = 80;
    combatRun.maxHp = 80;
    combatRun.attributes.might = 0;
    combatRun.attributes.endurance = 0;
    combatRun.attributes.insight = 0;
    combatRun.relics = [];
    combatRun.deck = [
      { uid: 'anc_strike', defId: 'ic_strike', upgrades: 1, ancientEmpowered: true },
      { uid: 'anc_defend', defId: 'ic_defend', upgrades: 1, ancientEmpowered: true },
      ...makeDummyCards('pad_at', 8, 'ic_strike'),
    ];
    const resolvedStrike = resolveCard(combatRun.deck[0], CONTENT_REGISTRY.cards['ic_strike']);
    expect(resolvedStrike.name).toBe('Strike+');
    expect(resolvedStrike.description).toBe('Deal 15 damage.');
    expect(resolvedStrike.ancientEmpowered).toBe(true);

    const resolvedDefend = resolveCard(combatRun.deck[1], CONTENT_REGISTRY.cards['ic_defend']);
    expect(resolvedDefend.name).toBe('Defend+');
    expect(resolvedDefend.description).toBe('Gain 14 Block.');
    expect(resolvedDefend.ancientEmpowered).toBe(true);

    combatRun = moveToNode(combatRun, findAdjacentMinionNode(combatRun), CONTENT_REGISTRY);
    expect(combatRun.screen).toBe('combat');
    const enemy = combatRun.combat!.enemies[0];
    enemy.maxHp = 200;
    enemy.hp = 200;
    enemy.block = 0;

    // Force both Ancient cards into hand
    const allCards = [...combatRun.combat!.hand, ...combatRun.combat!.drawPile];
    const ancStrike = allCards.find((c) => c.uid === 'anc_strike')!;
    const ancDefend = allCards.find((c) => c.uid === 'anc_defend')!;
    combatRun.combat!.hand = [ancStrike, ancDefend];
    combatRun.combat!.drawPile = allCards.filter((c) => c.uid !== 'anc_strike' && c.uid !== 'anc_defend');
    combatRun.combat!.energy = 3;

    const strikeMetrics = computeLiveCardMetrics(
      combatRun,
      combatRun.combat!,
      ancStrike,
      CONTENT_REGISTRY.cards['ic_strike'],
      enemy,
    );
    expect(strikeMetrics.liveDamage).toBe(15);

    const defendMetrics = computeLiveCardMetrics(
      combatRun,
      combatRun.combat!,
      ancDefend,
      CONTENT_REGISTRY.cards['ic_defend'],
      enemy,
    );
    expect(defendMetrics.liveBlock).toBe(14);

    combatRun = playCardAction(combatRun, 'anc_strike', enemy.uid, CONTENT_REGISTRY);
    expect(combatRun.combat!.enemies[0].hp).toBe(185);
    combatRun = playCardAction(combatRun, 'anc_defend', undefined, CONTENT_REGISTRY);
    expect(combatRun.combat!.block).toBe(14);
  });

  it('empowers starter cards across all 6 classes (including utility starters) and via claimRelicReward', () => {
    // 1. Utility starter card resolution checks
    const zapRes = resolveCard(
      { uid: 'u_zap', defId: 'df_zap', upgrades: 1, ancientEmpowered: true },
      CONTENT_REGISTRY.cards['df_zap'],
    );
    expect(zapRes.cost).toBe(0);
    expect(zapRes.effects).toEqual([{ kind: 'channel_orb', orb: 'lightning', count: 2 }]);
    expect(zapRes.description).toContain('Channel 2 Lightning');

    const dualRes = resolveCard(
      { uid: 'u_dual', defId: 'df_dualcast', upgrades: 1, ancientEmpowered: true },
      CONTENT_REGISTRY.cards['df_dualcast'],
    );
    expect(dualRes.cost).toBe(0);
    expect(dualRes.effects).toHaveLength(3);
    expect(dualRes.description).toContain('3 times');

    const bodyguardRes = resolveCard(
      { uid: 'u_bg', defId: 'nb_bodyguard', upgrades: 1, ancientEmpowered: true },
      CONTENT_REGISTRY.cards['nb_bodyguard'],
    );
    expect(bodyguardRes.effects).toEqual([{ kind: 'summon_osty', amount: 15 }]);
    expect(bodyguardRes.description).toContain('+15 HP');

    const unleashRes = resolveCard(
      { uid: 'u_un', defId: 'nb_unleash', upgrades: 1, ancientEmpowered: true },
      CONTENT_REGISTRY.cards['nb_unleash'],
    );
    expect(unleashRes.effects[0]).toEqual({ kind: 'osty_attack', bonus: 12 });
    expect(unleashRes.description).toContain('(+12)');

    const venerateRes = resolveCard(
      { uid: 'u_ven', defId: 'rg_venerate', upgrades: 1, ancientEmpowered: true },
      CONTENT_REGISTRY.cards['rg_venerate'],
    );
    expect(venerateRes.effects).toEqual([{ kind: 'gain_stars', amount: 6 }]);
    expect(venerateRes.description).toContain('Gain 6 Stars');

    // 2. End-to-end claimRelicReward across all 6 classes
    const classes = ['ironclad', 'silent', 'defect', 'watcher', 'necrobinder', 'regent'];
    for (let i = 0; i < classes.length; i++) {
      let run = createNewRun(classes[i], 66010 + i, CONTENT_REGISTRY);
      run.reward = {
        sourceNodeId: run.currentNodeId,
        soulsGained: 50,
        recoveredBloodstainSouls: 0,
        cardChoices: [],
        cardClaimed: true,
        relicDropId: 'archaic_tooth',
        relicClaimed: false,
        relicPouchGained: false,
        isBoss: false,
      };
      run = claimRelicReward(run, CONTENT_REGISTRY);
      expect(run.reward!.relicClaimed).toBe(true);
      expect(run.reward!.relicMergeInfo?.dismantledForSouls).toBeUndefined();
      expect(run.relics.some((r) => r.defId === 'archaic_tooth')).toBe(false);
      expect(run.pendingDeckChoice?.kind).toBe('empower_starter_card');
      run = resolveDeckChoiceAction(
        run,
        [run.pendingDeckChoice!.candidateUids[0]],
        CONTENT_REGISTRY,
      );
      expect(run.pendingDeckChoice).toBeNull();
      const empowered = run.deck.filter((c) => c.ancientEmpowered);
      expect(empowered).toHaveLength(1);
      expect(empowered[0].upgrades).toBe(1);
      expect(CONTENT_REGISTRY.cards[empowered[0].defId].rarity).toBe('starter');
    }
  });

  it('handles edge cases: prefers un-upgraded starters, still empowers already-upgraded starters, avoids duplicates, and ignores non-starter/empty decks', () => {
    const def = CONTENT_REGISTRY.relics['archaic_tooth'];

    // 1. Prefers un-upgraded starter over already-upgraded starter and ignores non-starters
    const run = createNewRun('ironclad', 66030, CONTENT_REGISTRY);
    run.relics = [];
    run.deck = [
      { uid: 'non_starter', defId: 'ic_pommel_strike', upgrades: 0 },
      { uid: 'upg_starter', defId: 'ic_bash', upgrades: 1 },
      { uid: 'raw_starter', defId: 'ic_strike', upgrades: 0 },
    ];
    addRelicToState(run, 'archaic_tooth', def, CONTENT_REGISTRY);
    expect(run.deck.find((c) => c.uid === 'raw_starter')?.ancientEmpowered).toBe(true);
    expect(run.deck.find((c) => c.uid === 'raw_starter')?.upgrades).toBe(1);
    expect(run.deck.find((c) => c.uid === 'upg_starter')?.ancientEmpowered).toBeUndefined();
    expect(run.deck.find((c) => c.uid === 'non_starter')?.ancientEmpowered).toBeUndefined();

    // 2. Second Archaic Tooth empowers the remaining already-upgraded starter without exceeding maxUpgrades
    addRelicToState(run, 'archaic_tooth', def, CONTENT_REGISTRY);
    expect(run.deck.find((c) => c.uid === 'upg_starter')?.ancientEmpowered).toBe(true);
    expect(run.deck.find((c) => c.uid === 'upg_starter')?.upgrades).toBe(1);
    expect(run.deck.find((c) => c.uid === 'non_starter')?.ancientEmpowered).toBeUndefined();

    // 3. Third Archaic Tooth when all starters are already empowered: no crash, non-starter untouched
    addRelicToState(run, 'archaic_tooth', def, CONTENT_REGISTRY);
    expect(run.deck.find((c) => c.uid === 'non_starter')?.ancientEmpowered).toBeUndefined();

    // 4. Deck with zero starters & empty deck: no crash
    const noStarterRun = createNewRun('ironclad', 66031, CONTENT_REGISTRY);
    noStarterRun.relics = [];
    noStarterRun.deck = [
      { uid: 'c1', defId: 'regret', upgrades: 0 },
      { uid: 'r1', defId: 'ic_cleave', upgrades: 0 },
    ];
    const noStarterRes = addRelicToState(noStarterRun, 'archaic_tooth', def, CONTENT_REGISTRY);
    expect(noStarterRes.consumedOnPickup).toBe(true);
    expect(noStarterRun.deck.every((c) => !c.ancientEmpowered)).toBe(true);

    const emptyRun = createNewRun('ironclad', 66032, CONTENT_REGISTRY);
    emptyRun.relics = [];
    emptyRun.deck = [];
    const emptyRes = addRelicToState(emptyRun, 'archaic_tooth', def, CONTENT_REGISTRY);
    expect(emptyRes.consumedOnPickup).toBe(true);
    expect(emptyRun.deck).toEqual([]);
  });

  it('does NOT trigger passively when unequipped and is excluded from standard/shop/chest/event/boss pools', () => {
    let uneqRun = createNewRun('ironclad', 66040, CONTENT_REGISTRY);
    uneqRun.relics = [{ defId: 'archaic_tooth', copies: 1, equipped: false }];
    const deckSnapshot = uneqRun.deck.map((c) => ({ ...c }));
    uneqRun = moveToNode(uneqRun, findAdjacentMinionNode(uneqRun), CONTENT_REGISTRY);
    expect(uneqRun.deck).toEqual(deckSnapshot);

    for (const clsId of ['ironclad', 'silent']) {
      let shopRun = createNewRun(clsId, 66050, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopRun.map.nodes).find((n) => n.type === 'shop')!;
      shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopRun.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'archaic_tooth'),
      ).toBe(false);
    }

    for (let s = 0; s < 15; s++) {
      let chestRun = createNewRun('ironclad', 66060 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestRun.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestRun = interactWithNodeAction(chestRun, chestNode.id, CONTENT_REGISTRY);
        expect(chestRun.reward?.relicDropId).not.toBe('archaic_tooth');
      }

      let evRun = createNewRun('ironclad', 66080 + s, CONTENT_REGISTRY, 0, 'dev');
      const evNode = Object.values(evRun.map.nodes).find((n) => n.type === 'event')!;
      evRun.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      evRun.screen = 'event';
      evRun = chooseEventOption(evRun, 'take_relic', CONTENT_REGISTRY);
      expect(evRun.event?.outcomeDetails?.gainedRelicId).not.toBe('archaic_tooth');

      let bossRun = createNewRun('ironclad', 66100 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossRun.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossRun = interactWithNodeAction(bossRun, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossRun.combat!.enemies) e.hp = 0;
      bossRun = endTurnAction(bossRun, CONTENT_REGISTRY);
      expect(bossRun.reward?.relicDropId).not.toBe('archaic_tooth');
    }
  });
});


describe('Necronomicon Relic (`necronomicon`)', () => {
  it('defines necronomicurse & necronomicon metadata, lockedEquip, nonScalable, and Lv.1->Lv.5 values [2,2,2,2,2]', () => {
    const curseDef = CONTENT_REGISTRY.cards['necronomicurse'];
    expect(curseDef).toBeDefined();
    expect(curseDef.id).toBe('necronomicurse');
    expect(curseDef.name).toBe('Ashbound Curse');
    expect(curseDef.type).toBe('curse');
    expect(curseDef.rarity).toBe('special');
    expect(curseDef.archetype).toBe('curse');
    expect(curseDef.unplayable).toBe(true);

    const def = CONTENT_REGISTRY.relics['necronomicon'];
    expect(def).toBeDefined();
    expect(def.id).toBe('necronomicon');
    expect(def.name).toBe('Grimoire of Ash');
    expect(def.rarity).toBe('rare');
    expect(def.pool).toBe('event');
    expect(def.lockedEquip).toBe(true);
    expect(def.nonScalable).toBe(true);
    expect(def.valuesByLevel).toEqual([2, 2, 2, 2, 2]);
    expect(def.hook).toBe('passive');

    for (const copies of [1, 2, 4, 7, 11]) {
      expect(getRelicValue(def, copies)).toBe(2);
      expect(formatRelicDescription(def, copies)).toContain('costs 2 or more');
    }
  });

  it('adds necronomicurse on pickup, locks equip/dismantle, and auto-dismantles duplicates without adding extra curses', () => {
    const def = CONTENT_REGISTRY.relics['necronomicon'];
    let run = createNewRun('ironclad', 47001, CONTENT_REGISTRY);
    run.relics = [
      { defId: 'burning_blood', copies: 1, equipped: true },
      { defId: 'vajra', copies: 1, equipped: true },
      { defId: 'anchor', copies: 1, equipped: true },
      { defId: 'ceramic_fish', copies: 1, equipped: true },
    ];
    run.maxRelicEquip = 4; // Satchel equip slots already full — lockedEquip still auto-equips!
    const deckBefore = run.deck.length;
    const maxHpBefore = run.maxHp;

    const first = addRelicToState(run, 'necronomicon', def, CONTENT_REGISTRY);
    expect(first.merged).toBe(false);
    expect(first.autoEquipped).toBe(true);
    expect(run.relics.find((r) => r.defId === 'necronomicon')?.equipped).toBe(true);
    expect(run.deck.length).toBe(deckBefore + 1);
    const curses = run.deck.filter((c) => c.defId === 'necronomicurse');
    expect(curses).toHaveLength(1);
    expect(run.maxHp).toBe(maxHpBefore + 2); // Porcelain Carp triggers (+2 Max HP) on curse added to deck

    // Locked equip: cannot unequip or dismantle
    const afterToggle = toggleEquipRelicAction(run, 'necronomicon', CONTENT_REGISTRY);
    expect(afterToggle.relics.find((r) => r.defId === 'necronomicon')?.equipped).toBe(true);
    expect(afterToggle.toast).toContain('cannot be unequipped');

    const afterDismantle = dismantleRelicAction(run, 'necronomicon', CONTENT_REGISTRY);
    expect(afterDismantle.relics.some((r) => r.defId === 'necronomicon')).toBe(true);
    expect(afterDismantle.toast).toContain('cannot be dismantled');

    // Duplicate pickup auto-dismantles for +75 Souls and does NOT add a second Necronomicurse
    const dup = addRelicToState(run, 'necronomicon', def, CONTENT_REGISTRY);
    expect(dup.merged).toBe(false);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.deck.filter((c) => c.defId === 'necronomicurse')).toHaveLength(1);
    expect(run.relics.find((r) => r.defId === 'necronomicon')?.copies).toBe(1);
  });

  it('prevents removing Necronomicurse at Bonfire, Shop, and Empty Cage, and returns a copy to hand when Exhausted in combat', () => {
    const def = CONTENT_REGISTRY.relics['necronomicon'];
    let run = createNewRun('ironclad', 47002, CONTENT_REGISTRY);
    run.souls = 500;
    addRelicToState(run, 'necronomicon', def, CONTENT_REGISTRY);
    const necroCard = run.deck.find((c) => c.defId === 'necronomicurse')!;
    expect(necroCard).toBeDefined();

    // 1. Cannot purify at Bonfire
    const bonfireAttempt = purifyCardAtBonfire(run, necroCard.uid, CONTENT_REGISTRY);
    expect(bonfireAttempt.deck.some((c) => c.uid === necroCard.uid)).toBe(true);
    expect(bonfireAttempt.souls).toBe(500);
    expect(bonfireAttempt.purifiesUsed).toBe(0);
    expect(bonfireAttempt.toast).toContain('Ashbound Curse');

    // 2. Cannot purify at Shop
    const shopNode = Object.values(run.map.nodes).find((n) => n.type === 'shop')!;
    let shopRun = createNewRun('ironclad', 47003, CONTENT_REGISTRY, 0, 'dev');
    shopRun.souls = 500;
    addRelicToState(shopRun, 'necronomicon', def, CONTENT_REGISTRY);
    const shopNecro = shopRun.deck.find((c) => c.defId === 'necronomicurse')!;
    shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
    const shopAttempt = purifyCardAtShop(shopRun, shopNecro.uid, CONTENT_REGISTRY);
    expect(shopAttempt.deck.some((c) => c.uid === shopNecro.uid)).toBe(true);
    expect(shopAttempt.souls).toBe(500);
    expect(shopAttempt.purifiesUsed).toBe(0);
    expect(shopAttempt.shop!.purifyUsed).toBe(false);
    expect(shopAttempt.toast).toContain('Ashbound Curse');

    // 3. Empty Cage also leaves Necronomicurse in deck
    const cageRun = createNewRun('ironclad', 47004, CONTENT_REGISTRY);
    addRelicToState(cageRun, 'necronomicon', def, CONTENT_REGISTRY);
    addRelicToState(cageRun, 'empty_cage', CONTENT_REGISTRY.relics['empty_cage'], CONTENT_REGISTRY);
    expect(cageRun.deck.some((c) => c.defId === 'necronomicurse')).toBe(true);

    // 4. Unplayable without Blue Candle, and returns a copy to hand when exhausted via True Grit or Blue Candle
    let combatRun = createNewRun('ironclad', 47005, CONTENT_REGISTRY);
    combatRun.hp = 80;
    combatRun.maxHp = 80;
    combatRun.relics = [{ defId: 'necronomicon', copies: 1, equipped: true }];
    combatRun.deck = [
      { uid: 'nc_1', defId: 'necronomicurse', upgrades: 0 },
      { uid: 'tg_1', defId: 'ic_true_grit', upgrades: 1 }, // Upgraded True Grit: choose card to exhaust
      ...makeDummyCards('nc_pad', 8, 'ic_defend'),
    ];
    combatRun = moveToNode(combatRun, findAdjacentMinionNode(combatRun), CONTENT_REGISTRY);
    for (const e of combatRun.combat!.enemies) {
      e.maxHp = 300;
      e.hp = 300;
    }

    const allCards = [...combatRun.combat!.hand, ...combatRun.combat!.drawPile];
    const ncHand = allCards.find((c) => c.uid === 'nc_1')!;
    const tgHand = allCards.find((c) => c.uid === 'tg_1')!;
    const padHand = allCards.find((c) => c.uid !== 'nc_1' && c.uid !== 'tg_1')!;
    combatRun.combat!.hand = [ncHand, tgHand, padHand];
    combatRun.combat!.drawPile = allCards.filter(
      (c) => c.uid !== 'nc_1' && c.uid !== 'tg_1' && c.uid !== padHand.uid,
    );
    combatRun.combat!.energy = 3;

    // Unplayable without Blue Candle
    expect(isCardPlayableInCombat(combatRun.combat!, ncHand, CONTENT_REGISTRY, combatRun)).toBe(false);

    // Exhaust Necronomicurse via True Grit+: enters exhaustPile AND immediately returns a copy to hand!
    combatRun = playCardAction(combatRun, 'tg_1', undefined, CONTENT_REGISTRY);
    expect(combatRun.combat!.pendingChoice?.kind).toBe('exhaust_from_hand');
    combatRun = resolveCombatChoiceAction(combatRun, ['nc_1'], CONTENT_REGISTRY);
    expect(combatRun.combat!.exhaustPile.some((c) => c.uid === 'nc_1')).toBe(true);
    const returnedCopy = combatRun.combat!.hand.find((c) => c.defId === 'necronomicurse');
    expect(returnedCopy).toBeDefined();
    expect(returnedCopy!.uid).not.toBe('nc_1');

    // Play returned copy via Blue Candle: loses 1 HP, exhausts it, and ANOTHER copy returns to hand!
    combatRun.relics.push({ defId: 'blue_candle', copies: 1, equipped: true });
    expect(isCardPlayableInCombat(combatRun.combat!, returnedCopy!, CONTENT_REGISTRY, combatRun)).toBe(true);
    const hpBeforeBlueCandle = combatRun.hp;
    combatRun = playCardAction(combatRun, returnedCopy!.uid, undefined, CONTENT_REGISTRY);
    expect(combatRun.hp).toBe(hpBeforeBlueCandle - 1);
    expect(combatRun.combat!.exhaustPile.filter((c) => c.defId === 'necronomicurse')).toHaveLength(2);
    expect(combatRun.combat!.hand.filter((c) => c.defId === 'necronomicurse')).toHaveLength(1);
  });

  it('plays the first Attack costing >= 2 each turn twice, ignores <2-cost Attacks & non-Attacks, and resets each turn', () => {
    let run = createNewRun('ironclad', 47010, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.attributes.might = 0;
    run.attributes.insight = 0;
    run.relics = [{ defId: 'necronomicon', copies: 1, equipped: true }];
    run.deck = [
      { uid: 'atk_1', defId: 'ic_strike', upgrades: 0 }, // cost 1, 6 dmg
      { uid: 'atk_2a', defId: 'ic_bash', upgrades: 0 }, // cost 2, 8 dmg + 2 Vuln
      { uid: 'atk_2b', defId: 'ic_carnage', upgrades: 0 }, // cost 2, 20 dmg
      { uid: 'skl_2', defId: 'ic_flame_barrier', upgrades: 0 }, // cost 2 Skill (must not consume)
      { uid: 'atk_2c', defId: 'ic_carnage', upgrades: 0 }, // Turn 2 cost-2 Attack
      ...makeDummyCards('nec_pad', 6, 'ic_defend'),
    ];

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const enemy = run.combat!.enemies[0];
    enemy.maxHp = 500;
    enemy.hp = 500;
    enemy.block = 0;

    const allCards = [...run.combat!.hand, ...run.combat!.drawPile];
    const pick = (uid: string) => allCards.find((c) => c.uid === uid)!;
    run.combat!.hand = [pick('atk_1'), pick('atk_2a'), pick('atk_2b')];
    run.combat!.drawPile = allCards.filter((c) => !['atk_1', 'atk_2a', 'atk_2b'].includes(c.uid));
    run.combat!.energy = 10;

    // 1. 1-cost Strike does NOT trigger Necronomicon
    run = playCardAction(run, 'atk_1', enemy.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(500 - 6);
    expect(run.combat!.necronomiconUsedThisTurn).toBe(false);

    // 2. First >=2-cost Attack (Bash: 8 dmg + 2 Vuln) plays TWICE: 8 + floor(8 * 1.5) = 20 dmg, 4 Vuln
    run.combat!.vfxQueue = [];
    run = playCardAction(run, 'atk_2a', enemy.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(500 - 6 - 20);
    expect(run.combat!.enemies[0].statuses.vulnerable).toBe(4);
    expect(run.combat!.necronomiconUsedThisTurn).toBe(true);
    expect(run.combat!.attacksPlayedThisTurn).toBe(3); // 1 Strike + 2 Bash plays
    expect(
      run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'necronomicon'),
    ).toBe(true);

    // 3. Second >=2-cost Attack in the SAME turn (Carnage: 20 dmg, *1.5 Vuln = 30) plays ONCE
    run.combat!.vfxQueue = [];
    run = playCardAction(run, 'atk_2b', enemy.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(500 - 6 - 20 - 30);
    expect(run.combat!.attacksPlayedThisTurn).toBe(4);
    expect(
      run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'necronomicon'),
    ).toBe(false);

    // 4. End turn -> Turn 2 resets necronomiconUsedThisTurn
    run = endTurnAction(run, CONTENT_REGISTRY);
    run = beginEnemyTurnAction(run, CONTENT_REGISTRY);
    // Use endTurnAction-style full cycle by clearing enemy turn via finish or direct check:
    // Actually endTurnAction in this codebase only ends player turn; let's verify turn reset cleanly on Turn 2
    const turn2Run = createNewRun('ironclad', 47011, CONTENT_REGISTRY);
    turn2Run.hp = 999;
    turn2Run.maxHp = 999;
    turn2Run.attributes.might = 0;
    turn2Run.attributes.insight = 0;
    turn2Run.relics = [{ defId: 'necronomicon', copies: 1, equipped: true }];
    turn2Run.deck = [
      { uid: 't1_atk2', defId: 'ic_carnage', upgrades: 0 },
      { uid: 't2_skl2', defId: 'ic_flame_barrier', upgrades: 0 },
      { uid: 't2_atk2', defId: 'ic_carnage', upgrades: 0 },
      ...makeDummyCards('t2_pad', 10, 'ic_defend'),
    ];
    let t2 = moveToNode(turn2Run, findAdjacentMinionNode(turn2Run), CONTENT_REGISTRY);
    t2.combat!.enemies[0].maxHp = 500;
    t2.combat!.enemies[0].hp = 500;
    const t2All = [...t2.combat!.hand, ...t2.combat!.drawPile];
    t2.combat!.hand = [t2All.find((c) => c.uid === 't1_atk2')!];
    t2.combat!.drawPile = t2All.filter((c) => c.uid !== 't1_atk2');
    t2.combat!.energy = 5;
    t2 = playCardAction(t2, 't1_atk2', t2.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(t2.combat!.enemies[0].hp).toBe(500 - 40);
    expect(t2.combat!.necronomiconUsedThisTurn).toBe(true);

    t2 = endTurnAction(t2, CONTENT_REGISTRY);
    expect(t2.combat!.turn).toBe(2);
    expect(t2.combat!.necronomiconUsedThisTurn).toBe(false);

    // On Turn 2, playing a 2-cost Skill first does NOT consume Necronomicon, then 2-cost Carnage plays twice
    const t2Cur = [...t2.combat!.hand, ...t2.combat!.drawPile, ...t2.combat!.discardPile];
    t2.combat!.hand = [
      t2Cur.find((c) => c.uid === 't2_skl2')!,
      t2Cur.find((c) => c.uid === 't2_atk2')!,
    ];
    t2.combat!.energy = 6;
    const hpBeforeT2 = t2.combat!.enemies[0].hp;
    t2 = playCardAction(t2, 't2_skl2', undefined, CONTENT_REGISTRY);
    expect(t2.combat!.necronomiconUsedThisTurn).toBe(false);
    t2 = playCardAction(t2, 't2_atk2', t2.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(t2.combat!.enemies[0].hp).toBe(hpBeforeT2 - 40);
    expect(t2.combat!.necronomiconUsedThisTurn).toBe(true);
  });

  it('handles X-cost energy spent >= 2 vs < 2 (even with Chemical X), effective cost overrides, Double Tap synergy, and unequipped/pool exclusions', () => {
    // 1. X-cost Attack (Whirlwind: 5 dmg * X): energy = 2 -> plays twice (2*5 * 2 = 20 dmg)
    let xRun = createNewRun('ironclad', 47020, CONTENT_REGISTRY);
    xRun.hp = 999;
    xRun.maxHp = 999;
    xRun.attributes.might = 0;
    xRun.attributes.insight = 0;
    xRun.relics = [{ defId: 'necronomicon', copies: 1, equipped: true }];
    xRun.deck = [
      { uid: 'ww_1', defId: 'ic_whirlwind', upgrades: 0 },
      ...makeDummyCards('x_pad', 8, 'ic_defend'),
    ];
    xRun = moveToNode(xRun, findAdjacentMinionNode(xRun), CONTENT_REGISTRY);
    xRun.combat!.enemies = [xRun.combat!.enemies[0]];
    xRun.combat!.enemies[0].maxHp = 300;
    xRun.combat!.enemies[0].hp = 300;
    xRun.combat!.enemies[0].block = 0;
    const xAll = [...xRun.combat!.hand, ...xRun.combat!.drawPile];
    xRun.combat!.hand = [xAll.find((c) => c.uid === 'ww_1')!];
    xRun.combat!.energy = 2;
    xRun = playCardAction(xRun, 'ww_1', undefined, CONTENT_REGISTRY);
    expect(xRun.combat!.enemies[0].hp).toBe(300 - 20);
    expect(xRun.combat!.necronomiconUsedThisTurn).toBe(true);

    // 2. X-cost Attack with energy = 1 + Chemical X (+2 to X => X=3, but energy spent = 1 < 2): does NOT trigger Necronomicon!
    let xLowRun = createNewRun('ironclad', 47021, CONTENT_REGISTRY);
    xLowRun.hp = 999;
    xLowRun.maxHp = 999;
    xLowRun.attributes.might = 0;
    xLowRun.attributes.insight = 0;
    xLowRun.relics = [
      { defId: 'necronomicon', copies: 1, equipped: true },
      { defId: 'chemical_x', copies: 1, equipped: true },
    ];
    xLowRun.deck = [
      { uid: 'ww_low', defId: 'ic_whirlwind', upgrades: 0 },
      ...makeDummyCards('xlow_pad', 8, 'ic_defend'),
    ];
    xLowRun = moveToNode(xLowRun, findAdjacentMinionNode(xLowRun), CONTENT_REGISTRY);
    xLowRun.combat!.enemies = [xLowRun.combat!.enemies[0]];
    xLowRun.combat!.enemies[0].maxHp = 300;
    xLowRun.combat!.enemies[0].hp = 300;
    xLowRun.combat!.enemies[0].block = 0;
    const xLowAll = [...xLowRun.combat!.hand, ...xLowRun.combat!.drawPile];
    xLowRun.combat!.hand = [xLowAll.find((c) => c.uid === 'ww_low')!];
    xLowRun.combat!.energy = 1;
    xLowRun = playCardAction(xLowRun, 'ww_low', undefined, CONTENT_REGISTRY);
    expect(xLowRun.combat!.enemies[0].hp).toBe(300 - 15); // 1 play of X=3 (15 dmg), NOT 30
    expect(xLowRun.combat!.necronomiconUsedThisTurn).toBe(false);

    // 3. Effective cost modifiers + Double Tap synergy
    let modRun = createNewRun('ironclad', 47022, CONTENT_REGISTRY);
    modRun.hp = 999;
    modRun.maxHp = 999;
    modRun.attributes.might = 0;
    modRun.attributes.insight = 0;
    modRun.relics = [{ defId: 'necronomicon', copies: 1, equipped: true }];
    modRun.deck = [
      { uid: 'reduced_2', defId: 'ic_carnage', upgrades: 0, turnCostOverride: 1 }, // effective cost 1 < 2
      { uid: 'raised_1', defId: 'ic_strike', upgrades: 0, combatCostOverride: 2 }, // effective cost 2 >= 2
      { uid: 'dt_carn', defId: 'ic_carnage', upgrades: 0 },
      ...makeDummyCards('mod_pad', 8, 'ic_defend'),
    ];
    modRun = moveToNode(modRun, findAdjacentMinionNode(modRun), CONTENT_REGISTRY);
    const modEnemy = modRun.combat!.enemies[0];
    modEnemy.maxHp = 500;
    modEnemy.hp = 500;
    modEnemy.block = 0;
    const modAll = [...modRun.combat!.hand, ...modRun.combat!.drawPile];
    modRun.combat!.hand = [
      modAll.find((c) => c.uid === 'reduced_2')!,
      modAll.find((c) => c.uid === 'raised_1')!,
      modAll.find((c) => c.uid === 'dt_carn')!,
    ];
    modRun.combat!.energy = 10;

    // Cost-reduced Carnage (cost 1) does NOT trigger Necronomicon
    modRun = playCardAction(modRun, 'reduced_2', modEnemy.uid, CONTENT_REGISTRY);
    expect(modRun.combat!.enemies[0].hp).toBe(500 - 20);
    expect(modRun.combat!.necronomiconUsedThisTurn).toBe(false);

    // Double Tap active: Strike raised to cost 2 uses Double Tap (plays twice) AND saves Necronomicon for Carnage!
    modRun.combat!.playerStatuses.double_tap = 1;
    modRun = playCardAction(modRun, 'raised_1', modEnemy.uid, CONTENT_REGISTRY);
    expect(modRun.combat!.enemies[0].hp).toBe(500 - 20 - 12);
    expect(modRun.combat!.playerStatuses.double_tap ?? 0).toBe(0);
    expect(modRun.combat!.necronomiconUsedThisTurn).toBe(false);

    // Next cost-2 Carnage triggers Necronomicon (plays twice)
    modRun = playCardAction(modRun, 'dt_carn', modEnemy.uid, CONTENT_REGISTRY);
    expect(modRun.combat!.enemies[0].hp).toBe(500 - 20 - 12 - 40);
    expect(modRun.combat!.necronomiconUsedThisTurn).toBe(true);

    // 4. Unequipped Necronomicon does NOT trigger
    let uneqRun = createNewRun('ironclad', 47023, CONTENT_REGISTRY);
    uneqRun.hp = 999;
    uneqRun.maxHp = 999;
    uneqRun.attributes.might = 0;
    uneqRun.relics = [{ defId: 'necronomicon', copies: 1, equipped: false }];
    uneqRun.deck = [
      { uid: 'uneq_carn', defId: 'ic_carnage', upgrades: 0 },
      ...makeDummyCards('uneq_pad', 8, 'ic_defend'),
    ];
    uneqRun = moveToNode(uneqRun, findAdjacentMinionNode(uneqRun), CONTENT_REGISTRY);
    uneqRun.combat!.enemies[0].maxHp = 300;
    uneqRun.combat!.enemies[0].hp = 300;
    const uneqAll = [...uneqRun.combat!.hand, ...uneqRun.combat!.drawPile];
    uneqRun.combat!.hand = [uneqAll.find((c) => c.uid === 'uneq_carn')!];
    uneqRun.combat!.energy = 5;
    uneqRun = playCardAction(uneqRun, 'uneq_carn', uneqRun.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(uneqRun.combat!.enemies[0].hp).toBe(300 - 20);
    expect(uneqRun.combat!.necronomiconUsedThisTurn).toBe(false);

    // 5. Pool exclusions: never appears in Shop, Treasure Chest, or Boss rewards; eligible for Event pool
    for (let s = 0; s < 15; s++) {
      let shopCheck = createNewRun('ironclad', 47100 + s, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopCheck.map.nodes).find((n) => n.type === 'shop')!;
      shopCheck = interactWithNodeAction(shopCheck, shopNode.id, CONTENT_REGISTRY);
      expect(shopCheck.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'necronomicon')).toBe(
        false,
      );

      let chestCheck = createNewRun('ironclad', 47200 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestCheck.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestCheck = interactWithNodeAction(chestCheck, chestNode.id, CONTENT_REGISTRY);
        expect(chestCheck.reward?.relicDropId).not.toBe('necronomicon');
      }

      let bossCheck = createNewRun('ironclad', 47300 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossCheck.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossCheck = interactWithNodeAction(bossCheck, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossCheck.combat!.enemies) e.hp = 0;
      bossCheck = endTurnAction(bossCheck, CONTENT_REGISTRY);
      expect(bossCheck.reward?.relicDropId).not.toBe('necronomicon');
    }
  });
});

describe('Mutagenic Strength Relic (`mutagenic_strength`)', () => {
  it('has correct metadata, rare/event pool, Lv.1->5 scaling [3, 5, 7, 10, 13], description formatting, and save/load persistence', () => {
    const def = CONTENT_REGISTRY.relics['mutagenic_strength'];
    expect(def).toBeDefined();
    expect(def.id).toBe('mutagenic_strength');
    expect(def.name).toBe('Alchemical Tonic');
    expect(def.rarity).toBe('rare');
    expect(def.pool).toBe('event');
    expect(def.classId).toBeUndefined();
    expect(def.lockedEquip).toBeUndefined();
    expect(def.nonScalable).toBeUndefined();
    expect(def.consumableOnPickup).toBeUndefined();
    expect(def.hook).toBe('onBattleStart');
    expect(def.effectKind).toBe('start_temp_strength');
    expect(def.valuesByLevel).toEqual([3, 5, 7, 10, 13]);
    expect(def.descriptionTemplate).toBe(
      'Start each combat with {val} Strength. At the end of your first turn, lose {val} Strength.',
    );

    expect(formatRelicDescription(def, 1)).toBe(
      'Start each combat with 3 Strength. At the end of your first turn, lose 3 Strength.',
    );
    expect(formatRelicDescription(def, 2)).toBe(
      'Start each combat with 5 Strength. At the end of your first turn, lose 5 Strength.',
    );
    expect(formatRelicDescription(def, 4)).toBe(
      'Start each combat with 7 Strength. At the end of your first turn, lose 7 Strength.',
    );
    expect(formatRelicDescription(def, 7)).toBe(
      'Start each combat with 10 Strength. At the end of your first turn, lose 10 Strength.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Start each combat with 13 Strength. At the end of your first turn, lose 13 Strength.',
    );

    const run = createNewRun('ironclad', 48001, CONTENT_REGISTRY);
    const add1 = addRelicToState(run, 'mutagenic_strength', def, CONTENT_REGISTRY);
    expect(add1.merged).toBe(false);
    expect(add1.newLevel).toBe(1);
    expect(add1.autoEquipped).toBe(true);

    const add2 = addRelicToState(run, 'mutagenic_strength', def, CONTENT_REGISTRY);
    expect(add2.merged).toBe(true);
    expect(add2.oldLevel).toBe(1);
    expect(add2.newLevel).toBe(2);
    expect(run.relics.find((r) => r.defId === 'mutagenic_strength')?.copies).toBe(2);

    const restored = deserializeSave(serializeSave(run));
    expect(
      restored?.relics.some((r) => r.defId === 'mutagenic_strength' && r.copies === 2 && r.equipped),
    ).toBe(true);

    // Can be unequipped and dismantled normally (not lockedEquip)
    const afterUnequip = toggleEquipRelicAction(run, 'mutagenic_strength', CONTENT_REGISTRY);
    expect(afterUnequip.relics.find((r) => r.defId === 'mutagenic_strength')?.equipped).toBe(false);
    const afterDismantle = dismantleRelicAction(afterUnequip, 'mutagenic_strength', CONTENT_REGISTRY);
    expect(afterDismantle.relics.some((r) => r.defId === 'mutagenic_strength')).toBe(false);
  });

  it('grants +3 Strength and +3 strength_down at combat start, boosts Turn 1 Attacks, expires at end of Turn 1, and does not re-trigger on Turn 2', () => {
    let run = createNewRun('ironclad', 48002, CONTENT_REGISTRY);
    run.hp = 999;
    run.maxHp = 999;
    run.attributes.might = 0;
    run.attributes.insight = 0;
    run.deck = [
      { uid: 'ms_atk1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ms_atk2', defId: 'ic_strike', upgrades: 0 },
      ...makeDummyCards('ms_pad', 10, 'ic_defend'),
    ];
    run.relics = [
      { defId: 'vajra', copies: 1, equipped: true }, // +1 permanent Strength
      { defId: 'mutagenic_strength', copies: 1, equipped: true }, // +3 temporary Strength
    ];
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);

    expect(run.combat!.turn).toBe(1);
    expect(run.combat!.playerStatuses.strength).toBe(4); // 1 Vajra + 3 Mutagenic Strength
    expect(run.combat!.playerStatuses.strength_down).toBe(3);
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'mutagenic_strength',
      ),
    ).toBe(true);

    for (const e of run.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.block = 0;
      e.statuses = {};
      e.currentIntent = { type: 'attack', damage: 1, label: 'Poke' };
    }
    const enemy = run.combat!.enemies[0];

    const allCards = [...run.combat!.hand, ...run.combat!.drawPile];
    run.combat!.hand = [allCards.find((c) => c.uid === 'ms_atk1')!];
    run.combat!.drawPile = allCards.filter((c) => c.uid !== 'ms_atk1');
    run.combat!.energy = 5;

    // Turn 1 Strike: 6 base + 4 Strength = 10 damage
    run = playCardAction(run, 'ms_atk1', enemy.uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(500 - 10);

    // End of Turn 1: loses 3 temporary Strength, preserves +1 from Vajra, Turn 2 does NOT re-trigger
    run.combat!.vfxQueue = [];
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat!.turn).toBe(2);
    expect(run.combat!.playerStatuses.strength).toBe(1);
    expect(run.combat!.playerStatuses.strength_down).toBeUndefined();
    expect(
      run.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'mutagenic_strength',
      ),
    ).toBe(false);

    // Turn 2 Strike: 6 base + 1 Vajra Strength = 7 damage
    const t2All = [...run.combat!.hand, ...run.combat!.drawPile, ...run.combat!.discardPile];
    run.combat!.hand = [t2All.find((c) => c.uid === 'ms_atk2')!];
    run.combat!.energy = 5;
    run = playCardAction(run, 'ms_atk2', run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.combat!.enemies[0].hp).toBe(500 - 10 - 7);
  });

  it('scales temporary Strength across Lv.1 to Lv.5 ([3, 5, 7, 10, 13])', () => {
    const def = CONTENT_REGISTRY.relics['mutagenic_strength'];
    const cases = [
      { copies: 1, level: 1, expected: 3 },
      { copies: 2, level: 2, expected: 5 },
      { copies: 4, level: 3, expected: 7 },
      { copies: 7, level: 4, expected: 10 },
      { copies: 11, level: 5, expected: 13 },
    ];

    for (const c of cases) {
      expect(getRelicLevel(c.copies)).toBe(c.level);
      expect(getRelicValue(def, c.copies)).toBe(c.expected);

      let run = createNewRun('ironclad', 48010 + c.level, CONTENT_REGISTRY);
      run.hp = 999;
      run.maxHp = 999;
      run.attributes.might = 0;
      run.attributes.insight = 0;
      run.deck = makeDummyCards(`ms_lv${c.level}`, 12, 'ic_defend');
      run.relics = [{ defId: 'mutagenic_strength', copies: c.copies, equipped: true }];
      run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);

      expect(run.combat!.playerStatuses.strength).toBe(c.expected);
      expect(run.combat!.playerStatuses.strength_down).toBe(c.expected);

      run = endTurnAction(run, CONTENT_REGISTRY);
      expect(run.combat!.playerStatuses.strength).toBeUndefined();
      expect(run.combat!.playerStatuses.strength_down).toBeUndefined();
    }
  });

  it('handles edge cases: Flex stacking, Orange Pellets cleanse, Panacea post-start Artifact, unequipped non-trigger, and event-only pool exclusions', () => {
    // 1. Stacks with Flex on Turn 1 and cleans up combined strength_down at end of Turn 1
    let flexRun = createNewRun('ironclad', 48020, CONTENT_REGISTRY);
    flexRun.hp = 999;
    flexRun.maxHp = 999;
    flexRun.attributes.might = 0;
    flexRun.attributes.insight = 0;
    flexRun.deck = [
      { uid: 'ms_flex', defId: 'ic_flex', upgrades: 0 }, // +2 Strength, +2 strength_down
      ...makeDummyCards('ms_flex_pad', 10, 'ic_defend'),
    ];
    flexRun.relics = [{ defId: 'mutagenic_strength', copies: 1, equipped: true }];
    flexRun = moveToNode(flexRun, findAdjacentMinionNode(flexRun), CONTENT_REGISTRY);
    const flexAll = [...flexRun.combat!.hand, ...flexRun.combat!.drawPile];
    flexRun.combat!.hand = [flexAll.find((c) => c.uid === 'ms_flex')!];
    flexRun = playCardAction(flexRun, 'ms_flex', undefined, CONTENT_REGISTRY);
    expect(flexRun.combat!.playerStatuses.strength).toBe(5);
    expect(flexRun.combat!.playerStatuses.strength_down).toBe(5);
    flexRun = endTurnAction(flexRun, CONTENT_REGISTRY);
    expect(flexRun.combat!.playerStatuses.strength).toBeUndefined();
    expect(flexRun.combat!.playerStatuses.strength_down).toBeUndefined();

    // 2. Orange Pellets cleanses strength_down on Turn 1 so the +3 Strength becomes permanent
    let pelRun = createNewRun('ironclad', 48021, CONTENT_REGISTRY);
    pelRun.hp = 999;
    pelRun.maxHp = 999;
    pelRun.attributes.might = 0;
    pelRun.attributes.insight = 0;
    pelRun.deck = [
      { uid: 'ms_pel_atk', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ms_pel_skl', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ms_pel_pwr', defId: 'ic_inflame', upgrades: 0 }, // +2 Strength
      ...makeDummyCards('ms_pel_pad', 10, 'ic_defend'),
    ];
    pelRun.relics = [
      { defId: 'mutagenic_strength', copies: 1, equipped: true },
      { defId: 'orange_pellets', copies: 1, equipped: true },
    ];
    pelRun = moveToNode(pelRun, findAdjacentMinionNode(pelRun), CONTENT_REGISTRY);
    pelRun.combat!.enemies[0].maxHp = 500;
    pelRun.combat!.enemies[0].hp = 500;
    const pelAll = [...pelRun.combat!.hand, ...pelRun.combat!.drawPile];
    pelRun.combat!.hand = [
      pelAll.find((c) => c.uid === 'ms_pel_atk')!,
      pelAll.find((c) => c.uid === 'ms_pel_skl')!,
      pelAll.find((c) => c.uid === 'ms_pel_pwr')!,
    ];
    pelRun.combat!.energy = 5;
    pelRun = playCardAction(pelRun, 'ms_pel_atk', pelRun.combat!.enemies[0].uid, CONTENT_REGISTRY);
    pelRun = playCardAction(pelRun, 'ms_pel_skl', undefined, CONTENT_REGISTRY);
    pelRun = playCardAction(pelRun, 'ms_pel_pwr', undefined, CONTENT_REGISTRY);
    expect(pelRun.combat!.playerStatuses.strength).toBe(5); // 3 Mutagenic + 2 Inflame
    expect(pelRun.combat!.playerStatuses.strength_down).toBeUndefined();
    pelRun = endTurnAction(pelRun, CONTENT_REGISTRY);
    expect(pelRun.combat!.playerStatuses.strength).toBe(5);

    // 3. Panacea played on Turn 1 AFTER combat start does NOT block already-applied strength_down expiration (Artifact stays intact)
    let panRun = createNewRun('ironclad', 48022, CONTENT_REGISTRY);
    panRun.hp = 999;
    panRun.maxHp = 999;
    panRun.attributes.might = 0;
    panRun.attributes.insight = 0;
    panRun.deck = [
      { uid: 'ms_pan', defId: 'cl_panacea', upgrades: 0 },
      ...makeDummyCards('ms_pan_pad', 10, 'ic_defend'),
    ];
    panRun.relics = [{ defId: 'mutagenic_strength', copies: 1, equipped: true }];
    panRun = moveToNode(panRun, findAdjacentMinionNode(panRun), CONTENT_REGISTRY);
    const panAll = [...panRun.combat!.hand, ...panRun.combat!.drawPile];
    panRun.combat!.hand = [panAll.find((c) => c.uid === 'ms_pan')!];
    panRun = playCardAction(panRun, 'ms_pan', undefined, CONTENT_REGISTRY);
    expect(panRun.combat!.playerStatuses.artifact).toBe(1);
    panRun = endTurnAction(panRun, CONTENT_REGISTRY);
    expect(panRun.combat!.playerStatuses.strength).toBeUndefined();
    expect(panRun.combat!.playerStatuses.strength_down).toBeUndefined();
    expect(panRun.combat!.playerStatuses.artifact).toBe(1);

    // 4. Unequipped Mutagenic Strength does NOT trigger
    let uneqRun = createNewRun('ironclad', 48023, CONTENT_REGISTRY);
    uneqRun.hp = 999;
    uneqRun.maxHp = 999;
    uneqRun.attributes.might = 0;
    uneqRun.attributes.insight = 0;
    uneqRun.deck = makeDummyCards('ms_uneq_pad', 10, 'ic_defend');
    uneqRun.relics = [{ defId: 'mutagenic_strength', copies: 11, equipped: false }];
    uneqRun = moveToNode(uneqRun, findAdjacentMinionNode(uneqRun), CONTENT_REGISTRY);
    expect(uneqRun.combat!.playerStatuses.strength).toBeUndefined();
    expect(uneqRun.combat!.playerStatuses.strength_down).toBeUndefined();
    expect(
      uneqRun.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'mutagenic_strength',
      ),
    ).toBe(false);

    // 5. Pool exclusions: never appears in Shop, Treasure Chest, or Boss rewards; eligible for Event pool
    for (let s = 0; s < 15; s++) {
      let shopCheck = createNewRun('ironclad', 48100 + s, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopCheck.map.nodes).find((n) => n.type === 'shop')!;
      shopCheck = interactWithNodeAction(shopCheck, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopCheck.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'mutagenic_strength'),
      ).toBe(false);

      let chestCheck = createNewRun('ironclad', 48200 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestCheck.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestCheck = interactWithNodeAction(chestCheck, chestNode.id, CONTENT_REGISTRY);
        expect(chestCheck.reward?.relicDropId).not.toBe('mutagenic_strength');
      }

      let bossCheck = createNewRun('ironclad', 48300 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossCheck.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossCheck = interactWithNodeAction(bossCheck, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossCheck.combat!.enemies) e.hp = 0;
      bossCheck = endTurnAction(bossCheck, CONTENT_REGISTRY);
      expect(bossCheck.reward?.relicDropId).not.toBe('mutagenic_strength');
    }
  });
});

describe('Odd Mushroom Relic (`odd_mushroom`)', () => {
  it('has correct metadata, rare/event pool, Lv.1->5 scaling [25, 20, 15, 10, 5], merge, save round-trip, and equip/dismantle', () => {
    const def = CONTENT_REGISTRY.relics['odd_mushroom'];
    expect(def).toBeDefined();
    expect(def.id).toBe('odd_mushroom');
    expect(def.name).toBe('Pale Cap');
    expect(def.rarity).toBe('rare');
    expect(def.pool).toBe('event');
    expect(def.classId).toBeUndefined();
    expect(def.nonScalable).toBeUndefined();
    expect(def.lockedEquip).toBeUndefined();
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('player_vulnerable_damage_mult');
    expect(def.valuesByLevel).toEqual([25, 20, 15, 10, 5]);

    expect(formatRelicDescription(def, 1)).toBe(
      'While Vulnerable, take only 25% extra damage instead of 50%.',
    );
    expect(formatRelicDescription(def, 2)).toBe(
      'While Vulnerable, take only 20% extra damage instead of 50%.',
    );
    expect(formatRelicDescription(def, 4)).toBe(
      'While Vulnerable, take only 15% extra damage instead of 50%.',
    );
    expect(formatRelicDescription(def, 7)).toBe(
      'While Vulnerable, take only 10% extra damage instead of 50%.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'While Vulnerable, take only 5% extra damage instead of 50%.',
    );

    expect(getRelicLevel(1)).toBe(1);
    expect(getRelicValue(def, 1)).toBe(25);
    expect(getRelicLevel(2)).toBe(2);
    expect(getRelicValue(def, 2)).toBe(20);
    expect(getRelicLevel(4)).toBe(3);
    expect(getRelicValue(def, 4)).toBe(15);
    expect(getRelicLevel(7)).toBe(4);
    expect(getRelicValue(def, 7)).toBe(10);
    expect(getRelicLevel(11)).toBe(5);
    expect(getRelicValue(def, 11)).toBe(5);

    // Pickup, duplicate merge, save/load round-trip, unequip, and dismantle
    const run = createNewRun('ironclad', 49100, CONTENT_REGISTRY);
    run.relics = [];
    const add1 = addRelicToState(run, 'odd_mushroom', def, CONTENT_REGISTRY);
    expect(add1.merged).toBe(false);
    expect(add1.newLevel).toBe(1);
    expect(add1.autoEquipped).toBe(true);

    const add2 = addRelicToState(run, 'odd_mushroom', def, CONTENT_REGISTRY);
    expect(add2.merged).toBe(true);
    expect(add2.oldLevel).toBe(1);
    expect(add2.newLevel).toBe(2);
    expect(run.relics.find((r) => r.defId === 'odd_mushroom')?.copies).toBe(2);

    const restored = deserializeSave(serializeSave(run));
    expect(
      restored?.relics.some((r) => r.defId === 'odd_mushroom' && r.copies === 2 && r.equipped),
    ).toBe(true);

    const afterUnequip = toggleEquipRelicAction(run, 'odd_mushroom', CONTENT_REGISTRY);
    expect(afterUnequip.relics.find((r) => r.defId === 'odd_mushroom')?.equipped).toBe(false);
    const afterDismantle = dismantleRelicAction(afterUnequip, 'odd_mushroom', CONTENT_REGISTRY);
    expect(afterDismantle.relics.some((r) => r.defId === 'odd_mushroom')).toBe(false);
  });

  it('reduces Vulnerable extra damage taken to 25% at Lv.1 (instead of 50%) in both previewEnemyIntentDamage and actual enemy turn execution', () => {
    // 1. Baseline without Odd Mushroom: Vulnerable player hit for 10 takes floor(10 * 1.5) = 15
    let runBase = createNewRun('ironclad', 49101, CONTENT_REGISTRY);
    runBase.maxHp = 100;
    runBase.hp = 100;
    runBase.relics = [];
    runBase = moveToNode(runBase, findAdjacentMinionNode(runBase), CONTENT_REGISTRY);
    runBase.combat!.enemies = [runBase.combat!.enemies[0]];
    const eBase = runBase.combat!.enemies[0];
    eBase.statuses = {};
    eBase.currentIntent = { type: 'attack', damage: 10, label: 'Attack 10' };
    runBase.combat!.block = 0;
    runBase.combat!.playerStatuses.vulnerable = 2;

    expect(previewEnemyIntentDamage(runBase.combat!, eBase, runBase)).toEqual({
      base: 10,
      effective: 15,
      hits: 1,
    });
    runBase = endTurnAction(runBase, CONTENT_REGISTRY);
    expect(100 - runBase.hp).toBe(15);

    // 2. With Odd Mushroom Lv.1 (25% extra): Vulnerable player hit for 10 takes floor(10 * 1.25) = 12
    let runMush = createNewRun('ironclad', 49102, CONTENT_REGISTRY);
    runMush.maxHp = 100;
    runMush.hp = 100;
    runMush.relics = [{ defId: 'odd_mushroom', copies: 1, equipped: true }];
    runMush = moveToNode(runMush, findAdjacentMinionNode(runMush), CONTENT_REGISTRY);
    runMush.combat!.enemies = [runMush.combat!.enemies[0]];
    const eMush = runMush.combat!.enemies[0];
    eMush.statuses = {};
    eMush.currentIntent = { type: 'attack', damage: 10, label: 'Attack 10' };
    runMush.combat!.block = 0;
    runMush.combat!.playerStatuses.vulnerable = 2;

    expect(previewEnemyIntentDamage(runMush.combat!, eMush, runMush)).toEqual({
      base: 10,
      effective: 12,
      hits: 1,
    });
    runMush = endTurnAction(runMush, CONTENT_REGISTRY);
    expect(100 - runMush.hp).toBe(12);

    // 3. Multi-hit attack while Vulnerable (10 x 2 -> 12 per hit = 24 total)
    let runMulti = createNewRun('ironclad', 49103, CONTENT_REGISTRY);
    runMulti.maxHp = 100;
    runMulti.hp = 100;
    runMulti.relics = [{ defId: 'odd_mushroom', copies: 1, equipped: true }];
    runMulti = moveToNode(runMulti, findAdjacentMinionNode(runMulti), CONTENT_REGISTRY);
    runMulti.combat!.enemies = [runMulti.combat!.enemies[0]];
    const eMulti = runMulti.combat!.enemies[0];
    eMulti.statuses = {};
    eMulti.currentIntent = { type: 'attack', damage: 10, hits: 2, label: 'Multi 10x2' };
    runMulti.combat!.block = 0;
    runMulti.combat!.playerStatuses.vulnerable = 2;

    expect(previewEnemyIntentDamage(runMulti.combat!, eMulti, runMulti)).toEqual({
      base: 10,
      effective: 12,
      hits: 2,
    });
    runMulti = endTurnAction(runMulti, CONTENT_REGISTRY);
    expect(100 - runMulti.hp).toBe(24);

    // 4. Non-Vulnerable player is unaffected (still takes 10)
    let runNoVuln = createNewRun('ironclad', 49104, CONTENT_REGISTRY);
    runNoVuln.maxHp = 100;
    runNoVuln.hp = 100;
    runNoVuln.relics = [{ defId: 'odd_mushroom', copies: 11, equipped: true }];
    runNoVuln = moveToNode(runNoVuln, findAdjacentMinionNode(runNoVuln), CONTENT_REGISTRY);
    runNoVuln.combat!.enemies = [runNoVuln.combat!.enemies[0]];
    const eNoVuln = runNoVuln.combat!.enemies[0];
    eNoVuln.statuses = {};
    eNoVuln.currentIntent = { type: 'attack', damage: 10, label: 'Attack 10' };
    runNoVuln.combat!.block = 0;
    delete runNoVuln.combat!.playerStatuses.vulnerable;

    expect(previewEnemyIntentDamage(runNoVuln.combat!, eNoVuln, runNoVuln)).toEqual({
      base: 10,
      effective: 10,
      hits: 1,
    });
    runNoVuln = endTurnAction(runNoVuln, CONTENT_REGISTRY);
    expect(100 - runNoVuln.hp).toBe(10);
  });

  it('scales Lv.1->Lv.5 [25, 20, 15, 10, 5]% across duplicate merges and avoids floating-point rounding bugs', () => {
    const cases: Array<{ copies: number; baseDmg: number; expectedDmg: number }> = [
      { copies: 1, baseDmg: 100, expectedDmg: 125 },
      { copies: 2, baseDmg: 100, expectedDmg: 120 },
      { copies: 4, baseDmg: 100, expectedDmg: 115 },
      { copies: 4, baseDmg: 20, expectedDmg: 23 }, // 20 * 115 / 100 === 23 (avoids 20 * 1.15 === 22.999999999999996)
      { copies: 7, baseDmg: 100, expectedDmg: 110 },
      { copies: 11, baseDmg: 100, expectedDmg: 105 },
    ];

    for (let i = 0; i < cases.length; i++) {
      const { copies, baseDmg, expectedDmg } = cases[i];
      let r = createNewRun('ironclad', 49110 + i, CONTENT_REGISTRY);
      r.maxHp = 200;
      r.hp = 200;
      r.relics = [{ defId: 'odd_mushroom', copies, equipped: true }];
      r = moveToNode(r, findAdjacentMinionNode(r), CONTENT_REGISTRY);
      r.combat!.enemies = [r.combat!.enemies[0]];
      const enemy = r.combat!.enemies[0];
      enemy.statuses = {};
      enemy.currentIntent = { type: 'attack', damage: baseDmg, label: `Attack ${baseDmg}` };
      r.combat!.block = 0;
      r.combat!.playerStatuses.vulnerable = 2;

      expect(previewEnemyIntentDamage(r.combat!, enemy, r)).toEqual({
        base: baseDmg,
        effective: expectedDmg,
        hits: 1,
      });
      r = endTurnAction(r, CONTENT_REGISTRY);
      expect(200 - r.hp).toBe(expectedDmg);
    }
  });

  it('does NOT trigger when unequipped, does NOT alter enemy Vulnerable damage taken, combines with Wrath/Weak, and respects event pool exclusions', () => {
    // 1. Unequipped Odd Mushroom falls back to +50% (10 -> 15)
    let runUnequip = createNewRun('ironclad', 49130, CONTENT_REGISTRY);
    runUnequip.maxHp = 100;
    runUnequip.hp = 100;
    runUnequip.relics = [{ defId: 'odd_mushroom', copies: 11, equipped: false }];
    runUnequip = moveToNode(runUnequip, findAdjacentMinionNode(runUnequip), CONTENT_REGISTRY);
    runUnequip.combat!.enemies = [runUnequip.combat!.enemies[0]];
    const eUn = runUnequip.combat!.enemies[0];
    eUn.statuses = {};
    eUn.currentIntent = { type: 'attack', damage: 10, label: 'Attack 10' };
    runUnequip.combat!.block = 0;
    runUnequip.combat!.playerStatuses.vulnerable = 2;

    expect(previewEnemyIntentDamage(runUnequip.combat!, eUn, runUnequip)).toEqual({
      base: 10,
      effective: 15,
      hits: 1,
    });
    runUnequip = endTurnAction(runUnequip, CONTENT_REGISTRY);
    expect(100 - runUnequip.hp).toBe(15);

    // 2. Player attacking Vulnerable enemy still uses standard +50% (NOT reduced by Odd Mushroom)
    let runAtk = createNewRun('ironclad', 49131, CONTENT_REGISTRY);
    runAtk.attributes.might = 0;
    runAtk.relics = [{ defId: 'odd_mushroom', copies: 11, equipped: true }];
    runAtk = moveToNode(runAtk, findAdjacentMinionNode(runAtk), CONTENT_REGISTRY);
    runAtk.combat!.enemies = [runAtk.combat!.enemies[0]];
    const target = runAtk.combat!.enemies[0];
    target.hp = 100;
    target.maxHp = 100;
    target.block = 0;
    target.statuses = { vulnerable: 2 };
    delete runAtk.combat!.playerStatuses.strength;
    const strike = { uid: 'om_atk_strike', defId: 'ic_strike', upgrades: 0 }; // 6 dmg -> floor(6 * 1.5) = 9
    runAtk.combat!.hand = [strike];
    runAtk.combat!.energy = 3;
    runAtk = playCardAction(runAtk, strike.uid, target.uid, CONTENT_REGISTRY);
    expect(100 - runAtk.combat!.enemies[0].hp).toBe(9);

    // 3. Combines with Wrath (10 -> Wrath 2x = 20 -> Odd Mushroom Lv.1 +25% = 25)
    let runWrath = createNewRun('watcher', 49132, CONTENT_REGISTRY);
    runWrath.maxHp = 100;
    runWrath.hp = 100;
    runWrath.relics = [{ defId: 'odd_mushroom', copies: 1, equipped: true }];
    runWrath = moveToNode(runWrath, findAdjacentMinionNode(runWrath), CONTENT_REGISTRY);
    runWrath.combat!.enemies = [runWrath.combat!.enemies[0]];
    const eWrath = runWrath.combat!.enemies[0];
    eWrath.statuses = {};
    eWrath.currentIntent = { type: 'attack', damage: 10, label: 'Attack 10' };
    runWrath.combat!.block = 0;
    runWrath.combat!.stance = 'wrath';
    runWrath.combat!.playerStatuses.vulnerable = 2;

    expect(previewEnemyIntentDamage(runWrath.combat!, eWrath, runWrath)).toEqual({
      base: 10,
      effective: 25,
      hits: 1,
    });
    runWrath = endTurnAction(runWrath, CONTENT_REGISTRY);
    expect(100 - runWrath.hp).toBe(25);

    // 4. Pool exclusions: never appears in Shop, Treasure Chest, or Boss rewards
    for (let s = 0; s < 15; s++) {
      let shopCheck = createNewRun('ironclad', 49200 + s, CONTENT_REGISTRY, 0, 'dev');
      const shopNode = Object.values(shopCheck.map.nodes).find((n) => n.type === 'shop')!;
      shopCheck = interactWithNodeAction(shopCheck, shopNode.id, CONTENT_REGISTRY);
      expect(
        shopCheck.shop!.items.some((it) => it.kind === 'relic' && it.defId === 'odd_mushroom'),
      ).toBe(false);

      let chestCheck = createNewRun('ironclad', 49300 + s, CONTENT_REGISTRY, 0, 'dev');
      const chestNode = Object.values(chestCheck.map.nodes).find((n) => n.type === 'treasure');
      if (chestNode) {
        chestCheck = interactWithNodeAction(chestCheck, chestNode.id, CONTENT_REGISTRY);
        expect(chestCheck.reward?.relicDropId).not.toBe('odd_mushroom');
      }

      let bossCheck = createNewRun('ironclad', 49400 + s, CONTENT_REGISTRY, 0, 'dev');
      const bossNode = Object.values(bossCheck.map.nodes).find(
        (n) => n.type === 'boss' && n.active && !n.lockedByBossId,
      )!;
      bossCheck = interactWithNodeAction(bossCheck, bossNode.id, CONTENT_REGISTRY);
      for (const e of bossCheck.combat!.enemies) e.hp = 0;
      bossCheck = endTurnAction(bossCheck, CONTENT_REGISTRY);
      expect(bossCheck.reward?.relicDropId).not.toBe('odd_mushroom');
    }
  });
});
