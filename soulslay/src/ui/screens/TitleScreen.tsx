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
        backgroundImage: `radial-gradient(ellipse at 50% 42%, rgba(20,14,12,0.16) 0%, rgba(10,7,8,0.84) 86%), url(${BONFIRE_BG})`,
      }}
    >
      {/* Grounded contact shadows anchoring the flanking standees to the bonfire floor */}
      <div className="title-standee-shadow title-shadow-left" aria-hidden="true" />
      <div className="title-standee-shadow title-shadow-right" aria-hidden="true" />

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

      {/* Center Hand-Painted Crest, Sculpted Painted Wordmark & Unboxed Floating Menu */}
      <div className="title-center-lockup">
        <img
          src="./art/title_crest.webp"
          alt=""
          aria-hidden="true"
          className="title-crest-img"
          draggable={false}
        />

        <h1 className="title-logo-heading">
          <img
            src="./art/title_logo.webp"
            alt="SOULSLAY"
            className="title-logo-img"
            draggable={false}
          />
        </h1>

        {/* Unboxed Floating Dark-Fantasy Menu (ZERO boxes, ZERO borders — pure glowing serif + ember sword pointer!) */}
        <nav className="title-menu" aria-label="Main Menu">
          {hasSave && (
            <button
              type="button"
              className="title-menu-item primary"
              onClick={onContinue}
              data-testid="btn-continue"
            >
              <SwordIcon size={20} className="title-menu-pointer" />
              <span>Continue</span>
              <SwordIcon size={20} className="title-menu-pointer title-pointer-right" />
            </button>
          )}
          <button
            type="button"
            className={`title-menu-item ${hasSave ? '' : 'primary'}`}
            onClick={onNewJourney}
            data-testid="btn-new-journey"
          >
            <SwordIcon size={20} className="title-menu-pointer" />
            <span>New Run</span>
            <SwordIcon size={20} className="title-menu-pointer title-pointer-right" />
          </button>
        </nav>
      </div>

      {/* Subtle bottom-left ember-wax OTA update seal */}
      {otaReadyVersion && (
        <button type="button" className="title-ota-corner" onClick={onApplyOta}>
          ✦ Update v{otaReadyVersion}
        </button>
      )}

      {/* Quiet version whisper */}
      <div className="title-version-corner" title={`Shell ${shellVersion}`}>
        v{contentVersion}
      </div>
    </div>
  );
}
