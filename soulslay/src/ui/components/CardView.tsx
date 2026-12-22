import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { resolveCard } from '../../engine/cards';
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
  footerOverride?: string;
  descriptionOverride?: string;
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
  footerOverride,
  descriptionOverride,
}: CardViewProps) {
  const r = resolveCard(card, def);
  const artSrc = getCardArt(r.defId, r.archetype, r.type);
  const cls = [
    'game-card',
    `type-${r.type}`,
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

  const tagHint = r.exhaust
    ? 'Exhaust'
    : r.retain
      ? 'Retain'
      : r.maxUpgrades > 1
        ? `+${r.maxUpgrades} Max`
        : '';

  return (
    <button
      type="button"
      className={cls}
      style={mergedStyle}
      onClick={onClick}
      onPointerDown={onPointerDown}
      disabled={(!onClick && !onPointerDown) || (!playable && !footerOverride)}
      data-testid={`card-${r.defId}`}
    >
      {!r.unplayable && <span className="card-cost">{r.cost}</span>}
      <div className={`card-title ${r.upgrades > 0 ? 'upgraded' : ''}`}>{r.name}</div>
      <div className="card-art-frame">
        <img src={artSrc} alt={r.name} className="card-art-img" draggable={false} />
        <span className={`rarity-gem gem-${r.rarity}`} />
      </div>
      <div className="card-desc">{descriptionOverride ?? r.description}</div>
      <div className="card-footer">
        <span>{footerOverride ?? r.type}</span>
        {tagHint && <span className="card-tag-hint">{tagHint}</span>}
      </div>
    </button>
  );
}
