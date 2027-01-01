// Twistrio — Single-Owner Microgame Run Controller (Pure State Machine)

const BEST_SCORE_KEY = 'twistrio_best_scores_v1';

function readBestScores(storage) {
  if (!storage) return {};
  try {
    return JSON.parse(storage.getItem(BEST_SCORE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function writeBestScores(storage, map) {
  if (!storage) return;
  try {
    storage.setItem(BEST_SCORE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export class RunController {
  constructor({ storage = null, onStateChange = null } = {}) {
    this.storage =
      storage ?? (typeof window !== 'undefined' && window.localStorage ? window.localStorage : null);
    this.onStateChange = onStateChange;
    this.bestScores = readBestScores(this.storage);

    this.state = {
      phase: 'menu', // 'menu' | 'intermission' | 'playing' | 'result' | 'gameover'
      packId: null,
      packTitle: '',
      practiceMode: false,
      lives: 4,
      maxLives: 4,
      round: 0,
      score: 0,
      bestScore: 0,
      tempo: 1.0,
      speedUpBanner: false,
      currentGame: null,
      lastOutcome: null, // 'win' | 'lose' | null
    };

    this._games = [];
    this._bag = [];
    this._lastGameId = null;
  }

  _emit() {
    if (this.onStateChange) {
      this.onStateChange({ ...this.state });
    }
  }

  getState() {
    return { ...this.state };
  }

  getBestScore(packId) {
    return this.bestScores[packId] || 0;
  }

  startPackRun(pack) {
    if (!pack || !pack.games || pack.games.length === 0) {
      throw new Error('Cannot start pack with no microgames');
    }
    this._games = [...pack.games];
    this._bag = [];
    this._lastGameId = null;

    this.state = {
      phase: 'intermission',
      packId: pack.id,
      packTitle: pack.title,
      practiceMode: false,
      lives: 4,
      maxLives: 4,
      round: 1,
      score: 0,
      bestScore: this.getBestScore(pack.id),
      tempo: 1.0,
      speedUpBanner: false,
      currentGame: this._drawNextGame(),
      lastOutcome: null,
    };
    this._emit();
    return this.getState();
  }

  startPracticeGame(pack, gameId) {
    const game = pack.games.find((g) => g.id === gameId);
    if (!game) throw new Error(`Unknown microgame: ${gameId}`);
    this._games = [game];
    this._bag = [];
    this._lastGameId = null;

    this.state = {
      phase: 'intermission',
      packId: pack.id,
      packTitle: pack.title,
      practiceMode: true,
      lives: 4,
      maxLives: 4,
      round: 1,
      score: 0,
      bestScore: this.getBestScore(pack.id),
      tempo: 1.0,
      speedUpBanner: false,
      currentGame: game,
      lastOutcome: null,
    };
    this._emit();
    return this.getState();
  }

  beginMicrogame() {
    if (this.state.phase !== 'intermission') return this.getState();
    this.state.phase = 'playing';
    this.state.speedUpBanner = false;
    this._emit();
    return this.getState();
  }

  finishMicrogame(won) {
    if (this.state.phase !== 'playing') return this.getState();

    this.state.lastOutcome = won ? 'win' : 'lose';
    if (won) {
      this.state.score += 1;
      if (!this.state.practiceMode && this.state.score > this.state.bestScore) {
        this.state.bestScore = this.state.score;
        this.bestScores[this.state.packId] = this.state.score;
        writeBestScores(this.storage, this.bestScores);
      }
    } else if (!this.state.practiceMode) {
      this.state.lives = Math.max(0, this.state.lives - 1);
    }

    this.state.phase = 'result';
    this._emit();
    return this.getState();
  }

  advanceFromResult() {
    if (this.state.phase !== 'result') return this.getState();

    if (!this.state.practiceMode && this.state.lives <= 0) {
      this.state.phase = 'gameover';
      this._emit();
      return this.getState();
    }

    this.state.round += 1;
    const shouldSpeedUp = this.state.round > 1 && (this.state.round - 1) % 4 === 0;
    if (shouldSpeedUp) {
      this.state.tempo = Math.min(2.2, Number((this.state.tempo + 0.15).toFixed(2)));
    }
    this.state.speedUpBanner = shouldSpeedUp;
    this.state.currentGame = this._drawNextGame();
    this.state.phase = 'intermission';
    this._emit();
    return this.getState();
  }

  returnToMenu() {
    this.state.phase = 'menu';
    this.state.currentGame = null;
    this.state.lastOutcome = null;
    this.state.speedUpBanner = false;
    this._emit();
    return this.getState();
  }

  _drawNextGame() {
    if (this._games.length === 1) return this._games[0];
    if (this._bag.length === 0) {
      this._bag = [...this._games];
      for (let i = this._bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this._bag[i], this._bag[j]] = [this._bag[j], this._bag[i]];
      }
      // Avoid immediate repeat across bag boundaries when possible
      if (this._bag.length > 1 && this._bag[0].id === this._lastGameId) {
        [this._bag[0], this._bag[1]] = [this._bag[1], this._bag[0]];
      }
    }
    const next = this._bag.shift();
    this._lastGameId = next.id;
    return next;
  }
}
