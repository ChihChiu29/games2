import { useEffect, useRef } from 'react';

interface EmberCanvasProps {
  tint?: 'ember' | 'crypt' | 'blood';
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  life: number;
  maxLife: number;
}

export function EmberCanvas({ tint = 'ember' }: EmberCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const particles: Particle[] = [];
    const spawn = (): Particle => ({
      x: Math.random() * canvas.width,
      y: canvas.height + Math.random() * 40,
      vx: (Math.random() - 0.5) * 0.45,
      vy: -(0.35 + Math.random() * 0.9),
      r: 1 + Math.random() * 2.4,
      alpha: 0.25 + Math.random() * 0.55,
      life: 0,
      maxLife: 160 + Math.random() * 200,
    });

    const isCompactViewport = window.innerHeight <= 520 || window.innerWidth <= 960;
    const particleCount = isCompactViewport ? 16 : 36;
    const frameIntervalMs = isCompactViewport ? 33 : 0; // ~30fps cap on mobile GPUs

    for (let i = 0; i < particleCount; i++) {
      const p = spawn();
      p.y = Math.random() * canvas.height;
      particles.push(p);
    }

    const colorRgb =
      tint === 'crypt'
        ? '78, 205, 196'
        : tint === 'blood'
          ? '185, 45, 45'
          : '232, 135, 44';

    let lastTime = 0;
    const tick = (now: number) => {
      animId = requestAnimationFrame(tick);
      if (document.hidden) return;
      if (frameIntervalMs > 0 && now - lastTime < frameIntervalMs) return;
      lastTime = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx + Math.sin(p.life * 0.03) * 0.2;
        p.y += p.vy;
        p.life += 1;
        const fade = Math.sin((p.life / p.maxLife) * Math.PI);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${colorRgb}, ${(p.alpha * fade).toFixed(3)})`;
        ctx.fill();
        if (p.life >= p.maxLife || p.y < -10) {
          particles[i] = spawn();
        }
      }
    };
    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [tint]);

  return <canvas ref={canvasRef} className="ember-canvas" aria-hidden="true" />;
}
