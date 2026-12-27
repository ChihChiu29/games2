import type { CardDef, EnemyIntent, StanceId, StatusId } from '../engine/types';

export interface GlossaryEntry {
  title: string;
  body: string;
  icon?: string;
  sigilKey?: string;
  accent?: string;
  relicId?: string;
}

export const STATUS_GLOSSARY: Record<StatusId, GlossaryEntry> = {
  strength: {
    icon: '⚔',
    title: 'Strength',
    body: 'Increases attack damage dealt by +X per hit.',
    accent: '#d97736',
  },
  dexterity: {
    icon: '🛡',
    title: 'Dexterity',
    body: 'Increases Block gained from cards by +X.',
    accent: '#5fa8e8',
  },
  weak: {
    icon: '💧',
    title: 'Weak',
    body: 'Attack damage dealt is reduced by 25%. Decrements by 1 at end of turn.',
    accent: '#4ecdc4',
  },
  vulnerable: {
    icon: '💔',
    title: 'Vulnerable',
    body: 'Takes 50% more attack damage. Decrements by 1 at end of round.',
    accent: '#ff6b6b',
  },
  frail: {
    icon: '⛓',
    title: 'Frail',
    body: 'Block gained from cards is reduced by 25%. Decrements by 1 at end of turn.',
    accent: '#c084fc',
  },
  poison: {
    icon: '☠',
    title: 'Poison',
    body: 'Loses X HP at the start of turn (ignores Block), then decrements by 1. Player Poison is reduced by Ward.',
    accent: '#5eb857',
  },
  bleed: {
    icon: '🩸',
    title: 'Bleed',
    body: 'Loses X HP at the start of turn (ignores Block), then halves. Player Bleed is reduced by Ward.',
    accent: '#d64545',
  },
  doom: {
    icon: '🔔',
    title: 'Doom',
    body: "Never decays. At the end of a creature's turn, if Doom ≥ its remaining HP, it is instantly executed!",
    accent: '#9b72ff',
  },
  thorns: {
    icon: '🌵',
    title: 'Thorns',
    body: 'Deals X damage back whenever attacked by an enemy.',
    accent: '#e8a848',
  },
  ritual: {
    icon: '🕯',
    title: 'Ritual',
    body: 'Grants +X Strength at the start of every turn (Turn 2+).',
    accent: '#f2c14e',
  },
  metallicize: {
    icon: '⚙',
    title: 'Metallicize',
    body: 'Automatically grants +X Block at the end of your turn.',
    accent: '#7cd4ff',
  },
  regen: {
    icon: '💚',
    title: 'Regen',
    body: 'Heals X HP at the start of turn, then decrements by 1.',
    accent: '#7ef0b8',
  },
  focus_orb: {
    icon: '⚡',
    title: 'Focus',
    body: 'Increases the passive and Evoke potency of Lightning, Frost, and Dark Orbs by +X.',
    accent: '#4fa8e8',
  },
  mantra: {
    icon: '✦',
    title: 'Mantra',
    body: 'At 10 Mantra, immediately enter Divinity (+3 Energy, 3× Attack damage for this turn).',
    accent: '#d89bff',
  },
  mark: {
    icon: '◎',
    title: 'Mark',
    body: 'Triggered by Pressure Points to deal unblockable HP loss equal to Mark.',
    accent: '#d89bff',
  },
  intangible: {
    icon: '🌫',
    title: 'Intangible',
    body: 'Reduces ALL incoming attack damage to 1. Decrements by 1 at turn start.',
    accent: '#b0d8ff',
  },
  barricade: {
    icon: '🏰',
    title: 'Barricade',
    body: 'Block is not removed at the start of your turn.',
    accent: '#e6b85c',
  },
  noxious: {
    icon: '☣',
    title: 'Noxious Fumes',
    body: 'At the start of your turn, apply X Poison to ALL enemies.',
    accent: '#5eb857',
  },
  plated_armor: {
    icon: '🛡',
    title: 'Plated Armor',
    body: 'At the end of your turn, gain X Block. Decreases by 1 whenever you take unblocked HP damage.',
    accent: '#8cb8d8',
  },
  artifact: {
    icon: '◈',
    title: 'Artifact',
    body: 'Negates the next X debuffs applied to you.',
    accent: '#f2c14e',
  },
  bone_armor: {
    icon: '🦴',
    title: 'Osty Companion HP',
    body: 'Necrobinder’s skeletal companion Osty: intercepts enemy attacks after Block and scales Osty attacks like Unleash.',
    accent: '#4ecdc4',
  },
  forge: {
    icon: '⚒',
    title: 'Sovereign Forge',
    body: 'Adds +X bonus damage to Sovereign Blade for the rest of combat.',
    accent: '#f2c14e',
  },
  after_image: {
    icon: '✨',
    title: 'After Image',
    body: 'Whenever you play a card, gain X Block.',
    accent: '#7ef0b8',
  },
  juggernaut: {
    icon: '💥',
    title: 'Juggernaut',
    body: 'Whenever you gain Block, deal X damage to a random enemy.',
    accent: '#e87838',
  },
  feel_no_pain: {
    icon: '🛡',
    title: 'Feel No Pain',
    body: 'Whenever a card is Exhausted, gain X Block.',
    accent: '#b7a387',
  },
  dark_embrace: {
    icon: '🃏',
    title: 'Dark Embrace',
    body: 'Whenever a card is Exhausted, draw X card(s).',
    accent: '#a86bf5',
  },
  accuracy: {
    icon: '🗡',
    title: 'Accuracy',
    body: 'Shivs deal +X additional damage.',
    accent: '#5eb857',
  },
  blur: {
    icon: '🌀',
    title: 'Blur',
    body: 'Block is not removed at the start of your next turn.',
    accent: '#7cd4ff',
  },
  corpse_explosion: {
    icon: '💥',
    title: 'Corpse Explosion',
    body: 'When this enemy dies, deal damage equal to its Max HP to ALL other enemies!',
    accent: '#5eb857',
  },
  double_tap: {
    icon: '⚔',
    title: 'Double Tap',
    body: 'Your next X Attack(s) this turn are played twice.',
    accent: '#d94c36',
  },
  burst: {
    icon: '💨',
    title: 'Burst',
    body: 'Your next X Skill(s) this turn are played twice.',
    accent: '#5eb857',
  },
  echo_form: {
    icon: '⚡',
    title: 'Echo Form',
    body: 'The first card you play each turn is played twice.',
    accent: '#4fa8e8',
  },
  rushdown: {
    icon: '🔥',
    title: 'Rushdown',
    body: 'Whenever you enter Wrath stance, draw X cards.',
    accent: '#ff7b5c',
  },
  talk_to_the_hand: {
    icon: '✋',
    title: 'Talk to the Hand',
    body: 'Whenever you deal attack damage to this enemy, gain X Block.',
    accent: '#a86bf5',
  },
  curiosity: {
    icon: '👁',
    title: 'Curiosity',
    body: 'Whenever you play a Power card, this boss gains +X Strength!',
    accent: '#ff6b6b',
  },
  beat_of_death: {
    icon: '❤',
    title: 'Beat of Death',
    body: 'Whenever you play ANY card, take X damage (blocked by Block/Bone Armor).',
    accent: '#ff4d4d',
  },
  deva: {
    icon: '☀',
    title: 'Deva Form',
    body: 'At the start of each turn, gain +X Energy and increase X by 1.',
    accent: '#ffe27a',
  },
  strength_down: {
    icon: '🔻',
    title: 'Strength Down',
    body: 'At the end of your turn, lose X Strength.',
    accent: '#d97736',
  },
  gain_strength: {
    icon: '🔺',
    title: 'Shackled',
    body: 'At the end of its turn, this enemy regains X Strength.',
    accent: '#4ecdc4',
  },
  flame_barrier: {
    icon: '🔥',
    title: 'Flame Barrier',
    body: 'Until your next turn, whenever attacked by an enemy, deal X damage back.',
    accent: '#ff6b3d',
  },
  rage: {
    icon: '💢',
    title: 'Rage',
    body: 'Whenever you play an Attack this turn, gain X Block.',
    accent: '#e85d38',
  },
  bias: {
    icon: '⚠',
    title: 'Biased Cognition',
    body: 'At the start of each turn, lose X Focus.',
    accent: '#4fa8e8',
  },
  wraith_form: {
    icon: '👻',
    title: 'Wraith Form',
    body: 'At the start of each turn, lose X Dexterity.',
    accent: '#7ef0b8',
  },
  blasphemy: {
    icon: '💀',
    title: 'Blasphemy',
    body: 'At the start of your next turn, you DIE.',
    accent: '#ff3b3b',
  },
  fasting: {
    icon: '⏳',
    title: 'Fasting',
    body: 'Gain X less Energy at the start of each turn.',
    accent: '#c084fc',
  },
  no_draw: {
    icon: '🚫',
    title: 'No Draw',
    body: 'You cannot draw any additional cards for the rest of this turn.',
    accent: '#b7a387',
  },
  electro: {
    icon: '⚡',
    title: 'Electrodynamics',
    body: 'Your Lightning Orbs now strike ALL enemies.',
    accent: '#4fa8e8',
  },
  retain_hand: {
    icon: '📌',
    title: 'Equilibrium',
    body: 'Retain your entire hand at the end of this turn.',
    accent: '#7cd4ff',
  },
  mental_fortress: {
    icon: '🏯',
    title: 'Mental Fortress',
    body: 'Whenever you change Stances, gain X Block.',
    accent: '#d89bff',
  },
  like_water: {
    icon: '🌊',
    title: 'Like Water',
    body: 'At the end of your turn, if you are in Calm, gain X Block.',
    accent: '#4ecdc4',
  },
  devotion: {
    icon: '🙏',
    title: 'Devotion',
    body: 'At the start of your turn, gain X Mantra.',
    accent: '#f2c14e',
  },
  self_repair: {
    icon: '🔧',
    title: 'Self Repair',
    body: 'At the end of combat, heal X HP.',
    accent: '#7ef0b8',
  },
  buffer: {
    icon: '💠',
    title: 'Buffer',
    body: 'Prevent the next X time(s) you would lose HP.',
    accent: '#7cd4ff',
  },
  combust: {
    icon: '🔥',
    title: 'Combust',
    body: 'At the end of your turn, lose 1 HP and deal X damage to ALL enemies.',
    accent: '#ff7849',
  },
  berserk: {
    icon: '⚡',
    title: 'Berserk',
    body: 'At the start of your turn, gain X additional Energy.',
    accent: '#f2c14e',
  },
  choked: {
    icon: '☠',
    title: 'Choked',
    body: 'Whenever you play a card this turn, this enemy loses X HP.',
    accent: '#9be564',
  },
  fan_of_knives: {
    icon: '🗡',
    title: 'Fan of Knives',
    body: 'All Shivs now strike ALL living enemies.',
    accent: '#63d297',
  },
  tesla_coil: {
    icon: '⚡',
    title: 'Tesla Coil',
    body: 'At the start of your turn, Channel X Lightning orb(s).',
    accent: '#7cd4ff',
  },
};

export const STANCE_GLOSSARY: Record<Exclude<StanceId, 'none'>, GlossaryEntry> = {
  wrath: {
    icon: '🔥',
    title: 'Wrath Stance',
    body: 'Deal 2× attack damage — and TAKE 2× attack damage from enemies!',
    accent: '#ff5c5c',
  },
  calm: {
    icon: '🕊',
    title: 'Calm Stance',
    body: 'When you exit Calm into another stance, immediately gain +2 Energy.',
    accent: '#4ecdc4',
  },
  penance: {
    icon: '⚖',
    title: 'Penance Stance',
    body: 'Gain +2 Block every time you play a card.',
    accent: '#f2c14e',
  },
  divinity: {
    icon: '☀',
    title: 'Divinity Stance',
    body: 'Deal 3× attack damage and gained +3 Energy! Exits at end of turn.',
    accent: '#ffe27a',
  },
};

export const KEYWORD_GLOSSARY: Record<string, GlossaryEntry> = {
  Exhaust: {
    icon: '💨',
    title: 'Exhaust',
    body: 'Removed into your Exhaust Pile until combat ends.',
    accent: '#c084fc',
  },
  Retain: {
    icon: '📌',
    title: 'Retain',
    body: 'Stays in your hand at the end of your turn.',
    accent: '#7cd4ff',
  },
  Ethereal: {
    icon: '👻',
    title: 'Ethereal',
    body: 'Exhausts automatically if still in hand at end of turn.',
    accent: '#9b72ff',
  },
  Innate: {
    icon: '✦',
    title: 'Innate',
    body: 'Always starts in your Turn 1 opening hand.',
    accent: '#f2c14e',
  },
};

/** Extract relevant keyword/status/stance glossary entries for a focused card. */
export function getCardKeywords(def: CardDef): GlossaryEntry[] {
  const found: GlossaryEntry[] = [];
  const seen = new Set<string>();
  const add = (entry: GlossaryEntry | undefined, sigilKey?: string) => {
    if (entry && !seen.has(entry.title)) {
      seen.add(entry.title);
      found.push(sigilKey ? { ...entry, sigilKey } : entry);
    }
  };
  if (def.exhaust) add(KEYWORD_GLOSSARY.Exhaust, 'exhaust');
  if (def.retain) add(KEYWORD_GLOSSARY.Retain, 'retain');
  if (def.ethereal) add(KEYWORD_GLOSSARY.Ethereal, 'ethereal');
  if (def.innate) add(KEYWORD_GLOSSARY.Innate, 'innate');

  const scanSteps = (steps: CardDef['effects']) => {
    for (const step of steps) {
      if (
        step.kind === 'apply_status' ||
        step.kind === 'double_status' ||
        step.kind === 'damage_per_status' ||
        step.kind === 'damage_if_status' ||
        step.kind === 'apply_status_random_bounces'
      ) {
        add(STATUS_GLOSSARY[step.status], step.status);
      } else if (step.kind === 'temp_strength_down') {
        add(STATUS_GLOSSARY.strength, 'strength');
      } else if (step.kind === 'set_stance' && step.stance !== 'none') {
        add(STANCE_GLOSSARY[step.stance], step.stance);
      } else if ('then' in step && Array.isArray(step.then)) {
        scanSteps(step.then);
        if ('elseSteps' in step && Array.isArray(step.elseSteps)) {
          scanSteps(step.elseSteps);
        }
      }
    }
  };
  scanSteps(def.effects);
  return found.slice(0, 3);
}

export function describeEnemyIntent(
  enemyName: string,
  intent: EnemyIntent,
  dmgPreview: { base: number; effective: number; hits: number } | null,
): GlossaryEntry {
  const parts: string[] = [];
  if (dmgPreview) {
    const hitStr =
      dmgPreview.hits > 1
        ? `${dmgPreview.effective} × ${dmgPreview.hits} (${dmgPreview.effective * dmgPreview.hits} total)`
        : `${dmgPreview.effective}`;
    const modNote =
      dmgPreview.effective < dmgPreview.base
        ? ` (reduced from ${dmgPreview.base} by Weak)`
        : dmgPreview.effective > dmgPreview.base
          ? ` (boosted from ${dmgPreview.base})`
          : '';
    parts.push(`Deals ${hitStr} attack damage${modNote}.`);
  }
  if (intent.block) {
    parts.push(`Gains ${intent.block} Block.`);
  }
  if (intent.status && intent.statusAmount) {
    const sInfo = STATUS_GLOSSARY[intent.status];
    parts.push(`Inflicts ${intent.statusAmount} ${sInfo?.title ?? intent.status} (${sInfo?.body ?? ''})`);
  }
  if (intent.selfStatus && intent.selfStatusAmount) {
    const sInfo = STATUS_GLOSSARY[intent.selfStatus];
    parts.push(`Gains ${intent.selfStatusAmount} ${sInfo?.title ?? intent.selfStatus}.`);
  }
  return {
    title: `${enemyName} — ${intent.label}`,
    body: parts.join(' '),
    accent: dmgPreview ? '#ff6b6b' : '#7cd4ff',
  };
}
