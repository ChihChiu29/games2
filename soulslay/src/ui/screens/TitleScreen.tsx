import { BONFIRE_BG } from '../artMap';

interface TitleScreenProps {
  hasSave: boolean;
  contentVersion: string;
  shellVersion: string;
  otaReadyVersion: string | null;
  onApplyOta: () => void;
  onContinue: () => void;
  onNewJourney: () => void;
}

export function TitleScreen({
  hasSave,
  contentVersion,
  shellVersion,
  otaReadyVersion,
  onApplyOta,
  onContinue,
  onNewJourney,
}: TitleScreenProps) {
  return (
    <div
      className="center-stage art-backdrop"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(12,10,12,0.46) 0%, rgba(12,10,12,0.7) 65%, rgba(10,8,11,0.92) 100%), url(${BONFIRE_BG})`,
      }}
    >
      {/* Hand-inked paper-cutout coiled-sword ember crest */}
      <svg className="title-crest-svg" viewBox="0 0 80 80" width="64" height="64" aria-hidden="true">
        <path
          d="M40 8 C52 24 62 34 62 50 A22 22 0 0 1 18 50 C18 34 28 24 40 8 Z"
          fill="#d97736"
          stroke="#e8dcc4"
          strokeWidth="3"
        />
        <path
          d="M40 24 C47 34 52 40 52 50 A12 12 0 0 1 28 50 C28 40 33 34 40 24 Z"
          fill="#f2c14e"
        />
        <path
          d="M40 12 L40 66 M31 24 L49 24"
          stroke="#1b1416"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      </svg>

      <h1 className="title-logo">SOULSLAY</h1>
      <p className="title-sub">
        Dark Souls × Slay the Spire — Content v{contentVersion} · Shell v{shellVersion}
      </p>
      {otaReadyVersion && (
        <button className="btn btn-sm btn-primary" onClick={onApplyOta}>
          ✦ Update v{otaReadyVersion} Ready — Tap to Reload
        </button>
      )}
      <p
        style={{
          maxWidth: 520,
          fontSize: 13,
          color: '#e2d6c2',
          margin: '2px 0 10px',
          textShadow: '0 2px 8px rgba(0,0,0,0.95)',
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
