import { computeLevelScaledSouls } from './attributes';
import { canUpgradeCard, getClassArchetype, isCardInClassPool, resolveCard } from './cards';
import type { ContentRegistry } from './registry';
import { SeededRng } from './rng';
import type {
  CardDef,
  CardInstance,
  CardType,
  GameState,
  PendingDeckChoice,
  RelicDef,
  RelicInstance,
} from './types';

/** Cumulative copies needed to reach Lv.1 .. Lv.5 */
export const RELIC_LEVEL_THRESHOLDS = [1, 2, 4, 7, 11] as const;

/** Eternal Feather healing & starting Block per 5 cards in deck by relic level (Lv.1..Lv.5). */
export const ETERNAL_FEATHER_VALUES_BY_LEVEL: [number, number, number, number, number] = [3, 5, 7, 10, 14];

export function getEternalFeatherHeal(copies: number, deckSize: number): number {
  const lvl = getRelicLevel(copies);
  const val = ETERNAL_FEATHER_VALUES_BY_LEVEL[Math.min(lvl - 1, ETERNAL_FEATHER_VALUES_BY_LEVEL.length - 1)];
  return Math.floor(deckSize / 5) * val;
}


/** Relic IDs whose equip state is locked (cannot be unequipped or dismantled). */
export const LOCKED_EQUIP_RELIC_IDS = new Set<string>([
  'mark_of_pain',
  'coffee_dripper',
  'fusion_hammer',
  'runic_dome',
  'velvet_choker',
  'busted_crown',
  'snecko_eye',
  'paels_blood',
  'necronomicon',
]);

export function isRelicLockedEquip(defId: string, def?: RelicDef): boolean {
  return def?.lockedEquip ?? LOCKED_EQUIP_RELIC_IDS.has(defId);
}

/** Returns true when an equipped relic (e.g. Runic Dome) conceals enemy intents. */
export function areEnemyIntentsHidden(state?: GameState | null): boolean {
  if (!state || !Array.isArray(state.relics)) return false;
  return getEquippedRelics(state).some((r) => r.defId === 'runic_dome');
}

/** Pen Nib damage percent multiplier by relic level (Lv.1..Lv.5). */
export const PEN_NIB_VALUES_BY_LEVEL: [number, number, number, number, number] = [200, 225, 250, 275, 300];

export function getPenNibDamagePercent(copies: number): number {
  const lvl = getRelicLevel(copies);
  return PEN_NIB_VALUES_BY_LEVEL[Math.min(lvl - 1, PEN_NIB_VALUES_BY_LEVEL.length - 1)];
}

/** Paper Phrog bonus Vulnerable damage percent by relic level (Lv.1..Lv.5). */
export const PAPER_PHROG_VALUES_BY_LEVEL: [number, number, number, number, number] = [75, 85, 95, 110, 125];

export function getPaperPhrogVulnerablePercent(copies: number): number {
  const lvl = getRelicLevel(copies);
  return PAPER_PHROG_VALUES_BY_LEVEL[Math.min(lvl - 1, PAPER_PHROG_VALUES_BY_LEVEL.length - 1)];
}

/** Paper Krane Weak enemy damage reduction percent by relic level (Lv.1..Lv.5). */
export const PAPER_KRANE_VALUES_BY_LEVEL: [number, number, number, number, number] = [40, 44, 48, 52, 56];

export function getPaperKraneWeakPercent(copies: number): number {
  const lvl = getRelicLevel(copies);
  return PAPER_KRANE_VALUES_BY_LEVEL[Math.min(lvl - 1, PAPER_KRANE_VALUES_BY_LEVEL.length - 1)];
}

/** Odd Mushroom extra Vulnerable damage taken by player percent by relic level (Lv.1..Lv.5). */
export const ODD_MUSHROOM_VALUES_BY_LEVEL: [number, number, number, number, number] = [25, 20, 15, 10, 5];

export function getOddMushroomVulnerablePercent(copies: number): number {
  const lvl = getRelicLevel(copies);
  return ODD_MUSHROOM_VALUES_BY_LEVEL[Math.min(lvl - 1, ODD_MUSHROOM_VALUES_BY_LEVEL.length - 1)];
}

/** Gold-Plated Cables extra end-of-turn passive triggers for frontmost orb by relic level (Lv.1..Lv.5). */
export const GOLD_PLATED_CABLES_VALUES_BY_LEVEL: [number, number, number, number, number] = [1, 1, 2, 2, 3];

export function getGoldPlatedCablesExtraTriggers(copies: number): number {
  const lvl = getRelicLevel(copies);
  return GOLD_PLATED_CABLES_VALUES_BY_LEVEL[Math.min(lvl - 1, GOLD_PLATED_CABLES_VALUES_BY_LEVEL.length - 1)];
}

/** Magic Flower bonus combat healing percent by relic level (Lv.1..Lv.5). */
export const MAGIC_FLOWER_VALUES_BY_LEVEL: [number, number, number, number, number] = [50, 65, 80, 100, 125];

export function getMagicFlowerHealPercent(copies: number): number {
  const lvl = getRelicLevel(copies);
  return MAGIC_FLOWER_VALUES_BY_LEVEL[Math.min(lvl - 1, MAGIC_FLOWER_VALUES_BY_LEVEL.length - 1)];
}

/** Chemical X bonus X-cost value by relic level (Lv.1..Lv.5). */
export const CHEMICAL_X_VALUES_BY_LEVEL: [number, number, number, number, number] = [2, 3, 4, 5, 6];

export function getChemicalXBonus(copies: number): number {
  const lvl = getRelicLevel(copies);
  return CHEMICAL_X_VALUES_BY_LEVEL[Math.min(lvl - 1, CHEMICAL_X_VALUES_BY_LEVEL.length - 1)];
}

/** The Boot minimum unblocked Attack damage by relic level (Lv.1..Lv.5). */
export const THE_BOOT_VALUES_BY_LEVEL: [number, number, number, number, number] = [5, 6, 7, 8, 10];

export function getTheBootMinDamage(copies: number): number {
  const lvl = getRelicLevel(copies);
  return THE_BOOT_VALUES_BY_LEVEL[Math.min(lvl - 1, THE_BOOT_VALUES_BY_LEVEL.length - 1)];
}

/** Strike Dummy bonus damage per hit for Strike cards by relic level (Lv.1..Lv.5). */
export const STRIKE_DUMMY_VALUES_BY_LEVEL: [number, number, number, number, number] = [3, 5, 7, 10, 14];

export function getStrikeDummyBonus(copies: number): number {
  const lvl = getRelicLevel(copies);
  return STRIKE_DUMMY_VALUES_BY_LEVEL[Math.min(lvl - 1, STRIKE_DUMMY_VALUES_BY_LEVEL.length - 1)];
}

/** Calipers maximum Block lost at start of turn by relic level (Lv.1..Lv.5). */
export const CALIPERS_VALUES_BY_LEVEL: [number, number, number, number, number] = [15, 12, 9, 6, 0];

export function getCalipersMaxBlockLoss(copies: number): number {
  const lvl = getRelicLevel(copies);
  return CALIPERS_VALUES_BY_LEVEL[Math.min(lvl - 1, CALIPERS_VALUES_BY_LEVEL.length - 1)];
}

/** Porcelain Carp (Ceramic Fish) permanent Max HP gained whenever a card is added to the deck (Lv.1..Lv.5). */
export const CERAMIC_FISH_VALUES_BY_LEVEL: [number, number, number, number, number] = [2, 3, 4, 5, 7];

export function getCeramicFishMaxHp(copies: number): number {
  const lvl = getRelicLevel(copies);
  return CERAMIC_FISH_VALUES_BY_LEVEL[Math.min(lvl - 1, CERAMIC_FISH_VALUES_BY_LEVEL.length - 1)];
}

export function getCeramicFishSouls(copies: number): number {
  return getCeramicFishMaxHp(copies);
}

/** Regal Pillow starting Block granted on next combat after resting at a Bonfire (Lv.1..Lv.5). */
export const REGAL_PILLOW_VALUES_BY_LEVEL: [number, number, number, number, number] = [15, 22, 30, 40, 52];

export function getRegalPillowBlock(copies: number): number {
  const lvl = getRelicLevel(copies);
  return REGAL_PILLOW_VALUES_BY_LEVEL[Math.min(lvl - 1, REGAL_PILLOW_VALUES_BY_LEVEL.length - 1)];
}

/** Strawberry Max HP (and immediate heal) gained on pickup (non-satchel consumable). */
export const STRAWBERRY_VALUES_BY_LEVEL: [number, number, number, number, number] = [12, 12, 12, 12, 12];

/** Pear Max HP (and immediate heal) gained on pickup (non-satchel consumable). */
export const PEAR_VALUES_BY_LEVEL: [number, number, number, number, number] = [16, 16, 16, 16, 16];

/** War Paint random Skill upgrades granted on pickup (non-satchel consumable). */
export const WAR_PAINT_VALUES_BY_LEVEL: [number, number, number, number, number] = [2, 2, 2, 2, 2];

/** Whetstone random Attack upgrades granted on pickup (non-satchel consumable). */
export const WHETSTONE_VALUES_BY_LEVEL: [number, number, number, number, number] = [2, 2, 2, 2, 2];

/** Astrolabe random non-Curse cards transformed & upgraded on pickup (non-satchel consumable). */
export const ASTROLABE_VALUES_BY_LEVEL: [number, number, number, number, number] = [3, 3, 3, 3, 3];

/** Pandora's Box non-scalable pickup marker (transforms all starter Strikes & Defends; non-satchel consumable). */
export const PANDORAS_BOX_VALUES_BY_LEVEL: [number, number, number, number, number] = [1, 1, 1, 1, 1];

/** Empty Cage cards removed from deck on pickup (non-satchel consumable). */
export const EMPTY_CAGE_VALUES_BY_LEVEL: [number, number, number, number, number] = [2, 2, 2, 2, 2];

/** Archaic Tooth empowerment tier on pickup (non-satchel consumable). */
export const ARCHAIC_TOOTH_VALUES_BY_LEVEL: [number, number, number, number, number] = [3, 3, 3, 3, 3];

/** Number of relics dropped by Elites when Black Star is equipped (non-scalable). */
export const BLACK_STAR_VALUES_BY_LEVEL: [number, number, number, number, number] = [2, 2, 2, 2, 2];

export function getEliteRelicDropCount(state: GameState, registry?: ContentRegistry): number {
  const blackStar = getEquippedRelics(state).find((r) => r.defId === 'black_star');
  if (!blackStar) return 1;
  const resolvedRegistry = registry ?? ((state as any).registry as ContentRegistry | undefined);
  const def = resolvedRegistry?.relics?.['black_star'];
  const val = def
    ? getRelicValue(def, blackStar.copies)
    : BLACK_STAR_VALUES_BY_LEVEL[
        Math.min(getRelicLevel(blackStar.copies) - 1, BLACK_STAR_VALUES_BY_LEVEL.length - 1)
      ];
  return Math.max(1, val);
}

/** Smiling Mask flat card purification cost at Bonfires and Shops by relic level (Lv.1..Lv.5). */
export const SMILING_MASK_VALUES_BY_LEVEL: [number, number, number, number, number] = [50, 40, 30, 20, 10];

/** Dream Catcher bonus card reward count on first Rest per Bonfire (non-scalable). */
export const DREAM_CATCHER_VALUES_BY_LEVEL: [number, number, number, number, number] = [1, 1, 1, 1, 1];

/** Question Card extra card reward choices (non-scalable). */
export const QUESTION_CARD_VALUES_BY_LEVEL: [number, number, number, number, number] = [1, 1, 1, 1, 1];

/** Molten Egg upgrade bonus when adding an Attack card to the deck (non-scalable). */
export const MOLTEN_EGG_VALUES_BY_LEVEL: [number, number, number, number, number] = [1, 1, 1, 1, 1];

/** Toxic Egg upgrade bonus when adding a Skill card to the deck (non-scalable). */
export const TOXIC_EGG_VALUES_BY_LEVEL: [number, number, number, number, number] = [1, 1, 1, 1, 1];

/** Frozen Egg upgrade bonus when adding a Power card to the deck (non-scalable). */
export const FROZEN_EGG_VALUES_BY_LEVEL: [number, number, number, number, number] = [1, 1, 1, 1, 1];

/** Unceasing Top cards drawn whenever hand becomes empty during your turn (non-scalable). */
export const UNCEASING_TOP_VALUES_BY_LEVEL: [number, number, number, number, number] = [1, 1, 1, 1, 1];

/** Bird-Faced Urn healing & Block when playing a Power card by relic level (Lv.1..Lv.5). */
export const BIRD_FACED_URN_VALUES_BY_LEVEL: [number, number, number, number, number] = [5, 8, 12, 16, 22];

/** Du-Vu Doll starting strength per curse in deck by relic level (Lv.1..Lv.5). */
export const DU_VU_DOLL_VALUES_BY_LEVEL: [number, number, number, number, number] = [1, 2, 2, 3, 4];

/** Ginger Weak immunity marker values (non-scalable). */
export const GINGER_VALUES_BY_LEVEL: [number, number, number, number, number] = [1, 1, 1, 1, 1];

/** Turnip Frail immunity marker values (non-scalable). */
export const TURNIP_VALUES_BY_LEVEL: [number, number, number, number, number] = [1, 1, 1, 1, 1];

/** Stone Calendar end of turn 7 AoE non-attack damage by relic level (Lv.1..Lv.5). */
export const STONE_CALENDAR_VALUES_BY_LEVEL: [number, number, number, number, number] = [52, 70, 95, 125, 160];

/** The Abacus Block gained whenever you shuffle your draw pile by relic level (Lv.1..Lv.5). */
export const THE_ABACUS_VALUES_BY_LEVEL: [number, number, number, number, number] = [6, 9, 12, 16, 21];

/** Orange Pellets non-scalable marker values (cleanses all debuffs on Attack + Skill + Power in one turn). */
export const ORANGE_PELLETS_VALUES_BY_LEVEL: [number, number, number, number, number] = [1, 1, 1, 1, 1];

/** Membership Card merchant discount percent by relic level (Lv.1..Lv.5). */
export const MEMBERSHIP_CARD_VALUES_BY_LEVEL: [number, number, number, number, number] = [50, 55, 60, 65, 70];

/** Lee's Waffle Max HP gained on pickup (and full heal to 100% Max HP; non-satchel consumable). */
export const LEES_WAFFLE_VALUES_BY_LEVEL: [number, number, number, number, number] = [18, 18, 18, 18, 18];

/** Strange Spoon discard chance percent for played cards that would Exhaust by relic level (Lv.1..Lv.5). */
export const STRANGE_SPOON_VALUES_BY_LEVEL: [number, number, number, number, number] = [50, 60, 70, 80, 90];

/** Sling of Courage starting Strength in Elite combats by relic level (Lv.1..Lv.5). */
export const SLING_OF_COURAGE_VALUES_BY_LEVEL: [number, number, number, number, number] = [2, 3, 4, 6, 8];

/** Meal Ticket permanent Max HP gained (alongside 25% Max HP heal) whenever you purchase an item from a Merchant (Lv.1..Lv.5). */
export const MEAL_TICKET_VALUES_BY_LEVEL: [number, number, number, number, number] = [4, 6, 8, 11, 15];

/** Beating Remnant maximum HP loss per turn by relic level (Lv.1..Lv.5). */
export const BEATING_REMNANT_VALUES_BY_LEVEL: [number, number, number, number, number] = [20, 17, 14, 11, 8];

export function getBeatingRemnantCap(copies: number): number {
  const lvl = getRelicLevel(copies);
  return BEATING_REMNANT_VALUES_BY_LEVEL[Math.min(lvl - 1, BEATING_REMNANT_VALUES_BY_LEVEL.length - 1)];
}

/** Velvet Choker maximum cards playable per turn (non-scalable). */
export const VELVET_CHOKER_VALUES_BY_LEVEL: [number, number, number, number, number] = [6, 6, 6, 6, 6];

/** Busted Crown card reward choice reduction (non-scalable). */
export const BUSTED_CROWN_VALUES_BY_LEVEL: [number, number, number, number, number] = [2, 2, 2, 2, 2];

export function getVelvetChokerCardLimit(copies: number): number {
  const lvl = getRelicLevel(copies);
  return VELVET_CHOKER_VALUES_BY_LEVEL[Math.min(lvl - 1, VELVET_CHOKER_VALUES_BY_LEVEL.length - 1)];
}

export function getMealTicketHeal(copies: number): number {
  const lvl = getRelicLevel(copies);
  return MEAL_TICKET_VALUES_BY_LEVEL[Math.min(lvl - 1, MEAL_TICKET_VALUES_BY_LEVEL.length - 1)];
}

export function getStrangeSpoonDiscardChancePercent(copies: number): number {
  const lvl = getRelicLevel(copies);
  return STRANGE_SPOON_VALUES_BY_LEVEL[Math.min(lvl - 1, STRANGE_SPOON_VALUES_BY_LEVEL.length - 1)];
}

export function getMembershipCardDiscountPercent(copies: number): number {
  const lvl = getRelicLevel(copies);
  return MEMBERSHIP_CARD_VALUES_BY_LEVEL[Math.min(lvl - 1, MEMBERSHIP_CARD_VALUES_BY_LEVEL.length - 1)];
}

export function applyShopDiscount(
  price: number,
  state?: GameState,
  registry?: ContentRegistry,
): number {
  if (!state) return price;
  const card = getEquippedRelics(state).find((r) => r.defId === 'membership_card');
  if (!card) return price;
  const resolvedRegistry = registry ?? ((state as any).registry as ContentRegistry | undefined);
  const cardDef = resolvedRegistry?.relics?.['membership_card'];
  const val = cardDef
    ? getRelicValue(cardDef, card.copies)
    : getMembershipCardDiscountPercent(card.copies);
  return Math.max(1, Math.floor(price * (1 - val / 100)));
}

export function getCardRewardChoiceCount(
  state: GameState,
  registry?: ContentRegistry,
  baseChoices = 3,
): number {
  const resolvedRegistry = registry ?? ((state as any).registry as ContentRegistry | undefined);
  let delta = 0;
  for (const relic of getEquippedRelics(state)) {
    if (relic.defId === 'question_card') {
      const def = resolvedRegistry?.relics?.['question_card'];
      const lvl = getRelicLevel(relic.copies);
      const val = def
        ? getRelicValue(def, relic.copies)
        : QUESTION_CARD_VALUES_BY_LEVEL[Math.min(lvl - 1, QUESTION_CARD_VALUES_BY_LEVEL.length - 1)];
      delta += val;
    } else if (relic.defId === 'busted_crown') {
      const def = resolvedRegistry?.relics?.['busted_crown'];
      const lvl = getRelicLevel(relic.copies);
      const val = def
        ? getRelicValue(def, relic.copies)
        : BUSTED_CROWN_VALUES_BY_LEVEL[Math.min(lvl - 1, BUSTED_CROWN_VALUES_BY_LEVEL.length - 1)];
      delta -= val;
    }
  }
  return Math.max(1, baseChoices + delta);
}

export function getSmilingMaskPurifyCost(copies: number): number {
  const lvl = getRelicLevel(copies);
  return SMILING_MASK_VALUES_BY_LEVEL[Math.min(lvl - 1, SMILING_MASK_VALUES_BY_LEVEL.length - 1)];
}

export function isStrikeCardName(name: string | undefined): boolean {
  return Boolean(name && name.toLowerCase().includes('strike'));
}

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

export function formatRelicDescription(
  def: RelicDef,
  copies: number,
  state?: Pick<GameState, 'level' | 'attributes'> | null,
): string {
  const val = getRelicValue(def, copies);
  if (def.effectKind === 'kill_souls_bonus' && state) {
    const scaled = computeLevelScaledSouls(state, val / 100, Math.max(20, Math.round(val * 0.5)));
    return `Gain +${scaled} bonus Souls (${val}% of +1 Lv) whenever you slay an enemy.`;
  }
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
  consumedOnPickup?: boolean;
}

function upgradeRandomDeckCardsByType(
  state: GameState,
  cardType: 'skill' | 'attack',
  count: number,
  registry?: ContentRegistry,
): void {
  if (!registry) return;
  const upgradeable = state.deck.filter((c) => {
    const cardDef = registry.cards[c.defId];
    return Boolean(cardDef && cardDef.type === cardType && canUpgradeCard(c, cardDef));
  });
  if (upgradeable.length === 0) return;
  const rng = new SeededRng(state.rngState);
  const chosen = rng.shuffle(upgradeable).slice(0, count);
  for (const card of chosen) {
    card.upgrades += 1;
  }
  state.rngState = rng.getState();
}

function isStarterStrikeOrDefend(cardDef: CardDef | undefined): boolean {
  if (!cardDef || cardDef.rarity !== 'starter') return false;
  const idLower = cardDef.id.toLowerCase();
  const nameLower = cardDef.name.toLowerCase();
  return (
    idLower.endsWith('_strike') ||
    idLower.endsWith('_defend') ||
    idLower === 'strike' ||
    idLower === 'defend' ||
    nameLower === 'strike' ||
    nameLower === 'defend'
  );
}

function getTransformClassPool(state: GameState, registry: ContentRegistry): CardDef[] {
  const playerArch = getClassArchetype(state.classId);
  const archPool = Object.values(registry.cards).filter(
    (c) =>
      c.archetype === playerArch &&
      c.rarity !== 'starter' &&
      c.rarity !== 'special' &&
      !c.excludeFromRewards &&
      c.type !== 'curse' &&
      c.type !== 'status',
  );
  if (archPool.length > 0) return archPool;
  return Object.values(registry.cards).filter(
    (c) => isCardInClassPool(state.classId, c) && !c.excludeFromRewards,
  );
}

function transformDeckIndices(
  state: GameState,
  indices: number[],
  registry: ContentRegistry,
  upgradeTransformed: boolean,
  rng: SeededRng,
): void {
  if (indices.length === 0) return;
  const pool = getTransformClassPool(state, registry);
  if (pool.length === 0) return;

  for (const idx of indices) {
    const oldCard = state.deck[idx];
    const distinctPool = pool.filter((c) => c.id !== oldCard.defId);
    const chosenDef = rng.pick(distinctPool.length > 0 ? distinctPool : pool);
    state.uidCounter = (state.uidCounter ?? 100) + 1;
    const newCard: CardInstance = {
      uid: `card_${state.uidCounter}`,
      defId: chosenDef.id,
      upgrades: 0,
    };
    if (upgradeTransformed && canUpgradeCard(newCard, chosenDef)) {
      newCard.upgrades = 1;
    }
    state.deck[idx] = newCard;
    for (const relic of state.relics) {
      if (relic.bottledCardUid === oldCard.uid) {
        relic.bottledCardUid = undefined;
      }
    }
  }
}

function transformAndUpgradeRandomDeckCards(
  state: GameState,
  count: number,
  registry?: ContentRegistry,
): void {
  if (!registry || count <= 0) return;
  const eligibleIndices: number[] = [];
  for (let i = 0; i < state.deck.length; i++) {
    const cardDef = registry.cards[state.deck[i].defId];
    if (cardDef?.type !== 'curse') {
      eligibleIndices.push(i);
    }
  }
  if (eligibleIndices.length === 0) return;

  const rng = new SeededRng(state.rngState ?? state.seed ?? 1);
  const chosenIndices = rng.shuffle(eligibleIndices).slice(0, count);
  transformDeckIndices(state, chosenIndices, registry, true, rng);
  state.rngState = rng.getState();
}

function transformStarterStrikesAndDefends(
  state: GameState,
  registry?: ContentRegistry,
): void {
  if (!registry) return;
  const starterIndices: number[] = [];
  for (let i = 0; i < state.deck.length; i++) {
    const cardDef = registry.cards[state.deck[i].defId];
    if (isStarterStrikeOrDefend(cardDef)) {
      starterIndices.push(i);
    }
  }
  if (starterIndices.length === 0) return;

  const rng = new SeededRng(state.rngState ?? state.seed ?? 1);
  transformDeckIndices(state, starterIndices, registry, false, rng);
  state.rngState = rng.getState();
}

function getEmptyCageRemovalTier(cardDef: CardDef | undefined): number {
  if (cardDef?.type === 'curse') return 0;
  if (isStarterStrikeOrDefend(cardDef)) return 1;
  switch (cardDef?.rarity) {
    case 'starter':
      return 2;
    case 'common':
      return 3;
    case 'uncommon':
      return 4;
    case 'rare':
      return 5;
    case 'boss':
      return 6;
    case 'special':
    default:
      return 7;
  }
}

function removeLowestRarityDeckCards(
  state: GameState,
  count: number,
  registry?: ContentRegistry,
): void {
  if (count <= 0 || state.deck.length <= 1) return;
  const maxRemovable = Math.min(count, state.deck.length - 1);
  const bottledUids = new Set(
    state.relics.map((r) => r.bottledCardUid).filter((uid): uid is string => Boolean(uid)),
  );

  const candidates = state.deck
    .map((card, index) => {
      const cardDef = registry?.cards[card.defId];
      return {
        index,
        card,
        isBottled: bottledUids.has(card.uid) ? 1 : 0,
        tier: getEmptyCageRemovalTier(cardDef),
      };
    })
    .filter((entry) => entry.card.defId !== 'necronomicurse');

  if (candidates.length === 0) return;

  candidates.sort(
    (a, b) =>
      a.isBottled - b.isBottled ||
      a.tier - b.tier ||
      a.card.upgrades - b.card.upgrades ||
      a.index - b.index,
  );

  const chosen = candidates.slice(0, maxRemovable);
  const removedIndices = new Set(chosen.map((entry) => entry.index));
  const removedUids = new Set(chosen.map((entry) => entry.card.uid));

  state.deck = state.deck.filter((_, idx) => !removedIndices.has(idx));
  for (const relic of state.relics) {
    if (relic.bottledCardUid && removedUids.has(relic.bottledCardUid)) {
      relic.bottledCardUid = undefined;
    }
  }
}

function empowerStarterCardInDeck(
  state: GameState,
  registry?: ContentRegistry,
): void {
  if (!registry || state.deck.length === 0) return;
  const unempoweredStarters = state.deck.filter((c) => {
    const cardDef = registry.cards[c.defId];
    return Boolean(cardDef && cardDef.rarity === 'starter' && !c.ancientEmpowered);
  });
  if (unempoweredStarters.length === 0) return;

  const upgradeableStarters = unempoweredStarters.filter((c) => {
    const cardDef = registry.cards[c.defId];
    return Boolean(cardDef && canUpgradeCard(c, cardDef));
  });
  const pool = upgradeableStarters.length > 0 ? upgradeableStarters : unempoweredStarters;
  const rng = new SeededRng(state.rngState ?? state.seed ?? 1);
  const chosen = rng.pick(pool);
  state.rngState = rng.getState();

  const chosenDef = registry.cards[chosen.defId];
  if (chosenDef && canUpgradeCard(chosen, chosenDef)) {
    chosen.upgrades += 1;
  }
  chosen.ancientEmpowered = true;
}

const BOTTLED_RARITY_RANK: Record<string, number> = {
  boss: 5,
  rare: 4,
  uncommon: 3,
  common: 2,
  starter: 1,
  special: 0,
};

function getBottledCardRequiredType(defId: string, def?: RelicDef): CardType | null {
  if (def?.effectKind === 'bottle_attack' || defId === 'bottled_flame') return 'attack';
  if (def?.effectKind === 'bottle_skill' || defId === 'bottled_lightning') return 'skill';
  if (def?.effectKind === 'bottle_power' || defId === 'bottled_tornado') return 'power';
  return null;
}

function pickDefaultBottledCardUid(
  state: GameState,
  cardType: CardType,
  registry?: ContentRegistry,
): string | undefined {
  if (!registry) return undefined;
  let bestUid: string | undefined;
  let bestRank = -1;
  let bestUpgrades = -1;
  for (const card of state.deck) {
    const cardDef = registry.cards[card.defId];
    if (!cardDef || cardDef.type !== cardType) continue;
    if (resolveCard(card, cardDef).innate) continue;
    const rank = BOTTLED_RARITY_RANK[cardDef.rarity] ?? 0;
    if (
      rank > bestRank ||
      (rank === bestRank && card.upgrades > bestUpgrades)
    ) {
      bestUid = card.uid;
      bestRank = rank;
      bestUpgrades = card.upgrades;
    }
  }
  return bestUid;
}

export function bottleRelicCard(
  state: GameState,
  relicDefId: string,
  cardUid: string,
  registry?: ContentRegistry,
): { ok: boolean; reason?: string } {
  const relic = state.relics.find((r) => r.defId === relicDefId);
  if (!relic) return { ok: false, reason: 'Relic not owned.' };
  const card = state.deck.find((c) => c.uid === cardUid);
  if (!card) return { ok: false, reason: 'Card not found in deck.' };

  const resolvedRegistry = registry ?? ((state as any).registry as ContentRegistry | undefined);
  if (resolvedRegistry) {
    const cardDef = resolvedRegistry.cards[card.defId];
    if (!cardDef) return { ok: false, reason: 'Unknown card definition.' };
    const relicDef = resolvedRegistry.relics[relicDefId];
    const requiredType = getBottledCardRequiredType(relicDefId, relicDef);
    if (requiredType && cardDef.type !== requiredType) {
      return { ok: false, reason: `Requires a ${requiredType} card.` };
    }
    if (resolveCard(card, cardDef).innate) {
      return { ok: false, reason: 'Card is already Innate.' };
    }
  }

  relic.bottledCardUid = cardUid;
  return { ok: true };
}

export function enqueuePendingDeckChoice(state: GameState, choice: PendingDeckChoice): void {
  if (!state.pendingDeckChoice) {
    state.pendingDeckChoice = choice;
    return;
  }
  if (!Array.isArray(state.pendingDeckChoiceQueue)) {
    state.pendingDeckChoiceQueue = [];
  }
  state.pendingDeckChoiceQueue.push(choice);
}

export function transformDeckCardUids(
  state: GameState,
  cardUids: string[],
  registry: ContentRegistry,
  upgradeTransformed: boolean,
): CardInstance[] {
  const uniqueUids = Array.from(new Set(cardUids));
  const indices: number[] = [];
  for (const uid of uniqueUids) {
    const idx = state.deck.findIndex((c) => c.uid === uid);
    if (idx !== -1) {
      const def = registry.cards[state.deck[idx].defId];
      if (def?.type !== 'curse') {
        indices.push(idx);
      }
    }
  }
  if (indices.length === 0) return [];
  const rng = new SeededRng(state.rngState ?? state.seed ?? 1);
  transformDeckIndices(state, indices, registry, upgradeTransformed, rng);
  state.rngState = rng.getState();
  return indices.map((idx) => state.deck[idx]).filter(Boolean);
}

export function removeDeckCardUids(state: GameState, cardUids: string[]): CardInstance[] {
  const uniqueUids = Array.from(new Set(cardUids));
  const maxRemovable = Math.max(0, state.deck.length - 1);
  if (maxRemovable === 0 || uniqueUids.length === 0) return [];
  const removable = uniqueUids
    .filter((uid) => {
      const card = state.deck.find((c) => c.uid === uid);
      return Boolean(card && card.defId !== 'necronomicurse');
    })
    .slice(0, maxRemovable);
  if (removable.length === 0) return [];
  const removeSet = new Set(removable);
  const removed = state.deck.filter((c) => removeSet.has(c.uid));
  state.deck = state.deck.filter((c) => !removeSet.has(c.uid));
  for (const relic of state.relics) {
    if (relic.bottledCardUid && removeSet.has(relic.bottledCardUid)) {
      relic.bottledCardUid = undefined;
    }
  }
  return removed;
}

export function empowerStarterCardByUid(
  state: GameState,
  cardUid: string,
  registry: ContentRegistry,
): CardInstance | null {
  const card = state.deck.find((c) => c.uid === cardUid);
  if (!card) return null;
  const cardDef = registry.cards[card.defId];
  if (!cardDef || cardDef.rarity !== 'starter' || card.ancientEmpowered) return null;
  if (canUpgradeCard(card, cardDef)) {
    card.upgrades += 1;
  }
  card.ancientEmpowered = true;
  return card;
}

export function getBottledCardDisplayName(
  inst: RelicInstance,
  state: Pick<GameState, 'deck'>,
  registry: ContentRegistry,
): string | null {
  if (!inst.bottledCardUid) return null;
  const card = state.deck.find((c) => c.uid === inst.bottledCardUid);
  if (!card) return null;
  const def = registry.cards[card.defId];
  if (!def) return null;
  return resolveCard(card, def).name;
}

export function buildPendingDeckChoiceForRelic(
  state: GameState,
  defId: string,
  relicDef: RelicDef | undefined,
  registry?: ContentRegistry,
): PendingDeckChoice | null {
  const resolvedRegistry = registry ?? ((state as any).registry as ContentRegistry | undefined);
  if (!resolvedRegistry || !relicDef) return null;

  const bottleType = getBottledCardRequiredType(defId, relicDef);
  if (bottleType) {
    const candidateUids = state.deck
      .filter((card) => {
        const cardDef = resolvedRegistry.cards[card.defId];
        return Boolean(cardDef && cardDef.type === bottleType && !resolveCard(card, cardDef).innate);
      })
      .map((card) => card.uid);
    if (candidateUids.length === 0) return null;
    const typeLabel =
      bottleType === 'attack' ? 'Attack' : bottleType === 'skill' ? 'Skill' : 'Power';
    return {
      kind: 'bottle_card',
      title: relicDef.name,
      subtitle: `Choose a ${typeLabel} card to start every combat in your opening hand.`,
      confirmLabel: 'Seal Card',
      relicDefId: defId,
      candidateUids,
      minSelect: 1,
      maxSelect: 1,
    };
  }

  if (relicDef.effectKind === 'pickup_remove_cards') {
    const maxRemovable = Math.min(getRelicValue(relicDef, 1), Math.max(0, state.deck.length - 1));
    const candidateUids = state.deck
      .filter((card) => card.defId !== 'necronomicurse')
      .map((card) => card.uid);
    if (maxRemovable <= 0 || candidateUids.length === 0) return null;
    const cap = Math.min(maxRemovable, candidateUids.length);
    return {
      kind: 'remove_cards',
      title: relicDef.name,
      subtitle: `Choose up to ${cap} card${cap === 1 ? '' : 's'} to permanently remove from your deck.`,
      confirmLabel: 'Remove',
      relicDefId: defId,
      candidateUids,
      minSelect: 0,
      maxSelect: cap,
      allowZero: true,
    };
  }

  if (relicDef.effectKind === 'pickup_transform_upgrade') {
    const candidateUids = state.deck
      .filter((card) => resolvedRegistry.cards[card.defId]?.type !== 'curse')
      .map((card) => card.uid);
    const count = Math.min(getRelicValue(relicDef, 1), candidateUids.length);
    if (count <= 0) return null;
    return {
      kind: 'transform_upgrade_cards',
      title: relicDef.name,
      subtitle: `Choose ${count} non-Curse card${count === 1 ? '' : 's'} to Transform and Upgrade.`,
      confirmLabel: 'Transform & Upgrade',
      relicDefId: defId,
      candidateUids,
      minSelect: count,
      maxSelect: count,
    };
  }

  if (relicDef.effectKind === 'pickup_empower_starter') {
    const candidateUids = state.deck
      .filter((card) => {
        const cardDef = resolvedRegistry.cards[card.defId];
        return Boolean(cardDef && cardDef.rarity === 'starter' && !card.ancientEmpowered);
      })
      .map((card) => card.uid);
    if (candidateUids.length === 0) return null;
    return {
      kind: 'empower_starter_card',
      title: relicDef.name,
      subtitle: 'Choose 1 Starter card to permanently empower with an Ancient boost.',
      confirmLabel: 'Empower',
      relicDefId: defId,
      candidateUids,
      minSelect: 1,
      maxSelect: 1,
    };
  }

  return null;
}

export function addRelicToState(
  state: GameState,
  defId: string,
  def: RelicDef,
  registry?: ContentRegistry,
  opts?: { interactiveChoice?: boolean },
): AddRelicResult {
  const resolvedRegistry = registry ?? ((state as any).registry as ContentRegistry | undefined);
  const relicDef = def ?? resolvedRegistry?.relics?.[defId];
  const interactive = Boolean(opts?.interactiveChoice);
  if (relicDef?.consumableOnPickup) {
    if (relicDef.effectKind === 'pickup_gain_max_hp') {
      const gain = getRelicValue(relicDef, 1);
      state.bonusMaxHp = (state.bonusMaxHp ?? 0) + gain;
      state.maxHp += gain;
      state.hp = Math.min(state.maxHp, state.hp + gain);
    } else if (relicDef.effectKind === 'pickup_gain_max_hp_full_heal') {
      const gain = getRelicValue(relicDef, 1);
      state.bonusMaxHp = (state.bonusMaxHp ?? 0) + gain;
      state.maxHp += gain;
      state.hp = state.maxHp;
    } else if (
      relicDef.effectKind === 'pickup_upgrade_skills' ||
      relicDef.effectKind === 'pickup_upgrade_attacks'
    ) {
      const targetType = relicDef.effectKind === 'pickup_upgrade_skills' ? 'skill' : 'attack';
      upgradeRandomDeckCardsByType(state, targetType, getRelicValue(relicDef, 1), resolvedRegistry);
    } else if (relicDef.effectKind === 'pickup_transform_upgrade') {
      if (interactive) {
        const choice = buildPendingDeckChoiceForRelic(state, defId, relicDef, resolvedRegistry);
        if (choice) enqueuePendingDeckChoice(state, choice);
      } else {
        transformAndUpgradeRandomDeckCards(state, getRelicValue(relicDef, 1), resolvedRegistry);
      }
    } else if (relicDef.effectKind === 'pickup_transform_starters') {
      transformStarterStrikesAndDefends(state, resolvedRegistry);
    } else if (relicDef.effectKind === 'pickup_remove_cards') {
      if (interactive) {
        const choice = buildPendingDeckChoiceForRelic(state, defId, relicDef, resolvedRegistry);
        if (choice) enqueuePendingDeckChoice(state, choice);
      } else {
        removeLowestRarityDeckCards(state, getRelicValue(relicDef, 1), resolvedRegistry);
      }
    } else if (relicDef.effectKind === 'pickup_empower_starter') {
      if (interactive) {
        const choice = buildPendingDeckChoiceForRelic(state, defId, relicDef, resolvedRegistry);
        if (choice) enqueuePendingDeckChoice(state, choice);
      } else {
        empowerStarterCardInDeck(state, resolvedRegistry);
      }
    }
    return {
      merged: false,
      oldLevel: 0,
      newLevel: 1,
      autoEquipped: false,
      consumedOnPickup: true,
    };
  }
  if (relicDef?.replacesRelicId) {
    const replacedIdx = state.relics.findIndex((r) => r.defId === relicDef.replacesRelicId);
    if (replacedIdx !== -1) {
      const replaced = state.relics[replacedIdx];
      const oldLevel = getRelicLevel(replaced.copies);
      replaced.defId = defId;
      const newLevel = getRelicLevel(replaced.copies);
      return {
        merged: true,
        oldLevel,
        newLevel,
        autoEquipped: replaced.equipped,
      };
    }
  }

  const existing = state.relics.find((r) => r.defId === defId);
  if (existing) {
    if (relicDef?.nonScalable) {
      const salvageSouls = state.level <= 1 ? 75 : computeLevelScaledSouls(state, 1.0, 75);
      state.souls += salvageSouls;
      state.stats.soulsEarned += salvageSouls;
      return {
        merged: false,
        oldLevel: getRelicLevel(existing.copies),
        newLevel: getRelicLevel(existing.copies),
        autoEquipped: false,
        dismantledForSouls: salvageSouls,
      };
    }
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
    const salvageSouls = state.level <= 1 ? 60 : computeLevelScaledSouls(state, 0.8, 60);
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
  const autoEquip = isRelicLockedEquip(defId, relicDef) || equippedCount < state.maxRelicEquip;
  const bottleType = getBottledCardRequiredType(defId, relicDef);
  const bottledCardUid = bottleType
    ? pickDefaultBottledCardUid(state, bottleType, resolvedRegistry)
    : undefined;
  state.relics.push({
    defId,
    copies: 1,
    equipped: autoEquip,
    ...(defId === 'pen_nib' ||
    defId === 'happy_flower' ||
    defId === 'nunchaku' ||
    defId === 'ink_bottle' ||
    defId === 'sundial' ||
    defId === 'incense_burner'
      ? { counter: 0 }
      : {}),
    ...(defId === 'lizard_tail' ? { used: false } : {}),
    ...(bottledCardUid ? { bottledCardUid } : {}),
  });

  if (interactive && bottleType) {
    const choice = buildPendingDeckChoiceForRelic(state, defId, relicDef, resolvedRegistry);
    if (choice) enqueuePendingDeckChoice(state, choice);
  }

  if (defId === 'necronomicon' || relicDef?.effectKind === 'first_expensive_attack_double_play') {
    state.uidCounter = (state.uidCounter ?? 100) + 1;
    state.deck.push({
      uid: `card_${state.uidCounter}`,
      defId: 'necronomicurse',
      upgrades: 0,
    });
    const fish = getEquippedRelics(state).find((r) => r.defId === 'ceramic_fish');
    if (fish) {
      const fishDef = resolvedRegistry?.relics?.['ceramic_fish'];
      const val = fishDef ? getRelicValue(fishDef, fish.copies) : getCeramicFishMaxHp(fish.copies);
      if (val > 0) {
        state.bonusMaxHp = (state.bonusMaxHp ?? 0) + val;
        state.maxHp += val;
        state.hp += val;
      }
    }
  }

  return {
    merged: false,
    oldLevel: 0,
    newLevel: 1,
    autoEquipped: autoEquip,
  };
}

export function toggleEquipRelic(
  state: GameState,
  defId: string,
  def?: RelicDef,
): { ok: boolean; reason?: string } {
  const relic = state.relics.find((r) => r.defId === defId);
  if (!relic) return { ok: false, reason: 'Relic not owned.' };

  if (relic.equipped) {
    if (isRelicLockedEquip(defId, def)) {
      return {
        ok: false,
        reason: `${def?.name ?? 'This relic'} is bound to you and cannot be unequipped.`,
      };
    }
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

export function getRelicDismantleSouls(
  state: Pick<GameState, 'level' | 'attributes'>,
  copies: number,
): number {
  const perCopy = state.level <= 1 ? 65 : computeLevelScaledSouls(state, 1.0, 65);
  return perCopy * Math.max(1, copies);
}

export function dismantleRelic(
  state: GameState,
  defId: string,
  def?: RelicDef,
): { ok: boolean; soulsGained: number; reason?: string } {
  const idx = state.relics.findIndex((r) => r.defId === defId);
  if (idx === -1) return { ok: false, soulsGained: 0 };
  const relic = state.relics[idx];
  if (relic.equipped) {
    return {
      ok: false,
      soulsGained: 0,
      reason: isRelicLockedEquip(defId, def)
        ? `${def?.name ?? 'This relic'} is bound to you and cannot be dismantled.`
        : undefined,
    };
  }
  if (isRelicLockedEquip(defId, def)) {
    return {
      ok: false,
      soulsGained: 0,
      reason: `${def?.name ?? 'This relic'} is bound to you and cannot be dismantled.`,
    };
  }

  const soulsGained = getRelicDismantleSouls(state, relic.copies);
  state.relics.splice(idx, 1);
  state.souls += soulsGained;
  state.stats.soulsEarned += soulsGained;
  return { ok: true, soulsGained };
}
