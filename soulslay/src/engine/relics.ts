import type { GameState, RelicDef, RelicInstance } from './types';

/** Cumulative copies needed to reach Lv.1 .. Lv.5 */
export const RELIC_LEVEL_THRESHOLDS = [1, 2, 4, 7, 11] as const;

export function getRelicLevel(copies: number): number {
  let lvl = 1;
  for (let i = 0; i < RELIC_LEVEL_THRESHOLDS.length; i++) {
    if (copies >= RELIC_LEVEL_THRESHOLDS[i]) {
      lvl = i + 1;
    }
  }
  return lvl;
}

export function getCopiesForNextLevel(copies: number): number | null {
  for (const t of RELIC_LEVEL_THRESHOLDS) {
    if (copies < t) return t;
  }
  return null;
}

export function getRelicValue(def: RelicDef, copies: number): number {
  const lvl = getRelicLevel(copies);
  return def.valuesByLevel[Math.min(lvl - 1, def.valuesByLevel.length - 1)];
}

export function formatRelicDescription(def: RelicDef, copies: number): string {
  const val = getRelicValue(def, copies);
  return def.descriptionTemplate.replace(/\{val\}/g, String(val));
}

export function getEquippedRelics(state: GameState): RelicInstance[] {
  return state.relics.filter((r) => r.equipped);
}

export interface AddRelicResult {
  merged: boolean;
  oldLevel: number;
  newLevel: number;
  autoEquipped: boolean;
  dismantledForSouls?: number;
}

export function addRelicToState(state: GameState, defId: string): AddRelicResult {
  const existing = state.relics.find((r) => r.defId === defId);
  if (existing) {
    const oldLevel = getRelicLevel(existing.copies);
    existing.copies += 1;
    const newLevel = getRelicLevel(existing.copies);
    return {
      merged: true,
      oldLevel,
      newLevel,
      autoEquipped: false,
    };
  }

  if (state.relics.length >= state.maxRelicStockpile) {
    const salvageSouls = 60;
    state.souls += salvageSouls;
    state.stats.soulsEarned += salvageSouls;
    return {
      merged: false,
      oldLevel: 0,
      newLevel: 0,
      autoEquipped: false,
      dismantledForSouls: salvageSouls,
    };
  }

  const equippedCount = getEquippedRelics(state).length;
  const autoEquip = equippedCount < state.maxRelicEquip;
  state.relics.push({
    defId,
    copies: 1,
    equipped: autoEquip,
  });

  return {
    merged: false,
    oldLevel: 0,
    newLevel: 1,
    autoEquipped: autoEquip,
  };
}

export function toggleEquipRelic(state: GameState, defId: string): { ok: boolean; reason?: string } {
  const relic = state.relics.find((r) => r.defId === defId);
  if (!relic) return { ok: false, reason: 'Relic not owned.' };

  if (relic.equipped) {
    relic.equipped = false;
    return { ok: true };
  }

  const equippedCount = getEquippedRelics(state).length;
  if (equippedCount >= state.maxRelicEquip) {
    return {
      ok: false,
      reason: `Max ${state.maxRelicEquip} relics equipped. Unequip one first or defeat a Boss for a Relic Pouch.`,
    };
  }

  relic.equipped = true;
  return { ok: true };
}

export function dismantleRelic(state: GameState, defId: string): { ok: boolean; soulsGained: number } {
  const idx = state.relics.findIndex((r) => r.defId === defId);
  if (idx === -1) return { ok: false, soulsGained: 0 };
  const relic = state.relics[idx];
  if (relic.equipped) return { ok: false, soulsGained: 0 };

  const soulsGained = 45 * relic.copies;
  state.relics.splice(idx, 1);
  state.souls += soulsGained;
  state.stats.soulsEarned += soulsGained;
  return { ok: true, soulsGained };
}
