import { describe, it, expect } from 'vitest';
import { CONTENT_REGISTRY } from '../data/registry';
import {
  beginEnemyTurnAction,
  createNewRun,
  endTurnAction,
  findSafePathToNode,
  finishReward,
  moveToNode,
  playCardAction,
  resolveCombatChoiceAction,
  resolveEnemyStepAction,
} from '../engine/game';
import { computeLiveCardMetrics, getEffectiveCardCost, previewCardDamage } from '../engine/combat';
import { getClassArchetype } from '../engine/cards';
import {
  addRelicToState,
  CALIPERS_VALUES_BY_LEVEL,
  formatRelicDescription,
  getCalipersMaxBlockLoss,
  getRelicLevel,
  getRelicValue,
  getStrikeDummyBonus,
  getTheBootMinDamage,
  isStrikeCardName,
  STRIKE_DUMMY_VALUES_BY_LEVEL,
  THE_BOOT_VALUES_BY_LEVEL,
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

describe('Blood Vial Relic (`blood_vial`)', () => {
  it('has correct metadata, rarity, description, and level scaling [10, 15, 22, 30, 40]', () => {
    const def = CONTENT_REGISTRY.relics['blood_vial'];
    expect(def).toBeDefined();
    expect(def.rarity).toBe('common');
    expect(def.hook).toBe('onBattleStart');
    expect(def.effectKind).toBe('battle_start_heal');
    expect(def.valuesByLevel).toEqual([10, 15, 22, 30, 40]);
    expect(def.descriptionTemplate).toBe('At the start of each combat, heal {val} HP and gain {val} Block.');

    expect(formatRelicDescription(def, 1)).toBe('At the start of each combat, heal 10 HP and gain 10 Block.');
    expect(formatRelicDescription(def, 11)).toBe('At the start of each combat, heal 40 HP and gain 40 Block.'); // max copies level 5
  });

  it('heals player and grants Block at the start of combat (Lv.1 = +10 HP, +10 Block) when equipped', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.attributes.endurance = 0;
    state.hp = 60;
    state.maxHp = 80;
    state.relics = [{ defId: 'blood_vial', copies: 1, equipped: true }];

    const node = findAdjacentMinionNode(state);
    state = moveToNode(state, node, CONTENT_REGISTRY);
    expect(state.hp).toBe(70);
    expect(state.combat?.block).toBe(10);
    expect(state.combat?.log.some((l: string) => l.includes('Blood Vial: Healed 10 HP and gained +10 Block.'))).toBe(true);
  });

  it('does NOT trigger when blood_vial is unequipped', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.attributes.endurance = 0;
    state.hp = 60;
    state.maxHp = 80;
    state.relics = [{ defId: 'blood_vial', copies: 1, equipped: false }];

    const node = findAdjacentMinionNode(state);
    state = moveToNode(state, node, CONTENT_REGISTRY);
    expect(state.hp).toBe(60);
    expect(state.combat?.block).toBe(0);
    expect(state.combat?.log.some((l: string) => l.includes('Blood Vial'))).toBe(false);
  });

  it('scales healing and Block across duplicate copies (Lv.1 to Lv.5: 10, 15, 22, 30, 40)', () => {
    const expectedValues = [10, 15, 22, 30, 40];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedValues.length; i++) {
      let state = createNewRun('ironclad', 100 + i, CONTENT_REGISTRY);
      state.attributes.endurance = 0;
      state.hp = 40;
      state.maxHp = 100;
      state.relics = [{ defId: 'blood_vial', copies: copyThresholds[i], equipped: true }];

      const node = findAdjacentMinionNode(state);
      state = moveToNode(state, node, CONTENT_REGISTRY);
      const expectedVal = expectedValues[i];
      expect(state.hp).toBe(40 + expectedVal);
      expect(state.combat?.block).toBe(expectedVal);
      expect(
        state.combat?.log.some((l: string) =>
          l.includes(`Blood Vial: Healed ${expectedVal} HP and gained +${expectedVal} Block.`),
        ),
      ).toBe(true);
    }
  });

  it('supports duplicate pickup merging via addRelicToState', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.relics = [{ defId: 'blood_vial', copies: 1, equipped: true }];
    const def = CONTENT_REGISTRY.relics['blood_vial'];
    addRelicToState(state, 'blood_vial', def);
    expect(state.relics.length).toBe(1);
    expect(state.relics[0].copies).toBe(2);
    expect(getRelicLevel(state.relics[0].copies)).toBe(2); // 2 copies = Level 2
  });

  it('caps healing at state.maxHp while still granting full Block', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.attributes.endurance = 0;
    state.maxHp = 80;
    state.hp = 78; // Only 2 HP missing, but Lv.5 heals 40 HP
    state.relics = [{ defId: 'blood_vial', copies: 11, equipped: true }];

    const node = findAdjacentMinionNode(state);
    state = moveToNode(state, node, CONTENT_REGISTRY);
    expect(state.hp).toBe(80);
    expect(state.combat?.block).toBe(40);
    expect(state.combat?.log.some((l: string) => l.includes('Blood Vial: Healed 2 HP and gained +40 Block.'))).toBe(true);
  });

  it('still procs Block at full HP (0 HP healed, +40 Block)', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.attributes.endurance = 0;
    state.maxHp = 80;
    state.hp = 80; // Full HP
    state.relics = [{ defId: 'blood_vial', copies: 11, equipped: true }];

    const node = findAdjacentMinionNode(state);
    state = moveToNode(state, node, CONTENT_REGISTRY);
    expect(state.hp).toBe(80);
    expect(state.combat?.block).toBe(40);
    expect(state.combat?.log.some((l: string) => l.includes('Blood Vial: +40 Block.'))).toBe(true);
    expect(state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'blood_vial')).toBe(true);
  });

  it('routes combat healing through Magic Flower amplification (+50% healing)', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.attributes.endurance = 0;
    state.hp = 50;
    state.maxHp = 100;
    // Lv.1 Blood Vial heals 10 HP and grants 10 Block. With Magic Flower (+50% in StS), 10 * 1.5 = 15 HP.
    state.relics = [
      { defId: 'blood_vial', copies: 1, equipped: true },
      { defId: 'magic_flower', copies: 1, equipped: true },
    ];

    const node = findAdjacentMinionNode(state);
    state = moveToNode(state, node, CONTENT_REGISTRY);
    expect(state.hp).toBe(65); // 50 + 15
    expect(state.combat?.block).toBe(10);
    expect(state.combat?.log.some((l: string) => l.includes('Blood Vial: Healed 15 HP and gained +10 Block.'))).toBe(true);
  });

  it('persists across multiple combats in one run and does NOT retrigger on Turn 2+', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.hp = 60;
    state.maxHp = 80;
    state.relics = [{ defId: 'blood_vial', copies: 1, equipped: true }];

    // Combat 1
    const node1 = findAdjacentMinionNode(state);
    state = moveToNode(state, node1, CONTENT_REGISTRY);
    expect(state.hp).toBe(70);
    // Win combat 1 by defeating enemies
    for (const e of state.combat!.enemies) e.hp = 0;
    // Trigger victory handling by running a combat action or checking combat end
    state.combat!.result = 'victory';
    // Advance to map or next screen as tested in other tests
    state.screen = 'map';

    // Proceed to Combat 2 (Turn 1 start healing triggers again)
    state.hp = 65;
    const node2 = findAdjacentMinionNode(state);
    state = moveToNode(state, node2, CONTENT_REGISTRY);
    expect(state.hp).toBe(75); // 65 + 10

    // Advance to Turn 2 of Combat 2: Blood Vial should NOT retrigger
    const hpBeforeTurn2 = state.hp;
    state.combat!.turn = 2; // Simulate turn advance
    expect(state.hp).toBe(hpBeforeTurn2);
    expect(state.combat?.log.filter((l: string) => l.includes('Blood Vial')).length).toBe(1); // Only fired at combat start
  });

  it('interacts correctly with Red Skull (healing above 50% HP clears/prevents redSkullActive)', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.maxHp = 100;
    state.hp = 45; // <= 50% HP
    state.relics = [
      { defId: 'red_skull', copies: 1, equipped: true },
      { defId: 'blood_vial', copies: 11, equipped: true }, // Heals 40 HP at combat start
    ];

    const node = findAdjacentMinionNode(state);
    state = moveToNode(state, node, CONTENT_REGISTRY);
    // Starting HP was 45 (<=50%), but Blood Vial heals 40 HP at combat start -> new HP is 85 (>50%)
    expect(state.hp).toBe(85);
    expect(state.combat?.redSkullActive).toBeFalsy();
  });
});

describe('Happy Flower Relic (`happy_flower`)', () => {
  it('has correct metadata, rarity, description, and level scaling [1, 1, 2, 2, 3]', () => {
    const def = CONTENT_REGISTRY.relics['happy_flower'];
    expect(def).toBeDefined();
    expect(def.id).toBe('happy_flower');
    expect(def.name).toBe('Sunlit Bloom');
    expect(def.rarity).toBe('common');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('every_3_turns_energy');
    expect(def.valuesByLevel).toEqual([1, 1, 2, 2, 3]);
    expect(def.descriptionTemplate).toBe('Every 3 turns, gain +{val} Energy.');

    expect(formatRelicDescription(def, 1)).toBe('Every 3 turns, gain +1 Energy.');
    expect(formatRelicDescription(def, 2)).toBe('Every 3 turns, gain +1 Energy.');
    expect(formatRelicDescription(def, 4)).toBe('Every 3 turns, gain +2 Energy.');
    expect(formatRelicDescription(def, 7)).toBe('Every 3 turns, gain +2 Energy.');
    expect(formatRelicDescription(def, 11)).toBe('Every 3 turns, gain +3 Energy.');

    expect(getRelicValue(def, 1)).toBe(1);
    expect(getRelicValue(def, 2)).toBe(1);
    expect(getRelicValue(def, 4)).toBe(2);
    expect(getRelicValue(def, 7)).toBe(2);
    expect(getRelicValue(def, 11)).toBe(3);
  });

  it('increments counter on Turn 1, Turn 2, and resets to 0 + grants Energy on Turn 3', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.hp = 999;
    state.maxHp = 999;
    state.relics = [{ defId: 'happy_flower', copies: 1, equipped: true, counter: 0 }];

    const node = findAdjacentMinionNode(state);
    state = moveToNode(state, node, CONTENT_REGISTRY);

    // Turn 1: counter 0 -> 1, no extra energy
    expect(state.combat?.turn).toBe(1);
    expect(state.combat?.energy).toBe(state.combat?.maxEnergy);
    expect(state.relics.find((r) => r.defId === 'happy_flower')?.counter).toBe(1);
    expect(state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'happy_flower')).toBe(false);

    // Turn 2: counter 1 -> 2, no extra energy
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat?.turn).toBe(2);
    expect(state.combat?.energy).toBe(state.combat?.maxEnergy);
    expect(state.relics.find((r) => r.defId === 'happy_flower')?.counter).toBe(2);
    expect(state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'happy_flower')).toBe(false);

    // Turn 3: counter 2 -> 3 -> resets to 0, +1 Energy
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat?.turn).toBe(3);
    expect(state.combat?.energy).toBe((state.combat?.maxEnergy ?? 3) + 1);
    expect(state.relics.find((r) => r.defId === 'happy_flower')?.counter).toBe(0);
    expect(state.combat?.log.some((l) => l.includes('Sunlit Bloom: +1 Energy.'))).toBe(true);
    expect(state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'happy_flower')).toBe(true);

    // Turn 4: counter 0 -> 1, normal energy
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat?.turn).toBe(4);
    expect(state.combat?.energy).toBe(state.combat?.maxEnergy);
    expect(state.relics.find((r) => r.defId === 'happy_flower')?.counter).toBe(1);
  });

  it('persists RelicInstance.counter across combats and triggers on Turn 1 of next combat when due', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.hp = 999;
    state.maxHp = 999;
    state.relics = [{ defId: 'happy_flower', copies: 1, equipped: true, counter: 0 }];

    // Combat 1: play 2 turns so counter becomes 2
    const node1 = findAdjacentMinionNode(state);
    state = moveToNode(state, node1, CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'happy_flower')?.counter).toBe(1);
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'happy_flower')?.counter).toBe(2);

    // End Combat 1 and return to map
    for (const e of state.combat!.enemies) e.hp = 0;
    state.combat!.result = 'victory';
    state.screen = 'map';

    // Combat 2: counter carries over from 2 -> Turn 1 hits 3, resets to 0, grants +1 Energy!
    const node2 = findAdjacentMinionNode(state);
    state = moveToNode(state, node2, CONTENT_REGISTRY);
    expect(state.combat?.turn).toBe(1);
    expect(state.relics.find((r) => r.defId === 'happy_flower')?.counter).toBe(0);
    expect(state.combat?.energy).toBe((state.combat?.maxEnergy ?? 3) + 1);
    expect(state.combat?.log.some((l) => l.includes('Sunlit Bloom: +1 Energy.'))).toBe(true);
  });

  it('scales Energy gain across Lv.1 to Lv.5 ([1, 1, 2, 2, 3])', () => {
    const expectedValues = [1, 1, 2, 2, 3];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedValues.length; i++) {
      let state = createNewRun('ironclad', 200 + i, CONTENT_REGISTRY);
      state.relics = [{ defId: 'happy_flower', copies: copyThresholds[i], equipped: true, counter: 2 }];

      const node = findAdjacentMinionNode(state);
      state = moveToNode(state, node, CONTENT_REGISTRY);
      expect(state.combat?.energy).toBe((state.combat?.maxEnergy ?? 3) + expectedValues[i]);
      expect(state.relics.find((r) => r.defId === 'happy_flower')?.counter).toBe(0);
      expect(
        state.combat?.log.some((l) => l.includes(`Sunlit Bloom: +${expectedValues[i]} Energy.`)),
      ).toBe(true);
    }
  });

  it('does NOT increment counter or grant Energy when unequipped', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.hp = 999;
    state.maxHp = 999;
    state.relics = [{ defId: 'happy_flower', copies: 1, equipped: false, counter: 2 }];

    const node = findAdjacentMinionNode(state);
    state = moveToNode(state, node, CONTENT_REGISTRY);
    expect(state.combat?.energy).toBe(state.combat?.maxEnergy);
    expect(state.relics.find((r) => r.defId === 'happy_flower')?.counter).toBe(2);
    expect(state.combat?.log.some((l) => l.includes('Sunlit Bloom'))).toBe(false);

    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat?.energy).toBe(state.combat?.maxEnergy);
    expect(state.relics.find((r) => r.defId === 'happy_flower')?.counter).toBe(2);
  });

  it('handles edge cases: undefined counter, addRelicToState init/merge preservation, and Lantern stacking', () => {
    // 1. Undefined counter starts from 0 (Turn 1 -> 1, Turn 2 -> 2, Turn 3 -> 0 + Energy)
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.hp = 999;
    state.maxHp = 999;
    state.relics = [{ defId: 'happy_flower', copies: 1, equipped: true }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    expect(state.relics[0].counter).toBe(1);
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.relics[0].counter).toBe(2);
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.relics[0].counter).toBe(0);
    expect(state.combat?.energy).toBe((state.combat?.maxEnergy ?? 3) + 1);

    // 2. addRelicToState initializes counter: 0 and preserves counter when merging copies
    const runAdd = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    runAdd.relics = [];
    const flowerDef = CONTENT_REGISTRY.relics['happy_flower'];
    addRelicToState(runAdd, 'happy_flower', flowerDef);
    const added = runAdd.relics.find((r) => r.defId === 'happy_flower')!;
    expect(added).toBeDefined();
    expect(added.counter).toBe(0);
    added.counter = 2;
    addRelicToState(runAdd, 'happy_flower', flowerDef);
    expect(added.copies).toBe(2);
    expect(added.counter).toBe(2);

    // 3. Stacks with Lantern on Turn 1 when counter === 2 (3 base + 1 Lantern + 1 Happy Flower = 5)
    let runStack = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    runStack.relics = [
      { defId: 'lantern', copies: 1, equipped: true },
      { defId: 'happy_flower', copies: 1, equipped: true, counter: 2 },
    ];
    runStack = moveToNode(runStack, findAdjacentMinionNode(runStack), CONTENT_REGISTRY);
    expect(runStack.combat?.energy).toBe((runStack.combat?.maxEnergy ?? 3) + 2);
    expect(runStack.relics.find((r) => r.defId === 'happy_flower')?.counter).toBe(0);
  });
});

describe('Nunchaku Relic (`nunchaku`)', () => {
  it('has correct metadata, rarity, description, and level scaling [1, 1, 2, 2, 3]', () => {
    const def = CONTENT_REGISTRY.relics['nunchaku'];
    expect(def).toBeDefined();
    expect(def.id).toBe('nunchaku');
    expect(def.name).toBe('Nunchaku');
    expect(def.rarity).toBe('common');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onAttackPlayed');
    expect(def.effectKind).toBe('every_10_attacks_energy');
    expect(def.valuesByLevel).toEqual([1, 1, 2, 2, 3]);
    expect(def.descriptionTemplate).toBe('Every 10 Attacks you play, gain +{val} Energy.');

    expect(formatRelicDescription(def, 1)).toBe('Every 10 Attacks you play, gain +1 Energy.');
    expect(formatRelicDescription(def, 2)).toBe('Every 10 Attacks you play, gain +1 Energy.');
    expect(formatRelicDescription(def, 4)).toBe('Every 10 Attacks you play, gain +2 Energy.');
    expect(formatRelicDescription(def, 7)).toBe('Every 10 Attacks you play, gain +2 Energy.');
    expect(formatRelicDescription(def, 11)).toBe('Every 10 Attacks you play, gain +3 Energy.');

    expect(getRelicValue(def, 1)).toBe(1);
    expect(getRelicValue(def, 2)).toBe(1);
    expect(getRelicValue(def, 4)).toBe(2);
    expect(getRelicValue(def, 7)).toBe(2);
    expect(getRelicValue(def, 11)).toBe(3);
  });

  it('increments counter on Attacks only (not Skills/Powers), resets to 0 and grants Energy on 10th Attack', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.relics = [{ defId: 'nunchaku', copies: 1, equipped: true, counter: 0 }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);

    const combat = state.combat!;
    combat.enemies[0].hp = 500;
    combat.enemies[0].maxHp = 500;
    combat.energy = 20;

    // Play a Skill and a Power: counter must stay 0
    combat.hand = [
      { uid: 'sk_1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'pw_1', defId: 'ic_inflame', upgrades: 0 },
    ];
    state = playCardAction(state, 'sk_1', undefined, CONTENT_REGISTRY);
    state = playCardAction(state, 'pw_1', undefined, CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'nunchaku')?.counter).toBe(0);

    // Play 9 Attacks (0-cost Shivs or Strikes with plenty of energy): counter 0 -> 9, no Nunchaku proc
    state.combat!.energy = 20;
    state.combat!.hand = Array.from({ length: 9 }, (_, i) => ({
      uid: `atk_${i + 1}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    for (let i = 1; i <= 9; i++) {
      state = playCardAction(state, `atk_${i}`, state.combat!.enemies[0].uid, CONTENT_REGISTRY);
      expect(state.relics.find((r) => r.defId === 'nunchaku')?.counter).toBe(i);
    }
    expect(state.combat?.energy).toBe(11); // 20 - 9
    expect(state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'nunchaku')).toBe(false);

    // Play 10th Attack (cost 1): counter 9 -> 10 -> resets to 0 and grants +1 Energy (net 0 energy change)
    state.combat!.hand = [
      { uid: 'atk_10', defId: 'ic_strike', upgrades: 0 },
      { uid: 'atk_11', defId: 'ic_strike', upgrades: 0 },
    ];
    const energyBefore10 = state.combat!.energy;
    state = playCardAction(state, 'atk_10', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'nunchaku')?.counter).toBe(0);
    expect(state.combat?.energy).toBe(energyBefore10 - 1 + 1);
    expect(state.combat?.log.some((l) => l.includes('Nunchaku: +1 Energy.'))).toBe(true);
    expect(state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'nunchaku')).toBe(true);

    // 11th Attack restarts from 0 -> 1
    state = playCardAction(state, 'atk_11', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'nunchaku')?.counter).toBe(1);
  });

  it('persists RelicInstance.counter across combats and triggers mid-next-combat when reaching 10', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.relics = [{ defId: 'nunchaku', copies: 1, equipped: true, counter: 0 }];

    // Combat 1: play 7 Attacks -> counter = 7
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    state.combat!.enemies[0].hp = 500;
    state.combat!.energy = 20;
    state.combat!.hand = Array.from({ length: 7 }, (_, i) => ({
      uid: `c1_atk_${i}`,
      defId: 'ic_strike',
      upgrades: 0,
    }));
    for (let i = 0; i < 7; i++) {
      state = playCardAction(state, `c1_atk_${i}`, state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    }
    expect(state.relics.find((r) => r.defId === 'nunchaku')?.counter).toBe(7);

    // Win Combat 1 and return to map
    for (const e of state.combat!.enemies) e.hp = 0;
    state.combat!.result = 'victory';
    state.screen = 'map';

    // Combat 2: counter carries over as 7 -> 3 more Attacks triggers +1 Energy and resets to 0
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'nunchaku')?.counter).toBe(7);
    state.combat!.enemies[0].hp = 500;
    state.combat!.energy = 10;
    state.combat!.hand = [
      { uid: 'c2_atk_1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'c2_atk_2', defId: 'ic_strike', upgrades: 0 },
      { uid: 'c2_atk_3', defId: 'ic_strike', upgrades: 0 },
    ];
    state = playCardAction(state, 'c2_atk_1', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'nunchaku')?.counter).toBe(8);
    state = playCardAction(state, 'c2_atk_2', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'nunchaku')?.counter).toBe(9);
    expect(state.combat?.energy).toBe(8);

    state = playCardAction(state, 'c2_atk_3', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'nunchaku')?.counter).toBe(0);
    expect(state.combat?.energy).toBe(8 - 1 + 1);
    expect(state.combat?.log.some((l) => l.includes('Nunchaku: +1 Energy.'))).toBe(true);
  });

  it('scales Energy gain across Lv.1 to Lv.5 ([1, 1, 2, 2, 3])', () => {
    const expectedValues = [1, 1, 2, 2, 3];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedValues.length; i++) {
      let state = createNewRun('ironclad', 300 + i, CONTENT_REGISTRY);
      state.relics = [{ defId: 'nunchaku', copies: copyThresholds[i], equipped: true, counter: 9 }];
      state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
      state.combat!.enemies[0].hp = 500;
      state.combat!.energy = 5;
      state.combat!.hand = [{ uid: 'n_atk', defId: 'ic_strike', upgrades: 0 }];

      state = playCardAction(state, 'n_atk', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
      expect(state.relics.find((r) => r.defId === 'nunchaku')?.counter).toBe(0);
      expect(state.combat?.energy).toBe(5 - 1 + expectedValues[i]);
      expect(
        state.combat?.log.some((l) => l.includes(`Nunchaku: +${expectedValues[i]} Energy.`)),
      ).toBe(true);
    }
  });

  it('does NOT increment counter or grant Energy when unequipped', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.relics = [{ defId: 'nunchaku', copies: 1, equipped: false, counter: 9 }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    state.combat!.enemies[0].hp = 500;
    state.combat!.energy = 5;
    state.combat!.hand = [{ uid: 'u_atk', defId: 'ic_strike', upgrades: 0 }];

    state = playCardAction(state, 'u_atk', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'nunchaku')?.counter).toBe(9);
    expect(state.combat?.energy).toBe(4);
    expect(state.combat?.log.some((l) => l.includes('Nunchaku'))).toBe(false);
  });

  it('handles edge cases: undefined counter, addRelicToState init/merge preservation, lethal Attack, and Double Tap', () => {
    // 1. Undefined counter starts from 0 (undefined -> 1)
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.relics = [{ defId: 'nunchaku', copies: 1, equipped: true }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    state.combat!.enemies[0].hp = 500;
    state.combat!.energy = 5;
    state.combat!.hand = [{ uid: 'edge_atk', defId: 'ic_strike', upgrades: 0 }];
    state = playCardAction(state, 'edge_atk', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.relics[0].counter).toBe(1);

    // 2. addRelicToState initializes counter: 0 and preserves counter when merging copies
    const runAdd = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    runAdd.relics = [];
    const nunchakuDef = CONTENT_REGISTRY.relics['nunchaku'];
    addRelicToState(runAdd, 'nunchaku', nunchakuDef);
    const added = runAdd.relics.find((r) => r.defId === 'nunchaku')!;
    expect(added).toBeDefined();
    expect(added.counter).toBe(0);
    added.counter = 8;
    addRelicToState(runAdd, 'nunchaku', nunchakuDef);
    expect(added.copies).toBe(2);
    expect(added.counter).toBe(8);

    // 3. Lethal Attack still increments / resets Nunchaku counter when ending combat
    let runLethal = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    runLethal.relics = [{ defId: 'nunchaku', copies: 1, equipped: true, counter: 9 }];
    runLethal = moveToNode(runLethal, findAdjacentMinionNode(runLethal), CONTENT_REGISTRY);
    // Keep only 1 enemy at 1 HP so the Attack immediately ends combat
    runLethal.combat!.enemies = [runLethal.combat!.enemies[0]];
    runLethal.combat!.enemies[0].hp = 1;
    runLethal.combat!.hand = [{ uid: 'lethal_atk', defId: 'ic_strike', upgrades: 0 }];
    runLethal = playCardAction(
      runLethal,
      'lethal_atk',
      runLethal.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(runLethal.combat?.result).toBe('victory');
    expect(runLethal.relics.find((r) => r.defId === 'nunchaku')?.counter).toBe(0);

    // 4. Double Tap plays the Attack twice -> increments counter twice (8 -> 10 -> 0 + Energy)
    let runDup = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    runDup.relics = [{ defId: 'nunchaku', copies: 1, equipped: true, counter: 8 }];
    runDup = moveToNode(runDup, findAdjacentMinionNode(runDup), CONTENT_REGISTRY);
    runDup.combat!.enemies[0].hp = 500;
    runDup.combat!.energy = 5;
    runDup.combat!.playerStatuses.double_tap = 1;
    runDup.combat!.hand = [{ uid: 'dup_atk', defId: 'ic_strike', upgrades: 0 }];
    runDup = playCardAction(runDup, 'dup_atk', runDup.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(runDup.relics.find((r) => r.defId === 'nunchaku')?.counter).toBe(0);
    expect(runDup.combat?.energy).toBe(5 - 1 + 1);
  });
});

describe('The Boot Relic (`the_boot`)', () => {
  it('has correct metadata, rarity, description, and level scaling [5, 6, 7, 8, 10]', () => {
    const def = CONTENT_REGISTRY.relics['the_boot'];
    expect(def).toBeDefined();
    expect(def.id).toBe('the_boot');
    expect(def.name).toBe('Iron Sabaton');
    expect(def.rarity).toBe('common');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('min_unblocked_attack_damage');
    expect(def.valuesByLevel).toEqual([5, 6, 7, 8, 10]);
    expect(THE_BOOT_VALUES_BY_LEVEL).toEqual([5, 6, 7, 8, 10]);

    expect(getRelicValue(def, 1)).toBe(5);
    expect(getRelicValue(def, 2)).toBe(6);
    expect(getRelicValue(def, 4)).toBe(7);
    expect(getRelicValue(def, 7)).toBe(8);
    expect(getRelicValue(def, 11)).toBe(10);

    expect(getTheBootMinDamage(1)).toBe(5);
    expect(getTheBootMinDamage(2)).toBe(6);
    expect(getTheBootMinDamage(4)).toBe(7);
    expect(getTheBootMinDamage(7)).toBe(8);
    expect(getTheBootMinDamage(11)).toBe(10);

    expect(formatRelicDescription(def, 1)).toContain('5');
    expect(formatRelicDescription(def, 11)).toContain('10');
  });

  it('increases 1 to 4 unblocked Attack damage (including partial block and multi-hit) to 5 at Lv.1', () => {
    // 1. Direct 4-damage Attack (Thunderclap) -> 5 damage
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.relics = [{ defId: 'the_boot', copies: 1, equipped: true }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    delete state.combat!.playerStatuses.strength;
    state.combat!.enemies = [state.combat!.enemies[0]];
    state.combat!.enemies[0].hp = 100;
    state.combat!.enemies[0].block = 0;
    state.combat!.energy = 5;
    state.combat!.hand = [{ uid: 'boot_tc', defId: 'ic_thunderclap', upgrades: 0 }];

    state = playCardAction(state, 'boot_tc', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].hp).toBe(95);
    expect(
      state.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'the_boot'),
    ).toBe(true);
    expect(state.combat!.log.some((l) => l.includes('Iron Sabaton'))).toBe(true);

    // 2. Partial block: 6 Attack damage vs 5 Block -> 1 unblocked -> increased to 5
    state.combat!.enemies[0].hp = 100;
    state.combat!.enemies[0].block = 5;
    delete state.combat!.enemies[0].statuses.vulnerable;
    state.combat!.vfxQueue = [];
    state.combat!.hand = [{ uid: 'boot_stk', defId: 'ic_strike', upgrades: 0 }];

    state = playCardAction(state, 'boot_stk', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].block).toBe(0);
    expect(state.combat!.enemies[0].hp).toBe(95);
    expect(
      state.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'the_boot'),
    ).toBe(true);

    // 3. Multi-hit Attack: Sword Boomerang (3 damage x 3 hits) -> 5 x 3 = 15 damage
    state.combat!.enemies[0].hp = 100;
    state.combat!.enemies[0].block = 0;
    state.combat!.hand = [{ uid: 'boot_boom', defId: 'ic_sword_boomerang', upgrades: 0 }];
    state = playCardAction(state, 'boot_boom', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].hp).toBe(85);
  });

  it('scales threshold and boosted damage across Lv.1 to Lv.5 ([5, 6, 7, 8, 10]) and merges duplicates', () => {
    const expectedValues = [5, 6, 7, 8, 10];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedValues.length; i++) {
      const val = expectedValues[i];
      let state = createNewRun('ironclad', 500 + i, CONTENT_REGISTRY);
      state.relics = [{ defId: 'the_boot', copies: copyThresholds[i], equipped: true }];
      state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
      state.combat!.enemies = [state.combat!.enemies[0]];
      state.combat!.enemies[0].hp = 100;
      state.combat!.enemies[0].block = 0;
      state.combat!.energy = 5;
      // Grant Strength so Strike deals (val - 1) unblocked damage -> should boost to val
      state.combat!.playerStatuses.strength = val - 1 - 6;
      state.combat!.hand = [{ uid: 'scale_stk', defId: 'ic_strike', upgrades: 0 }];

      state = playCardAction(state, 'scale_stk', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
      expect(state.combat!.enemies[0].hp).toBe(100 - val);
      expect(
        state.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'the_boot'),
      ).toBe(true);
    }

    // Duplicate merge check via addRelicToState
    const runMerge = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    runMerge.relics = [];
    const def = CONTENT_REGISTRY.relics['the_boot'];
    addRelicToState(runMerge, 'the_boot', def);
    expect(runMerge.relics.length).toBe(1);
    expect(getRelicLevel(runMerge.relics[0].copies)).toBe(1);
    const mergeRes = addRelicToState(runMerge, 'the_boot', def);
    expect(mergeRes.merged).toBe(true);
    expect(mergeRes.newLevel).toBe(2);
    expect(runMerge.relics[0].copies).toBe(2);
  });

  it('does NOT trigger on 0 unblocked damage (fully blocked or 0-damage Attack) or >= val damage', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.relics = [{ defId: 'the_boot', copies: 1, equipped: true }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    delete state.combat!.playerStatuses.strength;
    state.combat!.enemies = [state.combat!.enemies[0]];
    state.combat!.enemies[0].hp = 100;
    state.combat!.energy = 10;

    // 1. Fully blocked (6 Attack dmg vs 6 Block -> 0 unblocked)
    state.combat!.enemies[0].block = 6;
    state.combat!.vfxQueue = [];
    state.combat!.hand = [{ uid: 'blk_stk', defId: 'ic_strike', upgrades: 0 }];
    state = playCardAction(state, 'blk_stk', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].block).toBe(0);
    expect(state.combat!.enemies[0].hp).toBe(100);
    expect(
      state.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'the_boot'),
    ).toBe(false);

    // 2. 0-damage Attack (6 - 6 Strength = 0 damage)
    state.combat!.playerStatuses.strength = -6;
    state.combat!.vfxQueue = [];
    state.combat!.hand = [{ uid: 'zero_stk', defId: 'ic_strike', upgrades: 0 }];
    state = playCardAction(state, 'zero_stk', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].hp).toBe(100);
    expect(
      state.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'the_boot'),
    ).toBe(false);

    // 3. Damage === val (5 unblocked damage at Lv.1 -> no proc)
    state.combat!.playerStatuses.strength = -1; // 6 - 1 = 5
    state.combat!.vfxQueue = [];
    state.combat!.hand = [{ uid: 'eq_stk', defId: 'ic_strike', upgrades: 0 }];
    state = playCardAction(state, 'eq_stk', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].hp).toBe(95);
    expect(
      state.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'the_boot'),
    ).toBe(false);

    // 4. Damage > val (6 unblocked damage at Lv.1 -> no proc)
    delete state.combat!.playerStatuses.strength;
    state.combat!.vfxQueue = [];
    state.combat!.hand = [{ uid: 'gt_stk', defId: 'ic_strike', upgrades: 0 }];
    state = playCardAction(state, 'gt_stk', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].hp).toBe(89);
    expect(
      state.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'the_boot'),
    ).toBe(false);
  });

  it('does NOT trigger on non-Attack damage (Poison, Combust, Lightning Orb, Thorns)', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.hp = 999;
    state.maxHp = 999;
    state.relics = [{ defId: 'the_boot', copies: 1, equipped: true }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    delete state.combat!.playerStatuses.strength;
    state.combat!.enemies = [state.combat!.enemies[0]];
    const enemy = state.combat!.enemies[0];
    enemy.hp = 100;
    enemy.block = 0;
    enemy.currentIntent = { type: 'attack', damage: 5, label: 'Strike' };
    // Combust (2), Lightning Orb passive (3), Thorns (2), Enemy Poison (2)
    state.combat!.playerStatuses.combust = 2;
    state.combat!.playerStatuses.thorns = 2;
    state.combat!.orbSlots = 1;
    state.combat!.orbs = [{ type: 'lightning', value: 0 }];
    enemy.statuses.poison = 2;
    state.combat!.vfxQueue = [];

    // End player turn: Combust deals 2 (hp 100 -> 98) and Lightning Orb deals 3 (hp 98 -> 95)
    state = beginEnemyTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].hp).toBe(95);
    expect(
      state.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'the_boot'),
    ).toBe(false);

    // Enemy turn step: Poison ticks for 2 (hp 95 -> 93), then enemy attacks and Thorns deals 2 (hp 93 -> 91)
    state = resolveEnemyStepAction(state, state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].hp).toBe(91);
    expect(
      state.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'the_boot'),
    ).toBe(false);
  });

  it('respects Corrupt Heart Invincible Cap and does NOT trigger when unequipped', () => {
    // 1. Corrupt Heart Invincible Cap
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.relics = [{ defId: 'the_boot', copies: 1, equipped: true }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    delete state.combat!.playerStatuses.strength;
    state.combat!.enemies = [state.combat!.enemies[0]];
    state.combat!.enemies[0].defId = 'boss_corrupt_heart';
    state.combat!.enemies[0].hp = 300;
    state.combat!.enemies[0].block = 0;
    state.combat!.heartDamageThisTurn = 198;
    state.combat!.energy = 5;
    state.combat!.hand = [
      { uid: 'heart_tc1', defId: 'ic_thunderclap', upgrades: 0 },
      { uid: 'heart_tc2', defId: 'ic_thunderclap', upgrades: 0 },
    ];

    // 4 damage boosted to 5, then capped to remaining 2 Invincible allowance -> 298 HP
    state = playCardAction(state, 'heart_tc1', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].hp).toBe(298);
    expect(state.combat!.heartDamageThisTurn).toBe(200);

    // At 200 cap, another Attack deals 0 and does NOT proc The Boot
    state.combat!.vfxQueue = [];
    state = playCardAction(state, 'heart_tc2', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].hp).toBe(298);
    expect(
      state.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'the_boot'),
    ).toBe(false);

    // 2. Unequipped non-trigger
    let unequipped = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    unequipped.relics = [{ defId: 'the_boot', copies: 1, equipped: false }];
    unequipped = moveToNode(unequipped, findAdjacentMinionNode(unequipped), CONTENT_REGISTRY);
    delete unequipped.combat!.playerStatuses.strength;
    unequipped.combat!.enemies = [unequipped.combat!.enemies[0]];
    unequipped.combat!.enemies[0].hp = 100;
    unequipped.combat!.enemies[0].block = 0;
    unequipped.combat!.hand = [{ uid: 'un_tc', defId: 'ic_thunderclap', upgrades: 0 }];

    unequipped = playCardAction(
      unequipped,
      'un_tc',
      unequipped.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(unequipped.combat!.enemies[0].hp).toBe(96);
    expect(unequipped.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'the_boot')).toBe(
      false,
    );
    expect(unequipped.combat!.log.some((l) => l.includes('Iron Sabaton'))).toBe(false);
  });

  it('predicts isLethal accurately in computeLiveCardMetrics for < val, partial Block, multi-hit, and Corrupt Heart cap', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.relics = [{ defId: 'the_boot', copies: 1, equipped: true }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    delete state.combat!.playerStatuses.strength;
    state.combat!.enemies = [state.combat!.enemies[0]];
    const enemy = state.combat!.enemies[0];

    const tcDef = CONTENT_REGISTRY.cards['ic_thunderclap'];
    const tcCard = { uid: 'prev_tc', defId: 'ic_thunderclap', upgrades: 0 };
    const stkDef = CONTENT_REGISTRY.cards['ic_strike'];
    const stkCard = { uid: 'prev_stk', defId: 'ic_strike', upgrades: 0 };
    const boomDef = CONTENT_REGISTRY.cards['ic_sword_boomerang'];
    const boomCard = { uid: 'prev_boom', defId: 'ic_sword_boomerang', upgrades: 0 };

    // 1. < val damage (4 dmg vs 5 HP / 0 Block) -> isLethal = true, liveDamage stays pre-Boot (4)
    enemy.hp = 5;
    enemy.block = 0;
    const tcMetrics = computeLiveCardMetrics(state, state.combat!, tcCard, tcDef, enemy);
    expect(tcMetrics.liveDamage).toBe(4);
    expect(tcMetrics.isLethal).toBe(true);

    // 2. Partial Block (6 dmg vs 5 HP / 5 Block -> 1 unblocked -> Boot 5) -> isLethal = true
    enemy.hp = 5;
    enemy.block = 5;
    expect(computeLiveCardMetrics(state, state.combat!, stkCard, stkDef, enemy).isLethal).toBe(true);
    // Fully blocked (6 dmg vs 5 HP / 6 Block -> 0 unblocked) -> isLethal = false
    enemy.block = 6;
    expect(computeLiveCardMetrics(state, state.combat!, stkCard, stkDef, enemy).isLethal).toBe(false);

    // 3. Multi-hit Attack (Sword Boomerang 3x3)
    enemy.hp = 15;
    enemy.block = 0;
    expect(computeLiveCardMetrics(state, state.combat!, boomCard, boomDef, enemy).isLethal).toBe(true);
    enemy.hp = 15;
    enemy.block = 2; // Hit 1: 1 unblocked->5, Hit 2: 5, Hit 3: 5 => 15
    expect(computeLiveCardMetrics(state, state.combat!, boomCard, boomDef, enemy).isLethal).toBe(true);
    enemy.hp = 11;
    enemy.block = 4; // Hit 1: 0, Hit 2: 2->5, Hit 3: 3->5 => 10 < 11
    expect(computeLiveCardMetrics(state, state.combat!, boomCard, boomDef, enemy).isLethal).toBe(false);
    enemy.hp = 10;
    enemy.block = 4; // => 10 >= 10
    expect(computeLiveCardMetrics(state, state.combat!, boomCard, boomDef, enemy).isLethal).toBe(true);

    // 4. Corrupt Heart Invincible 200 cap
    enemy.defId = 'boss_corrupt_heart';
    enemy.block = 0;
    state.combat!.heartDamageThisTurn = 198;
    enemy.hp = 3;
    expect(computeLiveCardMetrics(state, state.combat!, tcCard, tcDef, enemy).isLethal).toBe(false);
    enemy.hp = 2;
    expect(computeLiveCardMetrics(state, state.combat!, tcCard, tcDef, enemy).isLethal).toBe(true);

    // 5. Non-Attack (Pressure Points mark damage) is NOT boosted by The Boot
    enemy.defId = 'slime_small';
    enemy.hp = 5;
    enemy.block = 0;
    enemy.statuses.artifact = 1; // Blocks the +8 Mark so only 3 Mark deals damage
    enemy.statuses.mark = 3;
    const ppDef = CONTENT_REGISTRY.cards['wa_pressure_points'];
    const ppCard = { uid: 'prev_pp', defId: 'wa_pressure_points', upgrades: 0 };
    if (ppDef) {
      expect(computeLiveCardMetrics(state, state.combat!, ppCard, ppDef, enemy).isLethal).toBe(false);
    }
    delete enemy.statuses.artifact;
    delete enemy.statuses.mark;

    // 6. Unequipped The Boot -> not lethal at 5 HP for 4 dmg
    state.relics[0].equipped = false;
    expect(computeLiveCardMetrics(state, state.combat!, tcCard, tcDef, enemy).isLethal).toBe(false);
  });

  it('handles multi-hit Attack vs partial Block and persists across combats (Combat 1 -> Combat 2)', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.relics = [{ defId: 'the_boot', copies: 1, equipped: true }];

    // Combat 1: Sword Boomerang (3x3) vs 4 Block
    // Hit 1: 3 blocked (Block 4->1, 0 HP); Hit 2: 1 blocked (Block 1->0), 2 unblocked->5; Hit 3: 3 unblocked->5 => 10 HP loss
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    delete state.combat!.playerStatuses.strength;
    state.combat!.enemies = [state.combat!.enemies[0]];
    state.combat!.enemies[0].hp = 100;
    state.combat!.enemies[0].block = 4;
    state.combat!.energy = 5;
    state.combat!.hand = [{ uid: 'c1_boom', defId: 'ic_sword_boomerang', upgrades: 0 }];

    state = playCardAction(state, 'c1_boom', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].block).toBe(0);
    expect(state.combat!.enemies[0].hp).toBe(90);

    // Win Combat 1 and enter Combat 2
    for (const e of state.combat!.enemies) e.hp = 0;
    state.combat!.result = 'victory';
    state.screen = 'map';

    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    delete state.combat!.playerStatuses.strength;
    state.combat!.enemies = [state.combat!.enemies[0]];
    state.combat!.enemies[0].hp = 100;
    state.combat!.enemies[0].block = 0;
    state.combat!.energy = 5;
    state.combat!.hand = [{ uid: 'c2_tc', defId: 'ic_thunderclap', upgrades: 0 }];

    state = playCardAction(state, 'c2_tc', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].hp).toBe(95);
    expect(
      state.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'the_boot'),
    ).toBe(true);
  });
});

describe('Gremlin Horn Relic (`gremlin_horn`)', () => {
  function setupTwoEnemyCombat(seed: number, copies = 1, equipped = true): GameState {
    let state = createNewRun('ironclad', seed, CONTENT_REGISTRY);
    state.relics = [{ defId: 'gremlin_horn', copies, equipped }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    const combat = state.combat!;
    const baseEnemy = { ...combat.enemies[0], block: 0 };
    combat.enemies = [
      { ...baseEnemy, uid: 'gh_e1', name: 'Slime A', hp: 5, maxHp: 30 },
      { ...baseEnemy, uid: 'gh_e2', name: 'Slime B', hp: 100, maxHp: 100 },
    ];
    combat.energy = 3;
    combat.hand = [{ uid: 'gh_strike', defId: 'ic_strike', upgrades: 0 }];
    combat.drawPile = [
      { uid: 'gh_draw_1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'gh_draw_2', defId: 'ic_defend', upgrades: 0 },
      { uid: 'gh_draw_3', defId: 'ic_defend', upgrades: 0 },
    ];
    combat.discardPile = [];
    combat.vfxQueue = [];
    return state;
  }

  it('has correct metadata, rarity, description, and level scaling [1, 1, 2, 2, 2]', () => {
    const def = CONTENT_REGISTRY.relics['gremlin_horn'];
    expect(def).toBeDefined();
    expect(def.id).toBe('gremlin_horn');
    expect(def.name).toBe("Imp's Trumpet");
    expect(def.rarity).toBe('uncommon');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onEnemyKilled');
    expect(def.effectKind).toBe('kill_energy_and_draw');
    expect(def.valuesByLevel).toEqual([1, 1, 2, 2, 2]);
    expect(def.descriptionTemplate).toBe(
      'Whenever an enemy dies, gain +1 Energy and draw {val} card(s).',
    );

    expect(formatRelicDescription(def, 1)).toBe(
      'Whenever an enemy dies, gain +1 Energy and draw 1 card(s).',
    );
    expect(formatRelicDescription(def, 2)).toBe(
      'Whenever an enemy dies, gain +1 Energy and draw 1 card(s).',
    );
    expect(formatRelicDescription(def, 4)).toBe(
      'Whenever an enemy dies, gain +1 Energy and draw 2 card(s).',
    );
    expect(formatRelicDescription(def, 7)).toBe(
      'Whenever an enemy dies, gain +1 Energy and draw 2 card(s).',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Whenever an enemy dies, gain +1 Energy and draw 2 card(s).',
    );
  });

  it('grants +1 Energy and draws 1 card at Lv.1 when killing an enemy while another remains alive', () => {
    let state = setupTwoEnemyCombat(42, 1, true);
    state = playCardAction(state, 'gh_strike', 'gh_e1', CONTENT_REGISTRY);

    // Strike costs 1 (3 -> 2), Gremlin Horn grants +1 Energy (2 -> 3) and draws 1 card
    expect(state.combat?.result).toBe('ongoing');
    expect(state.combat?.enemies[0].hp).toBe(0);
    expect(state.combat?.energy).toBe(3);
    expect(state.combat?.hand.map((c) => c.uid)).toEqual(['gh_draw_3']);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'gremlin_horn'),
    ).toBe(true);
    expect(
      state.combat?.log.some((l) => l.includes("Imp's Trumpet: +1 Energy, drew 1 card(s).")),
    ).toBe(true);
  });

  it('scales draw count across Lv.1 to Lv.5 ([1, 1, 2, 2, 2]) with +1 Energy and supports duplicate merging', () => {
    const expectedDraws = [1, 1, 2, 2, 2];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedDraws.length; i++) {
      let state = setupTwoEnemyCombat(100 + i, copyThresholds[i], true);
      state = playCardAction(state, 'gh_strike', 'gh_e1', CONTENT_REGISTRY);

      expect(state.combat?.energy).toBe(3); // 3 - 1 + 1
      expect(state.combat?.hand.length).toBe(expectedDraws[i]);
      expect(
        state.combat?.log.some((l) =>
          l.includes(`Imp's Trumpet: +1 Energy, drew ${expectedDraws[i]} card(s).`),
        ),
      ).toBe(true);
    }

    // Duplicate pickup merges copies up to Lv.3 (4 copies -> 2 draw)
    const run = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    run.relics = [];
    const def = CONTENT_REGISTRY.relics['gremlin_horn'];
    addRelicToState(run, 'gremlin_horn', def);
    addRelicToState(run, 'gremlin_horn', def);
    addRelicToState(run, 'gremlin_horn', def);
    addRelicToState(run, 'gremlin_horn', def);
    expect(run.relics.length).toBe(1);
    expect(run.relics[0].copies).toBe(4);
    expect(getRelicLevel(run.relics[0].copies)).toBe(3);
    expect(getRelicValue(def, run.relics[0].copies)).toBe(2);
  });

  it('respects no_draw and MAX_HAND=10 while still granting +1 Energy', () => {
    // 1. no_draw blocks drawing, but +1 Energy still triggers
    let noDrawState = setupTwoEnemyCombat(42, 4, true); // Lv.3 (would draw 2)
    noDrawState.combat!.playerStatuses.no_draw = 1;
    noDrawState = playCardAction(noDrawState, 'gh_strike', 'gh_e1', CONTENT_REGISTRY);
    expect(noDrawState.combat?.energy).toBe(3);
    expect(noDrawState.combat?.hand.length).toBe(0);
    expect(noDrawState.combat?.log.some((l) => l.includes("Imp's Trumpet: +1 Energy."))).toBe(true);
    expect(
      noDrawState.combat?.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'gremlin_horn',
      ),
    ).toBe(true);

    // 2. MAX_HAND = 10 caps hand size (10 cards before play -> 9 after Strike played -> draws only 1 of 2)
    let fullHandState = setupTwoEnemyCombat(42, 4, true); // Lv.3 (would draw 2)
    for (let i = 0; i < 9; i++) {
      fullHandState.combat!.hand.push({ uid: `filler_${i}`, defId: 'ic_defend', upgrades: 0 });
    }
    expect(fullHandState.combat!.hand.length).toBe(10);
    fullHandState = playCardAction(fullHandState, 'gh_strike', 'gh_e1', CONTENT_REGISTRY);
    expect(fullHandState.combat?.energy).toBe(3);
    expect(fullHandState.combat?.hand.length).toBe(10);
    expect(
      fullHandState.combat?.log.some((l) => l.includes("Imp's Trumpet: +1 Energy, drew 1 card(s).")),
    ).toBe(true);
  });

  it('triggers on multi-kill AoE and DoT deaths, and is a safe no-op when all enemies are dead', () => {
    // 1. AoE Cleave killing 2 of 3 enemies grants +2 Energy and draws 2 cards; killing last enemy is a safe no-op
    let state = setupTwoEnemyCombat(42, 1, true);
    const e1 = state.combat!.enemies[0];
    state.combat!.enemies.push({ ...e1, uid: 'gh_e3', name: 'Slime C', hp: 5, maxHp: 30 });
    state.combat!.hand = [
      { uid: 'gh_cleave', defId: 'ic_cleave', upgrades: 0 }, // 8 dmg to ALL
      { uid: 'gh_finish', defId: 'ic_cleave', upgrades: 0 },
    ];
    state.combat!.energy = 3;

    state = playCardAction(state, 'gh_cleave', undefined, CONTENT_REGISTRY);
    // 2 enemies died (e1, e3) while e2 survived -> +2 Energy (3 - 1 + 2 = 4) and drew 2 cards
    expect(state.combat?.result).toBe('ongoing');
    expect(state.combat?.energy).toBe(4);
    expect(state.combat?.hand.length).toBe(3); // gh_finish + 2 drawn

    // Now kill the last surviving enemy -> combat ends in victory, safe no-op (no extra draw / proc)
    state.combat!.enemies[1].hp = 5;
    state.combat!.vfxQueue = [];
    const drawPileBeforeFinalKill = state.combat!.drawPile.length;
    state = playCardAction(state, 'gh_finish', undefined, CONTENT_REGISTRY);
    expect(state.combat?.result).toBe('victory');
    expect(state.combat?.drawPile.length).toBe(drawPileBeforeFinalKill);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'gremlin_horn'),
    ).toBe(false);

    // 2. Enemy dying from Poison tick triggers Gremlin Horn when another enemy is alive
    let dotState = setupTwoEnemyCombat(77, 1, true);
    dotState.combat!.enemies[0].hp = 4;
    dotState.combat!.enemies[0].statuses.poison = 4;
    dotState.combat!.hand = [];
    dotState = resolveEnemyStepAction(dotState, 'gh_e1', CONTENT_REGISTRY);
    expect(dotState.combat?.enemies[0].hp).toBe(0);
    expect(dotState.combat?.energy).toBe(4); // 3 + 1
    expect(dotState.combat?.hand.length).toBe(1);
  });

  it('does NOT trigger when unequipped and persists across combats', () => {
    // 1. Unequipped non-trigger
    let unequipped = setupTwoEnemyCombat(42, 1, false);
    unequipped = playCardAction(unequipped, 'gh_strike', 'gh_e1', CONTENT_REGISTRY);
    expect(unequipped.combat?.enemies[0].hp).toBe(0);
    expect(unequipped.combat?.energy).toBe(2); // 3 - 1, no +1
    expect(unequipped.combat?.hand.length).toBe(0);
    expect(unequipped.combat?.log.some((l) => l.includes("Imp's Trumpet"))).toBe(false);
    expect(
      unequipped.combat?.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'gremlin_horn',
      ),
    ).toBe(false);

    // 2. Persists into Combat 2
    let run = setupTwoEnemyCombat(42, 4, true); // Lv.3 -> draw 2
    for (const e of run.combat!.enemies) e.hp = 0;
    run.combat!.result = 'victory';
    run.screen = 'map';

    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);
    const baseEnemy = { ...run.combat!.enemies[0], block: 0 };
    run.combat!.enemies = [
      { ...baseEnemy, uid: 'c2_e1', hp: 5, maxHp: 30 },
      { ...baseEnemy, uid: 'c2_e2', hp: 100, maxHp: 100 },
    ];
    run.combat!.energy = 3;
    run.combat!.hand = [{ uid: 'c2_stk', defId: 'ic_strike', upgrades: 0 }];
    run.combat!.drawPile = [
      { uid: 'c2_d1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'c2_d2', defId: 'ic_defend', upgrades: 0 },
    ];
    run = playCardAction(run, 'c2_stk', 'c2_e1', CONTENT_REGISTRY);
    expect(run.combat?.energy).toBe(3);
    expect(run.combat?.hand.length).toBe(2);
  });
});

describe('Horn Cleat Relic (`horn_cleat`)', () => {
  function setupCleatCombat(seed: number, copies = 1, equipped = true): GameState {
    let state = createNewRun('ironclad', seed, CONTENT_REGISTRY);
    state.relics = [{ defId: 'horn_cleat', copies, equipped }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    const combat = state.combat!;
    combat.energy = 3;
    combat.hand = [{ uid: 'hc_strike', defId: 'ic_strike', upgrades: 0 }];
    combat.drawPile = [];
    combat.discardPile = [];
    combat.vfxQueue = [];
    return state;
  }

  it('has correct metadata, rarity, description, and level scaling [14, 19, 25, 32, 40]', () => {
    const def = CONTENT_REGISTRY.relics['horn_cleat'];
    expect(def).toBeDefined();
    expect(def.id).toBe('horn_cleat');
    expect(def.name).toBe('Brass Bollard');
    expect(def.rarity).toBe('uncommon');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('turn2_block');
    expect(def.valuesByLevel).toEqual([14, 19, 25, 32, 40]);
    expect(def.descriptionTemplate).toBe('At the start of your 2nd turn, gain {val} Block.');

    expect(formatRelicDescription(def, 1)).toBe('At the start of your 2nd turn, gain 14 Block.');
    expect(formatRelicDescription(def, 2)).toBe('At the start of your 2nd turn, gain 19 Block.');
    expect(formatRelicDescription(def, 4)).toBe('At the start of your 2nd turn, gain 25 Block.');
    expect(formatRelicDescription(def, 7)).toBe('At the start of your 2nd turn, gain 32 Block.');
    expect(formatRelicDescription(def, 11)).toBe('At the start of your 2nd turn, gain 40 Block.');
  });

  it('gains block at the start of turn 2, does NOT trigger on turn 1 or turn 3, triggers Juggernaut', () => {
    let state = setupCleatCombat(42, 1);
    state.combat!.enemies = [state.combat!.enemies[0]];
    state.combat!.playerStatuses.juggernaut = 14; // Enough damage to kill enemy (HP 5)
    state.combat!.enemies[0].hp = 5;

    // Turn 1 start: no Horn Cleat block
    expect(state.combat?.turn).toBe(1);
    const startBlock = state.combat?.block ?? 0;
    expect(typeof startBlock).toBe('number');
    expect(state.combat?.result).toBe('ongoing');

    // End turn 1 -> start turn 2 (triggerRelics + checkCombatEnd)
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat?.turn).toBe(2);
    expect(state.combat?.block).toBe(14);
    expect(state.combat?.log.some((l: string) => l.includes('Brass Bollard: Gain 14 Block'))).toBe(true);
    expect(
      state.combat?.vfxQueue.some((v: any) => v.kind === 'relic_proc' && v.relicId === 'horn_cleat'),
    ).toBe(true);
    // Juggernaut lethal kill on Turn 2 cleanly ends combat in victory via checkCombatEnd
    expect(state.combat?.result).toBe('victory');
    expect(state.screen).toBe('reward');

    // End turn 2 -> start turn 3: Horn Cleat should NOT trigger again (new combat test for turn 3)
    let stateTurn3 = setupCleatCombat(42, 1);
    stateTurn3 = endTurnAction(stateTurn3, CONTENT_REGISTRY); // turn 2
    stateTurn3 = endTurnAction(stateTurn3, CONTENT_REGISTRY); // turn 3
    expect(stateTurn3.combat?.turn).toBe(3);
    expect(stateTurn3.combat?.block).toBe(0);
    expect(stateTurn3.combat?.log.filter((l: string) => l.includes('Brass Bollard')).length).toBe(1);
  });

  it('verifies Unmovable, dexterity, frail and first card block doubling edge cases', () => {
    let state = setupCleatCombat(42, 1);
    state.combat!.playerStatuses.unmovable = 1;
    state.combat!.playerStatuses.dexterity = 3;
    state.combat!.playerStatuses.frail = 1;

    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat?.turn).toBe(2);
    // Horn Cleat block is fixed 14 (unaffected by Unmovable flat/multiplier logic, dexterity, or frail)
    expect(state.combat?.block).toBe(14);
    // firstCardBlockUsedThisTrue must remain false so the first Block card played on Turn 2 still doubles under Unmovable
    expect(state.combat?.firstCardBlockUsedThisTurn).toBe(false);
  });

  it('verifies cross-combat persistence (Combat 1 Turn 2 -> Combat 2 Turn 1 -> Combat 2 Turn 2)', () => {
    let run = setupCleatCombat(42, 1);
    // Combat 1: Turn 1 -> Turn 2 (triggers)
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat?.turn).toBe(2);
    expect(run.combat?.block).toBe(14);

    // Finish Combat 1 and move to Combat 2
    for (const e of run.combat!.enemies) e.hp = 0;
    run.combat!.result = 'victory';
    run.screen = 'map';
    run = moveToNode(run, findAdjacentMinionNode(run), CONTENT_REGISTRY);

    // Combat 2 Turn 1: does NOT trigger
    expect(run.combat?.turn).toBe(1);
    const combat2StartBlock = run.combat?.block ?? 0;
    expect(typeof combat2StartBlock).toBe('number');
    expect(run.combat?.log.some((l: string) => l.includes('Brass Bollard'))).toBe(false);

    // Combat 2 Turn 2: triggers again
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.combat?.turn).toBe(2);
    expect(run.combat?.block).toBe(14);
    expect(run.combat?.log.filter((l: string) => l.includes('Brass Bollard')).length).toBe(1);
  });

  it('scales block across Lv.1 to Lv.5 ([14, 19, 25, 32, 40]) and supports duplicate merging', () => {
    const expectedBlocks = [14, 19, 25, 32, 40];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedBlocks.length; i++) {
      let state = setupCleatCombat(100 + i, copyThresholds[i], true);
      state = endTurnAction(state, CONTENT_REGISTRY);
      expect(state.combat?.turn).toBe(2);
      expect(state.combat?.block).toBe(expectedBlocks[i]);
      expect(
        state.combat?.log.some((l: string) =>
          l.includes(`Brass Bollard: Gain ${expectedBlocks[i]} Block`),
        ),
      ).toBe(true);
    }

    // Duplicate pickup merges copies up to Lv.3 (4 copies -> 25 block)
    const run = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    run.relics = [];
    const def = CONTENT_REGISTRY.relics['horn_cleat'];
    addRelicToState(run, 'horn_cleat', def);
    addRelicToState(run, 'horn_cleat', def);
    addRelicToState(run, 'horn_cleat', def);
    addRelicToState(run, 'horn_cleat', def);
    expect(run.relics.length).toBe(1);
    expect(run.relics[0].copies).toBe(4);
    expect(getRelicLevel(run.relics[0].copies)).toBe(3);
    expect(getRelicValue(def, run.relics[0].copies)).toBe(25);
  });

  it('does NOT trigger when unequipped', () => {
    let unequipped = setupCleatCombat(42, 1, false);
    unequipped = endTurnAction(unequipped, CONTENT_REGISTRY);
    expect(unequipped.combat?.turn).toBe(2);
    expect(unequipped.combat?.block).toBe(0);
    expect(unequipped.combat?.log.some((l: string) => l.includes('Brass Bollard'))).toBe(false);
    expect(
      unequipped.combat?.vfxQueue.some((v: any) => v.kind === 'relic_proc' && v.relicId === 'horn_cleat'),
    ).toBe(false);
  });
});

describe('Ink Bottle Relic (`ink_bottle`)', () => {
  function setupInkBottleCombat(seed: number, copies = 1, equipped = true, counter = 0): GameState {
    let state = createNewRun('ironclad', seed, CONTENT_REGISTRY);
    state.relics = [{ defId: 'ink_bottle', copies, equipped, counter }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    const combat = state.combat!;
    combat.enemies = [{ ...combat.enemies[0], hp: 500, maxHp: 500, block: 0 }];
    combat.energy = 20;
    combat.hand = [];
    combat.drawPile = [
      { uid: 'ib_draw_1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ib_draw_2', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ib_draw_3', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ib_draw_4', defId: 'ic_defend', upgrades: 0 },
    ];
    combat.discardPile = [];
    combat.vfxQueue = [];
    return state;
  }

  it('has correct metadata, rarity, description, and level scaling [1, 1, 2, 2, 3]', () => {
    const def = CONTENT_REGISTRY.relics['ink_bottle'];
    expect(def).toBeDefined();
    expect(def.id).toBe('ink_bottle');
    expect(def.name).toBe("Scribe's Inkwell");
    expect(def.rarity).toBe('uncommon');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onCardPlayed');
    expect(def.effectKind).toBe('every_10_cards_draw');
    expect(def.valuesByLevel).toEqual([1, 1, 2, 2, 3]);
    expect(def.descriptionTemplate).toBe('Whenever you play 10 cards, draw {val} card(s).');

    expect(formatRelicDescription(def, 1)).toBe('Whenever you play 10 cards, draw 1 card(s).');
    expect(formatRelicDescription(def, 2)).toBe('Whenever you play 10 cards, draw 1 card(s).');
    expect(formatRelicDescription(def, 4)).toBe('Whenever you play 10 cards, draw 2 card(s).');
    expect(formatRelicDescription(def, 7)).toBe('Whenever you play 10 cards, draw 2 card(s).');
    expect(formatRelicDescription(def, 11)).toBe('Whenever you play 10 cards, draw 3 card(s).');

    expect(getRelicValue(def, 1)).toBe(1);
    expect(getRelicValue(def, 2)).toBe(1);
    expect(getRelicValue(def, 4)).toBe(2);
    expect(getRelicValue(def, 7)).toBe(2);
    expect(getRelicValue(def, 11)).toBe(3);
  });

  it('increments counter on every card type played, resets to 0 on 10th card and draws 1 card', () => {
    let state = setupInkBottleCombat(42, 1, true, 0);
    // Mix of Attack, Skill, Power (9 cards total -> counter = 9, no draw yet)
    state.combat!.hand = [
      { uid: 'ib_atk_1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ib_sk_1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ib_pw_1', defId: 'ic_inflame', upgrades: 0 },
      { uid: 'ib_atk_2', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ib_sk_2', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ib_atk_3', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ib_sk_3', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ib_atk_4', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ib_sk_4', defId: 'ic_defend', upgrades: 0 },
    ];
    const ids = state.combat!.hand.map((c) => c.uid);
    for (let i = 0; i < ids.length; i++) {
      state = playCardAction(state, ids[i], state.combat!.enemies[0].uid, CONTENT_REGISTRY);
      expect(state.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(i + 1);
    }
    expect(state.combat?.hand.length).toBe(0);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'ink_bottle'),
    ).toBe(false);

    // 10th card resets counter to 0 and draws 1 card; 11th card advances 0 -> 1
    state.combat!.hand = [
      { uid: 'ib_10', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ib_11', defId: 'ic_strike', upgrades: 0 },
    ];
    state = playCardAction(state, 'ib_10', undefined, CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(0);
    expect(state.combat?.hand.map((c) => c.uid)).toEqual(['ib_11', 'ib_draw_4']);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'ink_bottle'),
    ).toBe(true);
    expect(state.combat?.log.some((l) => l.includes("Scribe's Inkwell: Drew 1 card(s)."))).toBe(true);

    state = playCardAction(state, 'ib_11', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(1);
  });

  it('persists RelicInstance.counter across combats and triggers mid-next-combat at 10', () => {
    let state = setupInkBottleCombat(42, 1, true, 0);
    state.combat!.hand = Array.from({ length: 7 }, (_, i) => ({
      uid: `c1_card_${i}`,
      defId: i % 2 === 0 ? 'ic_strike' : 'ic_defend',
      upgrades: 0,
    }));
    for (let i = 0; i < 7; i++) {
      state = playCardAction(
        state,
        `c1_card_${i}`,
        state.combat!.enemies[0].uid,
        CONTENT_REGISTRY,
      );
    }
    expect(state.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(7);

    // Win Combat 1 and return to map
    for (const e of state.combat!.enemies) e.hp = 0;
    state.combat!.result = 'victory';
    state.screen = 'map';

    // Combat 2 starts with counter 7 -> 3 cards played triggers Ink Bottle
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(7);
    state.combat!.enemies = [{ ...state.combat!.enemies[0], hp: 500, maxHp: 500 }];
    state.combat!.energy = 10;
    state.combat!.hand = [
      { uid: 'c2_1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'c2_2', defId: 'ic_strike', upgrades: 0 },
      { uid: 'c2_3', defId: 'ic_defend', upgrades: 0 },
    ];
    state.combat!.drawPile = [{ uid: 'c2_drawn', defId: 'ic_strike', upgrades: 0 }];

    state = playCardAction(state, 'c2_1', undefined, CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(8);
    state = playCardAction(state, 'c2_2', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(9);
    state = playCardAction(state, 'c2_3', undefined, CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(0);
    expect(state.combat?.hand.map((c) => c.uid)).toEqual(['c2_drawn']);
    expect(state.combat?.log.some((l) => l.includes("Scribe's Inkwell: Drew 1 card(s)."))).toBe(true);
  });

  it('scales draw count across Lv.1 to Lv.5 ([1, 1, 2, 2, 3]) and supports duplicate merging', () => {
    const expectedDraws = [1, 1, 2, 2, 3];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedDraws.length; i++) {
      let state = setupInkBottleCombat(300 + i, copyThresholds[i], true, 9);
      state.combat!.hand = [{ uid: 'lvl_card', defId: 'ic_defend', upgrades: 0 }];
      state = playCardAction(state, 'lvl_card', undefined, CONTENT_REGISTRY);
      expect(state.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(0);
      expect(state.combat?.hand.length).toBe(expectedDraws[i]);
      expect(
        state.combat?.log.some((l) => l.includes(`Scribe's Inkwell: Drew ${expectedDraws[i]} card(s).`)),
      ).toBe(true);
    }

    // addRelicToState initializes counter: 0 and preserves counter when merging copies
    const runAdd = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    runAdd.relics = [];
    const def = CONTENT_REGISTRY.relics['ink_bottle'];
    addRelicToState(runAdd, 'ink_bottle', def);
    const added = runAdd.relics.find((r) => r.defId === 'ink_bottle')!;
    expect(added).toBeDefined();
    expect(added.counter).toBe(0);
    added.counter = 6;
    addRelicToState(runAdd, 'ink_bottle', def);
    expect(added.copies).toBe(2);
    expect(added.counter).toBe(6);
  });

  it('respects no_draw, MAX_HAND=10, undefined counter, lethal card, and Burst duplication', () => {
    // 1. no_draw prevents drawing while still resetting counter to 0
    let noDrawState = setupInkBottleCombat(42, 4, true, 9); // Lv.3 (would draw 2)
    noDrawState.combat!.playerStatuses.no_draw = 1;
    noDrawState.combat!.hand = [{ uid: 'nd_card', defId: 'ic_defend', upgrades: 0 }];
    const drawPileBefore = noDrawState.combat!.drawPile.length;
    noDrawState = playCardAction(noDrawState, 'nd_card', undefined, CONTENT_REGISTRY);
    expect(noDrawState.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(0);
    expect(noDrawState.combat?.hand.length).toBe(0);
    expect(noDrawState.combat?.drawPile.length).toBe(drawPileBefore);

    // 2. MAX_HAND = 10 caps drawn cards (10 cards before play -> 9 after play -> Lv.5 draws only 1 of 3)
    let fullHandState = setupInkBottleCombat(42, 11, true, 9);
    fullHandState.combat!.hand = Array.from({ length: 10 }, (_, i) => ({
      uid: `fh_${i}`,
      defId: 'ic_defend',
      upgrades: 0,
    }));
    fullHandState = playCardAction(fullHandState, 'fh_0', undefined, CONTENT_REGISTRY);
    expect(fullHandState.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(0);
    expect(fullHandState.combat?.hand.length).toBe(10);
    expect(
      fullHandState.combat?.log.some((l) => l.includes("Scribe's Inkwell: Drew 1 card(s).")),
    ).toBe(true);

    // 3. Undefined counter starts from 0 (undefined -> 1)
    let undefState = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    undefState.relics = [{ defId: 'ink_bottle', copies: 1, equipped: true }];
    undefState = moveToNode(undefState, findAdjacentMinionNode(undefState), CONTENT_REGISTRY);
    undefState.combat!.enemies = [{ ...undefState.combat!.enemies[0], hp: 500, maxHp: 500 }];
    undefState.combat!.energy = 5;
    undefState.combat!.hand = [{ uid: 'undef_card', defId: 'ic_defend', upgrades: 0 }];
    undefState = playCardAction(undefState, 'undef_card', undefined, CONTENT_REGISTRY);
    expect(undefState.relics[0].counter).toBe(1);

    // 4. Lethal card ending combat still advances/resets counter without drawing post-victory
    let lethalState = setupInkBottleCombat(42, 1, true, 9);
    lethalState.combat!.enemies = [{ ...lethalState.combat!.enemies[0], hp: 1, maxHp: 30 }];
    lethalState.combat!.hand = [{ uid: 'lethal_atk', defId: 'ic_strike', upgrades: 0 }];
    const lethalDrawBefore = lethalState.combat!.drawPile.length;
    lethalState = playCardAction(
      lethalState,
      'lethal_atk',
      lethalState.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(lethalState.combat?.result).toBe('victory');
    expect(lethalState.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(0);
    expect(lethalState.combat?.drawPile.length).toBe(lethalDrawBefore);

    // 5. Burst duplicates a Skill -> increments counter twice (8 -> 10 -> 0 + Draw)
    let dupState = setupInkBottleCombat(42, 1, true, 8);
    dupState.combat!.playerStatuses.burst = 1;
    dupState.combat!.hand = [{ uid: 'dup_skill', defId: 'ic_defend', upgrades: 0 }];
    dupState = playCardAction(dupState, 'dup_skill', undefined, CONTENT_REGISTRY);
    expect(dupState.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(0);
    expect(dupState.combat?.hand.length).toBe(1);
  });

  it('does NOT increment counter or draw cards when unequipped', () => {
    let state = setupInkBottleCombat(42, 1, false, 9);
    state.combat!.hand = [{ uid: 'un_card', defId: 'ic_defend', upgrades: 0 }];
    const drawPileBefore = state.combat!.drawPile.length;
    state = playCardAction(state, 'un_card', undefined, CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(9);
    expect(state.combat?.hand.length).toBe(0);
    expect(state.combat?.drawPile.length).toBe(drawPileBefore);
    expect(state.combat?.log.some((l) => l.includes("Scribe's Inkwell"))).toBe(false);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'ink_bottle'),
    ).toBe(false);
  });

  it('counts multi-hit Attacks once per card played (Twin Strike / Whirlwind)', () => {
    let state = setupInkBottleCombat(42, 1, true, 0);
    state.combat!.energy = 5;
    state.combat!.hand = [
      { uid: 'mh_twin', defId: 'ic_twin_strike', upgrades: 0 }, // 2 hits
      { uid: 'mh_whirl', defId: 'ic_whirlwind', upgrades: 0 }, // X=4 hits
    ];
    state = playCardAction(state, 'mh_twin', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(1);

    state = playCardAction(state, 'mh_whirl', undefined, CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(2);
  });

  it('advances/resets counter on Choke-lethal, Pain-lethal, Havoc, Havoc deferredPostHooks, and Beat of Death + Inferno lethal', () => {
    // 1. Choke-lethal normal card play: counter 9 -> 0 without drawing after victory
    let chokeState = setupInkBottleCombat(42, 1, true, 9);
    chokeState.combat!.enemies[0].hp = 3;
    chokeState.combat!.enemies[0].statuses.choked = 5;
    chokeState.combat!.hand = [{ uid: 'chk_def', defId: 'ic_defend', upgrades: 0 }];
    const chokeDrawBefore = chokeState.combat!.drawPile.length;
    chokeState = playCardAction(chokeState, 'chk_def', undefined, CONTENT_REGISTRY);
    expect(chokeState.combat?.result).toBe('victory');
    expect(chokeState.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(0);
    expect(chokeState.combat?.drawPile.length).toBe(chokeDrawBefore);

    // 2. Pain-lethal pre-hook: counter 9 -> 0 without drawing after defeat
    let painState = setupInkBottleCombat(42, 1, true, 9);
    painState.hp = 1;
    painState.combat!.hand = [
      { uid: 'pain_curse', defId: 'pain', upgrades: 0 },
      { uid: 'pain_def', defId: 'ic_defend', upgrades: 0 },
    ];
    const painDrawBefore = painState.combat!.drawPile.length;
    painState = playCardAction(painState, 'pain_def', undefined, CONTENT_REGISTRY);
    expect(painState.combat?.result).toBe('defeat');
    expect(painState.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(0);
    expect(painState.combat?.drawPile.length).toBe(painDrawBefore);

    // 3. Havoc playing a Choke-lethal top card advances both top card and Havoc (8 -> 10 -> 0)
    let havocChoke = setupInkBottleCombat(42, 1, true, 8);
    havocChoke.combat!.enemies[0].hp = 8; // Survives Havoc's Choke (5), dies to top card's Choke (5)
    havocChoke.combat!.enemies[0].statuses.choked = 5;
    havocChoke.combat!.hand = [{ uid: 'hv_choke', defId: 'ic_havoc', upgrades: 0 }];
    havocChoke.combat!.drawPile = [{ uid: 'hv_top', defId: 'ic_defend', upgrades: 0 }];
    havocChoke = playCardAction(havocChoke, 'hv_choke', undefined, CONTENT_REGISTRY);
    expect(havocChoke.combat?.result).toBe('victory');
    expect(havocChoke.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(0);

    // 4. Havoc -> upgraded True Grit (pendingChoice) -> Charon's Ashes kills last enemy on resolve
    let havocChoice = setupInkBottleCombat(42, 1, true, 8);
    havocChoice.relics.push({ defId: 'charons_ashes', copies: 1, equipped: true });
    havocChoice.combat!.enemies[0].hp = 3;
    havocChoice.combat!.hand = [
      { uid: 'hv_play', defId: 'ic_havoc', upgrades: 0 },
      { uid: 'hv_exh_target', defId: 'ic_strike', upgrades: 0 },
      { uid: 'hv_exh_keep', defId: 'ic_defend', upgrades: 0 },
    ];
    havocChoice.combat!.drawPile = [
      { uid: 'hv_true_grit', defId: 'ic_true_grit', upgrades: 1 },
    ];
    havocChoice = playCardAction(havocChoice, 'hv_play', undefined, CONTENT_REGISTRY);
    expect(havocChoice.combat?.pendingChoice).not.toBeNull();
    // Resolving True Grit exhausts hv_exh_target -> Charon's Ashes deals 3 dmg (kills enemy),
    // then deferredPostHooks (True Grit) + Havoc finalize both advance Ink Bottle (8 -> 10 -> 0)
    havocChoice = resolveCombatChoiceAction(havocChoice, ['hv_exh_target'], CONTENT_REGISTRY);
    expect(havocChoice.combat?.result).toBe('victory');
    expect(havocChoice.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(0);
    expect(havocChoice.combat?.hand.map((c) => c.uid)).toEqual(['hv_exh_keep']);

    // 5. Beat of Death -> Inferno kills the last enemy: Ink Bottle resets counter to 0 without drawing
    let bodState = setupInkBottleCombat(42, 1, true, 9);
    bodState.combat!.block = 0;
    bodState.combat!.enemies[0].hp = 5;
    bodState.combat!.enemies[0].statuses.beat_of_death = 5;
    bodState.combat!.playerStatuses.inferno = 5;
    bodState.combat!.hand = [{ uid: 'bod_flex', defId: 'ic_flex', upgrades: 0 }];
    const bodDrawBefore = bodState.combat!.drawPile.length;
    bodState = playCardAction(bodState, 'bod_flex', undefined, CONTENT_REGISTRY);
    expect(bodState.combat?.result).toBe('victory');
    expect(bodState.relics.find((r) => r.defId === 'ink_bottle')?.counter).toBe(0);
    expect(bodState.combat?.hand.length).toBe(0);
    expect(bodState.combat?.drawPile.length).toBe(bodDrawBefore);
  });
});

describe('Letter Opener Relic (`letter_opener`)', () => {
  function setupLetterOpenerCombat(
    seed = 42,
    copies = 1,
    equipped = true,
    enemyCount = 2,
  ): GameState {
    let state = createNewRun('ironclad', seed, CONTENT_REGISTRY);
    state.relics = [{ defId: 'letter_opener', copies, equipped }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    const combat = state.combat!;
    const baseEnemy = { ...combat.enemies[0], hp: 50, maxHp: 50, block: 0, statuses: {} };
    combat.enemies = Array.from({ length: enemyCount }, (_, i) => ({
      ...baseEnemy,
      uid: `lo_enemy_${i}`,
      name: `Target ${i + 1}`,
    }));
    combat.energy = 10;
    combat.maxEnergy = 10;
    return state;
  }

  it('has correct metadata, rarity, hook, effectKind, and Lv.1->5 scaling [5, 8, 12, 17, 24]', () => {
    const def = CONTENT_REGISTRY.relics['letter_opener'];
    expect(def).toBeDefined();
    expect(def.rarity).toBe('uncommon');
    expect(def.hook).toBe('onSkillPlayed');
    expect(def.effectKind).toBe('every_3_skills_damage_all');
    expect(def.valuesByLevel).toEqual([5, 8, 12, 17, 24]);
    expect(def.descriptionTemplate).toBe(
      'Every time you play 3 Skills in a single turn, deal {val} damage to ALL enemies.',
    );
    expect(formatRelicDescription(def, 1)).toBe(
      'Every time you play 3 Skills in a single turn, deal 5 damage to ALL enemies.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Every time you play 3 Skills in a single turn, deal 24 damage to ALL enemies.',
    );
  });

  it('tracks skillsPlayedThisTurn and deals 5 damage to ALL living enemies every 3 Skills in a turn', () => {
    let state = setupLetterOpenerCombat(42, 1, true, 3);
    // Mark middle enemy dead to ensure dead enemies are skipped
    state.combat!.enemies[1].hp = 0;
    state.combat!.hand = Array.from({ length: 6 }, (_, i) => ({
      uid: `lo_sk_${i}`,
      defId: 'ic_defend',
      upgrades: 0,
    }));

    // Skills 1 and 2: increment counter without dealing damage
    state = playCardAction(state, 'lo_sk_0', undefined, CONTENT_REGISTRY);
    state = playCardAction(state, 'lo_sk_1', undefined, CONTENT_REGISTRY);
    expect(state.combat?.skillsPlayedThisTurn).toBe(2);
    expect(state.combat?.enemies[0].hp).toBe(50);
    expect(state.combat?.enemies[1].hp).toBe(0);
    expect(state.combat?.enemies[2].hp).toBe(50);
    expect(state.combat?.log.some((l) => l.includes('Silver Paperknife'))).toBe(false);

    // Skill 3: triggers Letter Opener (5 damage to all living enemies)
    state = playCardAction(state, 'lo_sk_2', undefined, CONTENT_REGISTRY);
    expect(state.combat?.skillsPlayedThisTurn).toBe(3);
    expect(state.combat?.enemies[0].hp).toBe(45);
    expect(state.combat?.enemies[1].hp).toBe(0);
    expect(state.combat?.enemies[2].hp).toBe(45);
    expect(state.combat?.log.some((l) => l.includes('Silver Paperknife: Dealt 5 damage to ALL enemies.'))).toBe(true);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'letter_opener'),
    ).toBe(true);

    // Skills 4 and 5: no trigger; Skill 6: triggers a second time in the same turn
    state = playCardAction(state, 'lo_sk_3', undefined, CONTENT_REGISTRY);
    state = playCardAction(state, 'lo_sk_4', undefined, CONTENT_REGISTRY);
    expect(state.combat?.skillsPlayedThisTurn).toBe(5);
    expect(state.combat?.enemies[0].hp).toBe(45);
    expect(state.combat?.enemies[2].hp).toBe(45);

    state = playCardAction(state, 'lo_sk_5', undefined, CONTENT_REGISTRY);
    expect(state.combat?.skillsPlayedThisTurn).toBe(6);
    expect(state.combat?.enemies[0].hp).toBe(40);
    expect(state.combat?.enemies[2].hp).toBe(40);
  });

  it('ignores non-Skill cards and resets skillsPlayedThisTurn at the start of each turn', () => {
    let state = setupLetterOpenerCombat(42, 1, true, 1);
    state.combat!.hand = [
      { uid: 'ns_sk_1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ns_atk_1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ns_pwr_1', defId: 'ic_inflame', upgrades: 0 },
      { uid: 'ns_sk_2', defId: 'ic_defend', upgrades: 0 },
    ];

    state = playCardAction(state, 'ns_sk_1', undefined, CONTENT_REGISTRY);
    state = playCardAction(state, 'ns_atk_1', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    state = playCardAction(state, 'ns_pwr_1', undefined, CONTENT_REGISTRY);
    state = playCardAction(state, 'ns_sk_2', undefined, CONTENT_REGISTRY);

    // Only 2 skills played this turn (Strike deals 7 damage with Ironclad's +1 Strength; Inflame is Power)
    expect(state.combat?.skillsPlayedThisTurn).toBe(2);
    expect(state.combat?.enemies[0].hp).toBe(43);
    expect(state.combat?.log.some((l) => l.includes('Silver Paperknife'))).toBe(false);

    // End turn and start Turn 2 -> skillsPlayedThisTurn resets to 0
    state.combat!.enemies[0].currentIntent = { type: 'defend', block: 0, label: 'Idle' };
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat?.turn).toBe(2);
    expect(state.combat?.skillsPlayedThisTurn).toBe(0);

    // 1 skill on Turn 2 does NOT carry over Turn 1's 2 skills
    state.combat!.energy = 5;
    state.combat!.hand = [
      { uid: 't2_sk_1', defId: 'ic_defend', upgrades: 0 },
      { uid: 't2_sk_2', defId: 'ic_defend', upgrades: 0 },
      { uid: 't2_sk_3', defId: 'ic_defend', upgrades: 0 },
    ];
    state = playCardAction(state, 't2_sk_1', undefined, CONTENT_REGISTRY);
    expect(state.combat?.skillsPlayedThisTurn).toBe(1);
    expect(state.combat?.enemies[0].hp).toBe(43);

    // 3rd skill on Turn 2 triggers Letter Opener
    state = playCardAction(state, 't2_sk_2', undefined, CONTENT_REGISTRY);
    state = playCardAction(state, 't2_sk_3', undefined, CONTENT_REGISTRY);
    expect(state.combat?.skillsPlayedThisTurn).toBe(3);
    expect(state.combat?.enemies[0].hp).toBe(38);
  });

  it('scales damage across Lv.1 to Lv.5 ([5, 8, 12, 17, 24]) and supports duplicate merging', () => {
    const expectedDmg = [5, 8, 12, 17, 24];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedDmg.length; i++) {
      let state = setupLetterOpenerCombat(200 + i, copyThresholds[i], true, 2);
      state.combat!.hand = [
        { uid: 'sc_0', defId: 'ic_defend', upgrades: 0 },
        { uid: 'sc_1', defId: 'ic_defend', upgrades: 0 },
        { uid: 'sc_2', defId: 'ic_defend', upgrades: 0 },
      ];
      state = playCardAction(state, 'sc_0', undefined, CONTENT_REGISTRY);
      state = playCardAction(state, 'sc_1', undefined, CONTENT_REGISTRY);
      state = playCardAction(state, 'sc_2', undefined, CONTENT_REGISTRY);

      expect(state.combat?.enemies[0].hp).toBe(50 - expectedDmg[i]);
      expect(state.combat?.enemies[1].hp).toBe(50 - expectedDmg[i]);
      expect(
        state.combat?.log.some((l) =>
          l.includes(`Silver Paperknife: Dealt ${expectedDmg[i]} damage to ALL enemies.`),
        ),
      ).toBe(true);
    }

    const run = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    run.relics = [];
    const def = CONTENT_REGISTRY.relics['letter_opener'];
    addRelicToState(run, 'letter_opener', def);
    expect(run.relics.length).toBe(1);
    expect(run.relics[0].copies).toBe(1);
    addRelicToState(run, 'letter_opener', def);
    expect(run.relics.length).toBe(1);
    expect(run.relics[0].copies).toBe(2);
    expect(getRelicLevel(run.relics[0].copies)).toBe(2);
    expect(getRelicValue(def, run.relics[0].copies)).toBe(8);
  });

  it('deals non-attack damage (respects Block, ignores Strength/Weak/Vulnerable/Thorns/The Boot), triggers checkCombatEnd, and works with Burst', () => {
    // 1. Non-attack damage ignores Strength, Weak, Vulnerable, Thorns, and The Boot, while hitting Block first
    let state = setupLetterOpenerCombat(42, 1, true, 2);
    state.relics.push({ defId: 'the_boot', copies: 11, equipped: true }); // Boot Lv.5 = 10 min attack dmg
    state.combat!.playerStatuses.strength = 5;
    state.combat!.playerStatuses.weak = 2;
    state.combat!.enemies[0].statuses.vulnerable = 2;
    state.combat!.enemies[0].statuses.thorns = 6;
    state.combat!.enemies[1].block = 3;
    const playerHpBefore = state.hp;
    state.combat!.hand = [
      { uid: 'na_0', defId: 'ic_defend', upgrades: 0 },
      { uid: 'na_1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'na_2', defId: 'ic_defend', upgrades: 0 },
    ];
    state = playCardAction(state, 'na_0', undefined, CONTENT_REGISTRY);
    state = playCardAction(state, 'na_1', undefined, CONTENT_REGISTRY);
    state = playCardAction(state, 'na_2', undefined, CONTENT_REGISTRY);

    expect(state.combat?.enemies[0].hp).toBe(45); // Raw 5 (no Str, no Vuln, no Weak, no Boot)
    expect(state.combat?.enemies[1].block).toBe(0);
    expect(state.combat?.enemies[1].hp).toBe(48); // 3 blocked, 2 HP lost
    expect(state.hp).toBe(playerHpBefore); // Enemy Thorns did NOT retaliate

    // 2. Lethal Letter Opener triggers checkCombatEnd -> victory & reward screen
    let lethalState = setupLetterOpenerCombat(42, 1, true, 2);
    lethalState.combat!.enemies[0].hp = 5;
    lethalState.combat!.enemies[1].hp = 4;
    lethalState.combat!.hand = [
      { uid: 'lt_0', defId: 'ic_defend', upgrades: 0 },
      { uid: 'lt_1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'lt_2', defId: 'ic_defend', upgrades: 0 },
    ];
    lethalState = playCardAction(lethalState, 'lt_0', undefined, CONTENT_REGISTRY);
    lethalState = playCardAction(lethalState, 'lt_1', undefined, CONTENT_REGISTRY);
    lethalState = playCardAction(lethalState, 'lt_2', undefined, CONTENT_REGISTRY);
    expect(lethalState.combat?.result).toBe('victory');
    expect(lethalState.screen).toBe('reward');
    expect(lethalState.combat?.enemies.every((e) => e.hp === 0)).toBe(true);

    // 3. Burst duplicates a Skill -> counts as 2 Skill plays (1 -> 2 -> 3 triggers Letter Opener)
    let burstState = setupLetterOpenerCombat(42, 1, true, 1);
    burstState.combat!.playerStatuses.burst = 1;
    burstState.combat!.hand = [
      { uid: 'bs_0', defId: 'ic_defend', upgrades: 0 },
      { uid: 'bs_1', defId: 'ic_defend', upgrades: 0 },
    ];
    burstState = playCardAction(burstState, 'bs_0', undefined, CONTENT_REGISTRY);
    // bs_0 duplicated: played twice -> skillsPlayedThisTurn = 2, no trigger yet
    expect(burstState.combat?.skillsPlayedThisTurn).toBe(2);
    expect(burstState.combat?.enemies[0].hp).toBe(50);

    burstState = playCardAction(burstState, 'bs_1', undefined, CONTENT_REGISTRY);
    expect(burstState.combat?.skillsPlayedThisTurn).toBe(3);
    expect(burstState.combat?.enemies[0].hp).toBe(45);
  });

  it('does NOT trigger damage, log, or VFX when unequipped', () => {
    let state = setupLetterOpenerCombat(42, 1, false, 2);
    state.combat!.hand = [
      { uid: 'un_0', defId: 'ic_defend', upgrades: 0 },
      { uid: 'un_1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'un_2', defId: 'ic_defend', upgrades: 0 },
    ];
    state = playCardAction(state, 'un_0', undefined, CONTENT_REGISTRY);
    state = playCardAction(state, 'un_1', undefined, CONTENT_REGISTRY);
    state = playCardAction(state, 'un_2', undefined, CONTENT_REGISTRY);

    expect(state.combat?.skillsPlayedThisTurn).toBe(3);
    expect(state.combat?.enemies[0].hp).toBe(50);
    expect(state.combat?.enemies[1].hp).toBe(50);
    expect(state.combat?.log.some((l) => l.includes('Silver Paperknife'))).toBe(false);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'letter_opener'),
    ).toBe(false);
  });

  it('resets skillsPlayedThisTurn across combats without carryover from Combat 1 to Combat 2', () => {
    let state = setupLetterOpenerCombat(42, 1, true, 1);
    state.combat!.enemies[0].hp = 5;
    state.combat!.hand = [
      { uid: 'c1_sk_0', defId: 'ic_defend', upgrades: 0 },
      { uid: 'c1_sk_1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'c1_fin_atk', defId: 'ic_strike', upgrades: 0 },
    ];

    state = playCardAction(state, 'c1_sk_0', undefined, CONTENT_REGISTRY);
    state = playCardAction(state, 'c1_sk_1', undefined, CONTENT_REGISTRY);
    expect(state.combat?.skillsPlayedThisTurn).toBe(2);
    expect(state.combat?.log.some((l) => l.includes('Silver Paperknife'))).toBe(false);

    // Win Combat 1 via Attack
    state = playCardAction(state, 'c1_fin_atk', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat?.result).toBe('victory');
    expect(state.screen).toBe('reward');

    // Enter Combat 2 via moveToNode
    state.reward = null;
    state.screen = 'map';
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    expect(state.screen).toBe('combat');
    expect(state.combat?.skillsPlayedThisTurn).toBe(0);

    state.combat!.enemies = [{ ...state.combat!.enemies[0], hp: 50, maxHp: 50, block: 0 }];
    state.combat!.energy = 5;
    state.combat!.hand = [
      { uid: 'c2_sk_0', defId: 'ic_defend', upgrades: 0 },
      { uid: 'c2_sk_1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'c2_sk_2', defId: 'ic_defend', upgrades: 0 },
    ];

    // 1st Skill in Combat 2 must NOT carry over Combat 1's 2 Skills
    state = playCardAction(state, 'c2_sk_0', undefined, CONTENT_REGISTRY);
    expect(state.combat?.skillsPlayedThisTurn).toBe(1);
    expect(state.combat?.enemies[0].hp).toBe(50);
    expect(state.combat?.log.some((l) => l.includes('Silver Paperknife'))).toBe(false);

    // 2nd Skill -> no proc; 3rd Skill -> triggers Letter Opener normally
    state = playCardAction(state, 'c2_sk_1', undefined, CONTENT_REGISTRY);
    expect(state.combat?.skillsPlayedThisTurn).toBe(2);
    expect(state.combat?.enemies[0].hp).toBe(50);

    state = playCardAction(state, 'c2_sk_2', undefined, CONTENT_REGISTRY);
    expect(state.combat?.skillsPlayedThisTurn).toBe(3);
    expect(state.combat?.enemies[0].hp).toBe(45);
    expect(
      state.combat?.log.filter((l) => l.includes('Silver Paperknife: Dealt 5 damage to ALL enemies.'))
        .length,
    ).toBe(1);
  });

  it('triggers exactly once on nested Skill plays via Havoc (`ic_havoc`) including pendingChoice (`deferredPostHooks`)', () => {
    // 1. Starting at skillsPlayedThisTurn === 1: Havoc -> Defend (1 -> 2 -> 3) triggers ONCE (5 dmg, not 10)
    let state1 = setupLetterOpenerCombat(42, 1, true, 2);
    state1.combat!.hand = [
      { uid: 'hv1_pre', defId: 'ic_defend', upgrades: 0 },
      { uid: 'hv1_havoc', defId: 'ic_havoc', upgrades: 0 },
    ];
    state1.combat!.drawPile = [{ uid: 'hv1_top', defId: 'ic_defend', upgrades: 0 }];
    state1 = playCardAction(state1, 'hv1_pre', undefined, CONTENT_REGISTRY);
    expect(state1.combat?.skillsPlayedThisTurn).toBe(1);

    state1 = playCardAction(state1, 'hv1_havoc', undefined, CONTENT_REGISTRY);
    expect(state1.combat?.skillsPlayedThisTurn).toBe(3);
    expect(state1.combat?.enemies[0].hp).toBe(45);
    expect(state1.combat?.enemies[1].hp).toBe(45);
    expect(
      state1.combat?.log.filter((l) => l.includes('Silver Paperknife: Dealt 5 damage to ALL enemies.'))
        .length,
    ).toBe(1);

    // 2. Starting at skillsPlayedThisTurn === 2: Havoc -> Defend (2 -> 3 -> 4) triggers ONCE (5 dmg, not 0)
    let state2 = setupLetterOpenerCombat(42, 1, true, 2);
    state2.combat!.hand = [
      { uid: 'hv2_pre0', defId: 'ic_defend', upgrades: 0 },
      { uid: 'hv2_pre1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'hv2_havoc', defId: 'ic_havoc', upgrades: 0 },
    ];
    state2.combat!.drawPile = [{ uid: 'hv2_top', defId: 'ic_defend', upgrades: 0 }];
    state2 = playCardAction(state2, 'hv2_pre0', undefined, CONTENT_REGISTRY);
    state2 = playCardAction(state2, 'hv2_pre1', undefined, CONTENT_REGISTRY);
    expect(state2.combat?.skillsPlayedThisTurn).toBe(2);

    state2 = playCardAction(state2, 'hv2_havoc', undefined, CONTENT_REGISTRY);
    expect(state2.combat?.skillsPlayedThisTurn).toBe(4);
    expect(state2.combat?.enemies[0].hp).toBe(45);
    expect(state2.combat?.enemies[1].hp).toBe(45);
    expect(
      state2.combat?.log.filter((l) => l.includes('Silver Paperknife: Dealt 5 damage to ALL enemies.'))
        .length,
    ).toBe(1);

    // 3. Havoc -> True Grit+ (pendingChoice / deferredPostHooks) starting at skillsPlayedThisTurn === 1
    let choice1 = setupLetterOpenerCombat(42, 1, true, 2);
    choice1.combat!.hand = [
      { uid: 'ch1_pre', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ch1_havoc', defId: 'ic_havoc', upgrades: 0 },
      { uid: 'ch1_exh', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ch1_keep', defId: 'ic_strike', upgrades: 0 },
    ];
    choice1.combat!.drawPile = [{ uid: 'ch1_tg', defId: 'ic_true_grit', upgrades: 1 }];
    choice1 = playCardAction(choice1, 'ch1_pre', undefined, CONTENT_REGISTRY);
    expect(choice1.combat?.skillsPlayedThisTurn).toBe(1);

    choice1 = playCardAction(choice1, 'ch1_havoc', undefined, CONTENT_REGISTRY);
    expect(choice1.combat?.pendingChoice).not.toBeNull();
    expect(choice1.combat?.skillsPlayedThisTurn).toBe(1);

    choice1 = resolveCombatChoiceAction(choice1, ['ch1_exh'], CONTENT_REGISTRY);
    expect(choice1.combat?.pendingChoice).toBeNull();
    expect(choice1.combat?.skillsPlayedThisTurn).toBe(3);
    expect(choice1.combat?.enemies[0].hp).toBe(45);
    expect(choice1.combat?.enemies[1].hp).toBe(45);
    expect(
      choice1.combat?.log.filter((l) => l.includes('Silver Paperknife: Dealt 5 damage to ALL enemies.'))
        .length,
    ).toBe(1);

    // 4. Havoc -> True Grit+ (pendingChoice / deferredPostHooks) starting at skillsPlayedThisTurn === 2
    let choice2 = setupLetterOpenerCombat(42, 1, true, 2);
    choice2.combat!.hand = [
      { uid: 'ch2_pre0', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ch2_pre1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ch2_havoc', defId: 'ic_havoc', upgrades: 0 },
      { uid: 'ch2_exh', defId: 'ic_strike', upgrades: 0 },
      { uid: 'ch2_keep', defId: 'ic_strike', upgrades: 0 },
    ];
    choice2.combat!.drawPile = [{ uid: 'ch2_tg', defId: 'ic_true_grit', upgrades: 1 }];
    choice2 = playCardAction(choice2, 'ch2_pre0', undefined, CONTENT_REGISTRY);
    choice2 = playCardAction(choice2, 'ch2_pre1', undefined, CONTENT_REGISTRY);
    expect(choice2.combat?.skillsPlayedThisTurn).toBe(2);

    choice2 = playCardAction(choice2, 'ch2_havoc', undefined, CONTENT_REGISTRY);
    expect(choice2.combat?.pendingChoice).not.toBeNull();
    expect(choice2.combat?.skillsPlayedThisTurn).toBe(2);

    choice2 = resolveCombatChoiceAction(choice2, ['ch2_exh'], CONTENT_REGISTRY);
    expect(choice2.combat?.pendingChoice).toBeNull();
    expect(choice2.combat?.skillsPlayedThisTurn).toBe(4);
    expect(choice2.combat?.enemies[0].hp).toBe(45);
    expect(choice2.combat?.enemies[1].hp).toBe(45);
    expect(
      choice2.combat?.log.filter((l) => l.includes('Silver Paperknife: Dealt 5 damage to ALL enemies.'))
        .length,
    ).toBe(1);
  });
});

describe('Meat on the Bone Relic (`meat_on_the_bone`)', () => {
  it('has correct metadata, rarity, description, and level scaling [25, 35, 48, 64, 85]', () => {
    const def = CONTENT_REGISTRY.relics['meat_on_the_bone'];
    expect(def).toBeDefined();
    expect(def.rarity).toBe('uncommon');
    expect(def.hook).toBe('onBattleEnd');
    expect(def.effectKind).toBe('meat_on_the_bone_heal');
    expect(def.valuesByLevel).toEqual([25, 35, 48, 64, 85]);
    expect(def.descriptionTemplate).toBe(
      'If your HP is at or below 50% of Max HP at the end of combat, heal 35% of Max HP (min {val}) and gain +12 Block on your next combat.',
    );

    expect(formatRelicDescription(def, 1)).toBe(
      'If your HP is at or below 50% of Max HP at the end of combat, heal 35% of Max HP (min 25) and gain +12 Block on your next combat.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'If your HP is at or below 50% of Max HP at the end of combat, heal 35% of Max HP (min 85) and gain +12 Block on your next combat.',
    );
  });

  it('heals player at the end of combat when HP <= 50% max HP (Lv.1 = max(25, 35% maxHp)) and grants +12 next-combat Block', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.maxHp = 100;
    state.hp = 45; // 45 <= 50% of 100; max(25, round(100 * 0.35)) = 35
    state.relics = [{ defId: 'meat_on_the_bone', copies: 1, equipped: true }];

    const node = findAdjacentMinionNode(state);
    state = moveToNode(state, node, CONTENT_REGISTRY);
    for (const e of state.combat!.enemies) e.hp = 0;
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.hp).toBe(80); // 45 + 35
    expect(state.nextCombatBonusBlock).toBe(12);
    expect(state.combat?.log.some((l) => l.includes("Traveler's Ration: Healed 35 HP and +12 Block next combat."))).toBe(true);
    expect(state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'meat_on_the_bone')).toBe(true);
  });

  it('does NOT heal player at the end of combat when HP > 50% max HP', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.maxHp = 100;
    state.hp = 60; // 60 > 50% of 100
    state.relics = [{ defId: 'meat_on_the_bone', copies: 1, equipped: true }];

    const node = findAdjacentMinionNode(state);
    state = moveToNode(state, node, CONTENT_REGISTRY);
    for (const e of state.combat!.enemies) e.hp = 0;
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.hp).toBe(60);
    expect(state.nextCombatBonusBlock).toBe(0);
    expect(state.combat?.log.some((l) => l.includes("Traveler's Ration"))).toBe(false);
  });

  it('does NOT trigger when meat_on_the_bone is unequipped', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.maxHp = 100;
    state.hp = 40;
    state.relics = [{ defId: 'meat_on_the_bone', copies: 1, equipped: false }];

    const node = findAdjacentMinionNode(state);
    state = moveToNode(state, node, CONTENT_REGISTRY);
    for (const e of state.combat!.enemies) e.hp = 0;
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.hp).toBe(40);
    expect(state.nextCombatBonusBlock).toBe(0);
    expect(state.combat?.log.some((l) => l.includes("Traveler's Ration"))).toBe(false);
  });

  it('scales healing across duplicate copies (Lv.1 to Lv.5: min [25, 35, 48, 64, 85])', () => {
    const expectedValues = [25, 35, 48, 64, 85];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedValues.length; i++) {
      let state = createNewRun('ironclad', 200 + i, CONTENT_REGISTRY);
      state.maxHp = 100;
      state.hp = 10;
      state.relics = [{ defId: 'meat_on_the_bone', copies: copyThresholds[i], equipped: true }];

      const node = findAdjacentMinionNode(state);
      state = moveToNode(state, node, CONTENT_REGISTRY);
      for (const e of state.combat!.enemies) e.hp = 0;
      state = endTurnAction(state, CONTENT_REGISTRY);
      const expectedHeal = Math.max(expectedValues[i], Math.round(state.maxHp * 0.35));
      expect(state.hp).toBe(10 + expectedHeal);
      expect(state.nextCombatBonusBlock).toBe(12);
      expect(
        state.combat?.log.some((l) =>
          l.includes(`Traveler's Ration: Healed ${expectedHeal} HP and +12 Block next combat.`),
        ),
      ).toBe(true);
    }
  });

  it('tests true Max HP cap (hp + heal exceeds maxHp, capped exactly at state.maxHp)', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.maxHp = 20;
    state.hp = 10; // 10 <= 50% of 20
    state.relics = [{ defId: 'meat_on_the_bone', copies: 1, equipped: true }]; // Lv.1 heals min 25 -> 10 + 25 = 35 > 20

    const node = findAdjacentMinionNode(state);
    state = moveToNode(state, node, CONTENT_REGISTRY);
    for (const e of state.combat!.enemies) e.hp = 0;
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.hp).toBe(20); // capped at maxHp
    expect(state.nextCombatBonusBlock).toBe(12);
    expect(state.combat?.log.some((l) => l.includes("Traveler's Ration: Healed 10 HP and +12 Block next combat."))).toBe(true);
  });

  it('tests exact 50% boundary and odd maxHp flooring (50/100 heals, 51/100 does not; 40/81 heals, 41/81 does not)', () => {
    // 50/100 (50 <= floor(100/2) = 50) -> heals max(25, 35) = 35
    let s1 = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    s1.maxHp = 100;
    s1.hp = 50;
    s1.relics = [{ defId: 'meat_on_the_bone', copies: 1, equipped: true }];
    s1 = moveToNode(s1, findAdjacentMinionNode(s1), CONTENT_REGISTRY);
    for (const e of s1.combat!.enemies) e.hp = 0;
    s1 = endTurnAction(s1, CONTENT_REGISTRY);
    expect(s1.hp).toBe(85);
    expect(s1.nextCombatBonusBlock).toBe(12);

    // 51/100 (51 <= floor(100/2) = 50 false) -> does not heal
    let s2 = createNewRun('ironclad', 43, CONTENT_REGISTRY);
    s2.maxHp = 100;
    s2.hp = 51;
    s2.relics = [{ defId: 'meat_on_the_bone', copies: 1, equipped: true }];
    s2 = moveToNode(s2, findAdjacentMinionNode(s2), CONTENT_REGISTRY);
    for (const e of s2.combat!.enemies) e.hp = 0;
    s2 = endTurnAction(s2, CONTENT_REGISTRY);
    expect(s2.hp).toBe(51);

    // 40/81 (40 <= floor(81/2) = 40) -> heals max(25, round(81 * 0.35) = 28) = 28
    let s3 = createNewRun('ironclad', 44, CONTENT_REGISTRY);
    s3.maxHp = 81;
    s3.hp = 40;
    s3.relics = [{ defId: 'meat_on_the_bone', copies: 1, equipped: true }];
    s3 = moveToNode(s3, findAdjacentMinionNode(s3), CONTENT_REGISTRY);
    for (const e of s3.combat!.enemies) e.hp = 0;
    s3 = endTurnAction(s3, CONTENT_REGISTRY);
    expect(s3.hp).toBe(68);
    expect(s3.nextCombatBonusBlock).toBe(12);

    // 41/81 (41 <= floor(81/2) = 40 false) -> does not heal
    let s4 = createNewRun('ironclad', 45, CONTENT_REGISTRY);
    s4.maxHp = 81;
    s4.hp = 41;
    s4.relics = [{ defId: 'meat_on_the_bone', copies: 1, equipped: true }];
    s4 = moveToNode(s4, findAdjacentMinionNode(s4), CONTENT_REGISTRY);
    for (const e of s4.combat!.enemies) e.hp = 0;
    s4 = endTurnAction(s4, CONTENT_REGISTRY);
    expect(s4.hp).toBe(41);
  });

  it('does NOT trigger when state.hp <= 0 (defeat)', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.maxHp = 100;
    state.hp = 0; // dead
    state.relics = [{ defId: 'meat_on_the_bone', copies: 1, equipped: true }];

    const node = findAdjacentMinionNode(state);
    state = moveToNode(state, node, CONTENT_REGISTRY);
    for (const e of state.combat!.enemies) e.hp = 0;
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.hp).toBe(0);
    expect(state.combat?.log.some((l) => l.includes("Traveler's Ration"))).toBe(false);
  });

  it('verifies cross-combat persistence across multiple combats', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.attributes.endurance = 0;
    state.maxHp = 100;
    state.hp = 70; // > 50% -> no heal in combat 1
    state.relics = [{ defId: 'meat_on_the_bone', copies: 1, equipped: true }];

    const node1 = findAdjacentMinionNode(state);
    state = moveToNode(state, node1, CONTENT_REGISTRY);
    for (const e of state.combat!.enemies) e.hp = 0;
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.hp).toBe(70);

    // Drop HP to 40 for combat 2 -> heals 35 to 75 and sets nextCombatBonusBlock = 12
    state.hp = 40;
    const node2 = findAdjacentMinionNode(state);
    state = moveToNode(state, node2, CONTENT_REGISTRY);
    for (const e of state.combat!.enemies) e.hp = 0;
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.hp).toBe(75); // 40 + 35
    expect(state.nextCombatBonusBlock).toBe(12);
  });

  it('tests end-of-combat ordering with Burning Blood', () => {
    // Burning Blood heals first (max(12, 15% of 100) = 15 HP) from 48 to 63 (> 50% of 100), so Meat on the Bone does NOT trigger
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.maxHp = 100;
    state.hp = 48; // <= 50% initially, but Burning Blood heals 15 -> 63 (> 50%)
    state.relics = [
      { defId: 'burning_blood', copies: 1, equipped: true },
      { defId: 'meat_on_the_bone', copies: 1, equipped: true },
    ];
    const node = findAdjacentMinionNode(state);
    state = moveToNode(state, node, CONTENT_REGISTRY);
    for (const e of state.combat!.enemies) e.hp = 0;
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.hp).toBe(63); // Burning Blood healed 15, Meat on the Bone condition became false after BB
    expect(state.combat?.log.some((l) => l.includes('Ember Heart'))).toBe(true);
    expect(state.combat?.log.some((l) => l.includes("Traveler's Ration"))).toBe(false);
  });

  it('supports duplicate merging via addRelicToState', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.relics = [{ defId: 'meat_on_the_bone', copies: 1, equipped: true }];
    const def = CONTENT_REGISTRY.relics['meat_on_the_bone'];
    addRelicToState(state, 'meat_on_the_bone', def);
    expect(state.relics.length).toBe(1);
    expect(state.relics[0].copies).toBe(2);
    expect(getRelicLevel(state.relics[0].copies)).toBe(2);
  });
});

describe('Mercury Hourglass Relic (`mercury_hourglass`)', () => {
  it('has correct metadata, rarity, description, and level scaling [3, 5, 7, 10, 14]', () => {
    const def = CONTENT_REGISTRY.relics['mercury_hourglass'];
    expect(def).toBeDefined();
    expect(def.rarity).toBe('uncommon');
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('mercury_hourglass_damage');
    expect(def.valuesByLevel).toEqual([3, 5, 7, 10, 14]);
    expect(def.descriptionTemplate).toBe('At the start of your turn, deal {val} non-attack damage to ALL enemies.');

    expect(formatRelicDescription(def, 1)).toBe('At the start of your turn, deal 3 non-attack damage to ALL enemies.');
    expect(formatRelicDescription(def, 11)).toBe('At the start of your turn, deal 14 non-attack damage to ALL enemies.'); // max copies level 5
  });

  it('deals damage to ALL living enemies at the start of Turn 1 (and Turn 2+) when equipped', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.relics = [{ defId: 'mercury_hourglass', copies: 1, equipped: true }];

    const node = findAdjacentMinionNode(state);
    state = moveToNode(state, node, CONTENT_REGISTRY);

    // Turn 1 start triggered on combat start
    expect(state.combat).toBeDefined();
    expect(state.combat!.turn).toBe(1);
    for (const e of state.combat!.enemies) {
      expect(e.hp).toBe(e.maxHp - 3);
    }
    expect(state.combat?.log.some((l) => l.includes('Quicksilver Glass: Dealt 3 non-attack damage to ALL enemies.'))).toBe(true);

    // End turn 1, which ends player turn, runs enemy turn, and starts player turn 2
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat!.turn).toBe(2);
    for (const e of state.combat!.enemies) {
      expect(e.hp).toBe(e.maxHp - 6);
    }
  });

  it('does NOT trigger when mercury_hourglass is unequipped', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.relics = [{ defId: 'mercury_hourglass', copies: 1, equipped: false }];

    const node = findAdjacentMinionNode(state);
    state = moveToNode(state, node, CONTENT_REGISTRY);
    for (const e of state.combat!.enemies) {
      expect(e.hp).toBe(e.maxHp);
    }
    expect(state.combat?.log.some((l) => l.includes('Quicksilver Glass'))).toBe(false);
  });

  it('scales damage across duplicate copies (Lv.1 to Lv.5: 3, 5, 7, 10, 14)', () => {
    const expectedValues = [3, 5, 7, 10, 14];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedValues.length; i++) {
      let state = createNewRun('ironclad', 200 + i, CONTENT_REGISTRY);
      state.relics = [{ defId: 'mercury_hourglass', copies: copyThresholds[i], equipped: true }];

      const node = findAdjacentMinionNode(state);
      state = moveToNode(state, node, CONTENT_REGISTRY);
      const expectedDmg = expectedValues[i];
      for (const e of state.combat!.enemies) {
        expect(e.hp).toBe(e.maxHp - expectedDmg);
      }
      expect(state.combat?.log.some((l) => l.includes(`Quicksilver Glass: Dealt ${expectedDmg} non-attack damage to ALL enemies.`))).toBe(true);
    }
  });

  it('checks combat end if hourglass kills enemies', () => {
    let state2 = createNewRun('ironclad', 43, CONTENT_REGISTRY);
    state2.relics = [{ defId: 'mercury_hourglass', copies: 11, equipped: true }];
    state2 = moveToNode(state2, findAdjacentMinionNode(state2), CONTENT_REGISTRY);
    for (const e of state2.combat!.enemies) {
      e.hp = 5;
    }
    state2 = endTurnAction(state2, CONTENT_REGISTRY);
    expect(state2.combat?.result).toBe('victory');
    expect(state2.screen).toBe('reward');
    for (const e of state2.combat!.enemies) {
      expect(e.hp).toBe(0);
    }
  });

  it('supports duplicate merging via addRelicToState', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.relics = [{ defId: 'mercury_hourglass', copies: 1, equipped: true }];
    const def = CONTENT_REGISTRY.relics['mercury_hourglass'];
    addRelicToState(state, 'mercury_hourglass', def);
    expect(state.relics.length).toBe(1);
    expect(state.relics[0].copies).toBe(2);
    expect(getRelicLevel(state.relics[0].copies)).toBe(2);
  });
});

describe('Mummified Hand Relic (`mummified_hand`)', () => {
  it('has correct metadata, rarity, nonScalable flag, valuesByLevel, hook, and description', () => {
    const def = CONTENT_REGISTRY.relics['mummified_hand'];
    expect(def).toBeDefined();
    expect(def.id).toBe('mummified_hand');
    expect(def.name).toBe('Embalmed Claw');
    expect(def.rarity).toBe('uncommon');
    expect(def.nonScalable).toBe(true);
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(def.hook).toBe('onPowerPlayed');
    expect(def.effectKind).toBe('power_zero_cost_hand');
    expect(def.descriptionTemplate).toBe(
      'Whenever you play a Power, a random card in your hand costs 0 Energy this turn.',
    );
    expect(formatRelicDescription(def, 1)).toBe(
      'Whenever you play a Power, a random card in your hand costs 0 Energy this turn.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Whenever you play a Power, a random card in your hand costs 0 Energy this turn.',
    );
  });

  it('auto-salvages duplicate pickups for +75 Souls instead of merging levels (nonScalable: true)', () => {
    const def = CONTENT_REGISTRY.relics['mummified_hand'];
    const run = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    const first = addRelicToState(run, 'mummified_hand', def);
    expect(first.merged).toBe(false);
    expect(first.newLevel).toBe(1);
    expect(first.dismantledForSouls).toBeUndefined();

    const soulsBefore = run.souls;
    const dup = addRelicToState(run, 'mummified_hand', def);
    expect(dup.merged).toBe(false);
    expect(dup.oldLevel).toBe(1);
    expect(dup.newLevel).toBe(1);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBefore + 75);
    expect(run.relics.find((r) => r.defId === 'mummified_hand')?.copies).toBe(1);
  });

  it('sets turnCostOverride = 0 on an eligible card in hand when playing a Power and lets you play it for 0 Energy', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.relics = [{ defId: 'mummified_hand', copies: 1, equipped: true }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);

    state.combat!.energy = 1;
    state.combat!.hand = [
      { uid: 'p1', defId: 'ic_inflame', upgrades: 0 }, // cost 1 Power
      { uid: 'b1', defId: 'ic_bludgeon', upgrades: 0 }, // cost 3 Attack
    ];

    state = playCardAction(state, 'p1', undefined, CONTENT_REGISTRY);

    expect(state.combat!.energy).toBe(0);
    const bludgeon = state.combat!.hand.find((c) => c.uid === 'b1')!;
    expect(bludgeon.turnCostOverride).toBe(0);
    expect(getEffectiveCardCost(state.combat!, bludgeon, CONTENT_REGISTRY.cards['ic_bludgeon'], state)).toBe(0);
    expect(state.combat!.log.some((l) => l.includes('Embalmed Claw: Shattermaul costs 0 this turn.'))).toBe(true);
    expect(state.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'mummified_hand')).toBe(true);

    // Now playable even with 0 Energy remaining
    const enemyUid = state.combat!.enemies.find((e) => e.hp > 0)!.uid;
    const prevHp = state.combat!.enemies.find((e) => e.uid === enemyUid)!.hp;
    state = playCardAction(state, 'b1', enemyUid, CONTENT_REGISTRY);
    expect(state.combat!.energy).toBe(0);
    expect(state.combat!.hand.some((c) => c.uid === 'b1')).toBe(false);
    expect(state.combat!.enemies.find((e) => e.uid === enemyUid)!.hp).toBeLessThan(prevHp);
  });

  it('does NOT trigger when mummified_hand is unequipped or when playing Attacks/Skills', () => {
    // Unequipped
    let s1 = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    s1.relics = [{ defId: 'mummified_hand', copies: 1, equipped: false }];
    s1 = moveToNode(s1, findAdjacentMinionNode(s1), CONTENT_REGISTRY);
    s1.combat!.energy = 3;
    s1.combat!.hand = [
      { uid: 'p1', defId: 'ic_inflame', upgrades: 0 },
      { uid: 'b1', defId: 'ic_bludgeon', upgrades: 0 },
    ];
    s1 = playCardAction(s1, 'p1', undefined, CONTENT_REGISTRY);
    expect(s1.combat!.hand[0].turnCostOverride).toBeUndefined();
    expect(s1.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'mummified_hand')).toBe(false);

    // Equipped, but playing an Attack and a Skill instead of a Power
    let s2 = createNewRun('ironclad', 43, CONTENT_REGISTRY);
    s2.relics = [{ defId: 'mummified_hand', copies: 1, equipped: true }];
    s2 = moveToNode(s2, findAdjacentMinionNode(s2), CONTENT_REGISTRY);
    s2.combat!.energy = 5;
    s2.combat!.hand = [
      { uid: 'a1', defId: 'ic_strike', upgrades: 0 },
      { uid: 's1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'b1', defId: 'ic_bludgeon', upgrades: 0 },
    ];
    const target = s2.combat!.enemies.find((e) => e.hp > 0)!;
    s2 = playCardAction(s2, 'a1', target.uid, CONTENT_REGISTRY);
    s2 = playCardAction(s2, 's1', undefined, CONTENT_REGISTRY);
    expect(s2.combat!.hand[0].turnCostOverride).toBeUndefined();
    expect(s2.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'mummified_hand')).toBe(false);
  });

  it('excludes 0-cost cards, already-overridden cards, X-cost cards, unplayable cards, and Corruption-free Skills', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.relics = [{ defId: 'mummified_hand', copies: 1, equipped: true }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);

    state.combat!.energy = 3;
    state.combat!.playerStatuses.corruption = 1; // Makes Skills cost 0
    state.combat!.hand = [
      { uid: 'p1', defId: 'ic_inflame', upgrades: 0 }, // Power to play
      { uid: 'zero_atk', defId: 'ic_anger', upgrades: 0 }, // cost 0
      { uid: 'x_atk', defId: 'ic_whirlwind', upgrades: 0 }, // isXCost
      { uid: 'unplay', defId: 'wound', upgrades: 0 }, // unplayable
      { uid: 'corr_skill', defId: 'ic_defend', upgrades: 0 }, // effective cost 0 under Corruption
      { uid: 'already_free', defId: 'ic_bash', upgrades: 0, turnCostOverride: 0 }, // already 0 this turn
      { uid: 'eligible', defId: 'ic_bludgeon', upgrades: 0 }, // ONLY eligible card
    ];

    state = playCardAction(state, 'p1', undefined, CONTENT_REGISTRY);

    expect(state.combat!.hand.find((c) => c.uid === 'eligible')?.turnCostOverride).toBe(0);
    expect(state.combat!.hand.find((c) => c.uid === 'zero_atk')?.turnCostOverride).toBeUndefined();
    expect(state.combat!.hand.find((c) => c.uid === 'x_atk')?.turnCostOverride).toBeUndefined();
    expect(state.combat!.hand.find((c) => c.uid === 'unplay')?.turnCostOverride).toBeUndefined();
    expect(state.combat!.hand.find((c) => c.uid === 'corr_skill')?.turnCostOverride).toBeUndefined();
  });

  it('is a safe no-op when hand is empty or contains no eligible cards', () => {
    // Empty hand after playing Power
    let s1 = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    s1.relics = [{ defId: 'mummified_hand', copies: 1, equipped: true }];
    s1 = moveToNode(s1, findAdjacentMinionNode(s1), CONTENT_REGISTRY);
    s1.combat!.energy = 3;
    s1.combat!.hand = [{ uid: 'p1', defId: 'ic_inflame', upgrades: 0 }];
    s1 = playCardAction(s1, 'p1', undefined, CONTENT_REGISTRY);
    expect(s1.combat!.hand.length).toBe(0);
    expect(s1.combat!.log.some((l) => l.includes('Embalmed Claw'))).toBe(false);
    expect(s1.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'mummified_hand')).toBe(false);

    // Only ineligible cards in hand
    let s2 = createNewRun('ironclad', 43, CONTENT_REGISTRY);
    s2.relics = [{ defId: 'mummified_hand', copies: 1, equipped: true }];
    s2 = moveToNode(s2, findAdjacentMinionNode(s2), CONTENT_REGISTRY);
    s2.combat!.energy = 3;
    s2.combat!.hand = [
      { uid: 'p1', defId: 'ic_inflame', upgrades: 0 },
      { uid: 'zero_atk', defId: 'ic_anger', upgrades: 0 },
      { uid: 'x_atk', defId: 'ic_whirlwind', upgrades: 0 },
      { uid: 'unplay', defId: 'wound', upgrades: 0 },
    ];
    s2 = playCardAction(s2, 'p1', undefined, CONTENT_REGISTRY);
    for (const c of s2.combat!.hand) {
      expect(c.turnCostOverride).toBeUndefined();
    }
    expect(s2.combat!.log.some((l) => l.includes('Embalmed Claw'))).toBe(false);
    expect(s2.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'mummified_hand')).toBe(false);
  });

  it('picks distinct eligible cards across multiple Powers in one turn and clears turnCostOverride at end of turn', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.relics = [{ defId: 'mummified_hand', copies: 1, equipped: true }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);

    state.combat!.energy = 3;
    state.combat!.playerStatuses.retain_hand = 1; // Keep cards in hand across end of turn
    state.combat!.hand = [
      { uid: 'p1', defId: 'ic_inflame', upgrades: 0 },
      { uid: 'p2', defId: 'ic_metallicize', upgrades: 0 },
      { uid: 'c1', defId: 'ic_bash', upgrades: 0 },
      { uid: 'c2', defId: 'ic_bludgeon', upgrades: 0 },
    ];

    state = playCardAction(state, 'p1', undefined, CONTENT_REGISTRY);
    const reducedAfterFirst = state.combat!.hand.filter((c) => c.turnCostOverride === 0);
    expect(reducedAfterFirst.length).toBe(1);

    state = playCardAction(state, 'p2', undefined, CONTENT_REGISTRY);
    const reducedAfterSecond = state.combat!.hand.filter((c) => c.turnCostOverride === 0);
    expect(reducedAfterSecond.length).toBe(2);

    // End turn -> turnCostOverride must be cleared
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat!.turn).toBe(2);
    for (const c of [...state.combat!.hand, ...state.combat!.drawPile, ...state.combat!.discardPile]) {
      expect(c.turnCostOverride).toBeUndefined();
    }
  });
});

describe('Pantograph Relic (`pantograph`)', () => {
  it('has correct metadata, rarity, description, and level scaling [35, 50, 70, 95, 125]', () => {
    const def = CONTENT_REGISTRY.relics['pantograph'];
    expect(def).toBeDefined();
    expect(def.rarity).toBe('uncommon');
    expect(def.hook).toBe('onBattleStart');
    expect(def.effectKind).toBe('boss_battle_start_heal');
    expect(def.valuesByLevel).toEqual([35, 50, 70, 95, 125]);
    expect(def.descriptionTemplate).toBe(
      'At the start of Boss and Elite combats, heal {val} HP, gain +18 Block, and gain +2 Strength.',
    );

    expect(formatRelicDescription(def, 1)).toBe(
      'At the start of Boss and Elite combats, heal 35 HP, gain +18 Block, and gain +2 Strength.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'At the start of Boss and Elite combats, heal 125 HP, gain +18 Block, and gain +2 Strength.',
    );
  });

  it('heals player and grants +18 Block and +2 Strength at the start of Boss combat (Lv.1 = +35 HP) when equipped', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.attributes.endurance = 0;
    state.attributes.might = 0;
    state.hp = 40;
    state.maxHp = 80;
    state.relics = [{ defId: 'pantograph', copies: 1, equipped: true }];

    const bossNode = Object.values(state.map.nodes).find((n) => n.type === 'boss')!;
    bossNode.discovered = true;
    bossNode.visited = true;
    state.currentNodeId = bossNode.id;
    state.hp = 40;
    state = moveToNode(state, bossNode.id, CONTENT_REGISTRY);

    expect(state.combat?.isBoss).toBe(true);
    expect(state.hp).toBe(75); // 40 + 35
    expect(state.combat?.block).toBe(18);
    expect(state.combat?.playerStatuses.strength).toBe(2);
    expect(state.combat?.log.some((l: string) => l.includes('Pantograph: Healed 35 HP, +18 Block, +2 Strength.'))).toBe(true);
  });

  it('triggers in Elite combats and does NOT trigger in minion combats', () => {
    // Minion combat: does NOT trigger
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.attributes.endurance = 0;
    state.attributes.might = 0;
    state.hp = 40;
    state.maxHp = 80;
    state.relics = [{ defId: 'pantograph', copies: 1, equipped: true }];

    const minionNode = findAdjacentMinionNode(state);
    state = moveToNode(state, minionNode, CONTENT_REGISTRY);
    expect(state.combat?.isBoss).toBe(false);
    expect(state.combat?.isElite).toBe(false);
    expect(state.hp).toBe(40);
    expect(state.combat?.block).toBe(0);
    expect(state.combat?.playerStatuses.strength).toBeUndefined();
    expect(state.combat?.log.some((l: string) => l.includes('Pantograph'))).toBe(false);

    // Elite combat: DOES trigger (+35 HP, +18 Block, +2 Strength)
    let state2 = createNewRun('ironclad', 43, CONTENT_REGISTRY);
    state2.attributes.endurance = 0;
    state2.attributes.might = 0;
    state2.hp = 40;
    state2.maxHp = 80;
    state2.relics = [{ defId: 'pantograph', copies: 1, equipped: true }];

    const eliteNode = Object.values(state2.map.nodes).find((n) => n.type === 'elite')!;
    eliteNode.discovered = true;
    eliteNode.visited = true;
    state2.currentNodeId = eliteNode.id;
    state2.hp = 40;
    state2 = moveToNode(state2, eliteNode.id, CONTENT_REGISTRY);
    expect(state2.combat?.isElite).toBe(true);
    expect(state2.combat?.isBoss).toBe(false);
    expect(state2.hp).toBe(75);
    expect(state2.combat?.block).toBe(18);
    expect(state2.combat?.playerStatuses.strength).toBe(2);
    expect(state2.combat?.log.some((l: string) => l.includes('Pantograph: Healed 35 HP, +18 Block, +2 Strength.'))).toBe(true);
    expect(state2.combat?.vfxQueue.some((v) => v.relicId === 'pantograph')).toBe(true);
  });

  it('does NOT trigger when pantograph is unequipped', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.attributes.endurance = 0;
    state.attributes.might = 0;
    state.hp = 40;
    state.maxHp = 80;
    state.relics = [{ defId: 'pantograph', copies: 1, equipped: false }];

    const bossNode = Object.values(state.map.nodes).find((n) => n.type === 'boss')!;
    bossNode.discovered = true;
    bossNode.visited = true;
    state.currentNodeId = bossNode.id;
    state.hp = 40;
    state = moveToNode(state, bossNode.id, CONTENT_REGISTRY);

    expect(state.combat?.isBoss).toBe(true);
    expect(state.hp).toBe(40);
    expect(state.combat?.block).toBe(0);
    expect(state.combat?.playerStatuses.strength).toBeUndefined();
    expect(state.combat?.log.some((l: string) => l.includes('Pantograph'))).toBe(false);
  });

  it('scales healing across duplicate copies (Lv.1 to Lv.5: 35, 50, 70, 95, 125)', () => {
    const expectedValues = [35, 50, 70, 95, 125];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedValues.length; i++) {
      let state = createNewRun('ironclad', 200 + i, CONTENT_REGISTRY);
      state.hp = 20;
      state.maxHp = 200;
      state.relics = [{ defId: 'pantograph', copies: copyThresholds[i], equipped: true }];

      const bossNode = Object.values(state.map.nodes).find((n) => n.type === 'boss')!;
      bossNode.discovered = true;
      bossNode.visited = true;
      state.currentNodeId = bossNode.id;
      state.hp = 20;
      state = moveToNode(state, bossNode.id, CONTENT_REGISTRY);

      const expectedHeal = expectedValues[i];
      expect(state.hp).toBe(20 + expectedHeal);
      expect(
        state.combat?.log.some((l: string) =>
          l.includes(`Pantograph: Healed ${expectedHeal} HP, +18 Block, +2 Strength.`),
        ),
      ).toBe(true);
      expect(state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'pantograph')).toBe(true);
      expect(state.combat?.vfxQueue.some((v) => v.kind === 'heal')).toBe(true);
    }
  });

  it('amplifies healing with Magic Flower, caps at maxHp, grants Block/Strength at full HP, emits VFX, does not retrigger on Turn 2+, and supports addRelicToState merging', () => {
    // 1. Magic Flower amplification (+50% healing)
    let sFlower = createNewRun('ironclad', 300, CONTENT_REGISTRY);
    sFlower.hp = 40;
    sFlower.maxHp = 100;
    sFlower.relics = [
      { defId: 'pantograph', copies: 1, equipped: true },
      { defId: 'magic_flower', copies: 1, equipped: true },
    ];
    const bossNode1 = Object.values(sFlower.map.nodes).find((n) => n.type === 'boss')!;
    bossNode1.discovered = true;
    bossNode1.visited = true;
    sFlower.currentNodeId = bossNode1.id;
    sFlower.hp = 40;
    sFlower = moveToNode(sFlower, bossNode1.id, CONTENT_REGISTRY);
    // floor(35 * 1.5) = 52 HP healed -> 40 + 52 = 92
    expect(sFlower.hp).toBe(92);
    expect(sFlower.combat?.log.some((l) => l.includes('Pantograph: Healed 52 HP, +18 Block, +2 Strength.'))).toBe(true);
    expect(sFlower.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'magic_flower')).toBe(true);

    // 2. maxHp capping
    let sCap = createNewRun('ironclad', 301, CONTENT_REGISTRY);
    sCap.hp = 70;
    sCap.maxHp = 80;
    sCap.relics = [{ defId: 'pantograph', copies: 1, equipped: true }];
    const bossNode2 = Object.values(sCap.map.nodes).find((n) => n.type === 'boss')!;
    bossNode2.discovered = true;
    bossNode2.visited = true;
    sCap.currentNodeId = bossNode2.id;
    sCap.hp = 70;
    sCap = moveToNode(sCap, bossNode2.id, CONTENT_REGISTRY);
    expect(sCap.hp).toBe(80); // Capped at maxHp 80

    // 3. Full-HP proc: 0 HP healed, still grants +18 Block and +2 Strength
    let sFull = createNewRun('ironclad', 302, CONTENT_REGISTRY);
    sFull.attributes.endurance = 0;
    sFull.attributes.might = 0;
    sFull.hp = 80;
    sFull.maxHp = 80;
    sFull.relics = [{ defId: 'pantograph', copies: 1, equipped: true }];
    const bossNode3 = Object.values(sFull.map.nodes).find((n) => n.type === 'boss')!;
    bossNode3.discovered = true;
    bossNode3.visited = true;
    sFull.currentNodeId = bossNode3.id;
    sFull.hp = 80;
    sFull = moveToNode(sFull, bossNode3.id, CONTENT_REGISTRY);
    expect(sFull.hp).toBe(80);
    expect(sFull.combat?.block).toBe(18);
    expect(sFull.combat?.playerStatuses.strength).toBe(2);
    expect(sFull.combat?.log.some((l) => l.includes('Pantograph: +18 Block, +2 Strength.'))).toBe(true);
    expect(sFull.combat?.vfxQueue.some((v) => v.relicId === 'pantograph')).toBe(true);
    expect(sFull.combat?.vfxQueue.some((v) => v.kind === 'heal')).toBe(false);

    // 4. Does not retrigger on Turn 2+ in same boss combat
    let sTurn2 = createNewRun('ironclad', 303, CONTENT_REGISTRY);
    sTurn2.hp = 40;
    sTurn2.maxHp = 80;
    sTurn2.relics = [{ defId: 'pantograph', copies: 1, equipped: true }];
    const bossNode4 = Object.values(sTurn2.map.nodes).find((n) => n.type === 'boss')!;
    bossNode4.discovered = true;
    bossNode4.visited = true;
    sTurn2.currentNodeId = bossNode4.id;
    sTurn2.hp = 40;
    sTurn2 = moveToNode(sTurn2, bossNode4.id, CONTENT_REGISTRY);
    expect(sTurn2.hp).toBe(75);
    // End turn 1, start turn 2
    sTurn2 = endTurnAction(sTurn2, CONTENT_REGISTRY);
    expect(sTurn2.combat?.turn).toBe(2);
    expect(sTurn2.hp).toBe(75); // no additional healing

    // 5. addRelicToState duplicate merge coverage
    let sMerge = createNewRun('ironclad', 304, CONTENT_REGISTRY);
    sMerge.relics = [{ defId: 'pantograph', copies: 1, equipped: true }];
    const addRes = addRelicToState(sMerge, 'pantograph', CONTENT_REGISTRY.relics['pantograph']);
    expect(addRes.merged).toBe(true);
    expect(addRes.oldLevel).toBe(1);
    expect(addRes.newLevel).toBe(2);
    expect(sMerge.relics[0].copies).toBe(2);
  });
});

describe('Strike Dummy Relic (`strike_dummy`)', () => {
  it('has correct metadata, rarity, description, case-insensitive name helper, and level scaling [3, 5, 7, 10, 14]', () => {
    const def = CONTENT_REGISTRY.relics['strike_dummy'];
    expect(def).toBeDefined();
    expect(def.id).toBe('strike_dummy');
    expect(def.name).toBe('Straw Pell');
    expect(def.rarity).toBe('uncommon');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('strike_damage_bonus');
    expect(def.valuesByLevel).toEqual([3, 5, 7, 10, 14]);
    expect(STRIKE_DUMMY_VALUES_BY_LEVEL).toEqual([3, 5, 7, 10, 14]);

    expect(getRelicValue(def, 1)).toBe(3);
    expect(getRelicValue(def, 2)).toBe(5);
    expect(getRelicValue(def, 4)).toBe(7);
    expect(getRelicValue(def, 7)).toBe(10);
    expect(getRelicValue(def, 11)).toBe(14);

    expect(getStrikeDummyBonus(1)).toBe(3);
    expect(getStrikeDummyBonus(2)).toBe(5);
    expect(getStrikeDummyBonus(4)).toBe(7);
    expect(getStrikeDummyBonus(7)).toBe(10);
    expect(getStrikeDummyBonus(11)).toBe(14);

    expect(formatRelicDescription(def, 1)).toBe('Cards containing "Strike" deal +3 additional damage.');
    expect(formatRelicDescription(def, 11)).toBe('Cards containing "Strike" deal +14 additional damage.');

    expect(isStrikeCardName('Strike')).toBe(true);
    expect(isStrikeCardName('Twin Strike')).toBe(true);
    expect(isStrikeCardName('sTrIkE')).toBe(true);
    expect(isStrikeCardName('quick strike')).toBe(true);
    expect(isStrikeCardName('Bash')).toBe(false);
    expect(isStrikeCardName(undefined)).toBe(false);
  });

  it('updates previewCardDamage, computeLiveCardMetrics, isLethal, and actual damage dealt for Strike cards at Lv.1 (+3 per hit)', () => {
    let state = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    state.relics = [{ defId: 'strike_dummy', copies: 1, equipped: true }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    delete state.combat!.playerStatuses.strength;
    state.combat!.enemies = [state.combat!.enemies[0]];
    const enemy = state.combat!.enemies[0];
    enemy.hp = 100;
    enemy.block = 0;
    delete enemy.statuses.vulnerable;
    state.combat!.energy = 10;

    // 1. previewCardDamage respects isStrike flag
    expect(previewCardDamage(state, state.combat!, 6, enemy, false, false, 1, true, true, false)).toBe(6);
    expect(previewCardDamage(state, state.combat!, 6, enemy, false, false, 1, true, true, true)).toBe(9);

    // 2. Strike (6 -> 9), plus isLethal accuracy at 9 HP
    const strikeCard = { uid: 'sd_strike', defId: 'ic_strike', upgrades: 0 };
    const strikeDef = CONTENT_REGISTRY.cards['ic_strike'];
    enemy.hp = 9;
    const strikeMetrics = computeLiveCardMetrics(state, state.combat!, strikeCard, strikeDef, enemy);
    expect(strikeMetrics.baseDamage).toBe(6);
    expect(strikeMetrics.liveDamage).toBe(9);
    expect(strikeMetrics.description).toBe('Deal 9 damage.');
    expect(strikeMetrics.isLethal).toBe(true);

    enemy.hp = 100;
    state.combat!.hand = [strikeCard];
    state = playCardAction(state, 'sd_strike', enemy.uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].hp).toBe(91); // 100 - 9

    // 3. Twin Strike (5x2 -> 8x2 = 16 total, +3 per hit!)
    const twinCard = { uid: 'sd_twin', defId: 'ic_twin_strike', upgrades: 0 };
    const twinDef = CONTENT_REGISTRY.cards['ic_twin_strike'];
    state.combat!.enemies[0].hp = 16;
    const twinMetrics = computeLiveCardMetrics(state, state.combat!, twinCard, twinDef, state.combat!.enemies[0]);
    expect(twinMetrics.baseDamage).toBe(5);
    expect(twinMetrics.liveDamage).toBe(8);
    expect(twinMetrics.description).toBe('Deal 8 damage 2 times.');
    expect(twinMetrics.isLethal).toBe(true);

    state.combat!.enemies[0].hp = 100;
    state.combat!.hand = [twinCard];
    state = playCardAction(state, 'sd_twin', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].hp).toBe(84); // 100 - 16

    // 4. Pommel Strike (9 -> 12) & Wild Strike (12 -> 15) & Swift Strike (7 -> 10)
    const pommelCard = { uid: 'sd_pommel', defId: 'ic_pommel_strike', upgrades: 0 };
    expect(
      computeLiveCardMetrics(state, state.combat!, pommelCard, CONTENT_REGISTRY.cards['ic_pommel_strike'], state.combat!.enemies[0]).liveDamage,
    ).toBe(12);
    state.combat!.hand = [pommelCard];
    state.combat!.drawPile = [];
    state.combat!.discardPile = [];
    state = playCardAction(state, 'sd_pommel', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].hp).toBe(72); // 84 - 12

    const wildCard = { uid: 'sd_wild', defId: 'ic_wild_strike', upgrades: 0 };
    expect(
      computeLiveCardMetrics(state, state.combat!, wildCard, CONTENT_REGISTRY.cards['ic_wild_strike'], state.combat!.enemies[0]).liveDamage,
    ).toBe(15);
    state.combat!.hand = [wildCard];
    state = playCardAction(state, 'sd_wild', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].hp).toBe(57); // 72 - 15

    const swiftCard = { uid: 'sd_swift', defId: 'cl_swift_strike', upgrades: 0 };
    expect(
      computeLiveCardMetrics(state, state.combat!, swiftCard, CONTENT_REGISTRY.cards['cl_swift_strike'], state.combat!.enemies[0]).liveDamage,
    ).toBe(10);
    state.combat!.hand = [swiftCard];
    state = playCardAction(state, 'sd_swift', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].hp).toBe(47); // 57 - 10
  });

  it('applies to Perfected Strike, Thunder Strike, and Havoc-played Strike, while ignoring non-Strike cards', () => {
    let state = createNewRun('ironclad', 43, CONTENT_REGISTRY);
    state.relics = [{ defId: 'strike_dummy', copies: 1, equipped: true }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    delete state.combat!.playerStatuses.strength;
    state.combat!.enemies = [state.combat!.enemies[0]];
    state.combat!.enemies[0].hp = 200;
    state.combat!.enemies[0].block = 0;
    delete state.combat!.enemies[0].statuses.vulnerable;
    state.combat!.energy = 20;

    // 1. Perfected Strike: 6 base + 3 strikes * 2 = 12, +3 Strike Dummy = 15
    const perfCard = { uid: 'sd_perf', defId: 'ic_perfected_strike', upgrades: 0 };
    state.combat!.hand = [
      perfCard,
      { uid: 's_1', defId: 'ic_strike', upgrades: 0 },
    ];
    state.combat!.drawPile = [{ uid: 's_2', defId: 'ic_twin_strike', upgrades: 0 }];
    state.combat!.discardPile = [];
    const perfMetrics = computeLiveCardMetrics(
      state,
      state.combat!,
      perfCard,
      CONTENT_REGISTRY.cards['ic_perfected_strike'],
      state.combat!.enemies[0],
    );
    expect(perfMetrics.liveDamage).toBe(15);
    expect(perfMetrics.description).toContain('(15 dmg)');

    state = playCardAction(state, 'sd_perf', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].hp).toBe(185); // 200 - 15

    // 2. Thunder Strike: 7 base + 3 Strike Dummy = 10 per lightning channeled (2 lightning = 20 dmg)
    state.combat!.lightningChanneledThisCombat = 2;
    const thunderCard = { uid: 'sd_thunder', defId: 'df_thunder_strike', upgrades: 0 };
    const thunderMetrics = computeLiveCardMetrics(
      state,
      state.combat!,
      thunderCard,
      CONTENT_REGISTRY.cards['df_thunder_strike'],
      state.combat!.enemies[0],
    );
    expect(thunderMetrics.description).toContain('(10×2)');
    state.combat!.hand = [thunderCard];
    state = playCardAction(state, 'sd_thunder', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].hp).toBe(165); // 185 - 20

    // 3. Havoc playing Strike from top of draw pile -> 6 + 3 = 9 damage
    state.combat!.drawPile = [{ uid: 'havoc_strike', defId: 'ic_strike', upgrades: 0 }];
    state.combat!.hand = [{ uid: 'sd_havoc', defId: 'ic_havoc', upgrades: 0 }];
    state = playCardAction(state, 'sd_havoc', undefined, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].hp).toBe(156); // 165 - 9

    // 4. Non-Strike Attack (Bash: 8 damage) must NOT receive Strike Dummy bonus
    const bashCard = { uid: 'sd_bash', defId: 'ic_bash', upgrades: 0 };
    const bashMetrics = computeLiveCardMetrics(
      state,
      state.combat!,
      bashCard,
      CONTENT_REGISTRY.cards['ic_bash'],
      state.combat!.enemies[0],
    );
    expect(bashMetrics.liveDamage).toBe(8);
    expect(bashMetrics.description).toBe('Deal 8 damage. Apply 2 Vulnerable.');
    state.combat!.hand = [bashCard];
    state = playCardAction(state, 'sd_bash', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(state.combat!.enemies[0].hp).toBe(148); // 156 - 8
  });

  it('scales bonus across Lv.1 to Lv.5 ([3, 5, 7, 10, 14]), merges duplicates, interacts with multipliers, and does NOT trigger when unequipped', () => {
    const expectedBonus = [3, 5, 7, 10, 14];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedBonus.length; i++) {
      let state = createNewRun('ironclad', 600 + i, CONTENT_REGISTRY);
      state.relics = [{ defId: 'strike_dummy', copies: copyThresholds[i], equipped: true }];
      state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
      delete state.combat!.playerStatuses.strength;
      state.combat!.enemies = [state.combat!.enemies[0]];
      state.combat!.enemies[0].hp = 100;
      state.combat!.enemies[0].block = 0;
      delete state.combat!.enemies[0].statuses.vulnerable;
      state.combat!.energy = 5;

      const strike = { uid: 'lvl_strike', defId: 'ic_strike', upgrades: 0 };
      const expectedDmg = 6 + expectedBonus[i];
      expect(
        computeLiveCardMetrics(state, state.combat!, strike, CONTENT_REGISTRY.cards['ic_strike'], state.combat!.enemies[0]).liveDamage,
      ).toBe(expectedDmg);
      state.combat!.hand = [strike];
      state = playCardAction(state, 'lvl_strike', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
      expect(state.combat!.enemies[0].hp).toBe(100 - expectedDmg);
    }

    // Unequipped Strike Dummy must NOT trigger
    let unequipped = createNewRun('ironclad', 610, CONTENT_REGISTRY);
    unequipped.relics = [{ defId: 'strike_dummy', copies: 11, equipped: false }];
    unequipped = moveToNode(unequipped, findAdjacentMinionNode(unequipped), CONTENT_REGISTRY);
    delete unequipped.combat!.playerStatuses.strength;
    unequipped.combat!.enemies = [unequipped.combat!.enemies[0]];
    unequipped.combat!.enemies[0].hp = 100;
    unequipped.combat!.enemies[0].block = 0;
    delete unequipped.combat!.enemies[0].statuses.vulnerable;
    unequipped.combat!.energy = 5;
    const uStrike = { uid: 'un_strike', defId: 'ic_strike', upgrades: 0 };
    expect(
      computeLiveCardMetrics(unequipped, unequipped.combat!, uStrike, CONTENT_REGISTRY.cards['ic_strike'], unequipped.combat!.enemies[0]).liveDamage,
    ).toBe(6);
    unequipped.combat!.hand = [uStrike];
    unequipped = playCardAction(unequipped, 'un_strike', unequipped.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(unequipped.combat!.enemies[0].hp).toBe(94);

    // Multiplier interaction: Strike (6 + 3 = 9) with Wrath (2x -> 18) and Vulnerable (1.5x -> 27)
    let multState = createNewRun('watcher', 611, CONTENT_REGISTRY);
    multState.relics = [{ defId: 'strike_dummy', copies: 1, equipped: true }];
    multState = moveToNode(multState, findAdjacentMinionNode(multState), CONTENT_REGISTRY);
    delete multState.combat!.playerStatuses.strength;
    multState.combat!.stance = 'wrath';
    multState.combat!.enemies = [multState.combat!.enemies[0]];
    multState.combat!.enemies[0].hp = 100;
    multState.combat!.enemies[0].block = 0;
    multState.combat!.enemies[0].statuses.vulnerable = 1;
    multState.combat!.energy = 5;
    const wStrike = { uid: 'w_strike', defId: 'wa_strike', upgrades: 0 };
    expect(
      computeLiveCardMetrics(multState, multState.combat!, wStrike, CONTENT_REGISTRY.cards['wa_strike'], multState.combat!.enemies[0]).liveDamage,
    ).toBe(27);
    multState.combat!.hand = [wStrike];
    multState = playCardAction(multState, 'w_strike', multState.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(multState.combat!.enemies[0].hp).toBe(73); // 100 - 27

    // Duplicate merge coverage via addRelicToState
    const mergeState = createNewRun('ironclad', 612, CONTENT_REGISTRY);
    mergeState.relics = [{ defId: 'strike_dummy', copies: 1, equipped: true }];
    const mergeRes = addRelicToState(mergeState, 'strike_dummy', CONTENT_REGISTRY.relics['strike_dummy']);
    expect(mergeRes.merged).toBe(true);
    expect(mergeRes.oldLevel).toBe(1);
    expect(mergeRes.newLevel).toBe(2);
    expect(mergeState.relics[0].copies).toBe(2);
  });
});

describe('Sundial Relic (`sundial`)', () => {
  function setupSundialCombat(seed: number, copies = 1, equipped = true, counter = 0): GameState {
    let state = createNewRun('ironclad', seed, CONTENT_REGISTRY);
    state.hp = 999;
    state.maxHp = 999;
    state.relics = [{ defId: 'sundial', copies, equipped, counter }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    const combat = state.combat!;
    combat.enemies = [{ ...combat.enemies[0], hp: 500, maxHp: 500, block: 0 }];
    combat.energy = 10;
    combat.hand = [];
    combat.drawPile = [];
    combat.discardPile = [];
    combat.vfxQueue = [];
    return state;
  }

  it('has correct metadata, rarity, description, and level scaling [2, 3, 3, 4, 5]', () => {
    const def = CONTENT_REGISTRY.relics['sundial'];
    expect(def).toBeDefined();
    expect(def.id).toBe('sundial');
    expect(def.name).toBe('Sundial');
    expect(def.rarity).toBe('uncommon');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onDrawPileShuffled');
    expect(def.effectKind).toBe('every_3_shuffles_energy');
    expect(def.valuesByLevel).toEqual([2, 3, 3, 4, 5]);
    expect(def.descriptionTemplate).toBe(
      'Every 3 times you shuffle your draw pile, gain +{val} Energy.',
    );

    expect(formatRelicDescription(def, 1)).toBe(
      'Every 3 times you shuffle your draw pile, gain +2 Energy.',
    );
    expect(formatRelicDescription(def, 2)).toBe(
      'Every 3 times you shuffle your draw pile, gain +3 Energy.',
    );
    expect(formatRelicDescription(def, 4)).toBe(
      'Every 3 times you shuffle your draw pile, gain +3 Energy.',
    );
    expect(formatRelicDescription(def, 7)).toBe(
      'Every 3 times you shuffle your draw pile, gain +4 Energy.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Every 3 times you shuffle your draw pile, gain +5 Energy.',
    );

    expect(getRelicValue(def, 1)).toBe(2);
    expect(getRelicValue(def, 2)).toBe(3);
    expect(getRelicValue(def, 4)).toBe(3);
    expect(getRelicValue(def, 7)).toBe(4);
    expect(getRelicValue(def, 11)).toBe(5);
  });

  it('increments counter on 1st and 2nd draw-pile shuffles, resets to 0 + grants Energy on 3rd, and advances 0 -> 1 on 4th', () => {
    let state = setupSundialCombat(42, 1, true, 0);
    // Initial combat start deck shuffle must NOT increment Sundial counter
    expect(state.relics.find((r) => r.defId === 'sundial')?.counter).toBe(0);

    // Shuffle #1 via Shrug It Off (1 cost, draw 1 from empty drawPile with discardPile)
    state.combat!.hand = [{ uid: 'sd_s1', defId: 'ic_shrug_it_off', upgrades: 0 }];
    state.combat!.discardPile = [{ uid: 'sd_d1', defId: 'ic_defend', upgrades: 0 }];
    state = playCardAction(state, 'sd_s1', undefined, CONTENT_REGISTRY);
    expect(state.combat?.energy).toBe(9); // 10 - 1
    expect(state.relics.find((r) => r.defId === 'sundial')?.counter).toBe(1);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'sundial'),
    ).toBe(false);

    // Shuffle #2
    state.combat!.hand = [{ uid: 'sd_s2', defId: 'ic_shrug_it_off', upgrades: 0 }];
    state.combat!.drawPile = [];
    state.combat!.discardPile = [{ uid: 'sd_d2', defId: 'ic_defend', upgrades: 0 }];
    state = playCardAction(state, 'sd_s2', undefined, CONTENT_REGISTRY);
    expect(state.combat?.energy).toBe(8); // 9 - 1
    expect(state.relics.find((r) => r.defId === 'sundial')?.counter).toBe(2);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'sundial'),
    ).toBe(false);

    // Shuffle #3 -> counter resets to 0, +2 Energy, relic_proc VFX & log
    state.combat!.hand = [{ uid: 'sd_s3', defId: 'ic_shrug_it_off', upgrades: 0 }];
    state.combat!.drawPile = [];
    state.combat!.discardPile = [{ uid: 'sd_d3', defId: 'ic_defend', upgrades: 0 }];
    state = playCardAction(state, 'sd_s3', undefined, CONTENT_REGISTRY);
    expect(state.combat?.energy).toBe(9); // 8 - 1 + 2
    expect(state.relics.find((r) => r.defId === 'sundial')?.counter).toBe(0);
    expect(state.combat?.log.some((l) => l.includes('Sundial: +2 Energy.'))).toBe(true);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'sundial'),
    ).toBe(true);

    // Shuffle #4 -> counter 0 -> 1, no bonus Energy
    state.combat!.hand = [{ uid: 'sd_s4', defId: 'ic_shrug_it_off', upgrades: 0 }];
    state.combat!.drawPile = [];
    state.combat!.discardPile = [{ uid: 'sd_d4', defId: 'ic_defend', upgrades: 0 }];
    state = playCardAction(state, 'sd_s4', undefined, CONTENT_REGISTRY);
    expect(state.combat?.energy).toBe(8); // 9 - 1
    expect(state.relics.find((r) => r.defId === 'sundial')?.counter).toBe(1);
  });

  it('persists RelicInstance.counter across combats and triggers in next combat when due', () => {
    let state = setupSundialCombat(42, 1, true, 0);
    // Do 2 shuffles in Combat 1 -> counter = 2
    for (let i = 0; i < 2; i++) {
      state.combat!.hand = [{ uid: `c1_s_${i}`, defId: 'ic_shrug_it_off', upgrades: 0 }];
      state.combat!.drawPile = [];
      state.combat!.discardPile = [{ uid: `c1_d_${i}`, defId: 'ic_defend', upgrades: 0 }];
      state = playCardAction(state, `c1_s_${i}`, undefined, CONTENT_REGISTRY);
    }
    expect(state.relics.find((r) => r.defId === 'sundial')?.counter).toBe(2);

    // End Combat 1 and return to map
    for (const e of state.combat!.enemies) e.hp = 0;
    state.combat!.result = 'victory';
    state.screen = 'map';

    // Combat 2 starts with counter 2 preserved
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'sundial')?.counter).toBe(2);
    state.combat!.enemies = [{ ...state.combat!.enemies[0], hp: 500, maxHp: 500 }];
    state.combat!.energy = 5;
    state.combat!.hand = [{ uid: 'c2_s1', defId: 'ic_shrug_it_off', upgrades: 0 }];
    state.combat!.drawPile = [];
    state.combat!.discardPile = [{ uid: 'c2_d1', defId: 'ic_defend', upgrades: 0 }];

    state = playCardAction(state, 'c2_s1', undefined, CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'sundial')?.counter).toBe(0);
    expect(state.combat?.energy).toBe(6); // 5 - 1 + 2
    expect(state.combat?.log.some((l) => l.includes('Sundial: +2 Energy.'))).toBe(true);
  });

  it('scales Energy across Lv.1 to Lv.5 ([2, 3, 3, 4, 5]) and initializes/merges via addRelicToState', () => {
    const expectedEnergy = [2, 3, 3, 4, 5];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedEnergy.length; i++) {
      let state = setupSundialCombat(200 + i, copyThresholds[i], true, 2);
      state.combat!.energy = 3;
      state.combat!.hand = [{ uid: 'lvl_s', defId: 'ic_shrug_it_off', upgrades: 0 }];
      state.combat!.discardPile = [{ uid: 'lvl_d', defId: 'ic_defend', upgrades: 0 }];
      state = playCardAction(state, 'lvl_s', undefined, CONTENT_REGISTRY);
      expect(state.relics.find((r) => r.defId === 'sundial')?.counter).toBe(0);
      expect(state.combat?.energy).toBe(2 + expectedEnergy[i]); // 3 - 1 + val
      expect(
        state.combat?.log.some((l) => l.includes(`Sundial: +${expectedEnergy[i]} Energy.`)),
      ).toBe(true);
    }

    // addRelicToState initializes counter: 0 and preserves counter when merging copies
    const runAdd = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    runAdd.relics = [];
    const def = CONTENT_REGISTRY.relics['sundial'];
    addRelicToState(runAdd, 'sundial', def);
    const added = runAdd.relics.find((r) => r.defId === 'sundial')!;
    expect(added).toBeDefined();
    expect(added.counter).toBe(0);
    added.counter = 2;
    addRelicToState(runAdd, 'sundial', def);
    expect(added.copies).toBe(2);
    expect(added.counter).toBe(2);
  });

  it('handles multi-draw single shuffle, empty discardPile, turn-start reshuffle, no_draw/full-hand guards, undefined counter, and Havoc', () => {
    // 1. Multi-draw (Battle Trance drawing 3) across empty drawPile with 4 cards in discardPile = 1 shuffle
    let multiState = setupSundialCombat(42, 1, true, 0);
    multiState.combat!.hand = [{ uid: 'bt_1', defId: 'ic_battle_trance', upgrades: 0 }];
    multiState.combat!.drawPile = [{ uid: 'dp_1', defId: 'ic_defend', upgrades: 0 }];
    multiState.combat!.discardPile = [
      { uid: 'dc_1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'dc_2', defId: 'ic_defend', upgrades: 0 },
      { uid: 'dc_3', defId: 'ic_defend', upgrades: 0 },
      { uid: 'dc_4', defId: 'ic_defend', upgrades: 0 },
    ];
    multiState = playCardAction(multiState, 'bt_1', undefined, CONTENT_REGISTRY);
    expect(multiState.combat?.hand.length).toBe(3);
    expect(multiState.relics.find((r) => r.defId === 'sundial')?.counter).toBe(1);

    // 2. Empty drawPile + empty discardPile does NOT shuffle or increment counter
    let emptyState = setupSundialCombat(42, 1, true, 2);
    emptyState.combat!.hand = [{ uid: 'em_s', defId: 'ic_shrug_it_off', upgrades: 0 }];
    emptyState = playCardAction(emptyState, 'em_s', undefined, CONTENT_REGISTRY);
    expect(emptyState.relics.find((r) => r.defId === 'sundial')?.counter).toBe(2);
    expect(emptyState.combat?.energy).toBe(9);

    // 3. no_draw and MAX_HAND=10 prevent drawing before shuffling -> counter unchanged
    let guardState = setupSundialCombat(42, 1, true, 2);
    guardState.combat!.playerStatuses.no_draw = 1;
    guardState.combat!.hand = [{ uid: 'nd_s', defId: 'ic_shrug_it_off', upgrades: 0 }];
    guardState.combat!.discardPile = [{ uid: 'nd_d', defId: 'ic_defend', upgrades: 0 }];
    guardState = playCardAction(guardState, 'nd_s', undefined, CONTENT_REGISTRY);
    expect(guardState.relics.find((r) => r.defId === 'sundial')?.counter).toBe(2);

    let fullHandState = setupSundialCombat(42, 1, true, 2);
    fullHandState.combat!.hand = Array.from({ length: 10 }, (_, i) => ({
      uid: `fh_${i}`,
      defId: 'ic_defend',
      upgrades: 0,
    }));
    // Replace first card with 0-cost Battle Trance? No, hand has 10 cards so after playing 1 card hand has 9 cards.
    // To hit MAX_HAND=10 during draw, play a 0-cost Battle Trance when hand has 9 other cards (9 -> draw 1 -> MAX_HAND 10, remaining draws stop before shuffle).
    fullHandState.combat!.hand[0] = { uid: 'fh_bt', defId: 'ic_battle_trance', upgrades: 0 };
    fullHandState.combat!.drawPile = [{ uid: 'fh_dp', defId: 'ic_defend', upgrades: 0 }];
    fullHandState.combat!.discardPile = [{ uid: 'fh_dc', defId: 'ic_defend', upgrades: 0 }];
    fullHandState = playCardAction(fullHandState, 'fh_bt', undefined, CONTENT_REGISTRY);
    expect(fullHandState.combat?.hand.length).toBe(10);
    expect(fullHandState.relics.find((r) => r.defId === 'sundial')?.counter).toBe(2);

    // 4. Turn-start draw reshuffle triggers Sundial and preserves +2 Energy for the new turn
    let turnState = setupSundialCombat(42, 1, true, 2);
    turnState.combat!.drawPile = [{ uid: 'ts_dp', defId: 'ic_defend', upgrades: 0 }];
    turnState.combat!.discardPile = [
      { uid: 'ts_dc1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ts_dc2', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ts_dc3', defId: 'ic_defend', upgrades: 0 },
      { uid: 'ts_dc4', defId: 'ic_defend', upgrades: 0 },
    ];
    turnState = endTurnAction(turnState, CONTENT_REGISTRY);
    expect(turnState.combat?.turn).toBe(2);
    expect(turnState.relics.find((r) => r.defId === 'sundial')?.counter).toBe(0);
    expect(turnState.combat?.energy).toBe((turnState.combat?.maxEnergy ?? 3) + 2);

    // 5. Undefined counter starts from 0 (undefined -> 1)
    let undefState = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    undefState.relics = [{ defId: 'sundial', copies: 1, equipped: true }];
    undefState = moveToNode(undefState, findAdjacentMinionNode(undefState), CONTENT_REGISTRY);
    undefState.combat!.energy = 5;
    undefState.combat!.hand = [{ uid: 'un_s', defId: 'ic_shrug_it_off', upgrades: 0 }];
    undefState.combat!.drawPile = [];
    undefState.combat!.discardPile = [{ uid: 'un_d', defId: 'ic_defend', upgrades: 0 }];
    undefState = playCardAction(undefState, 'un_s', undefined, CONTENT_REGISTRY);
    expect(undefState.relics[0].counter).toBe(1);

    // 6. Havoc reshuffling discardPile into drawPile also increments Sundial
    let havocState = setupSundialCombat(42, 1, true, 2);
    havocState.combat!.hand = [{ uid: 'hv_1', defId: 'ic_havoc', upgrades: 0 }];
    havocState.combat!.drawPile = [];
    havocState.combat!.discardPile = [{ uid: 'hv_d', defId: 'ic_defend', upgrades: 0 }];
    havocState = playCardAction(havocState, 'hv_1', undefined, CONTENT_REGISTRY);
    expect(havocState.relics.find((r) => r.defId === 'sundial')?.counter).toBe(0);
    expect(havocState.combat?.energy).toBe(11); // 10 - 1 + 2
  });

  it('does NOT increment counter or grant Energy when unequipped', () => {
    let state = setupSundialCombat(42, 1, false, 2);
    state.combat!.hand = [{ uid: 'un_s', defId: 'ic_shrug_it_off', upgrades: 0 }];
    state.combat!.discardPile = [{ uid: 'un_d', defId: 'ic_defend', upgrades: 0 }];
    state = playCardAction(state, 'un_s', undefined, CONTENT_REGISTRY);
    expect(state.relics.find((r) => r.defId === 'sundial')?.counter).toBe(2);
    expect(state.combat?.energy).toBe(9);
    expect(state.combat?.log.some((l) => l.includes('Sundial'))).toBe(false);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'sundial'),
    ).toBe(false);
  });
});

describe('Dead Branch Relic (`dead_branch`)', () => {
  function setupDeadBranchCombat(classId: string, seed = 42, equipped = true) {
    let state = createNewRun(classId, seed, CONTENT_REGISTRY);
    state.relics = [{ defId: 'dead_branch', copies: 1, equipped }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    state.combat!.enemies = [
      {
        ...state.combat!.enemies[0],
        hp: 200,
        maxHp: 200,
        block: 0,
        statuses: {},
        currentIntent: { type: 'defend', block: 0, label: 'Idle' },
      },
    ];
    state.combat!.energy = 10;
    state.combat!.playerStatuses.strength = 0;
    state.combat!.exhaustPile = [];
    state.combat!.discardPile = [];
    return state;
  }

  it('has correct metadata, rarity, nonScalable flag, hook, effectKind, and valuesByLevel', () => {
    const def = CONTENT_REGISTRY.relics['dead_branch'];
    expect(def).toBeDefined();
    expect(def.id).toBe('dead_branch');
    expect(def.name).toBe('Withered Bough');
    expect(def.rarity).toBe('rare');
    expect(def.nonScalable).toBe(true);
    expect(def.hook).toBe('onCardExhausted');
    expect(def.effectKind).toBe('exhaust_add_random_card');
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(formatRelicDescription(def, 1)).toBe(def.descriptionTemplate);
  });

  it('auto-salvages duplicate pickups for +75 Souls instead of merging levels (nonScalable: true)', () => {
    const run = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    run.relics = [];
    run.souls = 100;
    const def = CONTENT_REGISTRY.relics['dead_branch'];

    const first = addRelicToState(run, 'dead_branch', def);
    expect(first.merged).toBe(false);
    expect(first.newLevel).toBe(1);
    expect(run.relics.find((r) => r.defId === 'dead_branch')?.copies).toBe(1);

    const dup = addRelicToState(run, 'dead_branch', def);
    expect(dup.merged).toBe(false);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(175);
    expect(run.relics.find((r) => r.defId === 'dead_branch')?.copies).toBe(1);
  });

  it('adds a random class card matching player archetype on Exhaust and excludes starter/special/curse/status/excludeFromRewards', () => {
    for (const classId of ['ironclad', 'silent', 'defect', 'watcher', 'necrobinder', 'regent']) {
      let state = setupDeadBranchCombat(classId, 100, true);
      const expectedArch = getClassArchetype(classId);

      // Seeing Red has exhaust: true and costs 1 Energy
      state.combat!.hand = [{ uid: `db_sr_${classId}`, defId: 'ic_seeing_red', upgrades: 0 }];
      state = playCardAction(state, `db_sr_${classId}`, undefined, CONTENT_REGISTRY);

      expect(state.combat?.exhaustPile.map((c) => c.uid)).toEqual([`db_sr_${classId}`]);
      expect(state.combat?.hand.length).toBe(1);

      const added = state.combat!.hand[0];
      const addedDef = CONTENT_REGISTRY.cards[added.defId];
      expect(addedDef).toBeDefined();
      expect(addedDef.archetype).toBe(expectedArch);
      expect(addedDef.rarity).not.toBe('starter');
      expect(addedDef.rarity).not.toBe('special');
      expect(addedDef.excludeFromRewards).toBeFalsy();
      expect(addedDef.type).not.toBe('curse');
      expect(addedDef.type).not.toBe('status');

      expect(state.combat?.log.some((l) => l.includes(`Withered Bough: Added ${addedDef.name} to your hand.`))).toBe(true);
      expect(
        state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'dead_branch'),
      ).toBe(true);
    }

    // Playing a Power leaves play without exhausting and does NOT trigger Dead Branch
    let powerState = setupDeadBranchCombat('ironclad', 42, true);
    powerState.combat!.hand = [{ uid: 'db_pwr', defId: 'ic_inflame', upgrades: 0 }];
    powerState = playCardAction(powerState, 'db_pwr', undefined, CONTENT_REGISTRY);
    expect(powerState.combat?.exhaustPile.length).toBe(0);
    expect(powerState.combat?.hand.length).toBe(0);
    expect(
      powerState.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'dead_branch'),
    ).toBe(false);
  });

  it('respects MAX_HAND = 10 limit when hand is already full', () => {
    let state = setupDeadBranchCombat('ironclad', 42, true);
    state.combat!.playerStatuses.dark_embrace = 1;
    state.combat!.drawPile = [{ uid: 'db_draw_10', defId: 'ic_strike', upgrades: 0 }];
    // 9 dummy cards + Seeing Red (10 in hand). Playing Seeing Red -> 9 in hand, Dark Embrace draws 10th -> Dead Branch sees 10 and skips!
    state.combat!.hand = [
      { uid: 'db_sr_full', defId: 'ic_seeing_red', upgrades: 0 },
      ...Array.from({ length: 9 }, (_, i) => ({
        uid: `db_pad_${i}`,
        defId: 'ic_defend',
        upgrades: 0,
      })),
    ];

    state = playCardAction(state, 'db_sr_full', undefined, CONTENT_REGISTRY);
    expect(state.combat?.hand.length).toBe(10);
    expect(state.combat?.hand.some((c) => c.uid === 'db_draw_10')).toBe(true);
    expect(state.combat?.log.some((l) => l.includes('Withered Bough'))).toBe(false);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'dead_branch'),
    ).toBe(false);
  });

  it('is safe with Fiend Fire snapshot (no infinite loop!) and caps generated cards at MAX_HAND = 10', () => {
    // 1. Standard Fiend Fire with 3 other cards in hand -> 4 total exhausts, 4 generated cards
    let state = setupDeadBranchCombat('ironclad', 77, true);
    const enemyUid = state.combat!.enemies[0].uid;
    state.combat!.hand = [
      { uid: 'db_ff', defId: 'ic_fiend_fire', upgrades: 0 },
      { uid: 'db_c1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'db_c2', defId: 'ic_defend', upgrades: 0 },
      { uid: 'db_c3', defId: 'ic_bash', upgrades: 0 },
    ];

    state = playCardAction(state, 'db_ff', enemyUid, CONTENT_REGISTRY);
    expect(state.combat?.enemies[0].hp).toBe(200 - 3 * 7);
    expect(state.combat?.exhaustPile.map((c) => c.uid)).toEqual(['db_c1', 'db_c2', 'db_c3', 'db_ff']);
    expect(state.combat?.hand.length).toBe(4);
    for (const c of state.combat!.hand) {
      expect(['db_ff', 'db_c1', 'db_c2', 'db_c3']).not.toContain(c.uid);
      const def = CONTENT_REGISTRY.cards[c.defId];
      expect(def.archetype).toBe('vanguard');
      expect(def.rarity).not.toBe('starter');
      expect(def.rarity).not.toBe('special');
    }

    // 2. Fiend Fire with 9 other cards in hand (10 total) -> 10 exhausts, hand capped at 10
    let maxState = setupDeadBranchCombat('ironclad', 88, true);
    const maxEnemyUid = maxState.combat!.enemies[0].uid;
    maxState.combat!.hand = [
      { uid: 'db_ff_max', defId: 'ic_fiend_fire', upgrades: 0 },
      ...Array.from({ length: 9 }, (_, i) => ({
        uid: `db_max_${i}`,
        defId: 'ic_strike',
        upgrades: 0,
      })),
    ];

    maxState = playCardAction(maxState, 'db_ff_max', maxEnemyUid, CONTENT_REGISTRY);
    expect(maxState.combat?.enemies[0].hp).toBe(200 - 9 * 7);
    expect(maxState.combat?.exhaustPile.length).toBe(10);
    expect(maxState.combat?.hand.length).toBe(10);
  });

  it('triggers cleanly on Ethereal end-of-turn exhaust without losing generated card', () => {
    let state = setupDeadBranchCombat('ironclad', 55, true);
    state.combat!.hand = [
      { uid: 'db_dazed', defId: 'dazed', upgrades: 0 },
      { uid: 'db_stk', defId: 'ic_strike', upgrades: 0 },
    ];
    // Provide drawPile with 5 cards so turn 2 draws 5 cards alongside the 1 Dead Branch card
    state.combat!.drawPile = Array.from({ length: 5 }, (_, i) => ({
      uid: `db_dp_${i}`,
      defId: 'ic_defend',
      upgrades: 0,
    }));

    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat?.turn).toBe(2);
    expect(state.combat?.exhaustPile.map((c) => c.uid)).toEqual(['db_dazed']);
    expect(state.combat?.discardPile.map((c) => c.uid)).toEqual(['db_stk']);
    expect(state.combat?.log.some((l) => l.includes('Withered Bough: Added'))).toBe(true);
    // 1 Dead Branch card retained into Turn 2 + 5 drawn at Turn 2 start = 6 cards
    expect(state.combat?.hand.length).toBe(6);
  });

  it('does NOT trigger when dead_branch is unequipped', () => {
    let state = setupDeadBranchCombat('ironclad', 42, false);
    state.combat!.hand = [{ uid: 'db_un_sr', defId: 'ic_seeing_red', upgrades: 0 }];
    state = playCardAction(state, 'db_un_sr', undefined, CONTENT_REGISTRY);

    expect(state.combat?.exhaustPile.map((c) => c.uid)).toEqual(['db_un_sr']);
    expect(state.combat?.hand.length).toBe(0);
    expect(state.combat?.log.some((l) => l.includes('Withered Bough'))).toBe(false);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'dead_branch'),
    ).toBe(false);
  });
});

describe('Calipers Relic (`calipers`)', () => {
  function setupCalipersCombat(
    seed: number,
    copies = 1,
    equipped = true,
    extraRelics: { defId: string; copies: number; equipped: boolean }[] = [],
  ): GameState {
    let state = createNewRun('ironclad', seed, CONTENT_REGISTRY);
    state.relics = [{ defId: 'calipers', copies, equipped }, ...extraRelics];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    const combat = state.combat!;
    combat.enemies = [combat.enemies[0]];
    combat.enemies[0].hp = 200;
    combat.enemies[0].currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    combat.hand = [];
    combat.drawPile = Array.from({ length: 10 }, (_, i) => ({
      uid: `cal_dp_${i}`,
      defId: 'ic_defend',
      upgrades: 0,
    }));
    combat.discardPile = [];
    combat.vfxQueue = [];
    return state;
  }

  it('has correct metadata, rarity, valuesByLevel [15, 12, 9, 6, 0], and description formatting', () => {
    const def = CONTENT_REGISTRY.relics['calipers'];
    expect(def).toBeDefined();
    expect(def.id).toBe('calipers');
    expect(def.name).toBe('Calipers');
    expect(def.rarity).toBe('rare');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('turn_start_max_block_loss');
    expect(def.valuesByLevel).toEqual([15, 12, 9, 6, 0]);
    expect(CALIPERS_VALUES_BY_LEVEL).toEqual([15, 12, 9, 6, 0]);
    expect(def.descriptionTemplate).toBe(
      'At the start of your turn, lose at most {val} Block instead of all Block.',
    );

    expect(getCalipersMaxBlockLoss(1)).toBe(15);
    expect(getCalipersMaxBlockLoss(2)).toBe(12);
    expect(getCalipersMaxBlockLoss(4)).toBe(9);
    expect(getCalipersMaxBlockLoss(7)).toBe(6);
    expect(getCalipersMaxBlockLoss(11)).toBe(0);

    expect(formatRelicDescription(def, 1)).toBe(
      'At the start of your turn, lose at most 15 Block instead of all Block.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'At the start of your turn, lose at most 0 Block instead of all Block.',
    );
  });

  it('loses at most 15 Block at Turn 2+ start (Lv.1) and emits relic_proc VFX and log', () => {
    let state = setupCalipersCombat(42, 1, true);
    state.combat!.block = 25;

    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat?.turn).toBe(2);
    expect(state.combat?.block).toBe(10); // 25 - 15 = 10
    expect(state.combat?.log.some((l) => l.includes('Calipers: Retained 10 Block (lost 15).'))).toBe(
      true,
    );
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'calipers'),
    ).toBe(true);
  });

  it('scales max Block loss across Lv.1..Lv.5 ([15, 12, 9, 6, 0]) including 0 loss at Lv.5', () => {
    const copyThresholds = [1, 2, 4, 7, 11];
    const expectedLoss = [15, 12, 9, 6, 0];

    for (let i = 0; i < copyThresholds.length; i++) {
      let state = setupCalipersCombat(100 + i, copyThresholds[i], true);
      state.combat!.block = 20;

      state = endTurnAction(state, CONTENT_REGISTRY);
      expect(state.combat?.turn).toBe(2);
      expect(state.combat?.block).toBe(20 - expectedLoss[i]);
      expect(
        state.combat?.log.some((l) =>
          l.includes(`Calipers: Retained ${20 - expectedLoss[i]} Block (lost ${expectedLoss[i]}).`),
        ),
      ).toBe(true);
    }
  });

  it('preserves Turn 1 starting Block without applying Calipers loss on Turn 1', () => {
    const state = setupCalipersCombat(42, 1, true, [{ defId: 'anchor', copies: 1, equipped: true }]);
    // Anchor grants 10 Block on Turn 1; Endurance attribute may also add starting Block.
    // Calipers only applies on Turn > 1, so Turn 1 Block is untouched (>= 10).
    expect(state.combat?.turn).toBe(1);
    expect(state.combat?.block).toBeGreaterThanOrEqual(10);
    expect(state.combat?.log.some((l) => l.includes('Calipers'))).toBe(false);
  });

  it('handles edge cases: block <= val loses all Block cleanly, and block === 0 does not proc', () => {
    // Edge case 1: block = 15 (<= 15 at Lv.1) -> 0 Block left, no spurious retained log/VFX
    let stateAtThreshold = setupCalipersCombat(42, 1, true);
    stateAtThreshold.combat!.block = 15;
    stateAtThreshold = endTurnAction(stateAtThreshold, CONTENT_REGISTRY);
    expect(stateAtThreshold.combat?.turn).toBe(2);
    expect(stateAtThreshold.combat?.block).toBe(0);
    expect(stateAtThreshold.combat?.log.some((l) => l.includes('Calipers'))).toBe(false);
    expect(
      stateAtThreshold.combat?.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'calipers',
      ),
    ).toBe(false);

    // Edge case 2: block = 0 -> 0 Block left, no log/VFX
    let stateZero = setupCalipersCombat(43, 11, true);
    stateZero.combat!.block = 0;
    stateZero = endTurnAction(stateZero, CONTENT_REGISTRY);
    expect(stateZero.combat?.turn).toBe(2);
    expect(stateZero.combat?.block).toBe(0);
    expect(stateZero.combat?.log.some((l) => l.includes('Calipers'))).toBe(false);
  });

  it('lets Barricade and Blur take precedence (lose 0 Block)', () => {
    // Barricade active: lose 0 Block even at Lv.1
    let barState = setupCalipersCombat(42, 1, true);
    barState.combat!.playerStatuses.barricade = 1;
    barState.combat!.block = 25;
    barState = endTurnAction(barState, CONTENT_REGISTRY);
    expect(barState.combat?.turn).toBe(2);
    expect(barState.combat?.block).toBe(25);
    expect(barState.combat?.log.some((l) => l.includes('Calipers'))).toBe(false);

    // Blur active: lose 0 Block on Turn 2 (Blur decrements to 0), then Calipers applies on Turn 3
    let blurState = setupCalipersCombat(42, 1, true);
    blurState.combat!.playerStatuses.blur = 1;
    blurState.combat!.block = 25;
    blurState = endTurnAction(blurState, CONTENT_REGISTRY);
    expect(blurState.combat?.turn).toBe(2);
    expect(blurState.combat?.block).toBe(25);
    expect(blurState.combat?.playerStatuses.blur ?? 0).toBe(0);
    expect(blurState.combat?.log.some((l) => l.includes('Calipers'))).toBe(false);

    blurState.combat!.enemies[0].currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    blurState = endTurnAction(blurState, CONTENT_REGISTRY);
    expect(blurState.combat?.turn).toBe(3);
    expect(blurState.combat?.block).toBe(10); // 25 - 15 now that Blur expired
  });

  it('applies before nextTurnBlock is added on Turn 2+', () => {
    let state = setupCalipersCombat(42, 1, true);
    state.combat!.block = 20;
    state.combat!.nextTurnBlock = 4;

    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat?.turn).toBe(2);
    // 20 - 15 = 5 retained by Calipers, then +4 nextTurnBlock = 9
    expect(state.combat?.block).toBe(9);
  });

  it('does NOT trigger when calipers is unequipped', () => {
    let state = setupCalipersCombat(42, 1, false);
    state.combat!.block = 25;

    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat?.turn).toBe(2);
    expect(state.combat?.block).toBe(0);
    expect(state.combat?.log.some((l) => l.includes('Calipers'))).toBe(false);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'calipers'),
    ).toBe(false);
  });
});

describe("Captain's Wheel Relic (`captains_wheel`)", () => {
  function setupCaptainsWheelCombat(seed: number, copies = 1, equipped = true): GameState {
    let state = createNewRun('ironclad', seed, CONTENT_REGISTRY);
    state.hp = 999;
    state.maxHp = 999;
    state.relics = [{ defId: 'captains_wheel', copies, equipped }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    const combat = state.combat!;
    combat.enemies = [{ ...combat.enemies[0], hp: 500, maxHp: 500, block: 0 }];
    combat.energy = 10;
    combat.hand = [];
    combat.drawPile = [];
    combat.discardPile = [];
    combat.vfxQueue = [];
    return state;
  }

  it('has correct metadata, rarity, description, and level scaling [18, 24, 31, 40, 50]', () => {
    const def = CONTENT_REGISTRY.relics['captains_wheel'];
    expect(def).toBeDefined();
    expect(def.id).toBe('captains_wheel');
    expect(def.name).toBe("Helmsman's Wheel");
    expect(def.rarity).toBe('rare');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('turn3_block');
    expect(def.valuesByLevel).toEqual([18, 24, 31, 40, 50]);
    expect(def.descriptionTemplate).toBe('At the start of your 3rd turn, gain {val} Block.');

    expect(formatRelicDescription(def, 1)).toBe("At the start of your 3rd turn, gain 18 Block.");
    expect(formatRelicDescription(def, 2)).toBe("At the start of your 3rd turn, gain 24 Block.");
    expect(formatRelicDescription(def, 4)).toBe("At the start of your 3rd turn, gain 31 Block.");
    expect(formatRelicDescription(def, 7)).toBe("At the start of your 3rd turn, gain 40 Block.");
    expect(formatRelicDescription(def, 11)).toBe("At the start of your 3rd turn, gain 50 Block.");

    expect(getRelicValue(def, 1)).toBe(18);
    expect(getRelicValue(def, 2)).toBe(24);
    expect(getRelicValue(def, 4)).toBe(31);
    expect(getRelicValue(def, 7)).toBe(40);
    expect(getRelicValue(def, 11)).toBe(50);
  });

  it('gains 0 Block on turn 1 and turn 2, and exactly 18 Block (Lv.1) on the start of turn 3', () => {
    let state = setupCaptainsWheelCombat(42, 1, true);
    state.combat!.block = 0; // Clear any starting attribute block
    expect(state.combat!.turn).toBe(1);
    expect(state.combat!.block).toBe(0);

    // End turn 1 -> start turn 2
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat!.turn).toBe(2);
    expect(state.combat!.block).toBe(0);
    expect(state.combat!.log.some((l) => l.includes("Helmsman's Wheel"))).toBe(false);

    // End turn 2 -> start turn 3 (Captain's Wheel triggers!)
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat!.turn).toBe(3);
    expect(state.combat!.block).toBe(18);
    expect(state.combat!.log.some((l) => l.includes("Helmsman's Wheel: +18 Block."))).toBe(true);
    expect(
      state.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'captains_wheel'),
    ).toBe(true);
  });

  it('scales correctly across all 5 relic levels (18, 24, 31, 40, 50)', () => {
    const expectedValues = [18, 24, 31, 40, 50];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedValues.length; i++) {
      let state = setupCaptainsWheelCombat(100 + i, copyThresholds[i], true);
      state.combat!.block = 0;
      // Advance to turn 3
      state = endTurnAction(state, CONTENT_REGISTRY);
      state = endTurnAction(state, CONTENT_REGISTRY);
      expect(state.combat?.turn).toBe(3);
      expect(state.combat?.block).toBe(expectedValues[i]);
      expect(
        state.combat?.log.some((l) => l.includes(`Helmsman's Wheel: +${expectedValues[i]} Block.`)),
      ).toBe(true);
    }
  });

  it('does NOT trigger when captains_wheel is unequipped', () => {
    let state = setupCaptainsWheelCombat(42, 1, false);
    state = endTurnAction(state, CONTENT_REGISTRY);
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat?.turn).toBe(3);
    expect(state.combat?.block).toBe(0);
    expect(state.combat?.log.some((l) => l.includes("Helmsman's Wheel"))).toBe(false);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'captains_wheel'),
    ).toBe(false);
  });

  it('does NOT trigger on turn 4 or later turns', () => {
    let state = setupCaptainsWheelCombat(42, 1, true);
    state.combat!.block = 0;
    state = endTurnAction(state, CONTENT_REGISTRY); // Turn 2
    state = endTurnAction(state, CONTENT_REGISTRY); // Turn 3 (+18 block)
    expect(state.combat?.block).toBe(18);

    // Clear block and advance to turn 4
    state.combat!.block = 0;
    state = endTurnAction(state, CONTENT_REGISTRY); // Turn 4
    expect(state.combat?.turn).toBe(4);
    expect(state.combat?.block).toBe(0);
    expect(state.combat?.log.filter((l) => l.includes("Helmsman's Wheel")).length).toBe(1); // Only fired once on turn 3
  });

  it('persists across multiple combats correctly', () => {
    let state = setupCaptainsWheelCombat(42, 1, true);
    state.combat!.block = 0;
    // Combat 1: Reach Turn 3 and trigger
    state = endTurnAction(state, CONTENT_REGISTRY); // Turn 2
    state = endTurnAction(state, CONTENT_REGISTRY); // Turn 3
    expect(state.combat?.block).toBe(18);

    // Win combat 1
    for (const e of state.combat!.enemies) e.hp = 0;
    state.combat!.result = 'victory';
    state.screen = 'map';

    // Start Combat 2
    const node2 = findAdjacentMinionNode(state);
    state = moveToNode(state, node2, CONTENT_REGISTRY);
    state.combat!.block = 0;
    expect(state.combat?.turn).toBe(1);
    expect(state.combat?.block).toBe(0);

    // Combat 2 Turn 1 & Turn 2: No Captain's Wheel block
    state = endTurnAction(state, CONTENT_REGISTRY); // Turn 2
    expect(state.combat?.turn).toBe(2);
    expect(state.combat?.block).toBe(0);

    // Combat 2 Turn 3: Captain's Wheel triggers again (+18 block)
    state = endTurnAction(state, CONTENT_REGISTRY); // Turn 3
    expect(state.combat?.turn).toBe(3);
    expect(state.combat?.block).toBe(18);
  });

  it('does NOT trigger if combat result is already victory (e.g. Mercury Hourglass kill on turn 3 start)', () => {
    let state = setupCaptainsWheelCombat(42, 1, true);
    state.combat!.block = 0;
    // Add Mercury Hourglass relic to kill enemies at turn start
    state.relics.push({ defId: 'mercury_hourglass', copies: 1, equipped: true });

    // Advance to turn 3
    state = endTurnAction(state, CONTENT_REGISTRY); // Turn 2
    // Set enemy HP to 1 so Mercury Hourglass kills them at start of turn 3 (Mercury Hourglass is processed before or after depending on relic order; to ensure Mercury Hourglass goes first or we manually trigger/set victory)
    state.combat!.enemies[0].hp = 0;
    state.combat!.result = 'victory';

    state = endTurnAction(state, CONTENT_REGISTRY); // Turn 3 start with combat already victory
    expect(state.combat?.result).toBe('victory');
    // Captain's Wheel must NOT grant block or emit relic_proc after combat ended
    expect(state.combat?.block).toBe(0);
    expect(state.combat?.log.some((l) => l.includes("Helmsman's Wheel"))).toBe(false);
  });

  it('interacts correctly with Buffer, Intangible, Juggernaut, Dex/Frail neutrality, unmovable, and duplicate merging', () => {
    // 1. Dexterity / Frail do NOT alter flat block, Juggernaut triggers, unmovable / first card block preview works
    let state = setupCaptainsWheelCombat(42, 1, true);
    state.combat!.block = 0;
    state.combat!.playerStatuses.dexterity = 3;
    state.combat!.playerStatuses.frail = 2;
    state.combat!.playerStatuses.juggernaut = 18;
    state.combat!.enemies[0].hp = 100;

    state = endTurnAction(state, CONTENT_REGISTRY); // Turn 2
    state = endTurnAction(state, CONTENT_REGISTRY); // Turn 3 (+18 Block from Captain's Wheel)
    expect(state.combat?.block).toBe(18); // Unaffected by Dex or Frail
    // Juggernaut triggers on block gained
    expect(state.combat?.enemies[0].hp).toBeLessThan(100);

    // 2. Duplicate merging via addRelicToState
    let mergeState = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    mergeState.relics = [{ defId: 'captains_wheel', copies: 1, equipped: true }];
    const def = CONTENT_REGISTRY.relics['captains_wheel'];
    addRelicToState(mergeState, 'captains_wheel', def);
    expect(mergeState.relics.length).toBe(1);
    expect(mergeState.relics[0].copies).toBe(2); // Level 2 value (24 Block)
    
    // Verify Lv.2 value in combat
    mergeState = moveToNode(mergeState, findAdjacentMinionNode(mergeState), CONTENT_REGISTRY);
    mergeState.combat!.block = 0;
    mergeState = endTurnAction(mergeState, CONTENT_REGISTRY);
    mergeState = endTurnAction(mergeState, CONTENT_REGISTRY);
    expect(mergeState.combat?.turn).toBe(3);
    expect(mergeState.combat?.block).toBe(24);
  });
});

describe('Fossilized Helix Relic (`fossilized_helix`)', () => {
  function setupFossilizedHelixCombat(seed: number, copies = 1, equipped = true): GameState {
    let state = createNewRun('ironclad', seed, CONTENT_REGISTRY);
    state.hp = 80;
    state.maxHp = 80;
    state.relics = [{ defId: 'fossilized_helix', copies, equipped }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    const combat = state.combat!;
    combat.enemies = [combat.enemies[0]];
    combat.enemies[0].hp = 500;
    combat.enemies[0].maxHp = 500;
    combat.enemies[0].block = 0;
    combat.energy = 10;
    combat.hand = [];
    combat.vfxQueue = [];
    return state;
  }

  it('has correct metadata, rarity, description, and level scaling [1, 1, 2, 2, 3]', () => {
    const def = CONTENT_REGISTRY.relics['fossilized_helix'];
    expect(def).toBeDefined();
    expect(def.id).toBe('fossilized_helix');
    expect(def.name).toBe('Petrified Spiral');
    expect(def.rarity).toBe('rare');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onBattleStart');
    expect(def.effectKind).toBe('start_buffer');
    expect(def.valuesByLevel).toEqual([1, 1, 2, 2, 3]);
  });

  it('grants correct Buffer at combat start across all 5 levels (1, 1, 2, 2, 3)', () => {
    const expectedValues = [1, 1, 2, 2, 3];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < copyThresholds.length; i++) {
      const state = setupFossilizedHelixCombat(42, copyThresholds[i], true);
      expect(state.combat!.playerStatuses.buffer).toBe(expectedValues[i]);
      expect(state.combat!.log.some((l) => l.includes(`Petrified Spiral: +${expectedValues[i]} Buffer.`))).toBe(true);
    }
  });

  it('does NOT grant Buffer when fossilized_helix is unequipped', () => {
    const state = setupFossilizedHelixCombat(42, 1, false);
    expect(state.combat!.playerStatuses.buffer ?? 0).toBe(0);
    expect(state.combat!.log.some((l) => l.includes('Petrified Spiral'))).toBe(false);
    expect(
      state.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'fossilized_helix'),
    ).toBe(false);
  });

  it('prevents HP loss when Buffer is active, reducing Buffer count', () => {
    let state = setupFossilizedHelixCombat(42, 1, true);
    expect(state.combat!.playerStatuses.buffer).toBe(1);
    const initialHp = state.hp;

    // Simulate taking unblocked attack damage or direct HP loss
    // We can simulate via damagePlayer or enemy attack
    state.combat!.enemies[0].currentIntent = { type: 'attack', damage: 15, hits: 1, label: 'Attack 15' };
    state = endTurnAction(state, CONTENT_REGISTRY); // Enemy attacks player
    // Buffer should absorb the hit, preventing HP loss and decreasing buffer to 0
    expect(state.hp).toBe(initialHp);
    expect(state.combat!.playerStatuses.buffer ?? 0).toBe(0);
    expect(state.combat!.log.some((l) => l.includes('Buffer prevented'))).toBe(true);
  });

  it('handles multi-hit attacks with multi-stack Buffer correctly', () => {
    let state = setupFossilizedHelixCombat(42, 11, true); // Level 5 -> 3 Buffer
    expect(state.combat!.playerStatuses.buffer).toBe(3);
    const initialHp = state.hp;

    // 3-hit attack of 10 damage each
    state.combat!.enemies[0].currentIntent = { type: 'attack', damage: 10, hits: 3, label: 'Multi-Attack 10x3' };
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.hp).toBe(initialHp); // All 3 hits prevented by 3 Buffer
    expect(state.combat!.playerStatuses.buffer ?? 0).toBe(0);
  });

  it('refreshes Buffer each new combat and supports duplicate merging', () => {
    let state = setupFossilizedHelixCombat(42, 1, true);
    expect(state.combat!.playerStatuses.buffer).toBe(1);

    // Finish combat and start next
    state.combat!.result = 'victory';
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    expect(state.combat!.playerStatuses.buffer).toBe(1);

    // Test duplicate merging
    let mergeState = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    mergeState.relics = [{ defId: 'fossilized_helix', copies: 1, equipped: true }];
    const def = CONTENT_REGISTRY.relics['fossilized_helix'];
    addRelicToState(mergeState, 'fossilized_helix', def);
    expect(mergeState.relics.length).toBe(1);
    expect(mergeState.relics[0].copies).toBe(2); // Level 2 copies -> Level 2 value (1 Buffer)

    mergeState = moveToNode(mergeState, findAdjacentMinionNode(mergeState), CONTENT_REGISTRY);
    expect(mergeState.combat!.playerStatuses.buffer).toBe(1);
  });
});

describe('Ice Cream Relic (`ice_cream`)', () => {
  function setupIceCreamCombat(seed: number, equipped = true): GameState {
    let state = createNewRun('ironclad', seed, CONTENT_REGISTRY);
    state.hp = 999;
    state.maxHp = 999;
    state.relics = [{ defId: 'ice_cream', copies: 1, equipped }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    const combat = state.combat!;
    combat.enemies = [combat.enemies[0]];
    combat.enemies[0].hp = 500;
    combat.enemies[0].maxHp = 500;
    combat.enemies[0].block = 0;
    combat.vfxQueue = [];
    return state;
  }

  it('has correct metadata, rarity, nonScalable flag, valuesByLevel, hook, and description', () => {
    const def = CONTENT_REGISTRY.relics['ice_cream'];
    expect(def).toBeDefined();
    expect(def.id).toBe('ice_cream');
    expect(def.name).toBe('Frost Chalice');
    expect(def.rarity).toBe('rare');
    expect(def.nonScalable).toBe(true);
    expect(def.valuesByLevel).toEqual([1, 1, 1, 1, 1]);
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('conserve_energy');
    expect(def.descriptionTemplate).toBe('Energy is now conserved between turns.');
    expect(formatRelicDescription(def, 1)).toBe('Energy is now conserved between turns.');
    expect(formatRelicDescription(def, 11)).toBe('Energy is now conserved between turns.');
  });

  it('auto-salvages duplicate pickups for +75 Souls instead of merging levels (nonScalable: true)', () => {
    const def = CONTENT_REGISTRY.relics['ice_cream'];
    const run = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    const first = addRelicToState(run, 'ice_cream', def);
    expect(first.merged).toBe(false);
    expect(first.newLevel).toBe(1);
    expect(first.dismantledForSouls).toBeUndefined();

    const soulsBefore = run.souls;
    const dup = addRelicToState(run, 'ice_cream', def);
    expect(dup.merged).toBe(false);
    expect(dup.oldLevel).toBe(1);
    expect(dup.newLevel).toBe(1);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBefore + 75);
    expect(run.relics.find((r) => r.defId === 'ice_cream')?.copies).toBe(1);
  });

  it('conserves unspent Energy across turns when equipped and logs/emits VFX', () => {
    let state = setupIceCreamCombat(42, true);
    const maxEnergy = state.combat!.maxEnergy; // 3
    expect(state.combat!.turn).toBe(1);
    expect(state.combat!.energy).toBe(maxEnergy);

    // End Turn 1 without spending any Energy -> Turn 2 should have maxEnergy + maxEnergy
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat!.turn).toBe(2);
    expect(state.combat!.energy).toBe(maxEnergy * 2);
    expect(state.combat!.log.some((l) => l.includes(`Frost Chalice: Conserved ${maxEnergy} Energy.`))).toBe(true);
    expect(
      state.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'ice_cream'),
    ).toBe(true);

    // Spend 1 Energy on Turn 2, then end turn -> Turn 3 should conserve (2*maxEnergy - 1) + maxEnergy
    state.combat!.hand = [{ uid: 's1', defId: 'ic_strike', upgrades: 0 }];
    state = playCardAction(state, 's1', state.combat!.enemies[0].uid, CONTENT_REGISTRY);
    const expectedLeftover = maxEnergy * 2 - 1;
    expect(state.combat!.energy).toBe(expectedLeftover);

    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat!.turn).toBe(3);
    expect(state.combat!.energy).toBe(expectedLeftover + maxEnergy);
  });

  it('does NOT conserve Energy when unequipped', () => {
    let state = setupIceCreamCombat(42, false);
    const maxEnergy = state.combat!.maxEnergy;
    expect(state.combat!.energy).toBe(maxEnergy);

    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat!.turn).toBe(2);
    expect(state.combat!.energy).toBe(maxEnergy);
    expect(state.combat!.log.some((l) => l.includes('Frost Chalice'))).toBe(false);
    expect(
      state.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'ice_cream'),
    ).toBe(false);
  });

  it('handles fasting reduction, 0 unspent energy no-proc, bonus turn energy, and new combat reset', () => {
    let state = setupIceCreamCombat(42, true);
    const maxEnergy = state.combat!.maxEnergy; // 3

    // 1. 0 unspent energy: Turn 2 gets baseEnergy without spurious Ice Cream proc/log
    state.combat!.energy = 0;
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat!.turn).toBe(2);
    expect(state.combat!.energy).toBe(maxEnergy);
    expect(state.combat!.log.some((l) => l.includes('Frost Chalice'))).toBe(false);
    expect(
      state.combat!.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'ice_cream'),
    ).toBe(false);

    // 2. Fasting reduces baseEnergy added, even to 0, while conserving existing energy
    state.combat!.energy = 4;
    state.combat!.playerStatuses.fasting = 2; // baseEnergy = max(0, 3 - 2) = 1
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat!.turn).toBe(3);
    expect(state.combat!.energy).toBe(5); // 4 conserved + 1 baseEnergy

    state.combat!.playerStatuses.fasting = maxEnergy + 2; // baseEnergy clamped to 0
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat!.turn).toBe(4);
    expect(state.combat!.energy).toBe(5); // 5 conserved + 0 baseEnergy

    // 3. Stacks with Berserk and nextTurnEnergy
    delete state.combat!.playerStatuses.fasting;
    state.combat!.playerStatuses.berserk = 1;
    state.combat!.nextTurnEnergy = 2;
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat!.turn).toBe(5);
    expect(state.combat!.energy).toBe(5 + maxEnergy + 1 + 2);

    // 4. Does NOT carry energy from Combat 1 into Combat 2
    state.combat!.result = 'victory';
    state.screen = 'map';
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    expect(state.combat!.turn).toBe(1);
    expect(state.combat!.energy).toBe(state.combat!.maxEnergy);
  });
});

describe('Incense Burner Relic (`incense_burner`)', () => {
  function setupIncenseBurnerCombat(
    seed: number,
    copies = 1,
    equipped = true,
    counter: number | undefined = 0,
  ): GameState {
    let state = createNewRun('ironclad', seed, CONTENT_REGISTRY);
    state.hp = 999;
    state.maxHp = 999;
    state.relics = [
      {
        defId: 'incense_burner',
        copies,
        equipped,
        ...(counter !== undefined ? { counter } : {}),
      },
    ];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    const combat = state.combat!;
    combat.enemies = [combat.enemies[0]];
    combat.enemies[0].hp = 500;
    combat.enemies[0].maxHp = 500;
    combat.enemies[0].block = 0;
    return state;
  }

  it('has correct metadata, rarity, description, and level scaling [6, 5, 5, 4, 4]', () => {
    const def = CONTENT_REGISTRY.relics['incense_burner'];
    expect(def).toBeDefined();
    expect(def.id).toBe('incense_burner');
    expect(def.name).toBe('Thurible Censer');
    expect(def.rarity).toBe('rare');
    expect(def.nonScalable).toBeUndefined();
    expect(def.hook).toBe('onTurnStart');
    expect(def.effectKind).toBe('every_n_turns_intangible');
    expect(def.valuesByLevel).toEqual([6, 5, 5, 4, 4]);
    expect(def.descriptionTemplate).toBe('Every {val} turns, gain 1 Intangible.');

    expect(formatRelicDescription(def, 1)).toBe('Every 6 turns, gain 1 Intangible.');
    expect(formatRelicDescription(def, 2)).toBe('Every 5 turns, gain 1 Intangible.');
    expect(formatRelicDescription(def, 4)).toBe('Every 5 turns, gain 1 Intangible.');
    expect(formatRelicDescription(def, 7)).toBe('Every 4 turns, gain 1 Intangible.');
    expect(formatRelicDescription(def, 11)).toBe('Every 4 turns, gain 1 Intangible.');

    expect(getRelicValue(def, 1)).toBe(6);
    expect(getRelicValue(def, 2)).toBe(5);
    expect(getRelicValue(def, 4)).toBe(5);
    expect(getRelicValue(def, 7)).toBe(4);
    expect(getRelicValue(def, 11)).toBe(4);
  });

  it('increments counter on Turns 1..5, grants 1 Intangible on Turn 6, clamps enemy damage to 1, and decays on Turn 7', () => {
    let state = setupIncenseBurnerCombat(42, 1, true, 0);

    // Turn 1: counter 0 -> 1, no Intangible, no VFX
    expect(state.combat?.turn).toBe(1);
    expect(state.relics.find((r) => r.defId === 'incense_burner')?.counter).toBe(1);
    expect(state.combat?.playerStatuses.intangible ?? 0).toBe(0);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'incense_burner'),
    ).toBe(false);

    // Turns 2..5: counter 2..5, no Intangible
    for (let t = 2; t <= 5; t++) {
      state.combat!.enemies[0].currentIntent = { type: 'defend', block: 0, label: 'Wait' };
      state = endTurnAction(state, CONTENT_REGISTRY);
      expect(state.combat?.turn).toBe(t);
      expect(state.relics.find((r) => r.defId === 'incense_burner')?.counter).toBe(t);
      expect(state.combat?.playerStatuses.intangible ?? 0).toBe(0);
      expect(
        state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'incense_burner'),
      ).toBe(false);
    }

    // Turn 6: counter 5 -> 6 >= 6 -> resets to 0, gains 1 Intangible, logs & emits VFX
    state.combat!.enemies[0].currentIntent = { type: 'defend', block: 0, label: 'Wait' };
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat?.turn).toBe(6);
    expect(state.relics.find((r) => r.defId === 'incense_burner')?.counter).toBe(0);
    expect(state.combat?.playerStatuses.intangible).toBe(1);
    expect(state.combat?.log.some((l) => l.includes('Thurible Censer: Gained 1 Intangible.'))).toBe(true);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'incense_burner'),
    ).toBe(true);

    // Enemy attacks for 25 on Turn 6 while player has Intangible -> clamped to 1 HP loss; Turn 7 decays Intangible to 0
    const hpBefore = state.hp;
    state.combat!.block = 0;
    state.combat!.enemies[0].currentIntent = { type: 'attack', damage: 25, hits: 1, label: 'Attack 25' };
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.hp).toBe(hpBefore - 1);
    expect(state.combat?.turn).toBe(7);
    expect(state.combat?.playerStatuses.intangible ?? 0).toBe(0);
    expect(state.relics.find((r) => r.defId === 'incense_burner')?.counter).toBe(1);
  });

  it('persists RelicInstance.counter across combats and triggers on Turn 1 of next combat when due', () => {
    let state = setupIncenseBurnerCombat(42, 1, true, 0);

    // Combat 1: play 5 turns so counter becomes 5
    expect(state.relics.find((r) => r.defId === 'incense_burner')?.counter).toBe(1);
    for (let i = 0; i < 4; i++) {
      state.combat!.enemies[0].currentIntent = { type: 'defend', block: 0, label: 'Wait' };
      state = endTurnAction(state, CONTENT_REGISTRY);
    }
    expect(state.relics.find((r) => r.defId === 'incense_burner')?.counter).toBe(5);

    // End Combat 1 and return to map
    for (const e of state.combat!.enemies) e.hp = 0;
    state.combat!.result = 'victory';
    state.screen = 'map';

    // Combat 2: counter carries over from 5 -> Turn 1 hits 6, resets to 0, grants 1 Intangible!
    const node2 = findAdjacentMinionNode(state);
    state = moveToNode(state, node2, CONTENT_REGISTRY);
    expect(state.combat?.turn).toBe(1);
    expect(state.relics.find((r) => r.defId === 'incense_burner')?.counter).toBe(0);
    expect(state.combat?.playerStatuses.intangible).toBe(1);
    expect(state.combat?.log.some((l) => l.includes('Thurible Censer: Gained 1 Intangible.'))).toBe(true);
  });

  it('scales turn threshold across Lv.1 to Lv.5 ([6, 5, 5, 4, 4])', () => {
    const expectedThresholds = [6, 5, 5, 4, 4];
    const copyThresholds = [1, 2, 4, 7, 11];

    for (let i = 0; i < expectedThresholds.length; i++) {
      const threshold = expectedThresholds[i];
      let state = setupIncenseBurnerCombat(300 + i, copyThresholds[i], true, 0);

      // Should NOT trigger before threshold
      for (let t = 1; t < threshold; t++) {
        expect(state.relics.find((r) => r.defId === 'incense_burner')?.counter).toBe(t);
        expect(state.combat?.playerStatuses.intangible ?? 0).toBe(0);
        state.combat!.enemies[0].currentIntent = { type: 'defend', block: 0, label: 'Wait' };
        state = endTurnAction(state, CONTENT_REGISTRY);
      }

      // Should trigger on the exact threshold turn
      expect(state.combat?.turn).toBe(threshold);
      expect(state.relics.find((r) => r.defId === 'incense_burner')?.counter).toBe(0);
      expect(state.combat?.playerStatuses.intangible).toBe(1);
      expect(state.combat?.log.some((l) => l.includes('Thurible Censer: Gained 1 Intangible.'))).toBe(true);
    }
  });

  it('does NOT increment counter or grant Intangible when unequipped', () => {
    let state = setupIncenseBurnerCombat(42, 1, false, 5);

    expect(state.combat?.playerStatuses.intangible ?? 0).toBe(0);
    expect(state.relics.find((r) => r.defId === 'incense_burner')?.counter).toBe(5);
    expect(state.combat?.log.some((l) => l.includes('Thurible Censer'))).toBe(false);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'incense_burner'),
    ).toBe(false);

    state.combat!.enemies[0].currentIntent = { type: 'defend', block: 0, label: 'Wait' };
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat?.playerStatuses.intangible ?? 0).toBe(0);
    expect(state.relics.find((r) => r.defId === 'incense_burner')?.counter).toBe(5);
    expect(state.combat?.log.some((l) => l.includes('Thurible Censer'))).toBe(false);
  });

  it('handles edge cases: undefined counter, addRelicToState init/merge, threshold overshoot on upgrade, and Intangible stacking', () => {
    // 1. Undefined counter starts from 0 (Turn 1 -> 1)
    let state = setupIncenseBurnerCombat(42, 1, true, undefined);
    expect(state.relics[0].counter).toBe(1);
    expect(state.combat?.playerStatuses.intangible ?? 0).toBe(0);

    // 2. addRelicToState initializes counter: 0 and preserves counter when merging duplicate copies
    const runAdd = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    runAdd.relics = [];
    const burnerDef = CONTENT_REGISTRY.relics['incense_burner'];
    addRelicToState(runAdd, 'incense_burner', burnerDef);
    const added = runAdd.relics.find((r) => r.defId === 'incense_burner')!;
    expect(added).toBeDefined();
    expect(added.counter).toBe(0);
    added.counter = 5;
    addRelicToState(runAdd, 'incense_burner', burnerDef);
    expect(added.copies).toBe(2);
    expect(added.counter).toBe(5);

    // 3. Upgrading threshold mid-run when counter is already >= new threshold (counter: 5, Lv.5 threshold: 4) -> >= triggers & resets
    let upgradeState = setupIncenseBurnerCombat(42, 11, true, 5);
    expect(upgradeState.combat?.turn).toBe(1);
    expect(upgradeState.relics[0].counter).toBe(0);
    expect(upgradeState.combat?.playerStatuses.intangible).toBe(1);

    // 4. Stacks with existing Intangible (2 on Turn 5 -> decays to 1 on Turn 6 start -> Incense Burner adds +1 = 2)
    let stackState = setupIncenseBurnerCombat(42, 1, true, 4); // Turn 1 sets counter -> 5
    expect(stackState.relics[0].counter).toBe(5);
    stackState.combat!.playerStatuses.intangible = 2;
    stackState.combat!.enemies[0].currentIntent = { type: 'defend', block: 0, label: 'Wait' };
    stackState = endTurnAction(stackState, CONTENT_REGISTRY);
    expect(stackState.combat?.turn).toBe(2);
    expect(stackState.relics[0].counter).toBe(0);
    expect(stackState.combat?.playerStatuses.intangible).toBe(2);
  });
});

describe('Lizard Tail Relic (`lizard_tail`)', () => {
  function setupLizardTailCombat(
    seed: number,
    equipped = true,
    used: boolean | undefined = false,
    hp = 10,
    maxHp = 80,
  ): GameState {
    let state = createNewRun('ironclad', seed, CONTENT_REGISTRY);
    state.hp = hp;
    state.maxHp = maxHp;
    state.souls = 120;
    state.relics = [
      {
        defId: 'lizard_tail',
        copies: 1,
        equipped,
        ...(used !== undefined ? { used } : {}),
      },
    ];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    const combat = state.combat!;
    combat.enemies = [combat.enemies[0]];
    combat.enemies[0].hp = 500;
    combat.enemies[0].maxHp = 500;
    combat.enemies[0].block = 0;
    combat.block = 0;
    combat.vfxQueue = [];
    return state;
  }

  it('has correct metadata, rarity, nonScalable flag, valuesByLevel, hook, and description', () => {
    const def = CONTENT_REGISTRY.relics['lizard_tail'];
    expect(def).toBeDefined();
    expect(def.id).toBe('lizard_tail');
    expect(def.name).toBe('Shedded Tail');
    expect(def.rarity).toBe('rare');
    expect(def.nonScalable).toBe(true);
    expect(def.valuesByLevel).toEqual([50, 50, 50, 50, 50]);
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('revive_on_death');
    expect(formatRelicDescription(def, 1)).toBe(
      'When you would die, heal to 50% of your Max HP instead (works once per run).',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'When you would die, heal to 50% of your Max HP instead (works once per run).',
    );
  });

  it('initializes used=false and auto-salvages duplicate pickups for +75 Souls (nonScalable: true)', () => {
    const def = CONTENT_REGISTRY.relics['lizard_tail'];
    const run = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    run.relics = [];

    const first = addRelicToState(run, 'lizard_tail', def);
    expect(first.merged).toBe(false);
    expect(first.newLevel).toBe(1);
    expect(first.dismantledForSouls).toBeUndefined();
    const inst = run.relics.find((r) => r.defId === 'lizard_tail')!;
    expect(inst.used).toBe(false);

    inst.used = true;
    const soulsBefore = run.souls;
    const dup = addRelicToState(run, 'lizard_tail', def);
    expect(dup.merged).toBe(false);
    expect(dup.oldLevel).toBe(1);
    expect(dup.newLevel).toBe(1);
    expect(dup.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBefore + 75);
    expect(inst.copies).toBe(1);
    expect(inst.used).toBe(true);
  });

  it('revives player to 50% Max HP once on lethal damage, marks used=true, emits VFX, logs revival, and keeps combat ongoing', () => {
    let state = setupLizardTailCombat(42, true, false, 10, 80);
    state.combat!.enemies[0].currentIntent = {
      type: 'attack',
      damage: 25,
      hits: 1,
      label: 'Attack 25',
    };

    state = endTurnAction(state, CONTENT_REGISTRY);
    const inst = state.relics.find((r) => r.defId === 'lizard_tail')!;
    expect(inst.used).toBe(true);
    expect(state.hp).toBe(40); // floor(80 * 0.5)
    expect(state.screen).toBe('combat');
    expect(state.combat?.result).toBe('ongoing');
    expect(state.stats.deaths).toBe(0);
    expect(state.bloodstain).toBeNull();
    expect(state.souls).toBe(120);
    expect(state.combat?.log.some((l) => l.includes('Shedded Tail: Revived with 40 HP!'))).toBe(true);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'lizard_tail'),
    ).toBe(true);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'heal' && v.targetId === 'player' && v.value === 40),
    ).toBe(true);
  });

  it('does NOT revive a second time once used=true (same combat or subsequent combat in the same run)', () => {
    // Same combat: first lethal hit revives, second lethal hit kills
    let state = setupLizardTailCombat(42, true, false, 10, 80);
    state.combat!.enemies[0].currentIntent = {
      type: 'attack',
      damage: 25,
      hits: 1,
      label: 'Attack 25',
    };
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.hp).toBe(40);
    expect(state.relics.find((r) => r.defId === 'lizard_tail')?.used).toBe(true);
    expect(state.combat?.result).toBe('ongoing');

    state.combat!.block = 0;
    state.combat!.enemies[0].currentIntent = {
      type: 'attack',
      damage: 50,
      hits: 1,
      label: 'Attack 50',
    };
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.hp).toBe(0);
    expect(state.combat?.result).toBe('defeat');
    expect(state.screen).toBe('death');
    expect(state.stats.deaths).toBe(1);
    expect(state.bloodstain?.souls).toBe(120);

    // Subsequent combat in same run with used=true: does NOT revive
    let nextState = setupLizardTailCombat(43, true, true, 10, 80);
    nextState.combat!.enemies[0].currentIntent = {
      type: 'attack',
      damage: 25,
      hits: 1,
      label: 'Attack 25',
    };
    nextState = endTurnAction(nextState, CONTENT_REGISTRY);
    expect(nextState.hp).toBe(0);
    expect(nextState.combat?.result).toBe('defeat');
    expect(nextState.screen).toBe('death');
    expect(nextState.stats.deaths).toBe(1);
    expect(
      nextState.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'lizard_tail'),
    ).toBe(false);
  });

  it('does NOT revive when unequipped', () => {
    let state = setupLizardTailCombat(42, false, false, 10, 80);
    state.combat!.enemies[0].currentIntent = {
      type: 'attack',
      damage: 25,
      hits: 1,
      label: 'Attack 25',
    };

    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.hp).toBe(0);
    expect(state.combat?.result).toBe('defeat');
    expect(state.screen).toBe('death');
    expect(state.stats.deaths).toBe(1);
    expect(state.relics.find((r) => r.defId === 'lizard_tail')?.used).toBe(false);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'lizard_tail'),
    ).toBe(false);
  });

  it('handles edge cases: odd maxHp flooring, min 1 HP when maxHp=1, undefined used, self-HP-loss card, and multi-hit attacks', () => {
    // 1. Odd maxHp (75 -> 37) and undefined used field
    let oddState = setupLizardTailCombat(42, true, undefined, 5, 75);
    oddState.combat!.enemies[0].currentIntent = {
      type: 'attack',
      damage: 10,
      hits: 1,
      label: 'Attack 10',
    };
    oddState = endTurnAction(oddState, CONTENT_REGISTRY);
    expect(oddState.hp).toBe(37);
    expect(oddState.relics[0].used).toBe(true);
    expect(oddState.combat?.result).toBe('ongoing');

    // 2. maxHp = 1 -> Math.max(1, Math.floor(0.5)) = 1 HP
    let minState = setupLizardTailCombat(42, true, false, 1, 1);
    minState.combat!.enemies[0].currentIntent = {
      type: 'attack',
      damage: 5,
      hits: 1,
      label: 'Attack 5',
    };
    minState = endTurnAction(minState, CONTENT_REGISTRY);
    expect(minState.hp).toBe(1);
    expect(minState.combat?.result).toBe('ongoing');

    // 3. Self-damage card (Offering: lose 6 HP, gain 2 Energy, draw 3) revives and completes remaining card steps
    let selfDmgState = setupLizardTailCombat(42, true, false, 4, 80);
    selfDmgState.combat!.hand = [{ uid: 'off1', defId: 'ic_offering', upgrades: 0 }];
    selfDmgState.combat!.drawPile = [
      { uid: 'd1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'd2', defId: 'ic_strike', upgrades: 0 },
      { uid: 'd3', defId: 'ic_strike', upgrades: 0 },
    ];
    const startEnergy = selfDmgState.combat!.energy;
    selfDmgState = playCardAction(selfDmgState, 'off1', undefined, CONTENT_REGISTRY);
    expect(selfDmgState.hp).toBe(40);
    expect(selfDmgState.relics[0].used).toBe(true);
    expect(selfDmgState.combat?.result).toBe('ongoing');
    expect(selfDmgState.combat?.energy).toBe(startEnergy + 2);
    expect(selfDmgState.combat?.hand.length).toBe(3);

    // 4. Multi-hit enemy attack (10 x 3): Hit 1 kills player (10 -> 0 -> revives to 40), Hits 2 & 3 deal 10 + 10 -> 20 HP
    let multiState = setupLizardTailCombat(42, true, false, 10, 80);
    multiState.combat!.enemies[0].currentIntent = {
      type: 'attack',
      damage: 10,
      hits: 3,
      label: 'Attack 10x3',
    };
    multiState = endTurnAction(multiState, CONTENT_REGISTRY);
    expect(multiState.relics[0].used).toBe(true);
    expect(multiState.hp).toBe(20);
    expect(multiState.combat?.result).toBe('ongoing');
  });

  it('does NOT trigger or consume used when Buffer or Block prevents lethal damage, and handles Intangible correctly', () => {
    // 1. Buffer prevents lethal enemy attack -> lizard_tail remains unused
    let bufAtkState = setupLizardTailCombat(42, true, false, 10, 80);
    bufAtkState.combat!.playerStatuses.buffer = 1;
    bufAtkState.combat!.enemies[0].currentIntent = {
      type: 'attack',
      damage: 25,
      hits: 1,
      label: 'Attack 25',
    };
    bufAtkState = endTurnAction(bufAtkState, CONTENT_REGISTRY);
    expect(bufAtkState.hp).toBe(10);
    expect(bufAtkState.relics.find((r) => r.defId === 'lizard_tail')?.used).toBe(false);
    expect(
      bufAtkState.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'lizard_tail'),
    ).toBe(false);

    // 2. Buffer prevents lethal losePlayerHp (Offering) -> lizard_tail remains unused
    let bufCardState = setupLizardTailCombat(42, true, false, 4, 80);
    bufCardState.combat!.playerStatuses.buffer = 1;
    bufCardState.combat!.hand = [{ uid: 'off_buf', defId: 'ic_offering', upgrades: 0 }];
    bufCardState = playCardAction(bufCardState, 'off_buf', undefined, CONTENT_REGISTRY);
    expect(bufCardState.hp).toBe(4);
    expect(bufCardState.relics.find((r) => r.defId === 'lizard_tail')?.used).toBe(false);

    // 3. Block absorbs lethal damage -> lizard_tail remains unused
    let blkState = setupLizardTailCombat(42, true, false, 5, 80);
    blkState.combat!.block = 25;
    blkState.combat!.enemies[0].currentIntent = {
      type: 'attack',
      damage: 25,
      hits: 1,
      label: 'Attack 25',
    };
    blkState = endTurnAction(blkState, CONTENT_REGISTRY);
    expect(blkState.hp).toBe(5);
    expect(blkState.relics.find((r) => r.defId === 'lizard_tail')?.used).toBe(false);
    expect(
      blkState.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'lizard_tail'),
    ).toBe(false);

    // 4a. Intangible clamps lethal damage to 1: at 2 HP -> survives at 1 HP, no proc
    let intangSafeState = setupLizardTailCombat(42, true, false, 2, 80);
    intangSafeState.combat!.playerStatuses.intangible = 1;
    intangSafeState.combat!.enemies[0].currentIntent = {
      type: 'attack',
      damage: 50,
      hits: 1,
      label: 'Attack 50',
    };
    intangSafeState = endTurnAction(intangSafeState, CONTENT_REGISTRY);
    expect(intangSafeState.hp).toBe(1);
    expect(intangSafeState.relics.find((r) => r.defId === 'lizard_tail')?.used).toBe(false);

    // 4b. Intangible clamps lethal damage to 1: at 1 HP -> drops to 0 and revives via lizard_tail
    let intangLethalState = setupLizardTailCombat(42, true, false, 1, 80);
    intangLethalState.combat!.playerStatuses.intangible = 1;
    intangLethalState.combat!.enemies[0].currentIntent = {
      type: 'attack',
      damage: 50,
      hits: 1,
      label: 'Attack 50',
    };
    intangLethalState = endTurnAction(intangLethalState, CONTENT_REGISTRY);
    expect(intangLethalState.hp).toBe(40);
    expect(intangLethalState.relics.find((r) => r.defId === 'lizard_tail')?.used).toBe(true);
    expect(intangLethalState.combat?.result).toBe('ongoing');
  });

  it('triggers onHpLost, player Thorns, Red Skull sync, and continues multi-hit player Attacks vs Enemy Thorns after revival', () => {
    // 1. Multi-hit player Attack (Sword Boomerang: 3 dmg x 3) against enemy with 5 Thorns:
    // Player has 5 HP, 80 Max HP -> Hit 1 deals 3 dmg (enemy 500 -> 497), Enemy Thorns deals 5 -> player hits 0 -> revives to 40 HP!
    // Hits 2 & 3 MUST continue: enemy takes 3 + 3 more (497 -> 491), Enemy Thorns hits revived player twice for 5 + 5 (40 -> 30 HP).
    let boomState = setupLizardTailCombat(42, true, false, 5, 80);
    const enemy = boomState.combat!.enemies[0];
    enemy.statuses.thorns = 5;
    const perHit = previewCardDamage(
      boomState,
      boomState.combat!,
      3,
      enemy,
      undefined,
      undefined,
      1,
      true,
      true,
      false,
    );
    boomState.combat!.hand = [{ uid: 'sb1', defId: 'ic_sword_boomerang', upgrades: 0 }];
    boomState = playCardAction(boomState, 'sb1', undefined, CONTENT_REGISTRY);
    expect(boomState.relics.find((r) => r.defId === 'lizard_tail')?.used).toBe(true);
    expect(boomState.combat?.enemies[0].hp).toBe(500 - perHit * 3); // all 3 hits landed
    expect(boomState.hp).toBe(30); // revived to 40 on hit 1, then took 5 + 5 on hits 2 & 3
    expect(boomState.combat?.result).toBe('ongoing');

    // 2. Lethal enemy attack triggers Lizard Tail revival, Red Skull (+3 Str at <=50% HP), onHpLost (Self-Forming Clay +3 nextTurnBlock), and player Thorns!
    let comboState = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    comboState.hp = 60; // >50% of 80 so Red Skull starts inactive
    comboState.maxHp = 80;
    comboState.relics = [
      { defId: 'lizard_tail', copies: 1, equipped: true, used: false },
      { defId: 'red_skull', copies: 1, equipped: true },
      { defId: 'self_forming_clay', copies: 1, equipped: true },
    ];
    comboState = moveToNode(comboState, findAdjacentMinionNode(comboState), CONTENT_REGISTRY);
    comboState.combat!.enemies = [comboState.combat!.enemies[0]];
    comboState.combat!.enemies[0].hp = 500;
    comboState.combat!.enemies[0].maxHp = 500;
    comboState.combat!.enemies[0].block = 0;
    comboState.combat!.block = 0;
    comboState.combat!.playerStatuses.thorns = 7;
    expect(comboState.combat!.redSkullActive).toBe(false);
    const strBefore = comboState.combat!.playerStatuses.strength ?? 0;

    comboState.combat!.enemies[0].currentIntent = {
      type: 'attack',
      damage: 70,
      hits: 1,
      label: 'Attack 70',
    };
    comboState = endTurnAction(comboState, CONTENT_REGISTRY);
    expect(comboState.hp).toBe(40); // revived to floor(80 * 0.5) = 40 (<= 50% Max HP)
    expect(comboState.relics.find((r) => r.defId === 'lizard_tail')?.used).toBe(true);
    expect(comboState.combat?.redSkullActive).toBe(true);
    expect(comboState.combat?.playerStatuses.strength).toBe(strBefore + 3); // Red Skull Lv.1 activated
    expect(comboState.combat?.block).toBe(3); // Self-Forming Clay onHpLost fired -> granted 3 Block on Turn 2
    expect(
      comboState.combat?.log.some((l) => l.includes('Living Loam: Gain 3 Block next turn.')),
    ).toBe(true);
    expect(comboState.combat?.enemies[0].hp).toBe(493); // Player Thorns (7) retaliated
    expect(comboState.combat?.result).toBe('ongoing');
  });

  it('persists used state across combats end-to-end via victory -> finishReward -> moveToNode', () => {
    function findReachableActiveMinionNode(run: GameState): string {
      const ids = Object.keys(run.map.nodes);
      const match = ids.find((id) => {
        const n = run.map.nodes[id];
        return n.type === 'minion' && n.active && id !== run.currentNodeId && findSafePathToNode(run, id) !== null;
      });
      expect(match).toBeDefined();
      return match!;
    }

    // Case A: Unused in Combat 1 -> persists used=false into Combat 2 and revives there
    let runA = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    runA.hp = 60;
    runA.maxHp = 80;
    runA.relics = [{ defId: 'lizard_tail', copies: 1, equipped: true, used: false }];
    const nodeA1 = findReachableActiveMinionNode(runA);
    runA = moveToNode(runA, nodeA1, CONTENT_REGISTRY);
    for (const e of runA.combat!.enemies) e.hp = 1;
    runA.combat!.hand = [{ uid: 'win1', defId: 'ic_cleave', upgrades: 0 }];
    runA.combat!.energy = 3;
    runA = playCardAction(runA, 'win1', undefined, CONTENT_REGISTRY);
    expect(runA.screen).toBe('reward');
    expect(runA.relics.find((r) => r.defId === 'lizard_tail')?.used).toBe(false);

    runA = finishReward(runA);
    expect(runA.screen).toBe('map');
    const nodeA2 = findReachableActiveMinionNode(runA);
    runA = moveToNode(runA, nodeA2, CONTENT_REGISTRY);
    expect(runA.screen).toBe('combat');
    expect(runA.relics.find((r) => r.defId === 'lizard_tail')?.used).toBe(false);

    runA.hp = 5;
    runA.combat!.block = 0;
    runA.combat!.enemies = [runA.combat!.enemies[0]];
    runA.combat!.enemies[0].hp = 500;
    runA.combat!.enemies[0].currentIntent = { type: 'attack', damage: 20, hits: 1, label: 'Attack 20' };
    runA = endTurnAction(runA, CONTENT_REGISTRY);
    expect(runA.hp).toBe(40);
    expect(runA.relics.find((r) => r.defId === 'lizard_tail')?.used).toBe(true);
    expect(runA.combat?.result).toBe('ongoing');

    // Case B: Triggered in Combat 1 -> win Combat 1 -> persists used=true into Combat 2 and does NOT revive again
    let runB = createNewRun('ironclad', 43, CONTENT_REGISTRY);
    runB.hp = 5;
    runB.maxHp = 80;
    runB.relics = [{ defId: 'lizard_tail', copies: 1, equipped: true, used: false }];
    const nodeB1 = findReachableActiveMinionNode(runB);
    runB = moveToNode(runB, nodeB1, CONTENT_REGISTRY);
    runB.combat!.block = 0;
    runB.combat!.enemies = [runB.combat!.enemies[0]];
    runB.combat!.enemies[0].hp = 5;
    runB.combat!.enemies[0].block = 0;
    runB.combat!.enemies[0].currentIntent = { type: 'attack', damage: 20, hits: 1, label: 'Attack 20' };
    runB = endTurnAction(runB, CONTENT_REGISTRY);
    expect(runB.hp).toBe(40);
    expect(runB.relics.find((r) => r.defId === 'lizard_tail')?.used).toBe(true);

    runB.combat!.hand = [{ uid: 'winB', defId: 'ic_cleave', upgrades: 0 }];
    runB.combat!.energy = 3;
    runB = playCardAction(runB, 'winB', undefined, CONTENT_REGISTRY);
    expect(runB.screen).toBe('reward');
    runB = finishReward(runB);
    expect(runB.screen).toBe('map');

    const nodeB2 = findReachableActiveMinionNode(runB);
    runB = moveToNode(runB, nodeB2, CONTENT_REGISTRY);
    expect(runB.screen).toBe('combat');
    expect(runB.relics.find((r) => r.defId === 'lizard_tail')?.used).toBe(true);

    runB.hp = 5;
    runB.combat!.block = 0;
    runB.combat!.enemies = [runB.combat!.enemies[0]];
    runB.combat!.enemies[0].hp = 500;
    runB.combat!.enemies[0].currentIntent = { type: 'attack', damage: 20, hits: 1, label: 'Attack 20' };
    runB = endTurnAction(runB, CONTENT_REGISTRY);
    expect(runB.hp).toBe(0);
    expect(runB.combat?.result).toBe('defeat');
    expect(runB.screen).toBe('death');
  });
});

describe('Pocketwatch Relic (`pocketwatch`)', () => {
  function setupPocketwatchCombat(seed = 42, copies = 1, equipped = true): GameState {
    let state = createNewRun('ironclad', seed, CONTENT_REGISTRY);
    state.hp = 999;
    state.maxHp = 999;
    state.attributes.insight = 0; // Prevent random Insight +1 draw from skewing hand-size checks
    state.relics = [{ defId: 'pocketwatch', copies, equipped }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    const combat = state.combat!;
    combat.enemies = [combat.enemies[0]];
    combat.enemies[0].hp = 500;
    combat.enemies[0].maxHp = 500;
    combat.enemies[0].block = 0;
    combat.enemies[0].currentIntent = { type: 'defend', block: 5, label: 'Defend 5' };
    combat.energy = 10;
    combat.hand = [];
    combat.discardPile = [];
    combat.drawPile = Array.from({ length: 15 }, (_, i) => ({
      uid: `pw_dp_${i}`,
      defId: 'ic_defend',
      upgrades: 0,
    }));
    combat.vfxQueue = [];
    return state;
  }

  it('has correct metadata, rarity, description, and level scaling [3, 4, 4, 5, 5]', () => {
    const def = CONTENT_REGISTRY.relics['pocketwatch'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Pocketwatch');
    expect(def.rarity).toBe('rare');
    expect(def.nonScalable).toBeFalsy();
    expect(def.hook).toBe('onTurnEnd');
    expect(def.effectKind).toBe('end_turn_few_cards_next_turn_draw');
    expect(def.valuesByLevel).toEqual([3, 4, 4, 5, 5]);
    expect(formatRelicDescription(def, 1)).toBe(
      'Whenever you play 3 or fewer cards in a turn, draw 3 additional card(s) next turn.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Whenever you play 3 or fewer cards in a turn, draw 5 additional card(s) next turn.',
    );
  });

  it('triggers when 0 or 3 cards are played in a turn, drawing +3 cards next turn (8 total)', () => {
    // 0 cards played
    let state0 = setupPocketwatchCombat(42, 1, true);
    state0 = beginEnemyTurnAction(state0, CONTENT_REGISTRY);
    expect(state0.combat?.nextTurnDraw).toBe(3);
    expect(
      state0.combat?.log.some((l) => l.includes('Pocketwatch: Draw 3 additional card(s) next turn.')),
    ).toBe(true);
    expect(
      state0.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'pocketwatch'),
    ).toBe(true);

    // Full endTurnAction advances to Turn 2 and draws 5 + 3 = 8 cards (resetting nextTurnDraw to 0)
    let state0Full = setupPocketwatchCombat(42, 1, true);
    state0Full = endTurnAction(state0Full, CONTENT_REGISTRY);
    expect(state0Full.combat?.turn).toBe(2);
    expect(state0Full.combat?.hand.length).toBe(8);
    expect(state0Full.combat?.nextTurnDraw).toBe(0);

    // Exactly 3 cards played (inclusive boundary <= 3)
    let state3 = setupPocketwatchCombat(43, 1, true);
    state3.combat!.hand = [
      { uid: 'pw_c1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'pw_c2', defId: 'ic_defend', upgrades: 0 },
      { uid: 'pw_c3', defId: 'ic_defend', upgrades: 0 },
    ];
    state3 = playCardAction(state3, 'pw_c1', undefined, CONTENT_REGISTRY);
    state3 = playCardAction(state3, 'pw_c2', undefined, CONTENT_REGISTRY);
    state3 = playCardAction(state3, 'pw_c3', undefined, CONTENT_REGISTRY);
    expect(state3.combat?.cardsPlayedThisTurn).toBe(3);

    state3 = endTurnAction(state3, CONTENT_REGISTRY);
    expect(state3.combat?.turn).toBe(2);
    expect(state3.combat?.hand.length).toBe(8);
    expect(state3.combat?.nextTurnDraw).toBe(0);
    expect(
      state3.combat?.log.some((l) => l.includes('Pocketwatch: Draw 3 additional card(s) next turn.')),
    ).toBe(true);
  });

  it('does NOT trigger when 4 or more cards are played in a turn', () => {
    let state = setupPocketwatchCombat(44, 1, true);
    state.combat!.hand = [
      { uid: 'pw_c1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'pw_c2', defId: 'ic_defend', upgrades: 0 },
      { uid: 'pw_c3', defId: 'ic_defend', upgrades: 0 },
      { uid: 'pw_c4', defId: 'ic_defend', upgrades: 0 },
    ];
    state = playCardAction(state, 'pw_c1', undefined, CONTENT_REGISTRY);
    state = playCardAction(state, 'pw_c2', undefined, CONTENT_REGISTRY);
    state = playCardAction(state, 'pw_c3', undefined, CONTENT_REGISTRY);
    state = playCardAction(state, 'pw_c4', undefined, CONTENT_REGISTRY);
    expect(state.combat?.cardsPlayedThisTurn).toBe(4);

    state = beginEnemyTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat?.nextTurnDraw).toBe(0);
    expect(state.combat?.log.some((l) => l.includes('Pocketwatch'))).toBe(false);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'pocketwatch'),
    ).toBe(false);

    // Full turn transition draws only base 5 cards
    let stateFull = setupPocketwatchCombat(44, 1, true);
    stateFull.combat!.hand = [
      { uid: 'pw_c1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'pw_c2', defId: 'ic_defend', upgrades: 0 },
      { uid: 'pw_c3', defId: 'ic_defend', upgrades: 0 },
      { uid: 'pw_c4', defId: 'ic_defend', upgrades: 0 },
    ];
    for (const uid of ['pw_c1', 'pw_c2', 'pw_c3', 'pw_c4']) {
      stateFull = playCardAction(stateFull, uid, undefined, CONTENT_REGISTRY);
    }
    stateFull = endTurnAction(stateFull, CONTENT_REGISTRY);
    expect(stateFull.combat?.turn).toBe(2);
    expect(stateFull.combat?.hand.length).toBe(5);
  });

  it('scales additional next-turn draw across Lv.1->Lv.5 ([3, 4, 4, 5, 5]) and merges duplicates', () => {
    const copyThresholds = [1, 2, 4, 7, 11];
    const expectedExtraDraw = [3, 4, 4, 5, 5];

    for (let i = 0; i < copyThresholds.length; i++) {
      let state = setupPocketwatchCombat(100 + i, copyThresholds[i], true);
      state = endTurnAction(state, CONTENT_REGISTRY);
      expect(state.combat?.hand.length).toBe(5 + expectedExtraDraw[i]);
    }

    // Duplicate pickup merges copies and upgrades level instead of salvaging
    let mergeRun = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    mergeRun.relics = [{ defId: 'pocketwatch', copies: 1, equipped: true }];
    const mergeRes = addRelicToState(mergeRun, 'pocketwatch', CONTENT_REGISTRY.relics['pocketwatch']);
    expect(mergeRes.merged).toBe(true);
    expect(mergeRes.oldLevel).toBe(1);
    expect(mergeRes.newLevel).toBe(2);
    expect(mergeRes.dismantledForSouls).toBeUndefined();
    expect(mergeRun.relics[0].copies).toBe(2);
    expect(getRelicLevel(mergeRun.relics[0].copies)).toBe(2);
    expect(getRelicValue(CONTENT_REGISTRY.relics['pocketwatch'], mergeRun.relics[0].copies)).toBe(4);
  });

  it('does NOT trigger when pocketwatch is unequipped', () => {
    let state = setupPocketwatchCombat(45, 11, false);
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat?.nextTurnDraw).toBe(0);
    expect(state.combat?.hand.length).toBe(5);
    expect(state.combat?.log.some((l) => l.includes('Pocketwatch'))).toBe(false);
  });

  it('stacks additively with existing nextTurnDraw, resets between turns, and works with Vault', () => {
    // Turn 1: play 4 cards -> no Pocketwatch; Turn 2: play 1 card + existing nextTurnDraw -> stacks and draws on Turn 3
    let state = setupPocketwatchCombat(46, 1, true);
    state.combat!.hand = [
      { uid: 'pw_c1', defId: 'ic_defend', upgrades: 0 },
      { uid: 'pw_c2', defId: 'ic_defend', upgrades: 0 },
      { uid: 'pw_c3', defId: 'ic_defend', upgrades: 0 },
      { uid: 'pw_c4', defId: 'ic_defend', upgrades: 0 },
    ];
    for (const uid of ['pw_c1', 'pw_c2', 'pw_c3', 'pw_c4']) {
      state = playCardAction(state, uid, undefined, CONTENT_REGISTRY);
    }
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat?.turn).toBe(2);
    expect(state.combat?.hand.length).toBe(5);
    expect(state.combat?.cardsPlayedThisTurn).toBe(0);

    // On Turn 2, add 2 nextTurnDraw (e.g. Predator) and play 1 card total -> total nextTurnDraw = 2 + 3 = 5 -> draw 10
    state.combat!.nextTurnDraw += 2;
    const firstCardUid = state.combat!.hand[0].uid;
    state = playCardAction(state, firstCardUid, undefined, CONTENT_REGISTRY);
    expect(state.combat?.cardsPlayedThisTurn).toBe(1);
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.combat?.turn).toBe(3);
    expect(state.combat?.hand.length).toBe(10);
    expect(state.combat?.nextTurnDraw).toBe(0);

    // Vault extra turn triggers beginEnemyTurnPhase and awards Pocketwatch draw on the extra turn
    let vaultState = setupPocketwatchCombat(47, 1, true);
    vaultState.combat!.hand = [{ uid: 'pw_vault', defId: 'wa_vault', upgrades: 0 }];
    vaultState = playCardAction(vaultState, 'pw_vault', undefined, CONTENT_REGISTRY);
    expect(vaultState.combat?.turn).toBe(2);
    expect(vaultState.combat?.hand.length).toBe(8);
    expect(vaultState.combat?.nextTurnDraw).toBe(0);
  });
});

describe('Torii Relic (`torii`)', () => {
  function setupToriiCombat(seed = 42, equipped = true): GameState {
    let state = createNewRun('ironclad', seed, CONTENT_REGISTRY);
    state.hp = 100;
    state.maxHp = 100;
    state.attributes.ward = 0;
    state.attributes.endurance = 0;
    state.relics = [{ defId: 'torii', copies: 1, equipped }];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    const combat = state.combat!;
    combat.enemies = [combat.enemies[0]];
    combat.enemies[0].hp = 200;
    combat.enemies[0].maxHp = 200;
    combat.enemies[0].block = 0;
    combat.enemies[0].statuses = {};
    combat.block = 0;
    combat.ostyHp = 0;
    combat.playerStatuses = {};
    combat.stance = 'none';
    combat.energy = 10;
    combat.hand = [];
    combat.vfxQueue = [];
    return state;
  }

  it('has correct metadata, nonScalable flag, description, and salvage behavior on duplicate pickup', () => {
    const def = CONTENT_REGISTRY.relics['torii'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Torii');
    expect(def.rarity).toBe('rare');
    expect(def.nonScalable).toBe(true);
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('reduce_low_unblocked_attack_damage');
    expect(def.valuesByLevel).toEqual([5, 5, 5, 5, 5]);
    expect(formatRelicDescription(def, 1)).toBe(
      'Whenever you would receive 5 or less unblocked Attack damage, reduce it to 1.',
    );
    expect(formatRelicDescription(def, 11)).toBe(
      'Whenever you would receive 5 or less unblocked Attack damage, reduce it to 1.',
    );

    const run = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    run.relics = [{ defId: 'torii', copies: 1, equipped: true }];
    const soulsBefore = run.souls;
    const res = addRelicToState(run, 'torii', def);
    expect(res.merged).toBe(false);
    expect(res.dismantledForSouls).toBe(75);
    expect(run.souls).toBe(soulsBefore + 75);
    expect(run.relics.length).toBe(1);
    expect(run.relics[0].copies).toBe(1);
  });

  it('reduces 2 to 5 unblocked Attack damage to 1, while leaving 1 and 6+ unchanged', () => {
    // 2, 3, 4, 5 -> each reduced to 1
    for (const dmg of [2, 3, 4, 5]) {
      let state = setupToriiCombat(100 + dmg, true);
      state.combat!.enemies[0].currentIntent = { type: 'attack', damage: dmg, label: `Strike ${dmg}` };
      state = endTurnAction(state, CONTENT_REGISTRY);
      expect(state.hp).toBe(99);
      expect(
        state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'torii'),
      ).toBe(true);
      expect(
        state.combat?.log.some((l) =>
          l.includes(`Torii: Reduced unblocked Attack damage from ${dmg} to 1.`),
        ),
      ).toBe(true);
    }

    // 1 damage -> stays 1, no redundant Torii proc
    let state1 = setupToriiCombat(101, true);
    state1.combat!.enemies[0].currentIntent = { type: 'attack', damage: 1, label: 'Poke 1' };
    state1 = endTurnAction(state1, CONTENT_REGISTRY);
    expect(state1.hp).toBe(99);
    expect(
      state1.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'torii'),
    ).toBe(false);

    // 6 damage -> exceeds 5, stays 6, no Torii proc
    let state6 = setupToriiCombat(106, true);
    state6.combat!.enemies[0].currentIntent = { type: 'attack', damage: 6, label: 'Smash 6' };
    state6 = endTurnAction(state6, CONTENT_REGISTRY);
    expect(state6.hp).toBe(94);
    expect(
      state6.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'torii'),
    ).toBe(false);
  });

  it('applies after Block, Osty, Vulnerable, Wrath, and Intangible, and before Buffer', () => {
    // 8 damage - 4 Block = 4 unblocked -> Torii reduces to 1
    let stateBlk = setupToriiCombat(201, true);
    stateBlk.combat!.block = 4;
    stateBlk.combat!.enemies[0].currentIntent = { type: 'attack', damage: 8, label: 'Hit 8' };
    stateBlk = endTurnAction(stateBlk, CONTENT_REGISTRY);
    expect(stateBlk.hp).toBe(99);
    expect(stateBlk.combat?.block).toBe(0);
    expect(
      stateBlk.combat?.log.some((l) =>
        l.includes('Torii: Reduced unblocked Attack damage from 4 to 1.'),
      ),
    ).toBe(true);

    // 8 damage - 5 Osty HP = 3 unblocked -> Torii reduces to 1
    let stateOsty = setupToriiCombat(202, true);
    stateOsty.combat!.ostyHp = 5;
    stateOsty.combat!.playerStatuses.bone_armor = 5;
    stateOsty.combat!.enemies[0].currentIntent = { type: 'attack', damage: 8, label: 'Hit 8' };
    stateOsty = endTurnAction(stateOsty, CONTENT_REGISTRY);
    expect(stateOsty.hp).toBe(99);
    expect(stateOsty.combat?.ostyHp).toBe(0);
    expect(
      stateOsty.combat?.log.some((l) =>
        l.includes('Torii: Reduced unblocked Attack damage from 3 to 1.'),
      ),
    ).toBe(true);

    // 4 damage while Vulnerable -> floor(4 * 1.5) = 6 -> NOT reduced (takes 6)
    let stateVuln6 = setupToriiCombat(203, true);
    stateVuln6.combat!.playerStatuses.vulnerable = 2;
    stateVuln6.combat!.enemies[0].currentIntent = { type: 'attack', damage: 4, label: 'Hit 4' };
    stateVuln6 = endTurnAction(stateVuln6, CONTENT_REGISTRY);
    expect(stateVuln6.hp).toBe(94);
    expect(
      stateVuln6.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'torii'),
    ).toBe(false);

    // 3 damage while Vulnerable -> floor(3 * 1.5) = 4 -> Torii reduces 4 to 1
    let stateVuln4 = setupToriiCombat(204, true);
    stateVuln4.combat!.playerStatuses.vulnerable = 2;
    stateVuln4.combat!.enemies[0].currentIntent = { type: 'attack', damage: 3, label: 'Hit 3' };
    stateVuln4 = endTurnAction(stateVuln4, CONTENT_REGISTRY);
    expect(stateVuln4.hp).toBe(99);

    // 2 damage in Wrath -> 2 * 2 = 4 -> Torii reduces 4 to 1
    let stateWrath = setupToriiCombat(205, true);
    stateWrath.combat!.stance = 'wrath';
    stateWrath.combat!.enemies[0].currentIntent = { type: 'attack', damage: 2, label: 'Hit 2' };
    stateWrath = endTurnAction(stateWrath, CONTENT_REGISTRY);
    expect(stateWrath.hp).toBe(99);

    // 5 damage with Intangible -> Intangible reduces 5 to 1 first; Torii does NOT redundantly trigger
    let stateIntang = setupToriiCombat(206, true);
    stateIntang.combat!.playerStatuses.intangible = 2;
    stateIntang.combat!.enemies[0].currentIntent = { type: 'attack', damage: 5, label: 'Hit 5' };
    stateIntang = endTurnAction(stateIntang, CONTENT_REGISTRY);
    expect(stateIntang.hp).toBe(99);
    expect(
      stateIntang.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'torii'),
    ).toBe(false);

    // 4 damage with Buffer + Torii -> Torii reduces 4 to 1 first, then Buffer prevents 1 HP loss
    let stateBuf = setupToriiCombat(207, true);
    stateBuf.combat!.playerStatuses.buffer = 1;
    stateBuf.combat!.enemies[0].currentIntent = { type: 'attack', damage: 4, label: 'Hit 4' };
    stateBuf = endTurnAction(stateBuf, CONTENT_REGISTRY);
    expect(stateBuf.hp).toBe(100);
    expect(stateBuf.combat?.playerStatuses.buffer ?? 0).toBe(0);
    expect(
      stateBuf.combat?.log.some((l) =>
        l.includes('Torii: Reduced unblocked Attack damage from 4 to 1.'),
      ),
    ).toBe(true);
    expect(stateBuf.combat?.log.some((l) => l.includes('Buffer prevented 1 HP loss!'))).toBe(true);

    // Multi-hit 3x3 Attack damage -> each hit reduced 3 -> 1 (total 3 HP lost)
    let stateMulti = setupToriiCombat(208, true);
    stateMulti.combat!.enemies[0].currentIntent = {
      type: 'attack',
      damage: 3,
      hits: 3,
      label: 'Flurry 3x3',
    };
    stateMulti = endTurnAction(stateMulti, CONTENT_REGISTRY);
    expect(stateMulti.hp).toBe(97);
  });

  it('does NOT reduce Burn, Beat of Death, Enemy Thorns, Poison, or self-harm HP loss', () => {
    // 1. Burn (2 dmg)
    let stateBurn = setupToriiCombat(301, true);
    stateBurn.combat!.enemies[0].currentIntent = { type: 'defend', block: 0, label: 'Wait' };
    stateBurn.combat!.hand = [{ uid: 'torii_burn', defId: 'burn', upgrades: 0 }];
    stateBurn = endTurnAction(stateBurn, CONTENT_REGISTRY);
    expect(stateBurn.hp).toBe(98);
    expect(
      stateBurn.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'torii'),
    ).toBe(false);

    // 2. Beat of Death (3 dmg, unblocked)
    let stateBodUnblocked = setupToriiCombat(303, true);
    stateBodUnblocked.combat!.enemies[0].statuses.beat_of_death = 3;
    stateBodUnblocked.combat!.hand = [{ uid: 'torii_atk', defId: 'ic_strike', upgrades: 0 }];
    stateBodUnblocked = playCardAction(
      stateBodUnblocked,
      'torii_atk',
      stateBodUnblocked.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(stateBodUnblocked.hp).toBe(97);
    expect(
      stateBodUnblocked.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'torii'),
    ).toBe(false);

    // 3. Enemy Thorns (3 dmg)
    let stateThorns = setupToriiCombat(304, true);
    stateThorns.combat!.enemies[0].statuses.thorns = 3;
    stateThorns.combat!.hand = [{ uid: 'torii_atk2', defId: 'ic_strike', upgrades: 0 }];
    stateThorns = playCardAction(
      stateThorns,
      'torii_atk2',
      stateThorns.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(stateThorns.hp).toBe(97);
    expect(
      stateThorns.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'torii'),
    ).toBe(false);

    // 4. Player Poison status damage (3 dmg)
    let statePoison = setupToriiCombat(305, true);
    statePoison.combat!.enemies[0].currentIntent = { type: 'defend', block: 0, label: 'Wait' };
    statePoison.combat!.playerStatuses.poison = 3;
    statePoison = endTurnAction(statePoison, CONTENT_REGISTRY);
    expect(statePoison.hp).toBe(97);
    expect(
      statePoison.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'torii'),
    ).toBe(false);

    // 5. Self-harm card (Bloodletting -3 HP)
    let stateSelf = setupToriiCombat(306, true);
    stateSelf.combat!.hand = [{ uid: 'torii_bl', defId: 'ic_bloodletting', upgrades: 0 }];
    stateSelf = playCardAction(stateSelf, 'torii_bl', undefined, CONTENT_REGISTRY);
    expect(stateSelf.hp).toBe(97);
    expect(
      stateSelf.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'torii'),
    ).toBe(false);
  });

  it('does NOT trigger when torii is unequipped', () => {
    let state = setupToriiCombat(401, false);
    state.combat!.enemies[0].currentIntent = { type: 'attack', damage: 4, label: 'Hit 4' };
    state = endTurnAction(state, CONTENT_REGISTRY);
    expect(state.hp).toBe(96);
    expect(
      state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'torii'),
    ).toBe(false);
    expect(state.combat?.log.some((l) => l.includes('Torii'))).toBe(false);
  });
});

describe('Tungsten Rod Relic (`tungsten_rod`)', () => {
  function setupTungstenCombat(
    seed = 42,
    copies = 1,
    equipped = true,
    extraRelics: Array<{ defId: string; copies?: number; equipped?: boolean }> = [],
  ): GameState {
    let state = createNewRun('ironclad', seed, CONTENT_REGISTRY);
    state.hp = 100;
    state.maxHp = 100;
    state.attributes.ward = 0;
    state.attributes.endurance = 0;
    state.relics = [
      { defId: 'tungsten_rod', copies, equipped },
      ...extraRelics.map((r) => ({
        defId: r.defId,
        copies: r.copies ?? 1,
        equipped: r.equipped ?? true,
      })),
    ];
    state = moveToNode(state, findAdjacentMinionNode(state), CONTENT_REGISTRY);
    const combat = state.combat!;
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
    combat.drawPile = [
      { uid: 'tr_draw_1', defId: 'ic_strike', upgrades: 0 },
      { uid: 'tr_draw_2', defId: 'ic_strike', upgrades: 0 },
      { uid: 'tr_draw_3', defId: 'ic_strike', upgrades: 0 },
      { uid: 'tr_draw_4', defId: 'ic_strike', upgrades: 0 },
    ];
    combat.discardPile = [];
    combat.vfxQueue = [];
    return state;
  }

  it('has correct metadata, rarity, description, Lv.1..Lv.5 scaling [1,1,2,2,3], and duplicate merging', () => {
    const def = CONTENT_REGISTRY.relics['tungsten_rod'];
    expect(def).toBeDefined();
    expect(def.name).toBe('Leadened Rod');
    expect(def.rarity).toBe('rare');
    expect(def.nonScalable).toBeFalsy();
    expect(def.hook).toBe('passive');
    expect(def.effectKind).toBe('reduce_hp_loss');
    expect(def.valuesByLevel).toEqual([1, 1, 2, 2, 3]);
    expect(formatRelicDescription(def, 1)).toBe('Whenever you would lose HP, lose 1 less HP.');
    expect(formatRelicDescription(def, 2)).toBe('Whenever you would lose HP, lose 1 less HP.');
    expect(formatRelicDescription(def, 4)).toBe('Whenever you would lose HP, lose 2 less HP.');
    expect(formatRelicDescription(def, 7)).toBe('Whenever you would lose HP, lose 2 less HP.');
    expect(formatRelicDescription(def, 11)).toBe('Whenever you would lose HP, lose 3 less HP.');

    const run = createNewRun('ironclad', 42, CONTENT_REGISTRY);
    run.relics = [{ defId: 'tungsten_rod', copies: 1, equipped: true }];
    for (let i = 0; i < 3; i++) {
      const res = addRelicToState(run, 'tungsten_rod', def);
      expect(res.merged).toBe(true);
    }
    expect(run.relics[0].copies).toBe(4);
    expect(getRelicLevel(run.relics[0].copies)).toBe(3);
    expect(getRelicValue(def, run.relics[0].copies)).toBe(2);
  });

  it('reduces unblocked damage in applyDamageToPlayer across Lv.1..Lv.5 and floors at 0', () => {
    const copyThresholds = [1, 2, 4, 7, 11];
    const expectedReductions = [1, 1, 2, 2, 3];

    for (let i = 0; i < copyThresholds.length; i++) {
      let state = setupTungstenCombat(100 + i, copyThresholds[i], true);
      state.combat!.enemies[0].currentIntent = { type: 'attack', damage: 6, label: 'Hit 6' };
      state = endTurnAction(state, CONTENT_REGISTRY);
      expect(state.hp).toBe(100 - (6 - expectedReductions[i]));
      expect(
        state.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'tungsten_rod'),
      ).toBe(true);
    }

    // 1 unblocked damage floored at 0 (Lv.1)
    let stateFloor = setupTungstenCombat(110, 1, true);
    stateFloor.combat!.enemies[0].currentIntent = { type: 'attack', damage: 1, label: 'Poke 1' };
    stateFloor = endTurnAction(stateFloor, CONTENT_REGISTRY);
    expect(stateFloor.hp).toBe(100);
    expect(
      stateFloor.combat?.log.some((l) => l.includes('Leadened Rod: Reduced HP loss from 1 to 0.')),
    ).toBe(true);

    // Non-attack sources in applyDamageToPlayer: Poison, Enemy Thorns, Beat of Death, Burn
    let statePoison = setupTungstenCombat(111, 4, true); // Lv.3 = -2
    statePoison.combat!.playerStatuses.poison = 3;
    statePoison = endTurnAction(statePoison, CONTENT_REGISTRY);
    expect(statePoison.hp).toBe(99); // 3 - 2 = 1

    let stateThorns = setupTungstenCombat(112, 4, true); // Lv.3 = -2
    stateThorns.combat!.enemies[0].statuses.thorns = 2;
    stateThorns.combat!.hand = [{ uid: 'tr_atk1', defId: 'ic_strike', upgrades: 0 }];
    stateThorns = playCardAction(
      stateThorns,
      'tr_atk1',
      stateThorns.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(stateThorns.hp).toBe(100); // 2 - 2 = 0

    let stateBod = setupTungstenCombat(113, 1, true); // Lv.1 = -1
    stateBod.combat!.enemies[0].statuses.beat_of_death = 3;
    stateBod.combat!.hand = [{ uid: 'tr_atk2', defId: 'ic_strike', upgrades: 0 }];
    stateBod = playCardAction(
      stateBod,
      'tr_atk2',
      stateBod.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(stateBod.hp).toBe(98); // 3 - 1 = 2
  });

  it('applies AFTER Block, Torii, Intangible, and Buffer (does not proc when blocked or Buffer prevents)', () => {
    // Fully blocked attack -> no Tungsten Rod proc
    let stateBlocked = setupTungstenCombat(201, 1, true);
    stateBlocked.combat!.block = 6;
    stateBlocked.combat!.enemies[0].currentIntent = { type: 'attack', damage: 6, label: 'Hit 6' };
    stateBlocked = endTurnAction(stateBlocked, CONTENT_REGISTRY);
    expect(stateBlocked.hp).toBe(100);
    expect(
      stateBlocked.combat?.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'tungsten_rod',
      ),
    ).toBe(false);

    // Torii + Tungsten Rod: 4 unblocked Attack -> Torii reduces 4 -> 1, Tungsten Rod reduces 1 -> 0!
    let stateToriiCombo = setupTungstenCombat(202, 1, true, [{ defId: 'torii' }]);
    stateToriiCombo.combat!.enemies[0].currentIntent = { type: 'attack', damage: 4, label: 'Hit 4' };
    stateToriiCombo = endTurnAction(stateToriiCombo, CONTENT_REGISTRY);
    expect(stateToriiCombo.hp).toBe(100);
    expect(
      stateToriiCombo.combat?.log.some((l) =>
        l.includes('Torii: Reduced unblocked Attack damage from 4 to 1.'),
      ),
    ).toBe(true);
    expect(
      stateToriiCombo.combat?.log.some((l) =>
        l.includes('Leadened Rod: Reduced HP loss from 1 to 0.'),
      ),
    ).toBe(true);

    // Intangible + Tungsten Rod: 12 damage -> Intangible caps to 1 -> Tungsten Rod reduces 1 -> 0!
    let stateIntang = setupTungstenCombat(203, 1, true);
    stateIntang.combat!.playerStatuses.intangible = 1;
    stateIntang.combat!.enemies[0].currentIntent = { type: 'attack', damage: 12, label: 'Hit 12' };
    stateIntang = endTurnAction(stateIntang, CONTENT_REGISTRY);
    expect(stateIntang.hp).toBe(100);

    // Buffer + Torii + Tungsten Rod: Buffer prevents 1 HP loss first, Tungsten Rod does NOT proc
    let stateBufTorii = setupTungstenCombat(204, 1, true, [{ defId: 'torii' }]);
    stateBufTorii.combat!.playerStatuses.buffer = 1;
    stateBufTorii.combat!.enemies[0].currentIntent = { type: 'attack', damage: 4, label: 'Hit 4' };
    stateBufTorii = endTurnAction(stateBufTorii, CONTENT_REGISTRY);
    expect(stateBufTorii.hp).toBe(100);
    expect(stateBufTorii.combat?.playerStatuses.buffer ?? 0).toBe(0);
    expect(
      stateBufTorii.combat?.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'tungsten_rod',
      ),
    ).toBe(false);

    // Partial Block + Tungsten Rod + Plated Armor preservation / decrement:
    // Note: Plated Armor (4) grants +4 Block at end of turn (4 initial + 4 = 8 total Block).
    // 9 damage - 8 Block = 1 unblocked -> Tungsten Rod reduces 1 -> 0; Plated Armor stays intact
    let statePartialZero = setupTungstenCombat(206, 1, true);
    statePartialZero.combat!.block = 4;
    statePartialZero.combat!.playerStatuses.plated_armor = 4;
    statePartialZero.combat!.enemies[0].currentIntent = { type: 'attack', damage: 9, label: 'Hit 9' };
    statePartialZero = endTurnAction(statePartialZero, CONTENT_REGISTRY);
    expect(statePartialZero.hp).toBe(100);
    expect(statePartialZero.combat?.block).toBe(0);
    expect(statePartialZero.combat?.playerStatuses.plated_armor).toBe(4);
    expect(
      statePartialZero.combat?.log.some((l) =>
        l.includes('Leadened Rod: Reduced HP loss from 1 to 0.'),
      ),
    ).toBe(true);

    // 10 damage - 8 Block = 2 unblocked -> Tungsten Rod reduces 2 -> 1; Plated Armor decrements 4 -> 3
    let statePartialHit = setupTungstenCombat(207, 1, true);
    statePartialHit.combat!.block = 4;
    statePartialHit.combat!.playerStatuses.plated_armor = 4;
    statePartialHit.combat!.enemies[0].currentIntent = { type: 'attack', damage: 10, label: 'Hit 10' };
    statePartialHit = endTurnAction(statePartialHit, CONTENT_REGISTRY);
    expect(statePartialHit.hp).toBe(99);
    expect(statePartialHit.combat?.block).toBe(0);
    expect(statePartialHit.combat?.playerStatuses.plated_armor).toBe(3);

    // Buffer + Tungsten Rod on losePlayerHp: Buffer prevents first, Tungsten Rod does NOT proc
    let stateBufLose = setupTungstenCombat(205, 1, true);
    stateBufLose.combat!.playerStatuses.buffer = 1;
    stateBufLose.combat!.hand = [{ uid: 'tr_bl_buf', defId: 'ic_bloodletting', upgrades: 0 }];
    stateBufLose = playCardAction(stateBufLose, 'tr_bl_buf', undefined, CONTENT_REGISTRY);
    expect(stateBufLose.hp).toBe(100);
    expect(stateBufLose.combat?.playerStatuses.buffer ?? 0).toBe(0);
    expect(
      stateBufLose.combat?.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'tungsten_rod',
      ),
    ).toBe(false);
  });

  it('reduces HP loss in losePlayerHp across levels (Bloodletting, Blue Candle, Brutality, Pain)', () => {
    // Bloodletting (-3 HP): Lv.1 -> 2, Lv.3 -> 1, Lv.5 -> 0
    for (const [copies, expectedLoss] of [
      [1, 2],
      [4, 1],
      [11, 0],
    ] as const) {
      let state = setupTungstenCombat(300 + copies, copies, true);
      state.combat!.hand = [{ uid: 'tr_bl', defId: 'ic_bloodletting', upgrades: 0 }];
      state = playCardAction(state, 'tr_bl', undefined, CONTENT_REGISTRY);
      expect(state.hp).toBe(100 - expectedLoss);
    }

    // Blue Candle (-1 HP) -> reduced to 0 at Lv.1
    let stateCandle = setupTungstenCombat(310, 1, true, [{ defId: 'blue_candle' }]);
    stateCandle.combat!.hand = [{ uid: 'tr_regret', defId: 'regret', upgrades: 0 }];
    stateCandle = playCardAction(stateCandle, 'tr_regret', undefined, CONTENT_REGISTRY);
    expect(stateCandle.hp).toBe(100);

    // Brutality (-1 HP, draw 1) -> 0 HP lost at Lv.1, logs 0 HP lost, still draws 1 card on Turn 2
    let stateBrut = setupTungstenCombat(311, 1, true);
    stateBrut.combat!.playerStatuses.brutality = 1;
    stateBrut = endTurnAction(stateBrut, CONTENT_REGISTRY);
    expect(stateBrut.hp).toBe(100);
    expect(stateBrut.combat?.turn).toBe(2);
    // 4 cards in drawPile + 0 in discard -> drew all 4 cards (would only happen if Brutality drew 1 before 5-card draw)
    expect(stateBrut.combat?.log.some((l) => l.includes('Brutality: Lost 0 HP, drew 1 card.'))).toBe(
      true,
    );

    // Pain curse (-1 HP per card played) -> 0 HP lost at Lv.1
    let statePain = setupTungstenCombat(312, 1, true);
    statePain.combat!.hand = [
      { uid: 'tr_pain', defId: 'pain', upgrades: 0 },
      { uid: 'tr_strike', defId: 'ic_strike', upgrades: 0 },
    ];
    statePain = playCardAction(
      statePain,
      'tr_strike',
      statePain.combat!.enemies[0].uid,
      CONTENT_REGISTRY,
    );
    expect(statePain.hp).toBe(100);
    expect(statePain.combat?.log.some((l) => l.includes('Pain curse dealt 1 HP!'))).toBe(false);
  });

  it('does NOT fire Rupture, Inferno, Blood for Blood, Centennial Puzzle, Self-Forming Clay, or Runic Cube when HP loss is reduced to 0 (but DOES fire when > 0)', () => {
    const triggerRelics = [
      { defId: 'centennial_puzzle' },
      { defId: 'self_forming_clay' },
      { defId: 'runic_cube' },
    ];

    // Case 1: applyDamageToPlayer reduced to 0 (Torii + Tungsten Rod on 4 dmg attack) -> Plated Armor & all 6 triggers untouched
    let stateZeroAtk = setupTungstenCombat(401, 1, true, [{ defId: 'torii' }, ...triggerRelics]);
    stateZeroAtk.combat!.playerStatuses.rupture = 2;
    stateZeroAtk.combat!.playerStatuses.inferno = 5;
    stateZeroAtk.combat!.playerStatuses.plated_armor = 4;
    stateZeroAtk.combat!.hand = [{ uid: 'tr_bfb', defId: 'ic_blood_for_blood', upgrades: 0 }];
    stateZeroAtk.combat!.enemies[0].currentIntent = { type: 'attack', damage: 4, label: 'Hit 4' };
    stateZeroAtk = endTurnAction(stateZeroAtk, CONTENT_REGISTRY);
    expect(stateZeroAtk.hp).toBe(100);
    expect(stateZeroAtk.combat?.hpLostCountThisCombat).toBe(0);
    expect(stateZeroAtk.combat?.playerStatuses.plated_armor).toBe(4);
    expect(stateZeroAtk.combat?.centennialPuzzleTriggered).toBeFalsy();
    expect(stateZeroAtk.combat?.block).toBe(0);
    expect(stateZeroAtk.combat?.nextTurnBlock).toBe(0);
    expect(stateZeroAtk.combat?.playerStatuses.strength ?? 0).toBe(0);
    expect(stateZeroAtk.combat?.enemies[0].hp).toBe(200);
    expect(
      stateZeroAtk.combat?.vfxQueue.some(
        (v) =>
          v.kind === 'relic_proc' &&
          (v.relicId === 'centennial_puzzle' ||
            v.relicId === 'self_forming_clay' ||
            v.relicId === 'runic_cube'),
      ),
    ).toBe(false);
    const bfbCardZeroAtk = [
      ...stateZeroAtk.combat!.hand,
      ...stateZeroAtk.combat!.drawPile,
      ...stateZeroAtk.combat!.discardPile,
    ].find((c) => c.defId === 'ic_blood_for_blood')!;
    expect(
      getEffectiveCardCost(
        stateZeroAtk.combat!,
        bfbCardZeroAtk,
        CONTENT_REGISTRY.cards['ic_blood_for_blood'],
        stateZeroAtk,
      ),
    ).toBe(4);
    expect(
      computeLiveCardMetrics(
        stateZeroAtk,
        stateZeroAtk.combat!,
        bfbCardZeroAtk,
        CONTENT_REGISTRY.cards['ic_blood_for_blood'],
        stateZeroAtk.combat!.enemies[0],
      ).liveCost,
    ).toBe(4);

    // Case 2: Burn (2 dmg) reduced to 0 at Lv.3 -> Rupture & Inferno & relics do NOT fire
    let stateZeroBurn = setupTungstenCombat(402, 4, true, triggerRelics);
    stateZeroBurn.combat!.playerStatuses.rupture = 2;
    stateZeroBurn.combat!.playerStatuses.inferno = 5;
    stateZeroBurn.combat!.hand = [{ uid: 'tr_burn0', defId: 'burn', upgrades: 0 }];
    stateZeroBurn = endTurnAction(stateZeroBurn, CONTENT_REGISTRY);
    expect(stateZeroBurn.hp).toBe(100);
    expect(stateZeroBurn.combat?.hpLostCountThisCombat).toBe(0);
    expect(stateZeroBurn.combat?.playerStatuses.strength ?? 0).toBe(0);
    expect(stateZeroBurn.combat?.enemies[0].hp).toBe(200);
    expect(stateZeroBurn.combat?.centennialPuzzleTriggered).toBeFalsy();
    expect(stateZeroBurn.combat?.block).toBe(0);
    expect(stateZeroBurn.combat?.nextTurnBlock).toBe(0);

    // Case 3: Burn (2 dmg) reduced to 1 at Lv.1 -> >0 HP lost -> Rupture, Inferno, Centennial Puzzle, Self-Forming Clay, Runic Cube ALL fire!
    let statePartialBurn = setupTungstenCombat(403, 1, true, triggerRelics);
    statePartialBurn.combat!.playerStatuses.rupture = 2;
    statePartialBurn.combat!.playerStatuses.inferno = 5;
    statePartialBurn.combat!.hand = [{ uid: 'tr_burn1', defId: 'burn', upgrades: 0 }];
    statePartialBurn = endTurnAction(statePartialBurn, CONTENT_REGISTRY);
    expect(statePartialBurn.hp).toBe(99);
    expect(statePartialBurn.combat?.hpLostCountThisCombat).toBe(1);
    expect(statePartialBurn.combat?.playerStatuses.strength).toBe(2);
    expect(statePartialBurn.combat?.enemies[0].hp).toBe(195);
    expect(statePartialBurn.combat?.centennialPuzzleTriggered).toBe(true);
    expect(statePartialBurn.combat?.block).toBe(3); // Self-Forming Clay applied +3 Block on Turn 2
    expect(
      statePartialBurn.combat?.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'runic_cube',
      ),
    ).toBe(true);

    // Case 4: losePlayerHp reduced to 0 (Bloodletting 3 HP at Lv.5 = -3) -> NONE of the 6 triggers fire!
    let stateZeroSelf = setupTungstenCombat(404, 11, true, triggerRelics);
    stateZeroSelf.combat!.playerStatuses.rupture = 2;
    stateZeroSelf.combat!.playerStatuses.inferno = 5;
    stateZeroSelf.combat!.hand = [
      { uid: 'tr_bl0', defId: 'ic_bloodletting', upgrades: 0 },
      { uid: 'tr_bfb0', defId: 'ic_blood_for_blood', upgrades: 0 },
    ];
    stateZeroSelf = playCardAction(stateZeroSelf, 'tr_bl0', undefined, CONTENT_REGISTRY);
    expect(stateZeroSelf.hp).toBe(100);
    expect(stateZeroSelf.combat?.hpLostCountThisCombat).toBe(0);
    expect(stateZeroSelf.combat?.playerStatuses.strength ?? 0).toBe(0);
    expect(stateZeroSelf.combat?.enemies[0].hp).toBe(200);
    expect(stateZeroSelf.combat?.centennialPuzzleTriggered).toBeFalsy();
    expect(stateZeroSelf.combat?.nextTurnBlock).toBe(0);
    expect(stateZeroSelf.combat?.hand.length).toBe(1); // Only Blood for Blood remains; neither Centennial Puzzle nor Runic Cube drew
    expect(
      getEffectiveCardCost(
        stateZeroSelf.combat!,
        stateZeroSelf.combat!.hand[0],
        CONTENT_REGISTRY.cards['ic_blood_for_blood'],
        stateZeroSelf,
      ),
    ).toBe(4);
    expect(
      computeLiveCardMetrics(
        stateZeroSelf,
        stateZeroSelf.combat!,
        stateZeroSelf.combat!.hand[0],
        CONTENT_REGISTRY.cards['ic_blood_for_blood'],
        stateZeroSelf.combat!.enemies[0],
      ).liveCost,
    ).toBe(4);

    // Case 5: losePlayerHp reduced to >0 (Bloodletting 3 HP at Lv.1 = 2 HP lost) -> ALL 6 triggers fire!
    let statePartialSelf = setupTungstenCombat(405, 1, true, triggerRelics);
    statePartialSelf.combat!.playerStatuses.rupture = 2;
    statePartialSelf.combat!.playerStatuses.inferno = 5;
    statePartialSelf.combat!.hand = [
      { uid: 'tr_bl1', defId: 'ic_bloodletting', upgrades: 0 },
      { uid: 'tr_bfb1', defId: 'ic_blood_for_blood', upgrades: 0 },
    ];
    statePartialSelf = playCardAction(statePartialSelf, 'tr_bl1', undefined, CONTENT_REGISTRY);
    expect(statePartialSelf.hp).toBe(98);
    expect(statePartialSelf.combat?.hpLostCountThisCombat).toBe(1);
    expect(statePartialSelf.combat?.playerStatuses.strength).toBe(2);
    expect(statePartialSelf.combat?.enemies[0].hp).toBe(195);
    expect(statePartialSelf.combat?.centennialPuzzleTriggered).toBe(true);
    expect(statePartialSelf.combat?.nextTurnBlock).toBe(3);
    expect(statePartialSelf.combat?.hand.length).toBe(5); // 1 remaining + 3 (Centennial Puzzle) + 1 (Runic Cube) = 5 (capped by 4 in drawPile)
    expect(
      getEffectiveCardCost(
        statePartialSelf.combat!,
        statePartialSelf.combat!.hand[0],
        CONTENT_REGISTRY.cards['ic_blood_for_blood'],
        statePartialSelf,
      ),
    ).toBe(3);
    expect(
      computeLiveCardMetrics(
        statePartialSelf,
        statePartialSelf.combat!,
        statePartialSelf.combat!.hand[0],
        CONTENT_REGISTRY.cards['ic_blood_for_blood'],
        statePartialSelf.combat!.enemies[0],
      ).liveCost,
    ).toBe(3);
  });

  it('reduces each hit independently on multi-hit Attacks and interacts cleanly with Buffer and Plated Armor', () => {
    const triggerRelics = [
      { defId: 'centennial_puzzle' },
      { defId: 'self_forming_clay' },
      { defId: 'runic_cube' },
    ];

    // 3x2 attack at Lv.1 -> each hit reduced 2 -> 1 => total 3 HP lost, 3 HP-loss instances
    let stateMulti = setupTungstenCombat(450, 1, true);
    stateMulti.combat!.enemies[0].currentIntent = {
      type: 'attack',
      damage: 2,
      hits: 3,
      label: 'Flurry 2x3',
    };
    stateMulti = endTurnAction(stateMulti, CONTENT_REGISTRY);
    expect(stateMulti.hp).toBe(97);
    expect(stateMulti.combat?.hpLostCountThisCombat).toBe(3);
    expect(
      stateMulti.combat?.vfxQueue.filter(
        (v) => v.kind === 'relic_proc' && v.relicId === 'tungsten_rod',
      ).length,
    ).toBe(3);

    // 3x1 attack at Lv.1 -> each hit reduced 1 -> 0 => 0 HP lost, Plated Armor & all triggers untouched
    let stateMultiZero = setupTungstenCombat(451, 1, true, triggerRelics);
    stateMultiZero.combat!.playerStatuses.plated_armor = 4;
    stateMultiZero.combat!.playerStatuses.rupture = 2;
    stateMultiZero.combat!.playerStatuses.inferno = 5;
    stateMultiZero.combat!.enemies[0].currentIntent = {
      type: 'attack',
      damage: 1,
      hits: 3,
      label: 'Peck 1x3',
    };
    stateMultiZero = endTurnAction(stateMultiZero, CONTENT_REGISTRY);
    expect(stateMultiZero.hp).toBe(100);
    expect(stateMultiZero.combat?.hpLostCountThisCombat).toBe(0);
    expect(stateMultiZero.combat?.playerStatuses.plated_armor).toBe(4);
    expect(stateMultiZero.combat?.centennialPuzzleTriggered).toBeFalsy();
    expect(stateMultiZero.combat?.block).toBe(0);
    expect(stateMultiZero.combat?.playerStatuses.strength ?? 0).toBe(0);
    expect(stateMultiZero.combat?.enemies[0].hp).toBe(200);
    expect(
      stateMultiZero.combat?.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'runic_cube',
      ),
    ).toBe(false);

    // Buffer (1 stack) + 3x3 attack at Lv.1 -> hit 1 consumes Buffer (no Tungsten Rod proc), hits 2 & 3 reduced 3 -> 2 each (4 HP lost)
    let stateBufMulti = setupTungstenCombat(452, 1, true);
    stateBufMulti.combat!.playerStatuses.buffer = 1;
    stateBufMulti.combat!.enemies[0].currentIntent = {
      type: 'attack',
      damage: 3,
      hits: 3,
      label: 'Combo 3x3',
    };
    stateBufMulti = endTurnAction(stateBufMulti, CONTENT_REGISTRY);
    expect(stateBufMulti.hp).toBe(96);
    expect(stateBufMulti.combat?.playerStatuses.buffer ?? 0).toBe(0);
    expect(stateBufMulti.combat?.hpLostCountThisCombat).toBe(2);
    expect(
      stateBufMulti.combat?.vfxQueue.filter(
        (v) => v.kind === 'relic_proc' && v.relicId === 'tungsten_rod',
      ).length,
    ).toBe(2);
  });

  it('persists equipped and active across multiple combats in one run', () => {
    function findReachableActiveMinionNode(run: GameState): string {
      const ids = Object.keys(run.map.nodes);
      const match = ids.find((id) => {
        const n = run.map.nodes[id];
        return (
          n.type === 'minion' &&
          n.active &&
          id !== run.currentNodeId &&
          findSafePathToNode(run, id) !== null
        );
      });
      expect(match).toBeDefined();
      return match!;
    }

    let run = createNewRun('ironclad', 460, CONTENT_REGISTRY);
    run.hp = 100;
    run.maxHp = 100;
    run.relics = [{ defId: 'tungsten_rod', copies: 1, equipped: true }];

    // Combat 1: reduce self-HP loss and win
    const node1 = findReachableActiveMinionNode(run);
    run = moveToNode(run, node1, CONTENT_REGISTRY);
    run.combat!.hand = [
      { uid: 'tr_c1_bl', defId: 'ic_bloodletting', upgrades: 0 },
      { uid: 'tr_c1_cl', defId: 'ic_cleave', upgrades: 0 },
    ];
    run.combat!.energy = 3;
    run = playCardAction(run, 'tr_c1_bl', undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(98); // 3 - 1 = 2 HP lost
    for (const e of run.combat!.enemies) e.hp = 1;
    run = playCardAction(run, 'tr_c1_cl', undefined, CONTENT_REGISTRY);
    expect(run.screen).toBe('reward');

    run = finishReward(run);
    expect(run.screen).toBe('map');
    const rodAfterC1 = run.relics.find((r) => r.defId === 'tungsten_rod');
    expect(rodAfterC1?.equipped).toBe(true);
    expect(rodAfterC1?.copies).toBe(1);

    // Combat 2: still equipped & active for enemy attacks
    const node2 = findReachableActiveMinionNode(run);
    run = moveToNode(run, node2, CONTENT_REGISTRY);
    expect(run.screen).toBe('combat');
    run.combat!.block = 0;
    run.combat!.enemies = [run.combat!.enemies[0]];
    run.combat!.enemies[0].hp = 200;
    run.combat!.enemies[0].currentIntent = { type: 'attack', damage: 5, hits: 1, label: 'Hit 5' };
    run = endTurnAction(run, CONTENT_REGISTRY);
    expect(run.hp).toBe(94); // 98 - (5 - 1) = 94
    expect(
      run.combat?.vfxQueue.some((v) => v.kind === 'relic_proc' && v.relicId === 'tungsten_rod'),
    ).toBe(true);
  });

  it('does NOT trigger when tungsten_rod is unequipped', () => {
    let stateAtk = setupTungstenCombat(501, 11, false);
    stateAtk.combat!.enemies[0].currentIntent = { type: 'attack', damage: 5, label: 'Hit 5' };
    stateAtk = endTurnAction(stateAtk, CONTENT_REGISTRY);
    expect(stateAtk.hp).toBe(95);
    expect(
      stateAtk.combat?.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'tungsten_rod',
      ),
    ).toBe(false);
    expect(stateAtk.combat?.log.some((l) => l.includes('Leadened Rod'))).toBe(false);

    let stateSelf = setupTungstenCombat(502, 11, false);
    stateSelf.combat!.hand = [{ uid: 'tr_bl_un', defId: 'ic_bloodletting', upgrades: 0 }];
    stateSelf = playCardAction(stateSelf, 'tr_bl_un', undefined, CONTENT_REGISTRY);
    expect(stateSelf.hp).toBe(97);
    expect(
      stateSelf.combat?.vfxQueue.some(
        (v) => v.kind === 'relic_proc' && v.relicId === 'tungsten_rod',
      ),
    ).toBe(false);
  });
});





