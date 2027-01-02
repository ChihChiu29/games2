import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

if (!process.exitCode) {
  console.log(`Passed ${passed} tests.`);
}
