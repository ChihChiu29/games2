// TetriStriKe — Construction Zone rotation, deterministic collisions & touch-to-capture

import {
  anchorGridPos,
  areEntitiesTouching,
  cellKey,
  entityTouchesConstructionZone,
  findConnectedComponents,
  getWorldCells,
  isInsideConstructionZone,
  recenterEntity,
  rotateTilesCW,
  wallKickDelta,
} from './grid.js';
import { addExplosion, addFloatingText, applyTileDamage, spawnWreckFromTiles, splitEntityAfterLoss } from './combat.js';

export const ROTATE_ENERGY_COST = 12;
export const CAPTURE_ENERGY_PER_SEC = 18;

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
  if (world.energy < ROTATE_ENERGY_COST) return false;

  const player = world.player;
  const targets = [
    ...world.enemies.filter((e) => !e.immune && entityTouchesConstructionZone(player, e)),
    ...world.wrecks.filter((w) => !w.immune && entityTouchesConstructionZone(player, w)),
  ];

  // Consume energy even if empty? Better: only spend energy when at least 1 target is rotated (or always give tactile feedback).
  // Spending energy only when targets exist prevents accidental waste, while still pulsing the zone.
  if (targets.length === 0) {
    world.rotatePulse = 0.18;
    return false;
  }

  world.energy = Math.max(0, world.energy - ROTATE_ENERGY_COST);
  world.energyRegenTimer = world.energyRegenDelay;
  world.rotatePulse = 0.25;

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
 * Touch-to-Capture: while Capture is held and energy > 0, welds any orthogonally adjacent
 * rotatable/capturable enemy or wreck onto the player ship inside the Construction Zone.
 * Overhanging tiles outside the zone shear off cleanly as drifting Wrecks.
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
    const insideTiles = [];
    const overhangTiles = [];

    for (const tile of entity.tiles) {
      const wx = egx + tile.dx;
      const wy = egy + tile.dy;
      const key = cellKey(wx, wy);
      if (isInsideConstructionZone(player, wx, wy) && !playerOccupied.has(key)) {
        insideTiles.push({
          ...tile,
          dx: wx - pgx,
          dy: wy - pgy,
          isCore: false,
          hitFlash: 0.22,
        });
      } else if (!playerOccupied.has(key)) {
        overhangTiles.push(tile);
      }
    }

    if (insideTiles.length === 0) continue;

    const beforeCount = player.tiles.length;

    // Weld inside tiles onto player ship
    for (const t of insideTiles) {
      player.tiles.push(t);
      playerOccupied.add(cellKey(pgx + t.dx, pgy + t.dy));
    }

    // Remove original entity
    if (entity.kind === 'enemy') {
      world.enemies = world.enemies.filter((e) => e !== entity);
    } else {
      world.wrecks = world.wrecks.filter((w) => w !== entity);
    }

    // Shear disconnected overhang components into separate drifting wrecks
    if (overhangTiles.length > 0) {
      for (const comp of findConnectedComponents(overhangTiles)) {
        spawnWreckFromTiles(world, comp, egx, egy, pgx + 0.5, pgy + 0.5);
      }
    }

    // Ensure every welded tile is actually connected to the Core (in case overhang was the bridge)
    splitEntityAfterLoss(world, player, pgx + 0.5, pgy + 0.5);

    const netCaptured = Math.max(0, player.tiles.length - beforeCount);
    if (netCaptured > 0) {
      addExplosion(world, egx + 0.5, egy + 0.5, '#64dfdf', 0.9);
      addFloatingText(world, pgx + 0.5, pgy - 1.2, `+${netCaptured}`, '#64dfdf');
      world.tilesCaptured += netCaptured;
    }
    capturedAny = true;
  }

  return capturedAny;
}
