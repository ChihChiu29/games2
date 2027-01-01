// TetriStriKe — Retro Brick-Game LCD Bezel, Integrated Side/Top Readout & Mobile Touch Deck

import { GRID_W, GRID_H } from '../sim/grid.js';
import { LCD_PALETTE } from './lcd_renderer.js';

/**
 * Computes responsive collision-free layout for Desktop Web (maximized retro LCD screen
 * with integrated right LCD readout strip — no duplicate panels or desktop touch buttons)
 * and Mobile Portrait (top LCD strip + maximized playfield + 2-button retro handheld deck).
 */
export function computeLayout(canvasW, canvasH) {
  const isPortrait = canvasH >= canvasW * 1.08;

  if (isPortrait) {
    const topBarH = Math.max(44, Math.min(56, Math.floor(canvasH * 0.065)));
    const bottomPadH = Math.max(128, Math.min(176, Math.floor(canvasH * 0.20)));
    const bezelPad = 8;

    const availW = canvasW - bezelPad * 2 - 8;
    const availH = canvasH - topBarH - bottomPadH - bezelPad * 2 - 6;
    const cellSize = Math.max(8, Math.floor(Math.min(availW / GRID_W, availH / GRID_H)));
    const fieldW = GRID_W * cellSize;
    const fieldH = GRID_H * cellSize;

    const screenW = fieldW;
    const screenH = topBarH + fieldH;
    const screenX = Math.floor((canvasW - screenW) / 2);
    const screenY = bezelPad + Math.max(0, Math.floor((availH - fieldH) / 2));

    const fieldX = screenX;
    const fieldY = screenY + topBarH;

    const pauseBtn = {
      x: screenX + screenW - 18,
      y: screenY + Math.floor(topBarH / 2),
      r: 13,
    };

    const padTop = fieldY + fieldH + 12;
    const padH = Math.max(100, canvasH - padTop - 8);
    const padCy = padTop + Math.floor(padH / 2);

    const btnR = Math.max(24, Math.min(34, Math.floor(padH * 0.27)));
    const skillR = Math.max(20, Math.round(btnR * 0.84));

    const stickZone = {
      x: 10,
      y: padTop,
      w: Math.floor(canvasW * 0.48),
      h: padH,
      cx: Math.floor(canvasW * 0.24),
      cy: padCy,
      r: Math.max(34, Math.min(48, Math.floor(padH * 0.35))),
    };

    // Only 2 right-hand handheld buttons: ROT (primary) and SKL (cooldown)
    const rotX = canvasW - btnR - 18;
    const rotY = padCy + Math.round(btnR * 0.22);
    const sklX = rotX - Math.round((btnR + skillR) * 1.32);
    const sklY = padCy - Math.round(btnR * 0.28);

    return {
      canvasW,
      canvasH,
      isPortrait: true,
      topBarH,
      sidePanelW: 0,
      cellSize,
      screenX,
      screenY,
      screenW,
      screenH,
      fieldX,
      fieldY,
      fieldW,
      fieldH,
      pauseBtn,
      stickZone,
      buttons: {
        rotate: { x: rotX, y: rotY, r: btnR, label: 'ROT', key: 'SPC' },
        skill: { x: sklX, y: sklY, r: skillR, label: 'SKL', key: 'K' },
      },
    };
  }

  // Desktop / Web Landscape: maximize LCD playfield height + integrated Brick-Game right LCD panel
  const outerPad = 14;
  const sidePanelW = Math.max(136, Math.min(168, Math.floor(canvasW * 0.14)));
  const availW = canvasW - outerPad * 2 - sidePanelW - 16;
  const availH = canvasH - outerPad * 2 - 12;
  const cellSize = Math.max(10, Math.floor(Math.min(availW / GRID_W, availH / GRID_H)));
  const fieldW = GRID_W * cellSize;
  const fieldH = GRID_H * cellSize;

  const screenW = fieldW + sidePanelW;
  const screenH = fieldH;
  const screenX = Math.floor((canvasW - screenW) / 2);
  const screenY = Math.floor((canvasH - screenH) / 2);

  const fieldX = screenX;
  const fieldY = screenY;

  const pauseBtn = {
    x: screenX + screenW - 22,
    y: screenY + 22,
    r: 13,
  };

  return {
    canvasW,
    canvasH,
    isPortrait: false,
    topBarH: 0,
    sidePanelW,
    cellSize,
    screenX,
    screenY,
    screenW,
    screenH,
    fieldX,
    fieldY,
    fieldW,
    fieldH,
    pauseBtn,
    stickZone: { x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0, r: 44 },
    buttons: {}, // No duplicate on-canvas touch buttons on desktop web
  };
}

function drawLcdSegmentedBar(ctx, x, y, w, h, ratio, segments) {
  const clamped = Math.max(0, Math.min(1, ratio));
  const lit = Math.round(clamped * segments);
  const gap = 2;
  const segW = (w - gap * (segments - 1)) / segments;

  for (let i = 0; i < segments; i++) {
    ctx.fillStyle = i < lit ? LCD_PALETTE.ink : LCD_PALETTE.offMatrix;
    ctx.fillRect(x + i * (segW + gap), y, Math.max(2, segW), h);
  }
}

export function renderScreenFrame(ctx, layout) {
  const { screenX, screenY, screenW, screenH } = layout;
  ctx.save();

  // Outer raised plastic bezel around the single LCD glass window
  ctx.fillStyle = LCD_PALETTE.bezelOuter;
  ctx.fillRect(screenX - 10, screenY - 10, screenW + 20, screenH + 20);

  // Inner deep bezel recess
  ctx.fillStyle = LCD_PALETTE.bezelInner;
  ctx.fillRect(screenX - 4, screenY - 4, screenW + 8, screenH + 8);

  // Base sage-olive LCD glass covering both playfield & integrated LCD readout panel
  ctx.fillStyle = LCD_PALETTE.glassBg;
  ctx.fillRect(screenX, screenY, screenW, screenH);

  ctx.restore();
}

export function renderHud(ctx, world, inputState, layout) {
  ctx.save();

  if (layout.isPortrait) {
    renderPortraitTopStrip(ctx, world, layout);
    drawMobileControls(ctx, world, inputState, layout);
  } else {
    renderDesktopLcdSidePanel(ctx, world, layout);
  }

  // Diegetic LCD Pause button
  drawPauseButton(ctx, layout.pauseBtn, world.status === 'paused');

  // Pause / Game Over diegetic LCD overlay inside playfield
  if (world.status === 'paused' || world.status === 'gameover') {
    drawStatusOverlay(ctx, world, layout.fieldX, layout.fieldY, layout.fieldW, layout.fieldH);
  }

  ctx.restore();
}

function renderPortraitTopStrip(ctx, world, layout) {
  const { screenX, screenY, screenW, topBarH, pauseBtn } = layout;

  // LCD glass top bar divider
  ctx.strokeStyle = LCD_PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(screenX, screenY + topBarH);
  ctx.lineTo(screenX + screenW, screenY + topBarH);
  ctx.stroke();

  const core = world.player.tiles.find((t) => t.isCore);
  const coreHp = core ? Math.max(0, core.hp) : 0;
  const coreMax = core ? core.maxHp : 100;

  const hudLeft = screenX + 8;
  const hudRight = pauseBtn.x - pauseBtn.r - 8;
  const hudW = hudRight - hudLeft;
  const barW = Math.min(96, Math.floor(hudW * 0.32));

  ctx.font = 'bold 11px "Courier New", monospace';
  ctx.textBaseline = 'top';
  ctx.fillStyle = LCD_PALETTE.ink;

  // Left: CORE HP
  ctx.textAlign = 'left';
  ctx.fillText(`HP ${coreHp}`, hudLeft, screenY + 6);
  drawLcdSegmentedBar(ctx, hudLeft, screenY + 22, barW, 10, coreHp / coreMax, 8);

  // Center: WAVE / SHIP / XP
  ctx.textAlign = 'center';
  ctx.fillText(`W${world.wave}  S:${world.player.tiles.length}`, hudLeft + hudW / 2, screenY + 6);
  ctx.fillText(`XP ${world.xp}`, hudLeft + hudW / 2, screenY + 22);

  // Right: SKILL CD (no energy gauge)
  const cdRatio = world.skillMaxCooldown > 0
    ? 1 - world.skillCooldown / world.skillMaxCooldown
    : 1;
  ctx.textAlign = 'right';
  ctx.fillText(
    world.skillCooldown <= 0 ? 'SKL RDY' : `CD ${world.skillCooldown.toFixed(1)}`,
    hudRight,
    screenY + 6
  );
  drawLcdSegmentedBar(ctx, hudRight - barW, screenY + 22, barW, 10, cdRatio, 8);
}

function renderDesktopLcdSidePanel(ctx, world, layout) {
  const { fieldX, fieldW, screenY, screenH, sidePanelW } = layout;
  const px = fieldX + fieldW;

  // Vertical LCD ink divider between playfield and integrated Brick-Game readout panel
  ctx.strokeStyle = LCD_PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px + 1, screenY);
  ctx.lineTo(px + 1, screenY + screenH);
  ctx.stroke();

  const innerX = px + 12;
  const innerW = sidePanelW - 24;
  const core = world.player.tiles.find((t) => t.isCore);
  const coreHp = core ? Math.max(0, core.hp) : 0;
  const coreMax = core ? core.maxHp : 100;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = LCD_PALETTE.ink;

  // Header
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.fillText('TSk', innerX, screenY + 14);
  ctx.font = 'bold 10px "Courier New", monospace';
  ctx.fillStyle = LCD_PALETTE.inkMid;
  ctx.fillText(`v${world.version}`, innerX, screenY + 32);

  let y = screenY + 60;

  // CORE HP
  ctx.fillStyle = LCD_PALETTE.ink;
  ctx.font = 'bold 11px "Courier New", monospace';
  ctx.fillText(`CORE HP`, innerX, y);
  ctx.font = 'bold 18px "Courier New", monospace';
  ctx.fillText(`${coreHp}`, innerX, y + 14);
  drawLcdSegmentedBar(ctx, innerX, y + 36, innerW, 10, coreHp / coreMax, 10);

  y += 64;

  // WAVE / SHIP / XP
  const drawStat = (label, val) => {
    ctx.fillStyle = LCD_PALETTE.inkMid;
    ctx.font = 'bold 10px "Courier New", monospace';
    ctx.fillText(label, innerX, y);
    ctx.fillStyle = LCD_PALETTE.ink;
    ctx.font = 'bold 18px "Courier New", monospace';
    ctx.fillText(String(val), innerX, y + 13);
    y += 42;
  };

  drawStat('WAVE', world.wave);
  drawStat('SHIP TILES', world.player.tiles.length);
  drawStat('XP', world.xp);

  // SKILL COOLDOWN (replaces energy gauge)
  const cdRatio = world.skillMaxCooldown > 0
    ? 1 - world.skillCooldown / world.skillMaxCooldown
    : 1;
  ctx.fillStyle = LCD_PALETTE.inkMid;
  ctx.font = 'bold 10px "Courier New", monospace';
  ctx.fillText('SKILL CD', innerX, y);
  ctx.fillStyle = LCD_PALETTE.ink;
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.fillText(
    world.skillCooldown <= 0 ? 'READY' : `${world.skillCooldown.toFixed(1)}s`,
    innerX,
    y + 13
  );
  drawLcdSegmentedBar(ctx, innerX, y + 32, innerW, 10, cdRatio, 10);

  // Single concise key reminder at bottom of LCD panel (no duplicates!)
  const ky = screenY + screenH - 74;
  ctx.strokeStyle = LCD_PALETTE.inkSoft;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(innerX, ky - 8);
  ctx.lineTo(innerX + innerW, ky - 8);
  ctx.stroke();

  ctx.fillStyle = LCD_PALETTE.inkMid;
  ctx.font = 'bold 10px "Courier New", monospace';
  ctx.fillText('WASD  MOVE', innerX, ky);
  ctx.fillText('SPC/J ROT 90', innerX, ky + 15);
  ctx.fillText('K     SKILL', innerX, ky + 30);
  ctx.fillText('M     SFX', innerX, ky + 45);
}

function drawPauseButton(ctx, pb, isPaused) {
  const { x, y, r } = pb;
  ctx.save();
  ctx.fillStyle = isPaused ? LCD_PALETTE.ink : 'rgba(23, 32, 19, 0.12)';
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.strokeStyle = LCD_PALETTE.ink;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x - r + 0.5, y - r + 0.5, r * 2 - 1, r * 2 - 1);

  ctx.fillStyle = isPaused ? LCD_PALETTE.glassBg : LCD_PALETTE.ink;
  if (isPaused) {
    ctx.beginPath();
    ctx.moveTo(x - 3, y - 5);
    ctx.lineTo(x + 6, y);
    ctx.lineTo(x - 3, y + 5);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillRect(x - 4.5, y - 5, 3, 10);
    ctx.fillRect(x + 1.5, y - 5, 3, 10);
  }
  ctx.restore();
}

function drawMobileControls(ctx, world, inputState, layout) {
  const { stickZone, buttons } = layout;

  // Classic Brick-Game recessed D-pad / virtual thumbstick on left
  const cx = inputState.stickOrigin ? inputState.stickOrigin.x : stickZone.cx;
  const cy = inputState.stickOrigin ? inputState.stickOrigin.y : stickZone.cy;
  const r = stickZone.r;

  ctx.strokeStyle = '#6c7462';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  const kx = cx + (inputState.moveX || 0) * (r * 0.65);
  const ky = cy + (inputState.moveY || 0) * (r * 0.65);
  ctx.fillStyle = '#d8b444';
  ctx.beginPath();
  ctx.arc(kx, ky, Math.max(13, r * 0.34), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#181d15';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Tactile retro handheld buttons: ROT (classic yellow) & SKL (classic terracotta)
  const specs = [
    { key: 'rotate', active: inputState.rotatePressed || world.rotatePulse > 0, fill: '#e0b83a', text: '#181d15' },
    { key: 'skill', active: inputState.skillPressed, fill: '#c85a48', text: '#f2ece1', cd: world.skillCooldown > 0 },
  ];

  for (const s of specs) {
    const b = buttons[s.key];
    if (!b) continue;
    ctx.save();
    ctx.globalAlpha = s.cd ? 0.5 : 1.0;

    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = s.active ? '#f5df88' : s.fill;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#181d15';
    ctx.stroke();

    ctx.fillStyle = s.text;
    ctx.font = `bold ${Math.max(11, Math.round(b.r * 0.42))}px "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = s.cd ? `${Math.ceil(world.skillCooldown)}s` : b.label;
    ctx.fillText(label, b.x, b.y);
    ctx.restore();
  }
}

function drawStatusOverlay(ctx, world, fieldX, fieldY, fieldW, fieldH) {
  ctx.save();
  ctx.fillStyle = 'rgba(158, 173, 134, 0.84)';
  ctx.fillRect(fieldX, fieldY, fieldW, fieldH);

  const cx = fieldX + fieldW / 2;
  const cy = fieldY + fieldH / 2;
  const bw = Math.min(fieldW - 24, 240);
  const bh = 132;
  const bx = cx - bw / 2;
  const by = cy - bh / 2;

  ctx.fillStyle = LCD_PALETTE.glassBg;
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = LCD_PALETTE.ink;
  ctx.lineWidth = 3;
  ctx.strokeRect(bx, by, bw, bh);
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 4, by + 4, bw - 8, bh - 8);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = LCD_PALETTE.ink;
  ctx.font = 'bold 20px "Courier New", monospace';
  ctx.fillText(world.status === 'gameover' ? 'GAME OVER' : 'PAUSED', cx, by + 34);

  ctx.font = 'bold 12px "Courier New", monospace';
  ctx.fillText(`WAVE ${world.wave}  ·  XP ${world.xp}`, cx, by + 66);
  ctx.fillText(`WELDED ${world.tilesCaptured}  ·  KILLS ${world.tilesDestroyed}`, cx, by + 84);

  ctx.font = 'bold 11px "Courier New", monospace';
  ctx.fillText(
    world.status === 'gameover' ? 'TAP OR [R] TO REBOOT' : 'TAP OR [P] TO RESUME',
    cx,
    by + 110
  );
  ctx.restore();
}
