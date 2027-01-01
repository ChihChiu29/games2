import { describe, expect, it } from 'vitest';
import { CONTENT_REGISTRY } from '../data/registry';
import { canUpgradeCard } from '../engine/cards';
import {
  buyShopItem,
  chooseEventOption,
  claimCardReward,
  claimRelicReward,
  createNewRun,
  endTurnAction,
  getPurifyCost,
  getShopPurifyCost,
  interactWithNodeAction,
  levelUpAttribute,
  moveToNode,
  playCardAction,
  purifyCardAtBonfire,
  purifyCardAtShop,
  restAtBonfire,
} from '../engine/game';
import {
  addRelicToState,
  formatRelicDescription,
  getEternalFeatherHeal,
  getRelicLevel,
} from '../engine/relics';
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
  return start.connections[0] ?? '';
}

function findNodeByType(run: GameState, type: 'elite' | 'boss' | 'bonfire' | 'shop' | 'treasure' | 'event') {
  return Object.values(run.map.nodes).find((n) => n.type === type)!;
}

describe('Ceramic Fish Relic (`ceramic_fish`)', () => {
  it('has correct metadata, rarity, scaling [2, 3, 4, 5, 7] Max HP, merge, and save/load', () => {
    const def = CONTENT_REGISTRY.relics['ceramic_fish'];
    expect(def).toBeDefined();
    expect(def.id).toBe('ceramic_fish');
    expect(def.name).toBe('Porcelain Carp');
    expect(def.rarity).toBe('common');
    expect(def.pool).toBeUndefined();
    expect(def.nonScalable).toBeUndefined();
    expect(def.consumableOnPickup).toBeUndefined();
    expect(def.hook).toBe('onCardAddedToDeck');
    expect(def.effectKind).toBe('add_card_gain_max_hp');
    expect(def.valuesByLevel).toEqual([2, 3, 4, 5, 7]);
    expect(def.descriptionTemplate).toBe('Whenever you add a card to your deck, raise your Max HP by {val}.');

    expect(formatRelicDescription(def, 1)).toBe('Whenever you add a card to your deck, raise your Max HP by 2.');
    expect(formatRelicDescription(def, 2)).toBe('Whenever you add a card to your deck, raise your Max HP by 3.');
    expect(formatRelicDescription(def, 4)).toBe('Whenever you add a card to your deck, raise your Max HP by 4.');
    expect(formatRelicDescription(def, 7)).toBe('Whenever you add a card to your deck, raise your Max HP by 5.');
    expect(formatRelicDescription(def, 11)).toBe('Whenever you add a card to your deck, raise your Max HP by 7.');

    let run = createNewRun('ironclad', 5001, CONTENT_REGISTRY);
    run.relics = [];
    const first = addRelicToState(run, 'ceramic_fish', def, CONTENT_REGISTRY);
    expect(first.merged).toBe(false);
    expect(first.autoEquipped).toBe(true);

    const merge = addRelicToState(run, 'ceramic_fish', def, CONTENT_REGISTRY);
    expect(merge.merged).toBe(true);
    expect(merge.oldLevel).toBe(1);
    expect(merge.newLevel).toBe(2);

    const restored = JSON.parse(JSON.stringify(run)) as GameState;
    expect(restored.relics.some((r) => r.defId === 'ceramic_fish' && r.copies === 2 && r.equipped)).toBe(true);
  });

  it('grants permanent Max HP when adding cards via rewards, shop purchases, Cursed Key chests, and events, scaling Lv.1-Lv.5', () => {
    const reg = CONTENT_REGISTRY;
    const expectedMaxHp = [2, 3, 4, 5, 7];
    const copyThresholds = [1, 2, 4, 7, 11];

    // 1. Scaling across Lv.1 -> Lv.5 via claimCardReward
    for (let i = 0; i < expectedMaxHp.length; i++) {
      let run = createNewRun('ironclad', 5010 + i, reg);
      run.relics = [{ defId: 'ceramic_fish', copies: copyThresholds[i], equipped: true }];
      const maxHpBefore = run.maxHp;
      const hpBefore = run.hp;
      run.reward = {
        sourceNodeId: run.currentNodeId,
        soulsGained: 0,
        recoveredBloodstainSouls: 0,
        cardChoices: ['ic_pommel_strike'],
        cardClaimed: false,
        relicDropId: null,
        relicClaimed: true,
        relicPouchGained: false,
        isBoss: false,
      };
      run = claimCardReward(run, 'ic_pommel_strike', reg);
      expect(run.maxHp).toBe(maxHpBefore + expectedMaxHp[i]);
      expect(run.hp).toBe(hpBefore + expectedMaxHp[i]);

      // Skipping reward adds no card and grants no Max HP
      run.reward!.cardClaimed = false;
      run = claimCardReward(run, null, reg);
      expect(run.maxHp).toBe(maxHpBefore + expectedMaxHp[i]);
    }

    // 2. Shop card purchase triggers Porcelain Carp (+2 Max HP), buying a relic does NOT
    let shopRun = createNewRun('ironclad', 5020, reg, 0, 'dev');
    shopRun.relics = [{ defId: 'ceramic_fish', copies: 1, equipped: true }];
    shopRun.souls = 500;
    const shopNode = findNodeByType(shopRun, 'shop');
    shopRun = interactWithNodeAction(shopRun, shopNode.id, reg);
    const cardItem = shopRun.shop!.items.find((it) => it.kind === 'card' && !it.sold)!;
    const maxHpBeforeCard = shopRun.maxHp;
    shopRun = buyShopItem(shopRun, cardItem.id, reg);
    expect(shopRun.maxHp).toBe(maxHpBeforeCard + 2);

    const relicItem = shopRun.shop!.items.find((it) => it.kind === 'relic' && !it.sold)!;
    const maxHpBeforeRelic = shopRun.maxHp;
    shopRun = buyShopItem(shopRun, relicItem.id, reg);
    expect(shopRun.maxHp).toBe(maxHpBeforeRelic);

    // 3. Cursed Key treasure chest curse & Event curse trigger Porcelain Carp (+2 Max HP)
    let chestRun = createNewRun('ironclad', 5021, reg, 0, 'dev');
    chestRun.relics = [
      { defId: 'ceramic_fish', copies: 1, equipped: true },
      { defId: 'cursed_key', copies: 1, equipped: true },
    ];
    const chestMaxHpBefore = chestRun.maxHp;
    const treasureNode = findNodeByType(chestRun, 'treasure');
    chestRun = interactWithNodeAction(chestRun, treasureNode.id, reg);
    expect(chestRun.maxHp).toBe(chestMaxHpBefore + 2 + 10); // +2 Porcelain Carp from Cursed Key curse + 10 Treasure Chest Max HP

    let evRun = createNewRun('ironclad', 5022, reg, 0, 'dev');
    evRun.relics = [{ defId: 'ceramic_fish', copies: 1, equipped: true }];
    const evMaxHpBefore = evRun.maxHp;
    const evNode = findNodeByType(evRun, 'event');
    evRun.event = { nodeId: evNode.id, eventId: 'cursed_reliquary', resolved: false, outcomeText: '' };
    evRun.screen = 'event';
    evRun = chooseEventOption(evRun, 'take_relic', reg);
    expect(evRun.maxHp).toBeGreaterThanOrEqual(evMaxHpBefore + 2);
  });

  it('does NOT trigger for temporary combat cards or when unequipped', () => {
    const reg = CONTENT_REGISTRY;

    // 1. Temporary in-combat card creation (Anger adds copy to discard) does NOT add to master deck or trigger Porcelain Carp
    let combatRun = createNewRun('ironclad', 5030, reg);
    combatRun.relics = [{ defId: 'ceramic_fish', copies: 11, equipped: true }];
    const combatMaxHpBefore = combatRun.maxHp;
    combatRun = moveToNode(combatRun, findAdjacentMinionNode(combatRun), reg);
    combatRun.combat!.energy = 3;
    combatRun.combat!.hand = [{ uid: 'cf_anger', defId: 'ic_anger', upgrades: 0 }];
    combatRun = playCardAction(combatRun, 'cf_anger', combatRun.combat!.enemies[0].uid, reg);
    expect(combatRun.maxHp).toBe(combatMaxHpBefore);

    // 2. Unequipped Porcelain Carp does NOT trigger on deck addition
    let unequippedRun = createNewRun('ironclad', 5031, reg);
    unequippedRun.relics = [{ defId: 'ceramic_fish', copies: 11, equipped: false }];
    const unequippedMaxHpBefore = unequippedRun.maxHp;
    unequippedRun.reward = {
      sourceNodeId: unequippedRun.currentNodeId,
      soulsGained: 0,
      recoveredBloodstainSouls: 0,
      cardChoices: ['ic_pommel_strike'],
      cardClaimed: false,
      relicDropId: null,
      relicClaimed: true,
      relicPouchGained: false,
      isBoss: false,
    };
    unequippedRun = claimCardReward(unequippedRun, 'ic_pommel_strike', reg);
    expect(unequippedRun.maxHp).toBe(unequippedMaxHpBefore);
  });
});

describe('Preserved Insect Relic (`preserved_insect`)', () => {
  it('has correct metadata, rarity, scaling [25, 30, 35, 40, 45]%, merge, and save/load', () => {
    const def = CONTENT_REGISTRY.relics['preserved_insect'];
    expect(def).toBeDefined();
    expect(def.id).toBe('preserved_insect');
    expect(def.name).toBe('Amber Cicada');
    expect(def.rarity).toBe('common');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onBattleStart');
    expect(def.effectKind).toBe('elite_enemy_hp_reduction');
    expect(def.valuesByLevel).toEqual([25, 30, 35, 40, 45]);
    expect(def.descriptionTemplate).toBe('Enemies in Elite combats start with {val}% less HP.');

    expect(formatRelicDescription(def, 1)).toBe('Enemies in Elite combats start with 25% less HP.');
    expect(formatRelicDescription(def, 2)).toBe('Enemies in Elite combats start with 30% less HP.');
    expect(formatRelicDescription(def, 4)).toBe('Enemies in Elite combats start with 35% less HP.');
    expect(formatRelicDescription(def, 7)).toBe('Enemies in Elite combats start with 40% less HP.');
    expect(formatRelicDescription(def, 11)).toBe('Enemies in Elite combats start with 45% less HP.');

    let run = createNewRun('ironclad', 5101, CONTENT_REGISTRY);
    run.relics = [];
    const first = addRelicToState(run, 'preserved_insect', def, CONTENT_REGISTRY);
    expect(first.merged).toBe(false);
    const merge = addRelicToState(run, 'preserved_insect', def, CONTENT_REGISTRY);
    expect(merge.merged).toBe(true);
    expect(merge.newLevel).toBe(2);

    const restored = JSON.parse(JSON.stringify(run)) as GameState;
    expect(restored.relics.some((r) => r.defId === 'preserved_insect' && r.copies === 2 && r.equipped)).toBe(true);
  });

  it('reduces all Elite enemies HP across Lv.1-Lv.5 while preserving maxHp, and ignores minions/bosses/unequipped', () => {
    const reg = CONTENT_REGISTRY;
    const expectedPcts = [25, 30, 35, 40, 45];
    const copyThresholds = [1, 2, 4, 7, 11];

    // 1. Elite HP reduction scaling across Lv.1..Lv.5 (including multi-enemy elite)
    for (let i = 0; i < expectedPcts.length; i++) {
      let run = createNewRun('ironclad', 5110 + i, reg, 0, 'dev');
      run.relics = [{ defId: 'preserved_insect', copies: copyThresholds[i], equipped: true }];
      const eliteNode = findNodeByType(run, 'elite');
      eliteNode.enemyIds = ['gremlin_nob', 'lagavulin'];
      run.playerX = eliteNode.x;
      run.playerY = eliteNode.y;
      run = interactWithNodeAction(run, eliteNode.id, reg);
      expect(run.combat!.isElite).toBe(true);
      for (const e of run.combat!.enemies) {
        expect(e.hp).toBe(Math.max(1, Math.floor(e.maxHp * (1 - expectedPcts[i] / 100))));
        expect(e.hp).toBeLessThan(e.maxHp);
      }
      expect(run.combat!.log.some((l) => l.includes(`Amber Cicada: Elite enemies start with ${expectedPcts[i]}% less HP.`))).toBe(true);
      expect(run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'preserved_insect')).toBe(true);
    }

    // 2. Minion combat -> no reduction
    let minionRun = createNewRun('ironclad', 5120, reg);
    minionRun.relics = [{ defId: 'preserved_insect', copies: 11, equipped: true }];
    minionRun = moveToNode(minionRun, findAdjacentMinionNode(minionRun), reg);
    expect(minionRun.combat!.isElite).toBe(false);
    for (const e of minionRun.combat!.enemies) {
      expect(e.hp).toBe(e.maxHp);
    }
    expect(minionRun.combat!.log.some((l) => l.includes('Amber Cicada'))).toBe(false);

    // 3. Boss combat -> no reduction
    let bossRun = createNewRun('ironclad', 5121, reg, 0, 'dev');
    bossRun.relics = [{ defId: 'preserved_insect', copies: 11, equipped: true }];
    const bossNode = findNodeByType(bossRun, 'boss');
    bossRun.playerX = bossNode.x;
    bossRun.playerY = bossNode.y;
    bossRun = interactWithNodeAction(bossRun, bossNode.id, reg);
    expect(bossRun.combat!.isBoss).toBe(true);
    for (const e of bossRun.combat!.enemies) {
      expect(e.hp).toBe(e.maxHp);
    }

    // 4. Unequipped Preserved Insect in Elite combat -> no reduction
    let unequippedRun = createNewRun('ironclad', 5122, reg, 0, 'dev');
    unequippedRun.relics = [{ defId: 'preserved_insect', copies: 11, equipped: false }];
    const eliteNode = findNodeByType(unequippedRun, 'elite');
    unequippedRun.playerX = eliteNode.x;
    unequippedRun.playerY = eliteNode.y;
    unequippedRun = interactWithNodeAction(unequippedRun, eliteNode.id, reg);
    for (const e of unequippedRun.combat!.enemies) {
      expect(e.hp).toBe(e.maxHp);
    }
    expect(unequippedRun.combat!.log.some((l) => l.includes('Amber Cicada'))).toBe(false);
  });
});

describe('Regal Pillow Relic (`regal_pillow`)', () => {
  it('has correct metadata, rarity, scaling [15, 22, 30, 40, 52], merge, and save/load', () => {
    const def = CONTENT_REGISTRY.relics['regal_pillow'];
    expect(def).toBeDefined();
    expect(def.id).toBe('regal_pillow');
    expect(def.name).toBe('Velvet Bolster');
    expect(def.rarity).toBe('common');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onBonfireRest');
    expect(def.effectKind).toBe('bonfire_rest_next_combat_block');
    expect(def.valuesByLevel).toEqual([15, 22, 30, 40, 52]);
    expect(def.descriptionTemplate).toBe(
      'Whenever you Rest at a Bonfire, gain +{val} Block at the start of your next combat (does not stack).',
    );

    expect(formatRelicDescription(def, 1)).toContain('+15 Block');
    expect(formatRelicDescription(def, 2)).toContain('+22 Block');
    expect(formatRelicDescription(def, 4)).toContain('+30 Block');
    expect(formatRelicDescription(def, 7)).toContain('+40 Block');
    expect(formatRelicDescription(def, 11)).toContain('+52 Block');

    let run = createNewRun('ironclad', 5201, CONTENT_REGISTRY);
    run.relics = [];
    addRelicToState(run, 'regal_pillow', def, CONTENT_REGISTRY);
    const merge = addRelicToState(run, 'regal_pillow', def, CONTENT_REGISTRY);
    expect(merge.merged).toBe(true);
    expect(merge.newLevel).toBe(2);

    const restored = JSON.parse(JSON.stringify(run)) as GameState;
    expect(restored.relics.some((r) => r.defId === 'regal_pillow' && r.copies === 2 && r.equipped)).toBe(true);
  });

  it('grants starting Block on next combat after Resting, does not stack across rests, scales Lv.1-Lv.5, and ignores unequipped', () => {
    const reg = CONTENT_REGISTRY;
    const expectedBlocks = [15, 22, 30, 40, 52];
    const copyThresholds = [1, 2, 4, 7, 11];

    // 1. Scaling + non-stacking across multiple rests + one-shot consumption
    for (let i = 0; i < expectedBlocks.length; i++) {
      let run = createNewRun('ironclad', 5210 + i, reg);
      run.attributes.endurance = 0;
      run.relics = [{ defId: 'regal_pillow', copies: copyThresholds[i], equipped: true }];
      run.hp = 10;

      run = restAtBonfire(run, reg);
      expect(run.hp).toBe(run.maxHp);
      expect(run.nextCombatBonusBlock).toBe(expectedBlocks[i]);

      // Resting again does NOT stack
      run = restAtBonfire(run, reg);
      expect(run.nextCombatBonusBlock).toBe(expectedBlocks[i]);

      // Enter first combat -> gains bonus Block and consumes nextCombatBonusBlock
      run = moveToNode(run, findAdjacentMinionNode(run), reg);
      expect(run.combat!.block).toBe(expectedBlocks[i]);
      expect(run.nextCombatBonusBlock).toBe(0);
      expect(run.combat!.log.some((l) => l.includes(`Regal Pillow: +${expectedBlocks[i]} Block.`))).toBe(true);
      expect(run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'regal_pillow')).toBe(true);
    }

    // 2. Subsequent combat without resting has 0 bonus Block
    let postRun = createNewRun('ironclad', 5220, reg);
    postRun.attributes.endurance = 0;
    postRun.relics = [{ defId: 'regal_pillow', copies: 1, equipped: true }];
    postRun = restAtBonfire(postRun, reg);
    postRun = moveToNode(postRun, findAdjacentMinionNode(postRun), reg);
    expect(postRun.combat!.block).toBe(15);
    for (const e of postRun.combat!.enemies) e.hp = 0;
    postRun = endTurnAction(postRun, reg);
    postRun.reward = null;
    postRun.combat = null;
    postRun.screen = 'map';
    const nextMinion = Object.values(postRun.map.nodes).find((n) => n.type === 'minion' && n.active)!;
    postRun = moveToNode(postRun, nextMinion.id, reg);
    expect(postRun.combat!.block).toBe(0);

    // 3. Unequipped Regal Pillow does NOT grant nextCombatBonusBlock on Rest
    let unequippedRun = createNewRun('ironclad', 5221, reg);
    unequippedRun.attributes.endurance = 0;
    unequippedRun.relics = [{ defId: 'regal_pillow', copies: 11, equipped: false }];
    unequippedRun = restAtBonfire(unequippedRun, reg);
    expect(unequippedRun.nextCombatBonusBlock).toBe(0);
    unequippedRun = moveToNode(unequippedRun, findAdjacentMinionNode(unequippedRun), reg);
    expect(unequippedRun.combat!.block).toBe(0);
  });
});

describe('Strawberry & Pear Relics (`strawberry`, `pear`)', () => {
  it('both have consumableOnPickup metadata and flat Max HP scaling ([12] and [16])', () => {
    const straw = CONTENT_REGISTRY.relics['strawberry'];
    expect(straw.rarity).toBe('common');
    expect(straw.consumableOnPickup).toBe(true);
    expect(straw.hook).toBe('onPickup');
    expect(straw.effectKind).toBe('pickup_gain_max_hp');
    expect(straw.valuesByLevel).toEqual([12, 12, 12, 12, 12]);
    expect(formatRelicDescription(straw, 1)).toBe('Upon pickup, raise your Max HP by 12.');

    const pear = CONTENT_REGISTRY.relics['pear'];
    expect(pear.rarity).toBe('uncommon');
    expect(pear.consumableOnPickup).toBe(true);
    expect(pear.hook).toBe('onPickup');
    expect(pear.effectKind).toBe('pickup_gain_max_hp');
    expect(pear.valuesByLevel).toEqual([16, 16, 16, 16, 16]);
    expect(formatRelicDescription(pear, 1)).toBe('Upon pickup, raise your Max HP by 16.');
  });

  it('consume on pickup for +12 / +16 Max HP & heal, occupy no satchel slot (even when full), persist across level-up and save/load', () => {
    const reg = CONTENT_REGISTRY;
    const strawDef = reg.relics['strawberry'];
    const pearDef = reg.relics['pear'];

    let run = createNewRun('ironclad', 5301, reg);
    run.relics = [];
    const baseMax = run.maxHp;
    run.hp = 20;

    const r1 = addRelicToState(run, 'strawberry', strawDef, reg);
    expect(r1.consumedOnPickup).toBe(true);
    expect(r1.merged).toBe(false);
    expect(run.bonusMaxHp).toBe(12);
    expect(run.maxHp).toBe(baseMax + 12);
    expect(run.hp).toBe(32);
    expect(run.relics).toHaveLength(0);

    const r2 = addRelicToState(run, 'pear', pearDef, reg);
    expect(r2.consumedOnPickup).toBe(true);
    expect(run.bonusMaxHp).toBe(28);
    expect(run.maxHp).toBe(baseMax + 28);
    expect(run.hp).toBe(48);
    expect(run.relics).toHaveLength(0);

    // Already at full HP: gains +16 Max HP and stays at 100% Max HP
    run.hp = run.maxHp;
    addRelicToState(run, 'pear', pearDef, reg);
    expect(run.maxHp).toBe(baseMax + 44);
    expect(run.hp).toBe(run.maxHp);

    // Works when satchel is full via claimRelicReward without auto-salvage
    run.relics = Array.from({ length: run.maxRelicStockpile }, (_, i) => ({
      defId: `dummy_${i}`,
      copies: 1,
      equipped: i < run.maxRelicEquip,
    }));
    run.reward = {
      sourceNodeId: run.currentNodeId,
      soulsGained: 0,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'strawberry',
      relicClaimed: false,
      relicPouchGained: false,
      isBoss: false,
    };
    run = claimRelicReward(run, reg);
    expect(run.bonusMaxHp).toBe(56);
    expect(run.maxHp).toBe(baseMax + 56);
    expect(run.relics).toHaveLength(run.maxRelicStockpile);
    expect(run.reward!.relicMergeInfo?.dismantledForSouls).toBeUndefined();

    // Persists across levelUpAttribute and JSON save/load
    run.souls = 1000;
    run = levelUpAttribute(run, 'vitality', reg);
    expect(run.bonusMaxHp).toBe(56);
    const restored = JSON.parse(JSON.stringify(run)) as GameState;
    expect(restored.bonusMaxHp).toBe(56);
    expect(restored.maxHp).toBe(run.maxHp);

    // Synthetic unequipped instance in satchel does NOT trigger passive/combat effects
    let unequippedRun = createNewRun('ironclad', 5302, reg);
    const preMax = unequippedRun.maxHp;
    unequippedRun.hp = 15;
    unequippedRun.relics = [
      { defId: 'strawberry', copies: 1, equipped: false },
      { defId: 'pear', copies: 1, equipped: false },
    ];
    unequippedRun = moveToNode(unequippedRun, findAdjacentMinionNode(unequippedRun), reg);
    expect(unequippedRun.maxHp).toBe(preMax);
    expect(unequippedRun.hp).toBe(15);
  });
});

describe('War Paint & Whetstone Relics (`war_paint`, `whetstone`)', () => {
  it('both have consumableOnPickup metadata and flat upgrade count [2, 2, 2, 2, 2]', () => {
    const wp = CONTENT_REGISTRY.relics['war_paint'];
    expect(wp.rarity).toBe('common');
    expect(wp.consumableOnPickup).toBe(true);
    expect(wp.hook).toBe('onPickup');
    expect(wp.effectKind).toBe('pickup_upgrade_skills');
    expect(wp.valuesByLevel).toEqual([2, 2, 2, 2, 2]);
    expect(formatRelicDescription(wp, 1)).toBe('Upon pickup, Upgrade 2 random Skills in your deck.');

    const ws = CONTENT_REGISTRY.relics['whetstone'];
    expect(ws.rarity).toBe('common');
    expect(ws.consumableOnPickup).toBe(true);
    expect(ws.hook).toBe('onPickup');
    expect(ws.effectKind).toBe('pickup_upgrade_attacks');
    expect(ws.valuesByLevel).toEqual([2, 2, 2, 2, 2]);
    expect(formatRelicDescription(ws, 1)).toBe('Upon pickup, Upgrade 2 random Attacks in your deck.');
  });

  it('upgrades 2 random Skills (War Paint) and 2 random Attacks (Whetstone) on pickup without taking satchel slots', () => {
    const reg = CONTENT_REGISTRY;
    const wpDef = reg.relics['war_paint'];
    const wsDef = reg.relics['whetstone'];

    let run = createNewRun('ironclad', 5401, reg);
    run.relics = [];
    // Ensure a controlled deck: 3 un-upgraded Attacks, 3 un-upgraded Skills, 1 Power, 1 Curse
    run.deck = [
      { uid: 'a1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'a2', defId: 'ic_strike', upgrades: 0 },
      { uid: 'a3', defId: 'ic_bash', upgrades: 0 },
      { uid: 's1', defId: 'ic_defend', upgrades: 0 },
      { uid: 's2', defId: 'ic_defend', upgrades: 0 },
      { uid: 's3', defId: 'ic_shrug_it_off', upgrades: 0 },
      { uid: 'p1', defId: 'ic_inflame', upgrades: 0 },
      { uid: 'c1', defId: 'hollowing_curse', upgrades: 0 },
    ];

    const wpRes = addRelicToState(run, 'war_paint', wpDef, reg);
    expect(wpRes.consumedOnPickup).toBe(true);
    expect(run.relics).toHaveLength(0);
    expect(run.deck.filter((c) => reg.cards[c.defId].type === 'skill' && c.upgrades === 1)).toHaveLength(2);
    expect(run.deck.filter((c) => reg.cards[c.defId].type === 'attack' && c.upgrades > 0)).toHaveLength(0);
    expect(run.deck.find((c) => c.uid === 'p1')!.upgrades).toBe(0);
    expect(run.deck.find((c) => c.uid === 'c1')!.upgrades).toBe(0);

    const wsRes = addRelicToState(run, 'whetstone', wsDef, reg);
    expect(wsRes.consumedOnPickup).toBe(true);
    expect(run.relics).toHaveLength(0);
    expect(run.deck.filter((c) => reg.cards[c.defId].type === 'attack' && c.upgrades === 1)).toHaveLength(2);
    expect(run.deck.find((c) => c.uid === 'p1')!.upgrades).toBe(0);
    expect(run.deck.find((c) => c.uid === 'c1')!.upgrades).toBe(0);

    // Edge case: 0 or 1 upgradeable card, plus full satchel does not crash or auto-salvage
    const edgeRun = createNewRun('ironclad', 5402, reg);
    edgeRun.relics = Array.from({ length: edgeRun.maxRelicStockpile }, (_, i) => ({
      defId: `dummy_${i}`,
      copies: 1,
      equipped: i < edgeRun.maxRelicEquip,
    }));
    edgeRun.deck = [
      { uid: 's_only', defId: 'ic_defend', upgrades: 0 },
      { uid: 's_maxed', defId: 'ic_defend', upgrades: 1 },
    ];
    expect(canUpgradeCard(edgeRun.deck[1], reg.cards['ic_defend'])).toBe(false);
    const edgeWp = addRelicToState(edgeRun, 'war_paint', wpDef, reg);
    expect(edgeWp.consumedOnPickup).toBe(true);
    expect(edgeWp.dismantledForSouls).toBeUndefined();
    expect(edgeRun.deck[0].upgrades).toBe(1);
    expect(edgeRun.deck[1].upgrades).toBe(1);

    const edgeWs = addRelicToState(edgeRun, 'whetstone', wsDef, reg);
    expect(edgeWs.consumedOnPickup).toBe(true);
    expect(edgeRun.relics).toHaveLength(edgeRun.maxRelicStockpile);
  });
});

describe('Smiling Mask Relic (`smiling_mask`)', () => {
  it('has correct metadata, rarity, scaling [50, 40, 30, 20, 10], merge, and save/load', () => {
    const def = CONTENT_REGISTRY.relics['smiling_mask'];
    expect(def).toBeDefined();
    expect(def.id).toBe('smiling_mask');
    expect(def.name).toBe('Gilded Grin');
    expect(def.rarity).toBe('common');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('flat_purify_cost');
    expect(def.valuesByLevel).toEqual([50, 40, 30, 20, 10]);
    expect(def.descriptionTemplate).toBe('Purifying a card at Bonfires or Merchants costs a flat {val} Souls.');

    expect(formatRelicDescription(def, 1)).toBe('Purifying a card at Bonfires or Merchants costs a flat 50 Souls.');
    expect(formatRelicDescription(def, 2)).toBe('Purifying a card at Bonfires or Merchants costs a flat 40 Souls.');
    expect(formatRelicDescription(def, 4)).toBe('Purifying a card at Bonfires or Merchants costs a flat 30 Souls.');
    expect(formatRelicDescription(def, 7)).toBe('Purifying a card at Bonfires or Merchants costs a flat 20 Souls.');
    expect(formatRelicDescription(def, 11)).toBe('Purifying a card at Bonfires or Merchants costs a flat 10 Souls.');

    let run = createNewRun('ironclad', 5501, CONTENT_REGISTRY);
    run.relics = [];
    addRelicToState(run, 'smiling_mask', def, CONTENT_REGISTRY);
    const merge = addRelicToState(run, 'smiling_mask', def, CONTENT_REGISTRY);
    expect(merge.merged).toBe(true);
    expect(merge.newLevel).toBe(2);

    const restored = JSON.parse(JSON.stringify(run)) as GameState;
    expect(restored.relics.some((r) => r.defId === 'smiling_mask' && r.copies === 2 && r.equipped)).toBe(true);
  });

  it('sets flat Bonfire and Shop purify cost across Lv.1-Lv.5 regardless of purifiesUsed, and ignores when unequipped', () => {
    const reg = CONTENT_REGISTRY;
    const expectedCosts = [50, 40, 30, 20, 10];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedCosts.length; i++) {
      let run = createNewRun('ironclad', 5510 + i, reg, 0, 'dev');
      run.relics = [{ defId: 'smiling_mask', copies: copyThresholds[i], equipped: true }];
      run.purifiesUsed = 4; // Normal cost would be 60 + 4*35 = 200
      run.souls = 500;
      expect(getPurifyCost(run.purifiesUsed, run, reg)).toBe(expectedCosts[i]);
      expect(getShopPurifyCost(run.purifiesUsed, run, reg)).toBe(expectedCosts[i]);

      // Bonfire purify charges flat cost and stays flat after purifiesUsed increments
      run = purifyCardAtBonfire(run, run.deck[0].uid, reg);
      expect(run.souls).toBe(500 - expectedCosts[i]);
      expect(run.purifiesUsed).toBe(5);
      expect(getPurifyCost(run.purifiesUsed, run, reg)).toBe(expectedCosts[i]);

      // Shop purify charges flat cost as well
      const shopNode = findNodeByType(run, 'shop');
      run = interactWithNodeAction(run, shopNode.id, reg);
      expect(run.shop!.purifyCost).toBe(expectedCosts[i]);
      const soulsBeforeShop = run.souls;
      run = purifyCardAtShop(run, run.deck[0].uid, reg);
      expect(run.souls).toBe(soulsBeforeShop - expectedCosts[i]);
    }

    // Unequipped Smiling Mask uses normal escalating purify cost (60 + 3*35 = 165)
    let unequippedRun = createNewRun('ironclad', 5520, reg, 0, 'dev');
    unequippedRun.relics = [{ defId: 'smiling_mask', copies: 11, equipped: false }];
    unequippedRun.purifiesUsed = 3;
    unequippedRun.souls = 500;
    expect(getPurifyCost(unequippedRun.purifiesUsed, unequippedRun, reg)).toBe(165);
    unequippedRun = purifyCardAtBonfire(unequippedRun, unequippedRun.deck[0].uid, reg);
    expect(unequippedRun.souls).toBe(335);
  });
});

describe('Dream Catcher Relic (`dream_catcher`)', () => {
  it('has correct metadata, nonScalable duplicate salvage (+75 Souls), and save/load', () => {
    const def = CONTENT_REGISTRY.relics['dream_catcher'];
    expect(def).toBeDefined();
    expect(def.id).toBe('dream_catcher');
    expect(def.name).toBe('Dream Catcher');
    expect(def.rarity).toBe('common');
    expect(def.nonScalable).toBe(true);
    expect(def.hook).toBe('onBonfireRest');
    expect(def.effectKind).toBe('bonfire_rest_card_reward');
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(def.descriptionTemplate).toBe(
      'The first time you Rest at each Bonfire, receive a bonus card reward.',
    );

    const run = createNewRun('ironclad', 5601, CONTENT_REGISTRY);
    run.relics = [];
    run.souls = 10;
    const first = addRelicToState(run, 'dream_catcher', def, CONTENT_REGISTRY);
    expect(first.merged).toBe(false);
    expect(first.dismantledForSouls).toBeUndefined();

    const dup = addRelicToState(run, 'dream_catcher', def, CONTENT_REGISTRY);
    expect(dup.merged).toBe(false);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(85);
    expect(run.relics[0].copies).toBe(1);
  });

  it('grants a card reward once per Bonfire on Rest, allows different Bonfires, and ignores when unequipped', () => {
    const reg = CONTENT_REGISTRY;
    let run = createNewRun('ironclad', 5602, reg);
    run.relics = [{ defId: 'dream_catcher', copies: 1, equipped: true }];
    const bonfires = Object.values(run.map.nodes).filter((n) => n.type === 'bonfire');
    expect(bonfires.length).toBeGreaterThanOrEqual(2);

    // 1. First rest at Bonfire A -> triggers card reward
    run.currentNodeId = bonfires[0].id;
    run = restAtBonfire(run, reg);
    expect(run.screen).toBe('reward');
    expect(run.reward).not.toBeNull();
    expect(run.reward!.cardChoices).toHaveLength(3);
    expect(run.restedBonfireIds).toContain(bonfires[0].id);

    const chosenId = run.reward!.cardChoices[0];
    const deckBefore = run.deck.length;
    run = claimCardReward(run, chosenId, reg);
    expect(run.deck.length).toBe(deckBefore + 1);
    run.reward = null;
    run.screen = 'bonfire';

    // 2. Second rest at SAME Bonfire A -> does NOT trigger another reward
    run = restAtBonfire(run, reg);
    expect(run.screen).toBe('bonfire');
    expect(run.reward).toBeNull();

    // 3. Rest at DIFFERENT Bonfire B -> DOES trigger a reward
    run.currentNodeId = bonfires[1].id;
    run = restAtBonfire(run, reg);
    expect(run.screen).toBe('reward');
    expect(run.reward!.cardChoices).toHaveLength(3);
    expect(run.restedBonfireIds).toContain(bonfires[1].id);

    // 4. Unequipped Dream Catcher at a fresh Bonfire -> no reward
    let unequippedRun = createNewRun('ironclad', 5603, reg);
    unequippedRun.relics = [{ defId: 'dream_catcher', copies: 1, equipped: false }];
    unequippedRun.screen = 'bonfire';
    unequippedRun = restAtBonfire(unequippedRun, reg);
    expect(unequippedRun.screen).toBe('bonfire');
    expect(unequippedRun.reward).toBeNull();
    expect(unequippedRun.restedBonfireIds).toHaveLength(0);
  });
});

describe('Eternal Feather Relic (`eternal_feather`)', () => {
  it('has correct metadata, rarity, scaling [3, 5, 7, 10, 14] per 5 cards, merge, and save/load', () => {
    const def = CONTENT_REGISTRY.relics['eternal_feather'];
    expect(def).toBeDefined();
    expect(def.id).toBe('eternal_feather');
    expect(def.name).toBe('Undying Plume');
    expect(def.rarity).toBe('uncommon');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onBattleEnd');
    expect(def.effectKind).toBe('eternal_feather_heal');
    expect(def.valuesByLevel).toEqual([3, 5, 7, 10, 14]);
    expect(def.descriptionTemplate).toBe(
      'Start each combat with +{val} Block per 5 cards in your deck. At the end of combat, heal {val} HP per 5 cards in your deck.',
    );

    expect(getEternalFeatherHeal(1, 4)).toBe(0);
    expect(getEternalFeatherHeal(1, 5)).toBe(3);
    expect(getEternalFeatherHeal(1, 14)).toBe(6);
    expect(getEternalFeatherHeal(4, 15)).toBe(21); // Lv.3 -> 7 * floor(15/5)
    expect(getEternalFeatherHeal(11, 15)).toBe(42); // Lv.5 -> 14 * floor(15/5)

    const run = createNewRun('ironclad', 5701, CONTENT_REGISTRY);
    run.relics = [];
    addRelicToState(run, 'eternal_feather', def, CONTENT_REGISTRY);
    const merge = addRelicToState(run, 'eternal_feather', def, CONTENT_REGISTRY);
    expect(merge.merged).toBe(true);
    expect(merge.newLevel).toBe(2);
    expect(getRelicLevel(run.relics[0].copies)).toBe(2);
  });

  it('grants Block at combat start and heals floor(deck/5)*val HP at combat end across Lv.1-Lv.5, caps at maxHp, and ignores unequipped', () => {
    const reg = CONTENT_REGISTRY;
    const valsPer5 = [3, 5, 7, 10, 14];
    const copyThresholds = [1, 2, 4, 7, 11];

    // 1. Scaling across Lv.1..Lv.5 with 17 cards in deck -> 3 * val
    for (let i = 0; i < valsPer5.length; i++) {
      let run = createNewRun('ironclad', 5710 + i, reg);
      run.attributes.endurance = 0;
      run.relics = [{ defId: 'eternal_feather', copies: copyThresholds[i], equipped: true }];
      while (run.deck.length < 17) {
        run.deck.push({ uid: `ef_${run.deck.length}`, defId: 'ic_strike', upgrades: 0 });
      }
      run.maxHp = 100;
      run.hp = 40;
      run = moveToNode(run, findAdjacentMinionNode(run), reg);
      const expectedAmt = 3 * valsPer5[i];
      expect(run.combat!.block).toBe(expectedAmt);
      expect(run.combat!.log.some((l) => l.includes(`Undying Plume: +${expectedAmt} Block`))).toBe(true);
      for (const e of run.combat!.enemies) e.hp = 0;
      run = endTurnAction(run, reg);
      expect(run.combat!.result).toBe('victory');
      expect(run.hp).toBe(40 + expectedAmt);
      expect(run.combat!.log.some((l) => l.includes(`Undying Plume: Healed ${expectedAmt} HP`))).toBe(true);
      expect(run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'eternal_feather')).toBe(true);
    }

    // 2. Deck < 5 cards -> 0 Block & 0 healing, no log
    let smallRun = createNewRun('ironclad', 5720, reg);
    smallRun.attributes.endurance = 0;
    smallRun.relics = [{ defId: 'eternal_feather', copies: 11, equipped: true }];
    smallRun.deck = smallRun.deck.slice(0, 4);
    smallRun.maxHp = 100;
    smallRun.hp = 40;
    smallRun = moveToNode(smallRun, findAdjacentMinionNode(smallRun), reg);
    expect(smallRun.combat!.block).toBe(0);
    for (const e of smallRun.combat!.enemies) e.hp = 0;
    smallRun = endTurnAction(smallRun, reg);
    expect(smallRun.hp).toBe(40);
    expect(smallRun.combat!.log.some((l) => l.includes('Undying Plume'))).toBe(false);

    // 3. Unequipped Eternal Feather -> 0 Block & 0 healing
    let unequippedRun = createNewRun('ironclad', 5721, reg);
    unequippedRun.attributes.endurance = 0;
    unequippedRun.relics = [{ defId: 'eternal_feather', copies: 11, equipped: false }];
    unequippedRun.maxHp = 100;
    unequippedRun.hp = 40;
    unequippedRun = moveToNode(unequippedRun, findAdjacentMinionNode(unequippedRun), reg);
    expect(unequippedRun.combat!.block).toBe(0);
    for (const e of unequippedRun.combat!.enemies) e.hp = 0;
    unequippedRun = endTurnAction(unequippedRun, reg);
    expect(unequippedRun.hp).toBe(40);
    expect(unequippedRun.combat!.log.some((l) => l.includes('Undying Plume'))).toBe(false);
  });
});

describe('Question Card Relic (`question_card`)', () => {
  it('has correct metadata, nonScalable duplicate salvage (+75 Souls), and offers +1 card choice in rewards/chests/Dream Catcher', () => {
    const reg = CONTENT_REGISTRY;
    const def = reg.relics['question_card'];
    expect(def).toBeDefined();
    expect(def.id).toBe('question_card');
    expect(def.name).toBe("Riddler's Folio");
    expect(def.rarity).toBe('uncommon');
    expect(def.nonScalable).toBe(true);
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('card_reward_extra_choices');
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(def.descriptionTemplate).toBe('Future card rewards contain +{val} additional card choice.');

    const dupRun = createNewRun('ironclad', 5801, reg);
    dupRun.relics = [];
    dupRun.souls = 0;
    addRelicToState(dupRun, 'question_card', def, reg);
    const dup = addRelicToState(dupRun, 'question_card', def, reg);
    expect(dup.merged).toBe(false);
    expect(dup.dismantledForSouls).toBe(75);
    expect(dupRun.souls).toBe(75);

    // 1. Combat reward (Elite guarantees card drop) offers 4 choices when equipped
    let eliteRun = createNewRun('ironclad', 5802, reg, 0, 'dev');
    eliteRun.relics = [{ defId: 'question_card', copies: 1, equipped: true }];
    const eliteNode = findNodeByType(eliteRun, 'elite');
    eliteRun.playerX = eliteNode.x;
    eliteRun.playerY = eliteNode.y;
    eliteRun = interactWithNodeAction(eliteRun, eliteNode.id, reg);
    for (const e of eliteRun.combat!.enemies) e.hp = 0;
    eliteRun = endTurnAction(eliteRun, reg);
    expect(eliteRun.reward!.cardChoices).toHaveLength(4);

    // 2. Treasure chest offers 4 choices
    let chestRun = createNewRun('ironclad', 5803, reg, 0, 'dev');
    chestRun.relics = [{ defId: 'question_card', copies: 1, equipped: true }];
    const treasureNode = findNodeByType(chestRun, 'treasure');
    chestRun = interactWithNodeAction(chestRun, treasureNode.id, reg);
    expect(chestRun.reward!.cardChoices).toHaveLength(4);

    // 3. Dream Catcher Bonfire rest offers 4 choices
    let dcRun = createNewRun('ironclad', 5804, reg);
    dcRun.relics = [
      { defId: 'question_card', copies: 1, equipped: true },
      { defId: 'dream_catcher', copies: 1, equipped: true },
    ];
    dcRun = restAtBonfire(dcRun, reg);
    expect(dcRun.reward!.cardChoices).toHaveLength(4);

    // 4. Unequipped Question Card offers standard 3 choices
    let unequippedRun = createNewRun('ironclad', 5805, reg, 0, 'dev');
    unequippedRun.relics = [{ defId: 'question_card', copies: 1, equipped: false }];
    const chest2 = findNodeByType(unequippedRun, 'treasure');
    unequippedRun = interactWithNodeAction(unequippedRun, chest2.id, reg);
    expect(unequippedRun.reward!.cardChoices).toHaveLength(3);
  });
});

describe('Egg Relics (`molten_egg`, `toxic_egg`, `frozen_egg`)', () => {
  it('all three have correct metadata and nonScalable duplicate salvage (+75 Souls)', () => {
    const specs = [
      { id: 'molten_egg', name: 'Cinder Ovum', effectKind: 'add_attack_upgrade', desc: 'Attack' },
      { id: 'toxic_egg', name: 'Blight Ovum', effectKind: 'add_skill_upgrade', desc: 'Skill' },
      { id: 'frozen_egg', name: 'Rime Ovum', effectKind: 'add_power_upgrade', desc: 'Power' },
    ] as const;

    for (const spec of specs) {
      const def = CONTENT_REGISTRY.relics[spec.id];
      expect(def).toBeDefined();
      expect(def.name).toBe(spec.name);
      expect(def.rarity).toBe('uncommon');
      expect(def.nonScalable).toBe(true);
      expect(def.hook).toBe('onCardAddedToDeck');
      expect(def.effectKind).toBe(spec.effectKind);
      expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
      expect(def.descriptionTemplate).toBe(
        `Whenever you add a${spec.desc === 'Attack' ? 'n' : ''} ${spec.desc} card to your deck, it is Upgraded.`,
      );

      const run = createNewRun('ironclad', 5900, CONTENT_REGISTRY);
      run.relics = [];
      run.souls = 0;
      addRelicToState(run, spec.id, def, CONTENT_REGISTRY);
      const dup = addRelicToState(run, spec.id, def, CONTENT_REGISTRY);
      expect(dup.merged).toBe(false);
      expect(dup.dismantledForSouls).toBe(75);
      expect(run.souls).toBe(75);
    }
  });

  it('upgrades matching card type on reward/shop deck addition, skips other types & curses, and ignores when unequipped', () => {
    const reg = CONTENT_REGISTRY;

    // 1. Molten Egg upgrades Attacks only
    let moltenRun = createNewRun('ironclad', 5910, reg);
    moltenRun.relics = [{ defId: 'molten_egg', copies: 1, equipped: true }];
    moltenRun.reward = {
      sourceNodeId: moltenRun.currentNodeId,
      soulsGained: 0,
      recoveredBloodstainSouls: 0,
      cardChoices: ['ic_pommel_strike'],
      cardClaimed: false,
      relicDropId: null,
      relicClaimed: true,
      relicPouchGained: false,
      isBoss: false,
    };
    moltenRun = claimCardReward(moltenRun, 'ic_pommel_strike', reg);
    expect(moltenRun.deck[moltenRun.deck.length - 1]).toMatchObject({ defId: 'ic_pommel_strike', upgrades: 1 });

    moltenRun.reward!.cardClaimed = false;
    moltenRun = claimCardReward(moltenRun, 'ic_shrug_it_off', reg);
    expect(moltenRun.deck[moltenRun.deck.length - 1]).toMatchObject({ defId: 'ic_shrug_it_off', upgrades: 0 });

    moltenRun.reward!.cardClaimed = false;
    moltenRun = claimCardReward(moltenRun, 'ic_inflame', reg);
    expect(moltenRun.deck[moltenRun.deck.length - 1]).toMatchObject({ defId: 'ic_inflame', upgrades: 0 });

    // 2. Toxic Egg upgrades Skills only (tested via shop purchase)
    let toxicRun = createNewRun('ironclad', 5911, reg, 0, 'dev');
    toxicRun.relics = [{ defId: 'toxic_egg', copies: 1, equipped: true }];
    toxicRun.souls = 1000;
    const shopNode = findNodeByType(toxicRun, 'shop');
    toxicRun = interactWithNodeAction(toxicRun, shopNode.id, reg);
    toxicRun.shop!.items = [
      { id: 'test_skill', kind: 'card', defId: 'ic_shrug_it_off', price: 65, sold: false },
      { id: 'test_atk', kind: 'card', defId: 'ic_pommel_strike', price: 65, sold: false },
      { id: 'test_pwr', kind: 'card', defId: 'ic_inflame', price: 95, sold: false },
    ];
    toxicRun = buyShopItem(toxicRun, 'test_skill', reg);
    expect(toxicRun.deck[toxicRun.deck.length - 1]).toMatchObject({ defId: 'ic_shrug_it_off', upgrades: 1 });
    toxicRun = buyShopItem(toxicRun, 'test_atk', reg);
    expect(toxicRun.deck[toxicRun.deck.length - 1]).toMatchObject({ defId: 'ic_pommel_strike', upgrades: 0 });
    toxicRun = buyShopItem(toxicRun, 'test_pwr', reg);
    expect(toxicRun.deck[toxicRun.deck.length - 1]).toMatchObject({ defId: 'ic_inflame', upgrades: 0 });

    // 3. Frozen Egg upgrades Powers only
    let frozenRun = createNewRun('ironclad', 5912, reg);
    frozenRun.relics = [{ defId: 'frozen_egg', copies: 1, equipped: true }];
    frozenRun.reward = {
      sourceNodeId: frozenRun.currentNodeId,
      soulsGained: 0,
      recoveredBloodstainSouls: 0,
      cardChoices: ['ic_inflame'],
      cardClaimed: false,
      relicDropId: null,
      relicClaimed: true,
      relicPouchGained: false,
      isBoss: false,
    };
    frozenRun = claimCardReward(frozenRun, 'ic_inflame', reg);
    expect(frozenRun.deck[frozenRun.deck.length - 1]).toMatchObject({ defId: 'ic_inflame', upgrades: 1 });
    frozenRun.reward!.cardClaimed = false;
    frozenRun = claimCardReward(frozenRun, 'ic_pommel_strike', reg);
    expect(frozenRun.deck[frozenRun.deck.length - 1]).toMatchObject({ defId: 'ic_pommel_strike', upgrades: 0 });
    frozenRun.reward!.cardClaimed = false;
    frozenRun = claimCardReward(frozenRun, 'ic_shrug_it_off', reg);
    expect(frozenRun.deck[frozenRun.deck.length - 1]).toMatchObject({ defId: 'ic_shrug_it_off', upgrades: 0 });

    // 4. Temporary in-combat Attacks (Anger) are NOT upgraded by Molten Egg, and unequipped Eggs do NOT upgrade
    let combatRun = createNewRun('ironclad', 5913, reg);
    combatRun.relics = [{ defId: 'molten_egg', copies: 1, equipped: true }];
    combatRun = moveToNode(combatRun, findAdjacentMinionNode(combatRun), reg);
    combatRun.combat!.energy = 3;
    combatRun.combat!.hand = [{ uid: 'me_anger', defId: 'ic_anger', upgrades: 0 }];
    combatRun.combat!.discardPile = [];
    combatRun = playCardAction(combatRun, 'me_anger', combatRun.combat!.enemies[0].uid, reg);
    expect(combatRun.combat!.discardPile.filter((c) => c.defId === 'ic_anger').every((c) => c.upgrades === 0)).toBe(true);

    let unequippedRun = createNewRun('ironclad', 5914, reg);
    unequippedRun.relics = [
      { defId: 'molten_egg', copies: 1, equipped: false },
      { defId: 'toxic_egg', copies: 1, equipped: false },
      { defId: 'frozen_egg', copies: 1, equipped: false },
    ];
    unequippedRun.reward = {
      sourceNodeId: unequippedRun.currentNodeId,
      soulsGained: 0,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: false,
      relicDropId: null,
      relicClaimed: true,
      relicPouchGained: false,
      isBoss: false,
    };
    for (const cid of ['ic_pommel_strike', 'ic_shrug_it_off', 'ic_inflame']) {
      unequippedRun.reward!.cardClaimed = false;
      unequippedRun = claimCardReward(unequippedRun, cid, reg);
      expect(unequippedRun.deck[unequippedRun.deck.length - 1].upgrades).toBe(0);
    }
  });
});

describe('Unceasing Top Relic (`unceasing_top`)', () => {
  it('has correct metadata, nonScalable duplicate salvage (+75 Souls), and draws 1 when hand empties mid-turn', () => {
    const reg = CONTENT_REGISTRY;
    const def = reg.relics['unceasing_top'];
    expect(def).toBeDefined();
    expect(def.id).toBe('unceasing_top');
    expect(def.name).toBe('Perpetual Spindle');
    expect(def.rarity).toBe('rare');
    expect(def.nonScalable).toBe(true);
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('empty_hand_draw');
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(def.descriptionTemplate).toBe('Whenever your hand becomes empty during your turn, draw {val} card.');

    const dupRun = createNewRun('ironclad', 6001, reg);
    dupRun.relics = [];
    dupRun.souls = 0;
    addRelicToState(dupRun, 'unceasing_top', def, reg);
    const dup = addRelicToState(dupRun, 'unceasing_top', def, reg);
    expect(dup.dismantledForSouls).toBe(75);
    expect(dupRun.souls).toBe(75);

    // 1. Playing the last card in hand draws 1 card from draw/discard
    let run = createNewRun('ironclad', 6002, reg);
    run.relics = [{ defId: 'unceasing_top', copies: 1, equipped: true }];
    run = moveToNode(run, findAdjacentMinionNode(run), reg);
    run.combat!.enemies[0].hp = 200;
    run.combat!.enemies[0].maxHp = 200;
    run.combat!.energy = 5;
    run.combat!.hand = [{ uid: 'ut_1', defId: 'ic_strike', upgrades: 0 }];
    run.combat!.drawPile = [{ uid: 'ut_draw', defId: 'ic_defend', upgrades: 0 }];
    run.combat!.discardPile = [];
    run.combat!.vfxQueue = [];
    run = playCardAction(run, 'ut_1', run.combat!.enemies[0].uid, reg);
    expect(run.combat!.hand).toHaveLength(1);
    expect(run.combat!.hand[0].uid).toBe('ut_draw');
    expect(run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'unceasing_top')).toBe(true);
    expect(run.combat!.log.some((l) => l.includes('Perpetual Spindle: Hand empty — drew 1 card(s).'))).toBe(true);

    // 2. Playing a card that exhausts the only other card in hand (True Grit+) empties hand and triggers Unceasing Top
    let choiceRun = createNewRun('ironclad', 6003, reg);
    choiceRun.relics = [{ defId: 'unceasing_top', copies: 1, equipped: true }];
    choiceRun = moveToNode(choiceRun, findAdjacentMinionNode(choiceRun), reg);
    choiceRun.combat!.energy = 3;
    choiceRun.combat!.hand = [
      { uid: 'ut_tg', defId: 'ic_true_grit', upgrades: 1 },
      { uid: 'ut_burn', defId: 'ic_strike', upgrades: 0 },
    ];
    choiceRun.combat!.drawPile = [{ uid: 'ut_next', defId: 'ic_defend', upgrades: 0 }];
    choiceRun.combat!.discardPile = [];
    choiceRun = playCardAction(choiceRun, 'ut_tg', undefined, reg);
    expect(choiceRun.combat!.pendingChoice).toBeNull();
    expect(choiceRun.combat!.exhaustPile.some((c) => c.uid === 'ut_burn')).toBe(true);
    expect(choiceRun.combat!.hand).toHaveLength(1);
    expect(choiceRun.combat!.hand[0].uid).toBe('ut_next');
  });

  it('respects no_draw, empty draw+discard piles, end-of-turn discard, and unequipped state', () => {
    const reg = CONTENT_REGISTRY;

    // 1. Respects no_draw status
    let noDrawRun = createNewRun('ironclad', 6010, reg);
    noDrawRun.relics = [{ defId: 'unceasing_top', copies: 1, equipped: true }];
    noDrawRun = moveToNode(noDrawRun, findAdjacentMinionNode(noDrawRun), reg);
    noDrawRun.combat!.energy = 3;
    noDrawRun.combat!.playerStatuses.no_draw = 1;
    noDrawRun.combat!.hand = [{ uid: 'nd_1', defId: 'ic_strike', upgrades: 0 }];
    noDrawRun.combat!.drawPile = [{ uid: 'nd_draw', defId: 'ic_defend', upgrades: 0 }];
    noDrawRun.combat!.discardPile = [];
    noDrawRun = playCardAction(noDrawRun, 'nd_1', noDrawRun.combat!.enemies[0].uid, reg);
    expect(noDrawRun.combat!.hand).toHaveLength(0);

    // 2. Empty draw + discard (Exhausting the only card with nothing in draw/discard) does NOT crash or draw
    let emptyRun = createNewRun('ironclad', 6011, reg);
    emptyRun.relics = [{ defId: 'unceasing_top', copies: 1, equipped: true }];
    emptyRun = moveToNode(emptyRun, findAdjacentMinionNode(emptyRun), reg);
    emptyRun.combat!.energy = 3;
    emptyRun.combat!.hand = [{ uid: 'em_1', defId: 'ic_impervious', upgrades: 0 }];
    emptyRun.combat!.drawPile = [];
    emptyRun.combat!.discardPile = [];
    emptyRun.combat!.vfxQueue = [];
    emptyRun = playCardAction(emptyRun, 'em_1', undefined, reg);
    expect(emptyRun.combat!.hand).toHaveLength(0);
    expect(emptyRun.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'unceasing_top')).toBe(false);

    // 3. End-of-turn hand discard does NOT trigger Unceasing Top during enemy turn
    let eotRun = createNewRun('ironclad', 6013, reg);
    eotRun.hp = 999;
    eotRun.maxHp = 999;
    eotRun.relics = [{ defId: 'unceasing_top', copies: 1, equipped: true }];
    eotRun = moveToNode(eotRun, findAdjacentMinionNode(eotRun), reg);
    eotRun.combat!.hand = [{ uid: 'eot_1', defId: 'ic_strike', upgrades: 0 }];
    eotRun.combat!.drawPile = [{ uid: 'eot_draw', defId: 'ic_defend', upgrades: 0 }];
    eotRun.combat!.vfxQueue = [];
    eotRun = endTurnAction(eotRun, reg);
    expect(eotRun.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'unceasing_top')).toBe(false);

    // 4. Unequipped Unceasing Top does NOT draw when hand becomes empty
    let unequippedRun = createNewRun('ironclad', 6012, reg);
    unequippedRun.relics = [{ defId: 'unceasing_top', copies: 1, equipped: false }];
    unequippedRun = moveToNode(unequippedRun, findAdjacentMinionNode(unequippedRun), reg);
    unequippedRun.combat!.energy = 3;
    unequippedRun.combat!.hand = [{ uid: 'un_1', defId: 'ic_strike', upgrades: 0 }];
    unequippedRun.combat!.drawPile = [{ uid: 'un_draw', defId: 'ic_defend', upgrades: 0 }];
    unequippedRun = playCardAction(unequippedRun, 'un_1', unequippedRun.combat!.enemies[0].uid, reg);
    expect(unequippedRun.combat!.hand).toHaveLength(0);
  });
});

describe('Bird-Faced Urn Relic (`bird_faced_urn`)', () => {
  it('has correct metadata, rarity, scaling [5, 8, 12, 16, 22], merge, and save/load', () => {
    const def = CONTENT_REGISTRY.relics['bird_faced_urn'];
    expect(def).toBeDefined();
    expect(def.id).toBe('bird_faced_urn');
    expect(def.name).toBe('Raven-Beak Urn');
    expect(def.rarity).toBe('rare');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onPowerPlayed');
    expect(def.effectKind).toBe('power_heal');
    expect(def.valuesByLevel).toEqual([5, 8, 12, 16, 22]);
    expect(def.descriptionTemplate).toBe('Whenever you play a Power card, heal {val} HP and gain {val} Block.');

    expect(formatRelicDescription(def, 1)).toBe('Whenever you play a Power card, heal 5 HP and gain 5 Block.');
    expect(formatRelicDescription(def, 2)).toBe('Whenever you play a Power card, heal 8 HP and gain 8 Block.');
    expect(formatRelicDescription(def, 4)).toBe('Whenever you play a Power card, heal 12 HP and gain 12 Block.');
    expect(formatRelicDescription(def, 7)).toBe('Whenever you play a Power card, heal 16 HP and gain 16 Block.');
    expect(formatRelicDescription(def, 11)).toBe('Whenever you play a Power card, heal 22 HP and gain 22 Block.');

    const run = createNewRun('ironclad', 6101, CONTENT_REGISTRY);
    run.relics = [];
    addRelicToState(run, 'bird_faced_urn', def, CONTENT_REGISTRY);
    const merge = addRelicToState(run, 'bird_faced_urn', def, CONTENT_REGISTRY);
    expect(merge.merged).toBe(true);
    expect(merge.newLevel).toBe(2);
  });

  it('heals and grants Block on Power plays across Lv.1-Lv.5, ignores Attacks/Skills, caps at maxHp, and ignores unequipped', () => {
    const reg = CONTENT_REGISTRY;
    const expectedValues = [5, 8, 12, 16, 22];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedValues.length; i++) {
      let run = createNewRun('ironclad', 6110 + i, reg);
      run.attributes.endurance = 0;
      run.relics = [{ defId: 'bird_faced_urn', copies: copyThresholds[i], equipped: true }];
      run.maxHp = 100;
      run.hp = 50;
      run = moveToNode(run, findAdjacentMinionNode(run), reg);
      run.combat!.enemies[0].hp = 200;
      run.combat!.enemies[0].maxHp = 200;
      run.combat!.energy = 5;
      run.combat!.hand = [
        { uid: 'bfu_atk', defId: 'ic_strike', upgrades: 0 },
        { uid: 'bfu_skl', defId: 'ic_defend', upgrades: 0 },
        { uid: 'bfu_pwr', defId: 'ic_inflame', upgrades: 0 },
      ];
      run = playCardAction(run, 'bfu_atk', run.combat!.enemies[0].uid, reg);
      run = playCardAction(run, 'bfu_skl', undefined, reg);
      expect(run.hp).toBe(50);

      const blockBeforePower = run.combat!.block;
      run = playCardAction(run, 'bfu_pwr', undefined, reg);
      expect(run.hp).toBe(50 + expectedValues[i]);
      expect(run.combat!.block).toBe(blockBeforePower + expectedValues[i]);
      expect(
        run.combat!.log.some((l) =>
          l.includes(`Raven-Beak Urn: Healed ${expectedValues[i]} HP and gained +${expectedValues[i]} Block.`),
        ),
      ).toBe(true);
      expect(run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'bird_faced_urn')).toBe(true);
    }

    // Full HP still grants Block and emits relic_proc VFX
    let fullRun = createNewRun('ironclad', 6119, reg);
    fullRun.attributes.endurance = 0;
    fullRun.relics = [{ defId: 'bird_faced_urn', copies: 1, equipped: true }];
    fullRun.maxHp = 100;
    fullRun.hp = 100;
    fullRun = moveToNode(fullRun, findAdjacentMinionNode(fullRun), reg);
    fullRun.combat!.energy = 5;
    fullRun.combat!.hand = [{ uid: 'bfu_full', defId: 'ic_inflame', upgrades: 0 }];
    fullRun = playCardAction(fullRun, 'bfu_full', undefined, reg);
    expect(fullRun.hp).toBe(100);
    expect(fullRun.combat!.block).toBe(5);
    expect(fullRun.combat!.log.some((l) => l.includes('Raven-Beak Urn: +5 Block.'))).toBe(true);
    expect(fullRun.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'bird_faced_urn')).toBe(true);

    // Unequipped Bird-Faced Urn -> no heal or Block
    let unequippedRun = createNewRun('ironclad', 6120, reg);
    unequippedRun.attributes.endurance = 0;
    unequippedRun.relics = [{ defId: 'bird_faced_urn', copies: 11, equipped: false }];
    unequippedRun.maxHp = 100;
    unequippedRun.hp = 50;
    unequippedRun = moveToNode(unequippedRun, findAdjacentMinionNode(unequippedRun), reg);
    unequippedRun.combat!.energy = 5;
    unequippedRun.combat!.hand = [{ uid: 'bfu_un', defId: 'ic_inflame', upgrades: 0 }];
    unequippedRun = playCardAction(unequippedRun, 'bfu_un', undefined, reg);
    expect(unequippedRun.hp).toBe(50);
    expect(unequippedRun.combat!.block).toBe(0);
  });
});

describe('Du-Vu Doll Relic (`du_vu_doll`)', () => {
  it('has correct metadata, rarity, scaling [1, 2, 2, 3, 4] per Curse, merge, and save/load', () => {
    const def = CONTENT_REGISTRY.relics['du_vu_doll'];
    expect(def).toBeDefined();
    expect(def.id).toBe('du_vu_doll');
    expect(def.name).toBe('Hexed Poppet');
    expect(def.rarity).toBe('rare');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onBattleStart');
    expect(def.effectKind).toBe('curse_strength');
    expect(def.valuesByLevel).toEqual([1, 2, 2, 3, 4]);
    expect(def.descriptionTemplate).toBe(
      'Start each combat with +{val} Strength for each Curse card in your deck.',
    );

    expect(formatRelicDescription(def, 1)).toBe('Start each combat with +1 Strength for each Curse card in your deck.');
    expect(formatRelicDescription(def, 2)).toBe('Start each combat with +2 Strength for each Curse card in your deck.');
    expect(formatRelicDescription(def, 4)).toBe('Start each combat with +2 Strength for each Curse card in your deck.');
    expect(formatRelicDescription(def, 7)).toBe('Start each combat with +3 Strength for each Curse card in your deck.');
    expect(formatRelicDescription(def, 11)).toBe('Start each combat with +4 Strength for each Curse card in your deck.');

    const run = createNewRun('ironclad', 6201, CONTENT_REGISTRY);
    run.relics = [];
    addRelicToState(run, 'du_vu_doll', def, CONTENT_REGISTRY);
    const merge = addRelicToState(run, 'du_vu_doll', def, CONTENT_REGISTRY);
    expect(merge.merged).toBe(true);
    expect(merge.newLevel).toBe(2);
  });

  it('grants +val Strength per Curse in deck across Lv.1-Lv.5, grants 0 with no Curses, and ignores unequipped', () => {
    const reg = CONTENT_REGISTRY;
    const valsPerCurse = [1, 2, 2, 3, 4];
    const copyThresholds = [1, 2, 4, 7, 11];

    // 1. 0 Curses -> 0 Strength, no log/VFX
    let zeroRun = createNewRun('ironclad', 6210, reg);
    zeroRun.attributes.might = 0;
    zeroRun.relics = [{ defId: 'du_vu_doll', copies: 11, equipped: true }];
    zeroRun = moveToNode(zeroRun, findAdjacentMinionNode(zeroRun), reg);
    expect(zeroRun.combat!.playerStatuses.strength ?? 0).toBe(0);
    expect(zeroRun.combat!.log.some((l) => l.includes('Hexed Poppet'))).toBe(false);

    // 2. 3 Curses across Lv.1..Lv.5 -> 3 * val Strength
    for (let i = 0; i < valsPerCurse.length; i++) {
      let run = createNewRun('ironclad', 6220 + i, reg);
      run.attributes.might = 0;
      run.relics = [{ defId: 'du_vu_doll', copies: copyThresholds[i], equipped: true }];
      run.deck.push(
        { uid: 'dv_c1', defId: 'hollowing_curse', upgrades: 0 },
        { uid: 'dv_c2', defId: 'doubt', upgrades: 0 },
        { uid: 'dv_c3', defId: 'regret', upgrades: 0 },
      );
      run = moveToNode(run, findAdjacentMinionNode(run), reg);
      const expectedStr = 3 * valsPerCurse[i];
      expect(run.combat!.playerStatuses.strength).toBe(expectedStr);
      expect(run.combat!.log.some((l) => l.includes(`Hexed Poppet: Found 3 curse(s), gained +${expectedStr} Strength.`))).toBe(true);
      expect(run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'du_vu_doll')).toBe(true);
    }

    // 3. Unequipped Du-Vu Doll with 3 Curses -> 0 Strength
    let unequippedRun = createNewRun('ironclad', 6230, reg);
    unequippedRun.attributes.might = 0;
    unequippedRun.relics = [{ defId: 'du_vu_doll', copies: 11, equipped: false }];
    unequippedRun.deck.push(
      { uid: 'dv_u1', defId: 'hollowing_curse', upgrades: 0 },
      { uid: 'dv_u2', defId: 'doubt', upgrades: 0 },
    );
    unequippedRun = moveToNode(unequippedRun, findAdjacentMinionNode(unequippedRun), reg);
    expect(unequippedRun.combat!.playerStatuses.strength ?? 0).toBe(0);
  });
});

describe('Ginger & Turnip Relics (`ginger`, `turnip`)', () => {
  it('both have correct metadata, nonScalable duplicate salvage (+75 Souls), and save/load', () => {
    const ginger = CONTENT_REGISTRY.relics['ginger'];
    expect(ginger).toBeDefined();
    expect(ginger.rarity).toBe('rare');
    expect(ginger.nonScalable).toBe(true);
    expect(ginger.hook).toBe('passive');
    expect(ginger.effectKind).toBe('prevent_weak');
    expect(ginger.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(ginger.descriptionTemplate).toBe('You can no longer become Weakened.');

    const turnip = CONTENT_REGISTRY.relics['turnip'];
    expect(turnip).toBeDefined();
    expect(turnip.rarity).toBe('rare');
    expect(turnip.nonScalable).toBe(true);
    expect(turnip.hook).toBe('passive');
    expect(turnip.effectKind).toBe('prevent_frail');
    expect(turnip.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(turnip.descriptionTemplate).toBe('You can no longer become Frail.');

    const run = createNewRun('ironclad', 6301, CONTENT_REGISTRY);
    run.relics = [];
    run.souls = 0;
    addRelicToState(run, 'ginger', ginger, CONTENT_REGISTRY);
    expect(addRelicToState(run, 'ginger', ginger, CONTENT_REGISTRY).dismantledForSouls).toBe(75);
    addRelicToState(run, 'turnip', turnip, CONTENT_REGISTRY);
    expect(addRelicToState(run, 'turnip', turnip, CONTENT_REGISTRY).dismantledForSouls).toBe(75);
    expect(run.souls).toBe(150);
  });

  it('Ginger blocks Weak (enemy intent + Doubt) and Turnip blocks Frail (enemy intent) without consuming Artifact, while unequipped does not', () => {
    const reg = CONTENT_REGISTRY;

    // 1. Equipped Ginger + Turnip + 1 Artifact:
    //    - Enemy Weak intent blocked by Ginger (Artifact stays 1)
    //    - Doubt end-of-turn Weak blocked by Ginger (Artifact stays 1)
    //    - Enemy Frail intent blocked by Turnip (Artifact stays 1)
    let run = createNewRun('ironclad', 6310, reg);
    run.hp = 999;
    run.maxHp = 999;
    run.relics = [
      { defId: 'ginger', copies: 1, equipped: true },
      { defId: 'turnip', copies: 1, equipped: true },
    ];
    run = moveToNode(run, findAdjacentMinionNode(run), reg);
    run.combat!.playerStatuses.artifact = 1;
    run.combat!.hand = [{ uid: 'gt_doubt', defId: 'doubt', upgrades: 0 }];
    run.combat!.enemies = [
      {
        ...run.combat!.enemies[0],
        hp: 200,
        maxHp: 200,
        currentIntent: { type: 'debuff', status: 'weak', statusAmount: 2, label: 'Weak Test' },
      },
      {
        ...run.combat!.enemies[0],
        uid: 'enemy_frail',
        hp: 200,
        maxHp: 200,
        currentIntent: { type: 'debuff', status: 'frail', statusAmount: 2, label: 'Frail Test' },
      },
    ];

    run = endTurnAction(run, reg);
    expect(run.combat!.playerStatuses.weak ?? 0).toBe(0);
    expect(run.combat!.playerStatuses.frail ?? 0).toBe(0);
    expect(run.combat!.playerStatuses.artifact).toBe(1);
    expect(run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'ginger')).toBe(true);
    expect(run.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'turnip')).toBe(true);
    expect(run.combat!.log.some((l) => l.includes('Ginger:'))).toBe(true);
    expect(run.combat!.log.some((l) => l.includes('Turnip:'))).toBe(true);

    // 2. Ginger does NOT block Frail, Turnip does NOT block Weak, and Vulnerable is not blocked by either
    let crossRun = createNewRun('ironclad', 6311, reg);
    crossRun.hp = 999;
    crossRun.maxHp = 999;
    crossRun.relics = [{ defId: 'ginger', copies: 1, equipped: true }];
    crossRun = moveToNode(crossRun, findAdjacentMinionNode(crossRun), reg);
    crossRun.combat!.playerStatuses = {};
    crossRun.combat!.enemies = [
      {
        ...crossRun.combat!.enemies[0],
        hp: 200,
        maxHp: 200,
        currentIntent: { type: 'debuff', status: 'frail', statusAmount: 2, label: 'Frail Test' },
      },
      {
        ...crossRun.combat!.enemies[0],
        uid: 'enemy_vuln',
        hp: 200,
        maxHp: 200,
        currentIntent: { type: 'debuff', status: 'vulnerable', statusAmount: 2, label: 'Vuln Test' },
      },
    ];
    crossRun = endTurnAction(crossRun, reg);
    expect(crossRun.combat!.playerStatuses.frail).toBe(2);
    expect(crossRun.combat!.playerStatuses.vulnerable).toBe(2);

    // 3. Unequipped Ginger + Turnip allow Weak and Frail to be applied
    let unequippedRun = createNewRun('ironclad', 6312, reg);
    unequippedRun.hp = 999;
    unequippedRun.maxHp = 999;
    unequippedRun.relics = [
      { defId: 'ginger', copies: 1, equipped: false },
      { defId: 'turnip', copies: 1, equipped: false },
    ];
    unequippedRun = moveToNode(unequippedRun, findAdjacentMinionNode(unequippedRun), reg);
    unequippedRun.combat!.playerStatuses = {};
    unequippedRun.combat!.enemies = [
      {
        ...unequippedRun.combat!.enemies[0],
        hp: 200,
        maxHp: 200,
        currentIntent: { type: 'debuff', status: 'weak', statusAmount: 2, label: 'Weak Test' },
      },
      {
        ...unequippedRun.combat!.enemies[0],
        uid: 'enemy_frail_un',
        hp: 200,
        maxHp: 200,
        currentIntent: { type: 'debuff', status: 'frail', statusAmount: 2, label: 'Frail Test' },
      },
    ];
    unequippedRun = endTurnAction(unequippedRun, reg);
    expect(unequippedRun.combat!.playerStatuses.weak).toBe(2);
    expect(unequippedRun.combat!.playerStatuses.frail).toBe(2);
  });
});
