// Headless unit tests for portlibs/brick_lcd

import assert from 'node:assert/strict';
import {
  BrickLcdDisplay,
  LCD_PALETTE,
  computeLcdLayout,
  RetroSfx,
} from '../index.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

test('computeLcdLayout produces maximized desktop landscape layout with side panel and no mobile buttons', () => {
  const layout = computeLcdLayout(1280, 720, { gridW: 20, gridH: 28 });
  assert.equal(layout.isPortrait, false);
  assert.ok(layout.sidePanelW >= 136);
  assert.ok(layout.fieldH >= 600, `expected maximized fieldH, got ${layout.fieldH}`);
  assert.equal(Object.keys(layout.buttons).length, 0);
  assert.equal(layout.screenW, layout.fieldW + layout.sidePanelW);
});

test('computeLcdLayout produces mobile portrait layout with top strip and configured buttons', () => {
  const layout = computeLcdLayout(390, 844, {
    gridW: 16,
    gridH: 24,
    buttons: [
      { id: 'fire', label: 'A' },
      { id: 'dash', label: 'B' },
    ],
  });
  assert.equal(layout.isPortrait, true);
  assert.ok(layout.topBarH >= 44);
  assert.equal(layout.sidePanelW, 0);
  assert.ok(layout.buttons.fire);
  assert.ok(layout.buttons.dash);
  assert.equal(layout.buttons.fire.label, 'A');
  assert.ok(layout.fieldY + layout.fieldH < layout.buttons.fire.y);
});

test('BrickLcdDisplay latches cells on integer coordinates and decays 残影 across frames', () => {
  const lcd = new BrickLcdDisplay({ gridW: 10, gridH: 12, refreshHz: 10, ghostDecay: 0.5 });

  lcd.latch((d) => {
    d.setCell(3.8, 4.2, 'solid');
    d.setCell(5, 6, 'dot');
    d.setCell(-1, 0, 'solid'); // out of bounds safely ignored
    d.setCell(99, 99, 'solid');
  });

  const idx1 = 4 * 10 + 3;
  const idx2 = 6 * 10 + 5;
  assert.equal(lcd.cells[idx1].style, 'solid');
  assert.equal(lcd.ghostGrid[idx1].kind, 'brick');
  assert.equal(lcd.ghostGrid[idx1].alpha, 1.0);
  assert.equal(lcd.ghostGrid[idx2].kind, 'dot');

  // Next latch without lighting those cells should decay their 残影 by ghostDecay
  lcd.latch(() => {});
  assert.equal(lcd.cells[idx1], null);
  assert.equal(lcd.ghostGrid[idx1].alpha, 0.5);

  // Enough decays clear 残影 completely
  for (let i = 0; i < 6; i++) lcd.latch(() => {});
  assert.equal(lcd.ghostGrid[idx1], null);
});

test('BrickLcdDisplay reset clears cells, ghosts, and shake', () => {
  const lcd = new BrickLcdDisplay({ gridW: 8, gridH: 8 });
  lcd.setShake(0.8);
  lcd.latch((d) => d.setCell(2, 2, 'cross'));
  assert.equal(lcd.hasLatched, true);
  lcd.reset();
  assert.equal(lcd.hasLatched, false);
  assert.equal(lcd.shake, 0);
  assert.equal(lcd.cells[2 * 8 + 2], null);
  assert.equal(lcd.ghostGrid[2 * 8 + 2], null);
});

test('RetroSfx supports mute toggle, custom preset registration, and safe headless calls', () => {
  const sfx = new RetroSfx();
  assert.equal(sfx.muted, false);
  assert.equal(sfx.toggleMute(), true);
  assert.equal(sfx.toggleMute(), false);

  let registeredCalled = false;
  sfx.register('custom', () => {
    registeredCalled = true;
  });
  assert.equal(typeof sfx.presets.custom, 'function');
  // Headless (no AudioContext) safely no-ops without throwing
  sfx.unlock();
  sfx.play('custom');
  sfx.play('gameover');
  assert.equal(registeredCalled, false);
  assert.ok(LCD_PALETTE.glassBg);
});

console.log(`\nAll ${passed} brick_lcd tests passed.`);
