// Twistrio Microgame #2 — CRACK IT!
// Style #1 Tactile Papercraft Safe Dial: smooth 60fps damped twist, 15° haptic ratchet clicks, zero black outlines.

import {
  PAPER_PALETTE,
  applyPaperGrain,
  createPaperTexture,
  createPivotedPaperSprite,
  drawBrassBradCtx,
  drawPaperCutout,
  drawRadialProgressArc,
} from '../../../core/paper_kit.js';
import { createHoldZone } from '../../../core/microgame_helpers.js';

export default {
  id: 'crack_it',
  title: 'Crack It!',
  prompt: 'CRACK IT!',
  control: 'twist',
  durationSec: 4.5,
  winOnTimeout: false,
  showHills: true,
  usesMatter: false,
  iconShapes: [
    { tag: 'rect', x: 8, y: 8, width: 48, height: 48, rx: 10, fill: '#55a59f' },
    { tag: 'circle', cx: 32, cy: 32, r: 17, fill: '#f8f2e4' },
    { tag: 'polygon', points: '32,16 27,26 37,26', fill: '#e9ba4b' },
    { tag: 'circle', cx: 32, cy: 32, r: 5, fill: '#d9aa42' },
  ],

  createLogic(scene, sdk) {
    const { width, height } = scene.scale;
    const cx = width / 2;
    const cy = height * 0.54;
    const dialR = 104;

    // Pick a fair target angle 60°..145° away from starting 0°
    const dir = Math.random() < 0.5 ? -1 : 1;
    const targetDeg = dir * (60 + Math.floor(Math.random() * 85));
    const toleranceDeg = 18;

    // 1. Matte layered teal paper safe housing (ZERO black outlines, soft shadow, 4 brass corner brads)
    createPaperTexture(scene, 'ci_safe_door', 292, 292, (ctx, w, h) => {
      const pad = 16;
      const s = w - pad * 2;
      drawPaperCutout(ctx, PAPER_PALETTE.tealCss, () => {
        ctx.roundRect(pad, pad, s, s, 20);
      }, { elevation: 'high' });

      // Inner recessed matte panel
      ctx.fillStyle = PAPER_PALETTE.tealDarkCss;
      ctx.beginPath();
      ctx.roundRect(pad + 18, pad + 18, s - 36, s - 36, 14);
      ctx.fill();

      applyPaperGrain(ctx, w, h, 53);

      // 4 metallic 3D brass corner brads
      for (const [bx, by] of [
        [pad + 26, pad + 26],
        [w - pad - 26, pad + 26],
        [pad + 26, h - pad - 26],
        [w - pad - 26, h - pad - 26],
      ]) {
        drawBrassBradCtx(ctx, bx, by, 7);
      }
    });
    scene.add.image(cx, cy, 'ci_safe_door').setDisplaySize(292, 292).setDepth(12);

    // 2. Coral cut-paper target notch mounted on the safe rim
    const targetRad = ((targetDeg - 90) * Math.PI) / 180;
    const tx = cx + Math.cos(targetRad) * (dialR + 17);
    const ty = cy + Math.sin(targetRad) * (dialR + 17);

    createPaperTexture(scene, 'ci_target', 46, 46, (ctx, w, h) => {
      drawPaperCutout(ctx, PAPER_PALETTE.coralCss, () => {
        ctx.arc(w / 2, h / 2, 15, 0, Math.PI * 2);
      });
      ctx.fillStyle = PAPER_PALETTE.creamLightCss;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 5.5, 0, Math.PI * 2);
      ctx.fill();
    });
    scene.add.image(tx, ty, 'ci_target').setDisplaySize(46, 46).setDepth(18);

    // 3. Multi-layered matte cream paper safe dial (24 pressed ticks + raised mustard pointer)
    const dialTex = (dialR + 20) * 2;
    createPaperTexture(scene, 'ci_dial', dialTex, dialTex, (ctx, w, h) => {
      const m = w / 2;

      drawPaperCutout(ctx, PAPER_PALETTE.creamLightCss, () => {
        ctx.arc(m, m, dialR, 0, Math.PI * 2);
      }, { elevation: 'high' });

      drawPaperCutout(ctx, PAPER_PALETTE.creamDarkCss, () => {
        ctx.arc(m, m, dialR - 22, 0, Math.PI * 2);
      }, { elevation: 'low' });

      // 24 soft debossed dial ticks (every 15°)
      for (let i = 0; i < 24; i++) {
        const a = (i * 15 * Math.PI) / 180;
        const major = i % 3 === 0;
        const r1 = dialR - (major ? 18 : 11);
        const r2 = dialR - 5;
        ctx.strokeStyle = major ? 'rgba(92, 66, 40, 0.55)' : 'rgba(92, 66, 40, 0.25)';
        ctx.lineWidth = major ? 2.6 : 1.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(m + Math.cos(a) * r1, m + Math.sin(a) * r1);
        ctx.lineTo(m + Math.cos(a) * r2, m + Math.sin(a) * r2);
        ctx.stroke();
      }

      // Raised mustard paper pointer triangle (points UP at 0°, NO black outline)
      drawPaperCutout(ctx, PAPER_PALETTE.mustardCss, () => {
        ctx.moveTo(m, m - dialR + 4);
        ctx.lineTo(m - 15, m - dialR + 32);
        ctx.lineTo(m + 15, m - dialR + 32);
        ctx.closePath();
      }, { elevation: 'low' });

      applyPaperGrain(ctx, w, h, 59);
    });

    // 4. Rotating dial + center 3D metallic brass brad hub via shared helper
    const { sprite: dial } = createPivotedPaperSprite(scene, {
      x: cx,
      y: cy,
      key: 'ci_dial',
      w: dialTex,
      h: dialTex,
      depth: 25,
      bradRadius: 16,
      bradDepth: 35,
    });

    // Progress glow ring around center brad when locked onto target
    const ringGfx = scene.add.graphics().setDepth(40);

    const holdZone = createHoldZone({
      targetDeg,
      toleranceDeg,
      holdSec: 0.25,
      decayRate: 2.2,
    });
    let resolved = false;

    sdk.sensors.recenter();
    sdk.sensors.setRatchet(15);

    return {
      update(dt) {
        if (resolved) return;

        // Smooth damped 1.35x twist so wrists stay comfortable & dial glides smoothly
        const dialDeg = sdk.sensors.smoothAngle * 1.35;
        dial.setRotation((dialDeg * Math.PI) / 180);

        const state = holdZone.step(dialDeg, dt);
        drawRadialProgressArc(ringGfx, cx, cy, 34, state.progress);

        if (state.completed) {
          resolved = true;
          sdk.sensors.setRatchet(0);
          sdk.sfx.play('unlock');
          sdk.sensors.hapticTick('heavy');
          sdk.juice.pop(dial, { scaleMult: 1.08, duration: 140 });
          sdk.juice.confetti(cx, cy, { count: 14 });
          sdk.win();
        }
      },
    };
  },
};
