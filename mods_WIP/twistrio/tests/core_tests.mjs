// Twistrio — Headless Core Logic Unit Tests (RunController, SensorInput, PackRegistry)

import assert from 'node:assert/strict';
import { RunController } from '../src/core/run_controller.js';
import { ProgressStore } from '../src/core/progress_store.js';
import { SensorInput } from '../src/core/sensor_input.js';
import { EntitlementStore, PackRegistry } from '../src/core/pack_registry.js';
import { createHoldZone, createTiltTrack } from '../src/core/microgame_helpers.js';
import {
  distanceBetween,
  pointToSegmentDist,
  segmentsIntersect,
} from '../src/core/gesture_input.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

const mockPack = {
  id: 'core_toybox',
  title: 'Core Toybox',
  free: true,
  games: [
    { id: 'dont_wake', title: "Don't Wake!", prompt: "DON'T WAKE!" },
    { id: 'crack_it', title: 'Crack It!', prompt: 'CRACK IT!' },
  ],
};

test('RunController transitions menu -> intermission -> playing -> result -> gameover cleanly', () => {
  const rc = new RunController({ storage: null });
  assert.equal(rc.getState().phase, 'menu');

  rc.startPackRun(mockPack);
  assert.equal(rc.getState().phase, 'intermission');
  assert.equal(rc.getState().lives, 4);
  assert.equal(rc.getState().round, 1);

  rc.beginMicrogame();
  assert.equal(rc.getState().phase, 'playing');

  rc.finishMicrogame(true);
  assert.equal(rc.getState().phase, 'result');
  assert.equal(rc.getState().score, 1);
  assert.equal(rc.getState().lives, 4);

  // Lose 4 times to reach gameover
  for (let i = 0; i < 4; i++) {
    rc.advanceFromResult();
    rc.beginMicrogame();
    rc.finishMicrogame(false);
  }
  assert.equal(rc.getState().lives, 0);
  rc.advanceFromResult();
  assert.equal(rc.getState().phase, 'gameover');
});

test('RunController levels up every 4 rounds and avoids immediate repeat across bag boundaries', () => {
  const rc = new RunController({ storage: null });
  rc.startPackRun(mockPack);
  assert.equal(rc.getState().level, 1);
  assert.equal(rc.getState().levelUpBanner, false);

  let prevId = rc.getState().currentGame.id;
  for (let r = 1; r <= 5; r++) {
    rc.beginMicrogame();
    rc.finishMicrogame(true);
    rc.advanceFromResult();
    const st = rc.getState();
    assert.notEqual(st.currentGame.id, prevId, `immediate repeat at round ${st.round}`);
    prevId = st.currentGame.id;
    if (st.round === 5) {
      assert.equal(st.level, 2);
      assert.equal(st.levelUpBanner, true);
    } else {
      assert.equal(st.levelUpBanner, false);
    }
  }
});

test('SensorInput unwraps 360-degree crossing, recenters cleanly, and fires ratchet ticks', () => {
  let ticks = 0;
  const s = new SensorInput({ onRatchetTick: () => ticks++ });
  s.setRatchet(15);

  s.injectSample({ angleDeg: 170 });
  assert.equal(s.angle, 0); // first sample establishes zero reference

  // Cross +180/-180 boundary clockwise by +25°
  s.injectSample({ angleDeg: -165 });
  assert.equal(Math.round(s.angle), 25);
  assert.ok(ticks >= 1, `expected ratchet tick on 25° turn, got ${ticks}`);

  s.recenter();
  assert.equal(s.angle, 0);
});

test('PackRegistry and EntitlementStore separate free core packs from locked DLC packs', () => {
  const mem = new Map();
  const fakeStorage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, v),
  };
  const store = new EntitlementStore(fakeStorage);
  const reg = new PackRegistry(
    [
      { id: 'core_toybox', free: true, games: [] },
      { id: 'dlc_kitchen', free: false, games: [] },
    ],
    store
  );

  let list = reg.listPacks();
  assert.equal(list[0].unlocked, true);
  assert.equal(list[1].unlocked, false);

  store.unlock('dlc_kitchen');
  list = reg.listPacks();
  assert.equal(list[1].unlocked, true);
});

test('createHoldZone wraps 360-degree angles, charges in-zone, decays out-of-zone, and completes', () => {
  const hz = createHoldZone({ targetDeg: 175, toleranceDeg: 15, holdSec: 0.2, decayRate: 2.0 });

  // -175° is only 10° away from +175° across the ±180° wrap!
  let s = hz.step(-175, 0.1);
  assert.equal(s.inZone, true);
  assert.ok(s.progress > 0.45 && s.progress < 0.55);
  assert.equal(s.completed, false);

  // Move out of zone -> decays
  s = hz.step(0, 0.05);
  assert.equal(s.inZone, false);
  assert.equal(s.progress, 0);

  // Hold in zone for >= 0.2s -> completes
  s = hz.step(170, 0.22);
  assert.equal(s.completed, true);
  assert.equal(s.progress, 1);
});

test('createTiltTrack clamps board tilt and accelerates ball smoothly with tempo', () => {
  const track = createTiltTrack({ startPos: 0, startVel: 0, maxTiltDeg: 20, angleScale: 1.0 });
  const r1 = track.step(60, 0.1, 1.0); // clamped to +20°
  assert.equal(r1.boardDeg, 20);
  assert.ok(r1.vel > 0 && r1.pos > 0);

  const trackFast = createTiltTrack({ startPos: 0, startVel: 0, maxTiltDeg: 20, angleScale: 1.0 });
  const rFast = trackFast.step(60, 0.1, 1.5);
  assert.ok(rFast.vel > r1.vel, 'higher tempo should accelerate faster');
});

test('RunController maps Level 1-2 -> tier 1, Level 3-5 -> tier 2, Level 6+ (round 21+) -> tier 3, and cycles practice', () => {
  const rc = new RunController({ storage: null });
  rc.startPackRun(mockPack);
  assert.equal(rc.getState().level, 1);
  assert.equal(rc.getState().tier, 1);

  const advance = (n) => {
    for (let i = 0; i < n; i++) {
      rc.beginMicrogame();
      rc.finishMicrogame(true);
      rc.advanceFromResult();
    }
  };

  advance(4); // round 5 -> Level 2 -> Tier 1
  assert.equal(rc.getState().round, 5);
  assert.equal(rc.getState().level, 2);
  assert.equal(rc.getState().tier, 1);
  assert.equal(rc.getState().levelUpBanner, true);

  advance(4); // round 9 -> Level 3 -> Tier 2
  assert.equal(rc.getState().round, 9);
  assert.equal(rc.getState().level, 3);
  assert.equal(rc.getState().tier, 2);
  assert.equal(rc.getState().levelUpBanner, true);

  advance(12); // round 21 -> Level 6 -> Tier 3
  assert.equal(rc.getState().round, 21);
  assert.equal(rc.getState().level, 6);
  assert.equal(rc.getState().tier, 3);
  assert.equal(rc.getState().levelUpBanner, true);

  // Practice mode cycles Lv.1 (T1) -> Lv.3 (T2) -> Lv.6 (T3) -> Lv.1 (T1)
  rc.startPracticeGame(mockPack, 'dont_wake');
  assert.equal(rc.getState().level, 1);
  assert.equal(rc.getState().tier, 1);
  advance(1);
  assert.equal(rc.getState().level, 3);
  assert.equal(rc.getState().tier, 2);
  advance(1);
  assert.equal(rc.getState().level, 6);
  assert.equal(rc.getState().tier, 3);
  advance(1);
  assert.equal(rc.getState().level, 1);
  assert.equal(rc.getState().tier, 1);
});

test('Gesture geometry helpers detect intersections, distances, and point-to-segment accurately', () => {
  assert.equal(distanceBetween(0, 0, 3, 4), 5);
  assert.equal(pointToSegmentDist(5, 5, 0, 0, 10, 0), 5);
  assert.equal(segmentsIntersect(0, 0, 10, 10, 0, 10, 10, 0), true);
  assert.equal(segmentsIntersect(0, 0, 10, 0, 0, 5, 10, 5), false);
});

test('RunController schedules pack.boss on round 10, restores 1 lost heart on boss win, and completes Story with Chapter Clear', () => {
  const mem = new Map();
  const fakeStorage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, v),
  };
  const progress = new ProgressStore(fakeStorage);
  const bossPack = {
    ...mockPack,
    boss: { id: 'boss_pancake_tower', title: 'Boss: Pancake Tower!', prompt: 'BOSS: PANCAKE!', isBoss: true },
  };
  const rc = new RunController({ storage: fakeStorage, progress });
  rc.startStoryRun(bossPack);

  // Option B: encountering a regular microgame immediately unlocks it in Play Minigame, while Survival stays locked
  assert.equal(progress.isGameUnlocked(rc.getState().currentGame.id), true);
  assert.equal(progress.isSurvivalUnlocked(), false);

  // Lose 1 heart on round 1, win rounds 2..9
  rc.beginMicrogame();
  rc.finishMicrogame(false);
  rc.advanceFromResult();
  assert.equal(rc.getState().lives, 3);

  for (let r = 2; r <= 9; r++) {
    rc.beginMicrogame();
    rc.finishMicrogame(true);
    rc.advanceFromResult();
  }

  assert.equal(rc.getState().round, 10);
  assert.equal(rc.getState().currentGame.id, 'boss_pancake_tower');
  assert.equal(rc.getState().currentGame.isBoss, true);
  assert.equal(progress.isGameUnlocked('boss_pancake_tower'), false);

  // Clearing the boss restores 1 heart (3 -> 4) and advances to Story 'victory'
  rc.beginMicrogame();
  rc.finishMicrogame(true);
  assert.equal(rc.getState().lives, 4);

  rc.advanceFromResult();
  assert.equal(rc.getState().phase, 'victory');
  assert.equal(rc.getState().chapterJustCleared, true);
  assert.equal(progress.isChapterCleared(bossPack.id), true);
  assert.equal(progress.isSurvivalUnlocked(), true);
  assert.equal(progress.isGameUnlocked('boss_pancake_tower'), true);

  // Survival Mode runs endlessly across unlocked games and tracks survivalBest
  rc.startSurvivalRun(bossPack.games, bossPack.boss);
  assert.equal(rc.getState().mode, 'survival');
  rc.beginMicrogame();
  rc.finishMicrogame(true);
  assert.equal(progress.getSurvivalBest(), 1);

  // Practice mode can launch the boss directly and tracks per-game best
  rc.startPracticeGame(bossPack, 'boss_pancake_tower');
  assert.equal(rc.getState().currentGame.id, 'boss_pancake_tower');
  rc.beginMicrogame();
  rc.finishMicrogame(true);
  assert.equal(progress.getGameBest('boss_pancake_tower'), 1);
});

console.log(`\nAll ${passed} Twistrio core tests passed.`);
