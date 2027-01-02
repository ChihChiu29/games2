// Chapter 1 Microgame: "SLICE CAKE!"
// Control: SLICE (swipe along dotted cut-line(s) to slice the afternoon papercraft cake).

import { PAPER_PALETTE } from '../../../core/paper_kit.js';
import { pointToSegmentDist, segmentsIntersect } from '../../../core/gesture_input.js';
import slicePlateUrl from '../../../assets/sprites/slice_plate.png';
import sliceCakeLeftUrl from '../../../assets/sprites/slice_cake_left.png';
import sliceCakeRightUrl from '../../../assets/sprites/slice_cake_right.png';

const W = 390;
const H = 694;
const CX = W / 2;
const CY = 376;
const CAKE_R = 104;

function getDifficulty(level = 1) {
  if (level <= 2) {
    return { tier: 1, cutsNeeded: 1, angled: false, durationSec: 4.4 };
  }
  if (level <= 5) {
    return { tier: 2, cutsNeeded: 1, angled: true, durationSec: 4.0 };
  }
  return { tier: 3, cutsNeeded: 2, angled: true, durationSec: 4.2 };
}

function buildCutLine(angleRad) {
  const span = CAKE_R + 30;
  const dx = Math.cos(angleRad);
  const dy = Math.sin(angleRad);
  // Perpendicular chord through the cake center to verify the swipe actually crosses the cut line
  const px = -dy;
  const py = dx;
  return {
    angleRad,
    x1: CX - dx * span,
    y1: CY - dy * span,
    x2: CX + dx * span,
    y2: CY + dy * span,
    // Two gate segments along the line so the player must slice across the cake, not just poke the center
    gateA: { ax: CX - dx * 52 - px * 26, ay: CY - dy * 52 - py * 26, bx: CX - dx * 52 + px * 26, by: CY - dy * 52 + py * 26 },
    gateB: { ax: CX + dx * 52 - px * 26, ay: CY + dy * 52 - py * 26, bx: CX + dx * 52 + px * 26, by: CY + dy * 52 + py * 26 },
    hitA: false,
    hitB: false,
    sliced: false,
  };
}

export default {
  id: 'slice_cake',
  title: 'Slice Cake!',
  prompt: 'SLICE CAKE!',
  control: 'slice',
  durationSec: 4.4,
  usesMatter: false,
  winOnTimeout: false,
  showHills: false,
  getDifficulty,

  preload(scene) {
    if (!scene.textures.exists('slice_plate_sprite')) {
      scene.load.image('slice_plate_sprite', slicePlateUrl);
    }
    if (!scene.textures.exists('slice_cake_left_sprite')) {
      scene.load.image('slice_cake_left_sprite', sliceCakeLeftUrl);
    }
    if (!scene.textures.exists('slice_cake_right_sprite')) {
      scene.load.image('slice_cake_right_sprite', sliceCakeRightUrl);
    }
  },

  createLogic(scene, sdk) {
    const diff = getDifficulty(sdk.level);
    let outcome = null;

    // 1. Style #1 papercraft scalloped doily plate
    scene.add.image(CX, CY, 'slice_plate_sprite').setDisplaySize(296, 296).setDepth(5);

    // Pick randomized base cut angle
    const baseAngle = diff.angled
      ? ((Math.random() < 0.5 ? 1 : -1) * (25 + Math.random() * 40) * Math.PI) / 180
      : (Math.random() < 0.5 ? 0 : Math.PI / 2);

    const cuts = [buildCutLine(baseAngle)];
    if (diff.cutsNeeded >= 2) {
      cuts.push(buildCutLine(baseAngle + Math.PI / 2));
    }

    // 2. Style #1 top-down layered papercraft strawberry cake halves aligned with primary cut line
    const cakeRot = baseAngle - Math.PI / 2;
    const leftHalf = scene.add.image(CX, CY, 'slice_cake_left_sprite').setDisplaySize(296, 296).setRotation(cakeRot).setDepth(12);
    const rightHalf = scene.add.image(CX, CY, 'slice_cake_right_sprite').setDisplaySize(296, 296).setRotation(cakeRot).setDepth(12);

    const guideGfx = scene.add.graphics().setDepth(24);
    const slashMarksGfx = scene.add.graphics().setDepth(22);
    let pulseT = 0;

    const drawGuides = () => {
      guideGfx.clear();
      const pulse = 0.72 + Math.sin(pulseT * 7) * 0.25;
      for (const cut of cuts) {
        if (cut.sliced) continue;
        // Draw crisp dashed coral guide line
        const steps = 11;
        for (let i = 0; i < steps; i++) {
          const t0 = i / steps;
          const t1 = (i + 0.55) / steps;
          const ax = cut.x1 + (cut.x2 - cut.x1) * t0;
          const ay = cut.y1 + (cut.y2 - cut.y1) * t0;
          const bx = cut.x1 + (cut.x2 - cut.x1) * t1;
          const by = cut.y1 + (cut.y2 - cut.y1) * t1;
          guideGfx.lineStyle(5, PAPER_PALETTE.coral, pulse);
          guideGfx.beginPath();
          guideGfx.moveTo(ax, ay);
          guideGfx.lineTo(bx, by);
          guideGfx.strokePath();
        }
        // Little paper scissors/arrow dots at ends
        guideGfx.fillStyle(PAPER_PALETTE.coral, pulse);
        guideGfx.fillCircle(cut.x1, cut.y1, 7);
        guideGfx.fillCircle(cut.x2, cut.y2, 7);
      }
    };

    drawGuides();

    sdk.gestures.onSlice(({ x1, y1, x2, y2 }) => {
      if (outcome) return;
      for (const cut of cuts) {
        if (cut.sliced) continue;
        const distA = pointToSegmentDist(x2, y2, cut.x1, cut.y1, cut.x2, cut.y2);
        if (distA > 44) continue;
        if (
          segmentsIntersect(x1, y1, x2, y2, cut.gateA.ax, cut.gateA.ay, cut.gateA.bx, cut.gateA.by) ||
          pointToSegmentDist((cut.gateA.ax + cut.gateA.bx) * 0.5, (cut.gateA.ay + cut.gateA.by) * 0.5, x1, y1, x2, y2) < 34
        ) {
          cut.hitA = true;
        }
        if (
          segmentsIntersect(x1, y1, x2, y2, cut.gateB.ax, cut.gateB.ay, cut.gateB.bx, cut.gateB.by) ||
          pointToSegmentDist((cut.gateB.ax + cut.gateB.bx) * 0.5, (cut.gateB.ay + cut.gateB.by) * 0.5, x1, y1, x2, y2) < 34
        ) {
          cut.hitB = true;
        }

        if (cut.hitA && cut.hitB) {
          cut.sliced = true;
          sdk.sfx.play('paper');
          sdk.juice.shake(80, 0.005);
          // Crisp cream seam mark across cut
          slashMarksGfx.lineStyle(5, PAPER_PALETTE.creamLight, 0.95);
          slashMarksGfx.beginPath();
          slashMarksGfx.moveTo(cut.x1, cut.y1);
          slashMarksGfx.lineTo(cut.x2, cut.y2);
          slashMarksGfx.strokePath();
          sdk.juice.confetti(CX, CY, { count: 10 });

          if (cuts.every((c) => c.sliced)) {
            outcome = 'win';
            sdk.win(620);
          }
        }
      }
    });

    return {
      update(dt) {
        if (outcome) return;
        pulseT += dt;
        drawGuides();
      },
      onOutcome(won) {
        outcome = won ? 'win' : 'lose';
        guideGfx.clear();
        if (won) {
          // Separate cake halves perpendicular to primary cut line
          const nx = -Math.sin(baseAngle);
          const ny = Math.cos(baseAngle);
          scene.tweens.add({
            targets: leftHalf,
            x: CX - nx * 18,
            y: CY - ny * 18,
            duration: 280,
            ease: 'Back.easeOut',
          });
          scene.tweens.add({
            targets: rightHalf,
            x: CX + nx * 18,
            y: CY + ny * 18,
            duration: 280,
            ease: 'Back.easeOut',
          });
          const stamp = scene.add
            .text(CX, CY - 134, 'YUM!', {
              fontFamily: '"Trebuchet MS", "Arial Black", sans-serif',
              fontSize: '30px',
              fontStyle: 'bold',
              color: PAPER_PALETTE.coralCss,
            })
            .setOrigin(0.5)
            .setDepth(45)
            .setScale(0.3);
          scene.tweens.add({
            targets: stamp,
            scaleX: 1,
            scaleY: 1,
            angle: -6,
            duration: 240,
            ease: 'Back.easeOut',
          });
          sdk.juice.confetti(CX, CY - 20, { count: 22 });
        } else {
          sdk.juice.shake(150, 0.008);
        }
      },
    };
  },
};
