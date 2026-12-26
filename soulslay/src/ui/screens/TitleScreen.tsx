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
        src={getHeroArt('silent')}
        alt=""
        aria-hidden="true"
        className="title-standee title-standee-left-back"
        draggable={false}
      />
      <img
        src={getHeroArt('ironclad')}
        alt=""
        aria-hidden="true"
        className="title-standee title-standee-left"
        draggable={false}
      />
      <img
        src={getEnemyArt('boss_corrupt_heart')}
        alt=""
        aria-hidden="true"
        className="title-standee title-standee-right"
        draggable={false}
      />

      {/* Center Emblem, Title & StS-style Game Menu */}
      <div className="title-center-lockup">
        <svg className="title-crest-svg" viewBox="0 0 80 80" width="76" height="76" aria-hidden="true">
          <defs>
            <radialGradient id="titleEmberGrad" cx="50%" cy="62%" r="55%">
              <stop offset="0%" stopColor="#fff4c2" />
              <stop offset="48%" stopColor="#f29b38" />
              <stop offset="100%" stopColor="#9c2c14" />
            </radialGradient>
          </defs>
          <path
            d="M40 5 C54 22 65 34 65 51 A25 25 0 0 1 15 51 C15 34 26 22 40 5 Z"
            fill="url(#titleEmberGrad)"
            stroke="#f0dec0"
            strokeWidth="2.5"
          />
          <path
            d="M40 24 C48 35 53 42 53 51 A13 13 0 0 1 27 51 C27 42 32 35 40 24 Z"
            fill="#ffe588"
            opacity="0.92"
          />
          <path d="M40 9 L43 58 L40 70 L37 58 Z" fill="#1e1517" stroke="#e6cca0" strokeWidth="1" />
          <path d="M27 25 Q40 20 53 25 L50 28 Q40 25 30 28 Z" fill="#2a1d19" stroke="#f2c14e" strokeWidth="1.2" />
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
      </div>

      {/* Subtle bottom-left ember-wax OTA update seal (mirrors version corner!) */}
      {otaReadyVersion && (
        <button type="button" className="title-ota-corner" onClick={onApplyOta}>
          ✦ Update v{otaReadyVersion} Ready — Tap to Reload
        </button>
      )}

      {/* Unobtrusive version whisper tucked in corner */}
      <div className="title-version-corner">
        v{contentVersion} · Shell {shellVersion}
      </div>
    </div>
  );
}
