import { describe, expect, it } from 'vitest';
import { CONTENT_REGISTRY } from '../data/registry';
import { computeLevelScaledSouls, getBaseLevelUpSouls } from '../engine/attributes';
import { formatCardSoulsDescription, resolveCard } from '../engine/cards';
import { computeLiveCardMetrics } from '../engine/combat';
import {
  createNewRun,
  dismantleRelicAction,
  moveToNode,
  playCardAction,
  resolveCombatChoiceAction,
  toggleEquipRelicAction,
} from '../engine/game';
import { formatRelicDescription, getRelicDismantleSouls } from '../engine/relics';

function startBattle(classId: string, seed: number, level: number) {
  let r = createNewRun(classId, seed, CONTENT_REGISTRY, 0, 'dev');
  r.level = level;
  const minionNode = Object.values(r.map.nodes).find((n) => n.type === 'minion' && n.active)!;
  r.playerX = minionNode.x;
  r.playerY = minionNode.y;
  r = moveToNode(r, minionNode.id, CONTENT_REGISTRY);
  r.combat!.energy = 10;
  return r;
}

describe('Level-Scaled Soul Rewards (Cards & Relics)', () => {
  it('Gilded Grasp (cl_hand_of_greed) grants ~2.5x level-up Souls on Fatal at Lv.1, Lv.10, and Lv.20', () => {
    for (const level of [1, 10, 20]) {
      let r = startBattle('ironclad', 4100 + level, level);
      r.souls = 0;
      const target = r.combat!.enemies[0];
      target.hp = 10;
      target.block = 0;
      // Add a second enemy so combat doesn't end and add battle victory souls
      r.combat!.enemies.push({ ...target, uid: 'dummy_alive', hp: 500, maxHp: 500 });
      const card = { uid: 'hog1', defId: 'cl_hand_of_greed', upgrades: 0 };
      r.combat!.hand = [card];

      const expected = computeLevelScaledSouls(r, 2.5, 135);
      const baseLvCost = getBaseLevelUpSouls(r);
      expect(Math.abs(expected - baseLvCost * 2.5)).toBeLessThanOrEqual(5);

      const metrics = computeLiveCardMetrics(r, r.combat!, card, CONTENT_REGISTRY.cards.cl_hand_of_greed, target, CONTENT_REGISTRY);
      expect(metrics.description).toContain(`${expected} Souls`);

      r = playCardAction(r, 'hog1', target.uid, CONTENT_REGISTRY);
      expect(r.souls).toBe(expected);
    }
  });

  it('Gilded Grasp+ scales at 3.5x level-up Souls and updates out-of-combat description', () => {
    const r = createNewRun('ironclad', 4200, CONTENT_REGISTRY);
    r.level = 15;
    const def = CONTENT_REGISTRY.cards.cl_hand_of_greed;
    const resolved = resolveCard({ uid: 'hog_u', defId: 'cl_hand_of_greed', upgrades: 1 }, def);
    const expected = computeLevelScaledSouls(r, 3.5, 190);
    const desc = formatCardSoulsDescription(resolved.description, resolved.effects, r);
    expect(desc).toContain(`${expected} Souls`);
    expect(expected).toBeGreaterThan(500);
  });

  it('Wish (Oath of Gold), Royal Tribute, Soul Tithe, Harvest, and Soul Rend all scale with player level', () => {
    let r = startBattle('watcher', 4300, 12);
    r.souls = 0;
    r.combat!.enemies[0].hp = 500;
    r.combat!.hand = [
      { uid: 'w1', defId: 'wa_wish', upgrades: 0 },
      { uid: 'rt1', defId: 'rg_royal_tribute', upgrades: 0 },
      { uid: 'st1', defId: 'soul_tithe', upgrades: 0 },
      { uid: 'hv1', defId: 'nb_harvest', upgrades: 0 },
      { uid: 'sr1', defId: 'soul_rend', upgrades: 0 },
    ];

    const expectedWish = computeLevelScaledSouls(r, 3.0, 160);
    const expectedTribute = computeLevelScaledSouls(r, 2.0, 110);
    const expectedTithe = computeLevelScaledSouls(r, 1.5, 80);
    const expectedHarvest = computeLevelScaledSouls(r, 1.5, 80);
    const expectedRend = computeLevelScaledSouls(r, 1.5, 80);

    r = playCardAction(r, 'w1', undefined, CONTENT_REGISTRY);
    const goldOpt = r.combat!.pendingChoice!.candidates.find((c) => c.defId === 'wish_souls')!;
    r = resolveCombatChoiceAction(r, [goldOpt.uid], CONTENT_REGISTRY);
    expect(r.souls).toBe(expectedWish);

    r = playCardAction(r, 'rt1', undefined, CONTENT_REGISTRY);
    expect(r.souls).toBe(expectedWish + expectedTribute);

    r = playCardAction(r, 'st1', undefined, CONTENT_REGISTRY);
    expect(r.souls).toBe(expectedWish + expectedTribute + expectedTithe);

    r = playCardAction(r, 'hv1', r.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r.souls).toBe(expectedWish + expectedTribute + expectedTithe + expectedHarvest);

    r = playCardAction(r, 'sr1', r.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(r.souls).toBe(expectedWish + expectedTribute + expectedTithe + expectedHarvest + expectedRend);
  });

  it('Thief Signet and relic dismantling scale with player level', () => {
    let r = startBattle('ironclad', 4400, 12);
    r.relics.push({ defId: 'thief_signet', copies: 1, equipped: true });
    const desc = formatRelicDescription(CONTENT_REGISTRY.relics.thief_signet, 1, r);
    const expectedKillBonus = computeLevelScaledSouls(r, 0.75, 38);
    expect(desc).toContain(`+${expectedKillBonus} bonus Souls`);

    r.souls = 0;
    const target = r.combat!.enemies[0];
    target.hp = 5;
    target.block = 0;
    r.combat!.enemies.push({ ...target, uid: 'dummy_alive', hp: 500, maxHp: 500 });
    r.combat!.hand = [{ uid: 'atk1', defId: 'ic_strike', upgrades: 0 }];
    r = playCardAction(r, 'atk1', target.uid, CONTENT_REGISTRY);
    expect(r.souls).toBe(expectedKillBonus);

    // Dismantle scales with level too
    let r2 = createNewRun('ironclad', 4401, CONTENT_REGISTRY);
    r2.level = 12;
    r2.souls = 0;
    r2.relics.push({ defId: 'thief_signet', copies: 2, equipped: false });
    const expectedDismantle = getRelicDismantleSouls(r2, 2);
    r2 = dismantleRelicAction(r2, 'thief_signet', CONTENT_REGISTRY);
    expect(r2.souls).toBe(expectedDismantle);
    expect(toggleEquipRelicAction).toBeDefined();
  });
});
