// TetriStriKe — Authentic Retro Tetris (Brick Game) Discrete LCD Renderer with 残影

import {
  GRID_W,
  GRID_H,
  anchorGridPos,
  buildLocalMap,
  entityTouchesConstructionZone,
  isDirectionBlockedByAdjacent,
} from '../sim/grid.js';

// Authentic passive-matrix handheld LCD refresh rate (~14 Hz)
export const LCD_REFRESH_HZ = 14;
export const LCD_REFRESH_INTERVAL = 1 / LCD_REFRESH_HZ;

// Classic Brick Game / Game Boy DMG-01 LCD palette
export const LCD_PALETTE = {
  shellBg: '#272b24',
  bezelOuter: '#42483c',
  bezelInner: '#181d15',
  glassBg: '#9ead86',
  glassBgDark: '#92a27a',
  glassShadow: 'rgba(20, 29, 16, 0.16)',
  ink: '#172013',
  inkMid: '#2d3b26',
  inkSoft: 'rgba(23, 32, 19, 0.42)',
  offMatrix: 'rgba(23, 32, 19, 0.095)',
  ghostInk: 'rgba(23, 32, 19, 0.30)',
};

/**
 * Draws a single classic Brick Game double-framed LCD brick segment:
 * crisp outer 1px-2px square border, clear LCD glass gap, and solid inner core.
 */
export function drawLcdBrickSegment(ctx, x, y, cellSize, color, style = 'solid', hpRatio = 1) {
  const pad = Math.max(1, Math.floor(cellSize * 0.08));
  const size = cellSize - pad * 2;
  const px = x + pad;
  const py = y + pad;
  const border = Math.max(1, Math.floor(size * 0.13));

  ctx.fillStyle = color;
  // Outer square frame (4 edges so gap stays true LCD glass)
  ctx.fillRect(px, py, size, border);
  ctx.fillRect(px, py + size - border, size, border);
  ctx.fillRect(px, py, border, size);
  ctx.fillRect(px + size - border, py, border, size);

  const gap = Math.max(1, Math.floor(size * 0.11));
  const innerInset = border + gap;
  const innerMax = Math.max(2, size - innerInset * 2);

  if (style === 'off') {
    // Classic unlit Brick Game matrix ghost segment
    ctx.fillRect(px + innerInset, py + innerInset, innerMax, innerMax);
    return;
  }

  if (style === 'hollow') {
    // Enemy armor motif: inner hollow frame so enemies read distinctly from solid player bricks
    const b2 = Math.max(1, Math.floor(innerMax * 0.3));
    ctx.fillRect(px + innerInset, py + innerInset, innerMax, b2);
    ctx.fillRect(px + innerInset, py + innerInset + innerMax - b2, innerMax, b2);
    ctx.fillRect(px + innerInset, py + innerInset, b2, innerMax);
    ctx.fillRect(px + innerInset + innerMax - b2, py + innerInset, b2, innerMax);
    return;
  }

  // Solid inner core scaled subtly by HP fullness
  const ratio = Math.max(0.35, Math.min(1, hpRatio));
  const coreSize = Math.max(2, Math.round(innerMax * ratio));
  const coreOff = Math.floor((innerMax - coreSize) / 2);
  ctx.fillRect(px + innerInset + coreOff, py + innerInset + coreOff, coreSize, coreSize);
}

export class LcdRenderer {
  constructor() {
    this.bgCache = null;
    this.cachedCell = 0;

    // LCD refresh clock & discrete latched framebuffer + 残影 (ghost persistence) grid
    this.lcdAcc = LCD_REFRESH_INTERVAL;
    this.lastWorldTime = -1;
    this.ghostGrid = new Array(GRID_W * GRID_H).fill(null);
    this.latched = null;
  }

  ensureBgCache(cellSize) {
    if (this.bgCache && this.cachedCell === cellSize) return;
    this.cachedCell = cellSize;
    const c = document.createElement('canvas');
    c.width = GRID_W * cellSize;
    c.height = GRID_H * cellSize;
    const g = c.getContext('2d');

    // Classic sage-olive reflective LCD glass with gentle top-to-bottom tint
    const grad = g.createLinearGradient(0, 0, c.width, c.height);
    grad.addColorStop(0, '#a3b38b');
    grad.addColorStop(1, '#93a37b');
    g.fillStyle = grad;
    g.fillRect(0, 0, c.width, c.height);

    // Every cell shows the faint unlit Brick Game LCD brick segment
    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        drawLcdBrickSegment(
          g,
          x * cellSize,
          y * cellSize,
          cellSize,
          LCD_PALETTE.offMatrix,
          'off'
        );
      }
    }

    // Subtle recessed top/left bezel shadow cast onto the LCD glass
    g.fillStyle = LCD_PALETTE.glassShadow;
    g.fillRect(0, 0, c.width, 4);
    g.fillRect(0, 0, 4, c.height);

    this.bgCache = c;
  }

  /**
   * Captures a strictly integer-snapped snapshot of the world at LCD_REFRESH_HZ
   * and updates the passive-matrix 残影 (ghost persistence) buffer.
   */
  latchLcdFrame(world) {
    // 1. Decay existing LCD 残影 cells
    for (let i = 0; i < this.ghostGrid.length; i++) {
      const g = this.ghostGrid[i];
      if (!g) continue;
      g.alpha *= 0.56;
      if (g.alpha < 0.08) this.ghostGrid[i] = null;
    }

    const stampGhost = (gx, gy, kind) => {
      if (gx < 0 || gx >= GRID_W || gy < 0 || gy >= GRID_H) return;
      this.ghostGrid[gy * GRID_W + gx] = { kind, alpha: 1.0 };
    };

    const snapshotEntity = (entity, alpha = 1) => {
      const { gx, gy } = anchorGridPos(entity);
      const tiles = [];
      for (const t of entity.tiles) {
        const wx = gx + t.dx;
        const wy = gy + t.dy;
        stampGhost(wx, wy, 'tile');
        tiles.push({
          dx: t.dx,
          dy: t.dy,
          wx,
          wy,
          hp: t.hp,
          maxHp: t.maxHp,
          isCore: t.isCore,
          hitFlash: t.hitFlash,
          shooter: t.shooter ? { angle: t.shooter.angle } : null,
        });
      }
      return { kind: entity.kind, gx, gy, alpha, tiles };
    };

    const wrecks = [];
    for (const w of world.wrecks) {
      const blinkOff = w.decay < 2.2 && Math.floor(world.time * 10) % 2 === 0;
      if (!blinkOff) wrecks.push(snapshotEntity(w, 0.72));
    }

    const enemies = world.enemies.map((e) => snapshotEntity(e, 1.0));
    const player = snapshotEntity(world.player, 1.0);

    // Bullets snapped strictly to integer LCD cells (gx, gy)
    const bullets = [];
    for (const b of world.bullets) {
      const gx = Number.isInteger(b.gx) ? b.gx : Math.floor(b.x);
      const gy = Number.isInteger(b.gy) ? b.gy : Math.floor(b.y);
      if (gx >= 0 && gx < GRID_W && gy >= 0 && gy < GRID_H) {
        stampGhost(gx, gy, 'bullet');
        bullets.push({ gx, gy, ownerKind: b.ownerKind, angle: b.angle });
      }
    }

    const explosions = world.explosions.map((ex) => ({
      gx: Math.floor(ex.x),
      gy: Math.floor(ex.y),
      radius: ex.radius,
      t: 1 - ex.life / ex.maxLife,
    }));

    const floatingTexts = world.floatingTexts.map((ft) => ({
      gx: Math.floor(ft.x),
      gy: Math.floor(ft.y),
      text: ft.text,
      alpha: Math.max(0, Math.min(1, ft.life / ft.maxLife)),
    }));

    // Collect magnetized tractor-beam links for enemies/wrecks being pulled into the Core
    const magnetLinks = [];
    for (const e of world.enemies) {
      if (!e.immune && entityTouchesConstructionZone(world.player, e)) {
        const { gx, gy } = anchorGridPos(e);
        magnetLinks.push({ gx, gy });
      }
    }
    for (const w of world.wrecks) {
      if (!w.immune && entityTouchesConstructionZone(world.player, w)) {
        const { gx, gy } = anchorGridPos(w);
        magnetLinks.push({ gx, gy });
      }
    }

    const { gx: pgx, gy: pgy } = anchorGridPos(world.player);
    this.latched = {
      time: world.time,
      rotatePulse: world.rotatePulse,
      shake: world.shake,
      zone: { gx: pgx, gy: pgy, r: world.player.constructRadius },
      player,
      enemies,
      wrecks,
      bullets,
      explosions,
      floatingTexts,
      magnetLinks,
    };
  }

  renderPlayfield(ctx, world, layout, frameDt = 1 / 60) {
    if (world.time < this.lastWorldTime) {
      this.ghostGrid.fill(null);
      this.latched = null;
      this.lcdAcc = LCD_REFRESH_INTERVAL;
    }
    this.lastWorldTime = world.time;

    if (!this.latched) {
      this.latchLcdFrame(world);
      this.lcdAcc = 0;
    } else if (world.status === 'playing') {
      this.lcdAcc += Math.min(frameDt, 0.1);
      if (this.lcdAcc >= LCD_REFRESH_INTERVAL) {
        this.lcdAcc %= LCD_REFRESH_INTERVAL;
        this.latchLcdFrame(world);
      }
    }

    const snap = this.latched;
    const { fieldX, fieldY, cellSize } = layout;
    const fieldW = GRID_W * cellSize;
    const fieldH = GRID_H * cellSize;
    this.ensureBgCache(cellSize);

    ctx.save();
    // Quantized integer-pixel LCD shake
    const shakeMag = snap.shake * cellSize * 0.35;
    const sx = shakeMag > 0.4 ? Math.round(Math.sin(snap.time * 95) * shakeMag) : 0;
    const sy = shakeMag > 0.4 ? Math.round(Math.cos(snap.time * 110) * shakeMag) : 0;
    ctx.translate(fieldX + sx, fieldY + sy);

    // Clip to playfield
    ctx.beginPath();
    ctx.rect(0, 0, fieldW, fieldH);
    ctx.clip();

    // 0. Classic sage-olive LCD glass + unlit Brick Game cell matrix
    ctx.drawImage(this.bgCache, 0, 0);

    // 1. Passive-matrix LCD 残影 (dark ink ghosting on vacated integer cells)
    this.drawGhostGrid(ctx, cellSize);

    // 2. Construction Zone perimeter (always active — touch to weld!)
    this.drawConstructionZone(ctx, snap, cellSize);

    // 3. Wrecks
    for (const w of snap.wrecks) this.drawEntity(ctx, w, cellSize, snap.time);

    // 4. Enemies
    for (const e of snap.enemies) this.drawEntity(ctx, e, cellSize, snap.time);

    // 5. Player Ship
    this.drawEntity(ctx, snap.player, cellSize, snap.time);

    // 6. Magnetic tractor-beam dotted lines from Core to magnetized pieces
    this.drawMagnetLinks(ctx, snap, cellSize);

    // 7. Discrete LCD Bullets
    for (const b of snap.bullets) {
      this.drawLcdBullet(ctx, b, cellSize);
    }

    // 8. Discrete LCD Explosions (pixel square rings)
    for (const ex of snap.explosions) {
      const rCells = Math.max(1, Math.round(ex.t * ex.radius * 2));
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - ex.t) * 0.85;
      ctx.strokeStyle = LCD_PALETTE.ink;
      ctx.lineWidth = Math.max(2, Math.floor(cellSize * 0.16));
      const x0 = (ex.gx - rCells) * cellSize + 1;
      const y0 = (ex.gy - rCells) * cellSize + 1;
      const span = (rCells * 2 + 1) * cellSize - 2;
      ctx.strokeRect(x0, y0, span, span);
      ctx.restore();
    }

    // 9. Floating LCD numbers
    this.drawFloatingTexts(ctx, snap.floatingTexts, cellSize);

    ctx.restore();
  }

  drawGhostGrid(ctx, cellSize) {
    const bulletPad = Math.max(2, Math.floor(cellSize * 0.28));
    const bulletSize = Math.max(2, cellSize - bulletPad * 2);

    ctx.save();
    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        const g = this.ghostGrid[y * GRID_W + x];
        if (!g || g.alpha >= 0.99) continue;
        ctx.globalAlpha = g.alpha * 0.30;
        if (g.kind === 'bullet') {
          ctx.fillStyle = LCD_PALETTE.ink;
          ctx.fillRect(x * cellSize + bulletPad, y * cellSize + bulletPad, bulletSize, bulletSize);
        } else {
          drawLcdBrickSegment(ctx, x * cellSize, y * cellSize, cellSize, LCD_PALETTE.ink, 'solid', 1);
        }
      }
    }
    ctx.restore();
  }

  drawConstructionZone(ctx, snap, cellSize) {
    const { gx, gy, r } = snap.zone;
    const x0 = (gx - r) * cellSize;
    const y0 = (gy - r) * cellSize;
    const size = (r * 2 + 1) * cellSize;
    const pulsing = snap.rotatePulse > 0;

    ctx.save();
    if (pulsing) {
      ctx.fillStyle = 'rgba(23, 32, 19, 0.10)';
      ctx.fillRect(x0, y0, size, size);
    }

    ctx.strokeStyle = pulsing ? LCD_PALETTE.ink : 'rgba(23, 32, 19, 0.40)';
    ctx.lineWidth = pulsing ? 2 : 1.25;
    ctx.setLineDash([Math.max(3, cellSize * 0.28), Math.max(3, cellSize * 0.24)]);
    ctx.strokeRect(x0 + 1, y0 + 1, size - 2, size - 2);
    ctx.setLineDash([]);

    // Crisp LCD corner brackets
    const bLen = Math.max(5, Math.floor(cellSize * 0.55));
    ctx.strokeStyle = LCD_PALETTE.ink;
    ctx.lineWidth = 2;
    const corners = [
      [x0, y0, 1, 1],
      [x0 + size, y0, -1, 1],
      [x0, y0 + size, 1, -1],
      [x0 + size, y0 + size, -1, -1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + sy * bLen);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + sx * bLen, cy);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawEntity(ctx, entity, cellSize, time) {
    const isPlayer = entity.kind === 'player';
    ctx.save();
    ctx.globalAlpha = entity.alpha;

    for (const tile of entity.tiles) {
      const px = tile.wx * cellSize;
      const py = tile.wy * cellSize;
      const hpRatio = tile.hp / Math.max(1, tile.maxHp);

      if (tile.hitFlash > 0) {
        // Brief LCD inversion flash on hit
        drawLcdBrickSegment(ctx, px, py, cellSize, LCD_PALETTE.inkSoft, 'hollow', 1);
        continue;
      }

      if (tile.isCore) {
        // Player Core: bold solid LCD brick with pulsing hollow center cross
        drawLcdBrickSegment(ctx, px, py, cellSize, LCD_PALETTE.ink, 'solid', 1);
        const blink = Math.floor(time * 5) % 2 === 0;
        const bar = Math.max(2, Math.floor(cellSize * 0.18));
        const margin = Math.max(3, Math.floor(cellSize * 0.24));
        ctx.fillStyle = blink ? LCD_PALETTE.glassBg : LCD_PALETTE.inkMid;
        ctx.fillRect(px + Math.floor((cellSize - bar) / 2), py + margin, bar, cellSize - margin * 2);
        ctx.fillRect(px + margin, py + Math.floor((cellSize - bar) / 2), cellSize - margin * 2, bar);
      } else {
        // Player bricks = solid dark inner square; Enemy/Wreck bricks = hollow double-frame so sides are unmistakable
        const style = isPlayer ? 'solid' : 'hollow';
        drawLcdBrickSegment(ctx, px, py, cellSize, LCD_PALETTE.ink, style, hpRatio);
      }

      // Shooter turret indicator: crisp dark LCD barrel notch pointing along firing angle
      if (tile.shooter) {
        const cx = px + cellSize / 2;
        const cy = py + cellSize / 2;
        const bx = cx + Math.cos(tile.shooter.angle) * (cellSize * 0.48);
        const by = cy + Math.sin(tile.shooter.angle) * (cellSize * 0.48);

        ctx.strokeStyle = LCD_PALETTE.ink;
        ctx.lineWidth = Math.max(2, Math.floor(cellSize * 0.18));
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(bx, by);
        ctx.stroke();

        // Tiny bright center pivot dot so shooter tiles read immediately as turrets
        const dot = Math.max(2, Math.floor(cellSize * 0.16));
        ctx.fillStyle = LCD_PALETTE.glassBg;
        ctx.fillRect(Math.round(cx - dot / 2), Math.round(cy - dot / 2), dot, dot);
      }
    }

    ctx.restore();
  }

  drawMagnetLinks(ctx, snap, cellSize) {
    if (!snap.magnetLinks || snap.magnetLinks.length === 0) return;
    const cx = (snap.zone.gx + 0.5) * cellSize;
    const cy = (snap.zone.gy + 0.5) * cellSize;

    ctx.save();
    ctx.strokeStyle = 'rgba(23, 32, 19, 0.52)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([2, 3]);
    for (const link of snap.magnetLinks) {
      const tx = (link.gx + 0.5) * cellSize;
      const ty = (link.gy + 0.5) * cellSize;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawLcdBullet(ctx, b, cellSize) {
    const pad = Math.max(2, Math.floor(cellSize * 0.25));
    const size = Math.max(3, cellSize - pad * 2);
    const px = b.gx * cellSize + pad;
    const py = b.gy * cellSize + pad;

    if (b.ownerKind === 'player') {
      // Solid dark LCD pixel pellet
      ctx.fillStyle = LCD_PALETTE.ink;
      ctx.fillRect(px, py, size, size);
    } else {
      // Hollow dark LCD square (instantly readable vs solid player pellets)
      ctx.strokeStyle = LCD_PALETTE.ink;
      ctx.lineWidth = Math.max(1.5, Math.floor(cellSize * 0.12));
      ctx.strokeRect(px + 0.5, py + 0.5, size - 1, size - 1);
    }
  }

  drawFloatingTexts(ctx, floatingTexts, cellSize) {
    const fontSize = Math.max(10, Math.round(cellSize * 0.64));
    ctx.save();
    ctx.font = `bold ${fontSize}px "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ft of floatingTexts) {
      ctx.globalAlpha = ft.alpha;
      const x = (ft.gx + 0.5) * cellSize;
      const y = (ft.gy + 0.5) * cellSize;
      ctx.fillStyle = LCD_PALETTE.glassBg;
      ctx.fillText(ft.text, x + 1, y + 1);
      ctx.fillStyle = LCD_PALETTE.ink;
      ctx.fillText(ft.text, x, y);
    }
    ctx.restore();
  }
}
