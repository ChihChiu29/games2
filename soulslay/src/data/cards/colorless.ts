import type { CardDef } from '../../engine/types';
import { makeCard, simpleAtk, simpleBlock } from './helpers';

export const COLORLESS_AND_SPECIAL_CARDS: CardDef[] = [
  // Generated Special Cards
  simpleAtk('shiv', 'Shiv', 'special', 'shadow', 0, 4, 6, {
    exhaust: true, isShiv: true, vfx: 'pierce',
    desc: 'Deal 4 damage. Exhaust.', upgDesc: 'Deal 6 damage. Exhaust.',
  }),
  makeCard('miracle', 'Miracle', 'skill', 'special', 'oath', 0, 'self',
    'Retain. Gain 1 Energy. Exhaust.', [{ kind: 'gain_energy', amount: 1 }],
    { retain: true, exhaust: true, upgraded: { description: 'Retain. Gain 2 Energy. Exhaust.', effects: [{ kind: 'gain_energy', amount: 2 }] } }),
  makeCard('soul_card', 'Soul', 'skill', 'special', 'blight', 0, 'self',
    'Draw 2 cards. Exhaust.', [{ kind: 'draw', amount: 2 }],
    { exhaust: true, upgraded: { description: 'Draw 3 cards. Exhaust.', effects: [{ kind: 'draw', amount: 3 }] } }),
  makeCard('sovereign_blade', 'Sovereign Blade', 'attack', 'special', 'sovereign', 2, 'single_enemy',
    'Retain. Deal 10 (+Forge) damage.', [{ kind: 'damage_sovereign_blade', base: 10 }],
    { retain: true, vfxStyle: 'oath', upgraded: { cost: 1, description: 'Retain. Deal 14 (+Forge) damage.', effects: [{ kind: 'damage_sovereign_blade', base: 14 }] } }),
  makeCard('insight_card', 'Insight', 'skill', 'special', 'oath', 0, 'self',
    'Retain. Draw 2 cards. Exhaust.', [{ kind: 'draw', amount: 2 }],
    { retain: true, exhaust: true, upgraded: { description: 'Retain. Draw 3 cards. Exhaust.', effects: [{ kind: 'draw', amount: 3 }] } }),
  simpleAtk('smite_card', 'Smite', 'special', 'oath', 1, 12, 16, { retain: true, exhaust: true, vfx: 'oath', desc: 'Retain. Deal 12 damage. Exhaust.', upgDesc: 'Retain. Deal 16 damage. Exhaust.' }),
  simpleBlock('safety_card', 'Safety', 'special', 'oath', 1, 12, 16, { retain: true, exhaust: true, desc: 'Retain. Gain 12 Block. Exhaust.', upgDesc: 'Retain. Gain 16 Block. Exhaust.' }),

  // Iconic Colorless StS 1+2 Cards
  makeCard('cl_apotheosis', 'Apotheosis', 'skill', 'rare', 'colorless', 2, 'self',
    'Upgrade ALL of your cards for the rest of combat. Exhaust.',
    [{ kind: 'upgrade_all_cards' }],
    { exhaust: true, upgraded: { cost: 1 } }),
  makeCard('cl_bandage_up', 'Bandage Up', 'skill', 'uncommon', 'colorless', 0, 'self',
    'Heal 4 HP. Exhaust.', [{ kind: 'heal', amount: 4 }],
    { exhaust: true, upgraded: { description: 'Heal 6 HP. Exhaust.', effects: [{ kind: 'heal', amount: 6 }] } }),
  makeCard('cl_blind', 'Blind', 'skill', 'uncommon', 'colorless', 0, 'single_enemy',
    'Apply 2 Weak.', [{ kind: 'apply_status', status: 'weak', amount: 2, target: 'target' }],
    { upgraded: { description: 'Apply 2 Weak to ALL enemies.', effects: [{ kind: 'apply_status', status: 'weak', amount: 2, target: 'all_enemies' }] } }),
  makeCard('cl_dark_shackles', 'Dark Shackles', 'skill', 'uncommon', 'colorless', 0, 'single_enemy',
    'Enemy loses 9 Strength this turn. Exhaust.',
    [{ kind: 'apply_status', status: 'strength', amount: -9, target: 'target' }, { kind: 'apply_status', status: 'gain_strength', amount: 9, target: 'target' }],
    { exhaust: true, upgraded: { description: 'Enemy loses 15 Strength this turn. Exhaust.', effects: [{ kind: 'apply_status', status: 'strength', amount: -15, target: 'target' }, { kind: 'apply_status', status: 'gain_strength', amount: 15, target: 'target' }] } }),
  simpleAtk('cl_dramatic_entrance', 'Dramatic Entrance', 'uncommon', 'colorless', 0, 8, 12, {
    innate: true, all: true, exhaust: true, vfx: 'cleave',
    desc: 'Innate. Deal 8 damage to ALL enemies. Exhaust.', upgDesc: 'Innate. Deal 12 damage to ALL enemies. Exhaust.',
  }),
  simpleBlock('cl_finesse', 'Finesse', 'uncommon', 'colorless', 0, 2, 4, {
    extra: [{ kind: 'draw', amount: 1 }], desc: 'Gain 2 Block. Draw 1 card.', upgDesc: 'Gain 4 Block. Draw 1 card.',
  }),
  simpleAtk('cl_flash_of_steel', 'Flash of Steel', 'uncommon', 'colorless', 0, 3, 6, {
    extra: [{ kind: 'draw', amount: 1 }], desc: 'Deal 3 damage. Draw 1 card.', upgDesc: 'Deal 6 damage. Draw 1 card.',
  }),
  simpleBlock('cl_good_instincts', 'Good Instincts', 'uncommon', 'colorless', 0, 6, 9),
  simpleAtk('cl_hand_of_greed', 'Hand of Greed', 'rare', 'colorless', 2, 20, 25, {
    vfx: 'oath', extra: [{ kind: 'gain_souls', amount: 20 }], upgExtra: [{ kind: 'gain_souls', amount: 30 }],
    desc: 'Deal 20 damage. Gain 20 Souls.', upgDesc: 'Deal 25 damage. Gain 30 Souls.',
  }),
  makeCard('cl_master_of_strategy', 'Master of Strategy', 'skill', 'rare', 'colorless', 0, 'self',
    'Draw 3 cards. Exhaust.', [{ kind: 'draw', amount: 3 }],
    { exhaust: true, upgraded: { description: 'Draw 4 cards. Exhaust.', effects: [{ kind: 'draw', amount: 4 }] } }),
  makeCard('cl_panacea', 'Panacea', 'skill', 'uncommon', 'colorless', 0, 'self',
    'Gain 1 Artifact. Exhaust.', [{ kind: 'apply_status', status: 'artifact', amount: 1, target: 'self' }],
    { exhaust: true, upgraded: { description: 'Gain 2 Artifact. Exhaust.', effects: [{ kind: 'apply_status', status: 'artifact', amount: 2, target: 'self' }] } }),
  simpleAtk('cl_swift_strike', 'Swift Strike', 'uncommon', 'colorless', 0, 7, 10, { vfx: 'pierce' }),
  makeCard('cl_trip', 'Trip', 'skill', 'uncommon', 'colorless', 0, 'single_enemy',
    'Apply 2 Vulnerable.', [{ kind: 'apply_status', status: 'vulnerable', amount: 2, target: 'target' }],
    { upgraded: { description: 'Apply 2 Vulnerable to ALL enemies.', effects: [{ kind: 'apply_status', status: 'vulnerable', amount: 2, target: 'all_enemies' }] } }),

  // Statuses & Curses
  makeCard('wound', 'Wound', 'status', 'special', 'curse', 0, 'none', 'Unplayable.', [], { unplayable: true }),
  makeCard('dazed', 'Dazed', 'status', 'special', 'curse', 0, 'none', 'Unplayable. Ethereal.', [], { unplayable: true, ethereal: true }),
  makeCard('burn', 'Burn', 'status', 'special', 'curse', 0, 'none', 'Unplayable. At end of turn, take 2 damage.', [], { unplayable: true }),
  makeCard('void_status', 'Void', 'status', 'special', 'curse', 0, 'none', 'Unplayable. Ethereal. When drawn, lose 1 Energy.', [], { unplayable: true, ethereal: true }),
  makeCard('slimed', 'Slimed', 'status', 'special', 'curse', 1, 'self', 'Exhaust.', [], { exhaust: true }),
  makeCard('ascenders_bane', "Ascender's Bane", 'curse', 'special', 'curse', 0, 'none', 'Unplayable. Ethereal.', [], { unplayable: true, ethereal: true }),
  makeCard('regret', 'Regret', 'curse', 'special', 'curse', 0, 'none', 'Unplayable. At end of turn, lose HP equal to cards in hand.', [], { unplayable: true }),
  makeCard('doubt', 'Doubt', 'curse', 'special', 'curse', 0, 'none', 'Unplayable. At end of turn, gain 1 Weak.', [], { unplayable: true }),
  makeCard('pain', 'Pain', 'curse', 'special', 'curse', 0, 'none', 'Unplayable. While in hand, lose 1 HP whenever you play another card.', [], { unplayable: true }),
];
