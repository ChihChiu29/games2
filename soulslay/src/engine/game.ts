import { computeMaxHp, getAttributeLevelUpCost } from './attributes';
import { ROADSIDE_INTERACTABLE_PROPS, type RoadsidePropDef } from './landmarks';
import { canUpgradeCard, getClassArchetype, isCardInClassPool } from './cards';
import {
  beginEnemyTurnPhase,
  continueEnemyTurnPhase,
  endPlayerTurn,
  finishEnemyTurnPhase,
  playCardInCombat,
  resolveCombatChoice,
  resolveSingleEnemyTurn,
  startCombat,
} from './combat';
import { generateWorldMap, REGION_GATE_BOSS, respawnMinionNodes } from './mapGen';
import {
  addRelicToState,
  applyShopDiscount,
  bottleRelicCard,
  dismantleRelic,
  empowerStarterCardByUid,
  enqueuePendingDeckChoice,
  getCardRewardChoiceCount,
  getCeramicFishSouls,
  getEquippedRelics,
  getMealTicketHeal,
  getRegalPillowBlock,
  getRelicValue,
  getSmilingMaskPurifyCost,
  removeDeckCardUids,
  toggleEquipRelic,
  transformDeckCardUids,
} from './relics';
import type { ContentRegistry } from './registry';
import { SeededRng } from './rng';
import {
  SAVE_VERSION,
  type AttributeKey,
  type CardInstance,
  type GameState,
  type MapNode,
  type ShopItem,
  type ShopState,
} from './types';

const cachedNodeListMap = new WeakMap<Record<string, MapNode>, MapNode[]>();

function getNodeList(nodes: Record<string, MapNode>): MapNode[] {
  let list = cachedNodeListMap.get(nodes);
  if (!list) {
    list = Object.values(nodes);
    cachedNodeListMap.set(nodes, list);
  }
  return list;
}

export const POI_DISCOVER_RADIUS = 175;
export const POI_INTERACT_RADIUS = 105;
export const POI_TRIGGER_RADIUS = 52;
export const ENEMY_TRIGGER_RADIUS = 48;
export const ELITE_TRIGGER_RADIUS = 56;
export const BOSS_TRIGGER_RADIUS = 72;
export const BOSS_FOG_WARNING_RADIUS = 114;
export const FOG_LANTERN_RADIUS = 108;
export const FOG_CIRCLE_MIN_SPACING = 40;
export const MAX_EXPLORED_FOG_CIRCLES = 1200;

function shouldAddFogCircle(
  trail: GameState['exploredFog'],
  x: number,
  y: number,
): boolean {
  if (trail.length >= MAX_EXPLORED_FOG_CIRCLES) return false;
  const minSq = FOG_CIRCLE_MIN_SPACING * FOG_CIRCLE_MIN_SPACING;
  for (let i = trail.length - 1; i >= 0; i--) {
    const dx = trail[i].x - x;
    const dy = trail[i].y - y;
    if (dx * dx + dy * dy < minSq) {
      return false;
    }
  }
  return true;
}

function addExploredFogCircle(state: GameState, x: number, y: number, r = FOG_LANTERN_RADIUS): void {
  if (!shouldAddFogCircle(state.exploredFog, x, y)) return;
  state.exploredFog.push({ x: Math.round(x), y: Math.round(y), r });
}

function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

export function createNewRun(
  classId: string,
  seed: number,
  registry: ContentRegistry,
  ngPlus = 0,
  initialMode: 'dev' | 'normal' = 'normal',
): GameState {
  const cls = registry.classes[classId] ?? Object.values(registry.classes)[0];
  const attrs = { ...cls.startingAttributes };
  const maxHp = computeMaxHp(cls.baseHp, attrs);

  let uidCounter = 100;
  const deck: CardInstance[] = cls.startingDeck.map((defId) => {
    uidCounter += 1;
    return { uid: `card_${uidCounter}`, defId, upgrades: 0 };
  });

  const map = generateWorldMap(seed + ngPlus * 7919, registry);
  const startNode = map.nodes[map.startNodeId];
  const startX = startNode?.x ?? 900;
  const startY = startNode?.y ?? 2240;

  return {
    saveVersion: SAVE_VERSION,
    gameMode: initialMode,
    seed,
    rngState: (seed ^ 0x9e3779b9) >>> 0,
    uidCounter,
    vfxCounter: 1,
    screen: 'map',
    ngPlus,
    classId: cls.id,
    level: 1,
    souls: cls.startingSouls,
    hp: maxHp,
    maxHp,
    bonusMaxHp: 0,
    attributes: attrs,
    deck,
    relics: [
      {
        defId: cls.startingRelicId,
        copies: 1,
        equipped: true,
      },
    ],
    maxRelicStockpile: 24,
    maxRelicEquip: 3,
    map,
    currentNodeId: map.startNodeId,
    lastBonfireNodeId: map.startNodeId,
    playerX: startX,
    playerY: startY,
    exploredFog: [{ x: startX, y: startY, r: FOG_LANTERN_RADIUS }],
    bloodstain: null,
    purifiesUsed: 0,
    nextCombatBonusBlock: 0,
    restedBonfireIds: [],
    interactedPropIds: [],
    stats: {
      battlesWon: 0,
      deaths: 0,
      bossesSlain: 0,
      soulsEarned: cls.startingSouls,
      cardsPlayed: 0,
    },
    combat: null,
    reward: null,
    shop: null,
    shopsByNodeId: {},
    event: null,
    toast: `Awakened at the Shrine of Embers as ${cls.name}.`,
  };
}

/** Under 'dev' mode, all nodes are revealed. Under 'normal' mode, Fog of War strictly hides unexplored nodes until discovered. */
export function isNodeDiscovered(state: GameState, nodeId: string): boolean {
  const node = state.map.nodes[nodeId];
  if (!node) return false;
  if (state.gameMode === 'dev') return true;
  return Boolean(node.discovered || node.visited || node.lit);
}

/** Returns the closest friendly POI (bonfire, shop, event, treasure) within interaction radius. */
export function getNearbyInteractableNode(state: GameState): MapNode | null {
  let best: MapNode | null = null;
  let bestDist = Infinity;
  for (const node of getNodeList(state.map.nodes)) {
    if (
      node.type !== 'bonfire' &&
      node.type !== 'shop' &&
      node.type !== 'event' &&
      node.type !== 'treasure'
    ) {
      continue;
    }
    if ((node.type === 'event' || node.type === 'treasure') && !node.active) continue;
    // True zero-preview: in NORMAL mode, never show an Interact prompt for an undiscovered POI
    if (state.gameMode !== 'dev' && !node.discovered && !node.visited && !node.lit) continue;
    if (state.gameMode !== 'dev' && getBlockingGateForNode(state, node)) continue;
    const d = Math.hypot(node.x - state.playerX, node.y - state.playerY);
    if (d <= POI_INTERACT_RADIUS && d < bestDist) {
      best = node;
      bestDist = d;
    }
  }
  return best;
}

/** Returns true if a roadside interactive prop has been unveiled by Fog of War (or in DEV mode). */
export function isRoadsidePropDiscovered(state: GameState, prop: RoadsidePropDef): boolean {
  if (state.gameMode === 'dev') return true;
  for (const c of state.exploredFog) {
    if (Math.hypot(prop.x - c.x, prop.y - c.y) <= c.r) {
      return true;
    }
  }
  return false;
}

/** Returns the closest un-interacted, discovered roadside prop within interaction radius. */
export function getNearbyInteractableProp(state: GameState): RoadsidePropDef | null {
  const interacted = new Set(state.interactedPropIds ?? []);
  let best: RoadsidePropDef | null = null;
  let bestDist = Infinity;
  for (const prop of ROADSIDE_INTERACTABLE_PROPS) {
    if (interacted.has(prop.id)) continue;
    if (!isRoadsidePropDiscovered(state, prop)) continue;
    if (state.gameMode !== 'dev' && getBlockingRegionGate(state, prop.x, prop.y)) continue;
    const d = Math.hypot(prop.x - state.playerX, prop.y - state.playerY);
    if (d <= POI_INTERACT_RADIUS + 10 && d < bestDist) {
      best = prop;
      bestDist = d;
    }
  }
  return best;
}

/** Triggers a one-time precious discovery on a roadside cardboard prop. */
export function interactWithRoadsidePropAction(
  prevState: GameState,
  propId: string,
  registry?: ContentRegistry,
): GameState {
  const prop = ROADSIDE_INTERACTABLE_PROPS.find((p) => p.id === propId);
  if (!prop) return prevState;
  const already = prevState.interactedPropIds ?? [];
  if (already.includes(propId)) return prevState;

  const state = cloneState(prevState);
  state.interactedPropIds = [...already, propId];
  const resolvedRegistry = registry ?? ((state as any).registry as ContentRegistry | undefined);
  let rng = new SeededRng(state.rngState);

  const grantPermanentMaxHp = (amount: number, fullHeal = false): string => {
    state.bonusMaxHp = (state.bonusMaxHp ?? 0) + amount;
    state.maxHp += amount;
    if (fullHeal) {
      state.hp = state.maxHp;
      return `+${amount} Max HP & Full Heal`;
    }
    state.hp = Math.min(state.maxHp, state.hp + amount);
    return `+${amount} Max HP`;
  };

  const grantAttribute = (attr: import('./types').AttributeKey, amount = 1): string => {
    state.attributes[attr] += amount;
    const cls = resolvedRegistry?.classes?.[state.classId];
    const oldMax = state.maxHp;
    if (cls) {
      state.maxHp = computeMaxHp(cls.baseHp, state.attributes) + (state.bonusMaxHp ?? 0);
      if (state.maxHp > oldMax) state.hp += state.maxHp - oldMax;
    } else if (attr === 'vitality') {
      state.maxHp += 5 * amount;
      state.hp += 5 * amount;
    }
    return `+${amount} ${attr.toUpperCase()}`;
  };

  const upgradeRandomCards = (count = 1): string => {
    const upgradedNames: string[] = [];
    for (let i = 0; i < count; i++) {
      const upgradable = state.deck.filter((c) => {
        const d = resolvedRegistry?.cards?.[c.defId];
        return d ? canUpgradeCard(c, d) : c.upgrades < 1;
      });
      if (upgradable.length === 0) break;
      const chosen = rng.pick(upgradable);
      chosen.upgrades += 1;
      const name = resolvedRegistry?.cards?.[chosen.defId]?.name ?? chosen.defId;
      upgradedNames.push(`${name} (+${chosen.upgrades})`);
    }
    if (upgradedNames.length > 0) {
      return `Upgraded ${upgradedNames.join(', ')}`;
    }
    return grantPermanentMaxHp(6);
  };

  const eff = prop.effect;
  let rewardLabel = '';

  if (eff.type === 'attribute') {
    rewardLabel = grantAttribute(eff.attribute, eff.amount ?? 1);
  } else if (eff.type === 'max_hp') {
    rewardLabel = grantPermanentMaxHp(eff.amount, Boolean(eff.fullHeal));
  } else if (eff.type === 'upgrade_card') {
    rewardLabel = upgradeRandomCards(eff.count ?? 1);
  } else if (eff.type === 'purify_card') {
    const curses = state.deck.filter((c) => resolvedRegistry?.cards?.[c.defId]?.type === 'curse');
    const starters = state.deck.filter((c) => {
      const d = resolvedRegistry?.cards?.[c.defId];
      return (
        d?.rarity === 'starter' &&
        (c.defId.endsWith('_strike') || c.defId.endsWith('_defend'))
      );
    });
    const candidates = curses.length > 0 ? curses : starters;
    if (candidates.length > 0 && state.deck.length > 5) {
      const target = rng.pick(candidates);
      state.deck = state.deck.filter((c) => c.uid !== target.uid);
      const name = resolvedRegistry?.cards?.[target.defId]?.name ?? target.defId;
      rewardLabel = `Purified ${name}`;
    } else {
      rewardLabel = grantPermanentMaxHp(8);
    }
  } else if (eff.type === 'gain_card') {
    const pool = resolvedRegistry
      ? Object.values(resolvedRegistry.cards).filter(
          (c) => isCardInClassPool(state.classId, c) && c.rarity === eff.rarity,
        )
      : [];
    if (pool.length > 0) {
      const picked = rng.pick(pool);
      const upgrades = eff.upgraded ? 1 : 0;
      addCardToDeck(state, picked.id, resolvedRegistry, upgrades);
      rewardLabel = `Gained ${picked.name}${upgrades > 0 ? '+' : ''}`;
    } else {
      rewardLabel = grantPermanentMaxHp(8);
    }
  } else if (eff.type === 'gain_relic') {
    const pool = resolvedRegistry
      ? Object.values(resolvedRegistry.relics).filter(
          (r) =>
            eff.rarities.includes(r.rarity as 'common' | 'uncommon' | 'rare') &&
            (!r.classId || r.classId === state.classId) &&
            (!r.pool || r.pool === 'standard'),
        )
      : [];
    if (pool.length > 0) {
      const rel = rng.pick(pool);
      state.rngState = rng.getState();
      const res = addRelicToState(state, rel.id, rel, resolvedRegistry, {
        interactiveChoice: true,
      });
      rng = new SeededRng(state.rngState);
      rewardLabel = res.merged
        ? `Merged ${rel.name} (Lv.${res.oldLevel}→${res.newLevel})`
        : res.dismantledForSouls
          ? `${rel.name} salvaged (+${res.dismantledForSouls} Souls)`
          : `Claimed ${rel.name}`;
    } else {
      rewardLabel = grantPermanentMaxHp(8);
    }
  } else if (eff.type === 'reveal_fog') {
    state.exploredFog.push({ x: prop.x, y: prop.y, r: eff.radius });
    let boonLabel = '';
    if (eff.boon.type === 'attribute') {
      boonLabel = grantAttribute(eff.boon.attribute, 1);
    } else if (eff.boon.type === 'max_hp') {
      boonLabel = grantPermanentMaxHp(eff.boon.amount);
    } else if (eff.boon.type === 'upgrade_card') {
      boonLabel = upgradeRandomCards(eff.boon.count ?? 1);
    }
    rewardLabel = `Fog cleared · ${boonLabel}`;
  }

  state.rngState = rng.getState();
  state.toast = `${prop.name}: ${prop.lore} (${rewardLabel})`;
  return state;
}

/**
 * Returns the undefeated gate boss sealing the region containing world coordinate `(x, y)`,
 * or `null` if the region is open (Region I or its gate boss has been slain).
 */
export function getBlockingRegionGate(
  state: GameState,
  x: number,
  y: number,
): MapNode | null {
  let nearestArea = 0;
  let bestDistSq = Infinity;
  for (const node of getNodeList(state.map.nodes)) {
    const dx = node.x - x;
    const dy = node.y - y;
    const dSq = dx * dx + dy * dy;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      nearestArea = node.areaIndex ?? 0;
    }
  }
  const gateBossId = REGION_GATE_BOSS[nearestArea];
  if (!gateBossId) return null;
  const bossNode = state.map.nodes[gateBossId];
  if (bossNode && !bossNode.cleared) {
    return bossNode;
  }
  return null;
}

function getBlockingGateForNode(
  state: GameState,
  node: import('./types').MapNode,
): import('./types').MapNode | null {
  if (node.lockedByBossId && !state.map.nodes[node.lockedByBossId]?.cleared) {
    return state.map.nodes[node.lockedByBossId] ?? null;
  }
  return getBlockingRegionGate(state, node.x, node.y);
}

/**
 * Updates free-roam world position, reveals Fog of War, discovers nearby POIs,
 * lights touched bonfires, recovers safe bloodstains, and auto-triggers hostile battles
 * when within proximity radius. Enforces undefeated region gate locks.
 */
export function updatePlayerPositionAction(
  prevState: GameState,
  nextX: number,
  nextY: number,
  registry: ContentRegistry,
): GameState {
  if (prevState.gameMode !== 'dev') {
    const nextGate = getBlockingRegionGate(prevState, nextX, nextY);
    if (nextGate) {
      const prevGate = getBlockingRegionGate(prevState, prevState.playerX, prevState.playerY);
      if (prevGate?.id !== nextGate.id) {
        return {
          ...prevState,
          toast: `Sealed by Spectral Mist — slay ${nextGate.name} to enter this region!`,
        };
      }
    }
  }

  let nearestNodeId = prevState.currentNodeId;
  let nearestNodeDist = Infinity;

  // 1. Read-only scan to check hostile triggers, event/treasure/first-shop auto-triggers, bonfire kindles, and bloodstains.
  // True zero-preview discovery: non-boss POIs are NEVER pre-discovered by proximity — players learn by triggering them!
  let kindledBonfire: import('./types').MapNode | null = null;
  let recoveredBloodstain = false;
  let hostileTrigger: import('./types').MapNode | null = null;
  let hostileDist = Infinity;
  let poiAutoTrigger: import('./types').MapNode | null = null;
  let poiAutoDist = Infinity;

  for (const node of getNodeList(prevState.map.nodes)) {
    const d = Math.hypot(node.x - nextX, node.y - nextY);
    if (d < nearestNodeDist) {
      nearestNodeDist = d;
      nearestNodeId = node.id;
    }

    // Auto-kindle bonfires when you walk right onto them (only if not sealed behind an undefeated gate boss, or in DEV mode)
    if (
      !kindledBonfire &&
      node.type === 'bonfire' &&
      !node.lit &&
      d <= POI_TRIGGER_RADIUS &&
      (prevState.gameMode === 'dev' || !getBlockingGateForNode(prevState, node))
    ) {
      kindledBonfire = node;
    }

    // Recover safe bloodstain on contact
    if (
      !recoveredBloodstain &&
      prevState.bloodstain &&
      prevState.bloodstain.nodeId === node.id &&
      (node.type === 'bonfire' || !node.active) &&
      d <= 65
    ) {
      recoveredBloodstain = true;
    }

    // Hostile auto-trigger check (cannot avoid once you step into aggro range!)
    if ((node.type === 'minion' || node.type === 'elite' || node.type === 'boss') && node.active) {
      if (node.lockedByBossId && !prevState.map.nodes[node.lockedByBossId]?.cleared) continue;
      if (prevState.gameMode !== 'dev' && getBlockingRegionGate(prevState, node.x, node.y)) continue;
      const trigR =
        node.type === 'boss'
          ? BOSS_TRIGGER_RADIUS
          : node.type === 'elite'
            ? ELITE_TRIGGER_RADIUS
            : ENEMY_TRIGGER_RADIUS;
      if (d <= trigR && d < hostileDist) {
        hostileTrigger = node;
        hostileDist = d;
      }
    }

    // Non-hostile discovery-by-triggering: active Events, Treasure chests, and first-time Shops auto-trigger on contact
    if (
      ((node.type === 'event' && node.active && !node.cleared) ||
        (node.type === 'treasure' && node.active && !node.cleared) ||
        (node.type === 'shop' && !node.discovered)) &&
      d <= POI_TRIGGER_RADIUS &&
      d < poiAutoDist
    ) {
      if (prevState.gameMode !== 'dev' && getBlockingGateForNode(prevState, node)) continue;
      poiAutoTrigger = node;
      poiAutoDist = d;
    }
  }

  // Only deep-clone when transitioning into combat or triggering an event/chest/first-time shop
  if (hostileTrigger) {
    const state = cloneState(prevState);
    state.playerX = nextX;
    state.playerY = nextY;
    addExploredFogCircle(state, nextX, nextY);
    if (kindledBonfire && state.map.nodes[kindledBonfire.id]) {
      const bf = state.map.nodes[kindledBonfire.id];
      bf.lit = true;
      bf.cleared = true;
      bf.discovered = true;
      bf.visited = true;
      state.lastBonfireNodeId = bf.id;
    }
    if (recoveredBloodstain && state.bloodstain) {
      state.souls += state.bloodstain.souls;
      state.bloodstain = null;
    }
    const triggerNode = state.map.nodes[hostileTrigger.id];
    triggerNode.discovered = true;
    triggerNode.visited = true;
    state.currentNodeId = triggerNode.id;
    state.toast = null;
    return startCombat(state, triggerNode, registry);
  }

  if (poiAutoTrigger) {
    const state = cloneState(prevState);
    state.playerX = nextX;
    state.playerY = nextY;
    addExploredFogCircle(state, nextX, nextY);
    if (kindledBonfire && state.map.nodes[kindledBonfire.id]) {
      const bf = state.map.nodes[kindledBonfire.id];
      bf.lit = true;
      bf.cleared = true;
      bf.discovered = true;
      bf.visited = true;
      state.lastBonfireNodeId = bf.id;
    }
    if (recoveredBloodstain && state.bloodstain) {
      state.souls += state.bloodstain.souls;
      state.bloodstain = null;
    }
    const triggerNode = state.map.nodes[poiAutoTrigger.id];
    triggerNode.discovered = true;
    triggerNode.visited = true;
    state.currentNodeId = triggerNode.id;
    state.toast = null;
    if (triggerNode.type === 'event') {
      state.event = {
        nodeId: triggerNode.id,
        eventId: triggerNode.eventId ?? Object.keys(registry.events)[0],
        resolved: false,
        outcomeText: '',
      };
      state.screen = 'event';
      return state;
    }
    if (triggerNode.type === 'treasure') {
      return openTreasureNode(state, triggerNode, registry);
    }
    if (triggerNode.type === 'shop') {
      return openShop(state, triggerNode.id, registry);
    }
  }

  // Fast path: structural sharing (zero full JSON clone during free-roam walking!)
  let nextNodes = prevState.map.nodes;
  if (kindledBonfire) {
    nextNodes = { ...prevState.map.nodes };
    nextNodes[kindledBonfire.id] = {
      ...nextNodes[kindledBonfire.id],
      lit: true,
      cleared: true,
      discovered: true,
      visited: true,
    };
  }

  const nextMap = nextNodes === prevState.map.nodes ? prevState.map : { ...prevState.map, nodes: nextNodes };
  const nextFog = shouldAddFogCircle(prevState.exploredFog, nextX, nextY)
    ? [...prevState.exploredFog, { x: Math.round(nextX), y: Math.round(nextY), r: FOG_LANTERN_RADIUS }]
    : prevState.exploredFog;

  let nextToast = prevState.toast;
  let nextSouls = prevState.souls;
  let nextBloodstain = prevState.bloodstain;
  let nextLastBonfire = prevState.lastBonfireNodeId;

  if (kindledBonfire) {
    nextLastBonfire = kindledBonfire.id;
    nextToast = `Bonfire Lit: ${kindledBonfire.name} (Fast Travel unlocked!)`;
  }
  if (recoveredBloodstain && prevState.bloodstain) {
    nextSouls = prevState.souls + prevState.bloodstain.souls;
    nextToast = `Recovered ${prevState.bloodstain.souls} Souls from your Bloodstain!`;
    nextBloodstain = null;
  }

  return {
    ...prevState,
    playerX: nextX,
    playerY: nextY,
    exploredFog: nextFog,
    map: nextMap,
    currentNodeId: nearestNodeDist <= 140 ? nearestNodeId : prevState.currentNodeId,
    lastBonfireNodeId: nextLastBonfire,
    souls: nextSouls,
    bloodstain: nextBloodstain,
    toast: nextToast,
  };
}

function openTreasureNode(
  state: GameState,
  node: import('./types').MapNode,
  registry: ContentRegistry,
): GameState {
  let rng = new SeededRng(state.rngState);
  node.cleared = true;
  node.active = false;
  const rareRelics = Object.values(registry.relics).filter(
    (r) =>
      (r.rarity === 'uncommon' || r.rarity === 'rare') &&
      (!r.classId || r.classId === state.classId) &&
      (!r.pool || r.pool === 'standard'),
  );
  const relicDropId = rareRelics.length > 0 ? rng.pick(rareRelics).id : null;
  const rareCards = Object.values(registry.cards).filter(
    (c) => isCardInClassPool(state.classId, c) && (c.rarity === 'rare' || c.rarity === 'uncommon'),
  );
  const shuffled = rng.shuffle(rareCards);
  // Cursed Key authentic StS Boss Relic drawback: opening a Treasure chest adds a Curse to your deck!
  const hasCursedKey = state.relics.some((r) => r.equipped && r.defId === 'cursed_key');
  if (hasCursedKey) {
    const curseDefs = Object.values(registry.cards).filter((c) => c.type === 'curse');
    if (curseDefs.length > 0) {
      const curseDef = rng.pick(curseDefs);
      const { maxHpGained: fishMaxHp } = addCardToDeck(state, curseDef.id, registry);
      state.toast =
        fishMaxHp > 0
          ? `Cursed Key: ${curseDef.name} latched onto your deck! (Porcelain Carp: +${fishMaxHp} Max HP)`
          : `Cursed Key: ${curseDef.name} latched onto your deck!`;
    }
  }
  state.rngState = rng.getState();
  const cardChoiceCount = getCardRewardChoiceCount(state, registry);
  // One-time Treasure Chests grant permanent +10 Max HP and a generous 5x-level Soul hoard alongside their Relic + Card!
  state.bonusMaxHp = (state.bonusMaxHp ?? 0) + 10;
  state.maxHp += 10;
  state.hp = Math.min(state.maxHp, state.hp + 10);
  const chestLevelCost = getAttributeLevelUpCost(state.level, 'vitality', state.attributes.vitality);
  const chestSouls = Math.max(350, Math.round((chestLevelCost * 5) / 10) * 10);
  state.reward = {
    sourceNodeId: node.id,
    soulsGained: chestSouls,
    recoveredBloodstainSouls: 0,
    cardChoices: shuffled.slice(0, cardChoiceCount).map((c) => c.id),
    cardClaimed: false,
    relicDropId,
    relicClaimed: relicDropId === null,
    relicPouchGained: false,
    isBoss: false,
  };
  state.souls += chestSouls;
  state.stats.soulsEarned += chestSouls;
  if (!state.toast) {
    state.toast = `Treasure Vault opened! (+10 Max HP & +${chestSouls} Souls)`;
  }
  state.screen = 'reward';
  return state;
}

/**
 * Triggers a friendly POI (Bonfire, Shop, Event, Treasure) when the player clicks it or presses Interact.
 * Bonfires can be teleported to from anywhere once lit/discovered (or anytime in dev mode).
 */
export function interactWithNodeAction(
  prevState: GameState,
  nodeId: string,
  registry: ContentRegistry,
): GameState {
  if (prevState.screen !== 'map') return prevState;
  const rawNode = prevState.map.nodes[nodeId];
  if (!rawNode) return prevState;

  const isDev = prevState.gameMode === 'dev';
  const dist = Math.hypot(rawNode.x - prevState.playerX, rawNode.y - prevState.playerY);

  // Bonfire fast-travel right from the beginning!
  if (rawNode.type === 'bonfire') {
    if (!isDev) {
      const blockingBoss = getBlockingGateForNode(prevState, rawNode);
      if (blockingBoss) {
        const blocked = cloneState(prevState);
        blocked.toast = `Sealed by Spectral Mist — slay ${blockingBoss.name} first!`;
        return blocked;
      }
    }
    const canTeleport = Boolean(rawNode.lit || rawNode.discovered || isDev || dist <= POI_INTERACT_RADIUS);
    if (!canTeleport) return prevState;
    const state = cloneState(prevState);
    const node = state.map.nodes[nodeId];
    node.discovered = true;
    node.visited = true;
    if (!node.lit) {
      node.lit = true;
      node.cleared = true;
    }
    state.playerX = node.x;
    state.playerY = node.y;
    addExploredFogCircle(state, node.x, node.y);
    state.currentNodeId = node.id;
    state.lastBonfireNodeId = node.id;
    state.screen = 'bonfire';
    state.toast = dist > POI_INTERACT_RADIUS ? `Warped to ${node.name}.` : null;
    return state;
  }

  // Friendly POIs require standing within interact range (or dev mode direct click)
  if (rawNode.type === 'shop' || rawNode.type === 'event' || rawNode.type === 'treasure') {
    if (!isDev) {
      const blockingBoss = getBlockingGateForNode(prevState, rawNode);
      if (blockingBoss) {
        const blocked = cloneState(prevState);
        blocked.toast = `Sealed by Spectral Mist — slay ${blockingBoss.name} first!`;
        return blocked;
      }
      if (dist > POI_INTERACT_RADIUS) return prevState;
    }
    const state = cloneState(prevState);
    const node = state.map.nodes[nodeId];
    node.discovered = true;
    node.visited = true;
    state.currentNodeId = node.id;
    state.playerX = node.x;
    state.playerY = node.y;
    addExploredFogCircle(state, node.x, node.y);
    state.toast = null;

    if (node.type === 'shop') {
      return openShop(state, node.id, registry);
    }
    if (node.type === 'event' && node.active) {
      state.event = {
        nodeId: node.id,
        eventId: node.eventId ?? Object.keys(registry.events)[0],
        resolved: false,
        outcomeText: '',
      };
      state.screen = 'event';
      return state;
    }
    if (node.type === 'treasure' && node.active) {
      return openTreasureNode(state, node, registry);
    }
    return state;
  }

  // Hostile node: in dev mode clicking engages directly; in normal mode walk close to auto-trigger
  if (isDev && rawNode.active) {
    const locked = Boolean(
      rawNode.lockedByBossId && !prevState.map.nodes[rawNode.lockedByBossId]?.cleared,
    );
    if (locked) return prevState;
    const state = cloneState(prevState);
    const node = state.map.nodes[nodeId];
    node.discovered = true;
    node.visited = true;
    state.currentNodeId = node.id;
    state.playerX = node.x;
    state.playerY = node.y;
    addExploredFogCircle(state, node.x, node.y);
    return startCombat(state, node, registry);
  }

  return prevState;
}

/**
 * Finds the shortest SAFE path from currentNodeId to targetNodeId.
 * - Intermediate nodes must be unlocked, discovered, and NOT an active undefeated combat node.
 * - The target node itself may be an active combat node (auto-triggered on arrival!).
 */
export function findSafePathToNode(state: GameState, targetNodeId: string): string[] | null {
  const startId = state.currentNodeId;
  const target = state.map.nodes[targetNodeId];
  if (!state.map.nodes[startId] || !target) return null;
  if (targetNodeId === startId) return [startId];
  const isReachableNode = (nid: string): boolean => {
    if (isNodeDiscovered(state, nid)) return true;
    const n = state.map.nodes[nid];
    return Boolean(n && n.connections.some((cid) => state.map.nodes[cid]?.visited));
  };

  if (target.lockedByBossId && !state.map.nodes[target.lockedByBossId]?.cleared) return null;
  if (!isReachableNode(targetNodeId)) return null;

  const isCombatBlocking = (nid: string): boolean => {
    const n = state.map.nodes[nid];
    if (!n) return true;
    return (n.type === 'minion' || n.type === 'elite' || n.type === 'boss') && n.active;
  };

  const visited = new Set<string>([startId]);
  const parent: Record<string, string> = {};
  const queue: string[] = [startId];

  while (queue.length > 0) {
    const curId = queue.shift()!;
    const curNode = state.map.nodes[curId];
    if (!curNode) continue;

    for (const nxtId of curNode.connections) {
      if (visited.has(nxtId)) continue;
      const nxt = state.map.nodes[nxtId];
      if (!nxt) continue;
      if (nxt.lockedByBossId && !state.map.nodes[nxt.lockedByBossId]?.cleared) continue;
      if (!isReachableNode(nxtId)) continue;

      if (nxtId === targetNodeId) {
        const path: string[] = [targetNodeId];
        let step = curId;
        while (step !== startId) {
          path.push(step);
          step = parent[step];
        }
        path.push(startId);
        return path.reverse();
      }

      // Intermediate nodes MUST be safe (cannot walk past active enemies!)
      if (isCombatBlocking(nxtId)) continue;
      visited.add(nxtId);
      parent[nxtId] = curId;
      queue.push(nxtId);
    }
  }
  return null;
}

export function canTravelToNode(state: GameState, targetNodeId: string): boolean {
  return findSafePathToNode(state, targetNodeId) !== null;
}

export function toggleGameModeAction(prevState: GameState): GameState {
  const state = cloneState(prevState);
  state.gameMode = state.gameMode === 'dev' ? 'normal' : 'dev';
  state.toast =
    state.gameMode === 'dev'
      ? 'DEV Mode: Full World Map & dev controls revealed.'
      : 'PROD Mode: Fog of War enabled — explore to uncover the map.';
  return state;
}

export function moveToNode(
  prevState: GameState,
  targetNodeId: string,
  registry: ContentRegistry,
): GameState {
  const path = findSafePathToNode(prevState, targetNodeId);
  if (!path) return prevState;
  const state = cloneState(prevState);

  // Walk along every intermediate safe node, marking visited & recovering any safe bloodstain along the way
  for (let i = 1; i < path.length - 1; i++) {
    const mid = state.map.nodes[path[i]];
    if (mid) {
      mid.visited = true;
      if (mid.type === 'bonfire' && !mid.lit) {
        mid.lit = true;
        mid.cleared = true;
      }
      if (state.bloodstain && state.bloodstain.nodeId === mid.id && !mid.active) {
        state.souls += state.bloodstain.souls;
        state.bloodstain = null;
      }
    }
  }

  const node = state.map.nodes[targetNodeId];
  state.currentNodeId = targetNodeId;
  state.playerX = node.x;
  state.playerY = node.y;
  addExploredFogCircle(state, node.x, node.y);
  node.visited = true;
  node.discovered = true;
  state.toast = null;

  // Non-combat bloodstain recovery (if somehow on a safe node)
  if (
    state.bloodstain &&
    state.bloodstain.nodeId === targetNodeId &&
    (node.type === 'bonfire' || !node.active)
  ) {
    state.souls += state.bloodstain.souls;
    state.toast = `Recovered ${state.bloodstain.souls} Souls from your Bloodstain!`;
    state.bloodstain = null;
  }

  if (node.type === 'bonfire') {
    if (!node.lit) {
      node.lit = true;
      node.cleared = true;
      state.toast = `Bonfire Lit: ${node.name}!`;
    }
    state.lastBonfireNodeId = node.id;
    state.screen = 'bonfire';
    return state;
  }

  if ((node.type === 'minion' || node.type === 'elite' || node.type === 'boss') && node.active) {
    return startCombat(state, node, registry);
  }

  if (node.type === 'shop') {
    return openShop(state, node.id, registry);
  }

  if (node.type === 'event' && node.active) {
    state.event = {
      nodeId: node.id,
      eventId: node.eventId ?? Object.keys(registry.events)[0],
      resolved: false,
      outcomeText: '',
    };
    state.screen = 'event';
    return state;
  }

  if (node.type === 'treasure' && node.active) {
    return openTreasureNode(state, node, registry);
  }

  state.screen = 'map';
  return state;
}

export function restAtBonfire(prevState: GameState, registry?: ContentRegistry): GameState {
  const state = cloneState(prevState);
  const equippedRelics = getEquippedRelics(state);
  if (equippedRelics.some((r) => r.defId === 'coffee_dripper')) {
    state.toast = 'Bitter Alembic: You can no longer Rest at Bonfires.';
    return state;
  }
  state.hp = state.maxHp;
  respawnMinionNodes(state.map);
  state.toast =
    'Rested at Bonfire. HP restored — fallen minions & Soul-Bounty Elites have risen again.';

  let pillowBlock = 0;
  const pillow = equippedRelics.find((r) => r.defId === 'regal_pillow');
  if (pillow) {
    const pillowDef = registry?.relics['regal_pillow'];
    const val = pillowDef ? getRelicValue(pillowDef, pillow.copies) : getRegalPillowBlock(pillow.copies);
    if (val > 0) {
      state.nextCombatBonusBlock = Math.max(state.nextCombatBonusBlock ?? 0, val);
      pillowBlock = state.nextCombatBonusBlock;
      state.toast = `Rested at Bonfire. HP restored — Regal Pillow: +${pillowBlock} Block on your next combat.`;
    }
  }

  const resolvedRegistry = registry ?? ((state as any).registry as ContentRegistry | undefined);
  const dreamCatcher = equippedRelics.find((r) => r.defId === 'dream_catcher');
  if (!Array.isArray(state.restedBonfireIds)) {
    state.restedBonfireIds = [];
  }
  if (
    dreamCatcher &&
    resolvedRegistry &&
    !state.restedBonfireIds.includes(state.currentNodeId)
  ) {
    const classPool = Object.values(resolvedRegistry.cards).filter(
      (c) => isCardInClassPool(state.classId, c) && !c.excludeFromRewards,
    );
    if (classPool.length > 0) {
      const rng = new SeededRng(state.rngState);
      const cardChoiceCount = getCardRewardChoiceCount(state, resolvedRegistry);
      const cardChoices = rng
        .shuffle(classPool)
        .slice(0, cardChoiceCount)
        .map((c) => c.id);
      state.rngState = rng.getState();
      state.restedBonfireIds.push(state.currentNodeId);
      state.reward = {
        sourceNodeId: state.currentNodeId,
        soulsGained: 0,
        recoveredBloodstainSouls: 0,
        cardChoices,
        cardClaimed: false,
        relicDropId: null,
        relicClaimed: true,
        relicPouchGained: false,
        isBoss: false,
      };
      state.screen = 'reward';
      state.toast =
        pillowBlock > 0
          ? `Rested at Bonfire. HP restored — Regal Pillow: +${pillowBlock} Block on your next combat; Dream Catcher: choose a card reward!`
          : 'Rested at Bonfire. HP restored — Dream Catcher: choose a card reward!';
    }
  }

  return state;
}

export function levelUpAttribute(
  prevState: GameState,
  attr: AttributeKey,
  registry: ContentRegistry,
): GameState {
  const state = cloneState(prevState);
  const cost = getAttributeLevelUpCost(state.level, attr, state.attributes[attr]);
  if (state.souls < cost) {
    state.toast = `Need ${cost} Souls to raise ${attr}.`;
    return state;
  }
  state.souls -= cost;
  state.level += 1;
  state.attributes[attr] += 1;

  const cls = registry.classes[state.classId];
  const oldMax = state.maxHp;
  state.maxHp = computeMaxHp(cls?.baseHp ?? 60, state.attributes) + (state.bonusMaxHp ?? 0);
  if (state.maxHp > oldMax) {
    state.hp += state.maxHp - oldMax;
  }
  state.toast = `Raised ${attr.toUpperCase()} to ${state.attributes[attr]}!`;
  return state;
}

export function getCardUpgradeCost(upgrades: number): number {
  return 65 + upgrades * 55;
}

export function getPurifyCost(
  purifiesUsed: number,
  state?: GameState,
  registry?: ContentRegistry,
): number {
  if (state) {
    const mask = getEquippedRelics(state).find((r) => r.defId === 'smiling_mask');
    if (mask) {
      const maskDef = registry?.relics['smiling_mask'];
      return maskDef ? getRelicValue(maskDef, mask.copies) : getSmilingMaskPurifyCost(mask.copies);
    }
  }
  return 60 + purifiesUsed * 35;
}

export function getShopPurifyCost(
  purifiesUsed: number,
  state?: GameState,
  registry?: ContentRegistry,
): number {
  return applyShopDiscount(getPurifyCost(purifiesUsed, state, registry), state, registry);
}

export function upgradeCardAtBonfire(
  prevState: GameState,
  cardUid: string,
  registry: ContentRegistry,
): GameState {
  const state = cloneState(prevState);
  if (getEquippedRelics(state).some((r) => r.defId === 'fusion_hammer')) {
    state.toast = 'Sealed Mallet: You can no longer Reinforce cards at Bonfires.';
    return state;
  }
  const card = state.deck.find((c) => c.uid === cardUid);
  if (!card) return state;
  const def = registry.cards[card.defId];
  if (!def || !canUpgradeCard(card, def)) return state;

  const cost = getCardUpgradeCost(card.upgrades);
  if (state.souls < cost) {
    state.toast = `Need ${cost} Souls to reinforce ${def.name}.`;
    return state;
  }
  state.souls -= cost;
  card.upgrades += 1;
  state.toast = `Reinforced ${def.name} (+${card.upgrades})!`;
  return state;
}

export function purifyCardAtBonfire(
  prevState: GameState,
  cardUid: string,
  registry?: ContentRegistry,
): GameState {
  const state = cloneState(prevState);
  if (state.deck.length <= 5) {
    state.toast = 'Deck cannot go below 5 cards.';
    return state;
  }
  const cost = getPurifyCost(state.purifiesUsed, state, registry);
  if (state.souls < cost) {
    state.toast = `Need ${cost} Souls to purify a card.`;
    return state;
  }
  const idx = state.deck.findIndex((c) => c.uid === cardUid);
  if (idx === -1) return state;
  if (state.deck[idx].defId === 'necronomicurse') {
    state.toast = 'Ashbound Curse cannot be purified from your deck.';
    return state;
  }
  state.souls -= cost;
  state.purifiesUsed += 1;
  state.deck.splice(idx, 1);
  state.toast = 'Card purified from your deck.';
  return state;
}

export function fastTravelToBonfire(prevState: GameState, bonfireNodeId: string): GameState {
  const target = prevState.map.nodes[bonfireNodeId];
  if (!target || target.type !== 'bonfire' || (!target.lit && prevState.gameMode !== 'dev')) return prevState;
  if (prevState.gameMode !== 'dev') {
    const blockingBoss = getBlockingGateForNode(prevState, target);
    if (blockingBoss) {
      const blocked = cloneState(prevState);
      blocked.toast = `Sealed by Spectral Mist — slay ${blockingBoss.name} first!`;
      return blocked;
    }
  }
  const state = cloneState(prevState);
  const node = state.map.nodes[bonfireNodeId];
  node.lit = true;
  node.discovered = true;
  node.visited = true;
  state.currentNodeId = bonfireNodeId;
  state.lastBonfireNodeId = bonfireNodeId;
  state.playerX = node.x;
  state.playerY = node.y;
  addExploredFogCircle(state, node.x, node.y);
  state.screen = 'bonfire';
  state.toast = `Warped to ${target.name}.`;
  return state;
}

export function toggleEquipRelicAction(
  prevState: GameState,
  defId: string,
  registry?: ContentRegistry,
): GameState {
  const state = cloneState(prevState);
  const res = toggleEquipRelic(state, defId, registry?.relics[defId]);
  if (!res.ok && res.reason) {
    state.toast = res.reason;
  }
  return state;
}

export function dismantleRelicAction(
  prevState: GameState,
  defId: string,
  registry?: ContentRegistry,
): GameState {
  const state = cloneState(prevState);
  const res = dismantleRelic(state, defId, registry?.relics[defId]);
  if (res.ok) {
    state.toast = `Dismantled relic for +${res.soulsGained} Souls.`;
  } else if (res.reason) {
    state.toast = res.reason;
  }
  return state;
}

export function bottleRelicCardAction(
  prevState: GameState,
  relicDefId: string,
  cardUid: string,
  registry?: ContentRegistry,
): GameState {
  const state = cloneState(prevState);
  const res = bottleRelicCard(state, relicDefId, cardUid, registry);
  if (!res.ok && res.reason) {
    state.toast = res.reason;
  }
  return state;
}

export function resolveDeckChoiceAction(
  prevState: GameState,
  selectedUids: string[],
  registry: ContentRegistry,
): GameState {
  const state = cloneState(prevState);
  const choice = state.pendingDeckChoice;
  if (!choice) return state;

  const allowed = new Set(choice.candidateUids);
  const picked = Array.from(new Set(selectedUids)).filter((uid) => allowed.has(uid));

  if (picked.length < choice.minSelect || picked.length > choice.maxSelect) {
    return prevState;
  }

  switch (choice.kind) {
    case 'bottle_card': {
      const targetUid = picked[0];
      if (choice.relicDefId && targetUid) {
        const res = bottleRelicCard(state, choice.relicDefId, targetUid, registry);
        if (!res.ok) {
          state.toast = res.reason ?? 'Could not seal that card.';
          return state;
        }
        const card = state.deck.find((c) => c.uid === targetUid);
        const cardName = card ? (registry.cards[card.defId]?.name ?? card.defId) : 'Card';
        const suffix = card && card.upgrades > 0 ? `+${card.upgrades > 1 ? card.upgrades : ''}` : '';
        state.toast = `${choice.title}: Sealed ${cardName}${suffix} — starts every combat in your hand!`;
      }
      break;
    }
    case 'remove_cards': {
      const removed = removeDeckCardUids(state, picked);
      if (removed.length > 0) {
        const names = removed
          .map((c) => registry.cards[c.defId]?.name ?? c.defId)
          .join(', ');
        state.toast = `${choice.title}: Removed ${names} from your deck.`;
      } else {
        state.toast = `${choice.title}: Kept all cards.`;
      }
      break;
    }
    case 'transform_upgrade_cards': {
      const created = transformDeckCardUids(state, picked, registry, true);
      if (created.length > 0) {
        const names = created
          .map((c) => {
            const base = registry.cards[c.defId]?.name ?? c.defId;
            return c.upgrades > 0 ? `${base}+` : base;
          })
          .join(', ');
        state.toast = `${choice.title}: Transformed into ${names}!`;
      }
      break;
    }
    case 'empower_starter_card': {
      const targetUid = picked[0];
      const empowered = targetUid ? empowerStarterCardByUid(state, targetUid, registry) : null;
      if (empowered) {
        const name = registry.cards[empowered.defId]?.name ?? empowered.defId;
        state.toast = `${choice.title}: Permanently empowered ${name} (+${empowered.upgrades})!`;
      }
      break;
    }
    case 'event_upgrade_card': {
      const targetUid = picked[0];
      const card = targetUid ? state.deck.find((c) => c.uid === targetUid) : undefined;
      if (card) {
        const cardDef = registry.cards[card.defId];
        if (cardDef && canUpgradeCard(card, cardDef)) {
          card.upgrades += 1;
        }
        const name = cardDef?.name ?? card.defId;
        if (state.event && (!choice.eventContext || state.event.nodeId === choice.eventContext.nodeId)) {
          state.event.outcomeDetails = {
            ...(state.event.outcomeDetails ?? {}),
            upgradedCardUid: card.uid,
          };
          state.event.outcomeText = `A pale flame tempered your ${name} (+${card.upgrades})!`;
          state.event.resolved = true;
          const node = state.map.nodes[state.event.nodeId];
          if (node) {
            node.cleared = true;
            node.active = false;
          }
        }
        state.toast = `Tempered ${name} (+${card.upgrades})!`;
      }
      break;
    }
  }

  const queue = Array.isArray(state.pendingDeckChoiceQueue) ? [...state.pendingDeckChoiceQueue] : [];
  state.pendingDeckChoice = queue.length > 0 ? queue.shift()! : null;
  state.pendingDeckChoiceQueue = queue;
  return state;
}

export function playCardAction(
  prevState: GameState,
  cardUid: string,
  targetEnemyUid: string | undefined,
  registry: ContentRegistry,
): GameState {
  const state = cloneState(prevState);
  return playCardInCombat(state, cardUid, targetEnemyUid, registry);
}

export function endTurnAction(prevState: GameState, registry: ContentRegistry): GameState {
  const state = cloneState(prevState);
  return endPlayerTurn(state, registry);
}

export function beginEnemyTurnAction(prevState: GameState, registry: ContentRegistry): GameState {
  const state = cloneState(prevState);
  return beginEnemyTurnPhase(state, registry);
}

export function continueEnemyTurnAction(prevState: GameState, registry: ContentRegistry): GameState {
  const state = cloneState(prevState);
  return continueEnemyTurnPhase(state, registry);
}

export function resolveEnemyStepAction(
  prevState: GameState,
  enemyUid: string,
  registry: ContentRegistry,
): GameState {
  const state = cloneState(prevState);
  return resolveSingleEnemyTurn(state, enemyUid, registry);
}

export function finishEnemyTurnAction(prevState: GameState, registry: ContentRegistry): GameState {
  const state = cloneState(prevState);
  return finishEnemyTurnPhase(state, registry);
}

export function resolveCombatChoiceAction(
  prevState: GameState,
  selectedUids: string[],
  registry: ContentRegistry,
): GameState {
  const state = cloneState(prevState);
  return resolveCombatChoice(state, selectedUids, registry);
}

/** Adds a card to the player's master deck and triggers equipped on-deck-add relics (e.g. Porcelain Carp, Eggs). */
export function addCardToDeck(
  state: GameState,
  cardDefId: string,
  registry?: ContentRegistry,
  upgrades = 0,
): { card: CardInstance; soulsGained: number; maxHpGained: number; upgradedByEgg: boolean } {
  const resolvedRegistry = registry ?? ((state as any).registry as ContentRegistry | undefined);
  const equippedRelics = getEquippedRelics(state);

  state.uidCounter += 1;
  const card: CardInstance = {
    uid: `card_${state.uidCounter}`,
    defId: cardDefId,
    upgrades,
  };

  let upgradedByEgg = false;
  if (equippedRelics.some((r) => r.defId === 'molten_egg')) {
    const cardDef = resolvedRegistry?.cards[cardDefId];
    if (cardDef && cardDef.type === 'attack' && canUpgradeCard(card, cardDef)) {
      card.upgrades += 1;
      upgradedByEgg = true;
    }
  }
  if (!upgradedByEgg && equippedRelics.some((r) => r.defId === 'toxic_egg')) {
    const cardDef = resolvedRegistry?.cards[cardDefId];
    if (cardDef && cardDef.type === 'skill' && canUpgradeCard(card, cardDef)) {
      card.upgrades += 1;
      upgradedByEgg = true;
    }
  }
  if (!upgradedByEgg && equippedRelics.some((r) => r.defId === 'frozen_egg')) {
    const cardDef = resolvedRegistry?.cards[cardDefId];
    if (cardDef && cardDef.type === 'power' && canUpgradeCard(card, cardDef)) {
      card.upgrades += 1;
      upgradedByEgg = true;
    }
  }

  state.deck.push(card);

  const soulsGained = 0;
  let maxHpGained = 0;
  const fish = equippedRelics.find((r) => r.defId === 'ceramic_fish');
  if (fish) {
    const fishDef = resolvedRegistry?.relics['ceramic_fish'];
    const val = fishDef ? getRelicValue(fishDef, fish.copies) : getCeramicFishSouls(fish.copies);
    if (val > 0) {
      state.bonusMaxHp = (state.bonusMaxHp ?? 0) + val;
      state.maxHp += val;
      state.hp += val;
      maxHpGained += val;
    }
  }

  return { card, soulsGained, maxHpGained, upgradedByEgg };
}

export function claimCardReward(
  prevState: GameState,
  cardDefId: string | null,
  registry?: ContentRegistry,
): GameState {
  const state = cloneState(prevState);
  if (!state.reward || state.reward.cardClaimed) return state;
  if (cardDefId) {
    const { maxHpGained, upgradedByEgg } = addCardToDeck(state, cardDefId, registry);
    if (upgradedByEgg && maxHpGained > 0) {
      state.toast = `Egg upgraded your card! Porcelain Carp: +${maxHpGained} Max HP!`;
    } else if (upgradedByEgg) {
      state.toast = 'Egg upgraded your card upon addition!';
    } else if (maxHpGained > 0) {
      state.toast = `Porcelain Carp: +${maxHpGained} Max HP!`;
    }
  }
  state.reward.cardClaimed = true;
  return state;
}

export function claimRelicReward(
  prevState: GameState,
  registry: ContentRegistry,
  relicIndex?: number,
): GameState {
  const state = cloneState(prevState);
  if (!state.reward) return state;

  const extraDrops = state.reward.extraRelicDrops ?? [];
  const targetIdx =
    typeof relicIndex === 'number'
      ? relicIndex
      : !state.reward.relicClaimed && state.reward.relicDropId
        ? 0
        : (() => {
            const extraIdx = extraDrops.findIndex(
              (entry) => !entry.relicClaimed && Boolean(entry.relicDropId),
            );
            return extraIdx !== -1 ? extraIdx + 1 : -1;
          })();

  if (targetIdx === 0) {
    if (state.reward.relicClaimed || !state.reward.relicDropId) return state;
    const def = registry.relics[state.reward.relicDropId];
    if (!def) return state;
    const res = addRelicToState(state, state.reward.relicDropId, def, registry, {
      interactiveChoice: true,
    });
    state.reward.relicClaimed = true;
    state.reward.relicMergeInfo = {
      merged: res.merged,
      oldLevel: res.oldLevel,
      newLevel: res.newLevel,
      dismantledForSouls: res.dismantledForSouls,
    };
    return state;
  }

  if (targetIdx >= 1) {
    const extraEntry = extraDrops[targetIdx - 1];
    if (!extraEntry || extraEntry.relicClaimed || !extraEntry.relicDropId) return state;
    const def = registry.relics[extraEntry.relicDropId];
    if (!def) return state;
    const res = addRelicToState(state, extraEntry.relicDropId, def, registry, {
      interactiveChoice: true,
    });
    extraEntry.relicClaimed = true;
    extraEntry.relicMergeInfo = {
      merged: res.merged,
      oldLevel: res.oldLevel,
      newLevel: res.newLevel,
      dismantledForSouls: res.dismantledForSouls,
    };
    return state;
  }

  return state;
}

export function finishReward(prevState: GameState): GameState {
  const state = cloneState(prevState);
  const srcId = state.reward?.sourceNodeId;
  const wasFinalBoss = state.map.finalBossNodeId
    ? srcId === state.map.finalBossNodeId
    : Boolean(state.reward?.isBoss);
  state.reward = null;
  state.combat = null;
  if (wasFinalBoss) {
    state.screen = 'victory';
  } else {
    state.screen = 'map';
  }
  return state;
}

export function getShopRegionPriceMultiplier(areaIndex: number): number {
  const clamped = Math.max(0, Math.min(5, areaIndex));
  return 1 + clamped * 0.35;
}

function getShopItemBasePrice(
  item: ShopItem,
  registry: ContentRegistry,
  areaIndex = 0,
): number | null {
  const mult = getShopRegionPriceMultiplier(areaIndex);
  if (item.kind === 'card') {
    const c = registry.cards[item.defId];
    if (!c) return null;
    const base = c.rarity === 'rare' ? 140 : c.rarity === 'uncommon' ? 95 : 65;
    return Math.round((base * mult) / 5) * 5;
  }
  const r = registry.relics[item.defId];
  if (!r) return null;
  const base = r.rarity === 'rare' ? 210 : 145;
  return Math.round((base * mult) / 5) * 5;
}

function syncShopDiscounts(shop: ShopState, state: GameState, registry: ContentRegistry): void {
  const areaIndex = state.map.nodes[shop.nodeId]?.areaIndex ?? 0;
  for (const item of shop.items) {
    if (item.sold) continue;
    const basePrice = getShopItemBasePrice(item, registry, areaIndex);
    if (basePrice !== null) {
      item.price = applyShopDiscount(basePrice, state, registry);
    }
  }
  if (!shop.purifyUsed) {
    shop.purifyCost = getShopPurifyCost(state.purifiesUsed, state, registry);
  }
}

function openShop(state: GameState, nodeId: string, registry: ContentRegistry): GameState {
  if (!state.shopsByNodeId) state.shopsByNodeId = {};
  const existing =
    state.shopsByNodeId[nodeId] ?? (state.shop && state.shop.nodeId === nodeId ? state.shop : null);
  if (existing) {
    syncShopDiscounts(existing, state, registry);
    state.shopsByNodeId[nodeId] = existing;
    state.shop = existing;
    state.screen = 'shop';
    return state;
  }
  const areaIndex = state.map.nodes[nodeId]?.areaIndex ?? 0;
  const regionMult = getShopRegionPriceMultiplier(areaIndex);
  const rng = new SeededRng(state.rngState ^ 0x7777);
  const buyableCards = Object.values(registry.cards).filter((c) =>
    isCardInClassPool(state.classId, c),
  );
  const buyableRelics = Object.values(registry.relics).filter(
    (r) =>
      r.rarity !== 'starter' &&
      r.rarity !== 'boss' &&
      (!r.classId || r.classId === state.classId) &&
      (!r.pool || r.pool === 'standard' || r.pool === 'shop'),
  );

  const preferredArch = getClassArchetype(state.classId);
  const classCards = buyableCards.filter((c) => c.archetype === preferredArch);
  const colorlessCards = buyableCards.filter((c) => c.archetype === 'colorless');

  const items: ShopItem[] = [];
  // Regions III-VI merchants curate higher-tier Uncommon/Rare class cards
  let pickedClassCards: typeof classCards;
  if (areaIndex >= 2) {
    const highTierClass = classCards.filter((c) => c.rarity === 'rare' || c.rarity === 'uncommon');
    const firstTwo = rng.shuffle(highTierClass).slice(0, 2);
    const remainingClass = classCards.filter((c) => !firstTwo.some((x) => x.id === c.id));
    pickedClassCards = [...firstTwo, ...rng.shuffle(remainingClass).slice(0, 3 - firstTwo.length)];
  } else {
    pickedClassCards = rng.shuffle(classCards).slice(0, 3);
  }
  const pickedCards = [
    ...pickedClassCards,
    ...rng.shuffle(colorlessCards).slice(0, 1),
  ];
  while (pickedCards.length < 4 && buyableCards.length > pickedCards.length) {
    const fallback = rng.pick(buyableCards);
    if (!pickedCards.some((c) => c.id === fallback.id)) pickedCards.push(fallback);
  }
  for (const c of pickedCards) {
    const rawBase = c.rarity === 'rare' ? 140 : c.rarity === 'uncommon' ? 95 : 65;
    const basePrice = Math.round((rawBase * regionMult) / 5) * 5;
    const price = applyShopDiscount(basePrice, state, registry);
    items.push({ id: `shop_c_${c.id}`, kind: 'card', defId: c.id, price, sold: false });
  }
  // Regions IV-VI merchants carry 3 Relics (with at least 1 guaranteed Rare Relic)
  const relicCount = areaIndex >= 3 ? 3 : 2;
  let pickedRelics: typeof buyableRelics;
  if (areaIndex >= 3) {
    const rareRelics = buyableRelics.filter((r) => r.rarity === 'rare');
    const guaranteedRare = rareRelics.length > 0 ? [rng.pick(rareRelics)] : [];
    const restPool = buyableRelics.filter((r) => !guaranteedRare.some((x) => x.id === r.id));
    pickedRelics = [...guaranteedRare, ...rng.shuffle(restPool).slice(0, relicCount - guaranteedRare.length)];
  } else {
    pickedRelics = rng.shuffle(buyableRelics).slice(0, relicCount);
  }
  for (const r of pickedRelics) {
    const rawBase = r.rarity === 'rare' ? 210 : 145;
    const basePrice = Math.round((rawBase * regionMult) / 5) * 5;
    const price = applyShopDiscount(basePrice, state, registry);
    items.push({ id: `shop_r_${r.id}`, kind: 'relic', defId: r.id, price, sold: false });
  }

  state.rngState = rng.getState();
  const createdShop = {
    nodeId,
    items,
    purifyCost: getShopPurifyCost(state.purifiesUsed, state, registry),
    purifyUsed: false,
  };
  state.shopsByNodeId[nodeId] = createdShop;
  state.shop = createdShop;
  state.screen = 'shop';
  return state;
}

export function buyShopItem(prevState: GameState, itemId: string, registry: ContentRegistry): GameState {
  const state = cloneState(prevState);
  if (!state.shop) return state;
  const item = state.shop.items.find((i) => i.id === itemId && !i.sold);
  if (!item) return state;
  if (state.souls < item.price) {
    state.toast = `Need ${item.price} Souls.`;
    return state;
  }
  const relicDef = item.kind === 'relic' ? registry.relics[item.defId] : undefined;
  if (item.kind === 'relic' && !relicDef) return state;

  const equippedMealTicket = getEquippedRelics(state).find((r) => r.defId === 'meal_ticket');
  const mealTicketCopies = equippedMealTicket?.copies ?? 0;

  state.souls -= item.price;
  item.sold = true;
  if (!state.shopsByNodeId) state.shopsByNodeId = {};
  state.shopsByNodeId[state.shop.nodeId] = state.shop;
  if (item.kind === 'card') {
    const { maxHpGained, upgradedByEgg } = addCardToDeck(state, item.defId, registry);
    const notes: string[] = [];
    if (upgradedByEgg) notes.push('Egg: Upgraded');
    if (maxHpGained > 0) notes.push(`Porcelain Carp: +${maxHpGained} Max HP`);
    state.toast =
      notes.length > 0
        ? `Card added to your deck! (${notes.join(' · ')})`
        : 'Card added to your deck!';
  } else if (relicDef) {
    const res = addRelicToState(state, item.defId, relicDef, registry, {
      interactiveChoice: true,
    });
    syncShopDiscounts(state.shop, state, registry);
    state.shopsByNodeId[state.shop.nodeId] = state.shop;
    state.toast = res.dismantledForSouls
      ? `Satchel full — auto-dismantled for +${res.dismantledForSouls} Souls!`
      : res.consumedOnPickup
        ? `${relicDef.name} consumed!`
        : res.merged
          ? `Relic merged! (Lv.${res.oldLevel} → Lv.${res.newLevel})`
          : 'Relic added to satchel!';
  }

  if (mealTicketCopies > 0) {
    const mtDef = registry.relics['meal_ticket'];
    const mtMaxHp = mtDef ? getRelicValue(mtDef, mealTicketCopies) : getMealTicketHeal(mealTicketCopies);
    if (mtMaxHp > 0) {
      state.bonusMaxHp = (state.bonusMaxHp ?? 0) + mtMaxHp;
      state.maxHp += mtMaxHp;
      const healAmt = Math.max(mtMaxHp, Math.round(state.maxHp * 0.25));
      const healed = Math.min(healAmt, state.maxHp - state.hp);
      state.hp += healed;
      state.toast = `${state.toast} · Innkeeper's Chit: +${mtMaxHp} Max HP${healed > 0 ? ` & +${healed} HP` : ''}`;
    }
  }
  return state;
}

export function purifyCardAtShop(
  prevState: GameState,
  cardUid: string,
  registry?: ContentRegistry,
): GameState {
  const state = cloneState(prevState);
  if (!state.shop) return state;
  if (state.shop.purifyUsed) {
    state.toast = 'Purification already used at this peddler.';
    return state;
  }
  if (state.deck.length <= 5) {
    state.toast = 'Deck cannot go below 5 cards.';
    return state;
  }
  const cost = getShopPurifyCost(state.purifiesUsed, state, registry);
  if (state.souls < cost) {
    state.toast = `Need ${cost} Souls to purify a card.`;
    return state;
  }
  const idx = state.deck.findIndex((c) => c.uid === cardUid);
  if (idx === -1) return state;
  if (state.deck[idx].defId === 'necronomicurse') {
    state.toast = 'Ashbound Curse cannot be purified from your deck.';
    return state;
  }
  state.souls -= cost;
  state.purifiesUsed += 1;
  state.deck.splice(idx, 1);
  state.shop.purifyUsed = true;
  state.shop.purifyCost = getShopPurifyCost(state.purifiesUsed, state, registry);
  if (!state.shopsByNodeId) state.shopsByNodeId = {};
  state.shopsByNodeId[state.shop.nodeId] = state.shop;
  state.toast = 'Card purified from your deck.';
  return state;
}

/**
 * Computes generous Soul rewards for Blood Offering events (~10x current attribute level-up cost,
 * rounded cleanly to the nearest 10) so trading HP for Souls feels truly rewarding at every level.
 */
export function computeEventSoulReward(
  state: Pick<GameState, 'level' | 'attributes'>,
  opt?: { value?: number },
): number {
  const baseLevelCost = getAttributeLevelUpCost(state.level, 'vitality', state.attributes.vitality);
  const scaled = Math.round((baseLevelCost * 10) / 10) * 10;
  return Math.max(opt?.value ?? 180, scaled);
}

export function chooseEventOption(
  prevState: GameState,
  optionId: string,
  registry: ContentRegistry,
): GameState {
  const state = cloneState(prevState);
  if (!state.event || state.event.resolved) return state;
  const evDef = registry.events[state.event.eventId];
  const opt = evDef?.options.find((o) => o.id === optionId);
  if (!evDef || !opt) return state;

  let rng = new SeededRng(state.rngState);
  const node = state.map.nodes[state.event.nodeId];
  const details: import('./types').EventOutcomeDetails = {};

  switch (opt.effectKind) {
    case 'gain_souls_lose_hp': {
      const souls = computeEventSoulReward(state, opt);
      const loss = Math.min(state.hp - 1, Math.round(state.maxHp * 0.2));
      state.hp -= loss;
      state.souls += souls;
      state.stats.soulsEarned += souls;
      details.hpDelta = -loss;
      details.soulsDelta = souls;
      state.event.outcomeText = `You offered ${loss} HP to the altar and claimed ${souls} Souls.`;
      break;
    }
    case 'upgrade_random_card': {
      const upgradable = state.deck.filter((c) => {
        const d = registry.cards[c.defId];
        return d && canUpgradeCard(c, d);
      });
      if (upgradable.length > 0) {
        enqueuePendingDeckChoice(state, {
          kind: 'event_upgrade_card',
          title: opt.label,
          subtitle: 'Choose a card in your deck to Upgrade for free.',
          confirmLabel: 'Upgrade',
          candidateUids: upgradable.map((c) => c.uid),
          minSelect: 1,
          maxSelect: 1,
          eventContext: {
            nodeId: state.event.nodeId,
            eventId: state.event.eventId,
            optionId: opt.id,
          },
        });
        state.rngState = rng.getState();
        return state;
      } else {
        state.bonusMaxHp = (state.bonusMaxHp ?? 0) + 12;
        state.maxHp += 12;
        state.hp = Math.min(state.maxHp, state.hp + 12);
        details.hpDelta = 12;
        state.event.outcomeText = 'Your deck is already forged; the pale flame permanently grants +12 Max HP instead!';
      }
      break;
    }
    case 'gain_attribute_point': {
      const attr = opt.attribute ?? 'vitality';
      state.attributes[attr] += 1;
      const cls = registry.classes[state.classId];
      const oldMax = state.maxHp;
      state.maxHp = computeMaxHp(cls?.baseHp ?? 60, state.attributes) + (state.bonusMaxHp ?? 0);
      if (state.maxHp > oldMax) state.hp += state.maxHp - oldMax;
      details.attributeGained = { attr, newValue: state.attributes[attr] };
      state.event.outcomeText = `A lingering echo permanently raised your ${attr.toUpperCase()} to ${state.attributes[attr]}!`;
      break;
    }
    case 'gain_relic_curse': {
      const pool = Object.values(registry.relics).filter(
        (r) =>
          (r.rarity === 'uncommon' || r.rarity === 'rare') &&
          (!r.classId || r.classId === state.classId) &&
          (!r.pool || r.pool === 'standard' || r.pool === 'event'),
      );
      if (pool.length > 0) {
        const rel = rng.pick(pool);
        state.rngState = rng.getState();
        const res = addRelicToState(state, rel.id, rel, registry, {
          interactiveChoice: true,
        });
        rng = new SeededRng(state.rngState);
        const { card: curseCard, soulsGained: fishSouls } = addCardToDeck(
          state,
          'hollowing_curse',
          registry,
        );
        details.gainedRelicId = rel.id;
        details.relicMergeInfo = {
          merged: res.merged,
          oldLevel: res.oldLevel,
          newLevel: res.newLevel,
          autoEquipped: res.autoEquipped,
          dismantledForSouls: res.dismantledForSouls,
        };
        const totalSoulsDelta = (res.dismantledForSouls ?? 0) + fishSouls;
        if (totalSoulsDelta > 0) {
          details.soulsDelta = (details.soulsDelta ?? 0) + totalSoulsDelta;
        }
        details.gainedCardUid = curseCard.uid;
        state.event.outcomeText = res.dismantledForSouls
          ? `Satchel full (${state.maxRelicStockpile}/${state.maxRelicStockpile}) — ${rel.name} was auto-dismantled for +${res.dismantledForSouls} Souls, and a Hollowing Curse clings to your deck.`
          : res.merged
            ? `Merged duplicate ${rel.name} (Lv.${res.oldLevel} → Lv.${res.newLevel}), but a Hollowing Curse clings to your deck.`
            : res.consumedOnPickup
              ? `Consumed ${rel.name}, but a Hollowing Curse clings to your deck.`
              : `Claimed ${rel.name}${res.autoEquipped ? ' (Equipped)' : ' (In Satchel)'}, but a Hollowing Curse clings to your deck.`;
      }
      break;
    }
    case 'heal_full': {
      state.bonusMaxHp = (state.bonusMaxHp ?? 0) + 12;
      state.maxHp += 12;
      const healed = state.maxHp - state.hp;
      state.hp = state.maxHp;
      details.hpDelta = healed;
      state.event.outcomeText =
        healed > 12
          ? `Warm ash mends your wounds (+${healed} HP) and permanently grants +12 Max HP.`
          : 'Warm ash fortifies your body: +12 permanent Max HP and full HP.';
      break;
    }
    case 'leave':
      state.event.outcomeText = 'You step away into the mist.';
      break;
  }

  state.event.outcomeDetails = details;
  state.event.resolved = true;
  if (node) {
    node.cleared = true;
    node.active = false;
  }
  state.rngState = rng.getState();
  return state;
}

export function respawnAtBonfire(prevState: GameState): GameState {
  const state = cloneState(prevState);
  state.hp = state.maxHp;
  state.combat = null;
  state.reward = null;
  state.pendingDeckChoice = null;
  state.pendingDeckChoiceQueue = [];
  state.currentNodeId = state.lastBonfireNodeId;
  const bf = state.map.nodes[state.lastBonfireNodeId];
  if (bf) {
    state.playerX = bf.x;
    state.playerY = bf.y;
    addExploredFogCircle(state, bf.x, bf.y);
  }
  respawnMinionNodes(state.map);
  state.screen = 'bonfire';
  state.toast = state.bloodstain
    ? `Awakened at Bonfire. ${state.bloodstain.souls} Souls await at your Bloodstain.`
    : 'Awakened at Bonfire.';
  return state;
}

export function startNextNgPlus(prevState: GameState, registry: ContentRegistry): GameState {
  const state = cloneState(prevState);
  state.ngPlus += 1;
  state.hp = state.maxHp;
  state.combat = null;
  state.reward = null;
  state.pendingDeckChoice = null;
  state.pendingDeckChoiceQueue = [];
  state.shop = null;
  state.shopsByNodeId = {};
  state.event = null;
  state.pendingDeckChoice = null;
  state.pendingDeckChoiceQueue = [];
  state.bloodstain = null;
  state.nextCombatBonusBlock = 0;
  state.restedBonfireIds = [];
  state.interactedPropIds = [];
  state.map = generateWorldMap(state.seed + state.ngPlus * 7919, registry);
  state.currentNodeId = state.map.startNodeId;
  state.lastBonfireNodeId = state.map.startNodeId;
  const startNode = state.map.nodes[state.map.startNodeId];
  state.playerX = startNode?.x ?? 900;
  state.playerY = startNode?.y ?? 2240;
  state.exploredFog = [{ x: state.playerX, y: state.playerY, r: FOG_LANTERN_RADIUS }];
  state.screen = 'map';
  state.toast = `Entered New Game +${state.ngPlus}! Enemies grow stronger and yield more Souls.`;
  return state;
}

/**
 * Returns false for transient mid-enemy-turn or pending forced-end-turn combat states
 * that must never overwrite the player's last stable localStorage save.
 */
export function isSafeToPersistState(state: GameState, enemyTurnBusy = false): boolean {
  if (state.screen === 'combat' && state.combat && state.combat.result === 'ongoing') {
    if (enemyTurnBusy || state.combat.forceEndTurn) {
      return false;
    }
  }
  return true;
}

export function serializeSave(state: GameState): string {
  return JSON.stringify(state);
}

export function deserializeSave(raw: string): GameState | null {
  try {
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || parsed.saveVersion !== SAVE_VERSION || !parsed.map || !parsed.deck) {
      return null;
    }
    if (!parsed.gameMode) {
      parsed.gameMode = 'normal';
    }
    if (!parsed.shopsByNodeId) {
      parsed.shopsByNodeId = parsed.shop ? { [parsed.shop.nodeId]: parsed.shop } : {};
    }
    if (typeof parsed.nextCombatBonusBlock !== 'number') {
      parsed.nextCombatBonusBlock = 0;
    }
    if (typeof parsed.bonusMaxHp !== 'number') {
      parsed.bonusMaxHp = 0;
    }
    if (!Array.isArray(parsed.restedBonfireIds)) {
      parsed.restedBonfireIds = [];
    }
    if (!Array.isArray(parsed.interactedPropIds)) {
      parsed.interactedPropIds = [];
    }
    const curNode = parsed.map.nodes[parsed.currentNodeId] ?? parsed.map.nodes[parsed.map.startNodeId];
    if (typeof parsed.playerX !== 'number' || typeof parsed.playerY !== 'number') {
      parsed.playerX = curNode?.x ?? 900;
      parsed.playerY = curNode?.y ?? 2240;
    }
    if (!Array.isArray(parsed.exploredFog) || parsed.exploredFog.length === 0) {
      parsed.exploredFog = [{ x: parsed.playerX, y: parsed.playerY, r: FOG_LANTERN_RADIUS }];
    }
    // Never reload into a finished combat screen (e.g., if closed during 400ms lethal-hit hold)
    if (parsed.screen === 'combat' && parsed.combat && parsed.combat.result !== 'ongoing') {
      parsed.screen = parsed.combat.result === 'victory' ? 'reward' : 'death';
    }
    return parsed;
  } catch {
    return null;
  }
}
