import { describe, expect, it } from 'vitest';
import { CARDS } from '../data/cards';
import { RELICS } from '../data/relics';
import { formatRelicDescription } from '../engine/relics';
import { getCardKeywords, getRelicKeywords } from '../ui/glossary';

const AUDITED_KEYWORDS: Array<{ pattern: RegExp; expectedTitleMatch: RegExp }> = [
  { pattern: /\bBuffer\b/i, expectedTitleMatch: /buffer/i },
  { pattern: /\bArtifact\b/i, expectedTitleMatch: /artifact/i },
  { pattern: /\bPlated Armor\b/i, expectedTitleMatch: /plated armor/i },
  { pattern: /\b(Metallicize|Ironclad Skin)\b/i, expectedTitleMatch: /ironclad skin/i },
  { pattern: /\bThorns\b/i, expectedTitleMatch: /thorns/i },
  { pattern: /\bIntangible\b/i, expectedTitleMatch: /intangible/i },
  { pattern: /\bConfused\b/i, expectedTitleMatch: /confused/i },
  { pattern: /\bRegen\b/i, expectedTitleMatch: /regen/i },
  { pattern: /\bFocus\b/i, expectedTitleMatch: /focus/i },
  { pattern: /\b(Mantra|Canticle)\b/i, expectedTitleMatch: /canticle/i },
  { pattern: /\bDivinity\b/i, expectedTitleMatch: /divinity/i },
  { pattern: /\bCalm\b/i, expectedTitleMatch: /calm/i },
  { pattern: /\bWrath\b/i, expectedTitleMatch: /wrath/i },
  { pattern: /\bPenance\b/i, expectedTitleMatch: /penance/i },
  { pattern: /\bStrength\b/i, expectedTitleMatch: /strength/i },
  { pattern: /\bDexterity\b/i, expectedTitleMatch: /dexterity/i },
  { pattern: /\bVulnerable\b/i, expectedTitleMatch: /vulnerable/i },
  { pattern: /\bWeak\b/i, expectedTitleMatch: /weak/i },
  { pattern: /\bFrail\b/i, expectedTitleMatch: /frail/i },
  { pattern: /\bPoison\b/i, expectedTitleMatch: /poison/i },
  { pattern: /\bBleed\b/i, expectedTitleMatch: /bleed/i },
  { pattern: /\bDoom\b/i, expectedTitleMatch: /doom/i },
  { pattern: /\bMark\b/i, expectedTitleMatch: /mark/i },
  { pattern: /\b(Bone Armor|Marrow)\b/i, expectedTitleMatch: /marrow/i },
  { pattern: /\bExhaust(s|ed)?\b/i, expectedTitleMatch: /exhaust/i },
  { pattern: /\bRetain(s|ed)?\b/i, expectedTitleMatch: /retain/i },
  { pattern: /\bEthereal\b/i, expectedTitleMatch: /ethereal/i },
  { pattern: /\bInnate\b/i, expectedTitleMatch: /innate/i },
  { pattern: /\bUnplayable\b/i, expectedTitleMatch: /unplayable/i },
  { pattern: /\b(Sly|Sleight)\b/i, expectedTitleMatch: /sleight/i },
  { pattern: /\bScry\b/i, expectedTitleMatch: /scry/i },
  { pattern: /\b(Shivs?|Thrown Daggers?)\b/i, expectedTitleMatch: /thrown dagger/i },
  { pattern: /\bChannel(ed)?\b/i, expectedTitleMatch: /channel/i },
  { pattern: /\bLightning\b/i, expectedTitleMatch: /lightning/i },
  { pattern: /\bFrost\b/i, expectedTitleMatch: /frost/i },
  { pattern: /\bDark\b/i, expectedTitleMatch: /dark/i },
  { pattern: /\bStars?\b/i, expectedTitleMatch: /stars/i },
  { pattern: /\b(Sunforged Blade|Forge)\b/i, expectedTitleMatch: /sunforged/i },
  { pattern: /\bFatal\b/i, expectedTitleMatch: /fatal/i },
  { pattern: /\bMiracle(\(s\)|s)?\b/i, expectedTitleMatch: /miracle/i },
  { pattern: /\bInsight\b/i, expectedTitleMatch: /insight/i },
  { pattern: /\bWounds?\b/i, expectedTitleMatch: /wound/i },
  { pattern: /\bBurns?\b/i, expectedTitleMatch: /burn/i },
  { pattern: /\bVoid\b/i, expectedTitleMatch: /void/i },
  { pattern: /\bTransform(s|ed)?\b/i, expectedTitleMatch: /transform/i },
];

describe('Card & Relic Keyword Glossary Coverage Audit', () => {
  it('explains Buffer on Fossilized Helix relic', () => {
    const helix = RELICS.fossilized_helix;
    expect(helix).toBeDefined();
    const kws = getRelicKeywords(helix!, formatRelicDescription(helix!, 1));
    expect(kws.some((k) => k.title === 'Buffer' && /prevent/i.test(k.body))).toBe(true);
  });

  it('extracts glossary popups for EVERY audited keyword across ALL 131 relics', () => {
    const missing: string[] = [];
    for (const relic of Object.values(RELICS)) {
      const desc = formatRelicDescription(relic, 1);
      const kws = getRelicKeywords(relic, desc);
      for (const { pattern, expectedTitleMatch } of AUDITED_KEYWORDS) {
        if (pattern.test(desc)) {
          if (!kws.some((k) => expectedTitleMatch.test(k.title))) {
            missing.push(`Relic ${relic.id} (${relic.name}): missing ${pattern}`);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('extracts glossary popups for EVERY audited keyword across ALL cards', () => {
    const missing: string[] = [];
    for (const card of Object.values(CARDS)) {
      const kws = getCardKeywords(card);
      // Cards with >5 keywords cap at 5 entries; only flag missing if not capped
      if (kws.length >= 5) continue;
      for (const { pattern, expectedTitleMatch } of AUDITED_KEYWORDS) {
        if (pattern.test(card.description)) {
          if (!kws.some((k) => expectedTitleMatch.test(k.title))) {
            missing.push(`Card ${card.id} (${card.name}): missing ${pattern}`);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
