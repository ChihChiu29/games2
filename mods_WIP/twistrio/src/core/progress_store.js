// Cato & Fatty — Single-Owner Progression & Unlock Store (Local-Only Channel)

const PROGRESS_KEY = 'cato_fatty_progress_v1';

function readJson(storage, key) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(storage, key, data) {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(data));
  } catch {
    // ignore quota / privacy-mode errors
  }
}

export class ProgressStore {
  constructor(storage = null) {
    this.storage =
      storage ?? (typeof window !== 'undefined' && window.localStorage ? window.localStorage : null);
    const saved = readJson(this.storage, PROGRESS_KEY) || {};
    this.unlockedGames = new Set(Array.isArray(saved.unlockedGames) ? saved.unlockedGames : []);
    this.clearedChapters = new Set(Array.isArray(saved.clearedChapters) ? saved.clearedChapters : []);
    this.gameBestScores =
      saved.gameBestScores && typeof saved.gameBestScores === 'object'
        ? { ...saved.gameBestScores }
        : {};
    this.survivalBest = Number.isFinite(saved.survivalBest) ? saved.survivalBest : 0;
  }

  _persist() {
    writeJson(this.storage, PROGRESS_KEY, {
      unlockedGames: [...this.unlockedGames],
      clearedChapters: [...this.clearedChapters],
      gameBestScores: this.gameBestScores,
      survivalBest: this.survivalBest,
    });
  }

  unlockGame(gameId) {
    if (!gameId || this.unlockedGames.has(gameId)) return false;
    this.unlockedGames.add(gameId);
    this._persist();
    return true;
  }

  isGameUnlocked(gameId) {
    return this.unlockedGames.has(gameId);
  }

  markChapterCleared(pack) {
    if (!pack?.id) return false;
    const isFirstClear = !this.clearedChapters.has(pack.id);
    this.clearedChapters.add(pack.id);
    for (const g of pack.games || []) {
      this.unlockedGames.add(g.id);
    }
    if (pack.boss?.id) {
      this.unlockedGames.add(pack.boss.id);
    }
    this._persist();
    return isFirstClear;
  }

  isChapterCleared(packId) {
    return this.clearedChapters.has(packId);
  }

  isSurvivalUnlocked() {
    return this.clearedChapters.size > 0;
  }

  getGameBest(gameId) {
    return this.gameBestScores[gameId] || 0;
  }

  recordGameBest(gameId, score) {
    if (!gameId || score <= (this.gameBestScores[gameId] || 0)) return false;
    this.gameBestScores[gameId] = score;
    this._persist();
    return true;
  }

  getSurvivalBest() {
    return this.survivalBest;
  }

  recordSurvivalBest(score) {
    if (score <= this.survivalBest) return false;
    this.survivalBest = score;
    this._persist();
    return true;
  }

  getSnapshot() {
    return {
      unlockedGames: [...this.unlockedGames],
      clearedChapters: [...this.clearedChapters],
      gameBestScores: { ...this.gameBestScores },
      survivalBest: this.survivalBest,
      survivalUnlocked: this.isSurvivalUnlocked(),
    };
  }
}
