import React, { useEffect, useRef } from 'react';

const MINI_W = 104;
const MINI_H = 166;

export default function Minimap({ snapshot, onJump }) {
  const canvasRef = useRef(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !snapshot?.map) return;
    const ctx = canvas.getContext('2d');
    const { map, camera, units, projectiles, selectedUnitId } = snapshot;

    const sx = MINI_W / map.width;
    const sy = MINI_H / map.height;

    ctx.clearRect(0, 0, MINI_W, MINI_H);

    // Olive felt interior
    ctx.fillStyle = '#5e6d44';
    ctx.fillRect(0, 0, MINI_W, MINI_H);

    // River
    const pts = map.river?.points || [];
    if (pts.length >= 2) {
      ctx.strokeStyle = '#3d687a';
      ctx.lineWidth = Math.max(4, map.river.halfWidth * 2 * sx);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x * sx, pts[0].y * sy);
      for (let i = 1; i < pts.length; i += 1) {
        ctx.lineTo(pts[i].x * sx, pts[i].y * sy);
      }
      ctx.stroke();
    }

    // Terraced hills
    ctx.fillStyle = '#4c5c34';
    for (const h of map.hills || []) {
      ctx.save();
      ctx.translate(h.x * sx, h.y * sy);
      ctx.rotate(h.angle);
      ctx.beginPath();
      ctx.ellipse(0, 0, h.rx * sx, h.ry * sy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Stone bridge (skip destroyed)
    ctx.fillStyle = '#b4ab98';
    for (const b of map.bridges || []) {
      if (b.destroyed) continue;
      ctx.save();
      ctx.translate(b.x * sx, b.y * sy);
      ctx.rotate(b.angle);
      ctx.fillRect((-b.w * 0.5) * sx, (-b.h * 0.5) * sy, b.w * sx, b.h * sy);
      ctx.restore();
    }

    // Stone walls (skip destroyed; tall walls rendered slightly darker/thicker)
    for (const w of map.walls || []) {
      if (w.destroyed) continue;
      ctx.fillStyle = w.kind === 'tall' ? '#5f6669' : '#969c9e';
      ctx.save();
      ctx.translate(w.x * sx, w.y * sy);
      ctx.rotate(w.angle);
      const mh = w.kind === 'tall' ? Math.max(3.6, w.h * sy * 1.15) : Math.max(2.4, w.h * sy);
      ctx.fillRect((-w.w * 0.5) * sx, -mh * 0.5, w.w * sx, mh);
      ctx.restore();
    }

    // Tree clusters (skip destroyed)
    ctx.fillStyle = '#304020';
    for (const t of map.trees || []) {
      if (t.destroyed) continue;
      ctx.beginPath();
      ctx.arc(t.x * sx, t.y * sy, t.r * sx, 0, Math.PI * 2);
      ctx.fill();
    }

    // Units
    for (const u of units || []) {
      if (!u.alive) continue;
      const ux = u.x * sx;
      const uy = u.y * sy;
      if (u.id === selectedUnitId) {
        ctx.strokeStyle = '#f2d079';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ux, uy, 6, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = u.team === 'green' ? '#86b54b' : '#e6c27c';
      ctx.strokeStyle = '#1d140c';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(ux, uy, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Active projectiles
    ctx.fillStyle = '#ffd666';
    for (const p of projectiles || []) {
      ctx.beginPath();
      ctx.arc(p.x * sx, p.y * sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Brass camera viewport frame
    if (camera) {
      ctx.strokeStyle = '#f3d58a';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(
        camera.scrollX * sx,
        camera.scrollY * sy,
        camera.width * sx,
        camera.height * sy
      );
    }
  }, [snapshot]);

  const jumpFromPointer = (e) => {
    if (!snapshot?.map || !onJump) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    onJump(nx * snapshot.map.width, ny * snapshot.map.height);
  };

  return (
    <div
      className="battle-minimap"
      data-layout-id="battle-minimap"
      onPointerDown={(e) => {
        e.stopPropagation();
        draggingRef.current = true;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        jumpFromPointer(e);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        e.stopPropagation();
        jumpFromPointer(e);
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        e.currentTarget.releasePointerCapture?.(e.pointerId);
      }}
    >
      <canvas ref={canvasRef} width={MINI_W} height={MINI_H} />
    </div>
  );
}
