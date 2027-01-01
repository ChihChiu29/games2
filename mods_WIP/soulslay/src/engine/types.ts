export const SAVE_VERSION = 1;

export type AttributeKey =
  | 'vitality'
  | 'endurance'
  | 'might'
  | 'arcana'
  | 'insight'
  | 'focus'
  | 'ward'
  | 'luck';

export type Attributes = Record<AttributeKey, number>;

export type StatusId =
  | 'strength'
  | 'dexterity'
  | 'poison'
  | 'bleed'
  | 'doom'
  | 'weak'
  | 'vulnerable'
  | 'frail'
  | 'thorns'
  | 'ritual'
  | 'metallicize'
  | 'regen'
  | 'focus_orb'
  | 'mantra'
  | 'mark'
  | 'intangible'
  | 'barricade'
  | 'noxious'
  | 'plated_armor'
  | 'artifact'
  | 'bone_armor'
  | 'forge'
  | 'after_image'
  | 'juggernaut'
  | 'feel_no_pain'
  | 'dark_embrace'
  | 'accuracy'
  | 'blur'
  | 'corpse_explosion'
  | 'double_tap'
  | 'burst'
  | 'echo_form'
  | 'rushdown'
  | 'talk_to_the_hand'
  | 'curiosity'
  | 'beat_of_death'
  | 'deva'
  | 'strength_down'
  | 'dexterity_down'
  | 'gain_strength'
  | 'flame_barrier'
  | 'rage'
  | 'bias'
  | 'wraith_form'
  | 'blasphemy'
  | 'fasting'
  | 'no_draw'
  | 'electro'
  | 'retain_hand'
  | 'mental_fortress'
  | 'like_water'
  | 'devotion'
  | 'self_repair'
  | 'buffer'
  | 'combust'
  | 'berserk'
  | 'choked'
  | 'fan_of_knives'
  | 'tesla_coil'
  | 'colossus'
  | 'rupture'
  | 'brutality'
  | 'crimson_mantle'
  | 'crimson_mantle_stacks'
  | 'inferno'
  | 'inferno_stacks'
  | 'vicious'
  | 'evolve'
  | 'fire_breathing'
  | 'corruption'
  | 'unmovable'
  | 'vigor'
  | 'confused'
  | 'well_laid_plans'
  | 'phantasmal'
  | 'double_damage'
  | 'a_thousand_cuts'
  | 'envenom'
  | 'infinite_blades'
  | 'tools_of_the_trade'
  | 'accelerant';

export type StatusMap = Partial<Record<StatusId, number>>;

export type StanceId = 'none' | 'wrath' | 'calm' | 'penance' | 'divinity';

export type OrbType = 'lightning' | 'frost' | 'dark' | 'plasma';

export interface OrbInstance {
  type: OrbType;
  value: number;
}

export type CardType = 'attack' | 'skill' | 'power' | 'curse' | 'status';

export type Rarity = 'starter' | 'common' | 'uncommon' | 'rare' | 'boss' | 'special';

export type TargetType = 'single_enemy' | 'all_enemies' | 'self' | 'none';

export type Archetype =
  | 'vanguard'
  | 'shadow'
  | 'arcane'
  | 'oath'
  | 'blight'
  | 'sovereign'
  | 'colorless'
  | 'curse';

export type EffectStep =
  | {
      kind: 'damage';
      amount: number;
      times?: number;
      xTimes?: boolean;
      strengthMult?: number;
      scaleArcana?: boolean;
      ignoreBlock?: boolean;
      lifesteal?: boolean;
      isShiv?: boolean;
    }
  | { kind: 'block'; amount: number; xTimes?: boolean }
  | {
      kind: 'apply_status';
      status: StatusId;
      amount: number;
      xTimes?: boolean;
      xBonus?: number;
      target: 'self' | 'target' | 'all_enemies';
      scaleArcana?: boolean;
    }
  | { kind: 'draw'; amount: number }
  | { kind: 'draw_until_hand_size'; targetSize: number }
  | { kind: 'gain_energy'; amount: number; ifDiscardedThisTurn?: boolean }
  | { kind: 'gain_souls'; amount: number; levelScale?: number }
  | { kind: 'heal'; amount: number }
  | { kind: 'cleanse_debuffs' }
  | { kind: 'lose_hp'; amount: number }
  | { kind: 'set_stance'; stance: StanceId }
  | { kind: 'add_card_to_hand'; cardId: string; upgraded?: number; count?: number }
  | {
      kind: 'add_random_card_to_hand';
      cardType: CardType;
      archetype?: Archetype;
      zeroCostThisTurn?: boolean;
      count?: number;
    }
  | { kind: 'add_card_to_discard'; cardId: string; upgraded?: number; count?: number }
  | { kind: 'add_card_to_draw'; cardId: string; count?: number }
  | { kind: 'exhaust_random'; count: number }
  | { kind: 'double_status'; status: StatusId; target: 'self' | 'target' | 'all_enemies'; multiplier?: number }
  | { kind: 'damage_per_status'; status: StatusId; multiplier: number }
  | { kind: 'damage_per_exhaust'; multiplier: number }
  | { kind: 'channel_orb'; orb: OrbType; count?: number; xTimes?: boolean }
  | { kind: 'evoke_orb'; count?: number; keep?: boolean }
  | { kind: 'gain_orb_slot'; amount: number }
  | { kind: 'gain_stars'; amount: number }
  | { kind: 'spend_stars_damage'; minStars: number; damagePerStar: number; target?: 'target' | 'all_enemies' }
  | { kind: 'forge_blade'; amount: number }
  | { kind: 'damage_sovereign_blade'; base: number }
  | { kind: 'damage_equal_block' }
  | { kind: 'damage_per_attack_played'; amount: number }
  | { kind: 'damage_per_skill_in_hand'; amount: number }
  | { kind: 'damage_per_orb'; amount: number }
  | { kind: 'damage_claw'; base: number; scale: number }
  | { kind: 'damage_per_mark' }
  | { kind: 'gain_max_hp'; amount: number }
  | { kind: 'double_block' }
  | { kind: 'exhaust_hand_damage'; perCard: number }
  | { kind: 'discard_hand_draw' }
  | { kind: 'random_enemy_damage'; amount: number; times: number }
  | { kind: 'upgrade_hand'; all?: boolean }
  | { kind: 'upgrade_all_cards' }
  | { kind: 'damage_per_strike'; base: number; perStrike: number }
  | { kind: 'damage_per_frost_channeled'; multiplier: number }
  | { kind: 'damage_per_lightning_channeled'; perHit: number }
  | { kind: 'end_turn' }
  | { kind: 'recursion_orb' }
  | { kind: 'summon_osty'; amount: number }
  | { kind: 'osty_attack'; bonus?: number }
  | { kind: 'choose_discard'; count: number }
  | { kind: 'discard_random'; count: number }
  | { kind: 'choose_exhaust'; count: number }
  | { kind: 'choose_exhume'; count: number }
  | { kind: 'choose_dual_wield'; copies: number }
  | { kind: 'choose_put_on_draw'; count: number; from: 'hand' | 'discard' }
  | { kind: 'choose_setup_to_draw_top'; count: number }
  | { kind: 'choose_nightmare'; count: number }
  | { kind: 'scry'; count: number }
  | { kind: 'fetch_card'; from: 'draw' | 'discard'; count: number }
  | { kind: 'fetch_zero_cost_discard' }
  | { kind: 'storm_of_steel'; upgraded?: number }
  | { kind: 'next_turn_energy'; amount: number; xTimes?: boolean; xBonus?: number }
  | { kind: 'next_turn_draw'; amount: number; xTimes?: boolean; xBonus?: number }
  | { kind: 'next_turn_block'; amount: number }
  | { kind: 'reduce_hand_cost_zero_this_turn' }
  | { kind: 'discard_non_attacks' }
  | { kind: 'if_target_status'; status: StatusId; then: EffectStep[] }
  | { kind: 'if_enemy_attacking'; then: EffectStep[] }
  | { kind: 'if_last_card_type'; cardType: CardType; then: EffectStep[] }
  | { kind: 'if_stance'; stance: StanceId; then: EffectStep[]; elseSteps?: EffectStep[] }
  | { kind: 'if_cards_played_lt'; maxCount: number; then: EffectStep[] }
  | { kind: 'block_if_no_block'; amount: number }
  | { kind: 'damage_on_kill'; amount: number; onKill: EffectStep[]; scaleArcana?: boolean }
  | { kind: 'damage_brilliance'; base: number }
  | { kind: 'play_top_draw_and_exhaust' }
  | { kind: 'second_wind'; blockPerCard: number }
  | { kind: 'draw_per_unique_orb' }
  | { kind: 'channel_random_orb'; count: number }
  | { kind: 'damage_per_enemy'; amount: number }
  | { kind: 'vault_extra_turn' }
  | { kind: 'wish_choice'; upgraded: boolean }
  | { kind: 'judgment_execute'; threshold: number }
  | { kind: 'exhaust_card_instance'; card: CardInstance }
  | { kind: 'temp_strength_down'; amount: number; target: 'target' | 'all_enemies' }
  | { kind: 'damage_gain_unblocked_block'; amount: number }
  | { kind: 'block_per_hand_card'; amount: number }
  | { kind: 'exhaust_non_attacks' }
  | { kind: 'draw_and_block_if_skill'; amount: number }
  | { kind: 'damage_if_status'; amount: number; status: StatusId }
  | { kind: 'damage_plus_per_status'; base: number; status: StatusId; perStack: number }
  | { kind: 'strength_per_target_status'; status: StatusId; perStack: number }
  | { kind: 'apply_status_random_bounces'; status: StatusId; amount: number; bounces: number; scaleArcana?: boolean };

export type CombatChoiceKind =
  | 'discard_from_hand'
  | 'exhaust_from_hand'
  | 'exhume_from_exhaust'
  | 'dual_wield_from_hand'
  | 'upgrade_in_hand'
  | 'put_on_draw_from_hand'
  | 'put_on_draw_from_discard'
  | 'scry'
  | 'fetch_from_draw'
  | 'fetch_from_discard'
  | 'wish_choice'
  | 'retain_from_hand'
  | 'setup_from_hand'
  | 'nightmare_from_hand';

export interface CombatChoice {
  kind: CombatChoiceKind;
  title: string;
  subtitle: string;
  candidates: CardInstance[];
  minSelect: number;
  maxSelect: number;
  allowZero?: boolean;
  /** When true on 'discard_from_hand', draws as many cards as were discarded (Gambling Chip). */
  drawDiscardedCount?: boolean;
  /** Number of copies to create when resolving 'dual_wield_from_hand'. */
  dualWieldCopies?: number;
  /** Number of copies to queue when resolving 'nightmare_from_hand'. */
  nightmareCount?: number;
  /** When true on 'retain_from_hand', resumes end-of-turn cleanup immediately after resolving. */
  endTurnAfterResolve?: boolean;
  /** Remaining effect steps to resume once player confirms choice. */
  remainingSteps?: EffectStep[];
  remainingTargetType?: TargetType;
  remainingTargetUid?: string;
  remainingVfxStyle?: AttackVfxStyle;
  remainingXValue?: number;
  remainingCardDamageDelta?: number;
  remainingCardBlockDelta?: number;
  remainingIsStrikeCard?: boolean;
  /** Extra duplicated plays (Echo Form / Double Tap / Burst) queued after current copy finishes. */
  remainingDuplicatePlays?: {
    remainingCopies: number;
    card: CardInstance;
    cardType: CardType;
    fullSteps: EffectStep[];
  };
  /** Deferred per-play scaling & post-hooks for Havoc-played cards that spawned a pendingChoice. */
  deferredPostHooks?: {
    card: CardInstance;
    cardType: CardType;
  }[];
  /** Played card waiting to be moved to discard/exhaust after choice completes. */
  pendingCardToDispose?: {
    card: CardInstance;
    type: CardType;
    exhaust: boolean;
  };
}

export interface CardUpgradeDelta {
  cost?: number;
  starCost?: number;
  target?: TargetType;
  description?: string;
  effects?: EffectStep[];
  exhaust?: boolean;
  ethereal?: boolean;
  retain?: boolean;
  innate?: boolean;
}

export type AttackVfxStyle = 'slash' | 'cleave' | 'pierce' | 'fire' | 'venom' | 'doom' | 'oath';

export interface CardDef {
  id: string;
  name: string;
  type: CardType;
  rarity: Rarity;
  archetype: Archetype;
  cost: number;
  /** Optional Regent Star cost (deducted from combat.stars in addition to Energy cost). */
  starCost?: number;
  target: TargetType;
  description: string;
  effects: EffectStep[];
  /** Signature animation style when this card is played. */
  vfxStyle?: AttackVfxStyle;
  /** Default 1; set >1 (e.g. 5 or 99) for multi-upgrade cards. */
  maxUpgrades?: number;
  /** Optional per-upgrade bonus for multi-upgrade cards (adds to first damage/block step). */
  perUpgradeDamage?: number;
  perUpgradeBlock?: number;
  upgraded?: CardUpgradeDelta;
  exhaust?: boolean;
  ethereal?: boolean;
  innate?: boolean;
  retain?: boolean;
  unplayable?: boolean;
  isXCost?: boolean;
  requireAllAttacks?: boolean;
  requireOnlyAttackInHand?: boolean;
  requireEmptyDraw?: boolean;
  costReductionPerExhaust?: boolean;
  costIncreasePerHpLoss?: boolean;
  costReductionPerSkillThisTurn?: boolean;
  sly?: boolean;
  excludeFromRewards?: boolean;
  artGlyph?: string;
}

export interface CardInstance {
  uid: string;
  defId: string;
  upgrades: number;
  /** Combat-only dynamic cost modifier (Streamline, Sands of Time). */
  combatCostDelta?: number;
  /** Turn-only cost override (Infernal Blade, Mummified Hand, Bullet Time); cleared at end of player turn. */
  turnCostOverride?: number;
  /** Combat-only cost override set on draw (Confused / Snecko Eye). */
  combatCostOverride?: number;
  /** Costs 0 until this card instance is played (Setup). */
  freeUntilPlayed?: boolean;
  /** Marked to be retained at the end of the current turn (Well-Laid Plans). */
  retainThisTurn?: boolean;
  /** Combat-only dynamic damage modifier (Rampage, Glass Knife). */
  combatDamageDelta?: number;
  /** Combat-only dynamic block modifier (Steam Barrier). */
  combatBlockDelta?: number;
  /** Permanent Ancient empowerment (Archaic Tooth): adds +6 damage/+6 Block or starter boost. */
  ancientEmpowered?: boolean;
}

export type RelicHook =
  | 'passive'
  | 'onBattleStart'
  | 'onTurnStart'
  | 'onTurnEnd'
  | 'onCardPlayed'
  | 'onAttackPlayed'
  | 'onSkillPlayed'
  | 'onPowerPlayed'
  | 'onCardExhausted'
  | 'onCardDiscarded'
  | 'onDrawPileShuffled'
  | 'onEnemyKilled'
  | 'onBattleEnd'
  | 'onTakeDamage'
  | 'onHpLost'
  | 'onCardAddedToDeck'
  | 'onCombatCardCreated'
  | 'onBonfireRest'
  | 'onPickup'
  | 'onShopPurchase';

export interface RelicDef {
  id: string;
  name: string;
  rarity: Rarity;
  icon: string;
  classId?: string;
  pool?: 'standard' | 'shop' | 'event' | 'boss' | 'ancient';
  replacesRelicId?: string;
  lockedEquip?: boolean;
  nonScalable?: boolean;
  consumableOnPickup?: boolean;
  /** Flavor + dynamic summary template using {val}. */
  descriptionTemplate: string;
  /** Values indexed by level (1..5). */
  valuesByLevel: [number, number, number, number, number];
  hook: RelicHook;
  /** Structured effect executed when hook fires. */
  effectKind:
    | 'start_energy'
    | 'turn_start_energy'
    | 'turn_start_energy_card_cap'
    | 'turn_start_energy_fewer_card_choices'
    | 'elite_boss_turn_energy'
    | 'start_block'
    | 'start_strength'
    | 'start_dexterity'
    | 'start_artifact'
    | 'battle_start_heal'
    | 'battle_end_heal'
    | 'kill_souls_bonus'
    | 'kill_energy_and_draw'
    | 'turn1_draw'
    | 'turn_start_draw'
    | 'turn_start_lose_hp_draw'
    | 'turn2_block'
    | 'turn3_block'
    | 'every_3_attacks_damage_all'
    | 'every_3_attacks_str'
    | 'every_3_attacks_dex'
    | 'every_3_attacks_block'
    | 'every_3_skills_damage_all'
    | 'every_3_turns_energy'
    | 'every_n_turns_intangible'
    | 'every_3_shuffles_energy'
    | 'skill_gain_block'
    | 'start_poison_all'
    | 'start_vulnerable_all'
    | 'start_weak_all'
    | 'channel_lightning_start'
    | 'start_stars'
    | 'turn_start_stars'
    | 'start_bone_armor'
    | 'turn_start_bone_armor'
    | 'add_miracle_start'
    | 'start_energy_and_block'
    | 'start_regen'
    | 'start_metallicize'
    | 'start_bleed_all'
    | 'start_focus_orb'
    | 'start_plated_armor'
    | 'start_thorns'
    | 'start_vigor'
    | 'start_buffer'
    | 'first_hp_loss_draw'
    | 'hp_loss_draw'
    | 'hp_loss_next_turn_block'
    | 'low_hp_strength'
    | 'end_turn_zero_block'
    | 'end_turn_few_cards_next_turn_draw'
    | 'end_turn_channel_frost'
    | 'every_10_attacks_damage_mult'
    | 'every_10_attacks_energy'
    | 'every_10_cards_draw'
    | 'vulnerable_damage_mult'
    | 'player_vulnerable_damage_mult'
    | 'weak_damage_mult'
    | 'exhaust_damage_all'
    | 'exhaust_add_random_card'
    | 'vulnerable_apply_weak'
    | 'combat_heal_mult'
    | 'turn_start_strength_and_enemy_str'
    | 'play_status_exhaust'
    | 'play_curse_lose_hp_exhaust'
    | 'x_cost_bonus'
    | 'min_unblocked_attack_damage'
    | 'reduce_low_unblocked_attack_damage'
    | 'reduce_hp_loss'
    | 'cap_turn_hp_loss'
    | 'strike_damage_bonus'
    | 'meat_on_the_bone_heal'
    | 'eternal_feather_heal'
    | 'mercury_hourglass_damage'
    | 'power_zero_cost_hand'
    | 'boss_battle_start_heal'
    | 'elite_enemy_hp_reduction'
    | 'turn_start_max_block_loss'
    | 'conserve_energy'
    | 'revive_on_death'
    | 'add_card_gain_souls'
  | 'add_card_gain_max_hp'
    | 'bonfire_rest_next_combat_block'
    | 'bonfire_rest_card_reward'
    | 'pickup_gain_max_hp'
    | 'pickup_gain_max_hp_full_heal'
    | 'pickup_upgrade_skills'
    | 'pickup_upgrade_attacks'
    | 'pickup_transform_upgrade'
    | 'pickup_transform_starters'
    | 'pickup_remove_cards'
    | 'pickup_empower_starter'
    | 'flat_purify_cost'
    | 'card_reward_extra_choices'
    | 'add_attack_upgrade'
    | 'add_skill_upgrade'
    | 'add_power_upgrade'
    | 'empty_hand_draw'
    | 'power_heal'
    | 'curse_strength'
    | 'prevent_weak'
    | 'prevent_frail'
    | 'stone_calendar_damage'
    | 'shuffle_gain_block'
    | 'discard_gain_block'
    | 'cleanse_debuffs_on_asp'
    | 'shop_discount'
    | 'played_exhaust_discard_chance'
    | 'elite_start_strength'
    | 'shop_purchase_heal'
    | 'bottle_attack'
    | 'bottle_skill'
    | 'bottle_power'
    | 'front_orb_extra_passive'
    | 'attack_temp_dexterity'
    | 'combat_colorless_or_forged_block'
    | 'turn1_discard_draw'
    | 'turn1_upgrade_hand'
    | 'no_discard_end_of_turn'
    | 'elite_double_relic'
    | 'first_expensive_attack_double_play'
    | 'start_temp_strength';
}

export interface RelicInstance {
  defId: string;
  copies: number;
  equipped: boolean;
  /** Cross-combat persistent counter (e.g. Pen Nib 0..9, Happy Flower 0..2, Nunchaku 0..9, Ink Bottle 0..9, Sundial 0..2, Incense Burner 0..5). */
  counter?: number;
  /** True once a single-use-per-run relic (e.g. Lizard Tail) has triggered. */
  used?: boolean;
  /** Card UID pinned as Innate by a Bottled relic (e.g. Bottled Flame, Bottled Lightning, Bottled Tornado). */
  bottledCardUid?: string;
}

export interface ClassDef {
  id: string;
  name: string;
  title: string;
  description: string;
  baseHp: number;
  startingSouls: number;
  startingAttributes: Attributes;
  startingDeck: string[];
  startingRelicId: string;
  accentColor: string;
  emblem: string;
}

export type EnemyIntentType =
  | 'attack'
  | 'defend'
  | 'buff'
  | 'debuff'
  | 'attack_debuff'
  | 'attack_defend';

export interface EnemyIntent {
  type: EnemyIntentType;
  damage?: number;
  hits?: number;
  block?: number;
  status?: StatusId;
  statusAmount?: number;
  selfStatus?: StatusId;
  selfStatusAmount?: number;
  label: string;
}

export interface EnemyDef {
  id: string;
  name: string;
  tier: 'minion' | 'elite' | 'boss';
  biomeId: string;
  maxHp: number;
  soulsReward: number;
  glyph: string;
  /** Fixed thematic card pool this enemy can drop when defeated. */
  dropCardIds: string[];
  /** Signature passive statuses applied when combat begins (e.g., Curiosity, Beat of Death). */
  startStatuses?: StatusMap;
  pattern: EnemyIntent[];
}

export interface EnemyInstance {
  uid: string;
  defId: string;
  name: string;
  tier: 'minion' | 'elite' | 'boss';
  hp: number;
  maxHp: number;
  block: number;
  statuses: StatusMap;
  intentIndex: number;
  currentIntent: EnemyIntent;
  soulsReward: number;
  dropCardIds: string[];
  glyph: string;
}

export type MapNodeType =
  | 'bonfire'
  | 'minion'
  | 'elite'
  | 'boss'
  | 'shop'
  | 'event'
  | 'treasure';

export interface MapNode {
  id: string;
  biomeId: string;
  name: string;
  type: MapNodeType;
  x: number;
  y: number;
  connections: string[];
  /** Locked until a specific boss node is cleared. */
  lockedByBossId?: string;
  cleared: boolean;
  /** Minion nodes (and marked Soul-Bounty Elites) reactivate on bonfire rest/death; one-time nodes do not. */
  active: boolean;
  /** When true, this node respawns when resting at a Bonfire or dying (used for regional Soul-Bounty Elites). */
  respawnsOnRest?: boolean;
  /** Multiplier of the player's current +1 level Soul requirement paid out on victory (used for Soul-Bounty Elites). */
  soulBountyScale?: number;
  visited: boolean;
  /** True once the player has come within discovery range (shows icon on map). */
  discovered?: boolean;
  lit?: boolean;
  /** Boss arena fog-wall warning tint ('red' for major gate/final bosses, 'white' for roaming bosses). */
  fogColor?: 'white' | 'red';
  /** Secret illusory node hidden until an adjacent node is visited or discovered on foot. */
  secret?: boolean;
  areaIndex?: number;
  enemyIds?: string[];
  eventId?: string;
}

export interface BiomeDef {
  id: string;
  name: string;
  subtitle: string;
  themeColor: string;
  bgGradient: string;
}

export interface WorldMap {
  biomes: BiomeDef[];
  nodes: Record<string, MapNode>;
  startNodeId: string;
  finalBossNodeId?: string;
}

export interface Bloodstain {
  nodeId: string;
  souls: number;
}

export interface VfxEvent {
  id: number;
  kind:
    | 'slash'
    | 'block'
    | 'blocked_hit'
    | 'block_break'
    | 'enemy_block'
    | 'poison'
    | 'doom'
    | 'status_applied'
    | 'relic_proc'
    | 'heal'
    | 'hit_player'
    | 'soul_burst'
    | 'level_up';
  sourceId?: string;
  targetId?: string;
  relicId?: string;
  status?: StatusId;
  vfxStyle?: AttackVfxStyle;
  value?: number;
  blocked?: number;
}

export interface CombatState {
  nodeId: string;
  isElite: boolean;
  isBoss: boolean;
  turn: number;
  energy: number;
  maxEnergy: number;
  block: number;
  stance: StanceId;
  playerStatuses: StatusMap;
  /** Defect Orb slots & active orbs. */
  orbSlots: number;
  orbs: OrbInstance[];
  /** Regent persistent cosmic Star resource. */
  stars: number;
  /** Necrobinder Osty companion HP (intercepts enemy attacks & scales Unleash). */
  ostyHp: number;
  /** True when a card like Conclude forces the player's turn to end immediately. */
  forceEndTurn?: boolean;
  /** True when Vault skips the enemy turn and starts an immediate extra player turn. */
  forceExtraTurn?: boolean;
  /** Number of times the player lost HP this combat (reduces Blood for Blood cost). */
  hpLostCountThisCombat: number;
  /** Total HP lost by the player during the current turn (capped by Beating Remnant). */
  hpLostThisTurn: number;
  /** Monotonic count of cards exhausted this combat (reduces Midnight cost). */
  exhaustedCountThisCombat: number;
  /** Defect Claw combat scaling counter. */
  clawBonus: number;
  frostChanneledThisCombat: number;
  lightningChanneledThisCombat: number;
  echoFormUsedThisTurn: boolean;
  necronomiconUsedThisTurn?: boolean;
  firstCardBlockUsedThisTurn: boolean;
  timeEaterCounter: number;
  heartDamageThisTurn: number;
  drawPile: CardInstance[];
  hand: CardInstance[];
  discardPile: CardInstance[];
  exhaustPile: CardInstance[];
  enemies: EnemyInstance[];
  attacksPlayedThisTurn: number;
  skillsPlayedThisTurn: number;
  cardsPlayedThisTurn: number;
  playedTypesThisTurn?: { attack: boolean; skill: boolean; power: boolean };
  discardedThisTurn: number;
  lastCardType: CardType | null;
  mantraGainedThisCombat: number;
  nextTurnEnergy: number;
  nextTurnDraw: number;
  nextTurnBlock: number;
  extraDrawTriggered: boolean;
  /** True once Centennial Puzzle has triggered its draw this combat. */
  centennialPuzzleTriggered?: boolean;
  /** True while Red Skull's <=50% HP Strength bonus is active this combat. */
  redSkullActive?: boolean;
  playerVulnerableJustApplied?: boolean;
  pendingChoice?: CombatChoice | null;
  /** Sly cards discarded during a batch discard, queued to play for free once the batch finishes. */
  slyQueue?: CardInstance[];
  /** Cards queued by Nightmare to be added at the start of the next player turn before drawing. */
  nightmareQueue?: Array<{
    defId: string;
    upgrades: number;
    count: number;
    ancientEmpowered?: boolean;
    freeUntilPlayed?: boolean;
    combatCostOverride?: number;
    combatDamageDelta?: number;
  }>;
  /** Deferred Tools of the Trade triggers waiting for Turn-1 Gambling Chip choice to resolve. */
  pendingToolsOfTheTrade?: number;
  log: string[];
  vfxQueue: VfxEvent[];
  result: 'ongoing' | 'victory' | 'defeat';
}

export interface RewardRelicDrop {
  relicDropId: string;
  relicClaimed: boolean;
  relicMergeInfo?: { merged: boolean; oldLevel: number; newLevel: number; dismantledForSouls?: number };
}

export interface RewardState {
  sourceNodeId: string;
  soulsGained: number;
  recoveredBloodstainSouls: number;
  cardChoices: string[];
  cardClaimed: boolean;
  relicDropId: string | null;
  relicClaimed: boolean;
  relicMergeInfo?: { merged: boolean; oldLevel: number; newLevel: number; dismantledForSouls?: number };
  extraRelicDrops?: RewardRelicDrop[];
  relicPouchGained: boolean;
  regionUnlockedLabel?: string;
  isBoss: boolean;
}

export interface ShopItem {
  id: string;
  kind: 'card' | 'relic';
  defId: string;
  price: number;
  sold: boolean;
}

export interface ShopState {
  nodeId: string;
  items: ShopItem[];
  purifyCost: number;
  purifyUsed: boolean;
}

export interface EventOptionDef {
  id: string;
  label: string;
  description: string;
  effectKind:
    | 'gain_souls_lose_hp'
    | 'upgrade_random_card'
    | 'gain_attribute_point'
    | 'gain_relic_curse'
    | 'heal_full'
    | 'leave';
  value?: number;
  attribute?: AttributeKey;
}

export interface EventDef {
  id: string;
  title: string;
  description: string;
  glyph: string;
  options: EventOptionDef[];
}

export interface EventOutcomeDetails {
  gainedRelicId?: string;
  relicMergeInfo?: { merged: boolean; oldLevel: number; newLevel: number; autoEquipped: boolean; dismantledForSouls?: number };
  gainedCardUid?: string;
  upgradedCardUid?: string;
  soulsDelta?: number;
  hpDelta?: number;
  attributeGained?: { attr: AttributeKey; newValue: number };
}

export interface EventState {
  nodeId: string;
  eventId: string;
  resolved: boolean;
  outcomeText: string;
  outcomeDetails?: EventOutcomeDetails;
}

export type GameScreen =
  | 'title'
  | 'class_select'
  | 'map'
  | 'combat'
  | 'bonfire'
  | 'reward'
  | 'shop'
  | 'event'
  | 'death'
  | 'victory';

export interface RunStats {
  battlesWon: number;
  deaths: number;
  bossesSlain: number;
  soulsEarned: number;
  cardsPlayed: number;
}

export type GameMode = 'dev' | 'normal';

export interface FogCircle {
  x: number;
  y: number;
  r: number;
}

export type PendingDeckChoiceKind =
  | 'bottle_card'
  | 'remove_cards'
  | 'transform_upgrade_cards'
  | 'empower_starter_card'
  | 'event_upgrade_card';

export interface PendingDeckChoice {
  kind: PendingDeckChoiceKind;
  title: string;
  subtitle: string;
  confirmLabel: string;
  /** Optional relic ID for art badge and bottling target. */
  relicDefId?: string;
  /** Eligible card UIDs in `state.deck`. */
  candidateUids: string[];
  minSelect: number;
  maxSelect: number;
  allowZero?: boolean;
  /** Optional event context when triggered from an Event option. */
  eventContext?: { nodeId: string; eventId: string; optionId: string };
}

export interface GameState {
  saveVersion: number;
  gameMode: GameMode;
  seed: number;
  rngState: number;
  uidCounter: number;
  vfxCounter: number;
  screen: GameScreen;
  ngPlus: number;
  classId: string;
  level: number;
  souls: number;
  hp: number;
  maxHp: number;
  bonusMaxHp: number;
  attributes: Attributes;
  deck: CardInstance[];
  relics: RelicInstance[];
  maxRelicStockpile: number;
  maxRelicEquip: number;
  map: WorldMap;
  currentNodeId: string;
  lastBonfireNodeId: string;
  /** Free-roam world coordinates (0..4600, 0..2800). */
  playerX: number;
  playerY: number;
  /** Explored lantern circles for smooth Fog of War in 'normal' mode. */
  exploredFog: FogCircle[];
  bloodstain: Bloodstain | null;
  purifiesUsed: number;
  nextCombatBonusBlock?: number;
  restedBonfireIds: string[];
  interactedPropIds?: string[];
  stats: RunStats;
  combat: CombatState | null;
  reward: RewardState | null;
  shop: ShopState | null;
  shopsByNodeId?: Record<string, ShopState>;
  event: EventState | null;
  pendingDeckChoice?: PendingDeckChoice | null;
  pendingDeckChoiceQueue?: PendingDeckChoice[];
  toast: string | null;
}
