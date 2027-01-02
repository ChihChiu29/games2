// Twistrio — Single Persistent Phaser 3 Runtime Host for Microgames

import Phaser from 'phaser';
import {
  PAPER_PALETTE,
  applyPaperGrain,
  createPaperTexture,
  drawPaperCutout,
  drawToyboxBackdrop,
  createPaperBanner,
  drawPaperFuseTimer,
  drawRadialProgressArc,
  spawnPaperConfetti,
} from '../core/paper_kit.js';
import { createSceneGestures } from '../core/gesture_input.js';

const LOGICAL_W = 390;
const LOGICAL_H = 694;

class IdleStageScene extends Phaser.Scene {
  constructor() {
    super({ key: 'IdleStage' });
  }

  create() {
    drawToyboxBackdrop(this, LOGICAL_W, LOGICAL_H);
  }
}

class MicrogameRunnerScene extends Phaser.Scene {
  constructor() {
    super({ key: 'MicrogameRunner' });
    this.logic = null;
    this.finished = false;
    this.remainingSec = 4;
    this.totalSec = 4;
    this.prepBeatSec = 0.34;
    this.prepRemainingSec = 0;
    this.prepTotalSec = 0;
    this.prepLastDigit = 0;
    this.prepActive = false;
    this.prepBadge = null;
    this.prepArcGfx = null;
    this.prepText = null;
    this.timerGfx = null;
    this.gestures = null;
    this.config = null;
  }

  init(data) {
    this.config = data;
    this.logic = null;
    this.finished = false;
    const level = Math.max(1, data.level || 1);
    const diff =
      typeof data.game.getDifficulty === 'function'
        ? data.game.getDifficulty(level)
        : null;
    const rawDuration = diff?.durationSec ?? data.game.durationSec ?? 4.0;
    this.totalSec = Math.max(1.8, rawDuration);
    this.remainingSec = this.totalSec;
    this.prepBeatSec = Math.max(0.24, 0.34 - (level - 1) * 0.015);
    this.prepTotalSec = this.prepBeatSec * 3;
    this.prepRemainingSec = this.prepTotalSec;
    this.prepLastDigit = 4;
    this.prepActive = true;
  }

  preload() {
    if (this.config?.game?.preload) {
      this.config.game.preload(this);
    }
  }

  create() {
    const { game, sensors, sfx, level = 1, tier = 1 } = this.config;

    // Auto-recenter twist neutral right as each microgame's 3-2-1 prep begins
    // so players can play comfortably at any angle and still pre-tilt during 3-2-1.
    sensors.recenter();

    // Keep Matter.js paused during the 3-2-1 prep countdown so players can read the setup
    if (this.matter && this.matter.world) {
      this.matter.world.pause();
    }

    drawToyboxBackdrop(this, LOGICAL_W, LOGICAL_H, { hills: game.showHills !== false });
    createPaperBanner(this, game.prompt, LOGICAL_W, 96);

    this.events.once('shutdown', () => {
      sensors.setRatchet(0);
      this.gestures?.destroy();
      this.gestures = null;
      if (this.matter && this.matter.world) {
        this.matter.world.pause();
      }
    });

    this.timerGfx = this.add.graphics().setDepth(85);
    drawPaperFuseTimer(this.timerGfx, 34, LOGICAL_H - 34, LOGICAL_W - 68, 1);

    this.gestures = createSceneGestures(this, {
      isActive: () => !this.prepActive && !this.finished,
      sfx,
    });

    // Register tap forwarding for microgames with optional 1-tap
    this.input.on('pointerdown', () => {
      sfx.unlock();
      if (!this.prepActive) {
        sensors.triggerTap();
      }
    });

    const sdk = {
      sensors,
      gestures: this.gestures,
      sfx,
      level,
      tier,
      juice: {
        pop: (target, { scaleMult = 1.08, duration = 140 } = {}) => {
          this.tweens.add({
            targets: target,
            scaleX: target.scaleX * scaleMult,
            scaleY: target.scaleY * scaleMult,
            duration,
            yoyo: true,
            ease: 'Back.easeOut',
          });
        },
        confetti: (x, y, opts) => spawnPaperConfetti(this, x, y, opts),
        shake: (duration = 140, intensity = 0.008) => {
          this.cameras.main.shake(duration, intensity);
        },
      },
      win: (delayMs = 560) => this._finalize(true, delayMs),
      lose: (delayMs = 260) => this._finalize(false, delayMs),
    };

    // Recenter sensors at the START of 3-2-1 so players can pre-tilt / queue movement during prep
    sensors.recenter();

    this.logic = game.createLogic(this, sdk);
    this._createPrepCountdown();
  }

  _createPrepCountdown() {
    const cx = LOGICAL_W / 2;
    const cy = 166;
    const size = 68;
    createPaperTexture(this, 'runner_prep_disc', size, size, (ctx, w, h) => {
      drawPaperCutout(ctx, PAPER_PALETTE.creamLightCss, () => {
        ctx.arc(w / 2, h / 2, 24, 0, Math.PI * 2);
      }, { elevation: 'mid' });
      // Subtle recessed ring track
      ctx.strokeStyle = 'rgba(211, 189, 150, 0.55)';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 19, 0, Math.PI * 2);
      ctx.stroke();
      applyPaperGrain(ctx, w, h, 83);
    });

    this.prepBadge = this.add.image(cx, cy, 'runner_prep_disc').setDisplaySize(size, size).setDepth(86);
    this.prepArcGfx = this.add.graphics().setDepth(87);
    this.prepText = this.add
      .text(cx, cy + 1, '3', {
        fontFamily: '"Trebuchet MS", "Arial Black", sans-serif',
        fontSize: '24px',
        fontStyle: 'bold',
        color: PAPER_PALETTE.inkCss,
      })
      .setOrigin(0.5)
      .setDepth(88);
  }

  _endPrepCountdown() {
    this.prepActive = false;
    // Do NOT recenter here — preserve any movement the player queued during 3-2-1!
    if (this.matter && this.matter.world && this.config.game.usesMatter) {
      this.matter.world.resume();
    }
    this.config.sfx.play('click');
    if (this.prepArcGfx) {
      this.prepArcGfx.clear();
      this.prepArcGfx.destroy();
      this.prepArcGfx = null;
    }
    if (this.prepBadge) {
      this.tweens.add({
        targets: [this.prepBadge, this.prepText],
        scaleX: 1.25,
        scaleY: 1.25,
        alpha: 0,
        duration: 140,
        ease: 'Cubic.easeOut',
        onComplete: () => {
          this.prepBadge?.destroy();
          this.prepText?.destroy();
          this.prepBadge = null;
          this.prepText = null;
        },
      });
    }
  }

  _finalize(won, delayMs = 560) {
    if (this.finished) return;
    this.finished = true;
    this.config.sensors.setRatchet(0);
    if (won && this.matter && this.matter.world) {
      this.matter.world.pause();
    }
    this.config.sfx.play(won ? 'win' : 'lose');
    if (this.logic && typeof this.logic.onOutcome === 'function') {
      this.logic.onOutcome(won);
    }
    this.time.delayedCall(delayMs, () => {
      if (this.config.onComplete) this.config.onComplete(won);
    });
  }

  update(_time, deltaMs) {
    if (this.finished) return;
    const dt = Math.min(0.05, deltaMs / 1000);

    // Advance single-owner smooth angle at display frame rate
    this.config.sensors.step(dt);

    // Quick 3-2-1 circular prep countdown while showing the live game board
    if (this.prepActive) {
      this.prepRemainingSec = Math.max(0, this.prepRemainingSec - dt);
      const digit = Math.min(3, Math.max(1, Math.ceil(this.prepRemainingSec / this.prepBeatSec)));
      if (digit !== this.prepLastDigit) {
        this.prepLastDigit = digit;
        this.prepText.setText(String(digit));
        this.prepText.setScale(1.28);
        this.tweens.add({
          targets: this.prepText,
          scaleX: 1,
          scaleY: 1,
          duration: 140,
          ease: 'Back.easeOut',
        });
        this.config.sfx.play('ratchet');
      }

      const beatProgress = (this.prepRemainingSec % this.prepBeatSec) / this.prepBeatSec;
      const arcRatio = this.prepRemainingSec > 0 ? (beatProgress === 0 ? 1 : beatProgress) : 0;
      const arcColor = digit === 1 ? PAPER_PALETTE.coral : digit === 2 ? PAPER_PALETTE.mustard : PAPER_PALETTE.teal;
      drawRadialProgressArc(this.prepArcGfx, LOGICAL_W / 2, 166, 19, arcRatio, {
        color: arcColor,
        lineWidth: 5,
        alpha: 0.95,
      });

      if (this.prepRemainingSec <= 0) {
        this._endPrepCountdown();
      }
      return;
    }

    this.remainingSec -= dt;
    this.gestures?.step(dt);

    drawPaperFuseTimer(
      this.timerGfx,
      34,
      LOGICAL_H - 34,
      LOGICAL_W - 68,
      this.remainingSec / this.totalSec
    );

    if (this.logic && typeof this.logic.update === 'function') {
      this.logic.update(dt);
    }

    if (!this.finished && this.remainingSec <= 0) {
      const won =
        this.logic && typeof this.logic.evaluateTimeout === 'function'
          ? Boolean(this.logic.evaluateTimeout())
          : Boolean(this.config.game.winOnTimeout);
      this._finalize(won, won ? 620 : 280);
    }
  }
}

export class PhaserMicrogameHost {
  constructor(parentEl) {
    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: parentEl,
      width: LOGICAL_W,
      height: LOGICAL_H,
      backgroundColor: PAPER_PALETTE.creamCss,
      input: {
        activePointers: 3,
      },
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      physics: {
        default: 'matter',
        matter: {
          gravity: { y: 1.15 },
          restingThresh: 0.5,
          restingThreshTangent: 0.1,
          enableSleeping: false,
          debug: false,
        },
      },
      scene: [IdleStageScene, MicrogameRunnerScene],
      audio: { noAudio: true },
    });
  }

  startMicrogame({ game, sensors, sfx, level = 1, tier = 1, onComplete }) {
    this.game.scene.stop('MicrogameRunner');
    this.game.scene.stop('IdleStage');
    this.game.scene.start('MicrogameRunner', {
      game,
      sensors,
      sfx,
      level,
      tier,
      onComplete,
    });
  }

  showIdle() {
    this.game.scene.stop('MicrogameRunner');
    if (!this.game.scene.isActive('IdleStage')) {
      this.game.scene.start('IdleStage');
    }
  }

  destroy() {
    if (this.game) {
      this.game.destroy(true);
      this.game = null;
    }
  }
}
