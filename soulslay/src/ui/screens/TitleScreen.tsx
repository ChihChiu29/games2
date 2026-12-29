import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { computeMaxHp } from '../../engine/attributes';
import { formatRelicDescription } from '../../engine/relics';
import type { ContentRegistry } from '../../engine/registry';
import { getHeroArt, getHeroPortraitFocus } from '../artMap';
import { RitualButton } from '../components/DialogPrimitives';
import { HeartIcon, RelicArtIcon } from '../components/GameIcons';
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

/** Crisp forged diamond-spear pointer for active menu items */
function MenuPointerOrnament() {
  return (
    <svg className="title-v2-pointer" width="22" height="14" viewBox="0 0 22 14" aria-hidden="true">
      <path
        d="M1 7 L7 2.5 L12 7 L7 11.5 Z"
        fill="url(#menuGoldGrad)"
        stroke="#24130a"
        strokeWidth="1"
      />
      <path d="M12 7 L21 7" stroke="url(#menuGoldGrad)" strokeWidth="1.4" strokeLinecap="round" />
      <defs>
        <linearGradient id="menuGoldGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#fff3c8" />
          <stop offset="65%" stopColor="#e6ad54" />
          <stop offset="100%" stopColor="#a06024" />
        </linearGradient>
      </defs>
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
              <span className="title-v2-rule" />
              <span className="title-v2-diamond" />
              <span className="title-v2-subtitle">A Deckbuilding Descent</span>
              <span className="title-v2-diamond" />
              <span className="title-v2-rule title-v2-rule-fade" />
            </div>
          </div>

          <nav className="title-v2-menu" aria-label="Main Menu">
            {hasSave && (
              <button
                type="button"
                className={`title-v2-menu-btn ${activeItem === 'continue' ? 'is-active' : ''}`}
                onClick={onContinue}
                onMouseEnter={() => setSelected('continue')}
                onFocus={() => setSelected('continue')}
                data-testid="btn-continue"
              >
                <MenuPointerOrnament />
                <span className="title-v2-menu-copy">
                  <span className="title-v2-menu-label">Continue Journey</span>
                  {savedClass && (
                    <span className="title-v2-menu-sub">{savedClass.name}</span>
                  )}
                </span>
              </button>
            )}

            <button
              type="button"
              className={`title-v2-menu-btn ${activeItem === 'new' ? 'is-active' : ''}`}
              onClick={() => setStage('heroes')}
              onMouseEnter={() => setSelected('new')}
              onFocus={() => setSelected('new')}
              data-testid="btn-new-journey"
            >
              <MenuPointerOrnament />
              <span className="title-v2-menu-copy">
                <span className="title-v2-menu-label">New Journey</span>
                <span className="title-v2-menu-sub">Choose your vessel</span>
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
              className="title-v2-back-btn"
              onClick={() => setStage('main')}
              data-testid="btn-title-back"
            >
              ← Title
            </button>
            <div className="title-v2-heroes-heading">
              <span className="title-v2-kicker">Choose Your Vessel</span>
              <span className="title-v2-header-rule" aria-hidden="true" />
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
                      className="title-v2-relic-btn"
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
                      <RelicArtIcon defId={activeRelic.id} size={22} />
                      <span>{activeRelic.name}</span>
                    </button>
                  )}
                </div>

                <div className="title-v2-embark-row">
                  <RitualButton
                    variant="gold"
                    className="title-v2-embark-btn"
                    onClick={() => onNewJourney(activeClass.id)}
                    testId="btn-embark"
                  >
                    Embark
                  </RitualButton>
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
