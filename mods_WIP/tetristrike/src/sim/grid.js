// TetriStriKe — Grid topology, rotation, adjacency, cone blocking & flood-fill (single source of truth)

export const GRID_W = 28;
export const GRID_H = 44;

export const DIRS4 = [
  [1, 0, 0],                // Right  (0 rad)
  [0, 1, Math.PI / 2],      // Down   (+PI/2 rad)
  [-1, 0, Math.PI],         // Left   (PI rad)
  [0, -1, -Math.PI / 2],    // Up     (-PI/2 rad)
];

// Margin around each orthogonal neighbor's axis.
// With two perpendicular neighbors (e.g. 2x2 corner), blocked = 90 deg + 2*17.5 deg = 125 deg -> 235 deg open!
const NEIGHBOR_HALF_BLOCK_RAD = (17.5 * Math.PI) / 180;
const SINGLE_NEIGHBOR_BLOCK_RAD = (32 * Math.PI) / 180;

export function cellKey(x, y) {
  return `${x},${y}`;
}

export function normalizeAngle(a) {
  let r = a % (Math.PI * 2);
  if (r > Math.PI) r -= Math.PI * 2;
  if (r <= -Math.PI) r += Math.PI * 2;
  return r;
}

export function angleDiff(a, b) {
  return Math.abs(normalizeAngle(a - b));
}

export function buildLocalMap(tiles) {
  const map = new Map();
  for (const t of tiles) {
    map.set(cellKey(t.dx, t.dy), t);
  }
  return map;
}

export function anchorGridPos(entity) {
  return {
    gx: Math.round(entity.gx),
    gy: Math.round(entity.gy),
  };
}

export function getWorldCells(entity) {
  const { gx, gy } = anchorGridPos(entity);
  const out = [];
  for (const tile of entity.tiles) {
    out.push({ wx: gx + tile.dx, wy: gy + tile.dy, tile });
  }
  return out;
}

/**
 * Single source of truth for Construction Zone membership (Chebyshev grid radius around player Core).
 * Used by capture, rotate targeting, overhang shearing, and LCD rendering.
 */
export function isInsideConstructionZone(player, wx, wy) {
  const { gx, gy } = anchorGridPos(player);
  const r = player.constructRadius;
  return Math.abs(wx - gx) <= r && Math.abs(wy - gy) <= r;
}

export function entityTouchesConstructionZone(player, entity) {
  const { gx, gy } = anchorGridPos(entity);
  for (const t of entity.tiles) {
    if (isInsideConstructionZone(player, gx + t.dx, gy + t.dy)) return true;
  }
  return false;
}

/**
 * Single source of truth for adjacent-tile firing suppression.
 * Used by enemy spawn angle rolling, runtime shooting, and Capture aim-ray previews.
 */
export function isDirectionBlockedByAdjacent(localMap, dx, dy, angle) {
  const a = normalizeAngle(angle);
  const hasR = localMap.has(cellKey(dx + 1, dy));
  const hasD = localMap.has(cellKey(dx, dy + 1));
  const hasL = localMap.has(cellKey(dx - 1, dy));
  const hasU = localMap.has(cellKey(dx, dy - 1));

  // Direct orthogonal neighbor cones
  const checks = [
    [hasR, 0],
    [hasD, Math.PI / 2],
    [hasL, Math.PI],
    [hasU, -Math.PI / 2],
  ];
  const neighborCount = (hasR ? 1 : 0) + (hasD ? 1 : 0) + (hasL ? 1 : 0) + (hasU ? 1 : 0);
  if (neighborCount === 4) return true;

  const halfCone = neighborCount === 1 ? SINGLE_NEIGHBOR_BLOCK_RAD : NEIGHBOR_HALF_BLOCK_RAD;
  for (const [present, dirAngle] of checks) {
    if (present && angleDiff(a, dirAngle) <= halfCone) return true;
  }

  // Quadrants enclosed between two perpendicular adjacent tiles are also blocked
  if (hasR && hasD && a >= 0 && a <= Math.PI / 2) return true;
  if (hasD && hasL && a >= Math.PI / 2 && a <= Math.PI) return true;
  if (hasL && hasU && a <= -Math.PI / 2 && a >= -Math.PI) return true;
  if (hasU && hasR && a >= -Math.PI / 2 && a <= 0) return true;

  return false;
}

/**
 * Picks a valid downward-hemisphere firing angle [0.14 .. PI - 0.14] that is not blocked by adjacent tiles.
 * Returns null if no downward angle is open for this tile.
 */
export function pickValidDownwardAngle(localMap, dx, dy, rng = Math.random) {
  const minA = 0.14;
  const maxA = Math.PI - 0.14;
  for (let i = 0; i < 32; i++) {
    const candidate = minA + rng() * (maxA - minA);
    if (!isDirectionBlockedByAdjacent(localMap, dx, dy, candidate)) {
      return candidate;
    }
  }
  // Deterministic sweep fallback
  const steps = 24;
  const valid = [];
  for (let i = 0; i <= steps; i++) {
    const candidate = minA + (i / steps) * (maxA - minA);
    if (!isDirectionBlockedByAdjacent(localMap, dx, dy, candidate)) {
      valid.push(candidate);
    }
  }
  if (valid.length === 0) return null;
  return valid[Math.floor(rng() * valid.length)];
}

/**
 * Rotates an entity's tiles 90 degrees clockwise around their rounded geometric center.
 * In screen coords (x right, y down), 90 deg CW is: (x, y) -> (-y, x), angle -> angle + PI/2.
 */
export function rotateTilesCW(tiles) {
  let sumX = 0;
  let sumY = 0;
  for (const t of tiles) {
    sumX += t.dx;
    sumY += t.dy;
  }
  const px = Math.round(sumX / tiles.length);
  const py = Math.round(sumY / tiles.length);

  return tiles.map((t) => {
    const rx = t.dx - px;
    const ry = t.dy - py;
    const ndx = -ry + px;
    const ndy = rx + py;
    return {
      ...t,
      dx: ndx,
      dy: ndy,
      shooter: t.shooter
        ? { ...t.shooter, angle: normalizeAngle(t.shooter.angle + Math.PI / 2) }
        : null,
    };
  });
}

/**
 * Computes minimum integer shift (kx, ky) so all tiles stay within [0, GRID_W-1] x [0, GRID_H-1].
 */
export function wallKickDelta(gx, gy, tiles) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const t of tiles) {
    const wx = gx + t.dx;
    const wy = gy + t.dy;
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wy < minY) minY = wy;
    if (wy > maxY) maxY = wy;
  }
  let kx = 0;
  let ky = 0;
  if (minX < 0) kx = -minX;
  else if (maxX >= GRID_W) kx = GRID_W - 1 - maxX;

  if (minY < 0) ky = -minY;
  else if (maxY >= GRID_H) ky = GRID_H - 1 - maxY;

  return { kx, ky };
}

/**
 * 4-way orthogonal connected-component flood-fill on local tile coords.
 */
export function findConnectedComponents(tiles) {
  if (tiles.length === 0) return [];
  const map = buildLocalMap(tiles);
  const visited = new Set();
  const components = [];

  for (const tile of tiles) {
    const startKey = cellKey(tile.dx, tile.dy);
    if (visited.has(startKey)) continue;
    const comp = [];
    const queue = [tile];
    visited.add(startKey);

    while (queue.length > 0) {
      const cur = queue.shift();
      comp.push(cur);
      for (const [ox, oy] of DIRS4) {
        const nk = cellKey(cur.dx + ox, cur.dy + oy);
        if (!visited.has(nk) && map.has(nk)) {
          visited.add(nk);
          queue.push(map.get(nk));
        }
      }
    }
    components.push(comp);
  }
  return components;
}

/**
 * Returns true if entity A and entity B have at least one pair of tiles orthogonally adjacent or overlapping.
 */
export function areEntitiesTouching(a, b) {
  const aCells = getWorldCells(a);
  const bSet = new Set();
  for (const c of getWorldCells(b)) {
    bSet.add(cellKey(c.wx, c.wy));
  }
  for (const c of aCells) {
    if (bSet.has(cellKey(c.wx, c.wy))) return true;
    if (bSet.has(cellKey(c.wx + 1, c.wy))) return true;
    if (bSet.has(cellKey(c.wx - 1, c.wy))) return true;
    if (bSet.has(cellKey(c.wx, c.wy + 1))) return true;
    if (bSet.has(cellKey(c.wx, c.wy - 1))) return true;
  }
  return false;
}

/**
 * Re-centers an entity's local tile coords around (0, 0) while preserving world cell positions.
 * Never call on the player ship (player anchor is always the Core at dx=0, dy=0).
 */
export function recenterEntity(entity) {
  if (entity.tiles.length === 0) return;
  let sumX = 0;
  let sumY = 0;
  for (const t of entity.tiles) {
    sumX += t.dx;
    sumY += t.dy;
  }
  const cx = Math.round(sumX / entity.tiles.length);
  const cy = Math.round(sumY / entity.tiles.length);
  if (cx === 0 && cy === 0) return;
  entity.gx += cx;
  entity.gy += cy;
  for (const t of entity.tiles) {
    t.dx -= cx;
    t.dy -= cy;
  }
}

export function getEntityBounds(entity) {
  const { gx, gy } = anchorGridPos(entity);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const t of entity.tiles) {
    const wx = gx + t.dx;
    const wy = gy + t.dy;
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wy < minY) minY = wy;
    if (wy > maxY) maxY = wy;
  }
  return { minX, maxX, minY, maxY };
}
