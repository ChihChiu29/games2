import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SensorInput } from './core/sensor_input.js';
import { PaperSfx } from './core/paper_sfx.js';
import { PackRegistry } from './core/pack_registry.js';
import { RunController } from './core/run_controller.js';
import { PhaserMicrogameHost } from './runtime/phaser_host.js';
import { ALL_PACKS } from './packs/index.js';

/* global __APP_VERSION__ */
const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.1.3';

function PaperLivesRow({ lives, maxLives, style }) {
  return (
    <div className="lives-row" style={style}>
      {Array.from({ length: maxLives }).map((_, i) => (
        <div key={i} className={`paper-heart ${i < lives ? '' : 'lost'}`}>
          ♥
        </div>
      ))}
    </div>
  );
}

function ToyIcon({ id }) {
  if (id === 'dont_wake') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden="true">
        {/* Mini papercraft sleeping cat silhouette */}
        <polygon points="16,28 20,11 30,22" fill="#e29969" />
        <polygon points="48,28 44,11 34,22" fill="#e29969" />
        <ellipse cx="32" cy="36" rx="20" ry="16" fill="#f2ebd9" />
        <circle cx="42" cy="31" r="7" fill="#e29969" />
        <path d="M22,35 Q25,38 28,35" fill="none" stroke="#3a2a1d" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M36,35 Q39,38 42,35" fill="none" stroke="#3a2a1d" strokeWidth="2.4" strokeLinecap="round" />
        <polygon points="29,39 35,39 32,43" fill="#dc5747" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      {/* Mini papercraft safe dial silhouette */}
      <rect x="8" y="8" width="48" height="48" rx="10" fill="#55a59f" />
      <circle cx="32" cy="32" r="17" fill="#f8f2e4" />
      <polygon points="32,16 27,26 37,26" fill="#e9ba4b" />
      <circle cx="32" cy="32" r="5" fill="#d9aa42" />
    </svg>
  );
}

// Precompute 16-tooth papercraft gear path matching icon_papercraft.jpg
function buildGearPath(cx, cy, outerR, innerR, teeth = 16) {
  const pts = [];
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.5;
    const a3 = a0 + step * 0.72;
    pts.push(
      `${(cx + Math.cos(a0) * innerR).toFixed(1)},${(cy + Math.sin(a0) * innerR).toFixed(1)}`,
      `${(cx + Math.cos(a1) * outerR).toFixed(1)},${(cy + Math.sin(a1) * outerR).toFixed(1)}`,
      `${(cx + Math.cos(a2) * outerR).toFixed(1)},${(cy + Math.sin(a2) * outerR).toFixed(1)}`,
      `${(cx + Math.cos(a3) * innerR).toFixed(1)},${(cy + Math.sin(a3) * innerR).toFixed(1)}`
    );
  }
  return `M ${pts.join(' L ')} Z`;
}

const GEAR_PATH = buildGearPath(120, 120, 110, 96, 16);

export default function App() {
  const phaserMountRef = useRef(null);
  const hostRef = useRef(null);
  const wheelRef = useRef(null);

  const sfx = useMemo(() => new PaperSfx(), []);
  const sensors = useMemo(
    () =>
      new SensorInput({
        onRatchetTick: () => sfx.play('click'),
      }),
    [sfx]
  );
  const registry = useMemo(() => new PackRegistry(ALL_PACKS), []);

  const [runState, setRunState] = useState(null);
  const [sensorStatus, setSensorStatus] = useState(sensors.status);
  const [muted, setMuted] = useState(false);

  const controller = useMemo(
    () =>
      new RunController({
        onStateChange: (next) => setRunState(next),
      }),
    []
  );

  // Mount persistent Phaser 3 runtime + expose QA hook
  useEffect(() => {
    setRunState(controller.getState());
    sensors.start().then((st) => setSensorStatus(st));

    const host = new PhaserMicrogameHost(phaserMountRef.current);
    hostRef.current = host;

    window.__TWISTRIO__ = {
      version: APP_VERSION,
      getState: () => controller.getState(),
      getSensorStatus: () => ({
        status: sensors.status,
        source: sensors.source,
        angle: sensors.angle,
        smoothAngle: sensors.smoothAngle,
        hasReceivedData: sensors.hasReceivedData,
        ratchetStepDeg: sensors.ratchetStepDeg,
      }),
      injectSensor: (sample) => sensors.injectSample(sample),
      recenter: () => sensors.recenter(),
    };

    return () => {
      sensors.stop();
      host.destroy();
    };
  }, [controller, sensors]);

  // Silky 60fps rAF rotation for the home spinning wheel (0 React re-renders!)
  useEffect(() => {
    if (runState?.phase !== 'menu') return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const deg = sensors.step(dt);
      if (wheelRef.current) {
        wheelRef.current.style.transform = `rotate(${deg.toFixed(2)}deg)`;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [runState?.phase, sensors]);

  // Drive RunController phase transitions (MicrogameRunnerScene owns ratchet cleanup)
  useEffect(() => {
    if (!runState || !hostRef.current) return;

    if (runState.phase === 'menu' || runState.phase === 'gameover') {
      hostRef.current.showIdle();
      return;
    }

    if (runState.phase === 'intermission') {
      sfx.play(runState.speedUpBanner ? 'speedup' : 'paper');
      const delayMs = runState.speedUpBanner ? 1350 : 1050;
      const t = setTimeout(() => {
        controller.beginMicrogame();
      }, delayMs);
      return () => clearTimeout(t);
    }

    if (runState.phase === 'playing' && runState.currentGame) {
      hostRef.current.startMicrogame({
        game: runState.currentGame,
        sensors,
        sfx,
        tempo: runState.tempo,
        onComplete: (won) => controller.finishMicrogame(won),
      });
      return;
    }

    if (runState.phase === 'result') {
      const t = setTimeout(() => {
        controller.advanceFromResult();
      }, 950);
      return () => clearTimeout(t);
    }
  }, [runState?.phase, runState?.round, runState?.currentGame?.id, controller, sensors, sfx]);

  const preparePlay = async () => {
    sfx.unlock();
    sfx.play('paper');
    const st = await sensors.start();
    setSensorStatus(st);
    sensors.recenter();
  };

  const handleStartPack = async (pack) => {
    await preparePlay();
    controller.startPackRun(pack);
  };

  const handlePractice = async (pack, gameId) => {
    await preparePlay();
    controller.startPracticeGame(pack, gameId);
  };

  const handleToggleMute = () => {
    sfx.unlock();
    setMuted(sfx.toggleMute());
  };

  const corePack = registry.listPacks()[0];
  const bestScore = corePack ? controller.getBestScore(corePack.id) : 0;
  const phase = runState?.phase || 'menu';

  return (
    <div className="toybox-viewport">
      <div className="toybox-stage">
        {/* Single Persistent Phaser 3 Craft Stage (Corrugated Frame + Teal Paper Hills + Microgames) */}
        <div ref={phaserMountRef} className="phaser-mount" />

        {/* Subtle Round Paper Corner Pins (Top-Right) */}
        <div className="stage-top-tabs">
          <button
            type="button"
            className="mini-pin-btn"
            title="Recenter Twist"
            onClick={() => {
              sensors.recenter();
              sfx.play('click');
            }}
          >
            ◎
          </button>
          {phase === 'playing' ? (
            <button
              type="button"
              className="mini-pin-btn coral"
              title="Exit to Toybox"
              onClick={() => controller.returnToMenu()}
            >
              ×
            </button>
          ) : (
            <button
              type="button"
              className="mini-pin-btn"
              title="Toggle Sound"
              onClick={handleToggleMute}
            >
              {muted ? '✕' : '♪'}
            </button>
          )}
        </div>

        {/* BOXLESS TACTILE PAPERCRAFT HOME — One Giant Spinning Toy Wheel on the Craft Table */}
        {phase === 'menu' && corePack && (
          <>
            <div className="toybox-home">
              {/* Arched Folded Coral Paper Ribbon (Style #1, ZERO black borders) */}
              <svg className="ribbon-svg" viewBox="0 0 340 104" aria-label="Twistrio">
                <polygon points="62,38 14,48 32,66 20,86 76,74" fill="#c84738" />
                <polygon points="278,38 326,48 308,66 320,86 264,74" fill="#c84738" />
                <polygon points="60,70 76,78 76,62" fill="#a23529" />
                <polygon points="280,70 264,78 264,62" fill="#a23529" />
                <path
                  d="M52,32 Q170,12 288,32 L282,74 Q170,56 58,74 Z"
                  fill="#dc5747"
                />
                <text
                  x="170"
                  y="52"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#f8f2e4"
                  fontSize="32"
                  fontWeight="900"
                  letterSpacing="3"
                >
                  TWISTRIO
                </text>
              </svg>

              {/* Giant Tri-Color Notched Papercraft Gear Wheel (spins live with your phone!) */}
              <div className="wheel-hero">
                <svg
                  ref={wheelRef}
                  className="wheel-svg"
                  viewBox="0 0 240 240"
                  aria-label="Spinning papercraft wheel"
                >
                  <defs>
                    <clipPath id="gearClip">
                      <path d={GEAR_PATH} />
                    </clipPath>
                  </defs>
                  <g clipPath="url(#gearClip)">
                    <path d="M120,120 L120,0 L240,0 L240,185 Z" fill="#e9ba4b" />
                    <path d="M120,120 L240,185 L240,240 L0,240 L0,185 Z" fill="#55a59f" />
                    <path d="M120,120 L0,185 L0,0 L120,0 Z" fill="#dc5747" />
                  </g>
                  {/* Curved cream cut-paper twist arrow */}
                  <path
                    d="M174,126 A54,54 0 1,1 154,76"
                    fill="none"
                    stroke="#f8f2e4"
                    strokeWidth="12"
                    strokeLinecap="round"
                  />
                  <polygon points="164,62 162,92 138,76" fill="#f8f2e4" />
                </svg>

                <button
                  type="button"
                  className="play-medallion"
                  onClick={() => handleStartPack(corePack)}
                >
                  {sensorStatus === 'permission_needed' ? 'ALLOW' : 'PLAY'}
                  {bestScore > 0 && <span>BEST {bestScore}</span>}
                </button>
              </div>

              {/* Loose Die-Cut Toy Medallions Resting on the Rolling Teal Hills */}
              <div className="hill-toys">
                {corePack.games.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className="toy-medallion"
                    onClick={() => handlePractice(corePack, g.id)}
                  >
                    <ToyIcon id={g.id} />
                    <span>{g.title}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="version-mark">v{APP_VERSION}</div>
          </>
        )}

        {/* INTERMISSION CRAFT CARD */}
        {phase === 'intermission' && runState && (
          <div className="paper-overlay-modal">
            <div className="craft-card">
              {runState.speedUpBanner && <div className="speedup-tag">SPEED UP!</div>}
              <div style={{ fontSize: 12, fontWeight: 800, opacity: 0.65, letterSpacing: 1 }}>
                {runState.practiceMode
                  ? 'PRACTICE TOY'
                  : `ROUND ${runState.round} · ${runState.tempo.toFixed(2)}x`}
              </div>
              <div style={{ fontSize: 28, fontWeight: 900, marginTop: 4 }}>
                {runState.currentGame?.prompt}
              </div>
              <PaperLivesRow lives={runState.lives} maxLives={runState.maxLives} />
              <div style={{ fontSize: 13, fontWeight: 900, opacity: 0.78 }}>
                SCORE {runState.score}
              </div>
            </div>
          </div>
        )}

        {/* RESULT STAMP OVERLAY */}
        {phase === 'result' && runState && (
          <div className="paper-overlay-modal">
            <div className="craft-card">
              <div className={`rubber-stamp ${runState.lastOutcome === 'win' ? '' : 'lose'}`}>
                {runState.lastOutcome === 'win' ? 'CLEAR!' : 'OOPS!'}
              </div>
              <PaperLivesRow
                lives={runState.lives}
                maxLives={runState.maxLives}
                style={{ marginTop: 18 }}
              />
            </div>
          </div>
        )}

        {/* GAME OVER CRAFT CARD */}
        {phase === 'gameover' && runState && (
          <div className="paper-overlay-modal">
            <div className="craft-card">
              <div className="rubber-stamp lose" style={{ marginBottom: 14 }}>
                ALL OUT!
              </div>
              <div style={{ fontSize: 26, fontWeight: 900 }}>SCORE {runState.score}</div>
              <div style={{ fontSize: 13, fontWeight: 800, opacity: 0.68, margin: '4px 0 18px' }}>
                BEST {runState.bestScore} · {runState.tempo.toFixed(2)}x
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <button
                  type="button"
                  className="paper-action-btn"
                  onClick={() => {
                    const pack = registry.getPack(runState.packId);
                    if (pack) handleStartPack(pack);
                  }}
                >
                  PLAY AGAIN
                </button>
                <button
                  type="button"
                  className="paper-action-btn secondary"
                  onClick={() => controller.returnToMenu()}
                >
                  TOYBOX
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
