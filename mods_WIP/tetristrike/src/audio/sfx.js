// TetriStriKe — Nostalgic 1-Bit Brick-Game / Game Boy WebAudio SFX Synthesizer

export class RetroSfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastPlayed = {};
  }

  unlock() {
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

    // Rate-limit frequent sounds so LCD audio stays crisp and never clips
    const nowMs = performance.now();
    const minGap = eventName === 'shoot' ? 85 : eventName === 'break' ? 60 : 30;
    if (this.lastPlayed[eventName] && nowMs - this.lastPlayed[eventName] < minGap) {
      return;
    }
    this.lastPlayed[eventName] = nowMs;

    switch (eventName) {
      case 'rotate':
        // Classic crisp Brick-Game LCD clack
        this.playTone(480, 740, 0.04, 'square', 0.09);
        break;
      case 'magnet':
        // Soft tractor-beam lock blip
        this.playTone(320, 440, 0.055, 'triangle', 0.07);
        break;
      case 'weld':
        // Satisfying rising 3-note retro weld chime
        this.playTone(440, 440, 0.045, 'square', 0.09, 0);
        this.playTone(660, 660, 0.045, 'square', 0.09, 0.042);
        this.playTone(880, 920, 0.075, 'square', 0.1, 0.084);
        break;
      case 'shoot':
        // Quiet, snappy 1-bit pew
        this.playTone(720, 340, 0.032, 'square', 0.035);
        break;
      case 'break':
        // Crunchy retro brick shatter
        this.playTone(260, 95, 0.085, 'sawtooth', 0.07);
        break;
      case 'coreHit':
        // Low warning buzz
        this.playTone(160, 75, 0.11, 'square', 0.1);
        break;
      case 'gameover':
        // Classic descending Brick-Game game-over jingle
        this.playTone(440, 440, 0.11, 'square', 0.1, 0);
        this.playTone(370, 370, 0.11, 'square', 0.1, 0.12);
        this.playTone(311, 311, 0.11, 'square', 0.1, 0.24);
        this.playTone(220, 140, 0.28, 'square', 0.11, 0.36);
        break;
      default:
        break;
    }
  }
}
