import { useState } from 'react';
import { computeMaxHp } from '../../engine/attributes';
import { formatRelicDescription } from '../../engine/relics';
import type { ContentRegistry } from '../../engine/registry';
import { BONFIRE_BG, getHeroArt } from '../artMap';
import { CardView } from '../components/CardView';
import { HeartIcon, RelicArtIcon, SoulFlameIcon } from '../components/GameIcons';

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

  // Pick up to 3 unique signature starter cards so the player SEES how the class plays!
  const signatureCardIds = Array.from(new Set(active.startingDeck)).slice(0, 3);

  return (
    <div
      className="class-select-stage art-backdrop"
      style={{
        backgroundImage: `linear-gradient(90deg, rgba(10,8,10,0.42) 0%, rgba(10,8,10,0.72) 52%, rgba(10,8,10,0.9) 100%), url(${BONFIRE_BG})`,
      }}
    >
      {/* Top Whisper Header */}
      <div className="class-select-top">
        <button type="button" className="hud-icon-btn class-back-btn" onClick={onBack}>
          ← Back
        </button>
        <div className="class-select-heading-wrap">
          <h2 className="class-select-heading">CHOOSE YOUR VESSEL</h2>
          <div className="class-heading-filigree" aria-hidden="true" />
        </div>
      </div>

      {/* Main StS-style Diorama Showcase (Hero Standee + Signature Cards — NO stat spreadsheet!) */}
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

        {/* Right: Clean Floating Typography + Fanned Signature Cards */}
        <div className="class-info-column">
          <div className="class-info-title" style={{ color: active.accentColor }}>
            {active.title}
          </div>
          <h1 className="class-info-name">{active.name}</h1>

          <div className="class-info-stats">
            <span className="hud-hp-text" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <HeartIcon size={15} style={{ color: '#e8534a' }} /> {hp}
            </span>
            <span className="hud-souls-text" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <SoulFlameIcon size={15} style={{ color: '#4ecdc4' }} /> {active.startingSouls}
            </span>
            {relic && (
              <span style={{ color: '#f2c14e', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <RelicArtIcon defId={relic.id} size={22} /> {relic.name}
              </span>
            )}
          </div>

          <p className="class-info-desc">
            {active.description}
            {relic ? ` — ${formatRelicDescription(relic, 1)}` : ''}
          </p>

          {/* Fanned miniature signature starter cards (graphical identity!) */}
          <div className="class-signature-fan" aria-label="Signature Starter Cards">
            {signatureCardIds.map((cid, idx) => {
              const def = registry.cards[cid];
              if (!def) return null;
              const rot = (idx - 1) * 5;
              return (
                <div
                  key={cid}
                  className="class-fan-slot"
                  style={{ transform: `rotate(${rot}deg) translateY(${Math.abs(idx - 1) * 4}px)` }}
                >
                  <CardView card={{ uid: `sig_${cid}`, defId: cid, upgrades: 0 }} def={def} />
                </div>
              );
            })}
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
