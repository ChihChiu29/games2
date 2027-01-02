// Chapter 1 Microgame: "POUR TEA!"
// Control: TWIST (tilt the papercraft teapot left to pour warm tea into the green target band without overflowing!).

import { PAPER_PALETTE } from '../../../core/paper_kit.js';
import pourTeapotUrl from '../../../assets/pour_teapot.png';
import pourTeacupUrl from '../../../assets/pour_teacup.png';

const W = 390;
const H = 694;
const CX = W / 2;

const TEAPOT_KEY = 'pour_teapot_sprite';
const TEACUP_KEY = 'pour_teacup_sprite';

// Exact normalized interior bowl contour of pour_teacup.png (440x334) relative to sprite center
const BOWL_POLY_NORM = [
  [-0.2716, -0.3322], [-0.2679, -0.2769], [-0.2630, -0.2199], [-0.2580, -0.1645],
  [-0.2519, -0.1091], [-0.2432, -0.0537], [-0.2296, 0.0033], [-0.2099, 0.0586],
  [-0.1827, 0.1140], [-0.1407, 0.1710], [0.0086, 0.2264], [0.0259, 0.2264],
  [0.1741, 0.1710], [0.2160, 0.1140], [0.2432, 0.0586], [0.2630, 0.0033],
  [0.2765, -0.0537], [0.2852, -0.1091], [0.2914, -0.1645], [0.2963, -0.2199],
  [0.3012, -0.2769], [0.3062, -0.3322],
];

function getDifficulty(level = 1) {
  if (level <= 2) {
    return { tier: 1, bandHeight: 0.28, pourSpeed: 0.72, durationSec: 3.6 };
  }
  if (level <= 5) {
    return { tier: 2, bandHeight: 0.20, pourSpeed: 0.85, durationSec: 3.4 };
  }
  return { tier: 3, bandHeight: 0.14, pourSpeed: 0.98, durationSec: 3.2 };
}

export default {
  id: 'pour_tea',
  title: 'Pour Tea!',
  prompt: 'POUR TEA!',
  control: 'twist',
  durationSec: 3.6,
  usesMatter: false,
  winOnTimeout: false,
  showHills: false,
  getDifficulty,

  preload(scene) {
    if (!scene.textures.exists(TEAPOT_KEY)) {
      scene.load.image(TEAPOT_KEY, pourTeapotUrl);
    }
    if (!scene.textures.exists(TEACUP_KEY)) {
      scene.load.image(TEACUP_KEY, pourTeacupUrl);
    }
  },

  createLogic(scene, sdk) {
    const diff = getDifficulty(sdk.level);
    let outcome = null;

    // Randomize target band inside [0.38..0.88] of the glass bowl height
    const targetMax = Math.min(0.88, 0.66 + Math.random() * 0.20);
    const targetMin = Math.max(0.34, targetMax - diff.bandHeight);
    // Start with a little bit of tea already in the cup (randomized)
    let fill = 0.08 + Math.random() * 0.14;
    let pourTickAcc = 0;

    // 1. Cozy handmade Style #1 papercraft teapot (440x334 -> 218x165, spout pointing left-up)
    const kettleW = 218;
    const kettleH = 165;
    const kettleX = CX + 72;
    const kettleY = 262;
    const kettle = scene.add
      .image(kettleX, kettleY, TEAPOT_KEY)
      .setDisplaySize(kettleW, kettleH)
      .setDepth(24);

    // 2. Cozy hollow clear-glass Style #1 papercraft teacup + polka-dot saucer (440x334 -> 286x217)
    const cupSpriteW = 286;
    const cupSpriteH = 217;
    const cupSpriteX = CX - 34;
    const cupSpriteY = 486;

    // Exact curved bowl interior geometry in world coordinates
    const bowlPoints = BOWL_POLY_NORM.map(([nx, ny]) => ({
      x: cupSpriteX + nx * cupSpriteW,
      y: cupSpriteY + ny * cupSpriteH,
    }));
    const bowlLeftX = cupSpriteX - 0.28 * cupSpriteW;
    const bowlRightX = cupSpriteX + 0.31 * cupSpriteW;
    const bowlW = bowlRightX - bowlLeftX;
    const bowlTopY = cupSpriteY - 0.3322 * cupSpriteH;
    const bowlBottomY = cupSpriteY + 0.2264 * cupSpriteH;
    const bowlH = bowlBottomY - bowlTopY;
    const cupX = (bowlLeftX + bowlRightX) / 2;
    const cupTopY = bowlTopY;

    // Subtle translucent glass backing behind the hollow bowl
    const glassBack = scene.add.graphics().setDepth(10);
    glassBack.fillStyle(PAPER_PALETTE.creamLight, 0.34);
    glassBack.fillPoints(bowlPoints, true);

    // Geometry mask matching the exact curved hollow bowl interior
    const maskShape = scene.make.graphics({ x: 0, y: 0, add: false });
    maskShape.fillStyle(0xffffff);
    maskShape.fillPoints(bowlPoints, true);
    const bowlMask = maskShape.createGeometryMask();

    // Liquid & target band layer clipped cleanly to the curved teacup bowl
    const liquidGfx = scene.add.graphics().setDepth(12);
    liquidGfx.setMask(bowlMask);

    // Tea stream layer (pours from spout tip cleanly down behind the teacup's front rim)
    const streamGfx = scene.add.graphics().setDepth(14);

    // Hollow papercraft teacup frame + saucer on top so cream paper walls frame the tea seamlessly
    scene.add
      .image(cupSpriteX, cupSpriteY, TEACUP_KEY)
      .setDisplaySize(cupSpriteW, cupSpriteH)
      .setDepth(16);

    const drawCup = (pouring, tiltNorm) => {
      liquidGfx.clear();
      streamGfx.clear();

      // ONLY the green target band inside the glass bowl — no extra cap line or side ticks
      const bandTopY = bowlBottomY - targetMax * bowlH;
      const bandH = (targetMax - targetMin) * bowlH;
      const inBand = fill >= targetMin && fill <= targetMax;
      liquidGfx.fillStyle(inBand ? PAPER_PALETTE.sage : PAPER_PALETTE.teal, inBand ? 0.46 : 0.28);
      liquidGfx.fillRect(bowlLeftX, bandTopY, bowlW, bandH);

      // Amber tea fill rising seamlessly inside the curved glass bowl
      const teaH = Math.max(0, Math.min(1.05, fill)) * bowlH;
      const teaTopY = bowlBottomY - teaH;
      liquidGfx.fillStyle(0xc8742b, 0.94);
      liquidGfx.fillRect(bowlLeftX, teaTopY, bowlW, teaH + 4);

      // Warm foam highlight on tea surface
      if (teaH > 5) {
        liquidGfx.fillStyle(0xe8a85a, 0.80);
        liquidGfx.fillRect(bowlLeftX, teaTopY, bowlW, 4);
      }

      // Variable-thickness tea stream emerging from the exact rotated spout tip
      if (pouring) {
        const rad = (kettle.angle * Math.PI) / 180;
        const localSpoutX = -0.465 * kettleW;
        const localSpoutY = -0.205 * kettleH;
        const spoutX = kettleX + localSpoutX * Math.cos(rad) - localSpoutY * Math.sin(rad);
        const spoutY = kettleY + localSpoutX * Math.sin(rad) + localSpoutY * Math.cos(rad);
        // Thin trickle on gentle tilt (3.5px) -> thick rushing stream on steep tilt (21.5px)
        const streamW = 3.5 + tiltNorm * 18;
        const streamH = Math.max(14, teaTopY - spoutY + 10);
        streamGfx.fillStyle(0xc8742b, 0.94);
        streamGfx.fillRoundedRect(spoutX - streamW / 2, spoutY, streamW, streamH, streamW / 2);
        streamGfx.fillStyle(0xe8a85a, 0.55);
        streamGfx.fillRoundedRect(
          spoutX - streamW * 0.22,
          spoutY + 3,
          Math.max(1.5, streamW * 0.28),
          Math.max(8, streamH - 6),
          2
        );
      }
    };

    drawCup(false, 0);

    return {
      update(dt) {
        if (outcome) return;
        // Only pour when tilting phone to the LEFT (negative smoothAngle)
        const angle = sdk.sensors.smoothAngle;
        const leftTilt = Math.max(0, -angle);
        const clampedDeg = Math.min(82, leftTilt);
        // Realistic non-linear pouring curve across 10°..80°:
        // gentle tilt = delicate slow trickle; steep tilt = heavy gushing dump (~40x faster)
        const tiltNorm = Math.max(0, Math.min(1, (clampedDeg - 10) / 70));
        const pouring = tiltNorm > 0.02;
        const flowNorm = pouring ? 0.10 * tiltNorm + 2.10 * tiltNorm * tiltNorm : 0;

        // Visually tip the kettle left up to -78° (slight upright sway if tilted right)
        kettle.setAngle(angle < 0 ? -clampedDeg * 0.95 : Math.min(10, angle * 0.25));

        if (pouring) {
          fill += flowNorm * diff.pourSpeed * dt;
          pourTickAcc += dt * (0.6 + tiltNorm * 1.6);
          if (pourTickAcc >= 0.14) {
            pourTickAcc = 0;
            sdk.sfx.play('ratchet');
          }
          // Immediately fail the instant tea crosses above the top edge of the green band!
          if (fill > targetMax + 0.012) {
            outcome = 'lose';
            drawCup(true, tiltNorm);
            sdk.juice.shake(170, 0.01);
            sdk.lose(260);
            return;
          }
        }

        drawCup(pouring, tiltNorm);
      },
      evaluateTimeout() {
        return fill >= targetMin && fill <= targetMax + 0.012;
      },
      onOutcome(won) {
        outcome = won ? 'win' : 'lose';
        if (won) {
          kettle.setAngle(0);
          drawCup(false, 0);
          for (let i = 0; i < 3; i++) {
            const heart = scene.add
              .text(cupX + (i - 1) * 26, cupTopY - 12, '♥', {
                fontFamily: '"Trebuchet MS", "Arial Black", sans-serif',
                fontSize: '26px',
                color: PAPER_PALETTE.coralCss,
              })
              .setOrigin(0.5)
              .setDepth(45);
            scene.tweens.add({
              targets: heart,
              y: cupTopY - 76 - i * 12,
              alpha: 0.95,
              duration: 460,
              delay: i * 70,
              ease: 'Cubic.easeOut',
            });
          }
          const stamp = scene.add
            .text(CX, 200, 'COZY!', {
              fontFamily: '"Trebuchet MS", "Arial Black", sans-serif',
              fontSize: '30px',
              fontStyle: 'bold',
              color: PAPER_PALETTE.tealDarkCss,
            })
            .setOrigin(0.5)
            .setDepth(45);
          sdk.juice.pop(stamp, { scaleMult: 1.2, duration: 220 });
          sdk.juice.confetti(cupX, cupTopY, { count: 22 });
        } else {
          const failLabel = fill > targetMax + 0.012 ? 'TOO MUCH!' : 'TOO LITTLE!';
          const oops = scene.add
            .text(cupX, cupTopY - 24, failLabel, {
              fontFamily: '"Trebuchet MS", "Arial Black", sans-serif',
              fontSize: '24px',
              fontStyle: 'bold',
              color: PAPER_PALETTE.coralCss,
            })
            .setOrigin(0.5)
            .setDepth(45);
          sdk.juice.pop(oops, { scaleMult: 1.15, duration: 180 });
        }
      },
    };
  },
};
