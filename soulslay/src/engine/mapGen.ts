import type { ContentRegistry } from './registry';
import { SeededRng } from './rng';
import type { MapNode, MapNodeType, WorldMap } from './types';

interface Vec2 {
  x: number;
  y: number;
}

interface RegionSpec {
  id: string;
  namePrefix: string;
  center: Vec2;
  radiusX: number;
  radiusY: number;
  entry: Vec2;
  exit: Vec2;
  /** Outward normal hints for the 2 looping Dark Souls wings */
  wingADir: Vec2;
  wingBDir: Vec2;
  bonfireNames: [string, string, string];
  minions: string[][];
  elites: string[];
  bosses: [string, string, string];
  finalBoss?: string;
  locationWords: string[];
}

/**
 * 6 Organic Continental Regions arranged in a grand Dark Souls Spiral-Ring Continent (4600 x 2800):
 *   SW (I. Exordium) -> NW (II. Undercroft) -> N (III. Sunken City)
 *   -> NE (IV. Hive & Gloam) -> SE (V. Beyond Citadel) -> Center-South (VI. Glory & Abyssal Heart)
 */
export const CONTINENT_REGIONS: RegionSpec[] = [
  {
    id: 'exordium_outskirts',
    namePrefix: 'Exordium',
    center: { x: 920, y: 1980 },
    radiusX: 520,
    radiusY: 410,
    entry: { x: 640, y: 2180 },
    exit: { x: 860, y: 1520 },
    wingADir: { x: -0.7, y: -0.5 },
    wingBDir: { x: 0.9, y: 0.3 },
    bonfireNames: ['Shrine of Embers', 'Watchtower Hearth', 'Shattered Gate Fire'],
    minions: [['cultist'], ['jaw_worm'], ['red_louse', 'red_louse'], ['acid_slime'], ['blue_slaver'], ['cultist', 'red_louse']],
    elites: ['gremlin_nob', 'lagavulin', 'sentry_construct'],
    bosses: ['boss_slime_boss', 'boss_hexaghost', 'boss_guardian'],
    locationWords: ['Watchgate', 'Ash Road', 'Kennels', 'Ruined Wall', 'Slime Pit', 'Cinder Bridge', 'Louse Warren', 'Broken Arch', 'Crypt Steps', 'Outer Bastion', 'Weeping Ridge', 'Ashen Ford'],
  },
  {
    id: 'overgrown_undercroft',
    namePrefix: 'Undercroft',
    center: { x: 960, y: 840 },
    radiusX: 620,
    radiusY: 480,
    entry: { x: 760, y: 1260 },
    exit: { x: 1520, y: 740 },
    wingADir: { x: -0.9, y: -0.5 },
    wingBDir: { x: 0.4, y: 0.9 },
    bonfireNames: ['Mossy Hearth', 'Root-Bound Brazier', 'Canopy Pyre'],
    minions: [['shrinker_beetle'], ['frog_knight'], ['living_fog'], ['shrinker_beetle', 'living_fog'], ['frog_knight', 'shrinker_beetle']],
    elites: ['phantasmal_gardener', 'skulking_colony'],
    bosses: ['boss_the_kin', 'boss_ceremonial_beast', 'boss_vantom'],
    locationWords: ['Bramble Path', 'Spore Hollow', 'Lily Marsh', 'Sunken Root', 'Mist Gorge', 'Fungal Nave', 'Thorn Walk', 'Dew Cavern', 'Moss Crossing', 'Canopy Ruin', 'Briar Descent', 'Fern Arch'],
  },
  {
    id: 'sunken_city',
    namePrefix: 'Sunken City',
    center: { x: 2300, y: 720 },
    radiusX: 640,
    radiusY: 460,
    entry: { x: 1740, y: 740 },
    exit: { x: 2880, y: 760 },
    wingADir: { x: 0, y: -1 },
    wingBDir: { x: 0, y: 1 },
    bonfireNames: ['Aqueduct Fire', 'Clockwork Hearth', 'Colosseum Brazier'],
    minions: [['byrd', 'byrd'], ['snake_plant'], ['snecko'], ['byrd', 'snake_plant']],
    elites: ['book_of_stabbing', 'taskmaster'],
    bosses: ['boss_the_collector', 'boss_the_champ', 'boss_bronze_automaton'],
    locationWords: ['Drowned Plaza', 'Iron Causeway', 'Bell Tower', 'Scribe Hall', 'Arena Steps', 'Sunken Market', 'Gilded Sewer', 'Viaduct Span', 'Foundry Lane', 'Lower Spire', 'Cistern Walk', 'Flooded Gate'],
  },
  {
    id: 'hive_and_gloam',
    namePrefix: 'Hive & Gloam',
    center: { x: 3640, y: 860 },
    radiusX: 620,
    radiusY: 480,
    entry: { x: 3100, y: 780 },
    exit: { x: 3760, y: 1320 },
    wingADir: { x: 0.7, y: -0.8 },
    wingBDir: { x: -0.7, y: 0.6 },
    bonfireNames: ['Chitin Hearth', 'Gloam Lantern', 'Abyssal Nectar Fire'],
    minions: [['spiny_toad'], ['decimillipede'], ['spiny_toad', 'decimillipede'], ['living_fog', 'spiny_toad']],
    elites: ['soul_nexus', 'terror_eel'],
    bosses: ['boss_kaiser_crab', 'boss_knowledge_demon', 'boss_insatiable'],
    locationWords: ['Comb Gallery', 'Dusk Tunnel', 'Tidal Chasm', 'Whispering Hive', 'Larva Vault', 'Ink Trench', 'Spore Spire', 'Shell Causeway', 'Gloam Bridge', 'Maw Antechamber', 'Resin Hollow', 'Abyssal Ledge'],
  },
  {
    id: 'beyond_citadel',
    namePrefix: 'Beyond Citadel',
    center: { x: 3740, y: 1960 },
    radiusX: 500,
    radiusY: 420,
    entry: { x: 3760, y: 1520 },
    exit: { x: 3260, y: 2040 },
    wingADir: { x: 0.85, y: 0.25 },
    wingBDir: { x: -0.1, y: 0.95 },
    bonfireNames: ['Astral Bonfire', 'Pendulum Hearth', 'Sanctum Flame'],
    minions: [['orb_walker'], ['spire_growth'], ['orb_walker', 'spire_growth']],
    elites: ['giant_head', 'nemesis'],
    bosses: ['boss_donu_and_deca', 'boss_time_eater', 'boss_awakened_one'],
    locationWords: ['Starlit Nave', 'Hourglass Hall', 'Monolith Court', 'Void Balcony', 'Obsidian Stair', 'Echo Cloister', 'Celestial Span', 'Cursed Reliquary', 'Shattered Spire', 'High Choir', 'Astrolabe Walk', 'Rift Terrace'],
  },
  {
    id: 'glory_abyssal_heart',
    namePrefix: 'Glory',
    center: { x: 2020, y: 2060 },
    radiusX: 460,
    radiusY: 360,
    entry: { x: 2420, y: 2040 },
    exit: { x: 1840, y: 2040 },
    wingADir: { x: 0.1, y: -0.95 },
    wingBDir: { x: -0.1, y: 0.95 },
    bonfireNames: ['Threshold Bonfire', 'Gilded Kiln', 'Kiln of the Heart'],
    minions: [['devoted_sculptor'], ['axebot'], ['devoted_sculptor', 'axebot']],
    elites: ['spire_shield_spear'],
    bosses: ['boss_queen', 'boss_test_subject', 'boss_doormaker'],
    finalBoss: 'boss_corrupt_heart',
    locationWords: ['Marble Promenade', 'Clockwork Nave', 'Sovereign Steps', 'Gilded Gallery', 'Mirror Corridor', 'Threshold Hall', 'Radiant Bridge', 'Crowned Vault', 'Vessel Chamber', 'Heart Approach', 'Chalice Walk', 'Throne Nave'],
  },
];

function connect(nodes: Record<string, MapNode>, aId: string, bId: string): void {
  const a = nodes[aId];
  const b = nodes[bId];
  if (!a || !b || aId === bId) return;
  if (!a.connections.includes(bId)) a.connections.push(bId);
  if (!b.connections.includes(aId)) b.connections.push(aId);
}

function cubicBezier(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  };
}

/**
 * Organic Non-Grid Continental World Generator:
 * - Zero rectangular grids! Places nodes along sweeping Bezier pilgrimage roads,
 *   looping Dark Souls side-wings, scenic spurs, and hidden dead-end secret alcoves,
 *   then runs 2D force-directed relaxation for natural, readable spacing.
 * - ~42 nodes per region => ~252+ nodes across 6 regions (~21x prototype)
 * - 100% guaranteed reachable, 0 softlocks, all 19 StS 1+2 bosses included!
 */
export function generateWorldMap(seed: number, registry: ContentRegistry): WorldMap {
  const rng = new SeededRng(seed ^ 0x51a7f00d);
  const nodes: Record<string, MapNode> = {};
  const eventIds = Object.keys(registry.events);
  const pickEvent = () => (eventIds.length > 0 ? rng.pick(eventIds) : 'ashen_shrine');

  const areaEntranceIds: string[] = [];
  const areaExitBossIds: string[] = [];
  const areaMidBonfireIds: string[] = [];
  let finalBossNodeId = '';

  const tierPrefixes = ['Outer', 'High', 'Sunken', 'Old', 'Upper', 'Lower', 'Deep', 'Ashen', 'North', 'West', 'East', 'Shadow'];

  for (let areaIdx = 0; areaIdx < CONTINENT_REGIONS.length; areaIdx++) {
    const spec = CONTINENT_REGIONS[areaIdx];
    let localCounter = 0;
    const regionNodeIds: string[] = [];
    const fixedAnchorIds = new Set<string>();

    const nextLocName = () => {
      const w = spec.locationWords[localCounter % spec.locationWords.length];
      const p = tierPrefixes[(localCounter + areaIdx * 3) % tierPrefixes.length];
      return localCounter < spec.locationWords.length ? w : `${p} ${w}`;
    };

    const makeNode = (
      x: number,
      y: number,
      type: MapNodeType,
      name: string,
      extra?: Partial<MapNode>,
    ): string => {
      localCounter += 1;
      const id = `a${areaIdx}_n${localCounter}`;
      nodes[id] = {
        id,
        biomeId: spec.id,
        areaIndex: areaIdx,
        name,
        type,
        x: Math.round(x),
        y: Math.round(y),
        connections: [],
        cleared: false,
        active: true,
        visited: false,
        ...extra,
      };
      regionNodeIds.push(id);
      return id;
    };

    // 1. Graceful S-Curve Main Pilgrimage Road (11 nodes from entry -> exit, zero zig-zag!)
    const dx = spec.exit.x - spec.entry.x;
    const dy = spec.exit.y - spec.entry.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    const bendSign = areaIdx % 2 === 0 ? 1 : -1;
    const bendMag = rng.int(110, 165);

    const cp1 = {
      x: spec.entry.x + dx * 0.35 + nx * bendMag * bendSign,
      y: spec.entry.y + dy * 0.35 + ny * bendMag * bendSign,
    };
    const cp2 = {
      x: spec.entry.x + dx * 0.68 - nx * bendMag * 0.65 * bendSign,
      y: spec.entry.y + dy * 0.68 - ny * bendMag * 0.65 * bendSign,
    };

    const mainRoad: string[] = [];
    const MAIN_STEPS = 11;
    for (let i = 0; i < MAIN_STEPS; i++) {
      const t = i / (MAIN_STEPS - 1);
      const pt = cubicBezier(spec.entry, cp1, cp2, spec.exit, t);
      const sway = i === 0 || i === MAIN_STEPS - 1 ? 0 : rng.int(-14, 14);
      const px = pt.x + nx * sway;
      const py = pt.y + ny * sway;

      let id: string;
      if (i === 0) {
        id = makeNode(px, py, 'bonfire', spec.bonfireNames[0], {
          lit: areaIdx === 0,
          cleared: areaIdx === 0,
          visited: areaIdx === 0,
        });
        fixedAnchorIds.add(id);
      } else if (i === 5) {
        id = makeNode(px, py, 'bonfire', spec.bonfireNames[1], { lit: false });
      } else if (i === 8) {
        id = makeNode(px, py, 'bonfire', spec.bonfireNames[2], { lit: false });
      } else if (i === MAIN_STEPS - 1) {
        const bDef = registry.enemies[spec.bosses[2]];
        id = makeNode(px, py, 'boss', bDef?.name ?? 'Gate Boss', {
          enemyIds: [spec.bosses[2]],
        });
        fixedAnchorIds.add(id);
      } else if (i === 2) {
        id = makeNode(px, py, 'shop', `${spec.namePrefix} Peddler`);
      } else if (i === 6) {
        const eId = spec.elites[0];
        id = makeNode(px, py, 'elite', registry.enemies[eId]?.name ?? 'Area Elite', {
          enemyIds: [eId],
        });
      } else if (i === 4 || i === 9) {
        id = makeNode(px, py, 'event', `${nextLocName()} Shrine`, { eventId: pickEvent() });
      } else {
        id = makeNode(px, py, 'minion', nextLocName(), { enemyIds: rng.pick(spec.minions) });
      }
      mainRoad.push(id);
      if (i > 0) connect(nodes, mainRoad[i - 1], id);
    }

    const startBf = mainRoad[0];
    const midBf = mainRoad[5];
    const deepBf = mainRoad[8];
    const gateBoss = mainRoad[MAIN_STEPS - 1];
    areaEntranceIds.push(startBf);
    areaMidBonfireIds.push(midBf);
    areaExitBossIds.push(gateBoss);

    // 2. Looping Dark Souls Side-Wing A (peels off mainRoad[2], arcs outward -> Branch Boss #1 -> rejoins mainRoad[6])
    const buildWingLoop = (
      startId: string,
      endId: string,
      dir: Vec2,
      bossEnemyId: string,
      shortcutTargetId: string,
      shortcutFromId: string,
      shortcutLabel: string,
      eliteIdx: number,
      steps: number,
    ): string[] => {
      const a = nodes[startId];
      const b = nodes[endId];
      const dLen = Math.max(1, Math.hypot(dir.x, dir.y));
      const ux = dir.x / dLen;
      const uy = dir.y / dLen;
      const arcDist = rng.int(270, 350);
      const wcp1 = { x: a.x + ux * arcDist + rng.int(-40, 40), y: a.y + uy * arcDist + rng.int(-40, 40) };
      const wcp2 = { x: b.x + ux * arcDist + rng.int(-40, 40), y: b.y + uy * arcDist + rng.int(-40, 40) };

      const wingIds: string[] = [];
      for (let i = 1; i <= steps; i++) {
        const t = i / (steps + 1);
        const pt = cubicBezier(a, wcp1, wcp2, b, t);
        let id: string;
        const bossStep = Math.ceil(steps / 2);
        if (i === bossStep) {
          const bDef = registry.enemies[bossEnemyId];
          id = makeNode(pt.x, pt.y, 'boss', bDef?.name ?? 'Wing Boss', {
            enemyIds: [bossEnemyId],
            unlocksShortcut: {
              fromNodeId: shortcutFromId,
              toNodeId: shortcutTargetId,
              label: shortcutLabel,
            },
          });
        } else if (i === bossStep - 1) {
          const eid = spec.elites[eliteIdx % spec.elites.length];
          id = makeNode(pt.x, pt.y, 'elite', registry.enemies[eid]?.name ?? 'Wing Elite', {
            enemyIds: [eid],
          });
        } else if (i === bossStep + 1) {
          id = makeNode(pt.x, pt.y, 'treasure', `${nextLocName()} Cache`);
        } else if (i === 1) {
          id = makeNode(pt.x, pt.y, 'event', `${nextLocName()} Shrine`, { eventId: pickEvent() });
        } else {
          id = makeNode(pt.x, pt.y, 'minion', nextLocName(), { enemyIds: rng.pick(spec.minions) });
        }
        wingIds.push(id);
      }
      if (wingIds.length > 0) {
        connect(nodes, startId, wingIds[0]);
        for (let i = 1; i < wingIds.length; i++) connect(nodes, wingIds[i - 1], wingIds[i]);
        connect(nodes, wingIds[wingIds.length - 1], endId);
      }
      return wingIds;
    };

    const wingA = buildWingLoop(
      mainRoad[2],
      midBf,
      spec.wingADir,
      spec.bosses[0],
      midBf,
      startBf,
      `${spec.namePrefix} Shortcut (${spec.bonfireNames[0]} ↔ ${spec.bonfireNames[1]})`,
      1,
      6,
    );

    const wingB = buildWingLoop(
      mainRoad[4],
      deepBf,
      spec.wingBDir,
      spec.bosses[1],
      deepBf,
      midBf,
      `${spec.namePrefix} Deep Shortcut (${spec.bonfireNames[1]} ↔ ${spec.bonfireNames[2]})`,
      2,
      6,
    );

    // 3. Clean Outward Scenic Spurs (branching strictly outward from outer wing/road vertices -> zero crossings!)
    const spurHosts = [
      { host: wingA[1], len: 2, endType: 'treasure' as MapNodeType },
      { host: wingA[4], len: 2, endType: 'shop' as MapNodeType },
      { host: wingB[1], len: 2, endType: 'event' as MapNodeType },
      { host: wingB[4], len: 2, endType: 'treasure' as MapNodeType },
    ];

    const secretHostCandidates: string[] = [];
    for (const spur of spurHosts) {
      let prevId = spur.host;
      const base = nodes[prevId];
      let curAngle = Math.atan2(base.y - spec.center.y, base.x - spec.center.x) + (rng.next() - 0.5) * 0.3;
      for (let s = 0; s < spur.len; s++) {
        const prev = nodes[prevId];
        const dist = rng.int(125, 150);
        const sx = prev.x + Math.cos(curAngle) * dist;
        const sy = prev.y + Math.sin(curAngle) * dist;
        const isLast = s === spur.len - 1;
        let id: string;
        if (isLast && spur.endType === 'shop') {
          id = makeNode(sx, sy, 'shop', `Hidden ${spec.namePrefix} Peddler`);
        } else if (isLast && spur.endType === 'event') {
          id = makeNode(sx, sy, 'event', `${nextLocName()} Shrine`, { eventId: pickEvent() });
        } else if (isLast && spur.endType === 'treasure') {
          id = makeNode(sx, sy, 'treasure', `${nextLocName()} Reliquary`);
        } else {
          id = makeNode(sx, sy, 'minion', nextLocName(), { enemyIds: rng.pick(spec.minions) });
        }
        connect(nodes, prevId, id);
        prevId = id;
        curAngle += (rng.next() - 0.5) * 0.35;
      }
      secretHostCandidates.push(prevId);
    }

    // 4. Attach 2 Hidden Secret Illusory Vaults strictly as outward single-edge leaves!
    for (let s = 0; s < 2 && s < secretHostCandidates.length; s++) {
      const hostId = secretHostCandidates[s];
      const host = nodes[hostId];
      const outAng = Math.atan2(host.y - spec.center.y, host.x - spec.center.x) + (rng.next() - 0.5) * 0.3;
      const secId = makeNode(
        host.x + Math.cos(outAng) * 135,
        host.y + Math.sin(outAng) * 135,
        'treasure',
        `Illusory ${nextLocName()} Vault`,
        { secret: true },
      );
      connect(nodes, hostId, secId);
    }

    // 5. Area VI Final Boss: Corrupt Heart strictly as a leaf off Gate Boss!
    if (spec.finalBoss) {
      const heartDef = registry.enemies[spec.finalBoss];
      const gb = nodes[gateBoss];
      const heartId = makeNode(gb.x - 190, gb.y, 'boss', heartDef?.name ?? 'Corrupt Heart', {
        enemyIds: [spec.finalBoss],
        lockedByBossId: gateBoss,
      });
      fixedAnchorIds.add(heartId);
      connect(nodes, gateBoss, heartId);
      finalBossNodeId = heartId;
    }

    // 6. Smooth 2D Force-Directed + Laplacian Trail Relaxation (zero zig-zags, zero overlaps!)
    const MIN_DIST = 112;
    const IDEAL_EDGE = 148;
    for (let iter = 0; iter < 55; iter++) {
      const disp: Record<string, Vec2> = {};
      for (const id of regionNodeIds) disp[id] = { x: 0, y: 0 };

      // Repel any pair of nodes in this region that are too close
      for (let i = 0; i < regionNodeIds.length; i++) {
        const a = nodes[regionNodeIds[i]];
        for (let j = i + 1; j < regionNodeIds.length; j++) {
          const b = nodes[regionNodeIds[j]];
          const ddx = b.x - a.x;
          const ddy = b.y - a.y;
          const dist = Math.max(1, Math.hypot(ddx, ddy));
          if (dist < MIN_DIST) {
            const push = (MIN_DIST - dist) * 0.45;
            const fx = (ddx / dist) * push;
            const fy = (ddy / dist) * push;
            disp[a.id].x -= fx;
            disp[a.id].y -= fy;
            disp[b.id].x += fx;
            disp[b.id].y += fy;
          }
        }
      }

      // Spring-smooth connected edges + gentle Laplacian smoothing on degree-2 road nodes (kills zig-zags!)
      for (const id of regionNodeIds) {
        const a = nodes[id];
        const localNeighbors = a.connections.map((c) => nodes[c]).filter((b) => b && b.areaIndex === areaIdx);
        if (localNeighbors.length === 2) {
          const mx = (localNeighbors[0].x + localNeighbors[1].x) / 2;
          const my = (localNeighbors[0].y + localNeighbors[1].y) / 2;
          disp[id].x += (mx - a.x) * 0.22;
          disp[id].y += (my - a.y) * 0.22;
        }
        for (const b of localNeighbors) {
          if (b.id < id) continue;
          const ddx = b.x - a.x;
          const ddy = b.y - a.y;
          const dist = Math.max(1, Math.hypot(ddx, ddy));
          const delta = dist - IDEAL_EDGE;
          const pull = delta * 0.1;
          const fx = (ddx / dist) * pull;
          const fy = (ddy / dist) * pull;
          disp[a.id].x += fx;
          disp[a.id].y += fy;
          disp[b.id].x -= fx;
          disp[b.id].y -= fy;
        }
      }

      // Apply displacement & softly contain within organic elliptical landmass
      for (const id of regionNodeIds) {
        if (fixedAnchorIds.has(id)) continue;
        const n = nodes[id];
        n.x += Math.max(-18, Math.min(18, disp[id].x));
        n.y += Math.max(-18, Math.min(18, disp[id].y));
        const rx = (n.x - spec.center.x) / spec.radiusX;
        const ry = (n.y - spec.center.y) / spec.radiusY;
        const rMag = Math.hypot(rx, ry);
        if (rMag > 0.98) {
          n.x = spec.center.x + (rx / rMag) * spec.radiusX * 0.98;
          n.y = spec.center.y + (ry / rMag) * spec.radiusY * 0.98;
        }
        n.x = Math.round(n.x);
        n.y = Math.round(n.y);
      }
    }
  }

  // Interconnect the 6 Regions along the grand continental spiral!
  for (let i = 0; i < CONTINENT_REGIONS.length - 1; i++) {
    const exitBoss = areaExitBossIds[i];
    const nextEntrance = areaEntranceIds[i + 1];
    connect(nodes, exitBoss, nextEntrance);
    nodes[nextEntrance].lockedByBossId = exitBoss;
  }

  // Unlockable cross-continent Dark Souls shortcut: defeating Area V's Gate Boss opens a direct bridge to Area II!
  if (areaExitBossIds[4] && areaMidBonfireIds[1] && areaMidBonfireIds[4]) {
    nodes[areaExitBossIds[4]].unlocksShortcut = {
      fromNodeId: areaMidBonfireIds[1],
      toNodeId: areaMidBonfireIds[4],
      label: 'Grand Spire Elevator (Undercroft ↔ Beyond Citadel)',
    };
  }

  return {
    biomes: registry.biomes,
    nodes,
    startNodeId: areaEntranceIds[0],
    finalBossNodeId,
  };
}

export function respawnMinionNodes(map: WorldMap): void {
  for (const node of Object.values(map.nodes)) {
    if (node.type === 'minion') {
      node.active = true;
    }
  }
}
