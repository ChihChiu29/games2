// Twistrio — Reusable Headless Microgame Mechanic Primitives
// Pure JS (zero Phaser/DOM deps) so every mechanic helper is unit-testable and shared across microgames.

import { wrapDeltaDeg } from './sensor_input.js';

/**
 * Tracks holding an angle inside a circular target window for `holdSec` seconds.
 * Reusable for safe cracking, radio tuning, lens focusing, cannon aiming, etc.
 */
export function createHoldZone({
  targetDeg,
  toleranceDeg = 18,
  holdSec = 0.25,
  decayRate = 2.2,
}) {
  let held = 0;

  return {
    targetDeg,
    toleranceDeg,
    reset() {
      held = 0;
    },
    step(currentDeg, dt) {
      const diffDeg = Math.abs(wrapDeltaDeg(currentDeg - targetDeg));
      const inZone = diffDeg <= toleranceDeg;
      if (inZone) {
        held += dt;
      } else {
        held = Math.max(0, held - dt * decayRate);
      }
      const progress = Math.max(0, Math.min(1, held / holdSec));
      return {
        inZone,
        diffDeg,
        progress,
        completed: held >= holdSec,
      };
    },
  };
}

/**
 * Simulates smooth 1D gravity rolling/sliding along a tiltable plank or track.
 * Reusable for seesaws, marble ramps, pouring trays, and balancing challenges.
 */
export function createTiltTrack({
  startPos = 0,
  startVel = 0,
  gravity = 580,
  damping = 1.15,
  maxTiltDeg = 24,
  angleScale = 0.85,
} = {}) {
  let pos = startPos;
  let vel = startVel;

  return {
    get pos() {
      return pos;
    },
    get vel() {
      return vel;
    },
    step(smoothAngleDeg, dt, tempo = 1.0) {
      const boardDeg = Math.max(-maxTiltDeg, Math.min(maxTiltDeg, smoothAngleDeg * angleScale));
      const boardRad = (boardDeg * Math.PI) / 180;
      const accel = Math.sin(boardRad) * gravity * tempo;
      vel = vel * Math.exp(-damping * dt) + accel * dt;
      pos += vel * dt;
      return { boardDeg, boardRad, pos, vel };
    },
  };
}
