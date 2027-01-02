// Cato & Fatty — Single-Owner Multi-Touch Gesture Recognizer (Tap, Slice, Pinch)
// Pure geometry helpers are exported for headless unit tests.

import { PAPER_PALETTE } from './paper_kit.js';

export function distanceBetween(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-6) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const ccw = (p1x, p1y, p2x, p2y, p3x, p3y) =>
    (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
  return (
    ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
    ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy)
  );
}

/**
 * Attaches a single unified touch gesture owner to a Phaser.Scene.
 * Supports Tap, Slice (with cut-paper slash trail), and 2-finger Pinch.
 */
export function createSceneGestures(scene, { isActive = () => true, sfx = null } = {}) {
  const tapListeners = [];
  const sliceListeners = [];
  const pinchListeners = [];

  const activePointers = new Map();
  let pinchStartDist = null;
  let pinchPrevDist = null;
  let trailPoints = [];
  let showSliceTrail = false;

  const trailGfx = scene.add.graphics().setDepth(78);

  const onDown = (pointer) => {
    activePointers.set(pointer.id, {
      x: pointer.x,
      y: pointer.y,
      prevX: pointer.x,
      prevY: pointer.y,
      startX: pointer.x,
      startY: pointer.y,
    });

    if (!isActive()) return;

    if (activePointers.size === 1) {
      trailPoints = [{ x: pointer.x, y: pointer.y, life: 1 }];
      for (const cb of tapListeners) {
        cb({ x: pointer.x, y: pointer.y, pointer });
      }
    } else if (activePointers.size >= 2) {
      const pts = [...activePointers.values()];
      const d = distanceBetween(pts[0].x, pts[0].y, pts[1].x, pts[1].y);
      pinchStartDist = Math.max(12, d);
      pinchPrevDist = d;
    }
  };

  const onMove = (pointer) => {
    const rec = activePointers.get(pointer.id);
    if (!rec) return;
    const prevX = rec.x;
    const prevY = rec.y;
    rec.prevX = prevX;
    rec.prevY = prevY;
    rec.x = pointer.x;
    rec.y = pointer.y;

    if (!isActive()) return;

    // 2-finger pinch tracking
    if (activePointers.size >= 2) {
      const pts = [...activePointers.values()];
      const dist = distanceBetween(pts[0].x, pts[0].y, pts[1].x, pts[1].y);
      if (pinchStartDist == null) {
        pinchStartDist = Math.max(12, dist);
        pinchPrevDist = dist;
      }
      const deltaDist = dist - (pinchPrevDist ?? dist);
      pinchPrevDist = dist;
      const cx = (pts[0].x + pts[1].x) * 0.5;
      const cy = (pts[0].y + pts[1].y) * 0.5;
      const ratio = dist / pinchStartDist;
      for (const cb of pinchListeners) {
        cb({ cx, cy, dist, startDist: pinchStartDist, ratio, deltaDist, p1: pts[0], p2: pts[1] });
      }
      return;
    }

    // 1-finger slice tracking
    const segLen = distanceBetween(prevX, prevY, pointer.x, pointer.y);
    if (segLen >= 6) {
      trailPoints.push({ x: pointer.x, y: pointer.y, life: 1 });
      if (trailPoints.length > 18) trailPoints.shift();
      for (const cb of sliceListeners) {
        cb({
          x1: prevX,
          y1: prevY,
          x2: pointer.x,
          y2: pointer.y,
          len: segLen,
          startX: rec.startX,
          startY: rec.startY,
        });
      }
    }
  };

  const onUp = (pointer) => {
    activePointers.delete(pointer.id);
    if (activePointers.size < 2) {
      pinchStartDist = null;
      pinchPrevDist = null;
    }
  };

  scene.input.on('pointerdown', onDown);
  scene.input.on('pointermove', onMove);
  scene.input.on('pointerup', onUp);
  scene.input.on('pointerupoutside', onUp);

  return {
    enableSliceTrail(enabled = true) {
      showSliceTrail = enabled;
    },
    onTap(cb) {
      tapListeners.push(cb);
    },
    onSlice(cb) {
      showSliceTrail = true;
      sliceListeners.push(cb);
    },
    onPinch(cb) {
      pinchListeners.push(cb);
    },
    getActivePointers() {
      return [...activePointers.values()];
    },
    spawnTapRing(x, y, color = PAPER_PALETTE.coral) {
      const ring = scene.add.circle(x, y, 10, color, 0.25).setDepth(79);
      ring.setStrokeStyle(3, color, 0.85);
      scene.tweens.add({
        targets: ring,
        scaleX: 2.6,
        scaleY: 2.6,
        alpha: 0,
        duration: 210,
        ease: 'Cubic.easeOut',
        onComplete: () => ring.destroy(),
      });
    },
    step(dt) {
      trailGfx.clear();
      if (!showSliceTrail || trailPoints.length < 2) return;
      for (let i = trailPoints.length - 1; i >= 0; i--) {
        trailPoints[i].life -= dt * 4.5;
        if (trailPoints[i].life <= 0) trailPoints.splice(i, 1);
      }
      if (trailPoints.length < 2) return;
      for (let i = 1; i < trailPoints.length; i++) {
        const a = trailPoints[i - 1];
        const b = trailPoints[i];
        const alpha = Math.max(0, Math.min(1, b.life));
        trailGfx.lineStyle(Math.max(2, 9 * alpha), PAPER_PALETTE.creamLight, alpha * 0.95);
        trailGfx.beginPath();
        trailGfx.moveTo(a.x, a.y);
        trailGfx.lineTo(b.x, b.y);
        trailGfx.strokePath();
        trailGfx.lineStyle(Math.max(1.5, 4 * alpha), PAPER_PALETTE.coral, alpha * 0.9);
        trailGfx.beginPath();
        trailGfx.moveTo(a.x, a.y);
        trailGfx.lineTo(b.x, b.y);
        trailGfx.strokePath();
      }
    },
    destroy() {
      scene.input.off('pointerdown', onDown);
      scene.input.off('pointermove', onMove);
      scene.input.off('pointerup', onUp);
      scene.input.off('pointerupoutside', onUp);
      trailGfx.destroy();
      tapListeners.length = 0;
      sliceListeners.length = 0;
      pinchListeners.length = 0;
      activePointers.clear();
    },
  };
}
