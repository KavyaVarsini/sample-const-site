/**
 * Persistent sequential campaign progression backed by localStorage.
 * Safely degrades to in-memory state when localStorage is unavailable (e.g. Node tests).
 */
const STORAGE_KEY = 'siteworks_progression_v1';

function getStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export class ProgressStore {
  constructor(storage = getStorage(), storageKey = STORAGE_KEY) {
    this.storage = storage;
    this.storageKey = storageKey;
    this.data = this._load();
  }

  _defaultData() {
    return {
      unlockedLevel: 0, // 0-indexed: only Level 1 unlocked initially
      records: {},      // siteId -> { completed, bestTime, bestCash, completions }
    };
  }

  _load() {
    if (!this.storage) return this._defaultData();
    try {
      const raw = this.storage.getItem(this.storageKey);
      if (!raw) return this._defaultData();
      const parsed = JSON.parse(raw);
      return {
        unlockedLevel: typeof parsed.unlockedLevel === 'number' ? Math.max(0, parsed.unlockedLevel) : 0,
        records: parsed.records && typeof parsed.records === 'object' ? parsed.records : {},
      };
    } catch {
      return this._defaultData();
    }
  }

  _save() {
    if (!this.storage) return;
    try {
      this.storage.setItem(this.storageKey, JSON.stringify(this.data));
    } catch {
      // Ignore quota / privacy mode errors gracefully.
    }
  }

  get unlockedLevel() {
    return this.data.unlockedLevel;
  }

  isLevelUnlocked(index) {
    return index >= 0 && index <= this.data.unlockedLevel;
  }

  getRecord(siteId) {
    return this.data.records[siteId] || null;
  }

  recordCompletion(siteId, levelIndex, elapsed, cash, totalLevels = 4, score = 0, stars = 0) {
    const prev = this.data.records[siteId];
    const safeElapsed = Math.max(0, Number(elapsed) || 0);
    const safeCash = Math.max(0, Math.floor(Number(cash) || 0));
    const safeScore = Math.max(0, Math.floor(Number(score) || 0));
    const safeStars = Math.max(0, Math.min(3, Math.floor(Number(stars) || 0)));

    this.data.records[siteId] = {
      completed: true,
      bestTime: prev ? Math.min(prev.bestTime, safeElapsed) : safeElapsed,
      bestCash: prev ? Math.max(prev.bestCash, safeCash) : safeCash,
      bestScore: prev && typeof prev.bestScore === 'number' ? Math.max(prev.bestScore, safeScore) : safeScore,
      bestStars: prev && typeof prev.bestStars === 'number' ? Math.max(prev.bestStars, safeStars) : safeStars,
      completions: prev ? prev.completions + 1 : 1,
    };

    const nextUnlock = Math.min(totalLevels - 1, levelIndex + 1);
    if (nextUnlock > this.data.unlockedLevel) {
      this.data.unlockedLevel = nextUnlock;
    }

    this._save();
    return this.data.records[siteId];
  }

  getSnapshot(sites = []) {
    return {
      unlockedLevel: this.data.unlockedLevel,
      records: { ...this.data.records },
      levels: sites.map((site, index) => {
        const rec = this.getRecord(site.id);
        return {
          index,
          id: site.id,
          level: site.level || index + 1,
          name: site.name,
          unlocked: Boolean(site.isBonus) || this.isLevelUnlocked(index),
          completed: Boolean(rec && rec.completed),
          bestTime: rec ? rec.bestTime : null,
          bestCash: rec ? rec.bestCash : null,
          completions: rec ? rec.completions : 0,
        };
      }),
    };
  }

  reset() {
    this.data = this._defaultData();
    this._save();
  }
}
