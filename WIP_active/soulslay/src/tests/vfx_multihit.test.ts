import { describe, expect, it } from 'vitest';
import type { VfxEvent } from '../engine/types';
import {
  computeMultiHitStepMs,
  getVfxBatchStaggerSpanMs,
  groupVfxEventsIntoWaves,
} from '../ui/combatVfxTimeline';

describe('Multi-hit combat VFX timeline', () => {
  it('keeps a single-hit attack as 1 immediate wave with 0ms stagger span', () => {
    const events: VfxEvent[] = [
      { id: 1, kind: 'slash', sourceId: 'player', targetId: 'e1', value: 6 },
    ];
    const waves = groupVfxEventsIntoWaves(events, false);
    expect(waves).toHaveLength(1);
    expect(waves[0].delayMs).toBe(0);
    expect(waves[0].hitIndex).toBe(0);
    expect(getVfxBatchStaggerSpanMs(events, false)).toBe(0);
  });

  it('splits a 3x4 player attack into 4 distinct staggered waves', () => {
    const events: VfxEvent[] = [
      { id: 1, kind: 'slash', sourceId: 'player', targetId: 'e1', value: 3 },
      { id: 2, kind: 'slash', sourceId: 'player', targetId: 'e1', value: 3 },
      { id: 3, kind: 'slash', sourceId: 'player', targetId: 'e1', value: 3 },
      { id: 4, kind: 'slash', sourceId: 'player', targetId: 'e1', value: 3 },
    ];
    const waves = groupVfxEventsIntoWaves(events, false);
    expect(waves).toHaveLength(4);
    expect(waves.map((w) => w.delayMs)).toEqual([0, 145, 290, 435]);
    expect(waves.map((w) => w.hitIndex)).toEqual([0, 1, 2, 3]);
    expect(getVfxBatchStaggerSpanMs(events, false)).toBe(435);
    expect(getVfxBatchStaggerSpanMs(events, true)).toBe(225);
  });

  it('splits a 3x4 enemy multi-hit intent (with block break on hit 2) into 4 distinct waves', () => {
    const events: VfxEvent[] = [
      { id: 1, kind: 'blocked_hit', sourceId: 'e1', targetId: 'player', blocked: 3, value: 0 },
      { id: 2, kind: 'block_break', sourceId: 'e1', targetId: 'player', blocked: 1 },
      { id: 3, kind: 'hit_player', sourceId: 'e1', targetId: 'player', value: 2, blocked: 1 },
      { id: 4, kind: 'hit_player', sourceId: 'e1', targetId: 'player', value: 3, blocked: 0 },
      { id: 5, kind: 'hit_player', sourceId: 'e1', targetId: 'player', value: 3, blocked: 0 },
    ];
    const waves = groupVfxEventsIntoWaves(events, false);
    expect(waves).toHaveLength(4);
    expect(waves[0].events.map((e) => e.kind)).toEqual(['blocked_hit']);
    // block_break + hit_player from the same strike stay together in wave 1
    expect(waves[1].events.map((e) => e.kind)).toEqual(['block_break', 'hit_player']);
    expect(waves[2].events.map((e) => e.kind)).toEqual(['hit_player']);
    expect(waves[3].events.map((e) => e.kind)).toEqual(['hit_player']);
  });

  it('groups simultaneous AoE hits into one wave while staggering repeated AoE waves (Whirlwind 3x)', () => {
    const events: VfxEvent[] = [
      { id: 1, kind: 'slash', sourceId: 'player', targetId: 'e1', value: 5 },
      { id: 2, kind: 'slash', sourceId: 'player', targetId: 'e2', value: 5 },
      { id: 3, kind: 'slash', sourceId: 'player', targetId: 'e1', value: 5 },
      { id: 4, kind: 'slash', sourceId: 'player', targetId: 'e2', value: 5 },
      { id: 5, kind: 'slash', sourceId: 'player', targetId: 'e1', value: 5 },
      { id: 6, kind: 'slash', sourceId: 'player', targetId: 'e2', value: 5 },
    ];
    const waves = groupVfxEventsIntoWaves(events, false);
    expect(waves).toHaveLength(3);
    expect(waves[0].events).toHaveLength(2);
    expect(waves[1].events).toHaveLength(2);
    expect(waves[2].events).toHaveLength(2);
  });

  it('keeps Envenom poison and Talk-to-the-Hand block attached to the hit wave that triggered them', () => {
    const events: VfxEvent[] = [
      { id: 1, kind: 'slash', sourceId: 'player', targetId: 'e1', value: 3 },
      { id: 2, kind: 'block', targetId: 'player', value: 2 },
      { id: 3, kind: 'poison', targetId: 'e1', value: 1 },
      { id: 4, kind: 'slash', sourceId: 'player', targetId: 'e1', value: 3 },
      { id: 5, kind: 'block', targetId: 'player', value: 2 },
      { id: 6, kind: 'poison', targetId: 'e1', value: 1 },
    ];
    const waves = groupVfxEventsIntoWaves(events, false);
    expect(waves).toHaveLength(2);
    expect(waves[0].events.map((e) => e.kind)).toEqual(['slash', 'block', 'poison']);
    expect(waves[1].events.map((e) => e.kind)).toEqual(['slash', 'block', 'poison']);
  });

  it('compresses high hit counts (8+ hits) so combos stay snappy', () => {
    const step8 = computeMultiHitStepMs(8, false);
    expect(step8).toBeGreaterThanOrEqual(85);
    expect(step8).toBeLessThan(145);
  });
});
