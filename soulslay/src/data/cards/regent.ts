import type { CardDef } from '../../engine/types';
import { makeCard, simpleAtk, simpleBlock } from './helpers';

export const REGENT_CARDS: CardDef[] = [
  // Starters (StS 2 Regent: Stars + Forge Sovereign Blade + Cosmic Authority)
  simpleAtk('rg_strike', 'Strike', 'starter', 'sovereign', 1, 6, 9, { vfx: 'oath' }),
  simpleBlock('rg_defend', 'Defend', 'starter', 'sovereign', 1, 5, 8),
  makeCard('rg_falling_star', 'Cinder Comet', 'attack', 'starter', 'sovereign', 0, 'single_enemy',
    'Costs 2 Stars. Deal 7 damage. Apply 1 Weak and 1 Vulnerable.',
    [{ kind: 'damage', amount: 7 }, { kind: 'apply_status', status: 'weak', amount: 1, target: 'target' }, { kind: 'apply_status', status: 'vulnerable', amount: 1, target: 'target' }],
    {
      starCost: 2,
      vfxStyle: 'oath',
      upgraded: {
        description: 'Costs 2 Stars. Deal 11 damage. Apply 1 Weak and 1 Vulnerable.',
        effects: [{ kind: 'damage', amount: 11 }, { kind: 'apply_status', status: 'weak', amount: 1, target: 'target' }, { kind: 'apply_status', status: 'vulnerable', amount: 1, target: 'target' }],
      },
    }),
  makeCard('rg_venerate', 'Venerate', 'skill', 'starter', 'sovereign', 1, 'self',
    'Gain 2 Stars (persistent cosmic energy).', [{ kind: 'gain_stars', amount: 2 }],
    { upgraded: { description: 'Gain 3 Stars.', effects: [{ kind: 'gain_stars', amount: 3 }] } }),

  // Commons
  makeCard('rg_gathering_light', 'Kindling Aura', 'skill', 'common', 'sovereign', 1, 'self',
    'Gain 7 Block. Gain 1 Star.', [{ kind: 'block', amount: 7 }, { kind: 'gain_stars', amount: 1 }],
    { upgraded: { description: 'Gain 10 Block. Gain 2 Stars.', effects: [{ kind: 'block', amount: 10 }, { kind: 'gain_stars', amount: 2 }] } }),
  simpleAtk('rg_starlight_slash', 'Starlight Slash', 'common', 'sovereign', 1, 8, 11, {
    vfx: 'oath', extra: [{ kind: 'gain_stars', amount: 1 }],
    desc: 'Deal 8 damage. Gain 1 Star.', upgDesc: 'Deal 11 damage. Gain 1 Star.',
  }),
  makeCard('rg_forge_hammer', 'Forge Hammer', 'skill', 'common', 'sovereign', 1, 'self',
    'Forge +6 (summons/empowers Sunforged Blade).', [{ kind: 'forge_blade', amount: 6 }],
    { upgraded: { description: 'Forge +9 Sunforged Blade.', effects: [{ kind: 'forge_blade', amount: 9 }] } }),
  simpleAtk('rg_crown_strike', 'Crown Strike', 'common', 'sovereign', 1, 7, 10, {
    vfx: 'oath', extra: [{ kind: 'forge_blade', amount: 4 }],
    desc: 'Deal 7 damage. Forge +4 Sunforged Blade.', upgDesc: 'Deal 10 damage. Forge +4 Sunforged Blade.',
  }),
  simpleBlock('rg_gilded_aegis', 'Gilded Aegis', 'common', 'sovereign', 1, 8, 11, {
    extra: [{ kind: 'forge_blade', amount: 3 }],
    desc: 'Gain 8 Block. Forge +3 Sunforged Blade.', upgDesc: 'Gain 11 Block. Forge +3 Sunforged Blade.',
  }),
  simpleAtk('rg_solar_flare', 'Solar Flare', 'common', 'sovereign', 1, 6, 9, {
    all: true, vfx: 'fire', extra: [{ kind: 'gain_stars', amount: 1 }],
    desc: 'Deal 6 damage to ALL enemies. Gain 1 Star.', upgDesc: 'Deal 9 damage to ALL enemies. Gain 1 Star.',
  }),
  makeCard('rg_astral_pulse', 'Astral Pulse', 'attack', 'common', 'sovereign', 1, 'all_enemies',
    'Spend all Stars: Deal 6 damage per Star to ALL enemies.',
    [{ kind: 'spend_stars_damage', minStars: 1, damagePerStar: 6, target: 'all_enemies' }],
    { vfxStyle: 'oath', upgraded: { description: 'Spend all Stars: Deal 9 damage per Star to ALL enemies.', effects: [{ kind: 'spend_stars_damage', minStars: 1, damagePerStar: 9, target: 'all_enemies' }] } }),
  simpleBlock('rg_celestial_ward', 'Celestial Ward', 'common', 'sovereign', 1, 6, 9, {
    extra: [{ kind: 'draw', amount: 1 }], desc: 'Gain 6 Block. Draw 1 card.', upgDesc: 'Gain 9 Block. Draw 1 card.',
  }),
  simpleAtk('rg_scepter_bash', 'Scepter Bash', 'common', 'sovereign', 2, 13, 18, {
    vfx: 'cleave', extra: [{ kind: 'gain_stars', amount: 2 }],
    desc: 'Deal 13 damage. Gain 2 Stars.', upgDesc: 'Deal 18 damage. Gain 2 Stars.',
  }),
  simpleBlock('rg_lunar_shield', 'Lunar Shield', 'common', 'sovereign', 0, 5, 8, {
    extra: [{ kind: 'gain_stars', amount: 1 }], desc: 'Gain 5 Block and 1 Star.', upgDesc: 'Gain 8 Block and 1 Star.',
  }),

  // Uncommons
  makeCard('rg_royal_decree', 'Gilded Edict', 'skill', 'uncommon', 'sovereign', 1, 'self',
    'Gain 2 Stars. Draw 2 cards.', [{ kind: 'gain_stars', amount: 2 }, { kind: 'draw', amount: 2 }],
    { upgraded: { description: 'Gain 3 Stars. Draw 2 cards.', effects: [{ kind: 'gain_stars', amount: 3 }, { kind: 'draw', amount: 2 }] } }),
  makeCard('rg_furnace', 'Furnace', 'power', 'uncommon', 'sovereign', 1, 'self',
    'Forge +8 Sunforged Blade. Gain 2 Strength.',
    [{ kind: 'forge_blade', amount: 8 }, { kind: 'apply_status', status: 'strength', amount: 2, target: 'self' }],
    { upgraded: { description: 'Forge +12 Sunforged Blade. Gain 3 Strength.', effects: [{ kind: 'forge_blade', amount: 12 }, { kind: 'apply_status', status: 'strength', amount: 3, target: 'self' }] } }),
  makeCard('rg_orbit', 'Orbit', 'power', 'uncommon', 'sovereign', 1, 'self',
    'Gain 3 Stars and 1 Energy.', [{ kind: 'gain_stars', amount: 3 }, { kind: 'gain_energy', amount: 1 }],
    { upgraded: { description: 'Gain 4 Stars and 2 Energy.', effects: [{ kind: 'gain_stars', amount: 4 }, { kind: 'gain_energy', amount: 2 }] } }),
  simpleAtk('rg_radiant_lance', 'Radiant Lance', 'uncommon', 'sovereign', 1, 10, 14, {
    ignoreBlock: true, vfx: 'oath', desc: 'Deal 10 unblockable damage.', upgDesc: 'Deal 14 unblockable damage.',
  }),
  makeCard('rg_starfall', 'Starfall', 'attack', 'uncommon', 'sovereign', 2, 'all_enemies',
    'Deal 5 damage to a random enemy 3 times. Gain 2 Stars.',
    [{ kind: 'random_enemy_damage', amount: 5, times: 3 }, { kind: 'gain_stars', amount: 2 }],
    { vfxStyle: 'oath', upgraded: { description: 'Deal 7 damage to a random enemy 3 times. Gain 3 Stars.', effects: [{ kind: 'random_enemy_damage', amount: 7, times: 3 }, { kind: 'gain_stars', amount: 3 }] } }),
  makeCard('rg_imperial_march', 'Sovereign Advance', 'skill', 'uncommon', 'sovereign', 1, 'self',
    'Gain 10 Block. Forge +6 Sunforged Blade.', [{ kind: 'block', amount: 10 }, { kind: 'forge_blade', amount: 6 }],
    { upgraded: { description: 'Gain 14 Block. Forge +9 Sunforged Blade.', effects: [{ kind: 'block', amount: 14 }, { kind: 'forge_blade', amount: 9 }] } }),
  simpleAtk('rg_comet_crash', 'Comet Crash', 'uncommon', 'sovereign', 2, 16, 22, {
    vfx: 'fire', extra: [{ kind: 'apply_status', status: 'vulnerable', amount: 2, target: 'target' }],
    desc: 'Deal 16 damage. Apply 2 Vulnerable.', upgDesc: 'Deal 22 damage. Apply 2 Vulnerable.',
  }),
  simpleBlock('rg_golden_bastion', 'Golden Bastion', 'uncommon', 'sovereign', 2, 14, 18, {
    extra: [{ kind: 'apply_status', status: 'plated_armor', amount: 4, target: 'self' }],
    desc: 'Gain 14 Block and 4 Plated Armor.', upgDesc: 'Gain 18 Block and 4 Plated Armor.',
  }),
  makeCard('rg_constellation', 'Constellation', 'skill', 'uncommon', 'sovereign', 0, 'self',
    'Gain 3 Stars. Exhaust.', [{ kind: 'gain_stars', amount: 3 }],
    { exhaust: true, upgraded: { description: 'Gain 5 Stars. Exhaust.', effects: [{ kind: 'gain_stars', amount: 5 }] } }),
  makeCard('rg_eclipse', 'Eclipse', 'skill', 'uncommon', 'sovereign', 2, 'all_enemies',
    'Apply 3 Weak to ALL enemies. Gain 12 Block and 2 Stars.',
    [{ kind: 'apply_status', status: 'weak', amount: 3, target: 'all_enemies' }, { kind: 'block', amount: 12 }, { kind: 'gain_stars', amount: 2 }],
    { upgraded: { description: 'Apply 4 Weak to ALL enemies. Gain 16 Block and 3 Stars.', effects: [{ kind: 'apply_status', status: 'weak', amount: 4, target: 'all_enemies' }, { kind: 'block', amount: 16 }, { kind: 'gain_stars', amount: 3 }] } }),

  // Rares
  makeCard('rg_supernova', 'Supernova', 'attack', 'rare', 'sovereign', 2, 'all_enemies',
    'Spend all Stars: Deal 12 damage per Star to ALL enemies.',
    [{ kind: 'spend_stars_damage', minStars: 1, damagePerStar: 12, target: 'all_enemies' }],
    { vfxStyle: 'fire', upgraded: { description: 'Spend all Stars: Deal 16 damage per Star to ALL enemies.', effects: [{ kind: 'spend_stars_damage', minStars: 1, damagePerStar: 16, target: 'all_enemies' }] } }),
  makeCard('rg_crown_of_stars', 'Crown of Stars', 'power', 'rare', 'sovereign', 2, 'self',
    'Gain 5 Stars, 2 Strength, and 2 Dexterity.',
    [{ kind: 'gain_stars', amount: 5 }, { kind: 'apply_status', status: 'strength', amount: 2, target: 'self' }, { kind: 'apply_status', status: 'dexterity', amount: 2, target: 'self' }],
    { upgraded: { cost: 1 } }),
  makeCard('rg_genesis', 'Genesis', 'power', 'rare', 'sovereign', 2, 'self',
    'Forge +15 Sunforged Blade. Gain 3 Stars.',
    [{ kind: 'forge_blade', amount: 15 }, { kind: 'gain_stars', amount: 3 }],
    { upgraded: { description: 'Forge +22 Sunforged Blade. Gain 4 Stars.', effects: [{ kind: 'forge_blade', amount: 22 }, { kind: 'gain_stars', amount: 4 }] } }),
  makeCard('rg_dominion', 'Dominion', 'skill', 'rare', 'sovereign', 2, 'self',
    'Gain 20 Block, 3 Stars, and draw 3 cards. Exhaust.',
    [{ kind: 'block', amount: 20 }, { kind: 'gain_stars', amount: 3 }, { kind: 'draw', amount: 3 }],
    { exhaust: true, upgraded: { cost: 1 } }),
  simpleAtk('rg_zenith', 'Zenith', 'rare', 'sovereign', 3, 28, 38, {
    all: true, vfx: 'oath', extra: [{ kind: 'gain_stars', amount: 3 }],
    desc: 'Deal 28 damage to ALL enemies. Gain 3 Stars.', upgDesc: 'Deal 38 damage to ALL enemies. Gain 3 Stars.',
  }),
  makeCard('rg_royal_tribute', 'Royal Tribute', 'skill', 'rare', 'sovereign', 1, 'self',
    'Gain 110 Souls (2× Lv) and 3 Stars. Exhaust.', [{ kind: 'gain_souls', amount: 110, levelScale: 2.0 }, { kind: 'gain_stars', amount: 3 }],
    { exhaust: true, upgraded: { description: 'Gain 160 Souls (3× Lv) and 4 Stars. Exhaust.', effects: [{ kind: 'gain_souls', amount: 160, levelScale: 3.0 }, { kind: 'gain_stars', amount: 4 }] } }),
];
