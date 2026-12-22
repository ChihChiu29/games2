export type SfxKind =
  | 'click'
  | 'card'
  | 'slash'
  | 'block'
  | 'block_break'
  | 'hit'
  | 'poison'
  | 'relic'
  | 'bonfire'
  | 'levelup'
  | 'victory'
  | 'death';

let audioCtx: AudioContext | null = null;
let muted = false;

export function isMuted(): boolean {
  return muted;
}

export function setMuted(val: boolean): void {
  muted = val;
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

export function playSfx(kind: SfxKind): void {
  const ctx = getCtx();
  if (!ctx) return;

  switch (kind) {
    case 'click':
      tone(ctx, 420, 260, 0.06, 'triangle', 0.08);
      break;
    case 'card':
      tone(ctx, 320, 560, 0.09, 'sine', 0.09);
      break;
    case 'slash':
      tone(ctx, 280, 90, 0.14, 'sawtooth', 0.12);
      tone(ctx, 520, 140, 0.1, 'triangle', 0.08, 0.02);
      break;
    case 'block':
      tone(ctx, 180, 240, 0.14, 'square', 0.08);
      tone(ctx, 360, 310, 0.12, 'triangle', 0.07, 0.03);
      break;
    case 'block_break':
      tone(ctx, 320, 110, 0.18, 'sawtooth', 0.12);
      tone(ctx, 210, 85, 0.22, 'square', 0.1, 0.04);
      break;
    case 'hit':
      tone(ctx, 150, 58, 0.18, 'sawtooth', 0.14);
      tone(ctx, 95, 45, 0.2, 'triangle', 0.12, 0.03);
      break;
    case 'relic':
      tone(ctx, 520, 780, 0.16, 'sine', 0.09);
      tone(ctx, 780, 1040, 0.2, 'triangle', 0.07, 0.05);
      break;
    case 'poison':
      tone(ctx, 240, 190, 0.18, 'sine', 0.1);
      tone(ctx, 310, 220, 0.18, 'sine', 0.07, 0.06);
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
