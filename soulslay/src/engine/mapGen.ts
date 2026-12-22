import type { ContentRegistry } from './registry';
import { SeededRng } from './rng';
import type { MapNode, WorldMap } from './types';

/**
 * Hybrid Map Generator:
 * - Hand-crafted Dark Souls-style interconnected macro-world (biomes, boss gates, shortcuts)
 * - Procedural intra-biome encounter pools, side-branch variation, and subtle coordinate jitter per seed.
 */
export function generateWorldMap(seed: number, registry: ContentRegistry): WorldMap {
  const rng = new SeededRng(seed ^ 0x51a7f00d);
  const jitter = (base: number, range: number) => Math.round(base + rng.int(-range, range));

  const outskirtMinionPools = [
    ['hollow_soldier', 'hollow_soldier'],
    ['ashen_hound', 'hollow_soldier'],
    ['hollow_archer', 'hollow_soldier'],
  ];
  const cryptMinionPools = [
    ['crypt_skeleton', 'crypt_skeleton'],
    ['plague_acolyte', 'crypt_skeleton'],
    ['bone_warden'],
  ];

  const eventIds = Object.keys(registry.events);
  const pickEvent = () => (eventIds.length > 0 ? rng.pick(eventIds) : 'ashen_shrine');

  const nodes: Record<string, MapNode> = {
    // === BIOME 1: ASHEN OUTSKIRTS ===
    outskirts_bonfire: {
      id: 'outskirts_bonfire',
      biomeId: 'ashen_outskirts',
      name: 'Shrine of Embers',
      type: 'bonfire',
      x: 110,
      y: 250,
      connections: ['outskirts_gate', 'outskirts_path_south'],
      cleared: true,
      active: true,
      visited: true,
      lit: true,
    },
    outskirts_gate: {
      id: 'outskirts_gate',
      biomeId: 'ashen_outskirts',
      name: 'Ruined Watchgate',
      type: 'minion',
      x: jitter(250, 10),
      y: jitter(170, 12),
      connections: ['outskirts_bonfire', 'outskirts_shop', 'outskirts_bridge'],
      cleared: false,
      active: true,
      visited: false,
      enemyIds: rng.pick(outskirtMinionPools),
    },
    outskirts_path_south: {
      id: 'outskirts_path_south',
      biomeId: 'ashen_outskirts',
      name: 'Hound Kennels',
      type: 'minion',
      x: jitter(250, 10),
      y: jitter(330, 12),
      connections: ['outskirts_bonfire', 'outskirts_event', 'outskirts_bridge'],
      cleared: false,
      active: true,
      visited: false,
      enemyIds: rng.pick(outskirtMinionPools),
    },
    outskirts_shop: {
      id: 'outskirts_shop',
      biomeId: 'ashen_outskirts',
      name: 'Hollow Peddler',
      type: 'shop',
      x: jitter(390, 10),
      y: jitter(110, 10),
      connections: ['outskirts_gate', 'outskirts_bridge'],
      cleared: false,
      active: true,
      visited: false,
    },
    outskirts_event: {
      id: 'outskirts_event',
      biomeId: 'ashen_outskirts',
      name: 'Weeping Statue',
      type: 'event',
      x: jitter(390, 10),
      y: jitter(380, 10),
      connections: ['outskirts_path_south', 'outskirts_elite'],
      cleared: false,
      active: true,
      visited: false,
      eventId: pickEvent(),
    },
    outskirts_bridge: {
      id: 'outskirts_bridge',
      biomeId: 'ashen_outskirts',
      name: 'Cinder Bridge',
      type: 'minion',
      x: jitter(420, 10),
      y: jitter(245, 12),
      connections: [
        'outskirts_gate',
        'outskirts_path_south',
        'outskirts_shop',
        'outskirts_elite',
        'crypt_bonfire',
      ],
      cleared: false,
      active: true,
      visited: false,
      enemyIds: ['hollow_archer', 'ashen_hound'],
    },
    outskirts_elite: {
      id: 'outskirts_elite',
      biomeId: 'ashen_outskirts',
      name: 'Black Iron Sentinel',
      type: 'elite',
      x: jitter(540, 10),
      y: jitter(340, 10),
      connections: ['outskirts_event', 'outskirts_bridge', 'crypt_bonfire'],
      unlocksShortcut: {
        fromNodeId: 'outskirts_bonfire',
        toNodeId: 'outskirts_bridge',
        label: 'Iron Portcullis Shortcut (Shrine of Embers ↔ Cinder Bridge)',
      },
      cleared: false,
      active: true,
      visited: false,
      enemyIds: ['black_iron_sentinel'],
    },

    // === BIOME 2: SUNKEN CRYPT ===
    crypt_bonfire: {
      id: 'crypt_bonfire',
      biomeId: 'sunken_crypt',
      name: 'Catacomb Hearth',
      type: 'bonfire',
      x: 640,
      y: 235,
      connections: ['outskirts_bridge', 'outskirts_elite', 'crypt_ossuary', 'crypt_vault'],
      cleared: false,
      active: true,
      visited: false,
      lit: false,
    },
    crypt_ossuary: {
      id: 'crypt_ossuary',
      biomeId: 'sunken_crypt',
      name: 'Whispering Ossuary',
      type: 'minion',
      x: jitter(780, 10),
      y: jitter(155, 10),
      connections: ['crypt_bonfire', 'crypt_treasure', 'crypt_sanctum'],
      cleared: false,
      active: true,
      visited: false,
      enemyIds: rng.pick(cryptMinionPools),
    },
    crypt_vault: {
      id: 'crypt_vault',
      biomeId: 'sunken_crypt',
      name: 'Blighted Nave',
      type: 'minion',
      x: jitter(780, 10),
      y: jitter(325, 10),
      connections: ['crypt_bonfire', 'crypt_sanctum'],
      cleared: false,
      active: true,
      visited: false,
      enemyIds: rng.pick(cryptMinionPools),
    },
    crypt_treasure: {
      id: 'crypt_treasure',
      biomeId: 'sunken_crypt',
      name: 'Forgotten Reliquary',
      type: 'treasure',
      x: jitter(900, 10),
      y: jitter(105, 8),
      connections: ['crypt_ossuary', 'crypt_sanctum'],
      cleared: false,
      active: true,
      visited: false,
    },
    crypt_sanctum: {
      id: 'crypt_sanctum',
      biomeId: 'sunken_crypt',
      name: 'Altar of the Ashen Warden',
      type: 'boss',
      x: 960,
      y: 245,
      connections: ['crypt_ossuary', 'crypt_vault', 'crypt_treasure'],
      cleared: false,
      active: true,
      visited: false,
      enemyIds: ['ashen_warden_boss'],
    },
  };

  return {
    biomes: registry.biomes,
    nodes,
    startNodeId: 'outskirts_bonfire',
  };
}

export function respawnMinionNodes(map: WorldMap): void {
  for (const node of Object.values(map.nodes)) {
    if (node.type === 'minion') {
      node.active = true;
    }
  }
}
