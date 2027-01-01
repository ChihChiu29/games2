// Brick-Game LCD Presentation Library — Core Discrete Matrix Display with 残影

export const DEFAULT_LCD_REFRESH_HZ = 14;

// Classic Brick Game / Game Boy DMG-01 reflective LCD palette
export const LCD_PALETTE = Object.freeze({
  shellBg: '#272b24',
  bezelOuter: '#42483c',
  bezelInner: '#181d15',
  glassTop: '#a3b38b',
  glassBottom: '#93a37b',
  glassBg: '#9ead86',
  glassBgDark: '#92a27a',
  glassShadow: 'rgba(20, 29, 16, 0.16)',
  ink: '#172013',
  inkMid: '#2d3b26',
  inkSoft: 'rgba(23, 32, 19, 0.42)',
  offMatrix: 'rgba(23, 32, 19, 0.095)',
  ghostAlpha: 0.30,
});

/**
 * Draws a single classic Brick-Game LCD cell segment:
 * - 'off': unlit ghost matrix segment
 * - 'solid': double-framed brick with solid inner core (scaled by fillRatio)
 * - 'hollow': double-framed brick with hollow inner square
 * - 'cross': solid brick with contrasting center cross (great for cores/cursors)
 * - 'dot': solid center pellet (bullets, food, particles)
 * - 'ring': hollow center pellet (enemy bullets, markers)
 * - 'flash': soft inverted hit-flash brick
 */
export function drawBrickCell(ctx, x, y, cellSize, color, style = 'solid', opts = {}) {
  const { fillRatio = 1, glassColor = LCD_PALETTE.glassBg, blink = false, barrelAngle = null } = opts;

  if (style === 'dot' || style === 'ring') {
    const pad = Math.max(2, Math.floor(cellSize * 0.25));
    const size = Math.max(3, cellSize - pad * 2);
    const px = x + pad;
    const py = y + pad;
    if (style === 'dot') {
      ctx.fillStyle = color;
      ctx.fillRect(px, py, size, size);
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.5, Math.floor(cellSize * 0.12));
      ctx.strokeRect(px + 0.5, py + 0.5, size - 1, size - 1);
    }
    return;
  }

  const pad = Math.max(1, Math.floor(cellSize * 0.08));
  const size = cellSize - pad * 2;
  const px = x + pad;
  const py = y + pad;
  const border = Math.max(1, Math.floor(size * 0.13));

  ctx.fillStyle = style === 'flash' ? LCD_PALETTE.inkSoft : color;
  // Outer square frame (4 edges so gap remains true LCD glass)
  ctx.fillRect(px, py, size, border);
  ctx.fillRect(px, py + size - border, size, border);
  ctx.fillRect(px, py, border, size);
  ctx.fillRect(px + size - border, py, border, size);

  const gap = Math.max(1, Math.floor(size * 0.11));
  const innerInset = border + gap;
  const innerMax = Math.max(2, size - innerInset * 2);

  if (style === 'off') {
    ctx.fillRect(px + innerInset, py + innerInset, innerMax, innerMax);
    return;
  }

  if (style === 'hollow' || style === 'flash') {
    const b2 = Math.max(1, Math.floor(innerMax * 0.3));
    ctx.fillRect(px + innerInset, py + innerInset, innerMax, b2);
    ctx.fillRect(px + innerInset, py + innerInset + innerMax - b2, innerMax, b2);
    ctx.fillRect(px + innerInset, py + innerInset, b2, innerMax);
    ctx.fillRect(px + innerInset + innerMax - b2, py + innerInset, b2, innerMax);
  } else {
    const ratio = Math.max(0.35, Math.min(1, fillRatio));
    const coreSize = Math.max(2, Math.round(innerMax * ratio));
    const coreOff = Math.floor((innerMax - coreSize) / 2);
    ctx.fillRect(px + innerInset + coreOff, py + innerInset + coreOff, coreSize, coreSize);

    if (style === 'cross') {
      const bar = Math.max(2, Math.floor(cellSize * 0.18));
      const margin = Math.max(3, Math.floor(cellSize * 0.24));
      ctx.fillStyle = blink ? glassColor : LCD_PALETTE.inkMid;
      ctx.fillRect(x + Math.floor((cellSize - bar) / 2), y + margin, bar, cellSize - margin * 2);
      ctx.fillRect(x + margin, y + Math.floor((cellSize - bar) / 2), cellSize - margin * 2, bar);
    }
  }

  if (barrelAngle !== null && barrelAngle !== undefined) {
    const cx = x + cellSize / 2;
    const cy = y + cellSize / 2;
    const bx = cx + Math.cos(barrelAngle) * (cellSize * 0.48);
    const by = cy + Math.sin(barrelAngle) * (cellSize * 0.48);

    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, Math.floor(cellSize * 0.18));
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(bx, by);
    ctx.stroke();

    const dot = Math.max(2, Math.floor(cellSize * 0.16));
    ctx.fillStyle = glassColor;
    ctx.fillRect(Math.round(cx - dot / 2), Math.round(cy - dot / 2), dot, dot);
  }
}

/**
 * Draws crisp LCD monospace text anchored at integer grid cell (gx, gy).
 */
export function drawLcdText(ctx, gx, gy, text, cellSize, opts = {}) {
  const { alpha = 1, palette = LCD_PALETTE, scale = 0.64 } = opts;
  const fontSize = Math.max(10, Math.round(cellSize * scale));
  const x = (gx + 0.5) * cellSize;
  const y = (gy + 0.5) * cellSize;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.font = `bold ${fontSize}px "Courier New", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.glassBg;
  ctx.fillText(text, x + 1, y + 1);
  ctx.fillStyle = palette.ink;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/**
 * Discrete-refresh Brick-Game LCD playfield display with built-in passive-matrix 残影.
 */
export class BrickLcdDisplay {
  constructor(options = {}) {
    this.gridW = options.gridW ?? 16;
    this.gridH = options.gridH ?? 24;
    this.refreshHz = options.refreshHz ?? DEFAULT_LCD_REFRESH_HZ;
    this.refreshInterval = 1 / this.refreshHz;
    this.ghostDecay = options.ghostDecay ?? 0.56;
    this.palette = { ...LCD_PALETTE, ...(options.palette || {}) };

    this.bgCache = null;
    this.cachedCell = 0;

    this.lcdAcc = this.refreshInterval;
    this.clock = 0;
    this.shake = 0;
    this.ghostGrid = new Array(this.gridW * this.gridH).fill(null);
    this.cells = new Array(this.gridW * this.gridH).fill(null);
    this.overlays = [];
    this.hasLatched = false;
  }

  reset() {
    this.ghostGrid.fill(null);
    this.cells.fill(null);
    this.overlays.length = 0;
    this.lcdAcc = this.refreshInterval;
    this.hasLatched = false;
    this.shake = 0;
  }

  clear() {
    this.cells.fill(null);
    this.overlays.length = 0;
  }

  setShake(amount) {
    this.shake = Math.max(0, amount);
  }

  /**
   * Lights a discrete integer LCD cell for the current latched frame and stamps 残影.
   */
  setCell(gx, gy, style = 'solid', opts = {}) {
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    if (ix < 0 || ix >= this.gridW || iy < 0 || iy >= this.gridH) return;
    const idx = iy * this.gridW + ix;
    this.cells[idx] = { style, opts };
    if (opts.ghost !== false) {
      const ghostKind = style === 'dot' || style === 'ring' ? 'dot' : 'brick';
      this.ghostGrid[idx] = { kind: ghostKind, alpha: 1.0 };
    }
  }

  /**
   * Registers a custom drawing callback invoked inside the clipped playfield
   * (with local coordinates 0..gridW*cellSize, 0..gridH*cellSize).
   */
  addOverlay(drawFn) {
    if (typeof drawFn === 'function') {
      this.overlays.push(drawFn);
    }
  }

  decayGhosts() {
    for (let i = 0; i < this.ghostGrid.length; i++) {
      const g = this.ghostGrid[i];
      if (!g) continue;
      g.alpha *= this.ghostDecay;
      if (g.alpha < 0.08) this.ghostGrid[i] = null;
    }
  }

  ensureBgCache(cellSize) {
    if (this.bgCache && this.cachedCell === cellSize) return;
    this.cachedCell = cellSize;
    const c = document.createElement('canvas');
    c.width = this.gridW * cellSize;
    c.height = this.gridH * cellSize;
    const g = c.getContext('2d');

    const grad = g.createLinearGradient(0, 0, c.width, c.height);
    grad.addColorStop(0, this.palette.glassTop);
    grad.addColorStop(1, this.palette.glassBottom);
    g.fillStyle = grad;
    g.fillRect(0, 0, c.width, c.height);

    for (let y = 0; y < this.gridH; y++) {
      for (let x = 0; x < this.gridW; x++) {
        drawBrickCell(g, x * cellSize, y * cellSize, cellSize, this.palette.offMatrix, 'off');
      }
    }

    g.fillStyle = this.palette.glassShadow;
    g.fillRect(0, 0, c.width, 4);
    g.fillRect(0, 0, 4, c.height);

    this.bgCache = c;
  }

  /**
   * Latches a new discrete LCD frame by decaying 残影, clearing cells, and invoking onLatch(this).
   */
  latch(onLatch) {
    this.decayGhosts();
    this.clear();
    if (typeof onLatch === 'function') {
      onLatch(this);
    }
    this.hasLatched = true;
  }

  /**
   * Steps the discrete refresh clock and renders the LCD playfield onto ctx.
   */
  render(ctx, layout, frameDt = 1 / 60, { isPlaying = true, onLatch = null } = {}) {
    this.clock += Math.min(frameDt, 0.1);

    if (!this.hasLatched) {
      this.latch(onLatch);
      this.lcdAcc = 0;
    } else if (isPlaying) {
      this.lcdAcc += Math.min(frameDt, 0.1);
      if (this.lcdAcc >= this.refreshInterval) {
        this.lcdAcc %= this.refreshInterval;
        this.latch(onLatch);
      }
    }

    const { fieldX, fieldY, cellSize } = layout;
    const fieldW = this.gridW * cellSize;
    const fieldH = this.gridH * cellSize;
    this.ensureBgCache(cellSize);

    ctx.save();
    const shakeMag = this.shake * cellSize * 0.35;
    const sx = shakeMag > 0.4 ? Math.round(Math.sin(this.clock * 95) * shakeMag) : 0;
    const sy = shakeMag > 0.4 ? Math.round(Math.cos(this.clock * 110) * shakeMag) : 0;
    ctx.translate(fieldX + sx, fieldY + sy);

    ctx.beginPath();
    ctx.rect(0, 0, fieldW, fieldH);
    ctx.clip();

    // 0. Reflective sage-olive LCD glass + unlit Brick-Game matrix
    ctx.drawImage(this.bgCache, 0, 0);

    // 1. Passive-matrix LCD 残影 (dark ink ghost trails on vacated cells)
    this.drawGhosts(ctx, cellSize);

    // 2. Active lit cells
    for (let y = 0; y < this.gridH; y++) {
      for (let x = 0; x < this.gridW; x++) {
        const cell = this.cells[y * this.gridW + x];
        if (!cell) continue;
        const alpha = cell.opts.alpha ?? 1;
        if (alpha < 1) {
          ctx.save();
          ctx.globalAlpha = alpha;
          drawBrickCell(ctx, x * cellSize, y * cellSize, cellSize, this.palette.ink, cell.style, {
            glassColor: this.palette.glassBg,
            ...cell.opts,
          });
          ctx.restore();
        } else {
          drawBrickCell(ctx, x * cellSize, y * cellSize, cellSize, this.palette.ink, cell.style, {
            glassColor: this.palette.glassBg,
            ...cell.opts,
          });
        }
      }
    }

    // 3. Game-specific LCD overlays (zones, rings, floating numbers)
    for (const drawFn of this.overlays) {
      drawFn(ctx, cellSize, this.palette);
    }

    ctx.restore();
  }

  drawGhosts(ctx, cellSize) {
    const dotPad = Math.max(2, Math.floor(cellSize * 0.28));
    const dotSize = Math.max(2, cellSize - dotPad * 2);

    ctx.save();
    for (let y = 0; y < this.gridH; y++) {
      for (let x = 0; x < this.gridW; x++) {
        const g = this.ghostGrid[y * this.gridW + x];
        if (!g || g.alpha >= 0.99) continue;
        ctx.globalAlpha = g.alpha * this.palette.ghostAlpha;
        if (g.kind === 'dot') {
          ctx.fillStyle = this.palette.ink;
          ctx.fillRect(x * cellSize + dotPad, y * cellSize + dotPad, dotSize, dotSize);
        } else {
          drawBrickCell(ctx, x * cellSize, y * cellSize, cellSize, this.palette.ink, 'solid');
        }
      }
    }
    ctx.restore();
  }
}
