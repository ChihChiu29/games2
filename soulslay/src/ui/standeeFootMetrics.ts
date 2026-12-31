/**
 * Auto-measured alpha-channel foot geometry for every Hero, Enemy, and Boss cardboard standee.
 * Ensures every sprite plants its feet directly into the center of its tabletop standee slot
 * with zero floating and zero horizontal drift.
 */
export interface StandeeFootMetric {
  /** Natural width / height ratio of the WebP sprite. */
  aspect: number;
  /** Transparent padding below the lowest visible foot pixel (0..1 of image height). */
  padBottom: number;
  /** Horizontal center of the foot contact zone (0..1 of image width). */
  footCenterX: number;
  /** Horizontal span of the foot contact zone (0..1 of image width). */
  footSpan: number;
}

const DEFAULT_METRIC: StandeeFootMetric = { aspect: 1, padBottom: 0.05, footCenterX: 0.5, footSpan: 0.45 };

export const STANDEE_FOOT_METRICS: Record<string, StandeeFootMetric> = {
  "./art/boss_awakened_one.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.4922,
    "footSpan": 0.3887
  },
  "./art/boss_bronze_automaton.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.543,
    "footSpan": 0.5566
  },
  "./art/boss_ceremonial_beast.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5049,
    "footSpan": 0.3945
  },
  "./art/boss_corrupt_heart.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.4941,
    "footSpan": 0.3691
  },
  "./art/boss_donu_and_deca.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5117,
    "footSpan": 0.752
  },
  "./art/boss_doormaker.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5244,
    "footSpan": 0.4453
  },
  "./art/boss_guardian.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.4824,
    "footSpan": 0.5254
  },
  "./art/boss_hexaghost.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5137,
    "footSpan": 0.6582
  },
  "./art/boss_insatiable.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.4951,
    "footSpan": 0.5586
  },
  "./art/boss_kaiser_crab.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5898,
    "footSpan": 0.6309
  },
  "./art/boss_knowledge_demon.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5244,
    "footSpan": 0.3906
  },
  "./art/boss_queen.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5137,
    "footSpan": 0.5488
  },
  "./art/boss_slime_boss.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.499,
    "footSpan": 0.8633
  },
  "./art/boss_test_subject.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.502,
    "footSpan": 0.5137
  },
  "./art/boss_the_champ.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5645,
    "footSpan": 0.3613
  },
  "./art/boss_the_collector.webp": {
    "aspect": 1.0,
    "padBottom": 0.0508,
    "footCenterX": 0.5713,
    "footSpan": 0.3477
  },
  "./art/boss_the_kin.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5176,
    "footSpan": 0.5605
  },
  "./art/boss_time_eater.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5635,
    "footSpan": 0.6953
  },
  "./art/boss_vantom.webp": {
    "aspect": 1.0,
    "padBottom": 0.0508,
    "footCenterX": 0.54,
    "footSpan": 0.332
  },
  "./art/enemy_acid_slime.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.499,
    "footSpan": 0.8867
  },
  "./art/enemy_ashen_hound.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5039,
    "footSpan": 0.6855
  },
  "./art/enemy_ashen_warden_boss.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5146,
    "footSpan": 0.3867
  },
  "./art/enemy_axebot.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5732,
    "footSpan": 0.457
  },
  "./art/enemy_black_iron_sentinel.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.501,
    "footSpan": 0.5547
  },
  "./art/enemy_blue_slaver.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5977,
    "footSpan": 0.4551
  },
  "./art/enemy_bone_warden.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.4473,
    "footSpan": 0.3535
  },
  "./art/enemy_book_of_stabbing.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.542,
    "footSpan": 0.5664
  },
  "./art/enemy_byrd.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.542,
    "footSpan": 0.5
  },
  "./art/enemy_crypt_skeleton.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5615,
    "footSpan": 0.3477
  },
  "./art/enemy_cultist.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5449,
    "footSpan": 0.4707
  },
  "./art/enemy_decimillipede.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5117,
    "footSpan": 0.5879
  },
  "./art/enemy_devoted_sculptor.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5566,
    "footSpan": 0.3418
  },
  "./art/enemy_frog_knight.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5547,
    "footSpan": 0.4473
  },
  "./art/enemy_giant_head.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.4717,
    "footSpan": 0.3945
  },
  "./art/enemy_gremlin_nob.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.6133,
    "footSpan": 0.5488
  },
  "./art/enemy_hollow_archer.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5879,
    "footSpan": 0.3848
  },
  "./art/enemy_hollow_soldier.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5635,
    "footSpan": 0.3672
  },
  "./art/enemy_jaw_worm.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.6602,
    "footSpan": 0.5332
  },
  "./art/enemy_lagavulin.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.54,
    "footSpan": 0.6484
  },
  "./art/enemy_living_fog.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5068,
    "footSpan": 0.4531
  },
  "./art/enemy_nemesis.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.6484,
    "footSpan": 0.4902
  },
  "./art/enemy_orb_walker.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.3721,
    "footSpan": 0.5977
  },
  "./art/enemy_phantasmal_gardener.webp": {
    "aspect": 1.0,
    "padBottom": 0.0508,
    "footCenterX": 0.6348,
    "footSpan": 0.3613
  },
  "./art/enemy_plague_acolyte.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5498,
    "footSpan": 0.3945
  },
  "./art/enemy_red_louse.webp": {
    "aspect": 1.0,
    "padBottom": 0.0508,
    "footCenterX": 0.5781,
    "footSpan": 0.7402
  },
  "./art/enemy_sentry_construct.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.4893,
    "footSpan": 0.1406
  },
  "./art/enemy_shrinker_beetle.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5879,
    "footSpan": 0.4434
  },
  "./art/enemy_skulking_colony.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.501,
    "footSpan": 0.7773
  },
  "./art/enemy_snake_plant.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.4961,
    "footSpan": 0.5098
  },
  "./art/enemy_snecko.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5176,
    "footSpan": 0.541
  },
  "./art/enemy_soul_nexus.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.4971,
    "footSpan": 0.207
  },
  "./art/enemy_spiny_toad.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.499,
    "footSpan": 0.8984
  },
  "./art/enemy_spire_growth.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5098,
    "footSpan": 0.5801
  },
  "./art/enemy_spire_shield_spear.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.4238,
    "footSpan": 0.3418
  },
  "./art/enemy_taskmaster.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.5762,
    "footSpan": 0.4121
  },
  "./art/enemy_terror_eel.webp": {
    "aspect": 1.0,
    "padBottom": 0.0488,
    "footCenterX": 0.4883,
    "footSpan": 0.6855
  },
  "./art/hero_ashen_knight.webp": {
    "aspect": 0.8,
    "padBottom": 0.0437,
    "footCenterX": 0.4932,
    "footSpan": 0.4258
  },
  "./art/hero_defect.webp": {
    "aspect": 0.8,
    "padBottom": 0.0437,
    "footCenterX": 0.4785,
    "footSpan": 0.4355
  },
  "./art/hero_hollow_thief.webp": {
    "aspect": 0.8,
    "padBottom": 0.0437,
    "footCenterX": 0.4863,
    "footSpan": 0.4941
  },
  "./art/hero_necrobinder.webp": {
    "aspect": 0.8,
    "padBottom": 0.0437,
    "footCenterX": 0.4766,
    "footSpan": 0.4004
  },
  "./art/hero_regent.webp": {
    "aspect": 0.8,
    "padBottom": 0.0437,
    "footCenterX": 0.4902,
    "footSpan": 0.5137
  },
  "./art/hero_watcher.webp": {
    "aspect": 0.8,
    "padBottom": 0.0437,
    "footCenterX": 0.4424,
    "footSpan": 0.4648
  },
  "./art/prop_aqueduct.webp": {
    "aspect": 1.0,
    "padBottom": 0.0495,
    "footCenterX": 0.4974,
    "footSpan": 0.8984
  },
  "./art/prop_bonfire.webp": {
    "aspect": 1.0,
    "padBottom": 0.0495,
    "footCenterX": 0.4987,
    "footSpan": 0.7396
  },
  "./art/prop_boulder_cairn.webp": {
    "aspect": 1.0,
    "padBottom": 0.0495,
    "footCenterX": 0.4987,
    "footSpan": 0.6719
  },
  "./art/prop_cathedral.webp": {
    "aspect": 1.0,
    "padBottom": 0.0495,
    "footCenterX": 0.4987,
    "footSpan": 0.6667
  },
  "./art/prop_chest.webp": {
    "aspect": 1.0,
    "padBottom": 0.0495,
    "footCenterX": 0.4974,
    "footSpan": 0.888
  },
  "./art/prop_citadel.webp": {
    "aspect": 1.0,
    "padBottom": 0.0495,
    "footCenterX": 0.4974,
    "footSpan": 0.8984
  },
  "./art/prop_iron_fence.webp": {
    "aspect": 1.0,
    "padBottom": 0.0495,
    "footCenterX": 0.4974,
    "footSpan": 0.888
  },
  "./art/prop_monolith.webp": {
    "aspect": 1.0,
    "padBottom": 0.0495,
    "footCenterX": 0.4987,
    "footSpan": 0.6458
  },
  "./art/prop_pine_cluster.webp": {
    "aspect": 1.0,
    "padBottom": 0.0495,
    "footCenterX": 0.4961,
    "footSpan": 0.6302
  },
  "./art/prop_ruin_arch.webp": {
    "aspect": 1.0,
    "padBottom": 0.0495,
    "footCenterX": 0.4987,
    "footSpan": 0.7708
  },
  "./art/prop_shop_tent.webp": {
    "aspect": 1.0,
    "padBottom": 0.0495,
    "footCenterX": 0.4935,
    "footSpan": 0.7969
  },
  "./art/prop_shrine.webp": {
    "aspect": 1.0,
    "padBottom": 0.0495,
    "footCenterX": 0.4987,
    "footSpan": 0.599
  },
  "./art/prop_tombstone.webp": {
    "aspect": 1.0,
    "padBottom": 0.0495,
    "footCenterX": 0.4974,
    "footSpan": 0.8984
  },
  "./art/prop_torch_post.webp": {
    "aspect": 1.0,
    "padBottom": 0.0495,
    "footCenterX": 0.4987,
    "footSpan": 0.1354
  },
  "./art/prop_tree_dead.webp": {
    "aspect": 1.0,
    "padBottom": 0.0495,
    "footCenterX": 0.4818,
    "footSpan": 0.6224
  },
  "./art/prop_watchtower.webp": {
    "aspect": 1.0,
    "padBottom": 0.0495,
    "footCenterX": 0.4974,
    "footSpan": 0.6224
  }
};

export interface StandeePlacement {
  baseX: number;
  baseY: number;
  baseW: number;
  baseH: number;
  spriteX: number;
  spriteY: number;
  spriteW: number;
  spriteH: number;
}

/** Exact vertical slot-center ratio inside AI-illustrated standee_base_*.webp (256x128). */
const BASE_SLOT_Y_RATIO = 0.362;
/** Solid inner top-disc usable width ratio inside standee_base_*.webp (keeps feet inside decorative rim). */
const BASE_SOLID_W_RATIO = 0.78;

/**
 * Computes pixel-accurate SVG placement anchored at (0, 0) = standee slot center.
 * Sprite feet sink slightly (+slotSink) into the slot groove and center horizontally on x = 0.
 */
export function computeStandeePlacement(
  artPath: string,
  targetHeight: number,
  defaultBaseW: number,
  minBaseW: number,
  maxBaseW: number,
  slotSink = 2.8,
): StandeePlacement {
  const m = STANDEE_FOOT_METRICS[artPath] ?? DEFAULT_METRIC;
  const spriteH = targetHeight;
  const spriteW = targetHeight * m.aspect;
  const footWidthPx = spriteW * m.footSpan;
  const neededBaseW = (footWidthPx * 1.38) / BASE_SOLID_W_RATIO;
  const baseW = Math.max(minBaseW, Math.min(maxBaseW, Math.max(defaultBaseW, neededBaseW)));
  const baseH = baseW * 0.5;
  return {
    baseX: -baseW / 2,
    baseY: -baseH * BASE_SLOT_Y_RATIO,
    baseW,
    baseH,
    spriteX: -m.footCenterX * spriteW,
    spriteY: slotSink - spriteH * (1 - m.padBottom),
    spriteW,
    spriteH,
  };
}
