import Phaser from 'phaser';
import { TacticalFlickScene } from './battle_scene.js';

export class PhaserBattleHost {
  constructor(parentEl, { onStateChange } = {}) {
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
      scene: [],
    });

    this.game.scene.add('tactical-flick', TacticalFlickScene, true, { onStateChange });
  }

  _scene() {
    return this.game?.scene?.getScene('tactical-flick');
  }

  setActionMode(mode) {
    this._scene()?.setActionMode?.(mode);
  }

  focusWorldPoint(wx, wy) {
    this._scene()?.focusWorldPoint?.(wx, wy);
  }

  endTurn() {
    this._scene()?.endTurn?.(false);
  }

  setAiEnabled(enabled) {
    this._scene()?.setAiEnabled?.(enabled);
  }

  resetBoard(opts = { rerollMap: true }) {
    this._scene()?.resetBoard?.(opts);
  }

  destroy() {
    if (this.game) {
      this.game.destroy(true);
      this.game = null;
    }
  }
}
