/**
 * DOOM MP3 Music Player + Web Audio Synthesized Retro SFX.
 * Loops energetic riff segments from DOOM chatgpt / qwen1 / qwen2 MP3s.
 */

const TRACKS = [
  { name: "DOOM ChatGPT", src: "assets/music/doom_chatgpt.mp3", startSec: 12, loopEndSec: 72 },
  { name: "DOOM Qwen 1", src: "assets/music/doom_qwen1.mp3", startSec: 14, loopEndSec: 78 },
  { name: "DOOM Qwen 2", src: "assets/music/doom_qwen2.mp3", startSec: 10, loopEndSec: 70 },
];

const SFX_FILES = {
  pistol: "assets/sfx/pistol.wav",
  nail: "assets/sfx/pistol.wav",
  shotgun: "assets/sfx/shotgun.wav",
  ssg: "assets/sfx/ssg.wav",
  plasma: "assets/sfx/plasma.wav",
  rocket: "assets/sfx/rocket.wav",
  boom: "assets/sfx/boom.wav",
  bfg: "assets/sfx/bfg.wav",
  flame: "assets/sfx/flame.wav",
  rail: "assets/sfx/rail.wav",
  reload: "assets/sfx/rail.wav",
  medkit: "assets/sfx/medkit.wav",
  hurt: "assets/sfx/hurt.wav",
};

export class DoomAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.trackIndex = 0;
    this.bgm = null;
    this.started = false;
    this.rawSfx = {};
    this.sfxBuffers = {};
    this.sfxDecoded = false;
    this.prefetchRawSfx();
  }

  prefetchRawSfx() {
    if (typeof fetch !== "function") return;
    for (const [key, url] of Object.entries(SFX_FILES)) {
      fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((ab) => {
          if (!ab) return;
          this.rawSfx[key] = ab;
          if (this.ctx) this.decodeOne(key, ab);
        })
        .catch(() => {});
    }
  }

  decodeOne(key, ab) {
    if (!this.ctx || this.sfxBuffers[key]) return;
    this.ctx.decodeAudioData(ab.slice(0))
      .then((buf) => { if (buf) this.sfxBuffers[key] = buf; })
      .catch(() => {});
  }

  ensureCtx() {
    if (!this.ctx && typeof window !== "undefined") {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.sfxDecoded) {
      this.sfxDecoded = true;
      for (const [key, ab] of Object.entries(this.rawSfx)) {
        this.decodeOne(key, ab);
      }
    }
  }

  currentTrackName() {
    return TRACKS[this.trackIndex].name;
  }

  startMusic() {
    this.ensureCtx();
    if (this.started && this.bgm && !this.bgm.paused) return;
    this.started = true;
    this.loadTrack(this.trackIndex);
  }

  loadTrack(idx) {
    this.trackIndex = ((idx % TRACKS.length) + TRACKS.length) % TRACKS.length;
    const t = TRACKS[this.trackIndex];
    if (this.bgm) {
      this.bgm.pause();
      this.bgm = null;
    }
    try {
      const audio = new Audio(t.src);
      audio.volume = this.muted ? 0 : 0.34;
      audio.loop = true;
      audio.addEventListener("loadedmetadata", () => {
        if (audio.duration > t.startSec + 10) {
          audio.currentTime = t.startSec;
        }
      });
      audio.addEventListener("timeupdate", () => {
        if (audio.duration > t.loopEndSec && audio.currentTime >= t.loopEndSec) {
          audio.currentTime = t.startSec;
        }
      });
      audio.play().catch(() => {});
      this.bgm = audio;
    } catch {
      // Ignore audio errors in headless environments
    }
  }

  nextTrack() {
    this.loadTrack(this.trackIndex + 1);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.bgm) this.bgm.volume = this.muted ? 0 : 0.34;
  }

  playSfx(type) {
    if (this.muted) return;
    this.ensureCtx();
    if (!this.ctx) return;

    // Play authentic decoded DOOM II WAV buffer if available!
    const sample = this.sfxBuffers[type];
    if (sample) {
      const src = this.ctx.createBufferSource();
      src.buffer = sample;
      // Slight pitch variance for nailgun/chaingun so rapid streams sound crunchy
      if (type === "nail") src.playbackRate.value = 1.25 + (Math.random() - 0.5) * 0.12;
      else src.playbackRate.value = 0.96 + Math.random() * 0.08;
      const g = this.ctx.createGain();
      g.gain.value = (type === "bfg" || type === "boom" || type === "ssg") ? 0.55 : 0.42;
      src.connect(g);
      g.connect(this.ctx.destination);
      src.start();
      return;
    }

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    switch (type) {
      case "key":
        osc.type = "square";
        osc.frequency.setValueAtTime(520 + Math.random() * 90, now);
        gain.gain.setValueAtTime(0.03, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        osc.start(now);
        osc.stop(now + 0.035);
        break;
      case "pistol":
      case "nail":
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(type === "nail" ? 420 : 280, now);
        osc.frequency.exponentialRampToValueAtTime(70, now + 0.08);
        gain.gain.setValueAtTime(0.10, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.095);
        break;
      case "shotgun":
      case "ssg":
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(type === "ssg" ? 150 : 190, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + 0.18);
        gain.gain.setValueAtTime(type === "ssg" ? 0.20 : 0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        osc.start(now);
        osc.stop(now + 0.20);
        break;
      case "plasma":
        osc.type = "triangle";
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.exponentialRampToValueAtTime(240, now + 0.12);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.start(now);
        osc.stop(now + 0.14);
        break;
      case "rail":
      case "reload":
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(1200, now);
        osc.frequency.exponentialRampToValueAtTime(120, now + 0.22);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
        osc.start(now);
        osc.stop(now + 0.24);
        break;
      case "rocket":
      case "boom":
      case "bfg":
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(type === "bfg" ? 130 : 110, now);
        osc.frequency.exponentialRampToValueAtTime(24, now + 0.34);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        osc.start(now);
        osc.stop(now + 0.37);
        break;
      case "flame":
        osc.type = "triangle";
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(90, now + 0.16);
        gain.gain.setValueAtTime(0.10, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        osc.start(now);
        osc.stop(now + 0.18);
        break;
      case "shield":
        osc.type = "sine";
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(180, now + 0.14);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.16);
        break;
      case "hurt":
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.20);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.23);
        break;
      case "medkit":
      case "levelready":
      case "levelup":
      case "pick":
        osc.type = "triangle";
        osc.frequency.setValueAtTime(type === "medkit" ? 520 : 620, now);
        osc.frequency.exponentialRampToValueAtTime(type === "levelready" ? 980 : 880, now + 0.18);
        gain.gain.setValueAtTime(0.13, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
        osc.start(now);
        osc.stop(now + 0.21);
        break;
      default:
        return;
    }
  }
}
