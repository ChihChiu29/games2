// Twistrio — Single-Owner Pack Registry & DLC Entitlement Store

const STORAGE_KEY = 'twistrio_entitlements_v1';

export class EntitlementStore {
  constructor(storage = null) {
    this.storage =
      storage ?? (typeof window !== 'undefined' && window.localStorage ? window.localStorage : null);
    this.unlocked = new Set(['core_toybox']);
    this._load();
  }

  _load() {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return;
      const list = JSON.parse(raw);
      if (Array.isArray(list)) {
        for (const id of list) this.unlocked.add(id);
      }
    } catch {
      // ignore corrupted storage
    }
  }

  _save() {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify([...this.unlocked]));
    } catch {
      // ignore quota errors
    }
  }

  isUnlocked(packId) {
    return this.unlocked.has(packId);
  }

  unlock(packId) {
    this.unlocked.add(packId);
    this._save();
  }
}

export class PackRegistry {
  constructor(packs = [], entitlementStore = new EntitlementStore()) {
    this.entitlements = entitlementStore;
    this.packs = packs;
  }

  listPacks() {
    return this.packs.map((p) => ({
      ...p,
      unlocked: p.free || this.entitlements.isUnlocked(p.id),
    }));
  }

  getPack(packId) {
    const p = this.packs.find((item) => item.id === packId);
    if (!p) return null;
    return {
      ...p,
      unlocked: p.free || this.entitlements.isUnlocked(p.id),
    };
  }
}
