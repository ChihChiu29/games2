import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { resolveCard } from '../../engine/cards';
import type { LiveCardMetrics } from '../../engine/combat';
import type { CardDef, CardInstance, GameState } from '../../engine/types';
import { getCardKeywords } from '../glossary';
import { CardView } from './CardView';
import { OverlayStage, RitualButton } from './DialogPrimitives';
import { EffectCalloutCard } from './HoverPreview';

export interface CardInspectPayload {
  card: CardInstance;
  def: CardDef;
  liveMetrics?: LiveCardMetrics;
}

export type PlayerProgressSnapshot = Pick<GameState, 'level' | 'attributes'>;

interface CardInspectContextValue {
  inspectCard: (payload: CardInspectPayload) => void;
  closeInspect: () => void;
  isOpen: boolean;
  playerProgress: PlayerProgressSnapshot | null;
}

const NOOP_CONTEXT: CardInspectContextValue = {
  inspectCard: () => {},
  closeInspect: () => {},
  isOpen: false,
  playerProgress: null,
};

const CardInspectContext = createContext<CardInspectContextValue>(NOOP_CONTEXT);

export function useCardInspect(): CardInspectContextValue {
  return useContext(CardInspectContext);
}

/**
 * Unified Card Inspection Provider.
 * Mounted once at the app root so ANY CardView across Combat, Rewards, Shop,
 * Deck, Piles, Bonfire Forge, or Events opens this exact same sculpted
 * close-up showcase on right-click (desktop) or long-hold (touch/mouse).
 */
export function CardInspectProvider({
  children,
  resetKey,
  playerProgress = null,
}: {
  children: ReactNode;
  resetKey?: string;
  playerProgress?: PlayerProgressSnapshot | null;
}) {
  const [payload, setPayload] = useState<CardInspectPayload | null>(null);
  const [previewUpgraded, setPreviewUpgraded] = useState(false);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const inspectCard = useCallback((next: CardInspectPayload) => {
    setPreviewUpgraded(false);
    setPayload(next);
  }, []);

  const closeInspect = useCallback(() => {
    setPayload(null);
    setPreviewUpgraded(false);
  }, []);

  useEffect(() => {
    setPayload(null);
    setPreviewUpgraded(false);
  }, [resetKey]);

  // Capture-phase Escape handler so CardInspectModal always closes before underlying modals (Deck/Pile)
  useEffect(() => {
    if (!payload) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      closeInspect();
    };
    window.addEventListener('keydown', onEsc, true);
    return () => window.removeEventListener('keydown', onEsc, true);
  }, [payload, closeInspect]);

  const value = useMemo<CardInspectContextValue>(
    () => ({ inspectCard, closeInspect, isOpen: payload !== null, playerProgress }),
    [inspectCard, closeInspect, payload, playerProgress],
  );

  const displayCard = useMemo<CardInstance | null>(() => {
    if (!payload) return null;
    if (!previewUpgraded) return payload.card;
    const maxUp = payload.def.maxUpgrades ?? 1;
    return {
      ...payload.card,
      upgrades: Math.min(maxUp, payload.card.upgrades + 1),
    };
  }, [payload, previewUpgraded]);

  const resolved = useMemo(() => {
    if (!payload || !displayCard) return null;
    return resolveCard(displayCard, payload.def);
  }, [payload, displayCard]);

  const canPreviewUpgrade = useMemo(() => {
    if (!payload) return false;
    if (payload.def.type === 'curse' || payload.def.type === 'status') return false;
    const maxUp = payload.def.maxUpgrades ?? 1;
    return payload.card.upgrades < maxUp;
  }, [payload]);

  const keywords = useMemo(() => {
    if (!payload) return [];
    return getCardKeywords(payload.def);
  }, [payload]);

  const inspectScale = useMemo(() => {
    const CARD_W = 150;
    const CARD_H = 214;
    const vertReserve = viewport.h <= 620 ? 156 : 184;
    const horizReserve =
      keywords.length > 0 ? (viewport.w < 960 ? 290 : 370) : 80;
    const availH = Math.max(240, viewport.h - vertReserve);
    const availW = Math.max(200, viewport.w - horizReserve);
    const raw = Math.min(availH / CARD_H, availW / CARD_W);
    return Math.round(Math.max(1.25, Math.min(2.6, raw)) * 100) / 100;
  }, [viewport, keywords.length]);

  const scaledW = Math.round(150 * inspectScale);
  const scaledH = Math.round(214 * inspectScale);
  const raysSize = Math.round(280 * inspectScale);

  return (
    <CardInspectContext.Provider value={value}>
      {children}
      {payload && displayCard && resolved && (
        <OverlayStage
          onClose={closeInspect}
          dismissible
          frameless
          backdropClassName="card-inspect-backdrop"
          stageClassName="card-inspect-stage"
          testId="card-inspect-modal"
        >
          <div className="card-inspect-layout">
            {/* Left/Center: Zoomed Card Showcase with Rotating Sun-Ray Aura */}
            <div className="card-inspect-showcase" onClick={(e) => e.stopPropagation()}>
              <div
                className={`card-inspect-rays rarity-${resolved.rarity}`}
                style={{ width: raysSize, height: raysSize }}
                aria-hidden="true"
              />
              <div
                className="card-inspect-card-wrap"
                style={{ width: scaledW, height: scaledH }}
              >
                <div
                  className="card-inspect-scaler"
                  style={{ transform: `scale(${inspectScale})` }}
                >
                  <CardView
                    card={displayCard}
                    def={payload.def}
                    playable
                    liveMetrics={previewUpgraded ? undefined : payload.liveMetrics}
                    disableHoverPreview
                    disableInspect
                  />
                </div>
              </div>

              <div className="card-inspect-meta-row">
                <span className={`card-inspect-rarity rarity-${resolved.rarity}`}>
                  {resolved.rarity}
                </span>
                {canPreviewUpgrade && (
                  <RitualButton
                    variant={previewUpgraded ? 'gold' : 'ghost'}
                    className="card-inspect-upgrade-btn"
                    onClick={() => setPreviewUpgraded((v) => !v)}
                    testId="btn-inspect-toggle-upgrade"
                  >
                    {previewUpgraded ? 'Showing Upgraded (+)' : 'Preview Upgrade (+)'}
                  </RitualButton>
                )}
              </div>
            </div>

            {/* Right: Shared Dark-Fantasy Keyword Callout Stack */}
            {keywords.length > 0 && (
              <div
                className="card-inspect-keywords"
                aria-label="Card Keywords"
                onClick={(e) => e.stopPropagation()}
              >
                {keywords.map((entry) => (
                  <EffectCalloutCard key={entry.title} entry={entry} />
                ))}
              </div>
            )}
          </div>

          <div className="card-inspect-hint">
            Tap outside or press ESC to close
          </div>
        </OverlayStage>
      )}
    </CardInspectContext.Provider>
  );
}
