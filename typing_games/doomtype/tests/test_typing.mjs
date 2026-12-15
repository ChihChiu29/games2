import assert from "node:assert/strict";
import { evaluateWordStream, TypingStream, TYPING_CONFIG } from "../web/js/typing.js";

const GUNS = [
  { id: "pistol", words: ["shot"] },
  { id: "shotgun", words: ["buck"] },
  { id: "plasma", words: ["plasma", "burn"] },
  { id: "bfg", words: ["rip", "and", "tear"] },
];

// 1. Single-word trigger
{
  const r = evaluateWordStream(["shot"], GUNS);
  assert.deepEqual(r.triggered.map((t) => t.gun.id), ["pistol"]);
  assert.deepEqual(r.kept, []);
  assert.deepEqual(r.discarded, []);
}

// 2. Multi-word order-independent trigger + single-word + junk removal
{
  const r = evaluateWordStream(["burn", "junkword", "shot", "plasma"], GUNS);
  assert.deepEqual(r.triggered.map((t) => t.gun.id), ["plasma", "pistol"]);
  assert.deepEqual(r.kept, []);
  assert.deepEqual(r.discarded, ["junkword"]);
}

// 3. 3-word out-of-order trigger
{
  const r = evaluateWordStream(["tear", "rip", "and"], GUNS);
  assert.deepEqual(r.triggered.map((t) => t.gun.id), ["bfg"]);
  assert.deepEqual(r.kept, []);
  assert.deepEqual(r.discarded, []);
}

// 4. Partial match kept while junk is discarded
{
  const r = evaluateWordStream(["tear", "typo", "rip"], GUNS);
  assert.deepEqual(r.triggered, []);
  assert.deepEqual(r.kept, ["tear", "rip"]);
  assert.deepEqual(r.discarded, ["typo"]);
}

// 5. Stream keeps partial match across pause and completes on next burst
{
  const s = new TypingStream();
  for (const ch of "tear typo") s.appendChar(ch);
  const r1 = s.update(TYPING_CONFIG.PAUSE_MS + 10, GUNS);
  assert.equal(r1.evaluated, true);
  assert.deepEqual(r1.triggered, []);
  assert.deepEqual(r1.discarded, ["typo"]);
  assert.equal(s.text, "tear ");

  for (const ch of "and rip") s.appendChar(ch);
  const r2 = s.update(TYPING_CONFIG.PAUSE_MS + 10, GUNS);
  assert.equal(r2.evaluated, true);
  assert.deepEqual(r2.triggered.map((t) => t.gun.id), ["bfg"]);
  assert.equal(s.text, "");
}

// 6. Length threshold triggers without pause and preserves in-progress word
{
  const s = new TypingStream();
  for (const ch of "shot buck burn plasma rip") s.appendChar(ch);
  const r = s.update(16, GUNS);
  assert.equal(r.evaluated, true);
  assert.deepEqual(r.triggered.map((t) => t.gun.id), ["pistol", "shotgun", "plasma"]);
  assert.equal(s.text, "rip"); // preserved in-progress word!
}

console.log("ALL TYPING ENGINE UNIT TESTS PASSED!");
