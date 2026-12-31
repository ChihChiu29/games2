import { describe, expect, it } from 'vitest';
import { CONTENT_REGISTRY } from '../data/registry';
import { computeLevelScaledSouls } from '../engine/attributes';
import {
  chooseEventOption,
  createNewRun,
  moveToNode,
  playCardAction,
  restAtBonfire,
} from '../engine/game';
import { respawnMinionNodes } from '../engine/mapGen';

function clearActiveCombat(run: ReturnType<typeof createNewRun>) {
  let r = run;
  r.combat!.energy = 99;
  for (const e of r.combat!.enemies) {
    e.hp = 1;
    e.block = 0;
  }
  r.combat!.hand = [{ uid: 'finisher_aoe', defId: 'ic_cleave', upgrades: 1 }];
  return playCardAction(r, 'finisher_aoe', undefined, CONTENT_REGISTRY);
}

describe('v4.2.74 Progression Overhaul — Generous Healing, Souls & Respawnable Elites', () => {
  it('marks all 7 handcrafted regional Elites as respawnable Soul-Bounty Elites with escalating scales (2.5x..5.0x)', () => {
    const run = createNewRun('ironclad', 7401, CONTENT_REGISTRY, 0, 'dev');
    const bountyElites = Object.values(run.map.nodes).filter(
      (n) => n.type === 'elite' && n.respawnsOnRest,
    );
    expect(bountyElites.length).toBe(7);

    // Every region (0..5) has at least one respawnable Soul-Bounty Elite
    const coveredRegions = new Set(bountyElites.map((n) => n.areaIndex));
    expect(coveredRegions.size).toBe(6);

    for (const elite of bountyElites) {
      expect(elite.soulBountyScale).toBeGreaterThanOrEqual(2.5);
      expect(elite.soulBountyScale).toBeLessThanOrEqual(5.0);
    }

    // Dense random elites remain non-respawning one-time encounters
    const nonRespawnElites = Object.values(run.map.nodes).filter(
      (n) => n.type === 'elite' && !n.respawnsOnRest,
    );
    expect(nonRespawnElites.length).toBeGreaterThan(0);
  });

  it('respawns Soul-Bounty Elites on Bonfire Rest while keeping dense elites cleared', () => {
    let run = createNewRun('ironclad', 7402, CONTENT_REGISTRY, 0, 'dev');
    const bountyElite = run.map.nodes['ex_hollow_spire'];
    const denseElite = Object.values(run.map.nodes).find(
      (n) => n.type === 'elite' && !n.respawnsOnRest,
    )!;

    bountyElite.active = false;
    bountyElite.cleared = true;
    denseElite.active = false;
    denseElite.cleared = true;

    run = restAtBonfire(run, CONTENT_REGISTRY);
    expect(run.map.nodes['ex_hollow_spire'].active).toBe(true);
    expect(run.map.nodes[denseElite.id].active).toBe(false);
    expect(run.toast).toContain('Soul-Bounty Elites');

    // Direct respawnMinionNodes check
    run.map.nodes['gl_shield_spear'].active = false;
    respawnMinionNodes(run.map);
    expect(run.map.nodes['gl_shield_spear'].active).toBe(true);
  });

  it('pays level-scaled Soul Bounty on first and repeat kills, with guaranteed relic only on first kill', () => {
    let run = createNewRun('ironclad', 7403, CONTENT_REGISTRY, 0, 'dev');
    run.level = 15;
    run.attributes.luck = 0;
    const node = run.map.nodes['bc_south_fissure']; // 4.5x Lv-up Souls
    expect(node.soulBountyScale).toBe(4.5);

    const expectedBase = computeLevelScaledSouls(run, 4.5, 240);
    expect(expectedBase).toBeGreaterThanOrEqual(2500);

    // Unlock region gates so we can walk straight to Region V's Stone Effigy
    for (const n of Object.values(run.map.nodes)) {
      if (n.type === 'boss') n.cleared = true;
    }

    // First kill: guaranteed relic + full Soul Bounty
    run.currentNodeId = node.connections[0];
    run.playerX = node.x;
    run.playerY = node.y;
    run = moveToNode(run, node.id, CONTENT_REGISTRY);
    run = clearActiveCombat(run);
    expect(run.reward).toBeTruthy();
    expect(run.reward!.soulsGained).toBe(expectedBase);
    expect(run.reward!.relicDropId).not.toBeNull();
    expect(run.map.nodes[node.id].cleared).toBe(true);
    expect(run.map.nodes[node.id].active).toBe(false);

    // Rest at bonfire -> respawns!
    run.screen = 'map';
    run.reward = null;
    run = restAtBonfire(run, CONTENT_REGISTRY);
    expect(run.map.nodes[node.id].active).toBe(true);

    // Repeat kills: always pay full generous Soul Bounty, but relic drop is capped at 20% (not 100%)
    let repeatRelicDrops = 0;
    const trials = 25;
    for (let i = 0; i < trials; i++) {
      let sim = createNewRun('ironclad', 7500 + i, CONTENT_REGISTRY, 0, 'dev');
      sim.level = 15;
      sim.attributes.luck = 0;
      for (const n of Object.values(sim.map.nodes)) {
        if (n.type === 'boss') n.cleared = true;
      }
      sim.map.nodes[node.id].cleared = true;
      sim.map.nodes[node.id].active = true;
      sim.currentNodeId = node.connections[0];
      sim.playerX = node.x;
      sim.playerY = node.y;
      sim = moveToNode(sim, node.id, CONTENT_REGISTRY);
      sim = clearActiveCombat(sim);
      expect(sim.reward!.soulsGained).toBe(expectedBase);
      if (sim.reward!.relicDropId) repeatRelicDrops += 1;
    }
    expect(repeatRelicDrops).toBeLessThan(trials);
  });

  it('upgrades Cinder Draught (estus_sip) to heal 20/30 HP and cleanse all debuffs', () => {
    let run = createNewRun('ironclad', 7404, CONTENT_REGISTRY, 0, 'dev');
    const minion = Object.values(run.map.nodes).find((n) => n.type === 'minion' && n.active)!;
    run.hp = 30;
    run.maxHp = 100;
    run.playerX = minion.x;
    run.playerY = minion.y;
    run = moveToNode(run, minion.id, CONTENT_REGISTRY);
    run.combat!.energy = 5;
    run.combat!.playerStatuses.weak = 3;
    run.combat!.playerStatuses.vulnerable = 2;
    run.combat!.playerStatuses.frail = 2;
    run.combat!.hand = [{ uid: 'est1', defId: 'estus_sip', upgrades: 0 }];

    run = playCardAction(run, 'est1', undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(50);
    expect(run.combat!.playerStatuses.weak).toBeUndefined();
    expect(run.combat!.playerStatuses.vulnerable).toBeUndefined();
    expect(run.combat!.playerStatuses.frail).toBeUndefined();
  });

  it('upgrades Bind Wounds (cl_bandage_up) and Siphon (nb_siphon) with generous combat sustain', () => {
    let run = createNewRun('necrobinder', 7405, CONTENT_REGISTRY, 0, 'dev');
    const minion = Object.values(run.map.nodes).find((n) => n.type === 'minion' && n.active)!;
    run.hp = 30;
    run.maxHp = 100;
    run.playerX = minion.x;
    run.playerY = minion.y;
    run = moveToNode(run, minion.id, CONTENT_REGISTRY);
    run.combat!.energy = 5;
    run.combat!.block = 0;
    run.combat!.enemies[0].hp = 100;
    run.combat!.hand = [
      { uid: 'bw1', defId: 'cl_bandage_up', upgrades: 0 },
      { uid: 'sp1', defId: 'nb_siphon', upgrades: 0 },
    ];

    run = playCardAction(run, 'bw1', undefined, CONTENT_REGISTRY);
    expect(run.hp).toBe(40);
    expect(run.combat!.block).toBeGreaterThanOrEqual(6);

    run = playCardAction(run, 'sp1', run.combat!.enemies[0].uid, CONTENT_REGISTRY);
    expect(run.hp).toBe(48);
  });

  it('upgrades heal_full shrine events to grant +12 permanent Max HP and full heal', () => {
    let run = createNewRun('ironclad', 7406, CONTENT_REGISTRY, 0, 'dev');
    const baseMax = run.maxHp;
    run.hp = 20;
    const evNode = run.map.nodes['ex_hill_shrine'];
    evNode.eventId = 'cursed_reliquary';
    run.currentNodeId = evNode.connections[0];
    run.playerX = evNode.x;
    run.playerY = evNode.y;
    run = moveToNode(run, evNode.id, CONTENT_REGISTRY);
    run = chooseEventOption(run, 'rest_shrine', CONTENT_REGISTRY);

    expect(run.maxHp).toBe(baseMax + 12);
    expect(run.hp).toBe(run.maxHp);
    expect(run.bonusMaxHp).toBe(12);
  });
});
