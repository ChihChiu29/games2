// Made in Cato Microgame #2 — CRACK IT!
// Style #1 Tactile Papercraft Safe Dial:
// Fatty (back view) grips the safe dial. Twist to crack 1–3 locks (alternating CW/CCW at higher levels),
// then watch the safe door swing open to reveal a random papercraft snack (Pizza, Burger, or Cake)!

import {
  PAPER_PALETTE,
  applyPaperGrain,
  createPaperTexture,
  drawBrassBradCtx,
  drawPaperCutout,
  drawRadialProgressArc,
} from '../../../core/paper_kit.js';
import { createHoldZone } from '../../../core/microgame_helpers.js';
import fattyBackUrl from '../../../assets/sprites/fatty_back.png';
import treatPizzaUrl from '../../../assets/sprites/treat_pizza.png';
import treatBurgerUrl from '../../../assets/sprites/treat_burger.png';
import treatCakeUrl from '../../../assets/sprites/treat_cake.png';

const FATTY_BACK_KEY = 'ci_fatty_back';
const TREAT_KEYS = [
  { key: 'ci_treat_pizza', url: treatPizzaUrl },
  { key: 'ci_treat_burger', url: treatBurgerUrl },
  { key: 'ci_treat_cake', url: treatCakeUrl },
];

export default {
  id: 'crack_it',
  title: 'Crack It!',
  prompt: 'CRACK IT!',
  control: 'twist',
  durationSec: 4.6,
  winOnTimeout: false,
  showHills: true,
  usesMatter: false,
  iconShapes: [
    { tag: 'rect', x: 8, y: 8, width: 48, height: 48, rx: 10, fill: '#55a59f' },
    { tag: 'circle', cx: 32, cy: 32, r: 17, fill: '#f8f2e4' },
    { tag: 'polygon', points: '32,16 27,26 37,26', fill: '#e9ba4b' },
    { tag: 'circle', cx: 32, cy: 32, r: 5, fill: '#d9aa42' },
  ],

  preload(scene) {
    if (!scene.textures.exists(FATTY_BACK_KEY)) {
      scene.load.image(FATTY_BACK_KEY, fattyBackUrl);
    }
    for (const t of TREAT_KEYS) {
      if (!scene.textures.exists(t.key)) {
        scene.load.image(t.key, t.url);
      }
    }
  },

  // Difficulty scales by (a) shorter time & tighter tolerance and (b) multiple sequential locks
  getDifficulty(level = 1) {
    if (level <= 2) {
      return {
        tier: 1,
        lockCount: 1,
        durationSec: Math.max(3.6, 4.6 - (level - 1) * 0.3),
        toleranceDeg: 18,
      };
    }
    if (level <= 5) {
      return {
        tier: 2,
        lockCount: 2,
        durationSec: Math.max(3.9, 5.1 - (level - 3) * 0.35),
        toleranceDeg: 15,
      };
    }
    return {
      tier: 3,
      lockCount: 3,
      durationSec: Math.max(4.1, 5.3 - Math.min(0.9, (level - 6) * 0.25)),
      toleranceDeg: 13,
    };
  },

  createLogic(scene, sdk) {
    const { width, height } = scene.scale;
    const cx = width / 2 + 12;
    const cy = height * 0.44;
    const safeSize = 256;
    const dialR = 84;
    const diff = this.getDifficulty(sdk.level || 1);

    // Generate sequential alternating CW/CCW lock targets
    let dir = Math.random() < 0.5 ? -1 : 1;
    let baseDeg = 0;
    const targets = [];
    for (let i = 0; i < diff.lockCount; i++) {
      const step = dir * (65 + Math.floor(Math.random() * 75));
      baseDeg = ((baseDeg + step + 540) % 360) - 180;
      targets.push(baseDeg);
      dir = -dir;
    }
    let currentLockIdx = 0;

    // 1. Safe Interior Cavity (revealed when the hinged door swings open on win!)
    createPaperTexture(scene, 'ci_safe_cavity', safeSize, safeSize, (ctx, w, h) => {
      const pad = 14;
      const s = w - pad * 2;
      drawPaperCutout(ctx, PAPER_PALETTE.tealDarkCss, () => {
        ctx.roundRect(pad, pad, s, s, 18);
      }, { elevation: 'high' });

      // Deep cozy dark-teal inner vault
      ctx.fillStyle = '#2b5856';
      ctx.beginPath();
      ctx.roundRect(pad + 16, pad + 16, s - 32, s - 32, 12);
      ctx.fill();

      // Warm golden radial snack spotlight inside the vault
      const glow = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, s * 0.44);
      glow.addColorStop(0, 'rgba(255, 236, 168, 0.58)');
      glow.addColorStop(1, 'rgba(255, 236, 168, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, s * 0.44, 0, Math.PI * 2);
      ctx.fill();

      applyPaperGrain(ctx, w, h, 51);
    });
    scene.add.image(cx, cy, 'ci_safe_cavity').setDisplaySize(safeSize, safeSize).setDepth(10);

    // Random hidden papercraft snack inside the safe (Pizza, Burger, or Cake)
    const chosenTreat = TREAT_KEYS[Math.floor(Math.random() * TREAT_KEYS.length)];
    const treatSprite = scene.add
      .image(cx, cy + 4, chosenTreat.key)
      .setVisible(false)
      .setDepth(14);
    const treatBaseScale = 144 / Math.max(treatSprite.width, treatSprite.height);
    treatSprite.setScale(treatBaseScale * 0.28);

    // 2. Hinged Safe Door Container (pivots from left edge so it swings open cleanly!)
    const doorHalf = (safeSize - 28) / 2;
    const doorPivotX = cx - doorHalf;
    const doorContainer = scene.add.container(doorPivotX, cy).setDepth(20);

    createPaperTexture(scene, 'ci_safe_door_v2', safeSize, safeSize, (ctx, w, h) => {
      const pad = 14;
      const s = w - pad * 2;
      drawPaperCutout(ctx, PAPER_PALETTE.tealCss, () => {
        ctx.roundRect(pad, pad, s, s, 18);
      }, { elevation: 'high' });

      ctx.fillStyle = PAPER_PALETTE.tealDarkCss;
      ctx.beginPath();
      ctx.roundRect(pad + 16, pad + 16, s - 32, s - 32, 12);
      ctx.fill();

      applyPaperGrain(ctx, w, h, 53);

      for (const [bx, by] of [
        [pad + 24, pad + 24],
        [w - pad - 24, pad + 24],
        [pad + 24, h - pad - 24],
        [w - pad - 24, h - pad - 24],
      ]) {
        drawBrassBradCtx(ctx, bx, by, 6.5);
      }
    });
    const doorImg = scene.add.image(doorHalf, 0, 'ci_safe_door_v2').setDisplaySize(safeSize, safeSize);
    doorContainer.add(doorImg);

    // 3. Coral cut-paper target notch mounted on the safe rim (repositions for each lock!)
    createPaperTexture(scene, 'ci_target', 42, 42, (ctx, w, h) => {
      drawPaperCutout(ctx, PAPER_PALETTE.coralCss, () => {
        ctx.arc(w / 2, h / 2, 14, 0, Math.PI * 2);
      });
      ctx.fillStyle = PAPER_PALETTE.creamLightCss;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 5, 0, Math.PI * 2);
      ctx.fill();
    });
    const targetImg = scene.add.image(doorHalf, 0, 'ci_target').setDisplaySize(42, 42);
    doorContainer.add(targetImg);

    const placeTargetNotch = (deg) => {
      const rad = ((deg - 90) * Math.PI) / 180;
      targetImg.setPosition(
        doorHalf + Math.cos(rad) * (dialR + 14),
        Math.sin(rad) * (dialR + 14)
      );
      scene.tweens.add({
        targets: targetImg,
        scaleX: 1.24,
        scaleY: 1.24,
        duration: 140,
        yoyo: true,
        ease: 'Back.easeOut',
      });
    };
    placeTargetNotch(targets[0]);

    // 4. Multi-layered matte cream paper safe dial
    const dialTex = (dialR + 18) * 2;
    createPaperTexture(scene, 'ci_dial_v2', dialTex, dialTex, (ctx, w, h) => {
      const m = w / 2;
      drawPaperCutout(ctx, PAPER_PALETTE.creamLightCss, () => {
        ctx.arc(m, m, dialR, 0, Math.PI * 2);
      }, { elevation: 'high' });

      drawPaperCutout(ctx, PAPER_PALETTE.creamDarkCss, () => {
        ctx.arc(m, m, dialR - 19, 0, Math.PI * 2);
      }, { elevation: 'low' });

      for (let i = 0; i < 24; i++) {
        const a = (i * 15 * Math.PI) / 180;
        const major = i % 3 === 0;
        const r1 = dialR - (major ? 16 : 10);
        const r2 = dialR - 4;
        ctx.strokeStyle = major ? 'rgba(92, 66, 40, 0.55)' : 'rgba(92, 66, 40, 0.25)';
        ctx.lineWidth = major ? 2.4 : 1.3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(m + Math.cos(a) * r1, m + Math.sin(a) * r1);
        ctx.lineTo(m + Math.cos(a) * r2, m + Math.sin(a) * r2);
        ctx.stroke();
      }

      drawPaperCutout(ctx, PAPER_PALETTE.mustardCss, () => {
        ctx.moveTo(m, m - dialR + 4);
        ctx.lineTo(m - 13, m - dialR + 28);
        ctx.lineTo(m + 13, m - dialR + 28);
        ctx.closePath();
      }, { elevation: 'low' });

      applyPaperGrain(ctx, w, h, 59);
    });
    const dial = scene.add.image(doorHalf, 0, 'ci_dial_v2').setDisplaySize(dialTex, dialTex);
    doorContainer.add(dial);

    // Center 3D metallic brass brad hub
    createPaperTexture(scene, 'ci_center_brad', 44, 44, (ctx, w, h) => {
      drawBrassBradCtx(ctx, w / 2, h / 2, 14);
    });
    const centerBrad = scene.add.image(doorHalf, 0, 'ci_center_brad').setDisplaySize(44, 44);
    doorContainer.add(centerBrad);

    // Progress glow ring around center brad
    const ringGfx = scene.add.graphics().setDepth(32);

    // 5. Tumbler Lock Pips above the safe (shows 1, 2, or 3 locks to crack!)
    const pipPills = [];
    if (diff.lockCount > 1) {
      const pipSpacing = 28;
      const startX = cx - ((diff.lockCount - 1) * pipSpacing) / 2;
      const pipY = cy - safeSize / 2 - 12;
      for (let i = 0; i < diff.lockCount; i++) {
        const bg = scene.add
          .circle(startX + i * pipSpacing, pipY, 9, PAPER_PALETTE.creamDark)
          .setDepth(36);
        const fill = scene.add
          .circle(startX + i * pipSpacing, pipY, 6.5, PAPER_PALETTE.mustard)
          .setScale(0)
          .setDepth(37);
        pipPills.push({ bg, fill });
      }
    }

    // 6. Fatty Back-View (背影) standing in front-left with raised right paw gripping the safe dial!
    const fattyBaseX = cx - 78;
    const fattyBaseY = cy + 148;
    const fattyShadow = scene.add
      .image(fattyBaseX + 4, fattyBaseY + 6, FATTY_BACK_KEY)
      .setDisplaySize(148, 196)
      .setTint(0x3a2a1d)
      .setAlpha(0.22)
      .setDepth(44);
    const fattySprite = scene.add
      .image(fattyBaseX, fattyBaseY, FATTY_BACK_KEY)
      .setDisplaySize(148, 196)
      .setDepth(45);

    let holdZone = createHoldZone({
      targetDeg: targets[0],
      toleranceDeg: diff.toleranceDeg,
      holdSec: diff.lockCount > 1 ? 0.2 : 0.24,
      decayRate: 2.2,
    });
    let resolved = false;

    sdk.sensors.setRatchet(15);

    return {
      update(dt) {
        if (resolved) return;

        // Smooth damped 1.35x twist so wrists stay comfortable & dial glides smoothly
        const dialDeg = sdk.sensors.smoothAngle * 1.35;
        dial.setRotation((dialDeg * Math.PI) / 180);

        // Fatty subtly leans & shifts his paw as you turn the dial
        const swayRad = Math.max(-0.09, Math.min(0.09, dialDeg * 0.0014));
        fattySprite.setRotation(swayRad);
        fattyShadow.setRotation(swayRad);

        const state = holdZone.step(dialDeg, dt);
        drawRadialProgressArc(ringGfx, cx, cy, 28, state.progress);

        if (state.completed) {
          sdk.sfx.play('unlock');
          sdk.sensors.hapticTick('heavy');
          ringGfx.clear();

          // Light up cracked tumbler pip
          if (pipPills[currentLockIdx]) {
            scene.tweens.add({
              targets: pipPills[currentLockIdx].fill,
              scaleX: 1,
              scaleY: 1,
              duration: 180,
              ease: 'Back.easeOut',
            });
          }

          currentLockIdx += 1;
          if (currentLockIdx < targets.length) {
            // Advance to next lock in sequence!
            sdk.juice.pop(dial, { scaleMult: 1.07, duration: 120 });
            sdk.juice.confetti(cx, cy - safeSize / 2 - 12, { count: 6 });
            placeTargetNotch(targets[currentLockIdx]);
            holdZone = createHoldZone({
              targetDeg: targets[currentLockIdx],
              toleranceDeg: diff.toleranceDeg,
              holdSec: 0.2,
              decayRate: 2.2,
            });
          } else {
            // All locks cracked! Trigger celebratory safe-open snack reveal!
            resolved = true;
            sdk.sensors.setRatchet(0);
            sdk.win(900);
          }
        }
      },

      onOutcome(won) {
        resolved = true;
        ringGfx.clear();
        if (!won) return;

        // Hide tumbler pips so the celebratory OPEN! banner sits cleanly above the safe
        for (const p of pipPills) {
          p.bg.setVisible(false);
          p.fill.setVisible(false);
        }

        // 1. Swing the hinged papercraft safe door wide open!
        scene.tweens.add({
          targets: doorContainer,
          scaleX: 0.06,
          duration: 280,
          ease: 'Cubic.easeInOut',
        });

        // 2. Reveal the random papercraft snack (Pizza, Burger, or Cake) cleanly inside the safe cavity!
        treatSprite.setVisible(true);
        scene.tweens.add({
          targets: treatSprite,
          scaleX: treatBaseScale * 1.04,
          scaleY: treatBaseScale * 1.04,
          y: cy - 2,
          duration: 420,
          delay: 140,
          ease: 'Back.easeOut',
        });

        // 3. Fatty victory hop + joyful sparkle + paper confetti!
        scene.tweens.add({
          targets: [fattySprite, fattyShadow],
          y: '-=18',
          duration: 200,
          yoyo: true,
          ease: 'Back.easeOut',
        });

        const openTag = scene.add
          .text(cx, cy - safeSize / 2 - 20, 'OPEN!', {
            fontFamily: '"Trebuchet MS", "Arial Black", sans-serif',
            fontSize: '26px',
            fontStyle: 'bold',
            color: PAPER_PALETTE.mustardCss,
          })
          .setOrigin(0.5)
          .setScale(0.2)
          .setShadow(0, 3, 'rgba(58, 42, 29, 0.42)', 5, false, true)
          .setDepth(50);
        scene.tweens.add({
          targets: openTag,
          scaleX: 1.12,
          scaleY: 1.12,
          y: openTag.y - 10,
          duration: 360,
          delay: 120,
          ease: 'Back.easeOut',
        });

        sdk.juice.confetti(cx, cy, { count: 18 });
      },
    };
  },
};
