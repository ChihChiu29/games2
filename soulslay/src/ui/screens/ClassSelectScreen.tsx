import { useState } from 'react';
import { computeMaxHp } from '../../engine/attributes';
import { formatRelicDescription } from '../../engine/relics';
import type { ContentRegistry } from '../../engine/registry';
import { BONFIRE_BG, getHeroArt } from '../artMap';
import { CardView } from '../components/CardView';
import { HeartIcon, RelicArtIcon, SoulFlameIcon } from '../components/GameIcons';
import type { GlossaryEntry } from '../glossary';

interface ClassSelectScreenProps {
  registry: ContentRegistry;
  onSelectClass: (classId: string) => void;
  onInspect: (entry: GlossaryEntry) => void;
  onBack: () => void;
}

export function ClassSelectScreen({
  registry,
  onSelectClass,
  onInspect,
  onBack,
}: ClassSelectScreenProps) {
  const classes = Object.values(registry.classes);
  const [activeId, setActiveId] = useState<string>(classes[0]?.id ?? 'ironclad');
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
        backgroundImage: `linear-gradient(90deg, rgba(10,8,10,0.4) 0%, rgba(10,8,10,0.7) 52%, rgba(10,8,10,0.9) 100%), url(${BONFIRE_BG})`,
      }}
    >
      {/* Minimal Corner Back Icon Seal (no redundant header text!) */}
      <div className="class-select-top">
        <button
          type="button"
          className="class-back-btn"
          onClick={onBack}
          aria-label="Back"
          title="Back"
        >
          ←
        </button>
      </div>

      {/* Main Visual-First Diorama Showcase (Hero + Companions + Signature Cards) */}
      <div className="class-showcase-body">
        {/* Left: Full-body Hero Standee + Live Class Mechanic Companion */}
        <div className="class-standee-wrap">
          <div className="class-standee-shadow" />
          <img
            src={getHeroArt(active.id)}
            alt={active.name}
            className="class-standee-img"
            draggable={false}
          />
          {active.id === 'necrobinder' && (
            <button
              type="button"
              className="class-osty-companion"
              aria-label="Inspect Osty companion"
              title="Osty"
              onClick={() =>
                onInspect({
                  title: 'Osty',
                  body: 'Bone companion. Absorbs hits after Block and strikes for its HP on Osty cards.',
                  sigilKey: 'bone_armor',
                  accent: '#9ef0c2',
                })
              }
            >
              <img src="./art/osty_companion.webp" alt="Osty" draggable={false} />
            </button>
          )}
          {active.id === 'defect' && (
            <button
              type="button"
              className="class-orb-companion"
              aria-label="Inspect Lightning Orb"
              title="Lightning Orb"
              onClick={() =>
                onInspect({
                  title: 'Lightning Orb',
                  body: 'Starts with 3 Orb slots and channels 1 Lightning Orb each turn.',
                  accent: '#7cd4ff',
                })
              }
            >
              <img src="./art/orb_lightning.webp" alt="Lightning Orb" draggable={false} />
            </button>
          )}
        </div>

        {/* Right: Hero Name + Icon Stat Chips + Fanned Signature Cards (NO prose paragraph!) */}
        <div className="class-info-column">
          <div className="class-info-title" style={{ color: active.accentColor }}>
            {active.title}
          </div>
          <h1 className="class-info-name">{active.name}</h1>

          <div className="class-info-stats">
            <span className="class-stat-chip chip-hp">
              <HeartIcon size={15} style={{ color: '#e8534a' }} /> {hp}
            </span>
            <span className="class-stat-chip chip-souls">
              <SoulFlameIcon size={15} style={{ color: '#4ecdc4' }} /> {active.startingSouls}
            </span>
            {relic && (
              <button
                type="button"
                className="class-relic-chip"
                title={formatRelicDescription(relic, 1)}
                onClick={() =>
                  onInspect({
                    title: relic.name,
                    body: formatRelicDescription(relic, 1),
                    relicId: relic.id,
                  })
                }
              >
                <RelicArtIcon defId={relic.id} size={22} />
                <span>{relic.name}</span>
              </button>
            )}
          </div>

          {/* Fanned signature starter cards (visual identity!) */}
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

      {/* Bottom Portrait-Only Vessel Switcher & Forged Embark Banner */}
      <div className="class-select-footer">
        <div className="class-switcher-row">
          {classes.map((cls) => {
            const isSelected = cls.id === active.id;
            return (
              <button
                key={cls.id}
                type="button"
                className={`vessel-pick-btn ${isSelected ? 'active' : ''}`}
                style={{ '--vessel-accent': cls.accentColor } as React.CSSProperties}
                onClick={() => setActiveId(cls.id)}
                aria-label={cls.name}
                title={cls.name}
                data-testid={`class-${cls.id}`}
              >
                <img
                  src={getHeroArt(cls.id)}
                  alt={cls.name}
                  className="vessel-pick-thumb"
                  draggable={false}
                />
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="class-embark-btn"
          onClick={() => onSelectClass(active.id)}
          data-testid={`start-${active.id}`}
        >
          EMBARK →
        </button>
      </div>
    </div>
  );
}
