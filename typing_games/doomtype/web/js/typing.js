/**
 * Heated Non-Stop SPACELESS Word-Stream Typing Engine for DoomType.
 *
 * Rules:
 * - Player types continuous letters (a-z) with NO spaces required!
 * - All guns have 1-3 component words displayed & typed with no spaces.
 * - Evaluation triggers automatically on:
 *   1) Pause in typing (PAUSE_MS = 500ms), OR
 *   2) Buffer length >= MAX_CHARS (24) while actively typing.
 * - Left-to-right spaceless scan + word matching:
 *   (a) Single-word gun -> trigger immediately & consume word.
 *   (b) Multi-word gun (2-3 words, order-independent) -> if all component words
 *       appear anywhere in the stream, trigger gun & consume those words.
 *   (c) Unmatched junk letters -> discard/remove automatically.
 *   (d) Partial match (component word of an owned multi-word gun) -> keep in buffer!
 */

export const TYPING_CONFIG = {
  PAUSE_MS: 500,
  MAX_CHARS: 24,
};

/**
 * Collect all unique component words across owned guns, sorted longest-first.
 */
function getSortedVocab(ownedGuns) {
  const set = new Set();
  for (const g of ownedGuns) {
    for (const w of g.words) set.add(w);
  }
  return [...set].sort((a, b) => b.length - a.length);
}

/**
 * Segment a continuous spaceless string into matched component words, junk chunks,
 * and an optional in-progress prefix at the very end.
 */
export function segmentSpaceless(rawStr, ownedGuns, preserveTailPrefix = false) {
  const s = rawStr.toLowerCase().replace(/[^a-z]/g, "");
  const vocab = getSortedVocab(ownedGuns);
  const segments = []; // { type: 'word' | 'junk' | 'typing', text: string }
  let i = 0;

  while (i < s.length) {
    // 1. Try matching the longest owned component word at position i
    let matched = null;
    for (const w of vocab) {
      if (s.startsWith(w, i)) {
        matched = w;
        break;
      }
    }
    if (matched) {
      segments.push({ type: "word", text: matched });
      i += matched.length;
      continue;
    }

    // 2. If preserving tail prefix (during active typing), check if s.slice(i) is a prefix of any vocab word
    if (preserveTailPrefix) {
      const tail = s.slice(i);
      const isPrefix = vocab.some((w) => w.startsWith(tail));
      if (isPrefix) {
        segments.push({ type: "typing", text: tail });
        break;
      }
    }

    // 3. Otherwise, consume 1 unmatched junk char (merging consecutive junk)
    if (segments.length > 0 && segments[segments.length - 1].type === "junk") {
      segments[segments.length - 1].text += s[i];
    } else {
      segments.push({ type: "junk", text: s[i] });
    }
    i++;
  }

  return segments;
}

/**
 * Evaluate a list of extracted words (plus any raw junk chunks) against owned guns.
 */
export function evaluateWordStream(words, ownedGuns, rawJunk = []) {
  const pool = words
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w.length > 0)
    .map((w) => ({ word: w, used: false }));

  const validMultiWords = new Map();
  for (const gun of ownedGuns) {
    if (gun.words.length <= 1) continue;
    const counts = new Map();
    for (const gw of gun.words) counts.set(gw, (counts.get(gw) || 0) + 1);
    for (const [gw, cnt] of counts.entries()) {
      validMultiWords.set(gw, Math.max(validMultiWords.get(gw) || 0, cnt));
    }
  }

  const triggered = [];
  let progress = true;
  while (progress) {
    progress = false;

    for (let i = 0; i < pool.length; i++) {
      if (pool[i].used) continue;
      const w = pool[i].word;

      // (a) Single-word gun
      let matchedSingle = false;
      for (let gIdx = 0; gIdx < ownedGuns.length; gIdx++) {
        const gun = ownedGuns[gIdx];
        if (gun.words.length === 1 && gun.words[0] === w) {
          pool[i].used = true;
          triggered.push({ gun, gunIndex: gIdx });
          matchedSingle = true;
          progress = true;
          break;
        }
      }
      if (matchedSingle) break;

      // (b) Multi-word gun (order-independent!)
      let matchedMulti = false;
      for (let gIdx = 0; gIdx < ownedGuns.length; gIdx++) {
        const gun = ownedGuns[gIdx];
        if (gun.words.length <= 1 || !gun.words.includes(w)) continue;

        const pickedIndices = [];
        const tempUsed = new Set();
        let allFound = true;

        for (const req of gun.words) {
          let foundIdx = -1;
          if (!tempUsed.has(i) && pool[i].word === req) {
            foundIdx = i;
          } else {
            for (let j = 0; j < pool.length; j++) {
              if (!pool[j].used && !tempUsed.has(j) && pool[j].word === req) {
                foundIdx = j;
                break;
              }
            }
          }
          if (foundIdx === -1) {
            allFound = false;
            break;
          }
          tempUsed.add(foundIdx);
          pickedIndices.push(foundIdx);
        }

        if (allFound) {
          for (const idx of pickedIndices) pool[idx].used = true;
          triggered.push({ gun, gunIndex: gIdx });
          matchedMulti = true;
          progress = true;
          break;
        }
      }
      if (matchedMulti) break;
    }
  }

  // (c) & (d) Keep partial multi-word matches, discard everything else
  const kept = [];
  const keptCounts = new Map();
  const discarded = [...rawJunk];

  for (const item of pool) {
    if (item.used) continue;
    const maxNeeded = validMultiWords.get(item.word) || 0;
    const curKept = keptCounts.get(item.word) || 0;
    if (maxNeeded > 0 && curKept < maxNeeded) {
      kept.push(item.word);
      keptCounts.set(item.word, curKept + 1);
    } else {
      discarded.push(item.word);
    }
  }

  return { triggered, kept, discarded };
}

/**
 * Convenience wrapper: evaluate a raw spaceless string directly.
 */
export function evaluateSpacelessString(rawStr, ownedGuns) {
  const segs = segmentSpaceless(rawStr, ownedGuns, false);
  const words = segs.filter((s) => s.type === "word").map((s) => s.text);
  const junk = segs.filter((s) => s.type === "junk").map((s) => s.text);
  return evaluateWordStream(words, ownedGuns, junk);
}

/**
 * Stateful spaceless typing stream buffer used by the live game loop.
 */
export class TypingStream {
  constructor() {
    this.text = "";
    this.idleMs = 0;
    this.dirty = false;
    this.lastEvalLen = 0;
    this.lastDiscarded = [];
    this.discardFlash = 0;
  }

  clear() {
    this.text = "";
    this.idleMs = 0;
    this.dirty = false;
    this.lastEvalLen = 0;
    this.lastDiscarded = [];
    this.discardFlash = 0;
  }

  appendChar(ch) {
    // Spaces are ignored in spaceless mode (harmless if pressed out of habit)
    if (ch >= "a" && ch <= "z") {
      if (this.text.length < 64) {
        this.text += ch;
        this.idleMs = 0;
        this.dirty = true;
      }
    }
  }

  backspace() {
    if (this.text.length > 0) {
      this.text = this.text.slice(0, -1);
      this.idleMs = 0;
      this.dirty = true;
      this.lastEvalLen = Math.min(this.lastEvalLen, this.text.length);
    }
  }

  update(dtMs, ownedGuns) {
    if (this.discardFlash > 0) {
      this.discardFlash = Math.max(0, this.discardFlash - dtMs / 1000);
    }

    if (this.text.length === 0 || !this.dirty) {
      this.idleMs = 0;
      return { evaluated: false, triggered: [], discarded: [] };
    }

    this.idleMs += dtMs;

    const hitPause = this.idleMs >= TYPING_CONFIG.PAUSE_MS;
    // Length trigger only fires when new chars pushed us past MAX_CHARS since last eval
    const hitLength =
      !hitPause &&
      this.text.length >= TYPING_CONFIG.MAX_CHARS &&
      this.text.length > this.lastEvalLen;

    if (!hitPause && !hitLength) {
      return { evaluated: false, triggered: [], discarded: [] };
    }

    const segs = segmentSpaceless(this.text, ownedGuns, !hitPause);
    let inProgress = "";
    const words = [];
    const junk = [];
    for (const seg of segs) {
      if (seg.type === "word") words.push(seg.text);
      else if (seg.type === "junk") junk.push(seg.text);
      else if (seg.type === "typing") inProgress = seg.text;
    }

    const res = evaluateWordStream(words, ownedGuns, junk);

    // If length check triggered but nothing was consumed/discarded (all kept partials + inProgress),
    // record lastEvalLen so we don't spin at 60Hz and still allow pause timer to complete!
    const nextText = res.kept.join("") + inProgress;
    if (!hitPause && nextText === this.text && res.triggered.length === 0 && res.discarded.length === 0) {
      this.lastEvalLen = this.text.length;
      return { evaluated: false, triggered: [], discarded: [] };
    }

    this.text = nextText;
    this.lastEvalLen = this.text.length;
    this.idleMs = 0;
    this.dirty = inProgress.length > 0;

    if (res.discarded.length > 0) {
      this.lastDiscarded = res.discarded;
      this.discardFlash = 0.7;
    }

    return { evaluated: true, triggered: res.triggered, discarded: res.discarded };
  }

  /**
   * Classify the live spaceless buffer into contiguous color-coded segments for the UI.
   * Returns array of { word, status: 'match' | 'partial' | 'typing' | 'junk' }
   */
  classifyTokens(ownedGuns) {
    if (!this.text) return [];
    const segs = segmentSpaceless(this.text, ownedGuns, true);
    const wordsOnly = segs.filter((s) => s.type === "word").map((s) => s.text);

    const dry = evaluateWordStream(wordsOnly, ownedGuns);
    const matchedWordCounts = new Map();
    for (const t of dry.triggered) {
      for (const gw of t.gun.words) {
        matchedWordCounts.set(gw, (matchedWordCounts.get(gw) || 0) + 1);
      }
    }

    const validMultiCounts = new Map();
    for (const g of ownedGuns) {
      if (g.words.length <= 1) continue;
      const c = new Map();
      for (const w of g.words) c.set(w, (c.get(w) || 0) + 1);
      for (const [w, cnt] of c.entries()) {
        validMultiCounts.set(w, Math.max(validMultiCounts.get(w) || 0, cnt));
      }
    }
    const usedPartialCounts = new Map();

    return segs.map((seg) => {
      if (seg.type === "typing") return { word: seg.text, status: "typing" };
      if (seg.type === "junk") return { word: seg.text, status: "junk" };

      const w = seg.text;
      const mc = matchedWordCounts.get(w) || 0;
      if (mc > 0) {
        matchedWordCounts.set(w, mc - 1);
        return { word: w, status: "match" };
      }
      const maxPart = validMultiCounts.get(w) || 0;
      const curPart = usedPartialCounts.get(w) || 0;
      if (maxPart > 0 && curPart < maxPart) {
        usedPartialCounts.set(w, curPart + 1);
        return { word: w, status: "partial" };
      }
      return { word: w, status: "junk" };
    });
  }

  /** Extract set of matched component words currently in buffer (for sidebar highlight) */
  activeMatchedWords(ownedGuns) {
    if (!this.text) return new Set();
    const segs = segmentSpaceless(this.text, ownedGuns, true);
    return new Set(segs.filter((s) => s.type === "word").map((s) => s.text));
  }

  pauseProgress() {
    if (this.text.length === 0 || !this.dirty) return 0;
    return Math.min(1, this.idleMs / TYPING_CONFIG.PAUSE_MS);
  }
}
