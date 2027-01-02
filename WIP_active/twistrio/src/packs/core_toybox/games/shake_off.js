// Chapter 1 Microgame: "SHAKE OFF!"
// Control: TWIST / FLICK (rapidly wiggle the phone to shake sticky paper lint & yarn fuzz off Cato's hoodie!).

import { PAPER_PALETTE } from '../../../core/paper_kit.js';
import catoHappyUrl from '../../../assets/sprites/cato_happy.png';
import shakeFuzzUrl from '../../../assets/sprites/shake_fuzz.png';

const W = 390;
const H = 694;
const CX = W / 2;
const CY = 404;

function getDifficulty(level = 1) {
  if (level <= 2) {
    return { tier: 1, fuzzCount: 6, shakeThreshold: 95, durationSec: 4.5 };
  }
  if (level <= 5) {
    return { tier: 2, fuzzCount: 9, shakeThreshold: 115, durationSec: 4.5 };
  }
  return { tier: 3, fuzzCount: 12, shakeThreshold: 130, durationSec: 4.6 };
}

export default {
  id: 'shake_off',
  title: 'Shake Off!',
  prompt: 'SHAKE OFF!',
  control: 'twist',
  durationSec: 4.5,
  usesMatter: false,
  winOnTimeout: false,
  showHills: false,
  getDifficulty,

  preload(scene) {
    if (!scene.textures.exists('cato_happy_sprite')) {
      scene.load.image('cato_happy_sprite', catoHappyUrl);
    }
    if (!scene.textures.exists('shake_fuzz_sprite')) {
      scene.load.image('shake_fuzz_sprite', shakeFuzzUrl);
    }
  },

  createLogic(scene, sdk) {
    const diff = getDifficulty(sdk.level);
    let outcome = null;
    let shakeEnergy = 0;
    let lastAngle = sdk.sensors.smoothAngle;

    // 1. Cato cutout centered on stage
    const cato = scene.add.image(CX, CY, 'cato_happy_sprite').setDisplaySize(230, 206).setDepth(12);

    // 2. Style #1 papercraft wool/fur lint tufts (260x245)
    const tufts = [];
    for (let i = 0; i < diff.fuzzCount; i++) {
      const ox = (Math.random() - 0.5) * 144;
      const oy = (Math.random() - 0.5) * 124;
      const sz = 44 + Math.random() * 14;
      const sprite = scene.add
        .image(CX + ox, CY + oy, 'shake_fuzz_sprite')
        .setDisplaySize(sz, Math.round(sz * 0.94))
        .setRotation(Math.random() * Math.PI * 2)
        .setDepth(22);
      tufts.push({ sprite, ox, oy, detached: false });
    }

    const flingNextTuft = (dirSign) => {
      const next = tufts.find((t) => !t.detached);
      if (!next) return;
      next.detached = true;
      sdk.sfx.play('paper');
      scene.tweens.add({
        targets: next.sprite,
        x: next.sprite.x + dirSign * (150 + Math.random() * 90),
        y: next.sprite.y - 60 + Math.random() * 140,
        angle: dirSign * (240 + Math.random() * 180),
        alpha: 0,
        duration: 340,
        ease: 'Cubic.easeOut',
        onComplete: () => next.sprite.destroy(),
      });

      if (tufts.every((t) => t.detached)) {
        outcome = 'win';
        sdk.win(640);
      }
    };

    return {
      update(dt) {
        if (outcome) return;
        const curAngle = sdk.sensors.smoothAngle;
        const angVel = Math.abs(sdk.sensors.angularVel || (curAngle - lastAngle) / Math.max(0.008, dt));
        const dirSign = curAngle >= lastAngle ? 1 : -1;
        lastAngle = curAngle;

        // Visual tilt of Cato & attached tufts
        const clamped = Math.max(-22, Math.min(22, curAngle * 0.7));
        cato.setAngle(clamped);
        const rad = (clamped * Math.PI) / 180;
        for (const t of tufts) {
          if (t.detached) continue;
          const rx = t.ox * Math.cos(rad) - t.oy * Math.sin(rad);
          const ry = t.ox * Math.sin(rad) + t.oy * Math.cos(rad);
          t.sprite.setPosition(CX + rx, CY + ry);
        }

        if (sdk.sensors.consumeFlick()) {
          flingNextTuft(dirSign);
          flingNextTuft(-dirSign);
          return;
        }

        if (angVel >= diff.shakeThreshold) {
          shakeEnergy += angVel * dt;
          if (shakeEnergy >= 34) {
            shakeEnergy = 0;
            flingNextTuft(dirSign);
          }
        }
      },
      onOutcome(won) {
        outcome = won ? 'win' : 'lose';
        cato.setAngle(0);
        if (won) {
          sdk.juice.pop(cato, { scaleMult: 1.15, duration: 240 });
          const stamp = scene.add
            .text(CX, 232, 'SPARKLY!', {
              fontFamily: '"Trebuchet MS", "Arial Black", sans-serif',
              fontSize: '30px',
              fontStyle: 'bold',
              color: PAPER_PALETTE.tealDarkCss,
            })
            .setOrigin(0.5)
            .setDepth(45);
          sdk.juice.pop(stamp, { scaleMult: 1.2, duration: 220 });
          sdk.juice.confetti(CX, CY - 40, { count: 26 });
        } else {
          sdk.juice.shake(150, 0.008);
        }
      },
    };
  },
};
