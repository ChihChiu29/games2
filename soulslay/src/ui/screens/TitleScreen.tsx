import { useState } from 'react';
import { computeMaxHp } from '../../engine/attributes';
import { formatRelicDescription } from '../../engine/relics';
import type { ContentRegistry } from '../../engine/registry';
import { getHeroArt } from '../artMap';
import { HeartIcon, RelicArtIcon, SwordIcon } from '../components/GameIcons';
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

const HERO_SLOTS: { id: string; slotClass: string }[] = [
  { id: 'watcher', slotClass: 'title-hero-slot-1' },
  { id: 'regent', slotClass: 'title-hero-slot-2' },
  { id: 'ironclad', slotClass: 'title-hero-slot-3' },
  { id: 'silent', slotClass: 'title-hero-slot-4' },
  { id: 'defect', slotClass: 'title-hero-slot-5' },
  { id: 'necrobinder', slotClass: 'title-hero-slot-6' },
];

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
  const [selected, setSelected] = useState<'continue' | 'new'>(hasSave ? 'continue' : 'new');
  const activeItem = selected === 'continue' && !hasSave ? 'new' : selected;

  const initialHero =
    (savedClassId && registry.classes[savedClassId] ? savedClassId : null) ??
    registry.classes.ironclad?.id ??
    Object.keys(registry.classes)[0] ??
    'ironclad';
  const [heroId, setHeroId] = useState<string>(initialHero);

  return (
    <div className="title-stage">
      {/* SVG die-cut sticker contour filters matching the hero standees' cream-white boundary */}
      <svg className="title-svg-filters" aria-hidden="true" focusable="false">
        <defs>
          <filter id="title-sticker-outline" x="-22%" y="-35%" width="144%" height="180%">
            <feMorphology in="SourceAlpha" operator="dilate" radius="2.6" result="expanded" />
            <feGaussianBlur in="expanded" stdDeviation="0.65" result="softened" />
            <feComponentTransfer in="softened" result="rounded">
              <feFuncA type="table" tableValues="0 0 1 1 1 1 1" />
            </feComponentTransfer>
            <feFlood floodColor="#f2e6cf" floodOpacity="0.96" result="rimColor" />
            <feComposite in="rimColor" in2="rounded" operator="in" result="rim" />
            <feMerge result="sticker">
              <feMergeNode in="rim" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
            <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#000000" floodOpacity="0.92" />
          </filter>
          <filter id="title-sticker-outline-active" x="-26%" y="-40%" width="152%" height="190%">
            <feMorphology in="SourceAlpha" operator="dilate" radius="3.1" result="expanded" />
            <feGaussianBlur in="expanded" stdDeviation="0.7" result="softened" />
            <feComponentTransfer in="softened" result="rounded">
              <feFuncA type="table" tableValues="0 0 1 1 1 1 1" />
            </feComponentTransfer>
            <feFlood floodColor="#fff5df" floodOpacity="1" result="rimColor" />
            <feComposite in="rimColor" in2="rounded" operator="in" result="rim" />
            <feMerge result="sticker">
              <feMergeNode in="rim" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
            <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="#ff9a2e" floodOpacity="0.58" />
            <feDropShadow dx="0" dy="6" stdDeviation="4.5" floodColor="#000000" floodOpacity="0.95" />
          </filter>
        </defs>
      </svg>

      {/* Unified 16:9 cathedral backdrop with the Corrupted Heart physically grown into the shrine */}
      <div className="title-backdrop-scene" aria-hidden="true">
        <img
          src="./art/bg_title_heart.webp"
          alt=""
          className="title-backdrop-img"
          draggable={false}
        />
        {/* Pixel-locked soft-masked heartbeat swell over the integrated heart core */}
        <img
          src="./art/bg_title_heart.webp"
          alt=""
          className="title-backdrop-img title-heart-beat-layer"
          draggable={false}
        />
        {/* Synced magma vein pulse over the heart */}
        <div className="title-heart-glow-layer" />
      </div>
      <div className="title-backdrop-vignette" aria-hidden="true" />

      {/* Left Stage: Wordmark with live fire, Sticker-Outlined Menu, 1-Row 6-Hero Selector on the flagstones */}
      <div className="title-left-stage">
        <h1 className="title-logo-heading">
          <TitleFireCanvas />
          <img
            src="./art/title_logo.webp"
            alt="SOULSLAY"
            className="title-logo-img"
            draggable={false}
          />
        </h1>

        <nav className="title-menu" aria-label="Main Menu">
          <button
            type="button"
            className={`title-menu-item ${activeItem === 'new' ? 'primary' : ''}`}
            onClick={() => onNewJourney(heroId)}
            onMouseEnter={() => setSelected('new')}
            onFocus={() => setSelected('new')}
            data-testid="btn-new-journey"
          >
            <SwordIcon size={20} className="title-menu-pointer" />
            <span>New Run</span>
            <SwordIcon size={20} className="title-menu-pointer title-pointer-right" />
          </button>
          {hasSave && (
            <button
              type="button"
              className={`title-menu-item ${activeItem === 'continue' ? 'primary' : ''}`}
              onClick={onContinue}
              onMouseEnter={() => setSelected('continue')}
              onFocus={() => setSelected('continue')}
              data-testid="btn-continue"
            >
              <SwordIcon size={20} className="title-menu-pointer" />
              <span>Continue</span>
              <SwordIcon size={20} className="title-menu-pointer title-pointer-right" />
            </button>
          )}
        </nav>

        <div className="title-hero-row" role="group" aria-label="Choose Hero">
          {HERO_SLOTS.map(({ id, slotClass }) => {
            const cls = registry.classes[id];
            if (!cls) return null;
            const isActive = id === heroId;
            const slotHp = computeMaxHp(cls.baseHp, cls.startingAttributes);
            const slotRelic = registry.relics[cls.startingRelicId];
            return (
              <div
                key={id}
                className={`title-hero-slot ${slotClass} ${isActive ? 'is-selected' : ''}`}
                style={{ '--hero-accent': cls.accentColor } as React.CSSProperties}
              >
                {isActive && (
                  <div className="title-hero-strip" data-testid="title-hero-strip">
                    <span
                      className="title-hero-name"
                      style={{
                        color: '#fff4de',
                        textShadow: `0 2px 10px #000, 0 0 14px color-mix(in srgb, ${cls.accentColor} 70%, transparent)`,
                      }}
                    >
                      {cls.name}
                    </span>
                    <div className="title-hero-meta">
                      <span className="title-hero-hp">
                        <HeartIcon size={12} style={{ color: '#e8534a' }} />
                        {slotHp}
                      </span>
                      {slotRelic && (
                        <button
                          type="button"
                          className="title-hero-relic-btn"
                          title={`${slotRelic.name} — ${formatRelicDescription(slotRelic, 1)}`}
                          onClick={() =>
                            onInspect({
                              title: slotRelic.name,
                              body: formatRelicDescription(slotRelic, 1),
                              accent: cls.accentColor,
                            })
                          }
                        >
                          <RelicArtIcon defId={slotRelic.id} size={16} />
                          <span>{slotRelic.name}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  className={`title-hero-btn ${isActive ? 'is-selected' : ''}`}
                  onClick={() => {
                    setHeroId(id);
                    setSelected('new');
                  }}
                  aria-label={cls.name}
                  aria-pressed={isActive}
                  data-testid={`title-hero-${id}`}
                >
                  <img
                    src={getHeroArt(id)}
                    alt={cls.name}
                    className="title-hero-img"
                    draggable={false}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </div>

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
