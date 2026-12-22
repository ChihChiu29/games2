import { BONFIRE_BG } from '../artMap';

interface TitleScreenProps {
  hasSave: boolean;
  version: string;
  onContinue: () => void;
  onNewJourney: () => void;
}

export function TitleScreen({ hasSave, version, onContinue, onNewJourney }: TitleScreenProps) {
  return (
    <div
      className="center-stage art-backdrop"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(10,8,12,0.52) 0%, rgba(10,8,12,0.72) 65%, rgba(10,8,12,0.92) 100%), url(${BONFIRE_BG})`,
      }}
    >
      <div className="title-crest">🔥</div>
      <h1 className="title-logo">SOULSLAY</h1>
      <p className="title-sub">Dark Souls × Slay the Spire — v{version}</p>
      <p
        style={{
          maxWidth: 520,
          fontSize: 13,
          color: '#dcd2c2',
          margin: '2px 0 10px',
          textShadow: '0 2px 8px rgba(0,0,0,0.9)',
        }}
      >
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
