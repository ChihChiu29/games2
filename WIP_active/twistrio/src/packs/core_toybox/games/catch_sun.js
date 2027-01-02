// Chapter 1 Microgame: "CATCH SUN!"
// Control: TWIST (rotate the potted papercraft sunflower into the moving window sunbeam until it blooms!).

import {
  PAPER_PALETTE,
  drawRadialProgressArc,
} from '../../../core/paper_kit.js';
import sunPotUrl from '../../../assets/sprites/catch_sun_pot.png';
import sunFlowerUrl from '../../../assets/sprites/catch_sun_flower.png';

const W = 390;
const H = 694;
const CX = W / 2;
const PIVOT_Y = 486;

function getDifficulty(level = 1) {
  if (level <= 2) {
    return { tier: 1, beamSpeed: 0.65, toleranceDeg: 25, chargeSec: 1.35, durationSec: 4.8 };
  }
  if (level <= 5) {
    return { tier: 2, beamSpeed: 1.05, toleranceDeg: 21, chargeSec: 1.5, durationSec: 4.8 };
  }
  return { tier: 3, beamSpeed: 1.45, toleranceDeg: 18, chargeSec: 1.65, durationSec: 5.0 };
}

export default {
  id: 'catch_sun',
  title: 'Catch Sun!',
  prompt: 'CATCH SUN!',
  control: 'twist',
  durationSec: 4.8,
  usesMatter: false,
  winOnTimeout: false,
  showHills: true,
  getDifficulty,

  preload(scene) {
    if (!scene.textures.exists('sun_pot_sprite')) {
      scene.load.image('sun_pot_sprite', sunPotUrl);
    }
    if (!scene.textures.exists('sun_flower_sprite')) {
      scene.load.image('sun_flower_sprite', sunFlowerUrl);
    }
  },

  createLogic(scene, sdk) {
    const diff = getDifficulty(sdk.level);
    let outcome = null;
    let timeAcc = 0;
    let charge = 0;

    // Randomize sunbeam starting phase & direction
    const phase0 = (Math.random() < 0.5 ? 1 : -1) * (0.55 + Math.random() * 0.7);
    const dir = Math.random() < 0.5 ? 1 : -1;

    // 1. Sunbeam graphics (behind flower)
    const beamGfx = scene.add.graphics().setDepth(10);

    // 2. Style #1 papercraft terracotta pot at bottom (340x311 -> 118x108)
    scene.add.image(CX, PIVOT_Y + 40, 'sun_pot_sprite').setDisplaySize(118, 108).setDepth(22);

    // 3. Style #1 papercraft smiling sunflower on stem anchored at brass pin (245x440 -> 134x240)
    const flower = scene.add
      .image(CX, PIVOT_Y, 'sun_flower_sprite')
      .setOrigin(0.5, 0.96)
      .setDisplaySize(134, 240)
      .setDepth(18);

    const gaugeGfx = scene.add.graphics().setDepth(32);

    const getBeamDeg = () => Math.sin(phase0 + timeAcc * diff.beamSpeed * dir) * 48;

    const drawSceneState = (beamDeg, flowerDeg, aligned) => {
      beamGfx.clear();
      const rad = ((beamDeg - 90) * Math.PI) / 180;
      const spread = (diff.toleranceDeg * Math.PI) / 180;
      const len = 360;

      // Golden sunbeam wedge from top arc into pivot
      beamGfx.fillStyle(PAPER_PALETTE.mustard, aligned ? 0.36 : 0.2);
      beamGfx.beginPath();
      beamGfx.moveTo(CX, PIVOT_Y);
      beamGfx.lineTo(CX + Math.cos(rad - spread * 0.72) * len, PIVOT_Y + Math.sin(rad - spread * 0.72) * len);
      beamGfx.lineTo(CX + Math.cos(rad + spread * 0.72) * len, PIVOT_Y + Math.sin(rad + spread * 0.72) * len);
      beamGfx.closePath();
      beamGfx.fillPath();

      // Sun disc along upper arc
      const sunX = CX + Math.cos(rad) * 260;
      const sunY = PIVOT_Y + Math.sin(rad) * 260;
      beamGfx.fillStyle(PAPER_PALETTE.mustard, 1);
      beamGfx.fillCircle(sunX, sunY, aligned ? 28 : 23);
      beamGfx.fillStyle(PAPER_PALETTE.creamLight, 0.7);
      beamGfx.fillCircle(sunX - 5, sunY - 5, 8);

      flower.setAngle(flowerDeg);

      // Bloom progress ring around flower head
      const headRad = ((flowerDeg - 90) * Math.PI) / 180;
      const hx = CX + Math.cos(headRad) * 138;
      const hy = PIVOT_Y + Math.sin(headRad) * 138;
      drawRadialProgressArc(gaugeGfx, hx, hy, 54, charge / diff.chargeSec, {
        color: aligned ? PAPER_PALETTE.coral : PAPER_PALETTE.sage,
        lineWidth: 6,
      });
    };

    drawSceneState(getBeamDeg(), 0, false);

    return {
      update(dt) {
        if (outcome) return;
        timeAcc += dt;
        const beamDeg = getBeamDeg();
        const flowerDeg = Math.max(-58, Math.min(58, sdk.sensors.smoothAngle * 1.15));
        const aligned = Math.abs(flowerDeg - beamDeg) <= diff.toleranceDeg;

        if (aligned) {
          charge += dt;
          if (charge >= diff.chargeSec) {
            outcome = 'win';
            drawSceneState(beamDeg, flowerDeg, true);
            sdk.win(640);
            return;
          }
        } else {
          charge = Math.max(0, charge - dt * 0.45);
        }

        drawSceneState(beamDeg, flowerDeg, aligned);
      },
      onOutcome(won) {
        outcome = won ? 'win' : 'lose';
        if (won) {
          sdk.juice.pop(flower, { scaleMult: 1.22, duration: 260 });
          const stamp = scene.add
            .text(CX, 224, 'BLOOM!', {
              fontFamily: '"Trebuchet MS", "Arial Black", sans-serif',
              fontSize: '32px',
              fontStyle: 'bold',
              color: PAPER_PALETTE.coralCss,
            })
            .setOrigin(0.5)
            .setDepth(45);
          sdk.juice.pop(stamp, { scaleMult: 1.2, duration: 220 });
          sdk.juice.confetti(CX, 340, { count: 26 });
        } else {
          sdk.juice.shake(150, 0.008);
        }
      },
    };
  },
};
