import { ATTRIBUTE_META, ATTRIBUTE_ORDER, computeMaxHp } from '../../engine/attributes';
import { formatRelicDescription } from '../../engine/relics';
import type { ContentRegistry } from '../../engine/registry';

interface ClassSelectScreenProps {
  registry: ContentRegistry;
  onSelectClass: (classId: string) => void;
  onBack: () => void;
}

export function ClassSelectScreen({ registry, onSelectClass, onBack }: ClassSelectScreenProps) {
  const classes = Object.values(registry.classes);

  return (
    <div className="center-stage">
      <h2 style={{ fontFamily: 'var(--font-display)', margin: 0, letterSpacing: '0.1em' }}>
        CHOOSE YOUR VESSEL
      </h2>
      <div className="class-grid">
        {classes.map((cls) => {
          const hp = computeMaxHp(cls.baseHp, cls.startingAttributes);
          const relic = registry.relics[cls.startingRelicId];
          return (
            <div key={cls.id} className="class-card" data-testid={`class-${cls.id}`}>
              <div className="class-header">
                <div className="class-emblem" style={{ borderColor: cls.accentColor }}>
                  {cls.emblem}
                </div>
                <div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 700 }}>
                    {cls.name}
                  </div>
                  <div style={{ fontSize: 11, color: cls.accentColor }}>{cls.title}</div>
                </div>
              </div>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
                {cls.description}
              </p>
              <div style={{ fontSize: 12, display: 'flex', gap: 12 }}>
                <span>♥ {hp} HP</span>
                <span>✦ {cls.startingSouls} Souls</span>
                <span>🃏 {cls.startingDeck.length} Cards</span>
              </div>
              {relic && (
                <div style={{ fontSize: 11, color: '#e9d3a0' }}>
                  Starter Relic: <strong>{relic.icon} {relic.name}</strong> —{' '}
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
