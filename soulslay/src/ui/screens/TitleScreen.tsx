import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { computeMaxHp } from '../../engine/attributes';
import { formatRelicDescription } from '../../engine/relics';
import type { ContentRegistry } from '../../engine/registry';
import { getHeroArt, getHeroPortraitFocus } from '../artMap';
import { CardstockPlaqueSvg } from '../components/DialogPrimitives';
import { HeartIcon, RelicArtIcon, SwordIcon } from '../components/GameIcons';
import { rectFromElement, useHoverPreview } from '../components/HoverPreview';
import { TitleFireCanvas } from '../components/TitleFireCanvas';
import type { GlossaryEntry } from '../glossary';

interface TitleScreenProps {
  hasSave: boolean;
  savedClassId: string | null;
  registry: ContentRegistry;
  contentVersion: string;
  shellVersion: string;
  otaReadyVersion: string | null;
  onApplyOta: () => void;
  onContinue: () => void;
  onNewJourney: (classId: string) => void;
  onInspect: (entry: GlossaryEntry) => void;
}

const HERO_ORDER = ['ironclad', 'silent', 'defect', 'watcher', 'necrobinder', 'regent'] as const;

/** Delicate full-cathedral ambient drifting embers & ash motes */
function CathedralEmbersCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    const W = 960;
    const H = 540;
    canvas.width = W;
    canvas.height = H;

    interface Mote {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      alpha: number;
      life: number;
      maxLife: number;
      phase: number;
      ember: boolean;
    }

    const spawn = (prewarm = false): Mote => {
      const ember = Math.random() < 0.62;
      const maxLife = 4.5 + Math.random() * 5.5;
      return {
        x: Math.random() * W,
        y: prewarm ? Math.random() * H : H + 12 + Math.random() * 40,
        vx: -8 - Math.random() * 14,
        vy: -(10 + Math.random() * 20),
        r: ember ? 1.1 + Math.random() * 1.9 : 1.0 + Math.random() * 1.6,
        alpha: ember ? 0.45 + Math.random() * 0.45 : 0.16 + Math.random() * 0.2,
        life: prewarm ? Math.random() * maxLife : 0,
        maxLife,
        phase: Math.random() * Math.PI * 2,
        ember,
      };
    };

    const motes: Mote[] = Array.from({ length: 34 }, () => spawn(true));
    let raf = 0;
    let last = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        m.life += dt;
        m.x += (m.vx + Math.sin(now * 0.0012 + m.phase) * 9) * dt;
        m.y += m.vy * dt;

        if (m.life >= m.maxLife || m.y < -16 || m.x < -16) {
          motes[i] = spawn(false);
          continue;
        }

        const t = m.life / m.maxLife;
        const fade = t < 0.18 ? t / 0.18 : t > 0.72 ? (1 - t) / 0.28 : 1;
        const flicker = m.ember ? 0.72 + 0.28 * Math.sin(now * 0.006 + m.phase) : 1;
        const a = Math.max(0, m.alpha * fade * flicker);

        if (m.ember) {
          const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 3.2);
          g.addColorStop(0, `rgba(255, 226, 154, ${a})`);
          g.addColorStop(0.38, `rgba(242, 122, 42, ${a * 0.72})`);
          g.addColorStop(1, 'rgba(180, 42, 14, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r * 3.2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(210, 194, 174, ${a})`;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={canvasRef} className="title-embers-canvas" aria-hidden="true" />;
}

/** Layered physical cut-cardstock gothic pennant backdrop for Main Menu items */
function CardstockPennantSvg({ active }: { active: boolean }) {
  return (
    <svg
      className="title-v3-pennant-svg"
      viewBox="0 0 420 68"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="v3KraftEdge" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={active ? '#d8a65a' : '#7a6147'} />
          <stop offset="55%" stopColor={active ? '#8f6336' : '#4f3e2e'} />
          <stop offset="100%" stopColor={active ? '#5a3a1e' : '#2d231b'} />
        </linearGradient>
        <linearGradient id="v3CardFace" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={active ? '#2b2019' : '#1b1615'} />
          <stop offset="52%" stopColor={active ? '#211814' : '#161211'} />
          <stop offset="100%" stopColor={active ? '#17110e' : '#110e0e'} />
        </linearGradient>
        <radialGradient id="v3EmberCut" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff4c4" />
          <stop offset="48%" stopColor="#f29b38" />
          <stop offset="100%" stopColor="#8a2c10" />
        </radialGradient>
      </defs>
      {/* Back corrugated/kraft thick cut cardstock edge */}
      <path
        d="M16 4 L406 4 L390 34 L406 64 L16 64 L3 34 Z"
        fill="url(#v3KraftEdge)"
        opacity={active ? 0.96 : 0.62}
      />
      {/* Main matte charcoal cardstock body */}
      <path
        d="M18 7 L400 7 L385 34 L400 61 L18 61 L7 34 Z"
        fill="url(#v3CardFace)"
      />
      {/* Scored gothic inner crease */}
      <path
        d="M23 11.5 L392 11.5 L379.5 34 L392 56.5 L23 56.5 L12.5 34 Z"
        fill="none"
        stroke={active ? 'rgba(232, 184, 102, 0.36)' : 'rgba(164, 138, 102, 0.16)'}
        strokeWidth="1.1"
        strokeDasharray="6 3"
      />
      {/* Left backlit cut-paper diamond aperture */}
      <polygon
        points="28,34 38,24 48,34 38,44"
        fill={active ? 'url(#v3EmberCut)' : '#281f1a'}
        stroke={active ? '#f4c878' : '#6c563f'}
        strokeWidth="1.4"
      />
      {/* Twin hammered brass paper brads */}
      <circle cx="19" cy="20" r="2.2" fill={active ? '#d8a65a' : '#6b5640'} stroke="#120c09" strokeWidth="0.8" />
      <circle cx="19" cy="48" r="2.2" fill={active ? '#d8a65a' : '#6b5640'} stroke="#120c09" strokeWidth="0.8" />
    </svg>
  );
}

/** Tapered hand-cut cardboard gothic flourish divider (replaces 1px CSS hairlines) */
function CardstockFlourishDivider({ wide = false }: { wide?: boolean }) {
  return (
    <svg
      className={`title-v3-flourish ${wide ? 'is-wide' : ''}`}
      viewBox="0 0 260 14"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M0 7 L110 4.5 L124 7 L110 9.5 Z"
        fill="rgba(196, 152, 86, 0.52)"
      />
      <polygon points="130,2 136,7 130,12 124,7" fill="#dfad5c" stroke="#1b120d" strokeWidth="1" />
      <path
        d="M260 7 L150 4.5 L136 7 L150 9.5 Z"
        fill="rgba(196, 152, 86, 0.32)"
      />
    </svg>
  );
}

/** Layered crimson & kraft cut-cardstock wax-sealed banner for Embark CTA */
function EmbarkCardstockSvg() {
  return (
    <svg
      className="title-v3-embark-svg"
      viewBox="0 0 280 58"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="v3EmbarkKraft" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f0c474" />
          <stop offset="50%" stopColor="#b07634" />
          <stop offset="100%" stopColor="#6c421c" />
        </linearGradient>
        <linearGradient id="v3EmbarkFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7c281c" />
          <stop offset="52%" stopColor="#561913" />
          <stop offset="100%" stopColor="#350f0c" />
        </linearGradient>
      </defs>
      {/* Thick beveled kraft cut outer rim */}
      <path
        d="M18 3 L262 3 L277 29 L262 55 L18 55 L3 29 Z"
        fill="url(#v3EmbarkKraft)"
      />
      {/* Deep crimson-umber cardstock body */}
      <path
        d="M20 6 L260 6 L273 29 L260 52 L20 52 L7 29 Z"
        fill="url(#v3EmbarkFill)"
      />
      {/* Scored gold-foil inner border */}
      <path
        d="M24 10.5 L256 10.5 L267 29 L256 47.5 L24 47.5 L13 29 Z"
        fill="none"
        stroke="rgba(246, 206, 128, 0.45)"
        strokeWidth="1.2"
      />
      {/* Corner brass brads */}
      <circle cx="24" cy="29" r="2.4" fill="#e8ba6a" stroke="#240b08" strokeWidth="0.9" />
      <circle cx="256" cy="29" r="2.4" fill="#e8ba6a" stroke="#240b08" strokeWidth="0.9" />
    </svg>
  );
}

export function TitleScreen({
  hasSave,
  savedClassId,
  registry,
  contentVersion,
  shellVersion,
  otaReadyVersion,
  onApplyOta,
  onContinue,
  onNewJourney,
  onInspect,
}: TitleScreenProps) {
  const [stage, setStage] = useState<'main' | 'heroes'>('main');
  const [selected, setSelected] = useState<'continue' | 'new'>(hasSave ? 'continue' : 'new');
  const activeItem = selected === 'continue' && !hasSave ? 'new' : selected;

  const initialHero =
    (savedClassId && registry.classes[savedClassId] ? savedClassId : null) ??
    registry.classes.ironclad?.id ??
    Object.keys(registry.classes)[0] ??
    'ironclad';
  const [heroId, setHeroId] = useState<string>(initialHero);

  const hoverPreview = useHoverPreview();
  const activeClass = registry.classes[heroId] ?? registry.classes.ironclad;
  const savedClass = savedClassId ? registry.classes[savedClassId] : null;
  const activeHp = activeClass
    ? computeMaxHp(activeClass.baseHp, activeClass.startingAttributes)
    : 0;
  const activeRelic = activeClass ? registry.relics[activeClass.startingRelicId] : null;

  // Keyboard navigation for Main Menu & Hero Select
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stage === 'heroes') {
        if (e.key === 'Escape') {
          e.preventDefault();
          setStage('main');
        }
        return;
      }
      if (hasSave && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        setSelected((cur) => (cur === 'continue' ? 'new' : 'continue'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stage, hasSave]);

  return (
    <div className={`title-stage title-v2 ${stage === 'heroes' ? 'is-hero-select' : ''}`}>
      {/* Preserved 16:9 cathedral backdrop + pulsing Corrupted Heart */}
      <div className="title-backdrop-scene" aria-hidden="true">
        <img
          src="./art/bg_title_heart.webp"
          alt=""
          className="title-backdrop-img"
          draggable={false}
        />
        <img
          src="./art/bg_title_heart.webp"
          alt=""
          className="title-backdrop-img title-heart-beat-layer"
          draggable={false}
        />
        <div className="title-heart-glow-layer" />
      </div>

      {/* Atmospheric drifting embers & directional editorial scrim */}
      <CathedralEmbersCanvas />
      <div className="title-backdrop-vignette" aria-hidden="true" />
      <div className="title-v2-scrim" aria-hidden="true" />

      {stage === 'main' ? (
        /* STAGE 1: Pure, Cinematic Dark-Fantasy Title Menu */
        <div className="title-v2-main" data-testid="title-main-stage">
          <div className="title-v2-brand">
            <h1 className="title-logo-heading">
              <TitleFireCanvas />
              <img
                src="./art/title_logo.webp"
                alt="SOULSLAY"
                className="title-logo-img"
                draggable={false}
              />
            </h1>

            <div className="title-v2-subtitle-row" aria-hidden="true">
              <span className="title-v2-subtitle">A Deckbuilding Descent</span>
              <CardstockFlourishDivider />
            </div>
          </div>

          <nav className="title-v2-menu" aria-label="Main Menu">
            {hasSave && (
              <button
                type="button"
                className={`title-v3-pennant-btn ${activeItem === 'continue' ? 'is-active' : ''}`}
                onClick={onContinue}
                onMouseEnter={() => setSelected('continue')}
                onFocus={() => setSelected('continue')}
                data-testid="btn-continue"
              >
                <CardstockPennantSvg active={activeItem === 'continue'} />
                <span className="title-v3-pennant-content">
                  <span className="title-v2-menu-label">Continue Journey</span>
                  {savedClass && (
                    <span className="title-v3-saved-tag">{savedClass.name}</span>
                  )}
                </span>
              </button>
            )}

            <button
              type="button"
              className={`title-v3-pennant-btn ${activeItem === 'new' ? 'is-active' : ''}`}
              onClick={() => setStage('heroes')}
              onMouseEnter={() => setSelected('new')}
              onFocus={() => setSelected('new')}
              data-testid="btn-new-journey"
            >
              <CardstockPennantSvg active={activeItem === 'new'} />
              <span className="title-v3-pennant-content">
                <span className="title-v2-menu-label">New Journey</span>
              </span>
            </button>
          </nav>

          <p className="title-v2-epigraph">
            The chains weaken. The heart beats beneath the nave.
          </p>
        </div>
      ) : (
        /* STAGE 2: Choose Your Vessel (Grounded Hero Showcase + 6 Head-Focused Medallions) */
        <div
          className="title-v2-heroes"
          data-testid="title-hero-select-stage"
          style={
            {
              '--hero-accent': activeClass?.accentColor ?? '#e6a84c',
            } as CSSProperties
          }
        >
          <div className="title-v2-heroes-header">
            <button
              type="button"
              className="bonfire-back-btn title-v3-back-btn"
              onClick={() => setStage('main')}
              data-testid="btn-title-back"
            >
              <CardstockPlaqueSvg variant="back" />
              <span className="bonfire-back-inner">
                <span className="bonfire-back-arrow" aria-hidden="true">←</span>
                <span>Title</span>
              </span>
            </button>
            <div className="title-v2-heroes-heading">
              <span className="title-v2-kicker">Choose Your Vessel</span>
              <CardstockFlourishDivider wide />
            </div>
          </div>

          {activeClass && (
            <div className="title-v2-showcase" key={activeClass.id}>
              {/* Left: Large Grounded Hero Standee */}
              <div className="title-v2-figure-stage">
                <div className="title-v2-figure-aura" aria-hidden="true" />
                <div className="title-v2-figure-shadow" aria-hidden="true" />
                <img
                  src={getHeroArt(activeClass.id)}
                  alt={activeClass.name}
                  className="title-v2-figure-img"
                  draggable={false}
                />
              </div>

              {/* Right: Unboxed Dark-Fantasy Hero Dossier */}
              <div className="title-v2-dossier" data-testid="title-hero-strip">
                <span className="title-v2-dossier-epithet">
                  {activeClass.title.replace(/\s*\([^)]*sts[^)]*\)/gi, '').trim()}
                </span>
                <h2 className="title-v2-dossier-name">{activeClass.name}</h2>
                <p className="title-v2-dossier-desc">{activeClass.description}</p>

                <div className="title-v2-dossier-stats">
                  <span className="title-v2-stat-hp">
                    <HeartIcon size={15} style={{ color: '#e8534a' }} />
                    <span>{activeHp} Max HP</span>
                  </span>

                  {activeRelic && (
                    <button
                      type="button"
                      className="title-v3-relic-crest"
                      onMouseEnter={(e) =>
                        hoverPreview.show({
                          id: `title-relic-${activeRelic.id}`,
                          rect: rectFromElement(e.currentTarget),
                          items: [
                            {
                              kind: 'glossary',
                              entry: {
                                title: activeRelic.name,
                                body: formatRelicDescription(activeRelic, 1),
                                accent: activeClass.accentColor,
                              },
                            },
                          ],
                        })
                      }
                      onMouseLeave={() => hoverPreview.hide(`title-relic-${activeRelic.id}`)}
                      onClick={() =>
                        onInspect({
                          title: activeRelic.name,
                          body: formatRelicDescription(activeRelic, 1),
                          accent: activeClass.accentColor,
                        })
                      }
                    >
                      <span className="title-v3-relic-halo" aria-hidden="true">
                        <RelicArtIcon defId={activeRelic.id} size={28} />
                      </span>
                      <span className="title-v3-relic-name">{activeRelic.name}</span>
                    </button>
                  )}
                </div>

                <div className="title-v2-embark-row">
                  <button
                    type="button"
                    className="title-v3-embark-btn"
                    onClick={() => onNewJourney(activeClass.id)}
                    data-testid="btn-embark"
                  >
                    <EmbarkCardstockSvg />
                    <span className="title-v3-embark-inner">
                      <SwordIcon size={16} className="title-v3-embark-sword" />
                      <span>Embark</span>
                      <SwordIcon size={16} className="title-v3-embark-sword is-mirrored" />
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Rail: 6 Head-Focused Octagonal Hero Portrait Medallions */}
          <div className="title-v2-medallion-rail" role="group" aria-label="Choose Hero">
            {HERO_ORDER.map((id) => {
              const cls = registry.classes[id];
              if (!cls) return null;
              const isSelected = id === heroId;
              const focus = getHeroPortraitFocus(id);
              return (
                <button
                  key={id}
                  type="button"
                  className={`title-v2-medallion ${isSelected ? 'is-selected' : ''}`}
                  style={{ '--hero-accent': cls.accentColor } as CSSProperties}
                  onClick={() => setHeroId(id)}
                  aria-label={cls.name}
                  aria-pressed={isSelected}
                  title={`${cls.name} — ${cls.title}`}
                  data-testid={`title-hero-${id}`}
                >
                  <span className="title-v2-medallion-frame">
                    <span className="title-v2-medallion-clip">
                      <img
                        src={getHeroArt(id)}
                        alt=""
                        className="title-v2-medallion-img"
                        style={{
                          width: focus.w,
                          transform: `translate(-${focus.x}, -${focus.y})`,
                        }}
                        draggable={false}
                      />
                    </span>
                    <svg className="title-v2-medallion-rim" viewBox="0 0 48 48" aria-hidden="true">
                      <polygon
                        points="13,2 35,2 46,13 46,35 35,46 13,46 2,35 2,13"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={isSelected ? '2.6' : '1.9'}
                      />
                      <polygon
                        points="15,5 33,5 43,15 43,33 33,43 15,43 5,33 5,15"
                        fill="none"
                        stroke="rgba(255, 228, 168, 0.25)"
                        strokeWidth="0.9"
                      />
                    </svg>
                  </span>
                  <span className="title-v2-medallion-name">
                    {cls.name.replace(/^The\s+/i, '')}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Subtle bottom-left ember-wax OTA update seal */}
      {otaReadyVersion && (
        <button type="button" className="title-ota-corner" onClick={onApplyOta}>
          ✦ Update v{otaReadyVersion}
        </button>
      )}

      {/* Quiet version whisper */}
      <div className="title-version-corner" title={`Shell ${shellVersion}`}>
        v{contentVersion}
      </div>
    </div>
  );
}
