import type { CardDef } from '../../engine/types';
import { makeCard, simpleAtk, simpleBlock } from './helpers';

export const WATCHER_CARDS: CardDef[] = [
  // Starters
  simpleAtk('wa_strike', 'Strike', 'starter', 'oath', 1, 6, 9, { vfx: 'oath' }),
  simpleBlock('wa_defend', 'Defend', 'starter', 'oath', 1, 5, 8),
  simpleAtk('wa_eruption', 'Eruption', 'starter', 'oath', 2, 9, 9, {
    upgCost: 1, vfx: 'fire', extra: [{ kind: 'set_stance', stance: 'wrath' }],
    desc: 'Deal 9 damage. Enter Wrath (2× dmg dealt/taken).', upgDesc: 'Deal 9 damage. Enter Wrath (2× dmg dealt/taken).',
  }),
  simpleBlock('wa_vigilance', 'Vigilance', 'starter', 'oath', 2, 8, 12, {
    extra: [{ kind: 'set_stance', stance: 'calm' }],
    desc: 'Gain 8 Block. Enter Calm (+2 Energy on exit).', upgDesc: 'Gain 12 Block. Enter Calm (+2 Energy on exit).',
  }),

  // Commons
  simpleAtk('wa_bowling_bash', 'Bowling Bash', 'common', 'oath', 1, 7, 10, { times: 2, vfx: 'oath' }),
  simpleAtk('wa_consecrate', 'Consecrate', 'common', 'oath', 0, 5, 8, { all: true, vfx: 'oath' }),
  makeCard('wa_crescendo', 'Crescendo', 'skill', 'common', 'oath', 1, 'self',
    'Retain. Enter Wrath. Exhaust.', [{ kind: 'set_stance', stance: 'wrath' }],
    { retain: true, exhaust: true, upgraded: { cost: 0 } }),
  simpleAtk('wa_crush_joints', 'Crush Joints', 'common', 'oath', 1, 8, 10, {
    extra: [{ kind: 'apply_status', status: 'vulnerable', amount: 1, target: 'target' }],
    upgExtra: [{ kind: 'apply_status', status: 'vulnerable', amount: 2, target: 'target' }],
    desc: 'Deal 8 damage. Apply 1 Vulnerable.', upgDesc: 'Deal 10 damage. Apply 2 Vulnerable.',
  }),
  simpleAtk('wa_cut_through_fate', 'Cut Through Fate', 'common', 'oath', 1, 7, 9, {
    extra: [{ kind: 'draw', amount: 1 }], desc: 'Deal 7 damage. Draw 1 card.', upgDesc: 'Deal 9 damage. Draw 1 card.',
  }),
  simpleBlock('wa_empty_body', 'Empty Body', 'common', 'oath', 1, 7, 10, {
    extra: [{ kind: 'set_stance', stance: 'none' }],
    desc: 'Gain 7 Block. Exit your Stance.', upgDesc: 'Gain 10 Block. Exit your Stance.',
  }),
  simpleAtk('wa_empty_fist', 'Empty Fist', 'common', 'oath', 1, 9, 14, {
    vfx: 'oath', extra: [{ kind: 'set_stance', stance: 'none' }],
    desc: 'Deal 9 damage. Exit your Stance.', upgDesc: 'Deal 14 damage. Exit your Stance.',
  }),
  simpleBlock('wa_evaluate', 'Evaluate', 'common', 'oath', 1, 6, 10, {
    extra: [{ kind: 'add_card_to_draw', cardId: 'insight_card' }],
    desc: 'Gain 6 Block. Shuffle an Insight into draw pile.', upgDesc: 'Gain 10 Block. Shuffle an Insight into draw pile.',
  }),
  simpleAtk('wa_flurry_of_blows', 'Flurry of Blows', 'common', 'oath', 0, 4, 6, { vfx: 'oath' }),
  simpleAtk('wa_flying_sleeves', 'Flying Sleeves', 'common', 'oath', 1, 4, 6, { times: 2, retain: true, vfx: 'oath', desc: 'Retain. Deal 4 damage twice.', upgDesc: 'Retain. Deal 6 damage twice.' }),
  simpleAtk('wa_follow_up', 'Follow-Up', 'common', 'oath', 1, 7, 11, {
    extra: [{ kind: 'gain_energy', amount: 1 }], desc: 'Deal 7 damage. Gain 1 Energy.', upgDesc: 'Deal 11 damage. Gain 1 Energy.',
  }),
  simpleBlock('wa_halt', 'Halt', 'common', 'oath', 0, 5, 9),
  simpleAtk('wa_just_lucky', 'Just Lucky', 'common', 'oath', 0, 3, 4, {
    extra: [{ kind: 'block', amount: 2 }], upgExtra: [{ kind: 'block', amount: 3 }],
    desc: 'Gain 2 Block. Deal 3 damage.', upgDesc: 'Gain 3 Block. Deal 4 damage.',
  }),
  makeCard('wa_pressure_points', 'Pressure Points', 'skill', 'common', 'oath', 1, 'single_enemy',
    'Apply 8 Mark. ALL enemies lose HP equal to their Mark.',
    [{ kind: 'apply_status', status: 'mark', amount: 8, target: 'target' }, { kind: 'damage_per_mark' }],
    { vfxStyle: 'oath', upgraded: { description: 'Apply 11 Mark. ALL enemies lose HP equal to their Mark.', effects: [{ kind: 'apply_status', status: 'mark', amount: 11, target: 'target' }, { kind: 'damage_per_mark' }] } }),
  simpleBlock('wa_prostrate', 'Prostrate', 'common', 'oath', 0, 4, 4, {
    extra: [{ kind: 'apply_status', status: 'mantra', amount: 2, target: 'self' }],
    upgExtra: [{ kind: 'apply_status', status: 'mantra', amount: 3, target: 'self' }],
    desc: 'Gain 2 Mantra. Gain 4 Block.', upgDesc: 'Gain 3 Mantra. Gain 4 Block.',
  }),
  simpleBlock('wa_protect', 'Protect', 'common', 'oath', 2, 12, 16, { retain: true, desc: 'Retain. Gain 12 Block.', upgDesc: 'Retain. Gain 16 Block.' }),
  simpleAtk('wa_sash_whip', 'Sash Whip', 'common', 'oath', 1, 8, 10, {
    extra: [{ kind: 'apply_status', status: 'weak', amount: 1, target: 'target' }],
    upgExtra: [{ kind: 'apply_status', status: 'weak', amount: 2, target: 'target' }],
    desc: 'Deal 8 damage. Apply 1 Weak.', upgDesc: 'Deal 10 damage. Apply 2 Weak.',
  }),
  makeCard('wa_tranquility', 'Tranquility', 'skill', 'common', 'oath', 1, 'self',
    'Retain. Enter Calm. Exhaust.', [{ kind: 'set_stance', stance: 'calm' }],
    { retain: true, exhaust: true, upgraded: { cost: 0 } }),

  // Uncommons
  simpleAtk('wa_carve_reality', 'Carve Reality', 'uncommon', 'oath', 1, 6, 10, {
    vfx: 'oath', extra: [{ kind: 'add_card_to_hand', cardId: 'smite_card' }],
    desc: 'Deal 6 damage. Add a Smite to hand.', upgDesc: 'Deal 10 damage. Add a Smite to hand.',
  }),
  simpleAtk('wa_conclude', 'Conclude', 'uncommon', 'oath', 1, 12, 16, { all: true, vfx: 'oath' }),
  simpleBlock('wa_deceive_reality', 'Deceive Reality', 'uncommon', 'oath', 1, 4, 7, {
    extra: [{ kind: 'add_card_to_hand', cardId: 'safety_card' }],
    desc: 'Gain 4 Block. Add a Safety to hand.', upgDesc: 'Gain 7 Block. Add a Safety to hand.',
  }),
  makeCard('wa_empty_mind', 'Empty Mind', 'skill', 'uncommon', 'oath', 1, 'self',
    'Exit your Stance. Draw 2 cards.', [{ kind: 'set_stance', stance: 'none' }, { kind: 'draw', amount: 2 }],
    { upgraded: { description: 'Exit your Stance. Draw 3 cards.', effects: [{ kind: 'set_stance', stance: 'none' }, { kind: 'draw', amount: 3 }] } }),
  makeCard('wa_fasting', 'Fasting', 'power', 'uncommon', 'oath', 2, 'self',
    'Gain 3 Strength and 3 Dexterity.',
    [{ kind: 'apply_status', status: 'strength', amount: 3, target: 'self' }, { kind: 'apply_status', status: 'dexterity', amount: 3, target: 'self' }],
    { upgraded: { description: 'Gain 4 Strength and 4 Dexterity.', effects: [{ kind: 'apply_status', status: 'strength', amount: 4, target: 'self' }, { kind: 'apply_status', status: 'dexterity', amount: 4, target: 'self' }] } }),
  simpleAtk('wa_fear_no_evil', 'Fear No Evil', 'uncommon', 'oath', 1, 8, 11, {
    vfx: 'oath', extra: [{ kind: 'set_stance', stance: 'calm' }],
    desc: 'Deal 8 damage. Enter Calm.', upgDesc: 'Deal 11 damage. Enter Calm.',
  }),
  makeCard('wa_inner_peace', 'Inner Peace', 'skill', 'uncommon', 'oath', 1, 'self',
    'Enter Calm. Draw 2 cards.', [{ kind: 'set_stance', stance: 'calm' }, { kind: 'draw', amount: 2 }],
    { upgraded: { description: 'Enter Calm. Draw 3 cards.', effects: [{ kind: 'set_stance', stance: 'calm' }, { kind: 'draw', amount: 3 }] } }),
  makeCard('wa_like_water', 'Like Water', 'power', 'uncommon', 'oath', 1, 'self',
    'Gain 5 Metallicize.', [{ kind: 'apply_status', status: 'metallicize', amount: 5, target: 'self' }],
    { upgraded: { description: 'Gain 7 Metallicize.', effects: [{ kind: 'apply_status', status: 'metallicize', amount: 7, target: 'self' }] } }),
  makeCard('wa_mental_fortress', 'Mental Fortress', 'power', 'uncommon', 'oath', 1, 'self',
    'Gain 2 After Image (Block on every card).', [{ kind: 'apply_status', status: 'after_image', amount: 2, target: 'self' }],
    { upgraded: { description: 'Gain 3 After Image.', effects: [{ kind: 'apply_status', status: 'after_image', amount: 3, target: 'self' }] } }),
  makeCard('wa_pray', 'Pray', 'skill', 'uncommon', 'oath', 1, 'self',
    'Gain 3 Mantra. Shuffle an Insight into draw pile.',
    [{ kind: 'apply_status', status: 'mantra', amount: 3, target: 'self' }, { kind: 'add_card_to_draw', cardId: 'insight_card' }],
    { upgraded: { description: 'Gain 4 Mantra. Shuffle an Insight into draw pile.', effects: [{ kind: 'apply_status', status: 'mantra', amount: 4, target: 'self' }, { kind: 'add_card_to_draw', cardId: 'insight_card' }] } }),
  simpleBlock('wa_sanctity', 'Sanctity', 'uncommon', 'oath', 1, 6, 9, {
    extra: [{ kind: 'draw', amount: 2 }], desc: 'Gain 6 Block. Draw 2 cards.', upgDesc: 'Gain 9 Block. Draw 2 cards.',
  }),
  simpleAtk('wa_sands_of_time', 'Sands of Time', 'uncommon', 'oath', 3, 20, 26, { retain: true, upgCost: 2, vfx: 'oath', desc: 'Retain. Deal 20 damage.', upgDesc: 'Retain. Deal 26 damage.' }),
  simpleAtk('wa_signature_move', 'Signature Move', 'uncommon', 'oath', 2, 30, 40, { vfx: 'oath' }),
  simpleAtk('wa_tantrum', 'Tantrum', 'uncommon', 'oath', 1, 3, 3, {
    times: 3, vfx: 'fire', extra: [{ kind: 'set_stance', stance: 'wrath' }],
    upgExtra: [{ kind: 'damage', amount: 3 }, { kind: 'set_stance', stance: 'wrath' }],
    desc: 'Deal 3 damage 3 times. Enter Wrath.', upgDesc: 'Deal 3 damage 4 times. Enter Wrath.',
  }),
  simpleAtk('wa_wallop', 'Wallop', 'uncommon', 'oath', 2, 9, 12, {
    extra: [{ kind: 'block', amount: 9 }], upgExtra: [{ kind: 'block', amount: 12 }],
    desc: 'Deal 9 damage. Gain 9 Block.', upgDesc: 'Deal 12 damage. Gain 12 Block.',
  }),
  simpleAtk('wa_wheel_kick', 'Wheel Kick', 'uncommon', 'oath', 2, 15, 20, {
    extra: [{ kind: 'draw', amount: 2 }], desc: 'Deal 15 damage. Draw 2 cards.', upgDesc: 'Deal 20 damage. Draw 2 cards.',
  }),
  makeCard('wa_worship', 'Worship', 'skill', 'uncommon', 'oath', 2, 'self',
    'Gain 5 Mantra.', [{ kind: 'apply_status', status: 'mantra', amount: 5, target: 'self' }],
    { upgraded: { retain: true, description: 'Retain. Gain 5 Mantra.' } }),

  // Rares
  makeCard('wa_blasphemy', 'Blasphemy', 'skill', 'rare', 'oath', 1, 'self',
    'Enter Divinity (3× damage, +3 Energy). Exhaust.', [{ kind: 'set_stance', stance: 'divinity' }],
    { exhaust: true, upgraded: { retain: true, description: 'Retain. Enter Divinity (3× damage, +3 Energy). Exhaust.' } }),
  simpleAtk('wa_brilliance', 'Brilliance', 'rare', 'oath', 1, 14, 18, { vfx: 'oath', scaleArcana: true }),
  makeCard('wa_devotion', 'Devotion', 'power', 'rare', 'oath', 1, 'self',
    'Gain 4 Mantra and 2 Strength.', [{ kind: 'apply_status', status: 'mantra', amount: 4, target: 'self' }, { kind: 'apply_status', status: 'strength', amount: 2, target: 'self' }],
    { upgraded: { description: 'Gain 6 Mantra and 3 Strength.', effects: [{ kind: 'apply_status', status: 'mantra', amount: 6, target: 'self' }, { kind: 'apply_status', status: 'strength', amount: 3, target: 'self' }] } }),
  simpleAtk('wa_judgment', 'Judgment', 'rare', 'oath', 1, 30, 40, { ignoreBlock: true, exhaust: true, vfx: 'oath', desc: 'Deal 30 unblockable damage. Exhaust.', upgDesc: 'Deal 40 unblockable damage. Exhaust.' }),
  makeCard('wa_ragnarok', 'Ragnarok', 'attack', 'rare', 'oath', 3, 'all_enemies',
    'Deal 5 damage to a random enemy 5 times.', [{ kind: 'random_enemy_damage', amount: 5, times: 5 }],
    { vfxStyle: 'oath', upgraded: { description: 'Deal 6 damage to a random enemy 6 times.', effects: [{ kind: 'random_enemy_damage', amount: 6, times: 6 }] } }),
  makeCard('wa_scrawl', 'Scrawl', 'skill', 'rare', 'oath', 1, 'self',
    'Draw 5 cards. Exhaust.', [{ kind: 'draw', amount: 5 }],
    { exhaust: true, upgraded: { cost: 0 } }),
  simpleBlock('wa_spirit_shield', 'Spirit Shield', 'rare', 'oath', 2, 18, 24),
  makeCard('wa_vault', 'Vault', 'skill', 'rare', 'oath', 3, 'self',
    'Gain 3 Energy and draw 5 cards. Exhaust.', [{ kind: 'gain_energy', amount: 3 }, { kind: 'draw', amount: 5 }],
    { exhaust: true, upgraded: { cost: 2 } }),
  makeCard('wa_wish', 'Wish', 'skill', 'rare', 'oath', 3, 'self',
    'Gain 4 Strength, 8 Plated Armor, and 35 Souls. Exhaust.',
    [{ kind: 'apply_status', status: 'strength', amount: 4, target: 'self' }, { kind: 'apply_status', status: 'plated_armor', amount: 8, target: 'self' }, { kind: 'gain_souls', amount: 35 }],
    { exhaust: true, upgraded: { description: 'Gain 5 Strength, 10 Plated Armor, and 50 Souls. Exhaust.', effects: [{ kind: 'apply_status', status: 'strength', amount: 5, target: 'self' }, { kind: 'apply_status', status: 'plated_armor', amount: 10, target: 'self' }, { kind: 'gain_souls', amount: 50 }] } }),
];
