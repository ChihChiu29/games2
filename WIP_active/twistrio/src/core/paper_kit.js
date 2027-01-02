// Twistrio — High-Craft Tactile Papercraft / Split-Pin Toybox Rendering Kit (Style #1)
// Faithful to demo/art/style_1_papercraft.jpg:
// - ZERO black comic outlines
// - Soft directional drop shadows (Canvas2D shadowBlur)
// - Organic matte fibrous paper grain & subtle top-edge light bevels
// - Corrugated flute cardboard frame, arched folded paper ribbon, 3D metallic brass brads

export const PAPER_PALETTE = Object.freeze({
  cream: 0xf2ebd9,
  creamCss: '#f2ebd9',
  creamLight: 0xf8f2e4,
  creamLightCss: '#f8f2e4',
  creamDark: 0xe4d7bc,
  creamDarkCss: '#e4d7bc',
  kraft: 0xc39b6d,
  kraftCss: '#c39b6d',
  kraftLight: 0xd9b991,
  kraftLightCss: '#d9b991',
  kraftDark: 0x7a5635,
  kraftDarkCss: '#7a5635',
  kraftFluteCss: '#3b2616',
  mustard: 0xe9ba4b,
  mustardCss: '#e9ba4b',
  sage: 0x7da87b,
  sageCss: '#7da87b',
  teal: 0x55a59f,
  tealCss: '#55a59f',
  tealDark: 0x428c86,
  tealDarkCss: '#428c86',
  coral: 0xdc5747,
  coralCss: '#dc5747',
  coralShadeCss: '#b13d30',
  peachCss: '#e29969',
  ink: 0x3a2a1d,
  inkCss: '#3a2a1d',
  brassCss: '#d9aa42',
  brassLightCss: '#fff2b2',
  brassDarkCss: '#6e4b14',
  shadowCss: 'rgba(48, 32, 16, 0.28)',
});

export const PAPER_SHADOWS = Object.freeze({
  low: { color: 'rgba(48, 32, 16, 0.20)', blur: 5, offsetX: 1, offsetY: 2.5 },
  mid: { color: 'rgba(48, 32, 16, 0.28)', blur: 10, offsetX: 2, offsetY: 5.5 },
  high: { color: 'rgba(42, 26, 12, 0.32)', blur: 14, offsetX: 2, offsetY: 8 },
});

/**
 * Runs a Canvas2D draw callback under a standardized Style #1 directional paper drop shadow.
 */
export function withPaperShadow(ctx, elevation = 'mid', drawFn) {
  const s = typeof elevation === 'string' ? PAPER_SHADOWS[elevation] || PAPER_SHADOWS.mid : elevation;
  ctx.save();
  ctx.shadowColor = s.color;
  ctx.shadowBlur = s.blur;
  ctx.shadowOffsetX = s.offsetX;
  ctx.shadowOffsetY = s.offsetY;
  drawFn(ctx);
  ctx.restore();
}

/**
 * Draws a zero-outline cut-paper shape with Style #1 shadow and optional subtle top-left bevel.
 */
export function drawPaperCutout(ctx, fillStyle, pathFn, { elevation = 'mid', bevel = false } = {}) {
  withPaperShadow(ctx, elevation, () => {
    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    pathFn(ctx);
    ctx.fill();
    if (bevel) {
      ctx.strokeStyle = 'rgba(255, 250, 235, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  });
}

/**
 * Stamps subtle matte paper-fiber texture onto the current Canvas2D context (clipped to last path).
 */
export function applyPaperGrain(ctx, w, h, seed = 1) {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const count = Math.min(900, Math.floor((w * h) / 48));
  for (let i = 0; i < count; i++) {
    const x = ((i * 73 + seed * 31) % 997) / 997 * w;
    const y = ((i * 137 + seed * 67 + Math.floor(i / 5) * 19) % 991) / 991 * h;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(92, 64, 38, 0.045)' : 'rgba(255, 252, 245, 0.08)';
    ctx.fillRect(x, y, i % 4 === 0 ? 2 : 1, 1);
  }
  ctx.restore();
}

/**
 * Creates a crisp 2x-DPR Canvas2D Phaser texture once and caches it by key.
 */
export function createPaperTexture(scene, key, w, h, drawFn) {
  if (scene.textures.exists(key)) return key;
  const dpr = 2;
  const tex = scene.textures.createCanvas(key, Math.ceil(w * dpr), Math.ceil(h * dpr));
  const ctx = tex.getContext();
  ctx.scale(dpr, dpr);
  drawFn(ctx, w, h);
  tex.refresh();
  return key;
}

/**
 * Draws the Style #1 corrugated flute cardboard toybox frame + fibrous cream paper stage + rolling teal hills.
 */
export function drawToyboxBackdrop(scene, width, height, { hills = true } = {}) {
  const key = `toybox_bg_${width}x${height}_${hills ? 'h' : 'n'}`;
  createPaperTexture(scene, key, width, height, (ctx, w, h) => {
    const b = 15;

    // 1. Warm matte cream cardstock stage
    ctx.fillStyle = PAPER_PALETTE.creamCss;
    ctx.fillRect(0, 0, w, h);

    // Soft top-to-bottom natural desk lighting gradient
    const lightGrad = ctx.createLinearGradient(0, 0, w * 0.3, h);
    lightGrad.addColorStop(0, 'rgba(255, 252, 242, 0.35)');
    lightGrad.addColorStop(1, 'rgba(130, 96, 58, 0.08)');
    ctx.fillStyle = lightGrad;
    ctx.fillRect(b, b, w - b * 2, h - b * 2);
    applyPaperGrain(ctx, w, h, 11);

    // 2. Layered rolling teal paper hills with die-cut grass tufts (exact style_1_papercraft motif)
    if (hills) {
      // Back hill (right-rising, slightly darker teal)
      ctx.save();
      ctx.shadowColor = 'rgba(42, 28, 16, 0.22)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = -2;
      ctx.fillStyle = PAPER_PALETTE.tealDarkCss;
      ctx.beginPath();
      ctx.moveTo(b, h - b);
      ctx.lineTo(b, h - 74);
      ctx.quadraticCurveTo(w * 0.65, h - 134, w - b, h - 98);
      ctx.lineTo(w - b, h - b);
      ctx.closePath();
      ctx.fill();

      // Cute cut-paper grass tufts on back hill
      drawGrassTuft(ctx, w * 0.82, h - 110, 1.0, PAPER_PALETTE.tealDarkCss);
      drawGrassTuft(ctx, w * 0.67, h - 102, 0.72, PAPER_PALETTE.tealDarkCss);
      ctx.restore();

      // Front hill (left-rising, lighter warm teal)
      ctx.save();
      ctx.shadowColor = 'rgba(42, 28, 16, 0.24)';
      ctx.shadowBlur = 11;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = -3;
      ctx.fillStyle = PAPER_PALETTE.tealCss;
      ctx.beginPath();
      ctx.moveTo(b, h - b);
      ctx.lineTo(b, h - 106);
      ctx.quadraticCurveTo(w * 0.36, h - 122, w - b, h - 56);
      ctx.lineTo(w - b, h - b);
      ctx.closePath();
      ctx.fill();

      drawGrassTuft(ctx, w * 0.16, h - 106, 1.0, PAPER_PALETTE.tealCss);
      drawGrassTuft(ctx, w * 0.31, h - 103, 0.7, PAPER_PALETTE.tealCss);
      drawGrassTuft(ctx, w * 0.72, h - 75, 0.85, PAPER_PALETTE.tealCss);
      ctx.restore();
    }

    // 3. Recessed shadow cast by corrugated cardboard bezel onto cream stage
    ctx.save();
    ctx.strokeStyle = 'rgba(45, 28, 14, 0.22)';
    ctx.lineWidth = 10;
    ctx.filter = 'blur(4px)';
    ctx.strokeRect(b + 2, b + 2, w - (b + 2) * 2, h - (b + 2) * 2);
    ctx.restore();

    // 4. Outer kraft corrugated cardboard bezel
    ctx.fillStyle = PAPER_PALETTE.kraftCss;
    ctx.fillRect(0, 0, w, b);
    ctx.fillRect(0, h - b, w, b);
    ctx.fillRect(0, 0, b, h);
    ctx.fillRect(w - b, 0, b, h);

    // Subtle vertical kraft corrugation striations
    ctx.fillStyle = 'rgba(90, 58, 28, 0.08)';
    for (let x = 2; x < w; x += 5) {
      ctx.fillRect(x, 0, 2, b);
      ctx.fillRect(x, h - b, 2, b);
    }
    ctx.fillStyle = 'rgba(90, 58, 28, 0.07)';
    for (let y = 2; y < h; y += 5) {
      ctx.fillRect(0, y, b, 2);
      ctx.fillRect(w - b, y, b, 2);
    }

    // 5. Realistic dark wavy corrugated flute edge right along the inner cutout
    const fluteW = 4;
    ctx.fillStyle = PAPER_PALETTE.kraftFluteCss;
    ctx.fillRect(b - fluteW, b - fluteW, w - (b - fluteW) * 2, fluteW);
    ctx.fillRect(b - fluteW, h - b, w - (b - fluteW) * 2, fluteW);
    ctx.fillRect(b - fluteW, b - fluteW, fluteW, h - (b - fluteW) * 2);
    ctx.fillRect(w - b, b - fluteW, fluteW, h - (b - fluteW) * 2);

    // Sinusoidal paper flute ribs inside the dark cut edge
    ctx.strokeStyle = PAPER_PALETTE.kraftCss;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let x = b - fluteW; x <= w - b + fluteW; x += 4) {
      ctx.moveTo(x, b - fluteW);
      ctx.lineTo(x + 2, b);
      ctx.moveTo(x, h - b);
      ctx.lineTo(x + 2, h - b + fluteW);
    }
    for (let y = b - fluteW; y <= h - b + fluteW; y += 4) {
      ctx.moveTo(b - fluteW, y);
      ctx.lineTo(b, y + 2);
      ctx.moveTo(w - b, y);
      ctx.lineTo(w - b + fluteW, y + 2);
    }
    ctx.stroke();
  });

  const img = scene.add.image(width / 2, height / 2, key).setDepth(0);
  img.setDisplaySize(width, height);
  return img;
}

function drawGrassTuft(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 10 * s, y + 4 * s);
  ctx.lineTo(x - 14 * s, y - 10 * s);
  ctx.lineTo(x - 4 * s, y - 1 * s);
  ctx.lineTo(x, y - 15 * s);
  ctx.lineTo(x + 5 * s, y - 1 * s);
  ctx.lineTo(x + 14 * s, y - 9 * s);
  ctx.lineTo(x + 10 * s, y + 4 * s);
  ctx.closePath();
  ctx.fill();
}

/**
 * Renders a photorealistic 3D metallic brass split-pin brad (NO black outline).
 */
export function drawBrassBradCtx(ctx, x, y, r = 12) {
  ctx.save();
  // Soft shadow on paper beneath brad
  ctx.shadowColor = 'rgba(42, 26, 10, 0.36)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 4;

  const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.08, x, y, r);
  grad.addColorStop(0, PAPER_PALETTE.brassLightCss);
  grad.addColorStop(0.32, '#f0ca68');
  grad.addColorStop(0.74, PAPER_PALETTE.brassCss);
  grad.addColorStop(1, PAPER_PALETTE.brassDarkCss);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle rim reflection
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 246, 200, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r - 0.8, Math.PI * 0.9, Math.PI * 1.85);
  ctx.stroke();
  ctx.restore();
}

/**
 * Creates a cached 3D metallic brass brad Phaser sprite.
 */
export function createBrassPinSprite(scene, x, y, r = 12, depth = 35) {
  const pad = 12;
  const size = (r + pad) * 2;
  const key = `brass_brad_${r}`;
  createPaperTexture(scene, key, size, size, (ctx) => {
    drawBrassBradCtx(ctx, size / 2, size / 2, r);
  });
  return scene.add.image(x, y, key).setDisplaySize(size, size).setDepth(depth);
}

/**
 * Draws the arched, folded coral-red paper ribbon banner from style_1_papercraft.jpg (ZERO black outlines!).
 */
export function createPaperBanner(scene, text, width, y = 96) {
  const texW = 340;
  const texH = 104;
  const key = `paper_ribbon_${text}`;

  createPaperTexture(scene, key, texW, texH, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2 + 4;

    // 1. Back folded ribbon tails (left & right V-notched coral tails)
    ctx.save();
    ctx.shadowColor = 'rgba(42, 24, 12, 0.28)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#cf4a3b';

    // Left tail
    ctx.beginPath();
    ctx.moveTo(cx - 108, cy - 16);
    ctx.lineTo(22, cy - 6);
    ctx.lineTo(40, cy + 12);
    ctx.lineTo(28, cy + 32);
    ctx.lineTo(cx - 94, cy + 20);
    ctx.closePath();
    ctx.fill();

    // Right tail
    ctx.beginPath();
    ctx.moveTo(cx + 108, cy - 16);
    ctx.lineTo(w - 22, cy - 6);
    ctx.lineTo(w - 40, cy + 12);
    ctx.lineTo(w - 28, cy + 32);
    ctx.lineTo(cx + 94, cy + 20);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 2. Dark tucked fold triangles under the main arch
    ctx.fillStyle = PAPER_PALETTE.coralShadeCss;
    ctx.beginPath();
    ctx.moveTo(cx - 110, cy + 16);
    ctx.lineTo(cx - 94, cy + 24);
    ctx.lineTo(cx - 94, cy + 8);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx + 110, cy + 16);
    ctx.lineTo(cx + 94, cy + 24);
    ctx.lineTo(cx + 94, cy + 8);
    ctx.closePath();
    ctx.fill();

    // 3. Main arched coral-red ribbon band (no black outline, soft shadow!)
    ctx.save();
    ctx.shadowColor = 'rgba(42, 24, 12, 0.30)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 7;
    ctx.fillStyle = PAPER_PALETTE.coralCss;

    ctx.beginPath();
    ctx.moveTo(cx - 118, cy - 22);
    ctx.quadraticCurveTo(cx, cy - 42, cx + 118, cy - 22);
    ctx.lineTo(cx + 112, cy + 20);
    ctx.quadraticCurveTo(cx, cy + 2, cx - 112, cy + 20);
    ctx.closePath();
    ctx.fill();

    // Subtle matte paper highlight along top arch edge
    ctx.strokeStyle = 'rgba(255, 245, 235, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    // 4. Raised cut-paper cream letters casting tiny soft shadows (NO black stroke!)
    ctx.save();
    const fontSize = text.length > 12 ? 23 : 28;
    ctx.font = `900 ${fontSize}px "Trebuchet MS", "Arial Black", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(65, 24, 14, 0.38)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 1;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = PAPER_PALETTE.creamLightCss;
    ctx.fillText(text, cx, cy - 6, 206);
    ctx.restore();
  });

  const banner = scene.add.image(width / 2, y, key).setDisplaySize(texW, texH).setDepth(80);
  banner.setScale(0.78 * (banner.scaleX || 1));
  banner.setAngle(-2.5);
  scene.tweens.add({
    targets: banner,
    scaleX: 0.5, // 2x DPR texture displayed at 1x logical size
    scaleY: 0.5,
    angle: 0,
    duration: 200,
    ease: 'Back.easeOut',
  });

  return banner;
}

/**
 * Draws the bottom matte paper fuse timer bar (ratio 1 -> 0, ZERO black outlines).
 */
export function drawPaperFuseTimer(gfx, x, y, w, ratio) {
  const clamped = Math.max(0, Math.min(1, ratio));
  const h = 10;
  gfx.clear();

  // Recessed cream-dark paper trough
  gfx.fillStyle(0x2a5753, 0.38);
  gfx.fillRoundedRect(x, y + 2, w, h, 5);
  gfx.fillStyle(PAPER_PALETTE.cream, 0.9);
  gfx.fillRoundedRect(x, y, w, h, 5);

  const fillW = Math.max(0, (w - 4) * clamped);
  if (fillW > 2) {
    const color = clamped < 0.28 ? PAPER_PALETTE.coral : PAPER_PALETTE.mustard;
    gfx.fillStyle(color, 1);
    gfx.fillRoundedRect(x + 2, y + 2, fillW, h - 4, 3);

    // Cut-paper spark dot at burning tip
    const tipX = x + 2 + fillW;
    const tipY = y + h / 2;
    gfx.fillStyle(PAPER_PALETTE.coral, 0.95);
    gfx.fillCircle(tipX, tipY, 6.5);
    gfx.fillStyle(PAPER_PALETTE.cream, 0.95);
    gfx.fillCircle(tipX - 1, tipY - 1, 2.5);
  }
}

/**
 * Bakes a 2x-DPR matte cut-paper plank/beam texture (zero black outlines, top highlight, grain).
 */
export function createPaperPlankTexture(
  scene,
  key,
  len,
  h,
  { color = PAPER_PALETTE.mustardCss, pad = 14, seed = 37 } = {}
) {
  const texW = len + pad * 2;
  const texH = h + pad * 2;
  createPaperTexture(scene, key, texW, texH, (ctx, w, hh) => {
    withPaperShadow(ctx, 'mid', () => {
      ctx.fillStyle = color;
      ctx.fillRect(pad, pad, len, h);
      ctx.fillStyle = 'rgba(255, 250, 225, 0.35)';
      ctx.fillRect(pad, pad, len, 1.5);
    });
    applyPaperGrain(ctx, w, hh, seed);
  });
  return { key, texW, texH };
}

/**
 * Mounts a rotating cut-paper sprite with a centered 3D metallic brass split-pin brad.
 */
export function createPivotedPaperSprite(
  scene,
  { x, y, key, w, h, depth = 25, bradRadius = 12, bradDepth = 35 }
) {
  const sprite = scene.add.image(x, y, key).setDisplaySize(w, h).setDepth(depth);
  const brad = createBrassPinSprite(scene, x, y, bradRadius, bradDepth);
  return { sprite, brad };
}

/**
 * Draws a Style #1 radial lock/charge progress arc around a pivot (zero black outline).
 */
export function drawRadialProgressArc(
  gfx,
  cx,
  cy,
  radius,
  ratio,
  { color = PAPER_PALETTE.coral, lineWidth = 7, alpha = 0.92 } = {}
) {
  gfx.clear();
  const clamped = Math.max(0, Math.min(1, ratio));
  if (clamped <= 0.01) return;
  gfx.lineStyle(lineWidth, color, alpha);
  gfx.beginPath();
  gfx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamped, false);
  gfx.strokePath();
}

/**
 * Spawns a quick tactile burst of cut-paper confetti scraps (uses PAPER_PALETTE, zero black outlines).
 */
export function spawnPaperConfetti(scene, x, y, { count = 14, depth = 90 } = {}) {
  const colors = [
    PAPER_PALETTE.coral,
    PAPER_PALETTE.mustard,
    PAPER_PALETTE.teal,
    PAPER_PALETTE.cream,
  ];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
    const dist = 38 + Math.random() * 58;
    const color = colors[i % colors.length];
    const scrap = scene.add
      .rectangle(x, y, 8 + (i % 3) * 3, 5 + (i % 2) * 3, color)
      .setDepth(depth)
      .setAngle(Math.random() * 360);

    scene.tweens.add({
      targets: scrap,
      x: x + Math.cos(angle) * dist,
      y: y + Math.sin(angle) * dist + 14,
      angle: scrap.angle + (Math.random() < 0.5 ? -180 : 180),
      alpha: 0,
      scaleX: 0.4,
      scaleY: 0.4,
      duration: 340 + Math.random() * 140,
      ease: 'Cubic.easeOut',
      onComplete: () => scrap.destroy(),
    });
  }
}
