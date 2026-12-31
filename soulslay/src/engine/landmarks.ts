import type { AttributeKey } from './types';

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
  /** Optional boss node ID this monument frames as a 1-to-1 key location backdrop. */
  bossId?: string;
  /** Region areaIndex (0–5) for Fog-of-War boss landmark silhouette anticipation. */
  areaIndex?: number;
}

export type RoadsidePropBoon =
  | { type: 'attribute'; attribute: AttributeKey }
  | { type: 'max_hp'; amount: number }
  | { type: 'upgrade_card'; count?: number };

export type RoadsidePropEffect =
  | { type: 'attribute'; attribute: AttributeKey; amount?: number }
  | { type: 'max_hp'; amount: number; fullHeal?: boolean }
  | { type: 'upgrade_card'; count?: number }
  | { type: 'purify_card' }
  | { type: 'gain_card'; rarity: 'uncommon' | 'rare'; upgraded?: boolean }
  | { type: 'gain_relic'; rarities: Array<'common' | 'uncommon' | 'rare'> }
  | { type: 'reveal_fog'; radius: number; boon: RoadsidePropBoon };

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
 * Major Dark Paper Mario cardboard standee landmarks positioned 1-to-1 as architectural backdrops
 * behind all 19 boss key locations across the 6 regions of the 5K cardboard continent
 * (plus twin Drowned Belfry aqueducts), offset ~78px north of each boss's feet.
 */
export const CONTINENT_3D_STRUCTURES: ArchitecturalProp3D[] = [
  // Region I: Ashen Outskirts (3 bosses)
  { id: 's3d_ex_tower_sw', x: 460, y: 1652, kind: 'watchtower', scale: 1.04, bossId: 'ex_west_tower', areaIndex: 0 },
  { id: 's3d_ex_pyre_se', x: 1460, y: 1952, kind: 'ruin_arch', scale: 1.02, bossId: 'ex_hex_altar', areaIndex: 0 },
  { id: 's3d_ex_gate_n', x: 1020, y: 1262, kind: 'watchtower', scale: 1.14, bossId: 'ex_guardian_gate', areaIndex: 0 },

  // Region II: Bramble Catacombs (3 bosses)
  { id: 's3d_un_arch_w', x: 880, y: 482, kind: 'ruin_arch', scale: 1.08, bossId: 'un_kin_hollow', areaIndex: 1 },
  { id: 's3d_un_arch_e', x: 1580, y: 1062, kind: 'ruin_arch', scale: 1.02, bossId: 'un_beast_lair', areaIndex: 1 },
  { id: 's3d_un_tower_e', x: 1860, y: 542, kind: 'watchtower', scale: 1.06, bossId: 'un_vantom_gate', areaIndex: 1 },

  // Region III: Drowned Belfry (3 bosses + twin aqueducts)
  { id: 's3d_sc_aque_1', x: 2170, y: 654, kind: 'aqueduct', scale: 1.12, areaIndex: 2 },
  { id: 's3d_sc_aque_2', x: 2170, y: 884, kind: 'aqueduct', scale: 1.04, areaIndex: 2 },
  { id: 's3d_sc_bay_s', x: 2380, y: 1092, kind: 'aqueduct', scale: 1.08, bossId: 'sc_bay_isles', areaIndex: 2 },
  { id: 's3d_sc_belfry', x: 2660, y: 422, kind: 'watchtower', scale: 1.06, bossId: 'sc_champ_arena', areaIndex: 2 },
  { id: 's3d_sc_auto', x: 2960, y: 862, kind: 'citadel', scale: 0.96, bossId: 'sc_automaton_gate', areaIndex: 2 },

  // Region IV: The Mires & Chitin (4 bosses — includes relocated Pale Matriarch on far-NE ridge)
  { id: 's3d_hg_peak', x: 3180, y: 362, kind: 'monolith', scale: 1.16, bossId: 'hg_high_peak', areaIndex: 3 },
  { id: 's3d_gl_queen', x: 3860, y: 442, kind: 'ruin_arch', scale: 1.1, bossId: 'gl_sw_watch', areaIndex: 3 },
  { id: 's3d_hg_nest', x: 3920, y: 962, kind: 'monolith', scale: 1.06, bossId: 'hg_spire_nest', areaIndex: 3 },
  { id: 's3d_hg_gate', x: 3360, y: 1262, kind: 'monolith', scale: 1.14, bossId: 'hg_insatiable_gate', areaIndex: 3 },

  // Region V: Pale Citadel (4 bosses — includes relocated Alchemical Vessel on far-SE crater rim)
  { id: 's3d_bc_citadel', x: 3880, y: 1502, kind: 'citadel', scale: 1.28, bossId: 'bc_obsidian_spire', areaIndex: 4 },
  { id: 's3d_gl_lab', x: 4160, y: 1982, kind: 'monolith', scale: 1.08, bossId: 'gl_test_lab', areaIndex: 4 },
  { id: 's3d_bc_donu', x: 3660, y: 2262, kind: 'monolith', scale: 1.06, bossId: 'bc_east_crag', areaIndex: 4 },
  { id: 's3d_bc_time', x: 3182, y: 1954, kind: 'watchtower', scale: 1.12, bossId: 'bc_time_gate', areaIndex: 4 },

  // Region VI: The Crimson Sanctum (strictly 2 monumental bosses: Eastern Bridgehead + Western Cathedral Summit)
  { id: 's3d_gl_landing', x: 2560, y: 2022, kind: 'watchtower', scale: 1.04, bossId: 'gl_doormaker_gate', areaIndex: 5 },
  { id: 's3d_gl_cathedral', x: 2160, y: 2002, kind: 'cathedral', scale: 1.36, bossId: 'gl_corrupt_heart', areaIndex: 5 },
];

/**
 * Interactive Roadside Cardboard Standees (立绘) scattered across all 6 regions.
 * Every roadside prop is a one-time precious discovery: permanent Attribute points,
 * permanent Max HP, free Card Upgrades, Deck Purify, Upgraded Class Cards, Relics,
 * or Fog-clearing Braziers paired with a permanent blessing.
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
    actionLabel: 'Claim Whetstone',
    doneLabel: 'Claimed',
    lore: 'An ancient smith’s whetstone rests inside the split bark, tempering your craft.',
    effect: { type: 'upgrade_card', count: 1 },
  },
  {
    id: 'dec_ex_tomb_1',
    x: 1050,
    y: 2340,
    kind: 'tombstone',
    scale: 0.92,
    name: 'Nameless Wayfarer Stone',
    actionLabel: 'Read Epitaph',
    doneLabel: 'Honored',
    lore: '"Stand firm when the bell tolls." The sentinel’s resolve permanently hardens your guard.',
    effect: { type: 'attribute', attribute: 'ward' },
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
    lore: 'Behind the bent iron bars sits a forgotten parish reliquary.',
    effect: { type: 'gain_relic', rarities: ['common', 'uncommon'] },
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
    lore: 'Amber flame roars to life, driving back the ash-fog and sharpening your sight.',
    effect: { type: 'reveal_fog', radius: 460, boon: { type: 'attribute', attribute: 'insight' } },
  },
  {
    id: 'dec_ex_tree_3',
    x: 1240,
    y: 2060,
    kind: 'tree_dead',
    scale: 0.9,
    name: 'Charred Ash-Oak',
    actionLabel: 'Drink Golden Sap',
    doneLabel: 'Harvested',
    lore: 'Warm golden heartwood resin permanently fortifies your vitality.',
    effect: { type: 'max_hp', amount: 6 },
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
    lore: 'The watchfire burns away the northern mist and tempers your body.',
    effect: { type: 'reveal_fog', radius: 460, boon: { type: 'max_hp', amount: 6 } },
  },

  // Region II: Bramble Catacombs
  {
    id: 'dec_un_pine_2',
    x: 1120,
    y: 1140,
    kind: 'pine_cluster',
    scale: 1.0,
    name: 'Bramble-Root Pines',
    actionLabel: 'Brew Heartroot',
    doneLabel: 'Harvested',
    lore: 'Rare heartroot tonic permanently strengthens your constitution.',
    effect: { type: 'max_hp', amount: 8 },
  },
  {
    id: 'dec_un_pine_3',
    x: 740,
    y: 900,
    kind: 'pine_cluster',
    scale: 1.04,
    name: 'Whispering Thicket',
    actionLabel: 'Purify Burden',
    doneLabel: 'Purified',
    lore: 'The silver boughs strip away dead weight from your deck.',
    effect: { type: 'purify_card' },
  },
  {
    id: 'dec_un_tree_1',
    x: 1360,
    y: 960,
    kind: 'tree_dead',
    scale: 0.95,
    name: 'Moss-Choked Snag',
    actionLabel: 'Claim Ironbark',
    doneLabel: 'Claimed',
    lore: 'Petrified ironbark binds to your spirit, permanently raising Endurance.',
    effect: { type: 'attribute', attribute: 'endurance' },
  },
  {
    id: 'dec_un_pine_5',
    x: 1320,
    y: 560,
    kind: 'pine_cluster',
    scale: 0.98,
    name: 'Silver-Needle Copse',
    actionLabel: 'Meditate in Copse',
    doneLabel: 'Blessed',
    lore: 'Ancient evergreen breath permanently deepens your Vitality.',
    effect: { type: 'attribute', attribute: 'vitality' },
  },
  {
    id: 'dec_un_tomb_1',
    x: 1640,
    y: 860,
    kind: 'tombstone',
    scale: 0.9,
    name: 'Catacomb Warden Grave',
    actionLabel: 'Swear Warden Oath',
    doneLabel: 'Honored',
    lore: 'The fallen warden’s martial oath permanently empowers your Might.',
    effect: { type: 'attribute', attribute: 'might' },
  },
  {
    id: 'dec_un_pine_6',
    x: 1720,
    y: 520,
    kind: 'pine_cluster',
    scale: 1.02,
    name: 'High-Ridge Pines',
    actionLabel: 'Claim Hidden Scroll',
    doneLabel: 'Claimed',
    lore: 'A weatherproof scroll-case holds a honed technique for your discipline.',
    effect: { type: 'gain_card', rarity: 'uncommon', upgraded: true },
  },

  // Region III: Drowned Belfry
  {
    id: 'dec_sc_tree_1',
    x: 2040,
    y: 1040,
    kind: 'tree_dead',
    scale: 0.92,
    name: 'Salt-Bleached Willow',
    actionLabel: 'Temper Technique',
    doneLabel: 'Tempered',
    lore: 'Drowned bell-ringers hung silver tuning forks that sharpen your craft.',
    effect: { type: 'upgrade_card', count: 1 },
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
    lore: 'A sealed cloister vault hides an heirloom Relic behind the scrollwork.',
    effect: { type: 'gain_relic', rarities: ['uncommon', 'rare'] },
  },
  {
    id: 'dec_sc_tomb_2',
    x: 2540,
    y: 1080,
    kind: 'tombstone',
    scale: 0.86,
    name: 'Sunken Cantor Monument',
    actionLabel: 'Read Hymn',
    doneLabel: 'Honored',
    lore: 'A resonant hymn lingers in the stone, permanently elevating your Arcana.',
    effect: { type: 'attribute', attribute: 'arcana' },
  },

  // Region IV: The Mires & Chitin
  {
    id: 'dec_hg_cairn_1',
    x: 3320,
    y: 560,
    kind: 'boulder_cairn',
    scale: 1.04,
    name: 'Crag Pilgrim Cairn',
    actionLabel: 'Claim Lucky Charm',
    doneLabel: 'Claimed',
    lore: 'Stacked shale conceals a pilgrim’s talisman that permanently raises Luck.',
    effect: { type: 'attribute', attribute: 'luck' },
  },
  {
    id: 'dec_hg_cairn_2',
    x: 3920,
    y: 720,
    kind: 'boulder_cairn',
    scale: 1.08,
    name: 'Obsidian Way-Cairn',
    actionLabel: 'Purify Burden',
    doneLabel: 'Purified',
    lore: 'Runic flagstones burn away a weak or cursed card from your deck.',
    effect: { type: 'purify_card' },
  },
  {
    id: 'dec_hg_cairn_3',
    x: 3360,
    y: 960,
    kind: 'boulder_cairn',
    scale: 0.98,
    name: 'Mire-Edge Marker',
    actionLabel: 'Drink Elixir',
    doneLabel: 'Drank',
    lore: 'A sealed alchemist’s elixir permanently expands your Max HP.',
    effect: { type: 'max_hp', amount: 10 },
  },
  {
    id: 'dec_hg_tree_1',
    x: 3720,
    y: 960,
    kind: 'tree_dead',
    scale: 0.92,
    name: 'Petrified Chitin-Tree',
    actionLabel: 'Claim Rare Folio',
    doneLabel: 'Claimed',
    lore: 'Preserved inside amber sap lies a masterwork technique of your order.',
    effect: { type: 'gain_card', rarity: 'rare', upgraded: true },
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
    lore: 'Roaring embers scatter the mire-gloom and forge a card anew.',
    effect: { type: 'reveal_fog', radius: 480, boon: { type: 'upgrade_card', count: 1 } },
  },

  // Region V: Pale Citadel
  {
    id: 'dec_bc_cairn_4',
    x: 3380,
    y: 1860,
    kind: 'boulder_cairn',
    scale: 1.0,
    name: 'Kiln-Ash Cairn',
    actionLabel: 'Unseal Vault',
    doneLabel: 'Looted',
    lore: 'Forged slag encases a treasured Citadel Relic.',
    effect: { type: 'gain_relic', rarities: ['uncommon', 'rare'] },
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
    lore: 'Golden fire unveils the Pale Citadel and permanently sharpens your Focus.',
    effect: { type: 'reveal_fog', radius: 500, boon: { type: 'attribute', attribute: 'focus' } },
  },
  {
    id: 'dec_bc_cairn_5',
    x: 4040,
    y: 2140,
    kind: 'boulder_cairn',
    scale: 1.04,
    name: 'Bastion Offering Stones',
    actionLabel: 'Claim Royal Salve',
    doneLabel: 'Claimed',
    lore: 'A royal knight’s untouched salve restores you completely and raises Max HP.',
    effect: { type: 'max_hp', amount: 12, fullHeal: true },
  },

  // Region VI: The Crimson Sanctum
  {
    id: 'dec_gl_torch_1',
    x: 2280,
    y: 2190,
    kind: 'torch_post',
    scale: 0.9,
    name: 'Sanctum Vigil Brazier',
    actionLabel: 'Light Brazier',
    doneLabel: 'Lit',
    lore: 'Sacred fire unveils the Crimson Sanctum and tempers two cards in your deck.',
    effect: { type: 'reveal_fog', radius: 520, boon: { type: 'upgrade_card', count: 2 } },
  },
];
