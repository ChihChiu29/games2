// Twistrio — Single Persistent Phaser 3 Runtime Host for Microgames

import Phaser from 'phaser';
import {
  PAPER_PALETTE,
  drawToyboxBackdrop,
  createPaperBanner,
  drawPaperFuseTimer,
  spawnPaperConfetti,
} from '../core/paper_kit.js';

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
    this.timerGfx = null;
    this.config = null;
  }

  init(data) {
    this.config = data;
    this.logic = null;
    this.finished = false;
    const tempo = data.tempo || 1.0;
    this.totalSec = Math.max(1.8, (data.game.durationSec || 4.0) / tempo);
    this.remainingSec = this.totalSec;
  }

  create() {
    const { game, sensors, sfx, tempo } = this.config;

    drawToyboxBackdrop(this, LOGICAL_W, LOGICAL_H, { hills: game.showHills !== false });
    createPaperBanner(this, game.prompt, LOGICAL_W, 96);

    this.events.once('shutdown', () => {
      sensors.setRatchet(0);
    });

    this.timerGfx = this.add.graphics().setDepth(85);
    drawPaperFuseTimer(this.timerGfx, 34, LOGICAL_H - 34, LOGICAL_W - 68, 1);

    // Register tap forwarding for microgames with optional 1-tap
    this.input.on('pointerdown', () => {
      sfx.unlock();
      sensors.triggerTap();
    });

    const sdk = {
      sensors,
      sfx,
      tempo,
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
      win: () => this._finalize(true, 380),
      lose: () => this._finalize(false, 380),
    };

    this.logic = game.createLogic(this, sdk);
  }

  _finalize(won, delayMs = 380) {
    if (this.finished) return;
    this.finished = true;
    this.config.sensors.setRatchet(0);
    this.config.sfx.play(won ? 'win' : 'lose');
    this.time.delayedCall(delayMs, () => {
      if (this.config.onComplete) this.config.onComplete(won);
    });
  }

  update(_time, deltaMs) {
    if (this.finished) return;
    const dt = Math.min(0.05, deltaMs / 1000);
    this.remainingSec -= dt;

    // Advance single-owner smooth angle at display frame rate
    this.config.sensors.step(dt);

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
      this._finalize(Boolean(this.config.game.winOnTimeout), 280);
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
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      scene: [IdleStageScene, MicrogameRunnerScene],
      audio: { noAudio: true },
    });
  }

  startMicrogame({ game, sensors, sfx, tempo, onComplete }) {
    this.game.scene.stop('MicrogameRunner');
    this.game.scene.stop('IdleStage');
    this.game.scene.start('MicrogameRunner', {
      game,
      sensors,
      sfx,
      tempo,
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
