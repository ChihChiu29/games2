// Twistrio Microgame #2 — CRACK IT!
// Style #1 Tactile Papercraft Safe Dial: smooth 60fps damped twist, 15° haptic ratchet clicks, zero black outlines.

import {
  PAPER_PALETTE,
  applyPaperGrain,
  createPaperTexture,
  createBrassPinSprite,
  drawBrassBradCtx,
} from '../../../core/paper_kit.js';
import { wrapDeltaDeg } from '../../../core/sensor_input.js';

export default {
  id: 'crack_it',
  title: 'Crack It!',
  prompt: 'CRACK IT!',
  control: 'twist',
  durationSec: 4.5,
  winOnTimeout: false,
  showHills: true,
  usesMatter: false,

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
      ctx.save();
      ctx.shadowColor = 'rgba(42, 26, 12, 0.30)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetX = 2;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = PAPER_PALETTE.tealCss;
      ctx.beginPath();
      ctx.roundRect(pad, pad, s, s, 20);
      ctx.fill();
      ctx.restore();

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
      ctx.save();
      ctx.shadowColor = 'rgba(48, 28, 12, 0.32)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = PAPER_PALETTE.coralCss;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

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

      // Outer notched/scalloped cream dial disc
      ctx.save();
      ctx.shadowColor = 'rgba(42, 26, 12, 0.30)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetX = 2;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = PAPER_PALETTE.creamLightCss;
      ctx.beginPath();
      ctx.arc(m, m, dialR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Inner layered cream-dark paper ring
      ctx.save();
      ctx.shadowColor = 'rgba(48, 32, 16, 0.16)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = PAPER_PALETTE.creamDarkCss;
      ctx.beginPath();
      ctx.arc(m, m, dialR - 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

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
      ctx.save();
      ctx.shadowColor = 'rgba(48, 28, 12, 0.26)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = PAPER_PALETTE.mustardCss;
      ctx.beginPath();
      ctx.moveTo(m, m - dialR + 4);
      ctx.lineTo(m - 15, m - dialR + 32);
      ctx.lineTo(m + 15, m - dialR + 32);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      applyPaperGrain(ctx, w, h, 59);
    });

    const dial = scene.add.image(cx, cy, 'ci_dial').setDisplaySize(dialTex, dialTex).setDepth(25);

    // 4. Center 3D metallic brass brad hub
    createBrassPinSprite(scene, cx, cy, 16, 35);

    // Progress glow ring around center brad when locked onto target
    const ringGfx = scene.add.graphics().setDepth(40);

    let holdSec = 0;
    const neededHoldSec = 0.25;
    let resolved = false;

    sdk.sensors.recenter();
    sdk.sensors.setRatchet(15);

    return {
      update(dt) {
        if (resolved) return;

        // Smooth damped 1.35x twist so wrists stay comfortable & dial glides smoothly
        const dialDeg = sdk.sensors.smoothAngle * 1.35;
        dial.setRotation((dialDeg * Math.PI) / 180);

        const diff = Math.abs(wrapDeltaDeg(dialDeg - targetDeg));
        const inZone = diff <= toleranceDeg;

        if (inZone) {
          holdSec += dt;
        } else {
          holdSec = Math.max(0, holdSec - dt * 2.2);
        }

        ringGfx.clear();
        if (holdSec > 0.01) {
          const ratio = Math.min(1, holdSec / neededHoldSec);
          ringGfx.lineStyle(7, PAPER_PALETTE.coral, 0.92);
          ringGfx.beginPath();
          ringGfx.arc(
            cx,
            cy,
            34,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * ratio,
            false
          );
          ringGfx.strokePath();
        }

        if (holdSec >= neededHoldSec) {
          resolved = true;
          sdk.sensors.setRatchet(0);
          sdk.sfx.play('unlock');
          sdk.sensors.hapticTick('heavy');

          scene.tweens.add({
            targets: dial,
            scaleX: 0.54,
            scaleY: 0.54,
            duration: 140,
            yoyo: true,
            ease: 'Back.easeOut',
          });
          sdk.win();
        }
      },
    };
  },
};
