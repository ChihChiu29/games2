/* ============================================================================
 * SOUL FIST — Procedural Arcade Web Audio SFX Engine (tests/sfx_engine.js)
 * Zero-dependency 16-bit CPS2 / SoR4 / Knights of Valour inspired impact synth.
 * Safe in headless Node (no-ops when AudioContext is unavailable).
 * ============================================================================ */
(function (root) {
  'use strict';

  let ctx = null;
  let noiseBuf = null;
  let muted = false;
  let volume = 0.36;
  const lastPlayed = {};

  function ensureCtx() {
    if (muted) return null;
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      try { ctx = new AC(); } catch (_) { return null; }
    }
    if (ctx.state === 'suspended') {
      try { ctx.resume(); } catch (_) {}
    }
    if (!noiseBuf && ctx) {
      const len = Math.floor(ctx.sampleRate * 0.45);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    return ctx;
  }

  function unlock() {
    ensureCtx();
  }

  function setMuted(v) {
    muted = !!v;
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function toggleMute() {
    muted = !muted;
    if (!muted) ensureCtx();
    return muted;
  }

  function osc(c, type, f0, f1, dur, gainPeak, delay) {
    const t0 = c.currentTime + (delay || 0);
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t0);
    if (f1 && f1 !== f0) {
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainPeak * volume, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.01);
  }

  function noise(c, dur, gainPeak, filterType, freq0, freq1, q, delay) {
    if (!noiseBuf) return;
    const t0 = c.currentTime + (delay || 0);
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const flt = c.createBiquadFilter();
    flt.type = filterType || 'bandpass';
    flt.frequency.setValueAtTime(freq0 || 1200, t0);
    if (freq1 && freq1 !== freq0) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(40, freq1), t0 + dur);
    }
    flt.Q.value = q || 1.2;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainPeak * volume, t0 + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(c.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.01);
  }

  function play(name) {
    const c = ensureCtx();
    if (!c) return false;
    const now = performance.now ? performance.now() : Date.now();
    // Rate-limit identical rapid triggers (e.g. multi-hit beams) to avoid clipping
    if (lastPlayed[name] && (now - lastPlayed[name]) < 28) return false;
    lastPlayed[name] = now;

    switch (name) {
      case 'whiffLight':
        noise(c, 0.075, 0.35, 'bandpass', 1800, 520, 1.8);
        break;
      case 'whiffHeavy':
        noise(c, 0.12, 0.50, 'bandpass', 1200, 260, 1.4);
        osc(c, 'triangle', 220, 85, 0.09, 0.25);
        break;
      case 'hitLight':
        // Crisp CPS2 slap + punchy chest thump
        noise(c, 0.065, 0.72, 'bandpass', 2400, 700, 1.0);
        osc(c, 'triangle', 210, 62, 0.085, 0.80);
        osc(c, 'square', 380, 120, 0.04, 0.28);
        break;
      case 'hitHeavy':
        // Meaty J3 / Skill crunch
        noise(c, 0.13, 0.92, 'bandpass', 1700, 320, 0.85);
        osc(c, 'triangle', 165, 38, 0.14, 1.0);
        osc(c, 'sawtooth', 260, 68, 0.09, 0.42);
        break;
      case 'armorClank':
        // Tactile metallic ring for poised armor hits
        noise(c, 0.05, 0.42, 'highpass', 2600, 1800, 1.5);
        osc(c, 'square', 1120, 820, 0.075, 0.36);
        osc(c, 'triangle', 1680, 1240, 0.095, 0.30);
        osc(c, 'triangle', 180, 90, 0.05, 0.35);
        break;
      case 'poiseBreak':
        // Glass-armor shatter + bass impact boom
        osc(c, 'sawtooth', 190, 34, 0.26, 0.95);
        noise(c, 0.22, 0.88, 'highpass', 1900, 420, 1.1);
        osc(c, 'square', 980, 1620, 0.07, 0.36, 0.0);
        osc(c, 'square', 1320, 2100, 0.09, 0.32, 0.045);
        break;
      case 'ko':
        // Arcade KO heavy slam
        osc(c, 'triangle', 130, 26, 0.32, 1.0);
        osc(c, 'sawtooth', 95, 24, 0.28, 0.55);
        noise(c, 0.26, 0.85, 'lowpass', 1400, 180, 0.9);
        break;
      case 'bounce':
        // Floor / wall bounce thud
        osc(c, 'triangle', 135, 42, 0.11, 0.65);
        noise(c, 0.07, 0.42, 'lowpass', 800, 200, 1.0);
        break;
      case 'jump':
        osc(c, 'triangle', 190, 440, 0.09, 0.32);
        break;
      case 'dash':
        noise(c, 0.08, 0.38, 'bandpass', 1600, 620, 1.6);
        osc(c, 'triangle', 320, 160, 0.07, 0.22);
        break;
      case 'dodge':
        noise(c, 0.09, 0.45, 'highpass', 1800, 900, 1.4);
        osc(c, 'sine', 520, 240, 0.08, 0.28);
        break;
      case 'playerHurt':
        noise(c, 0.11, 0.72, 'bandpass', 950, 240, 1.0);
        osc(c, 'sawtooth', 160, 52, 0.14, 0.68);
        break;
      case 'playerDeath':
        // Heavy Soulslike fatal toll + collapse thud
        osc(c, 'sawtooth', 140, 32, 0.55, 0.85, 0.0);
        osc(c, 'triangle', 98, 28, 0.75, 0.90, 0.08);
        noise(c, 0.35, 0.70, 'lowpass', 900, 120, 0.9, 0.0);
        break;
      case 'flaskHeal':
        // Warm ascending restorative chime
        osc(c, 'sine', 440, 660, 0.14, 0.36, 0.0);
        osc(c, 'triangle', 660, 880, 0.18, 0.34, 0.07);
        osc(c, 'sine', 880, 1175, 0.22, 0.28, 0.14);
        break;
      case 'reflect':
        osc(c, 'square', 660, 1320, 0.10, 0.45);
        osc(c, 'triangle', 990, 1760, 0.12, 0.38, 0.03);
        break;
      case 'clash':
        // Crisp arcade energy-wave collision / cancel burst
        noise(c, 0.11, 0.72, 'bandpass', 2400, 720, 1.0);
        osc(c, 'square', 840, 320, 0.09, 0.44, 0.0);
        osc(c, 'triangle', 1260, 480, 0.11, 0.38, 0.02);
        osc(c, 'sawtooth', 190, 58, 0.12, 0.48, 0.0);
        break;
      case 'ultFlash':
        osc(c, 'sawtooth', 220, 880, 0.22, 0.55);
        osc(c, 'square', 440, 1320, 0.24, 0.35, 0.04);
        noise(c, 0.22, 0.55, 'bandpass', 2200, 600, 1.2);
        break;
      case 'levelUp':
        osc(c, 'triangle', 523, 523, 0.08, 0.42, 0.0);
        osc(c, 'triangle', 659, 659, 0.08, 0.42, 0.06);
        osc(c, 'triangle', 784, 784, 0.09, 0.45, 0.12);
        osc(c, 'triangle', 1046, 1046, 0.18, 0.50, 0.18);
        break;
      case 'guard':
        // Dull metallic deny/clink (LOW CHI, unaffordable upgrade, empty flask)
        osc(c, 'square', 220, 140, 0.08, 0.36, 0.0);
        osc(c, 'triangle', 310, 195, 0.07, 0.28, 0.02);
        break;
      case 'perfectDodge':
        // Crisp golden twin-harmonic shimmer on reactive i-frame evade
        osc(c, 'sine', 740, 1480, 0.11, 0.40, 0.0);
        osc(c, 'triangle', 1110, 2220, 0.14, 0.34, 0.03);
        break;
      case 'waveClear':
        // Short triumphant beat-'em-up wave clear chime
        osc(c, 'triangle', 587, 587, 0.07, 0.38, 0.0);
        osc(c, 'triangle', 740, 740, 0.07, 0.40, 0.06);
        osc(c, 'triangle', 880, 1175, 0.16, 0.46, 0.12);
        break;
      case 'windup':
        // Subtle crisp danger telegraph tick
        osc(c, 'sawtooth', 420, 620, 0.05, 0.20, 0.0);
        break;
      case 'bonfireLit':
        // Warm resonant bonfire kindling chord
        osc(c, 'sine', 293, 440, 0.22, 0.34, 0.0);
        osc(c, 'triangle', 440, 659, 0.26, 0.32, 0.06);
        osc(c, 'sine', 587, 880, 0.32, 0.28, 0.14);
        noise(c, 0.18, 0.22, 'bandpass', 1400, 500, 1.2);
        break;
      default:
        return false;
    }
    return true;
  }

  const api = {
    unlock,
    play,
    setMuted,
    isMuted,
    toggleMute
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SoulfistSFX = api;
})(typeof window !== 'undefined' ? window : globalThis);
