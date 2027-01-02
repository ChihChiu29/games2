import assert from "node:assert/strict";
import { evaluateSpacelessString, TypingStream, TYPING_CONFIG } from "../web/js/typing.js";

const GUNS = [
  { id: "pistol", words: ["shot"] },
  { id: "shotgun", words: ["buck"] },
  { id: "plasma", words: ["plasma", "bolt"] },
  { id: "bfg", words: ["rip", "and", "tear"] },
];

// 1. Single-word trigger (no space)
{
  const r = evaluateSpacelessString("shot", GUNS);
  assert.deepEqual(r.triggered.map((t) => t.gun.id), ["pistol"]);
  assert.deepEqual(r.kept, []);
  assert.deepEqual(r.discarded, []);
}

// 2. Spaceless multi-word order-independent + single-word + junk removal
{
  const r = evaluateSpacelessString("boltxyzshotplasma", GUNS);
  assert.deepEqual(r.triggered.map((t) => t.gun.id), ["plasma", "pistol"]);
  assert.deepEqual(r.kept, []);
  assert.deepEqual(r.discarded, ["xyz"]);
}

// 3. 3-word out-of-order spaceless trigger
{
  const r = evaluateSpacelessString("tearripand", GUNS);
  assert.deepEqual(r.triggered.map((t) => t.gun.id), ["bfg"]);
  assert.deepEqual(r.kept, []);
  assert.deepEqual(r.discarded, []);
}

// 4. Partial match kept while junk is discarded (spaceless)
{
  const r = evaluateSpacelessString("tearzzrip", GUNS);
  assert.deepEqual(r.triggered, []);
  assert.deepEqual(r.kept, ["tear", "rip"]);
  assert.deepEqual(r.discarded, ["zz"]);
}

// 5. Stream keeps partial match across pause and completes on next spaceless burst
{
  const s = new TypingStream();
  for (const ch of "tearzz") s.appendChar(ch);
  const r1 = s.update(TYPING_CONFIG.PAUSE_MS + 10, GUNS);
  assert.equal(r1.evaluated, true);
  assert.deepEqual(r1.triggered, []);
  assert.deepEqual(r1.discarded, ["zz"]);
  assert.equal(s.text, "tear");

  for (const ch of "andrip") s.appendChar(ch);
  const r2 = s.update(TYPING_CONFIG.PAUSE_MS + 10, GUNS);
  assert.equal(r2.evaluated, true);
  assert.deepEqual(r2.triggered.map((t) => t.gun.id), ["bfg"]);
  assert.equal(s.text, "");
}

// 6. Length threshold triggers without pause and preserves in-progress word tail
{
  const s = new TypingStream();
  // "shotbuckboltshotplasmarip" -> 25 chars (>= MAX_CHARS=24), tail "ri" preserved as typing!
  for (const ch of "shotbuckboltshotplasmari") s.appendChar(ch);
  const r = s.update(16, GUNS);
  assert.equal(r.evaluated, true);
  assert.deepEqual(r.triggered.map((t) => t.gun.id), ["pistol", "shotgun", "plasma", "pistol"]);
  assert.equal(s.text, "ri");
}

// 7. No 60Hz spin-loop when long kept partials are present + typing next word pauses cleanly
{
  const MULTI = [
    { id: "g1", words: ["alpha", "one"] },
    { id: "g2", words: ["bravo", "two"] },
    { id: "g3", words: ["delta", "six"] },
    { id: "g4", words: ["gamma", "ten"] },
    { id: "g5", words: ["omega", "fox"] },
  ];
  const s = new TypingStream();
  for (const ch of "alphabravodeltagammaomega") s.appendChar(ch); // 25 chars all partials
  s.update(TYPING_CONFIG.PAUSE_MS + 10, MULTI);
  assert.equal(s.text, "alphabravodeltagammaomega");
  // Typing "on" + waiting 520ms should NOT spin-loop and should fire when "e" is added + paused
  for (const ch of "one") s.appendChar(ch);
  let evals = 0;
  let fired = [];
  for (let f = 0; f < 40; f++) {
    const r = s.update(16, MULTI);
    if (r.evaluated) { evals++; fired.push(...r.triggered.map((t) => t.gun.id)); }
  }
  assert.equal(evals, 1, "Should evaluate exactly once, not spin at 60Hz!");
  assert.deepEqual(fired, ["g1"]);
}

console.log("ALL SPACELESS TYPING ENGINE UNIT TESTS PASSED!");
