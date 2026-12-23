import type { CardDef, EnemyIntent, StanceId, StatusId } from '../engine/types';

export interface GlossaryEntry {
  title: string;
  body: string;
  icon?: string;
  accent?: string;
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
    body: 'Never decays. If an enemy’s Doom ≥ its remaining HP, it is instantly executed!',
    accent: '#9b72ff',
  },
  thorns: {
    icon: '🌵',
    title: 'Thorns',
    body: 'Deals X damage back whenever hit by an unblocked enemy attack.',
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
  const add = (entry?: GlossaryEntry) => {
    if (entry && !seen.has(entry.title)) {
      seen.add(entry.title);
      found.push(entry);
    }
  };
  if (def.exhaust) add(KEYWORD_GLOSSARY.Exhaust);
  if (def.retain) add(KEYWORD_GLOSSARY.Retain);
  if (def.ethereal) add(KEYWORD_GLOSSARY.Ethereal);
  if (def.innate) add(KEYWORD_GLOSSARY.Innate);

  for (const step of def.effects) {
    if (step.kind === 'apply_status' || step.kind === 'double_status' || step.kind === 'damage_per_status') {
      add(STATUS_GLOSSARY[step.status]);
    } else if (step.kind === 'set_stance' && step.stance !== 'none') {
      add(STANCE_GLOSSARY[step.stance]);
    }
  }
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
