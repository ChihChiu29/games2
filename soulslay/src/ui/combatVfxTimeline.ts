import type { VfxEvent } from '../engine/types';

export interface VfxWave {
  hitIndex: number;
  delayMs: number;
  events: VfxEvent[];
}

/**
 * Computes per-hit stagger cadence (ms) for a multi-hit wave batch.
 * Keeps 2–5 hit attacks (e.g. 3x4, Pummel, Riddle with Holes) crisp and distinct
 * while compressing 6+ hit barrages so high-X combos stay snappy.
 */
export function computeMultiHitStepMs(waveCount: number, fastMode = false): number {
  if (waveCount <= 1) return 0;
  const baseStep = fastMode ? 75 : 145;
  if (waveCount <= 5) return baseStep;
  const maxSpan = fastMode ? 380 : 720;
  return Math.max(fastMode ? 48 : 85, Math.round(maxSpan / (waveCount - 1)));
}

/**
 * Groups a chronologically ordered batch of engine VfxEvents into staggered strike waves.
 * - Multi-hit attacks on the same target (e.g. 3x4 enemy intent or Pummel 2x4) split into
 *   distinct waves so each strike visibly lunges, slashes, shakes, pops a damage number, and plays SFX.
 * - Co-occurring side effects of a hit (e.g. block_break + hit_player on the same blow,
 *   Envenom poison, Talk to the Hand block) stay attached to the wave that caused them.
 * - Simultaneous AoE slashes across different enemies share a wave, while repeated AoE hits
 *   (e.g. Whirlwind 3x) split into 3 distinct waves.
 */
export function groupVfxEventsIntoWaves(events: VfxEvent[], fastMode = false): VfxWave[] {
  if (events.length === 0) return [];

  interface DraftWave {
    events: VfxEvent[];
    slashTargets: Set<string>;
    hasPlayerHit: boolean;
  }

  const drafts: DraftWave[] = [];
  let current: DraftWave | null = null;

  const startNewWave = (): DraftWave => {
    const w: DraftWave = {
      events: [],
      slashTargets: new Set(),
      hasPlayerHit: false,
    };
    drafts.push(w);
    current = w;
    return w;
  };

  for (const ev of events) {
    if (!current) {
      startNewWave();
    }

    if (ev.kind === 'slash') {
      const targetKey = ev.targetId ?? '__any__';
      if (current!.slashTargets.has(targetKey) || current!.hasPlayerHit) {
        startNewWave();
      }
      current!.slashTargets.add(targetKey);
      current!.events.push(ev);
    } else if (ev.kind === 'block_break') {
      if (current!.hasPlayerHit) {
        startNewWave();
      }
      current!.events.push(ev);
    } else if (ev.kind === 'hit_player' || ev.kind === 'blocked_hit') {
      if (current!.hasPlayerHit) {
        startNewWave();
      }
      current!.hasPlayerHit = true;
      current!.events.push(ev);
    } else {
      current!.events.push(ev);
    }
  }

  const stepMs = computeMultiHitStepMs(drafts.length, fastMode);
  return drafts.map((d, idx) => ({
    hitIndex: idx,
    delayMs: idx * stepMs,
    events: d.events,
  }));
}

/**
 * Extra animation span (ms) beyond the first hit for a batch of VfxEvents.
 * Used by enemy-turn pacing and lethal holds so all hits visibly finish landing.
 */
export function getVfxBatchStaggerSpanMs(events: VfxEvent[], fastMode = false): number {
  const waves = groupVfxEventsIntoWaves(events, fastMode);
  if (waves.length <= 1) return 0;
  return waves[waves.length - 1].delayMs;
}
