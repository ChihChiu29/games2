import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FlickTracker } from '../src/core/flick_input.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ok - ${name}`);
  } catch (err) {
    console.error(`  FAIL - ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

console.log('Flick Domination core tests');

test('VERSION matches package.json', () => {
  const version = fs.readFileSync(path.join(root, 'VERSION'), 'utf8').trim();
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.version, version);
});

test('layout.json is valid JSON object', () => {
  const layout = JSON.parse(fs.readFileSync(path.join(root, 'src/config/layout.json'), 'utf8'));
  assert.equal(typeof layout, 'object');
  assert.notEqual(layout, null);
});

test('FlickTracker accepts fast straight upward flick', () => {
  const ft = new FlickTracker();
  ft.begin(1, 200, 600, 1000, 'green-1');
  ft.move(1, 200, 560, 1030);
  ft.move(1, 200, 500, 1060);
  const res = ft.end(1, 200, 440, 1090);
  assert.equal(res.ok, true);
  assert.equal(res.targetId, 'green-1');
  assert.ok(res.vy < -1000, `expected strong upward vy, got ${res.vy}`);
  assert.ok(Math.abs(res.vx) < 1e-6);
  assert.ok(res.power > 0.3);
});

test('FlickTracker rejects slow line-drawing drag', () => {
  const ft = new FlickTracker();
  ft.begin(1, 200, 600, 1000, 'green-1');
  ft.move(1, 200, 580, 1120);
  const res = ft.end(1, 200, 560, 1250);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'too_slow');
});

test('FlickTracker auto-expires prolonged hold/drag during move', () => {
  const ft = new FlickTracker();
  ft.begin(1, 200, 600, 1000, 'green-1');
  const mid = ft.move(1, 200, 550, 1320);
  assert.equal(mid.expired, true);
  assert.equal(mid.reason, 'too_slow');
  assert.equal(ft.active, false);
});

test('FlickTracker rejects curved/scribbled line drawing', () => {
  const ft = new FlickTracker();
  ft.begin(1, 200, 600, 1000, 'green-1');
  ft.move(1, 280, 560, 1040);
  ft.move(1, 140, 520, 1080);
  const res = ft.end(1, 220, 570, 1120);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'not_straight');
});

test('FlickTracker rejects tiny tap', () => {
  const ft = new FlickTracker();
  ft.begin(1, 200, 600, 1000, 'green-1');
  const res = ft.end(1, 202, 594, 1030);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'too_short');
});

if (!process.exitCode) {
  console.log(`Passed ${passed} tests.`);
}
