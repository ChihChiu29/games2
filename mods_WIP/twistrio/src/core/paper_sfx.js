// Twistrio — Zero-Asset Tactile Papercraft & Mechanical Toy WebAudio Synth

const VOLUME_STORAGE_KEY = 'madeincato_volume_v1';

function loadSavedVolume() {
  if (typeof window === 'undefined' || !window.localStorage) return 0.85;
  try {
    const raw = parseFloat(window.localStorage.getItem(VOLUME_STORAGE_KEY));
    if (Number.isFinite(raw)) return Math.max(0, Math.min(1, raw));
  } catch {
    // ignore storage errors
  }
  return 0.85;
}

export class PaperSfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = loadSavedVolume();
    this.lastPlayed = {};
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

  getVolume() {
    return this.volume;
  }

  setVolume(next) {
    this.volume = Math.max(0, Math.min(1, Number(next) || 0));
    if (this.volume > 0 && this.muted) {
      this.muted = false;
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(VOLUME_STORAGE_KEY, String(this.volume));
      } catch {
        // ignore storage errors
      }
    }
    return this.volume;
  }

  playTone(freqStart, freqEnd, durationSec, type = 'triangle', volume = 0.1, delaySec = 0) {
    if (this.muted || this.volume <= 0.001 || !this.ctx || this.ctx.state !== 'running') return;
    const effVol = Math.max(0.002, volume * this.volume);
    const now = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);
    }
    gain.gain.setValueAtTime(effVol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.015);
  }

  playNoise(durationSec, volume = 0.06, filterFreq = 1800) {
    if (this.muted || this.volume <= 0.001 || !this.ctx || this.ctx.state !== 'running') return;
    const effVol = Math.max(0.002, volume * this.volume);
    const sr = this.ctx.sampleRate;
    const len = Math.max(1, Math.floor(sr * durationSec));
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;

    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(effVol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  play(name) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const minGap = name === 'click' ? 28 : 40;
    if (this.lastPlayed[name] && nowMs - this.lastPlayed[name] < minGap) return;
    this.lastPlayed[name] = nowMs;

    switch (name) {
      case 'click':
        // Crisp brass/wood ratchet tick
        this.playTone(920, 420, 0.022, 'triangle', 0.09);
        break;
      case 'paper':
        // Soft cardstock flip rustle
        this.playNoise(0.09, 0.08, 2200);
        break;
      case 'unlock':
        // Heavy satisfying safe latch clunk + ding
        this.playTone(180, 95, 0.07, 'square', 0.1, 0);
        this.playTone(880, 1180, 0.14, 'triangle', 0.12, 0.05);
        break;
      case 'win':
        // Cheerful toy marimba chord
        this.playTone(523, 523, 0.08, 'triangle', 0.12, 0);
        this.playTone(659, 659, 0.08, 'triangle', 0.12, 0.065);
        this.playTone(784, 820, 0.16, 'triangle', 0.13, 0.13);
        break;
      case 'lose':
        // Comic descending paper-thud
        this.playTone(310, 240, 0.11, 'sawtooth', 0.08, 0);
        this.playTone(210, 115, 0.22, 'sawtooth', 0.09, 0.11);
        break;
      case 'wakeup':
        // Startled cat chirp!
        this.playTone(460, 980, 0.09, 'triangle', 0.12, 0);
        this.playTone(980, 560, 0.14, 'triangle', 0.11, 0.09);
        break;
      case 'levelup':
        // High-adrenaline 5-note rising papercraft fanfare + bright sparkle top note
        this.playTone(392, 392, 0.06, 'triangle', 0.11, 0);
        this.playTone(494, 494, 0.06, 'triangle', 0.11, 0.055);
        this.playTone(587, 587, 0.06, 'triangle', 0.12, 0.11);
        this.playTone(784, 784, 0.09, 'triangle', 0.13, 0.165);
        this.playTone(1046, 1175, 0.22, 'triangle', 0.14, 0.24);
        break;
      default:
        break;
    }
  }
}
