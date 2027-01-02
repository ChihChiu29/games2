// Chapter 1 Microgame: "SWAT FLY!"
// Control: TAP (swat buzzing paper flies circling Fatty's afternoon snack plate before time runs out!).

import { PAPER_PALETTE } from '../../../core/paper_kit.js';
import { distanceBetween } from '../../../core/gesture_input.js';
import treatPizzaUrl from '../../../assets/sprites/treat_pizza.png';
import treatBurgerUrl from '../../../assets/sprites/treat_burger.png';
import treatCakeUrl from '../../../assets/sprites/treat_cake.png';
import swatTableUrl from '../../../assets/sprites/swat_picnic_table.png';
import swatFlyUrl from '../../../assets/sprites/swat_fly_bug.png';
import swatSwatterUrl from '../../../assets/sprites/swat_fly_swatter.png';

const W = 390;
const H = 694;
const CX = W / 2;

const TREATS = [
  { key: 'treat_pizza_sprite', url: treatPizzaUrl },
  { key: 'treat_burger_sprite', url: treatBurgerUrl },
  { key: 'treat_cake_sprite', url: treatCakeUrl },
];

function getDifficulty(level = 1) {
  if (level <= 2) {
    return { tier: 1, count: 1, speed: 1.55, hitRadius: 56, durationSec: 4.3 };
  }
  if (level <= 5) {
    return { tier: 2, count: 2, speed: 2.0, hitRadius: 50, durationSec: 4.5 };
  }
  return { tier: 3, count: 3, speed: 2.35, hitRadius: 46, durationSec: 4.8 };
}

export default {
  id: 'swat_fly',
  title: 'Swat Fly!',
  prompt: 'SWAT FLY!',
  control: 'tap',
  durationSec: 4.3,
  usesMatter: false,
  winOnTimeout: false,
  showHills: false,
  getDifficulty,

  preload(scene) {
    for (const t of TREATS) {
      if (!scene.textures.exists(t.key)) {
        scene.load.image(t.key, t.url);
      }
    }
    if (!scene.textures.exists('swat_table_sprite')) {
      scene.load.image('swat_table_sprite', swatTableUrl);
    }
    if (!scene.textures.exists('papercraft_fly_sprite')) {
      scene.load.image('papercraft_fly_sprite', swatFlyUrl);
    }
    if (!scene.textures.exists('papercraft_swatter_sprite')) {
      scene.load.image('papercraft_swatter_sprite', swatSwatterUrl);
    }
  },

  createLogic(scene, sdk) {
    const diff = getDifficulty(sdk.level);
    let outcome = null;
    let timeAcc = 0;

    // 1. Style #1 papercraft picnic tabletop + gingham placemat (520x128 -> 376x93)
    scene.add.image(CX, 554, 'swat_table_sprite').setDisplaySize(376, 93).setDepth(8);

    const pickTreat = TREATS[Math.floor(Math.random() * TREATS.length)];
    const snack = scene.add.image(CX, 496, pickTreat.key).setDepth(12);
    const snackScale = 160 / Math.max(snack.width, snack.height);
    snack.setScale(snackScale);

    // 2. Spawn randomized buzzing Style #1 papercraft flies (280x181 -> 78x50)
    const flies = [];
    for (let i = 0; i < diff.count; i++) {
      const phase = Math.random() * Math.PI * 2 + (i * Math.PI * 2) / diff.count;
      const ampX = 88 + Math.random() * 44;
      const ampY = 66 + Math.random() * 34;
      const baseY = 300 + (Math.random() - 0.5) * 60;
      const freqX = diff.speed * (0.85 + Math.random() * 0.35);
      const freqY = diff.speed * (1.25 + Math.random() * 0.45);
      const x0 = CX + Math.cos(phase) * ampX;
      const y0 = baseY + Math.sin(phase * 1.4) * ampY;

      const sprite = scene.add.image(x0, y0, 'papercraft_fly_sprite').setDisplaySize(78, 50).setDepth(26);
      flies.push({
        sprite,
        x: x0,
        y: y0,
        baseY,
        ampX,
        ampY,
        freqX,
        freqY,
        phase,
        swatted: false,
      });
    }

    sdk.gestures.onTap(({ x, y }) => {
      if (outcome) return;
      sdk.sfx.play('paper');

      // Visual Style #1 papercraft swatter slap at tap point (156x340 -> 66x144, paddle centered near tap)
      const swatter = scene.add
        .image(x, y + 32, 'papercraft_swatter_sprite')
        .setDepth(35);
      const baseScale = 144 / swatter.height;
      swatter.setScale(baseScale * 1.15);
      scene.tweens.add({
        targets: swatter,
        scaleX: baseScale * 0.78,
        scaleY: baseScale * 0.78,
        alpha: 0,
        duration: 210,
        ease: 'Cubic.easeOut',
        onComplete: () => swatter.destroy(),
      });

      let hitAny = false;
      for (const f of flies) {
        if (f.swatted) continue;
        if (distanceBetween(x, y, f.x, f.y) <= diff.hitRadius) {
          f.swatted = true;
          hitAny = true;
          sdk.sfx.play('click');
          sdk.juice.confetti(f.x, f.y, { count: 10 });
          scene.tweens.add({
            targets: f.sprite,
            y: f.y + 180,
            angle: 540,
            alpha: 0,
            duration: 360,
            ease: 'Cubic.easeIn',
          });
        }
      }

      if (hitAny && flies.every((f) => f.swatted)) {
        outcome = 'win';
        sdk.win(620);
      }
    });

    return {
      update(dt) {
        if (outcome) return;
        timeAcc += dt;
        for (const f of flies) {
          if (f.swatted) continue;
          const prevX = f.x;
          f.x = CX + Math.sin(timeAcc * f.freqX + f.phase) * f.ampX;
          f.y = f.baseY + Math.sin(timeAcc * f.freqY + f.phase * 1.7) * f.ampY;
          f.sprite.setPosition(f.x, f.y);
          f.sprite.setRotation((f.x - prevX) * 0.06);
        }
      },
      onOutcome(won) {
        outcome = won ? 'win' : 'lose';
        if (won) {
          sdk.juice.pop(snack, { scaleMult: 1.15, duration: 220 });
          const stamp = scene.add
            .text(CX, 324, 'SAVED!', {
              fontFamily: '"Trebuchet MS", "Arial Black", sans-serif',
              fontSize: '32px',
              fontStyle: 'bold',
              color: PAPER_PALETTE.tealDarkCss,
            })
            .setOrigin(0.5)
            .setDepth(45);
          sdk.juice.pop(stamp, { scaleMult: 1.2, duration: 220 });
          sdk.juice.confetti(CX, 440, { count: 24 });
        } else {
          sdk.juice.shake(150, 0.008);
        }
      },
    };
  },
};
