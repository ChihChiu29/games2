import { describe, expect, it } from 'vitest';
import { CONTENT_REGISTRY } from '../data/registry';
import {
  CONTINENT_3D_STRUCTURES,
  LANDMARK_FOOTPRINT_CLEARANCE,
  ROADSIDE_INTERACTABLE_PROPS,
} from '../engine/landmarks';
import {
  BOSS_SANCTUARY_RADIUS,
  generateWorldMap,
  REGION_GATE_BOSS,
} from '../engine/mapGen';
import {
  isPlayerFootprintWalkable,
  isWorldPointWalkable,
} from '../engine/worldCollisionData';

describe('World Map Boss Layout & Key Location Invariants', () => {
  const map = generateWorldMap(42, CONTENT_REGISTRY);
  const allNodes = Object.values(map.nodes);
  const bosses = allNodes.filter((n) => n.type === 'boss');
  const bonfires = allNodes.filter((n) => n.type === 'bonfire');

  it('places all 19 bosses on strictly walkable terrain (footprint radius = 24)', () => {
    expect(bosses.length).toBe(19);
    for (const b of bosses) {
      expect(
        isPlayerFootprintWalkable(b.x, b.y, 24),
        `Boss ${b.id} (${b.name}) at (${b.x},${b.y}) fails radius=24 walkability`,
      ).toBe(true);
    }
  });

  it('enforces >= 520px mainland boss-to-boss spacing and >= 380px on Region VI (strictly 2 bosses)', () => {
    const r6Bosses = bosses.filter((b) => b.areaIndex === 5);
    expect(r6Bosses.map((b) => b.id).sort()).toEqual([
      'gl_corrupt_heart',
      'gl_doormaker_gate',
    ]);

    for (let i = 0; i < bosses.length; i++) {
      for (let j = i + 1; j < bosses.length; j++) {
        const a = bosses[i];
        const b = bosses[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const bothR6 = a.areaIndex === 5 && b.areaIndex === 5;
        const minAllowed = bothR6 ? 380 : 520;
        expect(
          dist,
          `Bosses ${a.id} and ${b.id} are only ${dist.toFixed(1)}px apart (min ${minAllowed}px)`,
        ).toBeGreaterThanOrEqual(minAllowed);
      }
    }
  });

  it('maintains >= 580px opening journey buffer from starting bonfire to nearest boss', () => {
    const start = map.nodes.ex_bonfire_south;
    expect(start).toBeDefined();
    for (const b of bosses) {
      const dist = Math.hypot(b.x - start.x, b.y - start.y);
      expect(
        dist,
        `Boss ${b.id} is only ${dist.toFixed(1)}px from ex_bonfire_south (min 580px)`,
      ).toBeGreaterThanOrEqual(580);
    }
  });

  it('places a walkable bonfire within 140–420px of every Gatekeeper boss', () => {
    const gateIds = [...Object.values(REGION_GATE_BOSS), 'gl_doormaker_gate'];
    for (const gateId of gateIds) {
      const gate = map.nodes[gateId];
      expect(gate, `Missing gate boss ${gateId}`).toBeDefined();
      const nearestDist = Math.min(
        ...bonfires.map((bf) => Math.hypot(bf.x - gate.x, bf.y - gate.y)),
      );
      expect(
        nearestDist,
        `Gate boss ${gateId} nearest bonfire is ${nearestDist.toFixed(1)}px away`,
      ).toBeGreaterThanOrEqual(140);
      expect(
        nearestDist,
        `Gate boss ${gateId} nearest bonfire is ${nearestDist.toFixed(1)}px away`,
      ).toBeLessThanOrEqual(420);
    }
  });

  it('pairs every one of the 19 bosses 1-to-1 with a walkable aligned architectural monument', () => {
    for (const b of bosses) {
      const mon = CONTINENT_3D_STRUCTURES.find((s) => s.bossId === b.id);
      expect(mon, `Boss ${b.id} (${b.name}) lacks a 1-to-1 CONTINENT_3D_STRUCTURES monument`).toBeDefined();
      expect(
        isWorldPointWalkable(mon!.x, mon!.y),
        `Monument ${mon!.id} at (${mon!.x},${mon!.y}) is not walkable`,
      ).toBe(true);
      const dist = Math.hypot(mon!.x - b.x, mon!.y - b.y);
      expect(dist, `Monument ${mon!.id} too close to ${b.id}`).toBeGreaterThanOrEqual(LANDMARK_FOOTPRINT_CLEARANCE);
      expect(dist, `Monument ${mon!.id} too far from ${b.id}`).toBeLessThanOrEqual(95);
    }
  });

  it('enforces boss courtyard sanctuary clearance for dense encounters (>= 220px) and roadside props (>= 140px)', () => {
    for (const prop of ROADSIDE_INTERACTABLE_PROPS) {
      for (const b of bosses) {
        const dist = Math.hypot(prop.x - b.x, prop.y - b.y);
        expect(
          dist,
          `Roadside prop ${prop.id} crowds boss ${b.id} (${dist.toFixed(1)}px < 140px)`,
        ).toBeGreaterThanOrEqual(140);
      }
    }
    for (const seed of [42, 1337, 9001]) {
      const m = generateWorldMap(seed, CONTENT_REGISTRY);
      const denseNodes = Object.values(m.nodes).filter((n) => n.id.startsWith('dense_'));
      const mBosses = Object.values(m.nodes).filter((n) => n.type === 'boss');
      for (const dn of denseNodes) {
        for (const b of mBosses) {
          const dist = Math.hypot(dn.x - b.x, dn.y - b.y);
          expect(
            dist,
            `Dense node ${dn.id} violates BOSS_SANCTUARY_RADIUS around ${b.id} (${dist.toFixed(1)}px)`,
          ).toBeGreaterThanOrEqual(BOSS_SANCTUARY_RADIUS);
        }
      }
    }
  });

  it('maintains full handcrafted graph reachability from ex_bonfire_south to all 19 bosses', () => {
    const visited = new Set<string>(['ex_bonfire_south']);
    const queue = ['ex_bonfire_south'];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const node = map.nodes[cur];
      if (!node) continue;
      for (const next of node.connections) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    for (const b of bosses) {
      expect(visited.has(b.id), `Boss ${b.id} is unreachable in handcrafted graph`).toBe(true);
    }
  });
});
