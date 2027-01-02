/**
 * Large Battlefield Terrain Model, Procedural Generator & Physics Queries
 * (Single Source of Truth)
 *
 * Pure JS geometry & physics helpers shared by Phaser runtime and Node tests:
 *  - Deterministic seeded generator: generateBattleMap(seed, biome)
 *  - 5 Golden Style biomes: river_crossing, highlands, forest_ambush, fortress, plains
 *  - Terrain movement physics: dragMultiplier + hill slope push + solid stone walls
 *  - Terrain shooting physics:
 *      * High ground (hill crest): +25% max shot range
 *      * Uphill flight: 1.35x range burn
 *      * Forest canopy: 1.8x range burn + 50% knockback reduction for targets inside trees
 *      * Stone walls: hard bounce / 1-ricochet cover
 */

export const TERRAIN_PROPS = Object.freeze({
  felt: { type: 'felt', dragMultiplier: 1.0, elevation: 0, label: 'Felt' },
  bridge: { type: 'bridge', dragMultiplier: 0.85, elevation: 0, label: 'Stone Bridge' },
  hill: { type: 'hill', dragMultiplier: 2.15, slopeAccel: 220, elevation: 1, label: 'Terraced Hill' },
  trees: { type: 'trees', dragMultiplier: 2.6, elevation: 0, label: 'Forest' },
  river: { type: 'river', dragMultiplier: 3.9, elevation: 0, label: 'River' },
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
  highGroundRangeBonus: 1.25, // +25% max range when firing from hill crest
  uphillRangeCost: 1.35, // climbing into higher terrain burns range faster
  forestRangeCost: 1.8, // tree canopy eats projectile range
  forestKnockbackScale: 0.5, // soft cover halves knockback inside forest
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

function distToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const abLenSq = abx * abx + aby * aby;
  if (abLenSq <= 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / abLenSq));
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  return Math.hypot(px - cx, py - cy);
}

function pointInOrientedBox(px, py, box) {
  const dx = px - box.x;
  const dy = py - box.y;
  const cos = Math.cos(-box.angle);
  const sin = Math.sin(-box.angle);
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  return Math.abs(lx) <= box.w * 0.5 && Math.abs(ly) <= box.h * 0.5;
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
        angle: Number(randRange(rng, -0.35, 0.35).toFixed(2)),
      });
      break;
    }
  }

  // 3. Stone Barricade Walls (solid cover, strictly clear of spawns, bridges, and river center)
  for (let i = 0; i < spec.walls; i += 1) {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const w = Math.round(randRange(rng, 185, 245));
      const h = 42;
      const x = Math.round(randRange(rng, inner.x + 170, inner.right - 170));
      const y = Math.round(randRange(rng, 680, 1720));

      if (isNearAnySpawn(spawns, x, y, 220)) continue;
      if (isPointInRiver(map, x, y, 80)) continue;
      const nearBridge = map.bridges.some((b) => Math.hypot(x - b.x, y - b.y) < 250);
      if (nearBridge) continue;
      const nearWall = map.walls.some((ow) => Math.hypot(x - ow.x, y - ow.y) < 245);
      if (nearWall) continue;

      map.walls.push({
        id: `wall-${i + 1}`,
        x,
        y,
        w,
        h,
        angle: Number(randRange(rng, -0.32, 0.32).toFixed(2)),
      });
      break;
    }
  }

  // 4. Tree Clusters (soft cover + heavy brush drag, clear of spawns, walls, and river)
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
  // 1. Stone Bridge overrides River completely
  for (const bridge of map.bridges || []) {
    if (pointInOrientedBox(x, y, bridge)) {
      return { ...TERRAIN_PROPS.bridge, elevation: 0, slopeX: 0, slopeY: 0 };
    }
  }

  // 2. River
  if (isPointInRiver(map, x, y)) {
    return { ...TERRAIN_PROPS.river, elevation: 0, slopeX: 0, slopeY: 0 };
  }

  // 3. Tree Clusters (can sit on felt or near hills)
  for (const cluster of map.trees || []) {
    if (Math.hypot(x - cluster.x, y - cluster.y) <= cluster.r) {
      return { ...TERRAIN_PROPS.trees, elevation: 0, slopeX: 0, slopeY: 0 };
    }
  }

  // 4. Terraced Hills (crest <= 0.48 is flat high ground; flanks push gently outward)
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
      const onCrest = norm <= 0.48;
      if (!onCrest) {
        const dist = Math.hypot(dx, dy) || 1;
        const slopeFactor = (norm - 0.48) / 0.52;
        slopeX = (dx / dist) * TERRAIN_PROPS.hill.slopeAccel * slopeFactor;
        slopeY = (dy / dist) * TERRAIN_PROPS.hill.slopeAccel * slopeFactor;
      }
      return {
        ...TERRAIN_PROPS.hill,
        elevation: onCrest ? 1.0 : 0.5,
        onCrest,
        slopeX,
        slopeY,
      };
    }
  }

  return { ...TERRAIN_PROPS.felt, elevation: 0, slopeX: 0, slopeY: 0 };
}

/**
 * Computes shooting range multiplier for a shooter standing at (x, y).
 */
export function getShooterRangeMultiplier(map, x, y) {
  const terrain = sampleTerrainAt(map, x, y);
  if (terrain.type === 'hill' && terrain.elevation >= 0.9) {
    return { multiplier: SHOT_TERRAIN_RULES.highGroundRangeBonus, highGround: true };
  }
  return { multiplier: 1.0, highGround: false };
}

/**
 * Computes per-step range burn multiplier for a shell at (x, y) fired from originElevation.
 */
export function getShellRangeCostMultiplier(map, x, y, originElevation = 0) {
  const terrain = sampleTerrainAt(map, x, y);
  if (terrain.type === 'trees') {
    return { cost: SHOT_TERRAIN_RULES.forestRangeCost, inForest: true, uphill: false };
  }
  if (terrain.elevation > originElevation + 0.05) {
    return { cost: SHOT_TERRAIN_RULES.uphillRangeCost, inForest: false, uphill: true };
  }
  return { cost: 1.0, inForest: false, uphill: false };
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
