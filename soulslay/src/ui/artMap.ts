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
 * Every battle backdrop declares its exact measured floor Y% so Hero and Enemy standees
 * ALWAYS plant their feet on the painted stone ground regardless of screen form factor.
 */
export const BIOME_STAGE_SPECS: Record<string, BiomeStageSpec> = {
  exordium_outskirts: {
    bg: './art/bg_outskirts.webp',
    groundYPercent: 83,
    heroXPercent: 23,
    enemyRightPercent: 14,
  },
  overgrown_undercroft: {
    bg: './art/bg_undercroft.webp',
    groundYPercent: 81,
    heroXPercent: 23,
    enemyRightPercent: 14,
  },
  sunken_crypt: {
    bg: './art/bg_crypt.webp',
    groundYPercent: 82,
    heroXPercent: 23,
    enemyRightPercent: 14,
  },
  sunken_city: {
    bg: './art/bg_crypt.webp',
    groundYPercent: 82,
    heroXPercent: 23,
    enemyRightPercent: 14,
  },
  hive_and_gloam: {
    bg: './art/bg_hive_gloam.webp',
    groundYPercent: 81,
    heroXPercent: 23,
    enemyRightPercent: 14,
  },
  beyond_citadel: {
    bg: './art/bg_beyond_citadel.webp',
    groundYPercent: 84,
    heroXPercent: 23,
    enemyRightPercent: 14,
  },
  glory_abyssal_heart: {
    bg: './art/bg_glory_heart.webp',
    groundYPercent: 83,
    heroXPercent: 23,
    enemyRightPercent: 14,
  },
};

export function getBiomeStageSpec(biomeId: string | undefined): BiomeStageSpec {
  if (biomeId && BIOME_STAGE_SPECS[biomeId]) {
    return BIOME_STAGE_SPECS[biomeId];
  }
  return BIOME_STAGE_SPECS.exordium_outskirts;
}

export function getBiomeBg(biomeId: string | undefined): string {
  return getBiomeStageSpec(biomeId).bg;
}

export function getHeroArt(classId: string): string {
  switch (classId) {
    case 'hollow_thief':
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
    hollow_soldier: './art/enemy_hollow_soldier.webp',
    ashen_hound: './art/enemy_ashen_hound.webp',
    hollow_archer: './art/enemy_hollow_archer.webp',
    black_iron_sentinel: './art/enemy_black_iron_sentinel.webp',
    crypt_skeleton: './art/enemy_crypt_skeleton.webp',
    plague_acolyte: './art/enemy_plague_acolyte.webp',
    bone_warden: './art/enemy_bone_warden.webp',
    ashen_warden_boss: './art/enemy_ashen_warden_boss.webp',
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

/** Deterministic curated art pool for all prototype + StS 1 & 2 cards. */
export const CARD_ART_MAP: Record<string, string> = {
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

const ARCHETYPE_ART_POOLS: Record<Archetype, string[]> = {
  vanguard: [
    './art/card_strike.webp',
    './art/card_heavy_cleave.webp',
    './art/card_crimson_whirlwind.webp',
    './art/card_iron_fortress.webp',
    './art/card_blood_oath.webp',
    './art/card_reaper_slam.webp',
    './art/card_pyre.webp',
    './art/card_guard.webp',
  ],
  shadow: [
    './art/card_venom_shiv.webp',
    './art/card_venom.webp',
    './art/card_dagger_flurry.webp',
    './art/card_serpent_fangs.webp',
    './art/card_plague_burst.webp',
    './art/card_toxic_harvest.webp',
    './art/card_night_veil.webp',
    './art/card_shadow_step.webp',
  ],
  arcane: [
    './art/card_defect_lightning.webp',
    './art/card_defect_frost.webp',
    './art/card_defect_claw.webp',
    './art/card_kindled_spark.webp',
    './art/card_soul.webp',
    './art/card_iron_fortress.webp',
  ],
  oath: [
    './art/card_watcher_divinity.webp',
    './art/card_watcher_wrath.webp',
    './art/card_oath.webp',
    './art/card_tranquil_prayer.webp',
    './art/card_penance_rite.webp',
  ],
  blight: [
    './art/card_necro_osty.webp',
    './art/card_doom.webp',
    './art/card_soul_rend.webp',
    './art/card_ash_pyre.webp',
    './art/card_grave_echo.webp',
    './art/card_wither_hex.webp',
  ],
  sovereign: [
    './art/card_regent_blade.webp',
    './art/card_regent_stars.webp',
    './art/card_oath.webp',
    './art/card_pyre.webp',
    './art/card_kindled_spark.webp',
  ],
  colorless: [
    './art/card_soul.webp',
    './art/card_estus_sip.webp',
    './art/card_thrown_dagger.webp',
    './art/card_kindled_spark.webp',
  ],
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

export function getCardArt(defId: string, archetype: Archetype, type: CardType): string {
  if (CARD_ART_MAP[defId]) return CARD_ART_MAP[defId];
  if (type === 'curse' || type === 'status') return './art/card_curse.webp';
  const pool = ARCHETYPE_ART_POOLS[archetype] ?? ARCHETYPE_ART_POOLS.vanguard;
  return pool[hashString(defId) % pool.length];
}
