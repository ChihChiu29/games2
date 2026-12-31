import { useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { formatRelicDescription, getRelicLevel } from '../../engine/relics';
import type { CardDef, CardInstance, RelicDef } from '../../engine/types';
import { useCardInspect } from './CardInspectModal';
import { CardView } from './CardView';
import { RelicArtIcon } from './GameIcons';
import { rectFromElement, useHoverPreview } from './HoverPreview';
import { getRelicKeywords } from '../glossary';

export interface SpoilsRelicItem {
  key: string;
  def: RelicDef;
  copies: number;
  claimed?: boolean;
  interactive?: boolean;
  badgeText?: string;
  badgeGold?: boolean;
  statusNote?: string;
  statusNoteGold?: boolean;
  onClick?: () => void;
  testId?: string;
}

export interface SpoilsCardItem {
  key: string;
  card: CardInstance;
  def: CardDef;
  footerOverride?: string;
  playable?: boolean;
  onClick?: () => void;
  testId?: string;
}

/**
 * Graphical Soulsborne spectral soul-flame medallion for Spoils / Victory screens.
 * Mirrors the sun-ray + floating crest craft of SpoilsRelicShowcase so Souls feel
 * like a true physical dark-fantasy reward rather than plain text.
 */
export function SpoilsSoulEmblem({
  amount,
  prefix = '+',
  label = 'Souls',
  negative = false,
}: {
  amount: number | string;
  prefix?: string;
  label?: string;
  negative?: boolean;
}) {
  return (
    <div
      className={`spoils-token spoils-token-soul spoils-token-soul-hero spoils-soul-emblem ${negative ? 'is-negative' : ''}`}
      data-testid="spoils-soul-emblem"
    >
      <span className="spoils-soul-crest" aria-hidden="true">
        <span className="spoils-soul-rays" />
        <span className="spoils-soul-halo" />
        <svg
          className="spoils-soul-flame-svg"
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <radialGradient id="soulOuterGrad" cx="50%" cy="62%" r="54%">
              <stop offset="0%" stopColor="#e8fffd" />
              <stop offset="38%" stopColor="#6cf5ea" />
              <stop offset="76%" stopColor="#1ca8a8" />
              <stop offset="100%" stopColor="#0a4650" />
            </radialGradient>
            <radialGradient id="soulCoreGrad" cx="50%" cy="68%" r="48%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="55%" stopColor="#b8fff8" />
              <stop offset="100%" stopColor="#42dfd4" stopOpacity="0.2" />
            </radialGradient>
          </defs>
          {/* Subtle engraved arcane crescent filigree */}
          <path
            d="M12 36C12 47.2 21 55.5 32 55.5C43 55.5 52 47.2 52 36"
            stroke="#5dece2"
            strokeOpacity="0.45"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeDasharray="3 4"
          />
          {/* Floating spectral motes */}
          <circle cx="16" cy="21" r="1.8" fill="#a8fff7" opacity="0.85" />
          <circle cx="49" cy="24" r="1.5" fill="#7cf7ee" opacity="0.8" />
          <circle cx="44" cy="12" r="1.2" fill="#d4fffb" opacity="0.7" />
          <circle cx="22" cy="11" r="1.1" fill="#8cfaf0" opacity="0.65" />
          {/* Main dark-fantasy spectral soul flame */}
          <path
            d="M32 6C34.5 15.5 44.5 21.5 46.5 33C48.2 42.8 42 52.5 32 53.5C22 52.5 15.8 42.8 17.5 33C19.5 21.5 29.5 15.5 32 6Z"
            fill="url(#soulOuterGrad)"
            stroke="#062226"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Side wisps */}
          <path
            d="M21.5 44.5C16.5 40 15.5 32.5 18.5 26.5C19 31.5 21 34.5 24 37.5"
            fill="#4ce8dc"
            fillOpacity="0.55"
          />
          <path
            d="M42.5 44.5C47.5 40 48.5 32.5 45.5 26.5C45 31.5 43 34.5 40 37.5"
            fill="#4ce8dc"
            fillOpacity="0.55"
          />
          {/* Luminous inner soul core */}
          <path
            d="M32 19C33.8 25.5 39.5 30.2 39.8 37.2C40 43.2 36.6 48.2 32 48.8C27.4 48.2 24 43.2 24.2 37.2C24.5 30.2 30.2 25.5 32 19Z"
            fill="url(#soulCoreGrad)"
          />
          {/* Brilliant soul spark diamond */}
          <path
            d="M32 31L35.2 38.5L32 44.5L28.8 38.5L32 31Z"
            fill="#ffffff"
            opacity="0.92"
          />
        </svg>
      </span>
      <div className="spoils-soul-text">
        <span className="spoils-soul-amount">
          {prefix}
          {amount}
        </span>
        <span className="spoils-soul-label">{label}</span>
      </div>
    </div>
  );
}

export type EmblemBadgeKind = 'souls' | 'bloodstain' | 'level' | 'wins';

/**
 * Unified graphical emblem crest (rays + halo + sculpted SVG + bold counter + caption)
 * for Souls, Bloodstain, Level, and Battles Won across Reward, Event, Victory, and Death screens.
 */
export function EmblemBadge({
  kind,
  value,
  label,
  sublabel,
  testId,
}: {
  kind: EmblemBadgeKind;
  value: number | string;
  label: string;
  sublabel?: string;
  testId?: string;
}) {
  if (kind === 'souls') {
    return <SpoilsSoulEmblem amount={value} prefix="" label={label} />;
  }

  const toneClass =
    kind === 'bloodstain' ? 'emblem-crimson' : kind === 'wins' ? 'emblem-ember' : 'emblem-gold';

  return (
    <div
      className={`spoils-token spoils-soul-emblem spoils-emblem-badge ${toneClass}`}
      data-testid={testId ?? `emblem-badge-${kind}`}
    >
      <span className="spoils-soul-crest" aria-hidden="true">
        <span className="spoils-soul-rays" />
        <span className="spoils-soul-halo" />
        {kind === 'bloodstain' && (
          <svg className="spoils-soul-flame-svg" viewBox="0 0 64 64" fill="none">
            <defs>
              <radialGradient id="bloodDropGrad" cx="46%" cy="56%" r="54%">
                <stop offset="0%" stopColor="#ff9b9b" />
                <stop offset="42%" stopColor="#d92b2b" />
                <stop offset="85%" stopColor="#6e0c0c" />
                <stop offset="100%" stopColor="#2c0404" />
              </radialGradient>
            </defs>
            <path
              d="M32 7C36.5 17 48 26.5 48 38.5C48 47.6 40.8 55 32 55C23.2 55 16 47.6 16 38.5C16 26.5 27.5 17 32 7Z"
              fill="url(#bloodDropGrad)"
              stroke="#1e0303"
              strokeWidth="2.4"
            />
            <path
              d="M27 32C25 36.5 25.5 42.5 29.5 46"
              stroke="#ffc2c2"
              strokeWidth="2.4"
              strokeLinecap="round"
              opacity="0.72"
            />
            <circle cx="22" cy="21" r="1.6" fill="#ff7878" opacity="0.75" />
            <circle cx="44" cy="18" r="1.3" fill="#ff9e9e" opacity="0.7" />
          </svg>
        )}
        {kind === 'level' && (
          <svg className="spoils-soul-flame-svg" viewBox="0 0 64 64" fill="none">
            <defs>
              <linearGradient id="crownGoldGrad" x1="12" y1="14" x2="52" y2="52" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#fff3b8" />
                <stop offset="48%" stopColor="#f2c14e" />
                <stop offset="100%" stopColor="#9e6718" />
              </linearGradient>
            </defs>
            <path
              d="M11 45L14 21L25 31L32 14L39 31L50 21L53 45H11Z"
              fill="url(#crownGoldGrad)"
              stroke="#241506"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <rect x="12" y="46" width="40" height="6" rx="2" fill="#d49b38" stroke="#241506" strokeWidth="2" />
            <circle cx="32" cy="36" r="3.2" fill="#fff7d6" />
          </svg>
        )}
        {kind === 'wins' && (
          <svg className="spoils-soul-flame-svg" viewBox="0 0 64 64" fill="none">
            <defs>
              <linearGradient id="bladeGrad" x1="12" y1="12" x2="52" y2="52" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#fff2df" />
                <stop offset="50%" stopColor="#e88a4c" />
                <stop offset="100%" stopColor="#8c3214" />
              </linearGradient>
            </defs>
            <path
              d="M15 13L47 45M49 13L17 45"
              stroke="url(#bladeGrad)"
              strokeWidth="5.2"
              strokeLinecap="round"
            />
            <path
              d="M15 41L23 49M49 41L41 49"
              stroke="#f2c14e"
              strokeWidth="3.6"
              strokeLinecap="round"
            />
            <circle cx="32" cy="30" r="4" fill="#ffe29a" stroke="#2a1208" strokeWidth="1.8" />
          </svg>
        )}
      </span>
      <div className="spoils-soul-text">
        <span className="spoils-soul-amount">{value}</span>
        <span className="spoils-soul-label">{label}</span>
        {sublabel && <span className="spoils-emblem-sublabel">{sublabel}</span>}
      </div>
    </div>
  );
}

export function SpoilsRelicShowcase({
  item,
}: {
  item: SpoilsRelicItem;
}) {
  const hoverPreview = useHoverPreview();
  const { playerProgress } = useCardInspect();
  const isInteractive = Boolean(item.interactive && item.onClick && !item.claimed);
  const lvl = getRelicLevel(item.copies);
  const desc = formatRelicDescription(item.def, item.copies, playerProgress);
  const relicKeywords = getRelicKeywords(item.def, desc);
  const hoverId = `spoils-relic-${item.key}`;

  const handleMouseEnter = (e: ReactMouseEvent<HTMLElement>) => {
    if (relicKeywords.length === 0) return;
    hoverPreview.show({
      id: hoverId,
      rect: rectFromElement(e.currentTarget),
      items: relicKeywords.map((entry) => ({ kind: 'glossary', entry })),
    });
  };
  const handleMouseLeave = () => {
    if (relicKeywords.length > 0) hoverPreview.hide(hoverId);
  };

  const content = (
    <>
      <span className="spoils-relic-crest">
        <span className="spoils-relic-rays" aria-hidden="true" />
        <span className="spoils-relic-halo" aria-hidden="true" />
        <RelicArtIcon defId={item.def.id} size={78} className="spoils-relic-art" />
      </span>
      <div className="spoils-relic-info">
        <div className="spoils-relic-name">
          <span>{item.def.name}</span>
          {item.badgeText && (
            <span
              className="spoils-relic-merge"
              style={item.badgeGold ? { color: 'var(--gold)' } : undefined}
            >
              {item.badgeText}
            </span>
          )}
          {!item.badgeText && item.interactive && !item.claimed && (
            <span className="spoils-relic-claim-cue">✦ Claim</span>
          )}
          {item.interactive && item.claimed && (
            <span className="spoils-relic-claimed-tag">✓ Claimed</span>
          )}
          {!item.interactive && (
            <span className="spoils-relic-rank-tag">
              {item.def.nonScalable ? 'Relic' : `Lv.${lvl}`}
            </span>
          )}
        </div>
        <div className="spoils-relic-desc">
          {desc}
        </div>
        {item.statusNote && (
          <div
            className="spoils-relic-merge"
            style={item.statusNoteGold ? { color: 'var(--gold)' } : undefined}
          >
            {item.statusNote}
          </div>
        )}
      </div>
    </>
  );

  if (item.interactive) {
    return (
      <button
        type="button"
        className={`spoils-relic-medallion ${item.claimed ? 'claimed' : 'unclaimed'}`}
        disabled={!isInteractive}
        onClick={() => {
          handleMouseLeave();
          item.onClick?.();
        }}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        data-testid={item.testId}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className="spoils-relic-medallion is-showcase"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      data-testid={item.testId}
    >
      {content}
    </div>
  );
}

export function SpoilsCardShowcase({
  prompt,
  cards,
  fanned = true,
}: {
  prompt?: string;
  cards: SpoilsCardItem[];
  fanned?: boolean;
}) {
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const lastPointerTypeRef = useRef<string | null>(null);

  if (cards.length === 0) return null;
  const mid = (cards.length - 1) / 2;

  const isTouchMode = () => {
    if (lastPointerTypeRef.current === 'touch') return true;
    if (lastPointerTypeRef.current === 'mouse') return false;
    return typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;
  };

  return (
    <div className="spoils-cards-wrap">
      {prompt && <div className="spoils-cards-prompt">{prompt}</div>}
      <div className={`spoils-card-fan ${fanned ? '' : 'is-flat'}`}>
        {cards.map((item, idx) => {
          const rel = fanned ? idx - mid : 0;
          const isPending = pendingKey === item.key;
          return (
            <div
              key={item.key}
              className={`spoils-card-slot ${isPending ? 'is-pending' : ''}`}
              data-testid={item.testId}
              style={
                fanned
                  ? ({
                      '--fan-rot': `${rel * 3.4}deg`,
                      '--fan-drop': `${Math.round(rel * rel * 5)}px`,
                    } as CSSProperties)
                  : undefined
              }
            >
              <CardView
                card={item.card}
                def={item.def}
                playable={item.playable}
                selected={isPending}
                footerOverride={isPending ? 'Tap again to take' : item.footerOverride}
                onPointerDown={(e) => {
                  lastPointerTypeRef.current = e.pointerType;
                }}
                onClick={() => {
                  if (!item.onClick) return;
                  if (isTouchMode()) {
                    if (pendingKey !== item.key) {
                      setPendingKey(item.key);
                      return;
                    }
                    setPendingKey(null);
                  }
                  item.onClick();
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SpoilsStage({
  backdropUrl,
  heading,
  subtitle,
  tone = 'gold',
  tokens,
  relics = [],
  cardPrompt,
  cards = [],
  fanCards = true,
  extraContent,
  actions,
  testId,
}: {
  backdropUrl: string;
  heading: string;
  subtitle?: string;
  tone?: 'gold' | 'treasure' | 'boss' | 'event' | 'crimson';
  tokens?: ReactNode;
  relics?: SpoilsRelicItem[];
  cardPrompt?: string;
  cards?: SpoilsCardItem[];
  fanCards?: boolean;
  extraContent?: ReactNode;
  actions?: ReactNode;
  testId?: string;
}) {
  const isBoss = tone === 'boss';
  const isCrimson = tone === 'crimson';
  const isTreasure = tone === 'treasure';
  const radialOverlay = isCrimson
    ? 'radial-gradient(ellipse at 50% 44%, rgba(84,14,14,0.44) 0%, rgba(10,5,6,0.84) 64%, rgba(5,2,3,0.96) 100%)'
    : isBoss
      ? 'radial-gradient(ellipse at 50% 42%, rgba(76,20,16,0.34) 0%, rgba(10,7,8,0.78) 64%, rgba(6,4,5,0.95) 100%)'
      : 'radial-gradient(ellipse at 52% 44%, rgba(44,28,14,0.32) 0%, rgba(10,8,9,0.76) 64%, rgba(6,4,5,0.94) 100%)';

  // Assemble all present awards into one dynamically centered list so 1, 2, or 3+
  // award groups always sit naturally centered on stage with zero hardcoded slots.
  const awardNodes: ReactNode[] = [];
  if (tokens) {
    awardNodes.push(
      <div key="award-tokens" className="spoils-award-item spoils-award-tokens spoils-loot-row">
        {tokens}
      </div>,
    );
  }
  for (const item of relics) {
    awardNodes.push(
      <div key={`award-relic-${item.key}`} className="spoils-award-item spoils-award-relic">
        <SpoilsRelicShowcase item={item} />
      </div>,
    );
  }
  if (cards.length > 0) {
    awardNodes.push(
      <div key="award-cards" className="spoils-award-item spoils-award-cards">
        <SpoilsCardShowcase prompt={cardPrompt} cards={cards} fanned={fanCards} />
      </div>,
    );
  }
  if (extraContent) {
    awardNodes.push(
      <div key="award-extra" className="spoils-award-item spoils-award-extra">
        {extraContent}
      </div>,
    );
  }

  const isSoloAward = awardNodes.length === 1;
  const hasCards = cards.length > 0;
  const hasNonCards = Boolean(tokens) || relics.length > 0;

  return (
    <div
      className={`center-stage art-backdrop spoils-stage ${isTreasure ? 'spoils-is-chest' : ''} ${isBoss ? 'spoils-is-boss' : ''} ${isCrimson ? 'spoils-is-crimson' : ''} ${tone === 'event' ? 'spoils-is-event' : ''}`}
      style={{
        backgroundImage: `${radialOverlay}, url(${backdropUrl})`,
      }}
      data-testid={testId}
    >
      <div className="spoils-floor-vignette" aria-hidden="true" />

      <div className="spoils-header-wrap">
        <div className={`spoils-mist-band ${isCrimson ? 'is-crimson' : ''}`}>
          <h2 className={`spoils-heading ${isTreasure ? 'is-treasure' : isCrimson ? 'is-crimson' : isBoss ? 'is-boss' : ''}`}>
            {heading}
          </h2>
        </div>

        {subtitle && <p className="spoils-subtitle">{subtitle}</p>}
      </div>

      <div className="spoils-theater">
        <div
          className={`spoils-loot-stage ${isSoloAward ? 'is-solo-award' : ''}`}
          data-award-count={awardNodes.length}
          data-has-cards={hasCards ? 'true' : undefined}
          data-has-noncards={hasNonCards ? 'true' : undefined}
        >
          {awardNodes}
        </div>
      </div>

      {actions && <div className="spoils-actions">{actions}</div>}
    </div>
  );
}
