// Brick-Game LCD Presentation Library — 1-Bit WebAudio Chiptune SFX Synthesizer

const DEFAULT_PRESETS = {
  blip: (sfx) => sfx.playTone(540, 620, 0.035, 'square', 0.07),
  move: (sfx) => sfx.playTone(280, 320, 0.025, 'square', 0.045),
  rotate: (sfx) => sfx.playTone(480, 740, 0.04, 'square', 0.09),
  confirm: (sfx) => {
    sfx.playTone(520, 520, 0.04, 'square', 0.08, 0);
    sfx.playTone(780, 780, 0.06, 'square', 0.09, 0.04);
  },
  pickup: (sfx) => {
    sfx.playTone(440, 440, 0.045, 'square', 0.09, 0);
    sfx.playTone(660, 660, 0.045, 'square', 0.09, 0.042);
    sfx.playTone(880, 920, 0.075, 'square', 0.1, 0.084);
  },
  shoot: (sfx) => sfx.playTone(720, 340, 0.032, 'square', 0.035),
  hit: (sfx) => sfx.playTone(220, 110, 0.06, 'sawtooth', 0.07),
  break: (sfx) => sfx.playTone(260, 95, 0.085, 'sawtooth', 0.07),
  alert: (sfx) => sfx.playTone(160, 75, 0.11, 'square', 0.1),
  levelup: (sfx) => {
    sfx.playTone(523, 523, 0.06, 'square', 0.09, 0);
    sfx.playTone(659, 659, 0.06, 'square', 0.09, 0.06);
    sfx.playTone(784, 784, 0.06, 'square', 0.09, 0.12);
    sfx.playTone(1046, 1046, 0.12, 'square', 0.1, 0.18);
  },
  gameover: (sfx) => {
    sfx.playTone(440, 440, 0.11, 'square', 0.1, 0);
    sfx.playTone(370, 370, 0.11, 'square', 0.1, 0.12);
    sfx.playTone(311, 311, 0.11, 'square', 0.1, 0.24);
    sfx.playTone(220, 140, 0.28, 'square', 0.11, 0.36);
  },
};

export class RetroSfx {
  constructor(customPresets = {}) {
    this.ctx = null;
    this.muted = false;
    this.lastPlayed = {};
    this.presets = { ...DEFAULT_PRESETS, ...customPresets };
    this.minGaps = { shoot: 85, move: 45, break: 60 };
  }

  register(name, fn, minGapMs = 30) {
    this.presets[name] = fn;
    this.minGaps[name] = minGapMs;
  }

  unlock() {
    if (typeof window === 'undefined') return;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  playTone(freqStart, freqEnd, durationSec, type = 'square', volume = 0.08, delaySec = 0) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.01);
  }

  play(eventName) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const fn = this.presets[eventName];
    if (!fn) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const minGap = this.minGaps[eventName] ?? 30;
    if (this.lastPlayed[eventName] && nowMs - this.lastPlayed[eventName] < minGap) {
      return;
    }
    this.lastPlayed[eventName] = nowMs;
    fn(this);
  }
}
