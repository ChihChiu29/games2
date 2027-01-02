export type SfxKind =
  | 'click'
  | 'card'
  | 'slash'
  | 'block'
  | 'block_break'
  | 'hit'
  | 'poison'
  | 'doom'
  | 'orb_channel'
  | 'orb_evoke'
  | 'stance'
  | 'relic'
  | 'bonfire'
  | 'levelup'
  | 'victory'
  | 'death';

const MUTE_KEY = 'soulslay_muted_v1';

let audioCtx: AudioContext | null = null;
let muted = (() => {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
})();

let ambienceNodes: { osc: OscillatorNode; lfo: OscillatorNode; lfoGain: GainNode; gain: GainNode } | null = null;

export function isMuted(): boolean {
  return muted;
}

export function setMuted(val: boolean): void {
  muted = val;
  if (val) {
    stopBonfireAmbience();
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MUTE_KEY, val ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }
}

export function startBonfireAmbience(): void {
  if (muted || ambienceNodes) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const masterGain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(72, ctx.currentTime);
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(1.8, ctx.currentTime);
    lfoGain.gain.setValueAtTime(0.012, ctx.currentTime);
    masterGain.gain.setValueAtTime(0.028, ctx.currentTime);

    lfo.connect(lfoGain);
    lfoGain.connect(masterGain.gain);
    osc.connect(masterGain);
    masterGain.connect(ctx.destination);

    osc.start();
    lfo.start();
    ambienceNodes = { osc, lfo, lfoGain, gain: masterGain };
  } catch {
    // Ignore Web Audio errors on restricted environments
  }
}

export function stopBonfireAmbience(): void {
  if (!ambienceNodes) return;
  try {
    ambienceNodes.osc.stop();
    ambienceNodes.lfo.stop();
    ambienceNodes.osc.disconnect();
    ambienceNodes.lfo.disconnect();
    ambienceNodes.lfoGain.disconnect();
    ambienceNodes.gain.disconnect();
  } catch {
    // Already stopped
  }
  ambienceNodes = null;
}

function getCtx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function tone(
  ctx: AudioContext,
  freq: number,
  endFreq: number,
  duration: number,
  type: OscillatorType,
  gainVal: number,
  delay = 0,
): void {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  gain.gain.setValueAtTime(gainVal, now);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

export function playSfx(kind: SfxKind, pitchScale = 1): void {
  const ctx = getCtx();
  if (!ctx) return;
  const p = Math.max(0.75, Math.min(1.45, pitchScale));

  switch (kind) {
    case 'click':
      tone(ctx, 420 * p, 260 * p, 0.06, 'triangle', 0.08);
      break;
    case 'card':
      tone(ctx, 320 * p, 560 * p, 0.09, 'sine', 0.09);
      break;
    case 'slash':
      tone(ctx, 280 * p, 90 * p, 0.14, 'sawtooth', 0.12);
      tone(ctx, 520 * p, 140 * p, 0.1, 'triangle', 0.08, 0.02);
      break;
    case 'block':
      tone(ctx, 180 * p, 240 * p, 0.14, 'square', 0.08);
      tone(ctx, 360 * p, 310 * p, 0.12, 'triangle', 0.07, 0.03);
      break;
    case 'block_break':
      tone(ctx, 320 * p, 110 * p, 0.18, 'sawtooth', 0.12);
      tone(ctx, 210 * p, 85 * p, 0.22, 'square', 0.1, 0.04);
      break;
    case 'hit':
      tone(ctx, 150 * p, 58 * p, 0.18, 'sawtooth', 0.14);
      tone(ctx, 95 * p, 45 * p, 0.2, 'triangle', 0.12, 0.03);
      break;
    case 'relic':
      tone(ctx, 520, 780, 0.16, 'sine', 0.09);
      tone(ctx, 780, 1040, 0.2, 'triangle', 0.07, 0.05);
      break;
    case 'poison':
      tone(ctx, 240, 190, 0.18, 'sine', 0.1);
      tone(ctx, 310, 220, 0.18, 'sine', 0.07, 0.06);
      break;
    case 'doom':
      tone(ctx, 146.8, 62, 0.42, 'sawtooth', 0.13, 0);
      tone(ctx, 220, 55, 0.55, 'sine', 0.12, 0.06);
      break;
    case 'orb_channel':
      tone(ctx, 440, 880, 0.16, 'sine', 0.09, 0);
      tone(ctx, 660, 1120, 0.18, 'triangle', 0.07, 0.05);
      break;
    case 'orb_evoke':
      tone(ctx, 740, 180, 0.22, 'sawtooth', 0.11, 0);
      tone(ctx, 1040, 440, 0.18, 'triangle', 0.09, 0.04);
      break;
    case 'stance':
      tone(ctx, 293.7, 440, 0.24, 'triangle', 0.09, 0);
      tone(ctx, 587.3, 880, 0.28, 'sine', 0.08, 0.05);
      break;
    case 'bonfire':
      tone(ctx, 160, 240, 0.35, 'sine', 0.12);
      tone(ctx, 240, 360, 0.4, 'triangle', 0.09, 0.08);
      break;
    case 'levelup':
      tone(ctx, 261.6, 261.6, 0.2, 'triangle', 0.1, 0);
      tone(ctx, 329.6, 329.6, 0.22, 'triangle', 0.1, 0.09);
      tone(ctx, 392.0, 523.2, 0.35, 'sine', 0.11, 0.18);
      break;
    case 'victory':
      tone(ctx, 220, 220, 0.2, 'triangle', 0.11, 0);
      tone(ctx, 277.2, 277.2, 0.2, 'triangle', 0.11, 0.1);
      tone(ctx, 329.6, 440, 0.45, 'sine', 0.12, 0.2);
      break;
    case 'death':
      tone(ctx, 110, 55, 0.9, 'sawtooth', 0.14, 0);
      tone(ctx, 82.4, 48, 1.1, 'sine', 0.14, 0.12);
      break;
  }
}
