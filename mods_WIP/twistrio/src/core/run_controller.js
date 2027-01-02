// Cato & Fatty — Single-Owner Microgame Run Controller (Pure State Machine)

const BEST_SCORE_KEY = 'twistrio_best_scores_v1';
const PRACTICE_LEVELS = [1, 3, 6]; // Cycles Difficulty 1 (Lv.1) -> 2 (Lv.3) -> 3 (Lv.6)
const STORY_BOSS_ROUND = 10;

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

export function resolveGameTier(game, level) {
  if (game && typeof game.getDifficulty === 'function') {
    const diff = game.getDifficulty(level);
    if (diff && typeof diff.tier === 'number') return diff.tier;
  }
  return level <= 2 ? 1 : level <= 5 ? 2 : 3;
}

export class RunController {
  constructor({ storage = null, progress = null, onStateChange = null } = {}) {
    this.storage =
      storage ?? (typeof window !== 'undefined' && window.localStorage ? window.localStorage : null);
    this.progress = progress;
    this.onStateChange = onStateChange;
    this.bestScores = readBestScores(this.storage);

    this.state = {
      phase: 'menu', // 'menu' | 'intermission' | 'playing' | 'result' | 'victory' | 'gameover'
      mode: 'story', // 'story' | 'survival' | 'practice'
      packId: null,
      packTitle: '',
      practiceMode: false,
      lives: 4,
      maxLives: 4,
      round: 0,
      level: 1,
      tier: 1,
      score: 0,
      bestScore: 0,
      levelUpBanner: false,
      chapterJustCleared: false,
      currentGame: null,
      lastOutcome: null, // 'win' | 'lose' | null
    };

    this._pack = null;
    this._games = [];
    this._boss = null;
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

  startStoryRun(pack) {
    if (!pack || !pack.games || pack.games.length === 0) {
      throw new Error('Cannot start chapter with no microgames');
    }
    this._pack = pack;
    this._games = [...pack.games];
    this._boss = pack.boss || null;
    this._bag = [];
    this._lastGameId = null;

    const firstGame = this._drawNextGame();
    this._unlockEncountered(firstGame);

    this.state = {
      phase: 'intermission',
      mode: 'story',
      packId: pack.id,
      packTitle: pack.chapterTitle || pack.title,
      practiceMode: false,
      lives: 4,
      maxLives: 4,
      round: 1,
      level: 1,
      tier: resolveGameTier(firstGame, 1),
      score: 0,
      bestScore: this.getBestScore(pack.id),
      levelUpBanner: false,
      chapterJustCleared: false,
      currentGame: firstGame,
      lastOutcome: null,
    };
    this._emit();
    return this.getState();
  }

  // Backward-compatible alias
  startPackRun(pack) {
    return this.startStoryRun(pack);
  }

  startSurvivalRun(games, boss = null) {
    if (!games || games.length === 0) {
      throw new Error('Cannot start survival with no unlocked microgames');
    }
    this._pack = null;
    this._games = [...games];
    this._boss = boss;
    this._bag = [];
    this._lastGameId = null;

    const firstGame = this._drawNextGame();
    const prevBest = this.progress ? this.progress.getSurvivalBest() : this.getBestScore('survival');

    this.state = {
      phase: 'intermission',
      mode: 'survival',
      packId: 'survival',
      packTitle: 'Survival',
      practiceMode: false,
      lives: 4,
      maxLives: 4,
      round: 1,
      level: 1,
      tier: resolveGameTier(firstGame, 1),
      score: 0,
      bestScore: prevBest,
      levelUpBanner: false,
      chapterJustCleared: false,
      currentGame: firstGame,
      lastOutcome: null,
    };
    this._emit();
    return this.getState();
  }

  startPracticeGame(pack, gameId) {
    const allGames = pack.boss ? [...pack.games, pack.boss] : pack.games;
    const game = allGames.find((g) => g.id === gameId);
    if (!game) throw new Error(`Unknown microgame: ${gameId}`);
    this._pack = pack;
    this._games = [game];
    this._boss = null;
    this._bag = [];
    this._lastGameId = null;

    const startLevel = PRACTICE_LEVELS[0];
    const prevBest = this.progress ? this.progress.getGameBest(game.id) : 0;

    this.state = {
      phase: 'intermission',
      mode: 'practice',
      packId: pack.id,
      packTitle: game.title || pack.title,
      practiceMode: true,
      lives: 4,
      maxLives: 4,
      round: 1,
      level: startLevel,
      tier: resolveGameTier(game, startLevel),
      score: 0,
      bestScore: prevBest,
      levelUpBanner: false,
      chapterJustCleared: false,
      currentGame: game,
      lastOutcome: null,
    };
    this._emit();
    return this.getState();
  }

  beginMicrogame() {
    if (this.state.phase !== 'intermission') return this.getState();
    this.state.phase = 'playing';
    this.state.levelUpBanner = false;
    this._emit();
    return this.getState();
  }

  finishMicrogame(won) {
    if (this.state.phase !== 'playing') return this.getState();

    this.state.lastOutcome = won ? 'win' : 'lose';
    if (won) {
      this.state.score += 1;
      if (this.state.mode !== 'practice' && this.state.currentGame?.isBoss && this.state.lives < this.state.maxLives) {
        this.state.lives += 1;
      }

      if (this.state.mode === 'practice') {
        if (this.state.score > this.state.bestScore) {
          this.state.bestScore = this.state.score;
          this.progress?.recordGameBest(this.state.currentGame?.id, this.state.score);
        }
      } else if (this.state.mode === 'survival') {
        if (this.state.score > this.state.bestScore) {
          this.state.bestScore = this.state.score;
          this.progress?.recordSurvivalBest(this.state.score);
          this.bestScores.survival = this.state.score;
          writeBestScores(this.storage, this.bestScores);
        }
      } else if (this.state.score > this.state.bestScore) {
        this.state.bestScore = this.state.score;
        this.bestScores[this.state.packId] = this.state.score;
        writeBestScores(this.storage, this.bestScores);
      }
    } else if (this.state.mode !== 'practice') {
      this.state.lives = Math.max(0, this.state.lives - 1);
    }

    this.state.phase = 'result';
    this._emit();
    return this.getState();
  }

  advanceFromResult() {
    if (this.state.phase !== 'result') return this.getState();

    if (this.state.mode !== 'practice' && this.state.lives <= 0) {
      this.state.phase = 'gameover';
      this._emit();
      return this.getState();
    }

    // Story Mode completes the chapter when the Boss round is won
    if (
      this.state.mode === 'story' &&
      this._boss &&
      this.state.currentGame?.isBoss &&
      this.state.lastOutcome === 'win'
    ) {
      const firstClear = this.progress && this._pack ? this.progress.markChapterCleared(this._pack) : false;
      this.state.chapterJustCleared = firstClear;
      this.state.phase = 'victory';
      this._emit();
      return this.getState();
    }

    this.state.round += 1;
    const prevLevel = this.state.level;
    const nextLevel =
      this.state.mode === 'practice'
        ? PRACTICE_LEVELS[(this.state.round - 1) % PRACTICE_LEVELS.length]
        : Math.floor((this.state.round - 1) / 4) + 1;

    const leveledUp = this.state.mode !== 'practice' && nextLevel > prevLevel;
    const isBossRound =
      this.state.mode === 'story'
        ? Boolean(this._boss && this.state.round >= STORY_BOSS_ROUND)
        : this.state.mode === 'survival'
          ? Boolean(this._boss && this.state.round % STORY_BOSS_ROUND === 0)
          : false;

    const nextGame = isBossRound ? this._boss : this._drawNextGame();
    if (this.state.mode === 'story') {
      this._unlockEncountered(nextGame);
    }

    this.state.level = nextLevel;
    this.state.tier = resolveGameTier(nextGame, nextLevel);
    this.state.levelUpBanner = leveledUp;
    this.state.currentGame = nextGame;
    this.state.phase = 'intermission';
    this._emit();
    return this.getState();
  }

  returnToMenu() {
    this.state.phase = 'menu';
    this.state.currentGame = null;
    this.state.lastOutcome = null;
    this.state.levelUpBanner = false;
    this.state.chapterJustCleared = false;
    this._emit();
    return this.getState();
  }

  _unlockEncountered(game) {
    // Option B (Gradual Unlock): regular microgames unlock immediately when encountered in Story;
    // Boss unlocks when the chapter is cleared.
    if (this.progress && game && !game.isBoss) {
      this.progress.unlockGame(game.id);
    }
  }

  _drawNextGame() {
    if (this._games.length === 1) return this._games[0];
    if (this._bag.length === 0) {
      this._bag = [...this._games];
      for (let i = this._bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this._bag[i], this._bag[j]] = [this._bag[j], this._bag[i]];
      }
      if (this._bag.length > 1 && this._bag[0].id === this._lastGameId) {
        [this._bag[0], this._bag[1]] = [this._bag[1], this._bag[0]];
      }
    }
    const next = this._bag.shift();
    this._lastGameId = next.id;
    return next;
  }
}
