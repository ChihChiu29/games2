import type { EnemyIntent, StanceId, StatusId } from '../engine/types';

export interface GlossaryEntry {
  title: string;
  body: string;
  accent?: string;
}

export const STATUS_GLOSSARY: Record<StatusId, GlossaryEntry> = {
  strength: {
    title: 'Strength',
    body: 'Increases attack damage dealt by +X per hit.',
    accent: '#d97736',
  },
  dexterity: {
    title: 'Dexterity',
    body: 'Increases Block gained from cards by +X.',
    accent: '#5fa8e8',
  },
  weak: {
    title: 'Weak',
    body: 'Attack damage dealt is reduced by 25%. Decrements by 1 at end of turn.',
    accent: '#4ecdc4',
  },
  vulnerable: {
    title: 'Vulnerable',
    body: 'Takes 50% more attack damage. Decrements by 1 at end of round.',
    accent: '#ff6b6b',
  },
  frail: {
    title: 'Frail',
    body: 'Block gained from cards is reduced by 25%. Decrements by 1 at end of turn.',
    accent: '#c084fc',
  },
  poison: {
    title: 'Poison',
    body: 'Loses X HP at the start of turn (ignores Block), then decrements by 1. Player Poison is reduced by Ward.',
    accent: '#5eb857',
  },
  bleed: {
    title: 'Bleed',
    body: 'Loses X HP at the start of turn (ignores Block), then halves. Player Bleed is reduced by Ward.',
    accent: '#d64545',
  },
  doom: {
    title: 'Doom',
    body: 'Never decays. If an enemy’s Doom ≥ its remaining HP, it is instantly executed!',
    accent: '#9b72ff',
  },
  thorns: {
    title: 'Thorns',
    body: 'Deals X damage back whenever hit by an unblocked enemy attack.',
    accent: '#e8a848',
  },
  ritual: {
    title: 'Ritual',
    body: 'Grants +X Strength at the start of every turn (Turn 2+).',
    accent: '#f2c14e',
  },
  metallicize: {
    title: 'Metallicize',
    body: 'Automatically grants +X Block at the end of your turn.',
    accent: '#7cd4ff',
  },
  regen: {
    title: 'Regen',
    body: 'Heals X HP at the start of turn, then decrements by 1.',
    accent: '#7ef0b8',
  },
};

export const STANCE_GLOSSARY: Record<Exclude<StanceId, 'none'>, GlossaryEntry> = {
  wrath: {
    title: 'Wrath Stance',
    body: 'Deal 2× attack damage — and TAKE 2× attack damage from enemies!',
    accent: '#ff5c5c',
  },
  calm: {
    title: 'Calm Stance',
    body: 'When you exit Calm into another stance, immediately gain +2 Energy.',
    accent: '#4ecdc4',
  },
  penance: {
    title: 'Penance Stance',
    body: 'Gain +2 Block every time you play a card.',
    accent: '#f2c14e',
  },
};

export const KEYWORD_GLOSSARY: Record<string, GlossaryEntry> = {
  Exhaust: {
    title: 'Exhaust',
    body: 'Removed from play into your Exhaust Pile until the end of combat.',
    accent: '#c084fc',
  },
  Retain: {
    title: 'Retain',
    body: 'Not discarded at the end of your turn — stays in your hand.',
    accent: '#7cd4ff',
  },
  Ethereal: {
    title: 'Ethereal',
    body: 'If still in hand at end of turn, this card Exhausts automatically.',
    accent: '#9b72ff',
  },
  Innate: {
    title: 'Innate',
    body: 'Always starts in your opening Turn 1 hand.',
    accent: '#f2c14e',
  },
};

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
