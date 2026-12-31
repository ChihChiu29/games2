export interface ArchitecturalProp3D {
  id: string;
  x: number;
  y: number;
  kind:
    | 'watchtower'
    | 'cathedral'
    | 'citadel'
    | 'aqueduct'
    | 'ruin_arch'
    | 'monolith'
    | 'tree_dead'
    | 'pine_cluster'
    | 'tombstone'
    | 'torch_post'
    | 'boulder_cairn'
    | 'iron_fence';
  scale?: number;
}

/**
 * Minimum world-unit clearance between architectural cardboard landmarks and any POI standee
 * so props frame bosses/shops/bonfires as backdrops without overlapping standee bases.
 */
export const LANDMARK_FOOTPRINT_CLEARANCE = 72;

/**
 * Major Dark Paper Mario cardboard standee landmarks positioned as backdrops behind
 * iconic structures across all 6 regions of the 4K world atlas (offset -76px north of POI feet).
 */
export const CONTINENT_3D_STRUCTURES: ArchitecturalProp3D[] = [
  // Region I: Exordium Outskirts — Ruined Watchtowers & Abbey Arches
  { id: 's3d_ex_tower_sw', x: 645, y: 1544, kind: 'watchtower', scale: 1.0 },
  { id: 's3d_ex_tower_se', x: 1340, y: 1734, kind: 'watchtower', scale: 0.88 },
  { id: 's3d_ex_arch_mid', x: 920, y: 1824, kind: 'ruin_arch', scale: 0.96 },
  { id: 's3d_ex_gate_n', x: 960, y: 1274, kind: 'watchtower', scale: 1.08 },

  // Region II: Overgrown Undercroft — Mossy Ruin Arches & Forest Spires
  { id: 's3d_un_arch_w', x: 805, y: 716, kind: 'ruin_arch', scale: 1.05 },
  { id: 's3d_un_arch_e', x: 1500, y: 704, kind: 'ruin_arch', scale: 0.98 },
  { id: 's3d_un_tower_e', x: 1860, y: 664, kind: 'watchtower', scale: 0.96 },

  // Region III: Sunken City — Twin Aqueducts & Drowned Belfries
  { id: 's3d_sc_aque_1', x: 2170, y: 654, kind: 'aqueduct', scale: 1.15 },
  { id: 's3d_sc_aque_2', x: 2170, y: 884, kind: 'aqueduct', scale: 1.05 },
  { id: 's3d_sc_belfry', x: 2708, y: 421, kind: 'watchtower', scale: 1.0 },
  { id: 's3d_sc_auto', x: 3030, y: 604, kind: 'citadel', scale: 0.86 },

  // Region IV: Hive & Gloam — Crag Monoliths & Abyssal Spires
  { id: 's3d_hg_peak', x: 3603, y: 448, kind: 'monolith', scale: 1.15 },
  { id: 's3d_hg_nest', x: 3660, y: 664, kind: 'monolith', scale: 1.0 },
  { id: 's3d_hg_gate', x: 3480, y: 1354, kind: 'monolith', scale: 1.1 },

  // Region V: Beyond Citadel — Obsidian Fortress & Volcanic Bastions
  { id: 's3d_bc_citadel', x: 3980, y: 1584, kind: 'citadel', scale: 1.28 },
  { id: 's3d_bc_donu', x: 3860, y: 2004, kind: 'monolith', scale: 1.02 },
  { id: 's3d_bc_time', x: 3120, y: 2004, kind: 'watchtower', scale: 1.05 },

  // Region VI: Glory & Abyssal Heart — Grand Gilded Cathedral on the Golden Plateau Island
  { id: 's3d_gl_cathedral', x: 2240, y: 1950, kind: 'cathedral', scale: 1.32 },
  { id: 's3d_gl_queen', x: 2164, y: 2178, kind: 'ruin_arch', scale: 1.04 },
  { id: 's3d_gl_landing', x: 2570, y: 2145, kind: 'watchtower', scale: 0.9 },
];
