import { describe, expect, it } from 'vitest';
import { CONTENT_REGISTRY } from '../data/registry';
import { startCombat } from '../engine/combat';
import {
  buyShopItem,
  chooseEventOption,
  claimRelicReward,
  createNewRun,
  deserializeSave,
  resolveDeckChoiceAction,
  serializeSave,
} from '../engine/game';
import { getBottledCardDisplayName } from '../engine/relics';

describe('Interactive Deck Choice UI Flow (Relics & Events)', () => {
  it('opens a Skill picker upon claiming Bottled Lightning and starts combat with the chosen Skill in hand', () => {
    let run = createNewRun('ironclad', 9001, CONTENT_REGISTRY);
    run.deck.push({ uid: 'custom_skill_pick', defId: 'ic_shrug_it_off', upgrades: 1 });
    run.reward = {
      sourceNodeId: run.currentNodeId,
      soulsGained: 50,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'bottled_lightning',
      relicClaimed: false,
      relicPouchGained: false,
      isBoss: false,
    };

    run = claimRelicReward(run, CONTENT_REGISTRY);
    expect(run.pendingDeckChoice).toBeTruthy();
    expect(run.pendingDeckChoice!.kind).toBe('bottle_card');
    expect(run.pendingDeckChoice!.relicDefId).toBe('bottled_lightning');
    expect(run.pendingDeckChoice!.candidateUids).toContain('custom_skill_pick');
    // Only non-innate Skills should be candidates
    for (const uid of run.pendingDeckChoice!.candidateUids) {
      const card = run.deck.find((c) => c.uid === uid)!;
      expect(CONTENT_REGISTRY.cards[card.defId].type).toBe('skill');
    }

    // Persists safely across save/load before resolving
    const reloaded = deserializeSave(serializeSave(run))!;
    expect(reloaded.pendingDeckChoice?.kind).toBe('bottle_card');

    run = resolveDeckChoiceAction(reloaded, ['custom_skill_pick'], CONTENT_REGISTRY);
    expect(run.pendingDeckChoice).toBeNull();
    const inst = run.relics.find((r) => r.defId === 'bottled_lightning')!;
    expect(inst.bottledCardUid).toBe('custom_skill_pick');
    expect(getBottledCardDisplayName(inst, run, CONTENT_REGISTRY)).toBe('Brace & Draw+');

    // Starts combat with the exact chosen Skill in opening hand
    const hostileNode = Object.values(run.map.nodes).find((n) => n.type === 'minion')!;
    const inCombat = startCombat(run, hostileNode, CONTENT_REGISTRY);
    expect(inCombat.combat!.hand.some((c) => c.uid === 'custom_skill_pick')).toBe(true);
  });

  it('opens an Attack picker for Bottled Flame and Power picker for Bottled Tornado via Merchant purchase', () => {
    let run = createNewRun('ironclad', 9002, CONTENT_REGISTRY);
    run.souls = 9999;
    run.deck.push({ uid: 'picked_atk', defId: 'ic_bash', upgrades: 0 });
    run.deck.push({ uid: 'picked_pwr', defId: 'ic_inflame', upgrades: 0 });
    run.shop = {
      nodeId: run.currentNodeId,
      purifyCost: 75,
      purifyUsed: false,
      items: [
        { id: 'item_flame', kind: 'relic', defId: 'bottled_flame', price: 100, sold: false },
        { id: 'item_tornado', kind: 'relic', defId: 'bottled_tornado', price: 100, sold: false },
      ],
    };

    run = buyShopItem(run, 'item_flame', CONTENT_REGISTRY);
    expect(run.pendingDeckChoice?.kind).toBe('bottle_card');
    expect(run.pendingDeckChoice?.relicDefId).toBe('bottled_flame');
    expect(run.pendingDeckChoice?.candidateUids).toContain('picked_atk');
    run = resolveDeckChoiceAction(run, ['picked_atk'], CONTENT_REGISTRY);
    expect(run.relics.find((r) => r.defId === 'bottled_flame')?.bottledCardUid).toBe('picked_atk');

    run = buyShopItem(run, 'item_tornado', CONTENT_REGISTRY);
    expect(run.pendingDeckChoice?.kind).toBe('bottle_card');
    expect(run.pendingDeckChoice?.relicDefId).toBe('bottled_tornado');
    expect(run.pendingDeckChoice?.candidateUids).toEqual(['picked_pwr']);
    run = resolveDeckChoiceAction(run, ['picked_pwr'], CONTENT_REGISTRY);
    expect(run.relics.find((r) => r.defId === 'bottled_tornado')?.bottledCardUid).toBe('picked_pwr');
  });

  it('lets player choose exact cards to remove with Empty Cage (or skip with 0)', () => {
    let run = createNewRun('ironclad', 9003, CONTENT_REGISTRY);
    const targetA = run.deck[0].uid;
    const targetB = run.deck[1].uid;
    const startLen = run.deck.length;
    run.reward = {
      sourceNodeId: run.currentNodeId,
      soulsGained: 0,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'empty_cage',
      relicClaimed: false,
      relicPouchGained: false,
      isBoss: true,
    };

    run = claimRelicReward(run, CONTENT_REGISTRY);
    expect(run.pendingDeckChoice?.kind).toBe('remove_cards');
    expect(run.pendingDeckChoice?.allowZero).toBe(true);
    expect(run.pendingDeckChoice?.maxSelect).toBe(2);

    run = resolveDeckChoiceAction(run, [targetA, targetB], CONTENT_REGISTRY);
    expect(run.pendingDeckChoice).toBeNull();
    expect(run.deck).toHaveLength(startLen - 2);
    expect(run.deck.some((c) => c.uid === targetA || c.uid === targetB)).toBe(false);
  });

  it('lets player choose exact cards to Transform & Upgrade with Astrolabe and exact Starter with Archaic Tooth', () => {
    let run = createNewRun('ironclad', 9004, CONTENT_REGISTRY);
    const pick3 = run.deck.slice(0, 3).map((c) => c.uid);
    run.reward = {
      sourceNodeId: run.currentNodeId,
      soulsGained: 0,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'astrolabe',
      relicClaimed: false,
      relicPouchGained: false,
      isBoss: true,
    };

    run = claimRelicReward(run, CONTENT_REGISTRY);
    expect(run.pendingDeckChoice?.kind).toBe('transform_upgrade_cards');
    expect(run.pendingDeckChoice?.minSelect).toBe(3);
    expect(run.pendingDeckChoice?.maxSelect).toBe(3);

    run = resolveDeckChoiceAction(run, pick3, CONTENT_REGISTRY);
    expect(run.pendingDeckChoice).toBeNull();
    for (const oldUid of pick3) {
      expect(run.deck.some((c) => c.uid === oldUid)).toBe(false);
    }
    expect(run.deck.slice(0, 3).every((c) => c.upgrades === 1)).toBe(true);

    // Archaic Tooth: choose a specific remaining starter card
    const bashCard = run.deck.find((c) => c.defId === 'ic_bash')!;
    run.reward = {
      sourceNodeId: run.currentNodeId,
      soulsGained: 0,
      recoveredBloodstainSouls: 0,
      cardChoices: [],
      cardClaimed: true,
      relicDropId: 'archaic_tooth',
      relicClaimed: false,
      relicPouchGained: false,
      isBoss: false,
    };
    run = claimRelicReward(run, CONTENT_REGISTRY);
    expect(run.pendingDeckChoice?.kind).toBe('empower_starter_card');
    expect(run.pendingDeckChoice?.candidateUids).toContain(bashCard.uid);

    run = resolveDeckChoiceAction(run, [bashCard.uid], CONTENT_REGISTRY);
    expect(run.pendingDeckChoice).toBeNull();
    const updatedBash = run.deck.find((c) => c.uid === bashCard.uid)!;
    expect(updatedBash.ancientEmpowered).toBe(true);
    expect(updatedBash.upgrades).toBe(1);
  });

  it('opens a card picker for all upgrade events and resolves the event with the chosen card', () => {
    let run = createNewRun('ironclad', 9005, CONTENT_REGISTRY);
    const eventNode = Object.values(run.map.nodes).find((n) => n.type === 'event')!;
    run.event = {
      nodeId: eventNode.id,
      eventId: 'ashen_shrine',
      resolved: false,
      outcomeText: '',
    };
    run.screen = 'event';

    const chosenBash = run.deck.find((c) => c.defId === 'ic_bash')!;
    run = chooseEventOption(run, 'temper_blade', CONTENT_REGISTRY);
    expect(run.event!.resolved).toBe(false);
    expect(run.pendingDeckChoice?.kind).toBe('event_upgrade_card');
    expect(run.pendingDeckChoice?.candidateUids).toContain(chosenBash.uid);

    run = resolveDeckChoiceAction(run, [chosenBash.uid], CONTENT_REGISTRY);
    expect(run.pendingDeckChoice).toBeNull();
    expect(run.event!.resolved).toBe(true);
    expect(run.event!.outcomeDetails?.upgradedCardUid).toBe(chosenBash.uid);
    expect(run.deck.find((c) => c.uid === chosenBash.uid)!.upgrades).toBe(1);
    expect(run.map.nodes[eventNode.id].cleared).toBe(true);
  });
});
