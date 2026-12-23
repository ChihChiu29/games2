import { useState } from 'react';
import { ATTRIBUTE_META, ATTRIBUTE_ORDER, computeMaxHp } from '../../engine/attributes';
import { formatRelicDescription } from '../../engine/relics';
import type { ContentRegistry } from '../../engine/registry';
import { BONFIRE_BG, getHeroArt } from '../artMap';

interface ClassSelectScreenProps {
  registry: ContentRegistry;
  onSelectClass: (classId: string) => void;
  onBack: () => void;
}

export function ClassSelectScreen({ registry, onSelectClass, onBack }: ClassSelectScreenProps) {
  const classes = Object.values(registry.classes);
  const [activeId, setActiveId] = useState<string>(classes[0]?.id ?? 'ashen_vanguard');
  const active = classes.find((c) => c.id === activeId) ?? classes[0];
  if (!active) return null;

  const hp = computeMaxHp(active.baseHp, active.startingAttributes);
  const relic = registry.relics[active.startingRelicId];

  return (
    <div
      className="class-select-stage art-backdrop"
      style={{
        backgroundImage: `linear-gradient(90deg, rgba(10,8,10,0.45) 0%, rgba(10,8,10,0.72) 52%, rgba(10,8,10,0.92) 100%), url(${BONFIRE_BG})`,
      }}
    >
      {/* Top Whisper Header */}
      <div className="class-select-top">
        <button type="button" className="hud-icon-btn" onClick={onBack}>
          ← Back
        </button>
        <h2 className="class-select-heading">CHOOSE YOUR VESSEL</h2>
        <div style={{ width: 64 }} />
      </div>

      {/* Main StS-style Diorama Showcase (NO SaaS cards!) */}
      <div className="class-showcase-body">
        {/* Left: Full-body Hero Standee standing directly on the diorama */}
        <div className="class-standee-wrap">
          <div className="class-standee-shadow" />
          <img
            src={getHeroArt(active.id)}
            alt={active.name}
            className="class-standee-img"
            draggable={false}
          />
        </div>

        {/* Right: Clean Floating Typography (zero box background) */}
        <div className="class-info-column">
          <div className="class-info-title" style={{ color: active.accentColor }}>
            {active.title}
          </div>
          <h1 className="class-info-name">{active.name}</h1>

          <div className="class-info-stats">
            <span className="hud-hp-text">♥ {hp} HP</span>
            <span className="hud-souls-text">✦ {active.startingSouls} Souls</span>
            <span>🃏 {active.startingDeck.length} Cards</span>
          </div>

          <p className="class-info-desc">{active.description}</p>

          {relic && (
            <div className="class-info-relic">
              <span className="class-info-relic-icon">{relic.icon}</span>
              <div>
                <div style={{ fontWeight: 700, color: '#f2c14e', fontSize: 13 }}>
                  {relic.name}
                </div>
                <div style={{ fontSize: 12, color: '#d8cbb8' }}>
                  {formatRelicDescription(relic, 1)}
                </div>
              </div>
            </div>
          )}

          <div className="class-attr-strip">
            {ATTRIBUTE_ORDER.map((k) => (
              <span key={k} className="class-attr-item">
                <span style={{ color: ATTRIBUTE_META[k].color }}>{ATTRIBUTE_META[k].short}</span>{' '}
                <strong>{active.startingAttributes[k]}</strong>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Vessel Switcher & Embark CTA */}
      <div className="class-select-footer">
        <div className="class-switcher-row">
          {classes.map((cls) => {
            const isSelected = cls.id === active.id;
            return (
              <button
                key={cls.id}
                type="button"
                className={`vessel-pick-btn ${isSelected ? 'active' : ''}`}
                style={isSelected ? { borderColor: cls.accentColor } : undefined}
                onClick={() => setActiveId(cls.id)}
                data-testid={`class-${cls.id}`}
              >
                <img
                  src={getHeroArt(cls.id)}
                  alt={cls.name}
                  className="vessel-pick-thumb"
                  draggable={false}
                />
                <span>{cls.name}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="btn btn-primary class-embark-btn"
          onClick={() => onSelectClass(active.id)}
          data-testid={`start-${active.id}`}
        >
          Embark as {active.name} →
        </button>
      </div>
    </div>
  );
}
