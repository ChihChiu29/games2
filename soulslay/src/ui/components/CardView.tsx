import { resolveCard } from '../../engine/cards';
import type { CardDef, CardInstance } from '../../engine/types';

interface CardViewProps {
  card: CardInstance;
  def: CardDef;
  playable?: boolean;
  selected?: boolean;
  onClick?: () => void;
  footerOverride?: string;
  descriptionOverride?: string;
}

export function CardView({
  card,
  def,
  playable = true,
  selected = false,
  onClick,
  footerOverride,
  descriptionOverride,
}: CardViewProps) {
  const r = resolveCard(card, def);
  const cls = [
    'game-card',
    `type-${r.type}`,
    playable && !r.unplayable ? 'playable' : 'unplayable',
    selected ? 'selected' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type="button"
      className={cls}
      onClick={onClick}
      disabled={!onClick || (!playable && !footerOverride)}
      data-testid={`card-${r.defId}`}
    >
      {!r.unplayable && <span className="card-cost">{r.cost}</span>}
      <div className={`card-title ${r.upgrades > 0 ? 'upgraded' : ''}`}>{r.name}</div>
      <div className="card-glyph">{r.artGlyph}</div>
      <div className="card-desc">{descriptionOverride ?? r.description}</div>
      <div className="card-footer">
        <span>{footerOverride ?? r.type}</span>
        <span>{r.rarity}</span>
      </div>
    </button>
  );
}
