import type { EventDef } from '../engine/types';

export const EVENTS: Record<string, EventDef> = {
  ashen_shrine: {
    id: 'ashen_shrine',
    title: 'The Weeping Statue',
    description:
      'A cracked basalt statue weeps warm silver ash into a basin. Whispers promise strength to those who bleed, or quiet temperance for a single weapon.',
    glyph: '🗿',
    options: [
      {
        id: 'blood_tithe',
        label: 'Bleed into the Basin',
        description: 'Lose 20% Max HP. Gain 130 Souls.',
        effectKind: 'gain_souls_lose_hp',
        value: 130,
      },
      {
        id: 'temper_card',
        label: 'Anoint a Card in Ash',
        description: 'Upgrade a random card in your deck for free.',
        effectKind: 'upgrade_random_card',
      },
      {
        id: 'pray_luck',
        label: 'Whisper a Prayer',
        description: 'Permanently gain +1 Luck.',
        effectKind: 'gain_attribute_point',
        attribute: 'luck',
      },
    ],
  },
  cursed_reliquary: {
    id: 'cursed_reliquary',
    title: 'Forgotten Iron Coffin',
    description:
      'Chains bind a humming reliquary. Inside gleams a rare talisman, though dark rot clings to its clasp.',
    glyph: '⚰',
    options: [
      {
        id: 'take_relic',
        label: 'Pry It Open',
        description: 'Gain a random Uncommon/Rare Relic, but add a Hollowing Curse to your deck.',
        effectKind: 'gain_relic_curse',
      },
      {
        id: 'rest_ash',
        label: 'Absorb the Warmth',
        description: 'Restore full HP.',
        effectKind: 'heal_full',
      },
      {
        id: 'leave',
        label: 'Walk Away',
        description: 'Leave the coffin undisturbed.',
        effectKind: 'leave',
      },
    ],
  },
};
