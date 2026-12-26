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
  const frameSrc = getCardFrameArt(r.type);

  const cls = [
    'game-card',
    'illustrated-card',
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
      aria-disabled={!playable || r.unplayable}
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
      <div className={`illus-title ${r.upgrades > 0 ? 'upgraded' : ''}`}>{r.name}</div>

      {/* Type label nestled inside the painted metallic center plaque */}
      <div className="illus-type-label">
        <span>{footerOverride ?? r.type}</span>
        {tagHint && <span className="illus-tag-hint">{tagHint}</span>}
      </div>

      {/* Description ink nestled cleanly inside the painted weathered parchment scroll */}
      <div className="illus-desc">
        <span className="card-desc-text">{renderColoredDescription(descText, liveMetrics)}</span>
      </div>
    </button>
  );
}
