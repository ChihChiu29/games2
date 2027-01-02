import {
  computeArcanaBonus,
  computeBaseEnergy,
  computeCardBlockBonus,
  computeExtraDrawChance,
  computeInnateStrength,
  computeMaxHp,
  computeMinionCardDropChance,
  computeSoulsMultiplier,
  computeStartingBlock,
  computeStatusDamageReduction,
} from '../engine/attributes';
import type { ContentRegistry } from '../engine/registry';
import type { AttributeKey, CardDef, EnemyIntent, GameState, RelicDef, StanceId, StatusId } from '../engine/types';

export interface GlossaryEntry {
  title: string;
  body: string;
  sigilKey?: string;
  accent?: string;
  relicId?: string;
  /** Optional keyword callout entries shown inside InspectPopover (e.g. Buffer on Fossilized Helix). */
  keywords?: GlossaryEntry[];
  /** Optional enemy standee art for tactile enemy intent parchment cards. */
  enemyArt?: string;
  /** Optional enemy display name subtitle. */
  enemyName?: string;
  /** Optional enemy vital stats (HP, Block, Tier) shown in InspectPopover. */
  enemyMeta?: {
    tier: 'minion' | 'elite' | 'boss';
    hp: number;
    maxHp: number;
    block: number;
  };
  /** Optional active status effects on an inspected enemy. */
  enemyStatuses?: Array<{
    id: StatusId;
    title: string;
    stacks: number;
    body: string;
    accent?: string;
  }>;
  /** Optional droppable cards rendered as separate illustrated game cards ("Possible Spoils"). */
  dropCards?: CardDef[];
}

export const STATUS_GLOSSARY: Record<StatusId, GlossaryEntry> = {
  strength: {
    title: 'Strength',
    body: 'Increases attack damage dealt by +X per hit.',
    accent: '#d97736',
  },
  vigor: {
    title: 'Vigor',
    body: 'Your next Attack deals +X additional damage on every hit, then Vigor is consumed.',
    accent: '#ff8a3d',
  },
  dexterity: {
    title: 'Dexterity',
    body: 'Increases Block gained from cards by +X.',
    accent: '#5fa8e8',
  },
  weak: {
    title: 'Weak',
    body: 'Attack damage dealt is reduced by 25%. Decrements by 1 at end of turn.',
    accent: '#4ecdc4',
  },
  vulnerable: {
    title: 'Vulnerable',
    body: 'Takes 50% more attack damage. Decrements by 1 at end of round.',
    accent: '#ff6b6b',
  },
  frail: {
    title: 'Frail',
    body: 'Block gained from cards is reduced by 25%. Decrements by 1 at end of turn.',
    accent: '#c084fc',
  },
  poison: {
    title: 'Poison',
    body: 'Loses X HP at the start of turn (ignores Block), then decrements by 1. Player Poison is reduced by Ward.',
    accent: '#5eb857',
  },
  bleed: {
    title: 'Bleed',
    body: 'Loses X HP at the start of turn (ignores Block), then halves. Player Bleed is reduced by Ward.',
    accent: '#d64545',
  },
  doom: {
    title: 'Doom',
    body: "Never decays. At the end of a creature's turn, if Doom ≥ its remaining HP, it is instantly executed!",
    accent: '#9b72ff',
  },
  thorns: {
    title: 'Thorns',
    body: 'Deals X damage back whenever attacked by an enemy.',
    accent: '#e8a848',
  },
  ritual: {
    title: 'Ritual',
    body: 'Grants +X Strength at the start of every turn (Turn 2+).',
    accent: '#f2c14e',
  },
  metallicize: {
    title: 'Ironclad Skin',
    body: 'Automatically grants +X Block at the end of your turn.',
    accent: '#7cd4ff',
  },
  regen: {
    title: 'Regen',
    body: 'Heals X HP at the start of turn, then decrements by 1.',
    accent: '#7ef0b8',
  },
  focus_orb: {
    title: 'Focus',
    body: 'Increases the passive and Evoke potency of Lightning, Frost, and Dark Orbs by +X.',
    accent: '#4fa8e8',
  },
  mantra: {
    title: 'Canticle',
    body: 'At 10 Canticle, immediately enter Divinity (+3 Energy, 3× Attack damage for this turn).',
    accent: '#d89bff',
  },
  mark: {
    title: 'Mark',
    body: 'Triggered by Nerve Seal to deal unblockable HP loss equal to Mark.',
    accent: '#d89bff',
  },
  intangible: {
    title: 'Intangible',
    body: 'Reduces ALL incoming attack damage to 1. Decrements by 1 at turn start.',
    accent: '#b0d8ff',
  },
  barricade: {
    title: 'Barricade',
    body: 'Block is not removed at the start of your turn.',
    accent: '#e6b85c',
  },
  noxious: {
    title: 'Miasma',
    body: 'At the start of your turn, apply X Poison to ALL enemies.',
    accent: '#5eb857',
  },
  plated_armor: {
    title: 'Plated Armor',
    body: 'At the end of your turn, gain X Block. Decreases by 1 whenever you take unblocked HP damage.',
    accent: '#8cb8d8',
  },
  artifact: {
    title: 'Artifact',
    body: 'Negates the next X debuffs applied to you.',
    accent: '#f2c14e',
  },
  bone_armor: {
    title: 'Marrow Companion HP',
    body: 'Ossuary Binder’s skeletal companion Marrow: intercepts enemy attacks after Block and scales Marrow attacks like Unleash.',
    accent: '#4ecdc4',
  },
  forge: {
    title: 'Sunforged Power',
    body: 'Adds +X bonus damage to Sunforged Blade for the rest of combat.',
    accent: '#f2c14e',
  },
  after_image: {
    title: 'Phantom Veil',
    body: 'Whenever you play a card, gain X Block.',
    accent: '#7ef0b8',
  },
  juggernaut: {
    title: 'Juggernaut',
    body: 'Whenever you gain Block, deal X damage to a random enemy.',
    accent: '#e87838',
  },
  feel_no_pain: {
    title: 'Numb to Ash',
    body: 'Whenever a card is Exhausted, gain X Block.',
    accent: '#b7a387',
  },
  dark_embrace: {
    title: 'Cinder Pact',
    body: 'Whenever a card is Exhausted, draw X card(s).',
    accent: '#a86bf5',
  },
  accuracy: {
    title: 'Accuracy',
    body: 'Shivs deal +X additional damage.',
    accent: '#5eb857',
  },
  blur: {
    title: 'Blur',
    body: 'Block is not removed at the start of your next turn.',
    accent: '#7cd4ff',
  },
  corpse_explosion: {
    title: 'Blight Detonation',
    body: 'When this enemy dies, deal damage equal to its Max HP to ALL other enemies!',
    accent: '#5eb857',
  },
  double_tap: {
    title: 'Twin Strike Stance',
    body: 'Your next X Attack(s) this turn are played twice.',
    accent: '#d94c36',
  },
  burst: {
    title: 'Burst',
    body: 'Your next X Skill(s) this turn are played twice.',
    accent: '#5eb857',
  },
  echo_form: {
    title: 'Resonant Aspect',
    body: 'The first card you play each turn is played twice.',
    accent: '#4fa8e8',
  },
  rushdown: {
    title: 'Rushdown',
    body: 'Whenever you enter Wrath stance, draw X cards.',
    accent: '#ff7b5c',
  },
  talk_to_the_hand: {
    title: 'Open Palm',
    body: 'Whenever you deal attack damage to this enemy, gain X Block.',
    accent: '#a86bf5',
  },
  curiosity: {
    title: 'Curiosity',
    body: 'Whenever you play a Power card, this boss gains +X Strength!',
    accent: '#ff6b6b',
  },
  beat_of_death: {
    title: 'Crimson Pulse',
    body: 'Whenever you play ANY card, take X damage (blocked by Block/Bone Armor).',
    accent: '#ff4d4d',
  },
  deva: {
    title: 'Seraphic Aspect',
    body: 'At the start of each turn, gain +X Energy and increase X by 1.',
    accent: '#ffe27a',
  },
  strength_down: {
    title: 'Strength Down',
    body: 'At the end of your turn, lose X Strength.',
    accent: '#d97736',
  },
  dexterity_down: {
    title: 'Dexterity Down',
    body: 'At the end of your turn, lose X Dexterity.',
    accent: '#d97736',
  },
  gain_strength: {
    title: 'Shackled',
    body: 'At the end of its turn, this enemy regains X Strength.',
    accent: '#4ecdc4',
  },
  flame_barrier: {
    title: 'Cinder Ward',
    body: 'Until your next turn, whenever attacked by an enemy, deal X damage back.',
    accent: '#ff6b3d',
  },
  colossus: {
    title: 'Colossus',
    body: 'Until your next turn, take 50% less damage from Vulnerable enemies.',
    accent: '#d8b46e',
  },
  rage: {
    title: 'Rage',
    body: 'Whenever you play an Attack this turn, gain X Block.',
    accent: '#e85d38',
  },
  bias: {
    title: 'Overdrawn Mind',
    body: 'At the start of each turn, lose X Focus.',
    accent: '#4fa8e8',
  },
  wraith_form: {
    title: 'Spectral Aspect',
    body: 'At the start of each turn, lose X Dexterity.',
    accent: '#7ef0b8',
  },
  blasphemy: {
    title: 'Blasphemy',
    body: 'At the start of your next turn, you DIE.',
    accent: '#ff3b3b',
  },
  fasting: {
    title: 'Fasting',
    body: 'Gain X less Energy at the start of each turn.',
    accent: '#c084fc',
  },
  no_draw: {
    title: 'No Draw',
    body: 'You cannot draw any additional cards for the rest of this turn.',
    accent: '#b7a387',
  },
  electro: {
    title: 'Storm Conduit',
    body: 'Your Lightning Orbs now strike ALL enemies.',
    accent: '#4fa8e8',
  },
  retain_hand: {
    title: 'Equilibrium',
    body: 'Retain your entire hand at the end of this turn.',
    accent: '#7cd4ff',
  },
  mental_fortress: {
    title: 'Bastion of Calm',
    body: 'Whenever you change Stances, gain X Block.',
    accent: '#d89bff',
  },
  like_water: {
    title: 'Stillness Flow',
    body: 'At the end of your turn, if you are in Calm, gain X Block.',
    accent: '#4ecdc4',
  },
  devotion: {
    title: 'Devotion',
    body: 'At the start of your turn, gain X Canticle.',
    accent: '#f2c14e',
  },
  self_repair: {
    title: 'Clockwork Mend',
    body: 'At the end of combat, heal X HP.',
    accent: '#7ef0b8',
  },
  buffer: {
    title: 'Buffer',
    body: 'Prevent the next X time(s) you would lose HP.',
    accent: '#7cd4ff',
  },
  combust: {
    title: 'Combust',
    body: 'At the end of your turn, lose 1 HP and deal X damage to ALL enemies.',
    accent: '#ff7849',
  },
  berserk: {
    title: 'Berserk',
    body: 'At the start of your turn, gain X additional Energy.',
    accent: '#f2c14e',
  },
  choked: {
    title: 'Choked',
    body: 'Whenever you play a card this turn, this enemy loses X HP.',
    accent: '#9be564',
  },
  fan_of_knives: {
    title: 'Spray of Blades',
    body: 'All Shivs now strike ALL living enemies.',
    accent: '#63d297',
  },
  tesla_coil: {
    title: 'Arc Spire',
    body: 'At the start of your turn, Channel X Lightning orb(s).',
    accent: '#7cd4ff',
  },
  rupture: {
    title: 'Rupture',
    body: 'Whenever you lose HP from a card, gain X Strength.',
    accent: '#d64545',
  },
  brutality: {
    title: 'Brutality',
    body: 'At the start of your turn, lose X HP and draw X card(s).',
    accent: '#d64545',
  },
  crimson_mantle: {
    title: 'Blood Shroud',
    body: 'At the start of your turn, lose HP and gain X Block.',
    accent: '#d64545',
  },
  crimson_mantle_stacks: {
    title: 'Blood Shroud (HP Loss)',
    body: 'At the start of your turn, lose X HP from Blood Shroud.',
    accent: '#d64545',
  },
  inferno: {
    title: 'Inferno',
    body: 'Whenever you lose HP during your turn, deal X damage to ALL enemies.',
    accent: '#ff7849',
  },
  inferno_stacks: {
    title: 'Inferno (HP Loss)',
    body: 'At the start of your turn, lose X HP from Inferno.',
    accent: '#ff7849',
  },
  vicious: {
    title: 'Vicious',
    body: 'Whenever you apply Vulnerable to an enemy, draw X card(s).',
    accent: '#ff6b6b',
  },
  evolve: {
    title: 'Evolve',
    body: 'Whenever you draw a Status card, draw X card(s).',
    accent: '#e85d38',
  },
  fire_breathing: {
    title: 'Cinder Breath',
    body: 'Whenever you draw a Status or Curse card, deal X damage to ALL enemies.',
    accent: '#ff6b35',
  },
  corruption: {
    title: 'Corruption',
    body: 'Skills cost 0 Energy. Whenever you play a Skill, Exhaust it.',
    accent: '#a86bf5',
  },
  unmovable: {
    title: 'Unmovable',
    body: 'The first time you gain Block from a card each turn, double the amount gained.',
    accent: '#7cd4ff',
  },
  confused: {
    title: 'Confused',
    body: 'Whenever you draw a card, its Energy cost is randomized (0–3).',
    accent: '#7cd4ff',
  },
  well_laid_plans: {
    title: 'Careful Scheme',
    body: 'At the end of your turn, Retain up to X card(s).',
    accent: '#7cd4ff',
  },
  phantasmal: {
    title: 'Lethal Shadow',
    body: 'On your next X turn(s), your Attacks deal double damage.',
    accent: '#9b72ff',
  },
  double_damage: {
    title: 'Double Damage',
    body: 'Your Attacks deal double damage this turn.',
    accent: '#ff6b6b',
  },
  a_thousand_cuts: {
    title: 'Paper Cuts',
    body: 'Whenever you play a card, deal X damage to ALL enemies.',
    accent: '#63d297',
  },
  envenom: {
    title: 'Envenom',
    body: 'Whenever an Attack deals unblocked damage, apply X Poison.',
    accent: '#5eb857',
  },
  infinite_blades: {
    title: 'Endless Knives',
    body: 'At the start of your turn, add X Shiv(s) into your hand.',
    accent: '#63d297',
  },
  tools_of_the_trade: {
    title: "Thief's Kit",
    body: 'At the start of your turn, draw X card(s) and discard X card(s).',
    accent: '#5eb857',
  },
  accelerant: {
    title: 'Accelerant',
    body: 'Poison triggers X additional time(s) at the start of each enemy’s turn.',
    accent: '#5eb857',
  },
};

export const STANCE_GLOSSARY: Record<Exclude<StanceId, 'none'>, GlossaryEntry> = {
  wrath: {
    title: 'Wrath Stance',
    body: 'Deal 2× attack damage — and TAKE 2× attack damage from enemies!',
    accent: '#ff5c5c',
  },
  calm: {
    title: 'Calm Stance',
    body: 'When you exit Calm into another stance, immediately gain +2 Energy.',
    accent: '#4ecdc4',
  },
  penance: {
    title: 'Penance Stance',
    body: 'Gain +2 Block every time you play a card.',
    accent: '#f2c14e',
  },
  divinity: {
    title: 'Divinity Stance',
    body: 'Deal 3× attack damage and gained +3 Energy! Exits at end of turn.',
    accent: '#ffe27a',
  },
};

export const KEYWORD_GLOSSARY: Record<string, GlossaryEntry> = {
  Exhaust: {
    title: 'Exhaust',
    body: 'Removed into your Exhaust Pile until combat ends.',
    accent: '#c084fc',
  },
  Retain: {
    title: 'Retain',
    body: 'Stays in your hand at the end of your turn.',
    accent: '#7cd4ff',
  },
  Ethereal: {
    title: 'Ethereal',
    body: 'Exhausts automatically if still in hand at end of turn.',
    accent: '#9b72ff',
  },
  Innate: {
    title: 'Innate',
    body: 'Always starts in your Turn 1 opening hand.',
    accent: '#f2c14e',
  },
  Sly: {
    title: 'Sleight',
    body: 'If discarded from your hand during your turn, automatically play this card for 0 Energy.',
    accent: '#63d297',
  },
  Unplayable: {
    title: 'Unplayable',
    body: 'Cannot be played from your hand.',
    accent: '#d96b6b',
  },
  Scry: {
    title: 'Scry',
    body: 'Look at the top X cards of your Draw Pile and discard any number of them.',
    accent: '#b48cff',
  },
  Shiv: {
    title: 'Thrown Dagger',
    body: '0-Cost Attack dealing 4 damage. Exhausts when played.',
    accent: '#63d297',
  },
  Channel: {
    title: 'Channel',
    body: 'Adds an Orb into your next empty slot. If all slots are full, your rightmost Orb is Evoked first.',
    accent: '#4fa8e8',
  },
  Evoke: {
    title: 'Evoke',
    body: 'Consumes your rightmost Orb to trigger its stronger burst effect.',
    accent: '#7cd4ff',
  },
  Lightning: {
    title: 'Lightning Orb',
    body: 'Passive: Deals 3 damage to a random enemy at end of turn. Evoke: Deals 8 damage. Scales with Focus.',
    accent: '#6ec6ff',
  },
  Frost: {
    title: 'Frost Orb',
    body: 'Passive: Gain 2 Block at end of turn. Evoke: Gain 5 Block. Scales with Focus.',
    accent: '#9ee6ff',
  },
  Dark: {
    title: 'Dark Orb',
    body: 'Passive: Accumulates +6 damage each turn. Evoke: Deals accumulated damage to the lowest-HP enemy.',
    accent: '#b48cff',
  },
  Plasma: {
    title: 'Plasma Orb',
    body: 'Passive: Gain +1 Energy at start of turn. Evoke: Gain +2 Energy. Unaffected by Focus.',
    accent: '#ffd86b',
  },
  Orb: {
    title: 'Orb',
    body: 'Channeled arcane crystals (Lightning, Frost, Dark, Plasma) with end-of-turn passive effects and stronger Evoke bursts.',
    accent: '#4fa8e8',
  },
  Stance: {
    title: 'Stance',
    body: 'Hold one Stance at a time (Calm, Wrath, Penance, or Divinity). Entering a new Stance exits the previous one.',
    accent: '#d89bff',
  },
  Stars: {
    title: 'Stars',
    body: 'Sovereign’s celestial resource spent by Star-cost cards. Unused Stars persist between turns in combat.',
    accent: '#f2c14e',
  },
  SunforgedBlade: {
    title: 'Sunforged Blade',
    body: 'A 2-Cost Retain Attack created by Forge effects. Every Forge permanently increases its damage for this combat.',
    accent: '#f2c14e',
  },
  Summon: {
    title: 'Summon (Marrow)',
    body: 'Increases Marrow’s HP (or raises Marrow if fallen). Marrow intercepts enemy attacks after Block and powers Marrow cards.',
    accent: '#4ecdc4',
  },
  Fatal: {
    title: 'Fatal',
    body: 'Triggers its bonus effect when this Attack deals the killing blow to an enemy.',
    accent: '#ff6b6b',
  },
  Miracle: {
    title: 'Miracle',
    body: '0-Cost Skill (Retain, Exhaust): Gain +1 Energy.',
    accent: '#ffe27a',
  },
  Insight: {
    title: 'Insight',
    body: '0-Cost Skill (Retain, Exhaust): Draw 2 cards.',
    accent: '#b48cff',
  },
  Wound: {
    title: 'Wound',
    body: 'Unplayable Status card that clogs your hand until discarded.',
    accent: '#d96b6b',
  },
  Burn: {
    title: 'Burn',
    body: 'Unplayable Status card that deals 2 damage to you if still in hand at end of turn.',
    accent: '#ff7849',
  },
  Dazed: {
    title: 'Dazed',
    body: 'Unplayable Ethereal Status card that Exhausts automatically at end of turn.',
    accent: '#b7a387',
  },
  Void: {
    title: 'Void',
    body: 'Unplayable Ethereal Status card: lose 1 Energy whenever drawn.',
    accent: '#9b72ff',
  },
  Transform: {
    title: 'Transform',
    body: 'Permanently replaces the card with a random card from the same pool.',
    accent: '#c084fc',
  },
};

const DESCRIPTION_KEYWORD_MATCHERS: Array<{ re: RegExp; entry: () => GlossaryEntry | undefined; sigilKey: string }> = [
  { re: /\bBuffer\b/i, entry: () => STATUS_GLOSSARY.buffer, sigilKey: 'buffer' },
  { re: /\bVulnerable\b/i, entry: () => STATUS_GLOSSARY.vulnerable, sigilKey: 'vulnerable' },
  { re: /\bWeak\b/i, entry: () => STATUS_GLOSSARY.weak, sigilKey: 'weak' },
  { re: /\bFrail\b/i, entry: () => STATUS_GLOSSARY.frail, sigilKey: 'frail' },
  { re: /\bPoison\b/i, entry: () => STATUS_GLOSSARY.poison, sigilKey: 'poison' },
  { re: /\bBleed\b/i, entry: () => STATUS_GLOSSARY.bleed, sigilKey: 'bleed' },
  { re: /\bDoom\b/i, entry: () => STATUS_GLOSSARY.doom, sigilKey: 'doom' },
  { re: /\bStrength\b/i, entry: () => STATUS_GLOSSARY.strength, sigilKey: 'strength' },
  { re: /\bDexterity\b/i, entry: () => STATUS_GLOSSARY.dexterity, sigilKey: 'dexterity' },
  { re: /\bVigor\b/i, entry: () => STATUS_GLOSSARY.vigor, sigilKey: 'vigor' },
  { re: /\bThorns\b/i, entry: () => STATUS_GLOSSARY.thorns, sigilKey: 'thorns' },
  { re: /\bRitual\b/i, entry: () => STATUS_GLOSSARY.ritual, sigilKey: 'ritual' },
  { re: /\bArtifact\b/i, entry: () => STATUS_GLOSSARY.artifact, sigilKey: 'artifact' },
  { re: /\bIntangible\b/i, entry: () => STATUS_GLOSSARY.intangible, sigilKey: 'intangible' },
  { re: /\bBlur\b/i, entry: () => STATUS_GLOSSARY.blur, sigilKey: 'blur' },
  { re: /\bBarricade\b/i, entry: () => STATUS_GLOSSARY.barricade, sigilKey: 'barricade' },
  { re: /\b(Metallicize|Ironclad Skin)\b/i, entry: () => STATUS_GLOSSARY.metallicize, sigilKey: 'metallicize' },
  { re: /\bPlated Armor\b/i, entry: () => STATUS_GLOSSARY.plated_armor, sigilKey: 'plated_armor' },
  { re: /\bRegen\b/i, entry: () => STATUS_GLOSSARY.regen, sigilKey: 'regen' },
  { re: /\bConfused\b/i, entry: () => STATUS_GLOSSARY.confused, sigilKey: 'confused' },
  { re: /\bFocus\b/i, entry: () => STATUS_GLOSSARY.focus_orb, sigilKey: 'focus_orb' },
  { re: /\b(Mantra|Canticle)\b/i, entry: () => STATUS_GLOSSARY.mantra, sigilKey: 'mantra' },
  { re: /\bMark\b/i, entry: () => STATUS_GLOSSARY.mark, sigilKey: 'mark' },
  { re: /\bWrath\b/i, entry: () => STANCE_GLOSSARY.wrath, sigilKey: 'wrath' },
  { re: /\bCalm\b/i, entry: () => STANCE_GLOSSARY.calm, sigilKey: 'calm' },
  { re: /\bDivinity\b/i, entry: () => STANCE_GLOSSARY.divinity, sigilKey: 'divinity' },
  { re: /\bPenance\b/i, entry: () => STANCE_GLOSSARY.penance, sigilKey: 'penance' },
  { re: /\bStances?\b/i, entry: () => KEYWORD_GLOSSARY.Stance, sigilKey: 'stance' },
  { re: /\b(Bone Armor|Marrow)\b/i, entry: () => STATUS_GLOSSARY.bone_armor, sigilKey: 'bone_armor' },
  { re: /\bSummon\b/i, entry: () => KEYWORD_GLOSSARY.Summon, sigilKey: 'bone_armor' },
  { re: /\bChannel(ed)?\b/i, entry: () => KEYWORD_GLOSSARY.Channel, sigilKey: 'focus_orb' },
  { re: /\bEvoke[ds]?\b/i, entry: () => KEYWORD_GLOSSARY.Evoke, sigilKey: 'focus_orb' },
  { re: /\bLightning\b/i, entry: () => KEYWORD_GLOSSARY.Lightning, sigilKey: 'focus_orb' },
  { re: /\bFrost\b/i, entry: () => KEYWORD_GLOSSARY.Frost, sigilKey: 'focus_orb' },
  { re: /\bDark\b/i, entry: () => KEYWORD_GLOSSARY.Dark, sigilKey: 'doom' },
  { re: /\bPlasma\b/i, entry: () => KEYWORD_GLOSSARY.Plasma, sigilKey: 'focus_orb' },
  { re: /\bOrbs?\b/i, entry: () => KEYWORD_GLOSSARY.Orb, sigilKey: 'focus_orb' },
  { re: /\bStars?\b/i, entry: () => KEYWORD_GLOSSARY.Stars, sigilKey: 'stars' },
  { re: /\b(Sunforged Blade|Forge)\b/i, entry: () => KEYWORD_GLOSSARY.SunforgedBlade, sigilKey: 'forge' },
  { re: /\bFatal\b/i, entry: () => KEYWORD_GLOSSARY.Fatal, sigilKey: 'fatal' },
  { re: /\bMiracle(\(s\)|s)?\b/i, entry: () => KEYWORD_GLOSSARY.Miracle, sigilKey: 'miracle' },
  { re: /\bInsight\b/i, entry: () => KEYWORD_GLOSSARY.Insight, sigilKey: 'insight' },
  { re: /\bScry\b/i, entry: () => KEYWORD_GLOSSARY.Scry, sigilKey: 'scry' },
  { re: /\b(Shivs?|Thrown Daggers?)\b/i, entry: () => KEYWORD_GLOSSARY.Shiv, sigilKey: 'shiv' },
  { re: /\bWounds?\b/i, entry: () => KEYWORD_GLOSSARY.Wound, sigilKey: 'wound' },
  { re: /\bBurns?\b/i, entry: () => KEYWORD_GLOSSARY.Burn, sigilKey: 'burn' },
  { re: /\bDazed\b/i, entry: () => KEYWORD_GLOSSARY.Dazed, sigilKey: 'dazed' },
  { re: /\bVoid\b/i, entry: () => KEYWORD_GLOSSARY.Void, sigilKey: 'void' },
  { re: /\bTransform(s|ed)?\b/i, entry: () => KEYWORD_GLOSSARY.Transform, sigilKey: 'transform' },
  { re: /\bExhaust(s|ed)?\b/i, entry: () => KEYWORD_GLOSSARY.Exhaust, sigilKey: 'exhaust' },
  { re: /\bRetain(s|ed)?\b/i, entry: () => KEYWORD_GLOSSARY.Retain, sigilKey: 'retain' },
  { re: /\bEthereal\b/i, entry: () => KEYWORD_GLOSSARY.Ethereal, sigilKey: 'ethereal' },
  { re: /\bInnate\b/i, entry: () => KEYWORD_GLOSSARY.Innate, sigilKey: 'innate' },
  { re: /\b(Sly|Sleight)\b/i, entry: () => KEYWORD_GLOSSARY.Sly, sigilKey: 'sly' },
  { re: /\bUnplayable\b/i, entry: () => KEYWORD_GLOSSARY.Unplayable, sigilKey: 'unplayable' },
];

export function getAttributeLiveEffect(
  state: GameState,
  registry: ContentRegistry,
  key: AttributeKey,
): string {
  const cur = state.attributes;
  const baseHp = registry.classes[state.classId]?.baseHp ?? 60;
  switch (key) {
    case 'vitality':
      return `Max HP is ${computeMaxHp(baseHp, cur) + (state.bonusMaxHp ?? 0)}.`;
    case 'endurance': {
      const startBlk = computeStartingBlock(cur);
      const cardBlk = computeCardBlockBonus(cur);
      return cardBlk > 0
        ? `Start battle with ${startBlk} Block; Block cards grant ${cardBlk} extra Block.`
        : `Start battle with ${startBlk} Block (extra card Block at Endurance 4).`;
    }
    case 'might': {
      const str = computeInnateStrength(cur);
      return str > 0
        ? `Start battle with ${str} Strength (attacks deal ${str} more damage).`
        : `0 starting Strength (gain 1 Strength at Might 3).`;
    }
    case 'arcana': {
      const arc = computeArcanaBonus(cur);
      return arc > 0
        ? `Poison, Bleed, Doom & Arcane effects gain ${arc} extra potency.`
        : `0 Arcane potency (gain 1 potency at Arcana 3).`;
    }
    case 'insight': {
      const pct = Math.round(computeExtraDrawChance(cur) * 100);
      return `${pct}% chance to draw an extra card each turn.`;
    }
    case 'focus': {
      const energy = computeBaseEnergy(cur);
      if (cur.focus < 10) return `${energy} Energy per turn (4th Energy at Focus 10).`;
      if (cur.focus < 22) return `${energy} Energy per turn (5th Energy at Focus 22).`;
      return `${energy} Energy per turn (max milestone reached).`;
    }
    case 'ward': {
      const pct = Math.round(computeStatusDamageReduction(cur) * 100);
      return `Take ${pct}% less damage from Poison & Bleed.`;
    }
    case 'luck': {
      const dropPct = Math.round(computeMinionCardDropChance(cur) * 100);
      const soulsPct = Math.round((computeSoulsMultiplier(cur) - 1) * 100);
      return `${dropPct}% minion card drop chance; earn ${soulsPct}% more Souls.`;
    }
  }
}

/** Extract keyword/status/stance glossary entries referenced in arbitrary card or relic text. */
export function getTextKeywords(text: string, maxCount = 5): GlossaryEntry[] {
  const found: GlossaryEntry[] = [];
  const seen = new Set<string>();
  for (const matcher of DESCRIPTION_KEYWORD_MATCHERS) {
    if (found.length >= maxCount) break;
    if (matcher.re.test(text)) {
      const entry = matcher.entry();
      if (entry && !seen.has(entry.title)) {
        seen.add(entry.title);
        found.push({ ...entry, sigilKey: matcher.sigilKey });
      }
    }
  }
  return found;
}

/** Extract relevant keyword/status/stance glossary entries for a relic. */
export function getRelicKeywords(def: RelicDef, formattedDescription?: string): GlossaryEntry[] {
  const text = formattedDescription ?? def.descriptionTemplate;
  return getTextKeywords(text, 5);
}

/** Extract relevant keyword/status/stance glossary entries for a focused card. */
export function getCardKeywords(def: CardDef): GlossaryEntry[] {
  const found: GlossaryEntry[] = [];
  const seen = new Set<string>();
  const add = (entry: GlossaryEntry | undefined, sigilKey?: string) => {
    if (entry && !seen.has(entry.title)) {
      seen.add(entry.title);
      found.push(sigilKey ? { ...entry, sigilKey } : entry);
    }
  };
  if (def.unplayable) add(KEYWORD_GLOSSARY.Unplayable, 'unplayable');
  if (def.exhaust) add(KEYWORD_GLOSSARY.Exhaust, 'exhaust');
  if (def.retain) add(KEYWORD_GLOSSARY.Retain, 'retain');
  if (def.ethereal) add(KEYWORD_GLOSSARY.Ethereal, 'ethereal');
  if (def.innate) add(KEYWORD_GLOSSARY.Innate, 'innate');
  if (def.sly) add(KEYWORD_GLOSSARY.Sly, 'sly');

  const scanSteps = (steps: CardDef['effects']) => {
    for (const step of steps) {
      if (
        step.kind === 'apply_status' ||
        step.kind === 'double_status' ||
        step.kind === 'damage_per_status' ||
        step.kind === 'damage_if_status' ||
        step.kind === 'damage_plus_per_status' ||
        step.kind === 'apply_status_random_bounces'
      ) {
        add(STATUS_GLOSSARY[step.status], step.status);
      } else if (step.kind === 'strength_per_target_status') {
        add(STATUS_GLOSSARY.strength, 'strength');
        add(STATUS_GLOSSARY[step.status], step.status);
      } else if (step.kind === 'temp_strength_down') {
        add(STATUS_GLOSSARY.strength, 'strength');
      } else if (step.kind === 'set_stance' && step.stance !== 'none') {
        add(STANCE_GLOSSARY[step.stance], step.stance);
      } else if ('then' in step && Array.isArray(step.then)) {
        scanSteps(step.then);
        if ('elseSteps' in step && Array.isArray(step.elseSteps)) {
          scanSteps(step.elseSteps);
        }
      }
    }
  };
  scanSteps(def.effects);

  for (const matcher of DESCRIPTION_KEYWORD_MATCHERS) {
    if (found.length >= 5) break;
    if (matcher.re.test(def.description)) {
      add(matcher.entry(), matcher.sigilKey);
    }
  }

  return found.slice(0, 5);
}

export function describeEnemyIntent(
  enemyName: string,
  intent: EnemyIntent,
  dmgPreview: { base: number; effective: number; hits: number } | null,
): GlossaryEntry {
  const parts: string[] = [];
  if (dmgPreview) {
    const hitStr =
      dmgPreview.hits > 1
        ? `${dmgPreview.effective} × ${dmgPreview.hits} (${dmgPreview.effective * dmgPreview.hits} total)`
        : `${dmgPreview.effective}`;
    const modNote =
      dmgPreview.effective < dmgPreview.base
        ? ` (reduced from ${dmgPreview.base} by Weak)`
        : dmgPreview.effective > dmgPreview.base
          ? ` (boosted from ${dmgPreview.base})`
          : '';
    parts.push(`Deals ${hitStr} attack damage${modNote}.`);
  }
  if (intent.block) {
    parts.push(`Gains ${intent.block} Block.`);
  }
  if (intent.status && intent.statusAmount) {
    const sInfo = STATUS_GLOSSARY[intent.status];
    parts.push(`Inflicts ${intent.statusAmount} ${sInfo?.title ?? intent.status} (${sInfo?.body ?? ''})`);
  }
  if (intent.selfStatus && intent.selfStatusAmount) {
    const sInfo = STATUS_GLOSSARY[intent.selfStatus];
    parts.push(`Gains ${intent.selfStatusAmount} ${sInfo?.title ?? intent.selfStatus}.`);
  }
  return {
    title: `${enemyName} — ${intent.label}`,
    body: parts.join(' '),
    accent: dmgPreview ? '#ff6b6b' : '#7cd4ff',
  };
}
