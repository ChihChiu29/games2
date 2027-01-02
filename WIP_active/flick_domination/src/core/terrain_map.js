/**
 * Large Battlefield Terrain Model, Procedural Generator, Altitude & Destructible Physics
 * (Single Source of Truth)
 *
 * Pure JS geometry & physics helpers shared by Phaser runtime and Node tests:
 *  - Deterministic seeded generator: generateBattleMap(seed, biome)
 *  - 5 Golden Style biomes: river_crossing, highlands, forest_ambush, fortress, plains
 *  - Altitude & Height Model:
 *      * Units have height (infantry = 1.0); shotAltitude = groundElevation + unitHeight
 *      * Higher altitude grants longer shooting range (+22% per ground elevation unit)
 *      * Short stone walls (height 0.75) block movement only — ground infantry (1.0) shoot right over them
 *      * Tall walls (height 1.65), tree canopies (1.8), and hill crests (2.0) block/intercept shots
 *        whose shotAltitude is below their top altitude; high-ground shots (3.0) clear them cleanly
 *  - Destructible Terrain:
 *      * Walls (short: 6 HP, tall: 8 HP), Tree Clusters (5 HP), and Stone Bridges (8 HP)
 *        can be damaged by direct shell impacts, blast splash, or heavy rams and destroyed
 */

export const UNIT_HEIGHTS = Object.freeze({
  infantry: 1.0,
});

export const TERRAIN_HEIGHTS = Object.freeze({
  river: -0.2,
  felt: 0.0,
  bridge: 0.15,
  shortWall: 0.75,
  tallWall: 1.65,
  trees: 1.8,
  hillCrest: 2.0,
});

export const TERRAIN_HP = Object.freeze({
  shortWall: 6,
  tallWall: 8,
  trees: 5,
  bridge: 8,
});

export const TERRAIN_PROPS = Object.freeze({
  felt: { type: 'felt', dragMultiplier: 1.0, elevation: TERRAIN_HEIGHTS.felt, label: 'Felt' },
  bridge: { type: 'bridge', dragMultiplier: 0.85, elevation: TERRAIN_HEIGHTS.bridge, label: 'Stone Bridge' },
  hill: { type: 'hill', dragMultiplier: 2.15, slopeAccel: 220, elevation: TERRAIN_HEIGHTS.hillCrest, label: 'Terraced Hill' },
  trees: { type: 'trees', dragMultiplier: 2.6, elevation: 0, height: TERRAIN_HEIGHTS.trees, label: 'Forest' },
  river: { type: 'river', dragMultiplier: 3.9, elevation: TERRAIN_HEIGHTS.river, label: 'River' },
});

export const BIOMES = Object.freeze({
  river_crossing: {
    id: 'river_crossing',
    label: 'River Crossing',
    hasRiver: true,
    riverHalfWidth: 74,
    bridgeCount: 1,
    hills: 4,
    walls: 5,
    trees: 4,
  },
  highlands: {
    id: 'highlands',
    label: 'Highlands',
    hasRiver: false,
    riverHalfWidth: 0,
    bridgeCount: 0,
    hills: 5,
    walls: 5,
    trees: 2,
  },
  forest_ambush: {
    id: 'forest_ambush',
    label: 'Forest Ambush',
    hasRiver: true,
    riverHalfWidth: 56,
    bridgeCount: 1,
    hills: 2,
    walls: 3,
    trees: 7,
  },
  fortress: {
    id: 'fortress',
    label: 'Stone Fortress',
    hasRiver: false,
    riverHalfWidth: 0,
    bridgeCount: 0,
    hills: 2,
    walls: 8,
    trees: 2,
  },
  plains: {
    id: 'plains',
    label: 'Open Plains',
    hasRiver: false,
    riverHalfWidth: 0,
    bridgeCount: 0,
    hills: 2,
    walls: 3,
    trees: 3,
  },
});

export const BIOME_IDS = Object.freeze(Object.keys(BIOMES));

export const SHOT_TERRAIN_RULES = Object.freeze({
  elevationRangeBonusPerUnit: 0.22, // +22% max range per ground elevation unit (+44% on hill crest)
  unitHeightRangeBonusPerUnit: 0.12, // taller units shoot slightly farther
  uphillRangeCost: 1.35, // climbing into higher terrain burns range faster
  forestRangeCost: 1.75, // tree canopy eats low-altitude projectile range
  forestKnockbackScale: 0.5, // soft cover halves knockback inside forest
  blastSplashRadius: 82, // fierce shell impact splash damages nearby destructible terrain
  altitudeDropExponent: 2.0, // parabolic gravity drop: alt(p) = initAlt * (1 - p^2)
});

// Deterministic mulberry32 PRNG
function createRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randRange(rng, min, max) {
  return min + (max - min) * rng();
}

function createBaseSpawns() {
  return [
    { id: 'green-1', team: 'green', x: 750, y: 1960, rot: 0 },
    { id: 'green-2', team: 'green', x: 460, y: 1820, rot: 0 },
    { id: 'green-3', team: 'green', x: 1040, y: 1810, rot: 0 },
    { id: 'tan-1', team: 'tan', x: 750, y: 440, rot: Math.PI },
    { id: 'tan-2', team: 'tan', x: 460, y: 580, rot: Math.PI },
    { id: 'tan-3', team: 'tan', x: 1040, y: 590, rot: Math.PI },
  ];
}

function closestPointOnSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const abLenSq = abx * abx + aby * aby;
  if (abLenSq <= 1e-6) {
    return { cx: ax, cy: ay, dist: Math.hypot(px - ax, py - ay) };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / abLenSq));
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  return { cx, cy, dist: Math.hypot(px - cx, py - cy) };
}

function distToSegment(px, py, ax, ay, bx, by) {
  return closestPointOnSegment(px, py, ax, ay, bx, by).dist;
}

function pointInOrientedBox(px, py, box, padX = 0, padY = 0) {
  const dx = px - box.x;
  const dy = py - box.y;
  const cos = Math.cos(-box.angle);
  const sin = Math.sin(-box.angle);
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  return Math.abs(lx) <= box.w * 0.5 + padX && Math.abs(ly) <= box.h * 0.5 + padY;
}

export function isPointInRiver(map, x, y, extraPadding = 0) {
  const pts = map.river?.points || [];
  const hw = (map.river?.halfWidth || 0) + extraPadding;
  if (pts.length < 2 || hw <= 0) return false;
  for (let i = 0; i < pts.length - 1; i += 1) {
    if (distToSegment(x, y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) <= hw) {
      return true;
    }
  }
  return false;
}

function isNearAnySpawn(spawns, x, y, minDist) {
  for (const s of spawns) {
    if (Math.hypot(x - s.x, y - s.y) < minDist) return true;
  }
  return false;
}

/**
 * Generates a balanced, playable 1500x2400 battlefield from (seed, biomeId).
 */
export function generateBattleMap(seed = 104729, biomeId = null) {
  const numericSeed = Number.isFinite(seed) ? Math.floor(Math.abs(seed)) : 104729;
  const rng = createRng(numericSeed);
  const resolvedBiomeId =
    biomeId && BIOMES[biomeId]
      ? biomeId
      : BIOME_IDS[Math.floor(rng() * BIOME_IDS.length)];
  const spec = BIOMES[resolvedBiomeId];

  const width = 1500;
  const height = 2400;
  const border = 74;
  const inner = {
    x: border,
    y: border,
    right: width - border,
    bottom: height - border,
    w: width - border * 2,
    h: height - border * 2,
  };
  const spawns = createBaseSpawns();

  // 1. Optional winding river across mid-battlefield + aligned stone bridge(s)
  let river = { halfWidth: 0, points: [] };
  const bridges = [];
  if (spec.hasRiver) {
    const startY = randRange(rng, 1080, 1340);
    const endY = randRange(rng, 1080, 1340);
    const midBend = randRange(rng, -95, 95);
    const pts = [
      { x: border - 20, y: startY },
      { x: 380, y: startY + (endY - startY) * 0.25 + midBend * 0.55 },
      { x: 750, y: (startY + endY) * 0.5 + midBend },
      { x: 1120, y: startY + (endY - startY) * 0.75 + midBend * 0.45 },
      { x: width - border + 20, y: endY },
    ];
    river = { halfWidth: spec.riverHalfWidth, points: pts };

    const count = spec.bridgeCount || 1;
    for (let b = 0; b < count; b += 1) {
      // Pick segment 1..3 so bridge stays away from walnut walls
      const segIdx = count === 1 ? (rng() < 0.5 ? 1 : 2) : b === 0 ? 1 : 2;
      const p0 = pts[segIdx];
      const p1 = pts[segIdx + 1];
      const t = randRange(rng, 0.35, 0.7);
      const bx = p0.x + (p1.x - p0.x) * t;
      const by = p0.y + (p1.y - p0.y) * t;
      const riverAngle = Math.atan2(p1.y - p0.y, p1.x - p0.x);
      bridges.push({
        id: `bridge-${b + 1}`,
        x: Math.round(bx),
        y: Math.round(by),
        w: 170,
        h: Math.round(spec.riverHalfWidth * 2 + 68),
        angle: riverAngle,
        height: TERRAIN_HEIGHTS.bridge,
        hp: TERRAIN_HP.bridge,
        maxHp: TERRAIN_HP.bridge,
        destroyed: false,
      });
    }
  }

  const map = {
    seed: numericSeed,
    biome: resolvedBiomeId,
    biomeLabel: spec.label,
    width,
    height,
    border,
    inner,
    river,
    bridges,
    hills: [],
    walls: [],
    trees: [],
    spawns,
  };

  // 2. Terraced Hills (clear of river/bridges, allowed near flanks)
  for (let i = 0; i < spec.hills; i += 1) {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const rx = Math.round(randRange(rng, 155, 195));
      const ry = Math.round(randRange(rng, 135, 165));
      const x = Math.round(randRange(rng, inner.x + rx + 25, inner.right - rx - 25));
      const y = Math.round(randRange(rng, inner.y + ry + 60, inner.bottom - ry - 60));

      if (isPointInRiver(map, x, y, Math.max(rx, ry) * 0.75)) continue;
      if (isNearAnySpawn(spawns, x, y, 165)) continue;
      const overlapsHill = map.hills.some(
        (h) => Math.hypot(x - h.x, y - h.y) < Math.max(rx, ry) + Math.max(h.rx, h.ry) + 55,
      );
      if (overlapsHill) continue;

      map.hills.push({
        id: `hill-${i + 1}`,
        x,
        y,
        rx,
        ry,
        height: TERRAIN_HEIGHTS.hillCrest,
        angle: Number(randRange(rng, -0.35, 0.35).toFixed(2)),
      });
      break;
    }
  }

  // 3. Stone Barricade Walls (short walls let ground infantry shoot over; tall walls block low shots)
  const tallWallChance = resolvedBiomeId === 'fortress' ? 0.45 : resolvedBiomeId === 'highlands' ? 0.35 : 0.25;
  for (let i = 0; i < spec.walls; i += 1) {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const isTall = rng() < tallWallChance;
      const w = Math.round(randRange(rng, 185, 245));
      const h = isTall ? 52 : 40;
      const x = Math.round(randRange(rng, inner.x + 170, inner.right - 170));
      const y = Math.round(randRange(rng, 680, 1720));

      if (isNearAnySpawn(spawns, x, y, 220)) continue;
      if (isPointInRiver(map, x, y, 80)) continue;
      const nearBridge = map.bridges.some((b) => Math.hypot(x - b.x, y - b.y) < 250);
      if (nearBridge) continue;
      const nearWall = map.walls.some((ow) => Math.hypot(x - ow.x, y - ow.y) < 245);
      if (nearWall) continue;

      const maxHp = isTall ? TERRAIN_HP.tallWall : TERRAIN_HP.shortWall;
      map.walls.push({
        id: `wall-${i + 1}`,
        kind: isTall ? 'tall' : 'short',
        x,
        y,
        w,
        h,
        height: isTall ? TERRAIN_HEIGHTS.tallWall : TERRAIN_HEIGHTS.shortWall,
        hp: maxHp,
        maxHp,
        destroyed: false,
        angle: Number(randRange(rng, -0.32, 0.32).toFixed(2)),
      });
      break;
    }
  }

  // 4. Tree Clusters (tall destructible soft cover + heavy brush drag)
  for (let i = 0; i < spec.trees; i += 1) {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const r = Math.round(randRange(rng, 88, 112));
      const x = Math.round(randRange(rng, inner.x + r + 25, inner.right - r - 25));
      const y = Math.round(randRange(rng, inner.y + r + 70, inner.bottom - r - 70));

      if (isNearAnySpawn(spawns, x, y, 185)) continue;
      if (isPointInRiver(map, x, y, r + 24)) continue;
      const nearWall = map.walls.some((ow) => Math.hypot(x - ow.x, y - ow.y) < r + ow.w * 0.52 + 28);
      if (nearWall) continue;
      const nearTree = map.trees.some((t) => Math.hypot(x - t.x, y - t.y) < r + t.r + 45);
      if (nearTree) continue;

      map.trees.push({
        id: `trees-${i + 1}`,
        x,
        y,
        r,
        height: TERRAIN_HEIGHTS.trees,
        hp: TERRAIN_HP.trees,
        maxHp: TERRAIN_HP.trees,
        destroyed: false,
      });
      break;
    }
  }

  return map;
}

export function createDefaultBattleMap() {
  return generateBattleMap(104729, 'river_crossing');
}

export function sampleTerrainAt(map, x, y) {
  // 1. Stone Bridge overrides River completely (unless destroyed)
  for (const bridge of map.bridges || []) {
    if (bridge.destroyed) continue;
    if (pointInOrientedBox(x, y, bridge)) {
      return {
        ...TERRAIN_PROPS.bridge,
        elevation: TERRAIN_HEIGHTS.bridge,
        obstacleHeight: TERRAIN_HEIGHTS.bridge,
        slopeX: 0,
        slopeY: 0,
        object: bridge,
      };
    }
  }

  // 2. River
  if (isPointInRiver(map, x, y)) {
    return {
      ...TERRAIN_PROPS.river,
      elevation: TERRAIN_HEIGHTS.river,
      obstacleHeight: 0,
      slopeX: 0,
      slopeY: 0,
    };
  }

  // 3. Tree Clusters (can sit on felt or near hills; skipped when destroyed)
  for (const cluster of map.trees || []) {
    if (cluster.destroyed) continue;
    if (Math.hypot(x - cluster.x, y - cluster.y) <= cluster.r) {
      return {
        ...TERRAIN_PROPS.trees,
        elevation: 0,
        obstacleHeight: cluster.height ?? TERRAIN_HEIGHTS.trees,
        slopeX: 0,
        slopeY: 0,
        object: cluster,
      };
    }
  }

  // 4. Terraced Hills (crest <= 0.48 is flat high ground at 2.0; flanks ramp 0.6 -> 1.8)
  for (const hill of map.hills || []) {
    const dx = x - hill.x;
    const dy = y - hill.y;
    const cos = Math.cos(-hill.angle);
    const sin = Math.sin(-hill.angle);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    const norm = Math.hypot(lx / hill.rx, ly / hill.ry);
    if (norm <= 1.0) {
      let slopeX = 0;
      let slopeY = 0;
      const peakHeight = hill.height ?? TERRAIN_HEIGHTS.hillCrest;
      const onCrest = norm <= 0.48;
      let elevation = peakHeight;
      if (!onCrest) {
        const dist = Math.hypot(dx, dy) || 1;
        const slopeFactor = (norm - 0.48) / 0.52;
        slopeX = (dx / dist) * TERRAIN_PROPS.hill.slopeAccel * slopeFactor;
        slopeY = (dy / dist) * TERRAIN_PROPS.hill.slopeAccel * slopeFactor;
        elevation = Number((peakHeight * (1 - slopeFactor * 0.7)).toFixed(2));
      }
      return {
        ...TERRAIN_PROPS.hill,
        elevation,
        obstacleHeight: elevation,
        onCrest,
        slopeX,
        slopeY,
        object: hill,
      };
    }
  }

  return { ...TERRAIN_PROPS.felt, elevation: 0, obstacleHeight: 0, slopeX: 0, slopeY: 0 };
}

/**
 * Returns the shooter's total firing altitude = groundElevation + unitHeight.
 */
export function getUnitShotAltitude(map, unit) {
  const terrain = sampleTerrainAt(map, unit.x, unit.y);
  const unitHeight = unit.height ?? UNIT_HEIGHTS.infantry;
  return Math.max(0, terrain.elevation) + unitHeight;
}

/**
 * Returns true if an obstacle of top altitude `obstacleTopAltitude` blocks a shot at `shotAltitude`.
 */
export function doesObstacleBlockShot(shotAltitude, obstacleTopAltitude) {
  return obstacleTopAltitude > shotAltitude + 0.01;
}

/**
 * Computes a shell's current ballistic altitude as it travels from 0 -> maxRange.
 * Gravity pulls the shell downward along a parabolic arc: alt(p) = initialAltitude * (1 - p^2).
 * Ground infantry (1.0) clear a short wall (0.75) when close (p < 0.5),
 * but from a distance (p >= 0.5) the shell drops below 0.75 and hits the short wall.
 */
export function getShellAltitudeAtProgress(initialAltitude, traveled, maxRange) {
  if (initialAltitude <= 0 || maxRange <= 0) return 0;
  const progress = Math.max(0, Math.min(1, traveled / maxRange));
  const drop = Math.pow(progress, SHOT_TERRAIN_RULES.altitudeDropExponent);
  return Math.max(0, initialAltitude * (1 - drop));
}

/**
 * Resolves circle collision against an impassable river.
 * Intact stone bridges provide a clean crossing corridor through the river.
 * Returns { hit, x, y, vx, vy, impactSpeed, hitX, hitY }.
 */
export function resolveCircleRiverCollision(x, y, vx, vy, radius, map, restitution = 0.45) {
  const pts = map?.river?.points || [];
  const hw = map?.river?.halfWidth || 0;
  if (pts.length < 2 || hw <= 0) {
    return { hit: false, x, y, vx, vy, impactSpeed: 0 };
  }

  // Allow smooth entry/exit across any intact stone bridge
  for (const bridge of map.bridges || []) {
    if (bridge.destroyed) continue;
    // Slight padding along the bridge length (local Y) lets discs roll cleanly onto the span
    if (pointInOrientedBox(x, y, bridge, -radius * 0.2, radius * 0.75)) {
      return { hit: false, x, y, vx, vy, impactSpeed: 0 };
    }
  }

  let bestDist = Infinity;
  let bestCx = x;
  let bestCy = y;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const res = closestPointOnSegment(x, y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
    if (res.dist < bestDist) {
      bestDist = res.dist;
      bestCx = res.cx;
      bestCy = res.cy;
    }
  }

  const minDist = hw + radius * 0.85;
  if (bestDist >= minDist) {
    return { hit: false, x, y, vx, vy, impactSpeed: 0 };
  }

  let nx = 0;
  let ny = 1;
  if (bestDist > 1e-5) {
    nx = (x - bestCx) / bestDist;
    ny = (y - bestCy) / bestDist;
  } else {
    const spd = Math.hypot(vx, vy);
    if (spd > 1e-5) {
      nx = -vx / spd;
      ny = -vy / spd;
    }
  }

  const pen = minDist - bestDist;
  const newX = x + nx * pen;
  const newY = y + ny * pen;

  const vn = vx * nx + vy * ny;
  let newVx = vx;
  let newVy = vy;
  let impactSpeed = 0;
  if (vn < 0) {
    impactSpeed = -vn;
    newVx = vx - (1 + restitution) * vn * nx;
    newVy = vy - (1 + restitution) * vn * ny;
  }

  return {
    hit: true,
    x: newX,
    y: newY,
    vx: newVx,
    vy: newVy,
    impactSpeed,
    hitX: newX - nx * radius * 0.85,
    hitY: newY - ny * radius * 0.85,
  };
}

/**
 * Computes shooting range multiplier for a shooter standing at (x, y) with `unitHeight`.
 */
export function getShooterRangeMultiplier(map, x, y, unitHeight = UNIT_HEIGHTS.infantry) {
  const terrain = sampleTerrainAt(map, x, y);
  const groundElev = Math.max(0, terrain.elevation);
  const shotAltitude = groundElev + unitHeight;
  const multiplier =
    1.0 +
    groundElev * SHOT_TERRAIN_RULES.elevationRangeBonusPerUnit +
    Math.max(0, unitHeight - 1.0) * SHOT_TERRAIN_RULES.unitHeightRangeBonusPerUnit;
  const highGround = groundElev >= 1.2;
  return { multiplier, highGround, groundElevation: groundElev, shotAltitude };
}

/**
 * Computes per-step range burn & altitude blocking for a shell at (x, y) traveling at `shotAltitude`.
 */
export function getShellRangeCostMultiplier(map, x, y, originElevation = 0, shotAltitude = UNIT_HEIGHTS.infantry) {
  const terrain = sampleTerrainAt(map, x, y);
  // Hill ridge taller than shotAltitude blocks low-altitude shots cleanly
  if (terrain.type === 'hill' && doesObstacleBlockShot(shotAltitude, terrain.elevation)) {
    return {
      cost: 1.0,
      inForest: false,
      uphill: true,
      blockedByHill: true,
      terrainObject: terrain.object || null,
    };
  }
  // Tree canopies intercept shots below treetop height; high-ground shots fly over them
  if (terrain.type === 'trees' && doesObstacleBlockShot(shotAltitude, terrain.obstacleHeight)) {
    return {
      cost: SHOT_TERRAIN_RULES.forestRangeCost,
      inForest: true,
      uphill: false,
      blockedByHill: false,
      terrainObject: terrain.object || null,
    };
  }
  if (terrain.elevation > originElevation + 0.05) {
    return {
      cost: SHOT_TERRAIN_RULES.uphillRangeCost,
      inForest: false,
      uphill: true,
      blockedByHill: false,
      terrainObject: terrain.object || null,
    };
  }
  return { cost: 1.0, inForest: false, uphill: false, blockedByHill: false, terrainObject: null };
}

/**
 * Applies damage to a destructible terrain object (wall, tree cluster, bridge).
 * Returns { damaged, destroyed, hp, maxHp }.
 */
export function damageTerrainObject(obj, amount = 1) {
  if (!obj || obj.destroyed || typeof obj.hp !== 'number') {
    return { damaged: false, destroyed: false, hp: 0, maxHp: 0 };
  }
  const dmg = Math.max(0, amount);
  if (dmg <= 0) return { damaged: false, destroyed: false, hp: obj.hp, maxHp: obj.maxHp };
  obj.hp = Math.max(0, obj.hp - dmg);
  const destroyed = obj.hp <= 0;
  if (destroyed) obj.destroyed = true;
  return { damaged: true, destroyed, hp: obj.hp, maxHp: obj.maxHp };
}

/**
 * Computes knockback multiplier for a target standing at (x, y).
 */
export function getTargetKnockbackMultiplier(map, x, y) {
  const terrain = sampleTerrainAt(map, x, y);
  if (terrain.type === 'trees') {
    return { multiplier: SHOT_TERRAIN_RULES.forestKnockbackScale, inCover: true };
  }
  return { multiplier: 1.0, inCover: false };
}

/**
 * Exact circle vs. oriented rectangle collision resolution.
 * Returns { hit, x, y, vx, vy, impactSpeed, hitX, hitY }
 */
export function resolveCircleWallCollision(x, y, vx, vy, radius, wall, restitution = 0.72) {
  const cos = Math.cos(-wall.angle);
  const sin = Math.sin(-wall.angle);
  const dx = x - wall.x;
  const dy = y - wall.y;

  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;

  const hw = wall.w * 0.5;
  const hh = wall.h * 0.5;

  const closestX = Math.max(-hw, Math.min(hw, lx));
  const closestY = Math.max(-hh, Math.min(hh, ly));

  const diffX = lx - closestX;
  const diffY = ly - closestY;
  const distSq = diffX * diffX + diffY * diffY;

  if (distSq >= radius * radius) {
    return { hit: false, x, y, vx, vy, impactSpeed: 0 };
  }

  let localNx;
  let localNy;
  let pen;

  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    localNx = diffX / dist;
    localNy = diffY / dist;
    pen = radius - dist;
  } else {
    const overlapX = hw - Math.abs(lx);
    const overlapY = hh - Math.abs(ly);
    if (overlapX < overlapY) {
      localNx = lx >= 0 ? 1 : -1;
      localNy = 0;
      pen = overlapX + radius;
    } else {
      localNx = 0;
      localNy = ly >= 0 ? 1 : -1;
      pen = overlapY + radius;
    }
  }

  const wCos = Math.cos(wall.angle);
  const wSin = Math.sin(wall.angle);
  const nx = localNx * wCos - localNy * wSin;
  const ny = localNx * wSin + localNy * wCos;

  const newX = x + nx * pen;
  const newY = y + ny * pen;

  const vn = vx * nx + vy * ny;
  let newVx = vx;
  let newVy = vy;
  let impactSpeed = 0;

  if (vn < 0) {
    impactSpeed = -vn;
    newVx = vx - (1 + restitution) * vn * nx;
    newVy = vy - (1 + restitution) * vn * ny;
  }

  return {
    hit: true,
    x: newX,
    y: newY,
    vx: newVx,
    vy: newVy,
    impactSpeed,
    hitX: newX - nx * radius,
    hitY: newY - ny * radius,
  };
}
