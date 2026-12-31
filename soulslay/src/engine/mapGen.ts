import { CONTINENT_3D_STRUCTURES, LANDMARK_FOOTPRINT_CLEARANCE } from './landmarks';
import type { ContentRegistry } from './registry';
import { SeededRng } from './rng';
import type { MapNode, MapNodeType, WorldMap } from './types';
import {
  isPlayerFootprintWalkable,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './worldCollisionData';

interface HandcraftedNodeSpec {
  id: string;
  areaIndex: number;
  biomeId: string;
  name: string;
  type: MapNodeType;
  x: number;
  y: number;
  enemyIds?: string[];
  secret?: boolean;
  lockedByBossId?: string;
  respawnsOnRest?: boolean;
  soulBountyScale?: number;
}

const MINION_POOLS: Record<string, string[][]> = {
  exordium_outskirts: [['cultist'], ['jaw_worm'], ['red_louse', 'red_louse'], ['acid_slime'], ['blue_slaver'], ['cultist', 'red_louse']],
  overgrown_undercroft: [['shrinker_beetle'], ['frog_knight'], ['living_fog'], ['shrinker_beetle', 'living_fog'], ['frog_knight', 'shrinker_beetle']],
  sunken_city: [['byrd', 'byrd'], ['snake_plant'], ['snecko'], ['byrd', 'snake_plant']],
  hive_and_gloam: [['spiny_toad'], ['decimillipede'], ['spiny_toad', 'decimillipede'], ['living_fog', 'spiny_toad']],
  beyond_citadel: [['orb_walker'], ['spire_growth'], ['orb_walker', 'spire_growth']],
  glory_abyssal_heart: [['devoted_sculptor'], ['axebot'], ['devoted_sculptor', 'axebot']],
};

/**
 * Hand-crafted Landmark Locations aligned pixel-accurately to the 5K Dark Cardboard Tabletop Continent (4600 x 2800).
 * Every one of the 19 bosses owns a distinct geographic landmark (coastal promontory, peninsula, mountain peak,
 * chasm ledge, volcanic crater rim, sea-bridge, or cathedral summit) with >= 520px mainland spacing (>= 380px on Region VI).
 */
const HANDCRAFTED_NODES: HandcraftedNodeSpec[] = [
  // === REGION I: ASHEN OUTSKIRTS (SW Golden Plains — 3 bosses) ===
  { id: 'ex_bonfire_south', areaIndex: 0, biomeId: 'exordium_outskirts', name: 'Shrine of Embers', type: 'bonfire', x: 900, y: 2240 },
  { id: 'ex_south_ruins', areaIndex: 0, biomeId: 'exordium_outskirts', name: 'Shattered Wall', type: 'minion', x: 1180, y: 2180 },
  { id: 'ex_secret_crypt', areaIndex: 0, biomeId: 'exordium_outskirts', name: 'Illusory Coastal Vault', type: 'treasure', x: 1160, y: 2295, secret: true },
  { id: 'ex_west_bluff', areaIndex: 0, biomeId: 'exordium_outskirts', name: 'Ashen Bluff', type: 'minion', x: 640, y: 2020 },
  { id: 'ex_courtyard', areaIndex: 0, biomeId: 'exordium_outskirts', name: 'Ruined Courtyard', type: 'minion', x: 920, y: 1900 },
  { id: 'ex_east_gate', areaIndex: 0, biomeId: 'exordium_outskirts', name: 'Cinder Arch', type: 'minion', x: 1220, y: 1920 },
  { id: 'ex_strait_tower', areaIndex: 0, biomeId: 'exordium_outskirts', name: 'Strait Watchtower Peddler', type: 'shop', x: 1320, y: 1800 },
  { id: 'ex_hill_shrine', areaIndex: 0, biomeId: 'exordium_outskirts', name: 'Weeping Ridge Shrine', type: 'event', x: 560, y: 1900 },
  { id: 'ex_west_tower', areaIndex: 0, biomeId: 'exordium_outskirts', name: 'Mire Sovereign', type: 'boss', x: 460, y: 1730, enemyIds: ['boss_slime_boss'] },
  { id: 'ex_ridge_pass', areaIndex: 0, biomeId: 'exordium_outskirts', name: 'Ridge Pass', type: 'minion', x: 820, y: 1710 },
  { id: 'ex_bonfire_mid', areaIndex: 0, biomeId: 'exordium_outskirts', name: 'Watchtower Hearth', type: 'bonfire', x: 1000, y: 1600 },
  { id: 'ex_hollow_spire', areaIndex: 0, biomeId: 'exordium_outskirts', name: 'Ash Brute', type: 'elite', x: 1120, y: 1500, enemyIds: ['gremlin_nob'], respawnsOnRest: true, soulBountyScale: 2.5 },
  { id: 'ex_hex_altar', areaIndex: 0, biomeId: 'exordium_outskirts', name: 'Sixfold Pyre', type: 'boss', x: 1460, y: 2030, enemyIds: ['boss_hexaghost'] },
  { id: 'ex_guardian_gate', areaIndex: 0, biomeId: 'exordium_outskirts', name: 'The Iron Bastion', type: 'boss', x: 1020, y: 1340, enemyIds: ['boss_guardian'] },

  // === REGION II: BRAMBLE CATACOMBS (NW Forest & River Delta — 3 bosses) ===
  { id: 'un_bonfire_south', areaIndex: 1, biomeId: 'overgrown_undercroft', name: 'Mossy Hearth', type: 'bonfire', x: 860, y: 1160 },
  { id: 'un_west_woods', areaIndex: 1, biomeId: 'overgrown_undercroft', name: 'Bramble Thicket', type: 'minion', x: 605, y: 1065 },
  { id: 'un_river_fork', areaIndex: 1, biomeId: 'overgrown_undercroft', name: 'Briar River Fork', type: 'minion', x: 960, y: 1120 },
  { id: 'un_southeast_grove', areaIndex: 1, biomeId: 'overgrown_undercroft', name: 'Spore Clearing Shrine', type: 'event', x: 1220, y: 1170 },
  { id: 'un_bay_islet', areaIndex: 1, biomeId: 'overgrown_undercroft', name: 'Illusory Root Islet', type: 'treasure', x: 1400, y: 1210, secret: true },
  { id: 'un_central_glade', areaIndex: 1, biomeId: 'overgrown_undercroft', name: 'Root-Bound Brazier', type: 'bonfire', x: 880, y: 950 },
  { id: 'un_kin_hollow', areaIndex: 1, biomeId: 'overgrown_undercroft', name: 'The Ashborn Pair', type: 'boss', x: 880, y: 560, enemyIds: ['boss_the_kin'] },
  { id: 'un_north_woods', areaIndex: 1, biomeId: 'overgrown_undercroft', name: 'Ancient Canopy', type: 'minion', x: 1060, y: 740 },
  { id: 'un_west_shrine', areaIndex: 1, biomeId: 'overgrown_undercroft', name: 'Fungal Peddler', type: 'shop', x: 1240, y: 660 },
  { id: 'un_marsh_lake', areaIndex: 1, biomeId: 'overgrown_undercroft', name: 'Lily Marsh', type: 'minion', x: 1320, y: 880 },
  { id: 'un_beast_lair', areaIndex: 1, biomeId: 'overgrown_undercroft', name: 'Censer Beast', type: 'boss', x: 1580, y: 1140, enemyIds: ['boss_ceremonial_beast'] },
  { id: 'un_canopy_bonfire', areaIndex: 1, biomeId: 'overgrown_undercroft', name: 'Canopy Pyre', type: 'bonfire', x: 1660, y: 820 },
  { id: 'un_east_crossing', areaIndex: 1, biomeId: 'overgrown_undercroft', name: 'Wraith Tender', type: 'elite', x: 1740, y: 950, enemyIds: ['phantasmal_gardener'], respawnsOnRest: true, soulBountyScale: 3.0 },
  { id: 'un_vantom_gate', areaIndex: 1, biomeId: 'overgrown_undercroft', name: 'The Hollow Shade', type: 'boss', x: 1860, y: 620, enemyIds: ['boss_vantom'] },

  // === REGION III: DROWNED BELFRY (North Marsh Archipelago — 3 bosses) ===
  { id: 'sc_bonfire_west', areaIndex: 2, biomeId: 'sunken_city', name: 'Aqueduct Fire', type: 'bonfire', x: 2040, y: 610 },
  { id: 'sc_north_ruins', areaIndex: 2, biomeId: 'sunken_city', name: 'Illusory Causeway Vault', type: 'treasure', x: 2050, y: 445, secret: true },
  { id: 'sc_upper_aqueduct', areaIndex: 2, biomeId: 'sunken_city', name: 'Upper Aqueduct', type: 'minion', x: 2170, y: 730 },
  { id: 'sc_lower_aqueduct', areaIndex: 2, biomeId: 'sunken_city', name: 'Lower Aqueduct', type: 'minion', x: 2170, y: 960 },
  { id: 'sc_bay_isles', areaIndex: 2, biomeId: 'sunken_city', name: 'The Reliquary Lord', type: 'boss', x: 2380, y: 1170, enemyIds: ['boss_the_collector'] },
  { id: 'sc_drowned_plaza', areaIndex: 2, biomeId: 'sunken_city', name: 'Drowned Plaza', type: 'minion', x: 2420, y: 840 },
  { id: 'sc_bonfire_clock', areaIndex: 2, biomeId: 'sunken_city', name: 'Clockwork Hearth', type: 'bonfire', x: 2475, y: 705 },
  { id: 'sc_north_citadel', areaIndex: 2, biomeId: 'sunken_city', name: 'Grand Cistern Peddler', type: 'shop', x: 2500, y: 600 },
  { id: 'sc_high_spires', areaIndex: 2, biomeId: 'sunken_city', name: 'Grimoire of Thorns', type: 'elite', x: 2680, y: 720, enemyIds: ['book_of_stabbing'], respawnsOnRest: true, soulBountyScale: 3.5 },
  { id: 'sc_south_canal', areaIndex: 2, biomeId: 'sunken_city', name: 'Gilded Sewer Shrine', type: 'event', x: 2640, y: 980 },
  { id: 'sc_champ_arena', areaIndex: 2, biomeId: 'sunken_city', name: 'The Arena Tyrant', type: 'boss', x: 2660, y: 500, enemyIds: ['boss_the_champ'] },
  { id: 'sc_bonfire_east', areaIndex: 2, biomeId: 'sunken_city', name: 'Colosseum Brazier', type: 'bonfire', x: 2740, y: 860 },
  { id: 'sc_foundry_span', areaIndex: 2, biomeId: 'sunken_city', name: 'Foundry Cache', type: 'treasure', x: 2780, y: 1080 },
  { id: 'sc_automaton_gate', areaIndex: 2, biomeId: 'sunken_city', name: 'Brass Colossus', type: 'boss', x: 2960, y: 940, enemyIds: ['boss_bronze_automaton'] },

  // === REGION IV: THE MIRES & CHITIN (NE Stratified Chasm & Twin Ranges — 4 bosses) ===
  { id: 'hg_bonfire_pass', areaIndex: 3, biomeId: 'hive_and_gloam', name: 'Chitin Hearth', type: 'bonfire', x: 3160, y: 760 },
  { id: 'hg_north_ridge', areaIndex: 3, biomeId: 'hive_and_gloam', name: 'Jagged Ridge', type: 'minion', x: 3340, y: 600 },
  { id: 'hg_high_peak', areaIndex: 3, biomeId: 'hive_and_gloam', name: 'Archive Fiend', type: 'boss', x: 3180, y: 440, enemyIds: ['boss_knowledge_demon'] },
  { id: 'gl_sw_watch', areaIndex: 3, biomeId: 'hive_and_gloam', name: 'The Pale Matriarch', type: 'boss', x: 3860, y: 520, enemyIds: ['boss_queen'] },
  { id: 'hg_west_crag', areaIndex: 3, biomeId: 'hive_and_gloam', name: 'Dusk Crag Shrine', type: 'event', x: 3180, y: 940 },
  { id: 'hg_chasm_rim', areaIndex: 3, biomeId: 'hive_and_gloam', name: 'Vessel of Souls', type: 'elite', x: 3375, y: 825, enemyIds: ['soul_nexus'], respawnsOnRest: true, soulBountyScale: 4.0 },
  { id: 'hg_spire_nest', areaIndex: 3, biomeId: 'hive_and_gloam', name: 'Ironclad Carapace', type: 'boss', x: 3920, y: 1040, enemyIds: ['boss_kaiser_crab'] },
  { id: 'hg_bonfire_gloam', areaIndex: 3, biomeId: 'hive_and_gloam', name: 'Gloam Lantern', type: 'bonfire', x: 3640, y: 840 },
  { id: 'hg_east_ledge', areaIndex: 3, biomeId: 'hive_and_gloam', name: 'Illusory Resin Vault', type: 'treasure', x: 3900, y: 820, secret: true },
  { id: 'hg_south_chasm', areaIndex: 3, biomeId: 'hive_and_gloam', name: 'Abyssal Gorge Peddler', type: 'shop', x: 3320, y: 1080 },
  { id: 'hg_west_shelf', areaIndex: 3, biomeId: 'hive_and_gloam', name: 'Tidal Chasm Cache', type: 'treasure', x: 3140, y: 1240 },
  { id: 'hg_bonfire_deep', areaIndex: 3, biomeId: 'hive_and_gloam', name: 'Abyssal Nectar Fire', type: 'bonfire', x: 3540, y: 1140 },
  { id: 'hg_east_pass', areaIndex: 3, biomeId: 'hive_and_gloam', name: 'Spore Pass Shrine', type: 'event', x: 3820, y: 1220 },
  { id: 'hg_maw_steps', areaIndex: 3, biomeId: 'hive_and_gloam', name: 'Abyssal Lamprey', type: 'elite', x: 3620, y: 1340, enemyIds: ['terror_eel'], respawnsOnRest: true, soulBountyScale: 4.0 },
  { id: 'hg_insatiable_gate', areaIndex: 3, biomeId: 'hive_and_gloam', name: 'The Starved Maw', type: 'boss', x: 3360, y: 1340, enemyIds: ['boss_insatiable'] },

  // === REGION V: PALE CITADEL (SE Volcanic Obsidian Plateau — 4 bosses) ===
  { id: 'bc_bonfire_north', areaIndex: 4, biomeId: 'beyond_citadel', name: 'Astral Bonfire', type: 'bonfire', x: 3540, y: 1620 },
  { id: 'bc_west_crater', areaIndex: 4, biomeId: 'beyond_citadel', name: 'Cinder Rim Shrine', type: 'event', x: 3335, y: 1655 },
  { id: 'bc_rift_bridge', areaIndex: 4, biomeId: 'beyond_citadel', name: 'Rift Bridge', type: 'minion', x: 3720, y: 1660 },
  { id: 'bc_obsidian_spire', areaIndex: 4, biomeId: 'beyond_citadel', name: 'The Risen Crow', type: 'boss', x: 3880, y: 1580, enemyIds: ['boss_awakened_one'] },
  { id: 'bc_citadel_vault', areaIndex: 4, biomeId: 'beyond_citadel', name: 'Illusory Citadel Vault', type: 'treasure', x: 4060, y: 1820, secret: true },
  { id: 'gl_test_lab', areaIndex: 4, biomeId: 'beyond_citadel', name: 'Alchemical Vessel', type: 'boss', x: 4160, y: 2060, enemyIds: ['boss_test_subject'] },
  { id: 'bc_south_fissure', areaIndex: 4, biomeId: 'beyond_citadel', name: 'Stone Effigy', type: 'elite', x: 3670, y: 1860, enemyIds: ['giant_head'], respawnsOnRest: true, soulBountyScale: 4.5 },
  { id: 'bc_bonfire_mid', areaIndex: 4, biomeId: 'beyond_citadel', name: 'Pendulum Hearth', type: 'bonfire', x: 3440, y: 1940 },
  { id: 'bc_west_pillar', areaIndex: 4, biomeId: 'beyond_citadel', name: 'Obsidian Peddler', type: 'shop', x: 3300, y: 2060 },
  { id: 'bc_east_crag', areaIndex: 4, biomeId: 'beyond_citadel', name: 'Ring & Obelisk', type: 'boss', x: 3660, y: 2340, enemyIds: ['boss_donu_and_deca'] },
  { id: 'bc_ash_basin', areaIndex: 4, biomeId: 'beyond_citadel', name: 'Ash Basin Cache', type: 'treasure', x: 3680, y: 2120 },
  { id: 'bc_south_ridge', areaIndex: 4, biomeId: 'beyond_citadel', name: 'Void Balcony Shrine', type: 'event', x: 3860, y: 2200 },
  { id: 'bc_bonfire_deep', areaIndex: 4, biomeId: 'beyond_citadel', name: 'Sanctum Flame', type: 'bonfire', x: 3400, y: 2160 },
  { id: 'bc_time_gate', areaIndex: 4, biomeId: 'beyond_citadel', name: 'Hourglass Devourer', type: 'boss', x: 3140, y: 2020, enemyIds: ['boss_time_eater'] },

  // === REGION VI: THE CRIMSON SANCTUM (Center-South Golden Plateau Island — strictly 2 bosses) ===
  { id: 'gl_bonfire_landing', areaIndex: 5, biomeId: 'glory_abyssal_heart', name: 'Threshold Bonfire', type: 'bonfire', x: 2680, y: 2180 },
  { id: 'gl_east_cliffs', areaIndex: 5, biomeId: 'glory_abyssal_heart', name: 'Gilded Cliffs Shrine', type: 'event', x: 2500, y: 2260 },
  { id: 'gl_south_ruins', areaIndex: 5, biomeId: 'glory_abyssal_heart', name: 'Sovereign Ruins Peddler', type: 'shop', x: 2340, y: 2300 },
  { id: 'gl_west_bluff', areaIndex: 5, biomeId: 'glory_abyssal_heart', name: 'Illusory Mirror Vault', type: 'treasure', x: 2100, y: 2200, secret: true },
  { id: 'gl_west_steps', areaIndex: 5, biomeId: 'glory_abyssal_heart', name: 'Marble Promenade', type: 'minion', x: 2220, y: 2240 },
  { id: 'gl_bonfire_kiln', areaIndex: 5, biomeId: 'glory_abyssal_heart', name: 'Gilded Kiln', type: 'bonfire', x: 2380, y: 2200 },
  { id: 'gl_shield_spear', areaIndex: 5, biomeId: 'glory_abyssal_heart', name: 'Sanctum Aegis & Lance', type: 'elite', x: 2320, y: 2020, enemyIds: ['spire_shield_spear'], respawnsOnRest: true, soulBountyScale: 5.0 },
  { id: 'gl_bonfire_summit', areaIndex: 5, biomeId: 'glory_abyssal_heart', name: 'Kiln of the Heart', type: 'bonfire', x: 2360, y: 2120 },
  { id: 'gl_doormaker_gate', areaIndex: 5, biomeId: 'glory_abyssal_heart', name: 'The Threshold Weaver', type: 'boss', x: 2560, y: 2100, enemyIds: ['boss_doormaker'] },
  { id: 'gl_corrupt_heart', areaIndex: 5, biomeId: 'glory_abyssal_heart', name: 'The Pulsing Core', type: 'boss', x: 2160, y: 2080, enemyIds: ['boss_corrupt_heart'], lockedByBossId: 'gl_doormaker_gate' },
];

/**
 * Sensible, sparse geography-respecting trails following actual roads, bridges, passes, and ruins on the atlas.
 */
const HANDCRAFTED_EDGES: Array<[string, string]> = [
  // Region I: Exordium Outskirts
  ['ex_bonfire_south', 'ex_south_ruins'],
  ['ex_bonfire_south', 'ex_west_bluff'],
  ['ex_bonfire_south', 'ex_courtyard'],
  ['ex_south_ruins', 'ex_secret_crypt'],
  ['ex_south_ruins', 'ex_east_gate'],
  ['ex_courtyard', 'ex_east_gate'],
  ['ex_east_gate', 'ex_strait_tower'],
  ['ex_east_gate', 'ex_hex_altar'],
  ['ex_south_ruins', 'ex_hex_altar'],
  ['ex_west_bluff', 'ex_hill_shrine'],
  ['ex_west_bluff', 'ex_courtyard'],
  ['ex_hill_shrine', 'ex_west_tower'],
  ['ex_courtyard', 'ex_ridge_pass'],
  ['ex_ridge_pass', 'ex_west_tower'],
  ['ex_ridge_pass', 'ex_bonfire_mid'],
  ['ex_bonfire_mid', 'ex_hollow_spire'],
  ['ex_bonfire_mid', 'ex_guardian_gate'],
  ['ex_hollow_spire', 'ex_guardian_gate'],

  // Region I -> II Pass
  ['ex_guardian_gate', 'un_bonfire_south'],

  // Region II: Overgrown Undercroft
  ['un_bonfire_south', 'un_west_woods'],
  ['un_bonfire_south', 'un_river_fork'],
  ['un_west_woods', 'un_central_glade'],
  ['un_river_fork', 'un_central_glade'],
  ['un_river_fork', 'un_southeast_grove'],
  ['un_southeast_grove', 'un_bay_islet'],
  ['un_southeast_grove', 'un_canopy_bonfire'],
  ['un_central_glade', 'un_kin_hollow'],
  ['un_central_glade', 'un_marsh_lake'],
  ['un_kin_hollow', 'un_north_woods'],
  ['un_north_woods', 'un_west_shrine'],
  ['un_west_shrine', 'un_marsh_lake'],
  ['un_marsh_lake', 'un_beast_lair'],
  ['un_marsh_lake', 'un_canopy_bonfire'],
  ['un_canopy_bonfire', 'un_east_crossing'],
  ['un_beast_lair', 'un_vantom_gate'],
  ['un_east_crossing', 'un_vantom_gate'],

  // Region II -> III Pass
  ['un_vantom_gate', 'sc_bonfire_west'],

  // Region III: The Sunken City
  ['sc_bonfire_west', 'sc_north_ruins'],
  ['sc_bonfire_west', 'sc_upper_aqueduct'],
  ['sc_upper_aqueduct', 'sc_lower_aqueduct'],
  ['sc_upper_aqueduct', 'sc_drowned_plaza'],
  ['sc_lower_aqueduct', 'sc_bay_isles'],
  ['sc_drowned_plaza', 'sc_bonfire_clock'],
  ['sc_drowned_plaza', 'sc_south_canal'],
  ['sc_bonfire_clock', 'sc_north_citadel'],
  ['sc_bonfire_clock', 'sc_high_spires'],
  ['sc_north_citadel', 'sc_champ_arena'],
  ['sc_high_spires', 'sc_bonfire_east'],
  ['sc_south_canal', 'sc_bonfire_east'],
  ['sc_bonfire_east', 'sc_foundry_span'],
  ['sc_bonfire_east', 'sc_automaton_gate'],
  ['sc_champ_arena', 'sc_automaton_gate'],

  // Region III -> IV Mountain Pass
  ['sc_automaton_gate', 'hg_bonfire_pass'],

  // Region IV: The Hive & Gloam
  ['hg_bonfire_pass', 'hg_north_ridge'],
  ['hg_bonfire_pass', 'hg_west_crag'],
  ['hg_north_ridge', 'hg_high_peak'],
  ['hg_north_ridge', 'hg_chasm_rim'],
  ['hg_north_ridge', 'hg_bonfire_gloam'],
  ['hg_bonfire_gloam', 'gl_sw_watch'],
  ['gl_sw_watch', 'hg_east_ledge'],
  ['hg_west_crag', 'hg_chasm_rim'],
  ['hg_west_crag', 'hg_south_chasm'],
  ['hg_chasm_rim', 'hg_bonfire_gloam'],
  ['hg_east_ledge', 'hg_spire_nest'],
  ['hg_bonfire_gloam', 'hg_spire_nest'],
  ['hg_south_chasm', 'hg_west_shelf'],
  ['hg_south_chasm', 'hg_bonfire_gloam'],
  ['hg_bonfire_gloam', 'hg_bonfire_deep'],
  ['hg_bonfire_deep', 'hg_east_pass'],
  ['hg_east_pass', 'hg_spire_nest'],
  ['hg_bonfire_deep', 'hg_maw_steps'],
  ['hg_maw_steps', 'hg_insatiable_gate'],
  ['hg_bonfire_deep', 'hg_insatiable_gate'],

  // Region IV -> V Canyon Pass
  ['hg_insatiable_gate', 'bc_bonfire_north'],

  // Region V: The Beyond Citadel
  ['bc_bonfire_north', 'bc_west_crater'],
  ['bc_bonfire_north', 'bc_rift_bridge'],
  ['bc_bonfire_north', 'bc_south_fissure'],
  ['bc_rift_bridge', 'bc_obsidian_spire'],
  ['bc_obsidian_spire', 'bc_citadel_vault'],
  ['bc_citadel_vault', 'gl_test_lab'],
  ['bc_south_ridge', 'gl_test_lab'],
  ['bc_west_crater', 'bc_bonfire_mid'],
  ['bc_south_fissure', 'bc_bonfire_mid'],
  ['bc_south_fissure', 'bc_ash_basin'],
  ['bc_bonfire_mid', 'bc_west_pillar'],
  ['bc_bonfire_mid', 'bc_bonfire_deep'],
  ['bc_ash_basin', 'bc_east_crag'],
  ['bc_ash_basin', 'bc_south_ridge'],
  ['bc_ash_basin', 'bc_bonfire_deep'],
  ['bc_south_ridge', 'bc_east_crag'],
  ['bc_west_pillar', 'bc_time_gate'],
  ['bc_bonfire_deep', 'bc_time_gate'],

  // Region V -> VI Sea Bridge to Glory Island
  ['bc_time_gate', 'gl_bonfire_landing'],

  // Region VI: Glory & Abyssal Heart
  ['gl_bonfire_landing', 'gl_east_cliffs'],
  ['gl_bonfire_landing', 'gl_doormaker_gate'],
  ['gl_east_cliffs', 'gl_south_ruins'],
  ['gl_south_ruins', 'gl_bonfire_kiln'],
  ['gl_south_ruins', 'gl_west_steps'],
  ['gl_west_steps', 'gl_west_bluff'],
  ['gl_west_steps', 'gl_bonfire_kiln'],
  ['gl_bonfire_kiln', 'gl_bonfire_summit'],
  ['gl_doormaker_gate', 'gl_bonfire_summit'],
  ['gl_bonfire_summit', 'gl_shield_spear'],
  ['gl_shield_spear', 'gl_corrupt_heart'],
  ['gl_bonfire_summit', 'gl_corrupt_heart'],
  ['gl_doormaker_gate', 'gl_corrupt_heart'],
];

export const BOSS_SANCTUARY_RADIUS = 220;

export const REGION_GATE_BOSS: Record<number, string> = {
  1: 'ex_guardian_gate',
  2: 'un_vantom_gate',
  3: 'sc_automaton_gate',
  4: 'hg_insatiable_gate',
  5: 'bc_time_gate',
};

export const GATE_BOSS_UNLOCK_LABELS: Record<string, string> = {
  ex_guardian_gate: 'Region Seal Broken: II. Bramble Catacombs',
  un_vantom_gate: 'Region Seal Broken: III. Drowned Belfry',
  sc_automaton_gate: 'Region Seal Broken: IV. The Mires & Chitin',
  hg_insatiable_gate: 'Region Seal Broken: V. Pale Citadel',
  bc_time_gate: 'Region Seal Broken: VI. The Crimson Sanctum',
  gl_doormaker_gate: 'Sanctum Unsealed: The Pulsing Core',
};

const AREA_GATE_LOCKS: Record<string, string> = {
  un_bonfire_south: 'ex_guardian_gate',
  sc_bonfire_west: 'un_vantom_gate',
  hg_bonfire_pass: 'sc_automaton_gate',
  bc_bonfire_north: 'hg_insatiable_gate',
  gl_bonfire_landing: 'bc_time_gate',
};

interface RegionBounds {
  areaIndex: number;
  biomeId: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  extraCount: number;
  elites: string[];
  minionNames: string[];
  eventNames: string[];
  treasureNames: string[];
}

const DENSE_REGIONS: RegionBounds[] = [
  {
    areaIndex: 0,
    biomeId: 'exordium_outskirts',
    xMin: 260,
    xMax: 1360,
    yMin: 1320,
    yMax: 2450,
    extraCount: 20,
    elites: ['gremlin_nob', 'lagavulin', 'sentry_construct'],
    minionNames: ['Ashen Patrol', 'Crumbling Watch', 'Hollow Ambush', 'Blighted Camp', 'Scorched Road', 'Weeping Steps', 'Cinder Outpost', 'Rusted Palisade'],
    eventNames: ['Mossy Obelisk', 'Forgotten Wayside', 'Fallen Knight Altar', 'Whispering Well'],
    treasureNames: ['Buried Strongbox', 'Sunken Reliquary', 'Knight’s Cache'],
  },
  {
    areaIndex: 1,
    biomeId: 'overgrown_undercroft',
    xMin: 350,
    xMax: 1920,
    yMin: 400,
    yMax: 1320,
    extraCount: 24,
    elites: ['phantasmal_gardener', 'gremlin_nob', 'lagavulin'],
    minionNames: ['Spore Glade', 'Root-Choked Trail', 'Fungal Ambush', 'Briar Crossing', 'Mire Hollow', 'Tangled Thicket', 'Mossy Ruin', 'Overgrown Weir'],
    eventNames: ['Hollow Oak Shrine', 'Singing Brook Altar', 'Spore-Crowned Idol', 'Druid Stone'],
    treasureNames: ['Root-Wrapped Chest', 'Sunken Hollow Cache', 'Sylvan Strongbox'],
  },
  {
    areaIndex: 2,
    biomeId: 'sunken_city',
    xMin: 1920,
    xMax: 3060,
    yMin: 320,
    yMax: 1240,
    extraCount: 20,
    elites: ['book_of_stabbing', 'skulking_colony', 'taskmaster'],
    minionNames: ['Flooded Cloister', 'Broken Cistern', 'Sunken Arcade', 'Aqueduct Pier', 'Tidal Courtyard', 'Drowned Belfry', 'Rusted Sluice', 'Canal Watch'],
    eventNames: ['Clockwork Fountain', 'Drowned Bell-Shrine', 'Gilded Mosaic', 'Sunken Ossuary'],
    treasureNames: ['Submerged Vault', 'Artificer’s Coffer', 'Cistern Reliquary'],
  },
  {
    areaIndex: 3,
    biomeId: 'hive_and_gloam',
    xMin: 3060,
    xMax: 4120,
    yMin: 340,
    yMax: 1480,
    extraCount: 22,
    elites: ['soul_nexus', 'terror_eel', 'book_of_stabbing'],
    minionNames: ['Chitin Ledge', 'Gloam Fissure', 'Crag Ambush', 'Resin Gallery', 'Misty Ridge', 'Abyssal Scree', 'Howling Pass', 'Hive Nest'],
    eventNames: ['Amber Monolith', 'Chasm Echo Shrine', 'Nectar Basin', 'Obsidian Cairn'],
    treasureNames: ['Resin-Sealed Chest', 'Cliffside Cache', 'Gloam Strongbox'],
  },
  {
    areaIndex: 4,
    biomeId: 'beyond_citadel',
    xMin: 3040,
    xMax: 4260,
    yMin: 1480,
    yMax: 2450,
    extraCount: 20,
    elites: ['giant_head', 'nemesis', 'spire_shield_spear'],
    minionNames: ['Obsidian Causeway', 'Cinder Bastion', 'Ash Rampart', 'Volcanic Rift', 'Spire Garrison', 'Shattered Keep', 'Ember Terrace', 'Void Watch'],
    eventNames: ['Astral Sundial', 'Obsidian Font', 'Pendulum Altar', 'Shattered Mirror'],
    treasureNames: ['Citadel Armory', 'Astral Reliquary', 'Volcanic Coffer'],
  },
  {
    areaIndex: 5,
    biomeId: 'glory_abyssal_heart',
    xMin: 1980,
    xMax: 2740,
    yMin: 1920,
    yMax: 2480,
    extraCount: 16,
    elites: ['spire_shield_spear', 'giant_head', 'nemesis'],
    minionNames: ['Gilded Cloister', 'Marble Steps', 'Sovereign Guard', 'Cathedral Nave', 'Choir Gallery', 'Sunlit Terrace', 'Relic Walk'],
    eventNames: ['Gilded Confession', 'Crown-Bearer Altar', 'Heart-Song Shrine'],
    treasureNames: ['Sovereign Treasury', 'Gilded Strongbox', 'Cathedral Vault'],
  },
];

/** Nudges a coordinate to the nearest walkable interior terrain cell if it sits right on a coastline. */
function snapToWalkable(x: number, y: number): { x: number; y: number } {
  if (isPlayerFootprintWalkable(x, y, 16)) return { x, y };
  for (let r = 20; r <= 240; r += 20) {
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const nx = Math.round(x + Math.cos(ang) * r);
      const ny = Math.round(y + Math.sin(ang) * r);
      if (isPlayerFootprintWalkable(nx, ny, 16)) {
        return { x: nx, y: ny };
      }
    }
  }
  return { x, y };
}

/**
 * Giant Hand-Crafted + Dense Free-Roam Overworld Map aligned directly to `world_atlas_4k.webp`
 * and its baked walkability collision mask (`worldCollisionData.ts`).
 * Includes 81 iconic landmarks (all 19 bosses, 18 bonfires, 6 secret vaults)
 * PLUS ~120 dense seeded overworld encounters, shrines, caches, and roaming elites (~200 POIs total).
 */
export function generateWorldMap(seed: number, registry: ContentRegistry): WorldMap {
  const rng = new SeededRng(seed ^ 0x51a7f00d);
  const eventIds = Object.keys(registry.events);
  const pickEvent = () => (eventIds.length > 0 ? rng.pick(eventIds) : 'ashen_shrine');

  const nodes: Record<string, MapNode> = {};
  for (const spec of HANDCRAFTED_NODES) {
    const isStart = spec.id === 'ex_bonfire_south';
    const minionPool = MINION_POOLS[spec.biomeId] ?? MINION_POOLS.exordium_outskirts;
    const pos = snapToWalkable(spec.x, spec.y);
    nodes[spec.id] = {
      id: spec.id,
      biomeId: spec.biomeId,
      areaIndex: spec.areaIndex,
      name: spec.name,
      type: spec.type,
      x: pos.x,
      y: pos.y,
      connections: [],
      cleared: isStart,
      active: true,
      respawnsOnRest: spec.respawnsOnRest,
      soulBountyScale: spec.soulBountyScale,
      visited: isStart,
      discovered: isStart,
      lit: isStart ? true : spec.type === 'bonfire' ? false : undefined,
      fogColor: spec.type === 'boss' ? 'white' : undefined,
      secret: spec.secret,
      lockedByBossId: spec.lockedByBossId ?? AREA_GATE_LOCKS[spec.id],
      enemyIds:
        spec.enemyIds ?? (spec.type === 'minion' ? rng.pick(minionPool) : undefined),
      eventId: spec.type === 'event' ? pickEvent() : undefined,
    };
  }

  for (const [aId, bId] of HANDCRAFTED_EDGES) {
    const a = nodes[aId];
    const b = nodes[bId];
    if (!a || !b) continue;
    if (!a.connections.includes(bId)) a.connections.push(bId);
    if (!b.connections.includes(aId)) b.connections.push(aId);
  }

  // Populate dense free-roam overworld encounters, shrines, caches & elites strictly on walkable terrain!
  const placedNodes = Object.values(nodes);
  const bossNodes = placedNodes.filter((n) => n.type === 'boss');

  const isTooClose = (x: number, y: number, minDist = 108): boolean => {
    for (const bn of bossNodes) {
      if (Math.hypot(x - bn.x, y - bn.y) < BOSS_SANCTUARY_RADIUS) return true;
    }
    for (const lm of CONTINENT_3D_STRUCTURES) {
      if (Math.hypot(x - lm.x, y - lm.y) < LANDMARK_FOOTPRINT_CLEARANCE + 8) return true;
    }
    for (const n of placedNodes) {
      if (Math.hypot(x - n.x, y - n.y) < minDist) return true;
    }
    return false;
  };

  for (const reg of DENSE_REGIONS) {
    const minionPool = MINION_POOLS[reg.biomeId] ?? MINION_POOLS.exordium_outskirts;
    let spawned = 0;
    let attempts = 0;
    while (spawned < reg.extraCount && attempts < reg.extraCount * 45) {
      attempts += 1;
      const x = Math.round(reg.xMin + rng.next() * (reg.xMax - reg.xMin));
      const y = Math.round(reg.yMin + rng.next() * (reg.yMax - reg.yMin));
      if (x < 100 || x > WORLD_WIDTH - 100 || y < 100 || y > WORLD_HEIGHT - 100) continue;
      if (!isPlayerFootprintWalkable(x, y, 22)) continue;
      if (isTooClose(x, y, 108)) continue;

      // Roll POI type: ~62% minion pack, 16% shrine event, 12% treasure cache, 10% roaming elite
      const roll = rng.next();
      let type: MapNodeType = 'minion';
      let name = rng.pick(reg.minionNames);
      let enemyIds: string[] | undefined = rng.pick(minionPool);
      let eventId: string | undefined;

      if (roll >= 0.90) {
        type = 'elite';
        const eid = rng.pick(reg.elites);
        enemyIds = [eid];
        name = registry.enemies[eid]?.name ?? 'Roaming Elite';
      } else if (roll >= 0.78) {
        type = 'treasure';
        enemyIds = undefined;
        name = rng.pick(reg.treasureNames);
      } else if (roll >= 0.62) {
        type = 'event';
        enemyIds = undefined;
        eventId = pickEvent();
        name = rng.pick(reg.eventNames);
      }

      const id = `dense_a${reg.areaIndex}_${spawned}`;
      const denseNode: MapNode = {
        id,
        biomeId: reg.biomeId,
        areaIndex: reg.areaIndex,
        name,
        type,
        x,
        y,
        connections: [],
        cleared: false,
        active: true,
        visited: false,
        discovered: false,
        enemyIds,
        eventId,
      };
      nodes[id] = denseNode;
      placedNodes.push(denseNode);
      spawned += 1;
    }
  }

  return {
    biomes: registry.biomes,
    nodes,
    startNodeId: 'ex_bonfire_south',
    finalBossNodeId: 'gl_corrupt_heart',
  };
}

export function respawnMinionNodes(map: WorldMap): void {
  for (const node of Object.values(map.nodes)) {
    if (node.type === 'minion' || node.respawnsOnRest) {
      node.active = true;
    }
  }
}
