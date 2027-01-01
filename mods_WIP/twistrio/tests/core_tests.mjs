// Twistrio — Headless Core Logic Unit Tests (RunController, SensorInput, PackRegistry)

import assert from 'node:assert/strict';
import { RunController } from '../src/core/run_controller.js';
import { SensorInput } from '../src/core/sensor_input.js';
import { EntitlementStore, PackRegistry } from '../src/core/pack_registry.js';
import { createHoldZone, createTiltTrack } from '../src/core/microgame_helpers.js';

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

test('RunController ramps tempo every 4 rounds and avoids immediate repeat across bag boundaries', () => {
  const rc = new RunController({ storage: null });
  rc.startPackRun(mockPack);

  let prevId = rc.getState().currentGame.id;
  for (let r = 1; r <= 5; r++) {
    rc.beginMicrogame();
    rc.finishMicrogame(true);
    rc.advanceFromResult();
    const st = rc.getState();
    assert.notEqual(st.currentGame.id, prevId, `immediate repeat at round ${st.round}`);
    prevId = st.currentGame.id;
    if (st.round === 5) {
      assert.equal(st.speedUpBanner, true);
      assert.ok(st.tempo > 1.0, `expected tempo > 1.0, got ${st.tempo}`);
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

console.log(`\nAll ${passed} Twistrio core tests passed.`);
