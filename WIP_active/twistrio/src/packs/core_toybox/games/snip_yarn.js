// Chapter 1 Microgame: "SNIP YARN!"
// Control: SLICE (slash the taut coral/mustard yarn strings before the potted plant topples; avoid teal vines!).

import { PAPER_PALETTE } from '../../../core/paper_kit.js';
import { segmentsIntersect } from '../../../core/gesture_input.js';
import fattySleepUrl from '../../../assets/sprites/fatty_sleep.png';
import yarnShelfPlantUrl from '../../../assets/sprites/yarn_shelf_plant.png';

const W = 390;
const H = 694;
const CX = W / 2;

function getDifficulty(level = 1) {
  if (level <= 2) {
    return { tier: 1, targets: 2, decoys: 0, swayAmp: 0, durationSec: 4.3 };
  }
  if (level <= 5) {
    return { tier: 2, targets: 3, decoys: 1, swayAmp: 6, durationSec: 4.0 };
  }
  return { tier: 3, targets: 4, decoys: 2, swayAmp: 12, durationSec: 4.0 };
}

export default {
  id: 'snip_yarn',
  title: 'Snip Yarn!',
  prompt: 'SNIP YARN!',
  control: 'slice',
  durationSec: 4.3,
  usesMatter: false,
  winOnTimeout: false,
  showHills: false,
  getDifficulty,

  preload(scene) {
    if (!scene.textures.exists('fatty_sleep_sprite')) {
      scene.load.image('fatty_sleep_sprite', fattySleepUrl);
    }
    if (!scene.textures.exists('yarn_shelf_plant_sprite')) {
      scene.load.image('yarn_shelf_plant_sprite', yarnShelfPlantUrl);
    }
  },

  createLogic(scene, sdk) {
    const diff = getDifficulty(sdk.level);
    let outcome = null;
    let timeAcc = 0;

    // 1. Style #1 papercraft cardboard wall shelf + potted monstera plant (440x394 -> 224x200)
    const shelf = scene.add.image(CX, 214, 'yarn_shelf_plant_sprite').setDisplaySize(224, 200).setDepth(10);

    // 2. Fatty lounging below with a yarn ball
    const fatty = scene.add.image(CX, 540, 'fatty_sleep_sprite').setDisplaySize(164, 118).setDepth(12);

    // 3. Build randomized dangling yarn strings between shelf (y=252) and Fatty (y=490)
    const totalStrings = diff.targets + diff.decoys;
    const slots = [];
    const spanW = Math.min(250, 72 * (totalStrings - 1));
    const startX = CX - spanW / 2;
    for (let i = 0; i < totalStrings; i++) {
      slots.push(totalStrings === 1 ? CX : startX + (spanW * i) / (totalStrings - 1));
    }

    // Shuffle which slots are targets vs teal decoys
    const types = [
      ...Array(diff.targets).fill('target'),
      ...Array(diff.decoys).fill('decoy'),
    ];
    for (let i = types.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [types[i], types[j]] = [types[j], types[i]];
    }

    const strings = slots.map((baseX, idx) => ({
      baseX,
      topX: baseX + (Math.random() - 0.5) * 20,
      topY: 256,
      botX: CX + (baseX - CX) * 0.65,
      botY: 486,
      isDecoy: types[idx] === 'decoy',
      color:
        types[idx] === 'decoy'
          ? PAPER_PALETTE.teal
          : idx % 2 === 0
            ? PAPER_PALETTE.coral
            : PAPER_PALETTE.mustard,
      phase: Math.random() * Math.PI * 2,
      cut: false,
      curlProgress: 0,
    }));

    // Subtle legend chip if decoys exist
    if (diff.decoys > 0) {
      scene.add
        .text(CX, 152, 'SNIP RED/GOLD • SKIP TEAL!', {
          fontFamily: '"Trebuchet MS", "Arial Black", sans-serif',
          fontSize: '12px',
          fontStyle: 'bold',
          color: PAPER_PALETTE.tealDarkCss,
        })
        .setOrigin(0.5)
        .setDepth(20);
    }

    const yarnGfx = scene.add.graphics().setDepth(18);

    const getEndpoints = (s) => {
      const sway = Math.sin(timeAcc * 4.2 + s.phase) * diff.swayAmp;
      return {
        x1: s.topX,
        y1: s.topY,
        x2: s.botX + sway,
        y2: s.botY,
      };
    };

    const drawStrings = () => {
      yarnGfx.clear();
      for (const s of strings) {
        const { x1, y1, x2, y2 } = getEndpoints(s);
        if (!s.cut) {
          // Soft drop shadow
          yarnGfx.lineStyle(9, PAPER_PALETTE.ink, 0.14);
          yarnGfx.beginPath();
          yarnGfx.moveTo(x1 + 3, y1 + 4);
          yarnGfx.lineTo(x2 + 3, y2 + 4);
          yarnGfx.strokePath();

          // Main yarn strand
          yarnGfx.lineStyle(s.isDecoy ? 7 : 8, s.color, 1);
          yarnGfx.beginPath();
          yarnGfx.moveTo(x1, y1);
          yarnGfx.lineTo(x2, y2);
          yarnGfx.strokePath();

          // Cute brass knot / bead midpoint on target strings
          const mx = (x1 + x2) * 0.5;
          const my = (y1 + y2) * 0.5;
          if (!s.isDecoy) {
            yarnGfx.fillStyle(PAPER_PALETTE.creamLight, 0.95);
            yarnGfx.fillCircle(mx, my, 5);
          } else {
            // Tiny leaf marker on teal decoy vine
            yarnGfx.fillStyle(PAPER_PALETTE.sage, 1);
            yarnGfx.fillEllipse(mx + 8, my, 12, 6);
          }
        } else {
          // Curled retracted cut ends
          const remain = Math.max(0.12, 0.42 - s.curlProgress * 0.3);
          const tx = x1 + (x2 - x1) * remain;
          const ty = y1 + (y2 - y1) * remain;
          const bx = x2 + (x1 - x2) * remain;
          const by = y2 + (y1 - y2) * remain;
          yarnGfx.lineStyle(7, s.color, 0.85);
          yarnGfx.beginPath();
          yarnGfx.moveTo(x1, y1);
          yarnGfx.lineTo(tx, ty);
          yarnGfx.moveTo(x2, y2);
          yarnGfx.lineTo(bx, by);
          yarnGfx.strokePath();
        }
      }
    };

    drawStrings();

    sdk.gestures.onSlice(({ x1, y1, x2, y2 }) => {
      if (outcome) return;
      for (const s of strings) {
        if (s.cut) continue;
        const ep = getEndpoints(s);
        if (segmentsIntersect(x1, y1, x2, y2, ep.x1, ep.y1, ep.x2, ep.y2)) {
          s.cut = true;
          if (s.isDecoy) {
            outcome = 'lose';
            sdk.juice.shake(160, 0.01);
            sdk.lose(300);
            return;
          }
          sdk.sfx.play('paper');
          sdk.juice.confetti((ep.x1 + ep.x2) * 0.5, (ep.y1 + ep.y2) * 0.5, { count: 7 });
          if (strings.filter((it) => !it.isDecoy).every((it) => it.cut)) {
            outcome = 'win';
            sdk.win(620);
            return;
          }
        }
      }
    });

    return {
      update(dt) {
        timeAcc += dt;
        // Shelf wobbles slightly while target yarn strings are still pulling
        const remaining = strings.filter((s) => !s.isDecoy && !s.cut).length;
        shelf.setRotation(remaining > 0 ? Math.sin(timeAcc * 11) * 0.04 * remaining : 0);
        for (const s of strings) {
          if (s.cut && s.curlProgress < 1) {
            s.curlProgress = Math.min(1, s.curlProgress + dt * 4.5);
          }
        }
        drawStrings();
      },
      onOutcome(won) {
        outcome = won ? 'win' : 'lose';
        if (won) {
          shelf.setRotation(0);
          sdk.juice.pop(fatty, { scaleMult: 1.12, duration: 220 });
          const heart = scene.add
            .text(CX, 462, '♥', {
              fontFamily: '"Trebuchet MS", "Arial Black", sans-serif',
              fontSize: '36px',
              color: PAPER_PALETTE.coralCss,
            })
            .setOrigin(0.5)
            .setDepth(45);
          scene.tweens.add({
            targets: heart,
            y: 416,
            scaleX: 1.25,
            scaleY: 1.25,
            duration: 420,
            ease: 'Back.easeOut',
          });
          sdk.juice.confetti(CX, 370, { count: 22 });
        } else {
          scene.tweens.add({
            targets: shelf,
            angle: 18,
            y: 236,
            duration: 240,
            ease: 'Cubic.easeIn',
          });
        }
      },
    };
  },
};
