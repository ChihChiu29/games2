// TetriStriKe — Diegetic LCD Bezel HUD & Tactile On-Canvas Controls (No Officeware UI)

import { GRID_W, GRID_H } from '../sim/grid.js';

/**
 * Computes responsive collision-free layout for both 9:16 mobile portrait and desktop landscape.
 * Single source of truth for both renderer and touch hit-testing!
 */
export function computeLayout(canvasW, canvasH) {
  const isPortrait = canvasH >= canvasW * 1.1;
  const topBarH = Math.max(42, Math.min(58, Math.floor(canvasH * 0.065)));
  const bottomPadH = isPortrait
    ? Math.max(132, Math.min(184, Math.floor(canvasH * 0.21)))
    : Math.max(24, Math.floor(canvasH * 0.04));

  const availW = isPortrait ? canvasW - 16 : canvasW - 260;
  const availH = canvasH - topBarH - bottomPadH - 14;
  const cellSize = Math.max(8, Math.floor(Math.min(availW / GRID_W, availH / GRID_H)));
  const fieldW = GRID_W * cellSize;
  const fieldH = GRID_H * cellSize;

  const fieldX = Math.floor((canvasW - fieldW) / 2);
  const fieldY = topBarH + Math.max(6, Math.floor((availH - fieldH) / 2));

  // Top-right diegetic LCD Pause button (both mobile & desktop)
  const pauseBtn = {
    x: canvasW - 22,
    y: Math.floor(topBarH / 2),
    r: 14,
  };

  let buttons;
  let stickZone;
  if (isPortrait) {
    const padTop = fieldY + fieldH + 10;
    const padH = Math.max(100, canvasH - padTop - 8);
    const padCy = padTop + Math.floor(padH / 2);

    // Size right-hand buttons strictly from available pad height so they NEVER overlap each other or the bezel
    const btnR = Math.max(20, Math.min(30, Math.floor(padH * 0.21)));
    const skillR = Math.max(17, Math.round(btnR * 0.78));

    stickZone = {
      x: 10,
      y: padTop,
      w: Math.floor(canvasW * 0.44),
      h: padH,
      cx: Math.floor(canvasW * 0.22),
      cy: padCy,
      r: Math.max(32, Math.min(48, Math.floor(padH * 0.34))),
    };

    // Clean non-overlapping ergonomic layout strictly inside [padTop + 4 .. canvasH - 8]:
    // Bottom row: ROT (left) and CAP (right). Upper-right above ROT/CAP gap: SKL.
    const capX = canvasW - btnR - 14;
    const capY = Math.min(canvasH - btnR - 10, padTop + padH - btnR - 6);
    const rotX = capX - Math.round(btnR * 2.55);
    const rotY = capY;
    const sklX = Math.round((rotX + capX) / 2);
    const sklY = Math.max(padTop + skillR + 6, capY - Math.round((btnR + skillR) * 1.18));

    buttons = {
      rotate: { x: rotX, y: rotY, r: btnR, label: 'ROT', key: 'J' },
      capture: { x: capX, y: capY, r: btnR, label: 'CAP', key: 'K' },
      skill: { x: sklX, y: sklY, r: skillR, label: 'SKL', key: 'L' },
    };
  } else {
    const btnR = 32;
    const rx = fieldX + fieldW + Math.floor((canvasW - (fieldX + fieldW)) / 2);
    const cy = fieldY + Math.floor(fieldH * 0.62);
    stickZone = {
      x: 8,
      y: fieldY,
      w: Math.max(80, fieldX - 16),
      h: fieldH,
      cx: Math.floor(fieldX / 2),
      cy,
      r: 44,
    };
    buttons = {
      rotate: { x: rx, y: cy - 82, r: btnR, label: 'ROT', key: 'J' },
      capture: { x: rx, y: cy, r: btnR, label: 'CAP', key: 'K' },
      skill: { x: rx, y: cy + 82, r: Math.round(btnR * 0.85), label: 'SKL', key: 'L' },
    };
  }

  return {
    canvasW,
    canvasH,
    isPortrait,
    topBarH,
    cellSize,
    fieldX,
    fieldY,
    fieldW,
    fieldH,
    pauseBtn,
    stickZone,
    buttons,
  };
}

function drawSegmentedBar(ctx, x, y, w, h, ratio, segments, activeColor, emptyColor = '#17282d') {
  const clamped = Math.max(0, Math.min(1, ratio));
  const lit = Math.round(clamped * segments);
  const gap = 2;
  const segW = (w - gap * (segments - 1)) / segments;

  for (let i = 0; i < segments; i++) {
    ctx.fillStyle = i < lit ? activeColor : emptyColor;
    ctx.fillRect(x + i * (segW + gap), y, Math.max(2, segW), h);
  }
}

export function renderHud(ctx, world, inputState, layout) {
  const { canvasW, topBarH, fieldX, fieldW, fieldY, fieldH, isPortrait, stickZone, buttons } = layout;

  // Top LCD Bezel Strip
  ctx.save();
  ctx.fillStyle = '#091114';
  ctx.fillRect(0, 0, canvasW, topBarH);
  ctx.strokeStyle = '#1e333b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, topBarH);
  ctx.lineTo(canvasW, topBarH);
  ctx.stroke();

  const core = world.player.tiles.find((t) => t.isCore);
  const coreHp = core ? Math.max(0, core.hp) : 0;
  const coreMax = core ? core.maxHp : 100;

  const hudLeft = Math.max(12, fieldX);
  // Reserve space for the top-right LCD Pause icon so NRG bar never collides with it
  const hudRight = Math.min(layout.pauseBtn.x - layout.pauseBtn.r - 10, fieldX + fieldW);
  const hudW = hudRight - hudLeft;

  const barW = Math.min(124, Math.floor(hudW * 0.32));
  const barH = 10;

  ctx.font = 'bold 11px "Courier New", monospace';
  ctx.textBaseline = 'top';

  // Left: CORE HP segmented bar
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe066';
  ctx.fillText(`CORE ${coreHp}`, hudLeft, 7);
  drawSegmentedBar(
    ctx,
    hudLeft,
    22,
    barW,
    barH,
    coreHp / coreMax,
    10,
    coreHp <= 30 ? '#ff4d6d' : '#ffe066'
  );

  // Center: WAVE & TILES counter
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9be5e5';
  ctx.fillText(`W${world.wave}`, hudLeft + hudW / 2, 7);
  ctx.fillStyle = '#7ea8b3';
  ctx.fillText(`SHIP ${world.player.tiles.length}  XP ${world.xp}`, hudLeft + hudW / 2, 22);

  // Right: ENERGY segmented bar
  ctx.textAlign = 'right';
  ctx.fillStyle = '#64dfdf';
  ctx.fillText(`NRG ${Math.round(world.energy)}`, hudRight, 7);
  drawSegmentedBar(
    ctx,
    hudRight - barW,
    22,
    barW,
    barH,
    world.energy / world.maxEnergy,
    10,
    world.captureActive ? '#80ffdb' : '#48bfe3'
  );

  // Top-right LCD Pause button
  drawPauseButton(ctx, layout.pauseBtn, world.status === 'paused');

  // Tactile LCD Controls (always visible on mobile; subtle bezel legend on PC)
  drawTouchControls(ctx, world, inputState, stickZone, buttons, isPortrait);

  // Desktop left bezel: concise key legend (only when there is room)
  if (!isPortrait && fieldX >= 110) {
    const lx = Math.floor(fieldX / 2);
    const ly = fieldY + 34;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#557b85';
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.fillText('TSk v' + world.version, lx, ly);
    ctx.fillStyle = '#3f6069';
    ctx.font = '10px "Courier New", monospace';
    ctx.fillText('WASD  MOVE', lx, ly + 26);
    ctx.fillText('J/E   ROT 90', lx, ly + 44);
    ctx.fillText('K/SPC CAPTURE', lx, ly + 62);
    ctx.fillText('P     PAUSE', lx, ly + 80);
  }

  // Pause / Game Over diegetic LCD overlay
  if (world.status === 'paused' || world.status === 'gameover') {
    drawStatusOverlay(ctx, world, fieldX, fieldY, fieldW, fieldH);
  }

  ctx.restore();
}

function drawPauseButton(ctx, pb, isPaused) {
  const { x, y, r } = pb;
  const cut = 4;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - r + cut, y - r);
  ctx.lineTo(x + r - cut, y - r);
  ctx.lineTo(x + r, y - r + cut);
  ctx.lineTo(x + r, y + r - cut);
  ctx.lineTo(x + r - cut, y + r);
  ctx.lineTo(x - r + cut, y + r);
  ctx.lineTo(x - r, y + r - cut);
  ctx.lineTo(x - r, y - r + cut);
  ctx.closePath();
  ctx.fillStyle = isPaused ? '#ffe066' : '#101d22';
  ctx.fill();
  ctx.strokeStyle = isPaused ? '#ffe066' : '#4a6e78';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = isPaused ? '#070e10' : '#9be5e5';
  if (isPaused) {
    // Play triangle
    ctx.beginPath();
    ctx.moveTo(x - 3, y - 5);
    ctx.lineTo(x + 6, y);
    ctx.lineTo(x - 3, y + 5);
    ctx.closePath();
    ctx.fill();
  } else {
    // Pause bars
    ctx.fillRect(x - 4.5, y - 5, 3, 10);
    ctx.fillRect(x + 1.5, y - 5, 3, 10);
  }
  ctx.restore();
}

function drawTouchControls(ctx, world, inputState, stickZone, buttons, isPortrait) {
  // Left virtual thumbstick ring (only draw prominently on portrait/touch)
  if (isPortrait) {
    const cx = inputState.stickOrigin ? inputState.stickOrigin.x : stickZone.cx;
    const cy = inputState.stickOrigin ? inputState.stickOrigin.y : stickZone.cy;
    const r = stickZone.r;

    ctx.strokeStyle = 'rgba(100, 223, 223, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    const kx = cx + (inputState.moveX || 0) * (r * 0.65);
    const ky = cy + (inputState.moveY || 0) * (r * 0.65);
    ctx.fillStyle = '#64dfdf';
    ctx.beginPath();
    ctx.arc(kx, ky, Math.max(12, r * 0.34), 0, Math.PI * 2);
    ctx.fill();
  }

  // Right-hand tactile LCD buttons (ROT, CAP, SKL)
  const specs = [
    { key: 'rotate', active: inputState.rotatePressed || world.rotatePulse > 0, color: '#ffe066' },
    { key: 'capture', active: world.captureActive, color: '#64dfdf' },
    { key: 'skill', active: inputState.skillPressed, color: '#c77dff', disabled: true },
  ];

  for (const s of specs) {
    const b = buttons[s.key];
    ctx.save();
    ctx.globalAlpha = s.disabled ? 0.32 : 1.0;

    // Octagonal notched LCD button silhouette (no plain circle/rectangle officeware)
    const r = b.r;
    const cut = r * 0.38;
    ctx.beginPath();
    ctx.moveTo(b.x - r + cut, b.y - r);
    ctx.lineTo(b.x + r - cut, b.y - r);
    ctx.lineTo(b.x + r, b.y - r + cut);
    ctx.lineTo(b.x + r, b.y + r - cut);
    ctx.lineTo(b.x + r - cut, b.y + r);
    ctx.lineTo(b.x - r + cut, b.y + r);
    ctx.lineTo(b.x - r, b.y + r - cut);
    ctx.lineTo(b.x - r, b.y - r + cut);
    ctx.closePath();

    ctx.fillStyle = s.active ? s.color : '#101d22';
    ctx.fill();
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.active ? 2.5 : 1.75;
    ctx.stroke();

    ctx.fillStyle = s.active ? '#070e10' : s.color;
    ctx.font = `bold ${Math.max(10, Math.round(r * 0.36))}px "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x, b.y - (isPortrait ? 0 : 5));
    if (!isPortrait) {
      ctx.font = 'bold 9px "Courier New", monospace';
      ctx.fillStyle = s.active ? '#070e10' : '#6c8d96';
      ctx.fillText(`[${b.key}]`, b.x, b.y + 10);
    }
    ctx.restore();
  }
}

function drawStatusOverlay(ctx, world, fieldX, fieldY, fieldW, fieldH) {
  ctx.save();
  ctx.fillStyle = 'rgba(7, 14, 16, 0.78)';
  ctx.fillRect(fieldX, fieldY, fieldW, fieldH);

  const cx = fieldX + fieldW / 2;
  const cy = fieldY + fieldH / 2;
  const bw = Math.min(fieldW - 24, 240);
  const bh = 132;
  const bx = cx - bw / 2;
  const by = cy - bh / 2;
  const cut = 12;

  // Notched LCD cartridge panel
  ctx.beginPath();
  ctx.moveTo(bx + cut, by);
  ctx.lineTo(bx + bw - cut, by);
  ctx.lineTo(bx + bw, by + cut);
  ctx.lineTo(bx + bw, by + bh - cut);
  ctx.lineTo(bx + bw - cut, by + bh);
  ctx.lineTo(bx + cut, by + bh);
  ctx.lineTo(bx, by + bh - cut);
  ctx.lineTo(bx, by + cut);
  ctx.closePath();
  ctx.fillStyle = '#0d1a1f';
  ctx.fill();
  ctx.strokeStyle = world.status === 'gameover' ? '#ff4d6d' : '#64dfdf';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = world.status === 'gameover' ? '#ff4d6d' : '#ffe066';
  ctx.font = 'bold 20px "Courier New", monospace';
  ctx.fillText(world.status === 'gameover' ? 'CORE LOST' : 'PAUSED', cx, by + 34);

  ctx.fillStyle = '#a8dadc';
  ctx.font = 'bold 12px "Courier New", monospace';
  ctx.fillText(`WAVE ${world.wave}  ·  XP ${world.xp}`, cx, by + 66);
  ctx.fillText(`CAPTURED ${world.tilesCaptured}  ·  KILLS ${world.tilesDestroyed}`, cx, by + 84);

  ctx.fillStyle = '#64dfdf';
  ctx.font = 'bold 11px "Courier New", monospace';
  ctx.fillText(
    world.status === 'gameover' ? 'TAP OR [R] TO REBOOT' : 'TAP OR [P] TO RESUME',
    cx,
    by + 112
  );
  ctx.restore();
}
