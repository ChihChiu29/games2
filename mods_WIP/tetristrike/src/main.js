// TetriStriKe — Main Loop (fixed-timestep sim + LCD Canvas renderer)

import { createWorld, stepWorld } from './sim/world.js';
import { LcdRenderer, LCD_PALETTE } from './render/lcd_renderer.js';
import { computeLayout, renderHud, renderScreenFrame } from './render/hud_renderer.js';
import { InputManager } from './input/input_manager.js';
import { RetroSfx } from './audio/sfx.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

let layout = null;
let world = createWorld();
const lcd = new LcdRenderer();
const sfx = new RetroSfx();

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  layout = computeLayout(w, h);
}

window.addEventListener('resize', resize);
resize();

const input = new InputManager(canvas, () => layout, {
  onAnyInteraction: () => sfx.unlock(),
  onToggleMute: () => {
    sfx.unlock();
    sfx.toggleMute();
  },
  onTogglePause: () => {
    sfx.unlock();
    if (world.status === 'playing') world.status = 'paused';
    else if (world.status === 'paused') world.status = 'playing';
  },
  onRestartIfOver: () => {
    sfx.unlock();
    if (world.status === 'gameover') {
      world = createWorld();
    }
  },
  onOverlayTap: () => {
    sfx.unlock();
    if (world.status === 'gameover') {
      world = createWorld();
      return true;
    }
    if (world.status === 'paused') {
      world.status = 'playing';
      return true;
    }
    return false;
  },
});

const FIXED_DT = 1 / 60;
let acc = 0;
let lastTs = performance.now();

function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  acc += dt;

  const sampled = input.sample();
  let stepped = false;
  while (acc >= FIXED_DT) {
    stepWorld(world, sampled, FIXED_DT);
    acc -= FIXED_DT;
    stepped = true;
  }
  if (stepped) {
    input.consumeDiscrete();
  }

  // Drain simulation SFX events to the 1-bit retro audio synth
  if (world.sfxEvents && world.sfxEvents.length > 0) {
    for (const evt of world.sfxEvents) {
      sfx.play(evt);
    }
    world.sfxEvents.length = 0;
  }

  // Clear full retro handheld plastic shell background
  ctx.fillStyle = LCD_PALETTE.shellBg;
  ctx.fillRect(0, 0, layout.canvasW, layout.canvasH);

  renderScreenFrame(ctx, layout);
  lcd.renderPlayfield(ctx, world, layout, dt);
  renderHud(ctx, world, sampled, layout);

  requestAnimationFrame(frame);
}

// Expose read-only debug handle for automated QA inspection
window.__TSK__ = {
  getWorld: () => world,
  getLayout: () => layout,
};

requestAnimationFrame(frame);
