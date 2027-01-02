import React, { useEffect, useRef, useState } from 'react';
import { PhaserBattleHost } from './runtime/phaser_host.js';
import Minimap from './components/Minimap.jsx';

export default function App() {
  const stageRef = useRef(null);
  const hostRef = useRef(null);
  const [snapshot, setSnapshot] = useState(null);
  const [bannerText, setBannerText] = useState('');
  const lastBannerSeqRef = useRef(0);
  const version = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.4.0';

  useEffect(() => {
    if (!stageRef.current) return undefined;
    const host = new PhaserBattleHost(stageRef.current, {
      onStateChange: (next) => setSnapshot(next),
    });
    hostRef.current = host;
    return () => {
      host.destroy();
      hostRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!snapshot?.turnBannerSeq || snapshot.turnBannerSeq === lastBannerSeqRef.current) return;
    lastBannerSeqRef.current = snapshot.turnBannerSeq;
    const label = snapshot.activeTeam === 'tan' ? 'TAN TURN' : 'GREEN TURN';
    const biomePrefix =
      snapshot.turnNumber === 1 && snapshot.activeTeam === 'green' && snapshot.biomeLabel
        ? `${snapshot.biomeLabel.toUpperCase()} · `
        : '';
    setBannerText(`${biomePrefix}${label}`);
    const timer = setTimeout(() => setBannerText(''), 1400);
    return () => clearTimeout(timer);
  }, [snapshot?.turnBannerSeq, snapshot?.activeTeam, snapshot?.turnNumber, snapshot?.biomeLabel]);

  const mode = snapshot?.mode || 'move';
  const activeTeam = snapshot?.activeTeam || 'green';
  const turnNumber = snapshot?.turnNumber || 1;
  const winner = snapshot?.winner || null;
  const resolving = Boolean(snapshot?.resolving);
  const hasSelection = Boolean(snapshot?.selectedUnitId) && !winner;
  const canMove = (snapshot?.selectedMovesLeft || 0) > 0;
  const canShoot = (snapshot?.selectedShotsLeft || 0) > 0;

  return (
    <main className="battle-root">
      <div ref={stageRef} className="battle-canvas-host" />

      <Minimap
        snapshot={snapshot}
        onJump={(wx, wy) => hostRef.current?.focusWorldPoint(wx, wy)}
      />

      <div
        className={`turn-plaque is-${activeTeam}`}
        data-layout-id="turn-plaque"
        aria-live="polite"
      >
        <span className={`team-pip is-${activeTeam}`} />
        <span className="turn-label">
          {activeTeam === 'tan' ? 'TAN' : 'GREEN'} · T{turnNumber}
        </span>
        <button
          type="button"
          className="end-turn-btn"
          disabled={resolving || Boolean(winner)}
          onClick={() => hostRef.current?.endTurn()}
        >
          END
        </button>
      </div>

      <button
        type="button"
        className="brass-reset-btn"
        data-layout-id="brass-reset-btn"
        aria-label="New Map & Reset"
        title="New Map & Reset"
        onClick={() => hostRef.current?.resetBoard({ rerollMap: true })}
      >
        ↻
      </button>

      {bannerText && !winner && (
        <div className={`turn-banner is-${activeTeam}`} role="status">
          {bannerText}
        </div>
      )}

      {hasSelection && (
        <div
          className="mode-toggle-bar"
          data-layout-id="mode-toggle-bar"
          role="group"
          aria-label="Flick Mode"
        >
          <button
            type="button"
            disabled={!canMove}
            className={`mode-btn ${mode === 'move' && canMove ? 'is-active is-move' : ''} ${!canMove ? 'is-spent' : ''}`}
            onClick={() => hostRef.current?.setActionMode('move')}
          >
            {canMove ? 'MOVE' : 'MOVE ✓'}
          </button>
          <button
            type="button"
            disabled={!canShoot}
            className={`mode-btn ${mode === 'shoot' && canShoot ? 'is-active is-shoot' : ''} ${!canShoot ? 'is-spent' : ''}`}
            onClick={() => hostRef.current?.setActionMode('shoot')}
          >
            {canShoot ? 'SHOOT' : 'SHOOT ✓'}
          </button>
        </div>
      )}

      {winner && (
        <div className="victory-overlay" role="dialog" aria-modal="true">
          <div className="victory-plaque">
            <div className="victory-kicker">BATTLE COMPLETE</div>
            <h1 className="victory-title">
              {winner === 'draw'
                ? 'MUTUAL DEFEAT'
                : winner === 'tan'
                  ? 'TAN VICTORY!'
                  : 'GREEN VICTORY!'}
            </h1>
            <button
              type="button"
              className="victory-btn"
              onClick={() => hostRef.current?.resetBoard({ rerollMap: true })}
            >
              NEW BATTLE
            </button>
          </div>
        </div>
      )}

      <span className="version-stamp" data-layout-id="version-stamp">
        v{version}
      </span>
    </main>
  );
}
