// TetriStriKe — Retro-Modern LCD Battlefield Renderer (read-only over world state)

import {
  GRID_W,
  GRID_H,
  anchorGridPos,
  buildLocalMap,
  entityTouchesConstructionZone,
  isDirectionBlockedByAdjacent,
} from '../sim/grid.js';

// HP color ramp: Green (low) -> Teal -> Blue -> Indigo -> Purple (very high)
export function hpToLcdColor(hp) {
  if (hp <= 25) return '#52d681';
  if (hp <= 55) return '#2ec4b6';
  if (hp <= 95) return '#4ea8de';
  if (hp <= 150) return '#7b61ff';
  return '#c77dff';
}

export class LcdRenderer {
  constructor() {
    this.bgCache = null;
    this.cachedCell = 0;
  }

  ensureBgCache(cellSize) {
    if (this.bgCache && this.cachedCell === cellSize) return;
    this.cachedCell = cellSize;
    const c = document.createElement('canvas');
    c.width = GRID_W * cellSize;
    c.height = GRID_H * cellSize;
    const g = c.getContext('2d');

    // Deep backlit LCD substrate
    g.fillStyle = '#0d171a';
    g.fillRect(0, 0, c.width, c.height);

    // Subtle unlit LCD cell matrix (authentic Brick Game / Pocket LCD grid)
    const pad = Math.max(1, Math.floor(cellSize * 0.1));
    const inner = Math.max(1, cellSize - pad * 2);
    g.strokeStyle = '#152429';
    g.lineWidth = 1;
    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        g.strokeRect(x * cellSize + pad + 0.5, y * cellSize + pad + 0.5, inner - 1, inner - 1);
      }
    }
    this.bgCache = c;
  }

  renderPlayfield(ctx, world, layout) {
    const { fieldX, fieldY, cellSize } = layout;
    const fieldW = GRID_W * cellSize;
    const fieldH = GRID_H * cellSize;
    this.ensureBgCache(cellSize);

    ctx.save();
    // Subtle screen shake
    const shakeMag = world.shake * cellSize * 0.45;
    const sx = shakeMag > 0.2 ? (Math.sin(world.time * 95) * shakeMag) : 0;
    const sy = shakeMag > 0.2 ? (Math.cos(world.time * 110) * shakeMag) : 0;
    ctx.translate(fieldX + sx, fieldY + sy);

    // Recessed LCD screen frame
    ctx.fillStyle = '#070e10';
    ctx.fillRect(-4, -4, fieldW + 8, fieldH + 8);
    ctx.strokeStyle = '#29434c';
    ctx.lineWidth = 2;
    ctx.strokeRect(-4, -4, fieldW + 8, fieldH + 8);

    // Clip to playfield
    ctx.beginPath();
    ctx.rect(0, 0, fieldW, fieldH);
    ctx.clip();

    // Draw cached unlit LCD matrix
    ctx.drawImage(this.bgCache, 0, 0);

    // 1. Construction Zone perimeter (driven by exact player.constructRadius)
    this.drawConstructionZone(ctx, world, cellSize);

    // 2. Wrecks
    for (const w of world.wrecks) {
      const blinkOff = w.decay < 2.2 && Math.floor(world.time * 14) % 2 === 0;
      if (!blinkOff) this.drawEntity(ctx, w, cellSize, world, 0.78);
    }

    // 3. Enemies
    for (const e of world.enemies) {
      this.drawEntity(ctx, e, cellSize, world, 1.0);
    }

    // 4. Player Ship
    this.drawEntity(ctx, world.player, cellSize, world, 1.0);

    // 5. Aim-vector telegraphs for shooter tiles inside Construction Zone
    this.drawAimPreviews(ctx, world, cellSize);

    // 6. Bullets
    for (const b of world.bullets) {
      this.drawBullet(ctx, b, cellSize);
    }

    // 7. Explosions
    for (const ex of world.explosions) {
      const t = 1 - ex.life / ex.maxLife;
      const r = (0.4 + t * ex.radius * 1.4) * cellSize;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.strokeStyle = ex.color;
      ctx.lineWidth = Math.max(2, cellSize * 0.14);
      ctx.strokeRect(ex.x * cellSize - r * 0.7, ex.y * cellSize - r * 0.7, r * 1.4, r * 1.4);
      ctx.restore();
    }

    // 8. Floating damage numbers
    this.drawFloatingTexts(ctx, world, cellSize);

    ctx.restore();
  }

  drawConstructionZone(ctx, world, cellSize) {
    const p = world.player;
    const { gx, gy } = anchorGridPos(p);
    const r = p.constructRadius;
    const x0 = (gx - r) * cellSize;
    const y0 = (gy - r) * cellSize;
    const size = (r * 2 + 1) * cellSize;

    const active = world.captureActive;
    const pulsing = world.rotatePulse > 0;

    ctx.save();
    if (active) {
      ctx.fillStyle = 'rgba(100, 223, 223, 0.09)';
      ctx.fillRect(x0, y0, size, size);
    } else if (pulsing) {
      ctx.fillStyle = 'rgba(255, 224, 102, 0.11)';
      ctx.fillRect(x0, y0, size, size);
    }

    ctx.strokeStyle = active
      ? '#64dfdf'
      : pulsing
        ? '#ffe066'
        : 'rgba(100, 223, 223, 0.28)';
    ctx.lineWidth = active || pulsing ? 2 : 1.25;
    ctx.setLineDash([Math.max(4, cellSize * 0.35), Math.max(3, cellSize * 0.25)]);
    ctx.strokeRect(x0 + 1, y0 + 1, size - 2, size - 2);
    ctx.setLineDash([]);

    // LCD corner brackets
    const bLen = Math.max(6, cellSize * 0.65);
    ctx.strokeStyle = active ? '#80ffdb' : 'rgba(100, 223, 223, 0.55)';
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

  drawEntity(ctx, entity, cellSize, world, alpha = 1) {
    // Use smooth visual offset while keeping grid-accurate alignment
    const ox = entity.kind === 'wreck'
      ? entity.gx
      : entity.gx + (entity.moveAccX || 0);
    const oy = entity.kind === 'wreck'
      ? entity.gy
      : entity.gy + (entity.moveAccY || 0);

    const pad = Math.max(1, Math.floor(cellSize * 0.08));
    const size = cellSize - pad * 2;

    ctx.save();
    ctx.globalAlpha = alpha;

    for (const tile of entity.tiles) {
      const px = (ox + tile.dx) * cellSize + pad;
      const py = (oy + tile.dy) * cellSize + pad;

      const baseColor = tile.isCore ? '#ffe066' : hpToLcdColor(tile.hp);
      const fill = tile.hitFlash > 0 ? '#ffffff' : baseColor;

      // Outer tile block
      ctx.fillStyle = fill;
      ctx.fillRect(px, py, size, size);

      // Inner LCD recess (shows HP fullness diegetically!)
      const hpRatio = Math.max(0.15, Math.min(1, tile.hp / Math.max(1, tile.maxHp)));
      const inset = Math.max(2, Math.floor(size * 0.2));
      const innerSize = size - inset * 2;
      ctx.fillStyle = '#0d171a';
      ctx.fillRect(px + inset, py + inset, innerSize, innerSize);

      const coreFill = Math.max(2, Math.round(innerSize * hpRatio));
      const coreOffset = Math.floor((innerSize - coreFill) / 2);
      ctx.fillStyle = fill;
      ctx.fillRect(px + inset + coreOffset, py + inset + coreOffset, coreFill, coreFill);

      // Player Core pulsing cross glyph
      if (tile.isCore) {
        const pulse = 0.55 + 0.45 * Math.sin(world.time * 8);
        ctx.fillStyle = `rgba(13, 23, 26, ${pulse.toFixed(2)})`;
        const bar = Math.max(2, Math.floor(size * 0.22));
        ctx.fillRect(px + (size - bar) / 2, py + 2, bar, size - 4);
        ctx.fillRect(px + 2, py + (size - bar) / 2, size - 4, bar);
      }

      // Shooter tile: crisp red boundary + directional barrel notch
      if (tile.shooter) {
        ctx.strokeStyle = '#ff3b5c';
        ctx.lineWidth = Math.max(1.5, cellSize * 0.12);
        ctx.strokeRect(px + 0.5, py + 0.5, size - 1, size - 1);

        const cx = px + size / 2;
        const cy = py + size / 2;
        const bx = cx + Math.cos(tile.shooter.angle) * (size * 0.52);
        const by = cy + Math.sin(tile.shooter.angle) * (size * 0.52);
        ctx.strokeStyle = '#ff3b5c';
        ctx.lineWidth = Math.max(2, cellSize * 0.16);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  drawAimPreviews(ctx, world, cellSize) {
    const player = world.player;
    const drawForEntity = (entity, isPlayer) => {
      const localMap = buildLocalMap(entity.tiles);
      const ox = entity.kind === 'wreck' ? entity.gx : entity.gx + (entity.moveAccX || 0);
      const oy = entity.kind === 'wreck' ? entity.gy : entity.gy + (entity.moveAccY || 0);

      for (const tile of entity.tiles) {
        if (!tile.shooter) continue;
        const blocked = isDirectionBlockedByAdjacent(localMap, tile.dx, tile.dy, tile.shooter.angle);
        if (blocked) continue;
        const cx = (ox + tile.dx + 0.5) * cellSize;
        const cy = (oy + tile.dy + 0.5) * cellSize;
        const len = (isPlayer ? 2.6 : 4.2) * cellSize;
        const ex = cx + Math.cos(tile.shooter.angle) * len;
        const ey = cy + Math.sin(tile.shooter.angle) * len;

        ctx.save();
        ctx.strokeStyle = isPlayer
          ? 'rgba(100, 223, 223, 0.35)'
          : 'rgba(255, 77, 109, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.restore();
      }
    };

    // Always telegraph shooters inside the Construction Zone; also show player turret rays during Capture
    if (world.captureActive) {
      drawForEntity(player, true);
    }
    for (const e of world.enemies) {
      if (entityTouchesConstructionZone(player, e)) {
        drawForEntity(e, false);
      }
    }
    for (const w of world.wrecks) {
      if (entityTouchesConstructionZone(player, w)) {
        drawForEntity(w, false);
      }
    }
  }

  drawBullet(ctx, b, cellSize) {
    const x = b.x * cellSize;
    const y = b.y * cellSize;
    const r = Math.max(2, b.radius * cellSize);

    ctx.save();
    // Crisp LCD pixel streak
    ctx.strokeStyle = b.color;
    ctx.lineWidth = Math.max(2, r * 1.15);
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(b.angle) * r * 1.6, y - Math.sin(b.angle) * r * 1.6);
    ctx.lineTo(x + Math.cos(b.angle) * r * 0.6, y + Math.sin(b.angle) * r * 0.6);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - r * 0.45, y - r * 0.45, r * 0.9, r * 0.9);
    ctx.restore();
  }

  drawFloatingTexts(ctx, world, cellSize) {
    const fontSize = Math.max(10, Math.round(cellSize * 0.68));
    ctx.save();
    ctx.font = `bold ${fontSize}px "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ft of world.floatingTexts) {
      ctx.globalAlpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      const x = ft.x * cellSize;
      const y = ft.y * cellSize;
      ctx.fillStyle = '#070e10';
      ctx.fillText(ft.text, x + 1, y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, x, y);
    }
    ctx.restore();
  }
}
