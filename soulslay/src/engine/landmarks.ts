export type RoadsidePropKind =
  | 'tree_dead'
  | 'pine_cluster'
  | 'tombstone'
  | 'torch_post'
  | 'boulder_cairn'
  | 'iron_fence';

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
    | RoadsidePropKind;
  scale?: number;
}

export type RoadsidePropEffect =
  | { type: 'souls'; amount: number }
  | { type: 'heal'; amount: number }
  | { type: 'next_combat_block'; amount: number }
  | { type: 'reveal_fog'; radius: number; souls?: number };

export interface RoadsidePropDef {
  id: string;
  x: number;
  y: number;
  kind: RoadsidePropKind;
  scale?: number;
  name: string;
  actionLabel: string;
  doneLabel: string;
  lore: string;
  effect: RoadsidePropEffect;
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

/**
 * Interactive Roadside Cardboard Standees (立绘) scattered across all 6 regions.
 * Every roadside prop is a one-time micro-interaction (light braziers to clear fog,
 * search hollows/gates/cairns for Souls, forage herbs for HP, or read epitaphs for Battle Ward).
 */
export const ROADSIDE_INTERACTABLE_PROPS: RoadsidePropDef[] = [
  // Region I: Ashen Outskirts
  {
    id: 'dec_ex_tree_1',
    x: 560,
    y: 2220,
    kind: 'tree_dead',
    scale: 0.94,
    name: 'Hollow Gallows Tree',
    actionLabel: 'Search Hollow',
    doneLabel: 'Searched',
    lore: 'A pilgrim tucked a pouch of pale embers inside the split bark.',
    effect: { type: 'souls', amount: 55 },
  },
  {
    id: 'dec_ex_tomb_1',
    x: 1050,
    y: 2340,
    kind: 'tombstone',
    scale: 0.92,
    name: 'Nameless Wayfarer Stone',
    actionLabel: 'Read Epitaph',
    doneLabel: 'Paid Respects',
    lore: '"Stand firm when the bell tolls." A quiet resolve steadies your guard.',
    effect: { type: 'next_combat_block', amount: 8 },
  },
  {
    id: 'dec_ex_fence_1',
    x: 760,
    y: 2060,
    kind: 'iron_fence',
    scale: 0.9,
    name: 'Rusted Parish Gate',
    actionLabel: 'Pry Iron Gate',
    doneLabel: 'Looted',
    lore: 'Behind the bent iron bars lies a tarnished offering bowl of Souls.',
    effect: { type: 'souls', amount: 65 },
  },
  {
    id: 'dec_ex_torch_1',
    x: 1060,
    y: 1980,
    kind: 'torch_post',
    scale: 0.88,
    name: 'Outskirts Waypost Brazier',
    actionLabel: 'Light Brazier',
    doneLabel: 'Lit',
    lore: 'Amber flame roars to life, driving back the surrounding ash-fog.',
    effect: { type: 'reveal_fog', radius: 440, souls: 35 },
  },
  {
    id: 'dec_ex_tree_3',
    x: 1360,
    y: 1980,
    kind: 'tree_dead',
    scale: 0.9,
    name: 'Charred Ash-Oak',
    actionLabel: 'Gather Sap',
    doneLabel: 'Harvested',
    lore: 'Warm golden resin seeps from the roots, mending minor wounds.',
    effect: { type: 'heal', amount: 10 },
  },
  {
    id: 'dec_ex_torch_2',
    x: 1240,
    y: 1520,
    kind: 'torch_post',
    scale: 0.86,
    name: 'Northern Watch Brazier',
    actionLabel: 'Light Brazier',
    doneLabel: 'Lit',
    lore: 'The watchfire cuts through the mist along the northern road.',
    effect: { type: 'reveal_fog', radius: 440, souls: 45 },
  },

  // Region II: Bramble Catacombs
  {
    id: 'dec_un_pine_2',
    x: 1120,
    y: 1140,
    kind: 'pine_cluster',
    scale: 1.0,
    name: 'Bramble-Root Pines',
    actionLabel: 'Forage Herbs',
    doneLabel: 'Foraged',
    lore: 'Bitter evergreen needles restore your strength for the road ahead.',
    effect: { type: 'heal', amount: 12 },
  },
  {
    id: 'dec_un_pine_3',
    x: 740,
    y: 900,
    kind: 'pine_cluster',
    scale: 1.04,
    name: 'Whispering Thicket',
    actionLabel: 'Search Thicket',
    doneLabel: 'Searched',
    lore: 'A tangled pack hangs in the low boughs, heavy with crystallized Souls.',
    effect: { type: 'souls', amount: 85 },
  },
  {
    id: 'dec_un_tree_1',
    x: 1360,
    y: 960,
    kind: 'tree_dead',
    scale: 0.95,
    name: 'Moss-Choked Snag',
    actionLabel: 'Search Roots',
    doneLabel: 'Searched',
    lore: 'Ancient bark plates cling to your gauntlets like iron.',
    effect: { type: 'next_combat_block', amount: 10 },
  },
  {
    id: 'dec_un_pine_5',
    x: 1320,
    y: 560,
    kind: 'pine_cluster',
    scale: 0.98,
    name: 'Silver-Needle Copse',
    actionLabel: 'Forage Herbs',
    doneLabel: 'Foraged',
    lore: 'Cool forest dew soothes your scars.',
    effect: { type: 'heal', amount: 12 },
  },
  {
    id: 'dec_un_tomb_1',
    x: 1640,
    y: 860,
    kind: 'tombstone',
    scale: 0.9,
    name: 'Catacomb Warden Grave',
    actionLabel: 'Read Epitaph',
    doneLabel: 'Paid Respects',
    lore: 'An unspent soul-coin rests atop the carved helmet.',
    effect: { type: 'souls', amount: 95 },
  },
  {
    id: 'dec_un_pine_6',
    x: 1720,
    y: 520,
    kind: 'pine_cluster',
    scale: 1.02,
    name: 'High-Ridge Pines',
    actionLabel: 'Search Copse',
    doneLabel: 'Searched',
    lore: 'Scavenged pilgrim charms shimmer beneath the pine needles.',
    effect: { type: 'souls', amount: 90 },
  },

  // Region III: Drowned Belfry
  {
    id: 'dec_sc_tree_1',
    x: 2040,
    y: 1040,
    kind: 'tree_dead',
    scale: 0.92,
    name: 'Salt-Bleached Willow',
    actionLabel: 'Search Branches',
    doneLabel: 'Searched',
    lore: 'Drowned bell-ringers tied soul-charms into the dry boughs.',
    effect: { type: 'souls', amount: 115 },
  },
  {
    id: 'dec_sc_fence_1',
    x: 2400,
    y: 940,
    kind: 'iron_fence',
    scale: 0.88,
    name: 'Cloister Wrought Gate',
    actionLabel: 'Pry Iron Gate',
    doneLabel: 'Looted',
    lore: 'A sealed reliquary sits wedged behind the rusted scrollwork.',
    effect: { type: 'souls', amount: 125 },
  },
  {
    id: 'dec_sc_tomb_2',
    x: 2540,
    y: 1080,
    kind: 'tombstone',
    scale: 0.86,
    name: 'Sunken Cantor Monument',
    actionLabel: 'Read Epitaph',
    doneLabel: 'Paid Respects',
    lore: 'A resonant hymn lingers in the stone, fortifying your stance.',
    effect: { type: 'next_combat_block', amount: 12 },
  },

  // Region IV: The Mires & Chitin
  {
    id: 'dec_hg_cairn_1',
    x: 3320,
    y: 560,
    kind: 'boulder_cairn',
    scale: 1.04,
    name: 'Crag Pilgrim Cairn',
    actionLabel: 'Inspect Cairn',
    doneLabel: 'Searched',
    lore: 'Stacked shale hides a traveler’s cache of gleaming Souls.',
    effect: { type: 'souls', amount: 140 },
  },
  {
    id: 'dec_hg_cairn_2',
    x: 3920,
    y: 640,
    kind: 'boulder_cairn',
    scale: 1.08,
    name: 'Obsidian Way-Cairn',
    actionLabel: 'Inspect Cairn',
    doneLabel: 'Searched',
    lore: 'Runic flagstones ward your next encounter.',
    effect: { type: 'next_combat_block', amount: 12 },
  },
  {
    id: 'dec_hg_cairn_3',
    x: 3360,
    y: 960,
    kind: 'boulder_cairn',
    scale: 0.98,
    name: 'Mire-Edge Marker',
    actionLabel: 'Inspect Cairn',
    doneLabel: 'Searched',
    lore: 'A sealed flask of honeyed tonic rests beneath the cap-stone.',
    effect: { type: 'heal', amount: 15 },
  },
  {
    id: 'dec_hg_tree_1',
    x: 3880,
    y: 1040,
    kind: 'tree_dead',
    scale: 0.92,
    name: 'Petrified Chitin-Tree',
    actionLabel: 'Search Hollow',
    doneLabel: 'Searched',
    lore: 'Luminous amber Souls cling to the fossilized trunk.',
    effect: { type: 'souls', amount: 145 },
  },
  {
    id: 'dec_hg_torch_1',
    x: 3760,
    y: 1340,
    kind: 'torch_post',
    scale: 0.88,
    name: 'Chitin Pass Brazier',
    actionLabel: 'Light Brazier',
    doneLabel: 'Lit',
    lore: 'Roaring embers scatter the mire-gloom across the pass.',
    effect: { type: 'reveal_fog', radius: 460, souls: 80 },
  },

  // Region V: Pale Citadel
  {
    id: 'dec_bc_cairn_4',
    x: 3380,
    y: 1860,
    kind: 'boulder_cairn',
    scale: 1.0,
    name: 'Kiln-Ash Cairn',
    actionLabel: 'Inspect Cairn',
    doneLabel: 'Searched',
    lore: 'Forged slag encases a rich vein of trapped Souls.',
    effect: { type: 'souls', amount: 170 },
  },
  {
    id: 'dec_bc_torch_2',
    x: 3560,
    y: 2140,
    kind: 'torch_post',
    scale: 0.9,
    name: 'Citadel Approach Brazier',
    actionLabel: 'Light Brazier',
    doneLabel: 'Lit',
    lore: 'Golden fire illuminates the approaches to the Pale Citadel.',
    effect: { type: 'reveal_fog', radius: 460, souls: 100 },
  },
  {
    id: 'dec_bc_cairn_5',
    x: 4040,
    y: 2140,
    kind: 'boulder_cairn',
    scale: 1.04,
    name: 'Bastion Offering Stones',
    actionLabel: 'Inspect Cairn',
    doneLabel: 'Searched',
    lore: 'A knight’s untouched salve restores your vitality.',
    effect: { type: 'heal', amount: 18 },
  },

  // Region VI: The Crimson Sanctum
  {
    id: 'dec_gl_torch_1',
    x: 2060,
    y: 2060,
    kind: 'torch_post',
    scale: 0.9,
    name: 'Sanctum Vigil Brazier',
    actionLabel: 'Light Brazier',
    doneLabel: 'Lit',
    lore: 'Sacred fire unveils the gilded approaches of the Crimson Sanctum.',
    effect: { type: 'reveal_fog', radius: 480, souls: 120 },
  },
];
