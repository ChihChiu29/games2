/**
 * Heated Non-Stop Word-Stream Typing Engine for DoomType.
 *
 * Rules:
 * - Player types space-separated words continuously (no Enter required).
 * - Evaluation triggers automatically on:
 *   1) Pause in typing (PAUSE_MS = 500ms), OR
 *   2) Completed words >= MAX_WORDS (4) OR buffer length >= MAX_CHARS (36).
 * - Scan words from beginning:
 *   (a) Single-word gun -> trigger immediately & consume word.
 *   (b) Multi-word gun (2-3 words, order-independent) -> if all words present,
 *       trigger gun & consume those matched words.
 *   (c) Word not in ANY owned gun's phrase -> remove/discard.
 *   (d) Word is part of an owned multi-word gun -> keep in buffer (partial match).
 */

export const TYPING_CONFIG = {
  PAUSE_MS: 520,
  MAX_WORDS: 4,
  MAX_CHARS: 36,
};

/**
 * Evaluate a list of space-separated words against owned guns.
 * @param {string[]} words - lowercased tokens
 * @param {Array<{id: string, words: string[]}>} ownedGuns
 * @returns {{ triggered: Array<{gun: object, gunIndex: number}>, kept: string[], discarded: string[] }}
 */
export function evaluateWordStream(words, ownedGuns) {
  // Working list of remaining tokens: { word, used }
  const pool = words
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w.length > 0)
    .map((w) => ({ word: w, used: false }));

  // Collect set of all valid vocabulary words across all owned guns (and max multiplicity per gun)
  const validMultiWords = new Map(); // word -> max occurrences in any single multi-word gun
  const allValidWords = new Set();
  for (const gun of ownedGuns) {
    const counts = new Map();
    for (const gw of gun.words) {
      allValidWords.add(gw);
      if (gun.words.length > 1) {
        counts.set(gw, (counts.get(gw) || 0) + 1);
      }
    }
    for (const [gw, cnt] of counts.entries()) {
      validMultiWords.set(gw, Math.max(validMultiWords.get(gw) || 0, cnt));
    }
  }

  const triggered = [];

  // Prefer matching multi-word guns first if a word belongs to a complete multi-word phrase,
  // while scanning from the beginning of the pool so earlier words take priority!
  let progress = true;
  while (progress) {
    progress = false;

    for (let i = 0; i < pool.length; i++) {
      if (pool[i].used) continue;
      const w = pool[i].word;

      // (a) Check single-word guns first if this token directly triggers one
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

      // (b) Check multi-word guns (order-independent!) that include word `w`
      let matchedMulti = false;
      for (let gIdx = 0; gIdx < ownedGuns.length; gIdx++) {
        const gun = ownedGuns[gIdx];
        if (gun.words.length <= 1) continue;
        if (!gun.words.includes(w)) continue;

        // Try to match every required word of `gun.words` in any order from unused pool tokens
        const pickedIndices = [];
        const tempUsed = new Set();
        let allFound = true;

        // Always try to anchor with pool[i] for its matching word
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

  // (c) & (d): Partition remaining unused tokens into kept (partial multi-word matches) vs discarded (junk)
  const kept = [];
  const keptCounts = new Map();
  const discarded = [];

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
 * Stateful typing stream buffer used by the live game loop.
 */
export class TypingStream {
  constructor() {
    this.text = "";
    this.idleMs = 0;
    this.dirty = false;
    this.completedDirty = false;
    this.lastDiscarded = [];
    this.discardFlash = 0;
  }

  clear() {
    this.text = "";
    this.idleMs = 0;
    this.dirty = false;
    this.completedDirty = false;
    this.lastDiscarded = [];
    this.discardFlash = 0;
  }

  appendChar(ch) {
    if (ch === " ") {
      if (this.text.length === 0 || this.text.endsWith(" ")) return;
      this.text += " ";
      this.idleMs = 0;
      this.dirty = true;
      this.completedDirty = true;
      return;
    }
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
      const removed = this.text[this.text.length - 1];
      this.text = this.text.slice(0, -1);
      this.idleMs = 0;
      this.dirty = true;
      if (removed === " " || this.text.endsWith(" ")) {
        this.completedDirty = true;
      }
    }
  }

  /**
   * Advance pause timer and run evaluation when pause or length threshold is hit.
   * @param {number} dtMs
   * @param {Array} ownedGuns
   * @returns {{ evaluated: boolean, triggered: Array, discarded: string[] }}
   */
  update(dtMs, ownedGuns) {
    if (this.discardFlash > 0) {
      this.discardFlash = Math.max(0, this.discardFlash - dtMs / 1000);
    }

    if (this.text.trim().length === 0 || !this.dirty) {
      this.idleMs = 0;
      return { evaluated: false, triggered: [], discarded: [] };
    }

    this.idleMs += dtMs;

    const trailingSpace = this.text.endsWith(" ");
    const rawParts = this.text.trim().split(/\s+/).filter(Boolean);
    const completedCount = trailingSpace ? rawParts.length : Math.max(0, rawParts.length - 1);

    const hitPause = this.idleMs >= TYPING_CONFIG.PAUSE_MS;
    const hitLength =
      this.completedDirty &&
      (completedCount >= TYPING_CONFIG.MAX_WORDS ||
        (this.text.length >= TYPING_CONFIG.MAX_CHARS && completedCount >= 1));

    if (!hitPause && !hitLength) {
      return { evaluated: false, triggered: [], discarded: [] };
    }

    // On pause: evaluate ALL words including the final word.
    // On length threshold while actively typing: evaluate completed words only, preserving in-progress word.
    let toEval = rawParts;
    let inProgress = "";
    if (!hitPause && !trailingSpace && rawParts.length > 1) {
      inProgress = rawParts[rawParts.length - 1];
      toEval = rawParts.slice(0, -1);
    }

    const res = evaluateWordStream(toEval, ownedGuns);

    const nextTokens = [...res.kept];
    if (inProgress) {
      nextTokens.push(inProgress);
      this.text = nextTokens.join(" ");
    } else if (nextTokens.length > 0) {
      this.text = nextTokens.join(" ") + " ";
    } else {
      this.text = "";
    }

    this.idleMs = 0;
    this.completedDirty = false;
    this.dirty = inProgress.length > 0;
    if (res.discarded.length > 0) {
      this.lastDiscarded = res.discarded;
      this.discardFlash = 0.7;
    }

    return { evaluated: true, triggered: res.triggered, discarded: res.discarded };
  }

  /**
   * Classify current tokens for live color-coded UI chips.
   * Returns array of { word, status: 'match' | 'partial' | 'junk' | 'typing' }
   */
  classifyTokens(ownedGuns) {
    const trimmed = this.text.trim();
    if (!trimmed) return [];
    const trailingSpace = this.text.endsWith(" ");
    const parts = trimmed.split(/\s+/).filter(Boolean);

    // Dry-run evaluateWordStream to see which tokens are already part of a COMPLETE gun match!
    const dry = evaluateWordStream(parts, ownedGuns);
    const matchedWordCounts = new Map();
    for (const t of dry.triggered) {
      for (const gw of t.gun.words) {
        matchedWordCounts.set(gw, (matchedWordCounts.get(gw) || 0) + 1);
      }
    }

    // Track max multiplicity per multi-word gun so duplicate unneeded partials show RED (junk)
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

    return parts.map((w, idx) => {
      const isLastTyping = !trailingSpace && idx === parts.length - 1;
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
      if (isLastTyping) {
        for (const g of ownedGuns) {
          for (const gw of g.words) {
            if (gw.startsWith(w)) return { word: w, status: "typing" };
          }
        }
      }
      return { word: w, status: "junk" };
    });
  }

  /** Normalized 0..1 progress toward pause auto-check */
  pauseProgress() {
    if (this.text.trim().length === 0 || !this.dirty) return 0;
    return Math.min(1, this.idleMs / TYPING_CONFIG.PAUSE_MS);
  }
}
