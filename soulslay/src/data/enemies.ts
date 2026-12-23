import type { BiomeDef, EnemyDef } from '../engine/types';

export const BIOMES: BiomeDef[] = [
  {
    id: 'ashen_outskirts',
    name: 'Ashen Outskirts',
    subtitle: 'Ruined watchtowers dusted in pale cinder',
    themeColor: '#d97736',
    bgGradient: 'radial-gradient(circle at 30% 20%, #2a1d18 0%, #120e12 75%)',
  },
  {
    id: 'sunken_crypt',
    name: 'Sunken Crypt',
    subtitle: 'Flooded ossuaries echoing with the toll of Doom',
    themeColor: '#4ecdc4',
    bgGradient: 'radial-gradient(circle at 70% 25%, #16252b 0%, #0c0e13 75%)',
  },
];

export const ENEMIES: Record<string, EnemyDef> = {
  // === ASHEN OUTSKIRTS ===
  hollow_soldier: {
    id: 'hollow_soldier',
    name: 'Hollow Soldier',
    tier: 'minion',
    biomeId: 'ashen_outskirts',
    maxHp: 28,
    soulsReward: 24,
    glyph: '⚔',
    dropCardIds: ['crimson_whirlwind', 'iron_fortress', 'searing_greatsword'],
    pattern: [
      { type: 'attack', damage: 7, label: 'Rusted Slash' },
      { type: 'attack_defend', damage: 5, block: 5, label: 'Shield Bash' },
      { type: 'attack', damage: 9, label: 'Desperate Lunge' },
    ],
  },
  ashen_hound: {
    id: 'ashen_hound',
    name: 'Ashen Hound',
    tier: 'minion',
    biomeId: 'ashen_outskirts',
    maxHp: 22,
    soulsReward: 22,
    glyph: '🐺',
    dropCardIds: ['serpent_fangs', 'blood_oath', 'dagger_flurry'],
    pattern: [
      { type: 'attack', damage: 4, hits: 2, label: 'Frenzied Bite' },
      { type: 'attack_debuff', damage: 5, status: 'bleed', statusAmount: 2, label: 'Rend' },
    ],
  },
  hollow_archer: {
    id: 'hollow_archer',
    name: 'Hollow Archer',
    tier: 'minion',
    biomeId: 'ashen_outskirts',
    maxHp: 24,
    soulsReward: 26,
    glyph: '🏹',
    dropCardIds: ['dagger_flurry', 'shadow_step', 'wither_hex'],
    pattern: [
      { type: 'attack', damage: 8, label: 'Cinder Arrow' },
      { type: 'debuff', status: 'vulnerable', statusAmount: 2, label: 'Mark Prey' },
      { type: 'attack', damage: 10, label: 'Piercing Shot' },
    ],
  },
  black_iron_sentinel: {
    id: 'black_iron_sentinel',
    name: 'Black Iron Sentinel',
    tier: 'elite',
    biomeId: 'ashen_outskirts',
    maxHp: 78,
    soulsReward: 110,
    glyph: '🛡',
    dropCardIds: ['iron_fortress', 'undying_vigor', 'penance_rite', 'reaper_slam'],
    pattern: [
      { type: 'defend', block: 12, selfStatus: 'strength', selfStatusAmount: 2, label: 'Iron Stance' },
      { type: 'attack', damage: 14, label: 'Halberd Cleave' },
      { type: 'attack_debuff', damage: 10, status: 'frail', statusAmount: 2, label: 'Crushing Blow' },
    ],
  },

  // === SUNKEN CRYPT ===
  crypt_skeleton: {
    id: 'crypt_skeleton',
    name: 'Crypt Skeleton',
    tier: 'minion',
    biomeId: 'sunken_crypt',
    maxHp: 38,
    soulsReward: 38,
    glyph: '💀',
    dropCardIds: ['grave_echo', 'death_knell', 'ash_pyre'],
    pattern: [
      { type: 'attack', damage: 10, label: 'Bone Scythe' },
      { type: 'attack_defend', damage: 7, block: 8, label: 'Ossuary Guard' },
    ],
  },
  plague_acolyte: {
    id: 'plague_acolyte',
    name: 'Plague Acolyte',
    tier: 'minion',
    biomeId: 'sunken_crypt',
    maxHp: 34,
    soulsReward: 42,
    glyph: '🧪',
    dropCardIds: ['blight_flask', 'toxic_harvest', 'plague_burst', 'night_veil'],
    pattern: [
      { type: 'attack_debuff', damage: 6, status: 'poison', statusAmount: 4, label: 'Blight Bolt' },
      { type: 'debuff', status: 'weak', statusAmount: 2, block: 6, label: 'Miasma Shroud' },
    ],
  },
  bone_warden: {
    id: 'bone_warden',
    name: 'Bone Warden',
    tier: 'minion',
    biomeId: 'sunken_crypt',
    maxHp: 56,
    soulsReward: 55,
    glyph: '🦴',
    dropCardIds: ['reaper_slam', 'wrath_vow', 'tranquil_prayer', 'soul_rend'],
    pattern: [
      { type: 'attack', damage: 13, label: 'Grave Smash' },
      { type: 'buff', block: 10, selfStatus: 'strength', selfStatusAmount: 2, label: 'Dark Chime' },
    ],
  },
  ashen_warden_boss: {
    id: 'ashen_warden_boss',
    name: 'The Ashen Warden',
    tier: 'boss',
    biomeId: 'sunken_crypt',
    maxHp: 145,
    soulsReward: 260,
    glyph: '👑',
    dropCardIds: ['soul_rend', 'reaper_slam', 'estus_sip', 'penance_rite', 'kindled_spark'],
    pattern: [
      { type: 'attack_debuff', damage: 12, status: 'weak', statusAmount: 1, label: 'Cinder Judgment' },
      { type: 'defend', block: 16, selfStatus: 'strength', selfStatusAmount: 2, label: 'Kindle Armor' },
      { type: 'attack', damage: 9, hits: 2, label: 'Twin Ash Greatsword' },
      { type: 'attack_debuff', damage: 14, status: 'poison', statusAmount: 4, label: 'Abyssal Toll' },
    ],
  },
};
