// Chapter 1 Microgame: "SQUISH BUBBLE!"
// Control: PINCH (pinch two fingers together on the drifting papercraft milk/soap bubbles to pop them!).

import { PAPER_PALETTE } from '../../../core/paper_kit.js';
import { distanceBetween } from '../../../core/gesture_input.js';
import catoHappyUrl from '../../../assets/sprites/cato_happy.png';
import squishBubbleUrl from '../../../assets/sprites/squish_bubble.png';

const W = 390;
const H = 694;
const CX = W / 2;

function getDifficulty(level = 1) {
  if (level <= 2) {
    return { tier: 1, count: 1, radius: 68, speed: 34, durationSec: 4.5 };
  }
  if (level <= 5) {
    return { tier: 2, count: 2, radius: 56, speed: 52, durationSec: 4.5 };
  }
  return { tier: 3, count: 3, radius: 48, speed: 68, durationSec: 4.6 };
}

export default {
  id: 'squish_bubble',
  title: 'Squish Bubble!',
  prompt: 'SQUISH BUBBLE!',
  control: 'pinch',
  durationSec: 4.5,
  usesMatter: false,
  winOnTimeout: false,
  showHills: true,
  getDifficulty,

  preload(scene) {
    if (!scene.textures.exists('cato_happy_sprite')) {
      scene.load.image('cato_happy_sprite', catoHappyUrl);
    }
    if (!scene.textures.exists('papercraft_bubble_sprite')) {
      scene.load.image('papercraft_bubble_sprite', squishBubbleUrl);
    }
  },

  createLogic(scene, sdk) {
    const diff = getDifficulty(sdk.level);
    let outcome = null;
    let timeAcc = 0;

    // 1. Spawn randomized drifting Style #1 papercraft soap bubbles
    const bubbles = [];
    for (let i = 0; i < diff.count; i++) {
      const angle = (i / diff.count) * Math.PI * 2 + Math.random() * 0.9;
      const spread = diff.count === 1 ? 0 : 72;
      const bx = Math.max(92, Math.min(W - 92, CX + Math.cos(angle) * spread + (Math.random() - 0.5) * 34));
      const by = Math.max(255, Math.min(505, 385 + Math.sin(angle) * spread + (Math.random() - 0.5) * 34));
      const vx = (Math.random() < 0.5 ? -1 : 1) * (diff.speed * (0.75 + Math.random() * 0.5));
      const vy = (Math.random() < 0.5 ? -1 : 1) * (diff.speed * (0.65 + Math.random() * 0.5));

      const sprite = scene.add
        .image(bx, by, 'papercraft_bubble_sprite')
        .setDisplaySize(diff.radius * 2, diff.radius * 2)
        .setDepth(20);

      bubbles.push({
        sprite,
        x: bx,
        y: by,
        vx,
        vy,
        r: diff.radius,
        squish: 0,
        popped: false,
        phase: Math.random() * Math.PI * 2,
      });
    }

    const hintGfx = scene.add.graphics().setDepth(25);

    const popBubble = (b) => {
      if (b.popped) return;
      b.popped = true;
      sdk.sfx.play('click');
      sdk.juice.confetti(b.x, b.y, { count: 14 });
      scene.tweens.add({
        targets: b.sprite,
        scaleX: b.sprite.scaleX * 1.45,
        scaleY: b.sprite.scaleY * 0.45,
        alpha: 0,
        duration: 140,
        ease: 'Cubic.easeOut',
        onComplete: () => b.sprite.destroy(),
      });

      if (bubbles.every((it) => it.popped)) {
        outcome = 'win';
        sdk.win(620);
      }
    };

    // 2-finger pinch handler
    sdk.gestures.onPinch(({ cx, cy, ratio, deltaDist }) => {
      if (outcome) return;
      if (deltaDist >= 0) return;

      // Find nearest unpopped bubble to pinch midpoint
      let best = null;
      let bestDist = Infinity;
      for (const b of bubbles) {
        if (b.popped) continue;
        const d = distanceBetween(cx, cy, b.x, b.y);
        if (d < bestDist) {
          bestDist = d;
          best = b;
        }
      }
      if (!best || bestDist > best.r + 120) return;

      best.squish = Math.min(1, best.squish + Math.abs(deltaDist) / 48);
      if (ratio <= 0.72 || best.squish >= 0.85) {
        popBubble(best);
      }
    });

    return {
      update(dt) {
        if (outcome) return;
        timeAcc += dt;
        hintGfx.clear();

        for (const b of bubbles) {
          if (b.popped) continue;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.x < 78 || b.x > W - 78) b.vx *= -1;
          if (b.y < 236 || b.y > 536) b.vy *= -1;
          b.x = Math.max(78, Math.min(W - 78, b.x));
          b.y = Math.max(236, Math.min(536, b.y));

          // Decay partial squish gently if fingers let go
          b.squish = Math.max(0, b.squish - dt * 1.4);

          const wobble = Math.sin(timeAcc * 5 + b.phase) * 0.04;
          const baseScale = (b.r * 2) / 160;
          const sx = baseScale * (1 - b.squish * 0.36 + wobble);
          const sy = baseScale * (1 + b.squish * 0.22 - wobble);
          b.sprite.setPosition(b.x, b.y).setScale(sx, sy);

          // Animated inward pinch chevrons around bubble
          const chevOff = b.r + 10 + Math.sin(timeAcc * 6) * 5;
          hintGfx.lineStyle(3.5, PAPER_PALETTE.tealDark, 0.72);
          // Left inward chevron `>`
          hintGfx.beginPath();
          hintGfx.moveTo(b.x - chevOff - 7, b.y - 7);
          hintGfx.lineTo(b.x - chevOff, b.y);
          hintGfx.lineTo(b.x - chevOff - 7, b.y + 7);
          // Right inward chevron `<`
          hintGfx.moveTo(b.x + chevOff + 7, b.y - 7);
          hintGfx.lineTo(b.x + chevOff, b.y);
          hintGfx.lineTo(b.x + chevOff + 7, b.y + 7);
          hintGfx.strokePath();
        }
      },
      onOutcome(won) {
        outcome = won ? 'win' : 'lose';
        hintGfx.clear();
        if (won) {
          const cato = scene.add
            .image(CX, 540, 'cato_happy_sprite')
            .setDisplaySize(148, 134)
            .setDepth(42)
            .setScale(0.3);
          scene.tweens.add({
            targets: cato,
            y: 472,
            scaleX: 148 / cato.width,
            scaleY: 134 / cato.height,
            duration: 280,
            ease: 'Back.easeOut',
          });
          const stamp = scene.add
            .text(CX, 326, 'POP!', {
              fontFamily: '"Trebuchet MS", "Arial Black", sans-serif',
              fontSize: '34px',
              fontStyle: 'bold',
              color: PAPER_PALETTE.tealDarkCss,
            })
            .setOrigin(0.5)
            .setDepth(45);
          sdk.juice.pop(stamp, { scaleMult: 1.25, duration: 220 });
          sdk.juice.confetti(CX, 360, { count: 24 });
        } else {
          sdk.juice.shake(150, 0.008);
        }
      },
    };
  },
};
