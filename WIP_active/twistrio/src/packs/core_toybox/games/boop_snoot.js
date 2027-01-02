// Chapter 1 Microgame: "BOOP SNOOT!"
// Control: TAP (tap Fatty's head when he peeks out of random cardboard boxes; avoid yarn-ball decoys!).

import { PAPER_PALETTE } from '../../../core/paper_kit.js';
import { distanceBetween } from '../../../core/gesture_input.js';
import fattyAwakeUrl from '../../../assets/sprites/fatty_awake.png';
import boopBoxUrl from '../../../assets/sprites/boop_cardboard_box.png';
import boopYarnUrl from '../../../assets/sprites/boop_yarn_ball.png';

const W = 390;
const H = 694;
const CX = W / 2;

function getDifficulty(level = 1) {
  if (level <= 2) {
    return { tier: 1, boxes: 3, targetBoops: 2, showSec: 1.25, decoyChance: 0, durationSec: 4.6 };
  }
  if (level <= 5) {
    return { tier: 2, boxes: 4, targetBoops: 3, showSec: 0.98, decoyChance: 0.28, durationSec: 4.8 };
  }
  return { tier: 3, boxes: 4, targetBoops: 4, showSec: 0.82, decoyChance: 0.36, durationSec: 5.0 };
}

export default {
  id: 'boop_snoot',
  title: 'Boop Snoot!',
  prompt: 'BOOP SNOOT!',
  control: 'tap',
  durationSec: 4.6,
  usesMatter: false,
  winOnTimeout: false,
  showHills: false,
  getDifficulty,

  preload(scene) {
    if (!scene.textures.exists('fatty_awake_sprite')) {
      scene.load.image('fatty_awake_sprite', fattyAwakeUrl);
    }
    if (!scene.textures.exists('boop_cardboard_box_sprite')) {
      scene.load.image('boop_cardboard_box_sprite', boopBoxUrl);
    }
    if (!scene.textures.exists('boop_yarn_ball_sprite')) {
      scene.load.image('boop_yarn_ball_sprite', boopYarnUrl);
    }
  },

  createLogic(scene, sdk) {
    const diff = getDifficulty(sdk.level);
    let outcome = null;
    let boops = 0;

    // Arrange 3 or 4 Style #1 corrugated cardboard boxes cleanly
    const positions =
      diff.boxes === 3
        ? [
            { x: CX, y: 324 },
            { x: 108, y: 492 },
            { x: 282, y: 492 },
          ]
        : [
            { x: 108, y: 324 },
            { x: 282, y: 324 },
            { x: 108, y: 500 },
            { x: 282, y: 500 },
          ];

    const slots = positions.map((pos, idx) => {
      const fatty = scene.add
        .image(pos.x, pos.y + 8, 'fatty_awake_sprite')
        .setDisplaySize(96, 86)
        .setDepth(14)
        .setAlpha(0);

      const decoy = scene.add
        .image(pos.x, pos.y + 8, 'boop_yarn_ball_sprite')
        .setDisplaySize(70, 66)
        .setDepth(14)
        .setAlpha(0);

      const box = scene.add
        .image(pos.x, pos.y + 22, 'boop_cardboard_box_sprite')
        .setDisplaySize(142, 93)
        .setDepth(20);

      return {
        idx,
        x: pos.x,
        y: pos.y,
        fatty,
        decoy,
        box,
        state: 'empty', // 'empty' | 'fatty' | 'decoy'
        timer: 0,
      };
    });

    // Progress pips at top
    const pipGfx = scene.add.graphics().setDepth(35);
    const drawPips = () => {
      pipGfx.clear();
      const gap = 22;
      const startX = CX - ((diff.targetBoops - 1) * gap) / 2;
      for (let i = 0; i < diff.targetBoops; i++) {
        pipGfx.fillStyle(i < boops ? PAPER_PALETTE.coral : PAPER_PALETTE.creamDark, 1);
        pipGfx.fillCircle(startX + i * gap, 206, 7);
      }
    };
    drawPips();

    let lastFattyIdx = -1;
    let spawnCooldown = 0.08;

    const popSlot = (slot, kind) => {
      slot.state = kind;
      slot.timer = diff.showSec;
      const sprite = kind === 'fatty' ? slot.fatty : slot.decoy;
      sprite.setPosition(slot.x, slot.y + 12).setAlpha(1);
      scene.tweens.killTweensOf(sprite);
      scene.tweens.add({
        targets: sprite,
        y: slot.y - 38,
        duration: 130,
        ease: 'Back.easeOut',
      });
    };

    const hideSlot = (slot) => {
      const sprite = slot.state === 'fatty' ? slot.fatty : slot.decoy;
      slot.state = 'empty';
      slot.timer = 0;
      scene.tweens.killTweensOf(sprite);
      scene.tweens.add({
        targets: sprite,
        y: slot.y + 14,
        alpha: 0,
        duration: 110,
        ease: 'Cubic.easeIn',
      });
    };

    const spawnNext = () => {
      const candidates = slots.filter((s) => s.state === 'empty' && s.idx !== lastFattyIdx);
      const pool = candidates.length > 0 ? candidates : slots.filter((s) => s.state === 'empty');
      if (pool.length === 0) return;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      lastFattyIdx = pick.idx;
      popSlot(pick, 'fatty');

      // Optional simultaneous decoy in another empty box
      if (diff.decoyChance > 0 && Math.random() < diff.decoyChance) {
        const others = slots.filter((s) => s.state === 'empty' && s.idx !== pick.idx);
        if (others.length > 0) {
          popSlot(others[Math.floor(Math.random() * others.length)], 'decoy');
        }
      }
    };

    // Start immediately with Fatty peeking so the player can read the board during 3-2-1!
    spawnNext();

    sdk.gestures.onTap(({ x, y }) => {
      if (outcome) return;
      sdk.gestures.spawnTapRing(x, y, PAPER_PALETTE.coral);

      for (const s of slots) {
        if (s.state === 'empty') continue;
        const d = distanceBetween(x, y, s.x, s.y - 32);
        if (d <= 62) {
          if (s.state === 'decoy') {
            outcome = 'lose';
            sdk.juice.shake(160, 0.01);
            sdk.lose(280);
            return;
          }
          // Hit Fatty!
          boops += 1;
          drawPips();
          sdk.sfx.play('click');
          sdk.juice.confetti(s.x, s.y - 44, { count: 9 });
          const tag = scene.add
            .text(s.x, s.y - 76, 'BOOP!', {
              fontFamily: '"Trebuchet MS", "Arial Black", sans-serif',
              fontSize: '18px',
              fontStyle: 'bold',
              color: PAPER_PALETTE.coralCss,
            })
            .setOrigin(0.5)
            .setDepth(44);
          scene.tweens.add({
            targets: tag,
            y: s.y - 102,
            alpha: 0,
            duration: 320,
            onComplete: () => tag.destroy(),
          });

          if (boops >= diff.targetBoops) {
            outcome = 'win';
            sdk.win(640);
            return;
          }
          hideSlot(s);
          spawnCooldown = 0.14;
          return;
        }
      }
    });

    return {
      update(dt) {
        if (outcome) return;
        let hasFatty = false;
        for (const s of slots) {
          if (s.state === 'empty') continue;
          if (s.state === 'fatty') hasFatty = true;
          s.timer -= dt;
          if (s.timer <= 0) {
            hideSlot(s);
          }
        }
        if (!hasFatty) {
          spawnCooldown -= dt;
          if (spawnCooldown <= 0) {
            spawnNext();
            spawnCooldown = 0.18;
          }
        }
      },
      onOutcome(won) {
        outcome = won ? 'win' : 'lose';
        if (won) {
          const winnerSlot = slots[Math.max(0, lastFattyIdx)];
          winnerSlot.fatty.setPosition(winnerSlot.x, winnerSlot.y - 42).setAlpha(1);
          sdk.juice.pop(winnerSlot.fatty, { scaleMult: 1.18, duration: 240 });
          const heart = scene.add
            .text(winnerSlot.x, winnerSlot.y - 98, '♥', {
              fontFamily: '"Trebuchet MS", "Arial Black", sans-serif',
              fontSize: '36px',
              color: PAPER_PALETTE.coralCss,
            })
            .setOrigin(0.5)
            .setDepth(46);
          scene.tweens.add({
            targets: heart,
            y: winnerSlot.y - 134,
            scaleX: 1.3,
            scaleY: 1.3,
            duration: 400,
            ease: 'Back.easeOut',
          });
          sdk.juice.confetti(winnerSlot.x, winnerSlot.y - 60, { count: 24 });
        } else {
          sdk.juice.shake(150, 0.008);
        }
      },
    };
  },
};
