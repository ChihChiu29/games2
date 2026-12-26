import type { ContentRegistry } from './registry';
import { SeededRng } from './rng';
import type { MapNode, MapNodeType, WorldMap } from './types';

interface AreaSpec {
  id: string;
  col: number; // 0..2
  row: number; // 0..1
  namePrefix: string;
  bonfireNames: [string, string, string];
  minions: string[][];
  elites: string[];
  /** [branchBoss1, branchBoss2, gateBoss] */
  bosses: [string, string, string];
  finalBoss?: string;
  locationWords: string[];
}

const AREA_SPECS: AreaSpec[] = [
  {
    id: 'exordium_outskirts',
    col: 0,
    row: 0,
    namePrefix: 'Exordium',
    bonfireNames: ['Shrine of Embers', 'Watchtower Hearth', 'Shattered Gate Fire'],
    minions: [['cultist'], ['jaw_worm'], ['red_louse', 'red_louse'], ['acid_slime'], ['blue_slaver'], ['cultist', 'red_louse']],
    elites: ['gremlin_nob', 'lagavulin', 'sentry_construct'],
    bosses: ['boss_slime_boss', 'boss_hexaghost', 'boss_guardian'],
    locationWords: ['Watchgate', 'Ash Road', 'Kennels', 'Ruined Wall', 'Slime Pit', 'Cinder Bridge', 'Louse Warren', 'Broken Arch', 'Crypt Steps', 'Outer Bastion'],
  },
  {
    id: 'overgrown_undercroft',
    col: 1,
    row: 0,
    namePrefix: 'Undercroft',
    bonfireNames: ['Mossy Hearth', 'Root-Bound Brazier', 'Canopy Pyre'],
    minions: [['shrinker_beetle'], ['frog_knight'], ['living_fog'], ['shrinker_beetle', 'living_fog'], ['frog_knight', 'shrinker_beetle']],
    elites: ['phantasmal_gardener', 'skulking_colony'],
    bosses: ['boss_the_kin', 'boss_ceremonial_beast', 'boss_vantom'],
    locationWords: ['Bramble Path', 'Spore Hollow', 'Lily Marsh', 'Sunken Root', 'Mist Gorge', 'Fungal Nave', 'Thorn Walk', 'Dew Cavern', 'Moss Crossing', 'Canopy Ruin'],
  },
  {
    id: 'sunken_city',
    col: 2,
    row: 0,
    namePrefix: 'Sunken City',
    bonfireNames: ['Aqueduct Fire', 'Clockwork Hearth', 'Colosseum Brazier'],
    minions: [['byrd', 'byrd'], ['snake_plant'], ['snecko'], ['byrd', 'snake_plant']],
    elites: ['book_of_stabbing', 'taskmaster'],
    bosses: ['boss_the_collector', 'boss_the_champ', 'boss_bronze_automaton'],
    locationWords: ['Drowned Plaza', 'Iron Causeway', 'Bell Tower', 'Scribe Hall', 'Arena Steps', 'Sunken Market', 'Gilded Sewer', 'Crumbling Viaduct', 'Foundry Lane', 'Lower Spire'],
  },
  {
    id: 'hive_and_gloam',
    col: 2,
    row: 1,
    namePrefix: 'Hive & Gloam',
    bonfireNames: ['Chitin Hearth', 'Gloam Lantern', 'Abyssal Nectar Fire'],
    minions: [['spiny_toad'], ['decimillipede'], ['spiny_toad', 'decimillipede'], ['living_fog', 'spiny_toad']],
    elites: ['soul_nexus', 'terror_eel'],
    bosses: ['boss_kaiser_crab', 'boss_knowledge_demon', 'boss_insatiable'],
    locationWords: ['Comb Gallery', 'Dusk Tunnel', 'Tidal Chasm', 'Whispering Hive', 'Larva Vault', 'Ink Trench', 'Spore Spire', 'Shell Causeway', 'Gloam Bridge', 'Maw Antechamber'],
  },
  {
    id: 'beyond_citadel',
    col: 1,
    row: 1,
    namePrefix: 'Beyond Citadel',
    bonfireNames: ['Astral Bonfire', 'Pendulum Hearth', 'Sanctum Flame'],
    minions: [['orb_walker'], ['spire_growth'], ['orb_walker', 'spire_growth']],
    elites: ['giant_head', 'nemesis'],
    bosses: ['boss_donu_and_deca', 'boss_time_eater', 'boss_awakened_one'],
    locationWords: ['Starlit Nave', 'Hourglass Hall', 'Monolith Court', 'Void Balcony', 'Obsidian Stair', 'Echo Cloister', 'Celestial Span', 'Cursed Reliquary', 'Shattered Spire', 'High Choir'],
  },
  {
    id: 'glory_abyssal_heart',
    col: 0,
    row: 1,
    namePrefix: 'Glory',
    bonfireNames: ['Threshold Bonfire', 'Gilded Kiln', 'Kiln of the Heart'],
    minions: [['devoted_sculptor'], ['axebot'], ['devoted_sculptor', 'axebot']],
    elites: ['spire_shield_spear'],
    bosses: ['boss_queen', 'boss_test_subject', 'boss_doormaker'],
    finalBoss: 'boss_corrupt_heart',
    locationWords: ['Marble Promenade', 'Clockwork Nave', 'Sovereign Steps', 'Gilded Gallery', 'Mirror Corridor', 'Threshold Hall', 'Radiant Bridge', 'Crowned Vault', 'Vessel Chamber', 'Heart Approach'],
  },
];

const AREA_W = 1560;
const AREA_H = 1140;
const PAD_X = 90;
const PAD_Y = 95;

function connect(nodes: Record<string, MapNode>, aId: string, bId: string): void {
  const a = nodes[aId];
  const b = nodes[bId];
  if (!a || !b || aId === bId) return;
  if (!a.connections.includes(bId)) a.connections.push(bId);
  if (!b.connections.includes(aId)) b.connections.push(aId);
}

/**
 * Giant Procedural Dark Souls × Slay the Spire World Generator:
 * - 6 interconnected macro-areas (~52 nodes per area => ~312 nodes total, ~26x-30x prototype!)
 * - Guaranteed sparse connectivity (avg degree ~2.2-2.5), spanning-tree reachability,
 *   unlockable Dark Souls one-way shortcuts, hidden secret illusory alcoves,
 *   and ALL 19 StS 1 + StS 2 Bosses represented across the world!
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

  for (let areaIdx = 0; areaIdx < AREA_SPECS.length; areaIdx++) {
    const spec = AREA_SPECS[areaIdx];
    const originX = spec.col * AREA_W;
    const originY = spec.row * AREA_H;
    // Serpentine flow: top row flows left->right, bottom row flows right->left for seamless macro-atlas!
    const reverseX = spec.row === 1;

    const COLS = 10;
    const ROWS = 6;
    const cellW = (AREA_W - PAD_X * 2) / (COLS - 1);
    const cellH = (AREA_H - PAD_Y * 2) / (ROWS - 1);

    const grid: Array<Array<string | null>> = Array.from({ length: COLS }, () =>
      Array.from({ length: ROWS }, () => null),
    );

    const toWorldX = (c: number) => {
      const effC = reverseX ? COLS - 1 - c : c;
      return Math.round(originX + PAD_X + effC * cellW + rng.int(-22, 22));
    };
    const toWorldY = (r: number) => Math.round(originY + PAD_Y + r * cellH + rng.int(-18, 18));

    let localCounter = 0;
    const makeNode = (
      c: number,
      r: number,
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
        x: toWorldX(c),
        y: toWorldY(r),
        connections: [],
        cleared: false,
        active: true,
        visited: false,
        ...extra,
      };
      grid[c][r] = id;
      return id;
    };

    // 1. Fixed landmark anchors inside this Area (Entrance Bonfire, Mid/Deep Bonfires, 3 Bosses, Final Boss)
    const startBf = makeNode(0, 2, 'bonfire', spec.bonfireNames[0], {
      lit: areaIdx === 0,
      cleared: areaIdx === 0,
      visited: areaIdx === 0,
    });
    areaEntranceIds.push(startBf);

    const midBf = makeNode(4, 2, 'bonfire', spec.bonfireNames[1], { lit: false });
    areaMidBonfireIds.push(midBf);
    const deepBf = makeNode(8, 2, 'bonfire', spec.bonfireNames[2], { lit: false });

    // 2 Optional Branch Bosses (top & bottom wings) + 1 Area Gate Boss
    const boss0Def = registry.enemies[spec.bosses[0]];
    const boss1Def = registry.enemies[spec.bosses[1]];
    const boss2Def = registry.enemies[spec.bosses[2]];
    const branchBossTop = makeNode(5, 0, 'boss', boss0Def?.name ?? 'Wing Boss', {
      enemyIds: [spec.bosses[0]],
      unlocksShortcut: {
        fromNodeId: startBf,
        toNodeId: midBf,
        label: `${spec.namePrefix} Shortcut (${spec.bonfireNames[0]} ↔ ${spec.bonfireNames[1]})`,
      },
    });
    const branchBossBot = makeNode(6, 5, 'boss', boss1Def?.name ?? 'Abyss Boss', {
      enemyIds: [spec.bosses[1]],
      unlocksShortcut: {
        fromNodeId: midBf,
        toNodeId: deepBf,
        label: `${spec.namePrefix} Deep Shortcut (${spec.bonfireNames[1]} ↔ ${spec.bonfireNames[2]})`,
      },
    });
    const gateBoss = makeNode(9, 2, 'boss', boss2Def?.name ?? 'Gate Boss', {
      enemyIds: [spec.bosses[2]],
    });
    areaExitBossIds.push(gateBoss);

    // Area VI also hosts the Ultimate Final Boss: Corrupt Heart!
    let heartId: string | null = null;
    if (spec.finalBoss) {
      const heartDef = registry.enemies[spec.finalBoss];
      heartId = makeNode(9, 4, 'boss', heartDef?.name ?? 'Corrupt Heart', {
        enemyIds: [spec.finalBoss],
        lockedByBossId: gateBoss,
      });
      finalBossNodeId = heartId;
    }

    // 2. Populate ~44 more sparse organic nodes across the 10×6 grid (~50-52 nodes per area!)
    // Reserve specific special node counts per area
    const specialQueue: MapNodeType[] = [
      'elite', 'elite', 'elite',
      'shop', 'shop',
      'event', 'event', 'event', 'event',
      'treasure', 'treasure', 'treasure',
    ];
    const shuffledSpecials = rng.shuffle(specialQueue);
    let eliteIdx = 0;

    // Pick which grid cells exist (~80% density -> ~48-52 nodes total per area)
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        if (grid[c][r]) continue;
        // Keep central backbone (r = 2,3) dense for clean progression; prune edges for organic shape
        const isBackbone = r === 2 || r === 3;
        if (!isBackbone && rng.chance(0.22)) continue;

        let type: MapNodeType = 'minion';
        if (c >= 1 && c <= 8 && shuffledSpecials.length > 0 && rng.chance(0.32)) {
          type = shuffledSpecials.pop()!;
        }

        const locWord = spec.locationWords[(c * 6 + r) % spec.locationWords.length];
        const tierSuffix = ['Outer', 'Inner', 'Upper', 'Lower', 'Deep', 'Shadow', 'Old', 'Sunken', 'High', 'East', 'West', 'North'][
          (c + r * 3) % 12
        ];
        const uniqueLoc = c % 2 === 0 ? `${tierSuffix} ${locWord}` : `${locWord} ${['I', 'II', 'III', 'IV', 'V', 'VI'][r % 6]}`;
        if (type === 'elite') {
          const eid = spec.elites[eliteIdx % spec.elites.length];
          eliteIdx += 1;
          const edef = registry.enemies[eid];
          makeNode(c, r, 'elite', edef?.name ?? `${spec.namePrefix} Elite`, {
            enemyIds: [eid],
          });
        } else if (type === 'shop') {
          makeNode(c, r, 'shop', `${tierSuffix} ${spec.namePrefix} Peddler`);
        } else if (type === 'event') {
          makeNode(c, r, 'event', `${locWord} Shrine`, { eventId: pickEvent() });
        } else if (type === 'treasure') {
          const isSecret = (r === 0 || r === 5) && rng.chance(0.65);
          makeNode(c, r, 'treasure', isSecret ? `Hidden ${locWord} Vault` : `${tierSuffix} ${locWord} Cache`, {
            secret: isSecret,
          });
        } else {
          makeNode(c, r, 'minion', uniqueLoc, {
            enemyIds: rng.pick(spec.minions),
          });
        }
      }
    }

    // Add 2 guaranteed Secret Illusory Rooms per area tucked in outer lanes if none rolled
    let secretCount = Object.values(nodes).filter((n) => n.areaIndex === areaIdx && n.secret).length;
    for (let c = 2; c <= 7 && secretCount < 2; c++) {
      for (const r of [0, 5]) {
        const nid = grid[c][r];
        if (nid && nodes[nid].type === 'minion') {
          nodes[nid].type = 'treasure';
          nodes[nid].name = `Illusory ${spec.namePrefix} Vault`;
          nodes[nid].secret = true;
          nodes[nid].enemyIds = undefined;
          secretCount += 1;
          break;
        }
      }
    }

    // 3. Build a SPARSE, guaranteed-connected Dark Souls graph inside this Area!
    // Exclude locked final boss (heartId) and secret alcoves from the spanning tree so they NEVER block progression!
    const areaNodeCoords: Array<{ id: string; c: number; r: number }> = [];
    const secretNodeCoords: Array<{ id: string; c: number; r: number }> = [];
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        const nid = grid[c][r];
        if (!nid || nid === heartId) continue;
        if (nodes[nid].secret) {
          secretNodeCoords.push({ id: nid, c, r });
        } else {
          areaNodeCoords.push({ id: nid, c, r });
        }
      }
    }

    // Spanning tree via randomized Prim's / nearest-neighbor from startBf over non-secret unlocked nodes!
    const connectedSet = new Set<string>([startBf]);
    const coordById = new Map(areaNodeCoords.map((x) => [x.id, x]));
    const remaining = new Set(areaNodeCoords.map((x) => x.id));
    remaining.delete(startBf);

    while (remaining.size > 0) {
      let bestPair: { from: string; to: string; dist: number } | null = null;
      for (const toId of remaining) {
        const toCoord = coordById.get(toId)!;
        for (const fromId of connectedSet) {
          const fromCoord = coordById.get(fromId)!;
          const dc = Math.abs(toCoord.c - fromCoord.c);
          const dr = Math.abs(toCoord.r - fromCoord.r);
          // Prefer cardinal neighbors (dc+dr === 1), penalize diagonals and high-degree hubs for sparse feel!
          const degPenalty = nodes[fromId].connections.length * 0.45;
          const dist = dc + dr + (dc > 0 && dr > 0 ? 0.6 : 0) + degPenalty + rng.next() * 0.35;
          if (!bestPair || dist < bestPair.dist) {
            bestPair = { from: fromId, to: toId, dist };
          }
        }
      }
      if (!bestPair) break;
      connect(nodes, bestPair.from, bestPair.to);
      connectedSet.add(bestPair.to);
      remaining.delete(bestPair.to);
    }

    // Attach every secret alcove strictly as a single-edge leaf off its nearest non-secret node!
    for (const sec of secretNodeCoords) {
      let bestHost: { id: string; dist: number } | null = null;
      for (const host of areaNodeCoords) {
        const d = Math.abs(sec.c - host.c) + Math.abs(sec.r - host.r) + nodes[host.id].connections.length * 0.25;
        if (!bestHost || d < bestHost.dist) {
          bestHost = { id: host.id, dist: d };
        }
      }
      if (bestHost) connect(nodes, bestHost.id, sec.id);
    }

    // Add sparse Dark Souls loop edges (~18% of cardinal neighbors) keeping average degree ~2.2-2.4
    for (const { id, c, r } of areaNodeCoords) {
      if (nodes[id].connections.length >= 3) continue;
      const rightId = c + 1 < COLS ? grid[c + 1][r] : null;
      const downId = r + 1 < ROWS ? grid[c][r + 1] : null;
      if (rightId && rightId !== heartId && !nodes[rightId].secret && nodes[rightId].connections.length < 3 && rng.chance(0.22)) {
        connect(nodes, id, rightId);
      }
      if (downId && downId !== heartId && !nodes[downId].secret && nodes[downId].connections.length < 3 && rng.chance(0.18)) {
        connect(nodes, id, downId);
      }
    }

    // Attach Corrupt Heart strictly as a final leaf behind the Area VI Gate Boss (zero softlocks!)
    if (heartId) {
      connect(nodes, gateBoss, heartId);
    }
    // Keep branch bosses connected nicely
    if (nodes[branchBossTop].connections.length === 0) connect(nodes, midBf, branchBossTop);
    if (nodes[branchBossBot].connections.length === 0) connect(nodes, midBf, branchBossBot);
  }

  // 4. Interconnect the 6 Areas into a grand Dark Souls macro-world!
  for (let i = 0; i < AREA_SPECS.length - 1; i++) {
    const exitBoss = areaExitBossIds[i];
    const nextEntrance = areaEntranceIds[i + 1];
    connect(nodes, exitBoss, nextEntrance);
    // Gate next area's entrance behind defeating the previous Area's Gate Boss!
    nodes[nextEntrance].lockedByBossId = exitBoss;
  }

  // Unlockable cross-continent Dark Souls shortcut: defeating Area V's Gate Boss opens a direct warp back to Area II!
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
