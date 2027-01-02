// Twistrio Microgame #1 — DON'T WAKE!
// Style #1 Tactile Papercraft + Matter.js 2D Physics:
// Opens pre-tilted at a random angle with 1–2 sleeping Fatty cats of varying weights sliding toward the edge.
// Twist the phone immediately to level the seesaw and keep Fatty from tumbling off!

import Phaser from 'phaser';
import {
  PAPER_PALETTE,
  applyPaperGrain,
  createPaperTexture,
  createPaperPlankTexture,
  createBrassPinSprite,
  drawPaperCutout,
  withPaperShadow,
} from '../../../core/paper_kit.js';
import fattySleepUrl from '../../../assets/sprites/fatty_sleep.png';
import fattyAwakeUrl from '../../../assets/sprites/fatty_awake.png';

const FATTY_SLEEP_KEY = 'dw_fatty_sleep';
const FATTY_AWAKE_KEY = 'dw_fatty_awake';

// Three weight/size variants of Fatty so every round & Tier 3 2-cat balance has tactile variety
const FATTY_VARIANTS = [
  {
    id: 'mini_fatty',
    dispW: 86,
    dispH: 54,
    bodyW: 52,
    bodyH: 28,
    mass: 1.2,
    friction: 0.01,
    frictionAir: 0.011,
    restitution: 0.08,
  },
  {
    id: 'fatty',
    dispW: 112,
    dispH: 70,
    bodyW: 68,
    bodyH: 36,
    mass: 2.6,
    friction: 0.008,
    frictionAir: 0.009,
    restitution: 0.05,
  },
  {
    id: 'mega_fatty',
    dispW: 134,
    dispH: 84,
    bodyW: 82,
    bodyH: 42,
    mass: 5.2,
    friction: 0.006,
    frictionAir: 0.007,
    restitution: 0.02,
  },
];

function createSlipperyPlankTexture(scene, key, len, h) {
  const pad = 14;
  const texW = len + pad * 2;
  const texH = h + pad * 2;
  createPaperTexture(scene, key, texW, texH, (ctx, w, hh) => {
    withPaperShadow(ctx, 'mid', () => {
      ctx.fillStyle = '#9dd1cb';
      ctx.fillRect(pad, pad, len, h);
    });
    // Diagonal glossy craft-paper sheen bands to telegraph low friction
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad, pad, len, h);
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 253, 245, 0.42)';
    for (let x = pad - 10; x < pad + len + 20; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, pad);
      ctx.lineTo(x + 14, pad);
      ctx.lineTo(x + 4, pad + h);
      ctx.lineTo(x - 10, pad + h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    applyPaperGrain(ctx, w, hh, 67);
  });
  return { key, texW, texH };
}

function pickRandomVariants(count) {
  const pool = [...FATTY_VARIANTS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

export default {
  id: 'dont_wake',
  title: "Don't Wake Fatty!",
  prompt: "DON'T WAKE FATTY!",
  control: 'twist',
  durationSec: 4.5,
  winOnTimeout: true,
  showHills: true,
  usesMatter: true,
  iconShapes: [
    { tag: 'polygon', points: '16,28 20,11 30,22', fill: '#e9b949' },
    { tag: 'polygon', points: '48,28 44,11 34,22', fill: '#e9b949' },
    { tag: 'ellipse', cx: 32, cy: 36, rx: 20, ry: 16, fill: '#f3d06b' },
    { tag: 'rect', x: 14, y: 24, width: 36, height: 5, rx: 2, fill: '#e4a83b' },
    { tag: 'path', d: 'M22,35 Q25,38 28,35', fill: 'none', stroke: '#3a2a1d', strokeWidth: 2.4, strokeLinecap: 'round' },
    { tag: 'path', d: 'M36,35 Q39,38 42,35', fill: 'none', stroke: '#3a2a1d', strokeWidth: 2.4, strokeLinecap: 'round' },
    { tag: 'polygon', points: '29,39 35,39 32,43', fill: '#dc5747' },
  ],

  preload(scene) {
    if (!scene.textures.exists(FATTY_SLEEP_KEY)) {
      scene.load.image(FATTY_SLEEP_KEY, fattySleepUrl);
    }
    if (!scene.textures.exists(FATTY_AWAKE_KEY)) {
      scene.load.image(FATTY_AWAKE_KEY, fattyAwakeUrl);
    }
  },

  // Per-game difficulty curve: for Don't Wake!, LONGER survival time = harder!
  // Level 1-2 -> Difficulty 1 (1 cat, matte plank, shorter punchy timer)
  // Level 3-5 -> Difficulty 2 (1 cat, glossy slippery teal plank)
  // Level 6+ (round 21+) -> Difficulty 3 (2 cats of different weights on a longer 350px lever)
  getDifficulty(level = 1) {
    if (level <= 2) {
      return {
        tier: 1,
        durationSec: level === 1 ? 3.2 : 3.7,
        plankLen: 284,
        plankFriction: 0.008,
        minTilt: 17,
        maxTilt: 21,
        slideSpeed: 1.35,
        catCount: 1,
        slippery: false,
      };
    }
    if (level <= 5) {
      return {
        tier: 2,
        durationSec: 3.8 + (level - 3) * 0.4,
        plankLen: 268,
        plankFriction: 0.003,
        minTilt: 18,
        maxTilt: 22,
        slideSpeed: 1.5,
        catCount: 1,
        slippery: true,
      };
    }
    return {
      tier: 3,
      durationSec: Math.min(7.2, 5.2 + (level - 6) * 0.4),
      plankLen: 350,
      plankFriction: 0.006,
      minTilt: 15,
      maxTilt: 19,
      slideSpeed: 1.25,
      catCount: 2,
      slippery: false,
    };
  },

  createLogic(scene, sdk) {
    const { width, height } = scene.scale;
    const MatterBody = Phaser.Physics.Matter.Matter.Body;
    const level = Math.max(1, sdk.level || 1);
    const cfg = this.getDifficulty(level);

    const pivotX = width / 2;
    const pivotY = height * 0.58;
    const plankH = 22;
    const plankHalf = cfg.plankLen / 2;

    // 1. Matte teal rounded-tip fulcrum triangle
    createPaperTexture(scene, 'dw_fulcrum', 120, 118, (ctx, w, h) => {
      drawPaperCutout(ctx, PAPER_PALETTE.tealCss, () => {
        ctx.moveTo(w / 2 - 9, 14);
        ctx.quadraticCurveTo(w / 2, 4, w / 2 + 9, 14);
        ctx.lineTo(w - 14, h - 18);
        ctx.lineTo(14, h - 18);
        ctx.closePath();
      }, { elevation: 'high' });
      applyPaperGrain(ctx, w, h, 31);
    });
    scene.add.image(pivotX, pivotY + 38, 'dw_fulcrum').setDisplaySize(120, 118).setDepth(15);

    // 2. Seesaw plank visual + kinematic static Matter body
    const plankTex = cfg.slippery
      ? createSlipperyPlankTexture(scene, `dw_plank_slip_${cfg.plankLen}`, cfg.plankLen, plankH)
      : createPaperPlankTexture(scene, `dw_plank_${cfg.plankLen}`, cfg.plankLen, plankH, {
          color: PAPER_PALETTE.mustardCss,
          seed: 37,
        });

    const tiltDir = Math.random() < 0.5 ? -1 : 1;
    const initialTiltDeg = tiltDir * (cfg.minTilt + Math.random() * (cfg.maxTilt - cfg.minTilt));
    const initialRad = (initialTiltDeg * Math.PI) / 180;

    const plankBody = scene.matter.add.rectangle(pivotX, pivotY, cfg.plankLen, plankH, {
      isStatic: true,
      friction: cfg.plankFriction,
      frictionStatic: 0,
      restitution: 0.04,
      angle: initialRad,
    });

    const plankImg = scene.add
      .image(pivotX, pivotY, plankTex.key)
      .setDisplaySize(plankTex.texW, plankTex.texH)
      .setRotation(initialRad)
      .setDepth(22);

    // 3. Spawn 1 or 2 randomized sleeping Fatty cats with distinct weights/sizes
    const variants = pickRandomVariants(cfg.catCount);
    const spawnOffsets =
      cfg.catCount === 2
        ? [-42 + Math.random() * 14, 28 + Math.random() * 14]
        : [-tiltDir * (Math.random() * 18) + (Math.random() - 0.5) * 20];

    const cats = variants.map((variant, idx) => {
      const localX = spawnOffsets[idx];
      const normalDist = plankH / 2 + variant.bodyH / 2 + 1;
      const sx = pivotX + localX * Math.cos(initialRad) + normalDist * Math.sin(initialRad);
      const sy = pivotY + localX * Math.sin(initialRad) - normalDist * Math.cos(initialRad);

      const body = scene.matter.add.rectangle(sx, sy, variant.bodyW, variant.bodyH, {
        mass: variant.mass,
        friction: variant.friction,
        frictionStatic: 0,
        frictionAir: variant.frictionAir,
        restitution: variant.restitution,
        chamfer: { radius: 8 },
        angle: initialRad,
      });

      const shadow = scene.add
        .image(sx + 2, sy + 4, FATTY_SLEEP_KEY)
        .setDisplaySize(variant.dispW, variant.dispH)
        .setRotation(initialRad)
        .setTint(0x3a2a1d)
        .setAlpha(0.2)
        .setDepth(26 + idx * 2);

      const sprite = scene.add
        .image(sx, sy, FATTY_SLEEP_KEY)
        .setDisplaySize(variant.dispW, variant.dispH)
        .setRotation(initialRad)
        .setDepth(27 + idx * 2);

      const zzz = scene.add
        .text(sx + variant.dispW * 0.24, sy - variant.dispH * 0.52, 'z Z', {
          fontFamily: '"Trebuchet MS", "Arial Black", sans-serif',
          fontSize: variant.id === 'mini_fatty' ? '16px' : '20px',
          fontStyle: 'bold',
          color: PAPER_PALETTE.creamLightCss,
        })
        .setOrigin(0.5)
        .setShadow(1, 3, 'rgba(60, 42, 24, 0.35)', 4, false, true)
        .setDepth(34);

      return { variant, body, shadow, sprite, zzz };
    });

    // 4. 3D metallic brass split-pin brad right over the pivot
    createBrassPinSprite(scene, pivotX, pivotY, 11, 36);

    let elapsed = 0;
    let resolved = false;
    let launched = false;

    sdk.sensors.setRatchet(0);

    return {
      update(dt) {
        if (resolved) return;
        elapsed += dt;

        // Apply initial downhill slide impulse on the first active frame after 3-2-1
        if (!launched) {
          launched = true;
          const slideSpeed = cfg.slideSpeed;
          for (let i = 0; i < cats.length; i++) {
            MatterBody.setVelocity(cats[i].body, {
              x: tiltDir * Math.cos(initialRad) * slideSpeed,
              y: tiltDir * Math.sin(initialRad) * slideSpeed,
            });
          }
        }

        // Player physically counter-tilts the initial random lean to catch & settle Fatty
        const boardDeg = Math.max(-36, Math.min(36, initialTiltDeg + sdk.sensors.smoothAngle * 1.15));
        const boardRad = (boardDeg * Math.PI) / 180;
        MatterBody.setAngle(plankBody, boardRad);
        plankImg.setRotation(boardRad);

        for (let i = 0; i < cats.length; i++) {
          const c = cats[i];
          const { x, y } = c.body.position;
          const spriteY = y - 5;
          c.shadow.setPosition(x + 2, spriteY + 4);
          c.shadow.setRotation(c.body.angle);
          c.sprite.setPosition(x, spriteY);
          c.sprite.setRotation(c.body.angle);
          c.zzz.setPosition(
            x + c.variant.dispW * 0.24,
            spriteY - c.variant.dispH * 0.52 + Math.sin(elapsed * 3.6 + i) * 4
          );

          // Fell off the seesaw -> Fatty wakes up in mid-air!
          const offEdge =
            y > pivotY + 100 ||
            (Math.abs(x - pivotX) > plankHalf + 12 && y > pivotY + 14);

          if (offEdge) {
            resolved = true;
            // Clear the fallen Fatty immediately with a crisp paper puff instead of leaving it lingering
            c.shadow.setVisible(false);
            c.sprite.setVisible(false);
            c.zzz.setVisible(false);
            sdk.juice.confetti(
              Math.max(36, Math.min(width - 36, x)),
              Math.max(80, Math.min(height - 70, y)),
              { count: 12 }
            );
            sdk.sfx.play('wakeup');
            sdk.sensors.hapticTick('heavy');
            sdk.juice.shake(120, 0.008);
            sdk.lose(90);
            return;
          }
        }

        // Gentle rhythmic nap breathing ticks
        if (Math.floor(elapsed * 1.8) !== Math.floor((elapsed - dt) * 1.8)) {
          sdk.sensors.hapticTick('light');
        }
      },

      onOutcome(won) {
        resolved = true;
        if (won) {
          cats.forEach((c) => {
            c.zzz.setVisible(false);
            sdk.juice.pop(c.sprite, { scaleMult: 1.1, duration: 180 });
            const heart = scene.add
              .text(c.sprite.x, c.sprite.y - c.variant.dispH * 0.58, '♥', {
                fontFamily: '"Trebuchet MS", "Arial Black", sans-serif',
                fontSize: '36px',
                fontStyle: 'bold',
                color: PAPER_PALETTE.coralCss,
              })
              .setOrigin(0.5)
              .setScale(0.2)
              .setShadow(0, 4, 'rgba(58, 42, 29, 0.34)', 6, false, true)
              .setDepth(44);
            scene.tweens.add({
              targets: heart,
              y: heart.y - 34,
              scaleX: 1.25,
              scaleY: 1.25,
              duration: 460,
              ease: 'Back.easeOut',
            });
          });
          sdk.juice.confetti(pivotX, pivotY - 40);
        }
      },
    };
  },
};
