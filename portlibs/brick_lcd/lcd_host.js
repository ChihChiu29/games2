// Brick-Game LCD Presentation Library — Full-Viewport Canvas Host & Fixed-Timestep Loop

import { BrickLcdDisplay, LCD_PALETTE } from './lcd_display.js';
import { computeLcdLayout, renderLcdShell, renderLcdPanel } from './lcd_shell.js';
import { RetroSfx } from './retro_sfx.js';

/**
 * Bootstraps a full-viewport HiDPI Brick-Game LCD game loop with:
 * - Responsive desktop/mobile layout
 * - Fixed-timestep simulation (default 60 Hz)
 * - Discrete Brick-Game LCD display (default 14 Hz + 残影)
 * - Integrated LCD readout panel + 1-bit WebAudio SFX
 */
export function createLcdApp({
  canvas,
  gridW = 16,
  gridH = 24,
  refreshHz = 14,
  fixedHz = 60,
  buttons,
  palette = LCD_PALETTE,
  sfxPresets = {},
  onUpdate,
  onDrawLcd,
  getPanelSpec,
  getInputState,
  isPlaying = () => true,
}) {
  const ctx = canvas.getContext('2d');
  const display = new BrickLcdDisplay({ gridW, gridH, refreshHz, palette });
  const sfx = new RetroSfx(sfxPresets);
  const fixedDt = 1 / fixedHz;

  let layout = null;
  let acc = 0;
  let lastTs = performance.now();
  let rafId = 0;
  let running = false;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layout = computeLcdLayout(w, h, { gridW, gridH, buttons });
  }

  function frame(ts) {
    if (!running) return;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    acc += dt;

    while (acc >= fixedDt) {
      if (onUpdate) onUpdate(fixedDt, { sfx, display, layout });
      acc -= fixedDt;
    }

    renderLcdShell(ctx, layout, palette);
    display.render(ctx, layout, dt, {
      isPlaying: isPlaying(),
      onLatch: (lcd) => {
        if (onDrawLcd) onDrawLcd(lcd, { layout });
      },
    });
    const panelSpec = getPanelSpec ? getPanelSpec({ layout, sfx }) : {};
    const inputState = getInputState ? getInputState() : null;
    renderLcdPanel(ctx, layout, panelSpec, inputState, palette);

    rafId = requestAnimationFrame(frame);
  }

  function start() {
    if (running) return;
    running = true;
    resize();
    window.addEventListener('resize', resize);
    lastTs = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    window.removeEventListener('resize', resize);
    if (rafId) cancelAnimationFrame(rafId);
  }

  return {
    start,
    stop,
    resize,
    display,
    sfx,
    getLayout: () => layout,
  };
}
