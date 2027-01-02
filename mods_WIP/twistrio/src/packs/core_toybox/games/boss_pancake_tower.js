// Chapter 1 BOSS: "PANCAKE TOWER!"
// Control: TWIST + TAP (Phase 1: tilt to catch falling papercraft pancakes on the skillet; Phase 2: TAP to flip onto Fatty's plate!).

import { PAPER_PALETTE } from '../../../core/paper_kit.js';
import fattyAwakeUrl from '../../../assets/sprites/fatty_awake.png';
import bossPancakeUrl from '../../../assets/sprites/boss_pancake.png';
import bossSkilletUrl from '../../../assets/sprites/boss_skillet.png';
import bossButterUrl from '../../../assets/sprites/boss_butter.png';

const W = 390;
const H = 694;
const CX = W / 2;

function getDifficulty(level = 1) {
  if (level <= 2) {
    return { tier: 1, targetStack: 3, fallSpeed: 195, maxMisses: 2, durationSec: 15.0 };
  }
  if (level <= 5) {
    return { tier: 2, targetStack: 4, fallSpeed: 235, maxMisses: 2, durationSec: 16.0 };
  }
  return { tier: 3, targetStack: 5, fallSpeed: 270, maxMisses: 2, durationSec: 17.0 };
}

export default {
  id: 'boss_pancake_tower',
  title: 'Boss: Pancake Tower!',
  prompt: 'BOSS: PANCAKE!',
  control: 'twist',
  isBoss: true,
  durationSec: 15.0,
  usesMatter: false,
  winOnTimeout: false,
  showHills: false,
  getDifficulty,

  preload(scene) {
    if (!scene.textures.exists('fatty_awake_sprite')) {
      scene.load.image('fatty_awake_sprite', fattyAwakeUrl);
    }
    if (!scene.textures.exists('boss_pancake')) {
      scene.load.image('boss_pancake', bossPancakeUrl);
    }
    if (!scene.textures.exists('boss_skillet')) {
      scene.load.image('boss_skillet', bossSkilletUrl);
    }
    if (!scene.textures.exists('boss_butter')) {
      scene.load.image('boss_butter', bossButterUrl);
    }
  },

  createLogic(scene, sdk) {
    const diff = getDifficulty(sdk.level);
    let outcome = null;
    let phase = 'catch'; // 'catch' | 'flip' | 'flying'
    let caught = 0;
    let misses = 0;

    // Style #1 papercraft skillet (420x78 -> 188x35)
    const skilletY = 548;
    let skilletX = CX;
    const skillet = scene.add.image(skilletX, skilletY, 'boss_skillet').setDisplaySize(188, 35).setDepth(22);

    // Progress counter positioned cleanly below 3-2-1 prep disc
    const statusText = scene.add
      .text(CX, 210, `CATCH ${caught} / ${diff.targetStack}`, {
        fontFamily: '"Trebuchet MS", "Arial Black", sans-serif',
        fontSize: '16px',
        fontStyle: 'bold',
        color: PAPER_PALETTE.tealDarkCss,
      })
      .setOrigin(0.5)
      .setDepth(35);

    const stackedSprites = [];
    let activeFalling = null;
    let spawnDelay = 0.25;
    const guideGfx = scene.add.graphics().setDepth(10);

    const spawnPancake = () => {
      const fx = 76 + Math.random() * (W - 152);
      const sprite = scene.add.image(fx, 198, 'boss_pancake').setDisplaySize(104, 32).setDepth(18);
      activeFalling = { sprite, x: fx, y: 198 };
    };

    const enterFlipPhase = () => {
      phase = 'flip';
      guideGfx.clear();
      statusText.setText('TAP TO FLIP!').setColor(PAPER_PALETTE.coralCss).setFontSize('24px');
      sdk.juice.pop(statusText, { scaleMult: 1.25, duration: 220 });

      // Show Fatty's waiting plate above!
      scene.add
        .image(CX, 284, 'fatty_awake_sprite')
        .setDisplaySize(116, 102)
        .setDepth(14);
    };

    sdk.gestures.onTap(() => {
      if (outcome || phase !== 'flip') return;
      phase = 'flying';
      sdk.sfx.play('paper');
      // Animate skillet flick + pancake stack soaring onto Fatty's plate!
      scene.tweens.add({
        targets: skillet,
        y: skilletY - 26,
        angle: -14,
        duration: 140,
        yoyo: true,
        ease: 'Back.easeOut',
      });

      stackedSprites.forEach((p, idx) => {
        scene.tweens.add({
          targets: p,
          x: CX,
          y: 354 - idx * 14,
          angle: 360,
          duration: 420,
          delay: idx * 35,
          ease: 'Cubic.easeOut',
        });
      });

      scene.time.delayedCall(460, () => {
        if (outcome) return;
        const butter = scene.add
          .image(CX, 354 - stackedSprites.length * 14 - 36, 'boss_butter')
          .setDisplaySize(34, 24)
          .setDepth(32);
        scene.tweens.add({
          targets: butter,
          y: 354 - stackedSprites.length * 14 - 6,
          duration: 180,
          ease: 'Bounce.easeOut',
          onComplete: () => {
            outcome = 'win';
            sdk.win(760);
          },
        });
      });
    });

    return {
      update(dt) {
        if (outcome) return;

        if (phase === 'catch') {
          // Move skillet smoothly by phone tilt
          const targetX = Math.max(76, Math.min(W - 76, CX + sdk.sensors.smoothAngle * 4.4));
          skilletX += (targetX - skilletX) * Math.min(1, dt * 14);
          skillet.setPosition(skilletX, skilletY);

          // Move caught pancakes along with skillet
          stackedSprites.forEach((p, idx) => {
            p.setPosition(skilletX - 18, skilletY - 14 - idx * 13);
          });

          if (!activeFalling) {
            spawnDelay -= dt;
            if (spawnDelay <= 0) {
              spawnPancake();
            }
          } else {
            activeFalling.y += diff.fallSpeed * dt;
            activeFalling.sprite.setPosition(activeFalling.x, activeFalling.y);

            // Subtle vertical drop-guide dashes
            guideGfx.clear();
            guideGfx.lineStyle(3, PAPER_PALETTE.mustard, 0.35);
            guideGfx.beginPath();
            guideGfx.moveTo(activeFalling.x, activeFalling.y + 16);
            guideGfx.lineTo(activeFalling.x, skilletY - 12);
            guideGfx.strokePath();

            const catchY = skilletY - 14 - stackedSprites.length * 13;
            if (activeFalling.y >= catchY - 12 && activeFalling.y <= catchY + 24) {
              if (Math.abs(activeFalling.x - (skilletX - 18)) <= 62) {
                // Caught!
                caught += 1;
                stackedSprites.push(activeFalling.sprite);
                activeFalling = null;
                guideGfx.clear();
                sdk.sfx.play('click');
                sdk.juice.pop(skillet, { scaleMult: 1.07, duration: 120 });
                statusText.setText(`CATCH ${caught} / ${diff.targetStack}`);
                if (caught >= diff.targetStack) {
                  enterFlipPhase();
                } else {
                  spawnDelay = 0.28;
                }
                return;
              }
            }

            if (activeFalling && activeFalling.y > H - 40) {
              // Missed!
              activeFalling.sprite.destroy();
              activeFalling = null;
              guideGfx.clear();
              misses += 1;
              sdk.juice.shake(120, 0.008);
              if (misses >= diff.maxMisses) {
                outcome = 'lose';
                sdk.lose(320);
                return;
              }
              spawnDelay = 0.32;
            }
          }
        }
      },
      onOutcome(won) {
        outcome = won ? 'win' : 'lose';
        guideGfx.clear();
        if (won) {
          const stamp = scene.add
            .text(CX, 206, 'BOSS CLEAR!', {
              fontFamily: '"Trebuchet MS", "Arial Black", sans-serif',
              fontSize: '30px',
              fontStyle: 'bold',
              color: PAPER_PALETTE.coralCss,
            })
            .setOrigin(0.5)
            .setDepth(46);
          sdk.juice.pop(stamp, { scaleMult: 1.25, duration: 240 });
          sdk.juice.confetti(CX, 320, { count: 36 });
        } else {
          sdk.juice.shake(180, 0.01);
        }
      },
    };
  },
};
