// Brick-Game LCD Presentation Library — Responsive Shell, Readout Panel & Mobile Deck

import { LCD_PALETTE } from './lcd_display.js';

/**
 * Computes responsive collision-free layout for:
 * - Desktop Landscape: maximized LCD playfield + integrated right LCD readout panel
 * - Mobile Portrait: top LCD readout strip + maximized playfield + tactile handheld deck
 *
 * @param {number} canvasW
 * @param {number} canvasH
 * @param {object} config { gridW, gridH, buttons?: [{ id, label, color, textColor }] }
 */
export function computeLcdLayout(canvasW, canvasH, config = {}) {
  const gridW = config.gridW ?? 16;
  const gridH = config.gridH ?? 24;
  const buttonSpecs = config.buttons ?? [
    { id: 'primary', label: 'A', fill: '#e0b83a', text: '#181d15' },
    { id: 'secondary', label: 'B', fill: '#c85a48', text: '#f2ece1' },
  ];

  const isPortrait = canvasH >= canvasW * 1.08;

  if (isPortrait) {
    const topBarH = Math.max(44, Math.min(56, Math.floor(canvasH * 0.065)));
    const bottomPadH = Math.max(128, Math.min(176, Math.floor(canvasH * 0.20)));
    const bezelPad = 8;

    const availW = canvasW - bezelPad * 2 - 8;
    const availH = canvasH - topBarH - bottomPadH - bezelPad * 2 - 6;
    const cellSize = Math.max(8, Math.floor(Math.min(availW / gridW, availH / gridH)));
    const fieldW = gridW * cellSize;
    const fieldH = gridH * cellSize;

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
    const secR = Math.max(20, Math.round(btnR * 0.84));

    const stickZone = {
      x: 10,
      y: padTop,
      w: Math.floor(canvasW * 0.48),
      h: padH,
      cx: Math.floor(canvasW * 0.24),
      cy: padCy,
      r: Math.max(34, Math.min(48, Math.floor(padH * 0.35))),
    };

    const buttons = {};
    const primaryX = canvasW - btnR - 18;
    const primaryY = padCy + Math.round(btnR * 0.22);
    if (buttonSpecs[0]) {
      buttons[buttonSpecs[0].id] = {
        ...buttonSpecs[0],
        x: primaryX,
        y: primaryY,
        r: btnR,
      };
    }
    if (buttonSpecs[1]) {
      buttons[buttonSpecs[1].id] = {
        ...buttonSpecs[1],
        x: primaryX - Math.round((btnR + secR) * 1.32),
        y: padCy - Math.round(btnR * 0.28),
        r: secR,
      };
    }

    return {
      canvasW,
      canvasH,
      gridW,
      gridH,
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
      buttons,
    };
  }

  // Desktop Landscape: maximized LCD screen + integrated Brick-Game right LCD readout panel
  const outerPad = 14;
  const sidePanelW = Math.max(136, Math.min(172, Math.floor(canvasW * 0.14)));
  const availW = canvasW - outerPad * 2 - sidePanelW - 16;
  const availH = canvasH - outerPad * 2 - 12;
  const cellSize = Math.max(10, Math.floor(Math.min(availW / gridW, availH / gridH)));
  const fieldW = gridW * cellSize;
  const fieldH = gridH * cellSize;

  const screenW = fieldW + sidePanelW;
  const screenH = fieldH;
  const screenX = Math.floor((canvasW - screenW) / 2);
  const screenY = Math.floor((canvasH - screenH) / 2);

  return {
    canvasW,
    canvasH,
    gridW,
    gridH,
    isPortrait: false,
    topBarH: 0,
    sidePanelW,
    cellSize,
    screenX,
    screenY,
    screenW,
    screenH,
    fieldX: screenX,
    fieldY: screenY,
    fieldW,
    fieldH,
    pauseBtn: {
      x: screenX + screenW - 22,
      y: screenY + 22,
      r: 13,
    },
    stickZone: { x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0, r: 44 },
    buttons: {},
  };
}

export function drawSegmentedBar(ctx, x, y, w, h, ratio, segments = 10, palette = LCD_PALETTE) {
  const clamped = Math.max(0, Math.min(1, ratio));
  const lit = Math.round(clamped * segments);
  const gap = 2;
  const segW = (w - gap * (segments - 1)) / segments;

  for (let i = 0; i < segments; i++) {
    ctx.fillStyle = i < lit ? palette.ink : palette.offMatrix;
    ctx.fillRect(x + i * (segW + gap), y, Math.max(2, segW), h);
  }
}

/**
 * Renders the handheld plastic shell background, raised bezel, inner recess, and unified LCD glass.
 */
export function renderLcdShell(ctx, layout, palette = LCD_PALETTE) {
  const { canvasW, canvasH, screenX, screenY, screenW, screenH } = layout;
  ctx.save();

  ctx.fillStyle = palette.shellBg;
  ctx.fillRect(0, 0, canvasW, canvasH);

  ctx.fillStyle = palette.bezelOuter;
  ctx.fillRect(screenX - 10, screenY - 10, screenW + 20, screenH + 20);

  ctx.fillStyle = palette.bezelInner;
  ctx.fillRect(screenX - 4, screenY - 4, screenW + 8, screenH + 8);

  ctx.fillStyle = palette.glassBg;
  ctx.fillRect(screenX, screenY, screenW, screenH);

  ctx.restore();
}

/**
 * Renders the data-driven LCD readout panel (desktop side strip or portrait top strip),
 * optional mobile touch deck, pause button, and diegetic playfield overlay.
 */
export function renderLcdPanel(ctx, layout, panelSpec = {}, inputState = null, palette = LCD_PALETTE) {
  ctx.save();

  if (layout.isPortrait) {
    renderPortraitStrip(ctx, layout, panelSpec, palette);
    if (inputState) {
      drawMobileDeck(ctx, layout, panelSpec, inputState);
    }
  } else {
    renderDesktopSidePanel(ctx, layout, panelSpec, palette);
  }

  drawPauseButton(ctx, layout.pauseBtn, Boolean(panelSpec.isPaused), palette);

  if (panelSpec.overlay) {
    drawLcdOverlay(ctx, layout, panelSpec.overlay, palette);
  }

  ctx.restore();
}

function renderPortraitStrip(ctx, layout, spec, palette) {
  const { screenX, screenY, screenW, topBarH, pauseBtn } = layout;

  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(screenX, screenY + topBarH);
  ctx.lineTo(screenX + screenW, screenY + topBarH);
  ctx.stroke();

  const stats = spec.stats || [];
  const hudLeft = screenX + 8;
  const hudRight = pauseBtn.x - pauseBtn.r - 8;
  const hudW = Math.max(80, hudRight - hudLeft);
  const cols = Math.min(3, Math.max(1, stats.length));
  const colW = hudW / cols;

  ctx.font = 'bold 11px "Courier New", monospace';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.ink;

  for (let i = 0; i < cols; i++) {
    const st = stats[i];
    const x = hudLeft + i * colW;
    ctx.textAlign = i === 0 ? 'left' : i === cols - 1 ? 'right' : 'center';
    const tx = i === 0 ? x : i === cols - 1 ? x + colW : x + colW / 2;
    ctx.fillText(`${st.shortLabel || st.label} ${st.value}`, tx, screenY + 6);

    if (typeof st.bar === 'number') {
      const bw = Math.min(92, colW - 8);
      const bx = i === 0 ? x : i === cols - 1 ? x + colW - bw : x + (colW - bw) / 2;
      drawSegmentedBar(ctx, bx, screenY + 22, bw, 10, st.bar, st.segments || 8, palette);
    } else if (st.subtext) {
      ctx.fillText(String(st.subtext), tx, screenY + 22);
    }
  }
}

function renderDesktopSidePanel(ctx, layout, spec, palette) {
  const { fieldX, fieldW, screenY, screenH, sidePanelW } = layout;
  const px = fieldX + fieldW;

  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px + 1, screenY);
  ctx.lineTo(px + 1, screenY + screenH);
  ctx.stroke();

  const innerX = px + 12;
  const innerW = sidePanelW - 24;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  if (spec.title) {
    ctx.fillStyle = palette.ink;
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.fillText(spec.title, innerX, screenY + 14);
  }
  if (spec.version) {
    ctx.fillStyle = palette.inkMid;
    ctx.font = 'bold 10px "Courier New", monospace';
    ctx.fillText(`v${spec.version}`, innerX, screenY + 32);
  }

  let y = screenY + 58;
  for (const st of spec.stats || []) {
    ctx.fillStyle = palette.inkMid;
    ctx.font = 'bold 10px "Courier New", monospace';
    ctx.fillText(st.label, innerX, y);

    ctx.fillStyle = palette.ink;
    ctx.font = 'bold 18px "Courier New", monospace';
    ctx.fillText(String(st.value), innerX, y + 13);

    if (typeof st.bar === 'number') {
      drawSegmentedBar(ctx, innerX, y + 36, innerW, 10, st.bar, st.segments || 10, palette);
      y += 58;
    } else {
      y += 42;
    }
  }

  const keys = spec.keys || [];
  if (keys.length > 0) {
    const ky = screenY + screenH - (keys.length * 15 + 14);
    ctx.strokeStyle = palette.inkSoft;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(innerX, ky - 8);
    ctx.lineTo(innerX + innerW, ky - 8);
    ctx.stroke();

    ctx.fillStyle = palette.inkMid;
    ctx.font = 'bold 10px "Courier New", monospace';
    for (let i = 0; i < keys.length; i++) {
      ctx.fillText(keys[i], innerX, ky + i * 15);
    }
  }
}

function drawPauseButton(ctx, pb, isPaused, palette) {
  const { x, y, r } = pb;
  ctx.save();
  ctx.fillStyle = isPaused ? palette.ink : 'rgba(23, 32, 19, 0.12)';
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x - r + 0.5, y - r + 0.5, r * 2 - 1, r * 2 - 1);

  ctx.fillStyle = isPaused ? palette.glassBg : palette.ink;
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

function drawMobileDeck(ctx, layout, spec, inputState) {
  const { stickZone, buttons } = layout;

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

  const activeMap = inputState.activeButtons || {};
  const buttonStates = spec.buttonStates || {};

  for (const [id, b] of Object.entries(buttons)) {
    const state = buttonStates[id] || {};
    const active = Boolean(activeMap[id] || state.active);
    const disabled = Boolean(state.disabled);
    ctx.save();
    ctx.globalAlpha = disabled ? 0.5 : 1.0;

    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = active ? '#f5df88' : (b.fill || '#e0b83a');
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#181d15';
    ctx.stroke();

    ctx.fillStyle = b.text || '#181d15';
    ctx.font = `bold ${Math.max(11, Math.round(b.r * 0.42))}px "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.label || b.label, b.x, b.y);
    ctx.restore();
  }
}

export function drawLcdOverlay(ctx, layout, overlay, palette = LCD_PALETTE) {
  const { fieldX, fieldY, fieldW, fieldH } = layout;
  const lines = overlay.lines || [];
  const bh = Math.max(110, 82 + lines.length * 18);
  const bw = Math.min(fieldW - 24, 248);
  const cx = fieldX + fieldW / 2;
  const cy = fieldY + fieldH / 2;
  const bx = cx - bw / 2;
  const by = cy - bh / 2;

  ctx.save();
  ctx.fillStyle = 'rgba(158, 173, 134, 0.84)';
  ctx.fillRect(fieldX, fieldY, fieldW, fieldH);

  ctx.fillStyle = palette.glassBg;
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 3;
  ctx.strokeRect(bx, by, bw, bh);
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 4, by + 4, bw - 8, bh - 8);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.ink;
  ctx.font = 'bold 20px "Courier New", monospace';
  ctx.fillText(overlay.title || 'PAUSED', cx, by + 32);

  ctx.font = 'bold 12px "Courier New", monospace';
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], cx, by + 62 + i * 18);
  }

  if (overlay.prompt) {
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.fillText(overlay.prompt, cx, by + bh - 20);
  }
  ctx.restore();
}
