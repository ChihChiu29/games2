import type { Archetype, CardType } from '../engine/types';

export const BONFIRE_BG = './art/bg_bonfire.webp';

export function getBiomeBg(biomeId: string | undefined): string {
  if (biomeId === 'sunken_crypt') return './art/bg_crypt.webp';
  return './art/bg_outskirts.webp';
}

export function getHeroArt(classId: string): string {
  if (classId === 'hollow_thief') return './art/hero_hollow_thief.webp';
  return './art/hero_ashen_knight.webp';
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
  };
  return known[enemyDefId] ?? './art/enemy_hollow_soldier.webp';
}

/** Every card in the registry maps to its own unique Dark Paper Cardboard WebP artwork. */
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

export function getCardArt(defId: string, archetype: Archetype, type: CardType): string {
  if (CARD_ART_MAP[defId]) return CARD_ART_MAP[defId];
  if (type === 'curse' || type === 'status') return './art/card_curse.webp';
  if (archetype === 'shadow') return './art/card_venom.webp';
  if (archetype === 'blight') return './art/card_doom.webp';
  if (archetype === 'oath') return './art/card_oath.webp';
  if (archetype === 'colorless') return './art/card_soul.webp';
  return type === 'skill' ? './art/card_guard.webp' : './art/card_strike.webp';
}
