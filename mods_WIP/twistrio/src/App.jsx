import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SensorInput } from './core/sensor_input.js';
import { PaperSfx } from './core/paper_sfx.js';
import { PackRegistry } from './core/pack_registry.js';
import { ProgressStore } from './core/progress_store.js';
import { RunController } from './core/run_controller.js';
import { ControlBadge, ControlIconGlyph } from './core/control_icons.jsx';
import { getStoryById } from './core/stories.js';
import { StoryBookOverlay } from './core/story_book.jsx';
import { PhaserMicrogameHost } from './runtime/phaser_host.js';
import { ALL_PACKS } from './packs/index.js';
import catoHappyUrl from './assets/sprites/cato_happy.png';
import fattySleepUrl from './assets/sprites/fatty_sleep.png';
import playMedallionUrl from './assets/sprites/ui_play_medallion.png';

/* global __APP_VERSION__ */
const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.3.0';

function PaperLivesHud({ lives, maxLives }) {
  return (
    <div className="top-lives-hud" aria-label={`Lives: ${lives} of ${maxLives}`}>
      {Array.from({ length: maxLives }).map((_, i) => (
        <div key={i} className={`paper-heart ${i < lives ? '' : 'lost'}`}>
          ♥
        </div>
      ))}
    </div>
  );
}

// Precompute notched papercraft gear path (used for both hero wheel & config hub card)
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
const CONFIG_GEAR_PATH = buildGearPath(32, 32, 26, 20, 8);

const CONTROL_ACCENTS = {
  twist: '#e9ba4b',
  tap: '#dc5747',
  slice: '#55a59f',
  pinch: '#7da87b',
};

function PaperPadlockIcon({ size = 28, color = '#7a5635' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
      <path
        d="M11 16 V12 A7 7 0 0 1 25 12 V16"
        fill="none"
        stroke={color}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <rect x="7" y="15" width="22" height="16" rx="4" fill={color} />
      <circle cx="18" cy="22" r="2.6" fill="#f8f2e4" />
      <rect x="16.8" y="23" width="2.4" height="4.5" rx="1.2" fill="#f8f2e4" />
    </svg>
  );
}

export default function App() {
  const phaserMountRef = useRef(null);
  const hostRef = useRef(null);
  const wheelRef = useRef(null);
  const toastTimerRef = useRef(null);

  const sfx = useMemo(() => new PaperSfx(), []);
  const sensors = useMemo(
    () =>
      new SensorInput({
        onRatchetTick: () => sfx.play('click'),
      }),
    [sfx]
  );
  const registry = useMemo(() => new PackRegistry(ALL_PACKS), []);
  const progress = useMemo(() => new ProgressStore(), []);

  const [runState, setRunState] = useState(null);
  const [progressSnap, setProgressSnap] = useState(() => progress.getSnapshot());
  const [sensorStatus, setSensorStatus] = useState(sensors.status);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(() => sfx.getVolume());
  const [configOpen, setConfigOpen] = useState(false);
  const [homeView, setHomeView] = useState('title'); // 'title' | 'hub' | 'chapters' | 'minigames'
  const [pendingStory, setPendingStory] = useState(null); // { story, pack }
  const [toastMsg, setToastMsg] = useState(null);

  const showToast = (msg) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 2300);
  };

  const controller = useMemo(
    () =>
      new RunController({
        progress,
        onStateChange: (next) => {
          setRunState(next);
          setProgressSnap(progress.getSnapshot());
        },
      }),
    [progress]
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
      getProgress: () => progress.getSnapshot(),
      setHomeView: (v) => setHomeView(v),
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
      startPractice: (gameId) => {
        const pack = registry.listPacks()[0];
        if (!pack) return null;
        sensors.recenter();
        return controller.startPracticeGame(pack, gameId);
      },
      openStory: (storyId) => {
        const story = getStoryById(storyId);
        const pack = registry.listPacks()[0];
        if (!story) return false;
        setPendingStory({ story, pack });
        return true;
      },
    };

    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      sensors.stop();
      host.destroy();
    };
  }, [controller, progress, registry, sensors]);

  // Silky 60fps rAF rotation for the home spinning wheel (0 React re-renders!)
  useEffect(() => {
    if (runState?.phase !== 'menu' || homeView !== 'title') return;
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
  }, [runState?.phase, homeView, sensors]);

  // Drive RunController phase transitions (MicrogameRunnerScene owns ratchet cleanup + auto-recenter)
  useEffect(() => {
    if (!runState || !hostRef.current) return;

    if (runState.phase === 'menu' || runState.phase === 'gameover' || runState.phase === 'victory') {
      hostRef.current.showIdle();
      if (runState.phase === 'victory') {
        sfx.play('levelup');
        sensors.hapticTick('heavy');
      }
      return;
    }

    if (runState.phase === 'intermission') {
      if (runState.levelUpBanner) {
        sfx.play('levelup');
        sensors.hapticTick('heavy');
        setTimeout(() => sensors.hapticTick('medium'), 140);
      } else {
        sfx.play('paper');
      }
      const delayMs = runState.levelUpBanner ? 1750 : 1100;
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
        level: runState.level || 1,
        tier: runState.tier || 1,
        onComplete: (won) => controller.finishMicrogame(won),
      });
      return;
    }

    if (runState.phase === 'result') {
      // Clear failed microgame entities immediately so fallen objects never linger behind OOPS!
      if (runState.lastOutcome === 'lose') {
        hostRef.current.showIdle();
      }
      const t = setTimeout(() => {
        controller.advanceFromResult();
      }, 950);
      return () => clearTimeout(t);
    }
  }, [runState?.phase, runState?.round, runState?.currentGame?.id, runState?.lastOutcome, controller, sensors, sfx]);

  const preparePlay = async () => {
    setConfigOpen(false);
    sfx.unlock();
    sfx.play('paper');
    const st = await sensors.start();
    setSensorStatus(st);
    sensors.recenter();
  };

  const handleOpenHub = async () => {
    await preparePlay();
    setHomeView('hub');
  };

  const handleSelectChapter = async (pack) => {
    await preparePlay();
    const story = pack?.storyId ? getStoryById(pack.storyId) : null;
    if (story) {
      setPendingStory({ story, pack });
    } else {
      controller.startStoryRun(pack);
    }
  };

  const handleStoryFinish = () => {
    const pack = pendingStory?.pack;
    setPendingStory(null);
    if (pack) {
      sensors.recenter();
      controller.startStoryRun(pack);
    }
  };

  const handleStartSurvival = async () => {
    if (!progressSnap.survivalUnlocked) {
      sfx.unlock();
      sfx.play('click');
      showToast('Beat Chapter 1 to unlock Survival!');
      return;
    }
    const unlockedSet = new Set(progressSnap.unlockedGames);
    const unlockedGames = [];
    let survivalBoss = null;
    for (const pack of registry.listPacks()) {
      for (const g of pack.games || []) {
        if (unlockedSet.has(g.id)) unlockedGames.push(g);
      }
      if (pack.boss && unlockedSet.has(pack.boss.id) && !survivalBoss) {
        survivalBoss = pack.boss;
      }
    }
    if (unlockedGames.length === 0) {
      showToast('Play Story to unlock minigames first!');
      return;
    }
    await preparePlay();
    controller.startSurvivalRun(unlockedGames, survivalBoss);
  };

  const handleStartPractice = async (pack, game) => {
    const unlocked = progressSnap.unlockedGames.includes(game.id);
    if (!unlocked) {
      sfx.unlock();
      sfx.play('click');
      showToast(game.isBoss ? 'Beat Chapter 1 Boss to unlock!' : 'Encounter in Story to unlock!');
      return;
    }
    await preparePlay();
    controller.startPracticeGame(pack, game.id);
  };

  const handleReturnFromRun = () => {
    sfx.play('click');
    setPendingStory(null);
    const mode = runState?.mode;
    if (mode === 'practice') {
      setHomeView('minigames');
    } else if (mode === 'story') {
      setHomeView('chapters');
    } else {
      setHomeView('hub');
    }
    controller.returnToMenu();
  };

  const handleBackNav = () => {
    sfx.play('click');
    if (homeView === 'hub') {
      setHomeView('title');
    } else {
      setHomeView('hub');
    }
  };

  const handleToggleMute = () => {
    sfx.unlock();
    setMuted(sfx.toggleMute());
  };

  const handleVolumeChange = (e) => {
    sfx.unlock();
    const next = parseFloat(e.target.value);
    const applied = sfx.setVolume(next);
    setVolume(applied);
    if (applied > 0 && muted) setMuted(false);
    sfx.play('click');
  };

  const corePack = registry.listPacks()[0];
  const allCatalogGames = useMemo(() => {
    if (!corePack) return [];
    return corePack.boss ? [...corePack.games, corePack.boss] : [...corePack.games];
  }, [corePack]);

  const unlockedSet = useMemo(() => new Set(progressSnap.unlockedGames), [progressSnap.unlockedGames]);
  const unlockedCount = allCatalogGames.filter((g) => unlockedSet.has(g.id)).length;
  const chapter1Cleared = corePack ? progressSnap.clearedChapters.includes(corePack.id) : false;
  const bestScore = corePack ? controller.getBestScore(corePack.id) : 0;
  const phase = runState?.phase || 'menu';
  const showTopLives =
    runState &&
    runState.mode !== 'practice' &&
    (phase === 'intermission' || phase === 'playing' || phase === 'result');

  return (
    <div className="toybox-viewport">
      <div className="toybox-stage">
        {/* Single Persistent Phaser 3 Craft Stage (Corrugated Frame + Teal Paper Hills + Microgames) */}
        <div ref={phaserMountRef} className="phaser-mount" />

        {/* Always-Visible Top-Left 4 Hearts HUD during Story / Survival runs */}
        {showTopLives && (
          <PaperLivesHud lives={runState.lives} maxLives={runState.maxLives} />
        )}

        {/* Back button on Hub / Chapter Select / Minigames (Top-Left) */}
        {phase === 'menu' && homeView !== 'title' && !pendingStory && (
          <div className="stage-top-left">
            <button
              type="button"
              className="mini-pin-btn"
              title="Back"
              aria-label="Back"
              onClick={handleBackNav}
            >
              ←
            </button>
          </div>
        )}

        {/* Single Clean Top-Right Corner Pin (Mute on Menu, Exit during Run — auto-recenter replaces ◎) */}
        {!pendingStory && (
          <div className="stage-top-tabs">
            {phase === 'playing' || phase === 'intermission' || phase === 'result' ? (
              <button
                type="button"
                className="mini-pin-btn coral"
                title="Exit Run"
                aria-label="Exit Run"
                onClick={handleReturnFromRun}
              >
                ×
              </button>
            ) : (
              <button
                type="button"
                className="mini-pin-btn"
                title="Toggle Sound"
                aria-label="Toggle Sound"
                onClick={handleToggleMute}
              >
                {muted || volume <= 0.001 ? '✕' : '♪'}
              </button>
            )}
          </div>
        )}

        {/* Ephemeral Papercraft Toast Banner (Single Notification Bus) */}
        {toastMsg && (
          <div className="paper-toast" role="status" aria-live="polite">
            {toastMsg}
          </div>
        )}

        {/* BOXLESS TACTILE PAPERCRAFT HOME — Title View */}
        {phase === 'menu' && homeView === 'title' && corePack && (
          <>
            <div className="toybox-home">
              {/* Arched Folded Coral Paper Ribbon */}
              <svg className="ribbon-svg" viewBox="0 0 340 104" aria-label="Cato & Fatty">
                <polygon points="54,38 10,48 28,66 16,86 70,74" fill="#c84738" />
                <polygon points="286,38 330,48 312,66 324,86 270,74" fill="#c84738" />
                <polygon points="52,70 68,78 68,62" fill="#a23529" />
                <polygon points="288,70 272,78 272,62" fill="#a23529" />
                <path
                  d="M44,31 Q170,11 296,31 L290,74 Q170,55 50,74 Z"
                  fill="#dc5747"
                />
                <text
                  x="170"
                  y="52"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#f8f2e4"
                  fontSize="27"
                  fontWeight="900"
                  letterSpacing="2.2"
                >
                  CATO &amp; FATTY
                </text>
              </svg>

              {/* Classic Tri-Color Notched Gear Wheel + Sweeping Twist Arrow + Tap / Slice / Pinch Hand Icons */}
              <div className="wheel-hero">
                <svg
                  ref={wheelRef}
                  className="wheel-svg"
                  viewBox="0 0 240 240"
                  aria-label="Spinning papercraft multi-tactile wheel"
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

                  {/* 3 Cut-Paper Gesture Icons dead-centered inside each colored sector (r=72) */}
                  {/* Coral Sector (Top-Left, -150°): TAP */}
                  <g transform="translate(58, 84) scale(0.95) translate(-20, -20)">
                    <ControlIconGlyph type="tap" color="#f8f2e4" />
                  </g>
                  {/* Mustard Sector (Top-Right, -30°): SLICE */}
                  <g transform="translate(182, 84) scale(0.95) translate(-20, -20)">
                    <ControlIconGlyph type="slice" color="#f8f2e4" />
                  </g>
                  {/* Teal Sector (Bottom, +90°): PINCH */}
                  <g transform="translate(120, 192) scale(0.95) translate(-20, -20)">
                    <ControlIconGlyph type="pinch" color="#f8f2e4" />
                  </g>
                </svg>

                <button
                  type="button"
                  className="play-medallion"
                  style={{ backgroundImage: `url(${playMedallionUrl})` }}
                  onClick={handleOpenHub}
                >
                  {sensorStatus === 'permission_needed' ? 'ALLOW' : 'PLAY'}
                </button>
              </div>

              {/* Expanded Bottom Diorama: Bigger Cato & Fatty filling left-to-right and higher up */}
              <div className="home-bottom-row">
                <div className="cato-peek-wrap" aria-label="Cato">
                  <span className="duo-name-tag cato-tag">CATO</span>
                  <img
                    src={catoHappyUrl}
                    alt="Cato"
                    className="cato-peek-img"
                    draggable="false"
                  />
                </div>

                <div className="fatty-peek-wrap" aria-label="Fatty">
                  <span className="duo-name-tag fatty-tag">FATTY</span>
                  <div className="fatty-zzz" aria-hidden="true">
                    <span className="zzz-char z1">z</span>
                    <span className="zzz-char z2">Z</span>
                    <span className="zzz-char z3">z</span>
                  </div>
                  <img
                    src={fattySleepUrl}
                    alt="Fatty"
                    className="fatty-peek-img"
                    draggable="false"
                  />
                </div>
              </div>
            </div>
            <div className="version-mark">v{APP_VERSION}</div>
          </>
        )}

        {/* MODE HUB PAGE — Tactile 2x2 Papercraft Scrapbook Board */}
        {phase === 'menu' && homeView === 'hub' && !pendingStory && (
          <div className="hub-screen" aria-label="Mode Select">
            <svg className="chapter-ribbon-svg" viewBox="0 0 340 94" aria-label="Toybox Hub">
              <polygon points="48,34 10,44 26,60 16,78 66,66" fill="#c84738" />
              <polygon points="292,34 330,44 314,60 324,78 274,66" fill="#c84738" />
              <path d="M40,27 Q170,9 300,27 L294,68 Q170,51 46,68 Z" fill="#dc5747" />
              <text
                x="170"
                y="47"
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#f8f2e4"
                fontSize="23"
                fontWeight="900"
                letterSpacing="2"
              >
                PLAY MODE
              </text>
            </svg>

            <div className="hub-grid">
              {/* 1. STORY */}
              <button
                type="button"
                className="hub-card hub-story"
                onClick={() => {
                  sfx.unlock();
                  sfx.play('paper');
                  setHomeView('chapters');
                }}
              >
                <span className="chapter-brad" aria-hidden="true" />
                {chapter1Cleared && <span className="hub-badge-stamp">CLEAR ★</span>}
                <div className="hub-icon-wrap" aria-hidden="true">
                  <svg viewBox="0 0 64 64" width="54" height="54">
                    <path d="M10 16 Q21 12 32 18 L32 50 Q21 44 10 48 Z" fill="#f8f2e4" />
                    <path d="M54 16 Q43 12 32 18 L32 50 Q43 44 54 48 Z" fill="#efe2c8" />
                    <path d="M32 18 L32 50" stroke="#c39b6d" strokeWidth="2.5" />
                    <circle cx="21" cy="30" r="4.5" fill="#e9ba4b" />
                    <rect x="38" y="25" width="11" height="3.2" rx="1.6" fill="#55a59f" />
                    <rect x="38" y="32" width="9" height="3.2" rx="1.6" fill="#dc5747" />
                    <rect x="38" y="39" width="10" height="3.2" rx="1.6" fill="#c39b6d" />
                  </svg>
                </div>
                <div className="hub-card-title">STORY</div>
              </button>

              {/* 2. SURVIVAL */}
              <button
                type="button"
                className={`hub-card hub-survival ${progressSnap.survivalUnlocked ? '' : 'locked'}`}
                onClick={handleStartSurvival}
              >
                <span className="chapter-brad" aria-hidden="true" />
                <div className="hub-icon-wrap" aria-hidden="true">
                  {progressSnap.survivalUnlocked ? (
                    <svg viewBox="0 0 64 64" width="54" height="54">
                      <path
                        d="M36 8 L17 35 H31 L27 56 L47 28 H33 Z"
                        fill="#f8f2e4"
                      />
                    </svg>
                  ) : (
                    <PaperPadlockIcon size={44} color="#7a5635" />
                  )}
                </div>
                <div className="hub-card-title">SURVIVAL</div>
                <div className="hub-card-sub">
                  {progressSnap.survivalUnlocked
                    ? progressSnap.survivalBest > 0
                      ? `BEST ${progressSnap.survivalBest}`
                      : 'ENDLESS'
                    : 'BEAT CH.1'}
                </div>
              </button>

              {/* 3. PLAY MINIGAME */}
              <button
                type="button"
                className="hub-card hub-minigames"
                onClick={() => {
                  sfx.unlock();
                  sfx.play('paper');
                  setHomeView('minigames');
                }}
              >
                <span className="chapter-brad" aria-hidden="true" />
                <div className="hub-icon-wrap" aria-hidden="true">
                  <svg viewBox="0 0 64 64" width="54" height="54">
                    <rect x="10" y="10" width="19" height="19" rx="5" fill="#f8f2e4" />
                    <rect x="35" y="10" width="19" height="19" rx="5" fill="#e9ba4b" />
                    <rect x="10" y="35" width="19" height="19" rx="5" fill="#dc5747" />
                    <rect x="35" y="35" width="19" height="19" rx="5" fill="#f8f2e4" />
                    <circle cx="19.5" cy="19.5" r="3" fill="#55a59f" />
                    <circle cx="44.5" cy="44.5" r="3" fill="#55a59f" />
                  </svg>
                </div>
                <div className="hub-card-title">MINIGAMES</div>
                <div className="hub-card-sub">
                  {unlockedCount} / {allCatalogGames.length}
                </div>
              </button>

              {/* 4. CONFIG */}
              <button
                type="button"
                className="hub-card hub-config"
                onClick={() => {
                  sfx.unlock();
                  sfx.play('click');
                  setConfigOpen(true);
                }}
              >
                <span className="chapter-brad" aria-hidden="true" />
                <div className="hub-icon-wrap" aria-hidden="true">
                  <svg viewBox="0 0 64 64" width="54" height="54">
                    <path d={CONFIG_GEAR_PATH} fill="#7a5635" />
                    <circle cx="32" cy="32" r="9.5" fill="#f8f2e4" />
                    <circle cx="32" cy="32" r="4.5" fill="#e9ba4b" />
                  </svg>
                </div>
                <div className="hub-card-title">CONFIG</div>
              </button>
            </div>
          </div>
        )}

        {/* CHAPTER SELECT PAGE — Tactile Papercraft Chapter Board */}
        {phase === 'menu' && homeView === 'chapters' && !pendingStory && corePack && (
          <div className="chapter-select-screen" aria-label="Chapter Select">
            <svg className="chapter-ribbon-svg" viewBox="0 0 340 94" aria-label="Select Chapter">
              <polygon points="48,34 10,44 26,60 16,78 66,66" fill="#428c86" />
              <polygon points="292,34 330,44 314,60 324,78 274,66" fill="#428c86" />
              <path d="M40,27 Q170,9 300,27 L294,68 Q170,51 46,68 Z" fill="#55a59f" />
              <text
                x="170"
                y="47"
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#f8f2e4"
                fontSize="22"
                fontWeight="900"
                letterSpacing="1.8"
              >
                STORY CHAPTERS
              </text>
            </svg>

            <div className="chapter-grid">
              <button
                type="button"
                className="chapter-postcard"
                onClick={() => handleSelectChapter(corePack)}
              >
                <span className="chapter-brad" aria-hidden="true" />
                {chapter1Cleared && <span className="chapter-clear-stamp">CLEAR ★</span>}
                <span className="chapter-tag">CHAPTER {corePack.chapterNumber || 1}</span>
                <div className="chapter-art-wrap">
                  <img
                    src={fattySleepUrl}
                    alt="Fatty napping"
                    className="chapter-art-img"
                    draggable="false"
                  />
                </div>
                <div className="chapter-title">{corePack.chapterTitle || 'Drowsy Afternoon'}</div>
                {bestScore > 0 && <div className="chapter-best">BEST {bestScore}</div>}
              </button>
            </div>
          </div>
        )}

        {/* PLAY MINIGAME PAGE — Compact Papercraft Icon Grid */}
        {phase === 'menu' && homeView === 'minigames' && !pendingStory && corePack && (
          <div className="minigame-select-screen" aria-label="Play Minigame">
            <svg className="chapter-ribbon-svg" viewBox="0 0 340 94" aria-label="Play Minigame">
              <polygon points="48,34 10,44 26,60 16,78 66,66" fill="#c7952d" />
              <polygon points="292,34 330,44 314,60 324,78 274,66" fill="#c7952d" />
              <path d="M40,27 Q170,9 300,27 L294,68 Q170,51 46,68 Z" fill="#e9ba4b" />
              <text
                x="170"
                y="47"
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#3a2a1d"
                fontSize="21"
                fontWeight="900"
                letterSpacing="1.6"
              >
                PLAY MINIGAME
              </text>
            </svg>

            <div className="minigame-count-pill">
              {unlockedCount} OF {allCatalogGames.length} UNLOCKED
            </div>

            <div className="minigame-grid">
              {allCatalogGames.map((game) => {
                const isUnlocked = unlockedSet.has(game.id);
                const gameBest = progressSnap.gameBestScores[game.id] || 0;
                const ctrl = game.control || 'twist';
                const accent = CONTROL_ACCENTS[ctrl] || '#e9ba4b';
                return (
                  <button
                    key={game.id}
                    type="button"
                    className={`minigame-tile ${isUnlocked ? '' : 'locked'} ${game.isBoss ? 'boss' : ''}`}
                    onClick={() => handleStartPractice(corePack, game)}
                  >
                    <span className="tile-brad" aria-hidden="true" />
                    {game.isBoss && <span className="tile-boss-tag">BOSS</span>}
                    <div
                      className="tile-medallion"
                      style={{ background: isUnlocked ? accent : '#d2c0a1' }}
                    >
                      {isUnlocked ? (
                        <svg viewBox="0 0 40 40" width="28" height="28" aria-hidden="true">
                          <ControlIconGlyph type={ctrl} color="#f8f2e4" />
                        </svg>
                      ) : (
                        <PaperPadlockIcon size={24} color="#7a5635" />
                      )}
                    </div>
                    <div className="tile-title">
                      {isUnlocked ? game.title : game.isBoss ? 'BOSS ???' : '???'}
                    </div>
                    {isUnlocked && gameBest > 0 && (
                      <div className="tile-best">BEST {gameBest}</div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* UNIFIED CARTOON-BOOK STORYTELLING OVERLAY (Reusable across all chapters) */}
        {pendingStory && phase === 'menu' && (
          <StoryBookOverlay
            story={pendingStory.story}
            sfx={sfx}
            onFinish={handleStoryFinish}
          />
        )}

        {/* PAPERCRAFT CONFIG DIALOG (Unified Dialog Overlay) */}
        {configOpen && phase === 'menu' && (
          <div
            className="paper-overlay-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Settings"
            onClick={() => setConfigOpen(false)}
          >
            <div className="craft-card config-card" onClick={(e) => e.stopPropagation()}>
              <div className="config-ribbon">SETTINGS</div>

              <div className="config-row">
                <div className="config-row-head">
                  <span className="config-label">MUSIC &amp; SOUND</span>
                  <span className="config-val">
                    {muted || volume <= 0.001 ? 'OFF' : `${Math.round(volume * 100)}%`}
                  </span>
                </div>
                <input
                  type="range"
                  className="paper-slider"
                  min="0"
                  max="1"
                  step="0.05"
                  value={muted ? 0 : volume}
                  aria-label="Game Music Volume"
                  onChange={handleVolumeChange}
                />
              </div>

              <button
                type="button"
                className="paper-action-btn"
                style={{ marginTop: 18 }}
                onClick={() => {
                  sfx.play('paper');
                  setConfigOpen(false);
                }}
              >
                DONE
              </button>
            </div>
          </div>
        )}

        {/* INTERMISSION CRAFT CARD + BIG LEVEL UP TAKEOVER + CONTROL HINT BADGE */}
        {phase === 'intermission' && runState && (
          <div className={`paper-overlay-modal ${runState.levelUpBanner ? 'levelup-backdrop' : ''}`}>
            <div className={`craft-card ${runState.levelUpBanner ? 'levelup-card' : ''}`}>
              {runState.levelUpBanner && (
                <div className="levelup-burst" aria-label={`Level Up! Level ${runState.level}`}>
                  <div className="levelup-confetti" aria-hidden="true">
                    <span className="conf c1" />
                    <span className="conf c2" />
                    <span className="conf c3" />
                    <span className="conf c4" />
                    <span className="conf c5" />
                    <span className="conf c6" />
                    <span className="conf c7" />
                    <span className="conf c8" />
                  </div>
                  <div className="levelup-ribbon">LEVEL UP!</div>
                  <div className="levelup-seal">LV.{runState.level}</div>
                </div>
              )}
              <div style={{ fontSize: 12, fontWeight: 800, opacity: 0.65, letterSpacing: 1 }}>
                {runState.mode === 'practice'
                  ? `MINIGAME · LV.${runState.level} · ${'★'.repeat(runState.tier || 1)}`
                  : runState.mode === 'survival'
                    ? `SURVIVAL · R${runState.round} · LV.${runState.level}`
                    : `ROUND ${runState.round} · LV.${runState.level} · ${'★'.repeat(runState.tier || 1)}`}
              </div>
              <div style={{ fontSize: 28, fontWeight: 900, marginTop: 4 }}>
                {runState.currentGame?.prompt}
              </div>
              <div className="intermission-control-wrap">
                <ControlBadge type={runState.currentGame?.control || 'twist'} />
              </div>
              <div style={{ fontSize: 13, fontWeight: 900, opacity: 0.78 }}>
                SCORE {runState.score}
              </div>
            </div>
          </div>
        )}

        {/* IN-GAME SUBTLE CONTROL HINT PILL ABOVE FUSE TIMER */}
        {phase === 'playing' && runState?.currentGame && (
          <div className="playing-control-hint" aria-hidden="true">
            <ControlBadge type={runState.currentGame.control || 'twist'} compact />
          </div>
        )}

        {/* RESULT STAMP OVERLAY */}
        {phase === 'result' && runState && (
          <div className="paper-overlay-modal">
            <div className="craft-card">
              <div className={`rubber-stamp ${runState.lastOutcome === 'win' ? '' : 'lose'}`}>
                {runState.lastOutcome === 'win' ? 'CLEAR!' : 'OOPS!'}
              </div>
              <div style={{ fontSize: 14, fontWeight: 900, opacity: 0.72, marginTop: 14 }}>
                SCORE {runState.score}
              </div>
            </div>
          </div>
        )}

        {/* CHAPTER VICTORY CRAFT CARD */}
        {phase === 'victory' && runState && (
          <div className="paper-overlay-modal">
            <div className="craft-card">
              <div className="rubber-stamp" style={{ marginBottom: 12 }}>
                CHAPTER CLEAR!
              </div>
              <div style={{ fontSize: 24, fontWeight: 900 }}>
                {runState.packTitle || 'Drowsy Afternoon'}
              </div>
              <div style={{ fontSize: 14, fontWeight: 800, opacity: 0.74, margin: '6px 0 12px' }}>
                SCORE {runState.score} · {runState.lives} HEARTS LEFT
              </div>
              {runState.chapterJustCleared && (
                <div className="unlock-ribbon-note">
                  SURVIVAL &amp; ALL MINIGAMES UNLOCKED!
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
                <button
                  type="button"
                  className="paper-action-btn"
                  onClick={handleStartSurvival}
                >
                  PLAY SURVIVAL
                </button>
                <button
                  type="button"
                  className="paper-action-btn secondary"
                  onClick={() => {
                    sfx.play('click');
                    setHomeView('hub');
                    controller.returnToMenu();
                  }}
                >
                  MODE HUB
                </button>
              </div>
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
                BEST {runState.bestScore} · REACHED LV.{runState.level}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <button
                  type="button"
                  className="paper-action-btn"
                  onClick={() => {
                    if (runState.mode === 'survival') {
                      handleStartSurvival();
                    } else {
                      const pack = registry.getPack(runState.packId);
                      if (pack) {
                        sensors.recenter();
                        controller.startStoryRun(pack);
                      }
                    }
                  }}
                >
                  PLAY AGAIN
                </button>
                <button
                  type="button"
                  className="paper-action-btn secondary"
                  onClick={handleReturnFromRun}
                >
                  BACK
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
