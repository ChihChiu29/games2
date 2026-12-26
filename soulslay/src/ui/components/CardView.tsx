import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { resolveCard } from '../../engine/cards';
import type { LiveCardMetrics } from '../../engine/combat';
import type { CardDef, CardInstance } from '../../engine/types';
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

function renderColoredDescription(text: string, metrics?: LiveCardMetrics): ReactNode {
  if (!metrics) return text;
  const parts: Array<{ match: number; kind: 'boost' | 'nerf' }> = [];
  if (
    metrics.liveDamage !== undefined &&
    metrics.baseDamage !== undefined &&
    metrics.liveDamage !== metrics.baseDamage
  ) {
    parts.push({
      match: metrics.liveDamage,
      kind: metrics.liveDamage > metrics.baseDamage ? 'boost' : 'nerf',
    });
  }
  if (
    metrics.liveBlock !== undefined &&
    metrics.baseBlock !== undefined &&
    metrics.liveBlock !== metrics.baseBlock
  ) {
    parts.push({
      match: metrics.liveBlock,
      kind: metrics.liveBlock > metrics.baseBlock ? 'boost' : 'nerf',
    });
  }
  if (parts.length === 0) return text;

  const first = parts[0];
  const re = new RegExp(`(\\b${first.match}\\b)`);
  const split = text.split(re);
  let replaced = false;
  return split.map((seg, i) => {
    if (!replaced && seg === String(first.match)) {
      replaced = true;
      return (
        <span key={i} className={first.kind === 'boost' ? 'num-boost' : 'num-nerf'}>
          {seg}
        </span>
      );
    }
    return seg;
  });
}

export function CardView({
  card,
  def,
  playable = true,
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
  const artSrc = getCardArt(r.defId, r.archetype, r.type);
  const cls = [
    'game-card',
    `type-${r.type}`,
    `arch-${r.archetype}`,
    `rarity-${r.rarity}`,
    r.upgrades > 0 ? 'card-upgraded-sheen' : '',
    playable && !r.unplayable ? 'playable' : 'unplayable',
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
  const tagHint = r.exhaust
    ? 'EXH'
    : r.retain
      ? 'RET'
      : r.maxUpgrades > 1
        ? `+${r.maxUpgrades}`
        : '';

  return (
    <button
      type="button"
      className={cls}
      style={mergedStyle}
      onClick={onClick}
      onPointerDown={onPointerDown}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      disabled={(!onClick && !onPointerDown) || (!playable && !footerOverride)}
      data-testid={`card-${r.defId}`}
    >
      {!r.unplayable && <span className="card-cost">{r.isXCost ? 'X' : r.cost}</span>}
      <div className="card-banner">
        <div className={`card-title ${r.upgrades > 0 ? 'upgraded' : ''}`}>{r.name}</div>
      </div>

      {/* Distinct StS-style art frame shape per card type (Attack / Skill / Power / Curse) */}
      <div className={`card-art-frame frame-${r.type}`}>
        <img src={artSrc} alt={r.name} className="card-art-img" draggable={false} />
        <span className={`rarity-gem gem-${r.rarity}`} />
      </div>

      {/* StS-style centered metallic type plaque overlapping bottom of art frame */}
      <div className={`card-type-plaque plaque-${r.type}`}>
        <span>{footerOverride ?? r.type}</span>
        {tagHint && <span className="card-tag-hint">{tagHint}</span>}
      </div>

      <div className="card-desc">
        <span className="card-desc-text">{renderColoredDescription(descText, liveMetrics)}</span>
      </div>
    </button>
  );
}
