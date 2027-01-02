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
    const label =
      snapshot.activeTeam === 'tan'
        ? snapshot.aiEnabled
          ? 'TAN AI TURN'
          : 'TAN TURN'
        : 'GREEN TURN';
    const biomePrefix =
      snapshot.turnNumber === 1 && snapshot.activeTeam === 'green' && snapshot.biomeLabel
        ? `${snapshot.biomeLabel.toUpperCase()} · `
        : '';
    setBannerText(`${biomePrefix}${label}`);
    const timer = setTimeout(() => setBannerText(''), 1400);
    return () => clearTimeout(timer);
  }, [snapshot?.turnBannerSeq, snapshot?.activeTeam, snapshot?.turnNumber, snapshot?.biomeLabel, snapshot?.aiEnabled]);

  const mode = snapshot?.mode || 'move';
  const activeTeam = snapshot?.activeTeam || 'green';
  const turnNumber = snapshot?.turnNumber || 1;
  const winner = snapshot?.winner || null;
  const aiEnabled = snapshot?.aiEnabled ?? true;
  const isAiTurn = Boolean(snapshot?.isAiTurn);
  const resolving = Boolean(snapshot?.resolving);
  const hasSelection = Boolean(snapshot?.selectedUnitId) && !winner && !isAiTurn;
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
          {activeTeam === 'tan' ? (aiEnabled ? 'TAN AI' : 'TAN') : 'GREEN'} · T{turnNumber}
        </span>
        <button
          type="button"
          className="end-turn-btn"
          disabled={resolving || isAiTurn || Boolean(winner)}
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

      <button
        type="button"
        className={`brass-ai-btn ${aiEnabled ? 'is-ai' : 'is-2p'}`}
        data-layout-id="brass-ai-btn"
        aria-label={aiEnabled ? 'Switch to 2 Player' : 'Switch to VS AI'}
        title={aiEnabled ? 'Opponent: AI (tap for 2P)' : 'Opponent: 2P (tap for AI)'}
        onClick={() => hostRef.current?.setAiEnabled(!aiEnabled)}
      >
        {aiEnabled ? 'AI' : '2P'}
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
            <svg className="mode-icon" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M8 2.5v11M4 6.5 8 2.5l4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>MOVE</span>
            <span className={`mode-pip is-move ${canMove ? 'is-ready' : 'is-done'}`}>
              {canMove ? snapshot?.selectedMovesLeft : '✓'}
            </span>
          </button>
          <button
            type="button"
            disabled={!canShoot}
            className={`mode-btn ${mode === 'shoot' && canShoot ? 'is-active is-shoot' : ''} ${!canShoot ? 'is-spent' : ''}`}
            onClick={() => hostRef.current?.setActionMode('shoot')}
          >
            <svg className="mode-icon" viewBox="0 0 16 16" aria-hidden="true">
              <circle cx="8" cy="8" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.7" />
              <path d="M8 1.5v2.6M8 11.9v2.6M1.5 8h2.6M11.9 8h2.6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
            <span>SHOOT</span>
            <span className={`mode-pip is-shoot ${canShoot ? 'is-ready' : 'is-done'}`}>
              {canShoot ? snapshot?.selectedShotsLeft : '✓'}
            </span>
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
