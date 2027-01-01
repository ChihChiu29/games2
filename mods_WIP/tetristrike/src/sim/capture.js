// TetriStriKe — Construction Zone rotation, deterministic collisions & touch-to-capture

import {
  DIRS4,
  anchorGridPos,
  areEntitiesTouching,
  buildLocalMap,
  cellKey,
  entityTouchesConstructionZone,
  findConnectedComponents,
  getWorldCells,
  isDirectionBlockedByAdjacent,
  isInsideConstructionZone,
  normalizeAngle,
  recenterEntity,
  rotateTilesCW,
  wallKickDelta,
} from './grid.js';
import { addExplosion, addFloatingText, applyTileDamage, spawnWreckFromTiles, splitEntityAfterLoss } from './combat.js';

export const MAGNET_PULL_SPEED = 3.2; // grid cells/sec toward Core inside Construction Zone

/**
 * Computes an unblocked outward firing angle for a captured player turret tile.
 * Aims away from the Core (slightly upward-biased so front/side wings shoot forward/outward).
 */
export function computeOutwardTurretAngle(localMap, dx, dy) {
  // Primary outward vector from Core (0,0) with slight upward bias
  const ideal = normalizeAngle(Math.atan2(dy - 0.35, dx));
  if (!isDirectionBlockedByAdjacent(localMap, dx, dy, ideal)) {
    return ideal;
  }

  // Fallback: check 8 cardinal/diagonal directions sorted by closeness to ideal outward angle
  const candidates = [
    -Math.PI / 2,       // Up
    -Math.PI / 4,       // Up-Right
    (-3 * Math.PI) / 4, // Up-Left
    0,                  // Right
    Math.PI,            // Left
    Math.PI / 4,        // Down-Right
    (3 * Math.PI) / 4,  // Down-Left
    Math.PI / 2,        // Down
  ].sort((a, b) => Math.abs(normalizeAngle(a - ideal)) - Math.abs(normalizeAngle(b - ideal)));

  for (const ang of candidates) {
    if (!isDirectionBlockedByAdjacent(localMap, dx, dy, ang)) {
      return ang;
    }
  }
  return -Math.PI / 2;
}

/**
 * Magnetically pulls non-immune enemies & wrecks touching the Construction Zone toward the Core.
 * Moves 1 integer cell at a time and stops as soon as orthogonally adjacent so welding is clean.
 */
export function applyMagneticPull(world, dt) {
  const player = world.player;
  const { gx: pgx, gy: pgy } = anchorGridPos(player);
  const entities = [...world.enemies, ...world.wrecks];

  for (const entity of entities) {
    if (entity.immune) continue;
    if (!entityTouchesConstructionZone(player, entity)) {
      entity.magnetized = false;
      continue;
    }
    if (!entity.magnetized) {
      entity.magnetized = true;
      world.sfxEvents?.push('magnet');
    }
    if (areEntitiesTouching(player, entity)) continue;

    // For wrecks, damp drift velocity so magnet takes clean control
    if (entity.kind === 'wreck') {
      entity.vx = 0;
      entity.vy = 0;
    }

    const { gx: egx, gy: egy } = anchorGridPos(entity);
    const dx = pgx - egx;
    const dy = pgy - egy;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.01) continue;

    entity.magAccX = (entity.magAccX || 0) + (dx / dist) * MAGNET_PULL_SPEED * dt;
    entity.magAccY = (entity.magAccY || 0) + (dy / dist) * MAGNET_PULL_SPEED * dt;

    while (Math.abs(entity.magAccX) >= 1 && !areEntitiesTouching(player, entity)) {
      const step = Math.sign(entity.magAccX);
      entity.gx = Math.round(entity.gx) + step;
      entity.magAccX -= step;
    }
    while (Math.abs(entity.magAccY) >= 1 && !areEntitiesTouching(player, entity)) {
      const step = Math.sign(entity.magAccY);
      entity.gy = Math.round(entity.gy) + step;
      entity.magAccY -= step;
    }
  }
}

/**
 * Merges source entity into target entity.
 * Overlapping tiles stack/reinforce HP and keep the higher-DPS shooter if either has one.
 */
export function mergeEntities(target, source) {
  const { gx: tgx, gy: tgy } = anchorGridPos(target);
  const { gx: sgx, gy: sgy } = anchorGridPos(source);

  const targetMap = new Map();
  for (const t of target.tiles) {
    targetMap.set(cellKey(tgx + t.dx, tgy + t.dy), t);
  }

  for (const st of source.tiles) {
    const wx = sgx + st.dx;
    const wy = sgy + st.dy;
    const key = cellKey(wx, wy);
    const existing = targetMap.get(key);
    if (existing) {
      // Overlapping tiles reinforce HP!
      existing.hp += st.hp;
      existing.maxHp += st.maxHp;
      existing.hitFlash = 0.18;
      if (st.shooter && (!existing.shooter || st.shooter.damage > existing.shooter.damage)) {
        existing.shooter = { ...st.shooter };
      }
    } else {
      const added = {
        ...st,
        dx: wx - tgx,
        dy: wy - tgy,
      };
      target.tiles.push(added);
      targetMap.set(key, added);
    }
  }

  // If either had a shooter, merged entity is an enemy
  if (target.kind === 'wreck' && target.tiles.some((t) => t.shooter !== null)) {
    target.kind = 'enemy';
  }
  recenterEntity(target);
}

/**
 * Rotates all rotatable (non-immune) enemies and wrecks touching the Construction Zone by 90 deg CW.
 * Deterministic collision resolution order:
 *   1. Arena Wall Kick
 *   2. Enemy/Wreck overlaps Enemy/Wreck -> Merge + Reinforced HP
 *   3. Enemy/Wreck overlaps Player Ship -> Mutual HP Clash
 *   4. Flood-Fill Split on affected entities
 */
export function performRotateInZone(world) {
  const player = world.player;
  const targets = [
    ...world.enemies.filter((e) => !e.immune && entityTouchesConstructionZone(player, e)),
    ...world.wrecks.filter((w) => !w.immune && entityTouchesConstructionZone(player, w)),
  ];

  if (targets.length === 0) {
    world.rotatePulse = 0.18;
    return false;
  }

  world.rotatePulse = 0.25;
  world.sfxEvents?.push('rotate');

  // Step 1: Rotate each target + wall kick
  for (const entity of targets) {
    const { gx, gy } = anchorGridPos(entity);
    const rotated = rotateTilesCW(entity.tiles);
    const { kx, ky } = wallKickDelta(gx, gy, rotated);
    entity.gx = gx + kx;
    entity.gy = gy + ky;
    entity.tiles = rotated;
  }

  // Step 2: Enemy/Wreck overlaps Enemy/Wreck -> Merge + Reinforce HP
  resolveEntityOverlaps(world);

  // Step 3: Enemy/Wreck overlaps Player Ship -> Mutual HP Clash
  resolvePlayerOverlaps(world);

  return true;
}

function resolveEntityOverlaps(world) {
  const all = [...world.enemies, ...world.wrecks];
  const removed = new Set();

  for (let i = 0; i < all.length; i++) {
    const a = all[i];
    if (removed.has(a) || a.immune) continue;
    const aKeys = new Set(getWorldCells(a).map((c) => cellKey(c.wx, c.wy)));

    for (let j = i + 1; j < all.length; j++) {
      const b = all[j];
      if (removed.has(b) || b.immune) continue;
      const overlaps = getWorldCells(b).some((c) => aKeys.has(cellKey(c.wx, c.wy)));
      if (!overlaps) continue;

      // Prefer merging into an enemy over a wreck
      const host = a.kind === 'enemy' ? a : b;
      const guest = host === a ? b : a;
      mergeEntities(host, guest);
      removed.add(guest);

      // Update host cell set for chained overlaps
      if (host === a) {
        aKeys.clear();
        for (const c of getWorldCells(a)) aKeys.add(cellKey(c.wx, c.wy));
      } else {
        break;
      }
    }
  }

  if (removed.size > 0) {
    world.enemies = world.enemies.filter((e) => !removed.has(e));
    world.wrecks = world.wrecks.filter((w) => !removed.has(w));
  }
}

export function resolvePlayerOverlaps(world) {
  const player = world.player;
  const { gx: pgx, gy: pgy } = anchorGridPos(player);
  const playerMap = new Map();
  for (const pt of player.tiles) {
    playerMap.set(cellKey(pgx + pt.dx, pgy + pt.dy), pt);
  }

  let playerLostTile = false;
  let lastPlayerExpX = pgx;
  let lastPlayerExpY = pgy;

  const checkList = [...world.enemies, ...world.wrecks];
  for (const entity of checkList) {
    const { gx: egx, gy: egy } = anchorGridPos(entity);
    let entityLostTile = false;
    let lastEntExpX = egx;
    let lastEntExpY = egy;

    for (const et of [...entity.tiles]) {
      const wx = egx + et.dx;
      const wy = egy + et.dy;
      const pt = playerMap.get(cellKey(wx, wy));
      if (!pt) continue;

      // Simultaneous mutual HP clash
      const pHpBefore = pt.hp;
      const eHpBefore = et.hp;

      const pDead = applyTileDamage(world, player, pt, eHpBefore, { deferSplit: true, awardXp: true });
      const eDead = applyTileDamage(world, entity, et, pHpBefore, { deferSplit: true, awardXp: true });

      if (pDead) {
        playerMap.delete(cellKey(wx, wy));
        playerLostTile = true;
        lastPlayerExpX = wx + 0.5;
        lastPlayerExpY = wy + 0.5;
      }
      if (eDead) {
        entityLostTile = true;
        lastEntExpX = wx + 0.5;
        lastEntExpY = wy + 0.5;
      }
    }

    if (entityLostTile) {
      splitEntityAfterLoss(world, entity, lastEntExpX, lastEntExpY);
    }
  }

  if (playerLostTile && world.status === 'playing') {
    splitEntityAfterLoss(world, player, lastPlayerExpX, lastPlayerExpY);
  }
}

/**
 * Always-on Touch-to-Capture: welds any orthogonally adjacent rotatable/capturable
 * enemy or wreck onto the player ship inside the Construction Zone on contact.
 * Only tiles connected to the player ship through inside-zone cells weld on (preventing
 * detached phantom captures that immediately eject/escape); overhanging tiles shear off as Wrecks.
 */
export function performTouchCapture(world) {
  const player = world.player;
  const { gx: pgx, gy: pgy } = anchorGridPos(player);

  const playerOccupied = new Set(
    player.tiles.map((t) => cellKey(pgx + t.dx, pgy + t.dy))
  );

  const candidates = [
    ...world.enemies.filter((e) => !e.immune),
    ...world.wrecks.filter((w) => !w.immune),
  ];

  let capturedAny = false;
  for (const entity of candidates) {
    if (!areEntitiesTouching(player, entity)) continue;

    const { gx: egx, gy: egy } = anchorGridPos(entity);
    const insideByKey = new Map();
    const otherTiles = [];

    for (const tile of entity.tiles) {
      const wx = egx + tile.dx;
      const wy = egy + tile.dy;
      const key = cellKey(wx, wy);
      if (isInsideConstructionZone(player, wx, wy) && !playerOccupied.has(key)) {
        insideByKey.set(key, { tile, wx, wy });
      } else if (!playerOccupied.has(key)) {
        otherTiles.push(tile);
      }
    }

    if (insideByKey.size === 0) continue;

    // BFS from existing player tiles into insideByKey so ONLY tiles actually connected
    // to the player ship through the Construction Zone get welded (no detached "escaping" tiles!)
    const connectedInside = [];
    const visited = new Set();
    const queue = [];

    for (const [key, entry] of insideByKey.entries()) {
      const touchesPlayer = DIRS4.some(([ox, oy]) =>
        playerOccupied.has(cellKey(entry.wx + ox, entry.wy + oy))
      );
      if (touchesPlayer) {
        visited.add(key);
        queue.push(entry);
      }
    }

    while (queue.length > 0) {
      const cur = queue.shift();
      connectedInside.push(cur);
      for (const [ox, oy] of DIRS4) {
        const nk = cellKey(cur.wx + ox, cur.wy + oy);
        if (!visited.has(nk) && insideByKey.has(nk)) {
          visited.add(nk);
          queue.push(insideByKey.get(nk));
        }
      }
    }

    if (connectedInside.length === 0) continue;

    // Any inside tiles not reachable from player become overhang too
    for (const [key, entry] of insideByKey.entries()) {
      if (!visited.has(key)) otherTiles.push(entry.tile);
    }

    // Weld connected inside tiles onto player ship
    const newlyWelded = [];
    for (const { tile, wx, wy } of connectedInside) {
      const welded = {
        ...tile,
        dx: wx - pgx,
        dy: wy - pgy,
        isCore: false,
        hitFlash: 0.22,
      };
      player.tiles.push(welded);
      newlyWelded.push(welded);
      playerOccupied.add(cellKey(wx, wy));
    }

    // Automatically aim newly captured turrets outward from Core!
    const playerLocal = buildLocalMap(player.tiles);
    for (const welded of newlyWelded) {
      if (welded.shooter) {
        welded.shooter = {
          ...welded.shooter,
          angle: computeOutwardTurretAngle(playerLocal, welded.dx, welded.dy),
          cooldown: Math.min(welded.shooter.cooldown, 0.15),
        };
      }
    }

    // Remove original entity
    if (entity.kind === 'enemy') {
      world.enemies = world.enemies.filter((e) => e !== entity);
    } else {
      world.wrecks = world.wrecks.filter((w) => w !== entity);
    }

    // Shear disconnected overhang components into separate drifting wrecks
    if (otherTiles.length > 0) {
      for (const comp of findConnectedComponents(otherTiles)) {
        spawnWreckFromTiles(world, comp, egx, egy, pgx + 0.5, pgy + 0.5);
      }
    }

    addExplosion(world, egx + 0.5, egy + 0.5, '#64dfdf', 0.9);
    addFloatingText(world, pgx + 0.5, pgy - 1.2, `+${connectedInside.length}`, '#64dfdf');
    world.tilesCaptured += connectedInside.length;
    world.sfxEvents?.push('weld');
    capturedAny = true;
  }

  return capturedAny;
}
