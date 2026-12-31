import { describe, expect, it } from 'vitest';
import { CONTENT_REGISTRY } from '../data/registry';
import {
  buyShopItem,
  chooseEventOption,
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
  resolveCombatChoiceAction,
} from '../engine/game';
import {
  addRelicToState,
  applyShopDiscount,
  formatRelicDescription,
  getRelicLevel,
  getRelicValue,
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

describe('Stone Calendar Relic (`stone_calendar`)', () => {
  it('has correct metadata, rarity, description, and level scaling [52, 70, 95, 125, 160]', () => {
    const def = CONTENT_REGISTRY.relics['stone_calendar'];
    expect(def).toBeDefined();
    expect(def.rarity).toBe('rare');
    expect(def.hook).toBe('onTurnEnd');
    expect(def.effectKind).toBe('stone_calendar_damage');
    expect(def.valuesByLevel).toEqual([52, 70, 95, 125, 160]);
    expect(def.descriptionTemplate).toBe('At the end of Turn 7, deal {val} non-attack damage to ALL enemies.');

    expect(formatRelicDescription(def, 1)).toBe('At the end of Turn 7, deal 52 non-attack damage to ALL enemies.');
    expect(formatRelicDescription(def, 11)).toBe('At the end of Turn 7, deal 160 non-attack damage to ALL enemies.');
  });

  it('deals damage to ALL living enemies at the end of Turn 7 and resolves combat victory', () => {
    const reg = CONTENT_REGISTRY;
    let state = createNewRun('ironclad', 7001, reg);
    state.hp = 999;
    state.maxHp = 999;
    state.relics = [{ defId: 'stone_calendar', copies: 1, equipped: true }];
    state = moveToNode(state, findAdjacentMinionNode(state), reg);

    for (const e of state.combat!.enemies) {
      e.maxHp = 40;
      e.hp = 40;
      e.block = 0;
    }

    // Advance through turns 1 to 6
    for (let t = 1; t <= 6; t++) {
      state = endTurnAction(state, reg);
    }
    expect(state.combat!.turn).toBe(7);
    for (const e of state.combat!.enemies) {
      e.block = 0;
      expect(e.hp).toBe(40);
    }

    state = endTurnAction(state, reg); // Ends turn 7 -> triggers Stone Calendar (52 damage) -> kills 40 HP enemies -> victory!
    expect(state.combat!.result).toBe('victory');
    expect(state.combat!.log.some((l) => l.includes('Carved Sundisk: Dealt 52 non-attack damage'))).toBe(true);
    expect(state.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'stone_calendar')).toBe(true);
  });

  it('does NOT trigger on turns != 7 (turns 1-6 and turn 8+)', () => {
    const reg = CONTENT_REGISTRY;
    let state = createNewRun('ironclad', 7002, reg);
    state.hp = 999;
    state.maxHp = 999;
    state.relics = [{ defId: 'stone_calendar', copies: 1, equipped: true }];
    state = moveToNode(state, findAdjacentMinionNode(state), reg);

    for (const e of state.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
      e.block = 0;
    }

    // End turns 1..6: no Stone Calendar damage
    for (let t = 1; t <= 6; t++) {
      state = endTurnAction(state, reg);
      for (const e of state.combat!.enemies) {
        expect(e.hp).toBe(500);
      }
      expect(state.combat!.log.some((l) => l.includes('Carved Sundisk'))).toBe(false);
    }

    // Turn 7 end triggers once
    for (const e of state.combat!.enemies) e.block = 0;
    state = endTurnAction(state, reg);
    expect(state.combat!.turn).toBe(8);
    for (const e of state.combat!.enemies) {
      expect(e.hp).toBe(500 - 52);
    }

    // Turn 8 end does NOT trigger again
    for (const e of state.combat!.enemies) e.block = 0;
    state = endTurnAction(state, reg);
    expect(state.combat!.turn).toBe(9);
    for (const e of state.combat!.enemies) {
      expect(e.hp).toBe(500 - 52);
    }
    expect(state.combat!.log.filter((l) => l.includes('Carved Sundisk')).length).toBe(1);
  });

  it('does NOT trigger when stone_calendar is unequipped', () => {
    const reg = CONTENT_REGISTRY;
    let state = createNewRun('ironclad', 7003, reg);
    state.hp = 999;
    state.maxHp = 999;
    state.relics = [{ defId: 'stone_calendar', copies: 1, equipped: false }];
    state = moveToNode(state, findAdjacentMinionNode(state), reg);

    for (const e of state.combat!.enemies) {
      e.maxHp = 500;
      e.hp = 500;
    }

    for (let t = 1; t <= 7; t++) {
      state = endTurnAction(state, reg);
    }
    for (const e of state.combat!.enemies) {
      expect(e.hp).toBe(500);
    }
    expect(state.combat!.log.some((l) => l.includes('Carved Sundisk'))).toBe(false);
  });

  it('scales correctly across levels [52, 70, 95, 125, 160]', () => {
    const expectedValues = [52, 70, 95, 125, 160];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedValues.length; i++) {
      const reg = CONTENT_REGISTRY;
      let state = createNewRun('ironclad', 7100 + i, reg);
      state.hp = 999;
      state.maxHp = 999;
      state.relics = [{ defId: 'stone_calendar', copies: copyThresholds[i], equipped: true }];
      state = moveToNode(state, findAdjacentMinionNode(state), reg);

      for (const e of state.combat!.enemies) {
        e.maxHp = 500;
        e.hp = 500;
        e.block = 0;
      }

      for (let t = 1; t <= 6; t++) {
        state = endTurnAction(state, reg);
      }
      // Clear any block enemies gained during turns 1-6 so we verify exact raw damage
      for (const e of state.combat!.enemies) {
        e.block = 0;
      }
      state = endTurnAction(state, reg);

      const expectedDmg = expectedValues[i];
      for (const e of state.combat!.enemies) {
        expect(e.hp).toBe(500 - expectedDmg);
      }
    }
  });

  it('deals non-attack damage: skips dead enemies, respects enemy Block, ignores Strength/Weak/Vulnerable', () => {
    const reg = CONTENT_REGISTRY;
    let state = createNewRun('ironclad', 7150, reg);
    state.hp = 999;
    state.maxHp = 999;
    state.relics = [{ defId: 'stone_calendar', copies: 1, equipped: true }];
    state = moveToNode(state, findAdjacentMinionNode(state), reg);

    // Ensure at least 2 enemies for multi-target + dead-skip verification
    const baseEnemy = state.combat!.enemies[0];
    if (state.combat!.enemies.length < 2) {
      state.combat!.enemies.push({
        ...baseEnemy,
        uid: 'enemy_clone_2',
        statuses: {},
      });
    }

    for (let t = 1; t <= 6; t++) {
      state = endTurnAction(state, reg);
    }

    const [first, second] = state.combat!.enemies;
    first.maxHp = 200;
    first.hp = 200;
    first.block = 10;
    first.statuses.vulnerable = 3;

    second.maxHp = 200;
    second.hp = 0; // Already dead: should not be damaged or logged
    second.block = 0;

    state.combat!.playerStatuses.strength = 10;
    state.combat!.playerStatuses.weak = 3;

    state = endTurnAction(state, reg);
    // 52 non-attack damage ignores Strength(+10)/Weak(-25%)/Vulnerable(+50%), reduced by 10 Block -> 42 HP loss
    expect(state.combat!.enemies[0].hp).toBe(200 - 42);
    expect(state.combat!.enemies[1].hp).toBe(0);
    expect(state.combat!.log.some((l) => l.includes('Carved Sundisk: Dealt 52 non-attack damage'))).toBe(true);
  });

  it('persists through save/load and level-up / duplicate merging correctly', () => {
    const reg = CONTENT_REGISTRY;
    let state = createNewRun('ironclad', 7200, reg);
    const def = reg.relics['stone_calendar'];
    state.relics = [];
    addRelicToState(state, 'stone_calendar', def, reg);
    expect(state.relics.length).toBe(1);
    expect(state.relics[0].copies).toBe(1);

    addRelicToState(state, 'stone_calendar', def, reg);
    expect(state.relics.length).toBe(1);
    expect(state.relics[0].copies).toBe(2);
    expect(getRelicLevel(state.relics[0].copies)).toBe(2);

    const serialized = JSON.stringify(state);
    const restored = JSON.parse(serialized);
    expect(restored.relics.some((r: any) => r.defId === 'stone_calendar' && r.copies === 2 && r.equipped)).toBe(true);
  });
});

describe('The Abacus Relic (`the_abacus`)', () => {
  function setupAbacusCombat(seed: number, copies = 1, equipped = true): GameState {
    let state = createNewRun('ironclad', seed, CONTENT_REGISTRY);
    state.hp = 999;
    state.maxHp = 999;
    state.attributes.might = 0;
    state.attributes.endurance = 0;
    state.relics = [{ defId: 'the_abacus', copies, equipped }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    const combat = state.combat!;
    combat.enemies = [{ ...combat.enemies[0], hp: 500, maxHp: 500, block: 0, statuses: {} }];
    combat.energy = 10;
    combat.block = 0;
    combat.playerStatuses = {};
    combat.hand = [];
    combat.drawPile = [];
    combat.discardPile = [];
    combat.vfxQueue = [];
    return state;
  }

  it('has correct metadata, rarity, shop pool, description, and level scaling [6, 9, 12, 16, 21]', () => {
    const def = CONTENT_REGISTRY.relics['the_abacus'];
    expect(def).toBeDefined();
    expect(def.id).toBe('the_abacus');
    expect(def.name).toBe('Bone Tally');
    expect(def.rarity).toBe('uncommon');
    expect(def.pool).toBe('shop');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onDrawPileShuffled');
    expect(def.effectKind).toBe('shuffle_gain_block');
    expect(def.valuesByLevel).toEqual([6, 9, 12, 16, 21]);
    expect(def.descriptionTemplate).toBe('Whenever you shuffle your draw pile, gain {val} Block.');

    expect(formatRelicDescription(def, 1)).toBe('Whenever you shuffle your draw pile, gain 6 Block.');
    expect(formatRelicDescription(def, 2)).toBe('Whenever you shuffle your draw pile, gain 9 Block.');
    expect(formatRelicDescription(def, 4)).toBe('Whenever you shuffle your draw pile, gain 12 Block.');
    expect(formatRelicDescription(def, 7)).toBe('Whenever you shuffle your draw pile, gain 16 Block.');
    expect(formatRelicDescription(def, 11)).toBe('Whenever you shuffle your draw pile, gain 21 Block.');

    expect(getRelicValue(def, 1)).toBe(6);
    expect(getRelicValue(def, 2)).toBe(9);
    expect(getRelicValue(def, 4)).toBe(12);
    expect(getRelicValue(def, 7)).toBe(16);
    expect(getRelicValue(def, 11)).toBe(21);
  });

  it('grants Block via gainPlayerBlock(..., "other") on each draw-pile shuffle and ignores Dexterity/Frail/Unmovable', () => {
    let state = setupAbacusCombat(7301, 1, true);
    // Initial combat-start setup must not trigger The Abacus
    expect(state.combat?.block).toBe(0);

    // Shuffle #1 via Battle Trance (0 cost, draw 3) -> +6 Block
    state.combat!.hand = [{ uid: 'ab_bt1', defId: 'ic_battle_trance', upgrades: 0 }];
    state.combat!.discardPile = [
      { uid: 'ab_d1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ab_d2', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ab_d3', defId: 'ic_strike', upgrades: 0 },
    ];
    state = playCardAction(state, 'ab_bt1', undefined, CONTENT_REGISTRY);
    expect(state.combat?.block).toBe(6);
    expect(state.combat?.log.some((l) => l.includes('Bone Tally: +6 Block.'))).toBe(true);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'the_abacus'),
    ).toBe(true);

    // Shuffle #2 with Dexterity, Frail, Unmovable, and Juggernaut:
    // gainPlayerBlock(..., 'other') ignores Dexterity/Frail/Unmovable and triggers Juggernaut
    state.combat!.block = 0;
    state.combat!.playerStatuses = {
      dexterity: 5,
      frail: 3,
      unmovable: 1,
      juggernaut: 7,
    };
    state.combat!.firstCardBlockUsedThisTurn = false;
    state.combat!.hand = [{ uid: 'ab_bt2', defId: 'ic_battle_trance', upgrades: 0 }];
    state.combat!.drawPile = [];
    state.combat!.discardPile = [{ uid: 'ab_d4', defId: 'ic_strike', upgrades: 0 }];
    const enemyHpBefore = state.combat!.enemies[0].hp;
    state = playCardAction(state, 'ab_bt2', undefined, CONTENT_REGISTRY);
    expect(state.combat?.block).toBe(6);
    expect(state.combat?.firstCardBlockUsedThisTurn).toBe(false);
    expect(state.combat?.enemies[0].hp).toBe(enemyHpBefore - 7);
  });

  it('scales Block across Lv.1 to Lv.5 ([6, 9, 12, 16, 21]) and merges/persists cleanly', () => {
    const expectedBlock = [6, 9, 12, 16, 21];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedBlock.length; i++) {
      let state = setupAbacusCombat(7400 + i, copyThresholds[i], true);
      state.combat!.hand = [{ uid: 'ab_lvl', defId: 'ic_battle_trance', upgrades: 0 }];
      state.combat!.discardPile = [{ uid: 'ab_lvl_d', defId: 'ic_defend', upgrades: 0 }];
      state = playCardAction(state, 'ab_lvl', undefined, CONTENT_REGISTRY);
      expect(state.combat?.block).toBe(expectedBlock[i]);
      expect(
        state.combat?.log.some((l) => l.includes(`Bone Tally: +${expectedBlock[i]} Block.`)),
      ).toBe(true);
    }

    const runAdd = createNewRun('ironclad', 7450, CONTENT_REGISTRY);
    runAdd.relics = [];
    const def = CONTENT_REGISTRY.relics['the_abacus'];
    addRelicToState(runAdd, 'the_abacus', def, CONTENT_REGISTRY);
    expect(runAdd.relics.length).toBe(1);
    expect(runAdd.relics[0].copies).toBe(1);
    expect(runAdd.relics[0].counter).toBeUndefined();

    addRelicToState(runAdd, 'the_abacus', def, CONTENT_REGISTRY);
    expect(runAdd.relics.length).toBe(1);
    expect(runAdd.relics[0].copies).toBe(2);
    expect(getRelicLevel(runAdd.relics[0].copies)).toBe(2);

    const restored = JSON.parse(JSON.stringify(runAdd));
    expect(
      restored.relics.some((r: any) => r.defId === 'the_abacus' && r.copies === 2 && r.equipped),
    ).toBe(true);
  });

  it('handles edge cases: empty discardPile, no_draw/full-hand guards, Havoc, turn-start reshuffle, and unequipped non-trigger', () => {
    // 1. Empty drawPile + empty discardPile does NOT shuffle or grant Block
    let emptyState = setupAbacusCombat(7501, 1, true);
    emptyState.combat!.hand = [{ uid: 'ab_em', defId: 'ic_battle_trance', upgrades: 0 }];
    emptyState = playCardAction(emptyState, 'ab_em', undefined, CONTENT_REGISTRY);
    expect(emptyState.combat?.block).toBe(0);
    expect(emptyState.combat?.log.some((l) => l.includes('Bone Tally'))).toBe(false);

    // 2. no_draw and MAX_HAND=10 prevent drawing before shuffling -> no Block
    let noDrawState = setupAbacusCombat(7502, 1, true);
    noDrawState.combat!.playerStatuses.no_draw = 1;
    noDrawState.combat!.hand = [{ uid: 'ab_nd', defId: 'ic_battle_trance', upgrades: 0 }];
    noDrawState.combat!.discardPile = [{ uid: 'ab_nd_d', defId: 'ic_defend', upgrades: 0 }];
    noDrawState = playCardAction(noDrawState, 'ab_nd', undefined, CONTENT_REGISTRY);
    expect(noDrawState.combat?.block).toBe(0);

    let fullHandState = setupAbacusCombat(7503, 1, true);
    fullHandState.combat!.hand = Array.from({ length: 10 }, (_, i) => ({
      uid: `ab_fh_${i}`,
      defId: 'ic_defend',
      upgrades: 0,
    }));
    fullHandState.combat!.hand[0] = { uid: 'ab_fh_bt', defId: 'ic_battle_trance', upgrades: 0 };
    fullHandState.combat!.drawPile = [{ uid: 'ab_fh_dp', defId: 'ic_defend', upgrades: 0 }];
    fullHandState.combat!.discardPile = [{ uid: 'ab_fh_dc', defId: 'ic_defend', upgrades: 0 }];
    fullHandState = playCardAction(fullHandState, 'ab_fh_bt', undefined, CONTENT_REGISTRY);
    expect(fullHandState.combat?.hand.length).toBe(10);
    expect(fullHandState.combat?.block).toBe(0);

    // 3. Havoc reshuffling discardPile into drawPile triggers The Abacus
    let havocState = setupAbacusCombat(7504, 1, true);
    havocState.combat!.hand = [{ uid: 'ab_hv', defId: 'ic_havoc', upgrades: 0 }];
    havocState.combat!.drawPile = [];
    havocState.combat!.discardPile = [{ uid: 'ab_hv_d', defId: 'ic_strike', upgrades: 0 }];
    havocState = playCardAction(havocState, 'ab_hv', undefined, CONTENT_REGISTRY);
    expect(havocState.combat?.block).toBe(6);

    // 4. Turn-start draw reshuffle triggers The Abacus for the new turn
    let turnState = setupAbacusCombat(7505, 1, true);
    turnState.combat!.drawPile = [{ uid: 'ab_ts_dp', defId: 'ic_defend', upgrades: 0 }];
    turnState.combat!.discardPile = [
      { uid: 'ab_ts_dc1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ab_ts_dc2', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ab_ts_dc3', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ab_ts_dc4', defId: 'ic_defend', upgrades: 0 },
    ];
    turnState = endTurnAction(turnState, CONTENT_REGISTRY);
    expect(turnState.combat?.turn).toBe(2);
    expect(turnState.combat?.block).toBe(6);

    // 5. Unequipped The Abacus does NOT grant Block, log, or emit relic_proc VFX
    let unequippedState = setupAbacusCombat(7506, 1, false);
    unequippedState.combat!.hand = [{ uid: 'ab_un', defId: 'ic_battle_trance', upgrades: 0 }];
    unequippedState.combat!.discardPile = [{ uid: 'ab_un_d', defId: 'ic_defend', upgrades: 0 }];
    unequippedState = playCardAction(unequippedState, 'ab_un', undefined, CONTENT_REGISTRY);
    expect(unequippedState.combat?.block).toBe(0);
    expect(unequippedState.combat?.log.some((l) => l.includes('Bone Tally'))).toBe(false);
    expect(
      unequippedState.combat?.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'the_abacus',
      ),
    ).toBe(false);
  });

  it('is universal shop-only (excluded from combat drops, chests, and events; appears in shops)', () => {
    for (let s = 0; s < 15; s++) {
      let runCombat = createNewRun('ironclad', 7600 + s, CONTENT_REGISTRY);
      runCombat = moveToNode(runCombat, findAdjacentMinionNode(runCombat), CONTENT_REGISTRY);
      for (const e of runCombat.combat!.enemies) e.hp = 0;
      runCombat = endTurnAction(runCombat, CONTENT_REGISTRY);
      expect(runCombat.reward?.relicDropId).not.toBe('the_abacus');
    }

    for (let s = 0; s < 15; s++) {
      let runTreasure = createNewRun('silent', 7620 + s, CONTENT_REGISTRY);
      const treasureNode = Object.values(runTreasure.map.nodes).find((n) => n.type === 'treasure');
      if (!treasureNode) continue;
      runTreasure.playerX = treasureNode.x;
      runTreasure.playerY = treasureNode.y;
      runTreasure = interactWithNodeAction(runTreasure, treasureNode.id, CONTENT_REGISTRY);
      expect(runTreasure.reward?.relicDropId).not.toBe('the_abacus');
    }

    for (let s = 0; s < 25; s++) {
      let runEv = createNewRun('defect', 7640 + s, CONTENT_REGISTRY);
      const evNode = Object.values(runEv.map.nodes).find((n) => n.type === 'event')!;
      runEv.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      runEv.screen = 'event';
      runEv = chooseEventOption(runEv, 'take_relic', CONTENT_REGISTRY);
      expect(runEv.event?.outcomeDetails?.gainedRelicId).not.toBe('the_abacus');
    }

    let foundInShop = false;
    for (let s = 0; s < 150; s++) {
      let runShop = createNewRun('silent', 7680 + s, CONTENT_REGISTRY);
      const shopNode = Object.values(runShop.map.nodes).find((n) => n.type === 'shop')!;
      runShop.playerX = shopNode.x;
      runShop.playerY = shopNode.y;
      runShop = interactWithNodeAction(runShop, shopNode.id, CONTENT_REGISTRY);
      const item = runShop.shop!.items.find((it) => it.kind === 'relic' && it.defId === 'the_abacus');
      if (item) {
        expect(item.price).toBe(145);
        foundInShop = true;
        break;
      }
    }
    expect(foundInShop).toBe(true);
  });
});

describe('Orange Pellets Relic (`orange_pellets`)', () => {
  function setupPelletsCombat(
    seed: number,
    equipped = true,
    extraRelics: Array<{ defId: string; copies: number; equipped: boolean }> = [],
  ): GameState {
    let state = createNewRun('ironclad', seed, CONTENT_REGISTRY);
    state.hp = 999;
    state.maxHp = 999;
    state.attributes.might = 0;
    state.attributes.endurance = 0;
    state.relics = [{ defId: 'orange_pellets', copies: 1, equipped }, ...extraRelics];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    const combat = state.combat!;
    combat.enemies = [{ ...combat.enemies[0], hp: 500, maxHp: 500, block: 0, statuses: {} }];
    combat.energy = 10;
    combat.block = 0;
    combat.playerStatuses = {};
    combat.hand = [];
    combat.drawPile = [];
    combat.discardPile = [];
    combat.vfxQueue = [];
    return state;
  }

  it('has correct metadata, rarity, shop pool, nonScalable flag, description, and duplicate dismantle behavior', () => {
    const def = CONTENT_REGISTRY.relics['orange_pellets'];
    expect(def).toBeDefined();
    expect(def.id).toBe('orange_pellets');
    expect(def.name).toBe('Saffron Pastilles');
    expect(def.rarity).toBe('rare');
    expect(def.pool).toBe('shop');
    expect(def.nonScalable).toBe(true);
    expect(def.hook).toBe('onCardPlayed');
    expect(def.effectKind).toBe('cleanse_debuffs_on_asp');
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(def.descriptionTemplate).toBe(
      'Whenever you play a Power, Attack, and Skill in the same turn, remove all of your debuffs.',
    );
    expect(formatRelicDescription(def, 1)).toBe(
      'Whenever you play a Power, Attack, and Skill in the same turn, remove all of your debuffs.',
    );
    expect(getRelicValue(def, 1)).toBe(1);
    expect(getRelicValue(def, 11)).toBe(1);

    let run = createNewRun('ironclad', 8001, CONTENT_REGISTRY);
    run.relics = [];
    run.souls = 100;
    const first = addRelicToState(run, 'orange_pellets', def, CONTENT_REGISTRY);
    expect(first.merged).toBe(false);
    expect(first.autoEquipped).toBe(true);
    expect(run.relics.length).toBe(1);

    const dup = addRelicToState(run, 'orange_pellets', def, CONTENT_REGISTRY);
    expect(dup.merged).toBe(false);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(175);
    expect(run.relics.length).toBe(1);
    expect(run.relics[0].copies).toBe(1);

    const restored = JSON.parse(JSON.stringify(run));
    expect(
      restored.relics.some((r: any) => r.defId === 'orange_pellets' && r.copies === 1 && r.equipped),
    ).toBe(true);
  });

  it('removes ALL debuffs (including negative Strength/Dexterity/Focus) while preserving positive buffs', () => {
    let state = setupPelletsCombat(8002, true);
    state.combat!.playerStatuses = {
      // Debuffs that must be removed
      weak: 2,
      vulnerable: 3,
      frail: 2,
      strength_down: 4,
      bias: 2,
      wraith_form: 1,
      no_draw: 1,
      fasting: 1,
      choked: 3,
      poison: 5,
      bleed: 4,
      doom: 15,
      mark: 6,
      talk_to_the_hand: 2,
      corpse_explosion: 1,
      strength: -3,
      focus_orb: -2,
      // Positive buffs that must be preserved
      dexterity: 4,
      artifact: 1,
      thorns: 6,
      metallicize: 3,
      barricade: 1,
      intangible: 2,
      plated_armor: 5,
      blasphemy: 1,
    };
    state.combat!.playerVulnerableJustApplied = true;
    state.combat!.hand = [
      { uid: 'op_atk', defId: 'ic_strike', upgrades: 0 },
      { uid: 'op_skl', defId: 'ic_defend', upgrades: 0 },
      { uid: 'op_pwr', defId: 'ic_inflame', upgrades: 0 },
    ];

    state = playCardAction(state, 'op_atk', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.playerStatuses.weak).toBe(2);
    expect(state.combat!.playedTypesThisTurn).toEqual({ attack: true, skill: false, power: false });

    state = playCardAction(state, 'op_skl', undefined, CONTENT_REGISTRY);
    expect(state.combat!.playerStatuses.weak).toBe(2);
    expect(state.combat!.playedTypesThisTurn).toEqual({ attack: true, skill: true, power: false });

    state = playCardAction(state, 'op_pwr', undefined, CONTENT_REGISTRY);
    // All debuffs removed
    expect(state.combat!.playerStatuses.weak).toBeUndefined();
    expect(state.combat!.playerStatuses.vulnerable).toBeUndefined();
    expect(state.combat!.playerStatuses.frail).toBeUndefined();
    expect(state.combat!.playerStatuses.strength_down).toBeUndefined();
    expect(state.combat!.playerStatuses.bias).toBeUndefined();
    expect(state.combat!.playerStatuses.wraith_form).toBeUndefined();
    expect(state.combat!.playerStatuses.no_draw).toBeUndefined();
    expect(state.combat!.playerStatuses.fasting).toBeUndefined();
    expect(state.combat!.playerStatuses.choked).toBeUndefined();
    expect(state.combat!.playerStatuses.poison).toBeUndefined();
    expect(state.combat!.playerStatuses.bleed).toBeUndefined();
    expect(state.combat!.playerStatuses.doom).toBeUndefined();
    expect(state.combat!.playerStatuses.mark).toBeUndefined();
    expect(state.combat!.playerStatuses.talk_to_the_hand).toBeUndefined();
    expect(state.combat!.playerStatuses.corpse_explosion).toBeUndefined();
    expect(state.combat!.playerStatuses.focus_orb).toBeUndefined();
    expect(state.combat!.playerVulnerableJustApplied).toBe(false);
    // Negative strength removed; Inflame (+2 Str) applied before onCardPlayed -> (-3 + 2 = -1) -> removed!
    expect(state.combat!.playerStatuses.strength).toBeUndefined();
    // Positive buffs preserved
    expect(state.combat!.playerStatuses.dexterity).toBe(4);
    expect(state.combat!.playerStatuses.artifact).toBe(1);
    expect(state.combat!.playerStatuses.thorns).toBe(6);
    expect(state.combat!.playerStatuses.metallicize).toBe(3);
    expect(state.combat!.playerStatuses.barricade).toBe(1);
    expect(state.combat!.playerStatuses.intangible).toBe(2);
    expect(state.combat!.playerStatuses.plated_armor).toBe(5);
    expect(state.combat!.playerStatuses.blasphemy).toBe(1);
    // Flags reset after triggering
    expect(state.combat!.playedTypesThisTurn).toEqual({ attack: false, skill: false, power: false });
    expect(state.combat!.log.some((l) => l.includes('Saffron Pastilles: Cleansed all debuffs.'))).toBe(true);
    expect(
      state.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'orange_pellets'),
    ).toBe(true);
  });

  it('triggers in any card-type order and resets flags so it can trigger multiple times in the same turn', () => {
    let state = setupPelletsCombat(8003, true);
    state.combat!.playerStatuses = {
      dexterity: -2,
      strength: 5,
    };
    // Trigger #1: Power (Biased Cognition applies bias) -> Skill -> Attack
    // Trigger #2: Attack -> Skill (Flex applies strength_down) -> Power (Wraith Form applies wraith_form)
    state.combat!.hand = [
      { uid: 'op_bc', defId: 'df_biased_cognition', upgrades: 0 },
      { uid: 'op_sk1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'op_at1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'op_at2', defId: 'ic_strike', upgrades: 0 },
      { uid: 'op_flx', defId: 'ic_flex', upgrades: 0 },
      { uid: 'op_wf', defId: 'si_wraith_form', upgrades: 0 },
    ];

    state = playCardAction(state, 'op_bc', undefined, CONTENT_REGISTRY);
    expect(state.combat!.playerStatuses.focus_orb).toBe(4);
    expect(state.combat!.playerStatuses.bias).toBe(1);

    state = playCardAction(state, 'op_sk1', undefined, CONTENT_REGISTRY);
    state = playCardAction(state, 'op_at1', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    // First cleanse removed bias & negative dexterity while keeping positive focus_orb (4) & strength (5)
    expect(state.combat!.playerStatuses.bias).toBeUndefined();
    expect(state.combat!.playerStatuses.dexterity).toBeUndefined();
    expect(state.combat!.playerStatuses.focus_orb).toBe(4);
    expect(state.combat!.playerStatuses.strength).toBe(5);
    expect(state.combat!.playedTypesThisTurn).toEqual({ attack: false, skill: false, power: false });

    // Second A+S+P in the same turn
    state = playCardAction(state, 'op_at2', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    state = playCardAction(state, 'op_flx', undefined, CONTENT_REGISTRY);
    expect(state.combat!.playerStatuses.strength).toBe(7);
    expect(state.combat!.playerStatuses.strength_down).toBe(2);

    state = playCardAction(state, 'op_wf', undefined, CONTENT_REGISTRY);
    // Second cleanse removed strength_down & wraith_form while keeping +7 Strength and +2 Intangible
    expect(state.combat!.playerStatuses.strength_down).toBeUndefined();
    expect(state.combat!.playerStatuses.wraith_form).toBeUndefined();
    expect(state.combat!.playerStatuses.strength).toBe(7);
    expect(state.combat!.playerStatuses.intangible).toBe(2);
    expect(
      state.combat!.log.filter((l) => l.includes('Saffron Pastilles: Cleansed all debuffs.')).length,
    ).toBe(2);
  });

  it('handles edge cases: turn reset, Status/Curse exclusion, zero-debuff flag reset, and unequipped non-trigger', () => {
    // 1. Does NOT carry over across turn boundaries
    let crossTurn = setupPelletsCombat(8004, true);
    crossTurn.combat!.playerStatuses = { weak: 2 };
    crossTurn.combat!.hand = [
      { uid: 'op_ct_a', defId: 'ic_strike', upgrades: 0 },
      { uid: 'op_ct_s', defId: 'ic_defend', upgrades: 0 },
    ];
    crossTurn.combat!.drawPile = [
      { uid: 'op_ct_p', defId: 'ic_inflame', upgrades: 0 },
      { uid: 'op_ct_d1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'op_ct_d2', defId: 'ic_strike', upgrades: 0 },
      { uid: 'op_ct_d3', defId: 'ic_strike', upgrades: 0 },
      { uid: 'op_ct_d4', defId: 'ic_strike', upgrades: 0 },
    ];
    crossTurn = playCardAction(crossTurn, 'op_ct_a', crossTurn.combat!.enemies[0].uid, CONTENT_REGISTRY);
    crossTurn = playCardAction(crossTurn, 'op_ct_s', undefined, CONTENT_REGISTRY);
    expect(crossTurn.combat!.playedTypesThisTurn).toEqual({ attack: true, skill: true, power: false });

    crossTurn = endTurnAction(crossTurn, CONTENT_REGISTRY);
    expect(crossTurn.combat!.turn).toBe(2);
    expect(crossTurn.combat!.playedTypesThisTurn).toEqual({ attack: false, skill: false, power: false });
    const powerInHand = crossTurn.combat!.hand.find((c) => c.defId === 'ic_inflame')!;
    crossTurn = playCardAction(crossTurn, powerInHand.uid, undefined, CONTENT_REGISTRY);
    expect(crossTurn.combat!.playerStatuses.weak).toBe(1); // decremented by 1 at turn end, NOT cleansed
    expect(crossTurn.combat!.playedTypesThisTurn).toEqual({ attack: false, skill: false, power: true });

    // 2. Status (Medkit) and Curse (Blue Candle) cards do NOT count toward Attack/Skill/Power
    let nonAsp = setupPelletsCombat(8005, true, [
      { defId: 'medkit', copies: 1, equipped: true },
      { defId: 'blue_candle', copies: 1, equipped: true },
    ]);
    nonAsp.combat!.playerStatuses = { vulnerable: 2 };
    nonAsp.combat!.hand = [
      { uid: 'op_na_a', defId: 'ic_strike', upgrades: 0 },
      { uid: 'op_na_s', defId: 'ic_defend', upgrades: 0 },
      { uid: 'op_na_w', defId: 'wound', upgrades: 0 },
      { uid: 'op_na_c', defId: 'doubt', upgrades: 0 },
    ];
    nonAsp = playCardAction(nonAsp, 'op_na_a', nonAsp.combat!.enemies[0].uid, CONTENT_REGISTRY);
    nonAsp = playCardAction(nonAsp, 'op_na_s', undefined, CONTENT_REGISTRY);
    nonAsp = playCardAction(nonAsp, 'op_na_w', undefined, CONTENT_REGISTRY);
    nonAsp = playCardAction(nonAsp, 'op_na_c', undefined, CONTENT_REGISTRY);
    expect(nonAsp.combat!.playedTypesThisTurn).toEqual({ attack: true, skill: true, power: false });
    expect(nonAsp.combat!.playerStatuses.vulnerable).toBe(2);

    // 3. Completing A+S+P with 0 debuffs still resets flags (so later Wraith Form isn't auto-cleansed)
    let zeroDebuff = setupPelletsCombat(8006, true);
    zeroDebuff.combat!.hand = [
      { uid: 'op_zd_a', defId: 'ic_strike', upgrades: 0 },
      { uid: 'op_zd_s', defId: 'ic_defend', upgrades: 0 },
      { uid: 'op_zd_p', defId: 'ic_inflame', upgrades: 0 },
      { uid: 'op_zd_wf', defId: 'si_wraith_form', upgrades: 0 },
    ];
    zeroDebuff = playCardAction(zeroDebuff, 'op_zd_a', zeroDebuff.combat!.enemies[0].uid, CONTENT_REGISTRY);
    zeroDebuff = playCardAction(zeroDebuff, 'op_zd_s', undefined, CONTENT_REGISTRY);
    zeroDebuff = playCardAction(zeroDebuff, 'op_zd_p', undefined, CONTENT_REGISTRY);
    expect(zeroDebuff.combat!.playedTypesThisTurn).toEqual({ attack: false, skill: false, power: false });
    expect(
      zeroDebuff.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'orange_pellets',
      ),
    ).toBe(false);
    zeroDebuff = playCardAction(zeroDebuff, 'op_zd_wf', undefined, CONTENT_REGISTRY);
    expect(zeroDebuff.combat!.playerStatuses.wraith_form).toBe(1);

    // 4. Unequipped Orange Pellets does NOT trigger
    let unequipped = setupPelletsCombat(8007, false);
    unequipped.combat!.playerStatuses = { weak: 2, frail: 2, strength: -5 };
    unequipped.combat!.hand = [
      { uid: 'op_un_a', defId: 'ic_strike', upgrades: 0 },
      { uid: 'op_un_s', defId: 'ic_defend', upgrades: 0 },
      { uid: 'op_un_p', defId: 'ic_inflame', upgrades: 0 },
    ];
    unequipped = playCardAction(unequipped, 'op_un_a', unequipped.combat!.enemies[0].uid, CONTENT_REGISTRY);
    unequipped = playCardAction(unequipped, 'op_un_s', undefined, CONTENT_REGISTRY);
    unequipped = playCardAction(unequipped, 'op_un_p', undefined, CONTENT_REGISTRY);
    expect(unequipped.combat!.playerStatuses.weak).toBe(2);
    expect(unequipped.combat!.playerStatuses.frail).toBe(2);
    expect(unequipped.combat!.playerStatuses.strength).toBe(-3);
    expect(unequipped.combat!.log.some((l) => l.includes('Orange Pellets'))).toBe(false);
    expect(
      unequipped.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'orange_pellets',
      ),
    ).toBe(false);
  });

  it('is universal shop-only (excluded from combat drops, chests, and events; appears in shops at 210 Souls)', () => {
    for (let s = 0; s < 15; s++) {
      let runCombat = createNewRun('ironclad', 8100 + s, CONTENT_REGISTRY);
      runCombat = moveToNode(runCombat, findAdjacentMinionNode(runCombat), CONTENT_REGISTRY);
      for (const e of runCombat.combat!.enemies) e.hp = 0;
      runCombat = endTurnAction(runCombat, CONTENT_REGISTRY);
      expect(runCombat.reward?.relicDropId).not.toBe('orange_pellets');
    }

    for (let s = 0; s < 15; s++) {
      let runTreasure = createNewRun('silent', 8120 + s, CONTENT_REGISTRY);
      const treasureNode = Object.values(runTreasure.map.nodes).find((n) => n.type === 'treasure');
      if (!treasureNode) continue;
      runTreasure.playerX = treasureNode.x;
      runTreasure.playerY = treasureNode.y;
      runTreasure = interactWithNodeAction(runTreasure, treasureNode.id, CONTENT_REGISTRY);
      expect(runTreasure.reward?.relicDropId).not.toBe('orange_pellets');
    }

    for (let s = 0; s < 25; s++) {
      let runEv = createNewRun('defect', 8140 + s, CONTENT_REGISTRY);
      const evNode = Object.values(runEv.map.nodes).find((n) => n.type === 'event')!;
      runEv.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      runEv.screen = 'event';
      runEv = chooseEventOption(runEv, 'take_relic', CONTENT_REGISTRY);
      expect(runEv.event?.outcomeDetails?.gainedRelicId).not.toBe('orange_pellets');
    }

    let foundInShop = false;
    for (let s = 0; s < 200; s++) {
      let runShop = createNewRun('watcher', 8180 + s, CONTENT_REGISTRY);
      const shopNode = Object.values(runShop.map.nodes).find((n) => n.type === 'shop')!;
      runShop.playerX = shopNode.x;
      runShop.playerY = shopNode.y;
      runShop = interactWithNodeAction(runShop, shopNode.id, CONTENT_REGISTRY);
      const item = runShop.shop!.items.find(
        (it) => it.kind === 'relic' && it.defId === 'orange_pellets',
      );
      if (item) {
        expect(item.price).toBe(210);
        foundInShop = true;
        break;
      }
    }
    expect(foundInShop).toBe(true);
  });
});

describe('Membership Card Relic (`membership_card`)', () => {
  it('has correct metadata, rarity, shop pool, level scaling [50, 55, 60, 65, 70], merge, and save/load', () => {
    const def = CONTENT_REGISTRY.relics['membership_card'];
    expect(def).toBeDefined();
    expect(def.id).toBe('membership_card');
    expect(def.name).toBe('Guild Seal');
    expect(def.rarity).toBe('rare');
    expect(def.pool).toBe('shop');
    expect(def.classId).toBeUndefined();
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('shop_discount');
    expect(def.valuesByLevel).toEqual([50, 55, 60, 65, 70]);
    expect(def.descriptionTemplate).toBe('{val}% discount on all Merchant products.');

    expect(formatRelicDescription(def, 1)).toBe('50% discount on all Merchant products.');
    expect(formatRelicDescription(def, 2)).toBe('55% discount on all Merchant products.');
    expect(formatRelicDescription(def, 4)).toBe('60% discount on all Merchant products.');
    expect(formatRelicDescription(def, 7)).toBe('65% discount on all Merchant products.');
    expect(formatRelicDescription(def, 11)).toBe('70% discount on all Merchant products.');

    expect(getRelicValue(def, 1)).toBe(50);
    expect(getRelicValue(def, 2)).toBe(55);
    expect(getRelicValue(def, 4)).toBe(60);
    expect(getRelicValue(def, 7)).toBe(65);
    expect(getRelicValue(def, 11)).toBe(70);

    let run = createNewRun('ironclad', 8301, CONTENT_REGISTRY);
    run.relics = [];
    const first = addRelicToState(run, 'membership_card', def, CONTENT_REGISTRY);
    expect(first.merged).toBe(false);
    expect(first.autoEquipped).toBe(true);

    const merge = addRelicToState(run, 'membership_card', def, CONTENT_REGISTRY);
    expect(merge.merged).toBe(true);
    expect(merge.oldLevel).toBe(1);
    expect(merge.newLevel).toBe(2);

    const restored = JSON.parse(JSON.stringify(run)) as GameState;
    expect(
      restored.relics.some((r) => r.defId === 'membership_card' && r.copies === 2 && r.equipped),
    ).toBe(true);
  });

  it('discounts all openShop item prices and shop purify cost across Lv.1-Lv.5 without discounting Bonfire purify', () => {
    // Baseline shop without Membership Card
    let baseRun = createNewRun('ironclad', 8302, CONTENT_REGISTRY, 0, 'dev');
    baseRun.relics = [];
    const shopNodeBase = Object.values(baseRun.map.nodes).find((n) => n.type === 'shop')!;
    baseRun = interactWithNodeAction(baseRun, shopNodeBase.id, CONTENT_REGISTRY);
    const basePrices = baseRun.shop!.items.map((it) => it.price);
    const basePurify = baseRun.shop!.purifyCost;
    expect(basePurify).toBe(60);

    const cases: Array<{ copies: number; pct: number }> = [
      { copies: 1, pct: 50 },
      { copies: 2, pct: 55 },
      { copies: 4, pct: 60 },
      { copies: 7, pct: 65 },
      { copies: 11, pct: 70 },
    ];

    for (const { copies, pct } of cases) {
      let run = createNewRun('ironclad', 8302, CONTENT_REGISTRY, 0, 'dev');
      run.relics = [{ defId: 'membership_card', copies, equipped: true }];
      run.souls = 1000;
      const shopNode = Object.values(run.map.nodes).find((n) => n.type === 'shop')!;
      run = interactWithNodeAction(run, shopNode.id, CONTENT_REGISTRY);

      const expectedPrices = basePrices.map((p) => Math.max(1, Math.floor(p * (1 - pct / 100))));
      expect(run.shop!.items.map((it) => it.price)).toEqual(expectedPrices);

      const expectedPurify = Math.max(1, Math.floor(basePurify * (1 - pct / 100)));
      expect(run.shop!.purifyCost).toBe(expectedPurify);

      // Buying an item deducts the discounted price
      const firstItem = run.shop!.items[0];
      const soulsBeforeBuy = run.souls;
      run = buyShopItem(run, firstItem.id, CONTENT_REGISTRY);
      expect(run.souls).toBe(soulsBeforeBuy - firstItem.price);

      // Shop purify deducts discounted purifyCost
      const soulsBeforeShopPurify = run.souls;
      run = purifyCardAtShop(run, run.deck[0].uid, CONTENT_REGISTRY);
      expect(run.souls).toBe(soulsBeforeShopPurify - expectedPurify);
      expect(run.shop!.purifyUsed).toBe(true);
    }

    // Bonfire purify is NOT discounted by Membership Card
    let bonfireRun = createNewRun('ironclad', 8303, CONTENT_REGISTRY, 0, 'dev');
    bonfireRun.relics = [{ defId: 'membership_card', copies: 1, equipped: true }];
    bonfireRun.souls = 200;
    expect(getPurifyCost(bonfireRun.purifiesUsed, bonfireRun, CONTENT_REGISTRY)).toBe(60);
    expect(getShopPurifyCost(bonfireRun.purifiesUsed, bonfireRun, CONTENT_REGISTRY)).toBe(30);
    bonfireRun = purifyCardAtBonfire(bonfireRun, bonfireRun.deck[0].uid, CONTENT_REGISTRY);
    expect(bonfireRun.souls).toBe(140);
  });

  it('stacks with Smiling Mask (Smiling Mask sets base purify cost, then Membership Card discounts it) and enforces 1 Soul minimum', () => {
    // Smiling Mask Lv.1 (50) + Membership Card Lv.1 (50%) -> floor(50 * 0.5) = 25
    let run1 = createNewRun('silent', 8304, CONTENT_REGISTRY, 0, 'dev');
    run1.relics = [
      { defId: 'smiling_mask', copies: 1, equipped: true },
      { defId: 'membership_card', copies: 1, equipped: true },
    ];
    run1.purifiesUsed = 3; // would be 165 without Smiling Mask
    run1.souls = 100;
    const shopNode1 = Object.values(run1.map.nodes).find((n) => n.type === 'shop')!;
    run1 = interactWithNodeAction(run1, shopNode1.id, CONTENT_REGISTRY);
    expect(run1.shop!.purifyCost).toBe(25);
    run1 = purifyCardAtShop(run1, run1.deck[0].uid, CONTENT_REGISTRY);
    expect(run1.souls).toBe(75);

    // Smiling Mask Lv.5 (10) + Membership Card Lv.5 (70%) -> max(1, floor(10 * (1 - 0.7))) = 3
    let run5 = createNewRun('silent', 8305, CONTENT_REGISTRY, 0, 'dev');
    run5.relics = [
      { defId: 'smiling_mask', copies: 11, equipped: true },
      { defId: 'membership_card', copies: 11, equipped: true },
    ];
    run5.souls = 100;
    const shopNode5 = Object.values(run5.map.nodes).find((n) => n.type === 'shop')!;
    run5 = interactWithNodeAction(run5, shopNode5.id, CONTENT_REGISTRY);
    expect(run5.shop!.purifyCost).toBe(3);

    // Bonfire purify still uses Smiling Mask flat cost (10), NOT Membership Card discount
    expect(getPurifyCost(run5.purifiesUsed, run5, CONTENT_REGISTRY)).toBe(10);
    run5 = purifyCardAtBonfire(run5, run5.deck[0].uid, CONTENT_REGISTRY);
    expect(run5.souls).toBe(90);

    // Minimum price floor of 1 Soul
    expect(applyShopDiscount(1, run5, CONTENT_REGISTRY)).toBe(1);
    expect(applyShopDiscount(2, run5, CONTENT_REGISTRY)).toBe(1);
  });

  it('discounts remaining items when purchased in a shop, updates on revisit, and does NOT trigger when unequipped', () => {
    // 1. Unequipped Membership Card in satchel does NOT discount
    let unequippedRun = createNewRun('defect', 8306, CONTENT_REGISTRY, 0, 'dev');
    unequippedRun.relics = [{ defId: 'membership_card', copies: 11, equipped: false }];
    const shopNode = Object.values(unequippedRun.map.nodes).find((n) => n.type === 'shop')!;
    unequippedRun = interactWithNodeAction(unequippedRun, shopNode.id, CONTENT_REGISTRY);
    const fullPrices = unequippedRun.shop!.items.map((it) => it.price);
    expect(unequippedRun.shop!.purifyCost).toBe(60);

    // 2. Equipping and revisiting the same shop applies discount to unsold items and purifyCost
    unequippedRun.screen = 'map';
    unequippedRun.relics[0].equipped = true;
    unequippedRun.relics[0].copies = 1;
    unequippedRun = interactWithNodeAction(unequippedRun, shopNode.id, CONTENT_REGISTRY);
    expect(unequippedRun.shop!.items.map((it) => it.price)).toEqual(
      fullPrices.map((p) => Math.max(1, Math.floor(p * 0.5))),
    );
    expect(unequippedRun.shop!.purifyCost).toBe(30);

    // 3. Purchasing Membership Card inside a shop immediately discounts remaining unsold items & purifyCost
    let buyCardRun = createNewRun('ironclad', 8307, CONTENT_REGISTRY, 0, 'dev');
    buyCardRun.relics = [];
    buyCardRun.souls = 1000;
    const node2 = Object.values(buyCardRun.map.nodes).find((n) => n.type === 'shop')!;
    buyCardRun = interactWithNodeAction(buyCardRun, node2.id, CONTENT_REGISTRY);
    const targetItem = buyCardRun.shop!.items[0];
    const origCardPrice = targetItem.price;
    buyCardRun.shop!.items[buyCardRun.shop!.items.length - 1] = {
      id: 'shop_r_membership_card',
      kind: 'relic',
      defId: 'membership_card',
      price: 210,
      sold: false,
    };
    buyCardRun = buyShopItem(buyCardRun, 'shop_r_membership_card', CONTENT_REGISTRY);
    expect(buyCardRun.souls).toBe(790);
    expect(buyCardRun.shop!.items[0].price).toBe(Math.max(1, Math.floor(origCardPrice * 0.5)));
    expect(buyCardRun.shop!.purifyCost).toBe(30);
  });

  it('is universal shop-only (excluded from combat drops, chests, and events; appears in shops at 210 Souls)', () => {
    for (let s = 0; s < 15; s++) {
      let runCombat = createNewRun('ironclad', 8400 + s, CONTENT_REGISTRY);
      runCombat = moveToNode(runCombat, findAdjacentMinionNode(runCombat), CONTENT_REGISTRY);
      for (const e of runCombat.combat!.enemies) e.hp = 0;
      runCombat = endTurnAction(runCombat, CONTENT_REGISTRY);
      expect(runCombat.reward?.relicDropId).not.toBe('membership_card');
    }

    for (let s = 0; s < 15; s++) {
      let runTreasure = createNewRun('silent', 8420 + s, CONTENT_REGISTRY);
      const treasureNode = Object.values(runTreasure.map.nodes).find((n) => n.type === 'treasure');
      if (!treasureNode) continue;
      runTreasure.playerX = treasureNode.x;
      runTreasure.playerY = treasureNode.y;
      runTreasure = interactWithNodeAction(runTreasure, treasureNode.id, CONTENT_REGISTRY);
      expect(runTreasure.reward?.relicDropId).not.toBe('membership_card');
    }

    for (let s = 0; s < 25; s++) {
      let runEv = createNewRun('defect', 8440 + s, CONTENT_REGISTRY);
      const evNode = Object.values(runEv.map.nodes).find((n) => n.type === 'event')!;
      runEv.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      runEv.screen = 'event';
      runEv = chooseEventOption(runEv, 'take_relic', CONTENT_REGISTRY);
      expect(runEv.event?.outcomeDetails?.gainedRelicId).not.toBe('membership_card');
    }

    let foundInShop = false;
    for (let s = 0; s < 200; s++) {
      let runShop = createNewRun('watcher', 8480 + s, CONTENT_REGISTRY);
      const shopNode = Object.values(runShop.map.nodes).find((n) => n.type === 'shop')!;
      runShop.playerX = shopNode.x;
      runShop.playerY = shopNode.y;
      runShop = interactWithNodeAction(runShop, shopNode.id, CONTENT_REGISTRY);
      const item = runShop.shop!.items.find(
        (it) => it.kind === 'relic' && it.defId === 'membership_card',
      );
      if (item) {
        expect(item.price).toBe(210);
        foundInShop = true;
        break;
      }
    }
    expect(foundInShop).toBe(true);
  });
});

describe("Lee's Waffle Relic (`lees_waffle`)", () => {
  it('has correct metadata, rarity, shop pool, consumableOnPickup, and flat [18, 18, 18, 18, 18] scaling', () => {
    const def = CONTENT_REGISTRY.relics['lees_waffle'];
    expect(def).toBeDefined();
    expect(def.id).toBe('lees_waffle');
    expect(def.name).toBe('Honeyed Griddlecake');
    expect(def.rarity).toBe('rare');
    expect(def.pool).toBe('shop');
    expect(def.classId).toBeUndefined();
    expect(def.consumableOnPickup).toBe(true);
    expect(def.hook).toBe('onPickup');
    expect(def.effectKind).toBe('pickup_gain_max_hp_full_heal');
    expect(def.valuesByLevel).toEqual([18, 18, 18, 18, 18]);
    expect(def.descriptionTemplate).toBe(
      'Upon pickup, raise your Max HP by {val} and heal all of your HP.',
    );

    for (const copies of [1, 2, 4, 7, 11]) {
      expect(getRelicValue(def, copies)).toBe(18);
      expect(formatRelicDescription(def, copies)).toBe(
        'Upon pickup, raise your Max HP by 18 and heal all of your HP.',
      );
    }
  });

  it('raises bonusMaxHp and maxHp by 18, heals to 100% HP, occupies no satchel slot, and persists across level-ups and save/load', () => {
    const def = CONTENT_REGISTRY.relics['lees_waffle'];
    let run = createNewRun('ironclad', 8501, CONTENT_REGISTRY);
    run.relics = [];
    const baseMaxHp = run.maxHp;
    run.hp = 1; // critically wounded

    const res = addRelicToState(run, 'lees_waffle', def, CONTENT_REGISTRY);
    expect(res.consumedOnPickup).toBe(true);
    expect(res.merged).toBe(false);
    expect(res.autoEquipped).toBe(false);
    expect(run.bonusMaxHp).toBe(18);
    expect(run.maxHp).toBe(baseMaxHp + 18);
    expect(run.hp).toBe(run.maxHp);
    expect(run.relics).toHaveLength(0);

    // Second Lee's Waffle triggers again without merging or taking a slot
    run.hp = 12;
    const res2 = addRelicToState(run, 'lees_waffle', def, CONTENT_REGISTRY);
    expect(res2.consumedOnPickup).toBe(true);
    expect(run.bonusMaxHp).toBe(36);
    expect(run.maxHp).toBe(baseMaxHp + 36);
    expect(run.hp).toBe(run.maxHp);
    expect(run.relics).toHaveLength(0);

    // Preserved across attribute level-ups and save/load
    run.souls = 1000;
    run = levelUpAttribute(run, 'vitality', CONTENT_REGISTRY);
    expect(run.bonusMaxHp).toBe(36);
    expect(run.maxHp).toBeGreaterThanOrEqual(baseMaxHp + 36);
    const restored = JSON.parse(JSON.stringify(run)) as GameState;
    expect(restored.bonusMaxHp).toBe(36);
    expect(restored.maxHp).toBe(run.maxHp);
    expect(restored.hp).toBe(run.hp);
  });

  it('handles full satchel, already-full HP, shop purchase (with Membership Card), and non-trigger when unequipped', () => {
    const def = CONTENT_REGISTRY.relics['lees_waffle'];

    // 1. Full stockpile & equip slots: still consumes immediately rather than auto-salvaging
    const fullRun = createNewRun('silent', 8502, CONTENT_REGISTRY);
    fullRun.relics = Array.from({ length: fullRun.maxRelicStockpile }, (_, i) => ({
      defId: i === 0 ? 'anchor' : `dummy_relic_${i}`,
      copies: 1,
      equipped: i < fullRun.maxRelicEquip,
    }));
    const startMax = fullRun.maxHp;
    fullRun.hp = Math.floor(startMax / 2);
    const fullRes = addRelicToState(fullRun, 'lees_waffle', def, CONTENT_REGISTRY);
    expect(fullRes.consumedOnPickup).toBe(true);
    expect(fullRes.dismantledForSouls).toBeUndefined();
    expect(fullRun.bonusMaxHp).toBe(18);
    expect(fullRun.maxHp).toBe(startMax + 18);
    expect(fullRun.hp).toBe(startMax + 18);
    expect(fullRun.relics).toHaveLength(fullRun.maxRelicStockpile);

    // 2. Already at 100% HP: gains +18 Max HP and stays at 100% HP
    const healthyRun = createNewRun('defect', 8503, CONTENT_REGISTRY);
    healthyRun.relics = [];
    const healthyMax = healthyRun.maxHp;
    healthyRun.hp = healthyMax;
    addRelicToState(healthyRun, 'lees_waffle', def, CONTENT_REGISTRY);
    expect(healthyRun.maxHp).toBe(healthyMax + 18);
    expect(healthyRun.hp).toBe(healthyMax + 18);

    // 3. Buying from shop deducts Souls, consumes immediately, and respects Membership Card
    let shopRun = createNewRun('watcher', 8504, CONTENT_REGISTRY, 0, 'dev');
    shopRun.relics = [{ defId: 'membership_card', copies: 1, equipped: true }];
    shopRun.souls = 500;
    const shopMax = shopRun.maxHp;
    shopRun.hp = 5;
    const shopNode = Object.values(shopRun.map.nodes).find((n) => n.type === 'shop')!;
    shopRun = interactWithNodeAction(shopRun, shopNode.id, CONTENT_REGISTRY);
    shopRun.shop!.items[shopRun.shop!.items.length - 1] = {
      id: 'shop_r_lees_waffle',
      kind: 'relic',
      defId: 'lees_waffle',
      price: applyShopDiscount(210, shopRun, CONTENT_REGISTRY),
      sold: false,
    };
    shopRun = buyShopItem(shopRun, 'shop_r_lees_waffle', CONTENT_REGISTRY);
    expect(shopRun.souls).toBe(395); // 500 - floor(210 * 0.5)
    expect(shopRun.maxHp).toBe(shopMax + 18);
    expect(shopRun.hp).toBe(shopMax + 18);
    expect(shopRun.bonusMaxHp).toBe(18);
    expect(shopRun.toast).toBe('Honeyed Griddlecake consumed!');
    expect(shopRun.relics.some((r) => r.defId === 'lees_waffle')).toBe(false);

    // 4. Synthetic unequipped instance in satchel does NOT trigger combat or passive effects
    let unequippedRun = createNewRun('ironclad', 8505, CONTENT_REGISTRY);
    unequippedRun.relics = [{ defId: 'lees_waffle', copies: 1, equipped: false }];
    const preMax = unequippedRun.maxHp;
    unequippedRun.hp = 10;
    unequippedRun = moveToNode(unequippedRun, findAdjacentMinionNode(unequippedRun), CONTENT_REGISTRY);
    expect(unequippedRun.maxHp).toBe(preMax);
    expect(unequippedRun.hp).toBe(10);
  });

  it('is universal shop-only (excluded from combat drops, chests, and events; appears in shops at 210 Souls)', () => {
    for (let s = 0; s < 15; s++) {
      let runCombat = createNewRun('ironclad', 8600 + s, CONTENT_REGISTRY);
      runCombat = moveToNode(runCombat, findAdjacentMinionNode(runCombat), CONTENT_REGISTRY);
      for (const e of runCombat.combat!.enemies) e.hp = 0;
      runCombat = endTurnAction(runCombat, CONTENT_REGISTRY);
      expect(runCombat.reward?.relicDropId).not.toBe('lees_waffle');
    }

    for (let s = 0; s < 15; s++) {
      let runTreasure = createNewRun('silent', 8620 + s, CONTENT_REGISTRY);
      const treasureNode = Object.values(runTreasure.map.nodes).find((n) => n.type === 'treasure');
      if (!treasureNode) continue;
      runTreasure.playerX = treasureNode.x;
      runTreasure.playerY = treasureNode.y;
      runTreasure = interactWithNodeAction(runTreasure, treasureNode.id, CONTENT_REGISTRY);
      expect(runTreasure.reward?.relicDropId).not.toBe('lees_waffle');
    }

    for (let s = 0; s < 25; s++) {
      let runEv = createNewRun('defect', 8640 + s, CONTENT_REGISTRY);
      const evNode = Object.values(runEv.map.nodes).find((n) => n.type === 'event')!;
      runEv.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      runEv.screen = 'event';
      runEv = chooseEventOption(runEv, 'take_relic', CONTENT_REGISTRY);
      expect(runEv.event?.outcomeDetails?.gainedRelicId).not.toBe('lees_waffle');
    }

    let foundInShop = false;
    for (let s = 0; s < 200; s++) {
      let runShop = createNewRun('watcher', 8680 + s, CONTENT_REGISTRY);
      const shopNode = Object.values(runShop.map.nodes).find((n) => n.type === 'shop')!;
      runShop.playerX = shopNode.x;
      runShop.playerY = shopNode.y;
      runShop = interactWithNodeAction(runShop, shopNode.id, CONTENT_REGISTRY);
      const item = runShop.shop!.items.find(
        (it) => it.kind === 'relic' && it.defId === 'lees_waffle',
      );
      if (item) {
        expect(item.price).toBe(210);
        foundInShop = true;
        break;
      }
    }
    expect(foundInShop).toBe(true);
  });
});

describe('Strange Spoon Relic (`strange_spoon`)', () => {
  it('has correct metadata, shop pool, description, and Lv.1->Lv.5 scaling [50, 60, 70, 80, 90]', () => {
    const def = CONTENT_REGISTRY.relics['strange_spoon'];
    expect(def).toBeDefined();
    expect(def.id).toBe('strange_spoon');
    expect(def.name).toBe('Warped Ladle');
    expect(def.rarity).toBe('rare');
    expect(def.pool).toBe('shop');
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('played_exhaust_discard_chance');
    expect(def.nonScalable).toBeUndefined();
    expect(def.consumableOnPickup).toBeUndefined();
    expect(def.valuesByLevel).toEqual([50, 60, 70, 80, 90]);

    expect(getRelicValue(def, 1)).toBe(50);
    expect(getRelicValue(def, 2)).toBe(60);
    expect(getRelicValue(def, 4)).toBe(70);
    expect(getRelicValue(def, 7)).toBe(80);
    expect(getRelicValue(def, 11)).toBe(90);

    expect(formatRelicDescription(def, 1)).toBe(
      'Cards which Exhaust when played have a 50% chance to be discarded instead.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Cards which Exhaust when played have a 90% chance to be discarded instead.',
    );

    const run = createNewRun('ironclad', 9001, CONTENT_REGISTRY);
    run.relics = [];
    const first = addRelicToState(run, 'strange_spoon', def, CONTENT_REGISTRY);
    expect(first.merged).toBe(false);
    expect(first.newLevel).toBe(1);
    const second = addRelicToState(run, 'strange_spoon', def, CONTENT_REGISTRY);
    expect(second.merged).toBe(true);
    expect(second.oldLevel).toBe(1);
    expect(second.newLevel).toBe(2);
    expect(run.relics[0].copies).toBe(2);
  });

  it('discards played Exhaust cards and Corruption-forced Skills on proc without triggering Exhaust synergies, and exhausts on miss', () => {
    const reg = CONTENT_REGISTRY;
    let sawDiscard = false;
    let sawExhaust = false;

    for (let s = 0; s < 40 && (!sawDiscard || !sawExhaust); s++) {
      let state = createNewRun('ironclad', 9100 + s, reg);
      state.attributes.endurance = 0;
      state.relics = [{ defId: 'strange_spoon', copies: 1, equipped: true }];
      state = moveToNode(state, findAdjacentMinionNode(state), reg);
      state.combat!.energy = 5;
      state.combat!.block = 0;
      state.combat!.playerStatuses.feel_no_pain = 4;
      state.combat!.hand = [{ uid: 'ss_imp', defId: 'ic_impervious', upgrades: 0 }];
      state.combat!.discardPile = [];
      state.combat!.exhaustPile = [];
      state.combat!.exhaustedCountThisCombat = 0;
      state.combat!.vfxQueue = [];

      state = playCardAction(state, 'ss_imp', undefined, reg);
      const combat = state.combat!;
      if (combat.discardPile.some((c) => c.uid === 'ss_imp')) {
        sawDiscard = true;
        expect(combat.exhaustPile).toHaveLength(0);
        expect(combat.exhaustedCountThisCombat).toBe(0);
        // Impervious grants 30 Block; Feel No Pain (+4) must NOT trigger because card was not exhausted
        expect(combat.block).toBe(30);
        expect(combat.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'strange_spoon')).toBe(true);
        expect(combat.log.some((l) => l.includes('Warped Ladle') && l.includes('Impervious'))).toBe(true);
      } else {
        sawExhaust = true;
        expect(combat.exhaustPile.some((c) => c.uid === 'ss_imp')).toBe(true);
        expect(combat.exhaustedCountThisCombat).toBe(1);
        expect(combat.block).toBe(34);
        expect(combat.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'strange_spoon')).toBe(false);
      }
    }
    expect(sawDiscard).toBe(true);
    expect(sawExhaust).toBe(true);

    // Corruption-forced Skill (Defend) also triggers Strange Spoon
    let corrDiscard = false;
    let corrExhaust = false;
    for (let s = 0; s < 40 && (!corrDiscard || !corrExhaust); s++) {
      let state = createNewRun('ironclad', 9200 + s, reg);
      state.relics = [{ defId: 'strange_spoon', copies: 1, equipped: true }];
      state = moveToNode(state, findAdjacentMinionNode(state), reg);
      state.combat!.energy = 3;
      state.combat!.playerStatuses.corruption = 1;
      state.combat!.hand = [{ uid: 'ss_def', defId: 'ic_defend', upgrades: 0 }];
      state.combat!.discardPile = [];
      state.combat!.exhaustPile = [];

      state = playCardAction(state, 'ss_def', undefined, reg);
      if (state.combat!.discardPile.some((c) => c.uid === 'ss_def')) {
        corrDiscard = true;
        expect(state.combat!.exhaustPile).toHaveLength(0);
      } else {
        corrExhaust = true;
        expect(state.combat!.exhaustPile.some((c) => c.uid === 'ss_def')).toBe(true);
      }
    }
    expect(corrDiscard).toBe(true);
    expect(corrExhaust).toBe(true);

    // Havoc: played top card CAN be saved by Strange Spoon, while restricted unplayable card is NOT saved
    let havocSaved = false;
    for (let s = 0; s < 40 && !havocSaved; s++) {
      let state = createNewRun('ironclad', 9250 + s, reg);
      state.relics = [{ defId: 'strange_spoon', copies: 11, equipped: true }];
      state = moveToNode(state, findAdjacentMinionNode(state), reg);
      state.combat!.energy = 3;
      state.combat!.hand = [{ uid: 'ss_hav', defId: 'ic_havoc', upgrades: 0 }];
      state.combat!.drawPile = [{ uid: 'ss_top_def', defId: 'ic_defend', upgrades: 0 }];
      state.combat!.discardPile = [];
      state.combat!.exhaustPile = [];
      state = playCardAction(state, 'ss_hav', undefined, reg);
      if (state.combat!.discardPile.some((c) => c.uid === 'ss_top_def')) {
        havocSaved = true;
        expect(state.combat!.exhaustPile).toHaveLength(0);
      }
    }
    expect(havocSaved).toBe(true);

    // Restricted unplayable card on top of draw pile under Havoc is exhausted without playing -> never saved
    for (let s = 0; s < 20; s++) {
      let state = createNewRun('ironclad', 9290 + s, reg);
      state.relics = [{ defId: 'strange_spoon', copies: 11, equipped: true }];
      state = moveToNode(state, findAdjacentMinionNode(state), reg);
      state.combat!.energy = 3;
      state.combat!.hand = [{ uid: 'ss_hav_res', defId: 'ic_havoc', upgrades: 0 }];
      state.combat!.drawPile = [{ uid: 'ss_dazed', defId: 'dazed', upgrades: 0 }];
      state.combat!.discardPile = [];
      state.combat!.exhaustPile = [];
      state = playCardAction(state, 'ss_hav_res', undefined, reg);
      expect(state.combat!.exhaustPile.some((c) => c.uid === 'ss_dazed')).toBe(true);
      expect(state.combat!.discardPile.some((c) => c.uid === 'ss_dazed')).toBe(false);
    }
  });

  it('scales discard probability from Lv.1 (50%) to Lv.5 (90%)', () => {
    const reg = CONTENT_REGISTRY;
    const countDiscards = (copies: number, trials: number): number => {
      let discarded = 0;
      for (let i = 0; i < trials; i++) {
        let state = createNewRun('ironclad', 9300 + i, reg);
        state.relics = [{ defId: 'strange_spoon', copies, equipped: true }];
        state = moveToNode(state, findAdjacentMinionNode(state), reg);
        state.combat!.energy = 3;
        state.combat!.hand = [{ uid: 'scale_sr', defId: 'ic_seeing_red', upgrades: 0 }];
        state.combat!.discardPile = [];
        state.combat!.exhaustPile = [];
        state = playCardAction(state, 'scale_sr', undefined, reg);
        if (state.combat!.discardPile.some((c) => c.uid === 'scale_sr')) {
          discarded += 1;
        }
      }
      return discarded;
    };

    const lv1Discards = countDiscards(1, 200);
    const lv3Discards = countDiscards(4, 200);
    const lv5Discards = countDiscards(11, 200);

    expect(lv1Discards).toBeGreaterThanOrEqual(75);
    expect(lv1Discards).toBeLessThanOrEqual(125);
    expect(lv3Discards).toBeGreaterThan(lv1Discards);
    expect(lv5Discards).toBeGreaterThan(lv3Discards);
    expect(lv5Discards).toBeGreaterThanOrEqual(165);
  });

  it('does NOT save cards exhausted from hand by True Grit, Fiend Fire, Second Wind, or Ethereal at end of turn', () => {
    const reg = CONTENT_REGISTRY;

    // 1. True Grit+ (chosen exhaust from hand) at Lv.5 (90%): hand target ALWAYS exhausts
    for (let s = 0; s < 15; s++) {
      let state = createNewRun('ironclad', 9600 + s, reg);
      state.relics = [{ defId: 'strange_spoon', copies: 11, equipped: true }];
      state = moveToNode(state, findAdjacentMinionNode(state), reg);
      state.combat!.energy = 3;
      state.combat!.hand = [
        { uid: 'tg_play', defId: 'ic_true_grit', upgrades: 1 },
        { uid: 'tg_victim', defId: 'ic_strike', upgrades: 0 },
        { uid: 'tg_keep', defId: 'ic_defend', upgrades: 0 },
      ];
      state.combat!.discardPile = [];
      state.combat!.exhaustPile = [];
      state = playCardAction(state, 'tg_play', undefined, reg);
      expect(state.combat!.pendingChoice?.kind).toBe('exhaust_from_hand');
      state = resolveCombatChoiceAction(state, ['tg_victim'], reg);
      expect(state.combat!.exhaustPile.some((c) => c.uid === 'tg_victim')).toBe(true);
      expect(state.combat!.discardPile.some((c) => c.uid === 'tg_victim')).toBe(false);
    }

    // 2. Fiend Fire: exhausted hand cards ALWAYS go to exhaustPile, while Fiend Fire itself CAN be discarded
    let fiendFireItselfDiscarded = false;
    for (let s = 0; s < 25; s++) {
      let state = createNewRun('ironclad', 9650 + s, reg);
      state.relics = [{ defId: 'strange_spoon', copies: 11, equipped: true }];
      state = moveToNode(state, findAdjacentMinionNode(state), reg);
      state.combat!.enemies[0].maxHp = 500;
      state.combat!.enemies[0].hp = 500;
      state.combat!.energy = 3;
      state.combat!.hand = [
        { uid: 'ff_self', defId: 'ic_fiend_fire', upgrades: 0 },
        { uid: 'ff_h1', defId: 'ic_strike', upgrades: 0 },
        { uid: 'ff_h2', defId: 'ic_defend', upgrades: 0 },
      ];
      state.combat!.discardPile = [];
      state.combat!.exhaustPile = [];
      state = playCardAction(state, 'ff_self', state.combat!.enemies[0].uid, reg);
      expect(state.combat!.exhaustPile.some((c) => c.uid === 'ff_h1')).toBe(true);
      expect(state.combat!.exhaustPile.some((c) => c.uid === 'ff_h2')).toBe(true);
      expect(state.combat!.discardPile.some((c) => c.uid === 'ff_h1' || c.uid === 'ff_h2')).toBe(false);
      if (state.combat!.discardPile.some((c) => c.uid === 'ff_self')) {
        fiendFireItselfDiscarded = true;
      }
    }
    expect(fiendFireItselfDiscarded).toBe(true);

    // 3. Second Wind: exhausted non-Attack hand cards ALWAYS go to exhaustPile
    for (let s = 0; s < 15; s++) {
      let state = createNewRun('ironclad', 9700 + s, reg);
      state.relics = [{ defId: 'strange_spoon', copies: 11, equipped: true }];
      state = moveToNode(state, findAdjacentMinionNode(state), reg);
      state.combat!.energy = 3;
      state.combat!.hand = [
        { uid: 'sw_play', defId: 'ic_second_wind', upgrades: 0 },
        { uid: 'sw_skill', defId: 'ic_defend', upgrades: 0 },
      ];
      state.combat!.discardPile = [];
      state.combat!.exhaustPile = [];
      state = playCardAction(state, 'sw_play', undefined, reg);
      expect(state.combat!.exhaustPile.some((c) => c.uid === 'sw_skill')).toBe(true);
      expect(state.combat!.discardPile.some((c) => c.uid === 'sw_skill')).toBe(false);
    }

    // 4. Ethereal cards at end of turn ALWAYS exhaust, never discarded by Strange Spoon
    for (let s = 0; s < 15; s++) {
      let state = createNewRun('ironclad', 9750 + s, reg);
      state.hp = 999;
      state.maxHp = 999;
      state.relics = [{ defId: 'strange_spoon', copies: 11, equipped: true }];
      state = moveToNode(state, findAdjacentMinionNode(state), reg);
      state.combat!.hand = [{ uid: 'eth_carnage', defId: 'ic_carnage', upgrades: 0 }];
      state.combat!.discardPile = [];
      state.combat!.exhaustPile = [];
      state = endTurnAction(state, reg);
      expect(state.combat!.exhaustPile.some((c) => c.uid === 'eth_carnage')).toBe(true);
      expect(state.combat!.discardPile.some((c) => c.uid === 'eth_carnage')).toBe(false);
    }
  });

  it('does NOT trigger when unequipped and is universal shop-only (210 Souls in shops, excluded from drops/chests/events)', () => {
    const reg = CONTENT_REGISTRY;

    // 1. Unequipped Strange Spoon (even at Lv.5) never saves cards and does not alter RNG
    for (let s = 0; s < 15; s++) {
      let unequipped = createNewRun('ironclad', 9800 + s, reg);
      unequipped.relics = [{ defId: 'strange_spoon', copies: 11, equipped: false }];
      unequipped = moveToNode(unequipped, findAdjacentMinionNode(unequipped), reg);
      unequipped.combat!.energy = 5;
      unequipped.combat!.hand = [{ uid: 'un_imp', defId: 'ic_impervious', upgrades: 0 }];
      unequipped.combat!.discardPile = [];
      unequipped.combat!.exhaustPile = [];
      unequipped = playCardAction(unequipped, 'un_imp', undefined, reg);
      expect(unequipped.combat!.exhaustPile.some((c) => c.uid === 'un_imp')).toBe(true);
      expect(unequipped.combat!.discardPile.some((c) => c.uid === 'un_imp')).toBe(false);
      expect(
        unequipped.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'strange_spoon'),
      ).toBe(false);
    }

    // 2. Pool check: excluded from combat drops, treasure chests, and events; sold in shops for 210 Souls
    for (let s = 0; s < 15; s++) {
      let runCombat = createNewRun('ironclad', 9850 + s, reg);
      runCombat = moveToNode(runCombat, findAdjacentMinionNode(runCombat), reg);
      for (const e of runCombat.combat!.enemies) e.hp = 0;
      runCombat = endTurnAction(runCombat, reg);
      expect(runCombat.reward?.relicDropId).not.toBe('strange_spoon');
    }

    for (let s = 0; s < 15; s++) {
      let runTreasure = createNewRun('silent', 9870 + s, reg);
      const treasureNode = Object.values(runTreasure.map.nodes).find((n) => n.type === 'treasure');
      if (!treasureNode) continue;
      runTreasure.playerX = treasureNode.x;
      runTreasure.playerY = treasureNode.y;
      runTreasure = interactWithNodeAction(runTreasure, treasureNode.id, reg);
      expect(runTreasure.reward?.relicDropId).not.toBe('strange_spoon');
    }

    for (let s = 0; s < 25; s++) {
      let runEv = createNewRun('defect', 9890 + s, reg);
      const evNode = Object.values(runEv.map.nodes).find((n) => n.type === 'event')!;
      runEv.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      runEv.screen = 'event';
      runEv = chooseEventOption(runEv, 'take_relic', reg);
      expect(runEv.event?.outcomeDetails?.gainedRelicId).not.toBe('strange_spoon');
    }

    let foundInShop = false;
    for (let s = 0; s < 500; s++) {
      let runShop = createNewRun('watcher', 9920 + s, reg);
      const shopNode = Object.values(runShop.map.nodes).find((n) => n.type === 'shop')!;
      runShop.playerX = shopNode.x;
      runShop.playerY = shopNode.y;
      runShop = interactWithNodeAction(runShop, shopNode.id, reg);
      const item = runShop.shop!.items.find(
        (it) => it.kind === 'relic' && it.defId === 'strange_spoon',
      );
      if (item) {
        expect(item.price).toBe(210);
        foundInShop = true;
        break;
      }
    }
    expect(foundInShop).toBe(true);
  });
});

describe('Sling of Courage Relic (`sling_of_courage`)', () => {
  it('has correct metadata, rarity, shop pool, description, and Lv.1->Lv.5 scaling [2, 3, 4, 6, 8]', () => {
    const def = CONTENT_REGISTRY.relics['sling_of_courage'];
    expect(def).toBeDefined();
    expect(def.id).toBe('sling_of_courage');
    expect(def.name).toBe("Vanguard's Sling");
    expect(def.rarity).toBe('uncommon');
    expect(def.pool).toBe('shop');
    expect(def.hook).toBe('onBattleStart');
    expect(def.effectKind).toBe('elite_start_strength');
    expect(def.nonScalable).toBeUndefined();
    expect(def.consumableOnPickup).toBeUndefined();
    expect(def.valuesByLevel).toEqual([2, 3, 4, 6, 8]);

    expect(getRelicValue(def, 1)).toBe(2);
    expect(getRelicValue(def, 2)).toBe(3);
    expect(getRelicValue(def, 4)).toBe(4);
    expect(getRelicValue(def, 7)).toBe(6);
    expect(getRelicValue(def, 11)).toBe(8);

    expect(formatRelicDescription(def, 1)).toBe('Start each Elite combat with +2 Strength.');
    expect(formatRelicDescription(def, 11)).toBe('Start each Elite combat with +8 Strength.');

    const run = createNewRun('ironclad', 10001, CONTENT_REGISTRY);
    run.relics = [];
    const first = addRelicToState(run, 'sling_of_courage', def, CONTENT_REGISTRY);
    expect(first.merged).toBe(false);
    expect(first.newLevel).toBe(1);
    const second = addRelicToState(run, 'sling_of_courage', def, CONTENT_REGISTRY);
    expect(second.merged).toBe(true);
    expect(second.oldLevel).toBe(1);
    expect(second.newLevel).toBe(2);
    expect(run.relics[0].copies).toBe(2);
  });

  it('grants +2 Strength at start of Elite combat, boosts attack damage, stacks with Vajra, and does not re-trigger on Turn 2', () => {
    const reg = CONTENT_REGISTRY;
    let state = createNewRun('ironclad', 10101, reg, 0, 'dev');
    state.hp = 999;
    state.maxHp = 999;
    state.attributes.might = 0;
    state.relics = [{ defId: 'sling_of_courage', copies: 1, equipped: true }];

    const eliteNode = Object.values(state.map.nodes).find((n) => n.type === 'elite' && n.active)!;
    expect(eliteNode).toBeDefined();
    state.playerX = eliteNode.x;
    state.playerY = eliteNode.y;
    state = interactWithNodeAction(state, eliteNode.id, reg);

    expect(state.screen).toBe('combat');
    expect(state.combat!.isElite).toBe(true);
    expect(state.combat!.isBoss).toBe(false);
    expect(state.combat!.playerStatuses.strength).toBe(2);
    expect(state.combat!.log.some((l) => l.includes("Vanguard's Sling: +2 Strength."))).toBe(true);
    expect(
      state.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'sling_of_courage',
      ),
    ).toBe(true);

    // Strike (base 6) deals 8 damage with +2 Strength
    const target = state.combat!.enemies[0];
    target.maxHp = 200;
    target.hp = 200;
    target.block = 0;
    state.combat!.energy = 3;
    state.combat!.hand = [{ uid: 'sc_strike', defId: 'ic_strike', upgrades: 0 }];
    state = playCardAction(state, 'sc_strike', target.uid, reg);
    expect(state.combat!.enemies[0].hp).toBe(192);

    // Advancing to Turn 2 does NOT grant Strength again
    for (const e of state.combat!.enemies) {
      e.currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    }
    state = endTurnAction(state, reg);
    expect(state.combat!.turn).toBe(2);
    expect(state.combat!.playerStatuses.strength).toBe(2);

    // Stacks with Vajra (+1 Strength at Lv.1) -> +3 total Strength in Elite combat
    let stacked = createNewRun('ironclad', 10102, reg, 0, 'dev');
    stacked.attributes.might = 0;
    stacked.relics = [
      { defId: 'vajra', copies: 1, equipped: true },
      { defId: 'sling_of_courage', copies: 1, equipped: true },
    ];
    const elite2 = Object.values(stacked.map.nodes).find((n) => n.type === 'elite' && n.active)!;
    stacked.playerX = elite2.x;
    stacked.playerY = elite2.y;
    stacked = interactWithNodeAction(stacked, elite2.id, reg);
    expect(stacked.combat!.isElite).toBe(true);
    expect(stacked.combat!.playerStatuses.strength).toBe(3);
  });

  it('scales starting Strength across Lv.1 to Lv.5 ([2, 3, 4, 6, 8]) in Elite combats', () => {
    const reg = CONTENT_REGISTRY;
    const expectedStrength = [2, 3, 4, 6, 8];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedStrength.length; i++) {
      let state = createNewRun('ironclad', 10200 + i, reg, 0, 'dev');
      state.attributes.might = 0;
      state.relics = [{ defId: 'sling_of_courage', copies: copyThresholds[i], equipped: true }];
      const eliteNode = Object.values(state.map.nodes).find((n) => n.type === 'elite' && n.active)!;
      state.playerX = eliteNode.x;
      state.playerY = eliteNode.y;
      state = interactWithNodeAction(state, eliteNode.id, reg);

      expect(state.combat!.isElite).toBe(true);
      expect(state.combat!.playerStatuses.strength).toBe(expectedStrength[i]);
      expect(
        state.combat!.log.some((l) =>
          l.includes(`Vanguard's Sling: +${expectedStrength[i]} Strength.`),
        ),
      ).toBe(true);
    }
  });

  it('does NOT trigger in minion or boss combats, nor when unequipped, and is universal shop-only (145 Souls)', () => {
    const reg = CONTENT_REGISTRY;

    // 1. Minion combat -> 0 Strength, no log, no relic_proc VFX
    let minionRun = createNewRun('ironclad', 10301, reg);
    minionRun.attributes.might = 0;
    minionRun.relics = [{ defId: 'sling_of_courage', copies: 11, equipped: true }];
    minionRun = moveToNode(minionRun, findAdjacentMinionNode(minionRun), reg);
    expect(minionRun.combat!.isElite).toBe(false);
    expect(minionRun.combat!.isBoss).toBe(false);
    expect(minionRun.combat!.playerStatuses.strength ?? 0).toBe(0);
    expect(minionRun.combat!.log.some((l) => l.includes("Vanguard's Sling"))).toBe(false);
    expect(
      minionRun.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'sling_of_courage',
      ),
    ).toBe(false);

    // 2. Boss combat -> 0 Strength, no log, no relic_proc VFX
    let bossRun = createNewRun('ironclad', 10302, reg, 0, 'dev');
    bossRun.attributes.might = 0;
    bossRun.relics = [{ defId: 'sling_of_courage', copies: 11, equipped: true }];
    const bossNode = Object.values(bossRun.map.nodes).find((n) => n.type === 'boss' && n.active)!;
    bossRun.playerX = bossNode.x;
    bossRun.playerY = bossNode.y;
    bossRun = interactWithNodeAction(bossRun, bossNode.id, reg);
    expect(bossRun.combat!.isBoss).toBe(true);
    expect(bossRun.combat!.isElite).toBe(false);
    expect(bossRun.combat!.playerStatuses.strength ?? 0).toBe(0);
    expect(bossRun.combat!.log.some((l) => l.includes("Vanguard's Sling"))).toBe(false);
    expect(
      bossRun.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'sling_of_courage',
      ),
    ).toBe(false);

    // 3. Unequipped in Elite combat -> 0 Strength, no log, no relic_proc VFX
    let unequippedRun = createNewRun('ironclad', 10303, reg, 0, 'dev');
    unequippedRun.attributes.might = 0;
    unequippedRun.relics = [{ defId: 'sling_of_courage', copies: 11, equipped: false }];
    const eliteNode = Object.values(unequippedRun.map.nodes).find(
      (n) => n.type === 'elite' && n.active,
    )!;
    unequippedRun.playerX = eliteNode.x;
    unequippedRun.playerY = eliteNode.y;
    unequippedRun = interactWithNodeAction(unequippedRun, eliteNode.id, reg);
    expect(unequippedRun.combat!.isElite).toBe(true);
    expect(unequippedRun.combat!.playerStatuses.strength ?? 0).toBe(0);
    expect(unequippedRun.combat!.log.some((l) => l.includes("Vanguard's Sling"))).toBe(false);
    expect(
      unequippedRun.combat!.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'sling_of_courage',
      ),
    ).toBe(false);

    // 4. Pool check: excluded from combat drops, treasure chests, and events; sold in shops for 145 Souls
    for (let s = 0; s < 15; s++) {
      let runCombat = createNewRun('ironclad', 10320 + s, reg);
      runCombat = moveToNode(runCombat, findAdjacentMinionNode(runCombat), reg);
      for (const e of runCombat.combat!.enemies) e.hp = 0;
      runCombat = endTurnAction(runCombat, reg);
      expect(runCombat.reward?.relicDropId).not.toBe('sling_of_courage');
    }

    for (let s = 0; s < 15; s++) {
      let runTreasure = createNewRun('silent', 10340 + s, reg);
      const treasureNode = Object.values(runTreasure.map.nodes).find((n) => n.type === 'treasure');
      if (!treasureNode) continue;
      runTreasure.playerX = treasureNode.x;
      runTreasure.playerY = treasureNode.y;
      runTreasure = interactWithNodeAction(runTreasure, treasureNode.id, reg);
      expect(runTreasure.reward?.relicDropId).not.toBe('sling_of_courage');
    }

    for (let s = 0; s < 25; s++) {
      let runEv = createNewRun('defect', 10360 + s, reg);
      const evNode = Object.values(runEv.map.nodes).find((n) => n.type === 'event')!;
      runEv.event = {
        nodeId: evNode.id,
        eventId: 'cursed_reliquary',
        resolved: false,
        outcomeText: '',
      };
      runEv.screen = 'event';
      runEv = chooseEventOption(runEv, 'take_relic', reg);
      expect(runEv.event?.outcomeDetails?.gainedRelicId).not.toBe('sling_of_courage');
    }

    let foundInShop = false;
    for (let s = 0; s < 300; s++) {
      let runShop = createNewRun('watcher', 10400 + s, reg);
      const shopNode = Object.values(runShop.map.nodes).find((n) => n.type === 'shop')!;
      runShop.playerX = shopNode.x;
      runShop.playerY = shopNode.y;
      runShop = interactWithNodeAction(runShop, shopNode.id, reg);
      const item = runShop.shop!.items.find(
        (it) => it.kind === 'relic' && it.defId === 'sling_of_courage',
      );
      if (item) {
        expect(item.price).toBe(145);
        foundInShop = true;
        break;
      }
    }
    expect(foundInShop).toBe(true);
  });
});

describe('Meal Ticket Relic (`meal_ticket`)', () => {
  it('has correct metadata, standard universal common pool, scaling [4, 6, 8, 11, 15], and save/load persistence', () => {
    const def = CONTENT_REGISTRY.relics['meal_ticket'];
    expect(def).toBeDefined();
    expect(def.id).toBe('meal_ticket');
    expect(def.name).toBe("Innkeeper's Chit");
    expect(def.rarity).toBe('common');
    expect(def.pool).toBeUndefined();
    expect(def.classId).toBeUndefined();
    expect(def.nonScalable).toBeUndefined();
    expect(def.consumableOnPickup).toBeUndefined();
    expect(def.hook).toBe('onShopPurchase');
    expect(def.effectKind).toBe('shop_purchase_heal');
    expect(def.valuesByLevel).toEqual([4, 6, 8, 11, 15]);
    expect(def.descriptionTemplate).toBe(
      'Whenever you purchase an item from a Merchant, permanently gain +{val} Max HP and restore 25% of your Max HP.',
    );

    expect(formatRelicDescription(def, 1)).toBe(
      'Whenever you purchase an item from a Merchant, permanently gain +4 Max HP and restore 25% of your Max HP.',
    );
    expect(formatRelicDescription(def, 2)).toBe(
      'Whenever you purchase an item from a Merchant, permanently gain +6 Max HP and restore 25% of your Max HP.',
    );
    expect(formatRelicDescription(def, 4)).toBe(
      'Whenever you purchase an item from a Merchant, permanently gain +8 Max HP and restore 25% of your Max HP.',
    );
    expect(formatRelicDescription(def, 7)).toBe(
      'Whenever you purchase an item from a Merchant, permanently gain +11 Max HP and restore 25% of your Max HP.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Whenever you purchase an item from a Merchant, permanently gain +15 Max HP and restore 25% of your Max HP.',
    );

    expect(getRelicValue(def, 1)).toBe(4);
    expect(getRelicValue(def, 2)).toBe(6);
    expect(getRelicValue(def, 4)).toBe(8);
    expect(getRelicValue(def, 7)).toBe(11);
    expect(getRelicValue(def, 11)).toBe(15);

    let run = createNewRun('ironclad', 10501, CONTENT_REGISTRY);
    run.relics = [];
    const first = addRelicToState(run, 'meal_ticket', def, CONTENT_REGISTRY);
    expect(first.merged).toBe(false);
    expect(first.autoEquipped).toBe(true);

    const merge = addRelicToState(run, 'meal_ticket', def, CONTENT_REGISTRY);
    expect(merge.merged).toBe(true);
    expect(merge.oldLevel).toBe(1);
    expect(merge.newLevel).toBe(2);

    const restored = JSON.parse(JSON.stringify(run)) as GameState;
    expect(
      restored.relics.some((r) => r.defId === 'meal_ticket' && r.copies === 2 && r.equipped),
    ).toBe(true);
  });

  it('raises Max HP and heals 25% Max HP on successful shop card and relic purchases, caps HP at maxHp, and scales across Lv.1 to Lv.5', () => {
    const reg = CONTENT_REGISTRY;

    // 1. Base Lv.1 (+4 Max HP & 25% Max HP heal) on card and relic purchases, capped at maxHp
    let run = createNewRun('ironclad', 10502, reg, 0, 'dev');
    run.relics = [{ defId: 'meal_ticket', copies: 1, equipped: true }];
    run.souls = 1000;
    run.maxHp = 80;
    run.hp = 50;
    const shopNode = Object.values(run.map.nodes).find((n) => n.type === 'shop')!;
    run = interactWithNodeAction(run, shopNode.id, reg);

    const cardItem = run.shop!.items.find((it) => it.kind === 'card' && !it.sold)!;
    run = buyShopItem(run, cardItem.id, reg);
    expect(run.maxHp).toBe(84);
    expect(run.bonusMaxHp).toBe(4);
    expect(run.hp).toBe(71); // 50 + round(84 * 0.25) = 50 + 21

    const relicItem = run.shop!.items.find((it) => it.kind === 'relic' && !it.sold)!;
    run = buyShopItem(run, relicItem.id, reg);
    expect(run.maxHp).toBe(88);
    expect(run.bonusMaxHp).toBe(8);
    expect(run.hp).toBe(88); // 71 + 22 capped at 88

    // Buying another card raises maxHp to 92 and heals up to 92
    const cardItem2 = run.shop!.items.find((it) => it.kind === 'card' && !it.sold)!;
    run = buyShopItem(run, cardItem2.id, reg);
    expect(run.maxHp).toBe(92);
    expect(run.hp).toBe(92);

    // 2. Lv.1 -> Lv.5 scaling ([4, 6, 8, 11, 15] Max HP + 25% Max HP heal)
    const expectedMaxHp = [4, 6, 8, 11, 15];
    const copyThresholds = [1, 2, 4, 7, 11];
    for (let i = 0; i < expectedMaxHp.length; i++) {
      let scaledRun = createNewRun('silent', 10510 + i, reg, 0, 'dev');
      scaledRun.relics = [{ defId: 'meal_ticket', copies: copyThresholds[i], equipped: true }];
      scaledRun.souls = 1000;
      scaledRun.maxHp = 100;
      scaledRun.hp = 20;
      const node = Object.values(scaledRun.map.nodes).find((n) => n.type === 'shop')!;
      scaledRun = interactWithNodeAction(scaledRun, node.id, reg);
      const item = scaledRun.shop!.items.find((it) => it.kind === 'card' && !it.sold)!;
      scaledRun = buyShopItem(scaledRun, item.id, reg);
      const newMax = 100 + expectedMaxHp[i];
      const expectedHeal = Math.max(expectedMaxHp[i], Math.round(newMax * 0.25));
      expect(scaledRun.maxHp).toBe(newMax);
      expect(scaledRun.bonusMaxHp).toBe(expectedMaxHp[i]);
      expect(scaledRun.hp).toBe(20 + expectedHeal);
    }
  });

  it('does NOT trigger when unequipped, on failed purchase, on shop purify, or when purchasing Meal Ticket itself', () => {
    const reg = CONTENT_REGISTRY;

    // 1. Unequipped Meal Ticket does NOT raise Max HP or heal
    let unequippedRun = createNewRun('defect', 10520, reg, 0, 'dev');
    unequippedRun.relics = [{ defId: 'meal_ticket', copies: 11, equipped: false }];
    unequippedRun.souls = 1000;
    const preMax1 = unequippedRun.maxHp;
    unequippedRun.hp = 30;
    const shopNode1 = Object.values(unequippedRun.map.nodes).find((n) => n.type === 'shop')!;
    unequippedRun = interactWithNodeAction(unequippedRun, shopNode1.id, reg);
    const card1 = unequippedRun.shop!.items.find((it) => it.kind === 'card' && !it.sold)!;
    unequippedRun = buyShopItem(unequippedRun, card1.id, reg);
    expect(unequippedRun.maxHp).toBe(preMax1);
    expect(unequippedRun.hp).toBe(30);

    // 2. Failed purchase (insufficient Souls, already sold item, invalid itemId) does NOT heal
    let failRun = createNewRun('watcher', 10521, reg, 0, 'dev');
    failRun.relics = [{ defId: 'meal_ticket', copies: 1, equipped: true }];
    const preMax2 = failRun.maxHp;
    failRun.hp = 30;
    const shopNode2 = Object.values(failRun.map.nodes).find((n) => n.type === 'shop')!;
    failRun = interactWithNodeAction(failRun, shopNode2.id, reg);
    const card2 = failRun.shop!.items.find((it) => it.kind === 'card' && !it.sold)!;
    failRun.souls = card2.price - 1;
    failRun = buyShopItem(failRun, card2.id, reg);
    expect(failRun.maxHp).toBe(preMax2);
    expect(failRun.hp).toBe(30);
    expect(failRun.toast).toBe(`Need ${card2.price} Souls.`);

    // Invalid item id
    failRun.souls = 1000;
    failRun = buyShopItem(failRun, 'non_existent_item', reg);
    expect(failRun.maxHp).toBe(preMax2);
    expect(failRun.hp).toBe(30);

    // Already-sold item does not trigger again
    failRun = buyShopItem(failRun, card2.id, reg);
    const expectedAfterBuy = Math.min(preMax2 + 4, 30 + Math.max(4, Math.round((preMax2 + 4) * 0.25)));
    expect(failRun.maxHp).toBe(preMax2 + 4);
    expect(failRun.hp).toBe(expectedAfterBuy);
    failRun = buyShopItem(failRun, card2.id, reg);
    expect(failRun.maxHp).toBe(preMax2 + 4);
    expect(failRun.hp).toBe(expectedAfterBuy);

    // 3. Shop purify does NOT trigger Meal Ticket
    failRun = purifyCardAtShop(failRun, failRun.deck[0].uid, reg);
    expect(failRun.maxHp).toBe(preMax2 + 4);
    expect(failRun.hp).toBe(expectedAfterBuy);

    // 4. Purchasing Meal Ticket itself when not previously equipped does NOT trigger on its own purchase,
    //    then purchasing a subsequent item grants +4 Max HP & 25% heal
    let selfBuyRun = createNewRun('ironclad', 10522, reg, 0, 'dev');
    selfBuyRun.relics = [];
    selfBuyRun.souls = 1000;
    const preMax3 = selfBuyRun.maxHp;
    selfBuyRun.hp = 30;
    const shopNode3 = Object.values(selfBuyRun.map.nodes).find((n) => n.type === 'shop')!;
    selfBuyRun = interactWithNodeAction(selfBuyRun, shopNode3.id, reg);
    selfBuyRun.shop!.items[selfBuyRun.shop!.items.length - 1] = {
      id: 'shop_r_meal_ticket',
      kind: 'relic',
      defId: 'meal_ticket',
      price: 145,
      sold: false,
    };
    selfBuyRun = buyShopItem(selfBuyRun, 'shop_r_meal_ticket', reg);
    expect(selfBuyRun.relics.some((r) => r.defId === 'meal_ticket' && r.equipped)).toBe(true);
    expect(selfBuyRun.maxHp).toBe(preMax3);
    expect(selfBuyRun.hp).toBe(30);

    const nextCard = selfBuyRun.shop!.items.find((it) => it.kind === 'card' && !it.sold)!;
    selfBuyRun = buyShopItem(selfBuyRun, nextCard.id, reg);
    const expectedSelfNextHp = Math.min(preMax3 + 4, 30 + Math.max(4, Math.round((preMax3 + 4) * 0.25)));
    expect(selfBuyRun.maxHp).toBe(preMax3 + 4);
    expect(selfBuyRun.hp).toBe(expectedSelfNextHp);
  });
});
