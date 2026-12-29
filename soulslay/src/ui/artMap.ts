import type { Archetype, CardType } from '../engine/types';

export const BONFIRE_BG = './art/bg_bonfire.webp';

export interface BiomeStageSpec {
  bg: string;
  /** Exact Y% (from top of the battle stage backdrop) where character feet stand on the painted floor. */
  groundYPercent: number;
  /** Hero X% from the left edge of the battle stage (inward, never glued to left wall). */
  heroXPercent: number;
  /** Enemy group right-edge X% from the right edge of the battle stage. */
  enemyRightPercent: number;
}

/**
 * Explicit Per-Background Ground-Y Rule:
 * Every battle backdrop declares its exact measured floor Y% so Hero, Osty, and Enemy standees
 * ALWAYS plant their feet on the painted stone ground regardless of screen form factor.
 * Each of the 6 world regions provides multiple distinct battle arena variants assigned
 * deterministically per map location (`nodeId`).
 */
export const BIOME_STAGE_VARIANTS: Record<string, BiomeStageSpec[]> = {
  exordium_outskirts: [
    {
      bg: './art/bg_outskirts.webp',
      groundYPercent: 83,
      heroXPercent: 31,
      enemyRightPercent: 22,
    },
    {
      bg: './art/bg_outskirts_bridge.webp',
      groundYPercent: 86,
      heroXPercent: 31,
      enemyRightPercent: 22,
    },
  ],
  overgrown_undercroft: [
    {
      bg: './art/bg_undercroft.webp',
      groundYPercent: 81,
      heroXPercent: 31,
      enemyRightPercent: 22,
    },
    {
      bg: './art/bg_undercroft_cavern.webp',
      groundYPercent: 86,
      heroXPercent: 31,
      enemyRightPercent: 22,
    },
  ],
  sunken_city: [
    {
      bg: './art/bg_crypt.webp',
      groundYPercent: 82,
      heroXPercent: 31,
      enemyRightPercent: 22,
    },
    {
      bg: './art/bg_sunken_cloister.webp',
      groundYPercent: 87,
      heroXPercent: 31,
      enemyRightPercent: 22,
    },
  ],
  hive_and_gloam: [
    {
      bg: './art/bg_hive_gloam.webp',
      groundYPercent: 81,
      heroXPercent: 31,
      enemyRightPercent: 22,
    },
    {
      bg: './art/bg_hive_ossuary.webp',
      groundYPercent: 86,
      heroXPercent: 31,
      enemyRightPercent: 22,
    },
  ],
  beyond_citadel: [
    {
      bg: './art/bg_beyond_citadel.webp',
      groundYPercent: 84,
      heroXPercent: 31,
      enemyRightPercent: 22,
    },
    {
      bg: './art/bg_beyond_observatory.webp',
      groundYPercent: 87,
      heroXPercent: 31,
      enemyRightPercent: 22,
    },
  ],
  glory_abyssal_heart: [
    {
      bg: './art/bg_glory_heart.webp',
      groundYPercent: 83,
      heroXPercent: 31,
      enemyRightPercent: 22,
    },
    {
      bg: './art/bg_glory_kiln.webp',
      groundYPercent: 87,
      heroXPercent: 31,
      enemyRightPercent: 22,
    },
  ],
};

export const BIOME_STAGE_SPECS: Record<string, BiomeStageSpec> = Object.fromEntries(
  Object.entries(BIOME_STAGE_VARIANTS).map(([k, list]) => [k, list[0]]),
);

function hashLocationId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getBiomeStageSpec(biomeId: string | undefined, locationId?: string): BiomeStageSpec {
  const variants =
    (biomeId && BIOME_STAGE_VARIANTS[biomeId]) || BIOME_STAGE_VARIANTS.exordium_outskirts;
  if (!locationId || variants.length <= 1) {
    return variants[0];
  }
  return variants[hashLocationId(locationId) % variants.length];
}

export function getBiomeBg(biomeId: string | undefined, locationId?: string): string {
  return getBiomeStageSpec(biomeId, locationId).bg;
}

export interface HeroPortraitFocus {
  x: string;
  y: string;
  w: string;
}

export const HERO_PORTRAIT_FOCUS: Record<string, HeroPortraitFocus> = {
  ironclad: { x: '51%', y: '24%', w: '265%' },
  silent: { x: '55%', y: '16.5%', w: '295%' },
  defect: { x: '49%', y: '16.5%', w: '280%' },
  watcher: { x: '48.5%', y: '21%', w: '245%' },
  necrobinder: { x: '52.5%', y: '23%', w: '335%' },
  regent: { x: '51%', y: '22.5%', w: '255%' },
};

export function getHeroPortraitFocus(classId: string): HeroPortraitFocus {
  return HERO_PORTRAIT_FOCUS[classId] ?? HERO_PORTRAIT_FOCUS.ironclad;
}

export function getHeroArt(classId: string): string {
  switch (classId) {
    case 'silent':
      return './art/hero_hollow_thief.webp';
    case 'defect':
      return './art/hero_defect.webp';
    case 'watcher':
      return './art/hero_watcher.webp';
    case 'necrobinder':
      return './art/hero_necrobinder.webp';
    case 'regent':
      return './art/hero_regent.webp';
    default:
      return './art/hero_ashen_knight.webp';
  }
}

export function getEnemyArt(enemyDefId: string): string {
  const known: Record<string, string> = {
    // ALL 29 Bespoke StS 1 + StS 2 Minion & Elite Standees (ZERO shared enemy art!)
    cultist: './art/enemy_cultist.webp',
    jaw_worm: './art/enemy_jaw_worm.webp',
    red_louse: './art/enemy_red_louse.webp',
    acid_slime: './art/enemy_acid_slime.webp',
    gremlin_nob: './art/enemy_gremlin_nob.webp',
    lagavulin: './art/enemy_lagavulin.webp',
    book_of_stabbing: './art/enemy_book_of_stabbing.webp',
    giant_head: './art/enemy_giant_head.webp',
    byrd: './art/enemy_byrd.webp',
    blue_slaver: './art/enemy_blue_slaver.webp',
    snecko: './art/enemy_snecko.webp',
    snake_plant: './art/enemy_snake_plant.webp',
    taskmaster: './art/enemy_taskmaster.webp',
    nemesis: './art/enemy_nemesis.webp',
    orb_walker: './art/enemy_orb_walker.webp',
    spire_shield_spear: './art/enemy_spire_shield_spear.webp',
    sentry_construct: './art/enemy_sentry_construct.webp',
    axebot: './art/enemy_axebot.webp',
    spire_growth: './art/enemy_spire_growth.webp',
    soul_nexus: './art/enemy_soul_nexus.webp',
    devoted_sculptor: './art/enemy_devoted_sculptor.webp',
    shrinker_beetle: './art/enemy_shrinker_beetle.webp',
    terror_eel: './art/enemy_terror_eel.webp',
    living_fog: './art/enemy_living_fog.webp',
    phantasmal_gardener: './art/enemy_phantasmal_gardener.webp',
    spiny_toad: './art/enemy_spiny_toad.webp',
    frog_knight: './art/enemy_frog_knight.webp',
    skulking_colony: './art/enemy_skulking_colony.webp',
    decimillipede: './art/enemy_decimillipede.webp',
    // ALL 19 Bespoke StS 1 + StS 2 Boss Standees!
    boss_guardian: './art/boss_guardian.webp',
    boss_hexaghost: './art/boss_hexaghost.webp',
    boss_slime_boss: './art/boss_slime_boss.webp',
    boss_vantom: './art/boss_vantom.webp',
    boss_ceremonial_beast: './art/boss_ceremonial_beast.webp',
    boss_the_kin: './art/boss_the_kin.webp',
    boss_bronze_automaton: './art/boss_bronze_automaton.webp',
    boss_the_champ: './art/boss_the_champ.webp',
    boss_the_collector: './art/boss_the_collector.webp',
    boss_insatiable: './art/boss_insatiable.webp',
    boss_knowledge_demon: './art/boss_knowledge_demon.webp',
    boss_kaiser_crab: './art/boss_kaiser_crab.webp',
    boss_awakened_one: './art/boss_awakened_one.webp',
    boss_time_eater: './art/boss_time_eater.webp',
    boss_donu_and_deca: './art/boss_donu_and_deca.webp',
    boss_queen: './art/boss_queen.webp',
    boss_test_subject: './art/boss_test_subject.webp',
    boss_doormaker: './art/boss_doormaker.webp',
    boss_corrupt_heart: './art/boss_corrupt_heart.webp',
  };
  if (known[enemyDefId]) return known[enemyDefId];
  if (enemyDefId.startsWith('boss_')) return './art/enemy_ashen_warden_boss.webp';
  if (
    enemyDefId.includes('nob') ||
    enemyDefId.includes('lagavulin') ||
    enemyDefId.includes('head') ||
    enemyDefId.includes('shield') ||
    enemyDefId.includes('taskmaster') ||
    enemyDefId.includes('book')
  ) {
    return './art/enemy_black_iron_sentinel.webp';
  }
  if (
    enemyDefId.includes('slime') ||
    enemyDefId.includes('fog') ||
    enemyDefId.includes('toad') ||
    enemyDefId.includes('snecko') ||
    enemyDefId.includes('gardener')
  ) {
    return './art/enemy_plague_acolyte.webp';
  }
  if (
    enemyDefId.includes('nemesis') ||
    enemyDefId.includes('nexus') ||
    enemyDefId.includes('cultist') ||
    enemyDefId.includes('sculptor')
  ) {
    return './art/enemy_bone_warden.webp';
  }
  if (enemyDefId.includes('worm') || enemyDefId.includes('louse') || enemyDefId.includes('beetle') || enemyDefId.includes('eel') || enemyDefId.includes('byrd')) {
    return './art/enemy_ashen_hound.webp';
  }
  if (enemyDefId.includes('sentry') || enemyDefId.includes('orb') || enemyDefId.includes('axebot')) {
    return './art/enemy_hollow_archer.webp';
  }
  return './art/enemy_hollow_soldier.webp';
}

/**
 * Universal Character & Enemy Size Rescaling Spec.
 * `height` is the desktop CSS height in px (already normalized for each WebP's opaque vertical fill ratio),
 * `maxWidth` prevents wide creatures/bosses from being squished shorter than heroes,
 * `shadowWidth` matches the standee's grounded footprint, and `opaqueHeight` records the exact target visual height.
 */
export interface SpriteScaleSpec {
  height: number;
  maxWidth: number;
  shadowWidth: number;
  opaqueHeight: number;
}

export const HERO_SPRITE_SCALES: Record<string, SpriteScaleSpec> = {
  // All 6 realistic ~6.5–7-head heroes share a unified ~156px human body height.
  // Necrobinder's scythe arc and Regent's raised greatsword tip rise ~14–16px above their heads.
  ironclad: { height: 156, maxWidth: 180, shadowWidth: 120, opaqueHeight: 156 },
  silent: { height: 156, maxWidth: 180, shadowWidth: 116, opaqueHeight: 156 },
  defect: { height: 156, maxWidth: 180, shadowWidth: 116, opaqueHeight: 156 },
  watcher: { height: 156, maxWidth: 180, shadowWidth: 118, opaqueHeight: 156 },
  necrobinder: { height: 170, maxWidth: 182, shadowWidth: 118, opaqueHeight: 170 },
  regent: { height: 172, maxWidth: 184, shadowWidth: 122, opaqueHeight: 172 },
};

export const ENEMY_SPRITE_SCALES: Record<string, SpriteScaleSpec> = {
  // Tier 1: Formidable Critters & Beasts (124–144px opaque height — menacing, never tiny)
  red_louse: { height: 185, maxWidth: 196, shadowWidth: 122, opaqueHeight: 124 },
  shrinker_beetle: { height: 183, maxWidth: 196, shadowWidth: 124, opaqueHeight: 128 },
  spiny_toad: { height: 163, maxWidth: 190, shadowWidth: 122, opaqueHeight: 132 },
  byrd: { height: 154, maxWidth: 186, shadowWidth: 110, opaqueHeight: 132 },
  acid_slime: { height: 155, maxWidth: 186, shadowWidth: 118, opaqueHeight: 136 },
  jaw_worm: { height: 185, maxWidth: 210, shadowWidth: 134, opaqueHeight: 144 },

  // Tier 2: Humanoid Peers & Medium Minions (150–168px opaque height — human peers match Hero height)
  frog_knight: { height: 161, maxWidth: 185, shadowWidth: 120, opaqueHeight: 150 },
  devoted_sculptor: { height: 166, maxWidth: 185, shadowWidth: 118, opaqueHeight: 154 },
  blue_slaver: { height: 166, maxWidth: 185, shadowWidth: 118, opaqueHeight: 156 },
  axebot: { height: 174, maxWidth: 196, shadowWidth: 126, opaqueHeight: 158 },
  living_fog: { height: 168, maxWidth: 190, shadowWidth: 122, opaqueHeight: 158 },
  cultist: { height: 174, maxWidth: 190, shadowWidth: 118, opaqueHeight: 162 },
  snecko: { height: 176, maxWidth: 198, shadowWidth: 128, opaqueHeight: 162 },
  snake_plant: { height: 178, maxWidth: 202, shadowWidth: 130, opaqueHeight: 164 },
  orb_walker: { height: 180, maxWidth: 204, shadowWidth: 132, opaqueHeight: 164 },
  spire_growth: { height: 176, maxWidth: 196, shadowWidth: 124, opaqueHeight: 164 },
  decimillipede: { height: 184, maxWidth: 210, shadowWidth: 138, opaqueHeight: 168 },

  // Tier 3: Imposing Elites & Brutes (172–196px opaque height — clearly towering over 156px Heroes)
  sentry_construct: { height: 187, maxWidth: 198, shadowWidth: 122, opaqueHeight: 172 },
  book_of_stabbing: { height: 198, maxWidth: 215, shadowWidth: 134, opaqueHeight: 174 },
  taskmaster: { height: 187, maxWidth: 205, shadowWidth: 136, opaqueHeight: 174 },
  phantasmal_gardener: { height: 189, maxWidth: 206, shadowWidth: 136, opaqueHeight: 176 },
  skulking_colony: { height: 191, maxWidth: 208, shadowWidth: 138, opaqueHeight: 178 },
  soul_nexus: { height: 198, maxWidth: 214, shadowWidth: 140, opaqueHeight: 180 },
  terror_eel: { height: 196, maxWidth: 218, shadowWidth: 144, opaqueHeight: 182 },
  lagavulin: { height: 209, maxWidth: 230, shadowWidth: 152, opaqueHeight: 182 },
  spire_shield_spear: { height: 198, maxWidth: 220, shadowWidth: 148, opaqueHeight: 184 },
  nemesis: { height: 202, maxWidth: 218, shadowWidth: 142, opaqueHeight: 188 },
  gremlin_nob: { height: 206, maxWidth: 222, shadowWidth: 150, opaqueHeight: 192 },
  giant_head: { height: 210, maxWidth: 224, shadowWidth: 152, opaqueHeight: 196 },

  // Tier 4: Towering Bosses (184–234px opaque height — commanding Dark Souls / StS boss presence)
  boss_the_kin: { height: 184, maxWidth: 235, shadowWidth: 162, opaqueHeight: 184 },
  boss_donu_and_deca: { height: 188, maxWidth: 284, shadowWidth: 192, opaqueHeight: 188 },
  boss_queen: { height: 188, maxWidth: 220, shadowWidth: 148, opaqueHeight: 188 },
  boss_kaiser_crab: { height: 196, maxWidth: 284, shadowWidth: 194, opaqueHeight: 196 },
  boss_the_collector: { height: 198, maxWidth: 220, shadowWidth: 152, opaqueHeight: 198 },
  boss_the_champ: { height: 202, maxWidth: 240, shadowWidth: 166, opaqueHeight: 202 },
  boss_vantom: { height: 206, maxWidth: 235, shadowWidth: 162, opaqueHeight: 206 },
  boss_time_eater: { height: 208, maxWidth: 244, shadowWidth: 168, opaqueHeight: 208 },
  boss_test_subject: { height: 210, maxWidth: 244, shadowWidth: 168, opaqueHeight: 210 },
  boss_knowledge_demon: { height: 212, maxWidth: 240, shadowWidth: 168, opaqueHeight: 212 },
  boss_ceremonial_beast: { height: 214, maxWidth: 244, shadowWidth: 170, opaqueHeight: 214 },
  boss_guardian: { height: 216, maxWidth: 244, shadowWidth: 170, opaqueHeight: 216 },
  boss_bronze_automaton: { height: 218, maxWidth: 246, shadowWidth: 172, opaqueHeight: 218 },
  boss_insatiable: { height: 218, maxWidth: 248, shadowWidth: 174, opaqueHeight: 218 },
  boss_hexaghost: { height: 220, maxWidth: 252, shadowWidth: 176, opaqueHeight: 220 },
  boss_slime_boss: { height: 220, maxWidth: 264, shadowWidth: 186, opaqueHeight: 220 },
  boss_doormaker: { height: 222, maxWidth: 248, shadowWidth: 174, opaqueHeight: 222 },
  boss_awakened_one: { height: 226, maxWidth: 258, shadowWidth: 180, opaqueHeight: 226 },
  boss_corrupt_heart: { height: 234, maxWidth: 270, shadowWidth: 190, opaqueHeight: 234 },
};

export function getHeroSpriteScale(classId: string): SpriteScaleSpec {
  return HERO_SPRITE_SCALES[classId] ?? HERO_SPRITE_SCALES.ironclad;
}

export function getEnemySpriteScale(enemyDefId: string, tier?: 'minion' | 'elite' | 'boss'): SpriteScaleSpec {
  if (ENEMY_SPRITE_SCALES[enemyDefId]) return ENEMY_SPRITE_SCALES[enemyDefId];
  if (tier === 'boss' || enemyDefId.startsWith('boss_')) {
    return { height: 212, maxWidth: 248, shadowWidth: 170, opaqueHeight: 212 };
  }
  if (tier === 'elite') {
    return { height: 182, maxWidth: 204, shadowWidth: 136, opaqueHeight: 170 };
  }
  return { height: 148, maxWidth: 174, shadowWidth: 114, opaqueHeight: 138 };
}

/** Explicit exact-match card artworks (starter cards + bespoke cards). */
export const CARD_ART_MAP: Record<string, string> = {
  // Starter Defends — 6 bespoke class-specific shields/wards!
  ic_defend: './art/card_ic_defend.webp',
  si_defend: './art/card_si_defend.webp',
  df_defend: './art/card_df_defend.webp',
  wa_defend: './art/card_wa_defend.webp',
  nb_defend: './art/card_nb_defend.webp',
  rg_defend: './art/card_rg_defend.webp',
  // All 89 Bespoke Ironclad Card Artworks (remaining 88 ic_* alongside ic_defend above — zero duplicates/fallbacks)
  ic_strike: './art/card_ic_strike.webp',
  ic_bash: './art/card_ic_bash.webp',
  ic_anger: './art/card_ic_anger.webp',
  ic_armaments: './art/card_ic_armaments.webp',
  ic_body_slam: './art/card_ic_body_slam.webp',
  ic_clash: './art/card_ic_clash.webp',
  ic_cleave: './art/card_ic_cleave.webp',
  ic_clothesline: './art/card_ic_clothesline.webp',
  ic_flex: './art/card_ic_flex.webp',
  ic_havoc: './art/card_ic_havoc.webp',
  ic_headbutt: './art/card_ic_headbutt.webp',
  ic_heavy_blade: './art/card_ic_heavy_blade.webp',
  ic_iron_wave: './art/card_ic_iron_wave.webp',
  ic_perfected_strike: './art/card_ic_perfected_strike.webp',
  ic_pommel_strike: './art/card_ic_pommel_strike.webp',
  ic_shrug_it_off: './art/card_ic_shrug_it_off.webp',
  ic_sword_boomerang: './art/card_ic_sword_boomerang.webp',
  ic_thunderclap: './art/card_ic_thunderclap.webp',
  ic_true_grit: './art/card_ic_true_grit.webp',
  ic_twin_strike: './art/card_ic_twin_strike.webp',
  ic_warcry: './art/card_ic_warcry.webp',
  ic_wild_strike: './art/card_ic_wild_strike.webp',
  ic_battle_trance: './art/card_ic_battle_trance.webp',
  ic_blood_for_blood: './art/card_ic_blood_for_blood.webp',
  ic_bloodletting: './art/card_ic_bloodletting.webp',
  ic_burning_pact: './art/card_ic_burning_pact.webp',
  ic_carnage: './art/card_ic_carnage.webp',
  ic_combust: './art/card_ic_combust.webp',
  ic_dark_embrace: './art/card_ic_dark_embrace.webp',
  ic_disarm: './art/card_ic_disarm.webp',
  ic_dropkick: './art/card_ic_dropkick.webp',
  ic_dual_wield: './art/card_ic_dual_wield.webp',
  ic_entrench: './art/card_ic_entrench.webp',
  ic_evolve: './art/card_ic_evolve.webp',
  ic_feel_no_pain: './art/card_ic_feel_no_pain.webp',
  ic_fire_breathing: './art/card_ic_fire_breathing.webp',
  ic_flame_barrier: './art/card_ic_flame_barrier.webp',
  ic_ghostly_armor: './art/card_ic_ghostly_armor.webp',
  ic_hemokinesis: './art/card_ic_hemokinesis.webp',
  ic_infernal_blade: './art/card_ic_infernal_blade.webp',
  ic_inflame: './art/card_ic_inflame.webp',
  ic_intimidate: './art/card_ic_intimidate.webp',
  ic_metallicize: './art/card_ic_metallicize.webp',
  ic_power_through: './art/card_ic_power_through.webp',
  ic_pummel: './art/card_ic_pummel.webp',
  ic_rage: './art/card_ic_rage.webp',
  ic_rampage: './art/card_ic_rampage.webp',
  ic_reckless_charge: './art/card_ic_reckless_charge.webp',
  ic_rupture: './art/card_ic_rupture.webp',
  ic_searing_blow: './art/card_ic_searing_blow.webp',
  ic_second_wind: './art/card_ic_second_wind.webp',
  ic_seeing_red: './art/card_ic_seeing_red.webp',
  ic_sentinel: './art/card_ic_sentinel.webp',
  ic_sever_soul: './art/card_ic_sever_soul.webp',
  ic_shockwave: './art/card_ic_shockwave.webp',
  ic_spot_weakness: './art/card_ic_spot_weakness.webp',
  ic_uppercut: './art/card_ic_uppercut.webp',
  ic_whirlwind: './art/card_ic_whirlwind.webp',
  ic_double_tap: './art/card_ic_double_tap.webp',
  ic_barricade: './art/card_ic_barricade.webp',
  ic_berserk: './art/card_ic_berserk.webp',
  ic_bludgeon: './art/card_ic_bludgeon.webp',
  ic_brutality: './art/card_ic_brutality.webp',
  ic_corruption: './art/card_ic_corruption.webp',
  ic_demon_form: './art/card_ic_demon_form.webp',
  ic_exhume: './art/card_ic_exhume.webp',
  ic_feed: './art/card_ic_feed.webp',
  ic_fiend_fire: './art/card_ic_fiend_fire.webp',
  ic_immolate: './art/card_ic_immolate.webp',
  ic_impervious: './art/card_ic_impervious.webp',
  ic_juggernaut: './art/card_ic_juggernaut.webp',
  ic_limit_break: './art/card_ic_limit_break.webp',
  ic_offering: './art/card_ic_offering.webp',
  ic_reaper: './art/card_ic_reaper.webp',
  ic_breakthrough: './art/card_ic_breakthrough.webp',
  ic_molten_fist: './art/card_ic_molten_fist.webp',
  ic_crimson_mantle: './art/card_ic_crimson_mantle.webp',
  ic_tear_asunder: './art/card_ic_tear_asunder.webp',
  ic_stone_armor: './art/card_ic_stone_armor.webp',
  ic_tremble: './art/card_ic_tremble.webp',
  ic_bully: './art/card_ic_bully.webp',
  ic_dominate: './art/card_ic_dominate.webp',
  ic_colossus: './art/card_ic_colossus.webp',
  ic_brand: './art/card_ic_brand.webp',
  ic_inferno: './art/card_ic_inferno.webp',
  ic_vicious: './art/card_ic_vicious.webp',
  ic_unmovable: './art/card_ic_unmovable.webp',
  ic_midnight: './art/card_ic_midnight.webp',
  // All 83 Bespoke Silent Card Artworks (remaining 82 si_* alongside si_defend above — zero duplicates/fallbacks)
  si_strike: './art/card_si_strike.webp',
  si_survivor: './art/card_si_survivor.webp',
  si_neutralize: './art/card_si_neutralize.webp',
  si_acrobatics: './art/card_si_acrobatics.webp',
  si_backflip: './art/card_si_backflip.webp',
  si_bane: './art/card_si_bane.webp',
  si_blade_dance: './art/card_si_blade_dance.webp',
  si_cloak_and_dagger: './art/card_si_cloak_and_dagger.webp',
  si_dagger_spray: './art/card_si_dagger_spray.webp',
  si_dagger_throw: './art/card_si_dagger_throw.webp',
  si_deadly_poison: './art/card_si_deadly_poison.webp',
  si_deflect: './art/card_si_deflect.webp',
  si_dodge_and_roll: './art/card_si_dodge_and_roll.webp',
  si_flying_knee: './art/card_si_flying_knee.webp',
  si_outmaneuver: './art/card_si_outmaneuver.webp',
  si_piercing_wail: './art/card_si_piercing_wail.webp',
  si_poisoned_stab: './art/card_si_poisoned_stab.webp',
  si_prepared: './art/card_si_prepared.webp',
  si_quick_slash: './art/card_si_quick_slash.webp',
  si_slice: './art/card_si_slice.webp',
  si_sneaky_strike: './art/card_si_sneaky_strike.webp',
  si_sucker_punch: './art/card_si_sucker_punch.webp',
  si_leading_strike: './art/card_si_leading_strike.webp',
  si_untouchable: './art/card_si_untouchable.webp',
  si_flick_flack: './art/card_si_flick_flack.webp',
  si_accuracy: './art/card_si_accuracy.webp',
  si_all_out_attack: './art/card_si_all_out_attack.webp',
  si_backstab: './art/card_si_backstab.webp',
  si_blur: './art/card_si_blur.webp',
  si_bouncing_flask: './art/card_si_bouncing_flask.webp',
  si_calculated_gamble: './art/card_si_calculated_gamble.webp',
  si_caltrops: './art/card_si_caltrops.webp',
  si_catalyst: './art/card_si_catalyst.webp',
  si_choke: './art/card_si_choke.webp',
  si_concentrate: './art/card_si_concentrate.webp',
  si_crippling_cloud: './art/card_si_crippling_cloud.webp',
  si_dash: './art/card_si_dash.webp',
  si_distraction: './art/card_si_distraction.webp',
  si_endless_agony: './art/card_si_endless_agony.webp',
  si_escape_plan: './art/card_si_escape_plan.webp',
  si_eviscerate: './art/card_si_eviscerate.webp',
  si_expertise: './art/card_si_expertise.webp',
  si_finisher: './art/card_si_finisher.webp',
  si_flechettes: './art/card_si_flechettes.webp',
  si_footwork: './art/card_si_footwork.webp',
  si_haze: './art/card_si_haze.webp',
  si_heel_hook: './art/card_si_heel_hook.webp',
  si_infinite_blades: './art/card_si_infinite_blades.webp',
  si_leg_sweep: './art/card_si_leg_sweep.webp',
  si_masterful_stab: './art/card_si_masterful_stab.webp',
  si_noxious_fumes: './art/card_si_noxious_fumes.webp',
  si_pinpoint: './art/card_si_pinpoint.webp',
  si_predator: './art/card_si_predator.webp',
  si_reflex: './art/card_si_reflex.webp',
  si_riddle_with_holes: './art/card_si_riddle_with_holes.webp',
  si_setup: './art/card_si_setup.webp',
  si_skewer: './art/card_si_skewer.webp',
  si_tactician: './art/card_si_tactician.webp',
  si_terror: './art/card_si_terror.webp',
  si_well_laid_plans: './art/card_si_well_laid_plans.webp',
  si_a_thousand_cuts: './art/card_si_a_thousand_cuts.webp',
  si_adrenaline: './art/card_si_adrenaline.webp',
  si_after_image: './art/card_si_after_image.webp',
  si_bullet_time: './art/card_si_bullet_time.webp',
  si_corpse_explosion: './art/card_si_corpse_explosion.webp',
  si_burst: './art/card_si_burst.webp',
  si_die_die_die: './art/card_si_die_die_die.webp',
  si_doppelganger: './art/card_si_doppelganger.webp',
  si_envenom: './art/card_si_envenom.webp',
  si_glass_knife: './art/card_si_glass_knife.webp',
  si_grand_finale: './art/card_si_grand_finale.webp',
  si_malaise: './art/card_si_malaise.webp',
  si_nightmare: './art/card_si_nightmare.webp',
  si_phantasmal_killer: './art/card_si_phantasmal_killer.webp',
  si_storm_of_steel: './art/card_si_storm_of_steel.webp',
  si_tools_of_the_trade: './art/card_si_tools_of_the_trade.webp',
  si_unload: './art/card_si_unload.webp',
  si_wraith_form: './art/card_si_wraith_form.webp',
  si_fan_of_knives: './art/card_si_fan_of_knives.webp',
  si_snakebite: './art/card_si_snakebite.webp',
  si_shadowmeld: './art/card_si_shadowmeld.webp',
  si_accelerant: './art/card_si_accelerant.webp',
  // Starter Strikes & Core Signature Cards
  df_strike: './art/card_defect_claw.webp',
  df_zap: './art/card_defect_lightning.webp',
  df_dualcast: './art/card_kindled_spark.webp',
  wa_strike: './art/card_oath.webp',
  wa_eruption: './art/card_watcher_wrath.webp',
  wa_vigilance: './art/card_tranquil_prayer.webp',
  nb_strike: './art/card_soul_rend.webp',
  nb_bodyguard: './art/card_necro_osty.webp',
  nb_unleash: './art/card_doom.webp',
  rg_strike: './art/card_regent_blade.webp',
  rg_falling_star: './art/card_regent_stars.webp',
  rg_venerate: './art/card_regent_stars.webp',
  // Prototype & Direct-Mapped Cards
  ashen_strike: './art/card_strike.webp',
  iron_guard: './art/card_guard.webp',
  heavy_cleave: './art/card_heavy_cleave.webp',
  venom_shiv: './art/card_venom_shiv.webp',
  shadow_step: './art/card_shadow_step.webp',
  searing_greatsword: './art/card_pyre.webp',
  crimson_whirlwind: './art/card_crimson_whirlwind.webp',
  iron_fortress: './art/card_iron_fortress.webp',
  blood_oath: './art/card_blood_oath.webp',
  undying_vigor: './art/card_undying_vigor.webp',
  reaper_slam: './art/card_reaper_slam.webp',
  blight_flask: './art/card_venom.webp',
  dagger_flurry: './art/card_dagger_flurry.webp',
  serpent_fangs: './art/card_serpent_fangs.webp',
  plague_burst: './art/card_plague_burst.webp',
  toxic_harvest: './art/card_toxic_harvest.webp',
  night_veil: './art/card_night_veil.webp',
  death_knell: './art/card_doom.webp',
  soul_rend: './art/card_soul_rend.webp',
  ash_pyre: './art/card_ash_pyre.webp',
  grave_echo: './art/card_grave_echo.webp',
  wither_hex: './art/card_wither_hex.webp',
  wrath_vow: './art/card_oath.webp',
  tranquil_prayer: './art/card_tranquil_prayer.webp',
  penance_rite: './art/card_penance_rite.webp',
  kindled_spark: './art/card_kindled_spark.webp',
  estus_sip: './art/card_estus_sip.webp',
  soul_tithe: './art/card_soul.webp',
  thrown_dagger: './art/card_thrown_dagger.webp',
  hollowing_curse: './art/card_curse.webp',
};

/**
 * Strictly type-separated pools so a Defend/Block Skill can NEVER receive a weapon/dagger image,
 * and an Attack card can NEVER receive a shield/prayer image.
 */
const DEFENSE_ART_BY_ARCH: Record<Archetype, string[]> = {
  vanguard: ['./art/card_ic_defend.webp', './art/card_guard.webp', './art/card_iron_fortress.webp', './art/card_undying_vigor.webp'],
  shadow: ['./art/card_si_defend.webp', './art/card_night_veil.webp', './art/card_shadow_step.webp'],
  arcane: ['./art/card_df_defend.webp', './art/card_defect_frost.webp', './art/card_iron_fortress.webp'],
  oath: ['./art/card_wa_defend.webp', './art/card_tranquil_prayer.webp', './art/card_penance_rite.webp'],
  blight: ['./art/card_nb_defend.webp', './art/card_necro_osty.webp', './art/card_grave_echo.webp'],
  sovereign: ['./art/card_rg_defend.webp', './art/card_iron_fortress.webp', './art/card_regent_stars.webp'],
  colorless: ['./art/card_guard.webp', './art/card_estus_sip.webp', './art/card_iron_fortress.webp'],
  curse: ['./art/card_curse.webp'],
};

const ATTACK_ART_BY_ARCH: Record<Archetype, string[]> = {
  vanguard: ['./art/card_strike.webp', './art/card_heavy_cleave.webp', './art/card_crimson_whirlwind.webp', './art/card_reaper_slam.webp', './art/card_pyre.webp'],
  shadow: ['./art/card_thrown_dagger.webp', './art/card_venom_shiv.webp', './art/card_dagger_flurry.webp', './art/card_serpent_fangs.webp'],
  arcane: ['./art/card_defect_claw.webp', './art/card_defect_lightning.webp', './art/card_kindled_spark.webp'],
  oath: ['./art/card_watcher_wrath.webp', './art/card_oath.webp', './art/card_watcher_divinity.webp'],
  blight: ['./art/card_soul_rend.webp', './art/card_doom.webp', './art/card_ash_pyre.webp', './art/card_necro_osty.webp'],
  sovereign: ['./art/card_regent_blade.webp', './art/card_regent_stars.webp', './art/card_oath.webp'],
  colorless: ['./art/card_thrown_dagger.webp', './art/card_strike.webp', './art/card_kindled_spark.webp'],
  curse: ['./art/card_curse.webp'],
};

const POWER_ART_BY_ARCH: Record<Archetype, string[]> = {
  vanguard: ['./art/card_blood_oath.webp', './art/card_iron_fortress.webp', './art/card_pyre.webp', './art/card_undying_vigor.webp'],
  shadow: ['./art/card_plague_burst.webp', './art/card_night_veil.webp', './art/card_toxic_harvest.webp'],
  arcane: ['./art/card_defect_lightning.webp', './art/card_defect_frost.webp', './art/card_kindled_spark.webp', './art/card_soul.webp'],
  oath: ['./art/card_watcher_divinity.webp', './art/card_tranquil_prayer.webp', './art/card_penance_rite.webp'],
  blight: ['./art/card_doom.webp', './art/card_wither_hex.webp', './art/card_necro_osty.webp', './art/card_ash_pyre.webp'],
  sovereign: ['./art/card_regent_stars.webp', './art/card_regent_blade.webp', './art/card_oath.webp'],
  colorless: ['./art/card_soul.webp', './art/card_kindled_spark.webp', './art/card_estus_sip.webp'],
  curse: ['./art/card_curse.webp'],
};

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Semantic Card Art Resolver:
 * 1. Exact curated mapping (`CARD_ART_MAP`)
 * 2. Strict semantic keyword match on `defId` (defend/block/shield, poison/venom, frost, lightning, shiv/dagger, etc.)
 * 3. Strictly type-separated archetype fallback (Skills NEVER get weapon/dagger art; Attacks NEVER get shield/prayer art).
 */
export function getCardArt(defId: string, archetype: Archetype, type: CardType): string {
  if (CARD_ART_MAP[defId]) return CARD_ART_MAP[defId];
  if (type === 'curse' || type === 'status') return './art/card_curse.webp';

  const id = defId.toLowerCase();

  // Semantic defensive keywords (ALWAYS defensive/shield/ward art!)
  if (
    id.includes('defend') ||
    id.includes('block') ||
    id.includes('guard') ||
    id.includes('shield') ||
    id.includes('armor') ||
    id.includes('barricade') ||
    id.includes('fortress') ||
    id.includes('shrug') ||
    id.includes('blur') ||
    id.includes('dodge') ||
    id.includes('leap') ||
    id.includes('reinforce') ||
    id.includes('wall') ||
    id.includes('ward') ||
    id.includes('protect') ||
    id.includes('sanctity') ||
    id.includes('halt') ||
    id.includes('parry')
  ) {
    const defPool = DEFENSE_ART_BY_ARCH[archetype] ?? DEFENSE_ART_BY_ARCH.vanguard;
    return defPool[hashString(defId) % defPool.length];
  }

  // Semantic elemental & mechanic keywords
  if (id.includes('frost') || id.includes('chill') || id.includes('glacier') || id.includes('blizzard') || id.includes('coolheaded') || id.includes('cold')) {
    return './art/card_defect_frost.webp';
  }
  if (id.includes('lightning') || id.includes('zap') || id.includes('thunder') || id.includes('tempest') || id.includes('electr') || id.includes('ball_lightning') || id.includes('static')) {
    return './art/card_defect_lightning.webp';
  }
  if (id.includes('claw') || id.includes('rip') || id.includes('scrape') || id.includes('ftl')) {
    return './art/card_defect_claw.webp';
  }
  if (id.includes('poison') || id.includes('venom') || id.includes('fumes') || id.includes('toxin') || id.includes('noxious') || id.includes('blight') || id.includes('bane') || id.includes('corpse_explosion') || id.includes('catalyst')) {
    return type === 'attack' ? './art/card_venom_shiv.webp' : './art/card_venom.webp';
  }
  if (id.includes('shiv') || id.includes('dagger') || id.includes('blade_dance') || id.includes('cloak_and_dagger') || id.includes('storm_of_steel') || id.includes('finisher') || id.includes('eviscerate') || id.includes('skewer')) {
    return id.includes('flurry') || id.includes('dance') || id.includes('storm') ? './art/card_dagger_flurry.webp' : './art/card_thrown_dagger.webp';
  }
  if (id.includes('wrath') || id.includes('eruption') || id.includes('tantrum') || id.includes('indignation') || id.includes('crescendo') || id.includes('ragnarok')) {
    return './art/card_watcher_wrath.webp';
  }
  if (id.includes('divinity') || id.includes('mantra') || id.includes('worship') || id.includes('prostrate') || id.includes('pray') || id.includes('devotion') || id.includes('deva') || id.includes('blasphemy')) {
    return './art/card_watcher_divinity.webp';
  }
  if (id.includes('calm') || id.includes('tranquil') || id.includes('vigilance') || id.includes('meditate') || id.includes('inner_peace') || id.includes('nirvana') || id.includes('like_water')) {
    return './art/card_tranquil_prayer.webp';
  }
  if (id.includes('star') || id.includes('cosmos') || id.includes('astral') || id.includes('celestial') || id.includes('meteor') || id.includes('nova') || id.includes('venerate')) {
    return './art/card_regent_stars.webp';
  }
  if (id.includes('sovereign') || id.includes('forge') || id.includes('crown') || id.includes('royal') || id.includes('regal')) {
    return './art/card_regent_blade.webp';
  }
  if (id.includes('osty') || id.includes('bone') || id.includes('skeleton') || id.includes('grave')) {
    return './art/card_necro_osty.webp';
  }
  if (id.includes('doom') || id.includes('reap') || id.includes('wither') || id.includes('scourge') || id.includes('blight')) {
    return './art/card_doom.webp';
  }
  if (type === 'attack' && (id.includes('whirlwind') || id.includes('cleave') || id.includes('sweep') || id.includes('immolate') || id.includes('reaper'))) {
    return id.includes('whirlwind') ? './art/card_crimson_whirlwind.webp' : './art/card_heavy_cleave.webp';
  }
  if (id.includes('fire') || id.includes('flame') || id.includes('burn') || id.includes('searing') || id.includes('combust') || id.includes('pyre') || id.includes('infernal')) {
    return './art/card_pyre.webp';
  }
  if (id.includes('blood') || id.includes('hemokinesis') || id.includes('offering') || id.includes('brutality') || id.includes('rupture')) {
    return './art/card_blood_oath.webp';
  }
  if (id.includes('heal') || id.includes('bandage') || id.includes('estus') || id.includes('feed') || id.includes('vigor')) {
    return './art/card_estus_sip.webp';
  }
  if (id.includes('shadow') || id.includes('cloak') || id.includes('acrobatics') || id.includes('backflip') || id.includes('escape') || id.includes('footwork') || id.includes('after_image') || id.includes('wraith')) {
    return './art/card_night_veil.webp';
  }

  // Strictly type-separated fallback (NEVER mixes Attack weapon art onto Skill cards or Shield art onto Attack cards!)
  if (type === 'attack') {
    const atkPool = ATTACK_ART_BY_ARCH[archetype] ?? ATTACK_ART_BY_ARCH.vanguard;
    return atkPool[hashString(defId) % atkPool.length];
  }
  if (type === 'power') {
    const pwrPool = POWER_ART_BY_ARCH[archetype] ?? POWER_ART_BY_ARCH.vanguard;
    return pwrPool[hashString(defId) % pwrPool.length];
  }
  const skillPool = DEFENSE_ART_BY_ARCH[archetype] ?? DEFENSE_ART_BY_ARCH.vanguard;
  return skillPool[hashString(defId) % skillPool.length];
}
