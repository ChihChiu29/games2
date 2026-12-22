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

  return (
    <div
      className="center-stage art-backdrop"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(10,8,12,0.72) 0%, rgba(10,8,12,0.88) 100%), url(${BONFIRE_BG})`,
        gap: 10,
      }}
    >
      <h2 style={{ fontFamily: 'var(--font-display)', margin: 0, letterSpacing: '0.12em' }}>
        CHOOSE YOUR VESSEL
      </h2>
      <div className="class-grid">
        {classes.map((cls) => {
          const hp = computeMaxHp(cls.baseHp, cls.startingAttributes);
          const relic = registry.relics[cls.startingRelicId];
          return (
            <div key={cls.id} className="class-card" data-testid={`class-${cls.id}`}>
              <div className="class-header">
                <div className="class-portrait-wrap" style={{ borderColor: cls.accentColor }}>
                  <img
                    src={getHeroArt(cls.id)}
                    alt={cls.name}
                    className="class-portrait-img"
                    draggable={false}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 700 }}>
                    {cls.name}
                  </div>
                  <div style={{ fontSize: 11, color: cls.accentColor }}>{cls.title}</div>
                  <div style={{ fontSize: 11, display: 'flex', gap: 10, marginTop: 4 }}>
                    <span>♥ {hp}</span>
                    <span>✦ {cls.startingSouls}</span>
                    <span>🃏 {cls.startingDeck.length}</span>
                  </div>
                </div>
              </div>
              <p style={{ margin: 0, fontSize: 11.5, color: 'var(--text-muted)' }}>
                {cls.description}
              </p>
              {relic && (
                <div style={{ fontSize: 11, color: '#e9d3a0' }}>
                  Relic: <strong>{relic.icon} {relic.name}</strong> —{' '}
                  {formatRelicDescription(relic, 1)}
                </div>
              )}
              <div className="attr-mini-grid">
                {ATTRIBUTE_ORDER.map((k) => (
                  <div key={k} className="attr-mini">
                    <span style={{ color: ATTRIBUTE_META[k].color }}>{ATTRIBUTE_META[k].short}</span>
                    <strong>{cls.startingAttributes[k]}</strong>
                  </div>
                ))}
              </div>
              <button
                className="btn btn-primary"
                onClick={() => onSelectClass(cls.id)}
                data-testid={`start-${cls.id}`}
              >
                Begin as {cls.name}
              </button>
            </div>
          );
        })}
      </div>
      <button className="btn btn-sm" onClick={onBack}>
        Back
      </button>
    </div>
  );
}
