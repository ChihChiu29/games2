import Phaser from 'phaser';

class IdleBattleScene extends Phaser.Scene {
  constructor() {
    super('idle-battle');
  }

  create() {
    this.cameras.main.setBackgroundColor('#141923');
  }
}

export class PhaserBattleHost {
  constructor(parentEl, { scenes = [] } = {}) {
    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: parentEl,
      width: parentEl?.clientWidth || 720,
      height: parentEl?.clientHeight || 1280,
      backgroundColor: '#141923',
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      physics: {
        default: 'arcade',
        arcade: {
          gravity: { x: 0, y: 0 },
          debug: false,
        },
      },
      scene: [IdleBattleScene, ...scenes],
    });
  }

  destroy() {
    if (this.game) {
      this.game.destroy(true);
      this.game = null;
    }
  }
}
