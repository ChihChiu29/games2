interface TitleScreenProps {
  hasSave: boolean;
  version: string;
  onContinue: () => void;
  onNewJourney: () => void;
}

export function TitleScreen({ hasSave, version, onContinue, onNewJourney }: TitleScreenProps) {
  return (
    <div className="center-stage">
      <div style={{ fontSize: 44, filter: 'drop-shadow(0 0 18px rgba(232,135,44,0.6))' }}>🔥</div>
      <h1 className="title-logo">SOULSLAY</h1>
      <p className="title-sub">Dark Souls × Slay the Spire — Prototype v{version}</p>
      <p style={{ maxWidth: 520, fontSize: 13, color: 'var(--text-muted)', margin: '2px 0 8px' }}>
        Gather Souls, level your attributes at Bonfires, merge duplicate Relics, brave the Corpse-Run,
        and forge a deck strong enough to fell the Ashen Warden.
      </p>
      <div style={{ display: 'flex', gap: 12 }}>
        {hasSave && (
          <button className="btn btn-primary" onClick={onContinue} data-testid="btn-continue">
            Continue Journey
          </button>
        )}
        <button
          className={`btn ${hasSave ? '' : 'btn-primary'}`}
          onClick={onNewJourney}
          data-testid="btn-new-journey"
        >
          New Journey
        </button>
      </div>
    </div>
  );
}
