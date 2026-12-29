import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { resolveCard } from '../../engine/cards';
import type { LiveCardMetrics } from '../../engine/combat';
import type { CardDef, CardInstance, CardType } from '../../engine/types';
import { getCardArt } from '../artMap';

interface CardViewProps {
  card: CardInstance;
  def: CardDef;
  playable?: boolean;
  selected?: boolean;
  dragging?: boolean;
  drawIndex?: number;
  style?: CSSProperties;
  onClick?: () => void;
  onPointerDown?: (e: ReactPointerEvent<HTMLButtonElement>) => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  footerOverride?: string;
  descriptionOverride?: string;
  liveMetrics?: LiveCardMetrics;
}

function getCardFrameArt(type: CardType): string {
  switch (type) {
    case 'attack':
      return './art/card_frame_attack.webp';
    case 'skill':
      return './art/card_frame_skill.webp';
    case 'power':
      return './art/card_frame_power.webp';
    default:
      return './art/card_frame_curse.webp';
  }
}

export interface DescriptionSegment {
  text: string;
  kind?: 'boost' | 'nerf';
}

/**
 * Context-aware tokenizer that highlights live Damage, Block, and Heal numbers
 * (strictly next to "damage"/"dmg", "Block", or "HP") without mis-coloring unrelated counts.
 */
export function tokenizeCardDescription(
  text: string,
  metrics?: LiveCardMetrics,
): DescriptionSegment[] {
  if (!metrics) return [{ text }];

  const dmgKind: 'boost' | 'nerf' | null =
    metrics.liveDamage !== undefined &&
    metrics.baseDamage !== undefined &&
    metrics.liveDamage !== metrics.baseDamage
      ? metrics.liveDamage > metrics.baseDamage
        ? 'boost'
        : 'nerf'
      : null;

  const blkKind: 'boost' | 'nerf' | null =
    metrics.liveBlock !== undefined &&
    metrics.baseBlock !== undefined &&
    metrics.liveBlock !== metrics.baseBlock
      ? metrics.liveBlock > metrics.baseBlock
        ? 'boost'
        : 'nerf'
      : null;

  const healKind: 'boost' | 'nerf' | null =
    metrics.liveHeal !== undefined &&
    metrics.baseHeal !== undefined &&
    metrics.liveHeal !== metrics.baseHeal
      ? metrics.liveHeal > metrics.baseHeal
        ? 'boost'
        : 'nerf'
      : null;

  if (!dmgKind && !blkKind && !healKind) return [{ text }];

  const patterns: string[] = [];
  if (dmgKind && metrics.liveDamage !== undefined) {
    patterns.push(`(?<dmg>\\b${metrics.liveDamage}\\b)(?=\\s+(?:(?:arcane|unblockable)\\s+)?(?:damage|dmg)\\b)`);
  }
  if (blkKind && metrics.liveBlock !== undefined) {
    patterns.push(`(?<blk>\\b${metrics.liveBlock}\\b)(?=\\s+(?:additional\\s+)?Block\\b)`);
  }
  if (healKind && metrics.liveHeal !== undefined) {
    patterns.push(`(?<heal>\\b${metrics.liveHeal}\\b)(?=\\s+HP\\b)`);
  }
  if (patterns.length === 0) return [{ text }];

  const re = new RegExp(patterns.join('|'), 'g');
  const out: DescriptionSegment[] = [];
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > lastIdx) {
      out.push({ text: text.slice(lastIdx, m.index) });
    }
    const kind =
      m.groups?.dmg !== undefined
        ? dmgKind!
        : m.groups?.blk !== undefined
          ? blkKind!
          : healKind!;
    out.push({ text: m[0], kind });
    lastIdx = m.index + m[0].length;
  }
  if (lastIdx < text.length) {
    out.push({ text: text.slice(lastIdx) });
  }
  return out.length > 0 ? out : [{ text }];
}

export function getCardTagHints(r: ReturnType<typeof resolveCard>): string[] {
  const tags: string[] = [];
  if (r.innate) tags.push('INN');
  if (r.ethereal) tags.push('ETH');
  if (r.retain) tags.push('RET');
  if (r.sly) tags.push('SLY');
  if (r.exhaust) tags.push('EXH');
  if (r.maxUpgrades > 1) tags.push(`+${r.maxUpgrades}`);
  if (r.ancientEmpowered) tags.push('ANC');
  return tags;
}

/**
 * Scales down long card titles (>= 15 chars, e.g. upgraded "+" names)
 * so they fit inside the painted top ribbon without ellipsis truncation.
 */
export function getCardTitleSizeClass(name: string): string {
  if (name.length >= 18) return 'title-xlong';
  if (name.length >= 15) return 'title-long';
  return '';
}

/**
 * Scales down longer card descriptions so all copy fits cleanly inside the
 * weathered parchment scroll without clipping or colliding with the plaque tip.
 */
export function getCardDescSizeClass(desc: string): string {
  if (desc.length > 95) return 'desc-xlong';
  if (desc.length > 75) return 'desc-long';
  if (desc.length > 55) return 'desc-med';
  return '';
}

/**
 * Scales down long footerOverride labels (e.g. "Added to Deck", "Upgraded!")
 * so they stay inside the painted metallic type plaque.
 */
export function getCardTypeLabelSizeClass(label: string): string {
  if (label.length >= 10) return 'label-xlong';
  if (label.length >= 7) return 'label-long';
  return '';
}

function renderColoredDescription(text: string, metrics?: LiveCardMetrics): ReactNode {
  const segments = tokenizeCardDescription(text, metrics);
  if (segments.length === 1 && !segments[0].kind) return text;
  return segments.map((seg, i) =>
    seg.kind ? (
      <span key={i} className={seg.kind === 'boost' ? 'num-boost' : 'num-nerf'}>
        {seg.text}
      </span>
    ) : (
      seg.text
    ),
  );
}

export function CardView({
  card,
  def,
  playable,
  selected = false,
  dragging = false,
  drawIndex,
  style,
  onClick,
  onPointerDown,
  onMouseEnter,
  onMouseLeave,
  footerOverride,
  descriptionOverride,
  liveMetrics,
}: CardViewProps) {
  const r = resolveCard(card, def);
  const isPlayable = playable !== undefined ? playable : !r.unplayable;
  const artSrc = getCardArt(r.defId, r.archetype, r.type);
  const frameSrc = getCardFrameArt(r.type);

  const cls = [
    'game-card',
    'illustrated-card',
    `type-${r.type}`,
    `arch-${r.archetype}`,
    `rarity-${r.rarity}`,
    r.upgrades > 0 ? 'card-upgraded-sheen' : '',
    isPlayable ? 'playable' : 'unplayable',
    selected ? 'selected' : '',
    dragging ? 'dragging' : '',
    drawIndex !== undefined ? 'card-draw-in' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const mergedStyle: CSSProperties = {
    ...style,
    ...(drawIndex !== undefined
      ? ({ '--draw-delay': `${Math.min(drawIndex, 8) * 40}ms` } as CSSProperties)
      : {}),
  };

  const descText = liveMetrics?.description ?? descriptionOverride ?? r.description;
  const tagHint = getCardTagHints(r).join('·');
  const titleSizeCls = getCardTitleSizeClass(r.name);
  const descSizeCls = getCardDescSizeClass(descText);
  const typeText = footerOverride ?? r.type;
  const typeSizeCls = getCardTypeLabelSizeClass(typeText);

  return (
    <button
      type="button"
      className={cls}
      style={mergedStyle}
      onClick={onClick}
      onPointerDown={onPointerDown}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      aria-disabled={!isPlayable}
      disabled={!onClick && !onPointerDown && !onMouseEnter}
      data-testid={`card-${r.defId}`}
    >
      {/* Layer 1: Full-bleed card artwork peeking directly through the hand-painted frame window */}
      <div className="illus-art-well">
        <img src={artSrc} alt={r.name} className="illus-art-img" draggable={false} />
      </div>

      {/* Layer 2: Hand-painted sculpted physical game card frame (ZERO CSS boxes!) */}
      <img src={frameSrc} alt="" className="illus-frame-img" draggable={false} aria-hidden="true" />

      {/* Layer 3: Sculpted hand-painted Energy Gem Medallion (+ Star Cost Crest for Regent Star cards!) */}
      {!r.unplayable && (
        <span className="illus-cost-gem">
          <img
            src="./art/card_energy_orb.webp"
            alt=""
            className="illus-cost-orb-img"
            draggable={false}
            aria-hidden="true"
          />
          <span
            className={`illus-cost-num ${
              !r.isXCost && liveMetrics?.liveCost !== undefined && liveMetrics.liveCost < r.cost
                ? 'num-boost'
                : !r.isXCost && liveMetrics?.liveCost !== undefined && liveMetrics.liveCost > r.cost
                  ? 'num-nerf'
                  : ''
            }`}
          >
            {r.isXCost ? 'X' : (liveMetrics?.liveCost ?? r.cost)}
          </span>
        </span>
      )}
      {!r.unplayable && r.starCost > 0 && (
        <span className="illus-star-cost" title={`Costs ${r.starCost} Stars`}>
          ★{r.starCost}
        </span>
      )}

      {/* Title nestled inside the painted curved ribbon banner */}
      <div className={['illus-title', r.upgrades > 0 ? 'upgraded' : '', titleSizeCls].filter(Boolean).join(' ')}>
        {r.name}
      </div>

      {/* Type label centered strictly inside the painted metallic center plaque */}
      <div className={['illus-type-label', typeSizeCls].filter(Boolean).join(' ')}>
        <span>{typeText}</span>
      </div>

      {/* Description ink nestled cleanly inside the painted weathered parchment scroll */}
      <div className={['illus-desc', descSizeCls].filter(Boolean).join(' ')}>
        <span className="card-desc-text">{renderColoredDescription(descText, liveMetrics)}</span>
      </div>

      {/* Compact keyword/upgrade pill tucked cleanly on the bottom rim below the parchment */}
      {tagHint && <div className="illus-tag-hint">{tagHint}</div>}
    </button>
  );
}
