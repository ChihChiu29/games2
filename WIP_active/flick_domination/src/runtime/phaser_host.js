import Phaser from 'phaser';
import { TacticalFlickScene } from './battle_scene.js';

export class PhaserBattleHost {
  constructor(parentEl) {
    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: parentEl,
      width: parentEl?.clientWidth || 720,
      height: parentEl?.clientHeight || 1280,
      backgroundColor: '#241811',
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      input: {
        activePointers: 2,
      },
      scene: [TacticalFlickScene],
    });
  }

  resetBoard() {
    const scene = this.game?.scene?.getScene('tactical-flick');
    scene?.resetPositions?.();
  }

  destroy() {
    if (this.game) {
      this.game.destroy(true);
      this.game = null;
    }
  }
}
