# `portlibs/brick_lcd/`

Reusable zero-dependency **Retro Brick-Game LCD** presentation library (ES Modules, Canvas 2D + WebAudio) for web & Android WebView games.

## Features
- **Authentic Brick-Game LCD Matrix** ([lcd_display.js](file:///home/chih/Workspace/git/games2/portlibs/brick_lcd/lcd_display.js)): sage-olive reflective glass, full unlit ghost matrix, double-framed dark ink brick segments (`solid`, `hollow`, `cross`, `dot`, `ring`, `flash`), discrete refresh clock (default `14 Hz`), and passive-matrix **残影** (afterimage persistence).
- **Responsive Handheld Shell & HUD** ([lcd_shell.js](file:///home/chih/Workspace/git/games2/portlibs/brick_lcd/lcd_shell.js)): maximizes playfield height on Desktop Landscape (integrated right LCD readout panel) and Mobile Portrait (top LCD strip + tactile virtual stick & buttons), with segmented LCD bars and diegetic overlays.
- **1-Bit Retro WebAudio SFX** ([retro_sfx.js](file:///home/chih/Workspace/git/games2/portlibs/brick_lcd/retro_sfx.js)): zero-asset square/triangle/sawtooth chiptune synthesizer with built-in presets (`blip`, `move`, `rotate`, `confirm`, `pickup`, `shoot`, `hit`, `break`, `alert`, `levelup`, `gameover`) and rate-limiting.
- **App Bootstrap** ([lcd_host.js](file:///home/chih/Workspace/git/games2/portlibs/brick_lcd/lcd_host.js)): HiDPI `<canvas>` sizing + fixed-timestep `60 Hz` loop.

## Minimal Usage
```js
import { createLcdApp } from '../../portlibs/brick_lcd/index.js';

const app = createLcdApp({
  canvas: document.getElementById('game'),
  gridW: 16,
  gridH: 24,
  refreshHz: 14,
  onUpdate(dt, { sfx }) {
    // advance your game simulation
  },
  onDrawLcd(lcd) {
    lcd.setCell(8, 12, 'solid');
    lcd.setCell(8, 6, 'dot');
  },
  getPanelSpec: () => ({
    title: 'MY GAME',
    version: '0.1.0',
    stats: [{ label: 'SCORE', value: 0 }, { label: 'HP', value: 100, bar: 1 }],
    keys: ['WASD  MOVE', 'SPC   ACT', 'M     SFX'],
  }),
});
app.start();
```

## Verification
```bash
node portlibs/brick_lcd/tests/brick_lcd_tests.mjs
```
