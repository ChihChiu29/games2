import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { ATTRIBUTE_META } from '../../engine/attributes';
import type { ContentRegistry } from '../../engine/registry';
import type { AttributeKey, CardDef, CardInstance, GameState } from '../../engine/types';
import { getAttributeLiveEffect, type GlossaryEntry } from '../glossary';
import { CardView } from './CardView';
import { StatusSigilIcon } from './GameIcons';

export type HoverPreviewItem =
  | {
      kind: 'glossary';
      entry: GlossaryEntry;
    }
  | {
      kind: 'attribute';
      attr: AttributeKey;
      delta?: number;
      state?: GameState;
      registry?: ContentRegistry;
    }
  | {
      kind: 'card';
      card: CardInstance;
      def: CardDef;
      caption?: string;
    };

export interface HoverPreviewPayload {
  id: string;
  items: HoverPreviewItem[];
  rect: { left: number; right: number; top: number; bottom: number; width: number; height: number };
}

interface HoverPreviewContextValue {
  show: (payload: HoverPreviewPayload) => void;
  hide: (id?: string) => void;
}

const NOOP_CONTEXT: HoverPreviewContextValue = {
  show: () => {},
  hide: () => {},
};

const HoverPreviewContext = createContext<HoverPreviewContextValue>(NOOP_CONTEXT);

export function useHoverPreview(): HoverPreviewContextValue {
  return useContext(HoverPreviewContext);
}

export function rectFromElement(el: Element): HoverPreviewPayload['rect'] {
  const r = el.getBoundingClientRect();
  return {
    left: r.left,
    right: r.right,
    top: r.top,
    bottom: r.bottom,
    width: r.width,
    height: r.height,
  };
}

export function EffectCalloutCard({ entry }: { entry: GlossaryEntry }) {
  const accent = entry.accent ?? '#f2c14e';
  return (
    <div
      className="effect-callout-card"
      style={{ '--callout-accent': accent } as CSSProperties}
    >
      <div className="effect-callout-sigil" aria-hidden="true">
        <span className="effect-callout-sigil-glow" />
        <StatusSigilIcon status={entry.sigilKey ?? entry.title.toLowerCase()} size={18} />
      </div>
      <div className="effect-callout-body">
        <div className="effect-callout-title">{entry.title}</div>
        <div className="effect-callout-desc">{entry.body}</div>
      </div>
    </div>
  );
}

export function AttributeCalloutCard({
  attr,
  delta,
  state,
  registry,
}: {
  attr: AttributeKey;
  delta?: number;
  state?: GameState;
  registry?: ContentRegistry;
}) {
  const meta = ATTRIBUTE_META[attr];
  const curVal = state?.attributes[attr];
  const nextVal = curVal !== undefined && delta ? curVal + delta : undefined;
  const liveSummary =
    state && registry ? getAttributeLiveEffect(state, registry, attr) : null;

  return (
    <div
      className="effect-callout-card is-attribute"
      style={{ '--callout-accent': meta.color } as CSSProperties}
    >
      <div className="effect-callout-attr-icon" aria-hidden="true">
        <span className="effect-callout-sigil-glow" />
        <img src={`./art/attrs/${attr}.webp`} alt="" draggable={false} />
      </div>
      <div className="effect-callout-body">
        <div className="effect-callout-head">
          <span className="effect-callout-title">{meta.name}</span>
          {curVal !== undefined && (
            <span className="effect-callout-rank">
              {nextVal !== undefined ? `${curVal} → ${nextVal}` : `Rank ${curVal}`}
            </span>
          )}
        </div>
        <div className="effect-callout-desc">{meta.description}</div>
        {liveSummary && <div className="effect-callout-live">{liveSummary}</div>}
      </div>
    </div>
  );
}

export function HoverPreviewProvider({
  children,
  resetKey,
}: {
  children: ReactNode;
  resetKey?: string;
}) {
  const [payload, setPayload] = useState<HoverPreviewPayload | null>(null);
  const activeIdRef = useRef<string | null>(null);

  const show = useCallback((next: HoverPreviewPayload) => {
    if (next.items.length === 0) return;
    activeIdRef.current = next.id;
    setPayload(next);
  }, []);

  const hide = useCallback((id?: string) => {
    if (id && activeIdRef.current !== id) return;
    activeIdRef.current = null;
    setPayload(null);
  }, []);

  // Clear preview on screen changes, pointer down, Escape, or scroll
  useEffect(() => {
    activeIdRef.current = null;
    setPayload(null);
  }, [resetKey]);

  useEffect(() => {
    if (!payload) return;
    const clear = () => {
      activeIdRef.current = null;
      setPayload(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') clear();
    };
    window.addEventListener('pointerdown', clear, true);
    window.addEventListener('scroll', clear, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', clear, true);
      window.removeEventListener('scroll', clear, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [payload]);

  const ctxValue = useMemo(() => ({ show, hide }), [show, hide]);

  // Compute viewport-safe floating position beside the hovered element
  const portalStyle = useMemo<CSSProperties | null>(() => {
    if (!payload || typeof window === 'undefined') return null;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const hasCard = payload.items.some((i) => i.kind === 'card');
    const panelW = hasCard ? 276 : 264;
    const gap = 14;
    const margin = 12;

    const spaceRight = vw - payload.rect.right - margin;
    const spaceLeft = payload.rect.left - margin;
    let left: number;
    if (spaceRight >= panelW + gap) {
      left = payload.rect.right + gap;
    } else if (spaceLeft >= panelW + gap) {
      left = payload.rect.left - gap - panelW;
    } else {
      left = Math.max(margin, Math.min(vw - panelW - margin, payload.rect.right + gap));
    }

    const estHeight = payload.items.reduce(
      (sum, item) => sum + (item.kind === 'card' ? 235 : item.kind === 'attribute' ? 98 : 74),
      16,
    );
    const idealTop = payload.rect.top + payload.rect.height * 0.5 - estHeight * 0.5;
    const top = Math.max(52, Math.min(vh - estHeight - margin, idealTop));

    return {
      left: Math.round(left),
      top: Math.round(top),
      width: panelW,
    };
  }, [payload]);

  return (
    <HoverPreviewContext.Provider value={ctxValue}>
      {children}
      {payload && portalStyle && (
        <div
          className="hover-preview-portal"
          style={portalStyle}
          role="tooltip"
          data-testid="hover-preview-portal"
        >
          {payload.items.map((item, idx) => {
            if (item.kind === 'glossary') {
              return <EffectCalloutCard key={`g_${item.entry.title}_${idx}`} entry={item.entry} />;
            }
            if (item.kind === 'attribute') {
              return (
                <AttributeCalloutCard
                  key={`a_${item.attr}_${idx}`}
                  attr={item.attr}
                  delta={item.delta}
                  state={item.state}
                  registry={item.registry}
                />
              );
            }
            return (
              <div key={`c_${item.card.uid}_${idx}`} className="hover-preview-card-wrap">
                {item.caption && <div className="hover-preview-card-caption">{item.caption}</div>}
                <CardView
                  card={item.card}
                  def={item.def}
                  playable={true}
                  disableHoverPreview={true}
                />
              </div>
            );
          })}
        </div>
      )}
    </HoverPreviewContext.Provider>
  );
}
