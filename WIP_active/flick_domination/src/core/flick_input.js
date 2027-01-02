/**
 * Ballistic Flick Detector (Single Source of Truth)
 *
 * Enforces true physical flicks and rejects slow line-drawing / hold-to-aim:
 *  - Stroke must finish within `maxDurationMs`
 *  - Net travel must reach `minDistancePx`
 *  - Release velocity (measured over the final `velocityWindowMs`) must exceed `minSpeedPxPerSec`
 *  - Path straightness (net / arc length) must exceed `minStraightness`
 */

export const DEFAULT_FLICK_CONFIG = Object.freeze({
  maxDurationMs: 280,
  minDistancePx: 24,
  minSpeedPxPerSec: 360,
  maxSpeedPxPerSec: 2600,
  velocityWindowMs: 70,
  minStraightness: 0.78,
});

export class FlickTracker {
  constructor(config = {}) {
    this.config = { ...DEFAULT_FLICK_CONFIG, ...config };
    this.active = false;
    this.pointerId = null;
    this.targetId = null;
    this.samples = [];
    this.startTime = 0;
  }

  begin(pointerId, x, y, nowMs, targetId = null) {
    this.active = true;
    this.pointerId = pointerId;
    this.targetId = targetId;
    this.startTime = nowMs;
    this.samples = [{ x, y, t: nowMs }];
  }

  move(pointerId, x, y, nowMs) {
    if (!this.active || pointerId !== this.pointerId) return { expired: false };
    const last = this.samples[this.samples.length - 1];
    if (!last || Math.hypot(x - last.x, y - last.y) >= 1.5 || nowMs - last.t >= 6) {
      this.samples.push({ x, y, t: nowMs });
    }
    const elapsed = nowMs - this.startTime;
    if (elapsed > this.config.maxDurationMs) {
      const targetId = this.targetId;
      this.cancel();
      return { expired: true, targetId, reason: 'too_slow' };
    }
    return { expired: false };
  }

  end(pointerId, x, y, nowMs) {
    if (!this.active || pointerId !== this.pointerId) {
      return { ok: false, reason: 'inactive' };
    }
    const targetId = this.targetId;
    this.samples.push({ x, y, t: nowMs });

    const samples = this.samples;
    const durationMs = Math.max(1, nowMs - this.startTime);
    this.cancel();

    if (durationMs > this.config.maxDurationMs) {
      return { ok: false, targetId, reason: 'too_slow', durationMs };
    }

    const first = samples[0];
    const last = samples[samples.length - 1];
    const netDx = last.x - first.x;
    const netDy = last.y - first.y;
    const netDist = Math.hypot(netDx, netDy);

    if (netDist < this.config.minDistancePx) {
      return { ok: false, targetId, reason: 'too_short', netDist, durationMs };
    }

    let pathLen = 0;
    for (let i = 1; i < samples.length; i += 1) {
      pathLen += Math.hypot(samples[i].x - samples[i - 1].x, samples[i].y - samples[i - 1].y);
    }
    const straightness = pathLen > 0 ? netDist / pathLen : 0;
    if (straightness < this.config.minStraightness) {
      return { ok: false, targetId, reason: 'not_straight', straightness, durationMs };
    }

    // Measure release velocity over the trailing velocityWindowMs (immune to start settle)
    const windowStart = nowMs - this.config.velocityWindowMs;
    let anchor = first;
    for (let i = samples.length - 2; i >= 0; i -= 1) {
      anchor = samples[i];
      if (samples[i].t <= windowStart) break;
    }

    const winDtSec = Math.max(0.012, (last.t - anchor.t) / 1000);
    const rawVx = (last.x - anchor.x) / winDtSec;
    const rawVy = (last.y - anchor.y) / winDtSec;
    const rawSpeed = Math.hypot(rawVx, rawVy);

    // Also guard against average-speed drag that flicks only at the very last 2px
    const avgSpeed = netDist / (durationMs / 1000);
    const effectiveSpeed = Math.min(rawSpeed, Math.max(avgSpeed * 1.45, rawSpeed * 0.85));

    if (effectiveSpeed < this.config.minSpeedPxPerSec) {
      return { ok: false, targetId, reason: 'too_slow', speed: effectiveSpeed, durationMs };
    }

    const clampedSpeed = Math.min(this.config.maxSpeedPxPerSec, effectiveSpeed);
    const dirX = rawSpeed > 1 ? rawVx / rawSpeed : netDx / netDist;
    const dirY = rawSpeed > 1 ? rawVy / rawSpeed : netDy / netDist;
    const power = Math.max(
      0,
      Math.min(
        1,
        (clampedSpeed - this.config.minSpeedPxPerSec) /
          (this.config.maxSpeedPxPerSec - this.config.minSpeedPxPerSec)
      )
    );

    return {
      ok: true,
      targetId,
      vx: dirX * clampedSpeed,
      vy: dirY * clampedSpeed,
      dirX,
      dirY,
      speed: clampedSpeed,
      power,
      angleRad: Math.atan2(dirY, dirX),
      durationMs,
      straightness,
    };
  }

  cancel() {
    this.active = false;
    this.pointerId = null;
    this.targetId = null;
    this.samples = [];
    this.startTime = 0;
  }
}
