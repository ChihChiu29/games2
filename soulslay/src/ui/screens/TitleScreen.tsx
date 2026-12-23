import { BONFIRE_BG, getEnemyArt, getHeroArt } from '../artMap';
import { SwordIcon } from '../components/GameIcons';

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
      className="title-stage art-backdrop"
      style={{
        backgroundImage: `radial-gradient(ellipse at 50% 42%, rgba(20,14,12,0.18) 0%, rgba(10,7,8,0.82) 86%), url(${BONFIRE_BG})`,
      }}
    >
      {/* Living Dark Paper Cardboard Theater Standees flanking the Title Stage */}
      <img
        src={getHeroArt('hollow_thief')}
        alt=""
        aria-hidden="true"
        className="title-standee title-standee-left-back"
        draggable={false}
      />
      <img
        src={getHeroArt('ashen_vanguard')}
        alt=""
        aria-hidden="true"
        className="title-standee title-standee-left"
        draggable={false}
      />
      <img
        src={getEnemyArt('ashen_warden_boss')}
        alt=""
        aria-hidden="true"
        className="title-standee title-standee-right"
        draggable={false}
      />

      {/* Center Emblem, Title & StS-style Game Menu */}
      <div className="title-center-lockup">
        <svg className="title-crest-svg" viewBox="0 0 80 80" width="74" height="74" aria-hidden="true">
          <path
            d="M40 6 C53 23 64 34 64 51 A24 24 0 0 1 16 51 C16 34 27 23 40 6 Z"
            fill="#d97736"
            stroke="#f0e2c6"
            strokeWidth="3"
          />
          <path
            d="M40 23 C48 34 53 41 53 51 A13 13 0 0 1 27 51 C27 41 32 34 40 23 Z"
            fill="#f7cc5c"
          />
          <path
            d="M40 10 L40 68 M30 24 L50 24"
            stroke="#1b1416"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
        </svg>

        <h1 className="title-logo">SOULSLAY</h1>

        {/* Ornate hand-inked divider rule */}
        <svg className="title-ornate-rule" viewBox="0 0 320 18" width="260" height="16" aria-hidden="true">
          <path d="M10 9 H138 M182 9 H310" stroke="#d4a145" strokeWidth="1.6" strokeLinecap="round" opacity="0.78" />
          <path d="M160 2 L169 9 L160 16 L151 9 Z" fill="#f2c14e" stroke="#24150a" strokeWidth="1.4" />
          <circle cx="138" cy="9" r="2.2" fill="#e8953d" />
          <circle cx="182" cy="9" r="2.2" fill="#e8953d" />
        </svg>

        {/* StS-style Lively Game Menu Stack */}
        <nav className="title-menu" aria-label="Main Menu">
          {hasSave && (
            <button
              type="button"
              className="title-menu-item primary"
              onClick={onContinue}
              data-testid="btn-continue"
            >
              <SwordIcon size={20} className="title-menu-pointer" />
              <span>Continue Journey</span>
            </button>
          )}
          <button
            type="button"
            className={`title-menu-item ${hasSave ? '' : 'primary'}`}
            onClick={onNewJourney}
            data-testid="btn-new-journey"
          >
            <SwordIcon size={20} className="title-menu-pointer" />
            <span>New Journey</span>
          </button>
        </nav>

        {otaReadyVersion && (
          <button className="btn btn-sm btn-primary" onClick={onApplyOta}>
            ✦ Update v{otaReadyVersion} Ready — Tap to Reload
          </button>
        )}
      </div>

      {/* Unobtrusive version whisper tucked in corner */}
      <div className="title-version-corner">
        v{contentVersion} · Shell {shellVersion}
      </div>
    </div>
  );
}
