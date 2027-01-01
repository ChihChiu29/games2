// Twistrio — Single-Owner Android Sensor & Haptic Input Bridge
// Supports native Android APK bridge (window.TwistrioNative) and Android Mobile Web sensors.
// No PC keyboard/mouse-wheel gameplay fallbacks.

export function wrapDeltaDeg(delta) {
  let d = ((delta + 180) % 360 + 360) % 360 - 180;
  return d === -180 ? 180 : d;
}

export class SensorInput {
  constructor({ onRatchetTick = null } = {}) {
    this.onRatchetTick = onRatchetTick;

    // Public normalized state read by microgames
    this.angle = 0;        // relative twist angle (degrees, + = clockwise)
    this.smoothAngle = 0;  // frame-rate-independent damped angle for silky 60fps visuals
    this.rawAngle = 0;     // unwrapped absolute angle (degrees)
    this.zeroAngle = 0;    // recenter reference
    this.angularVel = 0;  // deg/s
    this.tiltX = 0;       // -1..1 (right positive)
    this.tiltY = 0;       // -1..1 (down positive)
    this.flick = false;   // true for 1 frame on sharp wrist snap
    this.tapQueued = false;

    // Sensor lifecycle status
    this.status = 'idle'; // 'idle' | 'active' | 'permission_needed' | 'insecure_context' | 'unavailable'
    this.source = 'none'; // 'native' | 'web' | 'injected' | 'none'
    this.hasReceivedData = false;

    // Click-wheel ratchet state
    this.ratchetStepDeg = 0; // 0 = disabled
    this.lastRatchetBucket = 0;

    // Internal tracking
    this._lastRaw = null;
    this._lastTs = 0;
    this._started = false;
    this._onMotion = this._handleDeviceMotion.bind(this);
    this._onOrientation = this._handleDeviceOrientation.bind(this);
  }

  async start() {
    if (this._started) return this.status;
    this._started = true;

    if (typeof window === 'undefined') {
      this.status = 'unavailable';
      return this.status;
    }

    // 1. Prefer native Android WebView bridge when running inside APK
    if (window.TwistrioNative) {
      this.source = 'native';
      this.status = 'active';
      window.__TWISTRIO_NATIVE_SENSOR__ = (sample) => this._ingestRawSample(sample, 'native');
      if (typeof window.TwistrioNative.startSensors === 'function') {
        window.TwistrioNative.startSensors();
      }
      return this.status;
    }

    // 2. Mobile Web requires a secure context (HTTPS or localhost via adb reverse)
    if (!window.isSecureContext) {
      this.status = 'insecure_context';
      return this.status;
    }

    // 3. Check if DeviceMotion/DeviceOrientation permission prompt is required
    const needsMotionPerm =
      typeof DeviceMotionEvent !== 'undefined' &&
      typeof DeviceMotionEvent.requestPermission === 'function';
    const needsOrientPerm =
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function';

    if (needsMotionPerm || needsOrientPerm) {
      try {
        if (needsMotionPerm) {
          const res = await DeviceMotionEvent.requestPermission();
          if (res !== 'granted') {
            this.status = 'permission_needed';
            this._started = false;
            return this.status;
          }
        }
        if (needsOrientPerm) {
          const res = await DeviceOrientationEvent.requestPermission();
          if (res !== 'granted') {
            this.status = 'permission_needed';
            this._started = false;
            return this.status;
          }
        }
      } catch {
        this.status = 'permission_needed';
        this._started = false;
        return this.status;
      }
    }

    if (typeof window.addEventListener === 'function') {
      window.addEventListener('devicemotion', this._onMotion, { passive: true });
      window.addEventListener('deviceorientation', this._onOrientation, { passive: true });
      this.source = 'web';
      this.status = 'active';
    } else {
      this.status = 'unavailable';
    }
    return this.status;
  }

  stop() {
    if (!this._started) return;
    this._started = false;
    if (typeof window !== 'undefined') {
      window.removeEventListener('devicemotion', this._onMotion);
      window.removeEventListener('deviceorientation', this._onOrientation);
    }
  }

  recenter() {
    this.zeroAngle = this.rawAngle;
    this.angle = 0;
    this.smoothAngle = 0;
    if (this.ratchetStepDeg > 0) {
      this.lastRatchetBucket = 0;
    }
  }

  /**
   * Advances smoothAngle toward angle using frame-rate-independent exponential damping.
   * Eliminates IPC/sensor micro-stutter on 60fps displays while remaining snappy on fast twists.
   */
  step(dt) {
    const clampedDt = Math.max(0.001, Math.min(0.05, dt || 0.016));
    const diff = this.angle - this.smoothAngle;
    // Small deadband (< 0.12°) eliminates micro-shimmer when holding still
    if (Math.abs(diff) < 0.12) {
      this.smoothAngle = this.angle;
      return this.smoothAngle;
    }
    const factor = 1 - Math.exp(-18 * clampedDt);
    this.smoothAngle += diff * factor;
    return this.smoothAngle;
  }

  setRatchet(stepDeg = 0) {
    this.ratchetStepDeg = Math.max(0, Number(stepDeg) || 0);
    this.lastRatchetBucket =
      this.ratchetStepDeg > 0 ? Math.floor(this.angle / this.ratchetStepDeg) : 0;
  }

  triggerTap() {
    this.tapQueued = true;
  }

  consumeTap() {
    const t = this.tapQueued;
    this.tapQueued = false;
    return t;
  }

  consumeFlick() {
    const f = this.flick;
    this.flick = false;
    return f;
  }

  hapticTick(strength = 'light') {
    if (typeof window !== 'undefined' && window.TwistrioNative?.vibrateTick) {
      window.TwistrioNative.vibrateTick(strength);
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const ms = strength === 'heavy' ? 28 : strength === 'medium' ? 16 : 8;
      try {
        navigator.vibrate(ms);
      } catch {
        // ignore blocked vibration
      }
    }
  }

  // Deterministic sample injection strictly for automated QA tests
  injectSample(sample) {
    this._ingestRawSample(sample, 'injected');
  }

  _handleDeviceMotion(ev) {
    const g = ev.accelerationIncludingGravity;
    const lin = ev.acceleration;
    const rot = ev.rotationRate;
    if (!g || (g.x === null && g.y === null)) return;

    const ax = g.x || 0;
    const ay = g.y || 0;
    const mag = Math.hypot(ax, ay);

    let deg = this._lastRaw ?? 0;
    if (mag > 2.5) {
      // Portrait upright on Android Chrome: ay ≈ +9.8, clockwise twist gives ax < 0
      deg = (Math.atan2(-ax, ay) * 180) / Math.PI;
    } else if (rot && typeof rot.alpha === 'number') {
      // Flat on table fallback: integrate Z rotation rate
      const dt = Math.min(0.05, (ev.interval || 16) / 1000);
      deg = (this._lastRaw ?? 0) - rot.alpha * dt;
    }

    const linMag = lin ? Math.hypot(lin.x || 0, lin.y || 0, lin.z || 0) : 0;
    this._ingestRawSample(
      {
        angleDeg: deg,
        tiltX: Math.max(-1, Math.min(1, -ax / 9.81)),
        tiltY: Math.max(-1, Math.min(1, ay / 9.81)),
        flick: linMag > 14,
      },
      'web'
    );
  }

  _handleDeviceOrientation(ev) {
    // Fallback if DeviceMotion doesn't deliver gravity on a device
    if (this.hasReceivedData && this.source === 'web' && this._lastRaw !== null) return;
    if (typeof ev.gamma !== 'number' && typeof ev.alpha !== 'number') return;
    const deg = typeof ev.gamma === 'number' ? ev.gamma : 0;
    this._ingestRawSample(
      {
        angleDeg: deg,
        tiltX: Math.max(-1, Math.min(1, deg / 45)),
        tiltY: 0,
        flick: false,
      },
      'web'
    );
  }

  _ingestRawSample(sample, source) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.source = source;
    this.status = 'active';
    this.hasReceivedData = true;

    if (typeof sample.angleDeg === 'number') {
      if (this._lastRaw === null) {
        this._lastRaw = sample.angleDeg;
        this.rawAngle = sample.angleDeg;
        this.zeroAngle = sample.angleDeg;
        this.angularVel = 0;
      } else {
        const delta = wrapDeltaDeg(sample.angleDeg - this._lastRaw);
        this._lastRaw = sample.angleDeg;
        this.rawAngle += delta;
        const dtSec = Math.max(0.004, (now - this._lastTs) / 1000);
        this.angularVel = delta / dtSec;
      }
      this.angle = this.rawAngle - this.zeroAngle;
    }

    if (typeof sample.tiltX === 'number') {
      this.tiltX = Math.max(-1, Math.min(1, sample.tiltX));
    } else {
      this.tiltX = Math.max(-1, Math.min(1, Math.sin((this.angle * Math.PI) / 180)));
    }

    if (typeof sample.tiltY === 'number') {
      this.tiltY = Math.max(-1, Math.min(1, sample.tiltY));
    }

    if (sample.flick) {
      this.flick = true;
    }

    this._lastTs = now;

    // Click-wheel haptic ratchet check
    if (this.ratchetStepDeg > 0) {
      const bucket = Math.floor(this.angle / this.ratchetStepDeg);
      if (bucket !== this.lastRatchetBucket) {
        this.lastRatchetBucket = bucket;
        this.hapticTick('light');
        if (this.onRatchetTick) this.onRatchetTick(bucket);
      }
    }
  }
}
