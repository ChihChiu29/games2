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

const CARD_ART_OVERRIDES: Record<string, string> = {
  ashen_strike: './art/card_strike.webp',
  heavy_cleave: './art/card_strike.webp',
  searing_greatsword: './art/card_pyre.webp',
  crimson_whirlwind: './art/card_strike.webp',
  reaper_slam: './art/card_doom.webp',
  iron_guard: './art/card_guard.webp',
  iron_fortress: './art/card_guard.webp',
  undying_vigor: './art/card_oath.webp',
  blood_oath: './art/card_pyre.webp',
  venom_shiv: './art/card_venom.webp',
  blight_flask: './art/card_venom.webp',
  serpent_fangs: './art/card_venom.webp',
  plague_burst: './art/card_venom.webp',
  toxic_harvest: './art/card_venom.webp',
  dagger_flurry: './art/card_strike.webp',
  thrown_dagger: './art/card_strike.webp',
  shadow_step: './art/card_guard.webp',
  night_veil: './art/card_curse.webp',
  death_knell: './art/card_doom.webp',
  soul_rend: './art/card_doom.webp',
  ash_pyre: './art/card_pyre.webp',
  grave_echo: './art/card_doom.webp',
  wither_hex: './art/card_curse.webp',
  wrath_vow: './art/card_oath.webp',
  tranquil_prayer: './art/card_oath.webp',
  penance_rite: './art/card_oath.webp',
  kindled_spark: './art/card_pyre.webp',
  estus_sip: './art/card_soul.webp',
  soul_tithe: './art/card_soul.webp',
  hollowing_curse: './art/card_curse.webp',
};

export function getCardArt(defId: string, archetype: Archetype, type: CardType): string {
  if (CARD_ART_OVERRIDES[defId]) return CARD_ART_OVERRIDES[defId];
  if (type === 'curse' || type === 'status') return './art/card_curse.webp';
  if (archetype === 'shadow') return './art/card_venom.webp';
  if (archetype === 'blight') return './art/card_doom.webp';
  if (archetype === 'oath') return './art/card_oath.webp';
  if (archetype === 'colorless') return './art/card_soul.webp';
  return type === 'skill' ? './art/card_guard.webp' : './art/card_strike.webp';
}
