import { useEffect, useRef } from 'react';

const SIM_W = 260;
const SIM_H = 120;
const OUT_W = 650;
const OUT_H = 300;
const STEP_MS = 1000 / 36;

// Position of the SOULSLAY logo inside the canvas (canvas covers left:-8%..right:-8%, top:-70%..bottom:-25%)
// Logo occupies x: [8/116 .. 108/116] = [0.069..0.931], y: [70/195 .. 170/195] = [0.359..0.872]
const LOGO_X = Math.round(SIM_W * (8 / 116));
const LOGO_W = Math.round(SIM_W * (100 / 116));
const LOGO_Y = Math.round(SIM_H * (70 / 195));
const LOGO_H = Math.round(SIM_H * (100 / 195));

interface EmberSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  phase: number;
}

function buildFirePalette(): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;

    if (t < 0.14) {
      a = 0;
    } else if (t < 0.38) {
      const k = (t - 0.14) / 0.24;
      r = Math.round(115 + 115 * k);
      g = Math.round(10 + 32 * k * k);
      b = Math.round(2 + 6 * k);
      a = Math.round(Math.pow(k, 1.45) * 215);
    } else if (t < 0.68) {
      const k = (t - 0.38) / 0.3;
      r = Math.round(230 + 25 * k);
      g = Math.round(42 + 122 * k);
      b = Math.round(8 + 16 * k);
      a = Math.round(215 + 40 * k);
    } else if (t < 0.88) {
      const k = (t - 0.68) / 0.2;
      r = 255;
      g = Math.round(164 + 72 * k);
      b = Math.round(24 + 92 * k);
      a = 255;
    } else {
      const k = (t - 0.88) / 0.12;
      r = 255;
      g = Math.round(236 + 19 * k);
      b = Math.round(116 + 124 * k);
      a = 255;
    }

    const idx = i * 4;
    lut[idx] = r;
    lut[idx + 1] = g;
    lut[idx + 2] = b;
    lut[idx + 3] = a;
  }
  return lut;
}

export function TitleFireCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const simCanvas = document.createElement('canvas');
    simCanvas.width = SIM_W;
    simCanvas.height = SIM_H;
    const simCtx = simCanvas.getContext('2d');
    if (!simCtx) return;

    const imgData = simCtx.createImageData(SIM_W, SIM_H);
    const pixels = imgData.data;
    const palette = buildFirePalette();

    const heat = new Float32Array(SIM_W * SIM_H);
    const next = new Float32Array(SIM_W * SIM_H);

    // Emitter mask derived directly from the SOULSLAY logo's letter pixels
    // emitterMask[i] > 0 where letters exist; higher on top/contour edges so flames lick directly off the text
    const emitterMask = new Float32Array(SIM_W * SIM_H);
    const sparkOrigins: { x: number; y: number }[] = [];

    const seedFallbackEmitter = () => {
      // Soft elliptical band behind the letters until logo image loads
      for (let y = LOGO_Y + 4; y < LOGO_Y + LOGO_H - 6; y++) {
        for (let x = LOGO_X + 6; x < LOGO_X + LOGO_W - 6; x++) {
          const nx = ((x - LOGO_X) / LOGO_W) * 2 - 1;
          const ny = ((y - LOGO_Y) / LOGO_H) * 2 - 1;
          const d = nx * nx + ny * ny;
          if (d < 0.85) {
            emitterMask[y * SIM_W + x] = (1 - d) * 0.65;
          }
        }
      }
    };
    seedFallbackEmitter();

    // Load actual title_logo.webp to extract exact letter silhouettes & upper contours
    const logoImg = new Image();
    logoImg.src = './art/title_logo.webp';
    logoImg.onload = () => {
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = SIM_W;
      maskCanvas.height = SIM_H;
      const mCtx = maskCanvas.getContext('2d');
      if (!mCtx) return;

      // Draw logo into the exact CSS-matched bounding box of the <img> overlay
      mCtx.clearRect(0, 0, SIM_W, SIM_H);
      mCtx.drawImage(logoImg, LOGO_X, LOGO_Y, LOGO_W, LOGO_H);

      const mData = mCtx.getImageData(0, 0, SIM_W, SIM_H).data;
      emitterMask.fill(0);
      sparkOrigins.length = 0;

      for (let y = 2; y < SIM_H - 2; y++) {
        for (let x = 2; x < SIM_W - 2; x++) {
          const idx = y * SIM_W + x;
          const a = mData[idx * 4 + 3] / 255;
          if (a < 0.25) continue;

          // Detect letter edges (especially top/side edges) so flames erupt off the letterforms
          const aUp = mData[((y - 1) * SIM_W + x) * 4 + 3] / 255;
          const aUp2 = mData[((y - 2) * SIM_W + x) * 4 + 3] / 255;
          const aLeft = mData[(y * SIM_W + x - 1) * 4 + 3] / 255;
          const aRight = mData[(y * SIM_W + x + 1) * 4 + 3] / 255;
          const aDown = mData[((y + 1) * SIM_W + x) * 4 + 3] / 255;

          const isTopEdge = aUp < 0.35 || aUp2 < 0.25;
          const isSideEdge = aLeft < 0.35 || aRight < 0.35;
          const isBottomEdge = aDown < 0.35;

          if (isTopEdge) {
            emitterMask[idx] = 1.0;
            if (x % 3 === 0) {
              sparkOrigins.push({
                x: (x / SIM_W) * OUT_W,
                y: (y / SIM_H) * OUT_H,
              });
            }
          } else if (isSideEdge) {
            emitterMask[idx] = 0.85;
          } else if (isBottomEdge) {
            emitterMask[idx] = 0.55;
          } else {
            // Interior of letters emits steady heat so fire wraps cleanly behind gaps
            emitterMask[idx] = 0.42;
          }
        }
      }
    };

    const spawnSpark = (prewarm = false): EmberSpark => {
      let sx: number;
      let sy: number;
      if (sparkOrigins.length > 0) {
        const pt = sparkOrigins[(Math.random() * sparkOrigins.length) | 0];
        sx = pt.x + (Math.random() - 0.5) * 6;
        sy = pt.y + (Math.random() - 0.5) * 4;
      } else {
        const u = Math.random();
        sx = OUT_W * (0.12 + u * 0.76);
        sy = OUT_H * (0.5 + Math.random() * 0.22);
      }
      const maxLife = 0.85 + Math.random() * 1.15;
      const life = prewarm ? Math.random() * maxLife : 0;
      return {
        x: sx,
        y: sy - (prewarm ? life * 70 : 0),
        vx: (Math.random() - 0.5) * 22,
        vy: -(52 + Math.random() * 72),
        size: 1.0 + Math.random() * 1.9,
        life,
        maxLife,
        phase: Math.random() * Math.PI * 2,
      };
    };

    const sparks: EmberSpark[] = Array.from({ length: 42 }, () => spawnSpark(true));

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let simTime = 0;

    const stepFire = () => {
      simTime += STEP_MS * 0.001;

      // 1. Inject turbulent heat directly from the SOULSLAY letter contours
      for (let y = 2; y < SIM_H - 2; y++) {
        const row = y * SIM_W;
        for (let x = 2; x < SIM_W - 2; x++) {
          const m = emitterMask[row + x];
          if (m <= 0) continue;

          // Multi-frequency flicker waves create distinct licking flame tongues along each letter
          const w1 = Math.sin(x * 0.26 + simTime * 6.2) * 0.5 + 0.5;
          const w2 = Math.sin(x * 0.47 - simTime * 9.4 + y * 0.12) * 0.5 + 0.5;
          const w3 = Math.sin(x * 0.13 + simTime * 3.3 + 2.1) * 0.5 + 0.5;
          const spike = Math.random() > 0.76 ? 48 : 0;
          const injected = (118 + w1 * 68 + w2 * 48 + w3 * 24 + spike) * m;
          const idx = row + x;
          if (injected > heat[idx]) {
            heat[idx] = Math.min(255, injected);
          }
        }
      }

      // 2. Advect upward with crisp curling tongues (no flat bottom source!)
      for (let y = 1; y < SIM_H - 2; y++) {
        const row = y * SIM_W;
        const rowBelow = (y + 1) * SIM_W;
        const rowBelow2 = (y + 2) * SIM_W;
        const yNorm = y / SIM_H;

        for (let x = 2; x < SIM_W - 2; x++) {
          // Localized curling turbulence for sharp separated flame tips
          const curl =
            Math.sin(simTime * 4.4 + y * 0.21 + x * 0.09) * 0.65 +
            Math.sin(simTime * 7.8 - y * 0.14 + x * 0.24) * 0.45;
          const sx = Math.max(1, Math.min(SIM_W - 2, Math.round(x + curl)));

          const v =
            (heat[rowBelow + sx] * 2.4 +
              heat[rowBelow + sx - 1] * 0.72 +
              heat[rowBelow + sx + 1] * 0.72 +
              heat[rowBelow2 + sx] * 1.16) /
            5.0;

          // Natural cooling so tongues taper to sharp pointed tips above the letters
          const heightCool = (1 - yNorm) * 4.2;
          const flickerCool = Math.random() * (4.4 + (1 - yNorm) * 3.8);
          const cooled = v - (2.3 + heightCool + flickerCool);
          next[row + x] = cooled > 0 ? cooled : 0;
        }
      }

      for (let i = SIM_W; i < (SIM_H - 2) * SIM_W; i++) {
        heat[i] = next[i];
      }

      // 3. Map heat field to blackbody RGBA
      for (let i = 0; i < SIM_W * SIM_H; i++) {
        const idx = Math.min(255, Math.max(0, heat[i] | 0)) * 4;
        const p = i * 4;
        pixels[p] = palette[idx];
        pixels[p + 1] = palette[idx + 1];
        pixels[p + 2] = palette[idx + 2];
        pixels[p + 3] = palette[idx + 3];
      }
      simCtx.putImageData(imgData, 0, 0);
    };

    const drawFrame = (dt: number) => {
      ctx.clearRect(0, 0, OUT_W, OUT_H);

      // Sharp upscaled flames (minimal blur so licking tongues stay crisp!)
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.filter = 'blur(0.45px)';
      ctx.drawImage(simCanvas, 0, 0, OUT_W, OUT_H);
      ctx.restore();

      // Additive rising sparks emitted from the letter tops
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        s.life += dt;
        if (s.life >= s.maxLife || s.y < 6) {
          sparks[i] = spawnSpark(false);
          continue;
        }
        const progress = s.life / s.maxLife;
        const curl = Math.sin(simTime * 5.2 + s.phase + progress * 7.0) * 28;
        s.x += (s.vx + curl) * dt;
        s.y += s.vy * dt;

        const alpha =
          progress < 0.14
            ? progress / 0.14
            : Math.pow(1 - (progress - 0.14) / 0.86, 1.35);
        const radius = s.size * (1 - progress * 0.4);

        const halo = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, radius * 3.0);
        halo.addColorStop(0, `rgba(255, 244, 185, ${alpha.toFixed(3)})`);
        halo.addColorStop(0.45, `rgba(255, 134, 24, ${(alpha * 0.65).toFixed(3)})`);
        halo.addColorStop(1, 'rgba(255, 48, 8, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(s.x, s.y, radius * 3.0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 250, 218, ${Math.min(1, alpha * 1.2).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, radius * 0.68, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    for (let i = 0; i < 40; i++) {
      stepFire();
    }
    drawFrame(0.016);

    if (reducedMotion) return;

    let rafId = 0;
    let lastTime = performance.now();
    let acc = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      acc += dt * 1000;
      while (acc >= STEP_MS) {
        stepFire();
        acc -= STEP_MS;
      }
      drawFrame(dt);
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={OUT_W}
      height={OUT_H}
      className="title-fire-canvas"
      aria-hidden="true"
    />
  );
}
